// Arcade flight model + race rules. Deterministic at DT, no DOM dependencies.
import { Vector3 } from 'three'; import { clamp, lerp, START_S } from './course.js';
export const DT = 1/120, RADIUS = .34, CRUISE = 88, TOP = 136, MISS_PENALTY = 2, CEILING = 27;
const n = new Vector3(), n2 = new Vector3();
export class Drone {
  constructor(course, col) { this.course = course; this.col = col; this.p = new Vector3(); this.v = new Vector3(); this.reset(); }
  reset() {
    this.place(START_S, null, 0); this.time = 0; this.pen = 0; this.next = 0; this.passed = 0; this.missed = 0; this.energy = .5; this.boosting = false; this.done = false; this.crashT = 0; this.crashes = 0; this.top = 0; this.under = 0; this.over = 0; this.bi = 0; this.splits = []; this.events = [];
  }
  place(s, y, speed) { const f = this.course.at(s); this.p.set(f.x, y ?? lerp(f.level, Math.max(f.bankL, f.bankR), .5), f.z); this.yaw = Math.atan2(f.tx, f.tz); this.v.set(f.tx*speed, 0, f.tz*speed); this.s = s; this.d = 0; this.yawRate = 0; this.roll = 0; this.pitch = 0; this.safe = { s, y: this.p.y }; this.caught = null; }
  emit(type, data) { this.events.push({ type, ...data }); }
  get speed() { return this.v.length(); }
  /** i: {steer, climb, strafe, throttle, brake, boost} */
  step(i, assist = true) {
    if (this.caught) return this.hang();
    if (this.done) i = { steer: 0, climb: .12, strafe: 0, throttle: .5, brake: 0, boost: false }; else this.time += DT;
    if (this.crashT > 0) { this.crashT -= DT; if (this.crashT <= 0) { this.place(this.safe.s, this.safe.y, 38); this.bi = this.course.bridges.findIndex(b => b.s > this.s); if (this.bi < 0) this.bi = 1e9; this.emit('respawn'); } return; }
    const { p, v } = this, f0 = this.course.at(this.s), sp = Math.hypot(v.x, v.z);
    // --- heading
    let rate = -i.steer * lerp(2.3, 1.55, clamp(sp/TOP, 0, 1));
    if (assist && !this.done) { const look = this.course.at(this.s + sp*.22), want = Math.atan2(look.tx, look.tz); let e = want - this.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); rate += -look.curv*sp*.55 + clamp(e, -.7, .7)*(1.6 - Math.abs(i.steer)*1.2); }
    this.yawRate += (rate - this.yawRate) * (1 - Math.exp(-11*DT)); this.yaw += this.yawRate*DT;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz, rz = fx;
    // --- thrust
    this.boosting = i.boost && this.energy > 0 && i.throttle > .05 && !this.done; if (this.boosting) this.energy = Math.max(0, this.energy - DT*.36);
    const target = this.boosting ? TOP : CRUISE*i.throttle; let fwd = v.x*fx + v.z*fz, lat = v.x*rx + v.z*rz;
    fwd += clamp((target - fwd)*(this.boosting ? 1.9 : target > fwd ? 1.25 : .55), -40, 78)*DT; if (i.brake) fwd -= i.brake*Math.min(75, Math.max(0, fwd+6)*6)*DT;
    lat += (i.strafe*24 - lat)*(1 - Math.exp(-(4.6)*DT)); const vy = i.climb*lerp(15, 27, clamp(sp/CRUISE, 0, 1)); v.y += (vy - v.y)*(1 - Math.exp(-8.5*DT));
    v.x = fx*fwd + rx*lat; v.z = fz*fwd + rz*lat;
    // --- soft world limits
    const bank = Math.max(f0.bankL, f0.bankR), net = this.course.net, top = Math.min(bank + CEILING, net ? net.top - 2 + Math.max(0, net.s-this.s-15)*.15 : 1e9); if (p.y > top) v.y -= (p.y-top)*30*DT + Math.max(0, v.y)*8*DT;
    const lim = f0.half + 9; if (Math.abs(this.d) > lim && (this.course.rev || !this.course.open(this.s))) { const k = Math.min(60, (Math.abs(this.d)-lim)*22)*Math.sign(this.d)*DT; v.x += f0.tz*k; v.z -= f0.tx*k; }
    // --- integrate with substeps shorter than the hull
    const N = Math.max(1, Math.ceil(v.length()*DT/(RADIUS*.8))), ps = this.s, py = p.y;
    for (let k = 0; k < N; k++) {
      p.addScaledVector(v, DT/N); const l = this.course.locate(p.x, p.z, this.s), f = this.course.at(l.s); this.s = l.s; this.d = l.d;
      let hit = this.col.channel(p, RADIUS, l, f, n); if (this.col.resolve(p, RADIUS, n2)) { hit ? n.add(n2).normalize() : n.copy(n2); hit = true; }
      if (hit) { const vn = v.dot(n); if (vn < 0) { const im = -vn, sp0 = v.length(); v.addScaledVector(n, im*1.35 + 1.5); v.multiplyScalar(clamp(1 - im*.012 - .004, .3, 1));
        if (im > 34 && !this.done) { this.crashes++; this.crashT = .95; this.emit('crash', { p: p.clone(), n: n.clone(), sp: sp0 }); v.set(0, 0, 0); return; }
        // glance off: turn the nose along the wall instead of grinding into it
        const h = Math.atan2(v.x, v.z); let e = Math.atan2(Math.sin(h-this.yaw), Math.cos(h-this.yaw)); if (Math.abs(n.y) < .6) this.yaw += clamp(e, -.5, .5)*.6; if (im > 1.5) this.emit('hit', { im, p: p.clone(), n: n.clone() }); } }
      const wl = f.level + RADIUS + .05; if (p.y < wl) { p.y = wl; if (v.y < -4) this.emit('splash', { p: p.clone(), im: -v.y }); v.y = Math.abs(v.y)*.35 + 1.5; const k = 1 - .9*DT; v.x *= k; v.z *= k; this.skim = .1; }
    }
    // --- attitude (visual)
    const bankTo = clamp(this.yawRate*.5 - i.strafe*.35, -1.15, 1.15); this.roll += (bankTo - this.roll)*(1-Math.exp(-9*DT)); const pt = clamp(.12 + sp/TOP*.34 - v.y*.012 - i.brake*.6, -.6, .6); this.pitch += (pt - this.pitch)*(1-Math.exp(-7*DT)); this.top = Math.max(this.top, this.speed);
    // --- bridges
    const B = this.course.bridges, b = B[this.bi]; if (b && this.s > b.s) { this.bi++; const u = p.y < b.bot + .2; if (b.tier === 1) { u ? this.under++ : this.over++; if (u && !this.done) this.energy = Math.min(1, this.energy + .07); } if (!this.done) this.emit('bridge', { b, under: u }); }
    // --- gates
    const g = this.course.gates[this.next]; if (g && !this.done && this.s >= g.s) {
      const u = clamp((g.s - ps)/Math.max(1e-6, this.s-ps), 0, 1), y = lerp(py, p.y, u); let ok = null; for (const r of g.rings) { const lt = (p.x-r.x)*-r.tz + (p.z-r.z)*r.tx; if (Math.hypot(lt, y-r.y) < r.r + .45) ok = r; } if (g.finish) ok = g.rings[0];
      if (ok) { this.passed++; this.energy = Math.min(1, this.energy + (ok.kind === 'under' ? .34 : ok.kind === 'over' ? .15 : .22)); this.safe = { s: g.s + 1, y: ok.y }; } else { this.missed++; this.pen += MISS_PENALTY; const f = this.course.at(g.s); this.safe = { s: g.s + 1, y: g.rings[0].y }; }
      this.next++; this.splits.push(this.time + this.pen); this.emit(g.finish ? 'finish' : ok ? 'ring' : 'miss', { g, ring: ok, off: [this.d, y] }); if (g.finish) { this.done = true; if (this.course.net) this.catchNet(); }
    }
  }
  /** x: how far the net is stretched, d: sideways, y: height, each with its own speed */
  catchNet() {
    const N = this.course.net, { p, v } = this, dx = p.x-N.x, dz = p.z-N.z, d = -dx*N.tz + dz*N.tx, low = p.y < N.bank + .5, w = low ? N.half-.7 : N.w-2, floor = low ? N.level+.7 : N.bank+.6;
    this.caught = { t: 0, x: dx*N.tx + dz*N.tz, u: Math.max(4, v.x*N.tx + v.z*N.tz), d, vd: clamp(-v.x*N.tz + v.z*N.tx, -8, 8), td: clamp(d, -w, w), y: p.y, vy: clamp(v.y, -8, 8), ty: Math.max(floor, Math.min(p.y, N.top-1.6)-.9), floor }; this.boosting = false;
  }
  /** in the net: stretch it, get pulled back, then hang and settle */
  hang() {
    const c = this.caught, N = this.course.net, { p, v } = this, px = p.x, py = p.y, pz = p.z, k = 1-Math.exp(-5*DT); c.t += DT;
    c.u += (-81*(c.x-1.5) - (c.u > 0 ? 6.3 : 15)*c.u)*DT; c.x += c.u*DT; c.vd += (-20*(c.d-c.td) - 5*c.vd)*DT; c.d += c.vd*DT; c.vy += (-25*(c.y-c.ty) - 4*c.vy)*DT; c.y += c.vy*DT; if (c.y < c.floor) { c.y = c.floor; c.vy = Math.abs(c.vy)*.3; }
    p.set(N.x + N.tx*c.x - N.tz*c.d, c.y, N.z + N.tz*c.x + N.tx*c.d); v.set((p.x-px)/DT, (p.y-py)/DT, (p.z-pz)/DT); this.s = N.s + c.x; this.d = c.d;
    let e = Math.atan2(N.tx, N.tz) - this.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); this.yaw += e*k; this.yawRate = 0; this.roll += (.45 + .12*Math.sin(c.t*2.1)*Math.exp(-c.t*.4) - this.roll)*k; this.pitch += (.8 - this.pitch)*k;
  }
}
/** Flies the course by itself: title-screen demo and automated tests. */
export function autopilot(d, style = 'mix', skill = 1) {
  const C = d.course, g = C.gates[d.next], sp = Math.max(20, d.speed), L = clamp(sp*.3, 9, 30);
  let ty = null, td = 0; if (g) { const r = g.rings[style === 'over' ? g.rings.length-1 : style === 'mix' && g.i % 4 === 3 ? g.rings.length-1 : 0], l = C.locate(r.x, r.z, g.s), k = clamp(1 - (g.s-d.s-10)/110, 0, 1); td = l.d*k; if (g.s - d.s < 85) ty = r.y; }
  const f = C.at(d.s + L); let y = ty ?? lerp(f.level, Math.min(f.bankL, f.bankR), .5);
  // pick over or under for each bridge ahead from what is still reachable at this speed
  let lo = -1e9, hi = 1e9; for (const b of C.bridges) { const near = b.s-b.w/2-3, far = b.s+b.w/2+3; if (far < d.s || near > d.s + sp*1.1) continue; const t = Math.max(0, near-d.s)/sp, u = b.bot-.8, o = b.deck+2.2, reach = Math.max(0, t-.22)*21, canU = d.p.y - reach < u || d.p.y < b.bot - .3, canO = d.p.y + reach > o || d.p.y > b.deck+.6;
    const wantO = y > (b.bot+b.deck)/2; const nl = (wantO && canO) || !canU ? Math.max(lo, o) : lo, nh = nl > lo ? hi : Math.min(hi, u); if (nl >= nh) break; lo = nl; hi = nh; }
  y = clamp(y, lo, hi);
  const aim = C.at(d.s + L, clamp(td, -f.half+1.5, f.half-1.5)); let e = Math.atan2(aim.x-d.p.x, aim.z-d.p.z) - d.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
  return { steer: clamp(-e*3.2, -1, 1), climb: clamp((y-d.p.y)*.55 - d.v.y*.02, -1, 1), strafe: clamp((td-d.d)*.12, -.6, .6), throttle: skill, brake: 0, boost: d.energy > .35 && Math.abs(f.curv) < .006 };
}
