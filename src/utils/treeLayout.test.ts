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

test('computeTreeLayout counts 99 family members and displays supplied spouses without overlap', () => {
  const layout = computeTreeLayout(SEED_FAMILY_TREE);
  assert.equal(layout.stats.totalMembers, 99);
  assert.equal(layout.nodes.filter((n) => !n.isSpouseReference && !n.isSpouseOnly).length, 99);
  assert.equal(layout.nodes.filter((n) => n.isSpouseOnly).length, 20);
  assert.equal(layout.nodes.filter((n) => n.isSpouseReference).length, 4);
  assert.equal(layout.nodes.length, 123);
  assert.equal(layout.stats.generations, 4);
  assert.equal(layout.parentChildLinks.length, 98);
  assert.equal(layout.marriageLinks.length, 24);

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
  const suppliedWives = [
    { id: 'm_saeed_wife_sayeda_suad', name: 'سيدة السيد (سعاد)', partnerId: 'm_saeed' },
    { id: 'm_almuneer_wife_fada_othman', name: 'فضى عثمان', partnerId: 'm_almuneer' },
    { id: 'm_alameer_wife_amal_hafez', name: 'آمال حافظ', partnerId: 'm_alameer' },
    { id: 'm_alsadiq_wife_rajaa_khalil', name: 'رجاء خليل', partnerId: 'm_alsadiq' },
    { id: 'm_fathi_wife_fawzia_khalil', name: 'فوزية خليل', partnerId: 'm_fathi' },
    { id: 'm_altahir_wife_raeesa_taha', name: 'رئيسة طه', partnerId: 'm_altahir' },
    { id: 'm_sayed_wife_nour_alnisa_taha', name: 'نور النسا طه', partnerId: 'm_sayed' },
    { id: 'm_saeed_mortada_wife_heba', name: 'هبة', partnerId: 'm_saeed_mortada' },
    { id: 'm_sayed_hesham_wife_safaa_ragab', name: 'صفاء رجب', partnerId: 'm_sayed_hesham' },
    { id: 'm_fathi_mousa_wife_salwa_hussein', name: 'سلوى حسين', partnerId: 'm_fathi_mousa' },
    { id: 'm_almuneer_sabry_wife_nadia_issa', name: 'نادية عيسى (مصرية)', partnerId: 'm_almuneer_sabry' },
    { id: 'm_almuneer_ahmed_wife_madiha_ashour', name: 'مديحة عاشور', partnerId: 'm_almuneer_ahmed' },
    { id: 'm_alsadiq_magdy_wife_noha', name: 'نهى', partnerId: 'm_alsadiq_magdy' },
    { id: 'm_medhat_wife_abeer', name: 'عبير أحمد مغازي', partnerId: 'm_saeed_medhat' },
    { id: 'm_altahir_ghassan_wife_amani', name: 'أماني', partnerId: 'm_altahir_ghassan' },
    { id: 'm_alsadiq_yousry_wife_najwa', name: 'نجوى', partnerId: 'm_alsadiq_yousry' },
    { id: 'm_sabry_mousa_wife_mona', name: 'منى', partnerId: 'm_sabry_mousa' },
  ];
  for (const wife of suppliedWives) {
    const wifeRecord = SEED_FAMILY_TREE.members[wife.id];
    const partnerRecord = SEED_FAMILY_TREE.members[wife.partnerId];
    assert.equal(wifeRecord.name, wife.name);
    assert.ok(wifeRecord.spouseIds?.includes(wife.partnerId));
    assert.ok(partnerRecord.spouseIds?.includes(wife.id));
  }
  assert.equal(SEED_FAMILY_TREE.members.m_alameer_amani.parentId, 'm_alameer');
  assert.equal(SEED_FAMILY_TREE.members.m_alameer_amani.spouseId, null);
  assert.equal(SEED_FAMILY_TREE.members.m_altahir_nagwa.parentId, 'm_altahir');
  assert.equal(SEED_FAMILY_TREE.members.m_altahir_nagwa.spouseId, null);
  assert.equal(SEED_FAMILY_TREE.members.m_alsadiq_sohair.parentId, 'm_alsadiq');
  assert.equal(SEED_FAMILY_TREE.members.m_alsadiq_sohair.spouseId, null);
  assert.ok(
    layout.marriageLinks.some(
      (link) =>
        (link.leftId === 'm_almuneer_tariq' && link.rightId === 'm_tariq_wife_mahd') ||
        (link.leftId === 'm_tariq_wife_mahd' && link.rightId === 'm_almuneer_tariq')
    ),
    'Expected a visible marriage link between Tareq and Hind'
  );
  assert.deepEqual(
    [1, 2, 3, 4].map((generation) =>
      layout.nodes.filter(
        (n) => n.generation === generation && !n.isSpouseReference && !n.isSpouseOnly
      ).length
    ),
    [14, 42, 40, 2]
  );

  // Check reference cards and target bloodline cards for all 4 intra-family couples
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
  assert.equal(layout.nodes.filter((n) => n.isSpouseOnly).length, 20);
  assert.equal(layout.nodes.filter((n) => n.isSpouseReference).length, 4);
  assert.equal(layout.nodes.length, 123);
  assert.equal(layout.stats.generations, 4);
  assert.equal(layout.marriageLinks.length, 24);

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
