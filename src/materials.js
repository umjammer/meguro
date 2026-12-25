import * as THREE from 'three';
export const U = { uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, .95, .86) }, uDrone: { value: new THREE.Vector3() }, uDroneV: { value: new THREE.Vector3() }, uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 1 }, uNoise: { value: null }, uFade: { value: 0 } };
export const NOISE = /* glsl */`
float h11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q, q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ return vn(p)*.5+vn(p*2.03+7.1)*.25+vn(p*4.1+3.7)*.125+vn(p*8.3)*.0625; }
// individually visible fallen petals near the camera, averaged tint further away
float petals(vec2 p, float dens, float dist){ float a = 0.; for (int k = 0; k < 2; k++) { vec2 q = p*(9.+float(k)*4.)+float(k)*17.3, c = floor(q), r = h22(c); if (h21(c+3.1) < dens) { vec2 d = fract(q)-.5-(r-.5)*.85; float an = r.x*6.28; d = mat2(cos(an),-sin(an),sin(an),cos(an))*d; a = max(a, 1.-smoothstep(.75,1.,length(d*vec2(2.6,4.2)))); } } return mix(a, dens*.42, smoothstep(9., 34., dist)); }
`;
/** patch a standard material: v/f snippets get world position in vW */
export function patch(m, { head = '', vert = '', vhead = '', color = '', rough = '', normal = '', emis = '', key = '' }) {
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U, m.userData.uniforms ?? {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vWN; uniform float uTime; uniform vec3 uDrone;\n${vhead}`).replace('#include <project_vertex>', `${vert}\n vec4 wp_ = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n wp_ = instanceMatrix*wp_;\n#endif\n vW = (modelMatrix*wp_).xyz; vWN = normalize(mat3(modelMatrix)*objectNormal);\n#include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vWN; uniform float uTime, uReflOn; uniform vec3 uSun, uSunCol, uDrone, uDroneV; uniform sampler2D uRefl, uNoise; uniform mat4 uReflM;\n${NOISE}\n${head}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emis}`); };
  m.customProgramCacheKey = () => key || (vert + color + rough + normal + emis + vhead + head); return m;
}
export function noiseTexture() { // tiling normal map for water ripples
  const n = 256, h = new Float32Array(n*n), W = []; let s = 5; const r = () => (s = s*16807 % 2147483647)/2147483647; for (let i = 0; i < 46; i++) { const k = 2 + (i/46)**1.4*26, a = r()*6.283; W.push([Math.round(Math.cos(a)*k), Math.round(Math.sin(a)*k), r()*6.283, 1/k**1.05]); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (const [a, b, p, m] of W) v += Math.sin((a*x+b*y)/n*6.28318+p)*m; h[y*n+x] = v; }
  const d = new Uint8Array(n*n*4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = h[y*n+(x+1)%n]-h[y*n+(x+n-1)%n], dy = h[((y+1)%n)*n+x]-h[((y+n-1)%n)*n+x]; d.set([128+dx*190, 128+dy*190, 128+h[y*n+x]*50, 255], (y*n+x)*4); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export function waterMaterial() {
  return patch(new THREE.MeshStandardMaterial({ color: 0x1d2a20, roughness: .16, metalness: 0, envMapIntensity: .25 }), { key: 'water', head: `vec3 gN; float gP;`,
    color: `float wd = length(vW-cameraPosition); vec2 wx = vW.xz;
      float raft = smoothstep(.50,.70, fbm(wx*.075+vec2(uTime*.02,-uTime*.012))+.16*fbm(wx*.7)); raft = max(raft*.9, .05);
      gP = petals(wx-vec2(uTime*.12,uTime*.05), raft, wd); diffuseColor.rgb = mix(diffuseColor.rgb*(0.75+.5*fbm(wx*.05)), vec3(.86,.60,.66), gP);`,
    rough: `roughnessFactor = mix(roughnessFactor, .8, gP);`,
    normal: `vec2 n1 = texture2D(uNoise, vW.xz*.11+vec2(uTime*.035,uTime*.02)).xy-.5, n2 = texture2D(uNoise, vW.zx*.031-vec2(uTime*.015,uTime*.022)).xy-.5, n3 = texture2D(uNoise, vW.xz*.42+vec2(-uTime*.06,uTime*.05)).xy-.5;
      vec2 nn = (n1*.5+n2*.55+n3*.3)*.34*(1.-.6*smoothstep(60.,400.,wd));
      vec2 dd = vW.xz-uDrone.xz; float dh = max(0., uDrone.y-vW.y), dl = length(dd), sp = length(uDroneV.xz); vec2 vd = uDroneV.xz/max(sp,1.); float back = -dot(dd,vd), sideW = abs(dd.x*vd.y-dd.y*vd.x);
      float wash = exp(-dh*.42)*(exp(-dl*.42)*.8*sin(dl*5.-uTime*32.) + step(0.,back)*exp(-max(back,0.)*.045)*exp(-abs(sideW-back*.16)*1.6)*.9*sin(back*3.+sideW*4.)); nn += normalize(dd+1e-3)*wash*.5;
      gN = normalize(vec3(nn.x,1.,nn.y)); normal = normalize((viewMatrix*vec4(gN,0.)).xyz);`,
    emis: `{ vec3 V = normalize(cameraPosition-vW); float fr = .03+.97*pow(1.-max(dot(V,normalize(vec3(gN.x*.6,1.,gN.z*.6))),0.),4.2); vec4 rp = uReflM*vec4(vW,1.); vec2 ru = rp.xy/rp.w+gN.xz*vec2(.42,.6)*.5; vec3 rc = texture2D(uRefl, clamp(ru,.002,.998)).rgb; rc = min(rc, vec3(6.));
      totalEmissiveRadiance += rc*fr*(1.-gP)*uReflOn; float foam = clamp(exp(-dh*.7)*step(0.,back)*exp(-max(back,0.)*.09)*smoothstep(.6,.0,abs(sideW-back*.13))*step(.45,h21(floor(vW.xz*14.)))*smoothstep(20.,60.,sp),0.,1.); totalEmissiveRadiance += foam*.35; }` });
}
/** untextured PLATEAU buildings: windows, balconies and roofs from per-building seeds */
export function facadeMaterial() {
  return patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85, metalness: 0 }), { key: 'facade', vhead: 'attribute vec4 ext; varying vec4 vE;', vert: 'vE = ext;', head: 'varying vec4 vE; float gGlass;',
    color: `gGlass = 0.; { vec3 n = normalize(vWN); float sd = floor(vE.x+.5), H = vE.z, v = vE.y*.5, r1 = h11(sd+1.7), r2 = h11(sd*3.1+9.2), r3 = h11(sd*7.7+2.4); vec3 wall = r1 < .32 ? vec3(.62,.60,.56) : r1 < .5 ? vec3(.50,.42,.34) : r1 < .62 ? vec3(.36,.24,.18) : r1 < .8 ? vec3(.70,.69,.67) : r1 < .92 ? vec3(.36,.38,.40) : vec3(.55,.50,.40); wall *= .75+.35*r2;
      float dist = length(vW-cameraPosition);
      if (n.y > .5) { diffuseColor.rgb = mix(vec3(.33,.33,.32), r3 < .25 ? vec3(.20,.30,.25) : r3 < .45 ? vec3(.26,.22,.20) : vec3(.42,.41,.39), .6)*(.8+.35*fbm(vW.xz*.6)); }
      else if (n.y < -.5) diffuseColor.rgb = wall*.6;
      else { float u = dot(vW.xz, normalize(vec2(-n.z,n.x))+1e-5), small_ = step(H, 11.), office = step(.62,r3)*step(16.,H), fh = office > .5 ? 3.7 : 3.05, bw = office > .5 ? 1.6+r2 : small_ > .5 ? 3.4+r2*1.4 : 2.7+r2*2.2;
        vec2 g = vec2(u/bw, v/fh), c = floor(g), f = fract(g), w = fwidth(g)*.75+1e-4; float cell = h21(c+sd*3.7), top = step(v, H-.9);
        vec2 lo = office > .5 ? vec2(.04,.26) : small_ > .5 ? vec2(.28,.36) : vec2(.10,.36), hi = office > .5 ? vec2(.96,.90) : small_ > .5 ? vec2(.72,.80) : vec2(.90,.88);
        vec2 a = smoothstep(lo-w,lo+w,f)*(1.-smoothstep(hi-w,hi+w,f)); float win = a.x*a.y*top*(small_ > .5 ? step(.35,cell) : 1.); win *= step(.35, v/fh);
        wall *= .93+.12*fbm(vec2(u,v)*1.3); wall *= mix(.75,1.,smoothstep(0.,1.5,v)); vec2 tl = smoothstep(.0,.08,abs(fract(vec2(u*3.3,v*6.))-.5)*2.); wall *= mix(1., .93+.07*min(tl.x,tl.y), step(r2,.6)*(1.-smoothstep(12.,30.,dist)));
        float mull = 1.-smoothstep(0.,.02+w.x,abs(f.x-.5)); vec3 glass = mix(vec3(.045,.06,.07), vec3(.45,.43,.38), step(.72,cell)*(.4+.4*h21(c*1.7)))*(1.+.4*f.y); glass = mix(glass, wall*.7, mull*(1.-office*.5));
        vec3 col = mix(wall, glass, win); gGlass = win*(1.-mull)*(1.-step(.72,cell)*.7);
        if (office < .5 && small_ < .5 && r2 > .28) { float rail = smoothstep(.0-w.y,.0+w.y,f.y)*(1.-smoothstep(.34-w.y,.34+w.y,f.y))*top; vec3 pc = r3 < .3 ? vec3(.55,.62,.62) : wall*1.15; col = mix(col, pc, rail*.95); col *= 1.-.45*smoothstep(.62,1.,f.y)*(1.-rail); float sep = 1.-smoothstep(.015,.015+w.x,min(f.x,1.-f.x)); col = mix(col, wall*.75, sep*.8); gGlass *= 1.-rail; }
        diffuseColor.rgb = col; } }`,
    rough: 'roughnessFactor = mix(.86, .07, gGlass);', emis: 'if (vE.w > .5) { }' });
}
const TL = new THREE.TextureLoader();
export function tex(f, srgb, rep = 1) { const t = TL.load('/tex/' + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 12; t.repeat.set(rep, rep); return t; }
export const pbr = (n, rep, o = {}) => new THREE.MeshStandardMaterial({ map: tex(n + '_d.jpg', true, rep), normalMap: tex(n + '_n.jpg', false, rep), roughnessMap: tex(n + '_r.jpg', false, rep), vertexColors: true, ...o });
export function fenceTexture() { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#fff'; for (let i = 0; i < 16; i++) x.fillRect(i*32+12, 26, 7, 206); x.fillRect(0, 14, 512, 18); x.fillRect(0, 224, 512, 12); x.fillRect(0, 0, 20, 256); const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 12; return t; }
