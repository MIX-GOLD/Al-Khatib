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

test('computeTreeLayout counts 107 family members and displays supplied spouses without overlap', () => {
  const layout = computeTreeLayout(SEED_FAMILY_TREE);
  assert.equal(layout.stats.totalMembers, 107);
  assert.equal(layout.nodes.filter((n) => !n.isSpouseReference && !n.isSpouseOnly).length, 107);
  assert.equal(layout.nodes.filter((n) => n.isSpouseOnly).length, 22);
  assert.equal(layout.nodes.filter((n) => n.isSpouseReference).length, 5);
  assert.equal(layout.nodes.length, 134);
  assert.equal(layout.stats.generations, 4);
  assert.equal(layout.parentChildLinks.length, 106);
  assert.equal(layout.marriageLinks.length, 27);

  const mousaNode = layout.nodes.find((n) => n.nodeKey === 'm_mousa');
  const shafiqaNode = layout.nodes.find((n) => n.nodeKey === 'm_shafiqa');
  const hafizaNode = layout.nodes.find((n) => n.nodeKey === 'm_hafiza');
  const firstGenerationChild = layout.nodes.find((n) => n.nodeKey === 'm_alsadiq');
  const tariqWife = layout.nodes.find(
    (n) => n.isSpouseReference && n.referenceHostId === 'm_almuneer_tariq' && n.targetMemberId === 'm_sayed_hend'
  );
  assert.ok(mousaNode && shafiqaNode && hafizaNode && firstGenerationChild && tariqWife);
  assert.equal(mousaNode.member.name, 'الشيخ موسى محمد سليمان');
  assert.equal(mousaNode.generation, 0);
  assert.equal(firstGenerationChild.generation, 1);
  const expectedLifeDates = [
    { id: 'm_mousa', birthYear: '1887', deathYear: '1968' },
    { id: 'm_almuneer', birthYear: '1917', deathYear: '1980' },
    { id: 'm_alameer', birthYear: '1921', deathYear: '1986' },
    { id: 'm_alsadiq', birthYear: '1926', deathYear: '2003' },
    { id: 'm_fathi', birthYear: '1931', deathYear: '2017' },
    { id: 'm_saeed', birthYear: '1934', deathYear: '2007' },
    { id: 'm_sayed', birthYear: '1923', deathYear: '2013' },
    { id: 'm_altahir', birthYear: '1937', deathYear: '2010' },
    { id: 'm_salma', birthYear: '1914', deathYear: '1982' },
    { id: 'm_naima', birthYear: '1916', deathYear: '1980' },
    { id: 'm_sayeda', birthYear: '1918', deathYear: '2007' },
    { id: 'm_fatima', birthYear: '1920', deathYear: '2020' },
    { id: 'm_suad', birthYear: '1941', deathYear: '2022' },
    { id: 'm_zainab', birthYear: '1945', deathYear: '2016' },
    { id: 'm_fathia', birthYear: '1929', deathYear: '1979' },
  ];
  for (const expected of expectedLifeDates) {
    const member = SEED_FAMILY_TREE.members[expected.id];
    assert.equal(member.birthYear, expected.birthYear, `${member.name} birth year`);
    assert.equal(member.deathYear, expected.deathYear, `${member.name} death year`);
  }
  assert.equal(SEED_FAMILY_TREE.design.showDates, true);
  assert.deepEqual(SEED_FAMILY_TREE.members.m_mousa.childrenIds.slice(7), [
    'm_salma',
    'm_naima',
    'm_sayeda',
    'm_fatima',
    'm_fathia',
    'm_suad',
    'm_zainab',
  ]);
  const daughterIds = SEED_FAMILY_TREE.members.m_mousa.childrenIds.slice(7);
  const daughterNodes = daughterIds.map(
    (id) => layout.nodes.find((node) => node.nodeKey === id)!
  );
  assert.ok(daughterNodes.every((node) => node.x === daughterNodes[0].x));
  assert.ok(daughterNodes.every((node, index) => index === 0 || node.y > daughterNodes[index - 1].y));
  assert.ok(
    daughterNodes.every(
      (node) =>
        node.x >= layout.bounds.minX &&
        node.y >= layout.bounds.minY &&
        node.x + node.width <= layout.bounds.maxX &&
        node.y + node.height <= layout.bounds.maxY
    )
  );
  const daughterLinks = layout.parentChildLinks.filter(
    (link) => link.parentId === 'm_mousa' && daughterIds.includes(link.childId)
  );
  assert.equal(daughterLinks.length, daughterIds.length);
  daughterLinks.forEach((link, index) => {
    const daughter = daughterNodes[index];
    const branchY = daughter.y + daughter.height / 2;
    const endpoint = `L ${daughter.x} ${branchY}`;
    assert.ok(link.path.endsWith(endpoint), 'The connector should meet the left edge of each daughter card.');
    const spine = link.path
      .slice(0, -endpoint.length)
      .trimEnd()
      .match(new RegExp(`L (-?\\d+(?:\\.\\d+)?) ${branchY}$`));
    assert.ok(spine && Number(spine[1]) < daughter.x, 'The connector spine should be left of the daughter column.');
  });
  const sonNodes = SEED_FAMILY_TREE.members.m_mousa.childrenIds
    .slice(0, 7)
    .map((id) => layout.nodes.find((node) => node.nodeKey === id)!);
  assert.ok(
    daughterNodes[0].x + daughterNodes[0].width < Math.min(...sonNodes.map((node) => node.x)),
    'The vertical daughter column should be at the left edge of the root children, not in the middle.'
  );
  assert.ok(sonNodes.every((node) => node.y === sonNodes[0].y));
  assert.equal(tariqWife.member.name, 'هند');
  assert.equal(tariqWife.member.parentId, 'm_sayed');
  assert.ok(mousaNode.y < shafiqaNode.y && mousaNode.y < hafizaNode.y);
  assert.ok(firstGenerationChild.y - (shafiqaNode.y + shafiqaNode.height) >= 180);
  const suppliedWives = [
    { id: 'm_saeed_wife_sayeda_suad', name: 'سيدة السيد (سعاد)', partnerId: 'm_saeed' },
    { id: 'm_almuneer_wife_fada_othman', name: 'فضة عثمان', partnerId: 'm_almuneer' },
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
    { id: 'm_alameer_ashraf_wife_sofi', name: 'صوفي', partnerId: 'm_alameer_ashraf' },
    { id: 'm_alameer_ashraf_wife_eva', name: 'ايڤا', partnerId: 'm_alameer_ashraf' },
    { id: 'm_alameer_ehab_wife_fadwi', name: 'فدوي', partnerId: 'm_alameer_ehab' },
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
  assert.deepEqual(SEED_FAMILY_TREE.members.m_fathi.childrenIds.slice(0, 3), [
    'm_fathi_abeer',
    'm_fathi_reem',
    'm_fathi_rafaa',
  ]);
  assert.equal(SEED_FAMILY_TREE.members.m_fathi_reem.parentId, 'm_fathi');
  assert.equal(SEED_FAMILY_TREE.members.m_fathi_reem.name, 'ريم');
  assert.equal(SEED_FAMILY_TREE.members.m_fathi_rafaa.name, 'رفاه');
  assert.deepEqual(SEED_FAMILY_TREE.members.m_alsadiq_hany.childrenIds, ['m_hany_reenad', 'm_hany_eyad']);
  assert.equal(SEED_FAMILY_TREE.members.m_hany_reenad.name, 'ريناد');
  assert.equal(SEED_FAMILY_TREE.members.m_hany_reenad.parentId, 'm_alsadiq_hany');
  assert.equal(SEED_FAMILY_TREE.members.m_hany_eyad.name, 'اياد');
  assert.equal(SEED_FAMILY_TREE.members.m_hany_eyad.parentId, 'm_alsadiq_hany');
  assert.ok(
    layout.marriageLinks.some(
      (link) =>
        (link.leftId === 'm_almuneer_tariq' && link.rightId === 'm_sayed_hend') ||
        (link.leftId === 'm_sayed_hend' && link.rightId === 'm_almuneer_tariq')
      ),
    'Expected a visible marriage link between Tareq and Hind'
  );
  assert.equal(SEED_FAMILY_TREE.members.m_sayed_hend.spouseId, 'm_almuneer_tariq');
  assert.deepEqual(SEED_FAMILY_TREE.members.m_almuneer_tariq.spouseIds, ['m_sayed_hend']);
  assert.deepEqual(
    [1, 2, 3, 4].map((generation) =>
      layout.nodes.filter(
        (n) => n.generation === generation && !n.isSpouseReference && !n.isSpouseOnly
      ).length
    ),
    [14, 43, 47, 2]
  );

  const ashraf = SEED_FAMILY_TREE.members.m_alameer_ashraf;
  assert.equal(ashraf.name, 'أشرف موسى');
  assert.deepEqual(ashraf.spouseIds, ['m_alameer_ashraf_wife_sofi', 'm_alameer_ashraf_wife_eva']);
  assert.deepEqual(ashraf.childrenIds, [
    'm_alameer_ashraf_lamia',
    'm_alameer_ashraf_rami',
    'm_alameer_ashraf_donia',
  ]);
  assert.equal(SEED_FAMILY_TREE.members.m_alameer_ashraf_lamia.motherId, 'm_alameer_ashraf_wife_sofi');
  assert.equal(SEED_FAMILY_TREE.members.m_alameer_ashraf_rami.motherId, 'm_alameer_ashraf_wife_eva');
  assert.equal(SEED_FAMILY_TREE.members.m_alameer_ashraf_donia.motherId, 'm_alameer_ashraf_wife_eva');
  assert.equal(SEED_FAMILY_TREE.members.m_alameer_ehab_mahinar.motherId, undefined);
  for (const [childId, motherId] of [
    ['m_alameer_ashraf_lamia', 'm_alameer_ashraf_wife_sofi'],
    ['m_alameer_ashraf_rami', 'm_alameer_ashraf_wife_eva'],
    ['m_alameer_ashraf_donia', 'm_alameer_ashraf_wife_eva'],
  ]) {
    const childLink = layout.parentChildLinks.find((link) => link.childId === childId);
    const marriage = layout.marriageLinks.find(
      (link) =>
        (link.leftId === 'm_alameer_ashraf' && link.rightId === motherId) ||
        (link.rightId === 'm_alameer_ashraf' && link.leftId === motherId)
    );
    assert.ok(childLink && marriage);
    assert.equal(childLink.motherId, motherId);
    assert.ok(childLink.path.startsWith(`M ${marriage.midX} ${marriage.midY}`));
  }
  const ashrafCard = layout.nodes.find((n) => n.member.id === ashraf.id)!;
  for (const wifeId of ashraf.spouseIds!) {
    const wifeCard = layout.nodes.find((n) => n.member.id === wifeId)!;
    assert.equal(ashrafCard.y, wifeCard.y);
    assert.equal(ashrafCard.height, wifeCard.height);
    assert.equal(ashrafCard.width, wifeCard.width);
  }
  assert.deepEqual(SEED_FAMILY_TREE.members.m_alameer_ehab.childrenIds, [
    'm_alameer_ehab_mahinar',
    'm_alameer_ehab_ajiad',
  ]);
  assert.equal(SEED_FAMILY_TREE.members.m_alameer_ehab_ajiad.gender, 'male');

  // Check reference cards and target bloodline cards for all 5 intra-family couples
  const expectedPairs = [
    { host: 'm_almuneer_osama', wife: 'm_saeed_mervat', branch: 'فرع محمد سعيد' },
    { host: 'm_sayed_magdy', wife: 'm_fathi_naglaa', branch: 'فرع محمد فتحي' },
    { host: 'm_sayed_ayman', wife: 'm_fathi_reda', branch: 'فرع محمد فتحي' },
    { host: 'm_saeed_ezzat', wife: 'm_fathi_marwa', branch: 'فرع محمد فتحي' },
    { host: 'm_almuneer_tariq', wife: 'm_sayed_hend', branch: 'فرع محمد السيد' },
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

test('computeTreeLayout counts 107 family members and shows spouse and reference cards in horizontal RTL mode', () => {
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
  assert.equal(layout.stats.totalMembers, 107);
  assert.equal(layout.nodes.filter((n) => n.isSpouseOnly).length, 22);
  assert.equal(layout.nodes.filter((n) => n.isSpouseReference).length, 5);
  assert.equal(layout.nodes.length, 134);
  assert.equal(layout.stats.generations, 4);
  assert.equal(layout.marriageLinks.length, 27);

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
