'use strict';
const $ = s => document.querySelector(s), J = 'joy', K = 'key';
/* ---------- Systèmes. Ajouter une machine = ajouter une entrée ici et un coeur libretro. ---------- */
const SYS = {
  cpc: { name: 'Amstrad CPC', tag: 'CPC', factory: () => CoreCPC, wasm: 'cpc.wasm', ext: ['dsk', 'cdt', 'sna'],
    models: ['6128', '464', '664', '6128+'],
    opts: g => ({ cap32_model: g.model || '6128', cap32_ram: '128', cap32_gfx_colors: '16bit', cap32_combokey: 'disabled', cap32_autorun: 'enabled',
      cap32_statusbar: 'disabled', cap32_floppy_sound: 'disabled', cap32_tape_fastload: 'maximum', cap32_retrojoy0: 'auto', cap32_retrojoy1: 'joystick_port2',
      cap32_db_mapkeys: 'disabled', cap32_scr_tube: 'color', cap32_scr_crop: 'disabled', cap32_scr_intensity: '10', cap32_lang_layout: 'english',
      cap32_keyboard_transparency: 'disabled', cap32_lightgun_input: 'disabled', cap32_lightgun_show: 'disabled' }),
    pads: { joystick: ['Joystick', 1], qaop: ['Touches QAOP', 0], arrows: ['Flèches', 0], custom: ['Touches au choix', 0] }, noRun: ['cap32_autorun', 'disabled'],
    crop: { w: 656, h: 244, x: 56, y: 14 }, zoom: { w: 528, h: 202, x: 120, y: 43 } },
  zx: { name: 'ZX Spectrum', tag: 'ZX', factory: () => CoreZX, wasm: 'zx.wasm', ext: ['tap', 'tzx', 'z80', 'szx', 'sna'],
    models: ['Auto', 'Spectrum 48K', 'Spectrum 128K', 'Spectrum +2', 'Spectrum +3'],
    opts: g => ({ fuse_machine: !g.model || g.model === 'Auto' ? 'Spectrum 48K' : g.model, fuse_auto_machine: !g.model || g.model === 'Auto' ? 'enabled' : 'disabled',
      fuse_size_border: 'small', fuse_auto_load: 'enabled', fuse_fast_load: 'enabled', fuse_load_sound: 'disabled', fuse_display_joystick_type: 'disabled',
      fuse_display_emulation_speed: 'disabled' }),
    pads: { joystick: ['Kempston', 0x201], sinclair: ['Sinclair', 0x301], cursor: ['Cursor', 0x101], qaop: ['Touches QAOP', 0], arrows: ['Flèches', 0], custom: ['Touches au choix', 0] },
    crop: { w: 272, h: 204, x: 8, y: 6 }, zoom: { w: 256, h: 192, x: 16, y: 12 } }
};
const JB = { b: 0, u: 4, d: 5, l: 6, r: 7, a: 8 };
const DIRKEYS = { qaop: { u: 113, d: 97, l: 111, r: 112 }, arrows: { u: 273, d: 274, l: 276, r: 275 } };
const SHIFT = 304, RCTRL = 305, LCTRL = 306;
const k = (t, c, cls) => ({ t, c, cls }), row = s => [...s].map(c => k(c, c.toLowerCase().charCodeAt(0)));
const KEYB = {
  cpc: [[k('Esc', 27, 'r'), ...row('1234567890-'), k('^', 61), k('Del', 8, 'r')],
    [k('Tab', 9, 's'), ...row('QWERTYUIOP'), k('@', 91), k('Enter', 13, 's')],
    [k('Ctrl', LCTRL, 's'), ...row('ASDFGHJKL'), k(':', 59), k(';', 39), k('Copy', 308)],
    [k('Shift', SHIFT, 's'), ...row('ZXCVBNM,.'), k('/', 96), k('\\', 47)],
    [...[1, 2, 3, 4, 5].map(n => k('F' + n, 256 + n)), k('Espace', 32), k('←', 276), k('↑', 273), k('↓', 274), k('→', 275)]],
  zx: [row('1234567890'), row('QWERTYUIOP'), [...row('ASDFGHJKL'), k('Enter', 13, 's')],
    [k('Caps', SHIFT, 's'), ...row('ZXCVBNM'), k('Symb', RCTRL, 'r'), k('Espace', 32, 's')]]
};
const keyName = c => { for (const s in KEYB) for (const r of KEYB[s]) for (const x of r) if (x.c === c) return x.t; return '?'; };
const BUILTIN = [
  { id: 'raid-cpc', title: 'Dock Raid (démo)', sys: 'cpc', url: 'demo/raid-cpc.dsk', order: 1 },
  { id: 'raid-zx', title: 'Dock Raid (démo)', sys: 'zx', url: 'demo/raid-zx.tap', order: 2 },
  { id: 'basic-cpc', title: 'BASIC Amstrad', sys: 'cpc', order: 3 },
  { id: 'basic-zx', title: 'BASIC Spectrum', sys: 'zx', model: 'Spectrum 48K', order: 4 }];

/* ---------- Stockage (IndexedDB) ---------- */
let dbp;
const db = () => dbp || (dbp = new Promise((ok, ko) => { const r = indexedDB.open('dock', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('games', { keyPath: 'id' }); r.result.createObjectStore('states'); r.result.createObjectStore('cfg'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); }));
const tx = async (s, m, f) => { const d = await db(); return new Promise((ok, ko) => { const t = d.transaction(s, m), q = f(t.objectStore(s));
  t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => ko(t.error); }); };
const get = (s, id) => tx(s, 'readonly', o => o.get(id)), all = s => tx(s, 'readonly', o => o.getAll());
const put = (s, v, id) => tx(s, 'readwrite', o => id === undefined ? o.put(v) : o.put(v, id)), del = (s, id) => tx(s, 'readwrite', o => o.delete(id));
let prefs = { mute: false, wide: false };
const savePrefs = () => { put('cfg', prefs, 'prefs').catch(() => {}); applyPrefs(); };
function applyPrefs() { document.body.classList.toggle('wide', prefs.wide); $('#bSound').classList.toggle('off', prefs.mute); if (gain) gain.gain.value = prefs.mute ? 0 : 1; }

/* ---------- Audio ---------- */
let ac, node, gain, pushed = 0, t0 = 0;
async function audioInit() {
  if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
  try {
    ac = new AudioContext({ sampleRate: 44100, latencyHint: 'interactive' });
    gain = ac.createGain(); gain.gain.value = prefs.mute ? 0 : 1; gain.connect(ac.destination);
    await ac.audioWorklet.addModule('worklet.js');
    node = new AudioWorkletNode(ac, 'out', { numberOfInputs: 0, outputChannelCount: [2] }); node.connect(gain); audioReset();
  } catch (e) { console.warn('audio', e); node = null; }
}
function audioReset() { pushed = 0; t0 = ac ? ac.currentTime : 0; if (node) node.port.postMessage(0); }
const queued = () => pushed / 44100 - (ac.currentTime - t0);

/* ---------- Émulation ---------- */
let M = null, game = null, running = false, turbo = false, clock = 0, wasmCache = {}, booting = false;
const cv = $('#cv'), cx = cv.getContext('2d', { alpha: false }), buf = document.createElement('canvas'), bx = buf.getContext('2d', { alpha: false });
const C = (f, r, t = [], a = []) => M.ccall(f, r, t, a);
const num = n => Array(n).fill('number');
/* jeux connus où le réglage par défaut ne convient pas (d'après le titre) */
const SINCLAIR = { l: '6', r: '7', d: '8', u: '9', a: '0' };
const PROFILES = [
  { sys: 'cpc', re: /gryzor/i, keys: [], cfg: { view: 'zoom' } },
  { sys: 'cpc', re: /commando/i, start: 'js', cfg: { b: [K, 32] } },
  { sys: 'cpc', re: /dragon ?ninja/i, start: '20' },
  /* « start » : F = tir, S = Shift tenu, virgule = attente de 250 images, le reste = touches */
  { sys: 'cpc', re: /harrier/i, v: 4, start: 'j,1', also: { u: 266, d: 271, l: 'z', r: 'x', a: 256 }, names: { a: 'Tir', b: 'Bombe' }, cfg: { b: [K, 32] } },
  { sys: 'cpc', re: /boulder/i, start: 'S\r,\r,F' },
  { sys: 'cpc', re: /after ?burner/i, start: 'F,2F', names: { b: 'Missile' }, cfg: { b: [K, 32] } },
  { sys: 'cpc', re: /double ?dragon/i, v: 4, start: ' , ,0, ', names: { a: 'Coup' }, cfg: { pad: 'qaop', a: [K, 32] } },
  { sys: 'cpc', re: /barbarian/i, hold: 16, start: '2,,,,,,,\r ' },
  { sys: 'cpc', re: /knight ?lore/i, v: 4, start: 'n,n,14\r,,20', names: { a: 'Saut', b: 'Prendre' }, cfg: { b: [J, 0] } },
  { sys: 'cpc', re: /prohibition/i, start: 'n,n,n,,,j' },
  { sys: 'cpc', re: /sorcery ?(\+|plus)/i, start: 'F' },
  { sys: 'cpc', re: /sorcery/i, start: 'n\r,n\r,n\r,n\r,,,F' },
  { sys: 'cpc', re: /kung.?fu/i, start: 'F,F,F' },
  { sys: 'cpc', re: /out ?run/i, start: '1,,,,,F,,1,,F' },
  { sys: 'cpc', re: /r-?type/i, start: 'F,,,F', cfg: { b: [K, 32] } },
  { sys: 'cpc', re: /airwolf/i, start: 'F', cfg: { b: [K, 32] } },
  { sys: 'cpc', re: /pac.?man|ghosts? ?'?n'? ?goblins/i, start: 'F' },
  { sys: 'cpc', re: /f-?15/i, hint: 'Ce jeu demande un code imprimé dans son manuel', cfg: { b: [K, 32] } },
  /* « also » = touches par défaut du jeu, envoyées en même temps que Kempston : la manette répond quel que soit le choix fait dans son menu.
     Spectrum : « start » = touches qui choisissent Kempston puis lancent la partie (vérifiées sur chaque jeu) */
  { sys: 'zx', re: /knight ?lore|alien ?8/i, start: '20', also: { u: 'a', d: ' ', l: 'z', r: 'x', a: 'q' }, names: { a: 'Saut', b: 'Prendre' }, cfg: { b: [J, 5] } },
  { sys: 'zx', re: /sabre ?wulf/i, start: '40', also: { u: 'e', d: 'r', l: 'q', r: 'w', a: 't' } },
  { sys: 'zx', re: /jet ?pac/i, start: ' 45', also: { u: 'q', l: 'z', r: 'x', a: 'a' } },
  { sys: 'zx', re: /ghosts? ?'?n'? ?goblins/i, start: ' 00', also: { u: 'x', d: 'w', l: '9', r: '0', a: 'm' } },
  { sys: 'zx', re: /ghouls/i, start: ' 00', also: SINCLAIR },
  { sys: 'zx', re: /r-?type/i, also: SINCLAIR, cfg: { b: [K, 32] } },
  { sys: 'zx', re: /airwolf/i, start: 'c', cfg: { b: [K, 32] } },
  { sys: 'zx', re: /sorcery/i, keys: [], hint: 'La partie démarre seule après l’intro : Turbo pour la passer', names: { a: 'Voler', b: 'Voler' },
    cfg: { pad: 'custom', dir: { u: 48, l: 113, r: 97 }, a: [K, 48], b: [K, 48] } },
  { re: /r-?type|after ?burner|airwolf|harrier|f-?15|commando|out ?run/i, cfg: { b: [K, 32] } }];
const prof = g => PROFILES.find(p => (!p.sys || p.sys === g.sys) && p.re.test(g.title)) || {}, profile = g => prof(g).cfg || {};
const dirs = c => c.pad === 'custom' ? c.dir || DIRKEYS.qaop : DIRKEYS[c.pad];
/* B saute par défaut : au joystick, « haut » servait presque toujours de saut. ['jump'] = haut, avec le tir relâché un instant. */
const cfgOf = g => { const q = prof(g), old = g.cfg && (g.cfg.v || 0) < (q.v || (q.also ? 3 : 0)); /* réglages d'avant le profil : on repart de lui */
  const c = Object.assign({ view: 'crop', pad: 'joystick', a: [J, 8], b: ['jump'] }, profile(g), old ? { view: g.cfg.view || 'crop' } : g.cfg);
  if (g.cfg && !g.cfg.v && String(c.b) !== String([J, 0]) && (c.b[0] === J || c.b[1] === 32)) c.b = profile(g).b || ['jump']; /* réglages de la version 1.0 */
  c.v = 4; return c; };

async function launch(g, stateKey) {
  if (booting) return; booting = true; stop(); toast('Chargement…', 0); audioInit();
  try {
    const s = SYS[g.sys], st = stateKey && await get('states', stateKey);
    let files = g.files || [];
    if (g.url) files = [{ name: g.url.split('/').pop(), data: new Uint8Array(await (await fetch(g.url)).arrayBuffer()) }];
    const wasmBinary = wasmCache[g.sys] || (wasmCache[g.sys] = await (await fetch(s.wasm)).arrayBuffer());
    M = await s.factory()({ wasmBinary, print() {}, printErr() {} });
    M.FS.mkdir('/sys'); M.FS.mkdir('/g');
    for (const [a, b] of Object.entries(s.opts(g))) C('fe_opt', null, ['string', 'string'], [a, b]);
    if (st && s.noRun) C('fe_opt', null, ['string', 'string'], s.noRun);
    C('fe_init');
    const names = files.map((f, i) => { const n = 'd' + (i + 1) + '.' + f.name.split('.').pop().toLowerCase(); M.FS.writeFile('/g/' + n, f.data); return n; });
    let path = names.length ? '/g/' + names[0] : '';
    if (names.length > 1) { M.FS.writeFile('/g/set.m3u', names.join('\n') + '\n'); path = '/g/set.m3u'; }
    if (!C('fe_load', 'number', ['string'], [path])) throw Error('fichier refusé');
    game = g; game.disk = 0; setPad();
    if (st) { for (let i = 0; i < 3; i++) C('fe_frame'); if (st.disk) C('fe_disk', 'number', num(1), [game.disk = st.disk]); restore(st.data); }
    if (!g.url && g.files) { g.last = Date.now(); await put('games', clean(g)); }
    $('#bottom').textContent = g.title; $('#top').textContent = s.name;
    closeMenu(); toast(''); resume(); const p = prof(g);
    if (!st && (p.start || p.hint)) toast(p.hint || 'Au menu du jeu, touchez Start', 5000);
  } catch (e) { console.error(e); M = null; game = null; library(); toast('Impossible de lancer : ' + (e.message || e)); }
  booting = false;
}
const clean = g => { const { disk, ...o } = g; return o; };
function setPad() {
  const s = SYS[game.sys], dev = s.pads[cfgOf(game).pad] || s.pads.joystick;
  if (game.sys === 'cpc') C('fe_device', null, num(2), [0, 1]); else { C('fe_device', null, num(2), [0, dev[1] || 0x201]); C('fe_device', null, num(2), [1, 0]); }
}
function stop() { running = false; M = null; game = null; held.clear(); auto = null; setTurbo(false); }
function pause() { running = false; if (node) audioReset(); }
function resume() { if (!M) return; running = true; clock = performance.now(); audioReset(); audioInit(); }
function setTurbo(v) { turbo = v; $('#bTurbo').classList.toggle('on', v); }
function snap() { const n = C('fe_save', 'number'); if (!n) return null; const p = C('fe_state', 'number', num(1), [n]); return M.HEAPU8.slice(p, p + n); }
function restore(d) { const p = C('fe_state', 'number', num(1), [d.length]); M.HEAPU8.set(d, p); return C('fe_restore', 'number', num(1), [d.length]); }
async function saveState(kind) { if (!M || !game) return false; const id = game.id + ':' + kind; let d; try { d = snap(); } catch (e) { return false; }
  if (!d) return false; await put('states', { data: d, date: Date.now(), disk: game.disk }, id); return true; }

function pushAudio() {
  const n = C('fe_audn', 'number'); if (!n || !node) return;
  const p = C('fe_aud', 'number') >> 1, h = M.HEAP16, f = new Float32Array(n * 2);
  for (let i = 0; i < f.length; i++) f[i] = h[p + i] / 32768;
  node.port.postMessage(f, [f.buffer]); pushed += n;
}
function draw() {
  const w = C('fe_w', 'number'), h = C('fe_h', 'number'); if (!w) return;
  const p = C('fe_pix', 'number'), img = new ImageData(new Uint8ClampedArray(M.HEAPU8.buffer, p, w * h * 4), w, h);
  const v = cfgOf(game).view, c = v === 'full' ? { w, h, x: 0, y: 0 } : SYS[game.sys][v];
  if (buf.width !== c.w || buf.height !== c.h) { buf.width = c.w; buf.height = c.h; }
  bx.putImageData(img, -c.x, -c.y);
  const W = c.w * Math.max(1, Math.round(1312 / c.w)), H = c.h * Math.max(1, Math.round(984 / c.h)); /* agrandissement net puis lissage léger */
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  cx.imageSmoothingEnabled = false; cx.drawImage(buf, 0, 0, W, H);
}
function step() { syncInput(); C('fe_frame'); }
function loop(now) {
  requestAnimationFrame(loop); gamepads();
  if (!running || !M) return;
  let n = 0;
  try {
    if (turbo || auto || C('fe_fast', 'number')) {
      const end = performance.now() + 11; do { step(); n++; } while (performance.now() < end);
      clock = now; if (node) { audioReset(); }
    } else if (node && ac.state === 'running') {
      if (queued() < 0) audioReset();
      while (queued() < .065 && n < 5) { step(); pushAudio(); n++; if (C('fe_fast', 'number')) break; }
      clock = now;
    } else {
      const ft = 1000 / C('fe_fps', 'number'); if (now - clock > 200) clock = now - ft;
      while (now - clock >= ft && n < 5) { step(); clock += ft; n++; }
    }
    if (n) draw();
  } catch (e) { console.error(e); stop(); library(); toast('L’émulateur s’est arrêté'); }
}

/* ---------- Commandes : tout passe par l'ensemble « held » (u d l r a b + touches) ---------- */
const held = new Set();
let sentKeys = new Set(), jumpT = -1; const JUMP = 6; /* images */
let auto = null; /* suite de touches tapée par le bouton Start : une toutes les 90 images, en accéléré */
const latch = new Map(); /* garde un appui très bref visible 3 images */
function press(id, on) {
  if (on) { if (held.has(id)) return; held.add(id); latch.set(id, 3); if (navigator.vibrate && typeof id === 'string') navigator.vibrate(8); }
  else held.delete(id);
  if (on && menuOpen() && typeof id === 'string') menuKey(id);
}
function syncInput() {
  const c = cfgOf(game), act = new Set(held); for (const [i, n] of latch) { act.add(i); if (n <= 1) latch.delete(i); else latch.set(i, n - 1); }
  let mask = 0; const keys = new Set(), dk = dirs(c), isJump = i => (i === 'a' || i === 'b') && c[i][0] === 'jump';
  if (![...act].some(isJump)) jumpT = -1; else if (jumpT < 0) jumpT = JUMP; else if (jumpT > 0) jumpT--;
  const isFire = v => v[0] === J && (v[1] === 8 || v[1] === 0), firing = [...act].some(i => (i === 'a' || i === 'b') && isFire(c[i]));
  for (const i of act) {
    if (typeof i === 'number') { keys.add(i); continue; }
    if (isJump(i)) { if (jumpT > 0 || !firing) { if (dk) { if (dk.u) keys.add(dk.u); } else mask |= 1 << JB.u; } }
    else if (jumpT > 0 && (i === 'd' || c[i] && isFire(c[i]))) continue; /* tir + haut = viser en haut dans certains jeux (Gryzor) */
    else if (i === 'a' || i === 'b') { const [t, v] = c[i]; if (t === J) mask |= 1 << v; else keys.add(v); }
    else if (dk) { if (dk[i]) keys.add(dk[i]); } else mask |= 1 << JB[i];
  }
  const also = c.pad === 'joystick' && prof(game).also; if (also) for (const [i, bit] of Object.entries(JB)) if (i !== 'b' && also[i] && mask >> bit & 1) keys.add(typeof also[i] === 'number' ? also[i] : also[i].charCodeAt(0));
  if (auto) { const x = auto.s[auto.i]; const h = x === 'S' ? 150 : prof(game).hold || 8; if (auto.t < h && x !== ',') { if (x === 'F') mask |= 1 << JB.a; else keys.add(x === 'S' ? SHIFT : x.charCodeAt(0)); } if (++auto.t >= (auto.i === auto.s.length - 1 ? h : x === ' ' || x === 'S' || x === ',' ? 250 : 90)) { auto.t = 0; if (++auto.i >= auto.s.length) auto = null; } }
  C('fe_joy', null, num(2), [0, mask]);
  for (const x of sentKeys) if (!keys.has(x)) C('fe_key', null, num(2), [x, 0]);
  for (const x of keys) if (!sentKeys.has(x)) C('fe_key', null, num(2), [x, 1]);
  sentKeys = keys;
}
/* croix : 8 directions, glissement du pouce accepté */
const pad = $('#pad'); let padId = null;
function padMove(e) {
  const r = pad.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5, want = new Set();
  if (Math.hypot(x, y) > .1) { const a = (Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8;
    if (a === 7 || a === 0 || a === 1) want.add('r'); if (a >= 1 && a <= 3) want.add('d'); if (a >= 3 && a <= 5) want.add('l'); if (a >= 5) want.add('u'); }
  if (menuOpen() && want.size > 1) return;
  for (const d of 'udlr') { press(d, want.has(d)); pad.querySelector(`[data-d=${d}]`).classList.toggle('on', want.has(d)); }
}
const padUp = e => { if (e.pointerId !== padId) return; padId = null; for (const d of 'udlr') { press(d, false); pad.querySelector(`[data-d=${d}]`).classList.remove('on'); } };
pad.addEventListener('pointerdown', e => { e.preventDefault(); if (padId !== null) return; padId = e.pointerId; pad.setPointerCapture(e.pointerId); audioInit(); padMove(e); });
pad.addEventListener('pointermove', e => { if (e.pointerId === padId) padMove(e); });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, padUp);
for (const [q, id] of [['#bA', 'a'], ['#bB', 'b']]) { const b = $(q);
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); audioInit(); b.classList.add('on'); press(id, true); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => { b.classList.remove('on'); press(id, false); }); }
/* clavier physique et manettes */
const PHYS = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r' };
const CODE = { Enter: 13, Space: 32, Backspace: 8, Escape: 27, Tab: 9, ShiftLeft: SHIFT, ShiftRight: SHIFT, ControlLeft: LCTRL, ControlRight: RCTRL, Comma: 44, Period: 46, Minus: 45, Semicolon: 59 };
function phys(e, on) {
  if (e.target.tagName === 'INPUT') { if (on && e.key === 'Enter') e.target.dispatchEvent(new Event('ok')); return; }
  let id = PHYS[e.code];
  if (menuOpen()) { if (!id) id = { Enter: 'a', Space: 'a', Escape: 'b', Backspace: 'b' }[e.code]; }
  else if (id === undefined) id = /^Key/.test(e.code) ? e.code.charCodeAt(3) + 32 : /^Digit/.test(e.code) ? e.code.charCodeAt(5) : CODE[e.code];
  if (id === undefined) return; e.preventDefault(); if (e.repeat && !menuOpen()) return; if (e.repeat) held.delete(id); press(id, on);
}
addEventListener('keydown', e => phys(e, true)); addEventListener('keyup', e => phys(e, false));
const gpHeld = new Set();
function gamepads() {
  const now = new Set();
  for (const g of (navigator.getGamepads ? navigator.getGamepads() : [])) { if (!g) continue; const b = i => g.buttons[i] && g.buttons[i].pressed;
    if (b(12) || g.axes[1] < -.5) now.add('u'); if (b(13) || g.axes[1] > .5) now.add('d'); if (b(14) || g.axes[0] < -.5) now.add('l'); if (b(15) || g.axes[0] > .5) now.add('r');
    if (b(0)) now.add('a'); if (b(1) || b(2)) now.add('b'); if (b(9)) now.add('start'); }
  for (const i of now) if (!gpHeld.has(i)) { gpHeld.add(i); if (i === 'start') pauseMenu(); else press(i, true); }
  for (const i of [...gpHeld]) if (!now.has(i)) { gpHeld.delete(i); if (i !== 'start') press(i, false); }
}

/* ---------- Clavier virtuel ---------- */
let kbSys = null, sticky = new Set();
function keyboard(on, sys, pick) {
  document.body.classList.toggle('kb', on); $('#bKeys').classList.toggle('on', on); for (const s of sticky) held.delete(s); sticky.clear();
  if (!on) { kbSys = null; return; }
  const box = $('#kbd'); box.textContent = ''; kbSys = sys;
  for (const r of KEYB[sys]) { const d = document.createElement('div'); box.append(d);
    for (const x of r) { const b = document.createElement('button'); b.textContent = x.t; if (x.cls) b.className = x.cls; if (x.t === 'Espace') b.style.flex = 2; d.append(b);
      const mod = [SHIFT, LCTRL, RCTRL].includes(x.c);
      b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); if (navigator.vibrate) navigator.vibrate(8);
        if (pick) return; if (mod) { const o = !sticky.has(x.c); o ? sticky.add(x.c) : sticky.delete(x.c); press(x.c, o); b.classList.toggle('on', o); return; }
        b.classList.add('on'); press(x.c, true); });
      const up = () => { if (pick || mod) return; b.classList.remove('on'); if (!held.has(x.c)) return; press(x.c, false);
        for (const s of sticky) { press(s, false); latch.set(s, 4); } sticky.clear(); box.querySelectorAll('.on').forEach(q => q.classList.remove('on')); };
      b.addEventListener('pointerup', () => { if (pick) pick(x.c); else up(); }); b.addEventListener('pointercancel', up); } }
}

/* ---------- Menus affichés dans l'écran de la console ---------- */
let cur = null, sel = 0, toastT;
const menuOpen = () => !!cur;
function labels() { const c = game && !cur && cfgOf(game), n = v => v[0] === K ? keyName(v[1]) : btName(v);
  const nm = game && prof(game).names || {}, same = i => String(c[i]) === String(profile(game)[i] || [J, 8]);
  $('#bA span').textContent = c ? nm.a && same('a') ? nm.a : n(c.a) : 'OK'; $('#bB span').textContent = c ? nm.b && same('b') ? nm.b : n(c.b) : 'Retour';
  quick(!!c); }
/* touches de menu les plus utiles, juste sous l'écran */
const QUICK = { zx: '123450\r ', cpc: '120js\r ' };
function quick(on) {
  const q = $('#quick'), p = game ? prof(game) : {}, ks = on ? [...(p.keys || QUICK[game.sys])] : []; q.textContent = ''; document.body.classList.toggle('qk', !!ks.length);
  const add = (t, cls, dn, up) => { const b = document.createElement('button'); b.textContent = t; b.className = cls; q.append(b);
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); audioInit(); b.classList.add('on'); if (navigator.vibrate) navigator.vibrate(8); dn(); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => { b.classList.remove('on'); up(); }); };
  if (!ks.length) return; if (p.start) add('Start', 'go', () => { toast(''); auto = { s: p.start, i: 0, t: 0 }; }, () => {});
  for (const k of ks) { const c = k.charCodeAt(0); add(k === '\r' ? 'Ent.' : k === ' ' ? 'Esp.' : k.toUpperCase(), c < 48 ? 'w' : '', () => press(c, true), () => press(c, false)); }
}
function toast(t, ms = 2600) { const e = $('#toast'); clearTimeout(toastT); if (t) e.textContent = t; e.classList.toggle('on', !!t); if (t && ms) toastT = setTimeout(() => e.classList.remove('on'), ms); }
function closeMenu() { cur = null; $('#menu').classList.remove('on'); held.clear(); latch.clear(); labels(); }
/* items : {t, v (valeur à droite), tag, act, more, note} */
function menu(title, info, items, back, keep) {
  cur = { items: items.filter(i => i && !i.note && !i.input), back }; if (!keep) sel = 0; sel = Math.min(sel, Math.max(0, cur.items.length - 1));
  const m = $('#menu'); const scroll = keep && $('#list') ? $('#list').scrollTop : 0; m.textContent = ''; m.classList.add('on');
  const h = document.createElement('header'), a = document.createElement('span'), e = document.createElement('em'); a.textContent = title; e.textContent = info || ''; h.append(a, e);
  const l = document.createElement('div'); l.id = 'list'; m.append(h, l); let i = 0;
  for (const it of items) { if (!it) continue;
    if (it.note) { const p = document.createElement('p'); p.className = 'note'; p.textContent = it.note; l.append(p); continue; }
    if (it.input) { l.append(it.input); continue; }
    const d = document.createElement('div'), n = i++; d.className = 'it'; it.el = d;
    if (it.tag) { const t = document.createElement('i'); t.className = 'tag ' + it.tag; t.style.fontStyle = 'normal'; t.textContent = SYS[it.tag].tag; d.append(t); }
    const s = document.createElement('span'); s.textContent = it.t; d.append(s);
    if (it.v) { const v = document.createElement('small'); v.textContent = it.v; d.append(v); }
    if (it.more) { const b = document.createElement('button'); b.className = 'more'; b.textContent = '...'; b.setAttribute('aria-label', 'Options'); b.onclick = ev => { ev.stopPropagation(); it.more(); }; d.append(b); }
    d.onclick = () => { sel = n; mark(); audioInit(); it.act(); }; l.append(d); }
  l.scrollTop = scroll; mark(); labels();
}
function mark() { cur.items.forEach((it, i) => it.el.classList.toggle('sel', i === sel)); const it = cur.items[sel]; if (it) it.el.scrollIntoView({ block: 'nearest' }); }
function menuKey(id) {
  const n = cur.items.length; if (id === 'b') { if (cur.back) cur.back(); return; } if (!n) return;
  if (id === 'u') sel = (sel + n - 1) % n; else if (id === 'd') sel = (sel + 1) % n;
  else if (id === 'r' && cur.items[sel].more) return cur.items[sel].more(); else if (id === 'a') { held.delete('a'); return cur.items[sel].act(); } else return;
  mark();
}
async function library(keep) {
  let mine = []; try { mine = await all('games'); } catch (e) { toast('Stockage indisponible'); }
  mine.sort((a, b) => (b.last || b.added) - (a.last || a.added));
  const bi = await Promise.all(BUILTIN.map(async b => ({ ...b, ...(await get('cfg', 'g:' + b.id).catch(() => null)) })));
  $('#bottom').textContent = 'Amstrad & Spectrum'; $('#top').textContent = 'Retro Arcade';
  const line = g => ({ t: g.title, tag: g.sys, act: () => launch(g), more: () => gameMenu(g) });
  menu('Mes jeux', mine.length ? mine.length + (mine.length > 1 ? ' jeux' : ' jeu') : '', [
    ...mine.map(line), { t: '+ Ajouter des jeux', act: () => pickFiles(addGames) },
    !mine.length && { note: 'Fichiers acceptés : .dsk .cdt .sna (Amstrad), .tap .tzx .z80 .szx (Spectrum), ou .zip' },
    ...bi.map(line), { t: 'À propos', act: about }], null, keep);
}
const persist = async g => { if (g.files) await put('games', clean(g)); else await put('cfg', { cfg: g.cfg, model: g.model }, 'g:' + g.id); };
async function gameMenu(g, keep) {
  const s = SYS[g.sys], auto = await get('states', g.id + ':auto'), own = !!g.files;
  menu(g.title, s.name, [
    { t: 'Jouer', act: () => launch(g) }, auto && { t: 'Reprendre la partie', v: when(auto.date), act: () => launch(g, g.id + ':auto') },
    { t: 'Commandes', v: padName(g), act: () => controls(g, () => gameMenu(g)) },
    { t: 'Modèle', v: g.model || s.models[0], act: async () => { g.model = s.models[(s.models.indexOf(g.model || s.models[0]) + 1) % s.models.length]; await persist(g); gameMenu(g, true); } },
    own && { t: 'Renommer', act: () => rename(g) },
    own && /dsk$/i.test(g.files[0].name) && { t: 'Ajouter un disque', v: g.files.length + (g.files.length > 1 ? ' disques' : ' disque'), act: () => pickFiles(async fs => {
      const f = await expand(fs); const d = f.filter(x => /\.dsk$/i.test(x.name)); if (!d.length) return toast('Choisissez un fichier .dsk'); g.files.push(...d); await persist(g); gameMenu(g); }) },
    own && { t: 'Supprimer', act: () => confirmBox('Supprimer ' + g.title + ' ?', 'Le jeu et ses sauvegardes seront effacés du téléphone.', 'Supprimer', async () => {
      await del('games', g.id); await del('states', g.id + ':auto'); await del('states', g.id + ':1'); library(); }, () => gameMenu(g)) }], () => library(), keep);
}
const when = d => new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const padName = g => (SYS[g.sys].pads[cfgOf(g).pad] || SYS[g.sys].pads.joystick)[0];
const btName = v => v[0] === J && v[1] === 5 ? 'Bas' : v[0] === 'jump' ? 'Saut' : v[0] === K ? 'Touche ' + keyName(v[1]) : v[1] === 0 ? 'Tir 2' : 'Tir';
function confirmBox(t, note, yes, ok, back) { menu(t, '', [{ note }, { t: 'Annuler', act: back }, { t: yes, act: ok }], back); }
function rename(g) { const i = document.createElement('input'); i.value = g.title; i.maxLength = 40; const ok = async () => { g.title = i.value.trim() || g.title; i.blur(); await persist(g); gameMenu(g); };
  i.addEventListener('ok', ok); menu('Renommer', '', [{ input: i }, { t: 'Valider', act: ok }, { t: 'Annuler', act: () => gameMenu(g) }], () => gameMenu(g)); i.focus(); }
function controls(g, back, keep) {
  const s = SYS[g.sys], c = cfgOf(g), ids = Object.keys(s.pads), again = async o => { g.cfg = { ...c, ...o }; await persist(g); if (game && game.id === g.id) setPad(); controls(g, back, true); };
  const bt = n => ({ t: 'Bouton ' + n.toUpperCase(), v: btName(c[n]), act: () => menu('Bouton ' + n.toUpperCase(), '', [
    { t: 'Tir du joystick', act: () => again({ [n]: [J, 8] }) }, g.sys === 'cpc' && { t: 'Tir 2 du joystick', act: () => again({ [n]: [J, 0] }) },
    { t: 'Espace', act: () => again({ [n]: [K, 32] }) },
    { t: 'Saut', act: () => again({ [n]: ['jump'] }) }, { t: 'Bas', act: () => again({ [n]: dirs(c) ? [K, dirs(c).d || 97] : [J, 5] }) },
    { t: 'Une touche du clavier…', act: () => { keyboard(true, g.sys, code => { keyboard(false); toast(''); again({ [n]: [K, code] }); }); toast('Touchez la touche voulue'); } }], () => controls(g, back)) });
  menu('Commandes', g.title, [{ t: 'Croix', v: padName(g), act: () => { const p = ids[(ids.indexOf(c.pad) + 1) % ids.length]; again({ pad: p }); } },
    ...(c.pad === 'custom' ? [['u', 'Haut'], ['d', 'Bas'], ['l', 'Gauche'], ['r', 'Droite']] : []).map(([d, t]) => ({ t, v: (dirs(c)[d] ? keyName(dirs(c)[d]) : 'Aucune'),
      act: () => { keyboard(true, g.sys, code => { keyboard(false); toast(''); again({ dir: { ...dirs(c), [d]: code } }); }); toast('Touchez la touche voulue'); } })), bt('a'), bt('b'),
    { note: g.sys === 'zx' ? 'Dans le menu du jeu, choisissez Kempston. Si rien ne bouge, essayez une autre Croix ici, par exemple Sinclair.' : 'Si le jeu propose un choix de manette, prenez Joystick.' }, { t: 'Retour', act: back }], back, keep);
}
async function pauseMenu() {
  if (!M) { if (!cur) library(); return; } if (cur) { if (cur.pause) { closeMenu(); resume(); } else pauseShow(); return; } pause(); pauseShow();
}
async function pauseShow(keep) {
  keyboard(false); const g = game, st = await get('states', g.id + ':1'), nd = C('fe_disks', 'number'), go = () => { closeMenu(); resume(); };
  menu('Pause', g.title, [{ t: 'Continuer', act: go },
    { t: 'Sauvegarder', v: st ? when(st.date) : '', act: async () => { const ok = await saveState('1'); go(); toast(ok ? 'Partie sauvegardée' : 'Sauvegarde impossible'); } },
    st && { t: 'Charger la sauvegarde', act: () => { const ok = restore(st.data); go(); toast(ok ? 'Partie chargée' : 'Chargement impossible'); } },
    nd > 1 && { t: 'Changer de disque', v: (g.disk + 1) + ' / ' + nd, act: () => { g.disk = (g.disk + 1) % nd; C('fe_disk', 'number', num(1), [g.disk]); pauseShow(true); } },
    { t: 'Commandes', v: padName(g), act: () => controls(g, () => pauseShow()) },
    { t: 'Écran', v: prefs.wide ? 'Grand' : 'Console', act: () => { prefs.wide = !prefs.wide; savePrefs(); pauseShow(true); } },
    { t: 'Cadrage', v: { crop: 'Normal', zoom: 'Zoom', full: 'Avec bordures' }[cfgOf(g).view], act: async () => { const o = ['crop', 'zoom', 'full']; g.cfg = { ...cfgOf(g), view: o[(o.indexOf(cfgOf(g).view) + 1) % 3] }; await persist(g); draw(); pauseShow(true); } },
    { t: 'Quitter vers mes jeux', act: quit }], go, keep); cur.pause = true;
}
async function quit() { if (M) await saveState('auto'); stop(); keyboard(false); library(); }
function about() { menu('À propos', 'Dock 8-bit 1.5', [{ t: 'Retour', act: () => library() },
  { note: 'Émulation : Caprice32 (GPL 2+, portage libretro, usage non commercial) et Fuse (GPL 3). Police Silkscreen (OFL).' },
  { note: 'Amstrad a aimablement autorisé la redistribution de ses ROM CPC et ZX Spectrum, mais en conserve le copyright. Locomotive BASIC : copyright Locomotive Software.' },
  { note: 'Aucun jeu commercial n’est fourni. Dock Raid a été écrit pour cette application.' }], () => library()); }

/* ---------- Import ---------- */
const readFile = f => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(new Uint8Array(r.result)); r.onerror = () => ko(r.error); r.readAsArrayBuffer(f); });
/* décompression « deflate » en JS : absente des anciens moteurs Android */
function inflate(src, size) {
  const out = new Uint8Array(size); let p = 0, bit = 0, n = 0, o = 0;
  const bits = c => { while (n < c) { if (p >= src.length) throw Error('zip abîmé'); bit |= src[p++] << n; n += 8; } const v = bit & (1 << c) - 1; bit >>>= c; n -= c; return v; };
  const tree = l => { const cnt = new Uint16Array(16), off = new Uint16Array(16), sym = new Uint16Array(l.length); for (const x of l) cnt[x]++; cnt[0] = 0;
    for (let i = 1; i < 16; i++) off[i] = off[i - 1] + cnt[i - 1]; l.forEach((x, i) => { if (x) sym[off[x]++] = i; }); return { cnt, sym }; };
  const read = t => { let code = 0, first = 0, idx = 0; for (let i = 1; i < 16; i++) { code |= bits(1); const c = t.cnt[i]; if (code - c < first) return t.sym[idx + code - first]; idx += c; first = first + c << 1; code <<= 1; } throw Error('zip abîmé'); };
  const LB = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258], LE = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
  const DB_ = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
  for (let last = 0; !last;) { last = bits(1); const type = bits(2); let lt, dt;
    if (type === 0) { bit = n = 0; const len = src[p] | src[p + 1] << 8; p += 4; out.set(src.subarray(p, p + len), o); p += len; o += len; continue; }
    if (type === 1) { const l = []; for (let i = 0; i < 288; i++) l.push(i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8); lt = tree(l); dt = tree(Array(30).fill(5)); }
    else if (type === 2) { const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, c = Array(19).fill(0), l = []; for (let i = 0; i < nc; i++) c[[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15][i]] = bits(3);
      const ct = tree(c); while (l.length < nl + nd) { const x = read(ct); if (x < 16) l.push(x); else { const v = x === 16 ? l[l.length - 1] : 0; let k = x === 16 ? 3 + bits(2) : x === 17 ? 3 + bits(3) : 11 + bits(7); while (k--) l.push(v); } }
      lt = tree(l.slice(0, nl)); dt = tree(l.slice(nl)); }
    else throw Error('zip abîmé');
    for (;;) { const x = read(lt); if (x < 256) out[o++] = x; else if (x === 256) break; else { let k = LB[x - 257] + bits(LE[x - 257]); const d = read(dt), from = DB_[d] + bits(d < 2 ? 0 : (d >> 1) - 1); while (k--) { out[o] = out[o - from]; o++; } } } }
  return out;
}
let onFiles = null;
function pickFiles(cb) { onFiles = cb; const f = $('#file'); f.value = ''; f.click(); }
$('#file').addEventListener('change', async e => { const fs = [...e.target.files]; if (!fs.length || !onFiles) return; toast('Import…', 0);
  try { const l = await Promise.all(fs.map(async f => ({ name: f.name, data: await readFile(f) }))); toast(''); await onFiles(l); } catch (x) { console.error(x); toast('Import impossible : ' + (x.message || x)); } });
const ext = n => (n.match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase();
const str = (d, a, n) => String.fromCharCode(...d.subarray(a, a + n));
function detect(f) { const e = ext(f.name), h = str(f.data, 0, 8);
  if (e === 'dsk') return h.startsWith('MV - CPC') || h.startsWith('EXTENDED') ? 'cpc' : null; if (e === 'cdt') return 'cpc';
  if (e === 'sna') return h.startsWith('MV - SNA') ? 'cpc' : 'zx'; return SYS.zx.ext.includes(e) ? 'zx' : null; }
const title = n => { const t = n.split('/').pop().replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' ').replace(/\s*[\[(].*$/, '').replace(/\s*(19\d\d|19xx).*$/i, '').trim(); return (t || n).slice(0, 40); };
async function expand(fs) { const o = []; for (const f of fs) if (ext(f.name) === 'zip') o.push(...await unzip(f)); else o.push(f); return o; }
async function addGames(fs) {
  let n = 0, bad = [];
  const add = async (files, sys, t) => { await put('games', { id: 'g' + Date.now().toString(36) + (n++) + Math.random().toString(36).slice(2, 6), title: t, sys, files, added: Date.now() + n }); };
  for (const f of fs) {
    if (ext(f.name) === 'zip') { let l; try { l = (await unzip(f)).map(x => [x, detect(x)]).filter(x => x[1]); } catch (e) { bad.push(f.name); continue; }
      const d = l.filter(x => ext(x[0].name) === 'dsk').map(x => x[0]).sort((a, b) => a.name.localeCompare(b.name)); if (!l.length) bad.push(f.name);
      if (d.length) await add(d, 'cpc', title(f.name)); for (const [x, s] of l) if (ext(x.name) !== 'dsk') await add([x], s, title(x.name)); continue; }
    const s = detect(f); if (s) await add([f], s, title(f.name)); else bad.push(f.name);
  }
  sel = 0; await library(); toast(bad.length ? (n ? n + ' ajouté(s). ' : '') + 'Non reconnu : ' + bad.join(', ') : n + (n > 1 ? ' jeux ajoutés' : ' jeu ajouté'), 4000);
}
async function unzip(f) {
  const d = f.data, v = new DataView(d.buffer, d.byteOffset, d.length), out = []; let e = d.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw Error('zip illisible'); let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) { if (v.getUint32(p, true) !== 0x02014b50) throw Error('zip illisible');
    const m = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), us = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(d.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl; if (us > 8e6 || name.endsWith('/')) continue;
    const s = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), raw = d.subarray(s, s + cs);
    if (m === 0) out.push({ name, data: raw.slice() });
    else if (m === 8) out.push({ name, data: inflate(raw, us) }); }
  return out;
}

/* ---------- Boutons de façade ---------- */
$('#bGames').onclick = () => { if (M) { pause(); quit(); } else library(); };
$('#bKeys').onclick = () => { if (!M || cur) return kbSys && !cur ? keyboard(false) : toast('Lancez d’abord un jeu'); keyboard(!kbSys, game.sys); };
$('#bTurbo').onclick = () => { if (M && !cur) setTurbo(!turbo); };
$('#bSound').onclick = () => { prefs.mute = !prefs.mute; savePrefs(); toast(prefs.mute ? 'Son coupé' : 'Son activé', 1200); };
$('#bPause').onclick = pauseMenu;
$('#bReset').onclick = () => { if (!M) return; pause(); keyboard(false); const g = game, back = () => { closeMenu(); resume(); }; confirmBox('Redémarrer ?', 'La partie en cours sera perdue.', 'Redémarrer', () => launch(g), back); };
/* touche Retour d'Android : renvoie false quand l'application peut se fermer */
window.dockBack = () => { if (kbSys) { keyboard(false); return true; } if (cur) { if (cur.back) { cur.back(); return true; } return false; } if (M) { pauseMenu(); return true; } return false; };
document.addEventListener('visibilitychange', () => { if (document.hidden) { held.clear(); if (M) { const was = running; pause(); saveState('auto').catch(() => {}); if (was && !cur) pauseShow(); } if (ac) ac.suspend(); } else if (ac) ac.resume(); });
document.addEventListener('contextmenu', e => e.preventDefault());
/* Mise en page : --H = unité des commandes, --lh = hauteur de l'écran du jeu.
   Téléphone (écran très allongé) : --H = hauteur. Tablette : commandes plus petites, et l'écran prend la largeur qui reste entre elles. */
function layout() {
  const W = innerWidth, H = innerHeight, b = document.body.classList, wide = b.contains('wide');
  const U = Math.round(Math.min(H, W / 2.06 , W / H < 1.9 ? Math.max(380, W * .36) : H)), f = b.contains('qk') ? (wide ? .76 : .67) : wide ? .88 : .7;
  const side = wide ? Math.max(.37 * U + 6, 130) : .5 * U + 14, room = (W - 18 - 2 * side - .056 * U) * .75;
  const lh = b.contains('kb') ? Math.min(.36 * H, (W - 200) * .7) : U === H ? f * H : Math.min(room, H - U * (1 - f));
  const st = document.documentElement.style; st.setProperty('--H', U + 'px'); st.setProperty('--lh', Math.floor(lh) + 'px'); 
  for (const [k, v] of [['--fm', Math.max(13, lh * .05)], ['--ft', Math.max(12, lh * .045)], ['--fq', Math.max(11, U * .036)], ['--fk', Math.min(H * .042, W * .019)]]) st.setProperty(k, v.toFixed(1) + 'px');
}
addEventListener('resize', () => { if (document.activeElement.tagName !== 'INPUT') layout(); }); new MutationObserver(layout).observe(document.body, { attributes: true, attributeFilter: ['class'] }); layout();
(async () => { try { Object.assign(prefs, await get('cfg', 'prefs')); } catch (e) {} applyPrefs(); await library(); requestAnimationFrame(loop); })();
