import React, { useCallback, useEffect, useRef } from 'react';
import {
  FamilyTreeDocument,
  ThemeDefinition,
} from '../types/family';
import {
  CanvasTransformState,
  Point2D,
  ViewportContentBounds,
  applyPinchStep,
  clampTransformToBounds,
  clampZoom,
  estimatePanVelocity,
  getCoverMinZoom,
  zoomAroundPoint,
} from '../utils/canvasTransform';
import { TreeLayoutResult } from '../utils/treeLayout';

interface TreeCanvasProps {
  doc: FamilyTreeDocument;
  layout: TreeLayoutResult;
  theme: ThemeDefinition;
  selectedMemberId: string;
  onSelectMember: (id: string, forceSelect?: boolean) => void;
}

export const TreeCanvas: React.FC<TreeCanvasProps> = ({
  doc,
  layout,
  theme,
  selectedMemberId,
  onSelectMember,
}) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const currentRef = useRef<CanvasTransformState>({ x: 0, y: 0, zoom: 1 });
  const targetRef = useRef<CanvasTransformState>({ x: 0, y: 0, zoom: 1 });
  const velocityRef = useRef<Point2D>({ x: 0, y: 0 });
  const viewportBoundsRef = useRef<ViewportContentBounds | undefined>(undefined);
  const lastTransformCssRef = useRef('');
  const rafRef = useRef<number | null>(null);
  const pointerCommitRafRef = useRef<number | null>(null);
  const queuedPointerTransformRef = useRef<CanvasTransformState | null>(null);
  const lastTickRef = useRef<number | null>(null);
  const isInteractingRef = useRef(false);

  const activePointersRef = useRef<Map<number, Point2D>>(new Map());
  const dragStartRef = useRef<Point2D | null>(null);
  const lastPointerTimeRef = useRef<number | null>(null);
  const gestureRectRef = useRef<DOMRect | null>(null);
  const gestureBoundsRef = useRef<ViewportContentBounds | undefined>(undefined);
  const didDragRef = useRef(false);
  const suppressNextClickRef = useRef(false);

  const posterHeaderHeight = 132;
  const posterFooterHeight = 58;
  const outerPad = 14;
  const posterWidth = Math.max(layout.bounds.width + outerPad * 2, 920);
  const posterHeight = layout.bounds.height + posterHeaderHeight + posterFooterHeight + outerPad * 2;
  const treeOffsetX = (posterWidth - layout.bounds.width) / 2;
  const treeOffsetY = outerPad + posterHeaderHeight;
  const rootNode = layout.nodes.find((n) => n.member.id === doc.rootId);
  const rootCenterX =
    doc.design.layoutDirection === 'vertical' && rootNode
      ? treeOffsetX + rootNode.x + rootNode.width / 2
      : posterWidth / 2;

  const getViewportBounds = useCallback((): ViewportContentBounds | undefined => {
    const el = viewportRef.current;
    if (!el) return undefined;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return undefined;
    const bounds = {
      viewportWidth: rect.width,
      viewportHeight: rect.height,
      contentWidth: posterWidth,
      contentHeight: posterHeight,
    };
    viewportBoundsRef.current = bounds;
    return bounds;
  }, [posterWidth, posterHeight]);

  const commitDomTransform = useCallback((state: CanvasTransformState) => {
    const stage = stageRef.current;
    const viewport = viewportRef.current;
    const transform = `translate3d(${state.x.toFixed(2)}px, ${state.y.toFixed(2)}px, 0) scale(${state.zoom.toFixed(4)})`;
    if (stage && lastTransformCssRef.current !== transform) {
      stage.style.transform = transform;
      lastTransformCssRef.current = transform;
    }
    if (viewport) {
      const zoom = state.zoom.toFixed(3);
      const panX = state.x.toFixed(1);
      const panY = state.y.toFixed(1);
      if (viewport.getAttribute('data-zoom') !== zoom) viewport.setAttribute('data-zoom', zoom);
      if (viewport.getAttribute('data-pan-x') !== panX) viewport.setAttribute('data-pan-x', panX);
      if (viewport.getAttribute('data-pan-y') !== panY) viewport.setAttribute('data-pan-y', panY);
    }
  }, []);

  const queuePointerTransform = useCallback((state: CanvasTransformState) => {
    queuedPointerTransformRef.current = state;
    if (pointerCommitRafRef.current !== null) return;

    pointerCommitRafRef.current = requestAnimationFrame(() => {
      pointerCommitRafRef.current = null;
      const queued = queuedPointerTransformRef.current;
      queuedPointerTransformRef.current = null;
      if (queued) commitDomTransform(queued);
    });
  }, [commitDomTransform]);

  const flushPointerTransform = useCallback(() => {
    if (pointerCommitRafRef.current !== null) {
      cancelAnimationFrame(pointerCommitRafRef.current);
      pointerCommitRafRef.current = null;
    }
    const queued = queuedPointerTransformRef.current;
    queuedPointerTransformRef.current = null;
    if (queued) commitDomTransform(queued);
  }, [commitDomTransform]);

  const ensureAnimationLoop = useCallback(() => {
    if (rafRef.current !== null) return;

    const tick = (now: number) => {
      const prevTime = lastTickRef.current ?? now;
      // A long frame should slow the animation briefly rather than cause a visible jump.
      const dtSec = Math.min(Math.max(now - prevTime, 1), 50) / 1000;
      lastTickRef.current = now;

      const cur = currentRef.current;
      const bounds = viewportBoundsRef.current ?? getViewportBounds();
      let tgt = targetRef.current;
      const vel = velocityRef.current;

      // Apply gentle inertia glide after pointer release, clamped strictly inside the poster frame
      if (!isInteractingRef.current && (Math.abs(vel.x) > 0.15 || Math.abs(vel.y) > 0.15)) {
        const stepScale = dtSec * 60;
        const nextRaw = {
          ...tgt,
          x: tgt.x + vel.x * stepScale,
          y: tgt.y + vel.y * stepScale,
        };
        const clamped = clampTransformToBounds(nextRaw, bounds);
        if (clamped.x !== nextRaw.x) vel.x = 0;
        if (clamped.y !== nextRaw.y) vel.y = 0;
        tgt = clamped;
        targetRef.current = tgt;
        const decay = Math.pow(0.91, stepScale);
        vel.x *= decay;
        vel.y *= decay;
      } else if (!isInteractingRef.current) {
        vel.x = 0;
        vel.y = 0;
      }

      // Frame-rate-independent exponential lerp toward target
      const rate = isInteractingRef.current ? 32 : 11;
      const factor = 1 - Math.exp(-rate * dtSec);
      const dx = tgt.x - cur.x;
      const dy = tgt.y - cur.y;
      const dz = tgt.zoom - cur.zoom;

      const settled =
        Math.abs(dx) < 0.25 &&
        Math.abs(dy) < 0.25 &&
        Math.abs(dz) < 0.0008 &&
        Math.abs(vel.x) < 0.15 &&
        Math.abs(vel.y) < 0.15;

      if (settled) {
        currentRef.current = clampTransformToBounds(tgt, bounds);
        commitDomTransform(currentRef.current);
        rafRef.current = null;
        lastTickRef.current = null;
        return;
      }

      currentRef.current = clampTransformToBounds(
        {
          x: cur.x + dx * factor,
          y: cur.y + dy * factor,
          zoom: cur.zoom + dz * factor,
        },
        bounds
      );
      commitDomTransform(currentRef.current);
      rafRef.current = requestAnimationFrame(tick);
    };

    lastTickRef.current = performance.now();
    rafRef.current = requestAnimationFrame(tick);
  }, [commitDomTransform, getViewportBounds]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        lastTickRef.current = null;
        velocityRef.current = { x: 0, y: 0 };
        flushPointerTransform();
        return;
      }
      ensureAnimationLoop();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [ensureAnimationLoop, flushPointerTransform]);

  const fitToScreen = useCallback(
    (immediate = false) => {
      const bounds = getViewportBounds();
      if (!bounds) return;

      const minCoverZoom = getCoverMinZoom(bounds);
      const nextZoom = minCoverZoom;
      const scaledW = posterWidth * nextZoom;
      const scaledH = posterHeight * nextZoom;

      let rawX: number;
      let rawY: number;

      if (posterWidth / posterHeight > 1.5) {
        // Vertical layout: frame fills 100% of height, centered horizontally on the founder
        rawX = bounds.viewportWidth / 2 - rootCenterX * nextZoom;
        rawY = (bounds.viewportHeight - scaledH) / 2;
      } else {
        // Horizontal RTL layout: frame fills 100% of width, centered vertically on the founder
        const rootCenterY = rootNode
          ? treeOffsetY + rootNode.y + rootNode.height / 2
          : posterHeight / 2;
        rawX = (bounds.viewportWidth - scaledW) / 2;
        rawY = bounds.viewportHeight / 2 - rootCenterY * nextZoom;
      }

      const nextState = clampTransformToBounds(
        { x: rawX, y: rawY, zoom: nextZoom },
        bounds
      );

      velocityRef.current = { x: 0, y: 0 };
      targetRef.current = nextState;

      if (immediate) {
        currentRef.current = nextState;
        commitDomTransform(nextState);
      } else {
        ensureAnimationLoop();
      }
    },
    [
      getViewportBounds,
      posterWidth,
      posterHeight,
      rootCenterX,
      treeOffsetY,
      rootNode,
      commitDomTransform,
      ensureAnimationLoop,
    ]
  );

  const focusNodeByKey = useCallback(
    (nodeKey: string) => {
      const targetNode = layout.nodes.find((n) => n.nodeKey === nodeKey);
      const bounds = getViewportBounds();
      if (!targetNode || !bounds) return;

      const minCoverZoom = getCoverMinZoom(bounds);
      const targetZoom = clampZoom(
        Math.max(
          currentRef.current.zoom,
          Math.min(Math.max(minCoverZoom * 1.35, 0.85), 1.15)
        ),
        minCoverZoom
      );

      const nodeCenterX = treeOffsetX + targetNode.x + targetNode.width / 2;
      const nodeCenterY = treeOffsetY + targetNode.y + targetNode.height / 2;

      const rawX = bounds.viewportWidth / 2 - nodeCenterX * targetZoom;
      const rawY = bounds.viewportHeight / 2 - nodeCenterY * targetZoom;

      const nextState = clampTransformToBounds(
        { x: rawX, y: rawY, zoom: targetZoom },
        bounds
      );

      velocityRef.current = { x: 0, y: 0 };
      targetRef.current = nextState;
      ensureAnimationLoop();
    },
    [layout.nodes, getViewportBounds, treeOffsetX, treeOffsetY, ensureAnimationLoop]
  );

  useEffect(() => {
    fitToScreen(true);
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      const onResize = () => fitToScreen(true);
      window.addEventListener('resize', onResize);
      return () => window.removeEventListener('resize', onResize);
    }
    const observer = new ResizeObserver(() => {
      fitToScreen(true);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [fitToScreen, doc.design.layoutDirection, doc.design.cardStyle]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      if (pointerCommitRafRef.current !== null) {
        cancelAnimationFrame(pointerCommitRafRef.current);
      }
    };
  }, []);

  // Native non-passive wheel listener for smooth focal mouse-wheel & trackpad zoom
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const focalX = e.clientX - rect.left;
      const focalY = e.clientY - rect.top;

      const deltaFactor = Math.exp(-e.deltaY * 0.0018);
      const nextZoom = targetRef.current.zoom * deltaFactor;
      const bounds = getViewportBounds();

      velocityRef.current = { x: 0, y: 0 };
      targetRef.current = zoomAroundPoint(targetRef.current, nextZoom, focalX, focalY, bounds);
      ensureAnimationLoop();
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [ensureAnimationLoop, getViewportBounds]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = viewportRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    if (activePointersRef.current.size === 0) {
      gestureRectRef.current = rect;
      gestureBoundsRef.current = {
        viewportWidth: rect.width,
        viewportHeight: rect.height,
        contentWidth: posterWidth,
        contentHeight: posterHeight,
      };
    }
    const gestureRect = gestureRectRef.current ?? rect;
    const pt: Point2D = {
      x: e.clientX - gestureRect.left,
      y: e.clientY - gestureRect.top,
    };

    activePointersRef.current.set(e.pointerId, pt);
    isInteractingRef.current = true;
    velocityRef.current = { x: 0, y: 0 };
    lastPointerTimeRef.current = performance.now();

    if (activePointersRef.current.size === 1) {
      dragStartRef.current = pt;
      didDragRef.current = false;
    } else {
      // Multi-touch pinch started
      lastPointerTimeRef.current = null;
      didDragRef.current = true;
      suppressNextClickRef.current = true;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = viewportRef.current;
    if (!el || !activePointersRef.current.has(e.pointerId)) return;

    const rect = gestureRectRef.current ?? el.getBoundingClientRect();
    const nextPt: Point2D = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const prevPt = activePointersRef.current.get(e.pointerId)!;
    const bounds = gestureBoundsRef.current ?? viewportBoundsRef.current;
    const now = performance.now();

    if (activePointersRef.current.size === 1) {
      const dx = nextPt.x - prevPt.x;
      const dy = nextPt.y - prevPt.y;

      if (!didDragRef.current && dragStartRef.current) {
        const totalDist = Math.hypot(
          nextPt.x - dragStartRef.current.x,
          nextPt.y - dragStartRef.current.y
        );
        if (totalDist > 6) {
          didDragRef.current = true;
          suppressNextClickRef.current = true;
        }
      }

      if (didDragRef.current) {
        const rawNext = {
          ...targetRef.current,
          x: targetRef.current.x + dx,
          y: targetRef.current.y + dy,
        };
        const clamped = clampTransformToBounds(rawNext, bounds);
        targetRef.current = clamped;
        currentRef.current = clamped;
        const elapsedMs = now - (lastPointerTimeRef.current ?? now - 16.6667);
        const sampledVelocity = estimatePanVelocity(velocityRef.current, { x: dx, y: dy }, elapsedMs);
        velocityRef.current = {
          x: clamped.x === rawNext.x ? sampledVelocity.x : 0,
          y: clamped.y === rawNext.y ? sampledVelocity.y : 0,
        };
        queuePointerTransform(currentRef.current);
      }

      activePointersRef.current.set(e.pointerId, nextPt);
      lastPointerTimeRef.current = now;
    } else if (activePointersRef.current.size === 2) {
      const entries = Array.from(activePointersRef.current.entries());
      const otherEntry = entries.find(([id]) => id !== e.pointerId);
      if (!otherEntry) return;

      const otherPt = otherEntry[1];
      const stepped = applyPinchStep(targetRef.current, prevPt, otherPt, nextPt, otherPt, bounds);
      targetRef.current = stepped;
      currentRef.current = stepped;
      velocityRef.current = { x: 0, y: 0 };
      lastPointerTimeRef.current = null;
      queuePointerTransform(stepped);

      activePointersRef.current.set(e.pointerId, nextPt);
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.delete(e.pointerId);

    if (activePointersRef.current.size === 0) {
      flushPointerTransform();
      isInteractingRef.current = false;
      lastPointerTimeRef.current = null;
      gestureRectRef.current = null;
      gestureBoundsRef.current = undefined;
      if (didDragRef.current) {
        ensureAnimationLoop();
      }
      dragStartRef.current = null;
      setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 40);
    } else if (activePointersRef.current.size === 1) {
      const remaining = Array.from(activePointersRef.current.values())[0];
      dragStartRef.current = remaining;
      velocityRef.current = { x: 0, y: 0 };
      lastPointerTimeRef.current = performance.now();
    }
  };

  return (
    <section
      aria-label="لوحة شجرة العائلة"
      style={{ backgroundColor: theme.canvasBg }}
      className="relative flex flex-1 flex-col overflow-hidden min-h-[500px] lg:min-h-0 lg:h-full"
    >
      {/* Pure Edge-to-Edge Pan & Pinch-Zoom Canvas */}
      <div
        ref={viewportRef}
        data-testid="tree-canvas-viewport"
        data-zoom="1.000"
        data-pan-x="0"
        data-pan-y="0"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onScroll={(e) => {
          if (e.currentTarget.scrollLeft !== 0) e.currentTarget.scrollLeft = 0;
          if (e.currentTarget.scrollTop !== 0) e.currentTarget.scrollTop = 0;
        }}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          fitToScreen(false);
        }}
        className="print-canvas-only relative flex-1 min-h-[480px] lg:min-h-0 overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing"
        style={{
          direction: 'ltr',
          backgroundColor: theme.canvasBg,
        }}
      >
        <div
          ref={stageRef}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            transformOrigin: '0 0',
            width: `${posterWidth}px`,
            height: `${posterHeight}px`,
            willChange: 'transform',
          }}
        >
          {/* Family Tree Poster */}
          <div
            dir="rtl"
            data-testid="family-tree-poster"
            data-theme={theme.id}
            data-layout={doc.design.layoutDirection}
            style={{
              width: `${posterWidth}px`,
              height: `${posterHeight}px`,
              backgroundColor: theme.canvasBg,
              color: theme.textPrimary,
            }}
            className="relative"
          >
            {/* Ornate SVG Border & Corner Arabesque Layer */}
            {doc.design.showOrnateBorder && (
              <svg
                aria-hidden="true"
                width={posterWidth}
                height={posterHeight}
                className="pointer-events-none absolute inset-0"
              >
                <rect
                  x="16"
                  y="16"
                  width={posterWidth - 32}
                  height={posterHeight - 32}
                  rx="6"
                  fill="none"
                  stroke={theme.borderOuter}
                  strokeWidth="2"
                />
                <rect
                  x="26"
                  y="26"
                  width={posterWidth - 52}
                  height={posterHeight - 52}
                  rx="4"
                  fill="none"
                  stroke={theme.borderInner}
                  strokeWidth="1"
                  strokeDasharray="6 4"
                />
                <path
                  d="M 30 60 L 30 30 L 60 30 M 38 48 L 38 38 L 48 38"
                  fill="none"
                  stroke={theme.borderOuter}
                  strokeWidth="2"
                />
                <path
                  d={`M ${posterWidth - 60} 30 L ${posterWidth - 30} 30 L ${posterWidth - 30} 60 M ${posterWidth - 48} 38 L ${posterWidth - 38} 38 L ${posterWidth - 38} 48`}
                  fill="none"
                  stroke={theme.borderOuter}
                  strokeWidth="2"
                />
                <path
                  d={`M 30 ${posterHeight - 60} L 30 ${posterHeight - 30} L 60 ${posterHeight - 30} M 38 ${posterHeight - 48} L 38 ${posterHeight - 38} L 48 ${posterHeight - 38}`}
                  fill="none"
                  stroke={theme.borderOuter}
                  strokeWidth="2"
                />
                <path
                  d={`M ${posterWidth - 60} ${posterHeight - 30} L ${posterWidth - 30} ${posterHeight - 30} L ${posterWidth - 30} ${posterHeight - 60} M ${posterWidth - 48} ${posterHeight - 38} L ${posterWidth - 38} ${posterHeight - 38} L ${posterWidth - 38} ${posterHeight - 48}`}
                  fill="none"
                  stroke={theme.borderOuter}
                  strokeWidth="2"
                />
              </svg>
            )}

            {/* Poster Title Block */}
            <div
              style={{
                position: 'absolute',
                top: `${outerPad + 26}px`,
                left: `${rootCenterX}px`,
                transform: 'translateX(-50%)',
                width: '760px',
                maxWidth: `${posterWidth - 80}px`,
              }}
              className="flex flex-col items-center justify-start px-6 text-center"
            >
              <h1
                className="font-heritage text-3xl sm:text-4xl font-bold tracking-tight"
                style={{ color: theme.titleColor, textWrap: 'balance' }}
              >
                {doc.design.treeTitle || 'شجرة العائلة'}
              </h1>
              {doc.design.treeSubtitle && (
                <p
                  className="mt-2 text-sm font-medium"
                  style={{ color: theme.subtitleColor }}
                >
                  {doc.design.treeSubtitle}
                </p>
              )}
              <div className="mt-4 flex items-center gap-3">
                <span
                  className="h-px w-20"
                  style={{ backgroundColor: theme.ornamentColor }}
                />
                <span
                  className="h-2 w-2 rotate-45 border"
                  style={{ borderColor: theme.ornamentColor }}
                />
                <span
                  className="h-px w-20"
                  style={{ backgroundColor: theme.ornamentColor }}
                />
              </div>
            </div>

            {/* Tree Diagram Layer */}
            <div
              style={{
                position: 'absolute',
                left: `${treeOffsetX}px`,
                top: `${treeOffsetY}px`,
                width: `${layout.bounds.width}px`,
                height: `${layout.bounds.height}px`,
              }}
            >
              <svg
                aria-hidden="true"
                width={layout.bounds.width}
                height={layout.bounds.height}
                className="pointer-events-none absolute inset-0 overflow-visible"
              >
                {layout.parentChildLinks.map((link) => {
                  const isRelated =
                    link.parentId === selectedMemberId || link.childId === selectedMemberId;
                  return (
                    <path
                      key={link.id}
                      d={link.path}
                      fill="none"
                      stroke={isRelated ? theme.cardSelectedBorder : theme.connectorColor}
                      strokeWidth={isRelated ? 2.6 : 1.9}
                      strokeLinecap="round"
                      className="transition-colors duration-150"
                    />
                  );
                })}

                {layout.marriageLinks.map((m) => {
                  const isHighlighted =
                    m.leftId === selectedMemberId || m.rightId === selectedMemberId;
                  const strokeColor = isHighlighted
                    ? theme.cardSelectedBorder
                    : theme.marriageColor;
                  return (
                    <g key={m.id}>
                      {m.path ? (
                        <path
                          d={m.path}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth={isHighlighted ? 3 : 2.5}
                        />
                      ) : (
                        <line
                          x1={m.x1}
                          y1={m.y1}
                          x2={m.x2}
                          y2={m.y2}
                          stroke={strokeColor}
                          strokeWidth={isHighlighted ? 3 : 2.5}
                        />
                      )}
                      <circle
                        cx={m.midX}
                        cy={m.midY}
                        r="5"
                        fill={theme.canvasBg}
                        stroke={strokeColor}
                        strokeWidth={isHighlighted ? 2.2 : 1.8}
                      />
                    </g>
                  );
                })}
              </svg>

              {layout.nodes.map((node) => {
                const m = node.member;
                const isSelected = node.isSpouseReference
                  ? node.targetMemberId === selectedMemberId
                  : m.id === selectedMemberId;
                const accent = m.gender === 'male' ? theme.maleAccent : theme.femaleAccent;
                const isMedallion = doc.design.cardStyle === 'medallion';
                const isMinimal = doc.design.cardStyle === 'minimal';

                const dateText =
                  doc.design.showDates && (m.birthYear || m.deathYear)
                    ? `${m.birthYear || '؟'} – ${m.deathYear || 'حاضر'}`
                    : '';
                const motherName = m.motherId ? doc.members[m.motherId]?.name : undefined;

                const metaParts: string[] = [];
                if (doc.design.showTitles && m.title) metaParts.push(m.title);
                if (doc.design.showCities && m.city) metaParts.push(m.city);

                const ariaLabelParts = [m.name];
                if (node.isSpouseReference && node.branchLabel) {
                  ariaLabelParts.push(node.branchLabel);
                }
                if (motherName) ariaLabelParts.push(`الأم: ${motherName}`);
                if (m.title) ariaLabelParts.push(m.title);
                if (dateText) ariaLabelParts.push(dateText);
                if (node.generation > 0) ariaLabelParts.push(`الجيل ${node.generation}`);

                const hasPartnerJump =
                  !node.isSpouseReference &&
                  Boolean(node.jumpToPartnerNodeKey && node.partnerName);

                return (
                  <div
                    key={node.nodeKey}
                    style={{
                      position: 'absolute',
                      left: `${node.x}px`,
                      top: `${node.y}px`,
                      width: `${node.width}px`,
                      height: `${node.height}px`,
                    }}
                  >
                    <button
                      type="button"
                      data-testid={
                        node.isSpouseReference
                          ? `tree-ref-node-${node.referenceHostId}-${m.id}`
                          : `tree-node-${m.id}`
                      }
                      aria-label={ariaLabelParts.join(' — ')}
                      aria-pressed={isSelected}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (suppressNextClickRef.current) return;
                        if (node.isSpouseReference && node.targetMemberId) {
                          onSelectMember(node.targetMemberId, true);
                          focusNodeByKey(node.targetMemberId);
                          return;
                        }
                        onSelectMember(m.id);
                      }}
                      style={{
                        backgroundColor: node.isSpouseReference
                          ? theme.canvasSurface
                          : theme.cardBg,
                        borderColor: isSelected
                          ? theme.cardSelectedBorder
                          : node.isSpouseReference
                          ? theme.marriageColor
                          : theme.cardBorder,
                        borderStyle: node.isSpouseReference ? 'dashed' : 'solid',
                        borderWidth: node.isSpouseReference ? '1.5px' : '1px',
                        color: theme.textPrimary,
                        boxShadow: isSelected
                          ? `0 0 0 2px ${theme.cardSelectedBorder}, 0 8px 20px rgba(0,0,0,0.12)`
                          : '0 2px 8px rgba(0,0,0,0.04)',
                      }}
                      className={`group relative flex h-full w-full flex-col items-center justify-center text-center transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E4D3B] ${
                        isMedallion
                          ? 'rounded-2xl px-2.5 py-2'
                          : isMinimal
                          ? 'rounded px-2.5 py-1.5'
                          : 'rounded-xl px-2.5 py-2'
                      } ${hasPartnerJump ? 'pb-6' : ''}`}
                    >
                      {isMedallion ? (
                        <div
                          className="mb-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 font-heritage text-lg font-bold"
                          style={{
                            backgroundColor: theme.canvasSurface,
                            borderColor: accent,
                            color: accent,
                          }}
                        >
                          {m.name.trim().charAt(0)}
                        </div>
                      ) : isMinimal ? (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 top-0 h-[3px] rounded-t"
                          style={{ backgroundColor: accent }}
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="mb-1.5 block h-0.5 w-12 rounded-full opacity-75"
                          style={{ backgroundColor: accent }}
                        />
                      )}

                      <span
                        className="font-heritage text-[14.5px] font-bold leading-snug line-clamp-3 w-full"
                        style={{ color: theme.textPrimary }}
                      >
                        {m.name}
                      </span>

                      {motherName && (
                        <span
                          data-testid={`tree-mother-${m.id}`}
                          className="mt-1 text-[10.5px] font-medium leading-tight truncate w-full"
                          style={{ color: theme.textSecondary }}
                        >
                          الأم: {motherName}
                        </span>
                      )}

                      {node.isSpouseReference && node.branchLabel && (
                        <span
                          className="mt-1 text-[11px] font-medium leading-tight truncate w-full"
                          style={{ color: theme.marriageColor }}
                        >
                          {node.branchLabel} ↗
                        </span>
                      )}

                      {metaParts.length > 0 && (
                        <span
                          className="mt-1 text-[11px] leading-tight truncate w-full"
                          style={{ color: theme.textSecondary }}
                        >
                          {metaParts.join(' · ')}
                        </span>
                      )}

                      {dateText && (
                        <span
                          className="mt-1 font-tabular text-[10.5px] font-medium tabular-nums"
                          style={{ color: accent }}
                        >
                          {dateText}
                        </span>
                      )}
                    </button>

                    {hasPartnerJump && node.jumpToPartnerNodeKey && node.jumpToPartnerId && (
                      <button
                        type="button"
                        data-testid={`tree-partner-jump-${m.id}`}
                        aria-label={`الانتقال إلى ${node.partnerName}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (suppressNextClickRef.current) return;
                          onSelectMember(node.jumpToPartnerId!, true);
                          focusNodeByKey(node.jumpToPartnerNodeKey!);
                        }}
                        style={{
                          color: theme.marriageColor,
                          backgroundColor: theme.canvasSurface,
                          borderColor: theme.cardBorder,
                        }}
                        className="absolute bottom-1.5 left-1/2 -translate-x-1/2 z-10 max-w-[154px] truncate rounded-md border px-2 py-0.5 text-[10.5px] font-medium leading-tight cursor-pointer hover:opacity-90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#1E4D3B]"
                      >
                        مع {node.partnerName} ↙
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Poster Footer */}
            <div
              style={{
                position: 'absolute',
                bottom: '36px',
                left: `${rootCenterX}px`,
                transform: 'translateX(-50%)',
                width: '760px',
                maxWidth: `${posterWidth - 80}px`,
                color: theme.subtitleColor,
              }}
              className="flex items-center justify-center px-6 text-center text-xs"
            >
              <span>
                {doc.design.founderNote} · {layout.stats.totalMembers} فرداً · {layout.stats.generations} أجيال
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
