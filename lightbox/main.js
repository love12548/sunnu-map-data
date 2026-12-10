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
const BG_DAY = new THREE.Color('#0d0b0a');
const BG_TWILIGHT = new THREE.Color('#070605');
scene.background = BG_DAY.clone();
scene.fog = new THREE.FogExp2(0x0d0b0a, 0.026);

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
  0.22,
  0.46,
  0.86  // 蘋果暗調舞台讓 5 顆 LED 燈珠透射呈現精緻電影光暈！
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
  envScene.background = new THREE.Color(0x0c0b0a);

  const warmBoxTex = makeSoftboxTexture('#fff6e6', '#16110d');
  const coolStripTex = makeSoftboxTexture('#fff0db', '#0d0a08');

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

  // Apple 級雙側銳利條燈輪廓光（高反差柔光條燈＋深黑負補光，讓金屬倒角與壓克力亮邊極致立體！）
  addSoftbox(3.8, 13, warmBoxTex, 2.75, [-9.2, 5.2, 4.6]);
  addSoftbox(11, 2.2, warmBoxTex, 1.85, [0, 11.4, 1.4]);
  addSoftbox(3.4, 13, coolStripTex, 2.55, [9.0, 4.4, -5.6]);
  addSoftbox(5.5, 6.5, coolStripTex, 0.62, [8.5, 3.0, 7.2]);

  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x463020).multiplyScalar(0.65), side: THREE.DoubleSide })
  );
  floorBounce.position.set(0, -4.2, 0);
  floorBounce.lookAt(0, 2, 0);
  envScene.add(floorBounce);

  const pmrem = new THREE.PMREMGenerator(gl);
  const envTex = pmrem.fromScene(envScene, 0.03).texture;
  pmrem.dispose();
  warmBoxTex.dispose();
  coolStripTex.dispose();
  return envTex;
}

scene.environment = createPhotorealStudioEnv(renderer);
scene.environmentIntensity = 0.72;

// Apple Chiaroscuro 多層布光：主側光真實柔邊陰影 + 絲綢條燈 + 冷調輪廓切邊
const hemiLight = new THREE.HemisphereLight(0xf3eee6, 0x241a12, 0.18);
scene.add(hemiLight);

const windowRectLight = new THREE.RectAreaLight(0xfff5e4, 2.1, 4.0, 9.2);
windowRectLight.position.set(-5.8, 4.2, 4.6);
windowRectLight.lookAt(0, 1.5, 0);
scene.add(windowRectLight);

const windowKeyLight = new THREE.DirectionalLight(0xfff6e8, 2.15);
windowKeyLight.position.set(-4.6, 6.8, 5.4);
windowKeyLight.castShadow = true;
windowKeyLight.shadow.mapSize.set(2048, 2048);
windowKeyLight.shadow.camera.near = 1.2;
windowKeyLight.shadow.camera.far = 24;
windowKeyLight.shadow.camera.left = -5.6;
windowKeyLight.shadow.camera.right = 5.6;
windowKeyLight.shadow.camera.top = 5.6;
windowKeyLight.shadow.camera.bottom = -5.6;
windowKeyLight.shadow.bias = -0.00022;
windowKeyLight.shadow.normalBias = 0.025;
windowKeyLight.shadow.radius = 5.5;
scene.add(windowKeyLight);

const rimLight = new THREE.DirectionalLight(0xffebd2, 1.05);
rimLight.position.set(5.8, 4.8, -4.8);
scene.add(rimLight);

// Apple 級中央聚光燈：在深暖炭背牆與實木桌中央打出一圈溫柔舞台聚光，四周自然沉入暗調！
const wallWashSpot = new THREE.SpotLight(0xffe8cc, 24, 19, Math.PI * 0.27, 0.92, 1.35);
wallWashSpot.position.set(0.2, 7.6, -0.8);
wallWashSpot.target.position.set(0, 1.8, -5.2);
scene.add(wallWashSpot);
scene.add(wallWashSpot.target);

// 磁吸不鏽鋼牆面專用斜向掠光（拉出水平金屬拉絲各向異性高光與建築立體陰影）
const magnetSpot = new THREE.SpotLight(0xfff4e6, 0, 19, Math.PI * 0.34, 0.84, 1.15);
magnetSpot.position.set(-2.6, 5.6, 4.8);
magnetSpot.target.position.set(0.8, 1.7, -0.1);
scene.add(magnetSpot);
scene.add(magnetSpot.target);

const detailKeyLight = new THREE.DirectionalLight(0xf6f8fc, 0);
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

function makeKeyboardKeyTex() {
  const w = 256; const h = 96;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#25272b';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#383b42';
  const rows = 5; const cols = 15;
  const padX = 8; const padY = 6;
  const cellW = (w - padX * 2) / cols;
  const cellH = (h - padY * 2) / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      if (r === 4 && col >= 4 && col <= 8) {
        if (col === 4) g.fillRect(padX + col * cellW + 1, padY + r * cellH + 1.5, cellW * 5 - 2, cellH - 3);
        continue;
      }
      g.fillRect(padX + col * cellW + 1, padY + r * cellH + 1.5, cellW - 2.2, cellH - 3);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeBrushedSteelPBR() {
  // 航太級水平髮絲拉絲不鏽鋼／槍灰鋼板 PBR（Albedo + Roughness + Bump 三圖聯動）
  const s = 512;
  const rand = mulberry32(8821);
  const cCol = document.createElement('canvas'); cCol.width = s; cCol.height = s;
  const cRough = document.createElement('canvas'); cRough.width = s; cRough.height = s;
  const cBump = document.createElement('canvas'); cBump.width = s; cBump.height = s;
  const ctxC = cCol.getContext('2d');
  const ctxR = cRough.getContext('2d');
  const ctxB = cBump.getContext('2d');

  ctxC.fillStyle = '#4c525c'; ctxC.fillRect(0, 0, s, s);
  ctxR.fillStyle = '#686868'; ctxR.fillRect(0, 0, s, s);
  ctxB.fillStyle = '#808080'; ctxB.fillRect(0, 0, s, s);

  for (let i = 0; i < 2400; i++) {
    const y = rand() * s;
    const x = rand() * s;
    const len = 45 + rand() * 210;
    const delta = (rand() - 0.5) * 38;
    const v = Math.min(255, Math.max(0, Math.round(78 + delta)));
    ctxC.fillStyle = `rgba(${v},${v + 3},${v + 8},${0.16 + rand() * 0.24})`;
    ctxC.fillRect(x, y, len, 1.0);
    if (x + len > s) ctxC.fillRect(0, y, x + len - s, 1.0);

    const rv = Math.min(220, Math.max(45, Math.round(105 - delta * 1.3)));
    ctxR.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
    ctxR.fillRect(x, y, len, 1.0);

    const bv = Math.min(225, Math.max(35, Math.round(128 + delta * 1.6)));
    ctxB.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    ctxB.fillRect(x, y, len, 1.0);
  }

  // 細微建築鋼板橫向拼接溝槽與雷射定位刻度
  ctxC.fillStyle = 'rgba(18,20,24,0.45)';
  ctxC.fillRect(0, s * 0.5, s, 2);
  ctxB.fillStyle = 'rgba(20,20,20,0.85)';
  ctxB.fillRect(0, s * 0.5, s, 2);

  const wrap = (c, isSRGB) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1.8, 3.2);
    if (isSRGB) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  };
  return { colTex: wrap(cCol, true), roughTex: wrap(cRough, false), bumpTex: wrap(cBump, false) };
}

function makeDeskMatPBR() {
  // 深炭灰細織羊毛氈／霧面皮革桌墊（含四周精緻車縫線紋理）
  const w = 512; const h = 256;
  const rand = mulberry32(4419);
  const cCol = document.createElement('canvas'); cCol.width = w; cCol.height = h;
  const cBump = document.createElement('canvas'); cBump.width = w; cBump.height = h;
  const ctxC = cCol.getContext('2d');
  const ctxB = cBump.getContext('2d');
  ctxC.fillStyle = '#1f1d1b'; ctxC.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#808080'; ctxB.fillRect(0, 0, w, h);

  for (let i = 0; i < 6500; i++) {
    const x = rand() * w; const y = rand() * h;
    const v = 24 + Math.round(rand() * 20);
    ctxC.fillStyle = `rgba(${v + 4},${v + 2},${v},0.35)`;
    ctxC.fillRect(x, y, 2, 1.5);
    const bv = 108 + Math.round(rand() * 40);
    ctxB.fillStyle = `rgba(${bv},${bv},${bv},0.45)`;
    ctxB.fillRect(x, y, 2, 1.5);
  }
  // 精緻邊緣車縫虛線
  ctxC.strokeStyle = 'rgba(130, 122, 112, 0.32)';
  ctxC.lineWidth = 1.4;
  ctxC.setLineDash([6, 4]);
  ctxC.strokeRect(10, 10, w - 20, h - 20);
  ctxB.strokeStyle = 'rgba(210, 210, 210, 0.65)';
  ctxB.lineWidth = 1.6;
  ctxB.setLineDash([6, 4]);
  ctxB.strokeRect(10, 10, w - 20, h - 20);

  const colTex = new THREE.CanvasTexture(cCol); colTex.colorSpace = THREE.SRGBColorSpace; colTex.anisotropy = maxAniso;
  const bumpTex = new THREE.CanvasTexture(cBump); bumpTex.anisotropy = maxAniso;
  return { colTex, bumpTex };
}

function makeSoftRectGlowTex() {
  // Apple MagSafe 風格柔和圓角矩形磁吸定位光暈（純羽化柔光，零生硬多邊形！）
  const w = 256; const h = 512;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.clearRect(0, 0, w, h);
  g.save();
  g.shadowColor = 'rgba(255,255,255,0.95)';
  g.shadowBlur = 26;
  g.strokeStyle = 'rgba(255,255,255,0.88)';
  g.lineWidth = 5;
  const rx = 56; const ry = 56; const rw = w - 112; const rh = h - 112; const r = 22;
  g.beginPath();
  g.roundRect(rx, ry, rw, rh, r);
  g.stroke();
  // 內層微光填充
  g.shadowBlur = 0;
  const grd = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, h * 0.42);
  grd.addColorStop(0, 'rgba(255,255,255,0.22)');
  grd.addColorStop(0.65, 'rgba(255,255,255,0.06)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  g.restore();
  return new THREE.CanvasTexture(c);
}

function makeSoftBloomWaveTex() {
  // 磁吸貼合瞬間的柔邊金屬衝擊光波（細膩漸層羽化光環，完全無塑膠實心色帶！）
  const s = 512;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, s * 0.14, s / 2, s / 2, s * 0.49);
  grd.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  grd.addColorStop(0.46, 'rgba(255,255,255,0.05)');
  grd.addColorStop(0.66, 'rgba(255,255,255,0.52)');
  grd.addColorStop(0.76, 'rgba(255,255,255,0.16)');
  grd.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  return new THREE.CanvasTexture(c);
}

function makeSmartLockKeypadTex() {
  // 現代極簡電子門鎖背光數字鍵盤（一眼辨識「這是一扇真實玄關大門！」）
  const w = 128; const h = 256;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#0e1013';
  g.fillRect(0, 0, w, h);
  // 頂部指紋感應圓環
  g.strokeStyle = 'rgba(180,210,255,0.55)';
  g.lineWidth = 3;
  g.beginPath(); g.arc(w / 2, 46, 16, 0, Math.PI * 2); g.stroke();
  // 3x4 極簡微亮數字圓點
  g.fillStyle = 'rgba(230,240,255,0.72)';
  g.font = '500 18px -apple-system, BlinkMacSystemFont, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
  keys.forEach((k, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    g.fillText(k, 30 + col * 34, 96 + row * 34);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeMonitorScreenTex() {
  // 下班後深夜辦公室的休眠／待機電腦桌面（極低亮度暖暗調，絕不搶燈箱風采！）
  const w = 512; const h = 288;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  // 深夜暖炭抽象地平線壁紙
  const bg = g.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#090808');
  bg.addColorStop(0.52, '#14100d');
  bg.addColorStop(1, '#0b0908');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  // 極柔暗琥珀抽象光弧
  const arc = g.createRadialGradient(w * 0.56, h * 0.44, 12, w * 0.56, h * 0.44, w * 0.42);
  arc.addColorStop(0, 'rgba(135, 92, 58, 0.24)');
  arc.addColorStop(0.55, 'rgba(72, 48, 32, 0.10)');
  arc.addColorStop(1, 'rgba(10, 9, 8, 0)');
  g.fillStyle = arc;
  g.fillRect(0, 0, w, h);

  // 頂部極細 macOS 狀態列（下班時間 21:48）
  g.fillStyle = 'rgba(255, 244, 228, 0.05)';
  g.fillRect(0, 0, w, 14);
  g.fillStyle = 'rgba(255, 240, 220, 0.34)';
  g.font = '500 9px -apple-system, BlinkMacSystemFont, sans-serif';
  g.textAlign = 'right';
  g.fillText('21:48', w - 12, 10);

  // 底部極簡毛玻璃 Dock 膠囊
  g.fillStyle = 'rgba(255, 242, 224, 0.07)';
  g.beginPath();
  g.roundRect(w * 0.33, h - 24, w * 0.34, 16, 6);
  g.fill();
  for (let i = 0; i < 7; i++) {
    g.fillStyle = 'rgba(235, 222, 206, 0.16)';
    g.beginPath();
    g.roundRect(w * 0.355 + i * 22, h - 21, 12, 10, 3);
    g.fill();
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const monitorScreenTex = makeMonitorScreenTex();

const softRectGlowTex = makeSoftRectGlowTex();
const softBloomWaveTex = makeSoftBloomWaveTex();
const smartLockTex = makeSmartLockKeypadTex();

const brushedSteelPBR = makeBrushedSteelPBR();
const deskMatPBR = makeDeskMatPBR();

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

// 1. 厚實淺白橡木實木桌面（加入實木清漆微反光 clearcoat，捕捉柔光箱與燈箱真實光澤！）
const deskMat = new THREE.MeshPhysicalMaterial({
  map: deskPBR.colTex,
  roughnessMap: deskPBR.roughTex,
  bumpMap: deskPBR.bumpTex,
  bumpScale: 0.015,
  color: 0xe6d6c2,
  roughness: 0.56,
  metalness: 0.02,
  clearcoat: 0.18,
  clearcoatRoughness: 0.34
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

// 4. Apple 攝影棚級雕塑感辦公桌擺設（圓角鋁合金＋InstancedMesh 62顆實體鍵帽＋Lathe 手作陶杯＋車縫桌墊）
const deskFeltGeo = new THREE.ExtrudeGeometry(roundedShape(6.2, 2.35, 0.18), {
  depth: 0.020, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 3, curveSegments: 10
});
const deskFeltMat = new THREE.MeshStandardMaterial({
  map: deskMatPBR.colTex,
  bumpMap: deskMatPBR.bumpTex,
  bumpScale: 0.006,
  roughness: 0.90,
  metalness: 0.02
});
const deskFeltPad = new THREE.Mesh(deskFeltGeo, deskFeltMat);
deskFeltPad.rotation.x = -Math.PI / 2;
deskFeltPad.position.set(0.12, 0.002, -1.48);
deskFeltPad.receiveShadow = true;
deskEnvGroup.add(deskFeltPad);

// 精密一體成型陽極氧化鋁合金無線鍵盤（RoundedBoxGeometry + 62 顆 InstancedMesh 3D 實體鍵帽，僅 1 次 Draw Call！）
const aluPropMat = new THREE.MeshPhysicalMaterial({
  color: 0xa4aab3,
  metalness: 0.86,
  roughness: 0.24,
  clearcoat: 0.22,
  clearcoatRoughness: 0.24
});
const kbGroup = new THREE.Group();
kbGroup.position.set(-0.12, 0.024, -1.26);
kbGroup.rotation.x = 0.048;

const kbChassis = new THREE.Mesh(new RoundedBoxGeometry(2.16, 0.046, 0.80, 3, 0.015), aluPropMat);
kbChassis.castShadow = true;
kbChassis.receiveShadow = true;
kbGroup.add(kbChassis);

const keycapGeo = new RoundedBoxGeometry(0.118, 0.018, 0.112, 2, 0.004);
const keycapMat = new THREE.MeshStandardMaterial({ color: 0x202226, roughness: 0.52, metalness: 0.08 });
const keyPositions = [];
for (let r = 0; r < 5; r++) {
  const zPos = -0.27 + r * 0.135;
  for (let c = 0; c < 14; c++) {
    if (r === 4 && c >= 4 && c <= 9) continue; // Spacebar 留空另外放長鍵
    keyPositions.push([-0.94 + c * 0.144, 0.028, zPos]);
  }
}
const keyInst = new THREE.InstancedMesh(keycapGeo, keycapMat, keyPositions.length);
const tmpM = new THREE.Matrix4();
keyPositions.forEach((p, idx) => {
  tmpM.makeTranslation(p[0], p[1], p[2]);
  keyInst.setMatrixAt(idx, tmpM);
});
keyInst.instanceMatrix.needsUpdate = true;
keyInst.castShadow = true;
keyInst.receiveShadow = true;
kbGroup.add(keyInst);

const spacebarMesh = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.018, 0.112, 2, 0.004), keycapMat);
spacebarMesh.position.set(-0.02, 0.028, -0.27 + 4 * 0.135);
kbGroup.add(spacebarMesh);
deskEnvGroup.add(kbGroup);

// 鍵盤底部柔軟接觸陰影
const kbAO = new THREE.Mesh(
  new THREE.PlaneGeometry(2.42, 1.02),
  new THREE.MeshBasicMaterial({ map: contactAOTex, transparent: true, opacity: 0.65, depthWrite: false })
);
kbAO.rotation.x = -Math.PI / 2;
kbAO.position.set(-0.12, 0.024, -1.26);
deskEnvGroup.add(kbAO);

// 太空灰蝕刻霧面玻璃觸控板（緊鄰鍵盤右側，保留桌邊給燈箱擺放！）
const tpGroup = new THREE.Group();
tpGroup.position.set(1.56, 0.024, -1.26);
tpGroup.rotation.x = 0.036;
const tpBase = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.026, 0.60, 3, 0.010), aluPropMat);
tpBase.castShadow = true;
tpBase.receiveShadow = true;
tpGroup.add(tpBase);
const tpGlass = new THREE.Mesh(
  new RoundedBoxGeometry(0.72, 0.010, 0.56, 2, 0.004),
  new THREE.MeshPhysicalMaterial({ color: 0x1c1e22, roughness: 0.22, metalness: 0.12, clearcoat: 0.72, clearcoatRoughness: 0.18 })
);
tpGlass.position.y = 0.012;
tpGroup.add(tpGlass);
deskEnvGroup.add(tpGroup);

const tpAO = new THREE.Mesh(
  new THREE.PlaneGeometry(0.96, 0.80),
  new THREE.MeshBasicMaterial({ map: contactAOTex, transparent: true, opacity: 0.55, depthWrite: false })
);
tpAO.rotation.x = -Math.PI / 2;
tpAO.position.set(1.56, 0.024, -1.26);
deskEnvGroup.add(tpAO);

// 左側手作職人粗陶咖啡杯＋瓷盤（LatheGeometry 真實溫潤弧度＋黑咖啡液面＋柔和接觸陰影）
const cupGroup = new THREE.Group();
cupGroup.position.set(-3.08, 0.022, -0.88);

const stonewareMat = new THREE.MeshPhysicalMaterial({
  color: 0x2b2825,
  roughness: 0.64,
  metalness: 0.04,
  clearcoat: 0.18,
  clearcoatRoughness: 0.42
});
const saucerPts = [
  new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.24, 0.0), new THREE.Vector2(0.36, 0.035),
  new THREE.Vector2(0.38, 0.052), new THREE.Vector2(0.35, 0.055), new THREE.Vector2(0.22, 0.022), new THREE.Vector2(0.0, 0.022)
];
const saucerMesh = new THREE.Mesh(new THREE.LatheGeometry(saucerPts, 36), stonewareMat);
saucerMesh.castShadow = true;
saucerMesh.receiveShadow = true;
cupGroup.add(saucerMesh);

const cupPts = [
  new THREE.Vector2(0.0, 0.022), new THREE.Vector2(0.18, 0.022), new THREE.Vector2(0.225, 0.12),
  new THREE.Vector2(0.245, 0.34), new THREE.Vector2(0.248, 0.50), new THREE.Vector2(0.236, 0.525),
  new THREE.Vector2(0.215, 0.505), new THREE.Vector2(0.205, 0.08), new THREE.Vector2(0.0, 0.08)
];
const cupMesh = new THREE.Mesh(new THREE.LatheGeometry(cupPts, 36), stonewareMat);
cupMesh.castShadow = true;
cupMesh.receiveShadow = true;
cupGroup.add(cupMesh);

const cupCoffee = new THREE.Mesh(
  new THREE.CircleGeometry(0.212, 28),
  new THREE.MeshPhysicalMaterial({ color: 0x1a0e06, roughness: 0.10, metalness: 0.05, clearcoat: 0.9, clearcoatRoughness: 0.08 })
);
cupCoffee.rotation.x = -Math.PI / 2;
cupCoffee.position.y = 0.465;
cupGroup.add(cupCoffee);

const cupHandle = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.022, 12, 24, Math.PI * 1.15), stonewareMat);
cupHandle.position.set(-0.23, 0.28, 0);
cupHandle.rotation.z = Math.PI * 0.46;
cupHandle.castShadow = true;
cupGroup.add(cupHandle);
deskEnvGroup.add(cupGroup);

const cupAO = new THREE.Mesh(
  new THREE.PlaneGeometry(0.95, 0.95),
  new THREE.MeshBasicMaterial({ map: contactAOTex, transparent: true, opacity: 0.72, depthWrite: false })
);
cupAO.rotation.x = -Math.PI / 2;
cupAO.position.set(-3.08, 0.023, -0.88);
deskEnvGroup.add(cupAO);

// 右側精密拉絲鋁合金觸控筆（錐形筆尖＋亮銀環飾）
const penPts = [
  new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.022, 0.12), new THREE.Vector2(0.023, 0.88),
  new THREE.Vector2(0.018, 0.92), new THREE.Vector2(0.0, 0.92)
];
const deskPen = new THREE.Mesh(
  new THREE.LatheGeometry(penPts, 18),
  new THREE.MeshPhysicalMaterial({ color: 0xc8ced6, metalness: 0.90, roughness: 0.20, clearcoat: 0.25 })
);
deskPen.rotation.z = -Math.PI / 2;
deskPen.rotation.y = 0.34;
deskPen.position.set(1.48, 0.045, -0.64);
deskPen.castShadow = true;
deskEnvGroup.add(deskPen);

// 後方 Apple Studio Display 級極簡鋁合金電腦螢幕（打造真實下班後靜謐辦公桌！）
const monitorGroup = new THREE.Group();
monitorGroup.position.set(0, 0, -2.52);

const monStandBase = new THREE.Mesh(new RoundedBoxGeometry(1.36, 0.032, 0.78, 3, 0.010), aluPropMat);
monStandBase.position.set(0, 0.016, 0.08);
monStandBase.castShadow = true;
monStandBase.receiveShadow = true;
monitorGroup.add(monStandBase);

const monStandNeck = new THREE.Mesh(new RoundedBoxGeometry(0.42, 1.18, 0.052, 2, 0.010), aluPropMat);
monStandNeck.position.set(0, 0.58, -0.06);
monStandNeck.rotation.x = -0.08;
monStandNeck.castShadow = true;
monitorGroup.add(monStandNeck);

const monChassis = new THREE.Mesh(new RoundedBoxGeometry(5.65, 3.12, 0.105, 3, 0.028), aluPropMat);
monChassis.position.set(0, 2.28, 0);
monChassis.castShadow = true;
monChassis.receiveShadow = true;
monitorGroup.add(monChassis);

// 螢幕黑色玻璃邊框與微亮深夜待機畫面（同時反射前方兩顆燈箱的溫暖自然光！）
const monBezel = new THREE.Mesh(
  new THREE.PlaneGeometry(5.52, 3.00),
  new THREE.MeshPhysicalMaterial({ color: 0x070708, roughness: 0.28, metalness: 0.10, clearcoat: 0.35, clearcoatRoughness: 0.28 })
);
monBezel.position.set(0, 2.28, 0.054);
monitorGroup.add(monBezel);

const monDisplay = new THREE.Mesh(
  new THREE.PlaneGeometry(5.28, 2.76),
  new THREE.MeshStandardMaterial({
    map: monitorScreenTex,
    emissive: new THREE.Color(0xfff0dc),
    emissiveMap: monitorScreenTex,
    emissiveIntensity: 0.42,
    roughness: 0.36,
    metalness: 0.06
  })
);
monDisplay.position.set(0, 2.28, 0.056);
monitorGroup.add(monDisplay);

// 螢幕底座柔和接觸陰影
const monAO = new THREE.Mesh(
  new THREE.PlaneGeometry(1.75, 1.15),
  new THREE.MeshBasicMaterial({ map: contactAOTex, transparent: true, opacity: 0.72, depthWrite: false })
);
monAO.rotation.x = -Math.PI / 2;
monAO.position.set(0, 0.005, 0.08);
monitorGroup.add(monAO);

deskEnvGroup.add(monitorGroup);

scene.add(deskEnvGroup);

// ---------------------------------------------------------------------------
// 場景 B：真實現代玄關「拉絲防盜鐵大門 × 門框白牆 × 電子密碼門鎖 × 貓眼」
// ---------------------------------------------------------------------------
const wallEnvGroup = new THREE.Group();

// 1. 外圍溫潤建築微水泥玄關白牆（框出完整大門輪廓，0.1 秒一眼認出是大門！）
const entryWallMat = new THREE.MeshStandardMaterial({
  map: plasterPBR.colTex,
  roughnessMap: plasterPBR.roughTex,
  color: 0x7e766b,
  roughness: 0.90,
  metalness: 0.0
});
const entryWallL = new THREE.Mesh(new THREE.BoxGeometry(10, 16, 0.36), entryWallMat);
entryWallL.position.set(-9.1, 3.0, -0.16);
entryWallL.receiveShadow = true;
wallEnvGroup.add(entryWallL);

const entryWallR = new THREE.Mesh(new THREE.BoxGeometry(10, 16, 0.36), entryWallMat);
entryWallR.position.set(9.1, 3.0, -0.16);
entryWallR.receiveShadow = true;
wallEnvGroup.add(entryWallR);

const entryWallTop = new THREE.Mesh(new THREE.BoxGeometry(28, 6.0, 0.36), entryWallMat);
entryWallTop.position.set(0, 8.65, -0.16);
entryWallTop.receiveShadow = true;
wallEnvGroup.add(entryWallTop);

// 2. 厚實深炭鋼製三面立體門框（左、右、頂三側完整包覆大門！）
const doorFrameMat = new THREE.MeshPhysicalMaterial({
  color: 0x24272c,
  bumpMap: powderCoat.bump,
  bumpScale: 0.010,
  roughness: 0.44,
  metalness: 0.72,
  clearcoat: 0.16
});
const frameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.42, 10.6, 0.46), doorFrameMat);
frameLeft.position.set(-3.98, 0.55, -0.08);
frameLeft.receiveShadow = true;
wallEnvGroup.add(frameLeft);

const frameRight = new THREE.Mesh(new THREE.BoxGeometry(0.42, 10.6, 0.46), doorFrameMat);
frameRight.position.set(3.98, 0.55, -0.08);
frameRight.receiveShadow = true;
wallEnvGroup.add(frameRight);

const frameTop = new THREE.Mesh(new THREE.BoxGeometry(8.38, 0.42, 0.46), doorFrameMat);
frameTop.position.set(0, 5.66, -0.08);
frameTop.receiveShadow = true;
wallEnvGroup.add(frameTop);

// 3. 髮絲拉絲槍灰防盜鋼大門主門板（燈箱直接磁吸在這片真實金屬大門上！）
const blackSteelMat = new THREE.MeshPhysicalMaterial({
  map: brushedSteelPBR.colTex,
  bumpMap: brushedSteelPBR.bumpTex,
  bumpScale: 0.013,
  roughnessMap: brushedSteelPBR.roughTex,
  color: 0x5c636e,
  roughness: 0.42,
  metalness: 0.84,
  clearcoat: 0.16,
  clearcoatRoughness: 0.38
});
const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(7.52, 10.2, 0.24), blackSteelMat);
doorLeaf.position.set(0, 0.38, -0.12);
doorLeaf.receiveShadow = true;
wallEnvGroup.add(doorLeaf);

// 門板建築線條凹槽裝飾框（讓大門具有現代精品防盜門的建築比例！）
const trimMat = new THREE.MeshPhysicalMaterial({ color: 0x202328, metalness: 0.78, roughness: 0.35 });
const doorGrooveTop = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.045, 0.025), trimMat);
doorGrooveTop.position.set(0, 4.78, 0.004);
wallEnvGroup.add(doorGrooveTop);

const doorGrooveMid = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.045, 0.025), trimMat);
doorGrooveMid.position.set(0, -1.15, 0.004);
wallEnvGroup.add(doorGrooveMid);

const doorGrooveL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 5.98, 0.025), trimMat);
doorGrooveL.position.set(-3.2, 1.82, 0.004);
wallEnvGroup.add(doorGrooveL);

const doorGrooveR = new THREE.Mesh(new THREE.BoxGeometry(0.045, 5.98, 0.025), trimMat);
doorGrooveR.position.set(3.2, 1.82, 0.004);
wallEnvGroup.add(doorGrooveR);

// 4. 門上黃銅／拉絲銀貓眼（Peephole，高度 4.25，一眼強化「真實公寓大門」印象！）
const steelBevelMat = new THREE.MeshPhysicalMaterial({ color: 0xbac2ce, metalness: 0.94, roughness: 0.18, clearcoat: 0.35 });
const peepholeRing = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.06, 28), steelBevelMat);
peepholeRing.rotation.x = Math.PI / 2;
peepholeRing.position.set(0, 4.18, 0.02);
wallEnvGroup.add(peepholeRing);

const peepholeLens = new THREE.Mesh(
  new THREE.CircleGeometry(0.072, 24),
  new THREE.MeshPhysicalMaterial({ color: 0x06080c, roughness: 0.06, metalness: 0.1, clearcoat: 1.0 })
);
peepholeLens.position.set(0, 4.18, 0.052);
wallEnvGroup.add(peepholeLens);

// 5. 現代智能電子密碼門鎖＋人體工學水平門把（左側 x = -2.62，與右側兩顆燈箱完美錯開！）
const lockGroup = new THREE.Group();
lockGroup.position.set(-2.62, 0.45, 0.02);

const lockChassis = new THREE.Mesh(
  new RoundedBoxGeometry(0.46, 1.72, 0.12, 3, 0.04),
  new THREE.MeshPhysicalMaterial({ color: 0x16181c, metalness: 0.72, roughness: 0.28, clearcoat: 0.55 })
);
lockChassis.castShadow = true;
lockGroup.add(lockChassis);

const lockKeypad = new THREE.Mesh(
  new THREE.PlaneGeometry(0.36, 0.78),
  new THREE.MeshBasicMaterial({ map: smartLockTex })
);
lockKeypad.position.set(0, 0.36, 0.063);
lockGroup.add(lockKeypad);

const handleSteelMat = new THREE.MeshPhysicalMaterial({
  color: 0xcbd2dc,
  metalness: 0.92,
  roughness: 0.20,
  clearcoat: 0.32
});
const handleStem = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.22, 20), handleSteelMat);
handleStem.rotation.x = Math.PI / 2;
handleStem.position.set(0, -0.34, 0.14);
lockGroup.add(handleStem);

const handleGrip = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.095, 0.065, 3, 0.025), handleSteelMat);
handleGrip.position.set(0.30, -0.34, 0.24);
handleGrip.castShadow = true;
lockGroup.add(handleGrip);
wallEnvGroup.add(lockGroup);

// 6. 底部玄關門檻石材與地坪
const entryFloor = new THREE.Mesh(
  new THREE.BoxGeometry(26, 0.30, 8.0),
  new THREE.MeshStandardMaterial({ color: 0x201e1c, roughness: 0.68, metalness: 0.08 })
);
entryFloor.position.set(0, -4.65, 2.8);
entryFloor.receiveShadow = true;
wallEnvGroup.add(entryFloor);

// 7. Apple MagSafe 級柔和磁吸定位投影框（懸浮時柔和投影在鐵門上）＋柔邊金屬衝擊光波（貼合瞬間！）
function makeSoftWavePlane(tex, w, h) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      map: tex,
      color: 0xffe4b8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  m.position.z = 0.014;
  wallEnvGroup.add(m);
  return m;
}
const snapHaloW = makeSoftWavePlane(softBloomWaveTex, 3.2, 4.6);
const snapHaloB = makeSoftWavePlane(softBloomWaveTex, 3.2, 4.6);

// 懸浮定位磁吸目標光框（柔邊發光矩形投影，取代突兀的多邊形大圓環！）
function makeFluxGroup() {
  const g = new THREE.Group();
  const target = new THREE.Mesh(
    new THREE.PlaneGeometry(0.96 * 1.48, 3.24 * 1.20),
    new THREE.MeshBasicMaterial({
      map: softRectGlowTex,
      color: 0xffe4b8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  g.add(target);
  wallEnvGroup.add(g);
  return { group: g, target };
}
const fluxW = makeFluxGroup();
const fluxB = makeFluxGroup();

function makeSnapRing() {
  return makeSoftWavePlane(softRectGlowTex, 0.96 * 1.42, 3.24 * 1.18);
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

  tempW: 1.0,
  tempB: 1.0,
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

  // 真實物理 5 顆 LED 燈珠透射倍率（深夜下班辦公桌中發光更飽滿清晰！）
  lamp.frontMat.emissive.copy(emis);
  lamp.frontMat.emissiveIntensity = g * (isWhite ? 2.28 : 2.85);

  // 厚乳白半透壓克力側面溫潤透光（清漆亮邊＋內部 LED 漫射）
  lamp.capMat.emissive.copy(emis);
  lamp.capMat.emissiveIntensity = g * (isWhite ? 0.86 : 0.72);

  // 燈箱自身點光源照亮深夜辦公桌實木紋理、鍵盤與電腦底座（貼上拉絲金屬牆時柔化點光源強度，消除小白點！）
  lamp.lampLight.color.copy(col);
  lamp.lampLight.intensity = g * (isWhite ? 14.8 : 12.6) * (1 - S.wallBlend * 0.78);

  // 實木桌接觸陰影（抬離桌面或轉場門框時自然淡出）
  const onDesk = Math.max(0, 1 - S.wallBlend * 1.4) * Math.max(0, 1 - lamp.root.position.y * 2.4);
  lamp.deskAOMat.opacity = onDesk * 0.92;
  lamp.deskAO.visible = lamp.deskAOMat.opacity > 0.01;

  // 實木桌柔和自然光暈（在深夜辦公桌上明顯照亮桌墊與木紋，無硬邊！）
  lamp.deskReflMat.color.copy(col);
  lamp.deskReflMat.opacity = g * onDesk * (isWhite ? 0.42 : 0.32);
  lamp.deskRefl.visible = lamp.deskReflMat.opacity > 0.008;
  lamp.deskRefl.rotation.z = -lamp.pivot.rotation.y;

  // 磁吸鋼框專用緊密接觸陰影 & 細長邊緣溢光（靠牆貼合才亮起，貼合瞬間更絢麗擴散！）
  const onWall = S.wallBlend * Math.max(0, 1 - Math.abs(lamp.root.position.z) * 1.4);
  lamp.wallAOMat.opacity = onWall * 0.90;
  lamp.wallAO.visible = lamp.wallAOMat.opacity > 0.01;
  lamp.wallSpillMat.color.copy(col);
  lamp.wallSpillMat.opacity = g * onWall * ((isWhite ? 0.36 : 0.30) + S.snapPulse * 0.28);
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
  [67, '05', '背面磁鐵', 4],
  [76, '05', 'USB-C 充電', 5],
  [84, '06', '磁吸瞬貼', 6],
  [95, '07', '親手試玩', 7]
];

// SHOPLINE 內嵌分頁對應之時間軸秒數（0..100）
const EMBED_TARGETS = [
  { t: 0,    label: '雙款' },
  { t: 15.6, label: '點按開燈' },
  { t: 29.8, label: '三段色溫' },
  { t: 46.8, label: '長按調光' },
  { t: 71.0, label: '背面磁鐵' },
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
    tempW: 1.0,
    tempB: 1.0,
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

  // ── 04. 深夜下班實木辦公桌（真實比例放在螢幕與辦公桌兩旁，散發 2800K 暖黃微光！） ──
  show('#p-desk', 56.5, 2.1);
  tl.to(S, {
    camAz: -0.22, camY: mob ? 2.25 : 2.55, camR: mob ? 14.4 : 11.4, lookX: 0, lookY: 1.62,
    wallBlend: 0, roomMood: 0.88, snapPulse: 0, detailLight: 0,
    wX: mob ? -1.78 : -2.18, wY: 0, wZ: -0.52, wRotY: 0.32, wRotX: 0, wScale: 0.56,
    bX: mob ? 1.88 : 2.38, bY: 0, bZ: -0.52, bRotY: -0.34, bRotX: 0, bScale: 0.56,
    brightW: 1.0, brightB: 1.0, tempW: 2.0, tempB: 2.0,
    duration: 4.0, ease: E
  }, 56.0)
    .to(S, { camAz: 0.18, camY: mob ? 2.1 : 2.32, duration: 4.8, ease: 'sine.inOut' }, 60.2);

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

  // ── 06. 強磁吸附瞬貼演繹（真實玄關鐵大門＋電子鎖＋貓眼：3/4 側角懸浮定位 → 強磁「啪！」一貼即穩！） ──
  show('#p-magnet', 85.6, 2.0);
  // 階段 1：完整玄關鐵大門就位，雙燈箱懸浮在鐵大門前方，門上浮現柔和磁吸定位光框
  tl.to(S, {
    wallBlend: 1, roomMood: 0.60, detailLight: 0, snapPulse: 0,
    wX: mob ? -0.32 : 0.25, wY: mob ? 0.85 : 0.56, wZ: 1.28, wRotY: 0.34, wRotX: 0.06, wScale: mob ? 0.72 : 0.80,
    bX: mob ? 0.92 : 1.72, bY: mob ? 0.62 : 0.32, bZ: 1.40, bRotY: 0.24, bRotX: 0.06, bScale: mob ? 0.72 : 0.80,
    brightW: 0.98, brightB: 0.98, tempW: 2.0, tempB: 0.0,
    camAz: -0.42, camY: 2.05, camR: mob ? 17.5 : 13.8, lookX: mob ? -0.45 : -0.35, lookY: mob ? 1.48 : 1.98,
    duration: 2.8, ease: 'power2.out'
  }, 83.8)
    // 階段 2：強磁引力瞬吸貼合防盜鐵大門（俐落吸附＋柔邊金屬衝擊光波！）
    .to(S, {
      wZ: 0, wRotY: 0, wRotX: 0,
      bZ: 0, bRotY: 0, bRotX: 0,
      snapPulse: 1,
      camR: mob ? 16.9 : 13.3,
      duration: 0.78, ease: 'power4.in'
    }, 86.75)
    .to(S, { snapPulse: 0, camR: mob ? 17.2 : 13.6, duration: 1.65, ease: 'power2.out' }, 87.55)
    // 階段 3：穩固貼合後緩慢電影環繞，完整呈現防盜鐵大門、電子鎖、貓眼與雙燈箱！
    .to(S, { camAz: -0.14, camR: mob ? 16.4 : 13.0, duration: 4.5, ease: 'sine.inOut' }, 88.4);

  hide('#p-magnet', 93.2, 1.8);

  // ── 07. 最後深夜辦公桌情境 × 自由互動體驗台（真實比例置於桌邊，暖黃光點亮靜謐辦公室！） ──
  show('#p-play', 95.5, 2.0);
  tl.to(S, {
    wallBlend: 0, roomMood: 0.86, snapPulse: 0, detailLight: 0,
    camAz: -0.14, camY: mob ? 2.15 : 2.42, camR: mob ? 14.4 : 11.4, lookX: 0, lookY: 1.62,
    wX: mob ? -1.78 : -2.18, wY: 0, wZ: -0.52, wRotY: 0.32, wRotX: 0, wScale: 0.58,
    bX: mob ? 1.88 : 2.38, bY: 0, bZ: -0.52, bRotY: -0.34, bRotX: 0, bScale: 0.58,
    brightW: 1.0, brightB: 1.0, tempW: 2.0, tempB: 2.0,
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

  const isDesk = S.pgScene === 'desk';
  gsap.to(S, {
    camAz: isMagnet ? -0.22 : (isDesk ? -0.14 : 0),
    camY: isUsbc ? 1.38 : (isBack ? 2.1 : (isDesk ? (mob ? 2.15 : 2.42) : (mob ? 2.05 : 2.28))),
    camR: isUsbc ? (mob ? 8.8 : 6.8) : (isMagnet ? (mob ? 17.0 : 13.4) : (isDesk ? (mob ? 14.4 : 11.4) : (mob ? 10.6 : 8.6))),
    lookX: isMagnet ? -0.25 : 0,
    lookY: isUsbc ? 1.48 : (isMagnet ? 1.92 : (isDesk ? 1.62 : 1.50)),
    wallBlend: isMagnet ? 1 : 0,
    roomMood: isMagnet ? 0.60 : (isDesk ? 0.86 : 0.35),
    detailLight: (isBack || isUsbc) ? 1 : 0,
    wX: isMagnet ? (both ? 0.25 : 0.85) : (isDesk ? (both ? (mob ? -1.78 : -2.18) : (mob ? 1.75 : 2.25)) : 0),
    wY: liftY + (isMagnet && both ? 0.30 : (isDesk ? 0 : (isUsbc ? 0 : 0.18))),
    wZ: isDesk ? -0.52 : 0,
    wRotY: isBack ? Math.PI - 0.18 : (isDesk ? (both ? 0.32 : -0.30) : rotYBase),
    wRotX: rotXBase,
    wScale: S.pgVariant === 'black' ? 0.001 : (isMagnet ? 0.80 : (isDesk ? 0.58 : 1)),
    bX: isMagnet ? (both ? 1.72 : 0.85) : (isDesk ? (both ? (mob ? 1.88 : 2.38) : (mob ? 1.75 : 2.25)) : 0),
    bY: liftY + (isMagnet && both ? 0.06 : (isDesk ? 0 : (isUsbc ? 0 : 0.18))),
    bZ: isDesk ? -0.52 : 0,
    bRotY: isBack ? Math.PI + 0.18 : (isDesk ? -0.34 : (both && !isMagnet ? -0.22 : rotYBase)),
    bRotX: rotXBase,
    bScale: S.pgVariant === 'white' ? 0.001 : (isMagnet ? 0.80 : (isDesk ? 0.58 : 1)),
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

  // 深夜下班靜謐辦公桌氛圍（環境降暗、純暖自然調無冷色，讓 4200K 燈箱發光成為桌面唯一主角！）
  const mood = clamp01(S.roomMood);
  scene.background.copy(BG_DAY).lerp(BG_TWILIGHT, mood);
  scene.fog.color.copy(scene.background);
  scene.fog.density = lerp(0.024, 0.032, mood);
  scene.environmentIntensity = lerp(0.56, 0.36, mood);
  hemiLight.intensity = lerp(0.11, 0.06, mood);
  windowRectLight.intensity = lerp(0.95, 0.45, mood);
  windowKeyLight.intensity = lerp(1.05, 0.52, mood);
  rimLight.intensity = lerp(0.92, 0.62, mood);
  studioBackWallMat.color.setRGB(lerp(0.13, 0.07, mood), lerp(0.11, 0.06, mood), lerp(0.095, 0.05, mood));
  deskMat.color.setRGB(lerp(0.40, 0.25, mood), lerp(0.31, 0.19, mood), lerp(0.24, 0.15, mood));
  slatMat.color.setRGB(lerp(0.10, 0.055, mood), lerp(0.08, 0.045, mood), lerp(0.068, 0.038, mood));

  deskEnvGroup.visible = S.wallBlend < 0.96;
  deskEnvGroup.position.y = -S.wallBlend * 3.8;
  wallWashSpot.intensity = (1 - S.wallBlend) * lerp(10.5, 4.8, mood);
  magnetSpot.intensity = S.wallBlend * 28;

  wallEnvGroup.visible = S.wallBlend > 0.02;
  if (wallEnvGroup.visible) {
    const targetWallZ = -(BODY_D / 2 + CAP_D / 2) - 0.014;
    wallEnvGroup.position.z = lerp(-6.5, targetWallZ, S.wallBlend);

    // 1. 磁吸懸浮期間的柔和矩形定位投影（在鐵大門表面柔和呼吸，取代醜陋塑膠大圓環！）
    const updateFlux = (flux, lx, ly, lz, sc, col) => {
      const gap = clamp01((lz - 0.06) / 1.25);
      flux.group.visible = gap > 0.02 && S.wallBlend > 0.55;
      if (!flux.group.visible) return;
      flux.group.position.set(lx, ly + H * 0.5 * sc, 0.015);
      const pulse = 1 + Math.sin(time * 4.2) * 0.035;
      flux.target.scale.setScalar(sc * (0.94 + gap * 0.14) * pulse);
      flux.target.material.color.copy(col);
      flux.target.material.opacity = gap * 0.58 * S.wallBlend;
    };
    updateFlux(fluxW, S.wX, S.wY, S.wZ, S.wScale, tmpColorW);
    updateFlux(fluxB, S.bX, S.bY, S.bZ, S.bScale, tmpColorB);

    // 2. 磁吸貼合瞬間的柔邊金屬衝擊光波（全羽化漸層，無任何多邊形硬邊！）
    const sp = S.snapPulse;
    const waveScale = 0.72 + (1 - sp) * 1.15;

    snapRingW.position.set(S.wX, S.wY + H * 0.5 * S.wScale, 0.018);
    snapRingW.scale.setScalar(S.wScale * (1.02 + (1 - sp) * 0.18));
    snapRingW.material.opacity = sp * 0.78 * S.wallBlend;
    snapRingW.material.color.copy(tmpColorW);

    snapHaloW.position.set(S.wX, S.wY + H * 0.5 * S.wScale, 0.014);
    snapHaloW.scale.setScalar(S.wScale * waveScale);
    snapHaloW.material.opacity = sp * 0.52 * S.wallBlend;
    snapHaloW.material.color.copy(tmpColorW);

    snapRingB.position.set(S.bX, S.bY + H * 0.5 * S.bScale, 0.018);
    snapRingB.scale.setScalar(S.bScale * (1.02 + (1 - sp) * 0.18));
    snapRingB.material.opacity = sp * 0.78 * S.wallBlend;
    snapRingB.material.color.copy(tmpColorB);

    snapHaloB.position.set(S.bX, S.bY + H * 0.5 * S.bScale, 0.014);
    snapHaloB.scale.setScalar(S.bScale * waveScale);
    snapHaloB.material.opacity = sp * 0.52 * S.wallBlend;
    snapHaloB.material.color.copy(tmpColorB);
  }

  sampleTempColor(S.tempW, tmpColorW, tmpEmisW);
  sampleTempColor(S.tempB, tmpColorB, tmpEmisB);
  const gW = whiteLamp.root.visible ? S.brightW * S.introMulW : 0;
  const gB = blackLamp.root.visible ? S.brightB * S.introMulB : 0;
  const maxGlow = Math.max(gW, gB);

  applyLampLight(whiteLamp, gW, tmpColorW, tmpEmisW, time, S.activeLamp === 'white');
  applyLampLight(blackLamp, gB, tmpColorB, tmpEmisB, time, S.activeLamp === 'black');

  // 實拍鏡頭柔和微光暈（深夜辦公桌自然光暈更明顯飽滿！）
  bloomPass.strength = 0.04 + maxGlow * 0.27;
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
