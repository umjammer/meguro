const T = { Float32Array, Uint32Array, Uint16Array, Int8Array, Uint8Array };
export function unpack(ab) { const n = new DataView(ab).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, n))), o = 4 + n; return { ...h, get: i => { const [t, off, len] = h.arrays[i]; return new T[t](ab, o + off, len); } }; }
