/* 31st Night Site Plan: 3D walk-through.
   index.html loads this file when "3D walk-through" is pressed and calls Walk3D.open(exportObj()).
   Layout units: metres from the top-left corner of aerial.jpg, y runs south, rotation_deg is the
   bearing the front faces. In three.js: x = east, z = south, y = up; an item's front is its local -z.
   The plan has no heights for the stage deck, risers or screen mounts: they are settings, in feet. */
(() => {
'use strict';
const V = '0.147.0';
const LIB = [`https://cdn.jsdelivr.net/npm/three@${V}/build/three.min.js`,
  `https://cdn.jsdelivr.net/npm/three@${V}/examples/js/controls/OrbitControls.js`];
const MPP = 0.0395894, MW = 1970 * MPP, MH = 2895 * MPP, FT = 0.3048, RAD = Math.PI / 180;
const DEF = { stage: 4, riser: 2, led: 5, tv: 4 };            // feet
const SEAT_EYE = 1.2, STAND_EYE = 1.6, KEY = 'hp31-3d';
const NAMES = { stage: 'Stage deck height', riser: 'Riser height', led: 'LED screen bottom edge', tv: 'TV bottom edge' };
let st = null;

const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ft = m => Math.round(m / FT);
const dims = (w, d) => `${ft(w)} × ${ft(d)} ft (${w.toFixed(1)} × ${d.toFixed(1)} m)`;
const compass = a => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((((a % 360) + 360) % 360) / 45) % 8];
const kindOf = it => /^black/i.test(it.label) ? 'black' : /^brown/i.test(it.label) ? 'brown' : it.reserved ? 'teal' : 'white';
const KIND = { white: 'white plastic chairs', black: 'black folding chairs', brown: 'brown wooden chairs', teal: 'reserved for elders and ministers' };

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.async = true;
    s.onload = res; s.onerror = () => { s.remove(); rej(new Error(src)) };
    document.head.appendChild(s);
  });
}
function getSet() {
  let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch (e) { }
  const o = {}; for (const k in DEF) { const v = +s[k]; o[k] = s[k] !== undefined && isFinite(v) && v >= 0 && v <= 30 ? v : DEF[k] }
  o.night = !!s.night; o.labels = s.labels !== false; return o;
}
function putSet() { try { localStorage.setItem(KEY, JSON.stringify(st.set)) } catch (e) { } }
function rows(it) {
  const n = it.rows, rc = Array.isArray(it.row_chairs) && it.row_chairs.length === n ? it.row_chairs : Array(n).fill(it.per_row);
  const rs = Array.isArray(it.row_shift_m) && it.row_shift_m.length === n ? it.row_shift_m : Array(n).fill(0);
  return rc.map((c, i) => [c, +rs[i] || 0]);
}
function sizeOf(it) {
  if (it.type !== 'seats') return it.size_m || [1, 1];
  const sp = it.chair_spacing_m || .5;
  return [2 * Math.max(...rows(it).map(([n, s]) => Math.abs(s) + n * sp / 2)), it.rows * (it.row_spacing_m || .9)];
}
function corners(it) {
  const [w, d] = sizeOf(it), a = it.rotation_deg * RAD, c = Math.cos(a), s = Math.sin(a), [x, y] = it.centre_m;
  return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
}

const CSS = `.w3{position:fixed;inset:0;z-index:1000;color-scheme:dark;display:grid;grid-template-rows:auto minmax(0,1fr);background:#0f1114;color:#f1ede8;font:15px/1.4 "Schibsted Grotesk",system-ui,-apple-system,"Segoe UI",sans-serif}
.w3 .w3-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px max(12px,1.5vw);background:#171513;border-bottom:1px solid #3b3632}
.w3 h2{margin:0 10px 0 0;font-size:20px;line-height:1.1;font-weight:700}
.w3 .grow{flex:1}
.w3 .b,.w3 select{min-height:40px;border-radius:8px;border:1px solid #4a443e;background:#221f1c;color:inherit;font:inherit;font-weight:500;cursor:pointer}
.w3 .b{padding:0 14px;white-space:nowrap}.w3 select{padding:0 8px;font-size:16px;max-width:min(300px,100%)}
.w3 .b:hover{border-color:#f1ede8}.w3 .b[aria-pressed=true]{background:#f1ede8;color:#171513;border-color:#f1ede8}
.w3 .b.x{background:#ff6a4d;border-color:#ff6a4d;color:#fff}
.w3 :focus-visible{outline:2px solid #ff6a4d;outline-offset:2px}
.w3 .w3-seg{display:flex;border:1px solid #4a443e;border-radius:8px;overflow:hidden}.w3 .w3-seg .b{border:0;border-radius:0}
.w3 .view{position:relative;overflow:hidden;background:#bfd4ea}
.w3 canvas.gl{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none}
.w3 .msg{position:absolute;inset:0;display:grid;place-items:center;padding:24px;text-align:center;font-size:17px;background:#0f1114;color:#f1ede8}
.w3 .msg[hidden],.w3 [hidden]{display:none!important}
.w3 .help{position:absolute;left:12px;bottom:12px;max-width:min(520px,calc(100% - 190px));background:#0f1114d9;padding:8px 12px;border-radius:8px;font-size:14px;pointer-events:none}
.w3 .card{position:absolute;left:12px;top:12px;width:min(330px,calc(100% - 24px));background:#171513f0;border:1px solid #3b3632;border-radius:10px;padding:12px 14px 14px;font-size:14px}
.w3 .card h3{margin:0 34px 4px 0;font-size:17px;line-height:1.2}.w3 .card p{margin:4px 0 0;color:#d6cfc6}
.w3 .card .cx{position:absolute;right:6px;top:6px;min-height:32px;width:32px;padding:0;font-size:18px}
.w3 .mini{position:absolute;right:12px;bottom:12px;width:120px;height:176px;border-radius:8px;border:2px solid #f1ede8;box-shadow:0 2px 8px #0008;cursor:crosshair;background:#6f6a60}
.w3 .set{position:absolute;right:12px;top:12px;width:min(300px,calc(100% - 24px));background:#171513f5;border:1px solid #3b3632;border-radius:10px;padding:12px 14px}
.w3 .set h3{margin:0 0 2px;font-size:16px}.w3 .set p{margin:0 0 8px;color:#d6cfc6;font-size:13px}
.w3 .set label{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:6px 0}
.w3 .set input{width:84px;min-height:40px;border-radius:8px;border:1px solid #4a443e;background:#0f1114;color:inherit;font:inherit;font-size:16px;padding:0 8px;text-align:right}
.w3 .view.joyon .help{bottom:156px}
.w3 .joy{position:absolute;left:16px;bottom:16px;width:124px;height:124px;border-radius:50%;background:#ffffff26;border:2px solid #ffffff80;touch-action:none}
.w3 .joy i{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px;border-radius:50%;background:#ffffffc0}
@media(max-width:600px){.w3 h2{display:none}.w3 .w3-bar{gap:6px;padding:8px}.w3 .b{padding:0 10px}.w3 .help{max-width:calc(100% - 150px);font-size:13px}.w3 .mini{width:96px;height:141px}}`;

async function open(L, opener) {
  if (st) return;
  if (!document.getElementById('w3-css')) { const c = document.createElement('style'); c.id = 'w3-css'; c.textContent = CSS; document.head.appendChild(c) }
  const el = document.createElement('div');
  el.className = 'w3'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '3D walk-through');
  el.innerHTML = `<div class="w3-bar"><h2>3D walk-through</h2>
<div class="w3-seg" role="group" aria-label="How to move"><button class="b" id="w3-fly" aria-pressed="true">Fly over</button><button class="b" id="w3-walk" aria-pressed="false">Walk</button></div>
<select id="w3-go" aria-label="Go to a place"></select>
<button class="b" id="w3-hts" aria-pressed="false">Heights</button>
<button class="b" id="w3-night" aria-pressed="false">Night</button>
<button class="b" id="w3-lab" aria-pressed="true">Labels</button>
<button class="b" id="w3-vr" hidden>VR headset</button>
<span class="grow"></span><button class="b x" id="w3-x">Close 3D</button></div>
<div class="view"><canvas class="gl" tabindex="0" aria-label="3D view of the church grounds"></canvas>
<div class="card" hidden><button class="b cx" aria-label="Close details">×</button><div class="ct"></div></div>
<div class="help"></div><canvas class="mini" aria-label="Small map of the site: click a spot to walk there"></canvas>
<div class="joy" hidden aria-hidden="true"><i></i></div>
<div class="set" hidden><h3>Heights</h3><p>The plan does not record these, so set them to match the hire company's equipment. In feet.</p>
${Object.keys(DEF).map(k => `<label>${NAMES[k]}<input type="number" min="0" max="30" step="0.5" data-h="${k}"></label>`).join('')}
<button class="b" id="w3-reset" style="margin-top:6px">Back to 4 ft, 2 ft, 5 ft, 4 ft</button></div>
<div class="msg" role="status">Loading the 3D engine…</div></div>`;
  document.body.appendChild(el);
  const app = document.querySelector('.app');
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  if (app) app.inert = true;
  st = { el, app, L, opener, set: getSet(), keys: new Set(), mode: 'fly', touch: matchMedia('(pointer: coarse)').matches,
    walker: { x: MW / 2, z: MH / 2, y: STAND_EYE, yaw: Math.PI, pitch: 0, eye: STAND_EYE }, joy: { x: 0, y: 0 }, surf: [], disp: [] };
  window.addEventListener('keydown', onKey, true); window.addEventListener('keyup', onKey, true); window.addEventListener('blur', clearKeys);
  el.querySelector('#w3-x').onclick = close;
  const msg = el.querySelector('.msg');
  const slow = setTimeout(() => { if (st && st.el === el && !st.R) msg.textContent = 'The 3D engine is still loading. Check the internet connection, or close this and try again.' }, 15000);
  try {
    if (!window.THREE) await loadScript(LIB[0]);
    if (!THREE.OrbitControls) await loadScript(LIB[1]);
  } catch (e) {
    clearTimeout(slow);
    if (st && st.el === el) msg.textContent = 'The 3D engine could not be loaded (it comes from cdn.jsdelivr.net). Close this and try again later.';
    return;
  }
  clearTimeout(slow);
  if (!st || st.el !== el) return;
  try { init(); msg.hidden = true } catch (e) { console.error(e); msg.textContent = 'This device could not start the 3D view: ' + e.message }
}

function init() {
  const s = st, el = s.el, cv = el.querySelector('canvas.gl'), view = el.querySelector('.view');
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
  s.R = R;
  R.setPixelRatio(Math.min(devicePixelRatio || 1, s.touch ? 1.5 : 2));
  R.outputEncoding = THREE.sRGBEncoding;
  R.shadowMap.enabled = !s.touch; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, 0.05, 1500), rig = new THREE.Group();
  rig.add(cam); scene.add(rig); Object.assign(s, { scene, cam, rig });
  s.hemi = new THREE.HemisphereLight(0xdde8ff, 0x6b5a45, 0.9);
  s.sun = new THREE.DirectionalLight(0xfff1dc, 1.1);
  s.sun.position.set(MW / 2 - 40, 70, MH / 2 + 45); s.sun.target.position.set(MW / 2, 0, MH / 2);
  s.sun.castShadow = true; Object.assign(s.sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 1, far: 260 });
  s.sun.shadow.mapSize.set(2048, 2048); s.sun.shadow.bias = -0.0004;
  scene.add(s.hemi, s.sun, s.sun.target);
  s.flood = [];
  // ground: the drone photo at true size, and a plain surround
  const gmat = new THREE.MeshLambertMaterial({ color: 0x9a948a });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(MW, MH).rotateX(-Math.PI / 2), gmat);
  ground.position.set(MW / 2, 0, MH / 2); ground.receiveShadow = true; scene.add(ground);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x77716a }));
  outer.position.set(MW / 2, -0.05, MH / 2); scene.add(outer);
  s.gmat = gmat; s.extra = [ground, outer];
  fetch('aerial.jpg').then(r => { if (!r.ok) throw new Error(r.status); return r.blob() })
    .then(b => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(b) }))
    .then(im => {
      if (st !== s) return;
      const t = new THREE.Texture(im); t.encoding = THREE.sRGBEncoding; t.anisotropy = R.capabilities.getMaxAnisotropy(); t.needsUpdate = true;
      gmat.map = t; gmat.color.set(0xffffff); gmat.needsUpdate = true; s.photo = im;
    })
    .catch(() => { if (st === s) note('Ground photo not loaded', 'The drone photo could not be read here, so the ground is plain grey. Everything else is in place.') });
  // materials shared by every build
  const std = (c, r = .8) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0 });
  s.M = { deck: std(0x2a2a2a, .95), yellow: std(0xffc400), riser: std(0x2c3540), blue: std(0x41b8ff), tech: std(0xa777ff), cam: std(0xff3d8b),
    frame: std(0x15171a, .6), metal: std(0x5b6067, .5), spk: std(0x333333), gate: std(0x19c37d), other: std(0xff9f1a),
    white: std(0xf2f2ef, .55), black: std(0x232326, .5), brown: std(0x7b4a2b, .7), teal: std(0x16b3a8, .6), pick: new THREE.MeshBasicMaterial({ visible: false }) };
  s.chairGeo = chairGeometry();
  // controls
  const ctl = new THREE.OrbitControls(cam, cv);
  Object.assign(ctl, { enableDamping: true, dampingFactor: .08, maxPolarAngle: Math.PI * .48, minDistance: 2, maxDistance: 280, screenSpacePanning: false });
  s.ctl = ctl;
  build(); flyHome(); bindUI(); applyNight(); setMode('fly');
  s.ro = new ResizeObserver(() => { const w = view.clientWidth, h = view.clientHeight; if (!w || !h) return; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix() });
  s.ro.observe(view);
  const clock = new THREE.Clock();
  R.setAnimationLoop(() => {
    if (st !== s) return;
    const dt = Math.min(clock.getDelta(), .1);
    if (s.mode === 'walk') walkStep(dt); else ctl.update();
    if (s.labels.visible) for (const l of s.labels.children) l.visible = l.userData.far === Infinity || cam.position.distanceTo(l.position) < l.userData.far;
    R.render(scene, cam); drawMini();
  });
  if (navigator.xr && navigator.xr.isSessionSupported) navigator.xr.isSessionSupported('immersive-vr').then(ok => { if (ok && st === s) el.querySelector('#w3-vr').hidden = false }).catch(() => { });
  note('What you are seeing', `The plan saved ${s.L.updated || ''}, with ${s.chairs.toLocaleString()} chairs drawn one by one. ${s.touch ? 'Tap' : 'Click'} a block, screen or stage for its details. Stage, riser and screen heights are not in the plan: change them under Heights.`);
}

function chairGeometry() {
  // one chair, front facing -z: seat, back, four legs
  const parts = [[.44, .04, .42, 0, .45, 0], [.44, .4, .035, 0, .67, .195],
    [.03, .45, .03, -.19, .225, -.18], [.03, .45, .03, .19, .225, -.18], [.03, .45, .03, -.19, .225, .18], [.03, .45, .03, .19, .225, .18]];
  const pos = [], nor = [];
  for (const [w, h, d, x, y, z] of parts) {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y, z);
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return geo;
}

function screenMaterial(label, w, h) {
  const c = document.createElement('canvas'); c.width = Math.round(Math.min(1024, Math.max(256, w * 110))); c.height = Math.round(c.width * h / w);
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, c.width, c.height);
  g.addColorStop(0, '#173a9a'); g.addColorStop(1, '#7a1f74'); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
  const fs = Math.round(Math.min(c.height * .17, c.width * .11));
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `700 ${fs}px "Schibsted Grotesk",system-ui,sans-serif`; x.fillText(label, c.width / 2, c.height * .44);
  x.globalAlpha = .82; x.font = `500 ${Math.round(fs * .55)}px "Schibsted Grotesk",system-ui,sans-serif`;
  x.fillText(`${ft(w)} × ${ft(h)} ft`, c.width / 2, c.height * .66);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  const m = new THREE.MeshBasicMaterial({ map: t, toneMapped: false }); st.disp.push(t, m); return m;
}

function labelSprite(text, x, y, z, far = Infinity) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), fs = 44, font = `700 ${fs}px "Schibsted Grotesk",system-ui,sans-serif`;
  g.font = font; c.width = Math.ceil(g.measureText(text).width) + 28; c.height = fs + 22;
  g.font = font; g.fillStyle = 'rgba(18,16,14,.8)';
  if (g.roundRect) { g.beginPath(); g.roundRect(0, 0, c.width, c.height, 12); g.fill() } else g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, 14, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  const m = new THREE.SpriteMaterial({ map: t, sizeAttenuation: false, transparent: true });
  const sp = new THREE.Sprite(m); const k = .034; sp.scale.set(k * c.width / c.height, k, 1); sp.position.set(x, y, z); sp.renderOrder = 5; sp.userData.far = far;
  st.disp.push(t, m); st.labels.add(sp);
}

function build() {
  const s = st, M = s.M, H = { stage: s.set.stage * FT, riser: s.set.riser * FT, led: s.set.led * FT, tv: s.set.tv * FT };
  if (s.root) { s.scene.remove(s.root, s.labels); for (const o of s.disp) o.dispose(); s.root.traverse(o => { if (o.geometry && o.geometry !== s.chairGeo) o.geometry.dispose() }) }
  s.root = new THREE.Group(); s.labels = new THREE.Group(); s.disp = []; s.surf = []; s.views = []; s.flood.forEach(l => s.scene.remove(l)); s.flood = [];
  s.scene.add(s.root, s.labels); s.labels.visible = s.set.labels;
  const box = (g, w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o };
  const holder = (it, info) => { const g = new THREE.Group(); g.position.set(it.centre_m[0], 0, it.centre_m[1]); g.rotation.y = -it.rotation_deg * RAD; g.userData.info = info; s.root.add(g); return g };
  const front = it => [Math.sin(it.rotation_deg * RAD), -Math.cos(it.rotation_deg * RAD)];
  const items = (s.L.items || []).filter(i => i.placed && Array.isArray(i.centre_m));
  const chairs = { white: [], black: [], brown: [], teal: [] }, dummy = new THREE.Object3D();
  for (const it of items) {
    const [w, d] = sizeOf(it), [cx, cz] = it.centre_m, [fx, fz] = front(it), faces = `front faces ${compass(it.rotation_deg)}`;
    if (it.type === 'seats') {
      const kind = kindOf(it), rp = it.row_spacing_m || .9, sp = it.chair_spacing_m || .5, R = rows(it), D = R.length * rp, a = it.rotation_deg * RAD, ca = Math.cos(a), sa = Math.sin(a);
      R.forEach(([n, sh], r) => { for (let k = 0; k < n; k++) {
        const lx = sh - n * sp / 2 + (k + .5) * sp, lz = -D / 2 + r * rp + .5;
        dummy.position.set(cx + lx * ca - lz * sa, 0, cz + lx * sa + lz * ca); dummy.rotation.set(0, -a, 0); dummy.updateMatrix(); chairs[kind].push(dummy.matrix.clone());
      } });
      const counts = R.map(([n]) => n), lo = Math.min(...counts), hi = Math.max(...counts), total = counts.reduce((p, q) => p + q, 0);
      const g = holder(it, { t: it.label, p: [`${total} chairs: ${R.length} rows of ${lo === hi ? lo : lo + ' to ' + hi}`, `${KIND[kind]}, ${faces}`, `Block size ${dims(w, d)}`] });
      const pb = new THREE.Mesh(new THREE.BoxGeometry(w, 1, d), M.pick); pb.position.y = .5; g.add(pb);
      const mid = R[Math.floor(R.length / 2)], lz = -D / 2 + Math.floor(R.length / 2) * rp + .5, lx = mid[1];
      s.views.push({ grp: 'Sit in a block', name: it.label, x: cx + lx * ca - lz * sa, z: cz + lx * sa + lz * ca, yaw: a, eye: SEAT_EYE });
      labelSprite(`${it.label.replace(/^Block /, '')} · ${total}`, cx, 2.4, cz, 42);
    } else if (it.type === 'stage' || it.type === 'riser') {
      const h = H[it.type], g = holder(it, { t: it.label, p: [dims(w, d), `Deck ${ft(h)} ft high (set under Heights), ${faces}`] });
      box(g, w, h, d, it.type === 'stage' ? M.deck : M.riser, 0, h / 2, 0);
      box(g, w, Math.min(.25, h), .04, it.type === 'stage' ? M.yellow : M.blue, 0, h - Math.min(.25, h) / 2, -d / 2 - .02);
      s.surf.push({ it, w, d, h });
      s.views.push({ grp: 'Stand on', name: it.label, x: cx + fx * (d / 2 - 1.5), z: cz + fz * (d / 2 - 1.5), yaw: it.rotation_deg * RAD, eye: STAND_EYE });
      labelSprite(it.label, cx, h + 2.6, cz);
    } else if (it.type === 'tech' || it.type === 'cam') {
      const h = it.type === 'tech' ? .15 : 3 * FT, g = holder(it, { t: it.label, p: [dims(w, d), `${it.type === 'cam' ? 'Platform 3 ft high, ' : ''}${faces}`] });
      box(g, w, h, d, it.type === 'tech' ? M.tech : M.cam, 0, h / 2, 0); s.surf.push({ it, w, d, h });
      s.views.push({ grp: 'Stand on', name: it.label, x: cx, z: cz, yaw: it.rotation_deg * RAD, eye: STAND_EYE });
      labelSprite(it.type === 'tech' ? 'Tech' : 'Camera', cx, h + 2.2, cz, it.type === 'tech' ? Infinity : 42);
    } else if (it.type === 'led' || it.type === 'tv') {
      const ph = it.height_m || (it.type === 'led' ? 3.5 : .95), b = H[it.type], dep = it.type === 'led' ? .25 : .06;
      const g = holder(it, { t: it.label, p: [`Screen ${dims(w, ph)}`, `Bottom edge ${ft(b)} ft above the ground (set under Heights), ${faces}`] });
      box(g, w + (it.type === 'led' ? .2 : .04), ph + (it.type === 'led' ? .2 : .04), dep, M.frame, 0, b + ph / 2, 0);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(w, ph), screenMaterial(it.label, w, ph)); scr.rotation.y = Math.PI; scr.position.set(0, b + ph / 2, -dep / 2 - .006); g.add(scr);
      if (it.type === 'led') for (const x of [-w / 2 + .2, w / 2 - .2]) box(g, .3, b, .3, M.metal, x, b / 2, .1);
      else { box(g, .08, b, .08, M.metal, 0, b / 2, .07); box(g, .7, .04, .5, M.metal, 0, .02, .07) }
      const back = it.type === 'led' ? 12 : 4;
      s.views.push({ grp: 'Look at a screen', name: it.label, x: cx + fx * back, z: cz + fz * back, yaw: it.rotation_deg * RAD + Math.PI, eye: STAND_EYE });
      labelSprite(it.label, cx, b + ph + .7, cz, it.type === 'tv' ? 42 : Infinity);
      if (it.type === 'led') { const l = new THREE.PointLight(0x8a7bff, 0, 22, 2); l.position.set(cx + fx * 3, b + ph / 2, cz + fz * 3); s.scene.add(l); s.flood.push(l) }
    } else if (it.type === 'zone') {
      const col = /danc/i.test(it.label) ? 0xff4d4d : 0xff6fb0, g = holder(it, { t: it.label, p: [`Keep clear: ${dims(w, d)}`] });
      const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .26, depthWrite: false }); s.disp.push(m);
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m); pl.position.y = .03; g.add(pl);
      const lm = new THREE.LineBasicMaterial({ color: col }); s.disp.push(lm);
      const ln = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, z]) => new THREE.Vector3(x, .05, z))), lm); g.add(ln);
      labelSprite(it.label, cx, 1.2, cz, /danc/i.test(it.label) ? Infinity : 36);
    } else {
      const g = holder(it, { t: it.label, p: [dims(w, d), faces] });
      if (it.type === 'gate') { for (const x of [-w / 2, w / 2]) box(g, .15, 2.4, .15, M.gate, x, 1.2, 0); box(g, w + .15, .2, .15, M.gate, 0, 2.4, 0) }
      else box(g, w, it.type === 'spk' ? 1.5 : 1, d, it.type === 'spk' ? M.spk : M.other, 0, it.type === 'spk' ? .75 : .5, 0);
      labelSprite(it.label, cx, 2.6, cz, 42);
    }
  }
  s.chairs = 0;
  for (const k in chairs) {
    const list = chairs[k]; if (!list.length) continue;
    const im = new THREE.InstancedMesh(s.chairGeo, M[k], list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true;
    im.frustumCulled = false; im.castShadow = im.receiveShadow = true; s.root.add(im); s.chairs += list.length;
  }
  // night lights over the stage and the seating (a rough guess, only shown at night)
  const stage = items.find(i => i.type === 'stage');
  if (stage) {
    const [fx, fz] = front(stage), [x, z] = stage.centre_m;
    const sp = new THREE.SpotLight(0xffe2b8, 0, 40, .7, .5, 1); sp.position.set(x + fx * 14, 12, z + fz * 14); sp.target.position.set(x, H.stage, z);
    s.scene.add(sp, sp.target); s.flood.push(sp, sp.target);
  }
  for (const it of items.filter(i => i.type === 'seats' && i.chairs > 120)) {
    const l = new THREE.PointLight(0xfff0d8, 0, 30, 1.5); l.position.set(it.centre_m[0], 9, it.centre_m[1]); s.scene.add(l); s.flood.push(l);
  }
  fillViews(); applyNight();
}

function fillViews() {
  const s = st, sel = s.el.querySelector('#w3-go'), groups = {}, same = {};
  // two places with one name (e.g. a riser behind each side of the stage): add west / east, or a number
  s.views.forEach(v => (same[v.grp + '|' + v.name] = same[v.grp + '|' + v.name] || []).push(v));
  for (const k in same) {
    const list = same[k].sort((a, b) => a.x - b.x);
    if (list.length === 2) { list[0].show = `${list[0].name} (west side)`; list[1].show = `${list[1].name} (east side)` }
    else if (list.length > 2) list.forEach((v, i) => { v.show = `${v.name} ${i + 1}` });
  }
  s.views.forEach((v, i) => (groups[v.grp] = groups[v.grp] || []).push(`<option value="${i}">${esc(v.show || v.name)}</option>`));
  sel.innerHTML = `<option value="">Go to…</option><option value="home">Fly over the whole site</option>` +
    ['Stand on', 'Sit in a block', 'Look at a screen'].filter(g => groups[g]).map(g => `<optgroup label="${g}">${groups[g].join('')}</optgroup>`).join('');
}

function flyHome() {
  const s = st, its = (s.L.items || []).filter(i => i.placed && Array.isArray(i.centre_m));
  const xs = its.map(i => i.centre_m[0]), zs = its.map(i => i.centre_m[1]);
  const x0 = Math.min(...xs, MW), x1 = Math.max(...xs, 0), z0 = Math.min(...zs, MH), z1 = Math.max(...zs, 0);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, span = Math.max(x1 - x0, z1 - z0, 30);
  s.ctl.target.set(cx, 0, cz + 2); s.cam.position.set(cx - 12, span * .66, z0 - span * .4); s.ctl.update();
}

function setMode(m) {
  const s = st, w = s.walker, cam = s.cam;
  if (m === 'walk' && s.mode !== 'walk') {
    const t = s.ctl.target, dx = t.x - cam.position.x, dz = t.z - cam.position.z;
    w.x = Math.min(MW - .5, Math.max(.5, t.x)); w.z = Math.min(MH - .5, Math.max(.5, t.z)); w.yaw = Math.atan2(dx, -dz); w.pitch = 0; w.eye = STAND_EYE; w.y = surfAt(w.x, w.z) + w.eye;
  } else if (m === 'fly' && s.mode === 'walk') {
    const fx = Math.sin(w.yaw), fz = -Math.cos(w.yaw);
    s.ctl.target.set(w.x + fx * 12, 0, w.z + fz * 12); cam.position.set(w.x - fx * 14, 22, w.z - fz * 14); s.ctl.update();
  }
  s.mode = m; s.ctl.enabled = m === 'fly';
  s.el.querySelector('#w3-fly').setAttribute('aria-pressed', m === 'fly'); s.el.querySelector('#w3-walk').setAttribute('aria-pressed', m === 'walk');
  const joyOn = m === 'walk' && s.touch; s.el.querySelector('.joy').hidden = !joyOn; s.el.querySelector('.view').classList.toggle('joyon', joyOn);
  s.el.querySelector('.help').hidden = false;
  s.el.querySelector('.help').textContent = m === 'fly'
    ? (s.touch ? 'Drag to turn around the site, pinch to zoom, two fingers to move. Tap a block or screen for details.' : 'Drag to turn around the site, scroll to zoom, right-drag or Shift-drag to move. Click a block or screen for details.')
    : (s.touch ? 'Use the round pad to walk. Drag the view to look around. Tap the small map to jump there.' : 'W A S D or the arrow keys to walk, Shift to run. Drag to look around. Click the small map to jump there.');
}

function surfAt(x, z) {
  let h = 0;
  for (const p of st.surf) {
    const a = p.it.rotation_deg * RAD, dx = x - p.it.centre_m[0], dz = z - p.it.centre_m[1];
    const u = dx * Math.cos(a) + dz * Math.sin(a), v = -dx * Math.sin(a) + dz * Math.cos(a);
    if (Math.abs(u) <= p.w / 2 && Math.abs(v) <= p.d / 2) h = Math.max(h, p.h);
  }
  return h;
}

function walkStep(dt) {
  const s = st, w = s.walker, k = s.keys;
  let f = 0, r = 0, turn = 0;
  if (k.has('KeyW') || k.has('ArrowUp')) f += 1; if (k.has('KeyS') || k.has('ArrowDown')) f -= 1;
  if (k.has('KeyD')) r += 1; if (k.has('KeyA')) r -= 1; if (k.has('ArrowRight')) turn += 1; if (k.has('ArrowLeft')) turn -= 1;
  f -= s.joy.y; r += s.joy.x;
  if (f || r) w.eye = STAND_EYE;
  const v = (k.has('ShiftLeft') || k.has('ShiftRight') ? 4.5 : 1.6) * dt;
  w.yaw += turn * 1.7 * dt;
  w.x = Math.min(MW - .5, Math.max(.5, w.x + (Math.sin(w.yaw) * f + Math.cos(w.yaw) * r) * v));
  w.z = Math.min(MH - .5, Math.max(.5, w.z + (-Math.cos(w.yaw) * f + Math.sin(w.yaw) * r) * v));
  const want = surfAt(w.x, w.z) + w.eye; w.y += (want - w.y) * Math.min(1, dt * 7);
  if (s.R.xr.isPresenting) { s.rig.position.set(w.x, w.y - w.eye, w.z); s.rig.rotation.y = -w.yaw; return }
  const cp = Math.cos(w.pitch);
  s.cam.position.set(w.x, w.y, w.z); s.cam.lookAt(w.x + Math.sin(w.yaw) * cp, w.y + Math.sin(w.pitch), w.z - Math.cos(w.yaw) * cp);
}

function go(v) {
  const s = st;
  if (v === 'home') { setMode('fly'); flyHome(); return }
  const p = s.views[+v]; if (!p) return;
  setMode('walk'); Object.assign(s.walker, { x: p.x, z: p.z, yaw: p.yaw, pitch: p.eye === SEAT_EYE ? 0 : -.08, eye: p.eye }); s.walker.y = surfAt(p.x, p.z) + p.eye;
}

function note(title, text) {
  const c = st.el.querySelector('.card');
  c.querySelector('.ct').innerHTML = `<h3>${esc(title)}</h3>` + [].concat(text).map(t => `<p>${esc(t)}</p>`).join('');
  c.hidden = false;
}

function pick(cx, cy) {
  const s = st, cv = s.R.domElement, r = cv.getBoundingClientRect();
  const ray = new THREE.Raycaster(); ray.setFromCamera({ x: (cx - r.left) / r.width * 2 - 1, y: -(cy - r.top) / r.height * 2 + 1 }, s.cam);
  for (const h of ray.intersectObject(s.root, true)) {
    let o = h.object; while (o && !o.userData.info) o = o.parent;
    if (o) { note(o.userData.info.t, o.userData.info.p); return }
  }
}

function drawMini() {
  const s = st, c = s.el.querySelector('.mini'), dpr = Math.min(devicePixelRatio || 1, 2);
  const W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr); if (!W || !H) return;
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
  const g = c.getContext('2d'), k = W / MW;
  if (s.photo) g.drawImage(s.photo, 0, 0, W, H); else { g.fillStyle = '#77716a'; g.fillRect(0, 0, W, H) }
  g.lineWidth = Math.max(1, dpr * .8);
  for (const it of s.L.items || []) {
    if (!it.placed || !Array.isArray(it.centre_m) || it.type === 'tv') continue;
    const P = corners(it); g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(x * k, y * k) : g.moveTo(x * k, y * k)); g.closePath();
    g.fillStyle = it.type === 'seats' ? (kindOf(it) === 'black' ? '#222b' : kindOf(it) === 'brown' ? '#8a5a35c0' : kindOf(it) === 'teal' ? '#16b3a8c0' : '#2f6bffb0') : it.type === 'stage' ? '#ffc400d0' : it.type === 'zone' ? '#ff4d4d55' : '#41b8ffc0';
    g.fill();
  }
  let x, z, yaw;
  if (s.mode === 'walk') ({ x, z, yaw } = s.walker); else { x = s.cam.position.x; z = s.cam.position.z; const t = s.ctl.target; yaw = Math.atan2(t.x - x, -(t.z - z)) }
  x = Math.min(MW, Math.max(0, x)) * k; z = Math.min(MH, Math.max(0, z)) * k;
  g.fillStyle = '#ff6a4dcc'; g.beginPath(); g.moveTo(x, z);
  g.arc(x, z, 22 * dpr, yaw - Math.PI / 2 - .5, yaw - Math.PI / 2 + .5); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.strokeStyle = '#ff3d1f'; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(x, z, 4.5 * dpr, 0, Math.PI * 2); g.fill(); g.stroke();
}

function applyNight() {
  const s = st, n = s.set.night;
  s.scene.background = new THREE.Color(n ? 0x0b1020 : 0xbfd4ea);
  s.scene.fog = new THREE.Fog(n ? 0x0b1020 : 0xbfd4ea, n ? 70 : 160, n ? 260 : 600);
  s.hemi.intensity = n ? .22 : .9; s.hemi.color.set(n ? 0x8fa4ff : 0xdde8ff); s.hemi.groundColor.set(n ? 0x1a1712 : 0x6b5a45);
  s.sun.intensity = n ? .08 : 1.1;
  for (const l of s.flood) if (l.isLight) l.intensity = n ? (l.isSpotLight ? 2.2 : l.color.getHex() === 0x8a7bff ? 1.2 : .9) : 0;
  s.el.querySelector('#w3-night').setAttribute('aria-pressed', n);
}

function bindUI() {
  const s = st, el = s.el, cv = el.querySelector('canvas.gl'), $ = q => el.querySelector(q);
  $('#w3-fly').onclick = () => setMode('fly');
  $('#w3-walk').onclick = () => setMode('walk');
  $('#w3-go').onchange = e => { if (e.target.value) go(e.target.value); e.target.value = ''; cv.focus() };
  $('#w3-night').onclick = () => { s.set.night = !s.set.night; putSet(); applyNight() };
  $('#w3-lab').onclick = () => { s.set.labels = !s.set.labels; putSet(); s.labels.visible = s.set.labels; $('#w3-lab').setAttribute('aria-pressed', s.set.labels) };
  $('#w3-lab').setAttribute('aria-pressed', s.set.labels);
  const set = $('.set'), inputs = [...set.querySelectorAll('input')];
  const fillSet = () => inputs.forEach(i => { i.value = s.set[i.dataset.h] });
  fillSet();
  $('#w3-hts').onclick = () => { set.hidden = !set.hidden; $('#w3-hts').setAttribute('aria-pressed', !set.hidden) };
  inputs.forEach(i => i.onchange = () => { const v = +i.value; if (i.value === '' || !isFinite(v) || v < 0 || v > 30) { i.value = s.set[i.dataset.h]; return } s.set[i.dataset.h] = v; putSet(); build() });
  $('#w3-reset').onclick = () => { Object.assign(s.set, DEF); putSet(); fillSet(); build() };
  $('.card .cx').onclick = () => { $('.card').hidden = true };
  // look around and click in walk mode; click for details in both modes
  let down = null;
  cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, id: e.pointerId }; if (s.mode === 'walk') cv.setPointerCapture(e.pointerId) });
  cv.addEventListener('pointermove', e => {
    if (!down || e.pointerId !== down.id) return;
    if (s.mode === 'walk') { const w = s.walker; w.yaw -= (e.clientX - down.lx) * .0045; w.pitch = Math.max(-1.2, Math.min(1.2, w.pitch + (e.clientY - down.ly) * .0045)) }
    down.lx = e.clientX; down.ly = e.clientY;
  });
  cv.addEventListener('pointerup', e => { if (down && e.pointerId === down.id && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) pick(e.clientX, e.clientY); down = null });
  cv.addEventListener('pointercancel', () => { down = null });
  cv.addEventListener('wheel', e => { if (s.mode !== 'walk') return; e.preventDefault(); const w = s.walker, d = -Math.sign(e.deltaY) * .8; w.x += Math.sin(w.yaw) * d; w.z -= Math.cos(w.yaw) * d; w.eye = STAND_EYE }, { passive: false });
  // small map: jump there on foot
  const mini = $('.mini');
  mini.addEventListener('click', e => {
    const r = mini.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * MW, z = (e.clientY - r.top) / r.height * MH;
    const yaw = s.mode === 'walk' ? s.walker.yaw : Math.atan2(s.ctl.target.x - s.cam.position.x, -(s.ctl.target.z - s.cam.position.z));
    setMode('walk'); Object.assign(s.walker, { x, z, yaw, pitch: 0, eye: STAND_EYE }); s.walker.y = surfAt(x, z) + STAND_EYE;
  });
  // touch pad for walking
  const joy = $('.joy'), knob = joy.querySelector('i'); let jid = null;
  const jmove = e => { const r = joy.getBoundingClientRect(), R = r.width / 2; let dx = e.clientX - r.left - R, dy = e.clientY - r.top - R; const m = Math.hypot(dx, dy); if (m > R) { dx *= R / m; dy *= R / m } s.joy.x = dx / R; s.joy.y = dy / R; knob.style.transform = `translate(${dx}px,${dy}px)` };
  joy.addEventListener('pointerdown', e => { $('.help').hidden = true; jid = e.pointerId; joy.setPointerCapture(jid); jmove(e) });
  joy.addEventListener('pointermove', e => { if (e.pointerId === jid) jmove(e) });
  const jend = e => { if (e.pointerId !== jid) return; jid = null; s.joy.x = s.joy.y = 0; knob.style.transform = '' };
  joy.addEventListener('pointerup', jend); joy.addEventListener('pointercancel', jend);
  $('#w3-vr').onclick = async () => {
    try {
      const ses = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
      s.R.xr.enabled = true; s.R.xr.setReferenceSpaceType('local-floor'); await s.R.xr.setSession(ses); setMode('walk');
      ses.addEventListener('end', () => { s.rig.position.set(0, 0, 0); s.rig.rotation.set(0, 0, 0); s.R.xr.enabled = false });
    } catch (e) { note('Headset view not available', 'The VR headset view could not start in this browser. The on-screen walk-through still works.') }
  };
  cv.focus();
}

function clearKeys() { if (st) st.keys.clear() }
function onKey(e) {
  if (!st) return;
  e.stopPropagation();                          // keep every key away from the planner underneath
  if (e.type === 'keydown' && e.key === 'Escape') { e.preventDefault(); const set = st.el.querySelector('.set'); if (set && !set.hidden) { set.hidden = true; st.el.querySelector('#w3-hts').setAttribute('aria-pressed', 'false') } else close(); return }
  if (e.target.closest && e.target.closest('input,select,textarea')) return;
  if (!/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(e.code)) return;
  if (st.mode === 'walk' || !/^Shift/.test(e.code)) e.preventDefault();
  if (e.type === 'keydown') { st.keys.add(e.code); if (st.mode !== 'walk' && st.R && !/^Shift/.test(e.code)) setMode('walk') } else st.keys.delete(e.code);
}

function close() {
  if (!st) return;
  const s = st; st = null;
  window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onKey, true); window.removeEventListener('blur', clearKeys);
  try {
    if (s.ro) s.ro.disconnect();
    if (s.R) {
      if (s.R.xr && s.R.xr.getSession && s.R.xr.getSession()) s.R.xr.getSession().end().catch(() => { });
      s.R.setAnimationLoop(null);
      for (const o of s.disp) o.dispose();
      s.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && !Array.isArray(o.material)) { if (o.material.map) o.material.map.dispose(); o.material.dispose() } });
      if (s.ctl) s.ctl.dispose();
      s.R.dispose(); if (s.R.forceContextLoss) s.R.forceContextLoss();
    }
  } catch (e) { console.error(e) }
  s.el.remove();
  if (s.app) s.app.inert = false;
  if (s.opener && s.opener.focus) s.opener.focus();
}

window.Walk3D = { open, close };
})();
