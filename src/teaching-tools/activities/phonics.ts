/** The letter sounds of the LMS phonics page, one clean sound in each file (public/phonics-sounds). */
const RECORDED = new Set('a ai ar b ch ck d e ee er f g h i ie j l m n ng o oa oi oo or ou p qu r s sh t th u ue v w x y z'.split(' '));
const SAME: Record<string, string> = { c: 'ck', k: 'ck', q: 'qu', ss: 's', ff: 'f', ll: 'l', zz: 'z' };
const PAIRS = [...RECORDED, ...Object.keys(SAME)].filter((sound) => sound.length === 2);

export const MAX_SOUNDS = 7;

export function phonicsSound(letters: string): string | undefined {
  const sound = SAME[letters] ?? letters;
  return RECORDED.has(sound) ? `/phonics-sounds/${sound}.mp3` : undefined;
}

/** "s-o-ck" is split where the teacher put the dashes; "sock" is split into its usual sounds. */
export function splitWord(word: unknown): string[] {
  const text = String(word ?? '').toLowerCase().replace(/[^a-z-]/g, '');
  if (text.includes('-')) return text.split('-').filter(Boolean).slice(0, MAX_SOUNDS);
  const parts: string[] = [];
  for (let i = 0; i < text.length && parts.length < MAX_SOUNDS;) {
    const pair = text.slice(i, i + 2), part = PAIRS.includes(pair) ? pair : text[i];
    parts.push(part);
    i += part.length;
  }
  return parts;
}
