import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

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
// Khronos PBR Neutral：保留燈箱 2800K/4200K/6000K 原本色相與飽和（AgX 會把畫面洗成偏灰、暖光發白）
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const BG_DAY = new THREE.Color('#0d0b0a');
const BG_TWILIGHT = new THREE.Color('#070605');
scene.background = BG_DAY.clone();
scene.fog = new THREE.FogExp2(0x0d0b0a, 0.026);

const camera = new THREE.PerspectiveCamera(27, window.innerWidth / window.innerHeight, 0.08, 70);
// 手機鏡頭是照直長的畫面（約 402×874）設計的。畫面比這個矮時（例如商品頁 3:4 的框），
// 把鏡頭拉近一些，燈箱才不會跟著框變小；最多拉近到原本的 MOB_ZOOM_MAX 倍
const MOB_ASPECT = 402 / 874;
let MOB_ZOOM_MAX = 1.3;
let camZoomK = 1; // 1 = 不拉近；越小拉得越近
function fitCameraFov() {
  const a = window.innerWidth / window.innerHeight;
  camZoomK = isMobile() && a > MOB_ASPECT ? Math.max(1 / MOB_ZOOM_MAX, MOB_ASPECT / a) : 1;
  camera.aspect = a;
  applyCameraZoom(0);
}
// relax：0 = 照 camZoomK 拉近；1 = 不拉近（冰箱那幕兩盞燈上下疊著比較高，要看得完整）
function applyCameraZoom(relax) {
  const k = camZoomK + (1 - camZoomK) * relax;
  const fov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(27 / 2)) * k) * 180 / Math.PI;
  if (Math.abs(fov - camera.fov) < 1e-4 && relax !== 0) return;
  camera.fov = fov;
  camera.updateProjectionMatrix();
}
fitCameraFov();
camera.position.set(0, 2.1, 11.4);

const rt = new THREE.WebGLRenderTarget(
  window.innerWidth * getDpr(),
  window.innerHeight * getDpr(),
  // 手機也開 4x 多重取樣抗鋸齒：iPhone 的 GPU 做 MSAA 幾乎零成本，燈箱圓角與字框邊緣不再鋸齒閃爍
  { type: THREE.HalfFloatType, samples: 4 }
);
// 景深要讀深度：同一張畫面順便存下深度貼圖（多重取樣解析時一起複製，不多畫一次場景）
rt.depthTexture = new THREE.DepthTexture(rt.width, rt.height);
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.22,
  0.85,
  0.95  // 半徑放大讓各層光暈混得平順，像相機拍到的柔和光暈，不會一層一層有邊
);
// 攝影景深：焦點上的燈箱清楚，螢幕與牆面像相機拍的一樣柔焦（真實感最大的來源）
// 手機也跑得動：模糊只在 1/4 解析度做（像素量 1/16），最後依深度把清楚與模糊畫面混合
class SoftDofPass extends Pass {
  constructor() {
    super();
    const mkRT = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.rtA = mkRT();
    this.rtB = mkRT();
    const vs = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
    const mkQuad = (uniforms, fs) => new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms, vertexShader: vs, fragmentShader: fs, depthTest: false, depthWrite: false
    }));
    // 景深共用：深度轉成「模糊程度」（對焦的燈箱 = 0，後面的螢幕、牆 → 1）
    const COC = `#include <packing>
      uniform sampler2D tDepth; uniform float uNear; uniform float uFar; uniform float uFocus; uniform float uDof;
      float cocAt(vec2 uv) {
        float z = -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar);
        float dz = z - uFocus;
        // 燈箱整支（含特寫時斜放的長度）都在清楚範圍內；後方螢幕與牆面慢慢柔化，前景柔化較快
        // uDof：跟拍飛行時背景更早、更快失焦（0 = 平常）
        return dz > 0.0 ? smoothstep(mix(1.4, 0.5, uDof), mix(1.4 + 0.35 * uFocus, 0.6 + 0.1 * uFocus, uDof), dz) : smoothstep(1.4, 1.4 + 0.2 * uFocus, -dz);
      }`;
    const shared = { tDepth: { value: null }, uNear: { value: 0.1 }, uFar: { value: 100 }, uFocus: { value: 10 }, uDof: { value: 0 } };
    // 縮小時只收「本來就該模糊」的背景像素：清楚的燈箱不會被抹進背景，
    // 否則燈旁邊會出現好幾個硬邊的燈影（使用者看到的方框光暈）
    this.down = mkQuad(
      { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2() }, ...shared },
      /* glsl */`uniform sampler2D tDiffuse; uniform vec2 uTexel; varying vec2 vUv;
      ${COC}
      vec4 tap(vec2 uv) { float w = cocAt(uv); return vec4(texture2D(tDiffuse, uv).rgb * w, w); }
      void main() {
        gl_FragColor = 0.25 * (tap(vUv + vec2(-uTexel.x, -uTexel.y)) + tap(vUv + vec2(uTexel.x, -uTexel.y))
          + tap(vUv + vec2(-uTexel.x, uTexel.y)) + tap(vUv + uTexel));
      }`
    );
    this.blur = mkQuad(
      { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2() } },
      /* glsl */`uniform sampler2D tDiffuse; uniform vec2 uDir; varying vec2 vUv;
      void main() {
        vec4 c = texture2D(tDiffuse, vUv) * 0.2270270;
        c += (texture2D(tDiffuse, vUv + uDir * 1.3846154) + texture2D(tDiffuse, vUv - uDir * 1.3846154)) * 0.3162162;
        c += (texture2D(tDiffuse, vUv + uDir * 3.2307692) + texture2D(tDiffuse, vUv - uDir * 3.2307692)) * 0.0702703;
        gl_FragColor = c;
      }`
    );
    this.comp = mkQuad(
      { tDiffuse: { value: null }, tBlur: { value: null }, uStrength: { value: 1 }, ...shared },
      /* glsl */`uniform sampler2D tDiffuse; uniform sampler2D tBlur; uniform float uStrength;
      varying vec2 vUv;
      ${COC}
      void main() {
        vec4 sharp = texture2D(tDiffuse, vUv);
        vec4 b = texture2D(tBlur, vUv);
        // 模糊畫面只含背景：除回權重得到背景本身的顏色；附近沒有背景時就用清楚畫面
        vec3 soft = b.a > 0.002 ? b.rgb / b.a : sharp.rgb;
        float coc = cocAt(vUv) * smoothstep(0.0, 0.08, b.a);
        gl_FragColor = vec4(mix(sharp.rgb, soft, coc * uStrength), sharp.a);
      }`
    );
  }
  setSize(w, h) {
    const qw = Math.max(1, Math.round(w / 4));
    const qh = Math.max(1, Math.round(h / 4));
    this.rtA.setSize(qw, qh);
    this.rtB.setSize(qw, qh);
    this.down.material.uniforms.uTexel.value.set(1 / w, 1 / h);
  }
  render(renderer, writeBuffer, readBuffer) {
    this.down.material.uniforms.tDiffuse.value = readBuffer.texture;
    this.down.material.uniforms.tDepth.value = readBuffer.depthTexture;
    renderer.setRenderTarget(this.rtA);
    this.down.render(renderer);
    const bu = this.blur.material.uniforms;
    const spread = 1.5;
    for (let i = 0; i < 2; i++) {
      bu.tDiffuse.value = this.rtA.texture;
      bu.uDir.value.set((spread + this.travel) / this.rtA.width, this.travel * 0.26 / this.rtA.height);
      renderer.setRenderTarget(this.rtB);
      this.blur.render(renderer);
      bu.tDiffuse.value = this.rtB.texture;
      bu.uDir.value.set(0, spread / this.rtA.height);
      renderer.setRenderTarget(this.rtA);
      this.blur.render(renderer);
    }
    const cu = this.comp.material.uniforms;
    cu.tDiffuse.value = readBuffer.texture;
    cu.tBlur.value = this.rtA.texture;
    cu.tDepth.value = readBuffer.depthTexture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.comp.render(renderer);
  }
}
const dofPass = new SoftDofPass();
dofPass.travel = 0;
dofPass.comp.material.uniforms.uNear.value = camera.near;
dofPass.comp.material.uniforms.uFar.value = camera.far;
composer.addPass(dofPass);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// Apple 產品片級最終調色：輕 S 曲線壓深黑位、柔和暗角聚焦主角、動態抖色消除暗部色階斷層
const gradePass = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.31 },
    uContrast: { value: 0.16 },
    uGrain: { value: 0.009 }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uContrast;
    uniform float uGrain;
    varying vec2 vUv;
    // 不用 sin 的雜訊（手機 GPU 算 sin 大數字會出現一圈一圈的紋路）
    float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      // 在輸出解析度回補筆畫對比，限制高反差邊緣的亮邊。
      vec2 px = 1.0 / vec2(textureSize(tDiffuse, 0));
      vec3 avg = 0.25 * (texture2D(tDiffuse, vUv + px).rgb + texture2D(tDiffuse, vUv - px).rgb
        + texture2D(tDiffuse, vUv + vec2(px.x, -px.y)).rgb + texture2D(tDiffuse, vUv + vec2(-px.x, px.y)).rgb);
      c += clamp((c - avg) * 0.32, -0.035, 0.035);
      c = clamp(c, 0.0, 1.0);
      // 以亮度為基準的柔和 S 曲線：暗部更深、亮部保留，不改色相
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float s = l * l * (3.0 - 2.0 * l);
      float k = mix(1.0, s / max(l, 1e-4), uContrast * (1.0 - smoothstep(0.75, 1.0, l)));
      c *= k;
      // 橢圓柔邊暗角（中央完全不動）
      vec2 d = (vUv - 0.5) * vec2(1.0, 0.82);
      float v = smoothstep(0.30, 0.82, length(d) * 1.18);
      c *= 1.0 - uVignette * v;
      // 抖色（±0.75/255）：消除深暗漸層的色帶
      // 整支片統一的影調：暗部帶一點點暖（不偏藍），亮部保持乾淨
      c *= mix(vec3(1.0), vec3(1.018, 1.0, 0.972), 1.0 - smoothstep(0.0, 0.45, l));
      c += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * (1.5 / 255.0);
      float lg = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c += (hash(gl_FragCoord.xy * 1.37 + fract(uTime * 1.37) * 97.0) - 0.5) * uGrain * (1.0 - 0.7 * lg);
      gl_FragColor = vec4(c, 1.0);
    }
  `
});
composer.addPass(gradePass);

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

  // 產品棚拍細長硬條燈：在圓角倒角與壓克力清漆上拉出俐落的連續亮邊線（Apple 產品頁招牌質感）
  const addStrip = (w, h, mul, pos, look = [0, 1.6, 0]) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff3e2).multiplyScalar(mul), side: THREE.DoubleSide })
    );
    m.position.set(...pos);
    m.lookAt(...look);
    envScene.add(m);
  };
  addStrip(0.55, 14, 7.5, [-7.4, 3.6, 2.2]);
  addStrip(0.45, 14, 6.0, [7.2, 3.6, 1.2]);
  addStrip(9.0, 0.5, 5.0, [0, 10.2, 3.6]);
  // 主體後方兩側背光條：側面斜角反射到它，形成與深色背景分離的細亮輪廓（rim light）
  addStrip(0.7, 12, 6.5, [-5.2, 3.4, -7.5]);
  addStrip(0.7, 12, 6.5, [5.2, 3.4, -7.5]);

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

const studioEnvTex = createPhotorealStudioEnv(renderer);

// 鐵大門專屬反射環境：門板正前方一大片由上而下漸暗的柔光牆，金屬拉絲才有東西可反射
// （只給門板用，燈箱正面不會被這片大光洗白；一次性預算，不影響每格效能）
function createDoorEnv(gl) {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0a0908);
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#8a8278');
  grd.addColorStop(0.45, '#3a3631');
  grd.addColorStop(1, '#0d0c0b');
  g.fillStyle = grd;
  g.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const card = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
  card.position.set(0, 3, 9);
  card.lookAt(0, 3, 0);
  envScene.add(card);
  const pmrem = new THREE.PMREMGenerator(gl);
  const envTex = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();
  tex.dispose();
  return envTex;
}
const doorEnvTex = createDoorEnv(renderer);
scene.environment = studioEnvTex;
scene.environmentIntensity = 0.72;

// Apple Chiaroscuro 多層布光：主側光真實柔邊陰影 + 絲綢條燈 + 冷調輪廓切邊
const hemiLight = new THREE.HemisphereLight(0xf3eee6, 0x241a12, 0.18);
// 白天棚拍的暖白補光 → 夜裡換成中性白（暖色只留給燈箱）
const AMB_WARM = new THREE.Color(0xfff4e4);
const AMB_NEUTRAL = new THREE.Color(0xf0eeeb);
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
// 移到門外左上方掠射：拉出拉絲紋理，且燈泡倒影落在畫面外（不再出現門上的白圓點）
magnetSpot.position.set(-7.5, 7.2, 2.6);
magnetSpot.target.position.set(0.8, 1.7, -0.1);
scene.add(magnetSpot);
scene.add(magnetSpot.target);

const detailKeyLight = new THREE.DirectionalLight(0xfff9ef, 0);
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

// 白色柔光貼圖：iPhone 的 Safari 畫漸層時會在紅綠藍各自加抖色，光暈上就出現彩色雜點。
// 畫完後把顏色統一改回純白、只留透明度，雜點就不會帶顏色。
function whiteGlowTex(c) {
  const g = c.getContext('2d');
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = 255; }
  g.putImageData(img, 0, 0);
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
  return whiteGlowTex(c);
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
  return whiteGlowTex(c);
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
  return whiteGlowTex(c);
}

function makeSoftBlobTex() {
  // 貼上瞬間的柔光：中間亮、往外慢慢淡掉，沒有任何圈線
  const s = 256;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0.0, 'rgba(255,255,255,0.55)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.3)');
  grd.addColorStop(0.7, 'rgba(255,255,255,0.08)');
  grd.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  return whiteGlowTex(c);
}

function makeHandNoteTex({ w = 256, h = 336, bg = '#f5efe2', ink = 'rgba(78, 64, 54, 0.85)', rows = [70, 118, 166, 214, 262], lens = [0.62, 0.48, 0.7, 0.4, 0.55], heart = true, seed = 611 } = {}) {
  // 手寫便條：只畫鉛筆筆跡、不放真的文字（任何裝置字型都一樣，不會變成方塊）
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  const rand = mulberry32(seed);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(120, 100, 80, ${0.025 + rand() * 0.035})`;
    g.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1);
  }
  g.strokeStyle = ink;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = 3.2 * (w / 256);
  const x0 = w * 0.13;
  rows.forEach((y0, r) => {
    let x = x0;
    const xEnd = x0 + (w - x0 * 2) * lens[r];
    g.beginPath();
    g.moveTo(x, y0);
    while (x < xEnd) {
      const step = (8 + rand() * 9) * (w / 256);
      g.quadraticCurveTo(x + step * 0.5, y0 + (rand() - 0.5) * 16 * (w / 256), x + step, y0 + (rand() - 0.5) * 4);
      x += step;
      if (rand() < 0.12) { x += 10 * (w / 256); g.moveTo(x, y0); }
    }
    g.stroke();
  });
  if (heart) {
    // 小愛心塗鴉（官網暖棕色系）
    g.strokeStyle = 'rgba(179, 112, 86, 0.9)';
    g.lineWidth = 3 * (w / 256);
    const hx = w * 0.76; const hy = h * 0.89; const k = w / 256;
    g.beginPath();
    g.moveTo(hx, hy + 10 * k);
    g.bezierCurveTo(hx - 18 * k, hy - 2 * k, hx - 10 * k, hy - 16 * k, hx, hy - 6 * k);
    g.bezierCurveTo(hx + 10 * k, hy - 16 * k, hx + 18 * k, hy - 2 * k, hx, hy + 10 * k);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}

function makeFramePhotoTex() {
  // 小相框裡的照片：暖色海邊夕陽（色系取自官網奶油白與暖棕，沒有冷藍）
  const w = 128; const h = 168;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0, '#e9b98f');
  sky.addColorStop(1, '#f6e2c4');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h * 0.62);
  g.fillStyle = '#fff4dc';
  g.beginPath(); g.arc(w * 0.62, h * 0.5, 13, 0, Math.PI * 2); g.fill();
  const sea = g.createLinearGradient(0, h * 0.62, 0, h * 0.8);
  sea.addColorStop(0, '#c99a74');
  sea.addColorStop(1, '#a8805f');
  g.fillStyle = sea;
  g.fillRect(0, h * 0.62, w, h * 0.18);
  g.fillStyle = '#dcc09b';
  g.fillRect(0, h * 0.8, w, h * 0.2);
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
const softBloomWaveTex = makeSoftBlobTex();

const deskMatPBR = makeDeskMatPBR();

const deskPBR = makeWalnutDeskPBR();
const doorPBR = makeWalnutDoorPBR();
const plasterPBR = makePlasterWallPBR();
const absGrain = makeMicroGrainMaps(256, 20, 146, 4, 10);
const powderCoat = makeMicroGrainMaps(256, 48, 112, 8, 12);
const contactAOTex = makeContactAOTexture();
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
    map: loadSRGB('./assets/front_white.webp?v=15'),
    emissive: loadSRGB('./assets/emissive_white.webp?v=17')
  },
  black: {
    map: loadSRGB('./assets/front_black.webp?v=15'),
    emissive: loadSRGB('./assets/emissive_black.webp?v=17')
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
  bumpScale: 0.035, // 木紋凹凸加深：燈光倒影會沿木紋碎成一條條（實拍 IMG_6599）
  color: 0xe6d6c2,
  roughness: 0.61,
  metalness: 0.02,
  clearcoat: 0.23,
  // 實拍橡木桌的燈光倒影是散開的柔光，不是清楚的長方形：亮漆層霧一點
  clearcoatRoughness: 0.43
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
// 只留左側格柵：右後方是放燈的桌角，留一面素色牆，燈光由亮到暗的變化才看得清楚
for (const side of [-1]) {
  for (let i = 0; i < 12; i++) {
    const slat = new THREE.Mesh(slatGeo, slatMat);
    slat.position.set(side * (4.4 + i * 0.38), 6.2, -5.16);
    slat.receiveShadow = true;
    slat.name = `bk_hslat_${i}`; // 開場烘焙用的固定名字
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
kbGroup.scale.setScalar(1.19); // 換成實際鍵盤大小（約 28 × 10 公分）
deskEnvGroup.add(kbGroup);

// 鍵盤底部柔軟接觸陰影
const kbAO = new THREE.Mesh(
  new THREE.PlaneGeometry(2.42, 1.02),
  new THREE.MeshBasicMaterial({ map: contactAOTex, transparent: true, opacity: 0.65, depthWrite: false })
);
kbAO.rotation.x = -Math.PI / 2;
kbAO.position.set(-0.12, 0.024, -1.26);
kbAO.scale.setScalar(1.19);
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

// 螢幕支架：噴砂霧面鋁（比鍵盤的鋁更霧），燈箱很近時不會把燈面反射成一整塊亮柱
const standAluMat = new THREE.MeshPhysicalMaterial({ color: 0x8a9098, metalness: 0.8, roughness: 0.55 });
const monStandBase = new THREE.Mesh(new RoundedBoxGeometry(1.36, 0.032, 0.78, 3, 0.010), standAluMat);
monStandBase.position.set(0, 0.016, 0.08);
monStandBase.castShadow = true;
monStandBase.receiveShadow = true;
monitorGroup.add(monStandBase);

const monStandNeck = new THREE.Mesh(new RoundedBoxGeometry(0.42, 1.18, 0.052, 2, 0.010), standAluMat);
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
  new THREE.MeshPhysicalMaterial({
    map: monitorScreenTex,
    // 面板本身幾乎不吸收燈箱照明（原本整片螢幕被照成霧金色大方塊），只留待機畫面自發光
    color: 0x2a2a2a,
    emissive: new THREE.Color(0xfff0dc),
    emissiveMap: monitorScreenTex,
    emissiveIntensity: 0.42,
    roughness: 0.5,
    metalness: 0.0,
    // 奈米紋理玻璃：表層一層柔霧反射，燈箱倒影是柔光而不是亮斑
    clearcoat: 1.0,
    clearcoatRoughness: 0.32,
    envMap: studioEnvTex,
    envMapIntensity: 0.5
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

// ---------------------------------------------------------------------------
// 辦公桌右後方的小角落：盆栽、小多肉、書、筆筒、便利貼、小相框（下班後兩盞燈放這裡，不擋螢幕和鍵盤）
// 全部依真實尺寸（1 單位 ≈ 10.9 公分）；右邊加一面牆，跟後牆圍出真正的桌角
// ---------------------------------------------------------------------------
const CORNER_WALL_X = 6.9;
// 兩盞燈在角落的位置（時間軸與試玩台共用）：黑燈站在兩本書上，白燈站在盆栽前
const CORNER = {
  white: [5.95, 0, -3.9],
  black: [5.0, 0.28, -4.45]
};

const cornerSideWall = new THREE.Mesh(new THREE.PlaneGeometry(9, 16), studioBackWallMat);
cornerSideWall.rotation.y = -Math.PI / 2;
cornerSideWall.position.set(CORNER_WALL_X, 7.83, -0.75);
cornerSideWall.receiveShadow = true;
deskEnvGroup.add(cornerSideWall);

const cornerAOMat = new THREE.MeshBasicMaterial({ map: contactAOTex, transparent: true, opacity: 0.62, depthWrite: false });
function addCornerAO(x, z, sx, sz = sx) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), cornerAOMat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.004, z);
  deskEnvGroup.add(m);
}
const shadowed = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

// 1. 錢幣草盆栽（Pilea：細長葉柄撐著圓圓的葉子，比燈箱高一點）＋陶土色霧面盆（官網暖棕系）
function buildPilea() {
  const g = new THREE.Group();
  const rand = mulberry32(2026);
  const potPts = [
    new THREE.Vector2(0, 0), new THREE.Vector2(0.33, 0), new THREE.Vector2(0.37, 0.03),
    new THREE.Vector2(0.43, 0.64), new THREE.Vector2(0.45, 0.7), new THREE.Vector2(0.45, 0.76),
    new THREE.Vector2(0.415, 0.76), new THREE.Vector2(0.405, 0.7), new THREE.Vector2(0.4, 0.66), new THREE.Vector2(0, 0.66)
  ];
  g.add(shadowed(new THREE.Mesh(new THREE.LatheGeometry(potPts, 40), new THREE.MeshStandardMaterial({ color: 0xb98d6c, roughness: 0.86 }))));
  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.4, 28), new THREE.MeshStandardMaterial({ color: 0x2e2219, roughness: 1 }));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.665;
  g.add(soil);

  const N = 17;
  const leafGeo = new THREE.CircleGeometry(1, 22);
  const lp = leafGeo.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i); const y = lp.getY(i);
    lp.setZ(i, 0.16 * (x * x + y * y)); // 葉緣微微上翹
  }
  leafGeo.computeVertexNormals();
  leafGeo.rotateX(-Math.PI / 2);
  const stemGeo = new THREE.CylinderGeometry(0.011, 0.014, 1, 5);
  stemGeo.translate(0, 0.5, 0);
  const leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, side: THREE.DoubleSide }), N);
  const stems = new THREE.InstancedMesh(stemGeo, new THREE.MeshStandardMaterial({ color: 0x6f8a4a, roughness: 0.6 }), N + 1);
  const up = new THREE.Vector3(0, 1, 0);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const qs = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const cDark = new THREE.Color(0x3d6a2c);
  const cLight = new THREE.Color(0x76a24a);
  const col = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1);
    const base = new THREE.Vector3(0.01 * k, 0.72 + k * 0.82 + rand() * 0.06, 0);
    const az = i * 2.39996 + rand() * 0.4;
    const el = THREE.MathUtils.degToRad(14 + k * 46 + rand() * 10);
    const dir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    const len = 0.62 - k * 0.3 + rand() * 0.08;
    q.setFromUnitVectors(up, dir);
    m4.compose(base, q, sc.set(1, len, 1));
    stems.setMatrixAt(i, m4);
    const tip = base.clone().addScaledVector(dir, len);
    const h = new THREE.Vector3(Math.cos(az), 0, Math.sin(az));
    const r = (0.235 - k * 0.1) * (0.9 + rand() * 0.2);
    const tilt = 0.6 - k * 0.32 + rand() * 0.15;
    const n = up.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(h, Math.sin(tilt)).normalize();
    q.setFromUnitVectors(up, n);
    qs.setFromAxisAngle(up, rand() * Math.PI * 2);
    q.multiply(qs);
    v.copy(tip).addScaledVector(h, r * 0.18);
    m4.compose(v, q, sc.set(r, r, r));
    leaves.setMatrixAt(i, m4);
    col.lerpColors(cDark, cLight, Math.min(1, k * 0.9 + rand() * 0.25));
    leaves.setColorAt(i, col);
  }
  // 主莖
  q.setFromUnitVectors(up, new THREE.Vector3(0.02, 1, 0.01).normalize());
  m4.compose(new THREE.Vector3(0, 0.66, 0), q, sc.set(2.6, 0.95, 2.6));
  stems.setMatrixAt(N, m4);
  leaves.castShadow = true;
  g.add(leaves, stems);
  return g;
}
const pilea = buildPilea();
pilea.position.set(6.28, 0, -4.6);
deskEnvGroup.add(pilea);
addCornerAO(6.28, -4.6, 1.35);

// 2. 小多肉（奶油色亮釉小盆＋淺灰綠蓮座）
function buildSucculent() {
  const g = new THREE.Group();
  const rand = mulberry32(77);
  const potPts = [
    new THREE.Vector2(0, 0), new THREE.Vector2(0.2, 0), new THREE.Vector2(0.235, 0.03),
    new THREE.Vector2(0.25, 0.34), new THREE.Vector2(0.225, 0.36), new THREE.Vector2(0.215, 0.32), new THREE.Vector2(0, 0.32)
  ];
  g.add(shadowed(new THREE.Mesh(new THREE.LatheGeometry(potPts, 32), new THREE.MeshPhysicalMaterial({ color: 0xeee6d8, roughness: 0.35, clearcoat: 0.5 }))));
  const leafGeo = new THREE.SphereGeometry(1, 12, 8);
  leafGeo.translate(0, 0, 1);
  const rings = [[8, 0.17, 12], [6, 0.135, 34], [4, 0.1, 58]];
  const count = rings.reduce((t, r) => t + r[0], 0);
  const leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ color: 0x93ad8c, roughness: 0.55 }), count);
  const m4 = new THREE.Matrix4();
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  let idx = 0;
  rings.forEach(([n, len, elDeg], ri) => {
    for (let i = 0; i < n; i++) {
      const yaw = (i / n) * Math.PI * 2 + ri * 0.4 + rand() * 0.15;
      e.set(-THREE.MathUtils.degToRad(elDeg + rand() * 6), yaw, 0, 'YXZ');
      q.setFromEuler(e);
      m4.compose(new THREE.Vector3(0, 0.34 + ri * 0.025, 0), q, new THREE.Vector3(len * 0.42, len * 0.2, len * 0.5));
      leaves.setMatrixAt(idx++, m4);
    }
  });
  leaves.castShadow = true;
  g.add(leaves);
  return g;
}
const succulent = buildSucculent();
succulent.position.set(6.42, 0, -3.48);
deskEnvGroup.add(succulent);
addCornerAO(6.42, -3.48, 0.8);

// 3. 兩本小書（書背朝外：鼠尾草綠、紅陶色；黑燈站在上面）
const pageMat = new THREE.MeshStandardMaterial({ color: 0xefe6d3, roughness: 0.92 });
function buildBook(w, t, d, coverHex) {
  const g = new THREE.Group();
  const coverMat = new THREE.MeshStandardMaterial({ color: coverHex, roughness: 0.78 });
  const board = 0.016;
  const top = new THREE.Mesh(new RoundedBoxGeometry(w, board, d, 1, 0.006), coverMat);
  top.position.y = t - board / 2;
  const bot = new THREE.Mesh(new RoundedBoxGeometry(w, board, d, 1, 0.006), coverMat);
  bot.position.y = board / 2;
  const spine = new THREE.Mesh(new RoundedBoxGeometry(w, t, 0.03, 2, 0.012), coverMat);
  spine.position.set(0, t / 2, d / 2 - 0.015);
  const pages = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, t - board * 2, d - 0.05), pageMat);
  pages.position.set(0, t / 2, -0.02);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.34, t * 0.34), new THREE.MeshStandardMaterial({ color: 0xf1e6cf, roughness: 0.7 }));
  label.position.set(-w * 0.18, t / 2, d / 2 + 0.0015);
  [top, bot, spine, pages].forEach((m) => g.add(shadowed(m)));
  g.add(label);
  return g;
}
const bookLow = buildBook(1.5, 0.15, 1.05, 0x86967b);
bookLow.position.set(5.0, 0, -4.45);
bookLow.rotation.y = 0.05;
deskEnvGroup.add(bookLow);
const bookTop = buildBook(1.34, 0.13, 0.95, 0xa8613f);
bookTop.position.set(4.98, 0.15, -4.47);
bookTop.rotation.y = -0.1;
deskEnvGroup.add(bookTop);
addCornerAO(5.0, -4.45, 2.1, 1.5);

// 4. 米白陶瓷筆筒＋鉛筆、黑筆
const pencilWoodMat = new THREE.MeshStandardMaterial({ color: 0xdcb88e, roughness: 0.7 });
const pencilLeadMat = new THREE.MeshStandardMaterial({ color: 0x2a2826, roughness: 0.5 });
function makePencil(len, colorHex) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, len, 6), new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.55 }));
  body.position.y = len / 2;
  const wood = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.13, 6), pencilWoodMat);
  wood.position.y = len + 0.065;
  const lead = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.045, 6), pencilLeadMat);
  lead.position.y = len + 0.108;
  body.castShadow = true;
  g.add(body, wood, lead);
  return g;
}
const penCup = new THREE.Group();
const cupPts2 = [
  new THREE.Vector2(0, 0), new THREE.Vector2(0.33, 0), new THREE.Vector2(0.345, 0.02),
  new THREE.Vector2(0.35, 0.9), new THREE.Vector2(0.325, 0.9), new THREE.Vector2(0.32, 0.06), new THREE.Vector2(0, 0.06)
];
penCup.add(shadowed(new THREE.Mesh(new THREE.LatheGeometry(cupPts2, 36), new THREE.MeshStandardMaterial({ color: 0xe7e0d4, roughness: 0.6 }))));
[[1.42, 0xf0c75e, 0.12, 0.16, 0.1, -0.06], [1.32, 0xf0c75e, -0.15, 0.06, -0.08, 0.1], [1.5, 0xc9b49a, 0.04, -0.18, 0.02, -0.12]].forEach(([len, hex, rx, rz, dx, dz]) => {
  const p = makePencil(len, hex);
  p.position.set(dx, 0.06, dz);
  p.rotation.set(rx, 0, rz);
  penCup.add(p);
});
const blackPen = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.36, 12), new THREE.MeshStandardMaterial({ color: 0x1f1d1c, roughness: 0.35 }));
blackPen.position.set(-0.1, 0.06 + 0.68, 0.02);
blackPen.rotation.set(0.05, 0, -0.16);
blackPen.castShadow = true;
penCup.add(blackPen);
penCup.position.set(3.85, 0, -4.72);
deskEnvGroup.add(penCup);
addCornerAO(3.85, -4.72, 1.05);

// 5. 黃色便利貼（顏色取自官網按鈕黃）＋一支躺著的鉛筆
const stickyMat = new THREE.MeshStandardMaterial({ color: 0xffdc6a, roughness: 0.88 });
const sticky = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.69, 0.09, 0.69, 1, 0.01), stickyMat));
sticky.position.set(4.6, 0.045, -3.42);
sticky.rotation.y = 0.32;
deskEnvGroup.add(sticky);
const stickyTop = new THREE.Mesh(
  new THREE.PlaneGeometry(0.67, 0.67),
  new THREE.MeshStandardMaterial({
    map: makeHandNoteTex({ w: 256, h: 256, bg: '#ffdc6a', rows: [78, 128, 178], lens: [0.7, 0.5, 0.62], heart: false, seed: 93 }),
    roughness: 0.88
  })
);
stickyTop.rotation.set(-Math.PI / 2, 0, 0.32);
stickyTop.position.set(4.6, 0.0915, -3.42);
deskEnvGroup.add(stickyTop);
addCornerAO(4.6, -3.42, 1.0);
const loosePencil = makePencil(1.3, 0xf0c75e);
loosePencil.rotation.set(0, 0.55, Math.PI / 2);
loosePencil.position.set(5.75, 0.036, -3.2);
deskEnvGroup.add(loosePencil);

// 6. 靠牆的淺木小相框
const photoFrame = new THREE.Group();
const frameBox = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.98, 1.24, 0.06, 1, 0.012), new THREE.MeshStandardMaterial({ color: 0xc9ab86, roughness: 0.62 })));
frameBox.position.y = 0.62;
const framePhoto = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 1.04), new THREE.MeshStandardMaterial({ map: makeFramePhotoTex(), roughness: 0.4 }));
framePhoto.position.set(0, 0.62, 0.031);
photoFrame.add(frameBox, framePhoto);
photoFrame.rotation.x = -0.13;
photoFrame.position.set(3.25, 0, -4.98);
deskEnvGroup.add(photoFrame);

scene.add(deskEnvGroup);

// ---------------------------------------------------------------------------
// 場景 B：廚房冰箱（燈箱背面整片磁鐵，直接吸在冰箱門上；實拍 IMG_6607／6608 是上下疊著吸）
// ---------------------------------------------------------------------------
const wallEnvGroup = new THREE.Group();
// 冰箱與周邊牆面一組：電腦（左右並排）與手機（上下疊放）鏡頭範圍不同，buildMasterTimeline 依裝置平移
const fridgeGroup = new THREE.Group();
wallEnvGroup.add(fridgeGroup);

// 真實尺寸（1 單位 ≈ 10.9 公分）：寬約 72 公分的上冷凍、下冷藏雙門冰箱；門縫在燈箱上方，把手在左
const FR_L = -2.25;     // 門板左緣
const FR_W = 6.6;
const FR_SPLIT = 2.05;  // 上下門門縫高度
const FR_GAP = 0.035;   // 門縫半寬（約 0.4 公分）
const FR_TOP = 6.9;
const FR_BOTTOM = -9.0;
const FR_D = 0.55;      // 門板厚度：門板正面在 z = 0，燈箱背面貼在這裡
const FR_CX = FR_L + FR_W / 2;
const FRIDGE_MOB_OFFSET = [1.13, 1.1]; // 手機：把手剛好在畫面左側、門縫在上方

// 1. 冰箱兩側與上方的奶油色廚房牆（冰箱嵌在牆面凹槽，門板比牆面凸出約 6 公分）
const entryWallMat = new THREE.MeshStandardMaterial({
  map: plasterPBR.colTex,
  roughnessMap: plasterPBR.roughTex,
  color: 0xd6ccbc,
  roughness: 0.9,
  metalness: 0.0
});
const kitchenWallGeo = new THREE.BoxGeometry(10, 22, 0.36);
const entryWallL = new THREE.Mesh(kitchenWallGeo, entryWallMat);
entryWallL.position.set(FR_L - 0.12 - 5, 0, -0.78);
entryWallL.receiveShadow = true;
fridgeGroup.add(entryWallL);

const entryWallR = new THREE.Mesh(kitchenWallGeo, entryWallMat);
entryWallR.position.set(FR_L + FR_W + 0.12 + 5, 0, -0.78);
entryWallR.receiveShadow = true;
fridgeGroup.add(entryWallR);

const entryWallTop = new THREE.Mesh(new THREE.BoxGeometry(FR_W + 0.24, 6, 0.36), entryWallMat);
entryWallTop.position.set(FR_CX, FR_TOP + 0.12 + 3, -0.78);
entryWallTop.receiveShadow = true;
fridgeGroup.add(entryWallTop);

// 真實烤漆不會整片一樣亮：大片微微不均，把手旁邊常摸的地方有淡淡手印（越亮代表越霧）
function makeFridgeSmudgeTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const rand = mulberry32(611);
  g.fillStyle = 'rgb(128,128,128)';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 70; i++) {
    const x = rand() * 512, y = rand() * 512, r = 40 + rand() * 120;
    const v = rand() < 0.5 ? 0 : 255;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${v},${v},${v},0.06)`);
    gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 把手在門板左側（u 約 0.08）：右手開門，指腹印在把手右邊一點
  for (let i = 0; i < 26; i++) {
    const x = 512 * (0.1 + rand() * 0.1), y = 512 * (0.25 + rand() * 0.5);
    g.save();
    g.translate(x, y);
    g.rotate(-0.4 + rand() * 0.8);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 9);
    gr.addColorStop(0, 'rgba(255,255,255,0.22)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.scale(1, 1.35);
    g.fillRect(-10, -10, 20, 20);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// 2. 奶油白烤漆冰箱（亮漆層＋極細橘皮紋；暖光下是柔和奶油色，呼應官網 #FFFDF5 底色）
const fridgePaintMat = new THREE.MeshPhysicalMaterial({
  roughnessMap: makeFridgeSmudgeTex(),
  color: 0xe8e1d3,
  // 不用 clearcoat：冰箱占滿整個畫面，多一層透明漆會讓電腦版掉到約 47 張/秒（拿掉後約 57）
  // 烤漆面亮一點：平均霧度 0.38→0.2、環境反光 0.8→1.6，門板上看得到柔和的反光帶（像真的冰箱烤漆，不像霧面塑膠）
  roughness: 0.2 * 2, // 霧度貼圖的中間灰是 0.5，乘回來平均是 0.2
  metalness: 0.0,
  bumpMap: powderCoat.bump,
  bumpScale: 0.0025,
  envMap: doorEnvTex,
  envMapIntensity: 1.6
});
const fridgeBody = new THREE.Mesh(new THREE.BoxGeometry(FR_W - 0.04, FR_TOP - FR_BOTTOM, 5.6), fridgePaintMat);
fridgeBody.position.set(FR_CX, (FR_TOP + FR_BOTTOM) / 2, -FR_D - 0.02 - 2.8);
fridgeGroup.add(fridgeBody);

const lowH = FR_SPLIT - FR_GAP - FR_BOTTOM;
const fridgeDoorLow = new THREE.Mesh(new RoundedBoxGeometry(FR_W, lowH, FR_D, 4, 0.1), fridgePaintMat);
fridgeDoorLow.position.set(FR_CX, FR_BOTTOM + lowH / 2, -FR_D / 2);
fridgeDoorLow.receiveShadow = true;
fridgeGroup.add(fridgeDoorLow);

const upH = FR_TOP - FR_SPLIT - FR_GAP;
const fridgeDoorUp = new THREE.Mesh(new RoundedBoxGeometry(FR_W, upH, FR_D, 4, 0.1), fridgePaintMat);
fridgeDoorUp.position.set(FR_CX, FR_TOP - upH / 2, -FR_D / 2);
fridgeDoorUp.receiveShadow = true;
fridgeGroup.add(fridgeDoorUp);

// 門縫深處的深色門封條（門縫才看得出是一條真的縫）
const fridgeGasket = new THREE.Mesh(
  new THREE.BoxGeometry(FR_W - 0.24, 0.12, 0.08),
  new THREE.MeshStandardMaterial({ color: 0x24211f, roughness: 0.85 })
);
fridgeGasket.position.set(FR_CX, FR_SPLIT, -FR_D + 0.06);
fridgeGroup.add(fridgeGasket);

// 3. 霧面不鏽鋼直立把手（冷藏、冷凍各一支，一眼認出是冰箱）
const fridgeHandleMat = new THREE.MeshPhysicalMaterial({
  color: 0xdcd8d0,
  metalness: 0.85,
  roughness: 0.3,
  clearcoat: 0.2,
  envMap: studioEnvTex,
  envMapIntensity: 1.25
});
const handleBarX = FR_L + 0.5;
function addFridgeHandle(yA, yB) {
  const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, yB - yA, 6, 18), fridgeHandleMat);
  bar.position.set(handleBarX, (yA + yB) / 2, 0.4);
  bar.castShadow = true;
  fridgeGroup.add(bar);
  for (const y of [yA + 0.3, yB - 0.3]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.34, 16), fridgeHandleMat);
    post.rotation.x = Math.PI / 2;
    post.position.set(handleBarX, y, 0.17);
    post.castShadow = true;
    fridgeGroup.add(post);
  }
}
addFridgeHandle(-1.75, 1.7); // 冷藏室把手（門縫下方）
addFridgeHandle(2.4, 4.9);   // 冷凍庫把手（門縫上方）

// 4. 冰箱貼：手寫便條＋黃色圓磁鐵（磁鐵色取自官網按鈕黃 #FFDE6B）
const fridgeNote = new THREE.Mesh(
  new THREE.PlaneGeometry(0.64, 0.84),
  new THREE.MeshStandardMaterial({ map: makeHandNoteTex(), roughness: 0.92 })
);
fridgeNote.position.set(2.45, 1.02, 0.004);
fridgeNote.rotation.z = -0.06;
fridgeNote.receiveShadow = true;
fridgeGroup.add(fridgeNote);

const magnetPts = [
  new THREE.Vector2(0, 0), new THREE.Vector2(0.125, 0), new THREE.Vector2(0.135, 0.02),
  new THREE.Vector2(0.13, 0.05), new THREE.Vector2(0.1, 0.075), new THREE.Vector2(0.05, 0.086), new THREE.Vector2(0, 0.088)
];
const fridgeMagnet = new THREE.Mesh(
  new THREE.LatheGeometry(magnetPts, 28),
  new THREE.MeshPhysicalMaterial({ color: 0xffd45c, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15 })
);
fridgeMagnet.rotation.x = Math.PI / 2;
fridgeMagnet.position.set(2.47, 1.33, 0.006);
fridgeMagnet.castShadow = true;
fridgeGroup.add(fridgeMagnet);

// 5. 地板（拉遠轉場時才看得到）
const entryFloor = new THREE.Mesh(
  new THREE.BoxGeometry(26, 0.30, 8.0),
  new THREE.MeshStandardMaterial({ color: 0x6b5a4a, roughness: 0.68, metalness: 0.0 })
);
entryFloor.position.set(FR_CX, FR_BOTTOM - 0.15, 3.4);
entryFloor.receiveShadow = true;
fridgeGroup.add(entryFloor);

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
// 真實的磁鐵不會發出光圈：定位光框、貼合光圈、擴散光波一律不顯示（使用者要求光影自然真實）
// 定位光框維持關閉；吸住瞬間的光框與擴散光波保留（只在「啪」一下時出現，每格依亮度開關）
for (const m of [fluxW.group, fluxB.group, snapRingW, snapRingB, snapHaloW, snapHaloB]) m.visible = false;

wallEnvGroup.position.set(0, 0, -6.5);
wallEnvGroup.visible = false;
scene.add(wallEnvGroup);

// ---------------------------------------------------------------------------
// 1:1 實品級 3D 燈箱（霧面 ABS 塑膠 + 半透乳白壓克力 + 5 LED 燈珠透射 + 背面強磁 + 底部 USB-C）
// ---------------------------------------------------------------------------
const W = 0.96;
const H = 3.24;
// 全場景真實比例：以 27 吋螢幕（寬 61.4 公分 = 5.65 單位）換算，1 單位 ≈ 10.9 公分
// 燈箱實品約 4.0 × 13.4 公分（依實拍 IMG_6601：手指粗約為燈箱寬 0.4 倍推算）→ 模型縮放 0.38
// 所有場景一律用這個大小，不再放大展示；特寫幕改用鏡頭拉近
const REAL = 0.38;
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
const usbcOuterGeo = new THREE.ExtrudeGeometry(roundedShape(0.23, 0.078, 0.038), {
  depth: 0.003, bevelThickness: 0.003, bevelSize: 0.005, bevelSegments: 3
});
const lampContact = texLoader.load('./assets/contact300.png');
const usbcSlotGeo = new THREE.ShapeGeometry(roundedShape(0.20, 0.064, 0.03));

function createLightbox(variant) {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  pivot.position.y = H / 2;
  root.add(pivot);

  // 1. 霧面冷灰藍 ABS 塑膠機身（對齊 IMG_6595 柔和冷藍灰霧面質感，讓頂部指紋清晰突顯！）
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x919396,
    bumpMap: absGrain.bump,
    bumpScale: 0.0036,
    roughnessMap: absGrain.rough,
    roughness: 0.62,
    metalness: 0.0,
    clearcoat: 0.14,
    clearcoatRoughness: 0.36,
    envMap: studioEnvTex,
    envMapIntensity: 1.25
  });
  // 機身圓角邊緣一條暖色細反光（真實霧面塑膠在斜角處會微微反亮），讓外殼有實品的厚度與做工感
  bodyMat.userData.uRim = { value: 0 };
  bodyMat.userData.uBounce = { value: 0 };
  bodyMat.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = bodyMat.userData.uRim;
    shader.uniforms.uBounce = bodyMat.userData.uBounce;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float uRim;\nuniform float uBounce;\nvoid main() {')
      .replace(
        '#include <opaque_fragment>',
        `{
          float rimF = 1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
          outgoingLight += vec3(1.0, 0.96, 0.89) * uRim * 0.15 * pow(rimF, 3.0);
          // 貼在米白冰箱上時，冰箱把暖光反射到機身側面：側面變成實品那種淺銀灰，不再偏藍偏暗
          outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(0.3333))) * vec3(1.06, 1.0, 0.9), uBounce * 0.55) + diffuseColor.rgb * vec3(1.0, 0.9, 0.76) * uBounce * 0.22;
        }
        #include <opaque_fragment>`
      );
  };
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
    clearcoat: 0.56,
    clearcoatRoughness: 0.16,
    envMap: studioEnvTex,
    envMapIntensity: 1.5,
    emissiveMap: FACE_TEX.capEmis,
    emissive: new THREE.Color(0xffd082),
    emissiveIntensity: 0
  });
  // 厚壓克力「邊緣導光」：LED 光在壓克力內部全反射，側邊與圓角越斜看越亮（實品最有質感的光邊）
  // 只在既有 shader 內多一行菲涅耳運算，零貼圖、零額外 draw call
  capMat.userData.uLed = { value: 1 };
  capMat.onBeforeCompile = (shader) => {
    shader.uniforms.uLed = capMat.userData.uLed;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float uLed;\nvoid main() {')
      .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float capEdge = 1.0 - abs(dot(normal, normalize(vViewPosition)));
      totalEmissiveRadiance *= 0.46 + 1.55 * pow(max(capEdge, 0.0), 1.6);
      // 側面乳白壓克力也透出 5 顆燈珠的柔光（越暗越看得出來）
      {
        float cb = 0.0;
        for (int i = 0; i < 5; i++) { float dy = vEmissiveMapUv.y - (0.12 + 0.19 * float(i)); cb += exp(-pow(dy / 0.075, 2.0)); }
        float capDim = smoothstep(0.0, 1.0, clamp((1.0 - uLed) / 0.85, 0.0, 1.0));
        totalEmissiveRadiance *= mix(0.9 + 0.2 * cb, 0.68 + 0.6 * cb, capDim);
      }`
    );
  };
  const capMesh = new THREE.Mesh(capGeo, capMat);
  capMesh.position.z = BODY_D / 2;
  capMesh.castShadow = true;
  capMesh.receiveShadow = true;
  pivot.add(capMesh);

  // 3. 正面 1:1 真品字樣 + 內部 5 顆 LED 燈珠物理透射發光層
  // 正面改為亮面壓克力：底層仍是霧面印刷，上層一層清漆拉出 Apple 產品照的斜向柔光反射
  const frontMat = new THREE.MeshPhysicalMaterial({
    map: FACE_TEX[variant].map,
    emissiveMap: FACE_TEX[variant].emissive,
    emissive: new THREE.Color(0xffba66),
    emissiveIntensity: 0,
    roughness: variant === 'white' ? 0.48 : 0.52,
    metalness: 0.0,
    clearcoat: 0.38,
    clearcoatRoughness: 0.21,
    envMap: studioEnvTex,
    envMapIntensity: 1.15
  });
  // 內部 5 顆燈珠：亮度越低，燈珠點越明顯；越亮越被乳白壓克力擴散成均勻面光（實品特性）
  // 發光貼圖只存透光率（紙／暖棕墨／黑底／白字），燈珠分布在這裡依亮度 uLed 即時計算
  frontMat.userData.uLed = { value: 1 };
  frontMat.userData.uNeutral = { value: 0 };
  frontMat.userData.uWarm = { value: 0 };
  // 白款、黑款的燈面算法不同：各自一份著色程式（否則兩盞會共用先編譯的那一份）
  frontMat.customProgramCacheKey = () => 'lampFace-' + variant;
  frontMat.onBeforeCompile = (shader) => {
    shader.uniforms.uLed = frontMat.userData.uLed;
    shader.uniforms.uNeutral = frontMat.userData.uNeutral;
    shader.uniforms.uWarm = frontMat.userData.uWarm;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float uLed;\nuniform float uNeutral;\nuniform float uWarm;\nvoid main() {')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec2 lu = vEmissiveMapUv;
          float hx = exp(-pow((lu.x - 0.5) / 0.38, 2.0));
          float spot = 0.0;
          float core = 0.0;
          float spotWarm = 0.0;
          for (int i = 0; i < 5; i++) {
            float dy = lu.y - (0.12 + 0.19 * float(i));
            // 5 顆燈珠：每顆一團、彼此分得開（間距 0.19，寬度 0.065 才不會連成一片）
            vec2 ds = vec2((lu.x - 0.5) / 0.26, dy / 0.08);
            float e = exp(-dot(ds, ds));
            spot += e;
            // 自然光：暖黃、冷白燈珠交錯排列（第 1、3、5 顆暖黃，第 2、4 顆冷白）
            // 顏色用很寬的光暈算：乳白壓克力把兩種光混在一起，暖冷之間是柔和漸層，不會一格一格
            // 實拍：看得出來的是暖黃燈珠透出的一團團圓形黃光（中間），冷白燈珠融在白色燈面裡；不是整條橫帶
            vec2 dw = vec2((lu.x - 0.5) / 0.2, dy / 0.07);
            if (i == 0 || i == 2 || i == 4) spotWarm += exp(-dot(dw, dw));
            // 燈珠本身：一顆很小、很亮的光點（實拍裡最一眼看出「裡面有燈珠」的地方）
            vec2 dc = vec2((lu.x - 0.5) / 0.15, dy / 0.045);
            core += exp(-dot(dc, dc));
          }
          float edgeV = sqrt(clamp(min(lu.y, 1.0 - lu.y) / 0.06, 0.0, 1.0));
          // 燈珠跟著亮度走（使用者實拍）：全亮時被乳白壓克力擴散成柔和均勻的面光；越調暗燈珠越清楚，最暗時一顆一顆分得開
          float dimT = smoothstep(0.0, 1.0, clamp((1.0 - uLed) / 0.85, 0.0, 1.0));
          // 全亮也看得出燈珠（使用者要求：不要像一整片在發光）；越暗越分明
          float fullP = ${variant === 'white'
            ? '(0.7 + 0.3 * hx) * (0.86 + 0.16 * spot) + 0.25 * core'
            : '(0.36 + 0.64 * pow(hx, 1.5)) * (0.6 + 0.35 * spot) + 0.3 * core'};
          float dimP = ${variant === 'white'
            ? '(0.72 + 0.28 * hx) * (0.66 + 0.7 * spot) + 0.6 * core'
            // 黑款：咖啡色底，中間燈珠那一直線透光最亮，左右邊緣暗但仍看得出咖啡色（最暗實拍）
            : '(0.5 + 0.5 * pow(hx, 1.4)) * (0.5 + 0.9 * spot) + 0.8 * core'};
          // IMG_6638～6641：燈珠附近亮度集中，框線內側仍有漫射光
          vec2 border = min(lu, 1.0 - lu) * vec2(1.0, 3.375);
          float gasket = smoothstep(0.0, 0.075, min(border.x, border.y));
          float faceP = mix(fullP, dimP, dimT) * mix(0.56, 1.0, edgeV) * mix(0.73, 1.0, gasket);
          faceP *= 0.93 + 0.19 * spot + 0.12 * core;
          float coolT = clamp(1.0 - uNeutral - uWarm, 0.0, 1.0);
          // 三種光色對照最暗實拍：暖黃更飽和（藍少一點）、冷白是帶一點綠的中性白，不是偏藍
          totalEmissiveRadiance *= mix(vec3(1.0), vec3(1.0, 0.97, 0.78), uWarm) * mix(vec3(1.0), vec3(0.94, 1.0, 0.86), coolT);
          ${variant === 'black'
            // 黑款底是咖啡色印刷：透過來的光是咖啡色（實拍三種光色底都是咖啡色，不是黑灰色）；字的部分不染色
            ? 'float inkBg = 1.0 - smoothstep(0.15, 0.5, emissiveColor.r);' +
              // 底色依光色（三張實拍）：暖黃是飽和的咖啡橘、冷白是偏灰的咖啡、自然介於中間
              'vec3 bgTint = mix(mix(vec3(1.0, 0.6, 0.36), vec3(1.0, 0.9, 0.72), coolT), vec3(1.0, 0.58, 0.28) * 1.35, uWarm);' +
              'totalEmissiveRadiance *= mix(vec3(1.0), bgTint * 1.7 * mix(0.55, 1.25, dimT), inkBg);' +
              // 白字邊緣的柔光（實拍：光從字的透光處往外暈開一點）
              'float halo = 0.0; vec2 hs = vec2(0.014, 0.0042);' +
              'for (int k = 0; k < 8; k++) { float a = float(k) * 0.7853982; halo += texture2D(emissiveMap, vEmissiveMapUv + vec2(cos(a), sin(a)) * hs).r; }' +
              'halo = smoothstep(0.12, 0.55, halo / 8.0);' +
              'totalEmissiveRadiance += emissive * vec3(1.0, 0.86, 0.68) * halo * inkBg * 0.22;' +
              'totalEmissiveRadiance += emissive * vec3(1.0, 0.62, 0.42) * inkBg * (0.045 * spot + 0.065 * core);'
            // 白款：字是薄薄的咖啡色印刷；暖黃光透過來是偏紅的銅橘色，自然光是深咖啡色（兩張實拍）
            : 'float inkW = 1.0 - smoothstep(0.3, 0.7, dot(emissiveColor.rgb, vec3(0.3, 0.6, 0.1))); totalEmissiveRadiance *= mix(vec3(1.0), mix(vec3(0.8, 0.74, 0.7), vec3(1.0, 0.6, 0.4) * 0.85, uWarm), inkW);'}
          // 自然光＝暖黃、冷白燈珠交錯排列一起亮：暖黃燈珠那裡偏暖、冷白燈珠那裡偏冷，整體是中性白（越暗越看得出來）
          {
            float warmG = clamp(spotWarm, 0.0, 1.0);
            // 實拍（自然、最暗）：整面是奶油色，暖黃燈珠是比較飽和的黃色光團
            vec3 mixTint = mix(vec3(0.94, 0.9, 0.74), vec3(1.25, 0.93, 0.52) * (1.0 + 0.75 * dimT), warmG);
            totalEmissiveRadiance *= mix(vec3(1.0), mixTint, uNeutral * mix(0.35, 1.0, dimT));
          }
          totalEmissiveRadiance *= faceP;
          // 壓克力燈面：斜看時透光少一點、表面反光多一點（實品斜看會有淡淡的環境倒影）
          { float fv = 1.0 - abs(dot(normal, normalize(vViewPosition))); totalEmissiveRadiance *= 1.0 - 0.3 * fv * fv; }
        }`
      );
  };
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
    color: 0x191819,
    bumpMap: absGrain.bump,
    bumpScale: 0.0022,
    roughnessMap: absGrain.rough,
    roughness: 0.39,
    metalness: 0.04,
    clearcoat: 0.55,
    clearcoatRoughness: 0.19,
    envMap: studioEnvTex,
    envMapIntensity: 1.3
  });
  // IMG_6605 的軟反射隨視線滑過黑色貼片，外殼不共用這層亮面。
  magnetPadMat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 reflected = reflect(-normalize(vViewPosition), normal);
      vec2 offset = reflected.xy - vec2(-0.12, 0.08);
      offset.x += 0.38 * offset.y;
      vec2 q = offset / vec2(0.19, 0.125);
      outgoingLight += vec3(0.105, 0.10, 0.095) * exp(-dot(q, q));
      #include <opaque_fragment>
    `);
  };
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
  usbcHole.position.y = -0.0064;
  usbcGroup.add(usbcHole);

  const usbcTongue = new THREE.Mesh(
    new THREE.PlaneGeometry(0.135, 0.018),
    new THREE.MeshStandardMaterial({ color: 0xc2cbd6, metalness: 0.88, roughness: 0.22 })
  );
  usbcTongue.rotation.x = Math.PI / 2;
  usbcTongue.position.y = -0.007;
  usbcGroup.add(usbcTongue);

  // 7. 燈箱四周的一點點漏光（壓克力側邊透出來的光，只照亮燈旁邊，越遠越暗）
  const lampLight = new THREE.PointLight(0xffc673, 0, 3.2, 2.0);
  lampLight.position.set(0, H * 0.55, 0);
  root.add(lampLight);

  // 8. 實拍級底部接觸環境遮蔽陰影（緊貼燈箱底面，徹底消除懸浮塑膠感！）
  const deskAOMat = new THREE.MeshBasicMaterial({
    map: lampContact,
    transparent: true,
    opacity: 0.90,
    depthWrite: false
  });
  deskAOMat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      vec2 outer = abs(vMapUv - 0.5);
      float mask = 1.0 - smoothstep(0.21, 0.49, max(outer.x, outer.y));
      diffuseColor.rgb = vec3(0.0);
      diffuseColor.a *= mask * (1.0 - smoothstep(0.0, 0.77, texture2D(map, vMapUv).r));
    `);
  };
  const deskAO = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), deskAOMat);
  deskAO.rotation.x = -Math.PI / 2;
  deskAO.position.set(0, 0.004, 0.02);
  root.add(deskAO);

  // 9. 正面面光源：整片燈面就是一個長方形發光面（實拍桌面上從燈面往前扇形散開的光、亮面木桌上長條倒影，都靠它自然產生）
  const faceLight = new THREE.RectAreaLight(0xffc673, 0, W, H);
  faceLight.position.set(0, 0, BODY_D / 2 + CAP_D / 2 + 0.01);
  faceLight.rotation.y = Math.PI; // 面光源朝自身 -Z 發光，轉半圈讓它朝燈箱正前方
  pivot.add(faceLight);

  // 9b. 正面投射光（會產生影子）：光從燈面往前、往下照，前方的物品在桌上投出跟著燈走的影子
  const faceSpot = new THREE.SpotLight(0xffc673, 0, 0, 1.05, 1.0, 2.0);
  // 照到桌面的光也帶燈珠的樣子：越暗越看得出 5 顆燈珠各自的光，自然光時暖冷柔和交錯（一開始就設好，避免中途重新編譯）
  const spotCanvas = document.createElement('canvas');
  spotCanvas.width = spotCanvas.height = 64;
  const spotTex = new THREE.CanvasTexture(spotCanvas);
  spotTex.colorSpace = THREE.SRGBColorSpace;
  faceSpot.map = spotTex;
  faceSpot.userData.spotKey = '';
  faceSpot.position.set(0, -0.2, BODY_D / 2 + CAP_D / 2 + 0.04);
  faceSpot.target.position.set(0, -1.6, BODY_D / 2 + CAP_D / 2 + 4.0);
  faceSpot.castShadow = true;
  const spotMap = isMobile() ? 512 : 1024;
  faceSpot.shadow.mapSize.set(spotMap, spotMap);
  faceSpot.shadow.camera.near = 0.02;
  faceSpot.shadow.camera.far = 9;
  faceSpot.shadow.bias = -0.0004;
  faceSpot.shadow.normalBias = 0.012;
  pivot.add(faceSpot);
  pivot.add(faceSpot.target);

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

  // 貼在冰箱門上時的柔和落影（主光從左上來，影子往右下偏一點），燈箱才不會像貼紙浮在門上
  const wallDropMat = new THREE.MeshBasicMaterial({
    map: contactAOTex,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const wallDrop = new THREE.Mesh(new THREE.PlaneGeometry(W * 2.1, H * 1.32), wallDropMat);
  wallDrop.position.set(W * 0.2, H / 2 - H * 0.06, backZ - 0.006);
  wallDrop.visible = false;
  root.add(wallDrop);

  const wallSpillMat = new THREE.MeshBasicMaterial({
    map: edgeSpillTex,
    color: 0xffb866,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  // 冰箱門上的光：沿著燈箱兩側也看得到 5 顆燈珠透出的光斑（燈箱在這張圖中間 0.214～0.786 的高度）
  wallSpillMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        float bs = 0.0;
        for (int i = 0; i < 5; i++) { float c = 0.214 + 0.572 * (0.12 + 0.19 * float(i)); bs += exp(-pow((vMapUv.y - c) / 0.06, 2.0)); }
        diffuseColor.rgb *= 0.8 + 0.45 * bs;
      }`);
  };
  const wallSpill = new THREE.Mesh(new THREE.PlaneGeometry(W * 4.2, H * 1.75), wallSpillMat);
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
    faceLight,
    faceSpot,
    wallAO,
    wallAOMat,
    wallSpill,
    wallSpillMat,
    wallDrop,
    wallDropMat,
    bodyMat,
    magnetPadMat,
    usbcGroup,
    bezelMat: usbcBezel.material,
    touchAnchor,
    leftEdge,
    rightEdge
  };
}

const whiteLamp = createLightbox('white');
const blackLamp = createLightbox('black');
// 沿插座的局部 -Y 軸進出，倒滑也使用同一條路徑。
const cableDemo = urlParams.get('cable') !== '0';
function createCable(socket) {
  const plug = new THREE.Group();
  socket.add(plug);
  plug.visible = false;
  const shell = new THREE.MeshStandardMaterial({ color: 0xf2eee5, roughness: .36 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0xbcbab5, roughness: .62 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xd6d7d8, metalness: .85, roughness: .22 });
  function part(geometry, material, y) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    plug.add(mesh);
    return mesh;
  }
  part(new RoundedBoxGeometry(.19, .15, .058, 4, .028), steel, .069);
  part(new RoundedBoxGeometry(.29, .43, .155, 4, .05), shell, -.215);
  part(new THREE.CylinderGeometry(.066, .044, .20, 24), rubber, -.52);
  const path = new THREE.CubicBezierCurve3();
  path.v0.set(0, -.60, 0);
  path.v1.set(0, -1.48, 0);
  path.v2.set(1, -2, 0);
  path.v3.set(7, -2, 0);
  const tube = new THREE.TubeGeometry(path, 40, .041, 10, false);
  const wire = part(tube, shell, 0);
  wire.frustumCulled = false;
  const point = new THREE.Vector3(), tangent = new THREE.Vector3();
  const { position, normal } = tube.attributes;
  return t => {
    plug.visible = t > 69.9 && t < 76;
    if (!plug.visible) return;
    const out = 1 - smooth01((t - 69.9) / 2.05) + smooth01((t - 74.65) / 1.35);
    const seat = smooth01((t - 71.95) / .53) * (1 - smooth01((t - 74.15) / .50));
    plug.position.set(5.4 * out * out, -.009 - .21 * (1 - seat) - .86 * out, .38 * out);
    plug.rotation.z = -.78 * out;
    const elapsed = Math.max(0, t - 72.48);
    const sway = .28 * Math.sin(8 * elapsed) * Math.exp(-3 * elapsed);
    path.v2.set(.75 + out, -2.5 + sway + .55 * out, .56 + sway);
    path.v3.set(7, -2.2, 1.08);
    // 重用頂點緩衝區，保持線材截面垂直於曲線。
    for (let i = 0; i <= 40; i++) {
      path.getPoint(i / 40, point);
      path.getTangent(i / 40, tangent);
      const len = Math.hypot(tangent.x, tangent.y);
      for (let j = 0; j <= 10; j++) {
        const a = j * Math.PI / 5, c = Math.cos(a), d = -Math.sin(a);
        const x = (-tangent.y * c - tangent.z * tangent.x * d) / len;
        const y = (tangent.x * c - tangent.z * tangent.y * d) / len;
        const z = len * d, k = i * 11 + j;
        normal.setXYZ(k, x, y, z);
        position.setXYZ(k, point.x + .041*x, point.y + .041*y, point.z + .041*z);
      }
    }
    position.needsUpdate = normal.needsUpdate = true;
  };
}
const updateCable = cableDemo ? createCable(blackLamp.usbcGroup) : null;
whiteLamp.shown = blackLamp.shown = true;
// Cycles 曝光 -3 EV，載入後補回線性光量。兩款共用同一份預濾反射。
texLoader.load('./assets/studio300.jpg', tex => {
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = pmrem.fromEquirectangular(tex).texture;
  for (const lamp of [whiteLamp, blackLamp]) {
    for (const [mat, gain] of [[lamp.bodyMat, .52], [lamp.capMat, .36], [lamp.frontMat, .17],
      [lamp.magnetPadMat, .92], [lamp.bezelMat, 1.4]]) {
      mat.envMap = room;
      mat.envMapIntensity = gain * 8;
      mat.needsUpdate = true;
    }
  }
  pmrem.dispose();
  tex.dispose();
});

// ---------------------------------------------------------------------------
// 全域動畫與互動狀態
// ---------------------------------------------------------------------------
const S = {
  camAz: 0.0,
  camY: 2.1,
  camR: 11.4,
  lookX: 0,
  lookY: 1.98,
  lookZ: 0,

  // 開場點燈儀式倍率（1.5 秒內從剪影華麗點亮）
  introMulW: 0,
  introMulB: 0,
  introCamZ: 0.53,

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
  flash: 0, // 開燈那一下的亮光擴散
  spinW: 0, spinB: 0, // 最後一幕：手指左右滑動轉燈
  kick: 0, // 貼上那一下的鏡頭輕震
  landGlow: 1, // 落到桌角時桌面暖光從燈腳下擴散（1 = 全亮）
  monHide: 0, // 飛回桌角時藏起電腦螢幕（不然會有一大塊黑色滑過）
  magLit: 1, // 冰箱照明：1 = 全亮；磁吸一幕飛過去時先暗，貼上後全亮
  followB: 0,    // 一鏡到底跟拍：1 = 鏡頭看的點鎖在燈上
  followPair: 0, // 0 = 跟黑燈，1 = 跟兩盞燈中間
  dofPull: 0,    // 跟拍飛行時背景失焦（0..1）
  roomMood: 0, // 0 = 孫女奶白日光建築攝影棚, 1 = 沉靜暖暮點燈/調光展示
  snapPulse: 0,
  snapFx: 0,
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
// 最後一幕讓看的人自己玩燈：按下的位置、是否在長按、這次長按是調亮還是調暗、要控制哪幾盞、標籤顯示到何時
const play = { down: null, hold: false, dir: 1, lamps: [], badgeUntil: 0, timer: 0, ready: false, off: { W: false, B: false }, keep: { W: 1, B: 1 } };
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
// 纖細女生手（Gemini 生成、本機去背調光）：食指指腹接觸點在圖中的位置
const TIP_X = 0.0502;
const TIP_Y = 0.7094;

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

// 燈箱藏起來（試玩縮到看不見、單燈幕）時只藏模型，燈光留在場景裡只把亮度歸零：
// 燈的數量一變，所有材質的著色程式都要重新編譯，手機上會整個卡住將近一秒
function setLampShown(lamp, on) {
  if (lamp.shown === on) return;
  lamp.shown = on;
  if (!on) {
    lamp.hiddenParts = [];
    lamp.root.traverse((o) => { if (o !== lamp.root && !o.isLight && o.visible && (o.isMesh || o.isSprite || o.isPoints || o.isLine)) { o.visible = false; lamp.hiddenParts.push(o); } });
  } else {
    for (const o of lamp.hiddenParts || []) o.visible = true;
    lamp.hiddenParts = [];
  }
}

// 實際燈箱調到最暗仍然是亮的（使用者實拍：最暗時燈面還是乳白、字清楚、看得到燈珠）；
// 0～5% 只用在關燈／開燈的過渡，5%～100% 對應「最暗～全亮」
const LAMP_MIN_LEVEL = 0.3;
function lampLevel(b) {
  return b < 0.05 ? LAMP_MIN_LEVEL * Math.max(0, b) / 0.05 : LAMP_MIN_LEVEL + (1 - LAMP_MIN_LEVEL) * (b - 0.05) / 0.95;
}

// 桌面光圖：64×64 小圖，只在亮度或光色改變時重畫（很省）
function drawSpotMap(spot, bright, neutral) {
  const dimT = smooth01((1 - bright) / 0.85);
  const key = Math.round(dimT * 40) + '-' + Math.round(neutral * 20);
  if (spot.userData.spotKey === key) return;
  spot.userData.spotKey = key;
  const cv = spot.map.image;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(64, 64);
  const amp = 0.08 + 0.32 * dimT;
  for (let y = 0; y < 64; y++) {
    const v = y / 63;
    let b = 0, w = 0, all = 0;
    for (let i = 0; i < 5; i++) {
      const c = 0.14 + 0.18 * i;
      const e = Math.exp(-Math.pow((v - c) / 0.075, 2));
      b += e; all += Math.exp(-Math.pow((v - c) / 0.16, 2));
      if (i % 2 === 0) w += Math.exp(-Math.pow((v - c) / 0.16, 2));
    }
    const lum = 1 - amp + amp * Math.min(1.4, b);
    const wr = all > 0 ? w / all : 0.5;
    const k = neutral * (0.25 + 0.5 * dimT);
    const r = lum * (1 + (wr - 0.5) * 0.3 * k), gg = lum, bb = lum * (1 - (wr - 0.5) * 0.5 * k);
    for (let x = 0; x < 64; x++) {
      const o = (y * 64 + x) * 4;
      img.data[o] = Math.min(255, r * 235); img.data[o + 1] = Math.min(255, gg * 235); img.data[o + 2] = Math.min(255, bb * 235); img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  spot.map.needsUpdate = true;
}

function applyLampLight(lamp, g, col, emis, t, isFocused) {
  const isWhite = lamp.variant === 'white';

  // 真實物理 5 顆 LED 燈珠透射倍率（深夜下班辦公桌中發光更飽滿清晰！）
  lamp.frontMat.emissive.copy(emis);
  // 燈面亮度用 g^1.5：調暗時燈面看起來跟著變暗（白燈本身是白色，照直線比例調暗幾乎看不出來）
  const gFace = Math.pow(Math.max(0, g), 1.5);
  lamp.frontMat.emissiveIntensity = gFace * (isWhite ? 2.3 : 3.0);
  // 燈珠清楚程度只跟「調光」設定走（開頭點亮過程不算調暗，否則暗著時反而燈珠最明顯）
  lamp.frontMat.userData.uLed.value = isWhite ? S.brightW : S.brightB;
  lamp.frontMat.userData.uNeutral.value = clamp01(1 - Math.abs((isWhite ? S.tempW : S.tempB) - 1));
  lamp.frontMat.userData.uWarm.value = clamp01((isWhite ? S.tempW : S.tempB) - 1);

  // 厚乳白半透壓克力側面溫潤透光（清漆亮邊＋內部 LED 漫射）
  lamp.capMat.emissive.copy(emis);
  lamp.capMat.userData.uLed.value = isWhite ? S.brightW : S.brightB;
  lamp.capMat.emissiveIntensity = gFace * (isWhite ? 0.86 : 0.72);

  // 正面面光源（主要照明）：照亮前方桌面，亮面桌上自然出現長條倒影
  // 面光源不會跟著物件縮放，寬高要手動乘上目前燈箱縮放
  const sc = lamp.root.scale.x;
  lamp.faceLight.width = W * sc;
  lamp.faceLight.height = H * sc;
  lamp.faceLight.color.copy(col);
  lamp.faceLight.intensity = g * (isWhite ? 1.5 : 1.1);
  // 正面投射光：只照燈前方，物品有影子；燈貼在冰箱上時朝向鏡頭、照不到東西，關掉省效能
  const spotOn = g * (1 - S.wallBlend) * S.landGlow;
  lamp.faceSpot.color.copy(col);
  drawSpotMap(lamp.faceSpot, lamp.frontMat.userData.uLed.value, lamp.frontMat.userData.uNeutral.value);
  lamp.faceSpot.intensity = spotOn * (isWhite ? 8.0 : 6.2) * 1.15;
  lamp.faceSpot.shadow.autoUpdate = spotOn > 0.01 && lamp.shown;
  // 四周漏光只照燈旁邊一點點（越遠越暗）；貼上冰箱時關閉
  lamp.lampLight.color.copy(col);
  lamp.lampLight.intensity = g * (isWhite ? 1.7 : 1.35) * (1 - S.wallBlend) * S.landGlow;
  lamp.lampLight.distance = 4.0 * lerp(0.45, 1, S.landGlow); // 燈旁的暖光範圍放大一點，桌面亮到暗的過渡更柔

  // 實木桌接觸陰影（抬離桌面或轉場門框時自然淡出）
  const onDesk = Math.max(0, 1 - S.wallBlend * 1.4) * Math.max(0, 1 - lamp.root.position.y * 2.4);
  lamp.deskAO.rotation.order = 'YXZ';
  lamp.deskAO.rotation.y = lamp.pivot.rotation.y;
  lamp.deskAOMat.opacity = onDesk * 0.83 * (1 - S.detailLight);
  lamp.deskAO.visible = lamp.deskAOMat.opacity > 0.01;

  // 磁吸鋼框專用緊密接觸陰影 & 細長邊緣溢光（靠牆貼合才亮起，貼合瞬間更絢麗擴散！）
  const onWall = S.wallBlend * Math.max(0, 1 - Math.abs(lamp.root.position.z) * 1.4);
  lamp.wallAOMat.opacity = onWall * 0.90;
  lamp.wallAO.visible = lamp.wallAOMat.opacity > 0.01;
  lamp.wallDropMat.opacity = onWall * 0.62;
  lamp.wallDrop.visible = lamp.wallDropMat.opacity > 0.01;
  // 邊緣細反光：暗場景較明顯，貼冰箱（主光很亮）時收小
  lamp.bodyMat.userData.uRim.value = (lamp.shown ? 1 : 0) * lerp(0.62, 0.28, S.wallBlend); // 機身邊緣一道細亮邊，更有做工感
  lamp.bodyMat.userData.uBounce.value = clamp01(S.wallBlend);
  lamp.wallSpillMat.color.copy(col);
  lamp.wallSpillMat.opacity = g * onWall * ((isWhite ? 0.74 : 0.6) + S.snapPulse * 0.28);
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
    // 真實產品按下去不會放出光圈：擴散光圈關閉，只留按鍵本身微亮
    ring.material.opacity = 0;
    ring.visible = false;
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
  touchRippleEl.hidden = S.handOpacity < 0.05 && !play.ready && !S.playground;

  // 清楚的按壓動作即時浮動微標籤（顯示「輕點感應」／「長按調光中」）
  if (touchBadgeEl) {
    const pressing = (S.handOpacity > 0.5 && (S.pulse > 0.35 || S.pressY < -0.012)) || performance.now() < play.badgeUntil;
    touchBadgeEl.classList.toggle('show', pressing);
    if (pressing) {
      // 示範段落依目前時間決定標籤（往回滑時也對得上；原本只在往前播時切換，倒退回「開燈」會留著「冷白」）
      setText(touchBadgeEl, play.ready ? (S.touchBadgeText || '輕點指紋') : demoBadgeAt(masterTL ? masterTL.time() : 0));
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

  // 真實比例：燈箱正面寬約 4.0 公分、纖細女生食指粗約 1.35 公分 → 食指粗 ≈ 燈箱寬 0.34 倍
  // 這張手部圖的食指粗約為整張圖寬的 0.0555 → 圖寬 = 燈箱寬 × 6.1；超出畫面右側時自然裁切
  const handW = boxPxW * 6.1;
  handImgEl.style.width = `${handW.toFixed(1)}px`;

  const handH = handW * (701 / 1500);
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
  [56, '04', '實木辦公桌', 3], // 桌面這一幕延續「調光」分頁，不要跳回「雙款」
  [67, '05', 'USB-C 充電', 4],
  [76, '05', '背面磁鐵', 5], // 背面磁鐵和貼冰箱都算「磁吸」分頁
  [84, '06', '磁吸瞬貼', 5],
  [95, '07', '桌角收尾', 6]
];

// SHOPLINE 內嵌分頁對應之時間軸秒數（0..100）
const EMBED_TARGETS = [
  { t: 0,    label: '兩款' },
  { t: 15.6, label: '開燈' },
  { t: 29.8, label: '光色' },
  { t: 46.8, label: '亮度' },
  { t: 71.0, label: '充電' },
  { t: 79.8, label: '磁吸' }, // 從背面磁鐵開始看，接著貼冰箱
  { t: 100, label: '體驗' }
];

// 自動播放時，畫面幾乎不動的段落（停留、慢慢轉）播快一點，整支從約 31 秒縮到約 28 秒；其他段落速度不變
const PLAY_FAST = [[6.8, 8.8, 0.6], [20.3, 21.3, 0.6], [38.4, 39.3, 0.6], [44.2, 53.0, 0.3], [63.6, 65.3, 0.6], [71.2, 74.6, 0.6], [79.4, 82.8, 0.6], [88.8, 92.4, 0.6]];
function playSpeedAt(t) {
  if (cableDemo && t >= 69 && t <= 76) return 1 - .35 * smooth01((t - 69) / 1.2) * smooth01((76 - t) / 1.2);
  let k = 1;
  for (const [a, b, extra] of PLAY_FAST) k += extra * smooth01((t - a + 0.4) / 0.8) * smooth01((b - t + 0.4) / 0.8);
  return k;
}

let masterTL = null;
let embedPlaying = false; // 預設絕不自動播放，完全由使用者滾輪／頁籤控制進度！
let embedPlayhead = cableDemo && urlParams.has('usb') ? 67 : 0;
let embedTarget = embedPlayhead;
let embedFlingV = 0;     // 手機放手後的滑行速度（進度／秒）
let lastUserInput = 0;   // 最後一次滑動／滾輪的時間
// 停手自動接著播：客人開始滑過之後，停手 3 秒就從目前位置自動往下播，播到「收尾」停住；一碰就停
const AUTO_IDLE_MS = 3000;
let userEngaged = false;     // 客人滑過／點過章節才算開始（完全沒碰過就停在開頭）
let autoSuppressed = false;  // 客人自己按了暫停：等他下一次滑動前都不自動接著播
let lastPageScrollT = 0;     // 一般網頁模式：最後一次頁面捲動（含手指放開後的慣性）
function markUserInput() {
  lastUserInput = performance.now();
  userEngaged = true;
  autoSuppressed = false;
}
// 背景載入的重活（編譯、上傳貼圖）等使用者停手、畫面也停下來才做，滑動中不會被打斷
function waitQuiet(ms = 350) {
  return new Promise((resolve) => {
    const check = () => {
      const still = Math.abs(embedTarget - embedPlayhead) < 0.05 && Math.abs(embedFlingV) < 0.05 && !embedTween;
      if (performance.now() - lastUserInput > ms && (!IS_EMBED || still)) resolve();
      else setTimeout(check, 120);
    };
    check();
  });
}
let embedTouching = false;

let hudCur = null;
function syncChapterHUD(pct) {
  // 進度條用 transform 縮放（不觸發版面重排），其他只有換章節時才更新
  if (progressFillEl) {
    if (!progressFillEl.dataset.tf) { progressFillEl.dataset.tf = '1'; progressFillEl.style.width = '100%'; progressFillEl.style.transformOrigin = '0 50%'; }
    progressFillEl.style.transform = `scaleX(${(pct / 100).toFixed(4)})`;
  }

  let cur = CHAPTERS[0];
  for (const ch of CHAPTERS) {
    if (pct >= ch[0]) cur = ch;
  }
  if (hudCur !== cur) {
    hudCur = cur;
    hudIdxEl.textContent = cur[1];
    hudNameEl.textContent = cur[2];
    if (IS_EMBED) {
      const activeTab = cur[3];
      embedTabEls.forEach((btn) => {
        const on = Number(btn.dataset.embedCh) === activeTab;
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
  }

  const inPlay = false; // 使用者要求：最後一幕不讓人操控，畫面固定，往上滑就倒退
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

// 磁吸幕：廚房比較亮（冰箱不要太黑）；手機直式畫面兩盞燈上下疊放
const MAGNET_MOOD = 0.42;
const MAG_MOB = { x: 0.2, wY: 0.16, bY: 1.58 };
// 最後試玩台與「桌面」場景：辦公桌一角
const PLAY_CAM = {
  az: (mob) => (mob ? 0.04 : -0.1),
  y: (mob) => (mob ? 2.6 : 2.2),
  r: (mob) => (mob ? 10.8 : 6.6),
  x: (mob) => (mob ? 5.45 : 5.22),
  ly: (mob) => (mob ? 0.86 : 0.66),
  z: -4.28
};

function buildMasterTimeline() {
  if (masterTL) {
    if (masterTL.scrollTrigger) masterTL.scrollTrigger.kill();
    masterTL.kill();
  }

  const mob = isMobile();
  const E = 'power2.inOut';
  const focusX = mob ? 0 : 0.72;
  const baseR = mob ? 6.13 : 4.02;
  fridgeGroup.position.set(mob ? FRIDGE_MOB_OFFSET[0] : 0, mob ? FRIDGE_MOB_OFFSET[1] : 0, 0);

  gsap.set('.panel, .readout-right', { autoAlpha: 0, y: 0 });
  gsap.set('#p-hero', { autoAlpha: 1, y: 0 });

  Object.assign(S, {
    camAz: 0,
    camY: mob ? 0.70 : 0.82,
    camR: mob ? 5.93 : 4.33,
    lookX: mob ? 0 : -0.65, // 電腦版：螢幕支架藏在黑燈正後方
    lookY: mob ? 0.79 : 0.75,
    lookZ: 0,
    wX: mob ? -0.27 : -1.06,
    wY: 0,
    wZ: 0,
    wRotY: 0.22,
    wRotX: 0,
    wScale: REAL,
    bX: mob ? 0.27 : -0.24,
    bY: 0,
    bZ: 0,
    bRotY: -0.22,
    bRotX: 0,
    bScale: REAL,
    // 開場：暗下來的房間、2800K 暖黃光、亮度收斂一點，燈才是畫面的主角（使用者：原本太亮太普通）
    tempW: 2.0,
    tempB: 2.0,
    brightW: 0.72,
    brightB: 0.72,
    pulse: 0,
    wallBlend: 0,
    roomMood: 0.82,
    snapPulse: 0,
    snapFx: 0,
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

  // 每一章的標題用同一種出場：同樣的速度慢慢浮上來；離場同樣往上淡出（磁吸那一幕要更快離場）
  const show = (sel, at) =>
    tl.fromTo(sel, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 1.8, ease: 'power3.out' }, at);
  const hide = (sel, at, dur = 1.5) =>
    tl.to(sel, { autoAlpha: 0, y: -14, duration: Math.min(dur, 1.5), ease: 'power2.in' }, at);

  // ── 00. Hero 收斂 ──
  tl.to('#p-hero', { autoAlpha: 0, y: -34, duration: 3.4, ease: 'power2.in' }, 3.2);
  tl.to(S, { camAz: -0.14, camY: 0.53, camR: baseR, lookY: mob ? 0.70 : 0.62, duration: 3.2, ease: 'sine.inOut' }, 0)
    .to(S, { camAz: 0.32, camY: 1.13, camR: baseR * 0.95, duration: 5.2, ease: 'power1.inOut' }, 3.2);

  // ── 01. 點按開燈（室內柔和暗轉為高級暖暮色，襯托手指輕點與 LED 瞬間亮起！） ──
  tl.to(S, {
    wX: -5.4, wScale: 0.001,
    bX: focusX, bY: 0, bZ: 0, bRotY: -0.22, bScale: REAL,
    brightW: 0, brightB: 0.0,
    roomMood: 0.95,
    camAz: 0.34, camY: mob ? 2.92 : 2.58, camR: mob ? 6.82 : 5.12, lookX: focusX * 0.78, lookY: mob ? 0.76 : 0.71,
    duration: 4.0, ease: E
  }, 8.4);

  show('#p-tap', 10.4, 2.2);

  tl.call(() => { S.touchBadgeText = '輕點'; }, null, 13.8)
    .to(S, { handOpacity: 1, handDx: 34, handDy: -46, handRot: -11, duration: 2.3, ease: 'power2.out' }, 12.1)
    // 手指先移到指紋上（15.9 碰到），按下去之後燈才亮
    .to(S, { handDx: 0, handDy: 2, handRot: -3.5, duration: 1.2, ease: 'power2.inOut' }, 14.7)
    .to(S, { pressY: -0.042, pulse: 1, duration: 0.28, ease: 'power2.out', onStart: () => triggerRipple() }, 15.9)
    .to(S, { brightB: 1.0, tempB: 2.0, duration: 0.5, ease: 'power1.out' }, 16.0)
    .fromTo(S, { flash: 1 }, { flash: 0, duration: 0.9, ease: 'power2.out', immediateRender: false }, 16.0)
    .to(S, {
      pressY: 0, pulse: 0, handDx: 58, handDy: -52, handRot: -12,
      camAz: -0.12, camY: mob ? 2.70 : 2.24, camR: mob ? 7.41 : 5.93, lookX: focusX * 0.74, lookY: mob ? 0.74 : 0.70,
      bRotY: -0.14,
      duration: 2.6, ease: E
    }, 16.5)
    .to(S, { handOpacity: 0, handDx: 150, handDy: -75, duration: 1.6 }, 19.2);

  hide('#p-tap', 20.8, 1.9);

  // ── 02. 點按切換三段光色（3/4 俯角清楚見頂部指紋＋整支燈箱 5 燈珠色溫同步切換！） ──
  show('#p-colors', 23.0, 2.2);

  tl.call(() => { S.touchBadgeText = '冷白'; }, null, 23.0)
    .to(S, {
      camAz: -0.16, camY: mob ? 2.70 : 2.30, camR: mob ? 7.41 : 5.93, lookX: 0, lookY: mob ? 0.74 : 0.70,
      bX: 0, bRotY: 0.14,
      handOpacity: 1, handDx: 0, handDy: -40, handRot: -10,
      duration: 2.2, ease: E
    }, 23.2)
    // 手指落下碰到指紋（25.6），按下去之後才換成冷白
    .to(S, { handDy: 2, handRot: -3.5, duration: 0.6, ease: 'power2.in' }, 25.0)
    .to(S, { pressY: -0.038, pulse: 1, duration: 0.25, ease: 'power2.out', onStart: () => triggerRipple() }, 25.6)
    .to(S, { tempB: 0.0, duration: 0.35, ease: 'power1.out' }, 25.7)
    .to(S, { pressY: 0, pulse: 0, handDy: -42, handRot: -11, bRotY: 0.02, camAz: -0.02, duration: 2.2 }, 26.3)
    .call(() => { S.touchBadgeText = '自然'; }, null, 28.6)
    .to(S, { handDy: 2, handRot: -3.5, duration: 0.9, ease: 'power2.inOut' }, 28.8)
    .to(S, { pressY: -0.038, pulse: 1, duration: 0.25, ease: 'power2.out', onStart: () => triggerRipple() }, 29.7)
    .to(S, { tempB: 1.0, duration: 0.35, ease: 'power1.out' }, 29.8)
    .to(S, { pressY: 0, pulse: 0, handDy: -42, handRot: -11, bRotY: -0.16, camAz: 0.20, duration: 3.1 }, 30.8)
    .call(() => { S.touchBadgeText = '暖黃'; }, null, 34.0)
    .to(S, { handDy: 2, handRot: -3.5, duration: 0.9, ease: 'power2.inOut' }, 34.2)
    .to(S, { pressY: -0.038, pulse: 1, duration: 0.25, ease: 'power2.out', onStart: () => triggerRipple() }, 35.1)
    .to(S, { tempB: 2.0, duration: 0.35, ease: 'power1.out' }, 35.2)
    .to(S, { pressY: 0, pulse: 0, handOpacity: 0, handDx: 150, handDy: -75, duration: 2.2 }, 36.5);

  hide('#p-colors', 38.8, 1.9);

  // ── 03. 長按無段調光（俯角見指尖穩壓指紋感應區，100% → 8% → 100%） ──
  show('#p-dim', 41.0, 2.2);

  tl.call(() => { S.touchBadgeText = '長按'; }, null, 41.0)
    .to(S, {
      camAz: 0.04, camY: mob ? 2.70 : 2.30, camR: mob ? 7.41 : 5.81, lookX: 0, lookY: mob ? 0.74 : 0.70,
      bX: 0, bRotY: -0.08, tempB: 2.0, brightB: 1.0,
      handOpacity: 1, handDx: 0, handDy: -30, handRot: -9,
      duration: 1.6, ease: E
    }, 41.2)
    // 手指落下碰到指紋（43.1）並按住，之後才開始調暗
    .to(S, { handDy: 3, handRot: -3.2, duration: 0.5, ease: 'power2.in' }, 42.6)
    .to(S, { pressY: -0.036, pulse: 1, duration: 0.25, ease: 'power2.out' }, 43.1)
    .to(S, {
      brightB: 0.08, bRotY: 0.14, camR: mob ? 6.95 : 5.36, camAz: -0.12,
      duration: 4.6, ease: 'sine.inOut'
    }, 43.6)
    .to(S, {
      brightB: 1.0, bRotY: -0.10, camR: mob ? 7.41 : 5.81, camAz: 0.12,
      duration: 4.4, ease: 'sine.inOut'
    }, 48.4)
    .to(S, { pressY: 0, pulse: 0, handOpacity: 0, handDx: 150, handDy: -75, duration: 1.8 }, 53.0);

  hide('#p-dim', 53.5, 1.9);

  // ── 04. 下班後的辦公桌一角：兩盞燈放在桌角（盆栽、書、筆筒、便利貼旁），不擋螢幕和鍵盤 ──
  show('#p-desk', 56.5, 2.1);
  // 黑燈落到書上的時間
  const landT = 60.6;
  // 白燈已經亮著放在桌角（鏡頭一路跟著黑燈，放好後才看到它）
  tl.set(S, { wX: CORNER.white[0], wY: CORNER.white[1], wZ: CORNER.white[2], wRotY: -0.1, wRotX: 0, wScale: REAL, brightW: 1.0 }, 55.95);
  // 一鏡到底跟拍：鏡頭鎖住黑燈，燈一直在畫面中間，不拉遠也不繞圈
  tl.to(S, { followB: 1, followPair: 0, duration: 1.2, ease: 'sine.inOut' }, 56.0)
    .to(S, { camAz: mob ? 0.06 : 0.0, camY: mob ? 2.6 : 2.25, camR: mob ? 7.6 : 5.7, duration: landT - 0.6 - 56.0, ease: 'sine.inOut' }, 56.0)
    // 放手後要看的位置先移到桌角（跟拍時看不出來）
    .to(S, { lookX: mob ? 5.45 : 5.22, lookY: mob ? 1.0 : 0.74, lookZ: -4.28, duration: landT - 56.0, ease: 'sine.inOut' }, 56.0)
    // 房間的光跟著慢慢變
    .to(S, {
      wallBlend: 0, roomMood: 0.88, snapPulse: 0, detailLight: 0,
      bRotY: 0.14, bRotX: 0, bScale: REAL,
      brightB: 1.0, tempW: 2.0, tempB: 2.0,
      duration: 6.0, ease: 'sine.inOut'
    }, 56.0)
    // 黑燈被拿起來、滑過桌面輕輕放到書上（先往右再往後，不會穿過螢幕；落地前減速）
    .to(S, { bX: CORNER.black[0], duration: landT - 56.0, ease: 'sine.inOut' }, 56.0)
    .to(S, { bZ: CORNER.black[2], duration: landT - 56.5, ease: 'sine.inOut' }, 56.5)
    .to(S, { bY: 0.75, duration: (landT - 56.0) * 0.48, ease: 'sine.out' }, 56.0)
    .to(S, { bY: CORNER.black[1], duration: (landT - 56.0) * 0.52, ease: 'sine.inOut' }, 56.0 + (landT - 56.0) * 0.48)
    .to(S, { bY: CORNER.black[1] + 0.012, duration: 0.18, ease: 'power2.out' }, landT)
    .to(S, { bY: CORNER.black[1], duration: 0.3, ease: 'power2.in' }, landT + 0.18)
    // 放好後鏡頭放開黑燈、慢慢往後退，露出旁邊亮著的白燈和擺設
    .to(S, { followB: 0, duration: 2.8, ease: 'sine.inOut' }, landT - 0.6)
    .to(S, { camAz: mob ? 0.04 : -0.1, camY: mob ? 2.6 : 2.2, camR: mob ? 10.8 : 6.6, duration: 3.8, ease: 'sine.inOut' }, landT - 0.6);

  hide('#p-desk', 64.8, 1.9);

  // ── 05A. 凌空仰角特寫：底部隱藏式 USB-C 充電孔（100% 還原 IMG_6596） ──
  // 順序：充電 → 背面磁鐵 → 貼冰箱（兩段講磁的接在一起）。白燈在這裡先收起來，到冰箱那幕再出現
  show('#p-usbc', 68.0, 2.1);
  tl.to(S, {
    wX: -5.4, wScale: 0.001,
    bX: mob ? -0.62 : -0.72, bY: 0.30, bZ: 0,
    bRotY: 0.24, bRotX: -1.18, bScale: REAL,
    brightW: 0, brightB: 0.55,
    detailLight: 1.0,
    camAz: -0.09, camY: 0.52, camR: mob ? (cableDemo ? 4.1 : 3.72) : 2.68, lookX: mob ? -0.62 : -0.58, lookY: mob ? 0.97 : 0.64, lookZ: 0,
    duration: 4.0, ease: 'power3.inOut'
  }, 67.0)
    .to(S, { bRotY: -0.22, camAz: 0.09, duration: 4.8, ease: 'sine.inOut' }, 71.0)
    .to(S, { bRotX: cableDemo ? -1.01 : -1.34, camY: 0.36, lookY: mob ? (cableDemo ? .82 : .94) : .89, duration: 2.7, ease: 'sine.inOut' }, 71.0);

  hide('#p-usbc', 74.2, 1.7);

  // ── 05B. 凌空 180° 翻轉：背面整片磁鐵（100% 還原 IMG_6605），接著就飛去貼冰箱 ──
  show('#p-back', 77.2, 1.9);
  tl.to(S, {
    bX: focusX, bY: 0.09, bZ: 0,
    detailLight: 1.0, brightB: 0.55,
    camAz: 0.0, camY: 0.82, camR: mob ? 5.28 : 3.82, lookX: focusX * 0.77, lookY: mob ? 0.71 : 0.69,
    duration: 3.4, ease: 'sine.inOut'
  }, 76.0)
    .to(S, { bRotX: 0.05, duration: 2.9, ease: 'sine.inOut' }, 76.0)
    .to(S, { bRotY: Math.PI - 0.32, duration: 3.1, ease: 'power2.inOut' }, 76.4)
    .to(S, { bRotY: Math.PI + 0.37, bY: 0.12, camAz: -0.12, duration: 3.8, ease: 'sine.inOut' }, 79.5);

  hide('#p-back', 82.4, 1.7);

  // ── 06. 磁吸瞬貼演繹（廚房冰箱：3/4 側角懸浮定位 → 磁吸「啪！」一貼即穩！） ──
  show('#p-magnet', 85.6, 2.0);
  // 階段 1：完整玄關鐵大門就位，雙燈箱懸浮在鐵大門前方，門上浮現柔和磁吸定位光框
  tl.to(S, {
    wallBlend: 1, roomMood: MAGNET_MOOD, detailLight: 0, snapPulse: 0, snapFx: 0,
    wX: mob ? MAG_MOB.x : 0.64, wY: mob ? MAG_MOB.wY : 0.27, wZ: mob ? 0.7 : 0.61, wRotY: 0.34, wRotX: 0.06, wScale: REAL,
    bX: mob ? MAG_MOB.x : 1.33, bY: mob ? MAG_MOB.bY : 0.15, bZ: mob ? 0.78 : 0.67, bRotY: 0.24, bRotX: 0.06, bScale: REAL,
    tempW: 1.0, tempB: 1.0, // 磁吸：兩盞都用自然光，畫面顏色統一
    camAz: -0.42, camY: mob ? 1.62 : 0.97, camR: mob ? 8.35 : 6.56, lookX: mob ? 0.02 : 0.35, lookY: mob ? 1.5 : 0.94, lookZ: 0,
    duration: 2.8, ease: 'power2.out'
  }, 83.8)
    // 明暗節奏：飛過去時場景暗、燈也收暗；越靠近冰箱越亮；「啪」一貼上整個點亮
    .to(S, { magLit: 0.12, brightW: 0.42, brightB: 0.42, duration: 1.4, ease: 'sine.inOut' }, 83.8)
    .to(S, { magLit: 0.45, brightW: 0.74, brightB: 0.74, duration: 2.3, ease: 'sine.in' }, 85.2)
    .to(S, { magLit: 1, duration: 1.5, ease: 'power2.out' }, 87.5)
    .to(S, { brightW: 0.98, brightB: 0.98, duration: 0.7, ease: 'power2.out' }, 87.62)
    // 階段 2：磁吸瞬吸貼合冰箱門（俐落吸附＋柔邊衝擊光波！）
    .to(S, {
      wZ: 0, wRotY: 0, wRotX: 0,
      bZ: 0, bRotY: 0, bRotX: 0,
      snapPulse: 1, snapFx: 1,
      camR: mob ? 8.1 : 6.32,
      duration: 0.78, ease: 'expo.in'
    }, 86.75)
    // 「啪」貼上：鏡頭輕震一下，燈瞬間亮一下再回穩
    .fromTo(S, { kick: 1 }, { kick: 0, duration: 0.55, ease: 'power2.out', immediateRender: false }, 87.53)
    .to(S, { brightW: 1.0, brightB: 1.0, duration: 0.08, ease: 'none' }, 87.53)
    // 吸住後燈光持續映在冰箱門上（不再退回幾乎看不見）
    .to(S, { snapPulse: 0.78, snapFx: 0, camR: mob ? 8.26 : 6.46, duration: 1.65, ease: 'power2.out' }, 87.55)
    // 階段 3：穩固貼合後緩慢電影環繞，完整呈現防盜鐵大門、電子鎖、貓眼與雙燈箱！
    .to(S, { camAz: -0.12, camR: mob ? 7.95 : 6.08, duration: 4.2, ease: 'sine.inOut' }, 88.4)
    // 吸住後兩盞輪流輕輕呼吸一下，畫面不會停住
    .to(S, { brightW: 0.82, duration: 0.8, ease: 'sine.inOut' }, 89.2)
    .to(S, { brightW: 0.98, duration: 0.9, ease: 'sine.inOut' }, 90.0)
    .to(S, { brightB: 0.82, duration: 0.8, ease: 'sine.inOut' }, 90.5)
    .to(S, { brightB: 0.98, duration: 0.9, ease: 'sine.inOut' }, 91.3);

  hide('#p-magnet', 92.4, 0.8); // 燈一拿下來文字就淡出

  // ── 07. 最後深夜辦公桌情境 × 自由互動體驗台（真實比例置於桌邊，暖黃光點亮靜謐辦公室！） ──
  // 一鏡到底：兩盞燈從冰箱上拿下來，鏡頭鎖住兩盞燈中間一起飛回桌角；
  // 途中背景失焦，冰箱往上滑走、桌子升上來；到了背景才清楚，鏡頭放開燈往後退一點
  const flyT = 92.6, arriveT = 97.8;
  tl.to(S, { wZ: 0.35, bZ: 0.35, snapPulse: 0, snapFx: 0, duration: 0.9, ease: 'sine.out' }, flyT)
    .to(S, { followB: 1, followPair: 1, duration: 1.6, ease: 'sine.inOut' }, flyT)
    .to(S, { dofPull: 1, duration: 1.2, ease: 'sine.inOut' }, flyT + 0.4)
    .to(S, { wallBlend: 0, roomMood: 0.86, detailLight: 0, duration: arriveT - flyT - 1.4, ease: 'sine.inOut' }, flyT + 0.7)
    .to(S, {
      wX: CORNER.white[0], wY: CORNER.white[1], bX: CORNER.black[0],
      wRotY: -0.1, bRotY: 0.14, wRotX: 0, bRotX: 0, wScale: REAL, bScale: REAL,
      duration: arriveT - flyT - 0.5, ease: 'sine.inOut'
    }, flyT + 0.5)
    // 兩盞燈飛行時會左右交換位置：電腦版黑燈從白燈上方越過，不會疊在一起
    .to(S, { bY: mob ? CORNER.black[1] : 0.85, duration: mob ? arriveT - flyT - 0.5 : (arriveT - flyT - 0.5) * 0.5, ease: mob ? 'sine.inOut' : 'sine.out' }, flyT + 0.5)
    .to(S, { wZ: CORNER.white[2], bZ: CORNER.black[2], duration: arriveT - flyT - 0.9, ease: 'power1.inOut' }, flyT + 0.9)
    .to(S, { bY: CORNER.black[1], duration: mob ? 0.01 : (arriveT - flyT - 0.5) * 0.5, ease: 'sine.inOut' }, mob ? arriveT : flyT + 0.5 + (arriveT - flyT - 0.5) * 0.5)
    .to(S, { brightW: 1.0, brightB: 1.0, tempW: 2.0, tempB: 2.0, duration: 2.0, ease: 'sine.inOut' }, flyT + 1.5)
    .to(S, { camAz: PLAY_CAM.az(mob), camY: PLAY_CAM.y(mob), camR: mob ? 9.0 : 5.9, duration: arriveT - 0.6 - flyT, ease: 'sine.inOut' }, flyT)
    .to(S, { lookX: PLAY_CAM.x(mob), lookY: PLAY_CAM.ly(mob), lookZ: PLAY_CAM.z, duration: arriveT - flyT, ease: 'sine.inOut' }, flyT)
    .to(S, { dofPull: 0, duration: 1.4, ease: 'sine.inOut' }, arriveT - 0.8)
    .to(S, { followB: 0, camR: PLAY_CAM.r(mob), duration: 2.4, ease: 'sine.inOut' }, arriveT - 0.6);
  tl.set(S, { monHide: 1, landGlow: 0.2 }, flyT)
    // 落地：桌面暖光從燈腳下往外擴散，像燈把整張桌子點亮
    .to(S, { landGlow: 1, duration: 1.9, ease: 'power2.out' }, arriveT - 0.45);
  show('#p-play', 97.6, 2.0);
  // 兩個操作提示一個接一個淡入
  tl.fromTo('.play-hint span, #buyBtn', { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.4, ease: 'power2.out' }, 98.5);
  // 100 之後時間軸停住（最後一幕不開放操控），只剩鏡頭和燈光微微呼吸；往上滑就倒退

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
  const liftY = isUsbc ? 0.30 : (isBack ? 0.14 : (isMagnet ? 0.12 : 0));

  const isDesk = S.pgScene === 'desk';
  // 背面／USB-C 選「雙款」時兩盞燈左右並排（原本都在 x=0 會互相穿插）
  const pairX = both && (isBack || isUsbc) ? 0.30 : 0;
  // 磁吸：電腦左右並排、手機上下疊放；單款就放在畫面中間
  const magW = mob ? [MAG_MOB.x, both ? MAG_MOB.wY : 0.8] : (both ? [0.64, 0.27] : [0.92, 0.19]);
  const magB = mob ? [MAG_MOB.x, both ? MAG_MOB.bY : 0.8] : (both ? [1.33, 0.15] : [0.92, 0.19]);
  gsap.to(S, {
    camAz: isMagnet ? -0.22 : (isDesk ? PLAY_CAM.az(mob) : 0),
    camY: isUsbc ? 0.52 : (isBack ? 0.80 : (isDesk ? PLAY_CAM.y(mob) : (mob ? 1.62 : 1.08))),
    camR: isUsbc ? (mob ? (both ? 5.5 : 3.88) : 2.58) : (isMagnet ? (mob ? 8.2 : 6.37) : (isDesk ? PLAY_CAM.r(mob) : (mob ? 5.5 : 3.66))),
    lookX: isMagnet ? (mob ? 0.02 : 0.40) : (isDesk ? PLAY_CAM.x(mob) : (isUsbc ? -0.62 : 0)),
    lookY: isUsbc ? (mob ? 0.84 : 0.56) : (isMagnet ? (mob ? 1.5 : 0.91) : (isDesk ? PLAY_CAM.ly(mob) : (mob ? 0.57 : 0.79))),
    lookZ: isDesk ? PLAY_CAM.z : 0,
    wallBlend: isMagnet ? 1 : 0,
    roomMood: isMagnet ? MAGNET_MOOD : (isDesk ? 0.86 : 0.35),
    detailLight: (isBack || isUsbc) ? 1 : 0,
    wX: isMagnet ? magW[0] : (isDesk ? CORNER.white[0] : (isUsbc ? -0.62 : 0) - pairX),
    wY: isMagnet ? magW[1] : (isDesk ? CORNER.white[1] : liftY + (isUsbc ? 0 : 0.07)),
    wZ: isDesk ? CORNER.white[2] : 0,
    wRotY: isBack ? Math.PI - 0.18 : (isDesk ? -0.1 : rotYBase),
    wRotX: rotXBase,
    wScale: S.pgVariant === 'black' ? 0.001 : REAL,
    bX: isMagnet ? magB[0] : (isDesk ? CORNER.black[0] : (isUsbc ? -0.62 : 0) + pairX),
    bY: isMagnet ? magB[1] : (isDesk ? CORNER.black[1] : liftY + (isUsbc ? 0 : 0.07)),
    bZ: isDesk ? CORNER.black[2] : 0,
    bRotY: isBack ? Math.PI + 0.18 : (isDesk ? 0.14 : (both && !isMagnet ? -0.22 : rotYBase)),
    bRotX: rotXBase,
    bScale: S.pgVariant === 'white' ? 0.001 : REAL,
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
    touchSimLabel.textContent = '觸控';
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
    touchSimLabel.textContent = dimDir < 0 ? '調暗中' : '調亮中';
    let lastT = performance.now();
    const step = (now) => {
      const dt = (now - lastT) / 1000;
      lastT = now;
      S.pgBright = Math.max(0.06, Math.min(1.0, S.pgBright + dimDir * dt * 0.58));
      if (S.pgBright <= 0.06) { dimDir = 1; touchSimLabel.textContent = '最暗'; }
      if (S.pgBright >= 1.0) { dimDir = -1; touchSimLabel.textContent = '最亮'; }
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
    userEngaged = true;
    lastUserInput = performance.now();
    autoSuppressed = !autoReelActive;   // 客人自己按暫停：下次滑動前不自動接著播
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
if (!IS_EMBED) {
  // 一般網頁模式：客人自己滑動／按鍵才算操作；自動演示造成的捲動不算
  window.addEventListener('wheel', markUserInput, { passive: true });
  window.addEventListener('touchstart', () => { stopAutoReel(); markUserInput(); }, { passive: true });
  window.addEventListener('touchmove', markUserInput, { passive: true });
  window.addEventListener('keydown', (e) => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'Home', 'End'].includes(e.key)) { stopAutoReel(); markUserInput(); } });
  window.addEventListener('scroll', () => { if (!autoReelActive) lastPageScrollT = performance.now(); }, { passive: true });
}

document.querySelectorAll('[data-scroll-p]').forEach((a) => {
  a.addEventListener('click', (e) => {
    e.preventDefault();
    stopAutoReel();
    markUserInput();
    const p = Number(a.dataset.scrollP);
    const maxY = document.documentElement.scrollHeight - window.innerHeight;
    const targetY = Math.round(maxY * p);
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  });
});

// SHOPLINE ?embed=1 內嵌模式控制（滑鼠滾輪直控進度 + 一鍵直達章節，不自動亂跳）
let embedTween = null;
// 下方章節列：自動播放時 2.5 秒沒人碰就慢慢淡掉，一碰畫面（或滑鼠移過）就再出現；暫停或播完都一直顯示
let barIdleTimer = null;
function wakeEmbedBar() {
  if (!IS_EMBED) return;
  document.body.classList.remove('bar-idle');
  clearTimeout(barIdleTimer);
  barIdleTimer = setTimeout(() => {
    if (embedPlaying) document.body.classList.add('bar-idle');
  }, 2500);
}
if (IS_EMBED) {
  for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown']) window.addEventListener(ev, wakeEmbedBar, { passive: true });
}

function setEmbedPlaying(play) {
  embedPlaying = play;
  wakeEmbedBar();
  if (embedPlayBtn) {
    embedPlayBtn.classList.toggle('active', play);
    embedPlayBtn.setAttribute('aria-pressed', play ? 'true' : 'false');
  }
  if (embedPlayLabel) embedPlayLabel.textContent = play ? '播放中' : '播放';
  if (play && embedPlayhead >= 94) {
    embedPlayhead = 0;
    embedTarget = 0;
  }
}
if (IS_EMBED) setEmbedPlaying(false);

if (embedPlayBtn) {
  embedPlayBtn.addEventListener('click', () => {
    if (embedTween) { embedTween.kill(); embedTween = null; }
    const wasPlaying = embedPlaying;
    setEmbedPlaying(!embedPlaying);
    userEngaged = true;
    lastUserInput = performance.now();
    autoSuppressed = wasPlaying;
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
    embedFlingV = 0;
    markUserInput();
    embedTarget = Math.max(0, Math.min(100, embedTarget + e.deltaY * 0.032));
  }, { passive: false });

  let embedTouchY = 0;
  let embedTouchT = 0;
  let embedTouchActive = false;
  window.addEventListener('touchstart', (e) => {
    if (S.playground || e.target.closest('.embed-bar, .control-dock')) {
      embedTouchActive = false;
      return;
    }
    embedTouchActive = true;
    embedTouching = true;
    embedFlingV = 0;
    embedTouchY = e.touches[0].clientY;
    embedTouchT = performance.now();
    lastUserInput = embedTouchT;
    // 手指一碰到畫面，自動播放就停下來，換客人自己控制
    if (embedPlaying) setEmbedPlaying(false);
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (play.hold || play.spin) { if (e.cancelable) e.preventDefault(); return; }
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
    markUserInput();
    // 記下手指速度（每秒走多少進度），放手後照這個速度慢慢滑停，像原生捲動一樣有慣性
    const now = performance.now();
    const v = (dy * 0.14) / Math.max(8, now - embedTouchT) * 1000;
    embedFlingV = embedFlingV * 0.6 + v * 0.4;
    embedTouchT = now;
  }, { passive: false });

  const endTouch = () => {
    embedTouchActive = false;
    embedTouching = false;
    // 停住一下才放手（超過 0.12 秒沒動）就不滑行
    if (performance.now() - embedTouchT > 120) embedFlingV = 0;
    embedFlingV = Math.max(-40, Math.min(40, embedFlingV));
  };
  window.addEventListener('touchend', endTouch, { passive: true });
  window.addEventListener('touchcancel', endTouch, { passive: true });
}

embedTabEls.forEach((btn) => {
  btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.embedCh);
    const targetT = EMBED_TARGETS[idx]?.t ?? 0;
    setEmbedPlaying(false);
    if (embedTween) embedTween.kill();
    embedFlingV = 0;
    markUserInput();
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
      },
      onComplete: () => { embedTween = null; lastUserInput = performance.now(); }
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

// ---------------------------------------------------------------------------
// 最後一幕：看的人自己玩燈（跟實品頂部指紋一樣）
//   點一下 → 四段循環（冷白 → 自然 → 暖黃 → 關燈 → 冷白…）；按住 → 慢慢調亮或調暗（每次按住方向相反）
//   點在某一盞燈上只控制那一盞，點在空白處兩盞一起
// ---------------------------------------------------------------------------
const PLAY_AT = 98.4;       // 收尾動畫停好之後才開放
const HOLD_MS = 380;        // 按住超過這個時間算長按
const TEMP_NAMES = ['冷白 6000K', '自然 4200K', '暖黃 2800K', '關燈'];
const playRay = new THREE.Raycaster();
const playNdc = new THREE.Vector2();
const lampKey = (lamp) => (lamp === whiteLamp ? 'W' : 'B');

function pickPlayLamps(x, y) {
  playNdc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  playRay.setFromCamera(playNdc, camera);
  const roots = [whiteLamp, blackLamp].filter((l) => l.shown).map((l) => l.root);
  const hit = playRay.intersectObjects(roots, true).find((h) => h.object.visible);
  if (hit) {
    let o = hit.object;
    while (o && o !== whiteLamp.root && o !== blackLamp.root) o = o.parent;
    if (o) return [o === whiteLamp.root ? whiteLamp : blackLamp];
  }
  return [blackLamp, whiteLamp];
}

function demoBadgeAt(t) {
  if (t < 23.0) return '輕點';
  if (t < 28.6) return '冷白';
  if (t < 34.0) return '自然';
  if (t < 41.0) return '暖黃';
  return '長按';
}

function showPlayBadge(lamp, text, ms) {
  S.activeLamp = lamp === whiteLamp ? 'white' : 'black';
  S.touchBadgeText = text;
  play.badgeUntil = performance.now() + ms;
}

window.addEventListener('pointerdown', (e) => {
  if (!play.ready || e.button > 0 || play.down) return;
  if (e.target.closest && e.target.closest('a, button, .embed-bar, .top-nav, .control-dock')) return;
  play.down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
  play.lamps = pickPlayLamps(e.clientX, e.clientY);
  clearTimeout(play.timer);
  play.timer = setTimeout(() => {
    if (!play.down || !play.ready) return;
    play.hold = true;
    const k0 = lampKey(play.lamps[0]);
    if (play.off[k0]) {
      // 關著時按住：從很暗開始慢慢變亮（實品也是這樣）
      for (const l of play.lamps) { const k = lampKey(l); play.off[k] = false; S['bright' + k] = 0.05; }
      play.dir = 1;
    } else {
      const b = S['bright' + k0];
      // 已經最亮就往暗調、已經最暗就往亮調，其他時候跟上一次相反
      play.dir = b >= 0.98 ? -1 : b <= 0.07 ? 1 : -play.dir;
    }
    S.activeLamp = play.lamps[0] === whiteLamp ? 'white' : 'black';
    gsap.to(S, { pressY: -0.03, duration: 0.12, overwrite: 'auto' });
    triggerRipple();
  }, HOLD_MS);
});

window.addEventListener('pointermove', (e) => {
  if (!play.down || play.hold || e.pointerId !== play.down.id) return;
  const mx = e.clientX - play.down.x, my = e.clientY - play.down.y;
  if (play.spin) {
    // 左右滑動：轉被按到的那盞燈看側面（放開後會慢慢轉回來）
    const a = THREE.MathUtils.clamp(mx / window.innerWidth * 4.2, -1.3, 1.3);
    for (const l of play.lamps) S[l === whiteLamp ? 'spinW' : 'spinB'] = a;
    return;
  }
  // 明顯往左右滑：改成轉燈；其他移動就是在滑動頁面，不算點也不算長按
  if (Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my) * 1.6) {
    clearTimeout(play.timer);
    play.spin = true;
    gsap.killTweensOf(S, 'spinW,spinB');
    return;
  }
  if (Math.hypot(mx, my) > 10) {
    clearTimeout(play.timer);
    play.down = null;
  }
});

function endPlayPress(e) {
  if (!play.down || e.pointerId !== play.down.id) return;
  clearTimeout(play.timer);
  if (play.spin) {
    play.spin = false;
    gsap.to(S, { spinW: 0, spinB: 0, duration: 1.4, ease: 'power3.inOut', delay: 0.6 });
  } else if (play.hold) {
    gsap.to(S, { pressY: 0, duration: 0.2, overwrite: 'auto' });
  } else if (e.type === 'pointerup' && play.ready) {
    // 點一下：冷白 → 自然 → 暖黃 → 關燈 → 冷白…（被點的那盞決定下一段，兩盞一起時一起換成同一段）
    const k0 = lampKey(play.lamps[0]);
    const cur = play.off[k0] ? 3 : Math.round(S['temp' + k0]);
    const next = (cur + 1) % 4;
    const to = {};
    for (const l of play.lamps) {
      const k = lampKey(l);
      if (next === 3) {
        if (!play.off[k]) play.keep[k] = S['bright' + k];   // 記住關燈前的亮度，再打開時回到原本亮度
        play.off[k] = true;
        to['bright' + k] = 0;
      } else {
        if (play.off[k]) { play.off[k] = false; to['bright' + k] = play.keep[k] || 1; }
        to['temp' + k] = next;
      }
    }
    gsap.to(S, { ...to, duration: next === 3 ? 0.3 : 0.18, ease: 'power1.out' });
    S.activeLamp = play.lamps[0] === whiteLamp ? 'white' : 'black';
    gsap.fromTo(S, { pressY: -0.03 }, { pressY: 0, duration: 0.22, ease: 'power2.out', overwrite: 'auto' });
    triggerRipple();
    showPlayBadge(play.lamps[0], TEMP_NAMES[next], 1200);
  }
  play.down = null;
  play.hold = false;
}
window.addEventListener('pointerup', endPlayPress);
window.addEventListener('pointercancel', endPlayPress);
// 長按時不要跳出系統選單
window.addEventListener('contextmenu', (e) => { if (play.ready) e.preventDefault(); });

// 結尾「立即選購」：嵌入網址帶 &buy=商品網址 才出現（只接受孫女官網的網址）
const buyBtnEl = document.getElementById('buyBtn');
{
  const buy = new URLSearchParams(location.search).get('buy');
  if (buyBtnEl && buy && /^https:\/\/(www\.)?sunnu\.co\//.test(buy)) {
    buyBtnEl.href = buy;
    buyBtnEl.hidden = false;
  }
}

function updatePlay(dt) {
  const ready = !!masterTL && masterTL.time() >= PLAY_AT && !S.playground;
  if (ready !== play.ready) {
    play.ready = ready;
    document.body.classList.toggle('play-ready', ready);
    if (ready) play.savedBadge = S.touchBadgeText;
    if (!ready) {
      S.touchBadgeText = play.savedBadge || S.touchBadgeText;
      // 離開最後一幕：放開按住狀態，示範動畫的手指回到原本那盞燈
      clearTimeout(play.timer);
      play.down = null;
      play.hold = false;
      play.badgeUntil = 0;
      play.off.W = play.off.B = false;
      play.spin = false;
      gsap.to(S, { spinW: 0, spinB: 0, duration: 0.6, ease: 'power2.out' });
      S.activeLamp = 'black';
    }
  }
  if (!play.hold) return;
  let pct = 0;
  for (const l of play.lamps) {
    const k = 'bright' + lampKey(l);
    S[k] = THREE.MathUtils.clamp(S[k] + play.dir * dt * 0.5, 0.05, 1);
    pct = Math.round(S[k] * 100);
  }
  showPlayBadge(play.lamps[0], `亮度 ${pct}%`, 900);
}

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
// 開頭：兩盞燈先暗著（只透一點微光），看的人往下滑才慢慢點亮（白款先亮、黑款跟上），往回滑又變暗
// 保險：畫面已經被看到（在購物頁裡捲到這一區）卻 5 秒都沒滑，就自動慢慢亮起來
const INTRO_GLOW = 0;              // 還沒點亮時全暗（使用者要求：開頭關燈，看不到燈珠）
const INTRO_W = [0.2, 3.4];        // 白款：進度從 0.2 亮到 3.4
const INTRO_B = [1.0, 4.6];        // 黑款：晚一點跟上
const intro = { auto: 0, scrolled: false, timer: 0, seen: false, cue: '' };
const smooth01 = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };

function playHeroIgnitionIntro() {
  S.introMulW = S.introMulB = INTRO_GLOW;
  S.introCamZ = 0.48;
  const armAuto = () => {
    clearTimeout(intro.timer);
    if (intro.scrolled || intro.auto > 0) return;
    intro.timer = setTimeout(() => {
      if (intro.scrolled) return;
      // 5 秒都沒滑：從頭自動播放整段（客人一滑／一按就停，交給既有的接手邏輯）
      userEngaged = true;
      autoSuppressed = false;
      lastUserInput = performance.now();
      if (IS_EMBED) {
        setEmbedPlaying(true);
      } else {
        autoReelActive = true;
        if (btnAutoReel) btnAutoReel.classList.add('playing');
        if (autoReelText) autoReelText.textContent = '暫停演示';
      }
    }, 5000);
  };
  // 在 SHOPLINE 裡是 iframe：要等這一區真的出現在客人螢幕上才開始數 5 秒
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      const vis = entries.some((en) => en.isIntersecting);
      if (vis && !intro.seen) { intro.seen = true; armAuto(); }
      else if (!vis && intro.seen) { intro.seen = false; clearTimeout(intro.timer); }
    }, { threshold: 0.5 }).observe(document.getElementById('stageFixed'));
  } else {
    armAuto();
  }
}

function updateIntroLight() {
  const pct = masterTL ? masterTL.time() : 0;
  if (pct > 0.2 && !intro.scrolled) { intro.scrolled = true; clearTimeout(intro.timer); }
  const wLit = Math.max(smooth01((pct - INTRO_W[0]) / (INTRO_W[1] - INTRO_W[0])), intro.auto);
  const bLit = Math.max(smooth01((pct - INTRO_B[0]) / (INTRO_B[1] - INTRO_B[0])), smooth01(intro.auto * 1.25 - 0.25));
  S.introMulW = lerp(INTRO_GLOW, 1, wLit);
  S.introMulB = lerp(INTRO_GLOW, 1, bLit);
  // 鏡頭也跟著點亮慢慢往前推一點
  S.introCamZ = 0.48 * (1 - Math.max(smooth01(pct / INTRO_B[1]), intro.auto));
  // 「往下滑・點亮」提示：一開始滑或自動點亮就淡掉
  const cue = (Math.max(0, 1 - pct * 0.5) * (1 - intro.auto)).toFixed(2);
  if (scrollCueEl && cue !== intro.cue) { intro.cue = cue; scrollCueEl.style.opacity = cue; }
}

// ---------------------------------------------------------------------------
// 主渲染迴圈
// ---------------------------------------------------------------------------
let lastFrameTime = 0;

function updateAutoResume() {
  if (!userEngaged || autoSuppressed || play.down || S.playground) return;
  const now = performance.now();
  if (now - lastUserInput < AUTO_IDLE_MS) return;
  if (IS_EMBED) {
    if (embedPlaying || embedTween || embedTouching || !masterTL) return;
    if (Math.abs(embedFlingV) > 0.05 || Math.abs(embedTarget - embedPlayhead) > 0.05) return; // 還在滑行
    if (embedPlayhead >= PLAY_AT - 0.5) return;  // 已經在收尾
    setEmbedPlaying(true);
  } else {
    if (autoReelActive || now - lastPageScrollT < 600) return;  // 手指放開後頁面還在慣性捲動
    const maxY = document.documentElement.scrollHeight - window.innerHeight;
    if (window.scrollY >= maxY * 0.97) return;
    autoReelActive = true;
    if (btnAutoReel) btnAutoReel.classList.add('playing');
    if (autoReelText) autoReelText.textContent = '暫停演示';
  }
}

const cssVarCache = new Map();
function setCssVar(k, v) {
  if (cssVarCache.get(k) === v) return;
  cssVarCache.set(k, v);
  document.documentElement.style.setProperty(k, v);
}
function setText(el, v) {
  if (el && el.textContent !== v) el.textContent = v;
}
let lastColorKey = '';
let lastDimPct = -1;

// 燈箱被滑出畫面或切到別的分頁：整個停下來不算圖，手機省電（回來再接著動）
let stageOnScreen = true;
if ('IntersectionObserver' in window) {
  new IntersectionObserver((entries) => {
    stageOnScreen = entries.some((en) => en.isIntersecting);
  }).observe(stageFixedEl);
}

function renderFrame(time) {
  if (!stageOnScreen || document.hidden) { lastFrameTime = 0; return; }
  const dt = lastFrameTime ? Math.min(0.05, time - lastFrameTime) : 0.016;
  lastFrameTime = time;

  // 全頁自動演示平滑推進滾動（僅使用者主動按右上角「自動演示」才會動）
  if (autoReelActive && !IS_EMBED) {
    const maxY = document.documentElement.scrollHeight - window.innerHeight;
    const nextY = window.scrollY + maxY * (dt / 32); // 約 32 秒走完整支產品片
    if (nextY >= maxY - 1) {
      window.scrollTo(0, maxY);
      stopAutoReel();
    } else {
      window.scrollTo(0, nextY);
    }
  }
  updateAutoResume();

  // SHOPLINE ?embed=1：滾輪平滑插值控時軸（預設不自動播放，僅手動開啟才輪播）
  if (IS_EMBED && masterTL) {
    if (embedPlaying && !S.playground) {
      embedTarget += dt * 3.2 * playSpeedAt(embedTarget);
      // 播到「收尾」就停住，讓客人自己玩燈（不再跳回開頭重播）
      if (embedTarget >= 100) { embedTarget = 100; setEmbedPlaying(false); }
    }
    if (!embedTouching && Math.abs(embedFlingV) > 0.05) {
      embedTarget = Math.max(0, Math.min(100, embedTarget + embedFlingV * dt));
      embedFlingV *= Math.exp(-dt * 3.2);
      if (embedTarget <= 0 || embedTarget >= 100) embedFlingV = 0;
    }
    if (Math.abs(embedTarget - embedPlayhead) > 0.005) {
      // 依實際經過時間追上（60Hz、120Hz 手機感覺一樣），不會忽快忽慢
      embedPlayhead = lerp(embedPlayhead, embedTarget, 1 - Math.exp(-dt * 8.5));
      masterTL.time(embedPlayhead, false);
      syncChapterHUD(embedPlayhead);
    }
  }

  updatePlay(dt);
  updateIntroLight();
  // 收尾停住後：鏡頭和燈光微微呼吸，畫面不會死掉
  const endK = masterTL && !S.playground ? smooth01((masterTL.time() - 98.6) / 1.4) : 0;
  if (endK > 0) {
    const br = 1 - endK * 0.06 * (0.5 + 0.5 * Math.sin(time * 1.3));
    S.introMulW *= br;
    S.introMulB *= br;
  }

  // 微幅電影滑鼠視差平滑跟隨
  S.mouseAz += (S.targetMouseAz - S.mouseAz) * 0.05;
  S.mouseY += (S.targetMouseY - S.mouseY) * 0.05;
  const useParallax = !S.playground && S.handOpacity < 0.05;
  // 一鏡到底跟拍：看的點從原本的位置慢慢鎖到燈上（followPair：跟黑燈或兩盞燈中間）
  let lkX = S.lookX, lkY = S.lookY, lkZ = S.lookZ;
  if (S.followB > 0) {
    const fp = S.followPair;
    lkX = lerp(lkX, lerp(S.bX, (S.wX + S.bX) / 2, fp), S.followB);
    lkY = lerp(lkY, S.lookY + 0.3 * lerp(S.bY, (S.wY + S.bY) / 2, fp), S.followB);
    lkZ = lerp(lkZ, lerp(S.bZ, (S.wZ + S.bZ) / 2, fp), S.followB);
  }
  // 跟拍時走弧線，翻面時退開留空間，倒拖也沿用相同路徑
  const frameT = masterTL.time();
  if (updateCable) updateCable(S.playground ? 0 : frameT);
  const arc = (start, len) => Math.sin(Math.PI * clamp01((frameT - start) / len)) ** 2;
  const carry = arc(56, 4.6), turn = arc(76, 3.5), home = arc(92.6, 5.2);
  const lift = arc(67, 4), port = arc(71, 5), approach = arc(83.8, 3.73);
  const sweep = arc(0, 8.4);
  for (const lamp of [whiteLamp, blackLamp]) {
    lamp.bodyMat.envMapRotation.y = lamp.capMat.envMapRotation.y = lamp.frontMat.envMapRotation.y = -0.82 * sweep;
    lamp.magnetPadMat.envMapRotation.y = 0.48 - 1.1 * smooth01((frameT - 79) / 4.5);
  }
  const effAz = S.camAz + 0.18 * carry - 0.22 * turn + 0.13 * home + (useParallax ? S.mouseAz : 0) + endK * 0.035 * Math.sin(time * 0.22);
  const effY = S.camY + (useParallax ? S.mouseY * Math.min(1, S.camR / 11.4) : 0); // 視差幅度跟鏡頭距離成正比
  const effR = S.camR + S.introCamZ + 0.82 * turn - 0.57 * port + 0.34 * approach - endK * 0.18 * (0.5 - 0.5 * Math.cos(time * 0.16));

  camera.position.set(
    lkX + effR * Math.sin(effAz),
    effY + 0.29 * carry - 0.18 * approach,
    lkZ + effR * Math.cos(effAz)
  );
  if (S.kick > 0.001) { // 貼上冰箱那一下的輕震（越來越小）
    camera.position.y += Math.sin(time * 48) * S.kick * 0.022;
    camera.position.x += Math.sin(time * 37 + 1) * S.kick * 0.012;
  }
  camera.lookAt(lkX, lkY, lkZ);
  camera.rotateZ(0.065 * carry - 0.08 * lift - 0.105 * turn - 0.045 * home + 0.032 * approach);
  if (camZoomK < 1) { // 矮框手機：冰箱那幕不拉近，飛回桌角後只拉近一半（不擋到上方提示）
    const tt = masterTL ? masterTL.time() : 0;
    applyCameraZoom(Math.max(S.wallBlend, 0.5 * smooth01((tt - 92.6) / 5.2)));
  }
  dofPass.comp.material.uniforms.uFocus.value = Math.hypot(camera.position.x - lkX, camera.position.y - lkY, camera.position.z - lkZ);

  S.dragRotY += (S.targetDragY - S.dragRotY) * 0.09;
  S.dragRotX += (S.targetDragX - S.dragRotX) * 0.09;
  const dY = S.playground ? S.dragRotY : 0;
  const dX = S.playground ? S.dragRotX : 0;

  const pW = S.activeLamp === 'white' ? S.pressY * S.wScale : 0;
  const pB = S.activeLamp === 'black' ? S.pressY * S.bScale : 0;

  whiteLamp.root.position.set(S.wX, S.wY + pW, S.wZ);
  whiteLamp.pivot.rotation.set(S.wRotX + dX, S.wRotY + dY + S.spinW - 0.21 * home, 0.08 * home);
  whiteLamp.root.scale.setScalar(Math.max(0.0001, S.wScale));
  setLampShown(whiteLamp, S.wScale > 0.02);

  blackLamp.root.position.set(S.bX, S.bY + pB, S.bZ);
  blackLamp.pivot.rotation.set(S.bRotX + dX - 0.1 * carry, S.bRotY + dY + S.spinB + 0.24 * home,
    -0.14 * carry + 0.17 * lift - 0.13 * turn - 0.075 * home);
  blackLamp.root.scale.setScalar(Math.max(0.0001, S.bScale));
  setLampShown(blackLamp, S.bScale > 0.02);

  // 深夜下班靜謐辦公桌氛圍（環境降暗、純暖自然調無冷色，讓 4200K 燈箱發光成為桌面唯一主角！）
  const mood = clamp01(S.roomMood);
  scene.background.copy(BG_DAY).lerp(BG_TWILIGHT, mood);
  scene.fog.color.copy(scene.background);
  // 霧只留極淡空氣透視（原本的濃霧會把黑位抬成灰褐色，失去 Apple 暗調的純淨深黑）
  scene.fog.density = lerp(0.010, 0.015, mood);
  scene.environmentIntensity = lerp(0.42, 0.2, mood);
  hemiLight.intensity = lerp(0.07, 0.03, mood);
  // 夜裡的室內光是中性的（暖色只來自燈箱），越晚越暗，燈箱附近的暖光和影子才看得出來
  windowRectLight.color.copy(AMB_WARM).lerp(AMB_NEUTRAL, mood);
  windowKeyLight.color.copy(AMB_WARM).lerp(AMB_NEUTRAL, mood);
  rimLight.color.copy(AMB_WARM).lerp(AMB_NEUTRAL, mood);
  windowRectLight.intensity = lerp(0.85, 0.25, mood);
  windowKeyLight.intensity = lerp(1.05, 0.3, mood);
  rimLight.intensity = lerp(1.15, 0.34, mood);
  // 牆、桌、格柵用接近真實的中性淺色（淺灰米牆、淺橡木），燈光的明暗變化才會出現在上面
  // 牆是真實的淺色灰泥（反光率高），夜裡只有燈箱附近被照亮，遠處自然暗下來
  studioBackWallMat.color.setRGB(lerp(0.17, 0.24, mood), lerp(0.164, 0.232, mood), lerp(0.155, 0.22, mood));
  deskMat.color.setRGB(lerp(0.56, 0.44, mood), lerp(0.53, 0.41, mood), lerp(0.5, 0.38, mood));
  slatMat.color.setRGB(lerp(0.2, 0.12, mood), lerp(0.16, 0.1, mood), lerp(0.122, 0.08, mood));
  gradePass.uniforms.uTime.value = time;
  const flight = Math.max(carry, lift, turn, approach, home);
  dofPass.comp.material.uniforms.uDof.value = Math.max(S.dofPull, 0.75 * flight, 0.44 * port, 0.42 * arc(10, 10));
  dofPass.travel = 2.8 * flight * clamp01(Math.abs(frameT - lastShotTime) * 14);
  lastShotTime = frameT;

  deskEnvGroup.visible = S.wallBlend < 0.96;
  monitorGroup.visible = S.monHide < 0.5;
  deskEnvGroup.position.y = -S.wallBlend * 3.8;
  wallWashSpot.intensity = (1 - S.wallBlend) * lerp(10.5, 2.6, mood);
  magnetSpot.intensity = S.wallBlend * lerp(5, 28, S.magLit);
  // 冰箱主要靠環境反光照亮：磁吸飛過去時一起收暗，貼上後回到全亮
  const magK = lerp(0.22, 1, S.magLit);
  fridgePaintMat.envMapIntensity = 1.6 * magK;
  fridgeHandleMat.envMapIntensity = 1.25 * magK;
  entryWallMat.envMapIntensity = magK;
  if (S.magLit < 1) { const dk = lerp(1, magK, S.wallBlend); windowRectLight.intensity *= dk; windowKeyLight.intensity *= dk; rimLight.intensity *= dk; hemiLight.intensity *= dk; scene.environmentIntensity *= dk; }

  wallEnvGroup.visible = S.wallBlend > 0.02;
  if (wallEnvGroup.visible) {
    const targetWallZ = -(BODY_D / 2 + CAP_D / 2) * REAL - 0.006; // 燈箱背面剛好貼在門板上
    wallEnvGroup.position.z = lerp(-6.5, targetWallZ, S.wallBlend);
    // 跟桌子反方向上下移動（桌子往下、冰箱從上面下來；回桌面時反過來），兩個場景像電梯一樣接起來，不會突然切換
    wallEnvGroup.position.y = (1 - S.wallBlend) * 3.8;

    // 1. 磁吸懸浮期間的柔和矩形定位投影（在鐵大門表面柔和呼吸，取代醜陋塑膠大圓環！）
    // 定位光框已關閉（真實磁鐵不會發光框），不再每格打開

    // 2. 磁吸貼合瞬間的柔邊金屬衝擊光波（全羽化漸層，無任何多邊形硬邊！）
    const sp = S.snapFx;  // 光框與光波只跟著「啪」那一下（燈光映在門上的光暈另外由 snapPulse 持續）
    for (const m of [snapHaloW, snapHaloB]) m.visible = sp > 0.01;
    snapRingW.visible = snapRingB.visible = false;
    const waveScale = 0.72 + (1 - sp) * 1.15;

    snapRingW.position.set(S.wX, S.wY + H * 0.5 * S.wScale, 0.018);
    snapRingW.scale.setScalar(S.wScale * (1.02 + (1 - sp) * 0.18));
    snapRingW.material.opacity = 0; // 圈線看起來廉價，只留柔光
    snapRingW.material.color.copy(tmpColorW);

    snapHaloW.position.set(S.wX, S.wY + H * 0.5 * S.wScale, 0.014);
    snapHaloW.scale.setScalar(S.wScale * waveScale);
    snapHaloW.material.opacity = sp * 0.75 * S.wallBlend;
    snapHaloW.material.color.copy(tmpColorW);

    snapRingB.position.set(S.bX, S.bY + H * 0.5 * S.bScale, 0.018);
    snapRingB.scale.setScalar(S.bScale * (1.02 + (1 - sp) * 0.18));
    snapRingB.material.opacity = 0;
    snapRingB.material.color.copy(tmpColorB);

    snapHaloB.position.set(S.bX, S.bY + H * 0.5 * S.bScale, 0.014);
    snapHaloB.scale.setScalar(S.bScale * waveScale);
    snapHaloB.material.opacity = sp * 0.75 * S.wallBlend;
    snapHaloB.material.color.copy(tmpColorB);
  }

  sampleTempColor(S.tempW, tmpColorW, tmpEmisW);
  sampleTempColor(S.tempB, tmpColorB, tmpEmisB);
  const gW = whiteLamp.shown ? lampLevel(S.brightW) * S.introMulW : 0;
  const gB = blackLamp.shown ? lampLevel(S.brightB) * S.introMulB : 0;
  const maxGlow = Math.max(gW, gB);
  renderer.toneMappingExposure = 0.99 - 0.09 * maxGlow + 0.12 * S.flash + 0.07 * S.kick;

  applyLampLight(whiteLamp, gW, tmpColorW, tmpEmisW, time, S.activeLamp === 'white');
  applyLampLight(blackLamp, gB, tmpColorB, tmpEmisB, time, S.activeLamp === 'black');

  // 開場、開燈、光色、調光、冰箱：各幕 Blender 另外算好的光（燈在那一幕的位置時才用，同時只用一組）
  const heroMix = updateBakeSets(gW, gB);
  if (bakeState.ready) {
    const mixB = bakeNear(whiteLamp, CORNER.white, -0.1) * bakeNear(blackLamp, CORNER.black, 0.14) * (1 - S.wallBlend);
    BAKE_U.uBakeMix.value = mixB;
    BAKE_U.uBakeColBase.value.setScalar(BAKE_K.base);
    // 燈箱縮小（試玩台切換單款）時，發光面積跟著變小
    BAKE_U.uBakeColW.value.copy(tmpColorW).multiplyScalar(gW * BAKE_K.w * (S.wScale / REAL) ** 2);
    BAKE_U.uBakeColB.value.copy(tmpColorB).multiplyScalar(gB * BAKE_K.b * (S.bScale / REAL) ** 2);
    for (const { m, src, trueCol } of bakeState.moodMats) m.color.copy(src.color).lerp(trueCol, mixB);
    for (const [m, o] of BAKE_FADE_AO) m.opacity = o * (1 - mixB) * (1 - heroMix);
    // 完全用算好的光時，新道具的影子已經畫在貼圖裡，不必每格再算一次即時影子（省效能）
    const live = mixB < 0.999;
    if (bakeState.liveShadow !== live) {
      bakeState.liveShadow = live;
      for (const mesh of bakeState.liveShadowMeshes || []) mesh.castShadow = live;
    }
  }

  // 實拍鏡頭柔和微光暈（深夜辦公桌自然光暈更明顯飽滿！）
  // 鏡頭光暈：半徑放大、強度隨亮度與房間暗度提升，讓發光在暗處有空氣感而非只是亮塊
  bloomPass.strength = 0.02 + maxGlow * lerp(0.11, 0.15, mood); // 光暈太強會把白底燈箱的黑字洗成灰色，保持輕柔
  bloomPass.strength += S.kick * 0.22; // 貼上瞬間亮一下
  // 開燈那一下：光暈短暫擴散（開頭點亮時、第一章輕點開燈時）
  const introFlash = Math.max(0, Math.sin(Math.PI * clamp01((S.introMulW - 0.25) / 0.75))) * (S.introMulW < 0.999 ? 1 : 0);
  bloomPass.strength += (S.flash + introFlash * 0.6) * 0.2;
  detailKeyLight.intensity = S.detailLight * 1.75;
  detailKeyLight.position.x = -3.8 + 5.6 * smooth01((frameT - 70) / 5.8) - 5 * smooth01((frameT - 77) / 5.6);
  detailKeyLight.position.y = 3.8 - 1.85 * arc(78.5, 5.4);

  const focusCol = S.activeLamp === 'white' ? tmpColorW : tmpColorB;
  const focusTemp = S.activeLamp === 'white' ? S.tempW : S.tempB;

  const rgbStr = `${Math.round(focusCol.r * 255)}, ${Math.round(focusCol.g * 255)}, ${Math.round(focusCol.b * 255)}`;
  // 只有數值變了才寫進網頁樣式：每格都寫會讓整頁重新計算樣式，手機滑動時容易掉格
  setCssVar('--glow-rgb', rgbStr);
  setCssVar('--hand-bounce', (maxGlow * S.handOpacity).toFixed(2));

  const kVal = focusTemp <= 1 ? lerp(6000, 4200, focusTemp) : lerp(4200, 2800, focusTemp - 1);
  setText(kelvinNumEl, String(Math.round(kVal / 50) * 50));
  const activeKey = focusTemp < 0.5 ? 'cool' : focusTemp < 1.5 ? 'neutral' : 'warm';
  setText(kelvinLabelEl, LIGHT_MODES[activeKey].label);
  setText(colorDescEl, LIGHT_MODES[activeKey].desc);
  if (lastColorKey !== activeKey) {
    lastColorKey = activeKey;
    colorPillEls.forEach((el) => el.classList.toggle('active', el.dataset.mode === activeKey));
  }

  const dimPct = Math.round(S.brightB * 100);
  setText(dimPctEl, String(dimPct));
  if (dimBarFillEl && lastDimPct !== dimPct) { lastDimPct = dimPct; dimBarFillEl.style.height = `${dimPct}%`; }

  composer.render();
  if (!document.body.classList.contains('gl-ready')) document.body.classList.add('gl-ready'); // 第一張 3D 畫面出來了，蓋掉載入用的靜態圖
  updateHandOverlay();
}

// ── 烘焙試驗：桌角每個物件給固定名字（Blender 算好的光影靠名字對回來）──
const BAKE_TARGETS = {
  desk: deskSlab, backwall: studioBackWall, sidewall: cornerSideWall, reveal: deskShadowReveal,
  pilea, succulent, bookLow, bookTop, penCup, sticky, stickyTop, loosePencil, photoFrame
};
for (const [key, obj] of Object.entries({ ...BAKE_TARGETS, hfelt: deskFeltPad, hcup: cupGroup })) {
  let i = 0;
  obj.traverse((o) => { if (o.isMesh) o.name = `bk_${key}_${i++}`; });
}
// 冰箱幕烘焙用的固定名字：大面（牆、冰箱、門、地板）一張貼圖，小東西（門封條、把手、便條、磁鐵）另一張
{
  let i = 0;
  for (const m of [entryWallL, entryWallR, entryWallTop, fridgeBody, fridgeDoorLow, fridgeDoorUp, entryFloor]) m.name = `bk_frbig_${i++}`;
  let j = 0;
  fridgeGroup.traverse((o) => {
    if (!o.isMesh || o.name.startsWith('bk_frbig_')) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.transparent || m.isMeshBasicMaterial || m.isShaderMaterial) return;
    o.name = `bk_frsm_${j++}`;
  });
}
// 真實材質照片（Poly Haven CC0）：桌墊毛呢人字紋、冰箱前木地板；畫面先出來，再在背景換上
function loadRealTextures() {
  const tl = new THREE.TextureLoader();
  const load = (n, srgb, rx, ry) => tl.loadAsync(`./assets/tex/${n}.webp?v=1`).then((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
  const a = Promise.all([load('felt_col', true, 0.42, 0.42), load('felt_nor', false, 0.42, 0.42)]).then(([c, n]) => {
    deskFeltMat.map = c;
    deskFeltMat.color.set(0x9a948c); // 深一點的暖灰毛呢
    deskFeltMat.bumpMap = null;
    deskFeltMat.normalMap = n;
    deskFeltMat.normalScale.set(0.55, 0.55);
    deskFeltMat.needsUpdate = true;
  }).catch(() => {});
  const b = Promise.all([load('floor_col', true, 6, 1.8), load('floor_nor', false, 6, 1.8), load('floor_rough', false, 6, 1.8)]).then(([c, n, r]) => {
    const m = entryFloor.material;
    m.map = c;
    m.color.set(0xb8a898);
    m.normalMap = n;
    m.roughnessMap = r;
    m.roughness = 1;
    m.needsUpdate = true;
  }).catch(() => {});
  return Promise.all([a, b]);
}

// ── 烘焙光影：Blender 先算好的桌角光線（環境光、白燈、黑燈各一層），燈箱停在桌角時取代即時光的漫射 ──
// 光可以疊加：桌角亮度 = 環境層 + 白燈層 × 白燈顏色與亮度 + 黑燈層 × 黑燈顏色與亮度；反光仍由即時光負責
const BAKE_ON = !new URLSearchParams(location.search).has('nobake');
const BAKE_U = {
  uBakeMix: { value: 0 },
  uBakeColBase: { value: new THREE.Color(1, 1, 1) },
  uBakeColW: { value: new THREE.Color(0, 0, 0) },
  uBakeColB: { value: new THREE.Color(0, 0, 0) }
};
const BAKE_K = { base: 0.44, w: 20.0, b: 15.0 };
// 試調用：網址加 ?bk=環境,白燈,黑燈
{
  const q = new URLSearchParams(location.search).get('bk');
  if (q) { const [x, y, z] = q.split(',').map(Number); Object.assign(BAKE_K, { base: x, w: y, b: z }); }
}
const bakeState = { ready: false, moodMats: [] };
// 桌上物件底下原本的假接觸陰影貼片：算好的光已經有真實的遮蔽，烘焙模式下淡出，避免陰影變雙倍
const BAKE_FADE_AO = [[cornerAOMat, 0.62], [kbAO.material, 0.65], [tpAO.material, 0.55], [cupAO.material, 0.72]];
// 隨晝夜調暗的材質：烘焙模式下用真實顏色（暗不暗交給算好的光決定）；匯出給 Blender 時也用同一組顏色
// 牆是暖灰泥色（不是純白，否則夜裡整面牆會發灰發亮），桌面是淺橡木
const BAKE_TRUE_COLOR = new Map([[studioBackWallMat, new THREE.Color(0xd2cabf)], [deskMat, new THREE.Color(0xe6d6c2)]]);

function makeBakedMaterial(src, maps, sc, U = BAKE_U, mood = bakeState.moodMats) {
  const m = src.clone();
  if (BAKE_TRUE_COLOR.has(src)) mood.push({ m, src, trueCol: BAKE_TRUE_COLOR.get(src) });
  else m.color = src.color;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, {
      uBakeBase: { value: maps.base },
      uBakeW: { value: maps.w },
      uBakeB: { value: maps.b },
      uBakeScale: { value: new THREE.Vector3(sc.base, sc.w, sc.b) }
    });
    sh.vertexShader = 'attribute vec2 bakeUv;\nvarying vec2 vBakeUv;\n' +
      sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n\tvBakeUv = bakeUv;');
    sh.fragmentShader = [
      'uniform sampler2D uBakeBase;', 'uniform sampler2D uBakeW;', 'uniform sampler2D uBakeB;',
      'uniform vec3 uBakeScale;', 'uniform vec3 uBakeColBase;', 'uniform vec3 uBakeColW;', 'uniform vec3 uBakeColB;',
      'uniform float uBakeMix;', 'varying vec2 vBakeUv;', ''
    ].join('\n') + sh.fragmentShader.replace(
      'vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;',
      `if ( uBakeMix > 0.001 ) {
		// 貼圖接縫（例如花盆繞一圈的頭尾）兩側的貼圖位置差很遠，會誤選最模糊的縮小版、變成一條暗線；接縫處改讀原尺寸
		vec2 bdx = dFdx( vBakeUv );
		vec2 bdy = dFdy( vBakeUv );
		if ( max( dot( bdx, bdx ), dot( bdy, bdy ) ) > 1e-4 ) { bdx = vec2( 0.0 ); bdy = vec2( 0.0 ); }
		vec3 e0 = textureGrad( uBakeBase, vBakeUv, bdx, bdy ).rgb;
		vec3 e1 = textureGrad( uBakeW, vBakeUv, bdx, bdy ).rgb;
		vec3 e2 = textureGrad( uBakeB, vBakeUv, bdx, bdy ).rgb;
		vec3 bakedIrr = e0 * e0 * uBakeScale.x * uBakeColBase + e1 * e1 * uBakeScale.y * uBakeColW + e2 * e2 * uBakeScale.z * uBakeColB;
		reflectedLight.directDiffuse *= 1.0 - uBakeMix;
		reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, bakedIrr * material.diffuseColor, uBakeMix );
	}
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;`);
  };
  m.customProgramCacheKey = () => 'bakeLM2';
  return m;
}

async function loadBake() {
  const mob = isMobile();
  const dir = './assets/bake/';
  const [{ GLTFLoader }, meta] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    fetch(dir + 'bake-meta.json', { cache: 'no-cache' }).then((r) => r.json())
  ]);
  // 每次烘焙都有新版本號：瀏覽器不會拿舊貼圖配新模型（對不上光影會亂掉）
  const v = `?v=${meta.version || 0}`;
  const tl = new THREE.TextureLoader();
  const loadTex = (n) => tl.loadAsync(`${dir}${n}${mob ? '-m' : ''}.webp${v}`).then((t) => {
    t.flipY = false;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  });
  const [gltf, ...tx] = await Promise.all([
    new GLTFLoader().loadAsync(`${dir}corner-bake${mob ? '-m' : ''}.glb${v}`),
    loadTex('A_base'), loadTex('A_w'), loadTex('A_b'), loadTex('B_base'), loadTex('B_w'), loadTex('B_b'),
    loadTex('desk_col'), loadTex('desk_rough'), loadTex('wall_nor')
  ]);
  // 真實木紋桌面（淺橡木照片材質）、牆面油漆細紋：直接換在原本材質上，燈在不在桌角都一樣
  const [deskCol, deskRough, wallNor] = tx.slice(6);
  for (const t of [deskCol, deskRough, wallNor]) {
    t.flipY = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
  }
  deskCol.colorSpace = THREE.SRGBColorSpace;
  deskCol.repeat.set(3.0, 1.37);
  deskRough.repeat.copy(deskCol.repeat);
  wallNor.repeat.set(3.5, 2.0);
  deskMat.map = deskCol;
  deskMat.roughnessMap = deskRough;
  deskMat.bumpMap = null;
  deskMat.needsUpdate = true;
  studioBackWallMat.normalMap = wallNor;
  studioBackWallMat.normalScale.set(0.6, 0.6);
  studioBackWallMat.needsUpdate = true;
  const maps = { A: { base: tx[0], w: tx[1], b: tx[2] }, B: { base: tx[3], w: tx[4], b: tx[5] } };
  const cache = new Map();
  gltf.scene.updateMatrixWorld(true);
  const swaps = [];
  const props = [];
  const extras = [];
  const propSet = new Set(meta.props || []);
  const extraSet = new Set(meta.extras || []);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    if (propSet.has(o.name)) { props.push(o); return; }
    if (extraSet.has(o.name)) { extras.push(o); return; }
    if (!o.name.startsWith('bk_') || !meta.atlas[o.name]) return;
    const proc = deskEnvGroup.getObjectByName(o.name);
    if (!proc || !proc.isMesh || proc.isInstancedMesh || !o.geometry.getAttribute('uv1')) return;
    swaps.push([o, proc]);
  });
  const holder = new THREE.Group();
  const pairs = [];
  for (const [o, proc] of swaps) {
    const atlas = meta.atlas[o.name];
    const key = proc.material.uuid + atlas;
    if (!cache.has(key)) cache.set(key, makeBakedMaterial(proc.material, maps[atlas], meta.scales[atlas]));
    const g = o.geometry;
    g.setAttribute('bakeUv', g.getAttribute('uv1'));
    const mesh = new THREE.Mesh(g, cache.get(key));
    o.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.castShadow = proc.castShadow;
    mesh.receiveShadow = proc.receiveShadow;
    mesh.name = o.name + '_baked';
    holder.add(mesh);
    pairs.push([mesh, proc]);
  }
  // 真實掃描的新道具（筆筒、書、相框、盆栽、便利貼）：用自己的材質，再加上算好的光
  const added = [];
  for (const o of props) {
    const atlas = meta.atlas[o.name];
    const g = o.geometry;
    if (!g.getAttribute('uv1')) continue;
    g.setAttribute('bakeUv', g.getAttribute('uv1'));
    const mesh = new THREE.Mesh(g, makeBakedMaterial(o.material, maps[atlas], meta.scales[atlas]));
    o.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = o.name;
    holder.add(mesh);
    added.push(mesh);
  }
  // 植物葉子：半透明鏤空貼圖，用即時光
  for (const o of extras) {
    const m = o.material;
    m.transparent = false;
    m.alphaTest = 0.5;
    m.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(o.geometry, m);
    o.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = o.name;
    holder.add(mesh);
    added.push(mesh);
  }
  // 新的著色程式先在背景編譯好（用跟桌角畫面一樣的輸出設定與燈光數量：兩盞燈都在），換上時才不會卡一下
  await waitQuiet();
  const lampVis = [whiteLamp.shown, blackLamp.shown];
  setLampShown(whiteLamp, true);
  setLampShown(blackLamp, true);
  renderer.setRenderTarget(composer.readBuffer);
  const compiled = renderer.compileAsync(holder, camera, scene);
  renderer.setRenderTarget(null);
  setLampShown(whiteLamp, lampVis[0]);
  setLampShown(blackLamp, lampVis[1]);
  await compiled;
  for (const [mesh, proc] of pairs) {
    deskEnvGroup.add(mesh);
    proc.visible = false;
  }
  for (const mesh of added) deskEnvGroup.add(mesh);
  bakeState.liveShadowMeshes = added;
  for (const key of meta.hide || []) if (BAKE_TARGETS[key]) BAKE_TARGETS[key].visible = false;
  bakeState.ready = true;
}
// ── 各幕的烘焙光（A 方案）：燈箱停在某一幕的位置時，那一幕的桌面、牆、桌墊、咖啡杯、格柵（冰箱幕是冰箱與牆）用 Blender 算好的光 ──
// 每一組放在 assets/bake/<組名>-d（電腦）、-m（手機）；電腦與手機燈的位置不同，各算一套
// K：環境、白燈、黑燈三層的亮度；試調網址加 ?bk_<組名>=0.6,26,20
const SET_K = { hero: [0.6, 26, 20], solo: [0.6, 26, 20], solo1: [0.6, 26, 20], fridge: [0.7, 26, 20] };
const SET_LIST = (isMobile() ? ['hero', 'solo', 'fridge'] : ['hero', 'solo', 'solo1', 'fridge']);
const bakeSets = [];
for (const id of SET_LIST) {
  const q = new URLSearchParams(location.search).get('bk_' + id);
  const k = q ? q.split(',').map(Number) : SET_K[id];
  bakeSets.push({
    id, K: { base: k[0], w: k[1], b: k[2] }, ready: false, moodMats: [], pairs: [], pose: null, mood: 0.88, wall: 0, mix: 0,
    U: { uBakeMix: { value: 0 }, uBakeColBase: { value: new THREE.Color(1, 1, 1) }, uBakeColW: { value: new THREE.Color(0, 0, 0) }, uBakeColB: { value: new THREE.Color(0, 0, 0) } }
  });
}
// 室內環境光隨 roomMood 變暗（對應 renderFrame 的窗光、輪廓光、環境反射）
const ambAt = (mood) => lerp(1, 0.3, clamp01(mood));
let bakeTwinsDone = false;

function updateBakeSets(gW, gB) {
  let best = null;
  for (const st of bakeSets) {
    st.mix = 0;
    if (!st.ready) continue;
    const P = st.pose;
    st.mix = poseNear(whiteLamp, P.W, S.wScale) * poseNear(blackLamp, P.B, S.bScale) * (st.wall ? S.wallBlend : 1 - S.wallBlend);
    if (!best || st.mix > best.mix) best = st;
  }
  if (best && best.mix <= 0.001) best = null;
  if (bakeState.ready && !bakeTwinsDone) {
    for (const st of bakeSets) for (const pr of st.pairs) pr[2] = pr[1].parent.getObjectByName(pr[1].name + '_baked') || null;
    bakeTwinsDone = true;
  }
  for (const st of bakeSets) {
    const on = st === best;
    const mix = on ? st.mix : 0;
    st.U.uBakeMix.value = mix;
    if (on) {
      st.U.uBakeColBase.value.setScalar(st.K.base * ambAt(S.roomMood) / ambAt(st.mood));
      st.U.uBakeColW.value.copy(tmpColorW).multiplyScalar(gW * st.K.w * (S.wScale / REAL) ** 2);
      st.U.uBakeColB.value.copy(tmpColorB).multiplyScalar(gB * st.K.b * (S.bScale / REAL) ** 2);
      for (const { m, src, trueCol } of st.moodMats) m.color.copy(src.color).lerp(trueCol, mix);
    }
  }
  // 先把所有組的網格關掉、原本的打開，再打開正在用的那一組（同一個物件可能屬於好幾組）
  for (const st of bakeSets) {
    for (const [mesh, proc, twin] of st.pairs) {
      mesh.visible = false;
      if (twin) { twin.visible = true; proc.visible = false; } else proc.visible = true;
    }
  }
  if (best) for (const [mesh, proc, twin] of best.pairs) { mesh.visible = true; proc.visible = false; if (twin) twin.visible = false; }
  const m = best ? best.mix : 0;
  if (!bakeState.ready) for (const [mat, o] of BAKE_FADE_AO) mat.opacity = o * (1 - m);
  return m;
}

async function loadBakeSet(st) {
  const dir = `./assets/bake/${st.id}-${isMobile() ? 'm' : 'd'}/`;
  const [{ GLTFLoader }, meta] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    fetch(dir + 'bake-meta.json', { cache: 'no-cache' }).then((r) => r.json())
  ]);
  const v = `?v=${meta.version || 0}`;
  const tl = new THREE.TextureLoader();
  const loadTex = (n) => tl.loadAsync(`${dir}${n}.webp${v}`).then((t) => {
    t.flipY = false;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  });
  const [gltf, ...tx] = await Promise.all([
    new GLTFLoader().loadAsync(`${dir}hero-bake.glb${v}`),
    ...['A_base', 'A_w', 'A_b', 'B_base', 'B_w', 'B_b'].map(loadTex)
  ]);
  const maps = { A: { base: tx[0], w: tx[1], b: tx[2] }, B: { base: tx[3], w: tx[4], b: tx[5] } };
  // 貼圖先送進顯示卡（不然第一次滑到那一幕時才上傳，會頓一下）
  for (const t of tx) { await waitQuiet(); renderer.initTexture(t); await nextFrame(); }
  const cache = new Map();
  const holder = new THREE.Group();
  const pairs = [];
  const found = [];
  gltf.scene.updateMatrixWorld(true);
  scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (o.isMesh && meta.atlas[o.name] && o.geometry.getAttribute('uv1')) found.push(o); });
  const grp = meta.wall ? fridgeGroup : deskEnvGroup;
  // 舊的匯出沒有記整組位置：辦公桌那組匯出時一定在原位（單位矩陣）
  const grpAtExport = meta.groupWorld ? new THREE.Matrix4().fromArray(meta.groupWorld) : new THREE.Matrix4();
  const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _m3 = new THREE.Matrix4();
  for (const o of found) {
    const proc = scene.getObjectByName(o.name);
    if (!proc || !proc.isMesh) continue;
    const atlas = meta.atlas[o.name];
    const key = proc.material.uuid + atlas;
    if (!cache.has(key)) cache.set(key, makeBakedMaterial(proc.material, maps[atlas], meta.scales[atlas], st.U, st.moodMats));
    const g = o.geometry;
    g.setAttribute('bakeUv', g.getAttribute('uv1'));
    const mesh = new THREE.Mesh(g, cache.get(key));
    // 放在原本物件的同一層（冰箱整組會隨動畫移動）。模型頂點壓縮過，節點位置裡含有還原用的縮放：
    // 匯出時物件的世界位置 = 匯出時整組的位置 × 物件在組內的位置；還原量 Q = 那個的反矩陣 × 模型節點位置
    const rel = _m1.copy(grp.matrixWorld).invert().multiply(proc.matrixWorld);
    const procAtExport = _m2.copy(grpAtExport).multiply(rel);
    const Q = procAtExport.invert().multiply(o.matrixWorld);
    _m3.compose(proc.position, proc.quaternion, proc.scale).multiply(Q).decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.castShadow = proc.castShadow;
    mesh.receiveShadow = proc.receiveShadow;
    mesh.name = o.name + '_' + st.id;
    holder.add(mesh);
    pairs.push([mesh, proc, null]);
  }
  await waitQuiet();
  renderer.setRenderTarget(composer.readBuffer);
  const compiled = renderer.compileAsync(holder, camera, scene);
  renderer.setRenderTarget(null);
  await compiled;
  for (const pr of pairs) { pr[0].visible = false; pr[1].parent.add(pr[0]); }
  st.pairs = pairs;
  st.pose = meta.pose;
  st.mood = meta.mood ?? 0.88;
  st.wall = meta.wall || 0;
  bakeTwinsDone = false;
  st.ready = true;
}
// 把所有場景（包含還沒出場的冰箱、各組烘焙網格）的著色程式先在背景編譯好、貼圖先上傳：
// 第一次滑到新的一幕時就不會因為現場編譯而卡住
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
async function prewarmScene() {
  await waitQuiet();
  const hidden = [];
  scene.traverse((o) => { if (!o.visible && (o.isGroup || o.isMesh) && !o.isLight) { hidden.push(o); o.visible = true; } });
  scene.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      for (const k of ['map', 'normalMap', 'roughnessMap', 'bumpMap', 'emissiveMap', 'alphaMap']) if (m && m[k] && m[k].isTexture) renderer.initTexture(m[k]);
    }
  });
  renderer.setRenderTarget(composer.readBuffer);
  const done = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  for (const o of hidden) o.visible = false;
  await done;
  await waitQuiet();
  // 光編譯還不夠：顯示卡要真的畫過一次，才會把每種畫法準備好（手機上第一次畫新東西會整個停住將近一秒）
  // 所以在看不到的小畫布上，把全部東西（含還沒出場的冰箱、桌角、各組烘焙）都畫一次，連影子也一起
  warmDraw();
}
let warmRT = null;
function warmDraw() {
  if (!warmRT) {
    warmRT = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType, samples: 4 });
    warmRT.depthTexture = new THREE.DepthTexture(64, 64);
  }
  const hidden = [];
  const culled = [];
  scene.traverse((o) => {
    if (!o.visible && (o.isGroup || o.isMesh) && !o.isLight) { hidden.push(o); o.visible = true; }
    if (o.isMesh && o.frustumCulled) { culled.push(o); o.frustumCulled = false; }
  });
  const shadowLights = [];
  scene.traverse((o) => { if (o.isLight && o.castShadow && o.shadow) shadowLights.push(o); });
  const prevAuto = shadowLights.map((l) => l.shadow.autoUpdate);
  for (const l of shadowLights) l.shadow.autoUpdate = true;
  renderer.setRenderTarget(warmRT);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  // 影子貼圖剛剛被暖機畫面蓋掉了：還原設定，下一格全部重畫一次
  shadowLights.forEach((l, i) => { l.shadow.autoUpdate = prevAuto[i]; l.shadow.needsUpdate = true; });
  for (const o of hidden) o.visible = false;
  for (const o of culled) o.frustumCulled = true;
}

// 開場那一組先載（一打開就看得到），其他幾組隨後在背景載
if (BAKE_ON) {
  // 依序：真實材質照片 → 桌角烘焙（會換桌面、牆的材質）→ 各幕烘焙（複製材質時已經是最終樣子）→ 全部暖機一次
  const loadAll = async () => {
    await loadRealTextures();
    try { await loadBake(); } catch (e) { window.__bakeError = String(e && e.stack || e); }
    for (const st of bakeSets) {
      try { await loadBakeSet(st); } catch (e) { (window.__bakeSetErrors ||= []).push(st.id + ': ' + String(e && e.message || e)); }
    }
    await prewarmScene();
  };
  setTimeout(loadAll, 300);
}

// 燈箱是否停在算光時的位置；算光時不在畫面上的燈（縮到 0.001）要仍然不在才算
function poseNear(lamp, P, scale) {
  if (P.s !== undefined && P.s < 0.01) return 1 - clamp01((scale - 0.01) / 0.08);
  if (P.s !== undefined && Math.abs(scale - P.s) > 0.02) return 0;
  const p = lamp.root.position;
  const r = lamp.pivot.rotation;
  const d = Math.hypot(p.x - P.p[0], p.y - P.p[1], p.z - P.p[2]);
  const a = Math.abs(r.y - P.ry) + Math.abs(r.x - P.rx);
  return (1 - clamp01((d - 0.03) / 0.5)) * (1 - clamp01((a - 0.14) / 0.4));
}

// 開場不等它：畫面先出來，桌角的光影在背景慢慢載
if (!BAKE_ON) setTimeout(() => loadRealTextures().then(prewarmScene).catch(() => {}), 600);

// 燈箱有沒有停在桌角：快到定位時慢慢換成算好的光（不會一下子跳）；
// 試玩台把燈箱拖轉太多時，光照的方向已經不同，改回即時光
function bakeNear(lamp, c, cry) {
  if (!lamp.shown) return 1;
  const p = lamp.root.position;
  const r = lamp.pivot.rotation;
  const d = Math.hypot(p.x - c[0], p.y - c[1], p.z - c[2]);
  const a = Math.abs(r.y - cry) + Math.abs(r.x);
  return (1 - clamp01((d - 0.03) / 0.55)) * (1 - clamp01((a - 0.05) / 0.35));
}

// 只在網址帶 ?bakeexport 時：把桌面場景匯出成 Blender 讀得懂的檔案（燈箱本體不匯出，只留兩片發光面的位置）
if (new URLSearchParams(location.search).has('bakeexport')) {
  window.__bakeExport = async (withLamps = false, opt = {}) => {
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
    // 載入匯出程式時畫面可能又更新了一格：燈的旋轉要在這之後才覆蓋
    if (opt.bRotY !== undefined) blackLamp.pivot.rotation.y = opt.bRotY;
    if (opt.wRotY !== undefined) whiteLamp.pivot.rotation.y = opt.wRotY;
    scene.updateMatrixWorld(true);
    // 隨晝夜調暗的材質，匯出時用原本的真實顏色（Blender 才算得出正確的反彈光）
    const TRUE_COLOR = new Map([...[...BAKE_TRUE_COLOR].map(([m, c]) => [m, c.getHex()]), [slatMat, 0xd4c6b2]]);
    const cache = new Map();
    const exportMat = (m, tint) => {
      const key = m.uuid + (tint ? tint.getHexString() : '');
      if (cache.has(key)) return cache.get(key);
      const unlit = m.isMeshBasicMaterial;
      const e = new THREE.MeshStandardMaterial({
        color: unlit ? 0x000000 : (TRUE_COLOR.has(m) ? TRUE_COLOR.get(m) : (m.color ? m.color.getHex() : 0xcccccc)),
        map: unlit ? null : (m.map || null),
        roughness: m.roughness ?? 0.8,
        metalness: m.metalness ?? 0,
        emissive: unlit ? (m.color ? m.color.getHex() : 0xffffff) : (m.emissive ? m.emissive.getHex() : 0x000000),
        emissiveMap: unlit ? (m.map || null) : (m.emissiveMap || null),
        emissiveIntensity: unlit ? 1 : (m.emissiveIntensity ?? 1),
        side: m.side
      });
      if (tint) e.color.multiply(tint);
      e.name = m.name || m.type;
      cache.set(key, e);
      return e;
    };
    const root = new THREE.Group();
    root.name = 'bakeScene';
    const skipped = [];
    const types = {};
    const im = new THREE.Matrix4();
    const tmpC = new THREE.Color();
    (opt.group === 'fridge' ? fridgeGroup : deskEnvGroup).traverseVisible((o) => {
      if (!o.isMesh) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.transparent || m.isShaderMaterial) { skipped.push(`${o.name || o.type}:${m ? m.type : '-'}`); return; }
      if (o.isInstancedMesh) {
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, im);
          const tint = o.instanceColor ? (o.getColorAt(i, tmpC), tmpC.clone()) : null;
          const mm = new THREE.Mesh(o.geometry, exportMat(m, tint));
          new THREE.Matrix4().multiplyMatrices(o.matrixWorld, im).decompose(mm.position, mm.quaternion, mm.scale);
          mm.name = `oc_${o.name || 'inst'}_${i}`;
          root.add(mm);
        }
        return;
      }
      const mm = new THREE.Mesh(o.geometry, exportMat(m));
      o.matrixWorld.decompose(mm.position, mm.quaternion, mm.scale);
      mm.name = o.name.startsWith('bk_') ? o.name : `oc_${o.name || 'mesh'}_${root.children.length}`;
      if (mm.name.startsWith('bk_')) types[mm.name] = o.geometry.type;
      root.add(mm);
    });
    if (withLamps) {
      for (const lamp of [whiteLamp, blackLamp]) {
        lamp.pivot.traverse((o) => {
          if (!o.isMesh || !o.castShadow) return;
          const m = Array.isArray(o.material) ? o.material[0] : o.material;
          if (!m || m.transparent || m.isShaderMaterial) return;
          const mm = new THREE.Mesh(o.geometry, exportMat(m));
          o.matrixWorld.decompose(mm.position, mm.quaternion, mm.scale);
          mm.name = `oc_lamp_${root.children.length}`;
          root.add(mm);
        });
      }
    }
    // 燈箱發光面：法線朝燈箱正前方（面光源自身 -Z 方向）
    const flipY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
    const emit = {};
    for (const [tag, lamp] of [['W', whiteLamp], ['B', blackLamp]]) {
      const L = lamp.faceLight;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(L.width, L.height), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      L.matrixWorld.decompose(p.position, p.quaternion, p.scale);
      p.quaternion.multiply(flipY);
      p.name = `EMIT_${tag}`;
      root.add(p);
      emit[tag] = { pos: p.position.toArray(), quat: p.quaternion.toArray(), scale: p.scale.toArray(), w: L.width, h: L.height, visible: lamp.shown };
    }
    const glb = await new GLTFExporter().parseAsync(root, { binary: true, maxTextureSize: 1024 });
    const bytes = new Uint8Array(glb);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return {
      glb: btoa(bin),
      meshes: root.children.length,
      skipped,
      types,
      emit,
      pose: Object.fromEntries([['W', whiteLamp, S.wScale], ['B', blackLamp, S.bScale]].map(([t, l, sc]) => [t, { p: l.root.position.toArray(), ry: opt[t === 'W' ? 'wRotY' : 'bRotY'] ?? l.pivot.rotation.y, rx: l.pivot.rotation.x, s: sc }])),
      mood: S.roomMood,
      groupWorld: (opt.group === 'fridge' ? fridgeGroup : deskEnvGroup).matrixWorld.toArray(),
      wall: opt.group === 'fridge' ? 1 : 0,
      camera: { matrixWorld: camera.matrixWorld.toArray(), fov: camera.fov, aspect: camera.aspect, near: camera.near, far: camera.far },
      viewport: [window.innerWidth, window.innerHeight]
    };
  };
  window.__bakeCamera = () => ({ matrixWorld: camera.matrixWorld.toArray(), fov: camera.fov, aspect: camera.aspect, viewport: [window.innerWidth, window.innerHeight] });
}

let lastShotTime = 0;
buildMasterTimeline();
playHeroIgnitionIntro();
// 第一個畫面出來之前，先把全部場景在看不到的地方畫一次（這時畫面本來就還沒出來，不會覺得卡）
warmDraw();
gsap.ticker.add(renderFrame);
gsap.ticker.lagSmoothing(0);

let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const dpr = getDpr();
    fitCameraFov();
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
    bloomPass.setSize(window.innerWidth, window.innerHeight);
    buildMasterTimeline();
    if (!IS_EMBED) ScrollTrigger.refresh();
  }, 150);
});
