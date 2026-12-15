/* 音效：小型錄音檔（audio/，第一次點擊後才在背景下載）＋即時合成；配樂：Web Audio 即時演奏 */
let ac, master, sfx, mus, verbIn, noiseBuf, muted = false;
const BUF = {};
const DIR = new URL('./audio/', import.meta.url);
const SET = {
  ceo: ['ceo0', 'ceo1', 'ceo2', 'ceo3', 'ceo4', 'ceo5'],
  thud: ['thud0', 'thud1', 'thud2'], punch: ['punch0', 'punch1'], punchm: ['punchm0', 'punchm1'],
  tin: ['tin0', 'tin1'], plate: ['plate0'], metal: ['metal0', 'metal1'], wood: ['wood0', 'wood1'],
  soft: ['soft0', 'soft1'], bell: ['bell0', 'bell1'], glass: ['glass0'], step: ['step0', 'step1', 'step2', 'step3'],
  coins: ['coins0', 'coins1'], cloth: ['cloth0', 'cloth1'], flip: ['flip0', 'flip1', 'flip2'], place: ['place0'], latch: ['latch0'],
  click: ['ui_click'], select: ['ui_select'], ding: ['ui_ding'], pick: ['ui_pick'], bad: ['ui_bad'],
};

export function init() {
  if (ac) { ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .2;
  comp.connect(ac.destination);
  master = ac.createGain(); master.gain.value = muted ? 0 : .85; master.connect(comp);
  sfx = ac.createGain(); sfx.connect(master);
  mus = ac.createGain(); mus.gain.value = .42; mus.connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  /* 小空間殘響：程式產生的衝擊響應，不用下載 */
  const len = ac.sampleRate * 1.4, ir = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const ch = ir.getChannelData(c); for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  const verb = ac.createConvolver(); verb.buffer = ir;
  verbIn = ac.createGain(); verbIn.gain.value = .22;
  verbIn.connect(verb).connect(master);
  /* 錄音檔全部約 230 KB，同時最多 6 個下載，不擋遊戲 */
  const queue = Object.values(SET).flat();
  const next = () => { const n = queue.shift(); if (n) load(n).then(next); };
  for (let i = 0; i < 6; i++) next();
}
function load(n) {
  return fetch(new URL(n + '.mp3', DIR)).then(r => r.ok ? r.arrayBuffer() : null).then(ab => ab && new Promise(res => {
    const p = ac.decodeAudioData(ab, b => { BUF[n] = b; res(); }, () => res());
    if (p && p.catch) p.catch(() => res());
  })).catch(() => {});
}
export function mute(v) { muted = v; if (master) master.gain.value = v ? 0 : .85; }

/* 播一個錄音；還沒載好就回傳 false，讓合成聲頂上 */
function play(name, { g = 1, rate = 1, at = 0, jit = .07, wet = 0 } = {}) {
  if (!ac) return false;
  const list = SET[name], b = list && BUF[list[Math.floor(Math.random() * list.length)]];
  if (!b) return false;
  const s = ac.createBufferSource(), v = ac.createGain();
  s.buffer = b; s.playbackRate.value = rate * (1 + (Math.random() - .5) * jit * 2);
  v.gain.value = g;
  s.connect(v).connect(sfx);
  if (wet) { const w = ac.createGain(); w.gain.value = wet; v.connect(w).connect(verbIn); }
  s.start(ac.currentTime + at);
  return true;
}
function tone(freq, dur, { type = 'sine', to, g = .25, at = 0 } = {}) {
  if (!ac) return;
  const t = ac.currentTime + at, o = ac.createOscillator(), v = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .008); v.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(v).connect(sfx); o.start(t); o.stop(t + dur + .05);
}
function noise(dur, { type = 'lowpass', f = 1000, f2, q = 1, g = .4, at = 0, wet = 0 } = {}) {
  if (!ac) return;
  const t = ac.currentTime + at, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), v = ac.createGain();
  s.buffer = noiseBuf; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t);
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(fl).connect(v).connect(sfx);
  if (wet) { const w = ac.createGain(); w.gain.value = wet; v.connect(w).connect(verbIn); }
  s.start(t, Math.random() * .5); s.stop(t + dur + .05);
}

/* ---------- 音效 ---------- */
export const tap = () => { if (!play('click', { g: .55 })) tone(520, .08, { type: 'triangle', to: 760, g: .2 }); };
export const no = () => { if (!play('bad', { g: .5 })) tone(190, .15, { type: 'square', to: 130, g: .1 }); };
export const slip = () => {
  tone(1500, .42, { to: 260, g: .16 });
  if (!play('thud', { g: .95, at: .4 })) noise(.2, { f: 500, g: .8, at: .42 });
  play('soft', { g: .5, at: .48, rate: .85 });
};
export const bark = () => {
  if (!ac) return;
  /* 夾褲 CEO 的真實叫聲，汪兩聲 */
  if (play('ceo', { g: .9, jit: .05 })) { play('ceo', { g: .8, at: .3, jit: .05 }); return; }
  for (const at of [0, .2]) {
    const t = ac.currentTime + at, o = ac.createOscillator(), bp = ac.createBiquadFilter(), v = ac.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(240, t + .13);
    bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 2.2;
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(.5, t + .01); v.gain.exponentialRampToValueAtTime(.001, t + .16);
    o.connect(bp).connect(v).connect(sfx); o.start(t); o.stop(t + .2);
    noise(.09, { type: 'bandpass', f: 1600, q: 1.5, g: .35, at });
  }
};
export const bite = () => { play('cloth', { g: .9 }); if (!play('punchm', { g: .8, at: .03 })) noise(.1, { type: 'bandpass', f: 1800, g: .8 }); tone(900, .25, { type: 'square', to: 500, g: .05, at: .05 }); };
export const rain = () => { noise(2.2, { type: 'highpass', f: 2600, g: .16 }); noise(2.2, { type: 'lowpass', f: 700, g: .1 }); };
export const thunder = () => {
  noise(.18, { type: 'highpass', f: 1800, g: .8, wet: .6 });
  noise(2.6, { f: 900, f2: 60, g: 1, at: .05, wet: .5 });
  tone(55, 1.8, { to: 32, g: .5, at: .05 });
};
export const scare = () => { for (const f of [700, 745, 1040]) tone(f, .6, { type: 'sawtooth', to: f * .5, g: .07 }); };
export const sulk = () => { tone(330, .25, { type: 'triangle', to: 300 }); tone(262, .5, { type: 'triangle', to: 220, at: .22 }); };
export const sticker = () => { noise(.12, { type: 'bandpass', f: 3000, g: .4 }); tone(220, .4, { type: 'sawtooth', to: 110, g: .1 }); };
export const yum = () => { if (!play('pick', { g: .6, rate: 1.15 })) tone(660, .1, { type: 'triangle', g: .12 }); if (ac) marimba(84, ac.currentTime + .08, .18, sfx); };
export const combo = n => { if (!ac) return; const base = 72 + Math.min(n, 8); [0, 4, 7, 12].forEach((s, i) => marimba(base + s, ac.currentTime + i * .055, .22, sfx)); };
export const honk = () => { for (const at of [0, .16]) { tone(440, .12, { type: 'square', g: .07, at }); tone(554, .12, { type: 'square', g: .06, at }); } };
export const geyser = () => { noise(.6, { type: 'bandpass', f: 420, f2: 1900, g: .65 }); play('soft', { g: .6, rate: .7 }); };
export const msgPop = (hi = false) => { if (!play('select', { g: .45, rate: hi ? 1.25 : 1 })) tone(hi ? 880 : 660, .07, { g: .16 }); };
export const stamp = () => { play('place', { g: 1 }); if (!play('ding', { g: .6, at: .06 })) tone(1318, .3, { type: 'triangle', g: .15, at: .06 }); };
export const toss = () => noise(.22, { type: 'bandpass', f: 500, f2: 2600, q: 2, g: .35 });
export const drip = () => tone(1280, .11, { to: 540, g: .18 });
export const zap = () => { for (let i = 0; i < 5; i++) noise(.05, { type: 'highpass', f: 2200, g: .42, at: i * .06 }); tone(110, .45, { type: 'sawtooth', g: .12 }); play('glass', { g: .35, rate: 1.4 }); };
export const cracker = () => {
  for (let i = 0; i < 14; i++) {
    const at = i * .065 + Math.random() * .05;
    noise(.05, { type: 'highpass', f: 1500 + Math.random() * 2500, g: .6, at, wet: .35 });
    tone(140 + Math.random() * 80, .05, { type: 'square', g: .1, at });
  }
};
export const coin = () => { if (!play('coins', { g: .7 })) { tone(1568, .06, { type: 'square', g: .06 }); tone(2093, .14, { type: 'square', g: .06, at: .055 }); } };
export const shutter = () => {
  noise(.7, { type: 'bandpass', f: 900, f2: 300, g: .45 });
  for (let i = 0; i < 8; i++) tone(180 - i * 6, .05, { type: 'square', g: .04, at: i * .08 });
  if (!play('metal', { g: 1, at: .66, wet: .3 })) noise(.12, { f: 200, g: .9, at: .68 });
};
export const plate = () => { play('latch', { g: .7 }); if (!play('plate', { g: 1, at: .12, wet: .25 })) tone(240, .5, { type: 'sawtooth', to: 120, g: .1 }); };
export const flutter = () => { for (let i = 0; i < 4; i++) play('flip', { g: .55, at: i * .07, rate: 1.4 }); for (let i = 0; i < 8; i++) noise(.05, { type: 'bandpass', f: 600 + Math.random() * 500, g: .25, at: i * .05 }); };
export const boing = () => { play('wood', { g: .8 }); tone(260, .16, { type: 'triangle', to: 640, g: .1 }); };
export const flyer = () => { play('flip', { g: .8 }); tone(620, .08, { type: 'square', g: .05, at: .05 }); tone(780, .1, { type: 'square', g: .05, at: .14 }); };
export const hit = () => { if (!play('punch', { g: 1, wet: .15 })) noise(.2, { f: 400, g: .9 }); play('metal', { g: .45, at: .03, rate: 1.3 }); };
export const tin = () => { if (!play('tin', { g: 1, wet: .2 })) noise(.3, { type: 'bandpass', f: 1200, g: .6 }); play('tin', { g: .6, at: .14, rate: .9 }); };
export const gong = () => { if (!play('bell', { g: 1, rate: .55, wet: .6 }) && ac) gongSynth(ac.currentTime, .5, sfx); };
export const dizzy = () => { for (let i = 0; i < 3; i++) tone(2300 + i * 180, .09, { to: 3100, g: .06, at: .15 + i * .14 }); };
export const cry = () => {
  if (!ac) return;
  for (let i = 0; i < 3; i++) {
    const t = ac.currentTime + i * .55, o = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain(), bp = ac.createBiquadFilter(), v = ac.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(620 - i * 40, t); o.frequency.exponentialRampToValueAtTime(380 - i * 30, t + .5);
    lfo.frequency.value = 7; lg.gain.value = 18; lfo.connect(lg).connect(o.frequency);
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 3;
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(.18, t + .04); v.gain.exponentialRampToValueAtTime(.001, t + .5);
    o.connect(bp).connect(v).connect(sfx); o.start(t); lfo.start(t); o.stop(t + .55); lfo.stop(t + .55);
  }
};
export const truckTune = () => {
  if (!ac) return;
  [76, 75, 76, 75, 76, 71, 74, 72, 69].forEach((m, i) => musicBox(m, ac.currentTime + i * .16, .3, sfx));
};
export const finisher = () => { play('bell', { g: .9, rate: .75, wet: .5 }); play('punch', { g: 1 }); tone(160, .5, { type: 'sawtooth', to: 50, g: .22 }); };

/* ---------- 樂器 ---------- */
const hz = m => 440 * 2 ** ((m - 69) / 12);
function env(v, t, a, peak, dec) { v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(peak, t + a); v.gain.exponentialRampToValueAtTime(.0008, t + a + dec); }
function send(v, amt) { const w = ac.createGain(); w.gain.value = amt; v.connect(w).connect(verbIn); }
function marimba(m, t, g = .2, out = mus) {
  const v = ac.createGain(), o1 = ac.createOscillator(), o2 = ac.createOscillator(), v2 = ac.createGain();
  o1.frequency.value = hz(m); o2.frequency.value = hz(m) * 3.98;
  env(v, t, .003, g, .55); env(v2, t, .002, g * .35, .07);
  o1.connect(v); o2.connect(v2).connect(v); v.connect(out); send(v, .25);
  o1.start(t); o2.start(t); o1.stop(t + .7); o2.stop(t + .7);
}
function musicBox(m, t, g, out) {
  const v = ac.createGain(), o = ac.createOscillator(), o2 = ac.createOscillator(), v2 = ac.createGain();
  o.type = 'triangle'; o.frequency.value = hz(m); o2.frequency.value = hz(m) * 2.01;
  env(v, t, .002, g * .35, .6); env(v2, t, .002, g * .15, .25);
  o.connect(v); o2.connect(v2).connect(v); v.connect(out); send(v, .3);
  o.start(t); o2.start(t); o.stop(t + .7); o2.stop(t + .7);
}
/* 撥弦：鋸齒波＋快速收的低通，像月琴 */
function pluck(m, t, g = .1, dec = .35) {
  const o = ac.createOscillator(), lp = ac.createBiquadFilter(), v = ac.createGain();
  o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = (Math.random() - .5) * 8;
  lp.type = 'lowpass'; lp.Q.value = 2; lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(380, t + dec * .7);
  env(v, t, .002, g, dec);
  o.connect(lp).connect(v).connect(mus); send(v, .18);
  o.start(t); o.stop(t + dec + .1);
}
function bass(m, t, dur, g = .32) {
  const o = ac.createOscillator(), s = ac.createOscillator(), lp = ac.createBiquadFilter(), v = ac.createGain();
  o.type = 'triangle'; o.frequency.value = hz(m); s.frequency.value = hz(m) / 2;
  lp.type = 'lowpass'; lp.frequency.value = 700;
  v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .006); v.gain.setTargetAtTime(g * .45, t + .05, .08); v.gain.setTargetAtTime(.0001, t + dur * .9, .03);
  o.connect(lp); s.connect(lp); lp.connect(v).connect(mus);
  o.start(t); s.start(t); o.stop(t + dur + .2); s.stop(t + dur + .2);
}
function lead(m, t, dur, g = .09) {
  const o = ac.createOscillator(), o2 = ac.createOscillator(), lp = ac.createBiquadFilter(), v = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
  o.type = 'square'; o2.type = 'sawtooth'; o.frequency.value = hz(m); o2.frequency.value = hz(m); o2.detune.value = 7;
  lfo.frequency.value = 5.5; lg.gain.value = 6; lfo.connect(lg); lg.connect(o.detune); lg.connect(o2.detune);
  lp.type = 'lowpass'; lp.frequency.value = 2400;
  v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .012); v.gain.setTargetAtTime(g * .7, t + .05, .1); v.gain.setTargetAtTime(.0001, t + dur, .04);
  o.connect(lp); o2.connect(lp); lp.connect(v).connect(mus); send(v, .3);
  for (const x of [o, o2, lfo]) { x.start(t); x.stop(t + dur + .3); }
}
/* 嗩吶：亮、帶鼻音、起音往上滑 */
function suona(m, t, dur, g = .085) {
  const o = ac.createOscillator(), bp = ac.createBiquadFilter(), pk = ac.createBiquadFilter(), v = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(hz(m - 1), t); o.frequency.exponentialRampToValueAtTime(hz(m), t + .06);
  lfo.frequency.value = 6.2; lg.gain.value = 14; lfo.connect(lg).connect(o.detune);
  bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = .8;
  pk.type = 'peaking'; pk.frequency.value = 2800; pk.gain.value = 8;
  v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .02); v.gain.setTargetAtTime(.0001, t + dur, .05);
  o.connect(bp).connect(pk).connect(v).connect(mus); send(v, .35);
  o.start(t); lfo.start(t); o.stop(t + dur + .3); lfo.stop(t + dur + .3);
}
function kick(t, g = .55) {
  const o = ac.createOscillator(), v = ac.createGain();
  o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + .14);
  env(v, t, .002, g, .2); o.connect(v).connect(mus); o.start(t); o.stop(t + .3);
}
function hitNoise(t, { type, f, q = 1, g, dec, wet = 0 }) {
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), v = ac.createGain();
  s.buffer = noiseBuf; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  env(v, t, .001, g, dec); s.connect(fl).connect(v).connect(mus);
  if (wet) send(v, wet);
  s.start(t, Math.random() * .5); s.stop(t + dec + .05);
}
function snare(t, g = .28) {
  hitNoise(t, { type: 'bandpass', f: 1900, q: .8, g, dec: .13, wet: .3 });
  const o = ac.createOscillator(), v = ac.createGain(); o.type = 'triangle'; o.frequency.value = 190;
  env(v, t, .001, g * .6, .07); o.connect(v).connect(mus); o.start(t); o.stop(t + .12);
}
const hat = (t, g = .06, open = false) => hitNoise(t, { type: 'highpass', f: 7500, g, dec: open ? .22 : .035 });
function tom(t, m, g = .3) {
  const o = ac.createOscillator(), v = ac.createGain();
  o.frequency.setValueAtTime(hz(m), t); o.frequency.exponentialRampToValueAtTime(hz(m) * .7, t + .2);
  env(v, t, .002, g, .25); o.connect(v).connect(mus); o.start(t); o.stop(t + .3);
}
/* 鑼鼓 */
function bigDrum(t, g = .5) {
  const o = ac.createOscillator(), v = ac.createGain();
  o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(58, t + .3);
  env(v, t, .003, g, .4); o.connect(v).connect(mus); o.start(t); o.stop(t + .5);
  hitNoise(t, { type: 'lowpass', f: 400, g: g * .4, dec: .08 });
}
function cymbal(t, g = .16, dec = .6) { hitNoise(t, { type: 'highpass', f: 4200, g, dec, wet: .3 }); hitNoise(t, { type: 'bandpass', f: 9000, q: 2, g: g * .6, dec: dec * .7 }); }
function gongSynth(t, g = .35, out = mus) {
  for (const [f, k] of [[180, 1], [183.5, .8], [366, .35], [541, .2]]) {
    const o = ac.createOscillator(), v = ac.createGain();
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .97, t + 2);
    env(v, t, .01, g * k * .5, 2.4); o.connect(v).connect(out); send(v, .5);
    o.start(t); o.stop(t + 2.6);
  }
  hitNoise(t, { type: 'bandpass', f: 1200, g: g * .3, dec: .3 });
}
/* 小鑼：敲下去音高往上飄 */
function smallGong(t, g = .16) {
  const o = ac.createOscillator(), v = ac.createGain();
  o.frequency.setValueAtTime(820, t); o.frequency.exponentialRampToValueAtTime(1120, t + .35);
  env(v, t, .003, g, .45); o.connect(v).connect(mus); send(v, .3);
  o.start(t); o.stop(t + .5);
}

/* ---------- 曲子 ---------- */
const CH = { C: [60, 64, 67], Am: [57, 60, 64], F: [53, 57, 60], G: [55, 59, 62], Em: [52, 55, 59] };
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = s => 12 * (+s.slice(-1) + 1) + NOTE[s[0]];
/* 每小節 8 個八分音符；音名＝起音、- ＝延長、. ＝休止 */
function parse(bars) {
  return bars.map(b => {
    const out = [];
    b.trim().split(/\s+/).forEach((x, i) => {
      if (x === '-') { if (out.length) out[out.length - 1].d++; }
      else if (x !== '.') out.push({ i, m: midi(x), d: 1 });
    });
    return out;
  });
}
const SONGS = {
  /* 夜市主題：輕快、有點賊頭賊腦 */
  main: {
    bpm: 104, swing: .14,
    chords: ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G', 'F', 'C', 'F', 'G', 'Am', 'Em', 'F', 'G'],
    mel: parse([
      'E5 . G5 . A5 G5 E5 .', 'C5 . D5 E5 - . . .', 'A5 . C6 . A5 G5 E5 .', 'G5 - - . D5 E5 G5 .',
      'E5 . G5 . A5 G5 E5 D5', 'C5 . E5 . D5 C5 A4 .', 'C5 D5 E5 G5 A5 - G5 E5', 'D5 - - . C5 - . .',
      'A5 A5 . G5 A5 . C6 .', 'G5 . E5 . G5 - . .', 'A5 A5 . G5 A5 . D6 .', 'C6 - A5 . G5 - . .',
      'E5 . A5 . G5 . E5 .', 'D5 . E5 . G5 - . .', 'A5 G5 E5 D5 C5 D5 E5 G5', 'D5 - . . G4 A4 C5 D5',
    ]),
    play(t, bar, e, pass) {
      const ch = CH[this.chords[bar]], root = ch[0] - 12;
      if (e === 0) bass(root, t, .3); if (e === 3) bass(root, t, .18, .22); if (e === 4) bass(ch[2] - 12, t, .3); if (e === 6) bass(root + 12, t, .2, .2);
      if (e % 2 === 1) for (const m of ch) pluck(m + 12, t, .045, .22);
      if (e === 0 || e === 4) kick(t); if (e === 2 || e === 6) snare(t, .2);
      hat(t, e % 2 ? .05 : .03);
      if (bar % 8 === 7 && e >= 6) snare(t + this.step / 2, .14);
      for (const n of this.mel[bar]) if (n.i === e) {
        marimba(n.m, t, .22);
        if (pass % 2 === 1) pluck(n.m - 12, t, .05, .3);
      }
    },
  },
  /* 最後 40 秒：小調、快、鼓更兇 */
  rush: {
    bpm: 140, swing: 0,
    chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G'],
    mel: parse([
      'A5 . A5 G5 E5 . G5 .', 'A5 . C6 . A5 G5 E5 .', 'G5 . G5 E5 D5 . E5 .', 'D5 E5 G5 . D5 - . .',
      'E6 - D6 C6 A5 . C6 .', 'A5 - G5 E5 G5 . A5 .', 'G5 . E5 D5 C5 . D5 E5', 'D5 - - . E5 . G5 .',
    ]),
    play(t, bar, e) {
      const ch = CH[this.chords[bar]], root = ch[0] - 12;
      bass(e % 2 ? root + 12 : root, t, .14, .26);
      if (e % 2 === 0) kick(t, .5); if (e === 2 || e === 6) snare(t, .26);
      hat(t, .05, e === 7);
      if (e === 1 || e === 5) for (const m of ch) pluck(m + 12, t, .04, .18);
      if (bar === 7 && e >= 4) tom(t, 50 - (e - 4) * 3);
      for (const n of this.mel[bar]) if (n.i === e) { lead(n.m, t, n.d * this.step * .9); marimba(n.m - 12, t, .1); }
    },
  },
  /* 遶境：嗩吶＋鑼鼓陣 */
  parade: {
    bpm: 116, swing: 0,
    chords: ['C', 'C', 'C', 'C', 'C', 'C', 'C', 'C'],
    mel: parse([
      'D5 E5 G5 A5 G5 - E5 D5', 'E5 - D5 C5 D5 - . .', 'G5 A5 C6 A5 G5 E5 G5 -', 'E5 D5 C5 D5 C5 - . .',
      'C6 - A5 C6 D6 - C6 A5', 'G5 A5 G5 E5 D5 - . .', 'E5 G5 A5 C6 A5 G5 E5 D5', 'C5 - D5 E5 C5 - . .',
    ]),
    play(t, bar, e) {
      if (e === 0) { bigDrum(t, .55); cymbal(t, .18, .7); bass(43, t, .5, .2); if (bar % 2 === 0) gongSynth(t, .4); }
      if (e === 2 || e === 6) cymbal(t, .1, .12);
      if (e === 4) smallGong(t);
      if (e === 3 || e === 5 || e === 7) bigDrum(t, .28);
      if (bar % 4 === 3 && e >= 4) bigDrum(t + this.step / 2, .22);
      for (const n of this.mel[bar]) if (n.i === e) suona(n.m, t, n.d * this.step * .92);
    },
  },
};
let cur = null, timer = null, nextT = 0, pos = 0, pass = 0;
function tick() {
  if (!cur) return;
  /* 背景分頁計時器會變慢，落後太多就跳過，不要一次補一堆音 */
  if (nextT < ac.currentTime - .2) nextT = ac.currentTime + .05;
  while (nextT < ac.currentTime + .14) {
    const s = cur, bars = s.chords.length, bar = Math.floor(pos / 8) % bars, e = pos % 8;
    s.play(nextT + (e % 2 ? s.step * s.swing : 0), bar, e, pass);
    pos++; if (pos % (bars * 8) === 0) pass++;
    nextT += s.step;
  }
}
/* music(true)＝夜市主題；music(true, true)＝最後 40 秒；music(true, 'parade')＝遶境 */
export function music(on, which = false) {
  if (!ac) return;
  const name = !on ? null : typeof which === 'string' ? which : which ? 'rush' : 'main';
  if (name && cur === SONGS[name] && timer) return;
  clearInterval(timer); timer = null;
  if (!name) { cur = null; return; }
  cur = SONGS[name]; cur.step = 60 / cur.bpm / 2;
  nextT = ac.currentTime + .08; pos = 0; pass = 0;
  timer = setInterval(tick, 25);
}

/* ---------- 結局音樂 ---------- */
export const win = () => {
  if (!ac) return; const t = ac.currentTime + .05;
  [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => marimba(m, t + i * .09, .24, sfx));
  for (const m of [72, 76, 79]) pluck(m, t + .7, .07, .9);
};
export const winBig = () => { if (!ac) return; gongSynth(ac.currentTime, .5, sfx); win(); setTimeout(cracker, 500); };
/* 失敗：長號「哇哇哇哇～」 */
export const lose = () => {
  if (!ac) return; const t0 = ac.currentTime + .05;
  [67, 66, 65, 64].forEach((m, i) => {
    const t = t0 + i * .42, last = i === 3, dur = last ? 1.1 : .36;
    const o = ac.createOscillator(), lp = ac.createBiquadFilter(), v = ac.createGain();
    o.type = 'sawtooth'; o.frequency.value = hz(m - 12);
    if (last) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5; lg.gain.value = 30; l.connect(lg).connect(o.detune); l.start(t + .2); l.stop(t + dur); }
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(400, t); lp.frequency.linearRampToValueAtTime(1300, t + .12); lp.frequency.linearRampToValueAtTime(500, t + dur);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(.2, t + .04); v.gain.setTargetAtTime(.0001, t + dur - .05, .06);
    o.connect(lp).connect(v).connect(sfx); o.start(t); o.stop(t + dur + .3);
  });
};
