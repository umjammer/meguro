// Sphere-vs-triangle world backed by a BVH, plus analytic river channel. No DOM dependencies.
import { BufferGeometry, BufferAttribute, Sphere, Vector3, Ray, DoubleSide } from 'three'; import { MeshBVH } from 'three-mesh-bvh';
const S = new Sphere(), P = new Vector3(), RAY = new Ray();
export class Collision {
  constructor(course, arrays) {
    this.course = course; let n = 0; for (const a of arrays) n += a.length; const pos = new Float32Array(n); n = 0; for (const a of arrays) { pos.set(a, n); n += a.length; }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); this.bvh = new MeshBVH(g, { maxLeafSize: 8 });
  }
  /** Pushes the sphere out of geometry. Returns the summed contact normal or null */
  resolve(p, r, out) {
    let hit = false; out.set(0, 0, 0); S.center.copy(p); S.radius = r;
    this.bvh.shapecast({ intersectsBounds: b => b.intersectsSphere(S), intersectsTriangle: t => { t.closestPointToPoint(S.center, P); const d = P.distanceTo(S.center); if (d < r && d > 1e-5) { P.subVectors(S.center, P).divideScalar(d); S.center.addScaledVector(P, r - d); out.add(P); hit = true; } } });
    if (hit) { p.copy(S.center); out.normalize(); return true; } return false;
  }
  /** Moves a small point by dir*dist, stopping r short of any surface. Fills out with the normal and returns true on contact */
  sweep(p, dir, dist, r, out) {
    RAY.origin.copy(p); RAY.direction.copy(dir); const h = this.bvh.raycastFirst(RAY, DoubleSide, 0, dist + r); if (!h) { p.addScaledVector(dir, dist); return false; }
    out.copy(h.face.normal); if (out.dot(dir) > 0) out.negate(); p.addScaledVector(dir, Math.max(0, h.distance - r)); return true;
  }
  /** channel walls, bank tops. l = course.locate(), f = course.at(l.s) */
  channel(p, r, l, f, out) {
    const bank = l.d > 0 ? f.bankR : f.bankL, sg = Math.sign(l.d) || 1, a = Math.abs(l.d);
    if (l.s > this.course.riverLen + 2) return false;
    if (a > f.half - r && p.y < bank + r) {
      const side = a - (f.half - r), up = bank + r - p.y;
      if (side < up) { p.x += f.tz*sg*side; p.z -= f.tx*sg*side; out.set(f.tz*sg, 0, -f.tx*sg); } else { p.y += up; out.set(0, 1, 0); }
      return true;
    }
    return false;
  }
}
