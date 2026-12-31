import type { ReactNode } from 'react';

/** The drawings, kept with the app so they also work with no network. */
const FILES = import.meta.glob<string>('./art/*.webp', { eager: true, import: 'default', query: '?url' });
export const art = (name: string): string | undefined => FILES[`./art/${name}.webp`];

/** Activities name a thing by its symbol. This gives the drawing for it. */
export const ART: Record<string, string> = {
  '🥭': 'mango', '🍌': 'banana', '🍎': 'apple', '🥥': 'coconut', '🍇': 'grapes', '🍉': 'watermelon', '🍍': 'pineapple', '🌼': 'flower', '🌱': 'plant', '⚽': 'ball', '🐟': 'fish', '🦋': 'butterfly',
  '🚌': 'bus', '🚗': 'car', '🛺': 'auto', '🚲': 'cycle', '🚶': 'walk', '🐶': 'dog', '🐱': 'cat', '🦜': 'parrot', '🐰': 'rabbit', '🐸': 'frog', '🌙': 'moon', '🍪': 'biscuit',
  '✏': 'pencil', '🖍': 'crayon', '📕': 'book', '📒': 'notebook', '📏': 'ruler', '🧽': 'eraser', '🎨': 'paints', '🧃': 'juice', '☀': 'sun', '🌤': 'cloud', '🧥': 'coat', '❄': 'snow',
  '👧': 'girl', '👦': 'boy', '🧒': 'walk', '👧🏾': 'girl-2', '👦🏾': 'boy-2', '⭐': 'star', '🔴': 'red-ball', '🔵': 'blue-ball', '🟡': 'yellow-ball', '🟢': 'green-ball',
};
const nameOf = (symbol: string) => ART[symbol.replace(/\uFE0F/g, '')];

/** A drawing on the sheet, centred where it is put. A symbol with no drawing is shown as it is. */
export function Picture({ children, size = 60 }: { children: string; size?: number }) {
  const file = art(nameOf(children) ?? ''), wide = size * 1.3;
  return file ? <image href={file} x={-wide / 2} y={-wide / 2} width={wide} height={wide} /> : <text fontSize={size} textAnchor="middle" dominantBaseline="central">{children}</text>;
}

const SYMBOLS = new RegExp(`(${Object.keys(ART).sort((a, b) => b.length - a.length).join('|')})\\uFE0F?`, 'u');
/** Words from an activity, with each symbol shown as its drawing. */
export const withPictures = (text: string): ReactNode => text.split(SYMBOLS).map((part, i) => i % 2 ? <img key={i} className="ml-inline" src={art(ART[part])} alt={ART[part].replace('-', ' ')} draggable={false} /> : part);

/** A soft green mat with leaves in the corners, behind things to count or share. */
export const Scene = () => <>
  <rect x={4} y={4} width={992} height={512} rx={26} fill="url(#ml-mat)" stroke="#8cc79c" strokeWidth={3} />
  <defs><linearGradient id="ml-mat" x2="0" y2="1"><stop offset="0" stopColor="#e9fbdf" /><stop offset="1" stopColor="#d8f4d6" /></linearGradient><clipPath id="ml-mat-in"><rect x={6} y={6} width={988} height={508} rx={24} /></clipPath></defs>
  <g clipPath="url(#ml-mat-in)" opacity={0.34} aria-hidden="true">
    <image href={art('leaf')} x={-38} y={-34} width={130} height={130} /><image href={art('leaf')} transform="translate(1038 -34) scale(-1 1)" width={130} height={130} />
    <image href={art('monstera')} transform="translate(-30 552) scale(1 -1)" width={130} height={130} /><image href={art('leaf')} transform="translate(1038 552) scale(-1 -1)" width={130} height={130} />
  </g>
</>;
