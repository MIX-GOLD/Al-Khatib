import {
  CardStyle,
  ConnectorStyle,
  FamilyMember,
  FamilyTreeDocument,
  LayoutDirection,
} from '../types/family';
import { getMemberSpouseIds } from './familyActions';

export interface PositionedNode {
  nodeKey: string;
  member: FamilyMember;
  x: number;
  y: number;
  width: number;
  height: number;
  generation: number;
  isSpouseOnly: boolean;
  isSpouseReference: boolean;
  targetMemberId?: string;
  referenceHostId?: string;
  branchLabel?: string;
  jumpToPartnerNodeKey?: string;
  jumpToPartnerId?: string;
  partnerName?: string;
}

export interface ParentChildLink {
  id: string;
  parentId: string;
  childId: string;
  motherId?: string;
  path: string;
}

export interface MarriageLink {
  id: string;
  leftId: string;
  rightId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  midX: number;
  midY: number;
  path?: string;
}

export interface TreeLayoutResult {
  nodes: PositionedNode[];
  parentChildLinks: ParentChildLink[];
  marriageLinks: MarriageLink[];
  bounds: {
    width: number;
    height: number;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  };
  stats: {
    totalMembers: number;
    generations: number;
  };
}

interface LayoutMetrics {
  cardWidth: number;
  cardHeight: number;
  spouseGap: number;
  siblingGap: number;
  levelGap: number;
  paddingX: number;
  paddingY: number;
}

export function getLayoutMetrics(cardStyle: CardStyle, direction: LayoutDirection): LayoutMetrics {
  if (cardStyle === 'medallion') {
    return {
      cardWidth: 164,
      cardHeight: 158,
      spouseGap: direction === 'vertical' ? 28 : 20,
      siblingGap: 26,
      levelGap: direction === 'vertical' ? 88 : 98,
      paddingX: 72,
      paddingY: 64,
    };
  }
  if (cardStyle === 'minimal') {
    return {
      cardWidth: 168,
      cardHeight: 92,
      spouseGap: direction === 'vertical' ? 26 : 18,
      siblingGap: 24,
      levelGap: direction === 'vertical' ? 82 : 94,
      paddingX: 72,
      paddingY: 64,
    };
  }
  // 'ornate'
  return {
    cardWidth: 178,
    cardHeight: 110,
    spouseGap: direction === 'vertical' ? 30 : 20,
    siblingGap: 26,
    levelGap: direction === 'vertical' ? 92 : 102,
    paddingX: 76,
    paddingY: 68,
  };
}

interface MeasureSpouseEntry {
  id: string;
  isReference: boolean;
}

interface SubtreeMeasure {
  memberId: string;
  spouses: MeasureSpouseEntry[];
  hostedPartnerLink?: {
    partnerId: string;
    partnerName: string;
    refNodeKey: string;
  };
  generation: number;
  unitBreadth: number;
  subtreeBreadth: number;
  children: SubtreeMeasure[];
}

function isBloodlineMember(doc: FamilyTreeDocument, member: FamilyMember): boolean {
  return member.parentId !== null || member.id === doc.rootId;
}

function shouldHostIntraFamilySpouse(member: FamilyMember, spouse: FamilyMember): boolean {
  if (member.childrenIds.length > 0 && spouse.childrenIds.length === 0) {
    return true;
  }
  if (spouse.childrenIds.length > 0 && member.childrenIds.length === 0) {
    return false;
  }
  if (member.gender === 'male' && spouse.gender === 'female') {
    return true;
  }
  if (spouse.gender === 'male' && member.gender === 'female') {
    return false;
  }
  return member.id < spouse.id;
}

function buildMeasureTree(
  doc: FamilyTreeDocument,
  memberId: string,
  generation: number,
  metrics: LayoutMetrics,
  direction: LayoutDirection,
  visited: Set<string>
): SubtreeMeasure | null {
  if (visited.has(memberId)) return null;
  const member = doc.members[memberId];
  if (!member) return null;
  visited.add(memberId);

  const spouses: MeasureSpouseEntry[] = [];
  let hostedPartnerLink: SubtreeMeasure['hostedPartnerLink'];

  for (const sid of getMemberSpouseIds(member)) {
    const spouse = doc.members[sid];
    if (!spouse) continue;

    if (isBloodlineMember(doc, spouse)) {
      if (shouldHostIntraFamilySpouse(member, spouse)) {
        spouses.push({ id: sid, isReference: true });
      } else if (!hostedPartnerLink) {
        hostedPartnerLink = {
          partnerId: spouse.id,
          partnerName: spouse.name,
          refNodeKey: `ref_${spouse.id}__${member.id}`,
        };
      }
    } else if (!visited.has(sid)) {
      spouses.push({ id: sid, isReference: false });
      visited.add(sid);
    }
  }

  const cardBreadth = direction === 'vertical' ? metrics.cardWidth : metrics.cardHeight;
  const unitCount = 1 + spouses.length;
  const unitBreadth =
    unitCount * cardBreadth + Math.max(0, unitCount - 1) * metrics.spouseGap;

  const children: SubtreeMeasure[] = [];
  for (const childId of member.childrenIds) {
    const childMeasure = buildMeasureTree(doc, childId, generation + 1, metrics, direction, visited);
    if (childMeasure) {
      children.push(childMeasure);
    }
  }

  let childrenBreadth = 0;
  if (children.length > 0) {
    childrenBreadth =
      children.reduce((acc, c) => acc + c.subtreeBreadth, 0) +
      (children.length - 1) * metrics.siblingGap;
  }

  return {
    memberId,
    spouses,
    hostedPartnerLink,
    generation,
    unitBreadth,
    subtreeBreadth: Math.max(unitBreadth, childrenBreadth),
    children,
  };
}

function getMaxGeneration(node: SubtreeMeasure): number {
  if (node.children.length === 0) return node.generation;
  return Math.max(...node.children.map(getMaxGeneration));
}

function buildConnectorPath(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  direction: LayoutDirection,
  connectorStyle: ConnectorStyle,
  stemDrop = 0
): string {
  if (direction === 'vertical') {
    if (connectorStyle === 'orthogonal') {
      const busBase = sy + stemDrop;
      const midY = busBase + (ty - busBase) * 0.52;
      return `M ${sx} ${sy} L ${sx} ${midY} L ${tx} ${midY} L ${tx} ${ty}`;
    }
    const startY = sy + stemDrop;
    const span = ty - startY;
    const c1y = startY + span * 0.34;
    const c2y = ty - span * 0.34;
    if (stemDrop > 0) {
      return `M ${sx} ${sy} L ${sx} ${startY} C ${sx} ${c1y}, ${tx} ${c2y}, ${tx} ${ty}`;
    }
    return `M ${sx} ${sy} C ${sx} ${c1y}, ${tx} ${c2y}, ${tx} ${ty}`;
  } else {
    const startX = sx - stemDrop;
    const midX = startX + (tx - startX) * 0.52;
    if (connectorStyle === 'orthogonal') {
      return `M ${sx} ${sy} L ${midX} ${sy} L ${midX} ${ty} L ${tx} ${ty}`;
    }
    const span = tx - startX;
    const c1x = startX + span * 0.34;
    const c2x = tx - span * 0.34;
    if (stemDrop > 0) {
      return `M ${sx} ${sy} L ${startX} ${sy} C ${c1x} ${sy}, ${c2x} ${ty}, ${tx} ${ty}`;
    }
    return `M ${sx} ${sy} C ${c1x} ${sy}, ${c2x} ${ty}, ${tx} ${ty}`;
  }
}

export function computeTreeLayout(doc: FamilyTreeDocument): TreeLayoutResult {
  const { layoutDirection, cardStyle, connectorStyle } = doc.design;
  const metrics = getLayoutMetrics(cardStyle, layoutDirection);
  const visited = new Set<string>();
  const measureRoot = buildMeasureTree(doc, doc.rootId, 0, metrics, layoutDirection, visited);

  if (!measureRoot) {
    return {
      nodes: [],
      parentChildLinks: [],
      marriageLinks: [],
      bounds: { width: 800, height: 600, minX: 0, minY: 0, maxX: 800, maxY: 600 },
      stats: { totalMembers: 0, generations: 0 },
    };
  }

  const maxGen = getMaxGeneration(measureRoot);
  const rootChildCount = measureRoot.children.length;
  const verticalDaughterColumnId = '__vertical_root_daughters__';
  const verticalRootDaughters =
    layoutDirection === 'vertical'
      ? measureRoot.children.filter((child) => {
          const member = doc.members[child.memberId];
          return member?.gender === 'female' && child.spouses.length === 0 && child.children.length === 0;
        })
      : [];

  if (verticalRootDaughters.length > 0) {
    const daughterIds = new Set(verticalRootDaughters.map((child) => child.memberId));
    measureRoot.children = measureRoot.children.filter((child) => !daughterIds.has(child.memberId));
    const daughterColumn: SubtreeMeasure = {
      memberId: verticalDaughterColumnId,
      spouses: [],
      generation: 1,
      unitBreadth: metrics.cardWidth,
      subtreeBreadth: metrics.cardWidth,
      children: [],
    };
    // In vertical flow, later siblings are placed farther left; keep the daughter column at the page edge.
    const insertionIndex = measureRoot.children.length;
    measureRoot.children.splice(insertionIndex, 0, daughterColumn);
    const remainingChildrenBreadth =
      measureRoot.children.reduce((sum, child) => sum + child.subtreeBreadth, 0) +
      Math.max(0, measureRoot.children.length - 1) * metrics.siblingGap;
    measureRoot.subtreeBreadth = Math.max(measureRoot.unitBreadth, remainingChildrenBreadth);
  }

  const nodes: PositionedNode[] = [];
  const parentChildLinks: ParentChildLink[] = [];
  const marriageLinks: MarriageLink[] = [];

  const hasWideRootBranching = rootChildCount >= 4;
  const gen1ExtraGap = hasWideRootBranching ? 140 : 0;

  interface UnitAnchor {
    anchorX: number;
    anchorY: number;
    entryX: number;
    entryY: number;
    stemDrop?: number;
  }

  const unitAnchors: Record<string, UnitAnchor> = {};

  function placeVerticalRootDaughters(columnX: number): void {
    const firstDaughterY =
      metrics.paddingY + metrics.cardHeight + metrics.levelGap + gen1ExtraGap;
    const spineX = columnX + metrics.cardWidth + metrics.siblingGap / 2;
    const parentAnchor = unitAnchors[doc.rootId];
    const parentStemY = parentAnchor
      ? parentAnchor.anchorY + (parentAnchor.stemDrop || 0)
      : 0;

    verticalRootDaughters.forEach((daughter, index) => {
      const member = doc.members[daughter.memberId];
      if (!member) return;

      const y = firstDaughterY + index * (metrics.cardHeight + metrics.siblingGap);
      const centerX = columnX + metrics.cardWidth / 2;
      nodes.push({
        nodeKey: member.id,
        member,
        x: columnX,
        y,
        width: metrics.cardWidth,
        height: metrics.cardHeight,
        generation: daughter.generation,
        isSpouseOnly: false,
        isSpouseReference: false,
      });
      unitAnchors[member.id] = {
        entryX: centerX,
        entryY: y,
        anchorX: centerX,
        anchorY: y + metrics.cardHeight,
      };

      if (parentAnchor) {
        const branchY = y + metrics.cardHeight / 2;
        parentChildLinks.push({
          id: `link_${doc.rootId}_${member.id}`,
          parentId: doc.rootId,
          childId: member.id,
          motherId: member.motherId,
          path: `M ${parentAnchor.anchorX} ${parentAnchor.anchorY} L ${parentAnchor.anchorX} ${parentStemY} L ${spineX} ${parentStemY} L ${spineX} ${branchY} L ${columnX + metrics.cardWidth} ${branchY}`,
        });
      }
    });
  }

  function getBranchLabel(spouse: FamilyMember): string | undefined {
    if (!spouse.parentId) return undefined;
    const parent = doc.members[spouse.parentId];
    return parent ? `فرع ${parent.name}` : undefined;
  }

  function makeSpouseNode(
    hostMember: FamilyMember,
    spouse: FamilyMember,
    isReference: boolean,
    x: number,
    y: number,
    generation: number
  ): PositionedNode {
    if (isReference) {
      return {
        nodeKey: `ref_${hostMember.id}__${spouse.id}`,
        member: spouse,
        x,
        y,
        width: metrics.cardWidth,
        height: metrics.cardHeight,
        generation,
        isSpouseOnly: false,
        isSpouseReference: true,
        targetMemberId: spouse.id,
        referenceHostId: hostMember.id,
        branchLabel: getBranchLabel(spouse),
      };
    }
    return {
      nodeKey: spouse.id,
      member: spouse,
      x,
      y,
      width: metrics.cardWidth,
      height: metrics.cardHeight,
      generation,
      isSpouseOnly: spouse.parentId === null && spouse.id !== doc.rootId,
      isSpouseReference: false,
    };
  }

  function placeNode(measure: SubtreeMeasure, breadthStart: number): void {
    if (measure.memberId === verticalDaughterColumnId) {
      placeVerticalRootDaughters(breadthStart);
      return;
    }

    const breadthCenter = breadthStart + measure.subtreeBreadth / 2;
    const member = doc.members[measure.memberId];
    const spouses = measure.spouses
      .map((entry) => {
        const person = doc.members[entry.id];
        return person ? { person, isReference: entry.isReference } : null;
      })
      .filter((item): item is { person: FamilyMember; isReference: boolean } => Boolean(item));

    const partnerExtras = measure.hostedPartnerLink
      ? {
          jumpToPartnerNodeKey: measure.hostedPartnerLink.refNodeKey,
          jumpToPartnerId: measure.hostedPartnerLink.partnerId,
          partnerName: measure.hostedPartnerLink.partnerName,
        }
      : {};

    if (layoutDirection === 'vertical') {
      const extraY = measure.generation >= 1 ? gen1ExtraGap : 0;
      const y =
        metrics.paddingY +
        measure.generation * (metrics.cardHeight + metrics.levelGap) +
        extraY;

      if (spouses.length === 0) {
        const x = breadthCenter - metrics.cardWidth / 2;
        nodes.push({
          nodeKey: member.id,
          member,
          x,
          y,
          width: metrics.cardWidth,
          height: metrics.cardHeight,
          generation: measure.generation,
          isSpouseOnly: false,
          isSpouseReference: false,
          ...partnerExtras,
        });

        unitAnchors[measure.memberId] = {
          entryX: breadthCenter,
          entryY: y,
          anchorX: breadthCenter,
          anchorY: y + metrics.cardHeight,
        };
      } else if (spouses.length === 1) {
        const { person: spouse, isReference } = spouses[0];
        const totalW = metrics.cardWidth * 2 + metrics.spouseGap;
        const rightCardX = breadthCenter + totalW / 2 - metrics.cardWidth;
        const leftCardX = breadthCenter - totalW / 2;

        nodes.push({
          nodeKey: member.id,
          member,
          x: rightCardX,
          y,
          width: metrics.cardWidth,
          height: metrics.cardHeight,
          generation: measure.generation,
          isSpouseOnly: false,
          isSpouseReference: false,
          ...partnerExtras,
        });
        nodes.push(makeSpouseNode(member, spouse, isReference, leftCardX, y, measure.generation));

        const lineY = y + metrics.cardHeight / 2;
        marriageLinks.push({
          id: isReference ? `mar_ref_${member.id}_${spouse.id}` : `mar_${member.id}_${spouse.id}`,
          leftId: spouse.id,
          rightId: member.id,
          x1: leftCardX + metrics.cardWidth,
          y1: lineY,
          x2: rightCardX,
          y2: lineY,
          midX: breadthCenter,
          midY: lineY,
        });

        unitAnchors[measure.memberId] = {
          entryX: rightCardX + metrics.cardWidth / 2,
          entryY: y,
          anchorX: breadthCenter,
          anchorY: lineY,
        };
      } else {
        const splitIdx = Math.ceil(spouses.length / 2);
        const rightSpouses = spouses.slice(0, splitIdx);
        const leftSpouses = spouses.slice(splitIdx);
        const ordered: Array<{ person: FamilyMember; isPrimary: boolean; isReference: boolean }> = [
          ...leftSpouses.reverse().map((s) => ({ person: s.person, isPrimary: false, isReference: s.isReference })),
          { person: member, isPrimary: true, isReference: false },
          ...rightSpouses.map((s) => ({ person: s.person, isPrimary: false, isReference: s.isReference })),
        ];

        const totalW =
          ordered.length * metrics.cardWidth + (ordered.length - 1) * metrics.spouseGap;
        let curX = breadthCenter - totalW / 2;
        let primaryX = curX;
        const spouseElevation = member.spousesSameLevel ? 0 : 30;
        const getItemY = (isPrimary: boolean) => (isPrimary ? y : y + spouseElevation);

        for (let i = 0; i < ordered.length; i++) {
          const item = ordered[i];
          const itemY = getItemY(item.isPrimary);
          if (item.isPrimary) {
            nodes.push({
              nodeKey: member.id,
              member,
              x: curX,
              y: itemY,
              width: metrics.cardWidth,
              height: metrics.cardHeight,
              generation: measure.generation,
              isSpouseOnly: false,
              isSpouseReference: false,
              ...partnerExtras,
            });
            primaryX = curX;
          } else {
            nodes.push(makeSpouseNode(member, item.person, item.isReference, curX, itemY, measure.generation));
          }
          if (i < ordered.length - 1) {
            const nextItem = ordered[i + 1];
            const y1 = itemY + metrics.cardHeight / 2;
            const y2 = getItemY(nextItem.isPrimary) + metrics.cardHeight / 2;
            const x1 = curX + metrics.cardWidth;
            const x2 = curX + metrics.cardWidth + metrics.spouseGap;
            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2;
            marriageLinks.push({
              id: `mar_${item.person.id}_${nextItem.person.id}`,
              leftId: item.person.id,
              rightId: nextItem.person.id,
              x1,
              y1,
              x2,
              y2,
              midX,
              midY,
              path: `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`,
            });
          }
          curX += metrics.cardWidth + metrics.spouseGap;
        }

        unitAnchors[measure.memberId] = {
          entryX: primaryX + metrics.cardWidth / 2,
          entryY: y,
          anchorX: primaryX + metrics.cardWidth / 2,
          anchorY: y + metrics.cardHeight,
          stemDrop: spouseElevation + 32,
        };
      }
    } else {
      // Horizontal RTL: founder on far right, descendants descending leftwards
      const depthIndex = maxGen - measure.generation;
      const extraX = measure.generation === 0 && hasWideRootBranching ? 90 : 0;
      const x = metrics.paddingX + depthIndex * (metrics.cardWidth + metrics.levelGap) + extraX;

      if (spouses.length === 0) {
        const y = breadthCenter - metrics.cardHeight / 2;
        nodes.push({
          nodeKey: member.id,
          member,
          x,
          y,
          width: metrics.cardWidth,
          height: metrics.cardHeight,
          generation: measure.generation,
          isSpouseOnly: false,
          isSpouseReference: false,
          ...partnerExtras,
        });

        unitAnchors[measure.memberId] = {
          entryX: x + metrics.cardWidth,
          entryY: breadthCenter,
          anchorX: x,
          anchorY: breadthCenter,
        };
      } else if (spouses.length === 1) {
        const { person: spouse, isReference } = spouses[0];
        const totalH = metrics.cardHeight * 2 + metrics.spouseGap;
        const topCardY = breadthCenter - totalH / 2;
        const bottomCardY = breadthCenter + totalH / 2 - metrics.cardHeight;

        nodes.push({
          nodeKey: member.id,
          member,
          x,
          y: topCardY,
          width: metrics.cardWidth,
          height: metrics.cardHeight,
          generation: measure.generation,
          isSpouseOnly: false,
          isSpouseReference: false,
          ...partnerExtras,
        });
        nodes.push(makeSpouseNode(member, spouse, isReference, x, bottomCardY, measure.generation));

        const lineX = x + metrics.cardWidth / 2;
        marriageLinks.push({
          id: isReference ? `mar_ref_${member.id}_${spouse.id}` : `mar_${member.id}_${spouse.id}`,
          leftId: member.id,
          rightId: spouse.id,
          x1: lineX,
          y1: topCardY + metrics.cardHeight,
          x2: lineX,
          y2: bottomCardY,
          midX: lineX,
          midY: breadthCenter,
        });

        unitAnchors[measure.memberId] = {
          entryX: x + metrics.cardWidth,
          entryY: topCardY + metrics.cardHeight / 2,
          anchorX: x,
          anchorY: breadthCenter,
        };
      } else {
        const splitIdx = Math.ceil(spouses.length / 2);
        const topSpouses = spouses.slice(0, splitIdx);
        const bottomSpouses = spouses.slice(splitIdx);
        const ordered: Array<{ person: FamilyMember; isPrimary: boolean; isReference: boolean }> = [
          ...topSpouses.map((s) => ({ person: s.person, isPrimary: false, isReference: s.isReference })),
          { person: member, isPrimary: true, isReference: false },
          ...bottomSpouses.map((s) => ({ person: s.person, isPrimary: false, isReference: s.isReference })),
        ];

        const totalH =
          ordered.length * metrics.cardHeight + (ordered.length - 1) * metrics.spouseGap;
        let curY = breadthCenter - totalH / 2;
        let primaryY = curY;

        for (let i = 0; i < ordered.length; i++) {
          const item = ordered[i];
          if (item.isPrimary) {
            nodes.push({
              nodeKey: member.id,
              member,
              x,
              y: curY,
              width: metrics.cardWidth,
              height: metrics.cardHeight,
              generation: measure.generation,
              isSpouseOnly: false,
              isSpouseReference: false,
              ...partnerExtras,
            });
            primaryY = curY;
          } else {
            nodes.push(makeSpouseNode(member, item.person, item.isReference, x, curY, measure.generation));
          }

          if (i < ordered.length - 1) {
            const nextItem = ordered[i + 1];
            const lineX = x + metrics.cardWidth / 2;
            const y1 = curY + metrics.cardHeight;
            const y2 = curY + metrics.cardHeight + metrics.spouseGap;
            marriageLinks.push({
              id: `mar_${item.person.id}_${nextItem.person.id}`,
              leftId: item.person.id,
              rightId: nextItem.person.id,
              x1: lineX,
              y1,
              x2: lineX,
              y2,
              midX: lineX,
              midY: (y1 + y2) / 2,
            });
          }
          curY += metrics.cardHeight + metrics.spouseGap;
        }

        unitAnchors[measure.memberId] = {
          entryX: x + metrics.cardWidth,
          entryY: primaryY + metrics.cardHeight / 2,
          anchorX: x,
          anchorY: primaryY + metrics.cardHeight / 2,
        };
      }
    }

    if (measure.children.length > 0) {
      const totalChildrenBreadth =
        measure.children.reduce((sum, c) => sum + c.subtreeBreadth, 0) +
        (measure.children.length - 1) * metrics.siblingGap;

      let cursor =
        layoutDirection === 'vertical'
          ? breadthCenter + totalChildrenBreadth / 2
          : breadthCenter - totalChildrenBreadth / 2;

      for (const child of measure.children) {
        if (layoutDirection === 'vertical') {
          cursor -= child.subtreeBreadth;
          placeNode(child, cursor);
          cursor -= metrics.siblingGap;
        } else {
          placeNode(child, cursor);
          cursor += child.subtreeBreadth + metrics.siblingGap;
        }

        const childMember = doc.members[child.memberId];
        const motherMarriage = childMember?.motherId
          ? marriageLinks.find(
              (link) =>
                (link.leftId === measure.memberId && link.rightId === childMember.motherId) ||
                (link.rightId === measure.memberId && link.leftId === childMember.motherId)
            )
          : undefined;
        const parentAnchor = motherMarriage
          ? { anchorX: motherMarriage.midX, anchorY: motherMarriage.midY, stemDrop: 0 }
          : unitAnchors[measure.memberId];
        const childAnchor = unitAnchors[child.memberId];
        if (parentAnchor && childAnchor) {
          parentChildLinks.push({
            id: `link_${measure.memberId}_${child.memberId}`,
            parentId: measure.memberId,
            childId: child.memberId,
            motherId: childMember?.motherId,
            path: buildConnectorPath(
              parentAnchor.anchorX,
              parentAnchor.anchorY,
              childAnchor.entryX,
              childAnchor.entryY,
              layoutDirection,
              connectorStyle,
              parentAnchor.stemDrop || 0
            ),
          });
        }
      }
    }
  }

  const breadthOffset = layoutDirection === 'vertical' ? metrics.paddingX : metrics.paddingY;
  placeNode(measureRoot, breadthOffset);

  const minX = 0;
  const minY = 0;
  const maxContentX = Math.max(...nodes.map((n) => n.x + n.width));
  const maxContentY = Math.max(...nodes.map((n) => n.y + n.height));

  return {
    nodes,
    parentChildLinks,
    marriageLinks,
    bounds: {
      minX,
      minY,
      maxX: maxContentX + metrics.paddingX,
      maxY: maxContentY + metrics.paddingY,
      width: maxContentX + metrics.paddingX,
      height: maxContentY + metrics.paddingY,
    },
    stats: {
      totalMembers: nodes.filter((n) => !n.isSpouseReference && !n.isSpouseOnly).length,
      generations: maxGen,
    },
  };
}
