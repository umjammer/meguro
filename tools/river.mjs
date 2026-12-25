// Derives the race course (centreline, widths, bank height, bridges) from OSM + GSI DEM.
import fs from 'node:fs'; import sharp from 'sharp'; import { ll2xz, xz2ll } from './lib.mjs';
const R = new URL('../data/raw/', import.meta.url).pathname;
const J = f => JSON.parse(fs.readFileSync(R + f)).elements;
export const STEP = 4;
// ---------- DEM
const dem = new Map();
for (const f of fs.readdirSync(R + 'dem')) {
  const { data } = await sharp(R + 'dem/' + f).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const h = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) { const v = data[i*3]*65536 + data[i*3+1]*256 + data[i*3+2]; h[i] = v === 8388608 ? NaN : (v < 8388608 ? v : v - 16777216) * 0.01; }
  dem.set(f.replace('.png', ''), h);
}
function px(X, Y) { const h = dem.get((X >> 8) + '_' + (Y >> 8)); return h ? h[(Y & 255) * 256 + (X & 255)] : NaN; }
/** bilinear ground height, NaN where the survey has no data (water) */
export function ground(x, z) {
  const [la, lo] = xz2ll(x, z), n = 2 ** 15 * 256, s = la * Math.PI / 180;
  const X = (lo + 180) / 360 * n - .5, Y = (1 - Math.asinh(Math.tan(s)) / Math.PI) / 2 * n - .5, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j;
  let S = 0, Wt = 0; for (const [a, b, w] of [[0,0,(1-u)*(1-v)],[1,0,u*(1-v)],[0,1,(1-u)*v],[1,1,u*v]]) { const h = px(i + a, j + b); if (h === h) { S += h * w; Wt += w; } }
  return Wt > .25 ? S / Wt : NaN;
}
// ---------- centreline
const ways = J('river.json'), g = id => ways.find(w => w.id === id).geometry.map(p => ll2xz(p.lat, p.lon));
const line = [...g(49683811), ...g(229854235).slice(1)];
export function resample(P, step) { const out = [P[0]]; let need = step; for (let i = 1; i < P.length; i++) { let a = P[i-1], b = P[i], L = Math.hypot(b[0]-a[0], b[1]-a[1]), t = 0; while (L - t >= need) { t += need; out.push([a[0]+(b[0]-a[0])*t/L, a[1]+(b[1]-a[1])*t/L]); need = step; } need -= L - t; } return out; }
export const smooth = (A, r) => A.map((_, i) => { let s = 0, w = 0; for (let k = -r; k <= r; k++) { const j = Math.min(A.length-1, Math.max(0, i+k)), q = Math.exp(-3*(k/r)**2); s += A[j]*q; w += q; } return s / w; });
const median = (A, r) => A.map((_, i) => { const w = A.slice(Math.max(0, i-r), i+r+1).filter(v => v === v).sort((a, b) => a-b); return w.length ? w[w.length >> 1] : NaN; });
const fill = A => { let l = A.find(v => v === v); return A.map(v => v === v ? (l = v) : l); };
export const normals = C => C.map((_, i) => { const a = C[Math.max(0,i-1)], b = C[Math.min(C.length-1,i+1)], L = Math.hypot(b[0]-a[0], b[1]-a[1]); return [-(b[1]-a[1])/L, (b[0]-a[0])/L]; }); // points to the right bank
const nature = J('nature.json'), segs = [];
export const water = [];
for (const e of nature) if (e.tags?.natural === 'water') { for (const G of e.type === 'way' ? [e.geometry] : (e.members ?? []).map(m => m.geometry).filter(Boolean)) { const p = G.map(q => ll2xz(q.lat, q.lon)); water.push({ id: e.id, tags: e.tags, p }); for (let i = 1; i < p.length; i++) segs.push([p[i-1], p[i]]); } }
const cast = (o, d, max) => { let best = NaN; for (const [a, b] of segs) { const ex = b[0]-a[0], ez = b[1]-a[1], det = d[0]*ez - d[1]*ex; if (Math.abs(det) < 1e-9 || Math.abs(det) / Math.hypot(ex, ez) < .35) continue; const wx = a[0]-o[0], wz = a[1]-o[1], t = (wx*ez - wz*ex)/det, u = (wx*d[1] - wz*d[0])/det; if (t > .5 && t < max && u >= 0 && u <= 1 && !(t > best)) best = t; } return best; };
let C = resample(line, STEP), wR, wL;
for (let it = 0; it < 3; it++) {
  C = [smooth(C.map(p => p[0]), 6), smooth(C.map(p => p[1]), 6)]; C = C[0].map((x, i) => [x, C[1][i]]);
  const N = normals(C);
  wR = smooth(fill(median(C.map((p, i) => cast(p, N[i], 45)), 6)), 5); wL = smooth(fill(median(C.map((p, i) => cast(p, [-N[i][0], -N[i][1]], 45)), 6)), 5);
  if (it < 2) C = resample(C.map((p, i) => { const k = (wR[i]-wL[i])/2; return [p[0]+N[i][0]*k, p[1]+N[i][1]*k]; }), STEP);
}
export const half = C.map((_, i) => (wR[i]+wL[i])/2);
export const center = C, normal = normals(C);
// ---------- bank + water level. DEM beside the channel gives the street height.
const bank = s => fill(C.map((p, i) => { const h = []; for (const d of [5, 8, 11]) { const k = s*(half[i]+d), v = ground(p[0]+normal[i][0]*k, p[1]+normal[i][1]*k); if (v === v) h.push(v); } return h.length ? h.sort((a,b)=>a-b)[h.length>>1] : NaN; }));
export const bankR = smooth(median(bank(1), 8), 10), bankL = smooth(median(bank(-1), 8), 10);
const low = smooth(C.map((_, i) => { let m = 1e9; for (let k = -20; k <= 20; k++) { const j = Math.min(C.length-1, Math.max(0, i+k)); m = Math.min(m, bankR[j], bankL[j]); } return m; }), 30);
let lv = low.map(v => Math.max(-.9, v - 6)); for (let i = 1; i < lv.length; i++) lv[i] = Math.min(lv[i], lv[i-1]); // water never flows uphill
export const level = smooth(lv, 15);
export const roads = J('roads.json'); export const natureEls = nature;
// ---------- crossings
export function project(x, z) { let b = 1e18, k = 0; for (let i = 0; i < C.length; i++) { const d = (C[i][0]-x)**2 + (C[i][1]-z)**2; if (d < b) { b = d; k = i; } } const N = normal[k]; return { i: k, d: (x-C[k][0])*N[0] + (z-C[k][1])*N[1], dist: Math.sqrt(b) }; }
export const crossings = [];
for (const w of roads) { const t = w.tags ?? {}; if (!t.bridge || !(t.highway || t.railway) || t.railway === 'subway' && !t.bridge) continue; const p = w.geometry.map(q => ll2xz(q.lat, q.lon));
  for (let i = 1; i < p.length; i++) for (let j = 1; j < C.length; j++) { const a = p[i-1], b = p[i], c = C[j-1], d = C[j]; const rx=b[0]-a[0], rz=b[1]-a[1], sx=d[0]-c[0], sz=d[1]-c[1], det=rx*sz-rz*sx; if (Math.abs(det)<1e-9) continue; const u=((c[0]-a[0])*sz-(c[1]-a[1])*sx)/det, v=((c[0]-a[0])*rz-(c[1]-a[1])*rx)/det; if (u>=0&&u<=1&&v>=0&&v<=1) crossings.push({ id: w.id, s: (j-1+v)*STEP, i: j, name: t['bridge:name'] || t.name || '', way: t.name ?? '', kind: t.highway || t.railway, rail: !!t.railway, layer: +(t.layer ?? 1), lanes: +(t.lanes ?? 0), line: p, sin: Math.abs(det)/Math.hypot(rx,rz)/Math.hypot(sx,sz) }); } }
crossings.sort((a, b) => a.s - b.s);
if (process.argv[1]?.endsWith('river.mjs')) {
  console.log('length', C.length*STEP, 'mouth', C.at(-1));
  for (let i = 0; i < C.length; i += 60) console.log(i*STEP, 'w', (half[i]*2).toFixed(1), 'bank', bankL[i].toFixed(1), bankR[i].toFixed(1), 'water', level[i].toFixed(1), 'gap', (Math.min(bankL[i],bankR[i])-level[i]).toFixed(1));
  for (const c of crossings) console.log(c.s.toFixed(0), c.name, '|', c.kind, 'L'+c.layer, 'lanes', c.lanes, 'sin', c.sin.toFixed(2));
  let mr=1e9; for (let i=10;i<C.length-10;i++){const a=normal[i-5],b=normal[i+5];const an=Math.acos(Math.min(1,a[0]*b[0]+a[1]*b[1]));mr=Math.min(mr,10*STEP/an)} console.log('min radius',mr);
}
