// Decision 0087, T6: FNV-1a of each of many short keys, taken one by one.
function hash(key: string): number {
  let h = 0x811c9dc5 | 0;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h;
}

export function short(text: string): number {
  let all = 0;
  for (const key of text.split("\n")) all = (Math.imul(all, 31) + hash(key)) | 0;
  return all;
}
