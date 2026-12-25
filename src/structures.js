// Builds bridge, viaduct and river-channel geometry. Pure geometry (used by Node tests as well).
import { BufferGeometry, BufferAttribute } from 'three';
export class Geo {
  pos = []; nor = []; uv = []; col = []; idx = [];
  quad(a, b, c, d, uv, col = [1,1,1]) { // counter-clockwise seen from outside
    const u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], v = [d[0]-a[0], d[1]-a[1], d[2]-a[2]], n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]], l = Math.hypot(...n) || 1, L = Math.hypot(...u), H = Math.hypot(...v), i = this.pos.length/3;
    uv ??= [0, 0, L, H]; this.pos.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) { this.nor.push(n[0]/l, n[1]/l, n[2]/l); this.col.push(...col); } this.uv.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]); this.idx.push(i, i+1, i+2, i, i+2, i+3);
  }
  /** box spanning frame points p->q (bottom centre line), width w to each side, height h */
  beam(p, q, w, h, col, caps = true) {
    const dx = q[0]-p[0], dz = q[2]-p[2], l = Math.hypot(dx, dz) || 1, nx = -dz/l*w/2, nz = dx/l*w/2;
    const a = [p[0]-nx,p[1],p[2]-nz], b = [p[0]+nx,p[1],p[2]+nz], c = [q[0]+nx,q[1],q[2]+nz], d = [q[0]-nx,q[1],q[2]-nz], up = v => [v[0], v[1]+h, v[2]];
    this.quad(d, a, up(a), up(d), null, col); this.quad(b, c, up(c), up(b), null, col); this.quad(up(a), up(b), up(c), up(d), null, col); this.quad(d, c, b, a, null, col); if (caps) { this.quad(a, b, up(b), up(a), null, col); this.quad(c, d, up(d), up(c), null, col); }
  }
  post(x, y, z, s, h, col) { this.beam([x-s/2, y, z], [x+s/2, y, z], s, h, col); }
  build() { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2)); g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3)); g.setIndex(this.idx); return g; }
  soup(out = []) { for (const i of this.idx) out.push(this.pos[i*3], this.pos[i*3+1], this.pos[i*3+2]); return out; }
}
const PAINT = [[.42,.55,.5],[.72,.74,.72],[.35,.45,.52],[.62,.56,.46],[.8,.8,.78],[.3,.38,.33]], RED = [.62,.07,.045], GREY = [.62,.61,.59], WHITE = [.92,.92,.9];
export function buildBridges(course) {
  const solid = new Geo(), paint = new Geo(), road = new Geo(), fence = new Geo(), solidOnly = new Geo(), trains = [], signs = [];
  course.bridges.forEach((b, bi) => {
    const f = course.at(b.s), [ax, az] = b.dir, sin = Math.max(.6, Math.abs(ax*-f.tz + az*f.tx)), P = (a, y, w) => [f.x + ax*a - az*w, y, f.z + az*a + ax*w];
    if (b.tier === 1) {
      const W = b.w*sin, H = W/2, L = f.half/sin + H*Math.sqrt(1-Math.min(1, sin*sin))/sin + .6, c = b.name === '中の橋' ? RED : PAINT[(bi*7+3) % PAINT.length], xs = [[-L-13, f.bankL+.06], [-L-1, b.deck], [L+1, b.deck], [L+13, f.bankR+.06]], th = b.deck-b.bot;
      for (let k = 0; k < 3; k++) { const [a0, y0] = xs[k], [a1, y1] = xs[k+1], mid = k === 1;
        const sw = b.foot ? 0 : Math.min(2, W*.2);
        road.quad(P(a0, y0, H-sw), P(a1, y1, H-sw), P(a1, y1, -H+sw), P(a0, y0, -H+sw), [a0, 0, a1, W-2*sw]);
        if (sw) for (const s of [-1, 1]) solid.beam(P(a0, y0-.1, s*(H-sw/2)), P(a1, y1-.1, s*(H-sw/2)), sw, .24, [.8,.78,.75]);
        if (!b.foot && W > 8) road.quad(P(a0, y0+.012, .07), P(a1, y1+.012, .07), P(a1, y1+.012, -.07), P(a0, y0+.012, -.07), [-1, -1, -1, -1], [3,3,3]);
        if (mid) { solid.quad(P(-L-1, b.bot+.25, -H), P(L+1, b.bot+.25, -H), P(L+1, b.bot+.25, H), P(-L-1, b.bot+.25, H), null, GREY);
          for (const s of [-1, 1]) paint.beam(P(-L-1, b.bot, s*(H-.12)), P(L+1, b.bot, s*(H-.12)), .24, th-.02, c);
          for (let g = -H+1.6; g < H-1; g += 2.2) paint.beam(P(-L-1, b.bot, g), P(L+1, b.bot, g), .35, .3, c.map(v => v*.7));
          for (const s of [-1, 1]) { solid.beam(P(s*(L+.02), b.bot-.7, -H-.2), P(s*(L+.02), b.bot-.7, H+.2), 1.1, .7, [.55,.54,.52]); }
          if (f.half > 9.5 && W > 14 && false) solid.post(f.x, f.level-2, f.z, 1.2, b.bot-f.level+2, GREY); }
        for (const s of [-1, 1]) { const A = P(a0, y0, s*(H-.1)), B = P(a1, y1, s*(H-.1));
          if (bi % 4 === 1 && !b.foot) solid.beam(A, B, .22, 1.02, [.86,.83,.78]);
          else { const l = Math.hypot(B[0]-A[0], B[2]-A[2]), t = v => [v[0], v[1]+1.1, v[2]]; fence.quad(A, B, t(B), t(A), [0, 0, l/2, 1], c); solidOnly.quad(A, B, t(B), t(A)); paint.beam([A[0],A[1]+1.05,A[2]], [B[0],B[1]+1.05,B[2]], .09, .07, c); } } }
      if (!b.foot) for (const sa of [-1, 1]) for (const s of [-1, 1]) { const q = P(sa*(L+1), b.deck, s*(H-.1)); solid.post(...q, .5, 1.35, [.8,.77,.72]); }
      if (b.name) for (const s of [-1, 1]) signs.push({ text: b.name, p: P(0, (b.bot+b.deck)/2+.02, s*(H+.015)), n: [-az*s, ax*s], h: Math.min(.75, th*.8) });
    } else {
      const rail = b.tier !== 3, top = b.deck, under = b.bot, th = top-under;
      (b.lines ?? []).forEach((ln, li) => { const p = ln.p, w = ln.w; let acc = 0; const near = q => { const l = course.locate(q[0], q[1]); return Math.abs(l.d) < course.at(l.s).half + 1.5; };
        for (let k = 1; k < p.length; k++) { const A = [p[k-1][0], under, p[k-1][1]], B = [p[k][0], under, p[k][1]], l = Math.hypot(B[0]-A[0], B[2]-A[2]); if (l < .2) continue; const g = rail ? paint : solid, c = rail ? PAINT[(bi*5+1) % PAINT.length] : [.7,.7,.68], tx = (B[0]-A[0])/l, tz = (B[2]-A[2])/l, off = (q, d, y) => [q[0]-tz*d, y, q[2]+tx*d];
          (near(p[k]) ? g : solid).beam([A[0],under,A[2]], [B[0],under,B[2]], w, th, near(p[k]) ? c : GREY, false);
          if (rail) { road.quad(off(A, w/2-.3, top+.02), off(B, w/2-.3, top+.02), off(B, -w/2+.3, top+.02), off(A, -w/2+.3, top+.02), [acc, 0, acc+l, w], [1.5,1.4,1.25]); for (const d of [-.72, .72]) paint.beam(off(A, d, top), off(B, d, top), .08, .16, [.45,.4,.36], false); paint.beam(off(A, 0, top+5.2), off(B, 0, top+5.2), .03, .03, [.1,.1,.1], false); }
          for (const d of [-1, 1]) solid.beam(off(A, d*(w/2-.08), top), off(B, d*(w/2-.08), top), .16, rail ? .7 : 1.6, rail ? [.6,.6,.58] : [.8,.81,.82], false);
          const a0 = acc; acc += l; if (Math.floor(acc/24) !== Math.floor(a0/24) && !near(p[k]) && !near(p[k-1])) { const l0 = course.locate(p[k][0], p[k][1]), q = course.at(l0.s), y = (l0.d > 0 ? q.bankR : q.bankL)-1.5; solid.post(B[0], y, B[2], rail ? 1.3 : 2.2, under-y, GREY); if (rail) paint.beam(off(B, -w/2, top+5.4), off(B, w/2, top+5.4), .14, .16, [.5,.52,.52]); if (rail) paint.post(...off(B, w/2, top), .18, 5.6, [.5,.52,.52]); } }
        if (rail && li % 2 === 0) trains.push({ line: p, y: top+.2, name: b.name, dir: li % 4 ? -1 : 1 }); });
    }
  });
  return { solid, paint, road, fence, solidOnly, trains, signs };
}
/** Channel walls, coping, promenade and riverside lane as strips following the river, split into sections for culling */
export function buildBanks(course, i0, i1) {
  const wall = new Geo(), pave = new Geo(), road = new Geo(), rail = new Geo(); const s = course.step;
  for (let i = i0; i < i1; i++) for (const sd of [-1, 1]) { const at = (k, d, y) => { const c = course.c[k], t = course.t[k], a = sd*(course.half[k]+d); return [c[0]-t[1]*a, (sd > 0 ? course.bankR : course.bankL)[k]+y, c[1]+t[0]*a]; };
    const u0 = i*s, u1 = u0+s, lv = course.level[i]-1.4, lv1 = course.level[i+1]-1.4, q = (g, A, B, C, D, uv, col) => sd < 0 ? g.quad(A, B, C, D, uv, col) : g.quad(B, A, D, C, [uv[2], uv[1], uv[0], uv[3]], col);
    const strip = (g, d0, y0, d1, y1, col) => q(g, at(i, d0, y0), at(i+1, d0, y0), at(i+1, d1, y1), at(i, d1, y1), [u0, d0+y0, u1, d1+y1], col);
    const flat = (g, d0, y0, d1, y1, col) => q(g, at(i, d0, y0), at(i+1, d0, y0), at(i+1, d1, y1), at(i, d1, y1), [u0, d0, u1, d1], col);
    const A = at(i, 0, 0), B = at(i+1, 0, 0); A[1] = lv; B[1] = lv1; const h = at(i, 0, .22); q(wall, A, B, at(i+1, 0, .22), h, [u0, 0, u1, h[1]-lv]);
    flat(wall, 0, .22, .45, .22, [1.15,1.13,1.1]); flat(wall, .45, .22, .45, .04, [1,1,1]); flat(pave, .45, .05, 3.3, .05); flat(wall, 3.3, .05, 3.3, .17); flat(wall, 3.3, .17, 3.5, .17, [1.2,1.2,1.2]); flat(road, 3.5, .03, 9.4, .03); flat(wall, 9.4, .06, 11.5, -.15, [.8,.8,.78]);
    q(rail, at(i, .22, .22), at(i+1, .22, .22), at(i+1, .22, 1.32), at(i, .22, 1.32), [u0/2, 0, u1/2, 1]); }
  return { wall, pave, road, rail };
}
