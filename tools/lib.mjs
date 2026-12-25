import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import fs from 'node:fs';
export const LA0 = 35.6355, LO0 = 139.717, GEOID = 36.7;
const D = Math.PI / 180, a = 6378137, f = 1 / 298.257223563, e2 = f * (2 - f);
const s0 = Math.sin(LA0 * D), W = Math.sqrt(1 - e2 * s0 * s0);
export const KX = a / W * Math.cos(LA0 * D) * D, KZ = a * (1 - e2) / W ** 3 * D;
/** lat/lon -> local metres: +x east, +z south */
export const ll2xz = (la, lo) => [(lo - LO0) * KX, -(la - LA0) * KZ];
export const xz2ll = (x, z) => [LA0 - z / KZ, LO0 + x / KX];
export function ecef2local(X, Y, Z) {
  const lo = Math.atan2(Y, X), p = Math.hypot(X, Y);
  let la = Math.atan2(Z, p * (1 - e2)), N = a, h = 0;
  for (let i = 0; i < 4; i++) { const s = Math.sin(la); N = a / Math.sqrt(1 - e2 * s * s); h = p / Math.cos(la) - N; la = Math.atan2(Z, p * (1 - e2 * N / (N + h))); }
  const [x, z] = ll2xz(la / D, lo / D); return [x, h - GEOID, z];
}
let io;
export async function readB3dm(file) {
  io ??= new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });
  const b = fs.readFileSync(file), fj = b.readUInt32LE(12), fb = b.readUInt32LE(16), bj = b.readUInt32LE(20), bb = b.readUInt32LE(24);
  let g = b.subarray(28 + fj + fb + bj + bb); g = g.subarray(0, g.readUInt32LE(8));
  const batch = bj ? JSON.parse(b.subarray(28 + fj + fb, 28 + fj + fb + bj).toString()) : {};
  const jl = g.readUInt32LE(12), json = JSON.parse(g.subarray(20, 20 + jl).toString());
  const rtc = json.extensions?.CESIUM_RTC?.center ?? [0, 0, 0];
  // drop the RTC requirement; it is applied by hand below
  json.extensionsRequired = json.extensionsRequired?.filter(e => e !== 'CESIUM_RTC'); json.extensionsUsed = json.extensionsUsed?.filter(e => e !== 'CESIUM_RTC'); delete json.extensions;
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]);
  const rest = g.subarray(20 + jl), out = Buffer.alloc(20 + js.length + rest.length);
  g.copy(out, 0, 0, 12); out.writeUInt32LE(out.length, 8); out.writeUInt32LE(js.length, 12); out.writeUInt32LE(0x4E4F534A, 16); js.copy(out, 20); rest.copy(out, 20 + js.length);
  const doc = await io.readBinary(new Uint8Array(out)); const prims = [];
  for (const n of doc.getRoot().listNodes()) { const m = n.getMesh(); if (!m) continue; const M = n.getWorldMatrix();
    for (const p of m.listPrimitives()) {
      const P = p.getAttribute('POSITION'), c = P.getCount(), pos = new Float64Array(c * 3), v = [];
      for (let i = 0; i < c; i++) { P.getElement(i, v);
        const x = M[0]*v[0]+M[4]*v[1]+M[8]*v[2]+M[12], y = M[1]*v[0]+M[5]*v[1]+M[9]*v[2]+M[13], z = M[2]*v[0]+M[6]*v[1]+M[10]*v[2]+M[14];
        pos.set(ecef2local(x + rtc[0], -z + rtc[1], y + rtc[2]), i * 3); }
      const T = p.getAttribute('TEXCOORD_0'), B = p.getAttribute('_BATCHID'), mat = p.getMaterial(), t = mat?.getBaseColorTexture();
      const uv = T ? new Float32Array(c * 2) : null; if (T) for (let i = 0; i < c; i++) { T.getElement(i, v); uv[i*2] = v[0]; uv[i*2+1] = v[1]; }
      const bid = new Uint32Array(c); if (B) for (let i = 0; i < c; i++) bid[i] = B.getScalar(i);
      const I = p.getIndices(), idx = I ? Uint32Array.from(I.getArray()) : Uint32Array.from({ length: c }, (_, i) => i);
      prims.push({ pos, uv, bid, idx, tex: t ? { data: t.getImage(), size: t.getSize(), mime: t.getMimeType() } : null, color: mat?.getBaseColorFactor() });
    } }
  return { prims, batch };
}
