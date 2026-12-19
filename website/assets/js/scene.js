// NetwArc world: one Three.js scene shared by every page.
// Each page plays its own chapter of the story: <body data-page="home|about|problem|solution|waitlist">.
// Page scroll progress (0..1) maps onto that chapter's range of the story clock S.
import * as THREE from 'three';
{
const PAGE = document.body.dataset.page || 'home';
const RANGES = {home: [0, 1.06], about: [0.95, 1.95], problem: [1.35, 1.6], solution: [2.02, 3.98], waitlist: [3.6, 4.5]};
const [R0, R1] = RANGES[PAGE] || RANGES.home;
const SCATTER = PAGE === 'problem';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = () => innerWidth < 760;
// Colours follow the app: warm white + ink with a lime accent in light mode, deep ink + lime at night.
const DARK = (() => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; })();
const PAL = {bg: DARK ? '#0D0E10' : '#F3F3F0', you: DARK ? '#D4FF3A' : '#111214', them: DARK ? '#FF8A5C' : '#F2643D', bone: DARK ? '#F2F2EE' : '#FFFFFF', dust: DARK ? 0x9B9DA5 : 0x111214, line: DARK ? 0xffffff : 0x111214};
const CIRCLES = ['#F2643D', '#3E8EF7', '#2FA37A', '#8A6CF0', '#E0A100'];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const prog = (x, a, d) => clamp((x - a) / d);
const ease = x => x < .5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2;
const lerp = (a, b, p) => a + (b - a) * p;

const FACETS = SCATTER ? [
  ['Contact', '+91 98220 41…?'], ['Instagram', '@priya.shrm_ ?'], ['LinkedIn', 'in/priya-8b21…'],
  ['Saved as', 'Rahul Conf (who?)'], ['Email', 'priya.s@…'], ['Business card', 'in the wrong jacket'],
] : [
  ['Contact', '+91 98•• •••210'], ['Professional', 'Product Designer, Studio Mehta'], ['Social', '@aarav.frames'],
  ['Interests', 'Design · chess · trekking'], ['Business', 'Studio Mehta · verified'], ['Links', 'aarav.design'],
];
const MEM = [
  {n: 'Meera Iyer', r: 'Founder, Loop Labs', t: 'Person', w: 'Product meetup, Bengaluru', d: '21 Nov 2026', y: 'Pilot for retail onboarding', s: 'Professional · 7 days'},
  {n: 'Café Mocha', r: 'Koregaon Park', t: 'Business', w: 'Tapped at the counter', d: '18 Nov 2026', y: 'Birthday loyalty offer', s: 'Name, birthday · 30 days'},
  {n: 'Rohan Kulkarni', r: 'Sales Lead, Brightline', t: 'Person', w: 'Rajmachi trek', d: '12 Oct 2026', y: 'Introduced by Sameer', s: 'Personal · until revoked'},
  {n: 'Dr. Kale Clinic', r: 'Baner', t: 'Business', w: 'Front desk QR', d: '3 Nov 2026', y: 'Follow-up appointment', s: 'Name, phone · ends today'},
  {n: 'Sneha Patil', r: 'Service Designer', t: 'Person', w: 'Alumni meetup, Bengaluru', d: '28 Sep 2026', y: 'Co-writing a case study', s: 'Creator · 30 days'},
  {n: 'Vikram Desai', r: 'Angel investor', t: 'Person', w: 'Founders breakfast, Baner', d: '9 Aug 2026', y: 'Wants the deck after the pilot', s: 'Founder · 30 days'},
];

// ---------- renderer ----------
const canvas = document.getElementById('gl');
let renderer;
try { renderer = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'}); }
catch (e) { document.body.classList.add('nogl'); }
const scene = new THREE.Scene();
scene.background = new THREE.Color(PAL.bg);
scene.fog = new THREE.FogExp2(new THREE.Color(PAL.bg).getHex(), 0.012);
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 400);
const resize = () => {
  if (!renderer) return;
  renderer.setPixelRatio(Math.min(devicePixelRatio, narrow() ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 62 : 45;
  camera.updateProjectionMatrix();
};
resize();
addEventListener('resize', resize);

const tex = draw => { const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const GLOW = tex(g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.18, 'rgba(255,255,255,.65)'); r.addColorStop(.45, 'rgba(255,255,255,.14)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
const RING = tex(g => { g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.stroke(); });
const YOU = new THREE.Color(PAL.you), THEM = new THREE.Color(PAL.them), BONE = new THREE.Color(PAL.bone);
const add = DARK ? THREE.AdditiveBlending : THREE.NormalBlending;
const sprite = (color, scale, map = GLOW) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({map, color, blending: add, transparent: true, depthWrite: false})); s.scale.setScalar(scale); scene.add(s); return s; };

const NDUST = narrow() ? 1400 : 2800;
const dpos = new Float32Array(NDUST * 3);
for (let i = 0; i < NDUST; i++) { dpos[i * 3] = (Math.random() - .5) * 140; dpos[i * 3 + 1] = (Math.random() - .5) * 80; dpos[i * 3 + 2] = (Math.random() - .5) * 140 - 10; }
const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
const dust = new THREE.Points(dgeo, new THREE.PointsMaterial({size: .18, map: GLOW, color: PAL.dust, transparent: true, opacity: DARK ? .5 : .28, blending: add, depthWrite: false}));
scene.add(dust);

const A0 = new THREE.Vector3(-2.4, 0, 0), B0 = new THREE.Vector3(2.4, 0, 0);
const aHalo = sprite(YOU, 2.6), aCore = sprite(BONE, .42);
const bHalo = sprite(THEM, 2.6), bCore = sprite(BONE, .42);
const pulses = [0, 1, 2].map(() => sprite(YOU, 1, RING));
const bPulses = [0, 1, 2].map(() => sprite(THEM, 1, RING));

const curve = new THREE.QuadraticBezierCurve3(A0, new THREE.Vector3(0, 2.1, 0), B0);
const SEG = 180, RAD = 8;
const mkTube = (r, op) => {
  const g = new THREE.TubeGeometry(curve, SEG, r, RAD, false);
  const n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) { c.copy(YOU).lerp(THEM, Math.floor(i / (RAD + 1)) / SEG); col.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({vertexColors: true, transparent: true, opacity: op, blending: add, depthWrite: false}));
  scene.add(m); return m;
};
const arcCore = mkTube(.014, 1), arcGlow = mkTube(.075, .22);

const facets = FACETS.map((f, i) => {
  const grp = new THREE.Group(); const w = .95, h = .58;
  const col = SCATTER ? THEM.getHex() : YOU.getHex(), ecol = col;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({color: col, transparent: true, opacity: .07, side: THREE.DoubleSide, depthWrite: false, blending: add}));
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(w, h)), new THREE.LineBasicMaterial({color: ecol, transparent: true, opacity: .7, blending: add}));
  const dot = new THREE.Sprite(new THREE.SpriteMaterial({map: GLOW, color: SCATTER ? THEM : YOU, blending: add, transparent: true, depthWrite: false})); dot.scale.setScalar(.35); dot.position.set(-w / 2, h / 2, 0);
  grp.add(plane, edge, dot); scene.add(grp);
  return {grp, plane, edge, dot, drift: new THREE.Vector3(Math.cos(i * 2.1) * (3 + i % 3), Math.sin(i * 1.7) * 1.8, Math.sin(i * 2.9) * 2.5)};
});
const tetherGeo = new THREE.BufferGeometry(); tetherGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FACETS.length * 6), 3));
const tethers = new THREE.LineSegments(tetherGeo, new THREE.LineBasicMaterial({color: YOU.getHex(), transparent: true, opacity: .35, blending: add}));
scene.add(tethers);

const packets = FACETS.map(() => sprite(BONE, .34));
const expiry = new THREE.Mesh(new THREE.RingGeometry(.86, .9, 96), new THREE.MeshBasicMaterial({color: THEM, transparent: true, opacity: .9, side: THREE.DoubleSide, blending: add, depthWrite: false}));
const expiryBase = new THREE.Mesh(new THREE.RingGeometry(.86, .9, 96), new THREE.MeshBasicMaterial({color: PAL.line, transparent: true, opacity: .12, side: THREE.DoubleSide, depthWrite: false}));
expiry.position.copy(B0); expiryBase.position.copy(B0); scene.add(expiryBase, expiry);

const net = new THREE.Group(); scene.add(net);
const NN = narrow() ? 70 : 130;
const nodes = [];
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
for (let i = 0; i < NN; i++) { let p; do { p = new THREE.Vector3((rnd() - .5) * 44, (rnd() - .5) * 22, (rnd() - .5) * 26); } while (p.length() < 5); nodes.push(p); }
nodes.sort((a, b) => a.length() - b.length());
const npos = new Float32Array(NN * 3), ncol = new Float32Array(NN * 3);
nodes.forEach((p, i) => { npos.set([p.x, p.y, p.z], i * 3); const c = i % 6 === 0 ? YOU : new THREE.Color(CIRCLES[i % CIRCLES.length]); ncol.set([c.r, c.g, c.b], i * 3); });
const ngeo = new THREE.BufferGeometry(); ngeo.setAttribute('position', new THREE.BufferAttribute(npos, 3)); ngeo.setAttribute('color', new THREE.BufferAttribute(ncol, 3));
const nmat = new THREE.PointsMaterial({size: 1.5, map: GLOW, vertexColors: true, transparent: true, opacity: 0, blending: add, depthWrite: false});
const npts = new THREE.Points(ngeo, nmat); net.add(npts);
const epos = [], ecol = [], EPTS = 14;
nodes.forEach((p, i) => {
  const cands = nodes.slice(0, i).map(q => [q, p.distanceTo(q)]).concat([A0, B0].map(q => [q, p.distanceTo(q) * 1.35])).sort((a, b) => a[1] - b[1]).slice(0, 2);
  cands.forEach(([q]) => {
    const mid = p.clone().add(q).multiplyScalar(.5); mid.y += p.distanceTo(q) * .22;
    const pts = new THREE.QuadraticBezierCurve3(q, mid, p).getPoints(EPTS);
    for (let k = 0; k < EPTS; k++) {
      epos.push(pts[k].x, pts[k].y, pts[k].z, pts[k + 1].x, pts[k + 1].y, pts[k + 1].z);
      const c1 = YOU.clone().lerp(THEM, k / EPTS), c2 = YOU.clone().lerp(THEM, (k + 1) / EPTS);
      ecol.push(c1.r, c1.g, c1.b, c2.r, c2.g, c2.b);
    }
  });
});
const egeo = new THREE.BufferGeometry(); egeo.setAttribute('position', new THREE.Float32BufferAttribute(epos, 3)); egeo.setAttribute('color', new THREE.Float32BufferAttribute(ecol, 3));
const emat = new THREE.LineBasicMaterial({vertexColors: true, transparent: true, opacity: 0, blending: add, depthWrite: false});
net.add(new THREE.LineSegments(egeo, emat));
const EDGE_VERTS = epos.length / 3, PER_NODE = EPTS * 4;

// ---------- labels ----------
const labelsEl = document.getElementById('labels');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const mkLabel = (html, cls = '') => { const d = document.createElement('div'); d.className = 'lb ' + cls; d.innerHTML = html; labelsEl && labelsEl.appendChild(d); return d; };
const fLabels = FACETS.map(([a, b]) => mkLabel(`<b>${esc(a)}</b>${esc(b)}`, SCATTER ? 'frag' : ''));
const youL = mkLabel('You', 'tag'), themL = mkLabel('Someone you just met', 'tag');
const v3 = new THREE.Vector3();
const place = (el, pos, op, dx = 0, dy = 0) => {
  v3.copy(pos).project(camera);
  const vis = v3.z < 1 && op > .01;
  el.style.opacity = vis ? op : 0;
  if (vis) el.style.transform = `translate(${(v3.x * .5 + .5) * innerWidth + dx}px,${(-v3.y * .5 + .5) * innerHeight + dy}px) translate(-50%,-50%)`;
};

// ---------- sharing demo (solution page only) ----------
const sel = new Set([0, 1, 5]);
let dur = .45, durLabel = '7 days';
const chipsEl = document.getElementById('chips'), outEl = document.getElementById('out'), segEl = document.getElementById('seg');
const sayOut = () => {
  if (!outEl) return;
  const names = [...sel].sort().map(i => FACETS[i][0]);
  outEl.innerHTML = names.length ? `Meera receives <b>${names.map(esc).join(', ')}</b> for ${durLabel === 'Until revoked' ? 'as long as you allow' : esc(durLabel)}.` : 'Nothing is shared until you choose.';
};
if (chipsEl) {
  chipsEl.innerHTML = FACETS.map(([n], i) => `<button type="button" class="chip" id="chip-${i}" aria-pressed="${sel.has(i)}" data-i="${i}"><i></i>${esc(n)}</button>`).join('');
  chipsEl.addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    const i = +b.dataset.i; sel.has(i) ? sel.delete(i) : sel.add(i);
    b.setAttribute('aria-pressed', sel.has(i)); sayOut(); window.NetwArcSound && window.NetwArcSound.blip(sel.has(i) ? 880 : 520);
  });
}
if (segEl) segEl.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  segEl.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
  dur = +b.dataset.d; durLabel = b.textContent; sayOut(); window.NetwArcSound && window.NetwArcSound.blip(660);
});
sayOut();

// ---------- memories on hover (solution + waitlist pages) ----------
const ray = new THREE.Raycaster(); ray.params.Points.threshold = .9;
const mouse = new THREE.Vector2(9, 9), par = new THREE.Vector2();
const typing = () => { const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); };
const toNdc = (e, v) => v.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
const INTERACTIVE = 'a,button,input,textarea,select,label,form,[role=button],.sv,.card,.chip,.seg,.ctrl,header,nav,#menu,video';
let tapUntil = 0, down = null;
// Mouse: hover shows a contact, as before, unless someone is typing.
addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; if (typing()) { mouse.set(9, 9); return; } toNdc(e, mouse); par.copy(mouse); });
// Touch and pen: only a clean, deliberate tap on empty background opens a contact. Scrolls, taps on fields or buttons, and taps while typing never do.
addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') down = {x: e.clientX, y: e.clientY, t: performance.now()}; }, {passive: true});
addEventListener('pointerup', e => {
  if (e.pointerType === 'mouse' || !down) return;
  const clean = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10 && performance.now() - down.t < 450;
  down = null;
  const bg = !(e.target instanceof Element) || !e.target.closest(INTERACTIVE);
  if (clean && bg && !typing()) { toNdc(e, mouse); tapUntil = performance.now() + 3500; } else { mouse.set(9, 9); tapUntil = 0; }
}, {passive: true});
addEventListener('pointercancel', () => { down = null; }, {passive: true});
addEventListener('scroll', () => { if (tapUntil) { tapUntil = 0; mouse.set(9, 9); } }, {passive: true});
addEventListener('focusin', () => { if (typing()) { mouse.set(9, 9); tapUntil = 0; } });
const card = document.getElementById('card');
const cardHTML = m => `<span class="t ${m.t === 'Business' ? 'biz' : ''}">${esc(m.t)}</span><div class="n">${esc(m.n)}</div><div class="r">${esc(m.r)}</div><dl><dt>Where</dt><dd>${esc(m.w)}</dd><dt>When</dt><dd>${esc(m.d)}</dd><dt>Why</dt><dd>${esc(m.y)}</dd><dt>Shared</dt><dd>${esc(m.s)}</dd></dl>`;
let cardFor = null;
const showCard = (idx, sx, sy) => {
  if (!card) return;
  if (cardFor !== idx) { card.innerHTML = cardHTML(MEM[idx % MEM.length]); cardFor = idx; }
  const w = card.offsetWidth, h = card.offsetHeight;
  card.style.transform = `translate(${clamp(sx + 24, 12, innerWidth - w - 12)}px,${clamp(sy - h / 2, 80, innerHeight - h - 12)}px)`; card.style.opacity = 1;
};

// ---------- camera path ----------
const K = [
  [0, [0, .2, 14], [0, 0, 0]], [.78, [0, .2, 13], [0, .3, 0]],
  [1.32, [-.9, .55, 6.4], [-1.9, .1, 0]], [1.9, [-.6, .7, 6.2], [-1.9, .15, 0]],
  [2.38, [0, 1.3, 10.4], [0, .55, 0]], [2.95, [.3, 1.6, 10], [0, .6, 0]],
  [3.5, [0, 6, 34], [0, 0, 0]], [4.0, [4, 5, 31], [0, 0, 0]], [4.5, [0, 2, 46], [0, 1, 0]],
];
const camAt = s => {
  let i = 0; while (i < K.length - 2 && s > K[i + 1][0]) i++;
  const [t0, p0, l0] = K[i], [t1, p1, l1] = K[i + 1]; const e = ease(prog(s, t0, t1 - t0));
  return [p0.map((v, k) => lerp(v, p1[k], e)), l0.map((v, k) => lerp(v, l1[k], e))];
};

const maxScroll = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
let S = R0, last = performance.now(), T = 0;
const look = new THREE.Vector3();
const frame = now => {
  const dt = Math.min(.05, (now - last) / 1000); last = now; T += dt;
  const pp = clamp(scrollY / maxScroll());
  window.NetwArcProgress = pp;
  const target = lerp(R0, R1, pp);
  S = reduce ? target : S + (target - S) * Math.min(1, dt * 3.2);
  const scat = SCATTER ? ease(clamp(pp * 1.4 + .15)) : 0;
  window.NetwArcSound && window.NetwArcSound.chord(S >= 4 ? 4 : SCATTER ? 1 : Math.min(3, Math.floor(S + .08)));
  if (!renderer) { requestAnimationFrame(frame); return; }

  const meet = ease(prog(S, .04, .72));
  const ax = lerp(1.2, A0.x, meet), bx = lerp(14, B0.x, meet);
  const bOn = prog(S, .06, .25) * (1 - scat);
  const breathe = 1 + Math.sin(T * 1.6) * .06;
  aHalo.position.set(ax, 0, 0); aCore.position.copy(aHalo.position);
  bHalo.position.set(bx, 0, 0); bCore.position.copy(bHalo.position);
  aHalo.scale.setScalar(2.6 * breathe); bHalo.scale.setScalar(2.6 * breathe * Math.max(.001, bOn));
  bCore.material.opacity = bOn; bHalo.material.opacity = bOn;
  const pulseOn = S < 1.2 ? 1 : 1 - prog(S, 1.2, .3);
  [[pulses, aHalo, 1], [bPulses, bHalo, bOn]].forEach(([ps, h, on]) => ps.forEach((p, k) => {
    const ph = (T * .45 + k / 3) % 1; p.position.copy(h.position); p.scale.setScalar(.6 + ph * 3.2); p.material.opacity = (1 - ph) * .5 * on * pulseOn;
  }));
  const arcP = ease(prog(S, .72, .3));
  const draw = Math.floor(SEG * arcP) * RAD * 6;
  arcCore.geometry.setDrawRange(0, draw); arcGlow.geometry.setDrawRange(0, draw);
  arcCore.material.opacity = 1 - scat; arcGlow.material.opacity = (.22 + .12 * Math.sin(T * 2) * arcP) * (1 - scat);

  const idIn = S < 2.5 ? 1 : 1 - prog(S, 2.95, .25);
  const orbitR = lerp(1.65, 1.05, prog(S, 1.92, .4)) * (narrow() ? .78 : 1);
  const tp = tetherGeo.attributes.position.array;
  facets.forEach((f, i) => {
    const on = ease(prog(S, 1.0 + i * .06, .3)) * idIn;
    const th = i / FACETS.length * Math.PI * 2 + T * (reduce ? 0 : .09);
    const p = new THREE.Vector3(A0.x + Math.cos(th) * orbitR, A0.y + Math.sin(th) * orbitR * .62 + Math.sin(th * 2 + T * .5) * .05, Math.sin(th) * orbitR * .55);
    if (scat > 0) p.add(f.drift.clone().multiplyScalar(scat)).add(new THREE.Vector3(Math.sin(T * .3 + i) * .15 * scat, Math.cos(T * .27 + i) * .12 * scat, 0));
    f.grp.position.copy(A0).lerp(p, on);
    f.grp.scale.setScalar(Math.max(.001, on * lerp(1, .55, prog(S, 1.92, .4))));
    f.grp.quaternion.copy(camera.quaternion);
    if (scat > 0) f.grp.rotateZ(Math.sin(i * 1.3) * .25 * scat);
    const chosen = S > 2 ? (sel.has(i) ? 1 : .25) : 1;
    f.edge.material.opacity = .7 * on * chosen; f.plane.material.opacity = .07 * on * chosen + (S > 2 && sel.has(i) ? .06 : 0); f.dot.material.opacity = on * chosen;
    tp.set([A0.x, A0.y, A0.z, f.grp.position.x, f.grp.position.y, f.grp.position.z], i * 6);
    place(fLabels[i], f.grp.position, on * (SCATTER ? 1 : 1 - prog(S, 1.86, .15)) * (S > .9 ? 1 : 0));
  });
  tetherGeo.attributes.position.needsUpdate = true;
  tethers.material.opacity = .3 * ease(prog(S, 1.0, .3)) * idIn * (1 - scat);

  const shareOn = prog(S, 2.05, .2) * (1 - prog(S, 2.95, .2));
  packets.forEach((pk, i) => {
    const on = sel.has(i) ? shareOn : 0; const t = (T * .28 + i * .19) % 1;
    curve.getPoint(t, pk.position); pk.material.color.copy(YOU).lerp(THEM, t);
    pk.material.opacity = on * Math.sin(t * Math.PI) ** .6; pk.scale.setScalar(.38 * (.8 + .4 * Math.sin(t * Math.PI)));
  });
  const ringLen = expiry.userData.len ?? 0, nextLen = ringLen + (dur - ringLen) * Math.min(1, dt * 4);
  if (Math.abs(nextLen - ringLen) > .0005 || !expiry.userData.built) {
    expiry.userData.len = nextLen; expiry.userData.built = true;
    expiry.geometry.dispose(); expiry.geometry = new THREE.RingGeometry(.86, .9, 96, 1, Math.PI / 2, -Math.PI * 2 * Math.max(.001, nextLen));
  }
  expiry.material.opacity = shareOn * .9; expiryBase.material.opacity = shareOn * .14;
  expiry.quaternion.copy(camera.quaternion); expiryBase.quaternion.copy(camera.quaternion);
  const meetLab = PAGE === 'home' ? prog(S, .85, .12) : 0;
  place(youL, A0, Math.max(shareOn, meetLab), 0, 70);
  place(themL, B0, Math.max(shareOn, meetLab), 0, 70);

  const grow = ease(prog(S, 3.0, .7)), nVis = Math.floor(NN * grow), netOn = prog(S, 3.05, .5);
  ngeo.setDrawRange(0, nVis); egeo.setDrawRange(0, Math.min(EDGE_VERTS, nVis * PER_NODE));
  nmat.opacity = netOn; emat.opacity = .32 * netOn; nmat.size = narrow() ? 2.2 : 1.6;
  if (!reduce) net.rotation.y = Math.sin(T * .05) * .18 + (S - 3) * .25 + (PAGE === 'waitlist' ? T * .02 : 0);
  dust.rotation.y = T * .004;

  const [cp, cl] = camAt(S);
  const px = reduce ? 0 : par.x * .5, py = reduce ? 0 : par.y * .3;
  const zoomOut = camera.aspect < 1 ? 1.35 : 1;
  camera.position.set(cp[0] + px, cp[1] + py, cp[2] * zoomOut * (SCATTER ? lerp(1, 1.7, scat) : 1));
  look.set(cl[0], cl[1], cl[2]);
  if (!narrow()) { const OX = [[0, 2.7], [.9, 2.7], [1.3, 2.2], [1.95, 2.2], [2.35, 1.7], [2.95, 1.7], [3.4, 0], [9, 0]]; let j = 0; while (j < OX.length - 2 && S > OX[j + 1][0]) j++; look.x -= lerp(OX[j][1], OX[j + 1][1], ease(prog(S, OX[j][0], OX[j + 1][0] - OX[j][0]))) + (SCATTER ? scat * 1.5 : 0); }
  if (narrow() && S < 3.1) { look.y -= 1.5; camera.position.y -= 1.5; }
  camera.lookAt(look);

  if (tapUntil && performance.now() > tapUntil) { tapUntil = 0; mouse.set(9, 9); }
  const memWin = S > 3.25 && !typing();
  let hoverIdx = -1;
  if (memWin && nVis > 0 && card) { ray.setFromCamera(mouse, camera); const hit = ray.intersectObject(npts)[0]; if (hit && hit.index < nVis) hoverIdx = hit.index; }
  if (hoverIdx >= 0) {
    v3.copy(nodes[hoverIdx]).applyMatrix4(net.matrixWorld).project(camera);
    showCard(hoverIdx, (v3.x * .5 + .5) * innerWidth, (-v3.y * .5 + .5) * innerHeight);
  } else if (memWin && PAGE === 'solution' && S > 3.4 && !narrow()) {
    const fi = Math.floor(T / 3.2) % MEM.length, ni = [3, 8, 14, 21, 27, 33][fi] % Math.max(1, nVis);
    v3.copy(nodes[ni]).applyMatrix4(net.matrixWorld).project(camera);
    showCard(fi, Math.max((v3.x * .5 + .5) * innerWidth, innerWidth * .55), (-v3.y * .5 + .5) * innerHeight);
  } else if (card) { card.style.opacity = 0; cardFor = null; }

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
};
window.__netwarcReady && window.__netwarcReady();
requestAnimationFrame(frame);
}
