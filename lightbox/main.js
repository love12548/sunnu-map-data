import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

RectAreaLightUniformsLib.init();
gsap.registerPlugin(ScrollTrigger);

// ---------------------------------------------------------------------------
// 模式偵測（一般獨立全頁滾動 vs SHOPLINE 購物頁內嵌卡片 ?embed=1）
// ---------------------------------------------------------------------------
const urlParams = new URLSearchParams(window.location.search);
const IS_EMBED = urlParams.get('embed') === '1' || urlParams.get('mode') === 'embed';
if (IS_EMBED) {
  document.body.classList.add('embed-mode');
}

// ---------------------------------------------------------------------------
// 頁面捲動（直接使用原生瀏覽器捲動驅動 GSAP ScrollTrigger，100% 不卡滑鼠滾輪與觸控）
// ---------------------------------------------------------------------------

const isMobile = () => window.innerWidth <= 820;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// ---------------------------------------------------------------------------
// 真實物理 LED 三段色溫（還原 IMG_6597~6608 真實壓克力透射演色）
// ---------------------------------------------------------------------------
const LIGHT_MODES = {
  cool: {
    idx: 0,
    kelvin: 6000,
    label: '冷白光 · 清透俐落',
    rgb: '216, 236, 255',
    color: new THREE.Color('#ddeeff'),
    emissive: new THREE.Color('#e8f4ff'),
    desc: '6000K 冷白光，5 顆內部 LED 燈珠穿透乳白壓克力，清澈俐落不刺眼。'
  },
  neutral: {
    idx: 1,
    kelvin: 4200,
    label: '自然光 · 溫潤自然',
    rgb: '255, 240, 214',
    color: new THREE.Color('#fff0d6'),
    emissive: new THREE.Color('#fff4e0'),
    desc: '4200K 自然光，還原原木與壓克力最舒服的日常色調，辦公書桌百搭。'
  },
  warm: {
    idx: 2,
    kelvin: 2800,
    label: '暖黃光 · 奶油柔光',
    rgb: '255, 206, 126',
    color: new THREE.Color('#ffc673'),
    emissive: new THREE.Color('#ffd082'),
    desc: '2800K 暖黃光，燈珠在壓克力內暈出溫潤奶油般的深夜柔光，反差感滿分。'
  }
};
const MODE_ORDER = ['cool', 'neutral', 'warm'];

// ---------------------------------------------------------------------------
// 商業棚拍級 WebGL 渲染器（AgX 電影色彩滾降 + 柔和抗鋸齒 + 行動端 60fps 優化）
// ---------------------------------------------------------------------------
const canvas = document.getElementById('webgl');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
const getDpr = () => Math.min(window.devicePixelRatio, isMobile() ? 1.65 : 2.0);
renderer.setPixelRatio(getDpr());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const BG_DAY = new THREE.Color('#f6f1e6');
const BG_TWILIGHT = new THREE.Color('#1c1815');
scene.background = BG_DAY.clone();
scene.fog = new THREE.FogExp2(0xf6f1e6, 0.012);

const camera = new THREE.PerspectiveCamera(27, window.innerWidth / window.innerHeight, 0.08, 70);
camera.position.set(0, 2.1, 11.4);

const rt = new THREE.WebGLRenderTarget(
  window.innerWidth * getDpr(),
  window.innerHeight * getDpr(),
  { type: THREE.HalfFloatType, samples: isMobile() ? 0 : 4 }
);
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.14,
  0.40,
  0.94  // 高門檻確保奶白牆面不溢光，僅發光燈珠呈現柔光暈！
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// ---------------------------------------------------------------------------
// 真實棚拍柔光箱 HDRI 環境（絲綢漸層柔光箱 + 冷調勾邊條燈 + 負補光黑旗）
// ---------------------------------------------------------------------------
function makeSoftboxTexture(innerHex, outerHex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 12, 128, 128, 126);
  grd.addColorStop(0, innerHex);
  grd.addColorStop(0.55, innerHex);
  grd.addColorStop(1, outerHex);
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createPhotorealStudioEnv(gl) {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x4b443b);

  const warmBoxTex = makeSoftboxTexture('#fffaf0', '#706557');
  const coolStripTex = makeSoftboxTexture('#eef6ff', '#454a52');

  const addSoftbox = (w, h, tex, mul, pos, look = [0, 1.6, 0]) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        map: tex,
        color: new THREE.Color(0xffffff).multiplyScalar(mul),
        side: THREE.DoubleSide
      })
    );
    m.position.set(...pos);
    m.lookAt(...look);
    envScene.add(m);
  };

  // 左上方大型自然落地窗光（拉出壓克力倒角與冷灰 ABS 機身立體輪廓）
  addSoftbox(12, 10, warmBoxTex, 1.95, [-10.5, 6.2, 6.8]);
  // 頂部棚拍柔光（清晰照亮頂部圓形指紋觸控感應區）
  addSoftbox(12, 4, warmBoxTex, 1.45, [0, 11.5, 1.8]);
  // 右後方冷調輪廓條燈（勾勒右側機身與壓克力雙層邊緣）
  addSoftbox(4.5, 12, coolStripTex, 1.75, [9.8, 4.4, -6.2]);
  // 右前方溫和補光（讓黑底款邊緣與字樣外框在日光下依然清晰）
  addSoftbox(7, 8, coolStripTex, 0.78, [8.5, 3.0, 7.5]);
  // 下方淺橡木桌面暖色反彈光
  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xbfa485).multiplyScalar(0.85), side: THREE.DoubleSide })
  );
  floorBounce.position.set(0, -4.2, 0);
  floorBounce.lookAt(0, 2, 0);
  envScene.add(floorBounce);

  const pmrem = new THREE.PMREMGenerator(gl);
  const envTex = pmrem.fromScene(envScene, 0.032).texture;
  pmrem.dispose();
  warmBoxTex.dispose();
  coolStripTex.dispose();
  return envTex;
}

scene.environment = createPhotorealStudioEnv(renderer);
scene.environmentIntensity = 0.78;

// 建築實拍多層布光：RectAreaLight 落地窗柔光 + 主日光 + 輪廓光 + 窗影斜射
const hemiLight = new THREE.HemisphereLight(0xfffaf0, 0xbfa88a, 0.75);
scene.add(hemiLight);

// GitHub/Three.js 高階面光源：真實落地窗柔光條，在壓克力與橡木上拉出絲綢漸層高光！
const windowRectLight = new THREE.RectAreaLight(0xfff7ea, 3.6, 5.2, 8.8);
windowRectLight.position.set(-5.6, 4.4, 4.8);
windowRectLight.lookAt(0, 1.5, 0);
scene.add(windowRectLight);

const windowKeyLight = new THREE.DirectionalLight(0xfff9f0, 1.25);
windowKeyLight.position.set(-5.4, 8.8, 6.2);
windowKeyLight.castShadow = true;
windowKeyLight.shadow.mapSize.set(2048, 2048);
windowKeyLight.shadow.camera.near = 1.5;
windowKeyLight.shadow.camera.far = 26;
windowKeyLight.shadow.camera.left = -6.0;
windowKeyLight.shadow.camera.right = 6.0;
windowKeyLight.shadow.camera.top = 6.0;
windowKeyLight.shadow.camera.bottom = -6.0;
windowKeyLight.shadow.bias = -0.00035;
windowKeyLight.shadow.radius = 4.5;
scene.add(windowKeyLight);

const rimLight = new THREE.DirectionalLight(0xdceaff, 0.68);
rimLight.position.set(5.8, 4.6, -5.2);
scene.add(rimLight);

// 建築背景牆柔和斜向窗光洗牆燈
const wallWashSpot = new THREE.SpotLight(0xfff1dc, 22, 20, Math.PI * 0.42, 0.90, 1.2);
wallWashSpot.position.set(-4.6, 6.8, -1.2);
wallWashSpot.target.position.set(0.5, 2.2, -5.2);
scene.add(wallWashSpot);
scene.add(wallWashSpot.target);

// 背面強磁與 USB-C 特寫掃光
const detailKeyLight = new THREE.DirectionalLight(0xfffcf6, 0);
detailKeyLight.position.set(-3.0, 3.8, 5.4);
scene.add(detailKeyLight);

// ---------------------------------------------------------------------------
// 可重現種子雜訊 + 真實 PBR 物理貼圖（Albedo + Roughness + Bump 三圖聯動）
// ---------------------------------------------------------------------------
const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeWalnutDeskPBR() {
  // 高寫實建築級深胡桃實木桌面（含寬板拼接、有機年輪、導管細孔與緞面漆 Roughness 貼圖！）
  const w = 1024;
  const h = 1024;
  const rand = mulberry32(4207);

  const cCol = document.createElement('canvas');
  cCol.width = w; cCol.height = h;
  const ctxC = cCol.getContext('2d');

  const cRough = document.createElement('canvas');
  cRough.width = w; cRough.height = h;
  const ctxR = cRough.getContext('2d');

  const cBump = document.createElement('canvas');
  cBump.width = w; cBump.height = h;
  const ctxB = cBump.getContext('2d');

  // 4 條真實淺白橡木寬板（直接對齊 IMG_6595.heic 溫暖淺橡木桌面！）
  const plankCount = 4;
  const plankH = h / plankCount;
  const plankTones = [
    [206, 172, 132],
    [198, 163, 124],
    [211, 177, 137],
    [202, 167, 128]
  ];

  for (let p = 0; p < plankCount; p++) {
    const yStart = p * plankH;
    const [br, bg, bb] = plankTones[p];
    ctxC.fillStyle = `rgb(${br},${bg},${bb})`;
    ctxC.fillRect(0, yStart, w, plankH);

    // 緞面實木清漆基準粗糙度（~0.38 = 96/255，留給燈箱真實倒影！）
    const baseR = 92 + Math.round((rand() - 0.5) * 16);
    ctxR.fillStyle = `rgb(${baseR},${baseR},${baseR})`;
    ctxR.fillRect(0, yStart, w, plankH);

    ctxB.fillStyle = '#808080';
    ctxB.fillRect(0, yStart, w, plankH);

    // 有機大教堂波浪木紋（Cathedral Grain）
    ctxC.save();
    ctxC.beginPath(); ctxC.rect(0, yStart, w, plankH); ctxC.clip();
    ctxR.save();
    ctxR.beginPath(); ctxR.rect(0, yStart, w, plankH); ctxR.clip();
    ctxB.save();
    ctxB.beginPath(); ctxB.rect(0, yStart, w, plankH); ctxB.clip();

    const knotX = (0.15 + rand() * 0.7) * w;
    const knotY = yStart + (0.25 + rand() * 0.5) * plankH;

    for (let i = 0; i < 140; i++) {
      const y0 = yStart + (i / 140) * plankH;
      const shade = Math.sin(i * 0.24 + p) * 15 + (rand() - 0.5) * 20;
      const r = Math.min(255, Math.max(0, Math.round(br + shade)));
      const g = Math.min(255, Math.max(0, Math.round(bg + shade * 0.72)));
      const b = Math.min(255, Math.max(0, Math.round(bb + shade * 0.48)));
      const lw = 0.8 + rand() * 2.6;
      const freq = 0.0025 + rand() * 0.004;
      const amp = 4 + rand() * 14;
      const ph = rand() * Math.PI * 2;

      const trace = (ctx) => {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 24) {
          const dx = (x - knotX) / 260;
          const dy = (y0 - knotY) / 90;
          const swell = Math.exp(-(dx * dx + dy * dy)) * (y0 < knotY ? -14 : 14);
          const y = y0 + Math.sin(x * freq + ph) * amp + swell;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };

      ctxC.strokeStyle = `rgba(${r},${g},${b},${0.22 + rand() * 0.34})`;
      ctxC.lineWidth = lw;
      trace(ctxC);

      // 深色晚材較霧、淺色早材微光澤
      const rv = Math.min(220, Math.max(55, Math.round(baseR - shade * 1.4)));
      ctxR.strokeStyle = `rgba(${rv},${rv},${rv},0.35)`;
      ctxR.lineWidth = lw * 1.1;
      trace(ctxR);

      const bv = Math.min(220, Math.max(40, Math.round(128 + shade * 1.5)));
      ctxB.strokeStyle = `rgba(${bv},${bv},${bv},0.42)`;
      ctxB.lineWidth = lw;
      trace(ctxB);
    }

    ctxC.restore(); ctxR.restore(); ctxB.restore();

    // 寬板極細微拼接縫
    if (p > 0) {
      ctxC.fillStyle = 'rgba(18, 10, 5, 0.55)';
      ctxC.fillRect(0, yStart - 1, w, 2);
      ctxR.fillStyle = 'rgba(210, 210, 210, 0.85)';
      ctxR.fillRect(0, yStart - 1, w, 2.5);
      ctxB.fillStyle = 'rgba(35, 35, 35, 0.85)';
      ctxB.fillRect(0, yStart - 1, w, 2);
    }
  }

  // 真實胡桃木細長暗色導管毛孔（拉出近景微距實木毛孔粗糙反差！）
  for (let i = 0; i < 4200; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 5 + rand() * 24;
    ctxC.fillStyle = 'rgba(20, 11, 6, 0.34)';
    ctxC.fillRect(x, y, len, 1.0);
    ctxR.fillStyle = 'rgba(205, 205, 205, 0.55)';
    ctxR.fillRect(x, y, len, 1.2);
    ctxB.fillStyle = 'rgba(58, 58, 58, 0.5)';
    ctxB.fillRect(x, y, len, 1.0);
  }

  const wrap = (c, isSRGB) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2.8, 2.4);
    if (isSRGB) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  };
  return { colTex: wrap(cCol, true), roughTex: wrap(cRough, false), bumpTex: wrap(cBump, false) };
}

function makeWalnutDoorPBR() {
  // 直接對應 IMG_6607 左側「深紅胡桃木實木玄關門」豎向木紋（Albedo + Roughness + Bump）
  const w = 512;
  const h = 1024;
  const rand = mulberry32(8812);
  const cCol = document.createElement('canvas'); cCol.width = w; cCol.height = h;
  const cRough = document.createElement('canvas'); cRough.width = w; cRough.height = h;
  const cBump = document.createElement('canvas'); cBump.width = w; cBump.height = h;
  const ctxC = cCol.getContext('2d');
  const ctxR = cRough.getContext('2d');
  const ctxB = cBump.getContext('2d');

  ctxC.fillStyle = '#381f15'; ctxC.fillRect(0, 0, w, h);
  ctxR.fillStyle = '#787878'; ctxR.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#808080'; ctxB.fillRect(0, 0, w, h);

  for (let i = 0; i < 420; i++) {
    const x0 = (i / 420) * w;
    const d = Math.sin(i * 0.16) * 14 + (rand() - 0.5) * 20;
    const r = Math.min(255, Math.max(0, Math.round(62 + d)));
    const g = Math.min(255, Math.max(0, Math.round(34 + d * 0.6)));
    const b = Math.min(255, Math.max(0, Math.round(22 + d * 0.45)));
    const lw = 1 + rand() * 2.4;
    const freq = 0.0035 + rand() * 0.0045;
    const amp = 2 + rand() * 7;
    const ph = rand() * Math.PI * 2;

    const trace = (ctx) => {
      ctx.beginPath();
      for (let y = 0; y <= h; y += 24) {
        const x = x0 + Math.sin(y * freq + ph) * amp;
        if (y === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };
    ctxC.strokeStyle = `rgba(${r},${g},${b},${0.26 + rand() * 0.34})`; ctxC.lineWidth = lw; trace(ctxC);
    const rv = Math.min(210, Math.max(60, Math.round(118 - d * 1.5)));
    ctxR.strokeStyle = `rgba(${rv},${rv},${rv},0.35)`; ctxR.lineWidth = lw; trace(ctxR);
    const bv = Math.min(220, Math.max(40, Math.round(128 + d * 1.6)));
    ctxB.strokeStyle = `rgba(${bv},${bv},${bv},0.42)`; ctxB.lineWidth = lw; trace(ctxB);
  }

  for (let i = 0; i < 1800; i++) {
    const x = rand() * w; const y = rand() * h; const len = 8 + rand() * 24;
    ctxC.fillStyle = 'rgba(18, 9, 5, 0.32)'; ctxC.fillRect(x, y, 1.1, len);
    ctxR.fillStyle = 'rgba(195, 195, 195, 0.45)'; ctxR.fillRect(x, y, 1.2, len);
  }

  const wrap = (c, isSRGB) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    if (isSRGB) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  };
  return { colTex: wrap(cCol, true), roughTex: wrap(cRough, false), bumpTex: wrap(cBump, false) };
}

function makePlasterWallPBR() {
  // 建築溫潤奶白微水泥實牆（融合孫女 #FDFBF3 網站底色，無生硬黑塊！）
  const s = 512;
  const rand = mulberry32(1903);
  const cCol = document.createElement('canvas'); cCol.width = s; cCol.height = s;
  const cRough = document.createElement('canvas'); cRough.width = s; cRough.height = s;
  const ctxC = cCol.getContext('2d');
  const ctxR = cRough.getContext('2d');

  ctxC.fillStyle = '#efe9dc'; ctxC.fillRect(0, 0, s, s);
  ctxR.fillStyle = '#dcdcdc'; ctxR.fillRect(0, 0, s, s);

  for (let i = 0; i < 220; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const rx = 32 + rand() * 100;
    const ry = 20 + rand() * 70;
    const v = 224 + Math.round(rand() * 20);
    const grd = ctxC.createRadialGradient(x, y, 2, x, y, rx);
    grd.addColorStop(0, `rgba(${v},${v - 5},${v - 14},0.18)`);
    grd.addColorStop(1, 'rgba(239,233,220,0)');
    ctxC.fillStyle = grd;
    ctxC.beginPath(); ctxC.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2); ctxC.fill();

    const rv = 190 + Math.round(rand() * 50);
    const grR = ctxR.createRadialGradient(x, y, 2, x, y, rx);
    grR.addColorStop(0, `rgba(${rv},${rv},${rv},0.22)`);
    grR.addColorStop(1, 'rgba(220,220,220,0)');
    ctxR.fillStyle = grR;
    ctxR.beginPath(); ctxR.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctxR.fill();
  }

  const wrap = (c, isSRGB) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3.5, 2.0);
    if (isSRGB) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  };
  return { colTex: wrap(cCol, true), roughTex: wrap(cRough, false) };
}

function makeMicroGrainMaps(scale = 256, amp = 24, baseRough = 148, rx = 4, ry = 10) {
  const rand = mulberry32(scale + amp * 13);
  const cB = document.createElement('canvas'); cB.width = scale; cB.height = scale;
  const cR = document.createElement('canvas'); cR.width = scale; cR.height = scale;
  const ctxB = cB.getContext('2d'); const ctxR = cR.getContext('2d');
  const imgB = ctxB.createImageData(scale, scale);
  const imgR = ctxR.createImageData(scale, scale);
  for (let i = 0; i < imgB.data.length; i += 4) {
    const n = (rand() - 0.5);
    const bv = Math.max(0, Math.min(255, 128 + Math.floor(n * amp)));
    const rv = Math.max(40, Math.min(245, baseRough + Math.floor(n * amp * 1.25)));
    imgB.data[i] = imgB.data[i + 1] = imgB.data[i + 2] = bv; imgB.data[i + 3] = 255;
    imgR.data[i] = imgR.data[i + 1] = imgR.data[i + 2] = rv; imgR.data[i + 3] = 255;
  }
  ctxB.putImageData(imgB, 0, 0); ctxR.putImageData(imgR, 0, 0);
  const wrap = (c) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    return t;
  };
  return { bump: wrap(cB), rough: wrap(cR) };
}

function makeContactAOTexture() {
  // 極柔和實拍級底部接觸遮蔽陰影（平滑橢圓羽化，無任何矩形方邊）
  const s = 256;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 14, s / 2, s / 2, s * 0.46);
  grd.addColorStop(0.0, 'rgba(3, 2, 1, 0.82)');
  grd.addColorStop(0.36, 'rgba(3, 2, 1, 0.46)');
  grd.addColorStop(0.70, 'rgba(3, 2, 1, 0.12)');
  grd.addColorStop(1.0, 'rgba(3, 2, 1, 0.0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  return new THREE.CanvasTexture(c);
}

function makeDeskReflectionTexture() {
  // 極柔和實木桌散射光暈（平滑指數漸層消散進木紋裡，徹底消除方塊／梯形硬邊！）
  const s = 256;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s * 0.34, 4, s / 2, s * 0.5, s * 0.48);
  grd.addColorStop(0.0, 'rgba(255,255,255,0.62)');
  grd.addColorStop(0.24, 'rgba(255,255,255,0.34)');
  grd.addColorStop(0.54, 'rgba(255,255,255,0.10)');
  grd.addColorStop(0.80, 'rgba(255,255,255,0.02)');
  grd.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  return new THREE.CanvasTexture(c);
}

function makeVerticalEdgeSpillTexture() {
  // 磁吸鋼框上的貼牆長條柔光溢光（精準置中，四邊完全衰減至 0 零矩形裁切！）
  const w = 256; const h = 512;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.save();
  g.translate(w / 2, h / 2);
  g.scale(1, 2.0);
  const grd = g.createRadialGradient(0, 0, 8, 0, 0, w * 0.44);
  grd.addColorStop(0.0, 'rgba(255,255,255,0.62)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.20)');
  grd.addColorStop(0.82, 'rgba(255,255,255,0.03)');
  grd.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(-w / 2, -w / 2, w, w);
  g.restore();
  return new THREE.CanvasTexture(c);
}

function makeFingerprintTexture() {
  // 1:1 還原 IMG_6595.heic 頂部清晰印製指紋觸控圖示（線條加粗銳利、高對比！）
  const s = 512;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const g = c.getContext('2d');
  g.translate(s / 2, s / 2);
  g.beginPath(); g.ellipse(0, 0, 210, 232, 0, 0, Math.PI * 2); g.clip();
  g.strokeStyle = '#ffffff'; g.lineCap = 'round'; g.lineWidth = 9.5;
  for (let i = 0; i < 9; i++) {
    const rx = 20 + i * 21.5;
    const ry = 26 + i * 23.8;
    const segs = 2 + (i % 2);
    for (let k = 0; k < segs; k++) {
      const a0 = (k / segs) * Math.PI * 2 + i * 0.62;
      const span = (Math.PI * 2 / segs) * 0.72;
      g.beginPath(); g.ellipse(0, 14, rx, ry, 0, a0, a0 + span); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = maxAniso;
  return t;
}

const deskPBR = makeWalnutDeskPBR();
const doorPBR = makeWalnutDoorPBR();
const plasterPBR = makePlasterWallPBR();
const absGrain = makeMicroGrainMaps(256, 20, 146, 4, 10);
const powderCoat = makeMicroGrainMaps(256, 48, 112, 8, 12);
const contactAOTex = makeContactAOTexture();
const deskReflTex = makeDeskReflectionTexture();
const edgeSpillTex = makeVerticalEdgeSpillTexture();
const fingerprintAlphaTex = makeFingerprintTexture();

// ---------------------------------------------------------------------------
// 載入 1:1 真品貼圖與真實 5 顆內部 LED 燈珠透射光貼圖
// ---------------------------------------------------------------------------
const texLoader = new THREE.TextureLoader();
function loadSRGB(url) {
  const t = texLoader.load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}

const FACE_TEX = {
  white: {
    map: loadSRGB('./assets/front_white.webp?v=13'),
    emissive: loadSRGB('./assets/emissive_white.webp?v=13')
  },
  black: {
    map: loadSRGB('./assets/front_black.webp?v=13'),
    emissive: loadSRGB('./assets/emissive_black.webp?v=13')
  },
  capEmis: loadSRGB('./assets/emissive_cap.webp?v=13')
};

// ---------------------------------------------------------------------------
// 場景 A：商業攝影級建築實木辦公桌 × 微水泥牆與格柵景深（徹底告別黑洞感！）
// ---------------------------------------------------------------------------
const deskEnvGroup = new THREE.Group();

// 1. 厚實淺白橡木實木桌面（還原 IMG_6595 實拍溫潤橡木質感，跟孫女奶白網站零違和！）
const deskMat = new THREE.MeshStandardMaterial({
  map: deskPBR.colTex,
  roughnessMap: deskPBR.roughTex,
  bumpMap: deskPBR.bumpTex,
  bumpScale: 0.012,
  color: 0xe6d6c2,
  roughness: 0.68,
  metalness: 0.02
});
const deskSlab = new THREE.Mesh(new THREE.BoxGeometry(28, 0.34, 12.6), deskMat);
deskSlab.position.set(0, -0.17, -1.2);
deskSlab.receiveShadow = true;
deskEnvGroup.add(deskSlab);

// 桌面與後牆交界極細陰影踢腳線
const deskShadowReveal = new THREE.Mesh(
  new THREE.BoxGeometry(28, 0.10, 0.16),
  new THREE.MeshStandardMaterial({ color: 0xbfb5a6, roughness: 0.90 })
);
deskShadowReveal.position.set(0, 0.03, -5.16);
deskEnvGroup.add(deskShadowReveal);

// 2. 溫潤奶白微水泥實牆（對齊 sunnu.co #FDFBF3，隨點燈幕優雅暗轉暖暮！）
const studioBackWallMat = new THREE.MeshStandardMaterial({
  map: plasterPBR.colTex,
  roughnessMap: plasterPBR.roughTex,
  color: 0xffffff,
  roughness: 0.90,
  metalness: 0.0
});
const studioBackWall = new THREE.Mesh(
  new THREE.PlaneGeometry(36, 16),
  studioBackWallMat
);
studioBackWall.position.set(0, 7.6, -5.25);
studioBackWall.receiveShadow = true;
deskEnvGroup.add(studioBackWall);

// 3. 左右兩側溫潤淺木格柵建築飾板（遠景建築層次）
const slatMat = new THREE.MeshStandardMaterial({
  color: 0xd4c6b2,
  roughness: 0.72,
  metalness: 0.02
});
const slatGeo = new THREE.BoxGeometry(0.16, 13, 0.12);
for (const side of [-1, 1]) {
  for (let i = 0; i < 12; i++) {
    const slat = new THREE.Mesh(slatGeo, slatMat);
    slat.position.set(side * (4.4 + i * 0.38), 6.2, -5.16);
    slat.receiveShadow = true;
    deskEnvGroup.add(slat);
  }
}

scene.add(deskEnvGroup);

// ---------------------------------------------------------------------------
// 場景 B：真實玄關「深胡桃木門板 × 消光黑粉體烤漆立體鋼門框」（1:1 還原 IMG_6607）
// ---------------------------------------------------------------------------
const wallEnvGroup = new THREE.Group();

// 1. 左側深紅胡桃木實木門板
const woodDoorPanel = new THREE.Mesh(
  new THREE.BoxGeometry(8.6, 13, 0.30),
  new THREE.MeshStandardMaterial({
    map: doorPBR.colTex,
    roughnessMap: doorPBR.roughTex,
    bumpMap: doorPBR.bumpTex,
    bumpScale: 0.015,
    color: 0xa67760,
    roughness: 0.64,
    metalness: 0.02
  })
);
woodDoorPanel.position.set(-4.72, 2.4, -0.18);
woodDoorPanel.receiveShadow = true;
wallEnvGroup.add(woodDoorPanel);

// 門縫深暗建築陰影凹槽
const doorGap = new THREE.Mesh(
  new THREE.BoxGeometry(0.10, 13, 0.34),
  new THREE.MeshStandardMaterial({ color: 0x070708, roughness: 0.95 })
);
doorGap.position.set(-0.46, 2.4, -0.12);
wallEnvGroup.add(doorGap);

// 2. 消光黑細顆粒粉體烤漆立體鋼門框（含金屬細粒 Roughness + Bump）
const blackSteelMat = new THREE.MeshPhysicalMaterial({
  color: 0x1b1c1f,
  bumpMap: powderCoat.bump,
  bumpScale: 0.011,
  roughnessMap: powderCoat.rough,
  roughness: 0.56,
  metalness: 0.46,
  clearcoat: 0.18,
  clearcoatRoughness: 0.44
});
const steelFrameMain = new THREE.Mesh(new THREE.BoxGeometry(4.9, 13, 0.24), blackSteelMat);
steelFrameMain.position.set(1.9, 2.4, -0.12);
steelFrameMain.receiveShadow = true;
wallEnvGroup.add(steelFrameMain);

const steelStep1 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 13, 0.38), blackSteelMat);
steelStep1.position.set(4.88, 2.4, -0.03);
steelStep1.receiveShadow = true;
wallEnvGroup.add(steelStep1);

const steelStep2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 13, 0.34), blackSteelMat);
steelStep2.position.set(-0.34, 2.4, -0.04);
steelStep2.receiveShadow = true;
wallEnvGroup.add(steelStep2);

// 最右側建築粉刷微灰白牆（對應 IMG_6607 最右邊）
const plasterWall = new THREE.Mesh(
  new THREE.BoxGeometry(4.2, 13, 0.24),
  new THREE.MeshStandardMaterial({
    map: plasterPBR.colTex,
    color: 0x7e7c78,
    roughness: 0.90,
    metalness: 0.0
  })
);
plasterWall.position.set(7.45, 2.4, -0.12);
plasterWall.receiveShadow = true;
wallEnvGroup.add(plasterWall);

// 磁吸瞬間光環（兩顆燈箱吸附到門框時的精準金屬接觸波紋）
function makeSnapRing() {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.50, 48),
    new THREE.MeshBasicMaterial({
      color: 0xffe4b8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  m.position.z = 0.015;
  wallEnvGroup.add(m);
  return m;
}
const snapRingW = makeSnapRing();
const snapRingB = makeSnapRing();

wallEnvGroup.position.set(0, 0, -6.5);
wallEnvGroup.visible = false;
scene.add(wallEnvGroup);

// ---------------------------------------------------------------------------
// 1:1 實品級 3D 燈箱（霧面 ABS 塑膠 + 半透乳白壓克力 + 5 LED 燈珠透射 + 背面強磁 + 底部 USB-C）
// ---------------------------------------------------------------------------
const W = 0.96;
const H = 3.24;
const CAP_D = 0.22;
const BODY_D = 0.64;

function roundedShape(w, h, r) {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

const bodyGeo = new RoundedBoxGeometry(W - 0.012, H - 0.012, BODY_D, 5, 0.052);
const capGeo = new RoundedBoxGeometry(W, H, CAP_D, 5, 0.052);
const seamGeo = new RoundedBoxGeometry(W - 0.022, H - 0.022, 0.016, 3, 0.048);
const frontFaceGeo = new THREE.PlaneGeometry(W - 0.042, H - 0.042);

// 背面整片深黑強磁貼（IMG_6605 同款）
const magnetPadGeo = new THREE.ExtrudeGeometry(roundedShape(W * 0.64, H * 0.81, 0.055), {
  depth: 0.014,
  bevelEnabled: true,
  bevelThickness: 0.004,
  bevelSize: 0.004,
  bevelSegments: 3
});
const magnetRecessGeo = new THREE.ShapeGeometry(roundedShape(W * 0.675, H * 0.832, 0.065));

// 底部貼近前蓋處 USB-C 充電孔（IMG_6596 同款）
const usbcOuterGeo = new THREE.ShapeGeometry(roundedShape(0.24, 0.088, 0.042));
const usbcSlotGeo = new THREE.ShapeGeometry(roundedShape(0.20, 0.064, 0.03));

function createLightbox(variant) {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  pivot.position.y = H / 2;
  root.add(pivot);

  // 1. 霧面冷灰藍 ABS 塑膠機身（對齊 IMG_6595 柔和冷藍灰霧面質感，讓頂部指紋清晰突顯！）
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x8a97a8,
    bumpMap: absGrain.bump,
    bumpScale: 0.0036,
    roughnessMap: absGrain.rough,
    roughness: 0.54,
    metalness: 0.0,
    clearcoat: 0.14,
    clearcoatRoughness: 0.42
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.position.z = -CAP_D / 2;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  pivot.add(bodyMesh);

  // 壓克力前蓋與冷灰機身交界微細物理接縫線
  const seamMesh = new THREE.Mesh(
    seamGeo,
    new THREE.MeshStandardMaterial({ color: 0x353b44, roughness: 0.86, metalness: 0.0 })
  );
  seamMesh.position.z = BODY_D / 2 - CAP_D / 2;
  pivot.add(seamMesh);

  // 2. 前方厚實乳白半透壓克力前蓋（高光圓角清漆 + 5 燈珠側邊透光）
  const capMat = new THREE.MeshPhysicalMaterial({
    color: 0xeae8e2,
    roughness: 0.24,
    metalness: 0.0,
    clearcoat: 0.48,
    clearcoatRoughness: 0.16,
    emissiveMap: FACE_TEX.capEmis,
    emissive: new THREE.Color(0xffd082),
    emissiveIntensity: 0
  });
  const capMesh = new THREE.Mesh(capGeo, capMat);
  capMesh.position.z = BODY_D / 2;
  capMesh.castShadow = true;
  capMesh.receiveShadow = true;
  pivot.add(capMesh);

  // 3. 正面 1:1 真品字樣 + 內部 5 顆 LED 燈珠物理透射發光層
  const frontMat = new THREE.MeshStandardMaterial({
    map: FACE_TEX[variant].map,
    emissiveMap: FACE_TEX[variant].emissive,
    emissive: new THREE.Color(0xffba66),
    emissiveIntensity: 0,
    roughness: variant === 'white' ? 0.48 : 0.52,
    metalness: 0.0
  });
  const frontMesh = new THREE.Mesh(frontFaceGeo, frontMat);
  frontMesh.position.z = BODY_D / 2 + CAP_D / 2 + 0.002;
  pivot.add(frontMesh);

  // 4. 頂部圓形指紋觸控感應區（1:1 還原 IMG_6595.heic 清晰高對比指紋與按壓發光反饋！）
  const topBtn = new THREE.Group();
  const topY = H / 2 - 0.004;
  topBtn.position.set(0, topY, -CAP_D / 2);
  pivot.add(topBtn);

  // 感應區按壓微亮底光暈（平時透明，手指按下時瞬間點亮清楚提示按壓中！）
  const fpGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffd082,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const fpGlowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.26, 48), fpGlowMat);
  fpGlowDisc.rotation.x = -Math.PI / 2;
  fpGlowDisc.position.y = 0.001;
  topBtn.add(fpGlowDisc);

  // 高對比深灰指紋線條（與 IMG_6595 實品完全一致！）
  const fpMat = new THREE.MeshStandardMaterial({
    color: 0x343d4a,
    alphaMap: fingerprintAlphaTex,
    transparent: true,
    depthWrite: false,
    emissive: new THREE.Color(0xc8deff),
    emissiveMap: fingerprintAlphaTex,
    emissiveIntensity: 0.04,
    roughness: 0.45
  });
  const fpDisc = new THREE.Mesh(new THREE.CircleGeometry(0.228, 48), fpMat);
  fpDisc.rotation.x = -Math.PI / 2;
  fpDisc.position.y = 0.0025;
  topBtn.add(fpDisc);

  const fpRingMat = new THREE.MeshBasicMaterial({
    color: 0xd6e8ff,
    transparent: true,
    opacity: 0.25
  });
  const fpRing = new THREE.Mesh(new THREE.RingGeometry(0.232, 0.246, 64), fpRingMat);
  fpRing.rotation.x = -Math.PI / 2;
  fpRing.position.y = 0.0035;
  topBtn.add(fpRing);

  const pulseRings = [0, 1].map(() => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.235, 0.262, 64),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false
      })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.006;
    topBtn.add(m);
    return m;
  });

  // 5. 背面整片深黑強磁背貼（100% 還原 IMG_6605：柔光微霧黑軟磁貼）
  const backZ = -(BODY_D / 2 + CAP_D / 2);
  const backRecess = new THREE.Mesh(
    magnetRecessGeo,
    new THREE.MeshStandardMaterial({ color: 0x565f6b, roughness: 0.72, metalness: 0.0 })
  );
  backRecess.rotation.y = Math.PI;
  backRecess.position.set(0, 0, backZ - 0.001);
  pivot.add(backRecess);

  const magnetPadMat = new THREE.MeshPhysicalMaterial({
    color: 0x101115,
    bumpMap: absGrain.bump,
    bumpScale: 0.0022,
    roughnessMap: absGrain.rough,
    roughness: 0.34,
    metalness: 0.04,
    clearcoat: 0.42,
    clearcoatRoughness: 0.24
  });
  const magnetPad = new THREE.Mesh(magnetPadGeo, magnetPadMat);
  magnetPad.rotation.y = Math.PI;
  magnetPad.position.set(0, 0, backZ + 0.003);
  pivot.add(magnetPad);

  // 6. 底部 USB-C 充電孔（100% 還原 IMG_6596：位於底部緊鄰乳白壓克力前蓋處）
  const usbcGroup = new THREE.Group();
  usbcGroup.position.set(0, -(H - 0.012) / 2 - 0.0015, 0.145);
  pivot.add(usbcGroup);

  const usbcBezel = new THREE.Mesh(
    usbcOuterGeo,
    new THREE.MeshStandardMaterial({ color: 0x8a939e, roughness: 0.26, metalness: 0.82 })
  );
  usbcBezel.rotation.x = Math.PI / 2;
  usbcGroup.add(usbcBezel);

  const usbcHole = new THREE.Mesh(usbcSlotGeo, new THREE.MeshBasicMaterial({ color: 0x050607 }));
  usbcHole.rotation.x = Math.PI / 2;
  usbcHole.position.y = -0.0012;
  usbcGroup.add(usbcHole);

  const usbcTongue = new THREE.Mesh(
    new THREE.PlaneGeometry(0.135, 0.018),
    new THREE.MeshStandardMaterial({ color: 0xc2cbd6, metalness: 0.88, roughness: 0.22 })
  );
  usbcTongue.rotation.x = Math.PI / 2;
  usbcTongue.position.y = -0.0022;
  usbcGroup.add(usbcTongue);

  // 7. 燈箱自身真實物理點光源（z=0.36 < frontMesh z=0.432，零正面回射白斑！）
  const lampLight = new THREE.PointLight(0xffc673, 0, 12.5, 1.75);
  lampLight.position.set(0, 1.55, 0.36);
  root.add(lampLight);

  // 8. 實拍級底部接觸環境遮蔽陰影（緊貼燈箱底面，徹底消除懸浮塑膠感！）
  const deskAOMat = new THREE.MeshBasicMaterial({
    map: contactAOTex,
    transparent: true,
    opacity: 0.90,
    depthWrite: false
  });
  const deskAO = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.56, (BODY_D + CAP_D) * 1.62), deskAOMat);
  deskAO.rotation.x = -Math.PI / 2;
  deskAO.position.set(0, 0.004, 0.02);
  root.add(deskAO);

  // 9. 實木桌柔和散射溢光（自然融入木紋，絕無硬方塊邊緣）
  const deskReflMat = new THREE.MeshBasicMaterial({
    map: deskReflTex,
    color: 0xffb866,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const deskRefl = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.4), deskReflMat);
  deskRefl.rotation.x = -Math.PI / 2;
  deskRefl.position.set(0, 0.006, 1.08);
  root.add(deskRefl);

  // 10. 磁吸鋼框專用「貼牆緊密接觸陰影 + 細長邊緣溢光」（跟隨每顆燈箱各自色溫！）
  const wallAOMat = new THREE.MeshBasicMaterial({
    map: contactAOTex,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const wallAO = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.48, H * 1.14), wallAOMat);
  wallAO.position.set(0, H / 2, backZ - 0.008);
  root.add(wallAO);

  const wallSpillMat = new THREE.MeshBasicMaterial({
    map: edgeSpillTex,
    color: 0xffb866,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const wallSpill = new THREE.Mesh(new THREE.PlaneGeometry(W * 2.45, H * 1.32), wallSpillMat);
  wallSpill.position.set(0, H / 2, backZ - 0.004);
  root.add(wallSpill);

  // 11. 精準手部接觸錨點與寬度比例錨點
  const touchAnchor = new THREE.Object3D();
  touchAnchor.position.set(0, topY + 0.012, -CAP_D / 2);
  pivot.add(touchAnchor);

  const leftEdge = new THREE.Object3D();
  leftEdge.position.set(-W / 2, 0, BODY_D / 2 + CAP_D / 2);
  pivot.add(leftEdge);

  const rightEdge = new THREE.Object3D();
  rightEdge.position.set(W / 2, 0, BODY_D / 2 + CAP_D / 2);
  pivot.add(rightEdge);

  scene.add(root);

  return {
    variant,
    root,
    pivot,
    capMat,
    frontMat,
    fpMat,
    fpGlowMat,
    fpRingMat,
    pulseRings,
    lampLight,
    deskAO,
    deskAOMat,
    deskRefl,
    deskReflMat,
    wallAO,
    wallAOMat,
    wallSpill,
    wallSpillMat,
    touchAnchor,
    leftEdge,
    rightEdge
  };
}

const whiteLamp = createLightbox('white');
const blackLamp = createLightbox('black');

// ---------------------------------------------------------------------------
// 全域動畫與互動狀態
// ---------------------------------------------------------------------------
const S = {
  camAz: 0.0,
  camY: 2.1,
  camR: 11.4,
  lookX: 0,
  lookY: 1.98,

  // 開場點燈儀式倍率（1.5 秒內從剪影華麗點亮）
  introMulW: 0,
  introMulB: 0,
  introCamZ: 1.4,

  wX: -1.08,
  wY: 0,
  wZ: 0,
  wRotY: 0.22,
  wRotX: 0,
  wScale: 1,

  bX: 1.08,
  bY: 0,
  bZ: 0,
  bRotY: -0.22,
  bRotX: 0,
  bScale: 1,

  tempW: 2.0,
  tempB: 0.0,
  brightW: 0.96,
  brightB: 0.96,
  pulse: 0,

  wallBlend: 0,
  roomMood: 0, // 0 = 孫女奶白日光建築攝影棚, 1 = 沉靜暖暮點燈/調光展示
  snapPulse: 0,
  detailLight: 0,

  activeLamp: 'black',
  handOpacity: 0,
  handDx: 150,
  handDy: -75,
  handRot: -9,
  pressY: 0,

  // 滑鼠微幅電影視差（僅桌機非拖曳狀態）
  mouseAz: 0,
  mouseY: 0,
  targetMouseAz: 0,
  targetMouseY: 0,

  playground: false,
  pgPower: true,
  pgModeIdx: 2,
  pgBright: 0.96,
  pgVariant: 'both',
  pgScene: 'desk',
  dragRotY: 0,
  dragRotX: 0,
  targetDragY: 0,
  targetDragX: 0
};

// ---------------------------------------------------------------------------
// UI 節點參照
// ---------------------------------------------------------------------------
const touchRippleEl = document.getElementById('touchRipple');
const touchBadgeEl = document.getElementById('touchBadge');
const handLayerEl = document.getElementById('handLayer');
const handImgEl = document.getElementById('handImg');
const scrollCueEl = document.getElementById('scrollCue');
const controlDockEl = document.getElementById('controlDock');
const kelvinNumEl = document.getElementById('kelvinNum');
const kelvinLabelEl = document.getElementById('kelvinLabel');
const colorDescEl = document.getElementById('colorDesc');
const colorPillEls = document.querySelectorAll('.c-pill');
const dimPctEl = document.getElementById('dimPct');
const dimBarFillEl = document.getElementById('dimBarFill');
const hudIdxEl = document.getElementById('hudIdx');
const hudNameEl = document.getElementById('hudName');
const progressFillEl = document.getElementById('progressFill');
const brightnessSliderEl = document.getElementById('brightnessSlider');
const dockBrightValEl = document.getElementById('dockBrightVal');
const btnAutoReel = document.getElementById('btnAutoReel');
const autoReelText = document.getElementById('autoReelText');
const embedPlayBtn = document.getElementById('embedPlayBtn');
const embedPlayLabel = document.getElementById('embedPlayLabel');
const embedTabEls = document.querySelectorAll('.embed-tab');

// 精準校準後的指腹接觸原點（讓食指指尖不超出燈箱左側，穩穩按在頂部感應圓正中央！）
const TIP_X = 0.036;
const TIP_Y = 0.542;

let lastRipple = 0;
function triggerRipple() {
  const now = performance.now();
  if (now - lastRipple < 320) return;
  lastRipple = now;
  touchRippleEl.style.opacity = '1';
  touchRippleEl.classList.remove('pulsing');
  void touchRippleEl.offsetWidth;
  touchRippleEl.classList.add('pulsing');
}

const tmpColorW = new THREE.Color();
const tmpEmisW = new THREE.Color();
const tmpColorB = new THREE.Color();
const tmpEmisB = new THREE.Color();

function sampleTempColor(tVal, outCol, outEmis) {
  const c0 = LIGHT_MODES.cool;
  const c1 = LIGHT_MODES.neutral;
  const c2 = LIGHT_MODES.warm;
  if (tVal <= 1) {
    const f = clamp01(tVal);
    outCol.copy(c0.color).lerp(c1.color, f);
    outEmis.copy(c0.emissive).lerp(c1.emissive, f);
  } else {
    const f = clamp01(tVal - 1);
    outCol.copy(c1.color).lerp(c2.color, f);
    outEmis.copy(c1.emissive).lerp(c2.emissive, f);
  }
}

function applyLampLight(lamp, g, col, emis, t, isFocused) {
  const isWhite = lamp.variant === 'white';

  // 真實物理 5 顆 LED 燈珠透射倍率（100% 對齊 IMG_6608 & IMG_6607）
  lamp.frontMat.emissive.copy(emis);
  lamp.frontMat.emissiveIntensity = g * (isWhite ? 1.98 : 2.58);

  // 厚乳白半透壓克力側面溫潤透光（清漆亮邊＋內部 LED 漫射）
  lamp.capMat.emissive.copy(emis);
  lamp.capMat.emissiveIntensity = g * (isWhite ? 0.68 : 0.58);

  // 燈箱自身點光源照亮實木桌毛孔與烤漆鋼框
  lamp.lampLight.color.copy(col);
  lamp.lampLight.intensity = g * (isWhite ? 10.2 : 8.4);

  // 實木桌接觸陰影（抬離桌面或轉場門框時自然淡出）
  const onDesk = Math.max(0, 1 - S.wallBlend * 1.4) * Math.max(0, 1 - lamp.root.position.y * 2.4);
  lamp.deskAOMat.opacity = onDesk * 0.90;
  lamp.deskAO.visible = lamp.deskAOMat.opacity > 0.01;

  // 實木桌柔和溢光（融入木紋，不搶眼、無硬邊）
  lamp.deskReflMat.color.copy(col);
  lamp.deskReflMat.opacity = g * onDesk * (isWhite ? 0.24 : 0.17);
  lamp.deskRefl.visible = lamp.deskReflMat.opacity > 0.008;
  lamp.deskRefl.rotation.z = -lamp.pivot.rotation.y;

  // 磁吸鋼框專用緊密接觸陰影 & 細長邊緣溢光（靠牆貼合才亮起！）
  const onWall = S.wallBlend * Math.max(0, 1 - Math.abs(lamp.root.position.z) * 1.4);
  lamp.wallAOMat.opacity = onWall * 0.86;
  lamp.wallAO.visible = lamp.wallAOMat.opacity > 0.01;
  lamp.wallSpillMat.color.copy(col);
  lamp.wallSpillMat.opacity = g * onWall * (isWhite ? 0.30 : 0.24);
  lamp.wallSpill.visible = lamp.wallSpillMat.opacity > 0.01;

  // 頂部指紋狀態與按壓高亮反饋（平時清晰顯示灰黑指紋，手指按下時泛起明顯光暈波紋！）
  const isPressed = isFocused && (S.pulse > 0.15 || S.pressY < -0.008);
  const pressAmt = isFocused ? Math.max(S.pulse, clamp01(-S.pressY * 40)) : 0;
  const standby = 0.18 + 0.14 * Math.sin(t * 2.4);
  lamp.fpRingMat.color.copy(col).lerp(new THREE.Color('#d8eaff'), 1 - clamp01(g * 1.4));
  lamp.fpRingMat.opacity = lerp(standby, 0.92, clamp01(pressAmt * 1.2 + g * 0.25));
  lamp.fpMat.emissive.copy(col);
  lamp.fpMat.emissiveIntensity = pressAmt * 1.35 + g * 0.12;
  lamp.fpGlowMat.color.copy(col);
  lamp.fpGlowMat.opacity = pressAmt * 0.58;

  lamp.pulseRings.forEach((ring, i) => {
    const ph = (t * 1.05 + i * 0.5) % 1;
    ring.scale.setScalar(1 + ph * 2.25);
    ring.material.color.copy(col);
    ring.material.opacity = (isPressed ? pressAmt : 0) * (1 - ph) * 0.95;
  });
}

// ---------------------------------------------------------------------------
// 暗室手部 1:1 真實比例與頂部指紋正中央鎖定（徹底修正手指超出邊緣與頂部裁切！）
// ---------------------------------------------------------------------------
const vTouch = new THREE.Vector3();
const vL = new THREE.Vector3();
const vR = new THREE.Vector3();

function updateHandOverlay() {
  const target = S.activeLamp === 'white' ? whiteLamp : blackLamp;
  target.root.updateWorldMatrix(true, true);
  target.touchAnchor.getWorldPosition(vTouch);
  vTouch.project(camera);

  const tx = (vTouch.x * 0.5 + 0.5) * window.innerWidth;
  const ty = (-vTouch.y * 0.5 + 0.5) * window.innerHeight;
  touchRippleEl.style.left = `${tx}px`;
  touchRippleEl.style.top = `${ty}px`;

  // 清楚的按壓動作即時浮動微標籤（顯示「輕點感應」／「長按調光中」）
  if (touchBadgeEl) {
    const pressing = S.handOpacity > 0.5 && (S.pulse > 0.35 || S.pressY < -0.012);
    touchBadgeEl.classList.toggle('show', pressing);
    if (pressing) {
      touchBadgeEl.textContent = S.touchBadgeText || '輕點指紋';
    }
  }

  if (S.handOpacity <= 0.01) {
    handLayerEl.style.opacity = '0';
    return;
  }

  target.leftEdge.getWorldPosition(vL);
  target.rightEdge.getWorldPosition(vR);
  vL.project(camera);
  vR.project(camera);
  const boxPxW = Math.max(54, Math.abs(vR.x - vL.x) * 0.5 * window.innerWidth);

  // 真實 1:1 人手對 3.8cm 燈箱比例（縮小至 2.95 倍，指腹穩穩覆蓋指紋感應圓、絕不凸出左側！）
  const handW = Math.min(window.innerWidth * 0.50, Math.max(195, boxPxW * 2.95));
  handImgEl.style.width = `${handW.toFixed(1)}px`;

  const handH = handW * (442 / 1080);
  // 精準向右內收 11% 燈箱寬度，確保俯視角下指腹正中央壓在指紋圓心、指尖絕不超出左邊緣！
  const inwardShift = boxPxW * 0.11;
  const finalX = tx - handW * TIP_X + inwardShift + S.handDx;
  const finalY = ty - handH * TIP_Y + S.handDy;

  handLayerEl.style.opacity = S.handOpacity.toFixed(3);
  handLayerEl.style.transform = `translate3d(${finalX.toFixed(1)}px, ${finalY.toFixed(1)}px, 0) rotate(${S.handRot.toFixed(2)}deg)`;
}

// ---------------------------------------------------------------------------
// 7 幕電影級單一連續主時間軸（0..100），同時驅動「獨立全頁滾動」與「SHOPLINE 內嵌播放」
// ---------------------------------------------------------------------------
const CHAPTERS = [
  [0,  '00', '序幕', 0],
  [9,  '01', '點按開燈', 1],
  [23, '02', '三段光色', 2],
  [41, '03', '長按調光', 3],
  [56, '04', '實木辦公桌', 0],
  [67, '05', '背面強磁', 4],
  [76, '05', 'USB-C 充電', 5],
  [84, '06', '強磁瞬貼', 6],
  [95, '07', '親手試玩', 7]
];

// SHOPLINE 內嵌分頁對應之時間軸秒數（0..100）
const EMBED_TARGETS = [
  { t: 0,    label: '雙款' },
  { t: 15.6, label: '點按開燈' },
  { t: 29.8, label: '三段色溫' },
  { t: 46.8, label: '長按調光' },
  { t: 71.0, label: '背面強磁' },
  { t: 79.8, label: 'USB-C' },
  { t: 89.2, label: '磁吸瞬貼' },
  { t: 98.5, label: '親手試玩' }
];

let masterTL = null;
let embedPlaying = false; // 預設絕不自動播放，完全由使用者滾輪／頁籤控制進度！
let embedPlayhead = 0;
let embedTarget = 0;

function syncChapterHUD(pct) {
  if (scrollCueEl) scrollCueEl.style.opacity = String(Math.max(0, 1 - (pct / 100) * 14));
  if (progressFillEl) progressFillEl.style.width = `${pct.toFixed(2)}%`;

  let cur = CHAPTERS[0];
  for (const ch of CHAPTERS) {
    if (pct >= ch[0]) cur = ch;
  }
  hudIdxEl.textContent = cur[1];
  hudNameEl.textContent = cur[2];

  if (IS_EMBED) {
    const activeTab = cur[3];
    embedTabEls.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.embedCh) === activeTab);
    });
  }

  const inPlay = pct >= 95.5;
  if (inPlay !== S.playground) {
    S.playground = inPlay;
    document.body.classList.toggle('playground-active', inPlay);
    controlDockEl.classList.toggle('visible', inPlay);
    if (inPlay) {
      applyPlaygroundScene(true);
    } else {
      S.targetDragY = 0;
      S.targetDragX = 0;
    }
  }
}

function buildMasterTimeline() {
  if (masterTL) {
    if (masterTL.scrollTrigger) masterTL.scrollTrigger.kill();
    masterTL.kill();
  }

  const mob = isMobile();
  const E = 'power2.inOut';
  const focusX = mob ? 0 : 0.72;
  const baseR = mob ? 12.6 : 9.8;

  gsap.set('.panel, .readout-right', { autoAlpha: 0, y: 0 });
  gsap.set('#p-hero', { autoAlpha: 1, y: 0 });

  Object.assign(S, {
    camAz: 0,
    camY: mob ? 1.85 : 2.15,
    camR: mob ? 13.8 : 11.4,
    lookX: 0,
    lookY: mob ? 2.08 : 1.98,
    wX: mob ? -0.84 : -1.08,
    wY: 0,
    wZ: 0,
    wRotY: 0.22,
    wRotX: 0,
    wScale: 1,
    bX: mob ? 0.84 : 1.08,
    bY: 0,
    bZ: 0,
    bRotY: -0.22,
    bRotX: 0,
    bScale: 1,
    tempW: 2.0,
    tempB: 0.0,
    brightW: 0.96,
    brightB: 0.96,
    pulse: 0,
    wallBlend: 0,
    roomMood: 0,
    snapPulse: 0,
    detailLight: 0,
    activeLamp: 'black',
    handOpacity: 0,
    handDx: 150,
    handDy: -75,
    handRot: -9,
    pressY: 0
  });

  const tlConfig = { defaults: { ease: 'none' } };
  if (IS_EMBED) {
    tlConfig.paused = true;
  } else {
    tlConfig.scrollTrigger = {
      trigger: '#scroll-track',
      start: 'top top',
      end: 'bottom bottom',
      scrub: 0.85,
      onUpdate: (self) => syncChapterHUD(self.progress * 100)
    };
  }

  const tl = gsap.timeline(tlConfig);

  const show = (sel, at, dur = 2.1) =>
    tl.fromTo(sel, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: dur, ease: 'power2.out' }, at);
  const hide = (sel, at, dur = 1.9) =>
    tl.to(sel, { autoAlpha: 0, y: -22, duration: dur, ease: 'power2.in' }, at);

  // ── 00. Hero 收斂 ──
  tl.to('#p-hero', { autoAlpha: 0, y: -34, duration: 3.4, ease: 'power2.in' }, 3.2);
  tl.to(S, { camAz: 0.22, camR: baseR * 0.98, duration: 7.4, ease: E }, 0);

  // ── 01. 點按開燈（室內柔和暗轉為高級暖暮色，襯托手指輕點與 LED 瞬間亮起！） ──
  tl.to(S, {
    wX: -5.4, wScale: 0.001,
    bX: focusX, bY: 0, bZ: 0, bRotY: -0.22, bScale: 1,
    brightW: 0, brightB: 0.0,
    roomMood: 0.95,
    camAz: 0.22, camY: mob ? 4.85 : 4.75, camR: mob ? 12.6 : 10.1, lookX: focusX * 0.42, lookY: mob ? 1.38 : 1.88,
    duration: 4.0, ease: E
  }, 8.4);

  show('#p-tap', 10.4, 2.2);

  tl.call(() => { S.touchBadgeText = '輕點開燈'; }, null, 13.8)
    .to(S, { handOpacity: 1, handDx: 34, handDy: -46, handRot: -11, duration: 2.3, ease: 'power2.out' }, 12.1)
    .to(S, {
      handDx: 0, handDy: 2, handRot: -3.5, pressY: -0.042, pulse: 1,
      brightB: 1.0, tempB: 2.0,
      duration: 1.4, ease: 'power3.inOut',
      onStart: () => triggerRipple()
    }, 14.7)
    .to(S, {
      pressY: 0, pulse: 0, handDx: 58, handDy: -52, handRot: -12,
      camAz: -0.12, camY: mob ? 4.65 : 4.55, camR: mob ? 13.0 : 10.4, lookX: focusX * 0.32, lookY: mob ? 1.32 : 1.84,
      bRotY: -0.14,
      duration: 2.6, ease: E
    }, 16.5)
    .to(S, { handOpacity: 0, handDx: 150, handDy: -75, duration: 1.6 }, 19.2);

  hide('#p-tap', 20.8, 1.9);

  // ── 02. 點按切換三段光色（3/4 俯角清楚見頂部指紋＋整支燈箱 5 燈珠色溫同步切換！） ──
  show('#p-colors', 23.0, 2.2);
  show('#r-kelvin', 23.0, 2.2);

  tl.call(() => { S.touchBadgeText = '輕點 · 冷白 6000K'; }, null, 23.0)
    .to(S, {
      camAz: -0.16, camY: mob ? 4.8 : 4.65, camR: mob ? 14.4 : 10.4, lookX: 0, lookY: mob ? 1.02 : 1.84,
      bX: 0, bRotY: 0.14, brightB: 1.0, tempB: 0.0,
      handOpacity: 1, handDx: 0, handDy: 2, handRot: -3.5, pressY: -0.038, pulse: 1,
      duration: 2.2, ease: E,
      onStart: () => triggerRipple()
    }, 23.2)
    .to(S, { pressY: 0, pulse: 0, handDy: -42, handRot: -11, bRotY: 0.02, camAz: -0.02, duration: 2.9 }, 25.6)
    .call(() => { S.touchBadgeText = '輕點 · 自然 4200K'; }, null, 28.6)
    .to(S, {
      pressY: -0.038, pulse: 1, handDy: 2, handRot: -3.5, tempB: 1.0,
      duration: 1.7, ease: E,
      onStart: () => triggerRipple()
    }, 28.8)
    .to(S, { pressY: 0, pulse: 0, handDy: -42, handRot: -11, bRotY: -0.16, camAz: 0.20, duration: 3.1 }, 30.8)
    .call(() => { S.touchBadgeText = '輕點 · 暖黃 2800K'; }, null, 34.0)
    .to(S, {
      pressY: -0.038, pulse: 1, handDy: 2, handRot: -3.5, tempB: 2.0,
      duration: 1.7, ease: E,
      onStart: () => triggerRipple()
    }, 34.2)
    .to(S, { pressY: 0, pulse: 0, handOpacity: 0, handDx: 150, handDy: -75, duration: 2.2 }, 36.5);

  hide('#p-colors', 38.8, 1.9);
  hide('#r-kelvin', 38.8, 1.9);

  // ── 03. 長按無段調光（俯角見指尖穩壓指紋感應區，100% → 8% → 100%） ──
  show('#p-dim', 41.0, 2.2);
  show('#r-dim', 41.0, 2.2);

  tl.call(() => { S.touchBadgeText = '長按無段調光'; }, null, 41.0)
    .to(S, {
      camAz: 0.04, camY: mob ? 4.75 : 4.65, camR: mob ? 13.0 : 10.2, lookX: 0, lookY: mob ? 1.32 : 1.84,
      bX: 0, bRotY: -0.08, tempB: 2.0, brightB: 1.0,
      handOpacity: 1, handDx: 0, handDy: 3, handRot: -3.2, pressY: -0.036, pulse: 1,
      duration: 2.0, ease: E
    }, 41.2)
    .to(S, {
      brightB: 0.08, bRotY: 0.14, camR: mob ? 12.2 : 9.4, camAz: -0.12,
      duration: 4.8, ease: 'sine.inOut'
    }, 43.4)
    .to(S, {
      brightB: 1.0, bRotY: -0.10, camR: mob ? 13.0 : 10.2, camAz: 0.12,
      duration: 4.4, ease: 'sine.inOut'
    }, 48.4)
    .to(S, { pressY: 0, pulse: 0, handOpacity: 0, handDx: 150, handDy: -75, duration: 1.8 }, 53.0);

  hide('#p-dim', 53.5, 1.9);
  hide('#r-dim', 53.5, 1.9);

  // ── 04. 實木辦公桌 × 雙款對照（回歸孫女溫潤日光攝影棚！） ──
  show('#p-desk', 56.5, 2.1);
  tl.to(S, {
    camAz: -0.18, camY: mob ? 2.3 : 2.6, camR: mob ? 13.6 : 11.2, lookX: 0, lookY: 1.82,
    wallBlend: 0, roomMood: 0, snapPulse: 0, detailLight: 0,
    wX: mob ? -0.84 : -1.08, wY: 0, wZ: 0.08, wRotY: 0.22, wRotX: 0, wScale: 1,
    bX: mob ? 0.84 : 1.08, bY: 0, bZ: 0.08, bRotY: -0.22, bRotX: 0, bScale: 1,
    brightW: 0.96, brightB: 0.96, tempW: 2.0, tempB: 0.0,
    duration: 4.0, ease: E
  }, 56.0)
    .to(S, { camAz: 0.20, camY: mob ? 2.1 : 2.32, duration: 4.8, ease: 'sine.inOut' }, 60.2);

  hide('#p-desk', 64.8, 1.9);

  // ── 05A. 凌空 180° 翻轉：背面整片強磁背貼（100% 還原 IMG_6605） ──
  show('#p-back', 68.0, 2.1);
  tl.to(S, {
    wX: -5.4, wScale: 0.001,
    bX: focusX, bY: 0.24, bZ: 0, bRotY: Math.PI - 0.32, bRotX: 0.05, bScale: 1,
    brightW: 0, brightB: 0.55,
    detailLight: 1.0,
    camAz: 0.0, camY: 2.15, camR: mob ? 11.4 : 9.1, lookX: focusX * 0.4, lookY: mob ? 1.38 : 1.92,
    duration: 4.0, ease: 'power3.inOut'
  }, 67.0)
    .to(S, { bRotY: Math.PI + 0.26, bY: 0.32, duration: 3.8, ease: 'sine.inOut' }, 71.0);

  hide('#p-back', 74.2, 1.7);

  // ── 05B. 凌空仰角特寫：底部隱藏式 USB-C 充電孔（100% 還原 IMG_6596） ──
  show('#p-usbc', 77.2, 1.9);
  tl.to(S, {
    bX: mob ? 0 : -0.72, bY: 0.78, bZ: 0,
    bRotY: 0.24, bRotX: -1.18,
    detailLight: 1.0, brightB: 0.55,
    camAz: 0.0, camY: 1.38, camR: mob ? 8.4 : 6.5, lookX: mob ? 0 : -0.35, lookY: 1.48,
    duration: 3.4, ease: 'power3.inOut'
  }, 76.0)
    .to(S, { bRotY: -0.22, duration: 3.4, ease: 'sine.inOut' }, 79.5);

  hide('#p-usbc', 82.4, 1.7);

  // ── 06. 強磁吸附瞬貼演繹（先懸停門框前 → 瞬間磁吸「啪！」一貼即穩！） ──
  show('#p-magnet', 85.6, 2.0);
  // 階段 1：門框滑入，雙燈箱懸浮在鋼門框前方 0.85 單位蓄勢微傾
  tl.to(S, {
    wallBlend: 1, roomMood: 0.92, detailLight: 0, snapPulse: 0,
    wX: mob ? -0.74 : 0.74, wY: mob ? 0.82 : 0.46, wZ: 0.88, wRotY: 0.14, wRotX: 0.12, wScale: 0.96,
    bX: mob ? 0.74 : 2.30, bY: mob ? 0.52 : 0.16, bZ: 0.95, bRotY: -0.14, bRotX: 0.12, bScale: 0.96,
    brightW: 0.98, brightB: 0.98, tempW: 2.0, tempB: 0.0,
    camAz: -0.18, camY: 2.02, camR: mob ? 13.8 : 10.4, lookX: mob ? 0 : 0.68, lookY: mob ? 1.48 : 1.92,
    duration: 2.8, ease: 'power2.out'
  }, 83.8)
    // 階段 2：強磁引力瞬吸貼合鋼框（清脆 back.out 回彈 + 金屬光環波紋！）
    .to(S, {
      wZ: 0, wRotY: 0, wRotX: 0,
      bZ: 0, bRotY: 0, bRotX: 0,
      snapPulse: 1,
      camAz: -0.06,
      duration: 1.25, ease: 'power4.in'
    }, 86.7)
    .to(S, { snapPulse: 0, duration: 1.5, ease: 'power2.out' }, 88.0)
    // 階段 3：穩固貼合後緩慢電影側移展示真實建築門框與烤漆質感
    .to(S, { camAz: -0.34, camR: mob ? 12.2 : 9.8, duration: 4.5, ease: 'sine.inOut' }, 88.4);

  hide('#p-magnet', 93.2, 1.8);

  // ── 07. 自由互動體驗台（回歸孫女奶白日光棚，360° 檢視產品超清楚！） ──
  show('#p-play', 95.5, 2.0);
  tl.to(S, {
    wallBlend: 0, roomMood: 0, snapPulse: 0, detailLight: 0,
    camAz: 0, camY: mob ? 2.05 : 2.3, camR: mob ? 13.6 : 11.2, lookX: 0, lookY: 1.88,
    wX: mob ? -0.84 : -1.08, wY: 0, wZ: 0, wRotY: 0.22, wRotX: 0, wScale: 1,
    bX: mob ? 0.84 : 1.08, bY: 0, bZ: 0, bRotY: -0.22, bRotX: 0, bScale: 1,
    brightW: 0.96, brightB: 0.96, tempW: 2.0, tempB: 0.0,
    duration: 4.0, ease: E
  }, 95.2);

  tl.set({}, {}, 100);
  masterTL = tl;

  if (IS_EMBED) {
    masterTL.time(embedPlayhead, false);
    syncChapterHUD(embedPlayhead);
  }
}

// ---------------------------------------------------------------------------
// 自由體驗台互動（短按切換光色／開關，長按由亮調暗）
// ---------------------------------------------------------------------------
function applyPlaygroundScene(instant = false) {
  if (!S.playground) return;
  const mob = isMobile();
  const dur = instant ? 0.55 : 0.75;
  const both = S.pgVariant === 'both';
  const isMagnet = S.pgScene === 'magnet';
  const isBack = S.pgScene === 'back';
  const isUsbc = S.pgScene === 'usbc';

  const rotYBase = isBack ? Math.PI : (isMagnet ? 0 : (both ? 0.22 : 0.12));
  const rotXBase = isUsbc ? -1.18 : 0;
  const liftY = isUsbc ? 0.78 : (isBack ? 0.36 : (isMagnet ? 0.26 : 0));

  gsap.to(S, {
    camAz: 0,
    camY: isUsbc ? 1.38 : (isBack ? 2.1 : (mob ? 2.05 : 2.28)),
    camR: isUsbc ? (mob ? 8.8 : 6.8) : (both ? (mob ? 13.6 : 11.2) : (mob ? 10.6 : 8.6)),
    lookX: isMagnet ? 1.2 : 0,
    lookY: isUsbc ? 1.48 : 1.50,
    wallBlend: isMagnet ? 1 : 0,
    roomMood: isMagnet ? 0.92 : 0,
    detailLight: (isBack || isUsbc) ? 1 : 0,
    wX: isMagnet ? (both ? 0.48 : 1.2) : (both ? (mob ? -0.84 : -1.08) : 0),
    wY: liftY + (isMagnet && both ? 0.14 : (isUsbc ? 0 : 0.18)),
    wZ: 0,
    wRotY: isBack ? Math.PI - 0.18 : rotYBase,
    wRotX: rotXBase,
    wScale: S.pgVariant === 'black' ? 0.001 : 1,
    bX: isMagnet ? (both ? 1.96 : 1.2) : (both ? (mob ? 0.84 : 1.08) : 0),
    bY: liftY - (isMagnet && both ? 0.1 : (isUsbc ? 0 : -0.18)),
    bZ: 0,
    bRotY: isBack ? Math.PI + 0.18 : (both && !isMagnet ? -0.22 : rotYBase),
    bRotX: rotXBase,
    bScale: S.pgVariant === 'white' ? 0.001 : 1,
    duration: dur,
    ease: 'power3.out'
  });
}

function syncPlaygroundLight(dur = 0.35) {
  const b = S.pgPower ? S.pgBright : 0;
  gsap.to(S, {
    tempW: S.pgModeIdx,
    tempB: S.pgModeIdx,
    brightW: b,
    brightB: b,
    duration: dur,
    ease: 'power2.out'
  });
  const pct = Math.round(b * 100);
  brightnessSliderEl.value = String(pct);
  dockBrightValEl.textContent = S.pgPower ? `${pct}%` : '關燈';
  const modeKey = MODE_ORDER[S.pgModeIdx];
  document.querySelectorAll('.light-dot').forEach((d) => d.classList.toggle('active', d.dataset.light === modeKey));
}

const touchSimBtn = document.getElementById('btnTouchSim');
const touchSimLabel = document.getElementById('touchSimLabel');
let holdTimer = null;
let holdRaf = null;
let isHolding = false;
let dimDir = -1;

function stopHold() {
  clearTimeout(holdTimer);
  holdTimer = null;
  if (holdRaf) {
    cancelAnimationFrame(holdRaf);
    holdRaf = null;
  }
  touchSimBtn.classList.remove('holding');
  gsap.to(S, { pressY: 0, pulse: 0, duration: 0.2 });
  if (isHolding) {
    isHolding = false;
    dimDir *= -1;
    touchSimLabel.textContent = '點按 / 長按';
    return true;
  }
  return false;
}

touchSimBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  isHolding = false;
  gsap.to(S, { pressY: -0.025, pulse: 1, duration: 0.15 });
  holdTimer = setTimeout(() => {
    isHolding = true;
    S.pgPower = true;
    touchSimBtn.classList.add('holding');
    touchSimLabel.textContent = dimDir < 0 ? '長按調暗中…' : '長按調亮中…';
    let lastT = performance.now();
    const step = (now) => {
      const dt = (now - lastT) / 1000;
      lastT = now;
      S.pgBright = Math.max(0.06, Math.min(1.0, S.pgBright + dimDir * dt * 0.58));
      if (S.pgBright <= 0.06) { dimDir = 1; touchSimLabel.textContent = '已達最暗 · 調亮中…'; }
      if (S.pgBright >= 1.0) { dimDir = -1; touchSimLabel.textContent = '已達最亮 · 調暗中…'; }
      S.brightW = S.pgBright;
      S.brightB = S.pgBright;
      const pct = Math.round(S.pgBright * 100);
      brightnessSliderEl.value = String(pct);
      dockBrightValEl.textContent = `${pct}%`;
      if (isHolding) holdRaf = requestAnimationFrame(step);
    };
    holdRaf = requestAnimationFrame(step);
  }, 280);
});

touchSimBtn.addEventListener('pointerup', () => {
  const wasHold = stopHold();
  if (!wasHold) {
    if (!S.pgPower) {
      S.pgPower = true;
      S.pgModeIdx = 0;
      if (S.pgBright < 0.15) S.pgBright = 0.94;
    } else if (S.pgModeIdx < 2) {
      S.pgModeIdx += 1;
    } else {
      S.pgPower = false;
    }
    triggerRipple();
    syncPlaygroundLight(0.32);
  }
});
touchSimBtn.addEventListener('pointerleave', () => stopHold());
touchSimBtn.addEventListener('pointercancel', () => stopHold());

document.querySelectorAll('[data-variant]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-variant]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    S.pgVariant = btn.dataset.variant;
    applyPlaygroundScene();
  });
});

document.querySelectorAll('[data-scene]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-scene]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    S.pgScene = btn.dataset.scene;
    S.targetDragY = 0;
    S.targetDragX = 0;
    applyPlaygroundScene();
  });
});

document.querySelectorAll('.light-dot').forEach((dot) => {
  dot.addEventListener('click', () => {
    S.pgPower = true;
    S.pgModeIdx = LIGHT_MODES[dot.dataset.light].idx;
    if (S.pgBright < 0.1) S.pgBright = 0.94;
    triggerRipple();
    syncPlaygroundLight(0.32);
  });
});

brightnessSliderEl.addEventListener('input', () => {
  const pct = Number(brightnessSliderEl.value);
  S.pgBright = pct / 100;
  S.pgPower = pct > 0;
  S.brightW = S.pgBright;
  S.brightB = S.pgBright;
  dockBrightValEl.textContent = S.pgPower ? `${pct}%` : '關燈';
});

// ---------------------------------------------------------------------------
// 全頁「自動演示」與 SHOPLINE 內嵌章節控制
// ---------------------------------------------------------------------------
let autoReelActive = false;

function stopAutoReel() {
  if (!autoReelActive) return;
  autoReelActive = false;
  if (btnAutoReel) btnAutoReel.classList.remove('playing');
  if (autoReelText) autoReelText.textContent = '自動演示';
}

if (btnAutoReel) {
  btnAutoReel.addEventListener('click', () => {
    autoReelActive = !autoReelActive;
    btnAutoReel.classList.toggle('playing', autoReelActive);
    autoReelText.textContent = autoReelActive ? '暫停演示' : '自動演示';
    if (autoReelActive) {
      const maxY = document.documentElement.scrollHeight - window.innerHeight;
      if (window.scrollY >= maxY * 0.94) {
        window.scrollTo(0, 0);
      }
    }
  });
  window.addEventListener('wheel', stopAutoReel, { passive: true });
  window.addEventListener('touchstart', stopAutoReel, { passive: true });
}

document.querySelectorAll('[data-scroll-p]').forEach((a) => {
  a.addEventListener('click', (e) => {
    e.preventDefault();
    stopAutoReel();
    const p = Number(a.dataset.scrollP);
    const maxY = document.documentElement.scrollHeight - window.innerHeight;
    const targetY = Math.round(maxY * p);
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  });
});

// SHOPLINE ?embed=1 內嵌模式控制（滑鼠滾輪直控進度 + 一鍵直達章節，不自動亂跳）
let embedTween = null;
function setEmbedPlaying(play) {
  embedPlaying = play;
  if (embedPlayBtn) embedPlayBtn.classList.toggle('active', play);
  if (embedPlayLabel) embedPlayLabel.textContent = play ? '播放中' : '自動播';
  if (play && embedPlayhead >= 94) {
    embedPlayhead = 0;
    embedTarget = 0;
  }
}
if (IS_EMBED) setEmbedPlaying(false);

if (embedPlayBtn) {
  embedPlayBtn.addEventListener('click', () => {
    if (embedTween) { embedTween.kill(); embedTween = null; }
    setEmbedPlaying(!embedPlaying);
  });
}

// 內嵌模式下同時支援「桌機滑鼠滾輪」與「手機觸控上下滑動」進退控制看到哪一段！
if (IS_EMBED) {
  window.addEventListener('wheel', (e) => {
    const atTopEdge = embedTarget <= 0.05 && e.deltaY < 0;
    const atBottomEdge = embedTarget >= 99.95 && e.deltaY > 0;
    if (atTopEdge || atBottomEdge) return;
    e.preventDefault();
    if (embedPlaying) setEmbedPlaying(false);
    if (embedTween) { embedTween.kill(); embedTween = null; }
    embedTarget = Math.max(0, Math.min(100, embedTarget + e.deltaY * 0.032));
  }, { passive: false });

  let embedTouchY = 0;
  let embedTouchActive = false;
  window.addEventListener('touchstart', (e) => {
    if (S.playground || e.target.closest('.embed-bar, .control-dock')) {
      embedTouchActive = false;
      return;
    }
    embedTouchActive = true;
    embedTouchY = e.touches[0].clientY;
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (!embedTouchActive || S.playground) return;
    const y = e.touches[0].clientY;
    const dy = embedTouchY - y; // 手指往上滑 (dy > 0) = 往下看下一幕
    embedTouchY = y;
    const atTopEdge = embedTarget <= 0.05 && dy < 0;
    const atBottomEdge = embedTarget >= 99.95 && dy > 0;
    if (atTopEdge || atBottomEdge) return;
    if (e.cancelable) e.preventDefault();
    if (embedPlaying) setEmbedPlaying(false);
    if (embedTween) { embedTween.kill(); embedTween = null; }
    embedTarget = Math.max(0, Math.min(100, embedTarget + dy * 0.14));
  }, { passive: false });

  window.addEventListener('touchend', () => { embedTouchActive = false; }, { passive: true });
}

embedTabEls.forEach((btn) => {
  btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.embedCh);
    const targetT = EMBED_TARGETS[idx]?.t ?? 0;
    setEmbedPlaying(false);
    if (embedTween) embedTween.kill();
    embedTarget = targetT;
    const proxy = { t: embedPlayhead };
    embedTween = gsap.to(proxy, {
      t: targetT,
      duration: 1.0,
      ease: 'power3.inOut',
      onUpdate: () => {
        embedPlayhead = proxy.t;
        embedTarget = proxy.t;
        if (masterTL) masterTL.time(embedPlayhead, false);
        syncChapterHUD(embedPlayhead);
      }
    });
  });
});

// ---------------------------------------------------------------------------
// 360° 自由拖曳 + 桌機微幅電影視差
// ---------------------------------------------------------------------------
let dragging = false;
let lastX = 0;
let lastY = 0;
const stageFixedEl = document.getElementById('stageFixed');
stageFixedEl.addEventListener('pointerdown', (e) => {
  if (!S.playground) return;
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
  stageFixedEl.setPointerCapture(e.pointerId);
});
stageFixedEl.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  S.targetDragY += dx * 0.011;
  S.targetDragX = THREE.MathUtils.clamp(S.targetDragX + dy * 0.008, -1.25, 0.65);
});
const endDrag = () => { dragging = false; };
stageFixedEl.addEventListener('pointerup', endDrag);
stageFixedEl.addEventListener('pointercancel', endDrag);

if (!isMobile()) {
  window.addEventListener('pointermove', (e) => {
    if (dragging) return;
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = (e.clientY / window.innerHeight) * 2 - 1;
    S.targetMouseAz = nx * 0.036;
    S.targetMouseY = -ny * 0.08;
  }, { passive: true });
}

// ---------------------------------------------------------------------------
// 開幕點燈儀式（1.55 秒從暗室勾邊剪影依序喚醒雙款 5 燈珠）
// ---------------------------------------------------------------------------
function playHeroIgnitionIntro() {
  S.introMulW = 0;
  S.introMulB = 0;
  S.introCamZ = 1.25;
  const intro = gsap.timeline();
  intro
    .to(S, { introCamZ: 0, duration: 1.5, ease: 'power3.out' }, 0)
    .to(S, { introMulW: 1, duration: 0.72, ease: 'power2.out' }, 0.22)
    .to(S, { introMulB: 1, duration: 0.72, ease: 'power2.out' }, 0.48);
}

// ---------------------------------------------------------------------------
// 主渲染迴圈
// ---------------------------------------------------------------------------
let lastFrameTime = 0;

function renderFrame(time) {
  const dt = lastFrameTime ? Math.min(0.05, time - lastFrameTime) : 0.016;
  lastFrameTime = time;

  // 全頁自動演示平滑推進滾動（僅使用者主動按右上角「自動演示」才會動）
  if (autoReelActive && !IS_EMBED) {
    const maxY = document.documentElement.scrollHeight - window.innerHeight;
    const nextY = window.scrollY + maxY * (dt / 32); // 約 32 秒走完整支產品片
    if (nextY >= maxY * 0.96) {
      stopAutoReel();
    } else {
      window.scrollTo(0, nextY);
    }
  }

  // SHOPLINE ?embed=1：滾輪平滑插值控時軸（預設不自動播放，僅手動開啟才輪播）
  if (IS_EMBED && masterTL) {
    if (embedPlaying && !S.playground) {
      embedTarget += dt * 3.2;
      if (embedTarget >= 93.8) embedTarget = 0;
    }
    if (Math.abs(embedTarget - embedPlayhead) > 0.005) {
      embedPlayhead = lerp(embedPlayhead, embedTarget, 0.14);
      masterTL.time(embedPlayhead, false);
      syncChapterHUD(embedPlayhead);
    }
  }

  // 微幅電影滑鼠視差平滑跟隨
  S.mouseAz += (S.targetMouseAz - S.mouseAz) * 0.05;
  S.mouseY += (S.targetMouseY - S.mouseY) * 0.05;
  const useParallax = !S.playground && S.handOpacity < 0.05;
  const effAz = S.camAz + (useParallax ? S.mouseAz : 0);
  const effY = S.camY + (useParallax ? S.mouseY : 0);
  const effR = S.camR + S.introCamZ;

  camera.position.set(
    S.lookX + effR * Math.sin(effAz),
    effY,
    effR * Math.cos(effAz)
  );
  camera.lookAt(S.lookX, S.lookY, 0);

  S.dragRotY += (S.targetDragY - S.dragRotY) * 0.09;
  S.dragRotX += (S.targetDragX - S.dragRotX) * 0.09;
  const dY = S.playground ? S.dragRotY : 0;
  const dX = S.playground ? S.dragRotX : 0;

  const pW = S.activeLamp === 'white' ? S.pressY : 0;
  const pB = S.activeLamp === 'black' ? S.pressY : 0;

  whiteLamp.root.position.set(S.wX, S.wY + pW, S.wZ);
  whiteLamp.pivot.rotation.set(S.wRotX + dX, S.wRotY + dY, 0);
  whiteLamp.root.scale.setScalar(Math.max(0.0001, S.wScale));
  whiteLamp.root.visible = S.wScale > 0.02;

  blackLamp.root.position.set(S.bX, S.bY + pB, S.bZ);
  blackLamp.pivot.rotation.set(S.bRotX + dX, S.bRotY + dY, 0);
  blackLamp.root.scale.setScalar(Math.max(0.0001, S.bScale));
  blackLamp.root.visible = S.bScale > 0.02;

  // 動態切換「孫女奶白日光攝影棚」↔「高級暖暮點燈室」
  const mood = clamp01(S.roomMood);
  document.body.classList.toggle('mood-dark', mood > 0.45);
  scene.background.copy(BG_DAY).lerp(BG_TWILIGHT, mood);
  scene.fog.color.copy(scene.background);
  scene.fog.density = lerp(0.012, 0.022, mood);
  scene.environmentIntensity = lerp(0.84, 0.46, mood);
  hemiLight.intensity = lerp(0.78, 0.24, mood);
  windowRectLight.intensity = lerp(3.6, 1.05, mood);
  windowKeyLight.intensity = lerp(1.25, 0.56, mood);
  rimLight.intensity = lerp(0.68, 0.48, mood);
  studioBackWallMat.color.setRGB(lerp(1, 0.28, mood), lerp(1, 0.25, mood), lerp(1, 0.22, mood));
  deskMat.color.setRGB(lerp(0.90, 0.42, mood), lerp(0.84, 0.34, mood), lerp(0.76, 0.27, mood));
  slatMat.color.setRGB(lerp(0.83, 0.20, mood), lerp(0.78, 0.17, mood), lerp(0.70, 0.14, mood));

  deskEnvGroup.visible = S.wallBlend < 0.96;
  deskEnvGroup.position.y = -S.wallBlend * 3.8;
  wallWashSpot.intensity = (1 - S.wallBlend) * lerp(22, 10, mood);

  wallEnvGroup.visible = S.wallBlend > 0.02;
  if (wallEnvGroup.visible) {
    const targetWallZ = -(BODY_D / 2 + CAP_D / 2) - 0.014;
    wallEnvGroup.position.z = lerp(-6.5, targetWallZ, S.wallBlend);

    // 強磁瞬貼光環動畫
    const sp = S.snapPulse;
    const scaleRing = 1 + (1 - sp) * 2.2;
    snapRingW.position.set(S.wX, S.wY + H * 0.5, 0.015);
    snapRingW.scale.set(scaleRing, scaleRing * 1.9, 1);
    snapRingW.material.opacity = sp * 0.72 * S.wallBlend;
    snapRingW.material.color.copy(tmpColorW);

    snapRingB.position.set(S.bX, S.bY + H * 0.5, 0.015);
    snapRingB.scale.set(scaleRing, scaleRing * 1.9, 1);
    snapRingB.material.opacity = sp * 0.72 * S.wallBlend;
    snapRingB.material.color.copy(tmpColorB);
  }

  sampleTempColor(S.tempW, tmpColorW, tmpEmisW);
  sampleTempColor(S.tempB, tmpColorB, tmpEmisB);
  const gW = whiteLamp.root.visible ? S.brightW * S.introMulW : 0;
  const gB = blackLamp.root.visible ? S.brightB * S.introMulB : 0;
  const maxGlow = Math.max(gW, gB);

  applyLampLight(whiteLamp, gW, tmpColorW, tmpEmisW, time, S.activeLamp === 'white');
  applyLampLight(blackLamp, gB, tmpColorB, tmpEmisB, time, S.activeLamp === 'black');

  // 實拍鏡頭柔和微光暈 + 背面特寫掃光
  bloomPass.strength = 0.02 + maxGlow * 0.20;
  detailKeyLight.intensity = S.detailLight * 1.75;
  detailKeyLight.position.x = -2.8 + Math.sin(time * 0.9) * 1.4;

  const focusCol = S.activeLamp === 'white' ? tmpColorW : tmpColorB;
  const focusTemp = S.activeLamp === 'white' ? S.tempW : S.tempB;

  const rgbStr = `${Math.round(focusCol.r * 255)}, ${Math.round(focusCol.g * 255)}, ${Math.round(focusCol.b * 255)}`;
  document.documentElement.style.setProperty('--glow-rgb', rgbStr);
  document.documentElement.style.setProperty('--hand-bounce', (maxGlow * S.handOpacity).toFixed(3));

  const kVal = focusTemp <= 1 ? lerp(6000, 4200, focusTemp) : lerp(4200, 2800, focusTemp - 1);
  if (kelvinNumEl) kelvinNumEl.textContent = String(Math.round(kVal / 50) * 50);
  const activeKey = focusTemp < 0.5 ? 'cool' : focusTemp < 1.5 ? 'neutral' : 'warm';
  if (kelvinLabelEl) kelvinLabelEl.textContent = LIGHT_MODES[activeKey].label;
  if (colorDescEl) colorDescEl.textContent = LIGHT_MODES[activeKey].desc;
  colorPillEls.forEach((el) => el.classList.toggle('active', el.dataset.mode === activeKey));

  const dimPct = Math.round(S.brightB * 100);
  if (dimPctEl) dimPctEl.textContent = String(dimPct);
  if (dimBarFillEl) dimBarFillEl.style.height = `${dimPct}%`;

  composer.render();
  updateHandOverlay();
}

buildMasterTimeline();
playHeroIgnitionIntro();
gsap.ticker.add(renderFrame);
gsap.ticker.lagSmoothing(0);

let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const dpr = getDpr();
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
    bloomPass.setSize(window.innerWidth, window.innerHeight);
    buildMasterTimeline();
    if (!IS_EMBED) ScrollTrigger.refresh();
  }, 150);
});
