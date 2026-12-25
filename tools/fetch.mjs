// Downloads all source data into data/raw (existing files are kept).
import fs from 'node:fs'; import path from 'node:path'; import { ll2xz, xz2ll } from './lib.mjs';
const R = new URL('../data/raw/', import.meta.url).pathname; fs.mkdirSync(R, { recursive: true });
const UA = { 'User-Agent': 'dataprep/1.0' }, sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, file, opt) { const p = R + file; if (fs.existsSync(p)) return 0; fs.mkdirSync(path.dirname(p), { recursive: true });
  for (let i = 0; i < 4; i++) { try { const r = await fetch(url, { headers: UA, ...opt }); if (r.status === 404) return 0; if (!r.ok) throw r.status; const b = Buffer.from(await r.arrayBuffer()); fs.writeFileSync(p, b); return b.length; } catch (e) { if (i === 3) console.log('FAIL', file, e); await sleep(1500 * (i + 1)); } } return 0; }
const osm = (q, f) => get('https://overpass-api.de/api/interpreter', f, { method: 'POST', body: new URLSearchParams({ data: `[out:json][timeout:120];${q}out tags geom;` }) });
const near = 'way(id:49683811,229854235)->.r;';
await osm('way["waterway"]["name"~"目黒川"](35.60,139.66,35.67,139.77);', 'river.json');
await osm(near + '(way["highway"](around.r:130);way["railway"~"rail|subway|monorail|light_rail"](around.r:150);way["man_made"="bridge"](around.r:80););', 'roads.json');
await osm(near + '(way["natural"~"water|tree_row|wood"](around.r:100);relation["natural"="water"](around.r:100);way["leisure"~"park"](around.r:150);node["natural"="tree"](around.r:80););', 'nature.json');
await get('https://api.plateauview.mlit.go.jp/datacatalog/plateau-datasets', 'catalog.json');
const W = JSON.parse(fs.readFileSync(R + 'river.json')).elements, g = id => W.find(w => w.id === id).geometry.map(p => ll2xz(p.lat, p.lon)), L = [...g(49683811), ...g(229854235)], D = [];
for (let i = 1; i < L.length; i++) { const a = L[i-1], b = L[i], n = Math.max(1, Math.ceil(Math.hypot(b[0]-a[0], b[1]-a[1]) / 40)); for (let k = 0; k < n; k++) D.push([a[0]+(b[0]-a[0])*k/n, a[1]+(b[1]-a[1])*k/n]); } D.push(L.at(-1));
const jobs = [], cat = JSON.parse(fs.readFileSync(R + 'catalog.json')).datasets, deg = 180 / Math.PI;
const want = [['meg','13110_bldg_lod2'], ['shina','13109_bldg_lod2'], ['shibuya','13113_bldg_lod2'], ['setagaya','13112_bldg_lod2'], ['minato','13103_bldg_lod2'], ['brid','13109_brid_lod2']];
for (const [k, id] of want) { const d = cat.filter(x => x.id === id).sort((a, b) => b.year - a.year)[0]; if (!d) { console.log('no dataset', id); continue; }
  const t = await (await fetch(d.url, { headers: UA })).json(), base = d.url.replace(/[^/]*$/, ''); let n = 0;
  (function walk(x) { if (x.children?.length) return x.children.forEach(walk); const r = x.boundingVolume.region.map(v => v * deg), [x0, z1] = ll2xz(r[1], r[0]), [x1, z0] = ll2xz(r[3], r[2]), m = 450;
    if (D.some(([x, z]) => x > x0-m && x < x1+m && z > z0-m && z < z1+m)) { n++; jobs.push([base + x.content.uri, `${k}/${path.basename(x.content.uri)}`]); } })(t.root); console.log(id, d.year, n, 'tiles'); }
function tiles(z, m) { const s = new Set(), n = 2 ** z; for (const [x, y] of D) for (let a = -m; a <= m; a += 60) for (let b = -m; b <= m; b += 60) { const [la, lo] = xz2ll(x + a, y + b), r = la / deg; s.add(Math.floor((lo+180)/360*n) + '/' + Math.floor((1-Math.asinh(Math.tan(r))/Math.PI)/2*n)); } return [...s]; }
const gsi = 'https://cyberjapandata.gsi.go.jp/xyz/';
for (const c of tiles(16, 240)) { const [x, y] = c.split('/').map(Number); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) jobs.push([`${gsi}seamlessphoto/18/${x*4+i}/${y*4+j}.jpg`, `photo/${x*4+i}_${y*4+j}.jpg`]); }
for (const c of tiles(16, 960)) { const [x, y] = c.split('/').map(Number); for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) jobs.push([`${gsi}seamlessphoto/17/${x*2+i}/${y*2+j}.jpg`, `photo17/${x*2+i}_${y*2+j}.jpg`]); }
for (const c of tiles(15, 960)) jobs.push([`${gsi}dem5a_png/15/${c}.png`, `dem/${c.replace('/', '_')}.png`]);
let bytes = 0, q = 0; await Promise.all(Array.from({ length: 8 }, async () => { while (q < jobs.length) bytes += await get(...jobs[q++]); }));
console.log(jobs.length, 'files,', (bytes / 1e6).toFixed(0), 'MB new');
