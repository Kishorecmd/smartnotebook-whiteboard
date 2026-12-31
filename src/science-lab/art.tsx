import type { ReactNode } from 'react';
import { INK } from '../maths-lab/kit';

/** Colours that run from light to dark, so that drawings look round and shiny. Each drawing brings the ones it uses, so it can be shown anywhere. */
const run = (id: string, stops: [number, string, number?][], round?: boolean, flat?: boolean) => {
  const inside = stops.map(([at, colour, clear]) => <stop key={at} offset={at} stopColor={colour} stopOpacity={clear} />);
  return round ? <radialGradient id={id} cx={0.36} cy={0.3} r={0.75}>{inside}</radialGradient> : <linearGradient id={id} x1={0} y1={0} x2={flat ? 1 : 0} y2={flat ? 0 : 1}>{inside}</linearGradient>;
};
export const STEEL = run('sl-steel', [[0, '#5f6a71'], [0.28, '#f4f7f8'], [0.55, '#b3bdc3'], [1, '#59646b']]);
export const COPPER = run('sl-copper', [[0, '#8c4f22'], [0.3, '#ffd3a0'], [0.6, '#d98a4c'], [1, '#7d421a']]);
export const RED = run('sl-red', [[0, '#f28a7c'], [0.25, '#dd4a3e'], [0.75, '#c2312a'], [1, '#861c18']]);
export const BLUES = run('sl-blue', [[0, '#8db4ef'], [0.25, '#4a7fd2'], [0.75, '#3263b4'], [1, '#1d3f7c']]);
export const DARK = run('sl-black', [[0, '#77858d'], [0.25, '#3f4d55'], [0.75, '#28343b'], [1, '#141c21']]);
export const BRASS = run('sl-brass', [[0, '#fff0b8'], [0.3, '#f0c04a'], [0.75, '#c98f1c'], [1, '#83590c']]);
export const TIMBER = run('sl-timber', [[0, '#e9bd84'], [0.5, '#cf9a5e'], [1, '#a26d35']]);
export const PINK = run('sl-pink', [[0, '#ffd6df'], [0.4, '#f3a9b8'], [1, '#c4748a']]);
export const SILVER = run('sl-silver', [[0, '#ffffff'], [0.45, '#c9d1d6'], [1, '#818c94']], true);
export const GOLDEN = run('sl-golden', [[0, '#fff3c0'], [0.45, '#e0b845'], [1, '#8f6512']], true);
export const BULB_ON = run('sl-bulb-on', [[0, '#fffef0'], [0.45, '#ffe884'], [1, '#f5b62c']], true);
export const BULB_OFF = run('sl-bulb-off', [[0, '#ffffff', 0.95], [0.5, '#e4ecef', 0.8], [1, '#a9b8bf', 0.85]], true);
export const GLOW = <radialGradient id="sl-glow"><stop offset={0.2} stopColor="#ffe884" stopOpacity={0.95} /><stop offset={0.6} stopColor="#ffd84a" stopOpacity={0.35} /><stop offset={1} stopColor="#ffd84a" stopOpacity={0} /></radialGradient>;
export const Defs = ({ children }: { children: ReactNode }) => <defs>{children}</defs>;

/** A hand torch that shines to the right, with the lamp at 0,0. */
export const TorchArt = <g><defs>{RED}{STEEL}{GLOW}</defs><circle cx={6} r={40} fill="url(#sl-glow)" opacity={0.9} /><rect x={-78} y={-14} width={58} height={28} rx={6} fill="url(#sl-red)" stroke={INK} strokeWidth={2} /><path d="M-70 -14 V14 M-62 -14 V14 M-54 -14 V14" stroke="#7a1a16" strokeWidth={2} opacity={0.55} /><rect x={-46} y={-19} width={16} height={7} rx={3} fill="#2b373e" /><path d="M-22 -14 L2 -26 V26 L-22 14Z" fill="url(#sl-steel)" stroke={INK} strokeWidth={2} /><ellipse cx={3} rx={7} ry={25} fill="#fffbe0" stroke="#d9c06a" strokeWidth={2.5} /></g>;

/** A bar magnet with its north pole on the left, or on the right when flipped. */
export const BarArt = ({ flip }: { flip?: boolean }) => {
  const n = flip ? 1 : -1, letter = (x: number, text: string) => <text x={x} y={2} fontSize={30} fontWeight={800} fill="#fff" textAnchor="middle" dominantBaseline="central">{text}</text>;
  return <g><defs>{RED}{BLUES}</defs><ellipse cy={30} rx={84} ry={8} fill="#1f3a34" opacity={0.16} /><path d="M-80 -18 a6 6 0 0 1 6 -6 H0 V24 H-74 a6 6 0 0 1 -6 -6Z" fill={`url(#sl-${flip ? 'blue' : 'red'})`} /><path d="M80 -18 a6 6 0 0 0 -6 -6 H0 V24 H74 a6 6 0 0 0 6 -6Z" fill={`url(#sl-${flip ? 'red' : 'blue'})`} /><path d="M-74 -17 H74" stroke="#fff" strokeWidth={5} strokeLinecap="round" opacity={0.38} /><path d="M0 -24 V24" stroke="#f4f4ee" strokeWidth={2} opacity={0.7} /><rect x={-80} y={-24} width={160} height={48} rx={6} fill="none" stroke={INK} strokeWidth={2.5} />{letter(n * 42, 'N')}{letter(-n * 42, 'S')}</g>;
};
