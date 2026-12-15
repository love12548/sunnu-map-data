/* 台灣街區場景與所有角色、道具（全部用程式做，沒有外部模型） */
import * as T from '../xiancao/lib/r187/three.module.js';
import { mergeGeometries } from '../xiancao/lib/r187/BufferGeometryUtils.js';

/* 3×3 個街廓，中間隔著四格寬的馬路（外側兩格是人行道） */
export const N = 37;
const STREET = 4, BLOCK = 7, PITCH = STREET + BLOCK;
export const cellX = c => c - (N - 1) / 2;
export const cellZ = r => r - (N - 1) / 2;
const grid = Array.from({ length: N }, () => new Array(N).fill(0));
const block = (c, r, w = 1, h = 1) => { for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) grid[y][x] = 1; };
export const free = (c, r) => c >= 0 && r >= 0 && c < N && r < N && !grid[r][c];
export const HOME = { c: 17, r: 35 };
/* 捷運站出口前那一格：最後 40 秒他要走去這裡 */
export const MRT = { c: 18, r: 1 };
export const stalls = [];
export const drains = [];
export const acUnits = [];
export const flyers = [];
export const furnaces = [];
export const transformers = [];
export const props = [];
export const pits = [];
export const pigeonSpots = [];
export const ambushSpots = [];

const mats = new Map();
export function mat(color, opt = {}) {
  const key = color + JSON.stringify(opt);
  if (!mats.has(key)) mats.set(key, new T.MeshStandardMaterial({ color, roughness: .65, metalness: 0, ...opt }));
  return mats.get(key);
}
/* 自己會亮的東西：窗戶、燈籠、店內燈光 */
const lits = new Map();
function lit(color) {
  if (!lits.has(color)) lits.set(color, new T.MeshBasicMaterial({ color, toneMapped: false }));
  return lits.get(color);
}
function mesh(geo, material, x = 0, y = 0, z = 0, parent) {
  const m = new T.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent?.add(m);
  return m;
}
const box = (w, h, d) => new T.BoxGeometry(w, h, d);
const ball = (r, s = 20) => new T.SphereGeometry(r, s, Math.round(s * .75));
const cyl = (a, b, h, s = 16) => new T.CylinderGeometry(a, b, h, s);
const cap = (r, l) => new T.CapsuleGeometry(r, l, 5, 14);
/* 圓角方塊 */
function soft(w, h, d, r = .08) {
  r = Math.min(r, w / 2, h / 2, d / 2);
  const g = new T.BoxGeometry(w, h, d, 3, 3, 3), p = g.attributes.position, n = g.attributes.normal;
  const v = new T.Vector3(), c = new T.Vector3(), half = new T.Vector3(w / 2 - r, h / 2 - r, d / 2 - r), neg = half.clone().negate();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.copy(v).clamp(neg, half);
    v.sub(c).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    p.setXYZ(i, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r);
  }
  return g;
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
export function textTex(text, bg, fg = '#fff', w = 256, h = 96) {
  return canvasTex(w, h, g => {
    g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, w, h, 18); g.fill();
    g.strokeStyle = '#fff8'; g.lineWidth = 6; g.stroke();
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 ${Math.min(h * .66, w * .86 / [...text].length)}px ${FONT}`;
    g.fillText(text, w / 2, h / 2 + 3);
  });
}
const glowTex = canvasTex(64, 64, g => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, '#ffffffff'); gr.addColorStop(.35, '#ffffff66'); gr.addColorStop(1, '#ffffff00');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
});
export function glow(color, size, opacity = .8) {
  const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color, opacity, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
  s.scale.setScalar(size);
  return s;
}

/* ---------- 併塊：顏色寫進頂點，整區只畫一兩次 ---------- */
const matteAll = new T.MeshStandardMaterial({ vertexColors: true, roughness: .72 });
const litAll = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
function mergeColored(group) {
  group.updateMatrixWorld(true);
  const by = { matte: [], lit: [] };
  group.traverse(o => {
    if (!o.isMesh || o.material.map) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.deleteAttribute('uv');
    g.applyMatrix4(o.matrixWorld);
    const n = g.attributes.position.count, col = new Float32Array(n * 3), c = o.material.color;
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    by[o.material.isMeshBasicMaterial ? 'lit' : 'matte'].push(g);
  });
  const out = [];
  for (const [kind, list] of Object.entries(by)) {
    if (!list.length) continue;
    const m = new T.Mesh(mergeGeometries(list), kind === 'lit' ? litAll : matteAll);
    m.castShadow = kind === 'matte'; m.receiveShadow = kind === 'matte';
    out.push(m);
  }
  return out;
}
/* 會動或可點的小物件：零件併成一兩塊，保留自己的位置可以整組移動 */
function bake(g, keep = [], shadow = true) {
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert(), by = { matte: [], lit: [] }, dead = [], rel = new T.Matrix4();
  g.traverse(o => {
    if (!o.isMesh || o.material.map || o.material.transparent || keep.includes(o)) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    geo.applyMatrix4(rel.multiplyMatrices(inv, o.matrixWorld));
    const n = geo.attributes.position.count, col = new Float32Array(n * 3), c = o.material.color;
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    by[o.material.isMeshBasicMaterial ? 'lit' : 'matte'].push(geo); dead.push(o);
  });
  for (const o of dead) o.removeFromParent();
  for (const [kind, list] of Object.entries(by)) {
    if (!list.length) continue;
    const m = new T.Mesh(mergeGeometries(list), kind === 'lit' ? litAll : matteAll);
    m.castShadow = shadow && kind === 'matte'; m.receiveShadow = kind === 'matte';
    g.add(m);
  }
}
/* 可點機關的地面提示圈：全部用同一批畫 */
const HOT = { list: [], mesh: null, m: new T.Matrix4(), q: new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0)), v: new T.Vector3(), s: new T.Vector3(), c: new T.Color() };
export function hot(item, level, size = 1) {
  const h = item.hot; if (!h || !HOT.mesh) return;
  const p = h.follow ? h.follow.position : h.at;
  HOT.v.set(p.x, .03, p.z); HOT.s.setScalar(h.r * size);
  HOT.mesh.setMatrixAt(h.i, HOT.m.compose(HOT.v, HOT.q, HOT.s));
  HOT.mesh.setColorAt(h.i, HOT.c.copy(h.color).multiplyScalar(level));
  HOT.mesh.instanceMatrix.needsUpdate = true; HOT.mesh.instanceColor.needsUpdate = true;
}
const chunks = new Map();
function at(x, z) {
  const key = Math.floor((x + N / 2) / 9) + ',' + Math.floor((z + N / 2) / 9);
  if (!chunks.has(key)) chunks.set(key, new T.Group());
  return chunks.get(key);
}
const put = (geo, material, x, y, z) => mesh(geo, material, x, y, z, at(x, z));

/* ---------- 招牌：全部畫在同一張圖上 ---------- */
const atlas = document.createElement('canvas'); atlas.width = 2048; atlas.height = 1024;
const atlasG = atlas.getContext('2d');
const signCache = new Map(), signQuads = [];
let wide = 0, tall = 0;
function signUV(text, bg, fg, vertical) {
  const key = [text, bg, fg, vertical].join();
  if (signCache.has(key)) return signCache.get(key);
  let x, y, w, h;
  if (vertical) { w = 80; h = 320; x = (tall % 25) * 80; y = 640; tall++; }
  else { w = 256; h = 80; x = (wide % 8) * 256; y = Math.floor(wide / 8) * 80; wide++; }
  const g = atlasG, chars = [...text];
  g.fillStyle = bg; g.fillRect(x, y, w, h);
  g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(x + 6, y + 6, w - 12, h - 12);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (vertical) {
    const s = Math.min(56, 280 / chars.length);
    g.font = `900 ${s}px ${FONT}`;
    chars.forEach((c, i) => g.fillText(c, x + w / 2, y + h / 2 + (i - (chars.length - 1) / 2) * s * 1.08));
  } else {
    g.font = `900 ${Math.min(54, 220 / chars.length)}px ${FONT}`;
    g.fillText(text, x + w / 2, y + h / 2 + 3);
  }
  const uv = [x / 2048, 1 - (y + h) / 1024, w / 2048, h / 1024];
  signCache.set(key, uv);
  return uv;
}
function sign(text, bg, x, y, z, w, h, { fg = '#fff', vertical = false, tilt = -.25 } = {}) {
  const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv, [u, v, du, dv] = signUV(text, bg, fg, vertical);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u + uv.getX(i) * du, v + uv.getY(i) * dv);
  g.rotateX(tilt).translate(x, y, z);
  signQuads.push(g);
}

/* ---------- 台灣街景零件 ---------- */
let seed = 11;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pickOf = a => a[Math.floor(rand() * a.length)];
let WALLS = ['#e6dac6', '#d9cdbd', '#e2cbb8', '#cdd3cd', '#c8cfd4', '#ece4d6', '#d6c2ad'];
const SIGNS = ['#d8342c', '#1f7a4d', '#1f5fa8', '#e8861f', '#7c3a8c', '#c92f6b', '#0f7f86', '#8a5a2b'];
let SHOPNAMES = ['牛肉麵', '早餐店', '彩券行', '機車行', '眼鏡行', '中藥行', '文具行', '理髮廳', '自助餐', '水電行', '大藥局', '麵包店', '便當店', '鍋貼水餃', '肉圓', '愛玉冰', '五金行', '鐘錶行', '米糕', '羊肉爐'];
let TALLNAMES = ['補習班', '牙醫診所', '當舖', '卡拉OK', '腳底按摩', '住宿休息', '刻印章', '快速沖印'];

function house(x0, zf, w, depth, { floors = 1 + Math.floor(rand() * 3), name = pickOf(SHOPNAMES), color = pickOf(WALLS), signColor = SIGNS[Math.max(0, SHOPNAMES.indexOf(name)) % SIGNS.length] } = {}) {
  const cx = x0 + w / 2, back = zf - depth + .04, front = zf - .3, inner = zf - .66;
  const wall = mat(color), trim = mat('#8d8780'), top = .86 + floors * .72;
  /* 一樓內縮成騎樓：加入鐵捲門橫紋、店面燈箱與櫃台 */
  put(box(w - .08, .86, inner - back), wall, cx, .43, (inner + back) / 2);
  put(box(w - .3, .6, .04), lit(pickOf(['#ffd79a', '#fff0c4', '#ffc98a', '#cdeaff'])), cx, .36, inner + .02);
  put(box(w - .28, .12, .06), mat('#9da3aa', { roughness: .45 }), cx, .72, inner + .04);
  for (let s = 0; s < 3; s++) put(box(w - .32, .016, .065), mat('#6f767e'), cx, .68 + s * .035, inner + .05);
  put(box(w - .5, .3, .16), mat(pickOf(['#7a5236', '#5b6b73', '#8a3b2e'])), cx, .15, inner + .1);
  for (const px of [x0 + .1, x0 + w - .1]) {
    put(box(.14, .86, .14), trim, px, .43, front - .07);
    put(box(.16, .14, .16), mat('#6c6862'), px, .07, front - .07);
  }
  /* 樓上 */
  put(box(w - .04, floors * .72, front - back), wall, cx, .86 + floors * .36, (front + back) / 2);
  for (let f = 0; f < floors; f++) {
    const y = .86 + f * .72 + .38, n = w > 2.4 ? 3 : 2;
    put(box(w, .05, .06), trim, cx, y + .34, front + .01);
    for (let i = 0; i < n; i++) {
      const wx = x0 + (i + .5) * w / n, ww = w / n * .62;
      put(box(ww + .08, .44, .04), mat('#f3efe6'), wx, y, front + .01);
      put(box(ww, .36, .02), rand() < .5 ? lit(pickOf(['#ffcf7d', '#ffe3a3', '#bfe4ff'])) : mat('#4d6573', { roughness: .3 }), wx, y, front + .04);
      for (let b = 0; b < 4; b++) put(box(.022, .4, .02), mat('#5d6166'), wx - ww / 2 + b * ww / 3, y, front + .09);
      put(box(ww + .06, .03, .09), mat('#5d6166'), wx, y - .2, front + .07);
    }
    if (rand() < .6) {
      const ax = x0 + .25 + rand() * (w - .5);
      put(box(.34, .2, .16), mat('#d9d6cc'), ax, y - .27, front + .08);
      put(cyl(.065, .065, .02, 10), mat('#8b8f93'), ax - .05, y - .27, front + .17).rotation.x = Math.PI / 2;
    }
  }
  /* 屋頂：鐵皮加蓋或水塔 */
  if (rand() < .5) {
    const roof = mat(pickOf(['#3f7d63', '#a8453a', '#4a6f9c', '#8f9498']), { roughness: .5 });
    const d = front - back, cz = (front + back) / 2;
    put(box(w - .3, .34, d - .35), mat('#c9c4b8'), cx, top + .17, cz);
    put(box(w + .06, .07, d + .04), roof, cx, top + .42, cz).rotation.x = .12;
    for (let rx = x0 + .12; rx < x0 + w; rx += .22) put(box(.05, .09, d + .06), roof, rx, top + .43, cz).rotation.x = .12;
  } else {
    put(box(w - .04, .12, .08), trim, cx, top + .06, front - .04);
    const tx = x0 + .45 + rand() * (w - .9), tz = back + .45;
    put(cyl(.27, .27, .48, 14), mat('#cfd6da', { roughness: .25 }), tx, top + .34, tz);
    put(ball(.27, 14), mat('#cfd6da', { roughness: .25 }), tx, top + .58, tz).scale.y = .4;
    put(box(.4, .1, .4), mat('#6d6a66'), tx, top + .05, tz);
  }
  sign(name, signColor, cx, .96, front + .16, w - .18, Math.min(.4, (w - .18) * .31));
  if (name === '理髮廳') {
    const px = x0 + .22, pz = front + .12;
    put(cyl(.07, .07, .5, 10), lit('#f4f4f4'), px, .55, pz);
    for (let k = 0; k < 3; k++) put(cyl(.072, .072, .07, 10), lit(k % 2 ? '#2f6fd6' : '#e23b3b'), px, .38 + k * .14, pz).rotation.z = .35;
    put(ball(.08, 10), mat('#c9ced6', { roughness: .3, metalness: .4 }), px, .83, pz);
  }
  if (floors > 1 && rand() < .4) {
    const sx = rand() < .5 ? x0 + .2 : x0 + w - .2;
    put(box(.05, .05, .3), trim, sx, .86 + floors * .72 - .2, front + .16);
    const tallName = pickOf(TALLNAMES);
    sign(tallName, SIGNS[(TALLNAMES.indexOf(tallName) + 2) % SIGNS.length], sx, 1.2 + floors * .34, front + .32, .3, .3 + floors * .38, { vertical: true, tilt: -.15 });
  }
}

function scooter(color, rider, style = 'normal') {
  const g = new T.Group(), paint = mat(color, { roughness: .32 }), black = mat('#222428'), metal = mat('#cfd5dc', { roughness: .28, metalness: .45 });
  /* 輪胎＋銀色輪框 */
  for (const z of [-.28, .31]) {
    mesh(cyl(.125, .125, .095, 14), black, 0, .125, z, g).rotation.z = Math.PI / 2;
    mesh(cyl(.068, .068, .1, 10), metal, 0, .125, z, g).rotation.z = Math.PI / 2;
  }
  /* 前擋泥板＋車身斜板＋踏板 */
  mesh(soft(.13, .06, .18, .02), paint, 0, .24, .32, g);
  mesh(soft(.26, .21, .38, .08), paint, 0, .31, -.18, g);
  mesh(soft(.22, .075, .38, .03), black, 0, .44, -.16, g);
  mesh(soft(.24, .06, .25, .02), black, 0, .18, .08, g);
  /* 前斜盾＋小風鏡 */
  const shield = mesh(soft(.25, .42, .12, .05), paint, 0, .37, .27, g);
  shield.rotation.x = -.14;
  mesh(box(.18, .11, .02), mat('#cfe8ff', { roughness: .15, transparent: true, opacity: .6 }), 0, .66, .27, g).rotation.x = -.25;
  /* 龍頭把手＋雙後照鏡 */
  mesh(cyl(.022, .022, .4, 8), black, 0, .61, .24, g).rotation.z = Math.PI / 2;
  for (const sx of [-.18, .18]) {
    mesh(cyl(.01, .01, .16, 6), metal, sx, .69, .24, g).rotation.z = -sx * .9;
    mesh(soft(.075, .048, .025, .01), black, sx * 1.18, .77, .24, g);
  }
  /* 圓大燈＋橘色方向燈＋紅尾燈 */
  mesh(cyl(.055, .055, .03, 12), lit('#fff5c2'), 0, .5, .34, g).rotation.x = Math.PI / 2;
  for (const sx of [-.09, .09]) mesh(ball(.024, 8), lit('#ff9f29'), sx, .47, .33, g);
  mesh(box(.12, .045, .03), lit('#ff3b30'), 0, .37, -.38, g);
  /* 台灣白底黑框小車牌 */
  mesh(box(.13, .075, .015), mat('#f7f7f5', { roughness: .4 }), 0, .25, -.38, g);
  mesh(box(.09, .022, .018), black, 0, .25, -.384, g);
  /* 右側排氣管＋防燙蓋 */
  const pipe = mesh(cyl(.032, .038, .36, 8), black, .15, .17, -.2, g);
  pipe.rotation.x = Math.PI / 2 - .12;
  mesh(box(.02, .05, .18), metal, .175, .18, -.2, g);
  /* 後扶手或外送箱／阿嬤菜籃 */
  if (style === 'delivery') {
    const boxCol = rand() < .5 ? '#ff2d78' : '#22c55e';
    mesh(soft(.34, .32, .34, .04), mat(boxCol, { roughness: .35 }), 0, .62, -.34, g);
    mesh(box(.35, .045, .35), lit('#ffffff'), 0, .62, -.34, g);
  } else if (style === 'granny') {
    mesh(soft(.24, .16, .18, .02), mat('#6c727a', { roughness: .5 }), 0, .44, .4, g);
    mesh(ball(.065, 8), mat('#4ca64c'), -.04, .54, .4, g);
    mesh(ball(.055, 8), mat('#e86a2c'), .05, .53, .41, g);
  } else {
    mesh(box(.22, .03, .08), metal, 0, .44, -.37, g);
  }
  if (rider) {
    const skin = mat(rider, { roughness: .5 });
    mesh(cap(.15, .18), skin, 0, .67, -.08, g).rotation.x = .24;
    mesh(ball(.17, 12), skin, 0, .99, .02, g);
    const helmetCol = style === 'delivery' ? '#222428' : style === 'granny' ? '#f59e0b' : '#f2f2f2';
    mesh(new T.SphereGeometry(.195, 12, 8, 0, Math.PI * 2, 0, Math.PI * .58), mat(helmetCol, { roughness: .28 }), 0, 1.01, .02, g);
    mesh(box(.18, .07, .04), mat('#334155', { roughness: .2, transparent: true, opacity: .7 }), 0, .99, .18, g);
    for (const x of [-.15, .15]) mesh(cap(.05, .24), skin, x, .71, .11, g).rotation.x = -1.2;
  }
  return g;
}
function parked(x, z) {
  const s = scooter(pickOf(['#d8342c', '#2f6fb0', '#f2f0ea', '#2a2c31', '#f0b429', '#58a58c', '#e58fb0']), null, rand() < .18 ? 'granny' : 'normal');
  s.position.set(x, 0, z); s.rotation.y = -.55;
  at(x, z).add(s);
}
function tree(x, z, big = 1) {
  put(cyl(.11 * big, .17 * big, .8 * big, 8), mat('#7a5a43'), x, .4 * big, z);
  for (const [dx, dy, dz, r] of [[0, 1.15, 0, .55], [-.38, .92, .12, .38], [.4, .95, -.08, .4], [.08, .9, .36, .34]])
    put(new T.IcosahedronGeometry(r * big, 1), mat(pickOf(['#4f9a5b', '#62ab63', '#3f864f'])), x + dx * big, dy * big, z + dz * big);
}
function potted(x, z) {
  put(cyl(.11, .08, .16, 8), mat('#b5603c'), x, .08, z);
  put(new T.IcosahedronGeometry(.14, 0), mat(pickOf(['#4f9a5b', '#62ab63'])), x, .26, z);
}
function lantern(x, y, z, r = .13) {
  put(ball(r, 10), lit('#ff4f3d'), x, y, z).scale.y = .82;
  put(cyl(r * .45, r * .45, r * .3, 8), mat('#d9a520'), x, y + r * .85, z);
}

/* 攤車：占兩格寬、一格深 */
function cart(c, r, name, color, icon, keeperColor) {
  block(c, r, 2, 1);
  const x = cellX(c) + .5, z = cellZ(r), g = at(x, z);
  const paint = mat(color), cream = mat('#f6efdd');
  mesh(soft(1.7, .46, .6, .08), mat('#c8ccd1', { roughness: .3 }), x, .36, z + .05, g);
  mesh(soft(1.82, .12, .72, .05), paint, x, .64, z + .05, g);
  for (const dx of [-.62, .62]) mesh(cyl(.14, .14, .1, 12), mat('#2a2c31'), x + dx, .14, z + .38, g).rotation.x = Math.PI / 2;
  for (const dx of [-.84, .84]) mesh(cyl(.035, .035, 1.2, 8), mat('#6b6e74'), x + dx, 1, z - .26, g);
  for (let k = 0; k < 6; k++) {
    mesh(box(.31, .09, .66), k % 2 ? cream : paint, x - .775 + k * .31, 1.62, z - .12, g).rotation.x = .26;
    mesh(cyl(.155, .155, .04, 10), k % 2 ? cream : paint, x - .775 + k * .31, 1.5, z + .21, g).rotation.x = Math.PI / 2 + .26;
  }
  for (let k = 0; k < 5; k++) mesh(ball(.1, 8), mat(pickOf(['#e4572e', '#f3a712', '#a8c256', '#d1495b', '#7a4a2e'])), x - .56 + k * .28, .76, z + .15, g);
  for (const dx of [-.6, .6]) mesh(ball(.08, 8), lit('#ffe08a'), x + dx, 1.38, z + .12, g);
  const skin = mat(keeperColor, { roughness: .5 });
  mesh(cap(.2, .22), skin, x + .2, .78, z - .3, g);
  mesh(ball(.21, 12), skin, x + .2, 1.16, z - .3, g);
  for (const dx of [-.07, .07]) mesh(ball(.028, 6), mat('#1d1b22'), x + .2 + dx, 1.2, z - .1, g);
  sign(name, color, x, 1.98, z - .3, 1.3, .42, { tilt: -.55 });
  stalls.push({ name, color, icon, x, z, w: 1.9, front: { c: c + (stalls.length % 2), r: r + 1 }, closed: 0 });
}
/* 可以去的店面 */
function store(c, zrow, name, color, icon, w, depth) {
  const x0 = cellX(c) - .5, zf = cellZ(zrow) + .5;
  house(x0, zf, w, depth, { name, signColor: color });
  stalls.push({ name, color, icon, x: x0 + w / 2, z: zf - .45, w, front: { c: c + Math.floor(w / 2), r: zrow + 1 }, closed: 0 });
}

/* 一般街廓：兩排透天，中間一條巷子 */
function houses(c0, r0, shops = {}) {
  for (const row of [0, 4]) {
    let c = 0, i = 0;
    for (const w of pickOf([[2, 3, 2], [3, 2, 2], [2, 2, 3]])) {
      const shop = row === 4 && shops[i];
      if (shop) store(c0 + c, r0 + 6, shop[0], shop[1], shop[2], w, 3);
      else house(cellX(c0 + c) - .5, cellZ(r0 + row + 2) + .5, w, 3);
      block(c0 + c, r0 + row, w, 3);
      c += w; i++;
    }
    const from = Math.floor(rand() * 3), len = 3 + Math.floor(rand() * 3);
    for (let k = from; k < Math.min(7, from + len); k++) parked(cellX(c0 + k), cellZ(r0 + row + 2) + .45);
  }
}

function temple(c0, r0) {
  const cx = cellX(c0 + 3), back = cellZ(r0) - .4, front = cellZ(r0 + 2) + .15, mid = (back + front) / 2;
  block(c0, r0, 7, 3);
  put(box(6.9, .24, 3), mat('#b9b2a6'), cx, .12, mid);
  put(box(5.4, 1.4, 1.7), mat('#b3352b'), cx, .94, mid - .45);
  put(box(1.5, 1.05, .05), lit('#ffc266'), cx, .78, mid + .41);
  for (const dx of [-1.9, 1.9]) {
    put(box(.8, .8, .05), mat('#3f7d63'), cx + dx, .86, mid + .41);
    put(box(.5, .5, .03), mat('#d9a520'), cx + dx, .86, mid + .45).rotation.z = Math.PI / 4;
  }
  for (const dx of [-2.6, -1.05, 1.05, 2.6]) put(cyl(.12, .13, 1.45, 10), mat('#d4452f', { roughness: .4 }), cx + dx, .96, front - .35);
  /* 燕尾屋脊 */
  const roof = (w, d, y, z) => {
    const tile = mat('#d9772b', { roughness: .45 }), green = mat('#2f7f6b', { roughness: .45 });
    for (const s of [-1, 1]) {
      const half = put(box(w, .1, d / 2 + .12), tile, cx, y + .22, z + s * d / 4);
      half.rotation.x = s * .42;
      for (let x = -w / 2 + .12; x < w / 2; x += .28) put(cyl(.045, .045, d / 2 + .12, 6), tile, cx + x, y + .29, z + s * d / 4).rotation.x = Math.PI / 2 + s * .42;
    }
    put(box(w, .14, .16), green, cx, y + .5, z);
    for (const s of [-1, 1]) {
      const tip = put(new T.ConeGeometry(.12, .75, 8), green, cx + s * (w / 2 + .18), y + .72, z);
      tip.rotation.z = -s * .85;
    }
  };
  roof(5.9, 2.2, 1.68, mid - .15);
  roof(3.4, 1.3, 2.35, mid - .45);
  put(new T.IcosahedronGeometry(.16, 1), lit('#ffd35c'), cx, 3.06, mid - .45);
  sign('福德宮', '#8f1d16', cx, 1.62, front - .12, 1.7, .5, { fg: '#ffd76a', tilt: -.3 });
  for (let i = -5; i <= 5; i++) if (i) lantern(cx + i * .52, 1.52 - Math.abs(i % 2) * .08, front);
  put(cyl(.32, .24, .5, 12), mat('#8a6a2f', { roughness: .35 }), cx, .49, front - .05);
  put(cyl(.37, .37, .07, 12), mat('#b98b36', { roughness: .3 }), cx, .76, front - .05);
}

function park(c0, r0) {
  for (const [c, r, s] of [[1, 1, 1.35], [5, 1, 1.2], [1, 5, 1.1], [5, 4, 1.4], [3, 3, 1.55]]) { block(c0 + c, r0 + r); tree(cellX(c0 + c), cellZ(r0 + r), s); }
  for (const [c, r] of [[3, 1], [1, 3], [3, 5]]) {
    block(c0 + c, r0 + r);
    const x = cellX(c0 + c), z = cellZ(r0 + r);
    put(soft(.86, .1, .3, .04), mat('#a9743f'), x, .28, z);
    put(soft(.86, .26, .07, .03), mat('#a9743f'), x, .46, z - .16);
    for (const dx of [-.34, .34]) put(box(.07, .28, .26), mat('#4a4d52'), x + dx, .14, z);
  }
}

/* ---------- 場景主題：同一套街道，換建築、攤位、店名、配色與地標 ---------- */
export const THEMES = {
  night: {
    name: '廟口夜市', bg: '#353a50', sky: '#c6d0ff', dirt: '#55508a', land: 'park', marketSign: '夜市', lamp: '#ffb766',
    walls: ['#e6dac6', '#d9cdbd', '#e2cbb8', '#cdd3cd', '#c8cfd4', '#ece4d6', '#d6c2ad'],
    shops: null, tall: null,
    markets: [[['雞排', '#e0453a', '🍗'], ['地瓜球', '#e8861f', '🍡'], ['滷味', '#8a5a2b', '🍢'], ['剉冰', '#2f8fc4', '🍧']], [['臭豆腐', '#4f8a32', '🥡'], ['套圈圈', '#7c4fc0', '🎯'], ['烤香腸', '#b8352c', '🌭'], ['蚵仔煎', '#d9701f', '🍳']]],
    stores: [['手搖飲', '#0f7f86', '🧋'], ['豆花', '#c98a2b', '🍮'], ['滷肉飯', '#a8352c', '🍚'], ['鹹酥雞', '#d9701f', '🍗']],
  },
  harbor: {
    name: '漁港老街', bg: '#2c3f55', sky: '#bfe3ff', dirt: '#3f5a72', land: 'harbor', marketSign: '漁港夜市', lamp: '#9fd8ff',
    walls: ['#e9eef0', '#d7e4ea', '#f1e9d8', '#cfdde3', '#e4ddd0', '#bcd3dd', '#f2f2ec'],
    shops: ['海產店', '釣具行', '漁具行', '冰果室', '魚丸店', '海鮮粥', '乾貨行', '民宿', '雜貨店', '冷凍廠', '早餐店', '便當店', '魚市場', '漁會', '燒酒螺', '刈包', '鐵蛋', '草仔粿'],
    tall: ['海景民宿', '漁船出租', '海釣船', '旅社', '卡拉OK', '冷凍倉庫'],
    markets: [[['烤魷魚', '#d9701f', '🦑'], ['炸魚酥', '#e8861f', '🐟'], ['烤小卷', '#b8352c', '🦑'], ['魚丸湯', '#2f8fc4', '🍲']], [['蚵嗲', '#4f8a32', '🦪'], ['海鮮粥', '#0f7f86', '🥣'], ['烤花枝丸', '#7c4fc0', '🍢'], ['黑輪', '#8a5a2b', '🍢']]],
    stores: [['冰果室', '#2f8fc4', '🍧'], ['海產熱炒', '#d8342c', '🦐'], ['魚丸店', '#0f7f86', '🐟'], ['手搖飲', '#e8861f', '🧋']],
  },
  school: {
    name: '學校門口', bg: '#3d3552', sky: '#ffd6e8', dirt: '#6a4f7a', land: 'school', marketSign: '放學街', lamp: '#ffc98a',
    walls: ['#f2e6d0', '#e8d9c6', '#d9e4ec', '#f0dcd0', '#e4e9d6', '#efe3ef', '#d8d2c6'],
    shops: ['文具店', '書局', '早餐店', '漫畫店', '影印店', '眼鏡行', '雞蛋糕', '牛肉麵', '便當店', '玩具店', '麵包店', '冰店', '自助餐', '理髮廳', '手搖飲', '鍋貼水餃'],
    tall: ['補習班', '安親班', '英文補習', '數學補習', '才藝班', '珠心算'],
    markets: [[['雞蛋糕', '#e8861f', '🧇'], ['炸雞', '#e0453a', '🍗'], ['章魚燒', '#8a5a2b', '🐙'], ['紅豆餅', '#b8352c', '🥞']], [['烤玉米', '#d9a520', '🌽'], ['熱狗', '#d9701f', '🌭'], ['糖葫蘆', '#c92f6b', '🍓'], ['棉花糖', '#e56fb0', '🍭']]],
    stores: [['珍奶', '#0f7f86', '🧋'], ['文具店', '#1f5fa8', '✏️'], ['早餐店', '#d9701f', '🥪'], ['炸雞排', '#a8352c', '🍗']],
  },
  market: {
    name: '傳統市場', bg: '#3e3a36', sky: '#ffe9c6', dirt: '#6b5a45', land: 'parking', marketSign: '菜市場', lamp: '#ffd27a',
    walls: ['#e6dac6', '#dccfb8', '#e9d3bd', '#d2cbbf', '#ece0c8', '#d9c9b0', '#cfc6b4'],
    shops: ['雜貨店', '米店', '南北貨', '五金行', '中藥行', '豆腐店', '肉鋪', '麵店', '布莊', '金紙店', '碗粿', '肉圓', '菜粽', '涼麵', '刀削麵', '茶行'],
    tall: ['旅社', '當舖', '刻印章', '西裝修改', '中醫診所', '金飾銀樓'],
    markets: [[['青菜', '#4f8a32', '🥬'], ['水果', '#e8861f', '🍊'], ['豬肉攤', '#d8342c', '🥩'], ['魚攤', '#2f8fc4', '🐟']], [['雞肉攤', '#d9701f', '🍗'], ['熟食', '#8a5a2b', '🍱'], ['花店', '#c92f6b', '💐'], ['醬菜', '#7c4fc0', '🫙']]],
    stores: [['碗粿', '#8a5a2b', '🍮'], ['肉圓', '#a8352c', '🥟'], ['豆漿店', '#0f7f86', '🥛'], ['麵店', '#d9701f', '🍜']],
  },
};
const BASE = { walls: WALLS, shops: SHOPNAMES, tall: TALLNAMES };

/* 漁港：碼頭水面停漁船，最下一排是可以走的木棧道 */
function harbor(c0, r0) {
  block(c0, r0, 7, 6);
  for (const [c, r, col, rot] of [[1.6, 1.4, '#2f6fb0', .2], [4.8, 2.2, '#d8342c', -.3], [2.4, 4.1, '#f2f0ea', .1]]) {
    const x = cellX(c0 + c), z = cellZ(r0 + r);
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; at(x, z).add(g);
    mesh(soft(2.2, .46, .86, .16), mat(col, { roughness: .5 }), 0, .1, 0, g);
    mesh(box(2.1, .06, .78), mat('#8a6a46'), 0, .35, 0, g);
    mesh(soft(.7, .5, .6, .06), mat('#f4f1ea'), -.35, .62, 0, g);
    mesh(box(.5, .14, .02), lit('#bfe4ff'), -.35, .7, .31, g);
    mesh(cyl(.03, .03, 1.3, 6), mat('#6b6e74'), .45, 1, 0, g);
    mesh(box(.04, .04, .9), mat('#6b6e74'), .45, 1.45, 0, g);
    for (const dx of [-.7, 0, .7]) mesh(ball(.07, 8), lit(pickOf(['#ff5a5a', '#ffe08a', '#7fd0ff'])), dx, 1.2 + Math.abs(dx) * -.2, 0, g);
  }
  for (let i = 0; i < 7; i++) put(cyl(.09, .11, .3, 8), mat('#3a3e45'), cellX(c0 + i), .15, cellZ(r0 + 5) + .45);
  sign('漁港', '#1f5fa8', cellX(c0 + 3), 1.2, cellZ(r0 + 6) + .1, 1.2, .42, { tilt: -.4 });
}
/* 國小操場：跑道、球門、升旗台 */
function school(c0, r0) {
  for (const [c, r] of [[0, 3], [6, 3]]) {
    block(c0 + c, r0 + r);
    const x = cellX(c0 + c), z = cellZ(r0 + r), white = mat('#f2f0ea');
    for (const dz of [-.45, .45]) put(cyl(.04, .04, 1, 8), white, x, .5, z + dz);
    put(box(.06, .06, .96), white, x, 1, z);
  }
  block(c0 + 3, r0);
  const fx = cellX(c0 + 3), fz = cellZ(r0);
  put(box(.9, .2, .9), mat('#b9b2a6'), fx, .1, fz);
  put(cyl(.03, .03, 2.8, 8), mat('#c9ced6'), fx, 1.5, fz);
  put(box(.6, .4, .02), lit('#e04b3a'), fx + .32, 2.6, fz);
  for (const [c, r, s] of [[0, 0, 1.2], [6, 0, 1.1], [0, 6, 1.2]]) { block(c0 + c, r0 + r); tree(cellX(c0 + c), cellZ(r0 + r), s); }
  sign('國小', '#1f7a4d', cellX(c0 + 6), 1.3, cellZ(r0 + 6), .9, .4, { tilt: -.4 });
  block(c0 + 6, r0 + 6);
  put(box(.8, 1.1, .8), mat('#e6dac6'), cellX(c0 + 6), .55, cellZ(r0 + 6) - .1);
}
/* 市場機車停車場：兩排停滿機車，中間一個收費亭 */
function parking(c0, r0) {
  for (const r of [1, 5]) {
    block(c0, r0 + r, 7, 1);
    for (let c = 0; c < 7; c++) if (rand() < .85) parked(cellX(c0 + c), cellZ(r0 + r) + .1);
  }
  block(c0 + 6, r0 + 3);
  const x = cellX(c0 + 6), z = cellZ(r0 + 3);
  put(box(.8, 1, .8), mat('#f4f1ea'), x, .5, z);
  put(box(.6, .3, .02), lit('#bfe4ff'), x, .7, z + .41);
  put(box(.9, .08, .9), mat('#d8342c'), x, 1.04, z);
  sign('停車場', '#1f5fa8', cellX(c0 + 3), 1.4, cellZ(r0 + 3), 1.3, .42, { tilt: -.4 });
}

function pole(x, z) {
  put(cyl(.07, .1, 3.3, 8), mat('#8f8a83'), x, 1.65, z);
  put(box(.7, .06, .08), mat('#6b665f'), x, 3.05, z);
  put(box(.26, .4, .2), mat('#7d878c'), x, 2.35, z + .08);
}
function trafficLight(x, z) {
  put(cyl(.05, .06, 1.7, 8), mat('#5c6166'), x, .85, z);
  put(box(.62, .24, .16), mat('#26292e'), x, 1.78, z);
  ['#ff4b3e', '#6a5a24', '#1f5a3c'].forEach((c, i) => put(ball(.07, 8), lit(c), x - .19 + i * .19, 1.78, z + .09));
}

function groundTexture(roles, land) {
  const P = 48;
  return canvasTex(N * P, N * P, g => {
    g.fillStyle = '#565d74'; g.fillRect(0, 0, N * P, N * P);
    const rect = (c, r, w, h, color) => { g.fillStyle = color; g.fillRect(c * P, r * P, w * P, h * P); };
    for (let i = 0; i < 9000; i++) { g.fillStyle = i % 2 ? '#ffffff12' : '#0000001c'; g.fillRect(rand() * N * P, rand() * N * P, 3, 3); }
    for (let s = 0; s < 4; s++) {
      const o = s * PITCH;
      for (let b = 0; b < 3; b++) {
        const a = b * PITCH + STREET;
        /* 雙黃線 */
        for (const k of [-.07, .05]) { rect(o + 2 + k, a + 1.3, .05, BLOCK - 2.6, '#f2c230'); rect(a + 1.3, o + 2 + k, BLOCK - 2.6, .05, '#f2c230'); }
        /* 紅線 */
        for (const k of [1.04, 2.92]) { rect(o + k, a, .06, BLOCK, '#d4463a'); rect(a, o + k, BLOCK, .06, '#d4463a'); }
        /* 停止線與機車停等區 */
        for (const [c, r, w, h] of [[o + 1.15, a + BLOCK - 1.25, .8, .9], [o + 2.05, a + .35, .8, .9]]) { g.strokeStyle = '#e8e6e0'; g.lineWidth = 4; g.strokeRect(c * P, r * P, w * P, h * P); }
      }
    }
    /* 斑馬線 */
    for (let s = 0; s < 4; s++) for (let t = 0; t < 4; t++) {
      const o = s * PITCH, q = t * PITCH;
      for (let k = 0; k < 5; k++) {
        const j = 1.08 + k * .39;
        if (t > 0) rect(o + j, q - .7, .2, .64, '#e9e7e1');
        if (t < 3) rect(o + j, q + STREET + .06, .2, .64, '#e9e7e1');
        if (s > 0) rect(o - .7, q + j, .64, .2, '#e9e7e1');
        if (s < 3) rect(o + STREET + .06, q + j, .64, .2, '#e9e7e1');
      }
    }
    /* 人行道紅磚 */
    const bricks = (c, r, w, h) => {
      rect(c, r, w, h, '#a9786a');
      for (let y = 0; y < h * 4; y++) for (let x = 0; x < w * 2; x++) {
        g.fillStyle = ['#bb8878', '#b27d6e', '#c4937f', '#a87565'][(x * 7 + y * 13) % 4];
        g.fillRect((c + x / 2) * P + (y % 2) * 8 + 1, (r + y / 4) * P + 1, P / 2 - 2, P / 4 - 2);
      }
      g.strokeStyle = '#d9d4c8'; g.lineWidth = 3; g.strokeRect(c * P, r * P, w * P, h * P);
    };
    for (let by = 0; by < 3; by++) for (let bx = 0; bx < 3; bx++) {
      const c = bx * PITCH + STREET, r = by * PITCH + STREET, k = by * 3 + bx;
      bricks(c - 1, r - 1, BLOCK + 2, 1); bricks(c - 1, r + BLOCK, BLOCK + 2, 1);
      bricks(c - 1, r, 1, BLOCK); bricks(c + BLOCK, r, 1, BLOCK);
      const role = roles[k];
      if (role === 'land' && land === 'harbor') {
        rect(c, r, 7, 6, '#2b5d7a');
        g.strokeStyle = '#ffffff2a'; g.lineWidth = 3;
        for (let i = 0; i < 40; i++) { const x = (c + rand() * 6.6) * P, y = (r + rand() * 5.6) * P; g.beginPath(); g.arc(x, y, P * .3, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
        rect(c, r + 6, 7, 1, '#9c7448');
        g.strokeStyle = '#6e4f2e'; g.lineWidth = 2;
        for (let i = 0; i <= 14; i++) { g.beginPath(); g.moveTo((c + i / 2) * P, (r + 6) * P); g.lineTo((c + i / 2) * P, (r + 7) * P); g.stroke(); }
      } else if (role === 'land' && land === 'school') {
        rect(c, r, 7, 7, '#7fb069');
        for (let i = 0; i < 400; i++) { g.fillStyle = i % 2 ? '#6c9c58' : '#93c27b'; g.fillRect((c + rand() * 7) * P, (r + rand() * 7) * P, 4, 8); }
        g.strokeStyle = '#c8553d'; g.lineWidth = P * .7; g.beginPath(); g.ellipse((c + 3.5) * P, (r + 3.5) * P, P * 2.6, P * 1.9, 0, 0, 7); g.stroke();
        g.strokeStyle = '#ffffff99'; g.lineWidth = 2; g.beginPath(); g.ellipse((c + 3.5) * P, (r + 3.5) * P, P * 2.6, P * 1.9, 0, 0, 7); g.stroke();
      } else if (role === 'land' && land === 'parking') {
        rect(c, r, 7, 7, '#6f727a');
        g.strokeStyle = '#e8e6e0'; g.lineWidth = 3;
        for (const rr of [1, 5]) for (let i = 0; i <= 7; i++) { g.beginPath(); g.moveTo((c + i) * P, (r + rr) * P); g.lineTo((c + i) * P, (r + rr + 1) * P); g.stroke(); }
      } else if (role === 'land') {
        rect(c, r, 7, 7, '#7fb069');
        for (let i = 0; i < 500; i++) { g.fillStyle = i % 2 ? '#6c9c58' : '#93c27b'; g.fillRect((c + rand() * 7) * P, (r + rand() * 7) * P, 4, 8); }
        g.strokeStyle = '#d8c7a0'; g.lineWidth = P * .8; g.beginPath(); g.arc((c + 3.5) * P, (r + 3.5) * P, P * 2.1, 0, 7); g.stroke();
      } else if (role === 'temple' || role === 'market0' || role === 'market1') {
        rect(c, r, 7, 7, role === 'temple' ? '#b9ab97' : '#8b8590');
        g.strokeStyle = '#00000022'; g.lineWidth = 2;
        for (let i = 0; i <= 7; i++) { g.beginPath(); g.moveTo((c + i) * P, r * P); g.lineTo((c + i) * P, (r + 7) * P); g.moveTo(c * P, (r + i) * P); g.lineTo((c + 7) * P, (r + i) * P); g.stroke(); }
      } else {
        rect(c, r, 7, 7, '#98928a');
        rect(c, r + 3, 7, 1, '#8a847d');
      }
    }
    for (let i = 0; i < 46; i++) {
      const s = Math.floor(rand() * 4) * PITCH + (rand() < .5 ? 1.5 : 2.5), q = rand() * N;
      const [x, y] = i % 2 ? [s, q] : [q, s];
      g.fillStyle = '#434960'; g.beginPath(); g.arc(x * P, y * P, P * .22, 0, 7); g.fill();
      g.strokeStyle = '#77737d'; g.lineWidth = 3; g.stroke();
    }
  });
}

export function buildWorld(scene, opts = {}) {
  seed = Math.max(1, (opts.seed | 0) % 2147483646) || 11;
  const TH = THEMES[opts.theme] || THEMES.night;
  WALLS = TH.walls || BASE.walls; SHOPNAMES = TH.shops || BASE.shops; TALLNAMES = TH.tall || BASE.tall;
  /* 九個街廓：中間的廟固定，其他八塊每次洗牌 */
  const roles = ['shop0', 'market0', 'shop1', 'land', 'store', 'shop2', 'shop3', 'market1'];
  for (let i = roles.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [roles[i], roles[j]] = [roles[j], roles[i]]; }
  roles.splice(4, 0, 'temple');
  scene.background = new T.Color(TH.bg);
  scene.add(new T.HemisphereLight(TH.sky, TH.dirt, 1.3));
  const sun = new T.DirectionalLight('#ffcf9a', 1.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 });
  sun.shadow.bias = -.0008; sun.shadow.normalBias = .02;
  scene.add(sun, sun.target);

  const ground = mesh(new T.PlaneGeometry(N, N), new T.MeshStandardMaterial({ map: groundTexture(roles, TH.land), roughness: .92 }), 0, 0, 0, scene);
  ground.rotation.x = -Math.PI / 2; ground.castShadow = false;
  const outer = mesh(new T.PlaneGeometry(N + 40, N + 40), mat(TH.bg), 0, -.02, 0, scene);
  outer.rotation.x = -Math.PI / 2; outer.castShadow = false;

  const corner = b => b * PITCH + STREET;
  const at3 = k => [corner(k % 3), corner(Math.floor(k / 3))];
  const convenience = (c, r) => {
    const x0 = cellX(c) - .5, zf = cellZ(r + 6) + .5, cx = x0 + 3.5;
    for (const [dc, w] of [[0, 4], [4, 3]]) { house(cellX(c + dc) - .5, cellZ(r + 2) + .5, w, 3); block(c + dc, r, w, 3); }
    block(c, r + 4, 7, 3);
    put(box(6.9, 1.15, 2.4), mat('#f4f2ec'), cx, .58, zf - 1.7);
    put(box(6.4, .78, .05), lit('#dff4ff'), cx, .45, zf - .49);
    for (let i = 0; i <= 8; i++) put(box(.06, .82, .08), mat('#b9bec4'), x0 + .3 + i * .8, .45, zf - .45);
    ['#1f9a6b', '#f39c12', '#e04b3a'].forEach((col, i) => put(box(6.94, .11, .1), lit(col), cx, 1.2 + i * .11, zf - .48));
    put(box(7, .14, 2.5), mat('#d9d6cc'), cx, 1.55, zf - 1.7);
    sign('便利商店', '#1f7a4d', cx, 1.84, zf - .55, 2.4, .55);
    stalls.push({ name: '便利商店', color: '#1f7a4d', icon: '🍙', x: cx, z: zf - .6, w: 6.8, front: { c: c + 3, r: r + 7 }, closed: 0 });
    for (const dx of [1, 5.4]) {
      put(soft(.5, .06, .5, .02), mat('#d8342c'), x0 + dx, .36, zf - .15);
      put(cyl(.03, .03, .34, 8), mat('#8b8f93'), x0 + dx, .17, zf - .15);
    }
  };
  const shopSlot = { shop0: 0, shop1: 1, shop2: 2, shop3: 0 };
  roles.forEach((role, k) => {
    const [c, r] = at3(k);
    if (role === 'temple') {
      temple(c, r);
      cart(c, r + 5, '糖葫蘆', '#c92f6b', '🍓', '#5aa9e6');
      cart(c + 5, r + 5, '夾娃娃', '#e0569a', '🧸', '#e6af2e');
    } else if (role === 'market0' || role === 'market1') {
      TH.markets[role === 'market0' ? 0 : 1].forEach(([n, col, icon], i) => cart(c + (i % 2 ? 4 : 1), r + (i < 2 ? 1 : 4), n, col, icon, ['#5aa9e6', '#7fb069', '#e6af2e', '#d65780'][i]));
      for (let i = 0; i <= 7; i++) lantern(cellX(c) - .1 + i * .88, 2.15 - Math.sin(i / 7 * Math.PI) * .25, cellZ(r + 3), .14);
      for (const dx of [-.35, 6.35]) put(cyl(.04, .05, 2.3, 8), mat('#5c6166'), cellX(c) + dx, 1.15, cellZ(r + 3));
      sign(TH.marketSign, '#c9184a', cellX(c) + 3, 2.55, cellZ(r + 3), 1.4, .46, { fg: '#ffe9a8', tilt: -.3 });
    } else if (role === 'land') {
      ({ park, harbor, school, parking })[TH.land](c, r);
    } else if (role === 'store') convenience(c, r);
    else houses(c, r, { [shopSlot[role]]: TH.stores[+role.slice(4)] });
  });

  /* 路口：紅綠燈、電線桿、電線、路燈光池 */
  const pools = [];
  for (let s = 0; s < 4; s++) for (let t = 0; t < 4; t++) {
    const x = cellX(s * PITCH) - .35, z = cellZ(t * PITCH) - .35;
    if ((s + t) % 2) trafficLight(x + .05, z);
    else pole(x, z);
    pools.push([x + .3, z + .3, 5.2, TH.lamp, 1.1]);
  }
  /* 廟口紅燈籠照在地上 */
  pools.push([cellX(18), cellZ(18) + .2, 7, '#ff6a4d', .75]);
  /* 路邊小東西 */
  for (let b = 0; b < 3; b++) {
    const a = corner(b);
    for (const s of [0, 1, 2]) {
      const x = cellX(s * PITCH + 3) + .4;
      for (let i = 1; i < 7; i += 3) if (rand() < .45) tree(x, cellZ(a + i), .62);
    }
    for (const [dc, color] of [[1, '#d8342c'], [1.45, '#1f7a4d']]) {
      const x = cellX(a + dc), z = cellZ(35) + .6;
      put(soft(.32, .56, .3, .08), mat(color), x, .38, z);
    }
  }

  /* 路口檳榔攤：玻璃小亭、粉綠霓虹 */
  {
    const lk = roles.indexOf('land'), bc = corner(lk % 3) + 6, br = corner(Math.floor(lk / 3)) + 6, x = cellX(bc), z = cellZ(br);
    block(bc, br);
    put(box(.92, .08, .92), mat('#5c6166'), x, .04, z);
    put(box(.86, .9, .86), mat('#bfe7ff', { roughness: .1, transparent: true, opacity: .55 }), x, .53, z);
    put(box(.6, .5, .5), mat('#e9e2d4'), x, .3, z);
    put(box(.96, .07, .96), mat('#2a2c31'), x, 1.01, z);
    put(box(.98, .05, .98), lit('#3dff8a'), x, 1.07, z);
    put(box(.98, .05, .98), lit('#ff4fb2'), x, .97, z);
    sign('檳榔', '#1b9a4a', x, 1.34, z + .2, .8, .36, { fg: '#fff35c', tilt: -.3 });
    const b = makeBlob('#ffcf9e'); b.root.scale.setScalar(.95); b.root.position.set(x, .05, z - .1); b.root.rotation.y = .4; scene.add(b.root);
  }

  /* 街區外圍再蓋一圈，不會看到空白 */
  const edge = N / 2;
  for (let x = -edge - 6; x < edge + 5; x += 3) {
    house(x, -edge - .1, 3, 3);
    house(x, -edge - 3.3, 3, 3);
    house(x, edge + 4.2, 3, 3);
  }
  for (let z = -edge + 3; z < edge + 4; z += 3.2) for (const x of [-edge - 3.1, -edge - 6.2, edge + .1, edge + 3.2]) house(x, z, 3, 3);

  /* 橋下：你在這裡等 */
  const hx = cellX(HOME.c), hz = cellZ(HOME.r) + 1.05;
  for (const dx of [-1.6, 1.6]) put(cyl(.24, .28, 2.2, 12), mat('#a7a29a', { roughness: .9 }), hx + dx, 1.1, hz);
  put(box(5, .3, .9), mat('#bdb8ae', { roughness: .9 }), hx, 2.3, hz + .35);
  for (let i = 0; i < 9; i++) put(box(.08, .28, .08), mat('#8f8a83'), hx - 2.2 + i * .55, 2.58, hz + .65);
  const you = makeBlob('#8b5cf6'); you.root.position.set(hx + .8, 0, hz - .55); you.root.scale.setScalar(1.1); you.face('sad'); scene.add(you.root);
  sign('你在這等', '#7b4ad8', hx - .7, .5, hz - .45, 1.3, .42, { tilt: -.7 });

  /* 捷運站出口：在地圖另一頭 */
  {
    block(17, 0, 3, 1);
    const mx = cellX(MRT.c), mz = cellZ(0) - .1, wall = mat('#dfe4ea', { roughness: .5 }), blue = mat('#2f6fbf', { roughness: .4 });
    put(box(3.3, .12, 1.25), mat('#9aa1aa'), mx, .06, mz);
    put(box(2.7, .02, 1.05), mat('#262b33'), mx, .13, mz - .05);
    for (let i = 0; i < 5; i++) put(box(2.6, .025, .06), mat('#c9ced6'), mx, .145, mz - .5 + i * .2);
    for (const dx of [-1.55, 1.55]) {
      put(box(.12, 1.2, 1.25), wall, mx + dx, .7, mz);
      put(box(.04, .85, 1.05), lit('#bfe3ff'), mx + dx * .97, .72, mz);
    }
    put(box(3.3, 1.2, .12), mat('#1d2530'), mx, .7, mz - .62);
    const roof = put(box(3.6, .14, 1.6), blue, mx, 1.38, mz + .05); roof.rotation.x = -.12;
    put(box(3.6, .08, .1), lit('#7fd0ff'), mx, 1.3, mz + .84);
    put(cyl(.05, .05, 2.3, 8), mat('#5c6166'), mx + 2.1, 1.15, mz + .5);
    sign('捷運站', '#1f5fae', mx, 1.75, mz + .7, 1.9, .5);
    sign('出口', '#1f5fae', mx + 2.1, 2.1, mz + .56, .8, .4, { tilt: 0 });
    pools.push([mx, mz + 1.3, 4, '#6fb7ff', .9]);
  }

  for (const g of chunks.values()) for (const m of mergeColored(g)) scene.add(m);
  const signTex = new T.CanvasTexture(atlas); signTex.colorSpace = T.SRGBColorSpace; signTex.anisotropy = 4;
  const signs = new T.Mesh(mergeGeometries(signQuads), new T.MeshBasicMaterial({ map: signTex, toneMapped: false }));
  scene.add(signs);

  /* 街角水溝蓋：可點一下噴水柱 */
  drains.length = 0;
  const drainSpots = [
    [13, 13], [23, 13], [13, 23], [23, 23],
  ];
  for (const [dc, dr] of drainSpots) {
    if (!free(dc, dr)) continue;
    const x = cellX(dc), z = cellZ(dr);
    const g = new T.Group(); g.position.set(x, .015, z);
    const frame = mesh(box(.76, .03, .54), mat('#59606b', { roughness: .75 }), 0, 0, 0, g);
    frame.castShadow = false;
    for (let i = -3; i <= 3; i++) {
      const bar = mesh(box(.045, .035, .44), mat('#323740', { roughness: .8 }), i * .095, .005, 0, g);
      bar.castShadow = false;
    }
    const ring = new T.Mesh(
      new T.RingGeometry(.42, .5, 20),
      new T.MeshBasicMaterial({ color: '#7ad8ff', transparent: true, opacity: .55, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = .02; g.add(ring);
    scene.add(g);
    drains.push({ c: dc, r: dr, x, z, ring, g, cd: 0 });
  }

  /* 騎樓冷氣室外機：點一下滴超冰冷氣水 */
  acUnits.length = 0;
  for (const s of stalls) {
    if (acUnits.length >= 5) break;
    if (!free(s.front.c, s.front.r)) continue;
    const x = cellX(s.front.c), z = cellZ(s.front.r);
    const g = new T.Group(); g.position.set(x, 0, z);
    const unit = new T.Group(); unit.position.set(0, 1.85, -.52);
    mesh(soft(.56, .38, .26, .03), mat('#ebe8df', { roughness: .55 }), 0, 0, 0, unit);
    mesh(cyl(.13, .13, .03, 14), mat('#3a3e45', { roughness: .7 }), -.09, 0, .13, unit).rotation.x = Math.PI / 2;
    for (let k = -2; k <= 2; k++) mesh(box(.24, .014, .02), mat('#626872'), -.09, k * .045, .148, unit);
    mesh(box(.14, .28, .02), mat('#c8c4b8'), .17, 0, .13, unit);
    mesh(cyl(.018, .018, .42, 6), mat('#c87f4f', { roughness: .4 }), .31, -.12, -.02, unit);
    mesh(cyl(.014, .014, .22, 6), mat('#dfe4ea'), 0, -.26, .08, unit);
    g.add(unit);
    const ring = new T.Mesh(
      new T.RingGeometry(.28, .36, 18),
      new T.MeshBasicMaterial({ color: '#8ce6ff', transparent: true, opacity: .45, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = .025; g.add(ring);
    scene.add(g);
    acUnits.push({ x, z, unit, ring, cd: 0, shakeT: 0 });
  }

  /* 路邊發傳單／愛心筆推銷員 */
  flyers.length = 0;
  const flyerSpots = [[14, 18], [22, 18]];
  for (const [fc, fr] of flyerSpots) {
    if (!free(fc, fr)) continue;
    const x = cellX(fc), z = cellZ(fr);
    const b = makeBlob('#ff9f43');
    b.root.scale.setScalar(1.38);
    b.root.position.set(x, 0, z);
    /* 背心與手持彩色傳單 */
    mesh(soft(.44, .42, .44, .08), mat('#1f7a4d', { roughness: .6 }), 0, .66, 0, b.body);
    const paper = mesh(box(.22, .28, .025), lit('#fff1a8'), .34, .78, .22, b.body);
    paper.rotation.y = -.35;
    const ring = new T.Mesh(
      new T.RingGeometry(.46, .56, 20),
      new T.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: .55, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = .025;
    b.root.add(ring);
    scene.add(b.root);
    flyers.push({ blob: b, home: new T.Vector3(x, 0, z), x, z, ring, state: 'idle', t: 0, cd: 0 });
  }

  /* 福德宮紅磚八角金爐：點一下放鞭炮 */
  furnaces.length = 0;
  {
    const fc = corner(1) + 6, fr = corner(1) + 3;
    const x = cellX(fc) + .1, z = cellZ(fr) - .1;
    const g = new T.Group(); g.position.set(x, 0, z);
    mesh(cyl(.36, .42, .22, 8), mat('#7a746c'), 0, .11, 0, g);
    mesh(cyl(.34, .36, .68, 8), mat('#b33b2e', { roughness: .6 }), 0, .56, 0, g);
    mesh(box(.22, .26, .08), mat('#241f1e'), 0, .48, .33, g);
    mesh(cyl(.08, .38, .38, 8), mat('#d98829', { roughness: .35 }), 0, 1.09, 0, g);
    mesh(cyl(.08, .08, .22, 8), mat('#4b4744'), 0, 1.35, 0, g);
    const ring = new T.Mesh(
      new T.RingGeometry(.52, .62, 20),
      new T.MeshBasicMaterial({ color: '#ff5c4d', transparent: true, opacity: .6, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = .025; g.add(ring);
    scene.add(g);
    furnaces.push({ x, z, root: g, ring, cd: 0 });
  }

  /* 台電綠白彩繪變電箱：淋濕靠近會漏電，或點擊冒電火花 */
  transformers.length = 0;
  const tfSpots = [[11, 14], [25, 22], [11, 22]];
  for (const [tc, tr] of tfSpots) {
    if (!free(tc, tr)) continue;
    const x = cellX(tc) + .28, z = cellZ(tr) - .28;
    const g = new T.Group(); g.position.set(x, 0, z);
    mesh(box(.56, .14, .44), mat('#8e939a'), 0, .07, 0, g);
    mesh(soft(.5, .74, .38, .03), mat('#2e7d52', { roughness: .45 }), 0, .51, 0, g);
    mesh(box(.42, .24, .02), mat('#e8f1eb'), 0, .58, .195, g);
    /* 高壓電黃色三角警告牌 */
    const warnTri = mesh(new T.ConeGeometry(.1, .16, 3), lit('#ffe033'), 0, .35, .2, g);
    warnTri.rotation.x = Math.PI / 2;
    const ring = new T.Mesh(
      new T.RingGeometry(.38, .46, 16),
      new T.MeshBasicMaterial({ color: '#ffe033', transparent: true, opacity: .35, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = .025; g.add(ring);
    scene.add(g);
    transformers.push({ x, z, root: g, ring, cd: 0 });
  }

  /* 巷口閃黃燈：點一下衝出三寶／外送機車 */
  ambushSpots.length = 0;
  const ambushDefs = [
    { c: 12, r: 16, dir: 1, alongX: true, style: 'delivery' },
    { c: 24, r: 20, dir: -1, alongX: true, style: 'granny' },
    { c: 16, r: 12, dir: 1, alongX: false, style: 'granny' },
  ];
  for (const a of ambushDefs) {
    const x = cellX(a.c), z = cellZ(a.r);
    const g = new T.Group(); g.position.set(x, 0, z);
    /* 台灣橘白反光交通錐＋頂部閃黃燈 */
    mesh(box(.3, .05, .3), mat('#26282c'), 0, .025, 0, g);
    mesh(cyl(.04, .13, .42, 10), mat('#ff5e1a', { roughness: .4 }), 0, .24, 0, g);
    mesh(cyl(.075, .095, .1, 10), lit('#ffffff'), 0, .25, 0, g);
    const beacon = mesh(ball(.07, 8), lit('#ffd23f'), 0, .5, 0, g);
    const ring = new T.Mesh(
      new T.RingGeometry(.36, .45, 18),
      new T.MeshBasicMaterial({ color: '#ffb703', transparent: true, opacity: .6, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = .025; g.add(ring);
    scene.add(g);
    ambushSpots.push({ ...a, x, z, beacon, ring, cd: 0 });
  }

  /* 台灣街頭可互動實體小物件：紅色塑膠圓凳、瓦楞紙箱、垃圾桶 */
  props.length = 0;
  const propSpots = [
    [14, 14, 'stool'], [22, 14, 'stool'], [14, 22, 'box'], [22, 22, 'bin'],
    [16, 21, 'bin'], [20, 15, 'stool'], [12, 19, 'bin'], [24, 17, 'stool'],
  ];
  for (const [pc, pr, kind] of propSpots) {
    if (!free(pc, pr)) continue;
    const x = cellX(pc) + (rand() - .5) * .35, z = cellZ(pr) + (rand() - .5) * .35;
    const g = new T.Group(); g.position.set(x, 0, z);
    if (kind === 'stool') {
      /* 台灣經典紅色塑膠圓凳 */
      const red = mat(rand() < .75 ? '#d9322c' : '#2b6cb0', { roughness: .35 });
      mesh(cyl(.18, .18, .04, 14), red, 0, .3, 0, g);
      mesh(cyl(.045, .045, .045, 10), mat('#2b1a1a'), 0, .302, 0, g);
      for (const a of [.6, 2.17, 3.74, 5.31]) {
        const leg = mesh(cyl(.022, .018, .31, 6), red, Math.cos(a) * .12, .15, Math.sin(a) * .12, g);
        leg.rotation.z = -Math.cos(a) * .18; leg.rotation.x = Math.sin(a) * .18;
      }
    } else if (kind === 'box') {
      /* 瓦楞紙箱＋封箱膠帶 */
      mesh(box(.38, .32, .32), mat('#c89c68', { roughness: .8 }), 0, .16, 0, g);
      mesh(box(.39, .04, .07), mat('#e7d8b1', { roughness: .5 }), 0, .322, 0, g);
    } else {
      /* 路邊大型塑膠垃圾桶 */
      mesh(cyl(.19, .15, .44, 12), mat('#3b6e8c', { roughness: .45 }), 0, .22, 0, g);
      mesh(cyl(.21, .21, .06, 12), mat('#24475c', { roughness: .45 }), 0, .46, 0, g);
    }
    scene.add(g);
    props.push({ kind, root: g, home: new T.Vector3(x, 0, z), vx: 0, vy: 0, vz: 0, vr: 0, spin: 0, restT: 0 });
  }

  /* 路面施工鋼板：點一下掀開，他走過去就掉進坑 */
  pits.length = 0;
  for (const [pc, pr] of [[8, 13], [29, 23], [13, 29], [18, 3]]) {
    if (!free(pc, pr)) continue;
    const x = cellX(pc), z = cellZ(pr);
    const g = new T.Group(); g.position.set(x, 0, z);
    mesh(cyl(.5, .5, .012, 22), mat('#6b5a45'), 0, .004, 0, g).castShadow = false;
    mesh(cyl(.42, .42, .016, 22), mat('#14100d', { roughness: 1 }), 0, .008, 0, g).castShadow = false;
    for (const [dx, dz] of [[-.58, .5], [.58, -.5]]) {
      mesh(new T.ConeGeometry(.14, .42, 12), mat('#f26b1d', { roughness: .45 }), dx, .21, dz, g);
      mesh(cyl(.085, .1, .07, 12), mat('#f4f1ea'), dx, .22, dz, g);
    }
    const plate = mesh(box(1.02, .035, 1.02), mat('#727982', { roughness: .4, metalness: .45 }), 0, .025, 0, g);
    plate.castShadow = false;
    const ring = new T.Mesh(new T.RingGeometry(.5, .6, 22), new T.MeshBasicMaterial({ color: '#ff9f1c' }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = .03; g.add(ring);
    scene.add(g);
    pits.push({ c: pc, r: pr, x, z, g, plate, ring, cd: 0, open: 0 });
  }
  /* 廟口鴿子：點一下整群炸開 */
  pigeonSpots.length = 0;
  {
    const x = cellX(18), z = cellZ(18) + .2;
    const g = new T.Group(); g.position.set(x, 0, z);
    const ring = new T.Mesh(new T.RingGeometry(1.2, 1.34, 30), new T.MeshBasicMaterial({ color: '#cfe0ff' }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = .03; g.add(ring);
    scene.add(g);
    pigeonSpots.push({ x, z, ring, cd: 0 });
  }

  /* 路上騎車的人（含一般機車、外送箱、買菜阿嬤車） */
  const riders = [];
  for (let i = 0; i < 9; i++) {
    const s = i % 4, dir = i % 2 ? 1 : -1, alongX = i % 3 === 0;
    const style = i % 3 === 0 ? 'delivery' : i % 4 === 1 ? 'granny' : 'normal';
    const holder = new T.Group();
    holder.add(...mergeColored(scooter(pickOf(['#d8342c', '#2f6fb0', '#f2f0ea', '#f0b429']), pickOf(['#e6af2e', '#5aa9e6', '#7fb069', '#d65780']), style)));
    const lane = cellX(s * PITCH + (dir > 0 ? 1 : 2));
    holder.rotation.y = alongX ? dir * Math.PI / 2 : (dir > 0 ? 0 : Math.PI);
    scene.add(holder);
    riders.push({ holder, lane, dir, alongX, style, p: rand() * N - N / 2, v: 2.3 + rand() * 1.5, baseV: 2.3 + rand() * 1.5, hitCd: 0, honkT: 0 });
  }

  /* 台灣環保局黃色垃圾車（沿中央主幹道巡迴） */
  const garbageTruck = makeGarbageTruck();
  garbageTruck.root.rotation.y = Math.PI / 2;
  scene.add(garbageTruck.root);
  const truckState = {
    root: garbageTruck.root,
    beacon: garbageTruck.beacon,
    lane: cellZ(1 * PITCH + 2),
    p: -N / 2 - 4,
    dir: 1,
    v: 1.55,
    brakeT: 0,
    boostT: 0,
    hitCd: 0,
    active: true,
  };

  const traffic = dt => {
    for (const r of riders) {
      if (r.hitCd > 0) r.hitCd -= dt;
      if (r.honkT > 0) r.honkT -= dt;
      r.v += (r.baseV - r.v) * Math.min(1, dt * .8);
      r.p += r.dir * r.v * dt;
      if (Math.abs(r.p) > N / 2 + 2) r.p = -r.dir * (N / 2 + 2);
      const jitter = r.honkT > 0 ? Math.sin(r.honkT * 50) * .05 : 0;
      r.holder.position.set(r.alongX ? r.p : r.lane + jitter, Math.abs(jitter) * .6, r.alongX ? r.lane + jitter : r.p);
    }
    /* 垃圾車行駛與車頂閃燈 */
    if (truckState.hitCd > 0) truckState.hitCd -= dt;
    if (truckState.brakeT > 0) truckState.brakeT -= dt;
    if (truckState.boostT > 0) truckState.boostT -= dt;
    const tv = truckState.brakeT > 0 ? 0 : truckState.boostT > 0 ? 3.8 : truckState.v;
    truckState.p += truckState.dir * tv * dt;
    if (truckState.p > N / 2 + 6) truckState.p = -N / 2 - 6;
    truckState.root.position.set(truckState.p, 0, truckState.lane);
    truckState.beacon.rotation.y += dt * 10;
    truckState.beacon.scale.setScalar(1 + Math.sin(performance.now() * .018) * .2);
  };

  /* 小地圖底圖 */
  const map = document.createElement('canvas'); map.width = map.height = N * 3;
  const mg = map.getContext('2d');
  mg.fillStyle = '#e9e2d4'; mg.fillRect(0, 0, N * 3, N * 3);
  mg.fillStyle = '#8d8794';
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (grid[r][c]) mg.fillRect(c * 3, r * 3, 3, 3);
  for (const s of stalls) { mg.fillStyle = s.color; mg.fillRect(s.front.c * 3 - 2, s.front.r * 3 - 4, 6, 5); }
  mg.fillStyle = '#8b5cf6'; mg.beginPath(); mg.arc(HOME.c * 3 + 1, HOME.r * 3 + 1, 4, 0, 7); mg.fill();
  mg.fillStyle = '#1f5fae'; mg.fillRect(MRT.c * 3 - 4, 0, 11, 5);

  /* 店門口溢出來的暖光 */
  for (const s of stalls) pools.push([s.x, s.z + .9, Math.min(4.8, 2.2 + s.w * .4), s.color, .78]);
  {
    const list = pools.map(([x, z, r, col, a]) => {
      const g = new T.PlaneGeometry(r, r); g.rotateX(-Math.PI / 2); g.translate(x, .028, z);
      const c = new T.Color(col).lerp(new T.Color('#ffd9a0'), .45).multiplyScalar(a), n = g.attributes.position.count, cs = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) cs.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new T.BufferAttribute(cs, 3));
      return g;
    });
    const light = new T.Mesh(mergeGeometries(list), new T.MeshBasicMaterial({ map: glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
    light.renderOrder = 1; scene.add(light);
  }
  /* 提示圈：每個機關一圈，全部一起畫 */
  const hotItems = [...drains, ...acUnits, ...flyers, ...furnaces, ...transformers, ...ambushSpots, ...pits, ...pigeonSpots];
  HOT.mesh = new T.InstancedMesh(new T.RingGeometry(.8, 1, 28), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }), hotItems.length);
  HOT.mesh.frustumCulled = false; HOT.mesh.renderOrder = 2;
  hotItems.forEach((it, i) => {
    const r = it.ring, parent = r.parent;
    r.updateWorldMatrix(true, false);
    it.hot = { i, r: r.geometry.parameters.outerRadius * 1.08, color: r.material.color.clone(), at: new T.Vector3().setFromMatrixPosition(r.matrixWorld), follow: parent === it.blob?.root ? parent : null };
    r.removeFromParent(); r.geometry.dispose(); r.material.dispose();
    hot(it, .3);
  });
  scene.add(HOT.mesh);
  for (const d of drains) bake(d.g, [], false);
  for (const ac of acUnits) bake(ac.unit);
  for (const fn of furnaces) bake(fn.root);
  for (const tf of transformers) bake(tf.root);
  for (const a of ambushSpots) bake(a.beacon.parent, [a.beacon]);
  for (const pr of props) bake(pr.root);
  for (const p of pits) bake(p.g, [p.plate], false);
  return { ground, you, sun, traffic, riders, truck: truckState, map, theme: { key: opts.theme in THEMES ? opts.theme : 'night', name: TH.name } };
}

/* ---------- 人偶 ---------- */
function faceTex(kind) {
  return canvasTex(128, 128, g => {
    g.strokeStyle = g.fillStyle = '#1d1b22'; g.lineWidth = 8; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const x of [44, 84]) {
      g.beginPath();
      if (kind === 'happy') { g.ellipse(x, 56, 9, 13, 0, 0, 7); g.fill(); }
      else if (kind === 'hurt') { const d = x < 64 ? 1 : -1; g.moveTo(x - 9 * d, 44); g.lineTo(x + 9 * d, 56); g.lineTo(x - 9 * d, 68); g.stroke(); }
      else if (kind === 'scared') { g.fillStyle = '#fff'; g.arc(x, 54, 17, 0, 7); g.fill(); g.lineWidth = 5; g.stroke(); g.lineWidth = 8; g.fillStyle = '#1d1b22'; g.beginPath(); g.arc(x, 54, 5, 0, 7); g.fill(); }
      else if (kind === 'dizzy') { g.lineWidth = 5; for (let t = 0; t < 13; t += .25) { const r = t * 1.25, q = x < 64 ? t : -t; g.lineTo(x + Math.cos(q) * r, 56 + Math.sin(q) * r); } g.stroke(); }
      else if (kind === 'wet') {
        g.moveTo(x - 12, 52); g.quadraticCurveTo(x, 62, x + 12, 52); g.stroke();
        g.fillStyle = '#4fb3ff'; g.beginPath(); g.moveTo(x + (x < 64 ? -6 : 6), 64); g.quadraticCurveTo(x + (x < 64 ? -12 : 12), 78, x + (x < 64 ? -6 : 6), 80); g.quadraticCurveTo(x, 78, x + (x < 64 ? -6 : 6), 64); g.fill();
      } else if (kind === 'cry') {
        g.moveTo(x - 12, 58); g.quadraticCurveTo(x, 44, x + 12, 58); g.stroke();
        g.fillStyle = '#4fb3ff'; g.fillRect(x - 5, 60, 10, 50);
      } else { g.ellipse(x, 60, 8, 8, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - 13, x < 64 ? 40 : 48); g.lineTo(x + 13, x < 64 ? 48 : 40); g.stroke(); }
    }
    g.fillStyle = g.strokeStyle = '#1d1b22';
    g.beginPath();
    if (kind === 'happy') { g.arc(64, 76, 15, .1, Math.PI - .1); g.closePath(); g.fill(); }
    else if (kind === 'scared') { g.ellipse(64, 94, 12, 18, 0, 0, 7); g.fill(); }
    else if (kind === 'hurt' || kind === 'dizzy') { g.moveTo(44, 92); g.quadraticCurveTo(54, 80, 64, 90); g.quadraticCurveTo(74, 100, 84, 88); g.stroke(); }
    else if (kind === 'wet') { g.moveTo(52, 96); g.lineTo(76, 96); g.stroke(); }
    else if (kind === 'cry') { g.ellipse(64, 96, 17, 13, 0, 0, 7); g.fill(); }
    else { g.arc(64, 98, 13, Math.PI * 1.2, Math.PI * 1.8); g.stroke(); }
  });
}
let faces, blobGeo;
/* 軟Q胖人：每個關節都是彈簧，所以會晃、會甩 */
export function makeBlob(color = '#f4f2ee') {
  faces ??= Object.fromEntries(['happy', 'sad', 'hurt', 'scared', 'dizzy', 'wet', 'cry'].map(k => [k, faceTex(k)]));
  blobGeo ??= new T.LatheGeometry(new T.SplineCurve([[0, .22], [.19, .25], [.29, .38], [.31, .53], [.27, .7], [.24, .8], [.27, .93], [.275, 1.03], [.23, 1.17], [.13, 1.25], [0, 1.27]].map(p => new T.Vector2(...p))).getPoints(24), 24);
  const skin = new T.MeshPhysicalMaterial({ color, roughness: .5, clearcoat: .35, clearcoatRoughness: .4 });
  const root = new T.Group(), body = new T.Group(); root.add(body);
  mesh(blobGeo, skin, 0, 0, 0, body);
  const faceMat = new T.MeshBasicMaterial({ map: faces.happy, transparent: true, toneMapped: false, depthWrite: false });
  const face = mesh(new T.SphereGeometry(.284, 24, 18, Math.PI * .2, Math.PI * .6, Math.PI * .22, Math.PI * .56), faceMat, 0, 1, 0, body);
  face.rotation.x = -.3;
  face.castShadow = face.receiveShadow = false;
  const limb = (x, y, len, r, tip) => {
    const p = new T.Group(); p.position.set(x, y, 0); body.add(p);
    mesh(cap(r, len), skin, 0, -len / 2, 0, p);
    mesh(ball(tip, 14), skin, 0, -len - .02, 0, p);
    return p;
  };
  const arms = [limb(-.26, .76, .26, .095, .125), limb(.26, .76, .26, .095, .125)];
  const legs = [limb(-.14, .38, .2, .125, .135), limb(.14, .38, .2, .125, .135)];
  legs.forEach(l => { l.children[1].scale.set(1, .75, 1.25); });

  const KEYS = ['x', 'z', 'turn', 'y', 'sq', 'alx', 'alz', 'arx', 'arz', 'llx', 'lrx'];
  const now = Object.fromEntries(KEYS.map(k => [k, 0])), vel = { ...now };
  return {
    root, body, skin, arms,
    face(k) { faceMat.map = faces[k]; },
    /* 往目標姿勢甩過去；k 越小越軟 */
    pose(to, dt, k = 190, damp = 12) {
      for (let left = dt; left > 0; left -= 1 / 60) {
        const h = Math.min(left, 1 / 60);
        for (const key of KEYS) {
          vel[key] += (((to[key] || 0) - now[key]) * (key === 'sq' ? 320 : k) - vel[key] * (key === 'sq' ? 9 : damp)) * h;
          now[key] += vel[key] * h;
        }
      }
      body.rotation.set(now.x, now.turn, now.z);
      body.position.y = Math.max(-.02, now.y);
      const sq = Math.max(-.35, Math.min(.35, now.sq));
      body.scale.set(1 - sq * .6, 1 + sq, 1 - sq * .6);
      arms[0].rotation.set(now.alx, 0, -.35 + now.alz);
      arms[1].rotation.set(now.arx, 0, .35 + now.arz);
      legs[0].rotation.x = now.llx; legs[1].rotation.x = now.lrx;
    },
    /* 被打到：四肢亂甩、身體壓扁彈回 */
    kick(power = 1) {
      for (const key of ['alx', 'alz', 'arx', 'arz', 'llx', 'lrx']) vel[key] += (Math.random() - .5) * 26 * power;
      vel.z += (Math.random() - .5) * 7 * power;
      vel.sq -= 5 * power;
    },
  };
}

/* ---------- 道具 ---------- */
export function makeFood(icon) {
  const t = canvasTex(96, 96, g => { g.font = '72px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(icon, 48, 54); });
  const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true }));
  s.scale.setScalar(.42);
  return s;
}
/* 三瓣外翻彎曲香蕉皮：有拱弧、內白外黃、頂部黑蒂與微翹尾端 */
let bananaPeelGeo, bananaInnerGeo;
export function makeBanana() {
  if (!bananaPeelGeo) {
    const outerCurve = new T.CatmullRomCurve3([
      new T.Vector3(0, .28, 0),
      new T.Vector3(.11, .26, 0),
      new T.Vector3(.25, .11, 0),
      new T.Vector3(.38, .035, 0),
      new T.Vector3(.45, .07, 0),
    ]);
    bananaPeelGeo = new T.TubeGeometry(outerCurve, 14, .062, 8, false);
    bananaPeelGeo.scale(1, .48, 1.45);

    const innerCurve = new T.CatmullRomCurve3([
      new T.Vector3(.02, .25, 0),
      new T.Vector3(.12, .23, 0),
      new T.Vector3(.25, .095, 0),
      new T.Vector3(.37, .04, 0),
    ]);
    bananaInnerGeo = new T.TubeGeometry(innerCurve, 10, .042, 6, false);
    bananaInnerGeo.scale(1, .35, 1.15);
  }
  const g = new T.Group();
  const yellow = mat('#ffd91a', { roughness: .38 });
  const cream = mat('#fff6cc', { roughness: .55 });
  const brown = mat('#593b18', { roughness: .8 });

  for (let i = 0; i < 3; i++) {
    const p = new T.Group();
    p.rotation.y = i * (Math.PI * 2 / 3) + .35;
    mesh(bananaPeelGeo, yellow, 0, 0, 0, p);
    mesh(bananaInnerGeo, cream, 0, .02, 0, p).castShadow = false;
    mesh(ball(.032, 8), brown, .45, .04, 0, p);
    g.add(p);
  }
  /* 頂部深褐小梗，略微歪斜 */
  const stem = mesh(cyl(.026, .042, .14, 8), brown, 0, .31, 0, g);
  stem.rotation.z = .24;
  return g;
}

/* 水溝蓋爆噴水柱 */
export function makeGeyser() {
  const g = new T.Group();
  const water = new T.MeshStandardMaterial({ color: '#6fd8ff', roughness: .2, transparent: true, opacity: .82 });
  const foam = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .35, transparent: true, opacity: .92 });
  const jet = mesh(cyl(.22, .38, 3.2, 12), water, 0, 1.6, 0, g);
  jet.castShadow = false;
  const top = mesh(ball(.52, 12), foam, 0, 3.15, 0, g);
  top.castShadow = false;
  const base = mesh(ball(.46, 10), foam, 0, .18, 0, g);
  base.scale.y = .45; base.castShadow = false;
  return { root: g, jet, top };
}

/* 命中粒子炸裂：小顆圓球四散彈跳 */
export function makeBurst(color = '#ffe055', count = 9) {
  const g = new T.Group();
  const m = lit(color);
  const parts = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * .5;
    const sp = 1.6 + Math.random() * 2.4;
    const p = mesh(ball(.07 + Math.random() * .05, 8), m, 0, .35, 0, g);
    p.castShadow = p.receiveShadow = false;
    parts.push({ m: p, vx: Math.cos(a) * sp, vy: 2.2 + Math.random() * 2.4, vz: Math.sin(a) * sp });
  }
  return { root: g, parts };
}
export function makeDog() {
  const g = new T.Group(), brown = mat('#c88444', { roughness: .5 }), cream = mat('#f6ead6', { roughness: .5 }), dark = mat('#26201f');
  mesh(cap(.22, .26), brown, 0, .35, -.04, g).rotation.x = Math.PI / 2;
  mesh(ball(.24), brown, 0, .6, .25, g);
  mesh(ball(.13), cream, 0, .53, .43, g).scale.y = .8;
  mesh(ball(.055, 12), dark, 0, .57, .55, g);
  for (const x of [-.1, .1]) {
    mesh(ball(.036, 10), dark, x, .68, .45, g);
    mesh(cap(.06, .1), brown, x * 1.7, .82, .2, g).rotation.z = -x * 3.5;
  }
  const legs = [[-.14, .17], [.14, .17], [-.14, -.22], [.14, -.22]].map(([x, z]) => {
    const p = new T.Group(); p.position.set(x, .27, z); g.add(p);
    mesh(cap(.085, .1), cream, 0, -.14, 0, p);
    return p;
  });
  mesh(cap(.07, .14), brown, 0, .56, -.36, g).rotation.x = -.6;
  return { root: g, legs };
}
export function makeSpot() {
  const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: glowTex, color: '#fff1cc', transparent: true, opacity: .5, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 3;
  return m;
}
export function makeCloud() {
  const g = new T.Group(), m = mat('#565a7d', { roughness: 1 });
  for (const [x, y, z, r] of [[0, 0, 0, .3], [-.28, -.05, .03, .21], [.3, -.04, -.02, .23], [.06, .15, 0, .2]]) mesh(ball(r, 12), m, x, y, z, g).castShadow = false;
  const n = 26, pos = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const x = Math.random() * .8 - .4, y = -Math.random() * 1.4 - .1, z = Math.random() * .5 - .25;
    pos.set([x, y, z, x, y - .16, z], i * 6);
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  const rain = new T.LineSegments(geo, new T.LineBasicMaterial({ color: '#aee3ff' })); g.add(rain);
  return { root: g, rain };
}
export function makeBolt() {
  const pts = [[0, 1.7, 0], [-.18, 1.25, 0], [.05, 1.2, 0], [-.2, .7, 0], [.02, .68, 0], [-.05, .2, 0]].map(p => new T.Vector3(...p));
  const g = new T.Group(), m = new T.MeshBasicMaterial({ color: '#fff7a8', toneMapped: false });
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], d = pts[i].clone().sub(a);
    const seg = new T.Mesh(cyl(.035, .035, d.length(), 5), m);
    seg.position.copy(a).addScaledVector(d, .5);
    seg.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
    g.add(seg);
  }
  const s = glow('#fff0a0', 2.2); s.position.y = .9; g.add(s);
  return g;
}
export function makeClosed() {
  const g = new T.Group();
  const board = mesh(new T.PlaneGeometry(1.5, .62), new T.MeshBasicMaterial({ map: textTex('今日公休', '#c9184a', '#fff', 320, 132), transparent: true, toneMapped: false, depthTest: false }), 0, .82, .42, g);
  board.rotation.x = -.6; board.rotation.z = .08; board.renderOrder = 5; board.castShadow = false;
  return g;
}
export function makeGhost() {
  const g = new T.Group(), black = mat('#1d1a22', { roughness: .5 }), red = mat('#d92d45', { roughness: .5, side: T.DoubleSide });
  const b = makeBlob('#d92d45'); b.face('scared'); g.add(b.root);
  const hair = mesh(ball(.295), black, 0, 1.08, -.09, g); hair.scale.set(1.05, 1, .95);
  for (const x of [-.25, .25]) mesh(cap(.085, .5), black, x, .82, -.02, g);
  mesh(cap(.025, .95), black, .46, 1.2, .02, g);
  mesh(new T.SphereGeometry(.4, 16, 8, 0, Math.PI * 2, 0, Math.PI * .34), red, .56, 1.43, .02, g).rotation.z = -.3;
  return g;
}
export function makeSticker() {
  const m = new T.Mesh(new T.PlaneGeometry(.17, .3), new T.MeshBasicMaterial({
    map: canvasTex(68, 120, g => {
      g.fillStyle = '#ffd23f'; g.fillRect(0, 0, 68, 120);
      g.fillStyle = g.strokeStyle = '#c1121f'; g.lineWidth = 7; g.lineCap = 'round';
      g.beginPath(); g.arc(34, 30, 15, 0, 7); g.stroke();
      g.beginPath(); g.moveTo(34, 45); g.lineTo(34, 82); g.moveTo(10, 60); g.lineTo(58, 60); g.moveTo(34, 82); g.lineTo(16, 108); g.moveTo(34, 82); g.lineTo(52, 108); g.stroke();
    }), side: T.DoubleSide, toneMapped: false,
  }));
  m.position.set(0, .66, -.31);
  m.scale.setScalar(1.35);
  return m;
}

/* 台灣環保局黃色壓縮垃圾車 */
export function makeGarbageTruck() {
  const g = new T.Group();
  const yellow = mat('#f5c400', { roughness: .35 });
  const dark = mat('#22262b');
  const glass = mat('#7cc4e8', { roughness: .15 });
  const metal = mat('#cfd5dc', { roughness: .35 });
  /* 六顆輪胎 */
  for (const x of [-.42, .42]) for (const z of [.68, -.35, -.78]) {
    mesh(cyl(.19, .19, .14, 12), dark, x, .19, z, g).rotation.z = Math.PI / 2;
    mesh(cyl(.095, .095, .145, 10), metal, x, .19, z, g).rotation.z = Math.PI / 2;
  }
  /* 車頭駕駛室 */
  mesh(soft(.86, .76, .74, .06), yellow, 0, .62, .62, g);
  mesh(box(.76, .34, .04), glass, 0, .74, .98, g);
  for (const x of [-.28, .28]) mesh(box(.16, .1, .04), lit('#fff5c2'), x, .42, .99, g);
  mesh(box(.88, .12, .12), metal, 0, .28, .98, g);
  /* 車頂警示閃燈 */
  const beacon = mesh(cyl(.08, .1, .16, 10), lit('#ff7b00'), 0, 1.08, .72, g);
  /* 後方壓縮車斗＋斜切投入口＋側邊反光條 */
  mesh(soft(.92, .92, 1.32, .05), yellow, 0, .72, -.44, g);
  const hopper = mesh(soft(.88, .66, .42, .05), yellow, 0, .58, -1.16, g);
  hopper.rotation.x = .28;
  mesh(box(.66, .36, .08), dark, 0, .48, -1.36, g);
  mesh(box(.86, .08, .16), metal, 0, .22, -1.42, g);
  for (const x of [-.47, .47]) {
    mesh(box(.02, .12, 1.1), lit('#ffffff'), x, .52, -.44, g);
    mesh(box(.025, .06, 1.1), lit('#e53e3e'), x, .52, -.44, g);
  }
  return { root: g, beacon };
}

/* 巷口臨時衝出的三寶／外送機車 */
export function makeAmbushScooter(style = 'delivery') {
  const g = new T.Group();
  const s = scooter(style === 'delivery' ? '#22c55e' : '#f0b429', '#e6af2e', style);
  g.add(...mergeColored(s));
  return g;
}

/* 被雷劈或觸電後的蓬鬆焦黑爆炸頭 */
export function makeAfro() {
  const g = new T.Group(), dark = mat('#1d1b20', { roughness: .95 });
  for (const [x, y, z, r] of [
    [0, 1.24, -.02, .27], [-.2, 1.18, .02, .19], [.2, 1.18, .02, .19],
    [0, 1.32, -.14, .21], [-.15, 1.28, -.12, .17], [.15, 1.28, -.12, .17],
  ]) mesh(ball(r, 10), dark, x, y, z, g);
  return g;
}

/* 低頭族手中的亮螢幕手機 */
export function makePhone() {
  const g = new T.Group();
  mesh(box(.12, .2, .025), mat('#1f2329'), 0, 0, 0, g);
  mesh(box(.1, .17, .028), lit('#9be7ff'), 0, 0, .003, g);
  return g;
}

/* 冷氣室外機滴下的大水珠 */
export function makeWaterDrop() {
  const g = new T.Group();
  const m = new T.MeshStandardMaterial({ color: '#7de3ff', roughness: .1, transparent: true, opacity: .9 });
  mesh(ball(.11, 10), m, 0, 0, 0, g).scale.set(.85, 1.35, .85);
  return g;
}

/* 機車排氣管黑煙／焦黑冒煙粒子 */
export function makeSmoke(color = '#4a4e57', count = 6) {
  const g = new T.Group();
  const m = new T.MeshBasicMaterial({ color, transparent: true, opacity: .72, depthWrite: false });
  const parts = [];
  for (let i = 0; i < count; i++) {
    const p = mesh(ball(.1 + Math.random() * .08, 8), m, (Math.random() - .5) * .3, .2 + Math.random() * .2, (Math.random() - .5) * .3, g);
    p.castShadow = p.receiveShadow = false;
    parts.push({ m: p, vx: (Math.random() - .5) * .7, vy: .9 + Math.random() * .8, vz: (Math.random() - .5) * .7 });
  }
  return { root: g, parts };
}

/* 鞭炮滿天紅紙屑 */
export function makeConfetti(count = 20) {
  const g = new T.Group();
  const cols = ['#ff2e2e', '#ff6b35', '#ffd23f', '#fff3b0'];
  const parts = [];
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, sp = 1.4 + Math.random() * 3.4;
    const p = mesh(box(.12, .02, .18), lit(cols[i % cols.length]), 0, .4, 0, g);
    p.castShadow = p.receiveShadow = false;
    parts.push({ m: p, vx: Math.cos(a) * sp, vy: 3.2 + Math.random() * 2.8, vz: Math.sin(a) * sp, rx: rndRot(), rz: rndRot() });
  }
  return { root: g, parts };
}
function rndRot() { return (Math.random() - .5) * 14; }

/* 長按拋物線瞄準虛線＋彈性落點圓環 */
export function makeAimArc() {
  const g = new T.Group();
  const ring = new T.Mesh(
    new T.RingGeometry(.42, .56, 24),
    new T.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: .92, depthWrite: false, depthTest: false })
  );
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 8; g.add(ring);
  const beads = [];
  const bm = lit('#fff3b0');
  for (let i = 0; i < 12; i++) {
    const b = new T.Mesh(ball(.065, 8), bm);
    b.renderOrder = 8;
    g.add(b);
    beads.push(b);
  }
  g.visible = false;
  return { root: g, ring, beads };
}

/* 開局免教學地面跳動引導環 */
export function makeGuideRing() {
  const g = new T.Group();
  const outer = new T.Mesh(
    new T.RingGeometry(.52, .68, 28),
    new T.MeshBasicMaterial({ color: '#ffe033', transparent: true, opacity: .9, depthWrite: false, depthTest: false })
  );
  outer.rotation.x = -Math.PI / 2; outer.position.y = .04; outer.renderOrder = 8;
  const label = new T.Sprite(new T.SpriteMaterial({
    map: textTex('點這裡丟！', '#f0603f', '#fff', 220, 76), transparent: true, depthTest: false,
  }));
  label.scale.set(1.5, .52, 1); label.position.y = 1.05; label.renderOrder = 9;
  g.add(outer, label);
  return { root: g, outer, label };
}

/* 鴿子：身體與翅膀各一批，翅膀用上下翻轉做拍動 */
export function makePigeons(n) {
  const col = (geo, c) => {
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    const g2 = geo.index ? geo.toNonIndexed() : geo, k = new T.Color(c), m = g2.attributes.position.count, a = new Float32Array(m * 3);
    for (let i = 0; i < m; i++) a.set([k.r, k.g, k.b], i * 3);
    g2.setAttribute('color', new T.BufferAttribute(a, 3));
    return g2;
  };
  const body = ball(.13, 10); body.scale(1, .82, 1.45);
  const neck = ball(.085, 8); neck.translate(0, .07, .12);
  const head = ball(.07, 8); head.translate(0, .14, .17);
  const beak = new T.ConeGeometry(.024, .07, 6); beak.rotateX(Math.PI / 2); beak.translate(0, .13, .25);
  const tail = box(.13, .025, .14); tail.translate(0, .01, -.22);
  const bodyGeo = mergeGeometries([col(body, '#b4bccb'), col(neck, '#5f9a82'), col(head, '#c2c9d6'), col(beak, '#d9993a'), col(tail, '#565d6b')]);
  const L = box(.28, .018, .17); L.translate(-.14, 0, 0); L.rotateZ(-.45);
  const R = box(.28, .018, .17); R.translate(.14, 0, 0); R.rotateZ(.45);
  const wingGeo = mergeGeometries([col(L, '#9aa3b4'), col(R, '#9aa3b4')]); wingGeo.translate(0, .07, 0);
  const mk = geo => { const m = new T.InstancedMesh(geo, matteAll, n); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; return m; };
  const bodyM = mk(bodyGeo), wingM = mk(wingGeo);
  const M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler();
  function set(i, x, y, z, yaw, flap, sc = 1, pitch = 0) {
    P.set(x, y, z); Q.setFromEuler(E.set(pitch, yaw, 0, 'YXZ')); S.setScalar(sc);
    bodyM.setMatrixAt(i, M.compose(P, Q, S));
    S.set(sc, sc * (.15 + .85 * Math.abs(flap)), sc);
    wingM.setMatrixAt(i, M.compose(P, Q, S));
  }
  function done() { bodyM.instanceMatrix.needsUpdate = true; wingM.instanceMatrix.needsUpdate = true; }
  return { body: bodyM, wing: wingM, set, done };
}
/* 鐵捲門：從上往下拉 */
const shutterTex = canvasTex(256, 128, g => {
  g.fillStyle = '#b9bdc3'; g.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 8) { g.fillStyle = '#8f949b'; g.fillRect(0, y + 5, 256, 2); g.fillStyle = '#d6d9dd'; g.fillRect(0, y, 256, 1); }
  g.fillStyle = '#c9184a'; g.font = `900 46px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('今日公休', 128, 68);
});
export function makeShutter(w) {
  const t = shutterTex.clone(); t.needsUpdate = true; t.wrapS = T.RepeatWrapping; t.repeat.x = Math.max(1, Math.round(w / 1.8));
  const geo = new T.BoxGeometry(w, 1.2, .05); geo.translate(0, -.6, 0);
  const door = new T.Mesh(geo, new T.MeshStandardMaterial({ map: t, roughness: .5, metalness: .3 }));
  door.position.y = 1.32; door.scale.y = .02; door.castShadow = false;
  const g = new T.Group(); g.add(door);
  return { root: g, door };
}
/* 整片毛毛雨：一次畫完，往下捲動 */
export function makeRainField() {
  const n = 220, p = new Float32Array(n * 12);
  for (let i = 0; i < n; i++) {
    const x = Math.random() * 30 - 15, y = Math.random() * 8, z = Math.random() * 30 - 15;
    p.set([x, y, z, x - .05, y - .45, z, x, y + 8, z, x - .05, y + 7.55, z], i * 12);
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(p, 3));
  const m = new T.LineSegments(geo, new T.LineBasicMaterial({ color: '#a9d2ff', transparent: true, opacity: .4, depthWrite: false }));
  m.frustumCulled = false; m.visible = false;
  return m;
}

/* 遶境神轎：兩個人扛著走 */
export function makePalanquin() {
  const g = new T.Group();
  const red = mat('#b3241c', { roughness: .45 }), gold = mat('#e0a92a', { roughness: .3, metalness: .3 });
  mesh(box(.9, .75, .9), red, 0, 1.45, 0, g);
  mesh(box(.98, .08, .98), gold, 0, 1.08, 0, g);
  mesh(box(.5, .45, .05), lit('#ffcf66'), 0, 1.5, .46, g);
  const roof = mesh(new T.ConeGeometry(.78, .5, 4), mat('#d9772b', { roughness: .45 }), 0, 2.08, 0, g); roof.rotation.y = Math.PI / 4;
  mesh(ball(.12, 10), gold, 0, 2.38, 0, g);
  for (const s of [-1, 1]) {
    mesh(box(.06, .06, 2.6), mat('#6b3d1e'), s * .38, 1.12, 0, g);
    const b = makeBlob(s < 0 ? '#ffd4b0' : '#ffe0c2'); b.root.position.set(0, 0, s * 1.05); b.root.scale.setScalar(.95); g.add(b.root);
    b.pose({ alx: -2.6, arx: -2.6 }, 1);
    mesh(cyl(.3, .3, .05, 12), mat('#d9a520'), 0, 1.17, s * 1.05, g);
  }
  bake(g);
  g.visible = false;
  return g;
}
