// 燈箱動畫音效：全部用 Web Audio 即時合成（不用下載音檔）
// 每個聲音都由幾層疊起來（觸感的點擊、聲音的身體、低頻的重量），再送進一點房間殘響，聽起來比較飽滿、有空間感

const noiseCache = new WeakMap();
function noiseBuf(ac) {
  let b = noiseCache.get(ac);
  if (!b) {
    const n = ac.sampleRate * 2;
    b = ac.createBuffer(1, n, ac.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(ac, b);
  }
  return b;
}

// 一個小房間的殘響（立體聲、越來越暗的衰減雜訊）
function makeImpulse(ac, sec = 1.4) {
  const n = Math.floor(ac.sampleRate * sec);
  const ir = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      lp += (Math.random() * 2 - 1 - lp) * (0.5 - 0.42 * k); // 越後面越悶，像真的房間
      d[i] = lp * Math.pow(1 - k, 2.6) * (i < ac.sampleRate * 0.012 ? i / (ac.sampleRate * 0.012) : 1);
    }
  }
  return ir;
}

// 總線：乾聲＋殘響 → 壓縮 → 輸出
export function makeBus(ac, dest = ac.destination) {
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.18;
  const master = ac.createGain(); master.gain.value = 0.82;
  comp.connect(master).connect(dest);
  const dry = ac.createGain(); dry.connect(comp);
  const verb = ac.createConvolver(); verb.buffer = makeImpulse(ac);
  const wet = ac.createGain(); wet.gain.value = 0.28;
  verb.connect(wet).connect(comp);
  return { dry, verb, master };
}

function env(ac, g, t, a, peak, d, curve = 'exp') {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  else g.gain.linearRampToValueAtTime(0.0001, t + a + d);
}

// 送到乾聲和殘響（send = 殘響比例）
function out(ac, bus, node, send) {
  node.connect(bus.dry);
  if (send > 0) { const s = ac.createGain(); s.gain.value = send; node.connect(s).connect(bus.verb); }
}

function tone(ac, bus, { type = 'sine', f0, f1 = f0, t, a = 0.004, d, vol, send = 0.3, pan = 0, glide }) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + (glide || a + d));
  env(ac, g, t, a, vol, d);
  let n = o.connect(g);
  if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; n = n.connect(p); }
  out(ac, bus, n, send);
  o.start(t); o.stop(t + a + d + 0.05);
}

function noise(ac, bus, { t, a = 0.002, d, vol, type = 'bandpass', f0, f1 = f0, q = 1, send = 0.3, sweep, pan = 0 }) {
  const src = ac.createBufferSource(); src.buffer = noiseBuf(ac);
  src.playbackRate.value = 1;
  const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + (sweep || a + d));
  const g = ac.createGain();
  env(ac, g, t, a, vol, d);
  let n = src.connect(f).connect(g);
  if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; n = n.connect(p); }
  out(ac, bus, n, send);
  src.start(t, Math.random() * 1.5); src.stop(t + a + d + 0.05);
}

export function playVoice(ac, bus, kind, t = ac.currentTime + 0.005) {
  switch (kind) {
    case 'tick': // 指尖按下觸控面：清脆一點＋按鍵的小重量
      noise(ac, bus, { t, d: 0.012, vol: 0.5, type: 'highpass', f0: 3800, send: 0.15 });
      tone(ac, bus, { f0: 1350, f1: 1150, t, d: 0.06, vol: 0.09, send: 0.25 });
      tone(ac, bus, { f0: 2700, t, d: 0.03, vol: 0.03, send: 0.2 });
      tone(ac, bus, { f0: 190, f1: 120, t, d: 0.05, vol: 0.18, send: 0.05 });
      break;
    case 'on': // 燈亮起：溫暖的和弦慢慢開花，上面帶一點細細的光芒
      for (const [f, v, p] of [[523.25, 0.05, -0.3], [659.25, 0.04, 0.3], [783.99, 0.035, 0], [1046.5, 0.02, 0.15]]) {
        tone(ac, bus, { type: 'triangle', f0: f * 0.996, f1: f, t: t + 0.01, a: 0.09, d: 1.3, vol: v, send: 0.6, pan: p, glide: 0.25 });
      }
      tone(ac, bus, { f0: 2093, t: t + 0.06, a: 0.15, d: 0.9, vol: 0.012, send: 0.8, pan: 0.4 });
      noise(ac, bus, { t, a: 0.08, d: 0.5, vol: 0.05, type: 'bandpass', f0: 900, f1: 3500, q: 0.7, send: 0.5, sweep: 0.4 });
      break;
    case 'whoosh': // 燈飛過去的風聲（左到右）
      noise(ac, bus, { t, a: 0.35, d: 0.75, vol: 0.3, type: 'bandpass', f0: 320, f1: 1500, q: 0.9, send: 0.35, sweep: 0.9, pan: -0.25 });
      noise(ac, bus, { t: t + 0.12, a: 0.3, d: 0.65, vol: 0.15, type: 'bandpass', f0: 700, f1: 2600, q: 1.4, send: 0.4, sweep: 0.8, pan: 0.3 });
      break;
    case 'pull': // 磁鐵被吸過去前的一下「咻」
      noise(ac, bus, { t, a: 0.22, d: 0.08, vol: 0.12, type: 'bandpass', f0: 500, f1: 3200, q: 2.2, send: 0.25, sweep: 0.3 });
      tone(ac, bus, { f0: 180, f1: 420, t, a: 0.22, d: 0.08, vol: 0.05, send: 0.2 });
      break;
    case 'snap': // 磁鐵「啪」：清脆的撞擊＋厚實的低頻＋冰箱鐵皮的一點金屬餘韻
      noise(ac, bus, { t, d: 0.018, vol: 0.7, type: 'highpass', f0: 2600, send: 0.25 });
      noise(ac, bus, { t, d: 0.09, vol: 0.35, type: 'bandpass', f0: 1100, q: 1.6, send: 0.3 });
      tone(ac, bus, { f0: 160, f1: 46, t, a: 0.003, d: 0.32, vol: 0.55, send: 0.08, glide: 0.18 });
      tone(ac, bus, { f0: 92, f1: 58, t, a: 0.003, d: 0.22, vol: 0.25, send: 0.05 });
      for (const [f, v, p] of [[1832, 0.03, -0.2], [2771, 0.022, 0.25], [4127, 0.012, 0], [5340, 0.007, 0.3]]) {
        tone(ac, bus, { f0: f, t: t + 0.004, d: 0.55, vol: v, send: 0.55, pan: p });
      }
      break;
    case 'land': // 放到木頭桌面：木頭的悶響＋輕輕的落地重量
      noise(ac, bus, { t, d: 0.02, vol: 0.4, type: 'bandpass', f0: 2400, q: 1, send: 0.2 });
      noise(ac, bus, { t, d: 0.16, vol: 0.32, type: 'bandpass', f0: 420, q: 7, send: 0.35 });
      tone(ac, bus, { f0: 240, f1: 175, t, d: 0.18, vol: 0.12, send: 0.3 });
      tone(ac, bus, { f0: 110, f1: 70, t, d: 0.2, vol: 0.3, send: 0.08 });
      break;
  }
}

// 長按調光：一個柔和的持續音，音高跟著亮度走（越亮越高）
export function makeHoldTone(ac, bus) {
  const o1 = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
  o1.type = 'triangle'; o2.type = 'sine';
  f.type = 'lowpass'; f.frequency.value = 1400;
  g.gain.value = 0.0001;
  o1.connect(f); o2.connect(f); f.connect(g);
  out(ac, bus, g, 0.5);
  o1.start(); o2.start();
  return {
    set(level, on) {
      const t = ac.currentTime;
      const fr = 220 * Math.pow(2, level * 1.2);
      o1.frequency.setTargetAtTime(fr, t, 0.05);
      o2.frequency.setTargetAtTime(fr * 1.5 * 1.003, t, 0.05);
      g.gain.setTargetAtTime(on ? 0.035 : 0.0001, t, on ? 0.06 : 0.12);
    }
  };
}
