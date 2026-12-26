// "Kabayan: Pasar Malam" (episode 3)
import * as THREE from 'three';
import {surface, kindOf, bladeGeo, foliage, makePost} from './hd.js';

const W = 1080, H = 1920, INK = '#1b1622';
const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setSize(W, H); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const OUT = document.createElement('canvas'); OUT.width = W; OUT.height = H;
const camera = new THREE.PerspectiveCamera(42, W / H, .05, 600);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = k => { k = clamp(k); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const rnd = s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src; });

// ---------------------------------------------------------------- bahan
const grad = new THREE.DataTexture(new Uint8Array([70, 140, 232, 255]), 4, 1, THREE.RedFormat); grad.needsUpdate = true;
const MC = new Map();
const mat = (color, o = {}) => { const key = color + JSON.stringify(o); if (!MC.has(key)) MC.set(key, surface(color, kindOf(color), o)); return MC.get(key); };
const inkMat = new THREE.MeshBasicMaterial({color: INK, side: THREE.BackSide});
function mesh(geo, m, parent = scene, x = 0, y = 0, z = 0, cast = true) {
  const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o;
}
const hull = o => o;
function inkHull(o, t) {   // garis tinta: cangkang terbalik
  const g = o.geometry.clone(); g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * t, p.getY(i) + n.getY(i) * t, p.getZ(i) + n.getZ(i) * t);
  o.add(new THREE.Mesh(g, inkMat)); return o;
}
const box = (w, h, d, m, p, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, p, x, y, z);
const cyl = (r0, r1, h, m, p, x, y, z, n = 10) => mesh(new THREE.CylinderGeometry(r0, r1, h, n), m, p, x, y, z);
const ball = (r, m, p, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = mesh(new THREE.SphereGeometry(r, 16, 12), m, p, x, y, z); o.scale.set(sx, sy, sz); return o; };
const group = (p = scene, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
function rod(a, b, r, m, p) { const d = b.clone().sub(a), o = cyl(r, r, d.length(), m, p, 0, 0, 0, 8); o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o; }
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// ---------------------------------------------------------------- karakter 3D (bentuk, baju, wajah dari kit)
function profile(im, unitW, unitH, ox, oy) {
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, im.width, im.height).data, ppu = im.width / unitW, rows = [];
  for (let y = 0; y < im.height; y++) { let a = -1, b = -1; for (let x = 0; x < im.width; x++) if (d[(y * im.width + x) * 4 + 3] > 140) { if (a < 0) a = x; b = x; }
    if (a >= 0 && b - a > 3) rows.push({y: y / ppu - oy, cx: (a + b) / 2 / ppu - ox, a: (b - a) / 2 / ppu}); }
  const avg = (x, y) => { const i = (Math.round(y) * im.width + Math.round(x)) * 4; return `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`; };
  return {rows, at: (ux, uy) => avg((ux + ox) * ppu, (uy + oy) * ppu)};
}
function loft(rows, depth, unitW, unitH, ox, oy, F) {   // mesh dari siluet: koordinat lokal (x, F - y, z)
  const N = 26, S = 36, pick = [];
  for (let i = 0; i <= N; i++) pick.push(rows[Math.round(i / N * (rows.length - 1))]);
  const pos = [], uv = [], front = [], back = [];
  pick.forEach(r => { for (let s = 0; s <= S; s++) { const th = s / S * Math.PI * 2, x = r.cx + r.a * .97 * Math.cos(th), z = r.a * depth * Math.sin(th);
    pos.push(x, F - r.y, z); uv.push((x + ox) / unitW, 1 - (r.y + oy) / unitH); } });
  for (let i = 0; i < N; i++) for (let s = 0; s < S; s++) { const a = i * (S + 1) + s, b = a + 1, c = a + S + 1, d = c + 1; (s < S / 2 ? front : back).push(a, b, c, b, d, c); }
  for (const i of [0, N]) { const r = pick[i], base = i * (S + 1), ci = pos.length / 3; pos.push(r.cx, F - r.y + (i ? -.06 : .06), 0); uv.push((r.cx + ox) / unitW, 1 - (r.y + oy) / unitH);
    for (let s = 0; s < S; s++) { const t = i ? [ci, base + s, base + s + 1] : [ci, base + s + 1, base + s]; (s < S / 2 ? front : back).push(...t); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([...front, ...back]); g.addGroup(0, front.length, 0); g.addGroup(front.length, back.length, 1); g.computeVertexNormals();
  const p = g.attributes.position; g.userData.center = V(0, (p.getY(0) + p.getY(p.count - 3)) / 2, 0); return g;
}
function outline(g, t) {
  const c = g.userData.center, o = g.clone(); o.clearGroups(); const p = o.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)).sub(c), l = v.length() || 1; v.multiplyScalar(1 + t / l).add(c); p.setXYZ(i, v.x, v.y, v.z); }
  return new THREE.Mesh(o, inkMat);
}
const EXPR = ['smirk', 'sly', 'laugh', 'grin', 'shock', 'shout', 'rage', 'sad'];
function ik(root, tg, a, b, pole, max = 1.15) {
  const d = tg.clone().sub(root); let L = d.length() || 1e-4; const u = d.clone().divideScalar(L);
  const k = Math.min(Math.max(1, L / (a + b)), max); a *= k; b *= k; if (L > a + b) L = a + b;
  const x = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - x * x));
  const n = pole.clone().addScaledVector(u, -pole.dot(u)).normalize();
  return [root.clone().addScaledVector(u, x).addScaledVector(n, h), root.clone().addScaledVector(u, L)];
}
class Actor {
  static async make(role, H_, seed) {
    const a = new Actor(), d = `assets/${role}/`, m = await (await fetch(d + 'meta.json')).json(), G = m.geom;
    const body = await img(d + 'body.png'), head = await img(d + 'head.png');
    const F = G.feet, u = H_ / (F + 1.05); Object.assign(a, {m, G, F, u, seed, face: {}});
    for (const e of EXPR) for (const v of ['', '_t', '_b']) { const t = new THREE.Texture(await img(`${d}f_${e}${v}.png`)); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8; a.face[e + v] = t; }
    a.root = group(scene); a.tilt = group(a.root); a.rig = group(a.tilt); a.root.scale.setScalar(u);
    const tex = im => { const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8; return t; };
    const toon = o => new THREE.MeshToonMaterial({gradientMap: grad, ...o});
    const emis = t => toon({map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .07});
    // badan
    const pb = profile(body, m.body.w, m.body.h, m.body.w / 2, m.body.oy);
    const bg = loft(pb.rows, .74, m.body.w, m.body.h, m.body.w / 2, m.body.oy, F);
    { const u_ = bg.attributes.uv, mid = (a.G.bx || 0) / m.body.w + .5; for (let i = 0; i < u_.count; i++) u_.setX(i, mid + (u_.getX(i) - mid) * .86); }
    a.hipY = F - G.hips[1]; a.cx = G.bx || 0;
    a.torso = group(a.rig, 0, a.hipY, 0); const inner = group(a.torso, -a.cx, -a.hipY, 0);
    const bm = new THREE.Mesh(bg, [emis(tex(body)), mat(m.colors.sleeve)]); bm.castShadow = true; inner.add(bm, outline(bg, .07));
    // kepala
    const ph = profile(head, m.head_c, m.head_c, m.head_c / 2, m.head_c / 2);
    const hg = loft(ph.rows, .93, m.head_c, m.head_c, m.head_c / 2, m.head_c / 2, 0);
    const skin = ph.at(.1, .2);
    a.head = group(a.torso, 0, F - G.neck[1] - a.hipY, 0); const hh = group(a.head, -G.neck[0], G.neck[1], 0);
    const skinM = toon({color: skin, emissive: skin, emissiveIntensity: .07}); const hm = new THREE.Mesh(hg, [skinM, skinM]); hm.castShadow = true; hh.add(hm, outline(hg, .075)); a.headMesh = hm;
    const fg = hg.clone(); fg.clearGroups(); fg.setIndex(Array.from(hg.index.array).slice(0, hg.groups[0].count));
    const fp = fg.attributes.position; for (let i = 0; i < fp.count; i++) fp.setXYZ(i, fp.getX(i) * 1.012, fp.getY(i) * 1.012, fp.getZ(i) * 1.02 + .012);
    a.faceMat = new THREE.MeshBasicMaterial({map: a.face.smirk, transparent: true, depthWrite: false, color: '#ffffff'});
    a.faceMesh = new THREE.Mesh(fg, a.faceMat); a.faceMesh.renderOrder = 2; hh.add(a.faceMesh);
    a.headTop = hh; a.skin = skin;
    // tangan & kaki (bertulang, dibentuk ulang tiap frame)
    a.limbs = [0, 1, 2, 3].map(() => { const o = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({color: INK})); o.castShadow = true; o.frustumCulled = false; a.rig.add(o); return o; });
    a.hands = [0, 1].map(() => ball(.17, new THREE.MeshBasicMaterial({color: INK}), a.rig, 0, 0, 0));
    a.feet = [0, 1].map(() => ball(.22, new THREE.MeshBasicMaterial({color: INK}), a.rig, 0, 0, 0, 1.15, .6, 1.6));
    a.joints = Array.from({length: 8}, (_, i) => ball(i < 4 ? .092 : .112, new THREE.MeshBasicMaterial({color: INK}), a.rig, 0, 0, 0));
    return a;
  }
  limb(i, p0, p1, p2, r) {
    const d = p2.clone().sub(p0).normalize(), k = Math.min(p0.distanceTo(p1), p1.distanceTo(p2)) * .25;
    const c = new THREE.CurvePath();
    c.add(new THREE.CubicBezierCurve3(p0, p0.clone().lerp(p1, .4), p1.clone().addScaledVector(d, -k), p1));
    c.add(new THREE.CubicBezierCurve3(p1, p1.clone().addScaledVector(d, k), p2.clone().lerp(p1, .4), p2));
    this.limbs[i].geometry.dispose(); this.limbs[i].geometry = new THREE.TubeGeometry(c, 20, r, 8, false);
  }
  apply(s, t) {
    const G = this.G, F = this.F, ph = this.seed * 1.7;
    this.root.position.set(s.x, s.y, s.z); this.root.rotation.y = s.yaw;
    this.tilt.position.set(0, Math.abs(s.lie), 0); this.tilt.rotation.z = -s.lie * Math.PI / 2;
    const breathe = Math.sin(t * 2.6 + ph), hipY = this.hipY - s.crouch + s.hop;
    this.torso.position.set(s.sway, hipY, 0); this.torso.rotation.set(s.lean, s.twist, s.side + .015 * Math.sin(t * 1.7 + ph));
    this.torso.scale.set(1 - .008 * breathe, 1 + .016 * breathe + s.squash, 1);
    this.head.rotation.set(s.hp + .025 * Math.sin(t * 2.1 + ph), s.hy + .05 * Math.sin(t * .9 + ph), s.hr + .03 * Math.sin(t * 1.4 + ph));
    this.root.updateMatrixWorld(true);
    const toRig = v => this.rig.worldToLocal(this.torso.localToWorld(v));
    const knees = [];
    [[G.hipL, s.fl, -1], [G.hipR, s.fr, 1]].forEach(([hp, f, sg], i) => {
      const p0 = toRig(V(hp[0] - this.cx, .12, 0));
      const tg = V(sg * .44 + f[0], .13 + f[1], f[2]);
      const [kn, ft] = ik(p0, tg, 1.17, 1.12, V(sg * .3, 0, 1));
      knees.push(kn); this.limb(2 + i, p0, kn, ft, .112);
      this.joints[4 + i * 2].position.copy(p0); this.joints[5 + i * 2].position.copy(kn);
      this.feet[i].position.set(ft.x, ft.y - .01, ft.z + .16);
    });
    [[G.shL, s.hl, -1, s.tl, s.wl, s.bl, s.bwl, s.kl], [G.shR, s.hr_, 1, s.tr, s.wr, s.br, s.bwr, s.kr]].forEach(([sh, h, sg, world, w, body_, bw, knee], i) => {
      const base = V(sg * (G.bw * .97 - .03), (F - sh[1]) - this.hipY, 0);   // bahu tepat di sisi badan
      const p0 = toRig(base.clone().add(V(sg * .08, 0, 0)));
      const local = base.clone().add(V(h[0], h[1], h[2]));
      if (Math.abs(local.x) < G.bw + .3 && local.z < .95 && local.y > -.1 && local.y < 1.9) local.z = .95;   // jangan tembus badan
      const tg = toRig(local);
      if (bw > 0) tg.lerp(toRig(V(...body_)), bw);
      if (knee > 0) tg.lerp(knees[i].clone().add(V(0, .05, .14)), knee);
      let max = 1.15; if (w > 0 && world) { tg.lerp(this.rig.worldToLocal(world.clone()), w); max = 1.6; }
      const [el, hd] = ik(p0, tg, .84, .8, V(sg, -.3, -.12), max);
      this.limb(i, p0, el, hd, .092); this.hands[i].position.copy(hd);
      this.joints[i * 2].position.copy(p0); this.joints[i * 2 + 1].position.copy(el);
    });
    let e = s.face, v = '';
    const blink = ((t * 24 + this.seed * 29) % (60 + this.seed % 4 * 11)) < 3;
    if (s.talk) v = s.talk > 1 ? '_t' : ''; else if (blink && !['laugh', 'grin'].includes(e)) v = '_b';
    this.faceMat.map = this.face[e + v]; this.faceMat.color.copy(FACE_TINT);
    this.root.updateMatrixWorld(true);
  }
  hand(i) { return this.hands[i].getWorldPosition(V(0, 0, 0)); }
}
const FACE_TINT = new THREE.Color('#ffffff');

// ---------------------------------------------------------------- pose & lintasan
const BASE = {face: 'smirk', lean: 0, side: 0, twist: 0, sway: 0, crouch: 0, hop: 0, squash: 0, lie: 0, hp: 0, hy: 0, hr: 0,
  hl: [-.35, -1.45, .15], hr_: [.35, -1.45, .15], fl: [0, 0, 0], fr: [0, 0, 0], bl: [-.3, .6, .9], br: [.3, .6, .9], bwl: 0, bwr: 0, kl: 0, kr: 0};
const P = o => ({...BASE, ...o});
function mix(a, b, k) {
  const r = {};
  for (const key in b) r[key] = typeof b[key] === 'number' ? lerp(a[key], b[key], k) : Array.isArray(b[key]) ? b[key].map((v, i) => lerp(a[key][i], v, k)) : (k > .35 ? b[key] : a[key]);
  return r;
}
function poseAt(keys, t) {   // [mulai, pose, lama_transisi]
  let i = 0; while (i < keys.length - 1 && t >= keys[i + 1][0]) i++;
  const [t0, p, d = .28] = keys[i]; if (!i) return {...p};
  const k = seg(t, t0, t0 + d), over = k < 1 ? Math.sin(k * Math.PI) * .12 : 0;
  return mix(keys[i - 1][1], p, clamp(ease(k) + over, 0, 1.12));
}
function pathAt(keys, t) {   // [t, x, z, yaw, y]
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], k = seg(t, a[0], b[0]), e = ease(k);
  return {x: lerp(a[1], b[1], e), z: lerp(a[2], b[2], e), yaw: lerp(a[3], b[3], ease(clamp(k * 2.5))), y: lerp(a[4] || 0, b[4] || 0, e)};
}


function instanced(geo, material, n, place, cast = false) {
  const m = new THREE.InstancedMesh(geo, material, n), d = new THREE.Object3D(); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false;
  for (let i = 0; i < n; i++) { place(d, i, m); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }
  scene.add(m); return m;
}
function tuftGeo(blades, h, spread, w) {
  const v = [], c = [];
  for (let b = 0; b < blades; b++) { const a = b * 2.4, r = spread * (b % 3) / 2, x = Math.cos(a) * r, z = Math.sin(a) * r, hh = h * (.7 + .3 * rnd(b)), lx = Math.cos(a) * h * .35, lz = Math.sin(a) * h * .2;
    v.push(x - w, 0, z, x + w, 0, z, x + lx, hh, z + lz); c.push(.55, .55, .55, .55, .55, .55, 1.15, 1.15, 1.15); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => [0, .8, .6][i % 3]), 3)); return g;
}
const leafMat = color => new THREE.MeshStandardMaterial({color, vertexColors: true, side: THREE.DoubleSide, roughness: .72, envMapIntensity: .5, emissive: color, emissiveIntensity: .1});
function frond(len, wid, color, parent) {   // daun melengkung
  const N = 14, v = [], c = [];
  const pt = (i, s) => { const k = i / N, w = wid * Math.sin(Math.PI * Math.min(.96, k * .92 + .04)) * (i % 2 ? 1 : .72); return [k * len, Math.sin(k * 2.4) * len * .28 - k * k * len * .3, s * w]; };
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) { v.push(...pt(i, 0), ...pt(i + 1, 0), ...pt(i, s), ...pt(i, s), ...pt(i + 1, 0), ...pt(i + 1, s)); for (let j = 0; j < 6; j++) { const k = s > 0 ? 1.1 : .82; c.push(k, k, k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals();
  return mesh(g, leafMat(color), parent);
}
const sway = [];
// ================================================================ dunia pasar malam
const sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight('#b8d8ff', '#7a5a34', 1), rim = new THREE.DirectionalLight('#bfe0ff', 1.0);
let post = null;
rim.position.set(6, 4, -8);
const U = {bulbs: [], lights: [], gondolas: []};
const glow = (hex, k = 2.4) => new THREE.MeshBasicMaterial({color: new THREE.Color(hex).multiplyScalar(k)});
const BULB = {};
function bulb(p, x, y, z, hex, r = .06) { const m = BULB[hex] || (BULB[hex] = glow(hex, 2.2)); const o = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), m); o.position.set(x, y, z); p.add(o); return o; }
const COL = ['#ffd24a', '#ff4a5a', '#4ad8ff', '#6aff7a', '#ff7ae0', '#fff2d0'];
function lamp(x, y, z, hex, pow, dist) { const l = new THREE.PointLight(hex, pow, dist, 1.6); l.position.set(x, y, z); l.userData.base = pow; scene.add(l); U.lights.push(l); return l; }
function stripes(a, b, n = 12) { const t = canvasTex(256, 64, g => { for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * 256 / n, 0, 256 / n + 1, 64); } }); t.wrapS = THREE.RepeatWrapping; return new THREE.MeshStandardMaterial({map: t, roughness: .8, side: THREE.DoubleSide}); }
function signTex(text, bg, fg, w = 1024, h = 256, size = 120) { return canvasTex(w, h, g => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 14; g.strokeRect(18, 18, w - 36, h - 36); g.fillStyle = fg; g.font = `900 ${size}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 6); }); }
function sign(p, tex_, w, h, x, y, z) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({map: tex_, side: THREE.DoubleSide, color: '#e8e8e8'})); o.position.set(x, y, z); p.add(o); return o; }
function deco() { return U.deco || (U.deco = group(scene)); }
function stringLights(a, b, n, sag, offset = 0) {
  let prev = a;
  for (let i = 1; i <= n; i++) { const k = i / n, p = a.clone().lerp(b, k); p.y -= Math.sin(k * Math.PI) * sag; rod(prev, p, .008, '#2a2028', deco()).castShadow = false; if (i < n) bulb(deco(), p.x, p.y - .09, p.z, COL[(i + offset) % COL.length], .055); prev = p; }
}

function wheel(cx, cy, cz, R) {
  const root = group(scene, cx, cy, cz), rot = group(root); U.wheel = {root, rot, R};
  for (const z of [-.62, .62]) {
    for (const r of [R, R * .68]) mesh(new THREE.TorusGeometry(r, .075, 8, 72), '#e8e4f0', rot, 0, 0, z);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; rod(V(0, 0, z), V(Math.cos(a) * R, Math.sin(a) * R, z), .045, i % 2 ? '#d8344a' : '#e8e4f0', rot);
      for (let j = 2; j <= 7; j++) bulb(rot, Math.cos(a) * R * j / 7.3, Math.sin(a) * R * j / 7.3, z + Math.sign(z) * .09, COL[i % 5], .058); }
    for (let i = 0; i < 80; i++) { const a = i / 80 * Math.PI * 2; bulb(rot, Math.cos(a) * (R + .14), Math.sin(a) * (R + .14), z, COL[Math.floor(i / 2) % 5], .065); }
    for (const x of [-1, 1]) rod(V(cx + x * R * .55, 0, cz + z * 1.9), V(cx, cy, cz + z * 1.5), .16, '#3a6ac8', scene);
    ball(.34, '#e8b83a', root, 0, 0, z * 1.6);
  }
  rod(V(0, 0, -1.05), V(0, 0, 1.05), .14, '#8a8a98', root);
  for (let i = 0; i < 8; i++) { const g = group(scene), c = ['#e8424a', '#f0a81e', '#2f9ad8', '#3aa85a', '#d85ab0', '#8a5ae0', '#e8682a', '#20b0a0'][i];
    // keranjang: origin = titik gantung
    const floor = -1.95;
    box(2.0, .14, 1.15, c, g, 0, floor, 0); box(2.0, .68, .08, c, g, 0, floor + .4, .56); box(2.0, .68, .08, c, g, 0, floor + .4, -.56);
    for (const x of [-.98, .98]) box(.08, .68, 1.15, c, g, x, floor + .4, 0);
    box(2.08, .09, 1.23, '#fff2d0', g, 0, floor + .76, 0).visible = false;
    for (const z of [-.6, .6]) box(2.08, .08, .08, '#fff2d0', g, 0, floor + .76, z);
    for (const x of [-.96, .96]) rod(V(x, floor + .7, 0), V(x, -.12, 0), .035, '#d8d8e0', g);
    const roof = mesh(new THREE.CylinderGeometry(.16, 1.22, .34, 8, 1), c, g, 0, -.02, 0); roof.scale.z = .62;
    for (let k = 0; k < 9; k++) bulb(g, -.92 + k * .23, floor + .2, .62, COL[(k + i) % 5], .04);
    U.gondolas.push(g); }
}
function rodZ(g) { if (!g.userData.axle) { g.userData.axle = 1; rod(V(0, 0, -.98), V(0, 0, 0), .07, '#8a8a98', g); } }
function placeWheel(angle) {
  const {root, rot, R} = U.wheel; rot.rotation.z = angle;
  U.gondolas.forEach((g, i) => { const a = angle + i * Math.PI / 4 + Math.PI / 2; g.position.set(root.position.x + Math.cos(a) * R, root.position.y + Math.sin(a) * R, root.position.z + 1.6); rodZ(g); });
}

function carousel(x, z) {
  const g = group(scene, x, 0, z); U.carousel = g;
  cyl(2.3, 2.45, .3, '#8a3a5a', g, 0, .15, 0, 32); cyl(.2, .2, 3.1, '#e8b83a', g, 0, 1.8, 0, 16);
  mesh(new THREE.ConeGeometry(2.65, 1.25, 32, 1, true), stripes('#e8424a', '#fff0d8', 16), g, 0, 3.85, 0); ball(.16, '#e8b83a', g, 0, 4.55, 0);
  mesh(new THREE.CylinderGeometry(2.65, 2.65, .28, 32, 1, true), stripes('#2f7ac8', '#f8d860', 32), g, 0, 3.1, 0);
  for (let i = 0; i < 30; i++) { const a = i / 30 * 6.283; bulb(g, Math.cos(a) * 2.68, 2.95, Math.sin(a) * 2.68, COL[i % 5], .06); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + .3, h = group(g, Math.cos(a) * 1.75, 1.1 + (i % 2) * .35, Math.sin(a) * 1.75); h.rotation.y = -a;
    const c = ['#f4ecdc', '#c87830', '#6ab8e8'][i % 3];
    rod(V(0, -.8 - (i % 2) * .35, 0), V(0, 2.1, 0), .028, '#e8d890', h);
    ball(.3, c, h, 0, 0, 0, 1, .8, 1.7); rod(V(0, .05, .35), V(0, .5, .55), .11, c, h); ball(.15, c, h, 0, .57, .65, 1, .9, 1.5); for (const sx of [-.07, .07]) mesh(new THREE.ConeGeometry(.045, .14, 6), c, h, sx, .75, .58);
    for (const sx of [-.17, .17]) for (const sz of [-.3, .3]) rod(V(sx, -.1, sz), V(sx, -.55, sz * 1.5), .05, c, h);
    ball(.14, '#d8344a', h, 0, .22, 0, 1.4, .5, 1.2); rod(V(0, .15, -.45), V(0, -.25, -.68), .07, '#5a2a1a', h); }
}
function baksoCart(x, z, ry) {
  const g = group(scene, x, 0, z); g.rotation.y = ry; U.cart = g;
  box(1.7, .55, .85, '#2f8ac8', g, 0, .72, 0); box(1.78, .09, .93, '#d8a860', g, 0, 1.04, 0);
  for (const sx of [-.82, .82]) for (const sz of [-.4, .4]) rod(V(sx, 1.05, sz), V(sx, 1.95, sz), .03, '#d8a860', g);
  box(1.95, .12, 1.1, '#d8342c', g, 0, 2.02, 0); sign(g, signTex('BAKSO', '#fff0c8', '#c8241c', 512, 160, 110), 1.6, .46, 0, 2.3, .5);
  const glass = new THREE.MeshStandardMaterial({color: '#bfe8ff', transparent: true, opacity: .25, roughness: .05}); mesh(new THREE.BoxGeometry(.85, .5, .7), glass, g, -.38, 1.36, 0, false);
  for (let i = 0; i < 18; i++) ball(.075, '#c89878', g, -.68 + (i % 6) * .12, 1.16 + Math.floor(i / 6) * .09, (rnd(i) - .5) * .4);
  cyl(.27, .24, .4, '#b8c0c8', g, .45, 1.28, 0, 24); cyl(.29, .29, .04, '#8a929a', g, .45, 1.5, 0, 24);
  for (let i = 0; i < 4; i++) cyl(.11, .07, .06, '#f4f0e8', g, .06, 1.12 + i * .055, .28, 18);
  for (const sx of [-.55, .55]) { const w = mesh(new THREE.TorusGeometry(.32, .05, 8, 30), '#2a2430', g, sx, .37, .47); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; rod(V(-Math.cos(a) * .3, -Math.sin(a) * .3, 0), V(Math.cos(a) * .3, Math.sin(a) * .3, 0), .015, '#d8a860', w); } }
  rod(V(.85, .75, -.3), V(1.35, .95, -.3), .03, '#8a5a2c', g); rod(V(.85, .75, .3), V(1.35, .95, .3), .03, '#8a5a2c', g);
  sign(g, signTex('MANG UDIN', '#2f8ac8', '#fff0c8', 512, 128, 68), 1.4, .35, 0, .72, .435);
  bulb(g, 0, 1.85, .3, '#ffd890', .1);
  U.steam = []; const sm = new THREE.SpriteMaterial({map: canvasTex(64, 64, c => { const r = c.createRadialGradient(32, 32, 2, 32, 32, 30); r.addColorStop(0, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); }), transparent: true, depthWrite: false});
  for (let i = 0; i < 10; i++) { const o = new THREE.Sprite(sm); g.add(o); U.steam.push(o); }
}
function cottonCandy(p, x, y, z, s = 1, hex = '#ff9ac8') {
  const g = group(p, x, y, z); g.scale.setScalar(s); rod(V(0, 0, 0), V(0, .42, 0), .016, '#d8b878', g);
  for (let i = 0; i < 16; i++) { const a = i * 2.4, h = (i % 5) / 5; ball(.09 + rnd(i) * .05, mat(hex, {emissive: '#3a1020'}), g, Math.cos(a) * .09 * (1 - Math.abs(h - .4)), .44 + h * .24, Math.sin(a) * .09 * (1 - Math.abs(h - .4))); }
  return g;
}
function candyStall(x, z, ry) {
  const g = group(scene, x, 0, z); g.rotation.y = ry;
  box(1.6, .8, .8, '#e85a9a', g, 0, .4, 0); box(1.7, .08, .9, '#fff0d8', g, 0, .84, 0);
  for (const sx of [-.78, .78]) rod(V(sx, .8, -.38), V(sx, 2.25, -.38), .03, '#fff0d8', g);
  const awn = mesh(new THREE.CylinderGeometry(.62, .62, 1.9, 20, 1, true, 0, Math.PI), stripes('#ff6aa8', '#fff6e8', 10), g, 0, 2.2, -.1); awn.rotation.z = Math.PI / 2; awn.scale.z = .5;
  sign(g, signTex('GULALI', '#fff0f8', '#d8246a', 512, 160, 110), 1.3, .4, 0, .48, .41);
  for (let i = 0; i < 7; i++) cottonCandy(g, -.65 + i * .22, .86, .05 + (i % 2) * .15, .85, i % 3 ? '#ff9ac8' : '#9ad8ff');
}
function balloons(x, y, z) {
  const g = group(scene, x, 0, z); U.balloons = [];
  rod(V(0, 0, 0), V(0, 1.2, 0), .03, '#8a5a2c', g);
  for (let i = 0; i < 17; i++) { const p = V((rnd(i) - .5) * 1.5, y + rnd(i + 1) * 1.15, (rnd(i + 2) - .5) * .8); const b = group(g, p.x, p.y, p.z);
    ball(.21, new THREE.MeshStandardMaterial({color: COL[i % 5], roughness: .18, emissive: COL[i % 5], emissiveIntensity: .12}), b, 0, 0, 0, 1, 1.22, 1); mesh(new THREE.ConeGeometry(.04, .07, 8), COL[i % 5], b, 0, -.28, 0);
    rod(V(0, 1.2, 0), p.clone().add(V(0, -.28, 0)), .004, '#e8e8f0', g).castShadow = false; U.balloons.push(b); }
}
function tent(x, z, a, b, label, ry = 0) {
  const g = group(scene, x, 0, z); g.rotation.y = ry;
  for (const sx of [-1.3, 1.3]) for (const sz of [-.8, .8]) rod(V(sx, 0, sz), V(sx, 2.1, sz), .045, '#8a8a98', g);
  const roof = mesh(new THREE.ConeGeometry(2.1, .95, 4, 1, true), stripes(a, b, 16), g, 0, 2.55, 0); roof.rotation.y = Math.PI / 4; roof.scale.z = .68;
  box(2.7, .75, .7, a, g, 0, .5, .4); sign(g, signTex(label, b, a, 512, 128, 70), 2.2, .55, 0, 1.95, .98);
  for (let i = 0; i < 12; i++) bulb(g, -1.3 + i * .236, 2.22, .99, COL[i % 5], .045);
  for (let i = 0; i < 16; i++) ball(.11, COL[(i * 3) % 5], g, -1.15 + (i % 8) * .33, .98 + Math.floor(i / 8) * .13, .45 - Math.floor(i / 8) * .2);
}
function gate(z) {
  const g = U.gate = group(scene, 0, 0, z);
  for (const x of [-2.7, 2.7]) { for (let i = 0; i < 9; i++) cyl(.17, .17, .42, i % 2 ? '#d8342c' : '#f4ecdc', g, x, .21 + i * .42, 0, 16); ball(.24, '#e8b83a', g, x, 4.0, 0); for (let i = 0; i < 12; i++) bulb(g, x + (i % 2 ? .19 : -.19), .4 + i * .3, .08, COL[i % 5], .055); }
  box(5.6, 1.0, .18, '#7a2430', g, 0, 4.0, -.02); sign(g, signTex('PASAR MALAM', '#2a1450', '#ffd84a', 1024, 196, 116), 5.2, .92, 0, 4.0, .09);
  for (let i = 0; i < 30; i++) { bulb(g, -2.7 + i * .186, 4.56, .08, COL[i % 5], .055); bulb(g, -2.7 + i * .186, 3.44, .08, COL[(i + 2) % 5], .055); }
}
function bicycle() {   // depan = +z
  const g = group(scene), red = '#e0362e', chrome = mat('#c8d0d8');
  const wheels = [-.62, .62].map(z => { const w = group(g, 0, .36, z); w.rotation.y = Math.PI / 2;
    mesh(new THREE.TorusGeometry(.34, .045, 10, 40), '#1c1c24', w); mesh(new THREE.TorusGeometry(.29, .014, 8, 40), chrome, w);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 8; rod(V(-Math.cos(a) * .29, -Math.sin(a) * .29, 0), V(Math.cos(a) * .29, Math.sin(a) * .29, 0), .006, chrome, w); }
    const f = mesh(new THREE.TorusGeometry(.42, .022, 6, 30, 2.3), red, w); f.rotation.z = .42; return w; });
  const C_ = V(0, .36, -.02), S_ = V(0, .78, -.18), H_ = V(0, .82, .42), RW = V(0, .36, -.62), FW = V(0, .36, .62);
  for (const [a, b] of [[RW, C_], [RW, S_], [C_, S_], [C_, H_], [S_, H_], [H_, FW]]) rod(a, b, .03, red, g);
  rod(S_, V(0, .9, -.21), .022, chrome, g); box(.15, .07, .28, '#2a1c18', g, 0, .93, -.2);
  rod(H_, V(0, 1.08, .36), .022, chrome, g); rod(V(-.27, 1.1, .33), V(.27, 1.1, .33), .02, chrome, g); for (const x of [-.27, .27]) rod(V(x * .7, 1.1, .33), V(x * 1.15, 1.1, .33), .03, '#1c1c24', g);
  box(.26, .04, .42, chrome, g, 0, .76, -.68); box(.24, .08, .36, '#d8426a', g, 0, .81, -.68); rod(V(0, .76, -.82), RW, .014, chrome, g);
  // keranjang + bel + lampu
  const bk = group(g, 0, .92, .66); box(.34, .02, .26, '#c8963c', bk, 0, -.1, 0); for (const y of [-.04, .03, .1]) for (const [w_, d_, x, z] of [[.34, .02, 0, .13], [.34, .02, 0, -.13], [.02, .26, .17, 0], [.02, .26, -.17, 0]]) box(w_, .022, d_, '#c8963c', bk, x, y, z);
  ball(.045, '#e8c850', g, .14, 1.14, .34); bulb(g, 0, .86, .8, '#fff2c0', .07);
  const crank = group(g, 0, .36, -.02); mesh(new THREE.TorusGeometry(.1, .018, 8, 20), chrome, crank).rotation.y = Math.PI / 2;
  const pedals = [-1, 1].map(sg => box(.13, .04, .09, '#1c1c24', g, sg * .15, .36, -.02));
  const arms = [-1, 1].map(() => cyl(.018, .018, .15, chrome, g, 0, 0, 0, 8));
  return {g, wheels, pedals, arms};
}
function setPedal(bk, ph) {
  [-1, 1].forEach((sg, i) => { const a = ph + i * Math.PI, y = .36 + Math.sin(a) * .15, z = -.02 + Math.cos(a) * .15; bk.pedals[i].position.set(sg * .15, y, z);
    const p0 = V(sg * .1, .36, -.02), p1 = V(sg * .1, y, z), o = bk.arms[i]; o.position.copy(p0).add(p1).multiplyScalar(.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), p1.sub(p0).normalize()); });
  for (const w of bk.wheels) w.rotation.x = ph * 1.8;
}

function buildWorld() {
  scene.add(sun, sun.target, hemi, rim);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, {left: -12, right: 12, top: 14, bottom: -8, near: 1, far: 60}); sun.shadow.bias = -.0003; sun.shadow.normalBias = .03;
  // langit malam, bintang, bulan
  U.sky = new THREE.ShaderMaterial({side: THREE.BackSide, depthWrite: false, fog: false, uniforms: {top: {value: new THREE.Color('#0a0c30')}, hor: {value: new THREE.Color('#4a2a68')}},
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 d; uniform vec3 top,hor; void main(){ float y=max(d.y,0.); gl_FragColor=vec4(mix(hor,top,pow(clamp(y*2.2,0.,1.),.6)),1.);\n#include <colorspace_fragment>\n}'});
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(280, 32, 24), U.sky));
  for (let i = 0; i < 420; i++) { const a = rnd(i) * 6.283, e = .05 + rnd(i + 1) * 1.3, r = 240; const s_ = bulb(scene, Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r, '#cfd8ff', .14 + Math.pow(rnd(i + 2), 4) * .4); s_.material.fog = false; (U.starList || (U.starList = [])).push(s_); }
  const moon = new THREE.Mesh(new THREE.SphereGeometry(5.2, 32, 24), glow('#fff4cc', 1.25)); moon.material.fog = false; moon.position.set(-38, 62, -170); scene.add(moon); U.moon = moon;
  for (const [x, y, r] of [[-1.6, 1.4, 1.1], [1.8, -.6, .8], [-.4, -2.2, .65]]) { const c = new THREE.Mesh(new THREE.CircleGeometry(r, 20), glow('#d8cc9c', 1.1)); c.material.fog = false; c.position.set(x, y, 5.25); moon.add(c); }
  // gunung, kampung, pohon kelapa
  for (const [x, z, r, h] of [[-48, -105, 40, 26], [18, -125, 55, 34], [72, -100, 38, 22]]) mesh(new THREE.ConeGeometry(r, h, 40), '#1c1840', scene, x, h / 2 - 1, z, false);
  for (let i = 0; i < 18; i++) { const x = -42 + i * 5 + rnd(i) * 2, z = -34 - rnd(i + 1) * 14, g = group(scene, x, 0, z); box(2.6, 1.6, 2, '#3a3458', g, 0, .8, 0); const rf = mesh(new THREE.ConeGeometry(2.1, 1.1, 4), '#4a2a40', g, 0, 2.1, 0); rf.rotation.y = Math.PI / 4; for (const sx of [-.6, .6]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(.45, .45), glow('#ffb84a', 1.3)); w.position.set(sx, .9, 1.01); g.add(w); } }
  for (let i = 0; i < 16; i++) { const x = -34 + i * 4.6 + rnd(i + 3) * 2, z = -24 - rnd(i + 5) * 22, h = 4.5 + rnd(i) * 3; if (Math.abs(x) < 3) continue; const top = V(x + rnd(i + 1) - .5, h, z); rod(V(x, 0, z), top, .14, '#2c2238', scene);
    for (let j = 0; j < 8; j++) { const a = j * .785; const m1 = top.clone().add(V(Math.cos(a) * .9, .3, Math.sin(a) * .9)), m2 = top.clone().add(V(Math.cos(a) * 1.9, -.4, Math.sin(a) * 1.9)); rod(top, m1, .07, '#16402e', scene); rod(m1, m2, .045, '#16402e', scene); } }
  // tanah alun-alun, jalan batu, rumput
  const gr = mesh(new THREE.PlaneGeometry(220, 220), '#8a6a4a', scene, 0, -.01, -40, false); gr.rotation.x = -Math.PI / 2;
  instanced(new THREE.CylinderGeometry(.2, .22, .04, 7), mat('#a89a90'), 420, (d, i) => { const r = Math.floor(i / 7), c = i % 7; d.position.set(-1.35 + c * .45 + (r % 2) * .2 + (rnd(i) - .5) * .1, .005, 12 - r * .38); d.rotation.y = rnd(i + 1) * 3; d.scale.set(.8 + rnd(i + 2) * .4, 1, .8 + rnd(i + 3) * .3); });
  instanced(bladeGeo(5, .16, .06, .012), leafMat('#3f7a44'), 2600, (d, i) => { const sg = i % 2 ? 1 : -1; d.position.set(sg * (5.5 + rnd(i) * 9), 0, 10 - rnd(i + 1) * 30); d.scale.setScalar(.6 + rnd(i + 2)); d.rotation.y = rnd(i + 3) * 6; });
  instanced(new THREE.DodecahedronGeometry(.05, 0), mat('#c8b090'), 500, (d, i) => { d.position.set(-7 + rnd(i) * 14, .01, -8 + rnd(i + 1) * 18); d.scale.set(1, .5, 1).multiplyScalar(.3 + rnd(i + 2)); d.rotation.y = i; }, true);
  for (let i = 0; i < 160; i++) { const c = mesh(new THREE.PlaneGeometry(.07, .05), mat(COL[i % 5], {side: THREE.DoubleSide}), scene, -4 + rnd(i) * 8, .03, -5 + rnd(i + 7) * 13, false); c.rotation.set(-Math.PI / 2, 0, rnd(i + 2) * 6); }
  // wahana dan lapak
  wheel(0, 6.6, -10.5, 5.0); placeWheel(0); carousel(6.0, -5.2);
  baksoCart(-3.1, -1.2, .45); candyStall(3.0, -.6, -.5); balloons(-4.6, 2.2, -4.2);
  tent(-7.2, -7.5, '#2f7ac8', '#fff0d8', 'LEMPAR GELANG', .4); tent(8.4, -11, '#3aa85a', '#f8e870', 'RUMAH HANTU', -.4); tent(5.2, 2.4, '#e8682a', '#fff0d8', 'MAINAN', -1.0); tent(-5.8, 2.6, '#8a4ac8', '#f8e870', 'ES CAMPUR', 1.0);
  gate(-3.9);
  // tiang lampu hias
  const poles = [[-3.9, 2.8], [3.9, 2.8], [-4.6, -3.6], [4.3, -3.2], [-3.0, -8], [3.6, -8]];
  for (const [x, z] of poles) { rod(V(x, 0, z), V(x, 3.7, z), .055, '#5a3a2a', deco()); ball(.09, '#e8b83a', deco(), x, 3.75, z); }
  const P3 = i => V(poles[i][0], 3.65, poles[i][1]);
  [[0, 2], [2, 4], [1, 3], [3, 5], [2, 3], [4, 5], [0, 1]].forEach(([a, b], i) => stringLights(P3(a), P3(b), 18, i === 6 ? .7 : .45, i));
  // lampion merah
  for (let i = 0; i < 9; i++) { const x = -3.2 + i * .8, y = 3.05 - Math.sin(i / 8 * Math.PI) * .35, z = -1.9; const o = mesh(new THREE.SphereGeometry(.17, 16, 12), glow(i % 2 ? '#ff3a28' : '#ff9a1e', 1.25), scene, x, y, z, false); o.scale.y = .85; cyl(.07, .07, .05, '#e8b83a', scene, x, y + .16, z); cyl(.07, .07, .05, '#e8b83a', scene, x, y - .16, z); rod(V(x, y - .18, z), V(x, y - .33, z), .012, '#e8b83a', scene); }
  stringLights(V(-3.9, 3.2, -1.9), V(3.9, 3.2, -1.9), 30, -.02);
  lamp(-3.0, 2.0, -.4, '#ffc070', 9, 9); lamp(2.9, 2.1, .3, '#ff80c0', 8, 9); lamp(0, 3.4, -3.0, '#ffd090', 16, 13); lamp(0, 3.0, 2.6, '#ffe0b0', 3.5, 10); lamp(6, 2.6, -3.0, '#ffb060', 14, 10); lamp(0, 5.5, -8.0, '#b070ff', 40, 18);
  U.bike = bicycle();
}


// ================================================================ keramaian: pengunjung 2D, lapak & wahana tambahan
const CR = {tex: [], meta: null, cards: [], fw: [], beams: [], swing: null};
let SOFT = null;
function person(i, x, z, h = 1.62, o = {}) {
  const ph = h * 7.8 / 5.95, k = i % CR.tex.length, geo = new THREE.PlaneGeometry(ph * 6 / 7.8, ph);
  geo.translate(0, ph * (CR.meta.foot[k] - .5), 0);
  const m = new THREE.MeshBasicMaterial({map: CR.tex[k], alphaTest: .5, side: THREE.DoubleSide});
  const c = new THREE.Mesh(geo, m); (o.parent || scene).add(c); c.position.set(x, o.y || 0, z); if (o.flip) c.scale.x = -1;
  CR.cards.push({c, m, tint: o.tint || '#a890a8', sil: !!o.sil});
  if (!o.parent && !o.y) { const sh = new THREE.Mesh(new THREE.PlaneGeometry(h * .55, h * .35), new THREE.MeshBasicMaterial({map: SOFT, transparent: true, depthWrite: false})); sh.rotation.x = -Math.PI / 2; sh.position.set(x, .03, z); scene.add(sh); }
  return c;
}
function bunting(a, b, n, sag, off = 0) {
  let prev = a;
  for (let i = 1; i <= n; i++) { const k = i / n, p = a.clone().lerp(b, k); p.y -= Math.sin(k * Math.PI) * sag; rod(prev, p, .006, '#d8d0e0', deco()).castShadow = false;
    const mid = prev.clone().add(p).multiplyScalar(.5), d = p.clone().sub(prev), g = new THREE.BufferGeometry(); const hw = d.clone().multiplyScalar(.36);
    g.setFromPoints([mid.clone().sub(hw), mid.clone().add(hw), mid.clone().add(V(0, -.24, 0))]); g.computeVertexNormals();
    mesh(g, mat(COL[(i + off) % COL.length], {side: THREE.DoubleSide, emissive: COL[(i + off) % COL.length], emissiveIntensity: .18}), deco(), 0, 0, 0, false); prev = p; }
}
function swingShip(x, z) {
  const g = group(scene, x, 0, z);
  for (const sz of [-1.1, 1.1]) for (const sx of [-2.6, 2.6]) rod(V(sx, 0, sz), V(0, 5.6, sz * .7), .12, '#d8344a', g);
  rod(V(0, 5.6, -.9), V(0, 5.6, .9), .14, '#e8b83a', g);
  const sw = group(g, 0, 5.6, 0); CR.swing = sw;
  for (const sx of [-1.6, 1.6]) for (const sz of [-.55, .55]) rod(V(0, 0, sz), V(sx, -3.7, sz), .05, '#e8e4f0', sw);
  const hull_ = mesh(new THREE.CylinderGeometry(2.6, 2.6, 1.2, 32, 1, false, -Math.PI * .28, Math.PI * .56), '#2f8a5a', sw, 0, -2.0, 0); hull_.rotation.x = -Math.PI / 2;
  box(3.9, .18, 1.35, '#e8b83a', sw, 0, -3.72, 0);
  for (let i = 0; i < 22; i++) bulb(sw, -1.9 + i * .18, -3.82, .7, COL[i % 5], .06);
  for (let i = 0; i < 6; i++) person(i * 3 + 1, -1.45 + i * .58, .72, 1.3, {parent: sw, y: -4.35});
  sw.rotation.z = .32;
}
function foodStall(x, z, ry, label, awnA, awnB, coals) {
  const g = group(scene, x, 0, z); g.rotation.y = ry;
  box(1.6, .8, .75, awnA, g, 0, .4, 0); box(1.7, .08, .85, '#d8a860', g, 0, .84, 0);
  for (const sx of [-.8, .8]) rod(V(sx, .8, -.36), V(sx, 2.15, -.36), .035, '#8a5a2c', g);
  const roof = mesh(new THREE.BoxGeometry(2.0, .06, 1.2), stripes(awnA, awnB, 10), g, 0, 2.18, -.05); roof.rotation.x = .18;
  sign(g, signTex(label, awnB, awnA, 512, 150, 78), 1.45, .42, 0, .45, .39);
  if (coals) { box(.9, .12, .4, '#3a3036', g, -.25, .94, .05); for (let i = 0; i < 12; i++) bulb(g, -.62 + i * .066, 1.01, .05 + (i % 2) * .08, i % 3 ? '#ff6a1a' : '#ffb030', .035);
    for (let i = 0; i < 6; i++) { const c = cyl(.055, .04, .34, '#f0c030', g, -.6 + i * .14, 1.07, .06, 10); c.rotation.x = Math.PI / 2; } }
  else for (let i = 0; i < 10; i++) { const c = cyl(.11, .09, .09, i % 2 ? '#e8e0d0' : '#c86a30', g, -.62 + (i % 5) * .31, .93, -.16 + Math.floor(i / 5) * .3, 14); }
  person(Math.abs(Math.round(x * 7 + z)) % 24, x - Math.sin(ry) * .65, z - Math.cos(ry) * .65, 1.65, {tint: '#d8b8a8'});
  bulb(g, 0, 1.95, .3, '#ffd890', .09);
}
function table(x, z, a, b) {
  for (const [dx, i] of [[-.34, a], [.34, b]]) person(i, x + dx, z - .42, 1.45, {y: -.28});
  cyl(.62, .62, .07, '#c8884a', scene, x, .66, z, 24); cyl(.06, .08, .66, '#6a4a2a', scene, x, .33, z);
  for (const dx of [-.28, .12, .34]) { cyl(.12, .07, .08, '#f4f0e8', scene, x + dx, .74, z + (dx > 0 ? .15 : -.1), 16); }
  cyl(.04, .04, .24, '#d8342c', scene, x, .82, z - .15);
  for (const dx of [-.85, .85]) { cyl(.19, .19, .06, '#2f8ac8', scene, x + dx, .42, z + .1, 16); cyl(.05, .07, .42, '#5a3a2a', scene, x + dx, .21, z + .1); }
}
function buildCrowd() {
  SOFT = canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 3, 32, 32, 31); r.addColorStop(0, 'rgba(10,4,16,.6)'); r.addColorStop(1, 'rgba(10,4,16,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  // pengunjung di sisi jalan (tengah dibiarkan kosong untuk tokoh utama)
  const near = [[-2.35,.6],[-1.95,-.15],[2.0,.55],[2.6,1.35],[-2.55,1.9],[-1.9,-2.3],[-1.35,-2.9],[1.55,-2.4],[2.25,-2.0],[-4.0,.3],[-4.5,.9],[4.1,-.2],[4.6,.5],[-3.9,4.2],[4.3,4.4],[-2.3,-3.2],[3.6,-2.5],[-5.2,-1.8]];
  near.forEach(([x, z], i) => person(i * 5 + 2, x, z, 1.55 + rnd(i) * .2, {flip: i % 2 === 0}));
  // anak-anak
  [[-2.0,.75],[2.45,.2],[-1.5,-2.0],[1.8,-3.0],[-3.6,1.6],[1.2,-5.5]].forEach(([x, z], i) => person([0, 15, 1, 11, 9, 17][i], x, z, .98 + rnd(i + 3) * .12));
  // kerumunan tengah, di balik gapura
  for (let i = 0; i < 36; i++) { const x = -4.6 + rnd(i + 21) * 9.2, z = -4.6 - rnd(i + 63) * 4.4; if (x > 3.4 && z > -7.6) continue; person(i * 11 + 3, x, z, 1.45 + rnd(i) * .35, {tint: '#76628e', flip: i % 3 === 0}); }
  // siluet jauh
  for (let i = 0; i < 90; i++) person(i * 13 + 5, -20 + rnd(i + 5) * 40, -12.5 - rnd(i + 9) * 9, 1.5 + rnd(i + 2) * .3, {tint: '#3a2858', sil: true});
  // penumpang bianglala & komidi putar
  U.gondolas.forEach((g, i) => { if (!i) return; person(i * 3, -.42, 0, 1.45, {parent: g, y: -1.88}); if (i % 3) person(i * 5 + 7, .42, .05, 1.38, {parent: g, y: -1.88}); });
  U.carousel.children.filter(h => h.isGroup).forEach((h, i) => { person(i * 4 + 6, 0, 0, 1.15, {parent: h, y: -.42}); });
  // lapak tambahan & meja makan
  foodStall(-3.6, -5.6, .35, 'JAGUNG BAKAR', '#c8342c', '#fff0c8', true);
  foodStall(3.3, -6.0, -.35, 'KERAK TELOR', '#2f8a5a', '#fff0c8', false);
  foodStall(-6.3, -1.4, .9, 'MARTABAK', '#2f6ac8', '#ffe060', false);
  foodStall(6.4, -.9, -.9, 'ES DAWET', '#d85a9a', '#f4ffe0', false);
  table(-4.3, -3.0, 9, 14); table(4.7, -2.4, 2, 19);
  // loket tiket
  { const g = group(scene, 2.55, 0, -7.6); box(1.3, 2.0, 1.0, '#e8682a', g, 0, 1.0, 0); box(.9, .6, .05, '#2a1430', g, 0, 1.25, .5); const rf = mesh(new THREE.ConeGeometry(1.15, .6, 4), '#2f7ac8', g, 0, 2.3, 0); rf.rotation.y = Math.PI / 4; sign(g, signTex('TIKET', '#fff0c8', '#c8241c', 384, 128, 80), 1.1, .36, 0, 1.78, .52); }
  swingShip(-10.5, -13);
  // lapak mainan di tikar
  { const g = group(scene, -2.75, 0, 3.0); g.rotation.y = .35; box(1.3, .02, .95, '#2f6ac8', g, 0, .02, 0);
    for (let i = 0; i < 26; i++) { const c = COL[i % 5], x = -.55 + (i % 7) * .18, z = -.34 + Math.floor(i / 7) * .22; if (i % 3 === 0) ball(.07, c, g, x, .1, z); else if (i % 3 === 1) box(.11, .09, .08, c, g, x, .08, z); else { cyl(.03, .05, .16, c, g, x, .11, z); ball(.045, '#fff2d0', g, x, .22, z); } } }
  // umbul-umbul (bendera segitiga) dan bendera tegak
  [[[-3.9,3.45,2.8],[3.9,3.45,2.8]],[[-4.6,3.4,-3.6],[4.3,3.4,-3.2]],[[-3.9,3.3,2.8],[-4.6,3.3,-3.6]],[[3.9,3.3,2.8],[4.3,3.3,-3.2]],[[-7,3.8,-6],[0,4.9,-4]],[[7,3.8,-6],[0,4.9,-4]]].forEach(([a, b], i) => bunting(V(...a), V(...b), 26, .55, i));
  for (let i = 0; i < 12; i++) { const sg = i % 2 ? 1 : -1, x = sg * (5.0 + (i % 4) * .5), z = 3.5 - Math.floor(i / 2) * 2.4, c = COL[i % 5]; rod(V(x, 0, z), V(x, 3.6, z), .03, '#8a6a3a', scene); const f = mesh(new THREE.PlaneGeometry(.42, 2.0, 1, 8), mat(c, {side: THREE.DoubleSide, emissive: c, emissiveIntensity: .12}), scene, x - sg * .23, 2.45, z, false); const pa = f.geometry.attributes.position; for (let j = 0; j < pa.count; j++) pa.setZ(j, Math.sin(pa.getY(j) * 3 + i) * .08); f.geometry.computeVertexNormals(); }
  // kembang api
  [[-9, 17, -45, '#ff6a8a'], [11, 21, -55, '#6ad8ff'], [3, 27, -60, '#ffd84a'], [-17, 25, -60, '#8aff8a'], [8, 12.5, -40, '#e88aff']].forEach(([x, y, z, c], i) => {
    const g = group(scene, x, y, z); const m = glow(c, 1.9); m.fog = false; const R = 2.6 + rnd(i) * 1.6;
    for (let j = 0; j < 34; j++) { const a = j / 34 * 6.283 + rnd(j) * .1; for (let k = 3; k <= 8; k++) { const r = R * k / 8 * (.85 + rnd(j + i) * .3); const o = new THREE.Mesh(new THREE.SphereGeometry(.035 + .012 * k, 5, 4), m); o.position.set(Math.cos(a) * r, Math.sin(a) * r - (k / 8) * (k / 8) * .5, 0); g.add(o); } } CR.fw.push(g); });
  // sorot lampu ke langit
  for (const [x, z, rz, c] of [[-13, -20, .35, '#8ab0ff'], [13, -20, -.35, '#ff90d0'], [-7, -24, -.12, '#fff0c0'], [8, -24, .15, '#90ffd0']]) { const m = new THREE.MeshBasicMaterial({color: c, transparent: true, opacity: .032, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide});
    const g = group(scene, x, 0, z); g.rotation.z = rz; mesh(new THREE.CylinderGeometry(2.2, .15, 40, 20, 1, true), m, g, 0, 20, 0, false).receiveShadow = false; CR.beams.push(g); }
  // asap panggangan
  const sm = new THREE.SpriteMaterial({map: canvasTex(64, 64, c => { const r = c.createRadialGradient(32, 32, 2, 32, 32, 30); r.addColorStop(0, 'rgba(230,220,240,.3)'); r.addColorStop(1, 'rgba(230,220,240,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); }), transparent: true, depthWrite: false});
  for (let i = 0; i < 14; i++) { const o = new THREE.Sprite(sm), g = (i + .5) / 14; o.position.set(-3.75 + Math.sin(i) * .2, 1.1 + g * 2.0, -5.4); o.scale.setScalar(.3 + g * .9); scene.add(o); }
}
function updateCrowd(cam, dark) {
  const w = V(0, 0, 0), q = new THREE.Quaternion();
  for (const {c, m, tint, sil} of CR.cards) { c.getWorldPosition(w); c.parent.getWorldQuaternion(q);
    c.rotation.set(0, Math.atan2(cam.x - w.x, cam.z - w.z), 0); c.quaternion.premultiply(q.invert());
    m.color.set(tint); if (dark) m.color.multiply(new THREE.Color(sil ? '#8a8ac0' : '#7480b8')); }
  for (const o of [...CR.fw, ...CR.beams]) o.visible = !dark;
}

// ================================================================ pemandangan dari puncak bianglala
const VW = {g: null, float: []};
function buildView(top) {
  const g = VW.g = group(scene), B = c => new THREE.MeshBasicMaterial({color: c});
  const put = (geo, m, x, y, z, p = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); p.add(o); return o; };
  const lit = (w, h, c, x, y, z, p = g, k = 1.5) => put(new THREE.PlaneGeometry(w, h), glow(c, k), x, y, z, p);
  const flat = (w, h, c, x, y, z) => { const o = put(new THREE.PlaneGeometry(w, h), B(c), x, y, z); o.rotation.x = -Math.PI / 2; return o; };
  // petak sawah berair memantulkan cahaya bulan
  const paddy = ['#232a58', '#1c3a44', '#2c3468', '#1a2c3c', '#343a72', '#203c38'];
  for (let i = 0; i < 24; i++) for (let j = 0; j < 17; j++) { const x = -66 + i * 5.6 + (j % 2) * 2.3, z = -24 - j * 5.4; flat(5.2, 5.0, paddy[Math.floor(rnd(i * 17 + j) * 6)], x, .04, z);
    if ((i + j) % 4 === 0) for (let k = 0; k < 4; k++) flat(3.6 - k * .5, .1, '#4a56a0', x, .06, z - 1.5 + k * .9); }
  // sungai berkelok dengan kilau bulan
  for (let i = 0; i < 70; i++) { const z = -24 - i * 1.35, x = 7 + Math.sin(i * .14) * 9 - i * .1; flat(4.2, 1.7, '#4a62b8', x, .09, z);
    for (let k = 0; k < 2; k++) lit(.3 + rnd(i + k) * .9, .09, '#cfe0ff', x + (rnd(i * 3 + k) - .5) * 3, .14, z + k * .6, g, .9).rotation.x = -Math.PI / 2; }
  // jalan desa: lampu jalan dan motor lewat
  for (let i = 0; i < 46; i++) { const x = -56 + i * 2.5, z = -44 - Math.sin(i * .17) * 7; const r = flat(3.0, 1.5, '#4a3a52', x, .11, z);
    if (i % 3 === 0) { put(new THREE.CylinderGeometry(.08, .08, 2.6, 5), B('#1a1430'), x, 1.3, z - 1); put(new THREE.SphereGeometry(.24, 8, 6), glow('#ffc860', 2.2), x, 2.6, z - 1); flat(2.2, 1.6, '#8a6440', x, .13, z - .3); } }
  for (const [i, c] of [[9, '#fff4d0'], [17, '#ff4a3a'], [24, '#fff4d0'], [31, '#ff4a3a']]) { const x = -56 + i * 2.5, z = -44 - Math.sin(i * .17) * 7; for (let k = 0; k < 2; k++) put(new THREE.SphereGeometry(.18, 8, 6), glow(c, 2.4), x + k * .55, .55, z); for (let k = 1; k < 6; k++) lit(.5, .06, c, x - (c === '#fff4d0' ? k : -k) * .55, .5, z, g, 1.2 - k * .18); }
  // kampung: rumah berjendela terang, atap tersapu cahaya bulan
  const house_ = (x, z, s_, i) => { const h = group(g, x, 0, z); h.scale.setScalar(s_); h.rotation.y = (rnd(i) - .5) * .7;
    put(new THREE.BoxGeometry(2.6, 1.6, 2), B(['#4a4478', '#56467a', '#3c4a74'][i % 3]), 0, .8, 0, h);
    const rf = put(new THREE.ConeGeometry(2.15, 1.15, 4), B(['#8a3a58', '#6a3a70', '#a04a44', '#3a5a80'][i % 4]), 0, 2.15, 0, h); rf.rotation.y = Math.PI / 4;
    for (const sx of [-.7, .7]) if (rnd(i + sx * 9) > .2) lit(.55, .55, i % 5 ? '#ffc050' : '#ffe8b0', sx, .9, 1.02, h); lit(.4, .85, '#e88a30', 0, .5, 1.02, h, 1.1); };
  [[-9, -31], [-16, -36], [-5, -52], [-12, -55], [-20, -50], [-2, -38], [15, -33], [20, -38], [17, -52], [24, -56], [-27, -34], [30, -34], [-8, -66], [1, -70], [-17, -72], [22, -74], [30, -66], [-30, -62], [10, -84], [-2, -90], [-22, -92], [26, -96], [38, -50], [-40, -46]]
    .forEach(([x, z], i) => { house_(x, z, 1.0 + rnd(i + 4) * .3, i); if (i % 2) house_(x + 3.6, z - 1.8, .8, i + 31); });
  // masjid dengan menara
  { const m = group(g, -1.5, 0, -48); put(new THREE.BoxGeometry(5, 3, 4), B('#7a78b0'), 0, 1.5, 0, m); put(new THREE.SphereGeometry(1.9, 24, 12, 0, 7, 0, 1.6), B('#2fae88'), 0, 3, 0, m); put(new THREE.CylinderGeometry(.35, .45, 7, 12), B('#9a98cc'), 3.4, 3.5, 0, m); put(new THREE.ConeGeometry(.55, 1.1, 12), B('#2fae88'), 3.4, 7.5, 0, m);
    for (const [x, y] of [[0, 5.3], [3.4, 8.3]]) put(new THREE.SphereGeometry(.22, 10, 8), glow('#ffd860', 2.2), x, y, 0, m); for (let i = -2; i <= 2; i++) lit(.55, 1.2, '#ffd880', i * .9, 1.2, 2.03, m); for (let i = 0; i < 6; i++) lit(.2, .35, '#7affc0', 3.4, 1 + i, .47, m); }
  // pohon kelapa dan rumpun bambu
  const leaf = B('#1d5248'), trunk = B('#221a3a');
  for (let i = 0; i < 70; i++) { const x = -44 + rnd(i + 71) * 88, z = -27 - rnd(i + 17) * 72, h = 2.6 + rnd(i + 5) * 2.6; if (Math.abs(x - (7 + Math.sin((-24 - z) / 1.35 * .14) * 9)) < 3) continue;
    put(new THREE.CylinderGeometry(.09, .16, h, 5), trunk, x, h / 2, z); for (let k = 0; k < 7; k++) { const a = k * .9, f = put(new THREE.ConeGeometry(.24, 2.0, 4), leaf, x + Math.cos(a) * .8, h - .05, z + Math.sin(a) * .8); f.rotation.set(Math.sin(a) * 1.85, 0, -Math.cos(a) * 1.85); } }
  // bukit dan gunung berlapis, kabut, lampu desa di lereng
  for (const [x, z, r, h, c] of [[-70, -135, 45, 17, '#2c2a66'], [-12, -150, 40, 24, '#35306e'], [48, -140, 52, 19, '#2c2a66'], [-38, -112, 30, 10, '#201c50'], [30, -108, 34, 11, '#221e54'], [2, -118, 26, 8, '#1c1a4a']]) put(new THREE.ConeGeometry(r, h, 48), B(c), x, h / 2 - .5, z);
  for (let i = 0; i < 260; i++) put(new THREE.SphereGeometry(.13 + rnd(i) * .1, 6, 4), glow(['#ffc860', '#fff0c0', '#ffa050', '#a8d0ff'][i % 4], 2.0), -48 + rnd(i + 2) * 96, .5 + Math.pow(rnd(i + 3), 3) * 5, -82 - rnd(i + 4) * 24);
  const mist = new THREE.SpriteMaterial({map: canvasTex(128, 64, c => { const r = c.createRadialGradient(64, 32, 2, 64, 32, 62); r.addColorStop(0, 'rgba(170,170,240,.34)'); r.addColorStop(1, 'rgba(170,170,240,0)'); c.save(); c.translate(0, 16); c.scale(1, .5); c.fillStyle = r; c.fillRect(0, 0, 128, 128); c.restore(); }), transparent: true, depthWrite: false});
  for (let i = 0; i < 16; i++) { const o = new THREE.Sprite(mist); o.position.set(-40 + rnd(i + 8) * 80, 1.5 + rnd(i) * 2.5, -45 - rnd(i + 1) * 60); o.scale.set(22 + rnd(i + 2) * 16, 6, 1); g.add(o); }
  // pasar malam yang padam di bawah: petromaks dan senter ponsel
  for (let i = 0; i < 14; i++) { const x = -14 + rnd(i + 91) * 28, z = -14 - rnd(i + 92) * 12; const t_ = put(new THREE.ConeGeometry(1.5, .9, 4), B(['#4a2a58', '#2a3a6a', '#6a3040'][i % 3]), x, 2.3, z); t_.rotation.y = .8; put(new THREE.BoxGeometry(1.8, 1.0, 1.2), B('#2a1c3c'), x, .9, z); put(new THREE.SphereGeometry(.2, 8, 6), glow('#ffb040', 2.6), x, 1.7, z + .8); flat(2.6, 1.8, '#6a4430', x, .15, z + 1.2); }
  for (let i = 0; i < 90; i++) put(new THREE.SphereGeometry(.07, 6, 4), glow('#e8f4ff', 2.6), -17 + rnd(i + 41) * 34, 1.0 + rnd(i + 42) * .7, -13 - rnd(i + 43) * 17);
  // langit: awan, bintang tambahan, lampion terbang, balon lepas, kelelawar
  const cloud = new THREE.SpriteMaterial({map: mist.map, color: '#b8a8ff', transparent: true, depthWrite: false, fog: false});
  for (const [x, y, z, w] of [[-30, 29, -165, 46], [14, 36, -168, 34], [30, 22, -160, 40], [-6, 19, -150, 30], [2, 45, -170, 50]]) for (let k = 0; k < 3; k++) { const o = new THREE.Sprite(cloud); o.position.set(x + (k - 1) * w * .3, y + (k % 2) * 2, z); o.scale.set(w, w * .3, 1); g.add(o); }
  for (let i = 0; i < 200; i++) { const o = put(new THREE.SphereGeometry(.05 + Math.pow(rnd(i + 6), 5) * .3, 5, 4), glow('#e8ecff', 1.3), -85 + rnd(i + 31) * 115, 15 + rnd(i + 32) * 46, -175); o.material.fog = false; }
  const lan = (x, y, z, s_) => { const l = group(g, x, y, z); l.scale.setScalar(s_); put(new THREE.CylinderGeometry(.3, .22, .55, 14, 1, true), new THREE.MeshBasicMaterial({color: new THREE.Color('#ff9430').multiplyScalar(1.5), side: THREE.DoubleSide, fog: false}), 0, 0, 0, l); put(new THREE.SphereGeometry(.09, 8, 6), glow('#fff0b0', 3), 0, -.17, 0, l); VW.float.push(l); };
  [[-4.3, 13.3, -24, 1.5], [3.6, 12.6, -20, 1.2], [5.8, 16.5, -36, 1.6], [-8.5, 17, -48, 1.8], [1.4, 18.5, -55, 1.8], [-1.9, 13.0, -38, 1.3], [9.5, 13.5, -45, 1.6], [-12, 14, -60, 1.8], [-1.5, 10.1, -15, .8]].forEach(a => lan(...a));
  for (const [dx, dy, dz, c] of [[1.25, .75, -2.2, '#ff5a7a'], [1.75, 1.25, -3.4, '#ffd23c'], [-2.1, -.6, -5, '#5ad0ff']]) { const bx = top.x + dx, by = top.y + dy, bz = top.z + dz; put(new THREE.SphereGeometry(.22, 16, 12), new THREE.MeshStandardMaterial({color: c, roughness: .2, emissive: c, emissiveIntensity: .35}), bx, by, bz).scale.y = 1.25; rod(V(bx, by - .27, bz), V(bx + .08, by - 1.0, bz), .006, '#d8d8f0', g); }
  for (const [x, y, z, s_] of [[-2.6, 14.2, -20, 1], [-1.2, 14.9, -24, .8], [-3.6, 15.3, -28, .9], [4.2, 14.4, -26, .8]]) { const b = group(g, x, y, z); b.scale.setScalar(s_); for (const sg of [-1, 1]) { const w = new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(sg * .75, .28, 0), V(sg * .55, -.06, 0), V(0, 0, 0), V(sg * .55, -.06, 0), V(sg * .25, -.18, 0)]); put(w, new THREE.MeshBasicMaterial({color: '#0c0a20', side: THREE.DoubleSide}), 0, 0, 0, b); } put(new THREE.SphereGeometry(.1, 8, 6), B('#0c0a20'), 0, 0, 0, b); }
  g.traverse(o => { if (o.isMesh) o.castShadow = false; });
}
// ================================================================ tokoh
function accessories() {
  const k = U.kab, a = U.abah;
  // Kabayan: ikat kepala batik + sarung diselempangkan
  const ik_ = group(k.headTop, k.G.neck[0] * 0, 0, 0);
  const band = mesh(new THREE.TorusGeometry(.9, .15, 10, 36), '#5a3418', ik_, 0, .66, 0); band.rotation.x = Math.PI / 2; band.scale.set(1.02, .98, 1.4);
  for (let i = 0; i < 18; i++) { const an = i / 18 * 6.283; ball(.05, '#e8c87a', ik_, Math.cos(an) * 1.05, .66, Math.sin(an) * 1.0); }
  const top = ball(.72, '#6a3e1c', ik_, 0, .8, -.04, 1.12, .48, 1.05); inkHull(top, .05);
  for (const [x, r] of [[.7, -.7], [.95, -1.2]]) { const c = mesh(new THREE.ConeGeometry(.18, .6, 8), '#5a3418', ik_, x, .98, -.45); c.rotation.z = r; }
  const sarungTex = canvasTex(128, 32, g => { g.fillStyle = '#2c6a5a'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#d8c060'; for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 3, 32); g.fillStyle = '#a83c2c'; g.fillRect(0, 8, 128, 4); g.fillRect(0, 22, 128, 4); });
  sarungTex.wrapS = sarungTex.wrapT = THREE.RepeatWrapping; sarungTex.repeat.set(3, 1);
  const sm = new THREE.MeshToonMaterial({map: sarungTex, gradientMap: grad});
  const sar = mesh(new THREE.TorusGeometry(.54, .13, 10, 40), sm, k.torso, 0, .2, 0); sar.rotation.x = Math.PI / 2; sar.scale.set(1.04, .8, 1.25);   // sarung dililit di pinggang (tidak memotong lengan)
  // Abah: peci hitam + sarung di pinggang
  const pc = group(a.headTop, 0, .98, -.04); inkHull(cyl(.66, .76, .62, '#1c1a24', pc, 0, .08, 0, 28), .05); pc.scale.set(1.08, 1, 1); pc.rotation.z = -.05;
  const s2 = sarungTex.clone(); s2.repeat.set(5, 3); s2.needsUpdate = true;
  const low = mesh(new THREE.CylinderGeometry(.74, .9, 1.25, 26, 1, true), new THREE.MeshToonMaterial({map: s2, gradientMap: grad, side: THREE.DoubleSide, color: '#e8c0a0'}), a.torso, 0, -.45, 0); low.scale.z = .75; inkHull(low, .02);
}

function extraAccessories() {
  const it = U.iteung, rt = U.rt, mu = U.udin;
  const hm = new THREE.MeshToonMaterial({color: '#33222a', gradientMap: grad, side: THREE.DoubleSide, emissive: '#140a10'});
  const hair = (ps, pl, ts, tl, r) => { const o = mesh(new THREE.SphereGeometry(r, 36, 24, ps, pl, ts, tl), hm, it.headTop, 0, .03, -.04); o.scale.set(1.08, 1.08, 1.04); return o; };
  hair(Math.PI / 2 + 1.05, Math.PI * 2 - 2.1, 0, 2.35, 1.1); hair(0, Math.PI * 2, 0, .72, 1.14);
  for (const sg of [-1, 1]) ball(.3, hm, it.headTop, sg * .93, -.35, .12, .65, 2.1, .9);
  ball(.52, hm, it.headTop, 0, .75, -.85);
  const fl = group(it.headTop, .95, .7, .75); for (let i = 0; i < 6; i++) { const a = i * 1.047; ball(.17, '#fff6f0', fl, Math.cos(a) * .2, Math.sin(a) * .2, 0, 1, 1, .5); } ball(.12, '#ffc820', fl, 0, 0, .08);
  const t = canvasTex(128, 64, g => { g.fillStyle = '#5a2448'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#e8b860'; for (let y = 8; y < 64; y += 16) for (let x = (y % 32) / 2; x < 128; x += 16) { g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 2);
  const sk = mesh(new THREE.CylinderGeometry(.5, .76, 1.3, 26, 1, true), new THREE.MeshToonMaterial({map: t, gradientMap: grad, side: THREE.DoubleSide}), it.torso, 0, -.4, 0); sk.scale.z = .75;
  const pc = group(rt.headTop, 0, .98, -.04); inkHull(cyl(.66, .76, .6, '#1c1a24', pc, 0, .08, 0, 28), .05);
  const cap = group(mu.headTop, 0, .8, -.04); inkHull(ball(.78, '#e8e0d0', cap, 0, 0, 0, 1.15, .55, 1.05), .05); box(.9, .07, .5, '#d8342c', cap, 0, -.02, .85);
  const towel = mesh(new THREE.TorusGeometry(.55, .11, 8, 30), '#f4f0e8', mu.torso, 0, 1.55, 0); towel.rotation.x = Math.PI / 2 + .25; towel.scale.set(1.05, .85, 1);
}
function setPose(a, o, t = 1.3) { a.apply({...BASE, x: 0, y: 0, z: 0, yaw: 0, talk: 0, ...o}, t); }
function toLocal(a, o, w) { a.root.position.set(o.x, o.y, o.z); a.root.rotation.y = o.yaw; a.tilt.rotation.z = 0; a.tilt.position.set(0, 0, 0); a.root.updateMatrixWorld(true); return a.rig.worldToLocal(w.clone()); }
function ride(a, x, z, yaw, ph, o = {}, t = 1.3) {
  const bk = U.bike; bk.g.visible = true; bk.g.position.set(x, 0, z); bk.g.rotation.y = yaw; setPedal(bk, ph); bk.g.updateMatrixWorld(true);
  const W = (px, py, pz) => bk.g.localToWorld(V(px, py, pz));
  const seat = W(0, 0, -.18), s = {x: seat.x, y: .96 - a.hipY * a.u, z: seat.z, yaw};
  const foot = (i, sg) => { const p = bk.pedals[i].position, l = toLocal(a, s, W(p.x * 1.15, p.y + .07, p.z - .05)); return [l.x - sg * .44, l.y - .13, l.z]; };
  setPose(a, {...s, lean: .2, fl: foot(0, -1), fr: foot(1, 1), wl: 1, wr: 1, tl: W(-.27, 1.12, .33), tr: W(.27, 1.12, .33), face: 'grin', ...o}, t);
}

// ================================================================ halaman rumah Abah (pagi)
const DAY = V(200, 0, 0);
function buildDay() {
  const g = U.day = group(scene, DAY.x, 0, 0);
  const gr = mesh(new THREE.PlaneGeometry(160, 160), '#7aa84a', g, 0, -.02, -30, false); gr.rotation.x = -Math.PI / 2;
  const yd = mesh(new THREE.CircleGeometry(6.5, 40), '#c49a64', g, 0, .005, 1.0, false); yd.rotation.x = -Math.PI / 2;
  instanced(bladeGeo(5, .18, .06, .012), leafMat('#5a9a3a'), 1800, (d, i) => { const an = rnd(i) * 6.283, r = 5.6 + rnd(i + 1) * 9; d.position.set(DAY.x + Math.cos(an) * r, 0, 1 + Math.sin(an) * r); d.scale.setScalar(.7 + rnd(i + 2)); d.rotation.y = rnd(i + 3) * 6; });
  // rumah panggung Abah
  const h = group(g, -2.6, 0, -4.6); h.rotation.y = .28;
  for (const x of [-1.7, 1.7]) for (const z of [-1.1, 1.1]) cyl(.14, .16, .5, '#8a8276', h, x, .25, z);
  box(3.9, .2, 2.8, '#8a5c32', h, 0, .55, 0); box(3.6, 1.9, 2.4, '#e0bc7a', h, 0, 1.6, 0);
  for (let i = 0; i < 13; i++) box(.04, 1.9, .04, '#c09450', h, -1.75 + i * .29, 1.6, 1.21);
  box(.75, 1.4, .08, '#7a4a24', h, 0, 1.35, 1.24); for (const x of [-1.15, 1.15]) { box(.7, .7, .06, '#5a3a20', h, x, 1.75, 1.24); box(.56, .56, .08, '#3a7aa0', h, x, 1.75, 1.25); box(.05, .56, .1, '#e0bc7a', h, x, 1.75, 1.26); }
  const sh = new THREE.Shape(); sh.moveTo(-2.4, 0); sh.lineTo(2.4, 0); sh.lineTo(0, 1.55); sh.closePath();
  mesh(new THREE.ExtrudeGeometry(sh, {depth: 3.2, bevelEnabled: false}), '#b8482c', h, 0, 2.55, -1.6);
  for (let i = 0; i < 3; i++) box(1.0, .18, .34, '#8a5c32', h, 0, .5 - i * .18, 1.55 + i * .3);
  // pikap Pak RT berisi karung
  const t = U.truck = group(g, 2.5, 0, -2.4); t.rotation.y = -.55;
  box(1.5, .75, 1.45, '#2f7ad8', t, -1.05, .85, 0); box(1.25, .7, 1.4, '#2f7ad8', t, -.95, 1.55, 0); box(1.3, .08, 1.46, '#f4f0e8', t, -.95, 1.94, 0);
  box(.04, .48, 1.15, '#bfe8ff', t, -1.6, 1.58, 0); box(.8, .45, .04, '#bfe8ff', t, -.95, 1.6, .71);
  box(2.1, .12, 1.5, '#2460b0', t, .75, .62, 0); for (const z of [-.72, .72]) box(2.1, .42, .08, '#2f7ad8', t, .75, .88, z); box(.08, .42, 1.5, '#2f7ad8', t, 1.78, .88, 0);
  for (const x of [-1.2, 1.15]) for (const z of [-.78, .78]) { const w = cyl(.38, .38, .24, '#22222c', t, x, .38, z, 24); w.rotation.x = Math.PI / 2; const cap = cyl(.16, .16, .26, '#c8d0d8', t, x, .38, z, 16); cap.rotation.x = Math.PI / 2; }
  ball(.09, '#fff0a0', t, -1.83, .92, .5); ball(.09, '#fff0a0', t, -1.83, .92, -.5);
  sign(t, signTex('PAK RT', '#fff6e0', '#c8241c', 384, 128, 76), .95, .32, -1.0, .9, .74);
  const sackM = surface('#d9bd86', 'cloth');
  const sack = (p, x, y, z, i) => { const s = group(p, x, y, z); const b = mesh(new THREE.LatheGeometry([[0, -.26], [.23, -.26], [.29, -.18], [.3, .02], [.26, .17], [.14, .25], [.085, .29], [.1, .33], [.16, .4], [.13, .41], [0, .37]].map(q_ => new THREE.Vector2(q_[0], q_[1])), 18), sackM, s); b.scale.set(1.05, 1, .8); mesh(new THREE.TorusGeometry(.095, .02, 6, 18), '#8a4a24', s, 0, .29, 0).rotation.x = Math.PI / 2; s.rotation.y = rnd(i) * 3; };
  [[.15, .94, .3], [.7, .94, -.3], [1.25, .94, .25], [.4, 1.42, 0], [1.0, 1.42, -.05]].forEach(([x, y, z], i) => sack(t, x, y, z, i));
  [[1.55, .27, .3], [2.05, .27, .65], [1.95, .27, 0], [1.85, .72, .35]].forEach(([x, y, z], i) => sack(g, x, y, z, i + 9));
  // pohon kelapa, pisang, pagar, gunung, sawah
  for (const [x, z, hh] of [[-6.5, -6, 5.5], [6.2, -7, 6.4], [-9, -1, 5], [8.5, -2, 5.6], [1.2, -10, 6]]) { const top = V(x + .4, hh, z); rod(V(x, 0, z), top, .16, '#9a7a50', g);
    for (let j = 0; j < 9; j++) { const a = j * .7; const m1 = top.clone().add(V(Math.cos(a), .35, Math.sin(a))), m2 = top.clone().add(V(Math.cos(a) * 2.1, -.45, Math.sin(a) * 2.1)); rod(top, m1, .08, '#3f8a34', g); rod(m1, m2, .06, '#4c9a38', g); foliage(g, m1.x, m1.y - .1, m1.z, .45, '#4c9a38', 14, j * 31 + Math.round(x)); } }
  for (let i = 0; i < 34; i++) { const x = -8 + i * .48; if (Math.abs(x) < 1.0) continue; rod(V(x, 0, -7.2), V(x, .8, -7.2), .045, '#c9a04e', g); } rod(V(-8, .55, -7.2), V(8, .55, -7.2), .035, '#a97c34', g);
  for (let i = 0; i < 60; i++) { const x = -20 + (i % 10) * 4.4, z = -9 - Math.floor(i / 10) * 4; const p = mesh(new THREE.PlaneGeometry(4.0, 3.6), ['#d8b83a', '#8ab83a', '#e8c848', '#6aa83a'][Math.floor(rnd(i) * 4)], g, x, .02, z, false); p.rotation.x = -Math.PI / 2; }
  for (const [x, z, r, hh, c] of [[-30, -80, 30, 20, '#5a8ab0'], [14, -95, 40, 28, '#4a7aa8'], [52, -75, 28, 16, '#6a9ac0']]) mesh(new THREE.ConeGeometry(r, hh, 48), c, g, x, hh / 2 - 1, z, false);
  for (let i = 0; i < 9; i++) { const c = group(g, -26 + i * 7, 12 + rnd(i) * 6, -45 - rnd(i + 2) * 15); for (let j = 0; j < 6; j++) ball(1.3 - Math.abs(j - 2.5) * .24, mat('#ffffff', {emissive: '#7a8a98'}), c, (j - 2.5) * 1.1, rnd(i + j) * .6, 0, 1, .7, 1).castShadow = false; }
  U.hens = [0, 1, 2].map(i => { const c = group(g); const col = ['#f4ecdc', '#c87830', '#8a4a20'][i]; ball(.16, col, c, 0, .24, 0, .85, .85, 1.35); const hd = group(c, 0, .36, .18); ball(.08, col, hd, 0, 0, 0); ball(.03, '#d8342c', hd, 0, .09, 0); const bk = mesh(new THREE.ConeGeometry(.03, .09, 8), '#f0a020', hd, 0, 0, .11); bk.rotation.x = Math.PI / 2; for (const x of [-.05, .05]) { rod(V(x, 0, 0), V(x, .14, 0), .012, '#f0a020', c); ball(.012, INK, hd, x * .9, .02, .06); } const tl = mesh(new THREE.ConeGeometry(.09, .24, 8), col, c, 0, .34, -.24); tl.rotation.x = -.8; return {c, hd}; });
  // pita merah di sepeda baru
  const bow = U.ribbon = group(U.bike.g, 0, 1.2, .36); for (const sg of [-1, 1]) { const l = mesh(new THREE.TorusGeometry(.09, .035, 8, 20), '#e8242c', bow, sg * .09, .02, 0); l.scale.set(1.2, .8, 1); rod(V(0, 0, 0), V(sg * .1, -.2, .02), .022, '#e8242c', bow); } ball(.045, '#c8141c', bow, 0, 0, 0);
}

// ================================================================ animasi
let ENV = [];
const LINES = {iteung: [[13.13, 15.02], [35.0, 36.5]], kabayan: [[15.42, 18.55], [27.87, 31.9], [37.07, 39.94]], abah: [[44.97, 48.2]]};
const mouth = (name, s, t) => { if (!LINES[name].some(([a, b]) => t >= a && t < b)) return; const e = ENV[Math.floor(t * 30 + 1e-6)] || 0; s.talk = e > .16 ? (Math.floor(t * 9.6) % 3 ? 2 : 1) : 1; s.hp = (s.hp || 0) + (e - .3) * .12; s.squash = (s.squash || 0) + e * .02; };
const isDark = t => (t >= 26.3 && t < 48.62) && !(t > 26.45 && t < 26.56) && !(t > 48.42 && t < 48.5) || (t > 26.12 && t < 26.2) || (t >= 48.62 && t < 48.7);
const gondolaAngle = t => t < 21.3 ? Math.PI * 1.3 : t < 24.55 ? lerp(Math.PI * 1.3, Math.PI * 1.66, ease(seg(t, 21.3, 24.4))) : t < 26.2 ? lerp(Math.PI * 1.66, Math.PI * 2, ease(seg(t, 24.55, 26.1))) : Math.PI * 2 + (t > 26.2 && t < 27.4 ? .02 * Math.sin((t - 26.2) * 9) * (1 - seg(t, 26.2, 27.4)) : 0) + (t > 50.6 ? (t - 50.6) * .12 : 0);
const mix3 = (a, b, k) => V(...a).lerp(V(...b), ease(k) * .65 + k * .35);
const pale = (a, k) => { const m = a.headMesh.material[0]; if (!a.skinBase) { a.headMesh.material = a.headMesh.material.map(x => x.clone()); a.skinBase = a.headMesh.material[0].color.clone(); }
  for (const x of a.headMesh.material) { x.color.copy(a.skinBase).lerp(new THREE.Color('#9ab8e8'), k); x.emissive.copy(x.color); } };
function animateWorld(t, dark, high) {
  const live = dark ? 26.3 : t, w = 1 + .28 * Math.sin(t * 7);
  Object.keys(BULB).forEach((h, i) => BULB[h].color.set(h).multiplyScalar(dark ? .1 : 2.0 + .7 * Math.sin(t * 6 + i * 2.1)));
  if (U.carousel) U.carousel.rotation.y = live * .7;
  if (CR.swing) CR.swing.rotation.z = .5 * Math.sin(live * 1.8);
  for (const {c} of CR.cards) { if (c.userData.y0 === undefined) c.userData.y0 = c.position.y; const k = c.id % 17; c.position.y = c.userData.y0 + (dark ? 0 : .045 * Math.max(0, Math.sin(t * 4 + k * 1.7))); }
  CR.fw.forEach((g, i) => { const a = ((live + i * .47) % 1.9) / 1.9; g.scale.setScalar(.12 + 1.05 * (1 - Math.pow(1 - a, 3))); g.visible = !dark && a < .86; });
  U.balloons.forEach((b, i) => b.rotation.z = .08 * Math.sin(t * 1.6 + i));
  U.steam.forEach((o, j) => { const g = (j / 10 + t * .3) % 1; o.position.set(.45 + Math.sin(j * 2 + t) * .1 * g, 1.55 + g * .9, 0); o.scale.setScalar(.2 + g * .5); });
  if (VW.g) { VW.float.forEach((l, i) => { if (l.userData.y0 === undefined) l.userData.y0 = l.position.y; l.position.y = l.userData.y0 + (t - 24) * .09 + .08 * Math.sin(t * 1.3 + i); }); }
}
window.renderAt = t => {
  const k = U.kab, a = U.abah, it = U.iteung, rt = U.rt, mu = U.udin;
  for (const c of [k, a, it, rt, mu]) c.root.visible = false;
  U.bike.g.visible = false; U.held.visible = false; U.money.visible = false; U.q.visible = false; U.bang.visible = false; U.ribbon.visible = false; U.stars.forEach(o => o.visible = false); U.drops.forEach(o => o.visible = false);
  const day = t < 7.4, dark = !day && isDark(t);
  const onWheel = !day && ((t >= 21.3 && t < 26.1) || (t >= 27.75 && t < 40.45) || (t >= 48.4 && t < 50.6));
  // ---------- cahaya
  U.day.visible = day; U.moon.visible = !day; U.starList.forEach(o => o.visible = !day);
  U.sky.uniforms.top.value.set(day ? '#4a94e0' : '#0a0c30'); U.sky.uniforms.hor.value.set(day ? '#d8f0ff' : '#4a2a68');
  sun.color.set(day ? '#ffeccc' : dark ? '#8fb0ff' : '#aab8ff'); sun.intensity = day ? 3.0 : dark ? 2.0 : 1.15;
  hemi.color.set(day ? '#bcd8ff' : dark ? '#6a80d0' : '#9a88d8'); hemi.groundColor.set(day ? '#8a6a3a' : '#4a3038'); hemi.intensity = day ? 1.15 : 1.1;
  rim.color.set(day ? '#cfe6ff' : '#ff9ad0'); rim.intensity = day ? .7 : dark ? .25 : 1.0;
  scene.environmentIntensity = day ? .9 : .5;
  U.lights.forEach(l => l.intensity = day || dark ? 0 : l.userData.base);
  FACE_TINT.set(day ? '#f4ece8' : dark ? '#b8c4f0' : '#d4bcb4');
  const angle = day ? 0 : onWheel || (t >= 26.1 && t < 27.75) ? gondolaAngle(t) : t < 21.3 ? t * .14 + .2 : Math.PI * 2;
  placeWheel(angle);
  animateWorld(t, dark, onWheel);

  // ---------- simbol
  const hw = c => c.head.getWorldPosition(V(0, 0, 0));
  const pop = (o, a_, b_, pos, sz) => { if (t < a_ || t >= b_) return; o.visible = true; const g = seg(t, a_, a_ + .2), s_ = sz * (ease(g) + Math.sin(g * 3.14) * .4); o.position.copy(pos); o.scale.set(s_, s_, 1); };
  const spark = (c, n, r, sz) => U.stars.slice(0, n).forEach((o, i) => { const an = i / n * 6.283 + t * 1.6; o.visible = true; o.position.set(c.x + Math.cos(an) * r, c.y + Math.sin(an * 1.3) * r * .7, c.z + Math.sin(an) * .3); o.scale.setScalar(Math.max(.001, sz * Math.abs(Math.sin(t * 5 + i)))); });
  const vis = c => c.root.visible = true;
  const hold = (p, s_ = .9) => { U.held.visible = true; U.held.position.copy(p).add(V(0, -.1, .02)); U.held.scale.setScalar(s_); };
  let cam, look, fov = 44, ex = 1.12, focus = null;
  const shot = (t0, t1, p0, l0, p1, l1, f) => { const u = seg(t, t0, t1); cam = mix3(p0, p1, u); look = mix3(l0, l1, u); fov = f; };
  const D = (x, y, z) => [x + DAY.x, y, z];
  pale(k, ease(seg(t, 21.5, 24.0)) * (1 - ease(seg(t, 40.4, 40.5))) * .75);

  if (day) {
    U.hens.forEach(({c, hd}, i) => { const u = t * .25 + i * 2.1; c.position.set([-2.4, 1.7, -.9][i] + Math.sin(u * 2) * .4, Math.abs(Math.sin(t * 7 + i)) * .03, [1.0, .2, -1.4][i] + Math.cos(u * 3) * .3); c.rotation.y = Math.atan2(Math.cos(u * 2), -Math.sin(u * 3)); hd.position.y = .36 - Math.max(0, Math.sin(t * 5 + i * 2)) * .16; });
  }
  if (t < 3.75) {   // Pak RT membayar padi
    vis(rt); vis(a); const give = ease(seg(t, 1.0, 2.3));
    const qr = {x: DAY.x + .55, y: 0, z: 1.3, yaw: -.5, face: 'grin', hr_: [-.3, -.6, 1.0], hl: [-.15, -.95, .9]};
    const qa = {x: DAY.x - .6, y: 0, z: 1.3, yaw: .5, face: t > 2.3 ? 'laugh' : 'grin', hr_: [lerp(.45, .3, give), lerp(-1.2, -.6, give), lerp(.4, 1.0, give)], hl: [-.1, -.95, .85], hop: t > 2.5 ? .12 * Math.abs(Math.sin(t * 9)) : 0, hp: .06 * Math.sin(t * 5)};
    setPose(rt, qr, t); setPose(a, qa, t);
    U.money.visible = true; U.money.position.copy(rt.hand(1)).lerp(a.hand(1), give).add(V(0, .05, .08)); U.money.rotation.set(-.2, -.2, .15 + .1 * Math.sin(t * 8));
    if (t > 2.3) spark(U.money.position, 7, .45, .2);
    shot(0, 3.75, D(2.4, 2.5, 8.6), D(-.3, 1.55, -.5), D(.6, 1.7, 5.9), D(-.05, 1.25, 1.2), 42);
  } else if (day) {   // sepeda baru
    vis(k); vis(a); U.ribbon.visible = true;
    const u = ease(seg(t, 3.9, 6.0)), x = DAY.x + lerp(-2.6, .15, u), z = lerp(-.2, 1.7, u);
    ride(k, x, z, 1.0, lerp(0, 5.2, u) + (t > 6 ? 0 : 0), {face: t < 6 ? 'grin' : 'laugh', hop: t > 6 ? .08 * Math.abs(Math.sin(t * 10)) : 0}, t);
    setPose(a, {x: DAY.x - 1.75, z: 1.25, yaw: .65, face: 'laugh', hl: [.1 - .25 * Math.abs(Math.sin(t * 8)), -.4, .95], hr_: [-.1 + .25 * Math.abs(Math.sin(t * 8)), -.4, .95]}, t);
    spark(V(x, 1.0, z + .2), 10, 1.0, .24);
    if (t > 6.2) pop(U.bang, 6.2, 7.3, V(x - .55, 2.2, z), .4);
    shot(3.75, 7.4, D(1.4, 1.7, 7.4), D(-.8, 1.1, .6), D(-.4, 1.55, 6.0), D(-.1, 1.15, 1.2), 44);
  } else if (t < 13.05) {   // gowes ke pasar malam, bonceng Iteung
    vis(k); vis(it);
    let x, z, yaw;
    if (t < 10.4) { const u = seg(t, 7.4, 10.4); x = lerp(-.25, .05, u); z = lerp(-3.2, .6, u); yaw = .42; shot(7.4, 10.4, [.6, 3.6, 10.5], [-.1, 2.6, -4], [.3, 1.8, 7.0], [-.05, 1.7, -2], 50); }
    else { const u = seg(t, 10.4, 13.05); x = lerp(-.45, .4, u); z = lerp(1.35, 1.85, u); yaw = .95; shot(10.4, 13.05, [-.9, 1.7, 7.6], [-.3, 1.9, -1], [.0, 1.55, 6.0], [.15, 1.45, .5], 44); }
    const ph = (t - 7.4) * 5.2; ride(k, x, z, yaw, ph, {face: 'grin', hp: .04 * Math.sin(t * 6)}, t);
    const seat = U.bike.g.localToWorld(V(0, 0, -.7)), s = {x: seat.x, y: .95 - it.hipY * it.u + .012 * Math.sin(t * 11), z: seat.z, yaw: yaw - .35};
    setPose(it, {...s, face: t > 11.3 ? 'laugh' : 'grin', fl: [-.1, .55 + .1 * Math.sin(t * 4), .9], fr: [.2, .6 - .1 * Math.sin(t * 4), .95], hl: [-.7, -1.2, .2], wr: 1, tr: U.bike.g.localToWorld(V(.05, 1.25, -.35)), hr: .1}, t);
    hold(it.hand(0));
  } else if (t < 21.3) {   // turun dari sepeda: rayuan
    vis(k); vis(it);
    const s = {x: -.5, y: 0, z: 1.5, yaw: .32, face: 'smirk', hl: [-.4, -1.4, .2], hr_: [.4, -1.4, .2], talk: 0};
    const q = {x: .55, y: 0, z: 1.55, yaw: -.3, face: 'grin', hl: [-.3, -1.3, .25], hr_: [.45, -.55, .8], talk: 0, hr: .08};
    if (t < 15.3) { q.hl = [-1.0, .9, .3]; q.hy = -.2; q.hp = -.12; q.face = 'laugh'; s.hy = .45; }
    else if (t < 18.9) { s.face = 'grin'; s.lean = -.16; s.hp = -.1; const b = Math.abs(Math.sin(t * 5)); s.hl = [.35, -.45 - .15 * b, .95]; s.hr_ = t > 16.5 ? [.95, .7 + .15 * b, .3] : [-.3, -.4, .95]; q.face = 'laugh'; q.hy = -.35; }
    else { const sc = ease(seg(t, 19.2, 20.0)); s.face = t < 19.6 ? 'smirk' : 'shock'; s.hp = -.34 * sc; s.lean = -.08 * sc; s.hl = [-.2, -1.45, .2]; s.hr_ = [.2, -1.45, .2]; s.sway = .03 * sc * Math.sin(t * 46); s.fl = [.08 * sc, 0, 0]; s.fr = [-.08 * sc, 0, 0]; q.hp = -.2; q.face = 'grin'; }
    mouth('iteung', q, t); mouth('kabayan', s, t); setPose(k, s, t); setPose(it, q, t);
    if (t >= 15.3) hold(it.hand(1), .85); else hold(it.hand(1), .85);
    if (t >= 19.6) pale(k, .25);
    if (t < 15.3) shot(13.05, 15.3, [1.0, 1.7, 5.4], [.3, 1.55, 1.2], [.9, 1.6, 4.5], [.45, 1.5, 1.4], 40);
    else if (t < 18.9) { shot(15.3, 18.9, [-1.1, 1.0, 4.9], [-.3, 1.35, 1.4], [-.7, 1.15, 4.0], [-.35, 1.45, 1.5], 42); spark(hw(k).add(V(0, .2, 0)), 6, .6, t > 16.5 ? .18 : 0); }
    else { shot(18.9, 21.3, [-.5, 1.2, 4.6], [-.3, 1.6, .8], [.1, .75, 6.4], [-.1, 3.9, -6], 48); pop(U.q, 19.6, 21.3, hw(k).add(V(-.45, .65, 0)), .45); }
  } else if (onWheel) {
    vis(k); vis(it); const g = U.gondolas[0].position;
    const shake = t >= 26.3 && t < 40.45 ? 1 : ease(seg(t, 22.0, 26.0)) * .5;
    const s = {x: g.x - .45, y: g.y - 1.88, z: g.z, yaw: .18, face: 'smirk', crouch: .12, lean: -.05, side: .06, sway: .028 * shake * Math.sin(t * 44), hr: .03 * shake * Math.sin(t * 31), wl: 1, wr: 1, tl: V(g.x - .97, g.y - 1.15, g.z + .5), tr: V(g.x + .1, g.y - 1.16, g.z + .62), talk: 0};
    const q = {x: g.x + .5, y: g.y - 1.88, z: g.z, yaw: -.25, face: 'grin', crouch: .2, hr: .1 + .06 * Math.sin(t * 2.5), hr_: [.45, -.75, .75], hl: [-.3, -1.4, .2], talk: 0};
    if (t < 26.1) { s.face = t < 22.6 ? 'smirk' : t < 24.6 ? 'sad' : 'shock'; s.hp = t > 23 ? .14 : 0; q.face = 'laugh'; q.hl = [-.9, .55 + .2 * Math.sin(t * 6), .5]; }
    else if (t < 32.2) { s.face = 'shock'; const y_ = ease(seg(t, 27.85, 28.1)); s.hp = -.22 * y_ + .05 * Math.sin(t * 13); if (t > 30.0) { s.wr = 0; s.hr_ = [.9, .8 + .25 * Math.sin(t * 17), .45]; } }
    else if (t < 37.05) { s.face = 'sad'; s.hp = .12; q.face = 'grin'; const bite = Math.max(0, Math.sin((t - 32.4) * 4.2)); q.hr_ = [lerp(.45, .05, bite), lerp(-.75, -.45, bite), lerp(.75, 1.0, bite)]; q.hp = .1 * bite; if (bite > .75) q.face = 'grin';
      if (t >= 35.0) { q.face = 'grin'; q.hl = [-.2 - .9 * ease(seg(t, 35.0, 35.5)), -.2, .8]; q.hy = -.28; q.hr_ = [.45, -.75, .75]; q.hp = -.05; } }
    else { const f = ease(seg(t, 39.6, 40.35)); s.face = f > .5 ? 'sad' : 'shock'; s.hp = lerp(-.1 + .06 * Math.sin(t * 15), .45, f); s.crouch = .12 + f * .9; s.side = .06 + f * .4; s.hr = .5 * f; s.sway *= 1 - f; if (f > .2) { s.wl = 1 - f; s.wr = 1 - f; } q.face = t < 39.9 ? 'grin' : 'shock'; q.hy = -.4; q.hr_ = [.45, -.75, .75]; }
    if (t >= 48.4) { s.face = 'sad'; s.crouch = .55; s.hr = .35 + .12 * Math.sin(t * 3); s.side = .2; s.hp = .2; s.sway = 0; s.wr = 0; s.hr_ = [.3, -1.4, .2]; q.face = 'laugh'; q.hop = .08 * Math.abs(Math.sin(t * 9)); q.hl = [-.9, .5 + .3 * Math.sin(t * 8), .4]; }
    mouth('kabayan', s, t); mouth('iteung', q, t); setPose(k, s, t); setPose(it, q, t);
    hold(it.hand(1), 1.0);
    const h = hw(k);
    const P = (dx, dy, dz) => [g.x + dx, g.y + dy, g.z + dz];
    if (t < 24.55) { shot(21.3, 24.55, P(.9, 1.3, 5.0), P(0, -1.0, 0), P(.5, .3, 4.5), P(-.1, -.85, 0), 52); cam.y = Math.max(cam.y, 5.4); }
    else if (t < 26.1) { shot(24.55, 26.1, P(-1.6, .5, 5.0), P(0, -.8, 0), P(.7, .2, 6.2), P(0, -.7, 0), 46); }
    else if (t < 32.2) { shot(27.75, 32.2, P(1.5, .1, 7.0), P(0, -.6, 0), P(.2, -.15, 4.7), P(-.25, -.75, 0), 42); if (t > 28.0 && t < 31.9) { cam.x += .035 * Math.sin(t * 37) * (ENV[Math.floor(t * 30)] || 0); pop(U.bang, 28.0, 31.9, h.clone().add(V(-.62, .75, 0)), .55); } }
    else if (t < 35.0) { shot(32.2, 35.0, P(.9, -.3, 3.9), P(.45, -.75, 0), P(.75, -.45, 3.0), P(.45, -.75, 0), 42); }
    else if (t < 37.05) { shot(35.0, 37.05, P(.2, -.2, 4.0), P(.2, -.7, 0), P(3.0, .9, 8.0), P(-.6, -.9, -4), 46); }
    else if (t < 40.45) { shot(37.05, 40.45, P(-1.1, -.3, 3.7), P(-.3, -.75, 0), P(-.4, -.1, 5.2), P(-.2, -1.0, 0), 40); if (t < 39.6) pop(U.bang, 37.1, 39.6, h.clone().add(V(-.28, .82, 0)), .4); }
    else { shot(48.4, 50.6, P(1.0, .1, 5.2), P(0, -.8, 0), P(1.8, .4, 7.4), P(0, -1.0, 0), 44); }
    const sweating = t >= 23.0 && t < 40.0;
    if (sweating) U.drops.forEach((o, i) => { const age = (t * 1.5 + i / 4) % 1, sg = i % 2 ? 1 : -1; o.visible = true; o.position.set(h.x + sg * (.34 + age * .25), h.y + .22 - age * age * .5, h.z + .3); });
  } else if (t < 27.75) {   // listrik mati: dilihat dari bawah
    const u = seg(t, 26.1, 27.75); cam = mix3([.5, 2.3, 11.2], [.3, 2.0, 9.6], u); look = mix3([0, 5.2, -7], [0, 6.0, -8], u); fov = 56;
    pop(U.bang, 26.4, 27.7, V(1.0, 12.3, -8.5), 1.1);
  } else if (t < 48.4) {   // di bawah: Abah santai dengan sepeda baru
    vis(a);
    const u = seg(t, 40.45, 45.0); const x = lerp(-2.3, .05, ease(u)), z = lerp(.4, 2.0, ease(u)), moved = u < 1;
    const s = {face: t < 44.9 ? (Math.floor(t * .8) % 2 ? 'smirk' : 'grin') : 'laugh', hp: moved ? .05 * Math.sin(t * 5) : -.18, talk: 0, hr: .08 * Math.sin(t * 2.2)};
    if (t >= 44.9) { Object.assign(s, {wr: 0, hr_: [.8, .55 + .25 * Math.sin(t * 9), .55], hy: 0, lean: -.05}); }
    mouth('abah', s, t); ride(a, x, z, lerp(1.15, .5, ease(seg(t, 43.8, 45.0))), ease(u) * 6.5, s, t);
    if (t < 44.9) shot(40.45, 44.9, [1.2, 5.4, 12.5], [-.4, 3.6, -4], [1.2, 1.4, 6.8], [-.45, 1.9, -2], 50);
    else shot(44.9, 48.4, [.9, 1.0, 5.6], [-.1, 1.75, .8], [.5, 1.05, 4.5], [-.05, 1.6, 1.6], 46);
  } else {   // lampu menyala lagi: penutup
    vis(k); vis(it); vis(a); vis(rt); vis(mu);
    ride(a, -.1, 1.9, .5, (t - 50.6) * .8, {face: 'laugh', wr: 0, hr_: [.8, .5 + .3 * Math.sin(t * 8), .55]}, t);
    setPose(rt, {x: 1.5, z: 1.0, yaw: -.55, face: 'laugh', hop: .08 * Math.abs(Math.sin(t * 8)), hl: [-.9, .6, .3], hr_: [.9, .6, .3]}, t);
    setPose(mu, {x: -2.15, z: .1, yaw: .55, face: 'grin', hr_: [.5, .4 + .25 * Math.sin(t * 7), .8]}, t);
    const g = U.gondolas[0].position;
    setPose(k, {x: g.x - .45, y: g.y - 1.88, z: g.z, yaw: .18, face: 'sad', crouch: .5, hr: .3, hl: [-1.0, .3, .4], hr_: [1.0, .9 + .3 * Math.sin(t * 9), .4]}, t);
    setPose(it, {x: g.x + .5, y: g.y - 1.88, z: g.z, yaw: -.25, face: 'laugh', hl: [-.9, .8 + .3 * Math.sin(t * 8), .4]}, t);
    shot(50.6, 54.0, [.4, 2.0, 8.0], [-.1, 2.0, -1], [.6, 3.6, 17.5], [0, 5.2, -9], 52);
  }

  U.deco.visible = !day && !onWheel; U.gate.visible = !onWheel; U.carousel.visible = !(onWheel && t < 25.0);
  const high = onWheel && cam.y > 4.5;
  if (high && !VW.g) buildView(V(.05, 11.6, -8.9));
  if (VW.g) VW.g.visible = high;
  if (high) { U.moon.position.set(-9, 35, -150); scene.fog = new THREE.Fog('#30225c', 55, 290); }
  else { U.moon.position.copy(U.moonHome); scene.fog = day ? new THREE.Fog('#cfe6f6', 45, 210) : new THREE.Fog('#2a1a4a', 26, 150); }
  // guncangan kamera
  for (const [at, amp] of [[6.0, .04], [26.3, .14], [40.3, .06], [48.62, .08]]) if (t > at && t < at + .45) { const f = 1 - (t - at) / .45; cam.x += Math.sin(t * 70) * amp * f; cam.y += Math.cos(t * 60) * amp * f; }
  cam.x += .015 * Math.sin(t * 1.3); cam.y += .01 * Math.sin(t);
  camera.fov = fov; camera.position.copy(cam); camera.lookAt(look); camera.updateProjectionMatrix();
  sun.position.set(-7, 14, 9); sun.target.position.set(look.x, onWheel ? look.y : 0, Math.max(look.z, -9)); sun.position.add(sun.target.position);
  updateCrowd(cam, dark);
  CR.fw.forEach(o => { if (day) o.visible = false; });
  focus = cam.distanceTo(look);
  post(scene, camera, focus, day ? 1.14 : ex);
  const g2 = OUT.getContext('2d'); g2.filter = 'contrast(1.06)'; g2.drawImage(renderer.domElement, 0, 0); g2.filter = 'none';
  const vg = g2.createRadialGradient(W / 2, H * .46, H * .28, W / 2, H * .5, H * .66); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, day ? 'rgba(20,16,30,.26)' : 'rgba(8,4,24,.4)'); g2.fillStyle = vg; g2.fillRect(0, 0, W, H);
  return OUT.toDataURL('image/jpeg', .94);
};

window.boot = async env => {
  ENV = env || [];
  buildWorld(); post = makePost(renderer, W, H);
  { const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), U.sky)); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, .1, 100).texture; }
  U.kab = await Actor.make('hand2', 1.68, 2); U.abah = await Actor.make('x31', 1.74, 5); U.iteung = await Actor.make('iteung', 1.6, 7); U.rt = await Actor.make('buyer', 1.72, 9); U.udin = await Actor.make('hand3', 1.7, 3);
  accessories(); extraAccessories();
  CR.meta = await (await fetch('assets/crowd/crowd.json')).json();
  for (let i = 0; i < CR.meta.foot.length; i++) { const t = new THREE.Texture(await img(`assets/crowd/c${String(i).padStart(2, '0')}.png`)); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8; CR.tex.push(t); }
  buildCrowd();
  U.held = group(scene); U.money = group(scene);
  for (let j = 0; j < 5; j++) { const m_ = mesh(new THREE.BoxGeometry(.3, .15, .006), mat(j % 2 ? '#e86a7a' : '#f08a8a', {emissive: '#3a1014'}), U.money, j * .02, j * .012, j * .008); m_.rotation.z = (j - 2) * .12; }
  const sym = ch => { const o = new THREE.Sprite(new THREE.SpriteMaterial({map: canvasTex(128, 128, g => { g.font = '900 112px sans-serif'; g.textAlign = 'center'; g.lineWidth = 14; g.strokeStyle = INK; g.strokeText(ch, 64, 106); g.fillStyle = '#ffd83c'; g.fillText(ch, 64, 106); }), depthTest: false, fog: false})); scene.add(o); o.layers.set(1); return o; };
  U.q = sym('?'); U.bang = sym('!!');
  U.stars = Array.from({length: 12}, () => sym('\u2726'));
  U.drops = Array.from({length: 4}, () => { const o = mesh(new THREE.SphereGeometry(.055, 10, 8), new THREE.MeshBasicMaterial({color: '#8ad8ff'}), scene, 0, 0, 0, false); o.scale.set(.8, 1.4, .8); o.visible = false; return o; });
  U.drops.forEach(o => o.layers.set(1));
  U.moonHome = U.moon.position.clone(); buildDay(); cottonCandy(U.held, 0, 0, 0, 1.0);
};
window.ready = true;
