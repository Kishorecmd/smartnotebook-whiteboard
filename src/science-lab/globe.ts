/** Which way a ball is turned, in degrees. `tilt` leans its axis to the right; `pitch` tips its top towards us. */
export interface Turned { spin: number; tilt: number; pitch: number }
const rad = Math.PI / 180;
/** A place on a ball of radius 1. x is right, y is up, and z is towards us, so z below 0 is out of sight. */
export function onBall(lon: number, lat: number, { spin, tilt, pitch }: Turned): [number, number, number] {
  const a = (lon + spin) * rad, b = lat * rad, x = Math.cos(b) * Math.sin(a), y = Math.sin(b), z = Math.cos(b) * Math.cos(a), t = tilt * rad, p = pitch * rad;
  const across = x * Math.cos(t) + y * Math.sin(t), up = y * Math.cos(t) - x * Math.sin(t);
  return [across, up * Math.cos(p) - z * Math.sin(p), up * Math.sin(p) + z * Math.cos(p)];
}
const spot = ([x, y, z]: [number, number, number], r: number) => { const far = z < 0 ? Math.hypot(x, y) || 1 : 1; return `${(x / far * r).toFixed(1)} ${(-y / far * r).toFixed(1)}`; };
/** The part of a shape on the ball that can be seen, or nothing. Points are [east, north]. */
export function onSurface(points: [number, number][], turned: Turned, r: number): string {
  const all = points.flatMap(([lon, lat], i) => { const [lon2, lat2] = points[(i + 1) % points.length]; return [0, 1, 2].map((k) => onBall(lon + (lon2 - lon) * k / 3, lat + (lat2 - lat) * k / 3, turned)); });
  return all.some((one) => one[2] > 0) ? `M${all.map((one) => spot(one, r)).join('L')}Z` : '';
}
/** A stripe that goes all the way round, between two latitudes. */
export function stripe(low: number, high: number, turned: Turned, r: number): string {
  let path = '';
  for (let lon = 0; lon < 360; lon += 12) { const corners = [onBall(lon, low, turned), onBall(lon + 12, low, turned), onBall(lon + 12, high, turned), onBall(lon, high, turned)]; if (corners.some((one) => one[2] > 0)) path += `M${corners.map((one) => spot(one, r)).join('L')}Z`; }
  return path;
}
/** The half of a flat ring that is in front of the ball, or the half behind it. `inside` and `outside` are in ball radii. */
export function ring(inside: number, outside: number, turned: Turned, r: number, front: boolean): string {
  let path = '';
  for (let lon = 0; lon < 360; lon += 6) {
    const a = onBall(lon, 0, turned), b = onBall(lon + 6, 0, turned);
    if ((a[2] + b[2] > 0) !== front) continue;
    path += `M${[[a, inside], [b, inside], [b, outside], [a, outside]].map(([one, far]) => { const [x, y] = one as [number, number, number]; return `${(x * (far as number) * r).toFixed(1)} ${(-y * (far as number) * r).toFixed(1)}`; }).join('L')}Z`;
  }
  return path;
}
/** How the paths of the planets are seen: turned round the Sun, tipped, and nearer or farther. */
export interface Look { yaw: number; tilt: number; zoom: number }
/** Where something `r` from the Sun is drawn. Things nearer to us are a little bigger. */
export function inSpace(r: number, angle: number, look: Look) {
  const a = angle + look.yaw * rad, near = r * Math.sin(a), up = Math.sin(look.tilt * rad), size = 1600 / (1600 - near * Math.cos(look.tilt * rad));
  return { x: r * Math.cos(a) * size, y: near * up * size, size, behind: near < 0 };
}
