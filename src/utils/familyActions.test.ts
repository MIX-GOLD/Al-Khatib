import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_FAMILY_TREE } from '../data/seedFamily';
import {
  addChildMember,
  addRootParentMember,
  addSpouseMember,
  deleteMemberSafely,
  getMemberGenerationMap,
  getMemberSpouseIds,
  updateMemberDetails,
  validateImportedTreeJson,
} from './familyActions';

test('addChildMember validates empty name and invalid years', () => {
  const badName = addChildMember(SEED_FAMILY_TREE, 'm_almuneer', {
    name: ' ',
    gender: 'male',
  });
  assert.equal(badName.ok, false);
  assert.ok(badName.error);

  const badYears = addChildMember(SEED_FAMILY_TREE, 'm_almuneer', {
    name: 'يوسف محمد المنير',
    gender: 'male',
    birthYear: '2010',
    deathYear: '2000',
  });
  assert.equal(badYears.ok, false);
  assert.ok(badYears.error);
});

test('addChildMember attaches child to bloodline spouse when triggered from spouse node', () => {
  const res = addChildMember(SEED_FAMILY_TREE, 'm_shafiqa', {
    name: 'إبراهيم',
    gender: 'male',
    birthYear: '1970',
  });
  assert.equal(res.ok, true);
  assert.ok(res.newMemberId);
  assert.equal(res.doc.members[res.newMemberId!].parentId, 'm_mousa');
  assert.ok(res.doc.members['m_mousa'].childrenIds.includes(res.newMemberId!));
});

test('addSpouseMember supports adding multiple spouses to a member', () => {
  assert.deepEqual(getMemberSpouseIds(SEED_FAMILY_TREE.members['m_mousa']), [
    'm_shafiqa',
    'm_hafiza',
  ]);

  const res1 = addSpouseMember(SEED_FAMILY_TREE, 'm_almuneer', {
    name: 'آمنة',
    gender: 'female',
  });
  assert.equal(res1.ok, true);
  assert.ok(res1.newMemberId);

  const res2 = addSpouseMember(res1.doc, 'm_almuneer', {
    name: 'خديجة',
    gender: 'female',
  });
  assert.equal(res2.ok, true);
  assert.equal(getMemberSpouseIds(res2.doc.members['m_almuneer']).length, 3);
});

test('addRootParentMember shifts root upward and updates generations', () => {
  const res = addRootParentMember(SEED_FAMILY_TREE, {
    name: 'الجد الخطيب الكبير',
    gender: 'male',
    birthYear: '1888',
  });
  assert.equal(res.ok, true);
  assert.ok(res.newMemberId);
  assert.equal(res.doc.rootId, res.newMemberId);
  assert.equal(res.doc.members['m_mousa'].parentId, res.newMemberId);

  const gens = getMemberGenerationMap(res.doc);
  assert.equal(gens[res.newMemberId!], 1);
  assert.equal(gens['m_mousa'], 2);
  assert.equal(gens['m_shafiqa'], 2);
  assert.equal(gens['m_hafiza'], 2);
  assert.equal(gens['m_almuneer'], 3);
});

test('updateMemberDetails updates fields and deleteMemberSafely prevents deleting root', () => {
  const updated = updateMemberDetails(SEED_FAMILY_TREE, 'm_almuneer', {
    name: 'محمد المنير الخطيب',
    title: 'الابن الأكبر',
    gender: 'male',
    birthYear: '1960',
  });
  assert.equal(updated.ok, true);
  assert.equal(updated.doc.members['m_almuneer'].title, 'الابن الأكبر');

  const delRoot = deleteMemberSafely(updated.doc, updated.doc.rootId);
  assert.equal(delRoot.ok, false);

  const delSpouse = deleteMemberSafely(updated.doc, 'm_hafiza');
  assert.equal(delSpouse.ok, true);
  assert.equal(delSpouse.doc.members['m_hafiza'], undefined);
  assert.deepEqual(getMemberSpouseIds(delSpouse.doc.members['m_mousa']), ['m_shafiqa']);
});

test('validateImportedTreeJson accepts valid document and rejects malformed JSON', () => {
  const valid = validateImportedTreeJson(JSON.stringify(SEED_FAMILY_TREE));
  assert.equal(valid.ok, true);

  const invalid = validateImportedTreeJson('{"foo":"bar"}');
  assert.equal(invalid.ok, false);
});
