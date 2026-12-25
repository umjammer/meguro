// DualShock 4 (Gamepad API) + keyboard, merged into one control state.
const dz = (v, d = .09) => Math.abs(v) < d ? 0 : Math.sign(v)*((Math.abs(v)-d)/(1-d)), curve = v => Math.sign(v)*Math.abs(v)**1.55;
export class Input {
  constructor() { this.keys = new Set(); this.hit = new Set(); this.prev = []; this.pad = null; this.k = { steer: 0, climb: 0, strafe: 0 };
    addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' && !['Escape','Enter'].includes(e.code) && !/^Arrow(Up|Down)$/.test(e.code)) return; if (!e.repeat) { this.keys.add(e.code); this.hit.add(e.code); } if (/^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault(); }); addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.onblur?.(); });
    addEventListener('gamepadconnected', e => this.onpad?.(e.gamepad.id, true)); addEventListener('gamepaddisconnected', e => this.onpad?.(e.gamepad.id, false)); }
  poll(dt, invert) {
    const p = this.pad = [...(navigator.getGamepads?.() ?? [])].find(g => g && g.connected && (g.axes.length >= 4)) ?? null, K = c => this.keys.has(c) ? 1 : 0, o = { edge: new Set() };
    const tgt = { steer: K('KeyD')+K('ArrowRight')-K('KeyA')-K('ArrowLeft'), climb: K('ArrowUp')+K('KeyR')-K('ArrowDown')-K('KeyF'), strafe: K('KeyE')-K('KeyQ') }; for (const n in tgt) { const t = Math.max(-1, Math.min(1, tgt[n])), k = this.k[n]; this.k[n] = k+(t-k)*(1-Math.exp(-(t ? 9 : 14)*dt)); }
    Object.assign(o, this.k); o.throttle = K('KeyW'); o.brake = K('KeyS'); o.boost = !!(K('Space')||K('ShiftLeft')||K('ShiftRight')); o.usingPad = false;
    if (p) { const b = i => p.buttons[i]?.value ?? 0; let a = p.axes, rx = a[2], ry = a[3], l2 = b(6), r2 = b(7); let map = i => i;
      if (p.mapping !== 'standard' && a.length >= 6) { rx = a[2]; ry = a[5]; l2 = (a[3]+1)/2; r2 = (a[4]+1)/2; if (a[3] === 0 && !b(6)) l2 = 0; if (a[4] === 0 && !b(7)) r2 = 0; map = i => ({ 0: 1, 1: 2, 2: 0 }[i] ?? i); } // raw DS4 report order (Safari/Firefox)
      const sx = curve(dz(a[0])), sy = -curve(dz(a[1])), ix = curve(dz(rx)), iy = -curve(dz(ry)); if (Math.abs(sx)+Math.abs(sy)+Math.abs(ix)+Math.abs(iy)+l2+r2 > .15) this.lastPad = performance.now();
      o.steer += sx; o.climb += sy+iy*.8; o.strafe += ix; o.throttle = Math.max(o.throttle, r2); o.brake = Math.max(o.brake, l2); o.boost ||= b(map(0)) > .5 || b(5) > .5;
      const cur = p.buttons.map(x => x.pressed), names = { 0: 'cross', 1: 'circle', 2: 'square', 3: 'triangle', 4: 'l1', 8: 'share', 9: 'options', 12: 'up', 13: 'down', 14: 'left', 15: 'right' }; for (const i in names) { const j = map(+i); if (cur[j] && !this.prev[j]) { o.edge.add(names[i]); this.lastPad = performance.now(); } } this.prev = cur;
      const sv = Math.abs(a[1]) > .6 ? Math.sign(a[1]) : 0, sh = Math.abs(a[0]) > .6 ? Math.sign(a[0]) : 0; if (sv && sv !== this.sv) o.edge.add(sv > 0 ? 'sdown' : 'sup'); if (sh && sh !== this.sh) o.edge.add(sh > 0 ? 'sright' : 'sleft'); this.sv = sv; this.sh = sh; o.usingPad = performance.now()-(this.lastPad ?? -1e9) < 8000; }
    for (const k of this.hit) o.edge.add(k); this.hit.clear(); for (const n of ['steer','climb','strafe']) o[n] = Math.max(-1, Math.min(1, o[n])); if (invert) o.climb = -o.climb; return o; }
  rumble(strong, weak, ms) { const a = this.pad?.vibrationActuator; if (a?.playEffect) a.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => {}); }
}
