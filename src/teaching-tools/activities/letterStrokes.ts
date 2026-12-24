/**
 * Pre-cursive letter shapes, the same ones as the LMS phonics page (app/phonics/LetterFormationStage.tsx).
 * Each letter lives in a 320-unit high space: ascender line y=62, dashed x-height line y=136, baseline y=250.
 * With a 15-unit stroke the letters sit flush between the lines.
 */
export interface StrokeDef { d: string; isDot?: boolean }
export interface PositionedStroke extends StrokeDef { offsetX: number }

export const STROKE_WIDTH = 15;
export const LINES = { ascender: 62, middle: 136, base: 250, height: 320 };

export const LETTER_STROKES: Record<string, StrokeDef[]> = {
  s: [
    {
      d: 'M 148 153 C 136 141, 96 141, 94 166 C 92 192, 152 192, 152 219 C 152 244, 102 245, 86 232',
    },
  ],
  a: [
    {
      d: 'M 152 162 C 138 142, 84 146, 84 193 C 84 240, 138 245, 152 208 L 152 144 L 152 225 C 152 239, 162 244, 174 238',
    },
  ],
  t: [
    { d: 'M 116 78 L 116 225 C 116 239, 129 244, 146 238' },
    { d: 'M 90 136 L 146 136' },
  ],
  i: [
    { d: 'M 118 144 L 118 225 C 118 239, 129 244, 142 238' },
    { d: 'M 118 106 L 118.5 106.5', isDot: true },
  ],
  p: [
    {
      d: 'M 88 144 L 88 296 L 88 180 C 90 150, 114 142, 134 146 C 158 151, 162 178, 158 206 C 154 234, 114 245, 88 225',
    },
  ],
  n: [
    {
      d: 'M 84 144 L 86 242 L 85 186 C 87 154, 110 143, 132 143 C 152 143, 160 162, 161 208 C 162 236, 171 244, 186 238',
    },
  ],
  c: [
    {
      d: 'M 154 160 C 138 141, 86 146, 86 194 C 86 240, 136 245, 156 228',
    },
  ],
  k: [
    { d: 'M 88 70 L 88 242' },
    {
      d: 'M 88 188 C 108 158, 148 142, 148 164 C 148 182, 114 191, 98 193 L 152 234 C 160 241, 168 244, 176 239',
    },
  ],
  e: [
    {
      d: 'M 86 190 L 154 188 C 156 154, 134 143, 116 143 C 88 145, 82 172, 82 196 C 82 234, 128 245, 156 228',
    },
  ],
  h: [
    {
      d: 'M 84 70 L 86 242 L 85 186 C 87 154, 110 143, 132 143 C 152 143, 160 162, 161 208 C 162 236, 171 244, 186 238',
    },
  ],
  r: [
    {
      d: 'M 96 144 L 98 242 L 97 184 C 100 152, 126 143, 152 152',
    },
  ],
  m: [
    {
      d: 'M 54 144 L 56 242 L 55 184 C 57 154, 76 143, 94 143 C 110 143, 114 162, 114 242 L 113 184 C 115 154, 134 143, 152 143 C 168 143, 174 164, 175 208 C 176 236, 184 244, 198 238',
    },
  ],
  d: [
    {
      d: 'M 152 162 C 138 142, 84 146, 84 193 C 84 240, 138 245, 152 208 L 152 70 L 152 225 C 152 239, 162 244, 174 238',
    },
  ],
  g: [
    {
      d: 'M 152 162 C 138 142, 84 146, 84 193 C 84 240, 138 245, 152 208 L 152 144 L 152 268 C 152 298, 104 300, 90 278',
    },
  ],
  o: [
    {
      d: 'M 144 150 C 118 138, 84 154, 84 193 C 84 234, 122 247, 150 226 C 168 210, 166 164, 144 150',
    },
  ],
  u: [
    {
      d: 'M 84 144 L 84 206 C 84 242, 136 244, 152 208 L 152 144 L 152 225 C 152 239, 162 244, 174 238',
    },
  ],
  l: [{ d: 'M 114 70 L 114 225 C 114 239, 127 244, 144 238' }],
  f: [
    { d: 'M 150 82 C 136 68, 112 72, 112 100 L 112 272 C 112 296, 94 300, 80 286' },
    { d: 'M 88 136 L 142 136' },
  ],
  b: [
    {
      d: 'M 86 70 L 88 242 L 87 184 C 90 152, 114 142, 134 146 C 158 151, 162 178, 158 206 C 154 234, 114 245, 88 225',
    },
  ],
  j: [
    { d: 'M 130 144 L 130 270 C 130 298, 96 298, 84 278' },
    { d: 'M 130 106 L 130.5 106.5', isDot: true },
  ],
  z: [{ d: 'M 84 144 L 158 144 L 84 242 L 160 242' }],
  w: [{ d: 'M 60 144 L 88 242 L 118 164 L 148 242 L 176 144' }],
  v: [{ d: 'M 80 144 L 120 242 L 160 144' }],
  y: [
    {
      d: 'M 84 144 L 84 204 C 84 239, 136 242, 152 206 L 152 144 L 152 270 C 152 298, 104 300, 90 278',
    },
  ],
  x: [
    { d: 'M 84 144 L 156 242' },
    { d: 'M 156 144 L 84 242' },
  ],
  q: [
    {
      d: 'M 150 162 C 136 142, 84 146, 84 193 C 84 240, 136 245, 150 208 L 150 144 L 150 296 L 176 270',
    },
  ],
};

/** Keeps the letters that have a shape: "SH " becomes "sh". At most three fit on the lines. */
export function cleanLetters(text: unknown): string {
  return String(text ?? '').toLowerCase().split('').filter((letter) => letter in LETTER_STROKES).slice(0, 3).join('');
}

/** Edges of a letter, read from its path's points. */
function extent(strokes: StrokeDef[], axis: 0 | 1 = 0): [number, number] {
  const values = strokes.flatMap(({ d }) => (d.match(/-?[\d.]+/g) ?? []).map(Number).filter((_, i) => i % 2 === axis));
  return [Math.min(...values), Math.max(...values)];
}

/** Largest size at which the letters fit a space on the board; letters with no tail can be bigger. */
export function letterScale(letters: string, width: number, spaceW: number, spaceH: number): number {
  const hasTail = [...(cleanLetters(letters) || 's')].some((letter) => extent(LETTER_STROKES[letter], 1)[1] > LINES.base);
  return Math.min(spaceW / width, spaceH / ((hasTail ? 314 : 264) - LINES_TOP));
}
/** Where the writing space starts, just above the ascender line. */
export const LINES_TOP = 50;

/** Places the letters side by side, with room for the arrow at both ends. */
export function layoutLetters(letters: string): { strokes: PositionedStroke[]; width: number } {
  const margin = 40, gap = 30;
  let x = margin;
  const strokes: PositionedStroke[] = [];
  for (const letter of cleanLetters(letters) || 's') {
    const [min, max] = extent(LETTER_STROKES[letter]);
    for (const stroke of LETTER_STROKES[letter]) strokes.push({ ...stroke, offsetX: x - min });
    x += max - min + gap;
  }
  return { strokes, width: x - gap + margin };
}
