import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_FAMILY_TREE, createFreshFamilyTree } from '../data/seedFamily';
import { computeTreeLayout } from './treeLayout';
import { addChildMember } from './familyActions';

function hasOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }
): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

test('computeTreeLayout counts 99 family members while showing outside-family spouses and 4 reference cards', () => {
  const layout = computeTreeLayout(SEED_FAMILY_TREE);
  assert.equal(layout.stats.totalMembers, 99);
  assert.equal(layout.nodes.filter((n) => !n.isSpouseReference && !n.isSpouseOnly).length, 99);
  assert.equal(layout.nodes.filter((n) => n.isSpouseOnly).length, 4);
  assert.equal(layout.nodes.filter((n) => n.isSpouseReference).length, 4);
  assert.equal(layout.nodes.length, 107);
  assert.equal(layout.stats.generations, 4);
  assert.equal(layout.parentChildLinks.length, 98);
  assert.equal(layout.marriageLinks.length, 8);

  const mousaNode = layout.nodes.find((n) => n.nodeKey === 'm_mousa');
  const shafiqaNode = layout.nodes.find((n) => n.nodeKey === 'm_shafiqa');
  const hafizaNode = layout.nodes.find((n) => n.nodeKey === 'm_hafiza');
  const firstGenerationChild = layout.nodes.find((n) => n.nodeKey === 'm_alsadiq');
  const tariqWife = layout.nodes.find((n) => n.nodeKey === 'm_tariq_wife_mahd');
  assert.ok(mousaNode && shafiqaNode && hafizaNode && firstGenerationChild && tariqWife);
  assert.equal(mousaNode.generation, 0);
  assert.equal(firstGenerationChild.generation, 1);
  assert.equal(tariqWife.member.name, 'هند');
  assert.ok(mousaNode.y < shafiqaNode.y && mousaNode.y < hafizaNode.y);
  assert.ok(firstGenerationChild.y - (shafiqaNode.y + shafiqaNode.height) >= 180);
  assert.deepEqual(
    [1, 2, 3, 4].map((generation) =>
      layout.nodes.filter(
        (n) => n.generation === generation && !n.isSpouseReference && !n.isSpouseOnly
      ).length
    ),
    [14, 42, 40, 2]
  );

  // Check Option 3 reference cards & target bloodline cards for all 4 intra-family couples
  const expectedPairs = [
    { host: 'm_almuneer_osama', wife: 'm_saeed_mervat', branch: 'فرع محمد سعيد' },
    { host: 'm_sayed_magdy', wife: 'm_fathi_naglaa', branch: 'فرع محمد فتحي' },
    { host: 'm_sayed_ayman', wife: 'm_fathi_reda', branch: 'فرع محمد فتحي' },
    { host: 'm_saeed_ezzat', wife: 'm_fathi_marwa', branch: 'فرع محمد فتحي' },
  ];
  for (const pair of expectedPairs) {
    const refNode = layout.nodes.find(
      (n) => n.isSpouseReference && n.referenceHostId === pair.host && n.targetMemberId === pair.wife
    );
    const bloodlineNode = layout.nodes.find(
      (n) => !n.isSpouseReference && n.member.id === pair.wife
    );
    assert.ok(refNode, `Expected reference node for ${pair.host} -> ${pair.wife}`);
    assert.equal(refNode.branchLabel, pair.branch);
    assert.ok(bloodlineNode, `Expected bloodline node for ${pair.wife}`);
    assert.equal(bloodlineNode.jumpToPartnerId, pair.host);
    assert.equal(bloodlineNode.jumpToPartnerNodeKey, refNode.nodeKey);
  }

  for (let i = 0; i < layout.nodes.length; i++) {
    for (let j = i + 1; j < layout.nodes.length; j++) {
      assert.equal(
        hasOverlap(layout.nodes[i], layout.nodes[j]),
        false,
        `Nodes ${layout.nodes[i].member.name} and ${layout.nodes[j].member.name} overlapped in vertical mode`
      );
    }
  }
});

test('computeTreeLayout counts 99 family members and shows spouse and reference cards in horizontal RTL mode', () => {
  const horizontalDoc = {
    ...SEED_FAMILY_TREE,
    design: {
      ...SEED_FAMILY_TREE.design,
      layoutDirection: 'horizontal' as const,
      cardStyle: 'medallion' as const,
      connectorStyle: 'orthogonal' as const,
    },
  };
  const layout = computeTreeLayout(horizontalDoc);
  assert.equal(layout.stats.totalMembers, 99);
  assert.equal(layout.nodes.filter((n) => n.isSpouseOnly).length, 4);
  assert.equal(layout.nodes.length, 107);
  assert.equal(layout.stats.generations, 4);
  assert.equal(layout.marriageLinks.length, 8);

  const rootNode = layout.nodes.find((n) => n.nodeKey === horizontalDoc.rootId);
  const lastGenerationNode = layout.nodes.find((n) => n.generation === 4);
  assert.ok(rootNode && lastGenerationNode);
  assert.ok(rootNode.x > lastGenerationNode.x);

  for (let i = 0; i < layout.nodes.length; i++) {
    for (let j = i + 1; j < layout.nodes.length; j++) {
      assert.equal(
        hasOverlap(layout.nodes[i], layout.nodes[j]),
        false,
        `Nodes ${layout.nodes[i].member.name} and ${layout.nodes[j].member.name} overlapped in horizontal mode`
      );
    }
  }
});

test('computeTreeLayout handles single-founder fresh tree cleanly', () => {
  const fresh = createFreshFamilyTree('سليمان الراشد', 'شجرة آل راشد');
  const layout = computeTreeLayout(fresh);
  assert.equal(layout.nodes.length, 1);
  assert.equal(layout.stats.generations, 0);
  assert.equal(layout.parentChildLinks.length, 0);

  const added = addChildMember(fresh, fresh.rootId, {
    name: 'محمد سليمان',
    gender: 'male',
    birthYear: '1980',
  });
  assert.equal(added.ok, true);
  const updatedLayout = computeTreeLayout(added.doc);
  assert.equal(updatedLayout.nodes.length, 2);
  assert.equal(updatedLayout.stats.generations, 1);
  assert.equal(updatedLayout.parentChildLinks.length, 1);
});
