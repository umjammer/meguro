// River geometry queries, bridges and checkpoint gates. No DOM / GPU dependencies.
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const START_S = 14, SEA_RUN = 260, NET_S = 20; // metres of open water after the river mouth, and where the upstream catch net hangs
export class Course {
  constructor(w) {
    this.w = w; this.step = w.step; this.riverLen = (w.center.length - 1) * w.step;
    // extend the line straight out into the bay for the finish
    const c = w.center.map(p => p.slice()), n = c.length, a = c[n - 6], b = c[n - 1], L = Math.hypot(b[0]-a[0], b[1]-a[1]), ux = (b[0]-a[0])/L, uz = (b[1]-a[1])/L;
    this.half = w.half.slice(); this.bankL = w.bankL.slice(); this.bankR = w.bankR.slice(); this.level = w.level.slice();
    for (let i = 1; i <= 150; i++) { c.push([b[0]+ux*i*w.step, b[1]+uz*i*w.step]); this.half.push(60 + i); this.bankL.push(1); this.bankR.push(1); this.level.push(w.level[n-1]); }
    this.setLine(c);
    this.bridges = w.bridges.map(b => ({ ...b, deck: Math.max(b.deck, b.bot + (b.foot ? .55 : .85)) })); this.length = this.riverLen + SEA_RUN; this.gates = this.makeGates();
  }
  setLine(c) {
    this.c = c; this.t = c.map((_, i) => { const p = c[Math.max(0, i-1)], q = c[Math.min(c.length-1, i+1)], l = Math.hypot(q[0]-p[0], q[1]-p[1]); return [(q[0]-p[0])/l, (q[1]-p[1])/l]; });
    this.curv = this.t.map((_, i) => { const p = this.t[Math.max(0, i-3)], q = this.t[Math.min(c.length-1, i+3)]; return Math.atan2(p[0]*q[1]-p[1]*q[0], p[0]*q[0]+p[1]*q[1]) / (6*this.step); });
  }
  /** the same river flown upstream: starts out in the bay, ends in a catch net at Ikejiri-Ohashi. Stations count from the new start */
  reversed() {
    const r = Object.create(Course.prototype), T = this.length, n = Math.round(T/this.step), flip = a => a.slice(0, n+1).reverse();
    r.w = this.w; r.step = this.step; r.rev = true; r.riverLen = this.riverLen; r.total = T; r.half = flip(this.half); r.level = flip(this.level); r.bankL = flip(this.bankR); r.bankR = flip(this.bankL);
    // the bay narrows like a funnel into the river mouth
    const m = Math.floor(SEA_RUN/this.step), h = r.half[m]; for (let i = 0; i < m; i++) { r.half[i] = h + (m-i)*this.step*.35; r.bankL[i] = r.bankR[i] = 5; }
    r.setLine(flip(this.c)); r.bridges = this.bridges.map(b => ({ ...b, s: T-b.s })).reverse();
    const s = T - NET_S, f = r.at(s), bank = Math.max(f.bankL, f.bankR); r.length = s; r.net = { ...f, s, bank, top: bank+13, w: f.half+9.5 };
    r.gates = this.gates.filter(g => !g.finish).reverse().map(g => ({ ...g, s: T-g.s, rings: g.rings.map(q => ({ ...q, tx: -q.tx, tz: -q.tz })) }));
    r.gates.push({ s, finish: true, rings: [{ kind: 'finish', ...r.at(s, 0, lerp(f.level, bank, .5)), r: 3 }] }); r.gates = r.gates.map((g, i) => ({ ...g, i })); return r;
  }
  /** distance from Ikejiri-Ohashi whichever way the race runs */
  downstream(s) { return this.rev ? this.total - s : s; }
  /** out on the bay, where there are no channel walls */
  open(s, m = 0) { return this.downstream(s) > this.riverLen + m; }
  /** interpolated frame at station s (metres from the start). +d is the right bank */
  at(s, d = 0, y = 0) {
    const f = clamp(s / this.step, 0, this.c.length - 1.001), i = f | 0, u = f - i, A = this.c[i], B = this.c[i+1], T = this.t[i], U = this.t[i+1];
    let tx = lerp(T[0], U[0], u), tz = lerp(T[1], U[1], u); const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    return { x: lerp(A[0], B[0], u) - tz*d, y, z: lerp(A[1], B[1], u) + tx*d, tx, tz, half: lerp(this.half[i], this.half[i+1], u), bankL: lerp(this.bankL[i], this.bankL[i+1], u), bankR: lerp(this.bankR[i], this.bankR[i+1], u), level: lerp(this.level[i], this.level[i+1], u), curv: lerp(this.curv[i], this.curv[i+1], u) };
  }
  /** project a world point to {s, d}. Pass the previous s for a fast local search */
  locate(x, z, hint) {
    const n = this.c.length; let a = 0, b = n - 1; if (hint !== undefined) { const k = Math.round(hint / this.step); a = clamp(k - 25, 0, n-1); b = clamp(k + 25, 0, n-1); }
    let best = 1e18, k = a; for (let i = a; i <= b; i++) { const q = (this.c[i][0]-x)**2 + (this.c[i][1]-z)**2; if (q < best) { best = q; k = i; } }
    const T = this.t[k], dx = x - this.c[k][0], dz = z - this.c[k][1]; return { s: k*this.step + dx*T[0] + dz*T[1], d: -dx*T[1] + dz*T[0] };
  }
  bank(s) { const p = this.at(s); return Math.max(p.bankL, p.bankR); }
  makeGates() {
    const G = [], R = this.riverLen, low = this.bridges.filter(b => b.tier === 1), clearAt = (s, y0, y1, m) => !this.bridges.some(b => Math.abs(b.s-s) < b.w/2+m && b.bot < y1 && b.deck+1.2 > y0);
    let s = 180, k = 0;
    while (s < R - 90) {
      const b = low.filter(b => Math.abs(b.s-s) < 75 && b.w < 24 && b.bot-b.water > 2.9 && !G.some(g => Math.abs(g.s-b.s) < 95)).sort((p, q) => Math.abs(p.s-s)-Math.abs(q.s-s))[0];
      if (b && k % 3 !== 2) { // a choice: thread the needle under the bridge, or hop over it
        const p = this.at(b.s), cl = b.bot-b.water, r = Math.min(2.5, cl/2-.12), rings = [{ kind: 'under', ...this.at(b.s, 0, b.water+cl/2), r }];
        const y = b.deck+4.6, r2 = 3.3; if (clearAt(b.s, y-r2, y+r2, 26)) rings.push({ kind: 'over', ...this.at(b.s, 0, y), r: r2 });
        G.push({ s: b.s, rings, bridge: b.name, en: b.en }); s = b.s + 175;
      } else {
        const hi = k % 6 === 2; let q = s; for (let t = 0; t < 14 && this.bridges.some(b => Math.abs(b.s-q) < b.w/2+(hi ? 34 : 20)); t++) q += 7;
        const p = this.at(q), side = [0, .3, -.3][k % 3], bank = Math.max(p.bankL, p.bankR), r = Math.min(2.9, p.half*.42);
        G.push({ s: q, rings: [{ kind: 'free', ...this.at(q, p.half*side, hi ? bank+3.8 : Math.max(p.level+r+.7, lerp(p.level, bank, .55))), r }] }); s = q + 175;
      }
      k++;
    }
    const e = this.length; G.push({ s: e, finish: true, rings: [{ kind: 'finish', ...this.at(e, 0, 9), r: 11 }] });
    return G.map((g, i) => ({ ...g, i }));
  }
}
