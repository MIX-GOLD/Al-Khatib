import { FamilyMember, FamilyTreeDocument, Gender, TreeDesignConfig } from '../types/family';

export interface MemberInput {
  name: string;
  title?: string;
  gender: Gender;
  birthYear?: string;
  deathYear?: string;
  city?: string;
  bio?: string;
}

export interface ActionResult {
  ok: boolean;
  doc: FamilyTreeDocument;
  newMemberId?: string;
  error?: string;
}

function generateId(prefix = 'm'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const time = Date.now().toString(36).slice(-4);
  return `${prefix}_${time}_${rand}`;
}

export function getMemberSpouseIds(member: FamilyMember): string[] {
  const list: string[] = [];
  if (Array.isArray(member.spouseIds)) {
    for (const sid of member.spouseIds) {
      if (sid && !list.includes(sid)) list.push(sid);
    }
  }
  if (member.spouseId && !list.includes(member.spouseId)) {
    list.push(member.spouseId);
  }
  return list;
}

export function validateMemberInput(input: MemberInput): string | null {
  if (!input.name || input.name.trim().length < 2) {
    return 'يرجى إدخال اسم الفرد (حرفان على الأقل).';
  }
  const birth = input.birthYear?.trim();
  const death = input.deathYear?.trim();
  if (birth && !/^\d{3,4}$/.test(birth)) {
    return 'يرجى إدخال سنة الميلاد بصيغة رقمية صحيحة (مثال: 1985).';
  }
  if (death && !/^\d{3,4}$/.test(death)) {
    return 'يرجى إدخال سنة الوفاة بصيغة رقمية صحيحة (مثال: 2020).';
  }
  if (birth && death && Number(death) < Number(birth)) {
    return 'سنة الوفاة يجب أن تكون بعد سنة الميلاد.';
  }
  return null;
}

/**
 * Resolves the bloodline parent ID when adding a child to either a bloodline member or their spouse.
 */
function resolveBloodlineParentId(doc: FamilyTreeDocument, targetId: string): string {
  const target = doc.members[targetId];
  if (!target) return targetId;
  const spouseIds = getMemberSpouseIds(target);
  if (targetId !== doc.rootId && !target.parentId && spouseIds.length > 0) {
    const spouse = doc.members[spouseIds[0]];
    if (spouse && (spouse.id === doc.rootId || spouse.parentId !== null || spouse.childrenIds.length > 0)) {
      return spouse.id;
    }
  }
  return targetId;
}

export function addChildMember(
  doc: FamilyTreeDocument,
  parentId: string,
  input: MemberInput
): ActionResult {
  const err = validateMemberInput(input);
  if (err) return { ok: false, doc, error: err };

  const actualParentId = resolveBloodlineParentId(doc, parentId);
  const parent = doc.members[actualParentId];
  if (!parent) {
    return { ok: false, doc, error: 'تعذر العثور على الوالد المحدد.' };
  }

  const newId = generateId('m');
  const newMember: FamilyMember = {
    id: newId,
    name: input.name.trim(),
    title: input.title?.trim() || '',
    gender: input.gender,
    birthYear: input.birthYear?.trim() || '',
    deathYear: input.deathYear?.trim() || '',
    city: input.city?.trim() || '',
    bio: input.bio?.trim() || '',
    parentId: actualParentId,
    spouseId: null,
    spouseIds: [],
    childrenIds: [],
  };

  return {
    ok: true,
    newMemberId: newId,
    doc: {
      ...doc,
      members: {
        ...doc.members,
        [actualParentId]: {
          ...parent,
          childrenIds: [...parent.childrenIds, newId],
        },
        [newId]: newMember,
      },
    },
  };
}

export function addSpouseMember(
  doc: FamilyTreeDocument,
  partnerId: string,
  input: MemberInput
): ActionResult {
  const err = validateMemberInput(input);
  if (err) return { ok: false, doc, error: err };

  const partner = doc.members[partnerId];
  if (!partner) {
    return { ok: false, doc, error: 'تعذر العثور على الفرد المحدد.' };
  }

  const existingSpouses = getMemberSpouseIds(partner).filter((sid) => Boolean(doc.members[sid]));
  const newId = generateId('m');
  const newMember: FamilyMember = {
    id: newId,
    name: input.name.trim(),
    title: input.title?.trim() || '',
    gender: input.gender,
    birthYear: input.birthYear?.trim() || '',
    deathYear: input.deathYear?.trim() || '',
    city: input.city?.trim() || '',
    bio: input.bio?.trim() || '',
    parentId: null,
    spouseId: partnerId,
    spouseIds: [partnerId],
    childrenIds: [],
  };

  return {
    ok: true,
    newMemberId: newId,
    doc: {
      ...doc,
      members: {
        ...doc.members,
        [partnerId]: {
          ...partner,
          spouseId: partner.spouseId || newId,
          spouseIds: [...existingSpouses, newId],
        },
        [newId]: newMember,
      },
    },
  };
}

export function addRootParentMember(
  doc: FamilyTreeDocument,
  input: MemberInput
): ActionResult {
  const err = validateMemberInput(input);
  if (err) return { ok: false, doc, error: err };

  const currentRoot = doc.members[doc.rootId];
  if (!currentRoot) {
    return { ok: false, doc, error: 'الجذر الرئيسي غير موجود.' };
  }

  const newId = generateId('m');
  const newRoot: FamilyMember = {
    id: newId,
    name: input.name.trim(),
    title: input.title?.trim() || 'الجد الأعلى',
    gender: input.gender,
    birthYear: input.birthYear?.trim() || '',
    deathYear: input.deathYear?.trim() || '',
    city: input.city?.trim() || '',
    bio: input.bio?.trim() || '',
    parentId: null,
    spouseId: null,
    spouseIds: [],
    childrenIds: [doc.rootId],
  };

  return {
    ok: true,
    newMemberId: newId,
    doc: {
      ...doc,
      rootId: newId,
      members: {
        ...doc.members,
        [doc.rootId]: {
          ...currentRoot,
          parentId: newId,
        },
        [newId]: newRoot,
      },
    },
  };
}

export function updateMemberDetails(
  doc: FamilyTreeDocument,
  memberId: string,
  input: MemberInput
): ActionResult {
  const err = validateMemberInput(input);
  if (err) return { ok: false, doc, error: err };

  const existing = doc.members[memberId];
  if (!existing) {
    return { ok: false, doc, error: 'الفرد غير موجود.' };
  }

  return {
    ok: true,
    doc: {
      ...doc,
      members: {
        ...doc.members,
        [memberId]: {
          ...existing,
          name: input.name.trim(),
          title: input.title?.trim() || '',
          gender: input.gender,
          birthYear: input.birthYear?.trim() || '',
          deathYear: input.deathYear?.trim() || '',
          city: input.city?.trim() || '',
          bio: input.bio?.trim() || '',
        },
      },
    },
  };
}

export function collectSubtreeIds(
  doc: FamilyTreeDocument,
  memberId: string,
  visited = new Set<string>()
): string[] {
  if (visited.has(memberId) || !doc.members[memberId]) return [];
  visited.add(memberId);
  const member = doc.members[memberId];
  const ids = [memberId];

  for (const sid of getMemberSpouseIds(member)) {
    const spouse = doc.members[sid];
    if (spouse && spouse.parentId === null && spouse.id !== doc.rootId && spouse.childrenIds.length === 0) {
      if (!visited.has(spouse.id)) {
        visited.add(spouse.id);
        ids.push(spouse.id);
      }
    }
  }

  for (const childId of member.childrenIds) {
    ids.push(...collectSubtreeIds(doc, childId, visited));
  }
  return ids;
}

export function deleteMemberSafely(doc: FamilyTreeDocument, memberId: string): ActionResult {
  const target = doc.members[memberId];
  if (!target) {
    return { ok: false, doc, error: 'الفرد غير موجود.' };
  }

  if (memberId === doc.rootId) {
    return {
      ok: false,
      doc,
      error: 'لا يمكن حذف الجد المؤسس للشجرة. يمكنك تعديل بياناته أو إنشاء شجرة جديدة.',
    };
  }

  const nextMembers: Record<string, FamilyMember> = { ...doc.members };

  // Case 1: Target is a spouse-only node (no parentId, not root, no childrenIds directly)
  if (target.parentId === null && target.childrenIds.length === 0) {
    for (const sid of getMemberSpouseIds(target)) {
      if (nextMembers[sid]) {
        const remainingSpouses = getMemberSpouseIds(nextMembers[sid]).filter((id) => id !== memberId);
        nextMembers[sid] = {
          ...nextMembers[sid],
          spouseId: remainingSpouses[0] || null,
          spouseIds: remainingSpouses,
        };
      }
    }
    delete nextMembers[memberId];
    return { ok: true, doc: { ...doc, members: nextMembers } };
  }

  // Case 2: Bloodline member — remove from parent's childrenIds and remove subtree
  if (target.parentId && nextMembers[target.parentId]) {
    const parent = nextMembers[target.parentId];
    nextMembers[target.parentId] = {
      ...parent,
      childrenIds: parent.childrenIds.filter((cid) => cid !== memberId),
    };
  }

  const toDelete = collectSubtreeIds(doc, memberId);
  for (const id of toDelete) {
    delete nextMembers[id];
  }

  return {
    ok: true,
    doc: {
      ...doc,
      members: nextMembers,
    },
  };
}

export function updateTreeDesign(
  doc: FamilyTreeDocument,
  patch: Partial<TreeDesignConfig>
): FamilyTreeDocument {
  return {
    ...doc,
    design: {
      ...doc.design,
      ...patch,
    },
  };
}

export function getMemberGenerationMap(doc: FamilyTreeDocument): Record<string, number> {
  const map: Record<string, number> = {};
  const queue: Array<{ id: string; gen: number }> = [{ id: doc.rootId, gen: 1 }];
  const visited = new Set<string>();

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current.id)) continue;
    visited.add(current.id);
    const member = doc.members[current.id];
    if (!member) continue;

    map[member.id] = current.gen;
    for (const sid of getMemberSpouseIds(member)) {
      const spouse = doc.members[sid];
      if (spouse && spouse.parentId === null && sid !== doc.rootId && !visited.has(sid)) {
        map[sid] = current.gen;
        visited.add(sid);
      }
    }

    for (const childId of member.childrenIds) {
      queue.push({ id: childId, gen: current.gen + 1 });
    }
  }

  return map;
}

export function getGenerationArabicLabel(gen: number): string {
  const labels: Record<number, string> = {
    1: 'الجيل الأول',
    2: 'الجيل الثاني',
    3: 'الجيل الثالث',
    4: 'الجيل الرابع',
    5: 'الجيل الخامس',
    6: 'الجيل السادس',
  };
  return labels[gen] || `الجيل ${gen}`;
}

export function validateImportedTreeJson(raw: string): { ok: true; doc: FamilyTreeDocument } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw) as Partial<FamilyTreeDocument>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'صيغة الملف غير صالحة.' };
    }
    if (!parsed.rootId || !parsed.members || !parsed.members[parsed.rootId]) {
      return { ok: false, error: 'الملف لا يحتوي على جذر شجرة صحيح.' };
    }
    if (!parsed.design || typeof parsed.design.treeTitle !== 'string') {
      return { ok: false, error: 'بيانات تصميم الشجرة مفقودة في الملف.' };
    }
    return { ok: true, doc: parsed as FamilyTreeDocument };
  } catch {
    return { ok: false, error: 'تعذر قراءة ملف JSON. تأكد من سلامة الملف.' };
  }
}
