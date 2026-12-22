/* 朋友在街區亂跑，玩家從天上丟詛咒：崩潰先滿＝他倒地認錯；爽度先滿、時間到或最後被他走進捷運站＝他回家 */
import * as T from './lib/three.fn.js';
import * as W from './world.js?v=32';
import * as snd from './audio.js?v=26';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

/* hurt＝衰事加多少崩潰；cheer＝衰事讓爽度掉多少 */
const TUNE = { hurt: .23, cheer: .08 };
const ROUND = 120, GRUDGE_MAX = 10, GRUDGE_RATE = .85, JOY_PER_SHOP = 11, JOY_RATE = .4;
/* 朋友的性格與長相：每局隨機抽一個。look＝體型、膚色、配件 */
const MODES = {
  std: { name: '嘴硬仔', speedMul: 1, phoneProb: 0, sprintProb: .2, scoreMul: 1, weak: ['被野狗咬屁股', '被鴿子嚇到'], tag: '怕狗也怕鴿子，放狗、驚動鴿子特別痛', look: { shirt: '#4a90e2', acc: ['cap'] } },
  phone: { name: '滑手機仔', speedMul: .86, phoneProb: .42, sprintProb: .08, scoreMul: 1.1, weak: ['踩香蕉皮', '掉進施工坑', '媽媽奪命連環call'], tag: '走路不看路，香蕉皮和施工坑都躲不掉', look: { shirt: '#9aa7b8', acc: ['glasses'], skin: '#e8f1ff' } },
  fast: { name: '跑酷仔', speedMul: 1.24, phoneProb: 0, sprintProb: .38, scoreMul: 1.3, weak: ['被機車撞飛', '連環撞垃圾桶', '吃排氣管黑煙', '拖鞋斷掉'], tag: '衝太快煞不住，機車和垃圾桶撞得特別慘', look: { shirt: '#ff7a45', acc: ['band'], skin: '#ffe9d6', scale: .95 } },
  foodie: { name: '貪吃鬼', speedMul: .94, phoneProb: .06, sprintProb: .1, stallProb: .62, scoreMul: 1.05, weak: ['吃閉門羹', '垃圾車燻臭'], tag: '一心只想吃，吃閉門羹和臭味特別崩潰', look: { shirt: '#ffd166', acc: ['scarf'], skin: '#fff0c9', scale: 1.1, wide: 1.18 } },
  beauty: { name: '愛漂亮', speedMul: .96, phoneProb: .2, sprintProb: .1, scoreMul: 1.1, weak: ['烏雲淋濕', '水溝噴水', '冷氣滴水', '被電成爆炸頭', '鳥屎正中頭頂'], tag: '最怕髮型和衣服毀了，淋濕、被電特別痛', look: { shirt: '#ff8fb8', acc: ['bow'], skin: '#ffe3ee' } },
  sleepy: { name: '瞌睡蟲', speedMul: .74, phoneProb: .05, sprintProb: .04, scoreMul: .95, weak: ['被機車撞飛', '被神轎撞到', '鞭炮驚魂'], tag: '半夢半醒，突然的巨響和撞擊最嚇人', look: { shirt: '#a3b6ff', acc: ['beanie'], skin: '#e6e0ff', scale: .98 } },
  coward: { name: '膽小鬼', speedMul: 1.08, phoneProb: 0, sprintProb: .34, scoreMul: 1.15, weak: ['被野狗咬屁股', '鞭炮驚魂', '鴿子大軍', '被鴿子嚇到'], tag: '什麼都怕，狗、鞭炮、鴿子都是弱點', look: { shirt: '#7ed6a5', acc: ['pack'], skin: '#e3f6ea', scale: .92 } },
  gossip: { name: '話癆仔', speedMul: .92, phoneProb: .16, sprintProb: .12, scoreMul: 1.05, weak: ['被推銷員纏住', '吃閉門羹'], tag: '路上誰都聊，被推銷員纏住最慘', look: { shirt: '#f4a261', acc: ['glasses', 'pack'], skin: '#fff4dc' } },
  grandpa: { name: '慢活仔', speedMul: .68, phoneProb: 0, sprintProb: .02, scoreMul: .9, weak: ['踩香蕉皮', '被神轎撞到', '冷氣滴水'], tag: '慢慢走，香蕉皮和突然的撞擊躲不掉', look: { shirt: '#8d6e63', acc: ['hat'], skin: '#f1ece2', scale: 1.04 } },
  gym: { name: '健身仔', speedMul: 1.14, phoneProb: 0, sprintProb: .3, scoreMul: 1.2, weak: ['冷氣滴水', '烏雲淋濕', '垃圾車燻臭'], tag: '不怕撞，就怕冰水、淋濕和臭味', look: { shirt: '#e63946', acc: ['band', 'scarf'], skin: '#ffe1cc', scale: 1.06, wide: 1.12, muscle: true } },
  star: { name: '網紅仔', speedMul: .9, phoneProb: .34, sprintProb: .08, scoreMul: 1.15, weak: ['被電成爆炸頭', '垃圾車燻臭', '踩香蕉皮'], tag: '滿腦子拍照，形象崩壞最痛', look: { shirt: '#b388ff', acc: ['glasses', 'tuft'], skin: '#fde8ff' } },
  kid: { name: '國中仔', speedMul: 1.18, phoneProb: .1, sprintProb: .42, scoreMul: 1.2, weak: ['連環撞垃圾桶', '吃排氣管黑煙', '被推銷員纏住', '媽媽奪命連環call'], tag: '跑跳亂衝，撞垃圾桶和被纏住最糗', look: { shirt: '#4cc9f0', acc: ['cap', 'pack'], skin: '#e1f3ff', scale: .82 } },
  delivery: { name: '外送仔', speedMul: 1.16, phoneProb: .12, sprintProb: .3, scoreMul: 1.2, weak: ['被機車撞飛', '吃排氣管黑煙', '烏雲淋濕', '拖鞋斷掉'], tag: '趕單亂衝，機車、黑煙、下雨最怕', look: { shirt: '#2fb36a', acc: ['helmet', 'box'], skin: '#fff3e0' } },
  office: { name: '社畜仔', speedMul: .9, phoneProb: .3, sprintProb: .06, scoreMul: 1.05, weak: ['被推銷員纏住', '吃閉門羹', '冷氣滴水', '媽媽奪命連環call'], tag: '下班累到不行，被纏住、撲空最崩潰', look: { shirt: '#dfe8f5', acc: ['tie', 'glasses'], skin: '#eef0f3' } },
  rock: { name: '搖滾仔', speedMul: 1.05, phoneProb: 0, sprintProb: .26, scoreMul: 1.15, weak: ['被電成爆炸頭', '水溝噴水', '被神轎撞到', '鳥屎正中頭頂'], tag: '最寶貝髮型，電到、噴到、撞到都崩潰', look: { shirt: '#2b2f36', acc: ['mohawk'], skin: '#f3e9ff' } },
  longhair: { name: '長髮仔', speedMul: .95, phoneProb: .14, sprintProb: .12, scoreMul: 1.05, weak: ['被電成爆炸頭', '烏雲淋濕', '冷氣滴水', '鳥屎正中頭頂'], tag: '一頭長髮，最怕淋濕和被電', look: { shirt: '#f7b2c4', acc: ['longhair'], skin: '#fff0f0', scale: .97 } },
  beard: { name: '大鬍子', speedMul: .88, phoneProb: 0, sprintProb: .1, scoreMul: 1.05, weak: ['垃圾車燻臭', '吃排氣管黑煙', '鴿子大軍'], tag: '鼻子超靈，臭味和黑煙最受不了', look: { shirt: '#7c5c3b', acc: ['mustache', 'beanie'], skin: '#ffe7cf', scale: 1.1, wide: 1.15 } },
  princess: { name: '公主病', speedMul: .84, phoneProb: .25, sprintProb: .06, scoreMul: 1.1, weak: ['踩香蕉皮', '掉進施工坑', '吃閉門羹'], tag: '不能弄髒、不能等，跌倒和撲空最痛', look: { shirt: '#c58cff', acc: ['crown'], skin: '#fff4fb', scale: .9 } },
};
const MODE_KEYS = Object.keys(MODES);
/* 各角色專屬：中弱點時說的話（hurt），崩潰三階段傳來的訊息（msg） */
const MODE_SAY = {
  std: { hurt: ['才、才不痛！', '這隻是不是你養的？', '我沒在怕的好嗎！'], msg: ['我才沒有覺得衰', '好啦有一點衰…', '我承認我怕了啦😭'] },
  phone: { hurt: ['我的手機！！', '剛剛在回訊息啦', '誰把坑挖在這？'], msg: ['等等我在看限動', '手機摔到螢幕裂了…', '手機收起來了，我現在過去'] },
  fast: { hurt: ['煞不住啦——', '剛剛那是什麼速度！', '鞋底冒煙了'], msg: ['我跑很快馬上到', '跑太快撞了好幾次…', '腿軟了…用走的過去😭'] },
  foodie: { hurt: ['我的宵夜！！', '沒吃到東西我會死', '這味道讓我吃不下了'], msg: ['等我吃完這攤', '今天每攤都沒開…', '我請你吃！我現在就去！'] },
  beauty: { hurt: ['我的頭髮！！', '妝花掉了啦', '這件衣服很貴欸！'], msg: ['我補個妝就出門', '頭髮全毀了…', '素顏也去！等我😭'] },
  sleepy: { hurt: ['嚇、嚇醒了…', '我剛剛睡著了嗎', '誰在叫…'], msg: ['我再睡五分鐘', '被嚇醒好幾次了…', '我醒了！我真的醒了！'] },
  coward: { hurt: ['媽呀——', '不要過來不要過來', '我要回家…'], msg: ['外面好可怕…', '是不是有人跟蹤我', '救我！我去找你！'] },
  gossip: { hurt: ['欸我跟你說喔——', '讓我講完啦', '怎麼都沒人聽我說'], msg: ['路上遇到同學聊一下', '被推銷員纏住超久…', '我不聊了，直接過去！'] },
  grandpa: { hurt: ['哎唷我的老腰', '年輕人慢一點嘛', '這路怎麼這麼難走'], msg: ['我慢慢走過去', '今天路上不太平靜…', '好啦我叫計程車！'] },
  gym: { hurt: ['肌肉縮水了！', '冰到核心了', '這味道影響我增肌'], msg: ['練完腿再過去', '今天訓練全毀了…', '我不練了，現在就到！'] },
  star: { hurt: ['不要拍！不要拍！', '我的形象…', '這段不能上傳'], msg: ['等我拍完這支', '今天素材全是糗照…', '我關直播了，馬上到😭'] },
  kid: { hurt: ['哇靠！', '好糗被看到了', '我要跟我媽講'], msg: ['等我打完這場', '今天超衰欸', '我錯了我馬上到！'] },
  delivery: { hurt: ['我的單！！', '餐灑了啦', '要被打一星了'], msg: ['送完這單就到', '今天單全部灑了…', '我關接單了，騎過去！'] },
  office: { hurt: ['我只是想下班…', '比加班還累', '這比老闆還煩'], msg: ['剛下班，等我一下', '今天比上班還累…', '請假也要過去！'] },
  rock: { hurt: ['我的髮型！！', '這一點都不搖滾', '電到靈感都沒了'], msg: ['我整理一下髮型', '髮型全倒了…', '不管髮型了我現在去！'] },
  longhair: { hurt: ['頭髮打結了啦', '我的護髮…', '濕掉要吹一小時欸'], msg: ['吹個頭髮就到', '頭髮全毀了…', '綁馬尾直接出門！'] },
  beard: { hurt: ['鬍子沾到了！', '這味道太衝了', '我的鼻子…'], msg: ['修個鬍子就到', '鬍子沾了一堆怪東西…', '我現在就出發！'] },
  princess: { hurt: ['人家不要啦！', '這雙鞋很貴欸', '誰來扶我一下'], msg: ['等我選好衣服', '全世界都在跟我作對…', '好啦好啦我去就是了😭'] },
};
let modeKey = 'std', lastMode = '';
let pickKey = 'rand';
try { const v = localStorage.getItem('fnPick'); if (v === 'rand' || (v in MODES)) pickKey = v; } catch {}
/* 每件衰事記一筆：他欠你一份宵夜，連鎖越長越貴 */
const TREATS = [
  [['🧋珍奶', 65], ['🥚雞蛋糕', 50], ['🍠地瓜球', 40]],
  [['🍗雞排', 90], ['🦪蚵仔煎', 80], ['🌭大腸包小腸', 75]],
  [['🍢鹹酥雞', 150], ['🍜牛肉麵', 180], ['🥘臭豆腐', 120]],
  [['🍲麻辣鍋', 399], ['🦐海產熱炒', 680]],
  [['🥩燒肉吃到飽', 799], ['🦀帝王蟹', 1680]],
];
const CHAIN_WORD = ['', '', '讚啦！', '報應！', '天譴！', '眾神都看不下去！'];
/* 崩潰到某個程度，他手機會傳訊息給你 */
const BREAK_MSG = [
  null,
  ['欸今天怎麼那麼衰…', '剛剛是不是有人在看我？', '今天出門沒看黃曆…'],
  ['是不是有人在詛咒我😰', '我要不要先去找你…', '這條街是不是有問題'],
  ['好啦我錯了…你在哪😭', '我現在就過去！別再來了！', '我請客！我請客好不好！'],
];
const CARDS = [
  { id: 'banana', icon: '🍌', name: '香蕉皮', cost: 2, tip: '丟在黃點路線上，讓他滑倒' },
  { id: 'dog', icon: '🐕', name: '野狗', cost: 3, tip: '放在他後面，把他趕進陷阱' },
  { id: 'cloud', icon: '⛈️', name: '烏雲', cost: 3, now: true, tip: '只淋他一人；淋濕後再按一次＝雷劈' },
  { id: 'pigeon', icon: '🕊️', name: '鴿子大軍', cost: 0, now: true, charge: true, tip: '連鎖會集氣，集滿放鴿子大軍' },
  { id: 'mom', icon: '📞', name: '媽媽來電', cost: 2, now: true, tip: '他會停下來接電話 3 秒，趁機丟別的打連鎖' },
  { id: 'slipper', icon: '🩴', name: '拖鞋斷掉', cost: 2, now: true, tip: '拖鞋斷了，他單腳跳 5 秒、變超慢' },
  { id: 'poop', icon: '💩', name: '鳥屎空襲', cost: 1, now: true, tip: '便宜的小詛咒，鳥屎正中他頭頂' },
];
/* 每局發牌：前三格隨機（至少有香蕉皮或野狗），第四格固定鴿子大軍；教學局與「只准丟香蕉皮」用原本四張 */
let hand = CARDS.slice(0, 4);
function dealHand(classic) {
  const ids = ['banana', 'dog', 'cloud', 'pigeon'];
  if (!classic) {
    const pool = ['banana', 'dog', 'cloud', 'mom', 'slipper', 'poop'].sort(() => Math.random() - .5).slice(0, 3);
    if (!pool.includes('banana') && !pool.includes('dog')) pool[0] = pick(['banana', 'dog']);
    ids.splice(0, 3, ...CARDS.map(c => c.id).filter(id => pool.includes(id)));
  }
  hand = ids.map(id => CARDS.find(c => c.id === id));
  hand.forEach((c, i) => {
    const el = cardEls[CARDS.indexOf(c)];
    el.setAttribute('aria-label', `${c.name}，${c.charge ? '連鎖集滿才能用' : `花 ${c.cost} 怨氣`}。${c.tip}（快捷鍵 ${i + 1}）`);
    $('cards').append(el);
  });
  cardEls.forEach((el, i) => { el.style.display = hand.includes(CARDS[i]) ? '' : 'none'; });
  selected = hand.some(c => c.id === 'banana') ? 'banana' : 'dog';
}
/* 介面線條圖示 */
const UI = {
  pause: '<svg class="ic fill" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.4"/><rect x="13.5" y="5" width="4" height="14" rx="1.4"/></svg>',
  play: '<svg class="ic fill" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.6v12.8c0 .8.9 1.3 1.6.8l9.4-6.4a1 1 0 0 0 0-1.6L9.6 4.8C8.9 4.3 8 4.8 8 5.6z"/></svg>',
  sound: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  mute: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>',
  receipt: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21z"/><path d="M9 8h6M9 11.5h6M9 15h3.5"/></svg>',
  trophy: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5v1.5A3 3 0 0 0 8 10.4M16 6h3v1.5a3 3 0 0 1-3 2.9M12 13v4M8.5 20h7M9.5 17h5"/></svg>',
  book: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5C10 5 7.5 4.5 4 4.8v13.6c3.5-.3 6 .2 8 1.6 2-1.4 4.5-1.9 8-1.6V4.8c-3.5-.3-6 .2-8 1.7z"/><path d="M12 6.5V20"/></svg>',
};
/* 牌面圖示：自己畫的向量圖 */
const LINE = 'stroke="#2a1d10" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"';
const ICON = {
  mom: `<svg viewBox="0 0 48 48" aria-hidden="true"><ellipse cx="24" cy="44" rx="13" ry="2.4" fill="#0005"/><g ${LINE}>
    <path d="M13 8c-3 1-5 4-4 8 2 9 9 19 18 23 4 2 7 1 9-2l2-3-7-6-4 3c-4-2-8-7-9-11l3-4-6-7z" fill="#ff8fb8"/></g>
    <path d="M30 9q5 1 6 6M31 3q10 2 11 12" stroke="#ffd23f" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg>`,
  slipper: `<svg viewBox="0 0 48 48" aria-hidden="true"><ellipse cx="24" cy="45" rx="12" ry="2.2" fill="#0005"/><g ${LINE}>
    <path d="M24 4c-8 0-12 7-12 16 0 8 3 12 4 17 1 4 4 6 8 6s7-2 8-6c1-5 4-9 4-17 0-9-4-16-12-16z" fill="#4cc9f0"/>
    <path d="M24 13 13.5 28" fill="none" stroke="#e63946" stroke-width="3.4"/>
    <path d="M24 13l5 7" fill="none" stroke="#e63946" stroke-width="3.4"/>
    <path d="M34.5 28l3 5" fill="none" stroke="#e63946" stroke-width="3.4"/></g>
    <circle cx="24" cy="13" r="2.2" fill="#2a1d10"/>
    <path d="M31 21l2 2-2 2 2 2" stroke="#ffd23f" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`,
  poop: `<svg viewBox="0 0 48 48" aria-hidden="true"><ellipse cx="24" cy="44" rx="14" ry="2.4" fill="#0005"/><g ${LINE}>
    <path d="M24 5c5 8 11 13 11 21a11 11 0 0 1-22 0c0-8 6-13 11-21z" fill="#f4f1ea"/>
    <path d="M19 26c0 3 2 5 4 6" fill="none" stroke="#b9b39d" stroke-width="2.2"/></g>
    <path d="M8 40l-3 2M40 40l3 2M14 43l-1 2.5M34 43l1 2.5" stroke="#f4f1ea" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  banana: `<svg viewBox="0 0 48 48" aria-hidden="true"><ellipse cx="24" cy="44" rx="15" ry="2.6" fill="#0005"/><g ${LINE}>
    <path d="M22 17C13 19 7 27 5 37c3 2.5 7 1 9-3 2-5 5-9 8-11z" fill="#f5c518"/>
    <path d="M26 17c9 2 15 10 17 20-3 2.5-7 1-9-3-2-5-5-9-8-11z" fill="#f5c518"/>
    <path d="M19.5 18c-1 10 0 19 4.5 24 4.5-5 5.5-14 4.5-24z" fill="#ffdf4a"/>
    <path d="M21 9.5h6l-.6 8.5h-4.8z" fill="#8a5a2b"/></g>
    <path d="M22.5 22c-.4 6 .3 11 1.5 15 1.2-4 1.9-9 1.5-15z" fill="#fff6cf"/>
    <path d="M9 34c2-5 5-9 9-12" stroke="#fff6cf" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`,
  dog: `<svg viewBox="0 0 48 48" aria-hidden="true"><g ${LINE}>
    <path d="M11 19 13.5 4l9 9z" fill="#b8722f"/><path d="M37 19 34.5 4l-9 9z" fill="#b8722f"/>
    <ellipse cx="24" cy="25" rx="15" ry="13.5" fill="#d9954e"/>
    <ellipse cx="24" cy="32.5" rx="9" ry="7" fill="#f6ead6"/>
    <path d="M18.5 35.5q5.5 6 11 0z" fill="#c0392b"/>
    <path d="M13 16.5l7.5 3.5M35 16.5l-7.5 3.5" fill="none"/></g>
    <path d="M20 35.6l1.4 2.2 1.4-2.2zM25.2 35.6l1.4 2.2 1.4-2.2z" fill="#fff"/>
    <ellipse cx="24" cy="28.2" rx="3.4" ry="2.4" fill="#2a1d10"/>
    <circle cx="18" cy="23" r="2.4" fill="#2a1d10"/><circle cx="30" cy="23" r="2.4" fill="#2a1d10"/>
    <circle cx="18.7" cy="22.3" r=".8" fill="#fff"/><circle cx="30.7" cy="22.3" r=".8" fill="#fff"/>
    <path d="M14 13q3-3 6-1" stroke="#f1b97a" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>`,
  cloud: `<svg viewBox="0 0 48 48" aria-hidden="true"><g ${LINE}>
    <path d="M12 29c-7 0-8-10-.5-11 1-7.5 10.5-10 14.5-4.5 3.5-5.5 13.5-3.5 12.5 4 7 .5 7 11.5-.5 11.5z" fill="#5b6382"/>
    <path d="M25 26l-6.5 10.5h5.5L21 46l11-14h-5.5l3-6z" fill="#ffd23f"/></g>
    <path d="M13 21c1-4 5-6 9-4" stroke="#8a93b5" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    <path d="M12 33l-1.5 4M16 33l-1.5 4M35 33l-1.5 4M39 32l-1.5 4" stroke="#7fd0ff" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="17" cy="24" r="1.6" fill="#2a1d10"/><circle cx="31" cy="24" r="1.6" fill="#2a1d10"/>
    <path d="M14 21.5l4.5 1.5M34 21.5l-4.5 1.5" stroke="#2a1d10" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  pigeon: `<svg viewBox="0 0 48 48" aria-hidden="true"><ellipse cx="22" cy="45" rx="13" ry="2.2" fill="#0005"/><g ${LINE}>
    <path d="M9 31 2 27.5l2.5 8z" fill="#7a8292"/>
    <path d="M9 31c0-8 8-12 17-10 7 1.5 12 6 13 12-4 6-17 8-25 4.5-3-1.5-5-3.5-5-6.5z" fill="#b4bccb"/>
    <path d="M31 21c2-4 5-6 9-5.5 4 .5 5.5 4 4.5 7.5-1 3-4 4.5-7 4z" fill="#c2c9d6"/>
    <path d="M44 21.5l3.8 1.8-3.8 1.3z" fill="#e0a040"/>
    <path d="M19 24c1-11 11-18 22-19-4 6-6 13-13 19z" fill="#9aa3b4"/>
    <path d="M18 41.5v3.5M24 41.5v3.5" fill="none" stroke="#d97a4a"/></g>
    <path d="M31 25.5c2 1.5 4 2 6 1.5l-.5 3c-2 .5-4.5 0-6-1z" fill="#5f9a82"/>
    <path d="M25 18c3-4 7-7 11-8M27 21c2-2.5 5-4.5 8-5.5" stroke="#7a8292" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <circle cx="40" cy="20" r="2" fill="#ff8a3d"/><circle cx="40.3" cy="20" r=".9" fill="#2a1d10"/>
    <path d="M15 28c3-2 7-3 11-2" stroke="#dfe4ee" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`,
};
/* 天譴圖鑑：有名字的組合，第一次觸發就蓋章收進來 */
const DEX = [
  ['thunder', '⚡ 雷公點名', '淋濕後再叫一次烏雲'],
  ['wetzap', '🔌 濕身漏電', '濕濕的他碰到變電箱'],
  ['runslip', '🏃 逃命滑壘', '被狗追的時候踩到香蕉'],
  ['wetslip', '💦 落湯雞滑壘', '濕濕的時候踩到香蕉'],
  ['snack', '🍗 宵夜飛走', '拿著食物踩到香蕉'],
  ['pileup', '🛵 連環車禍', '滑倒的時候被機車撞'],
  ['bin', '🗑️ 滑壘撞垃圾桶', '滑倒撞上垃圾桶'],
  ['wetshut', '🚪 落湯雞吃閉門羹', '濕濕的跑去，店家拉下鐵捲門'],
  ['runpit', '🕳️ 慌不擇路', '被追的時候掉進施工坑'],
  ['wetpit', '🌧️ 坑裡積水', '濕濕的掉進施工坑'],
  ['steal', '🕊️ 鴿子搶宵夜', '他拿著食物時放鴿子大軍'],
  ['stuck', '📄 定住還中招', '被推銷員纏住時又中一招'],
  ['chain5', '🔥 眾神都看不下去', '連鎖 ×5'],
  ['rich', '💰 一夜暴富', '一局讓他欠超過 NT$ 5,000'],
  ['parade', '🏮 遶境炸好炸滿', '他在看遶境時放鞭炮'],
  ['dogbird', '🐕 雞飛狗跳', '狗在追他時驚動鴿子'],
  ['firedog', '🧨 炮聲嚇瘋狗', '狗在追他時放鞭炮'],
];
let dex = new Set(), best = 0;
/* 每日挑戰：每天換一條規則 */
const DAILY = [
  { id: 'banana', name: '只准丟香蕉皮', tip: '野狗和烏雲今天休假，靠香蕉和街上機關' },
  { id: 'fast', name: '他今天腳特別快', tip: '他快 25%，但每次整到分數多 30%' },
  { id: 'storm', name: '颱風夜限定', tip: '整晚下雨，他爽度漲得快' },
  { id: 'rage', name: '怨氣爆發日', tip: '怨氣回得快 60%，但他也逛得更爽' },
  { id: 'nobird', name: '鴿子罷工日', tip: '鴿子大軍不能用，連鎖全靠自己' },
];
/* 玩家紀錄：一個鍵 sunnuFangniaoRec，在地圖裡開啟時由紀錄橋（rec.js）同步回地圖、跟著會員存檔走 */
const REC_KEY = 'sunnuFangniaoRec';
let rec = {};
try {
  rec = JSON.parse(localStorage.getItem(REC_KEY) || 'null') || {};
  if (!localStorage.getItem(REC_KEY)) {   /* 舊版分開存的鍵，搬進來一次 */
    const old = { dex: JSON.parse(localStorage.getItem('fnDex') || '[]'), best: +localStorage.getItem('fnBest') || 0, tut: localStorage.getItem('fnTut') === '1' };
    if (old.dex.length || old.best || old.tut) rec = old;
  }
} catch {}
const recSave = () => { try { localStorage.setItem(REC_KEY, JSON.stringify(rec)); } catch {} };
const dayKey = (() => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; })();
const today = DAILY[Math.floor((new Date().setHours(12, 0, 0, 0)) / 864e5) % DAILY.length];
let dailyRec = { d: dayKey, best: 0, plays: 0 }, dailyMode = false;
try { const r = JSON.parse(localStorage.getItem('fnDaily') || 'null'); if (r && r.d === dayKey) dailyRec = r; } catch {}   /* 每日挑戰只留本機，不同步 */
const rule = id => G && G.daily === id;
dex = new Set(Array.isArray(rec.dex) ? rec.dex : []); best = +rec.best || 0;
const STORM_FULL = 100;

/* ---------- 畫面 ---------- */
const canvas = $('c');
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
renderer.toneMapping = T.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(34, 1, .5, 140);
/* 場景每次開頁隨機：主題不跟上一次一樣，街廓排法每次洗牌 */
const NEXT = (() => { try { const v = JSON.parse(sessionStorage.getItem('fnNext') || 'null'); sessionStorage.removeItem('fnNext'); return v; } catch { return null; } })();
const sceneKey = (() => {
  const q = new URLSearchParams(location.search).get('scene');
  if (q && q in W.THEMES) return q;
  let last = ''; try { last = sessionStorage.getItem('fnScene') || ''; } catch {}
  const pool = Object.keys(W.THEMES).filter(k => k !== last);
  const k = pool[Math.floor(Math.random() * pool.length)];
  try { sessionStorage.setItem('fnScene', k); } catch {}
  return k;
})();
const world = W.buildWorld(scene, { theme: sceneKey, seed: 1 + Math.floor(Math.random() * 2e9) });
let shake = 0, punch = 0, hitstop = 0, slowMo = 0, paused = false;
let intro = null; // 開場被放鳥劇情狀態
const dir = new T.Vector3(0, Math.sin(.98), Math.cos(.98));
const view = { x: 0, z: 0, zoom: .85, d: 25, follow: true };
const HALF = W.N / 2;
function resize() {
  const w = $('stage').clientWidth, h = $('stage').clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  /* 直向至少看到 11 格寬，橫向至少看到 13 格深 */
  view.d = Math.max(11 / (.611 * camera.aspect), 13 / .611);
}
new ResizeObserver(resize).observe($('stage'));
function placeCamera(k = 0) {
  view.x = clamp(view.x, -HALF, HALF); view.z = clamp(view.z, -HALF, HALF + 1);
  const look = new T.Vector3(view.x, .6, view.z);
  if (punch > .01) look.lerp(new T.Vector3(friend.root.position.x, .8, friend.root.position.z), punch * .55);
  camera.position.copy(dir).multiplyScalar(view.d * view.zoom * (1 - punch * .22)).add(look);
  camera.lookAt(look);
  if (k) { camera.position.x += rnd(-k, k); camera.position.y += rnd(-k, k); }
  camera.updateMatrixWorld();
}
function follow() { view.follow = true; }

/* ---------- 角色 ---------- */
const friend = W.makeBlob('#ffffff'); friend.root.scale.setScalar(1.75);
friend.skin.emissive.set('#34465e'); scene.add(friend.root);
/* 配件：全部先做好藏起來，每局依性格顯示 */
const ACC = {};
{
  const m = (g, c) => new T.Mesh(g, new T.MeshStandardMaterial({ color: c, roughness: .6 }));
  const add = (k, ...ms) => { const g = new T.Group(); g.visible = false; ms.forEach(o => g.add(o)); friend.body.add(g); ACC[k] = g; };
  const at = (o, x, y, z, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
  const dome = (r, c) => m(new T.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), c);
  add('cap', at(dome(.31, '#e8473b'), 0, 1.1, 0), at(m(new T.CylinderGeometry(.2, .2, .03, 16, 1, false, -Math.PI / 2, Math.PI), '#c93428'), 0, 1.12, .3, .15));
  add('hat', at(dome(.32, '#7a5a3a'), 0, 1.12, 0), at(m(new T.CylinderGeometry(.46, .46, .03, 22), '#6a4c30'), 0, 1.12, 0));
  add('beanie', at(dome(.31, '#3f6fd8'), 0, 1.12, 0), at(m(new T.SphereGeometry(.07, 10, 8), '#ffffff'), 0, 1.45, 0));
  add('band', at(m(new T.TorusGeometry(.275, .028, 8, 24), '#ff5a5a'), 0, 1.13, 0, Math.PI / 2));
  add('glasses', at(m(new T.TorusGeometry(.065, .012, 8, 16), '#222'), -.1, 1.03, .27), at(m(new T.TorusGeometry(.065, .012, 8, 16), '#222'), .1, 1.03, .27), at(m(new T.BoxGeometry(.08, .012, .012), '#222'), 0, 1.04, .275));
  add('scarf', at(m(new T.TorusGeometry(.265, .06, 8, 24), '#f2a93b'), 0, .86, 0, Math.PI / 2));
  add('pack', at(m(new T.BoxGeometry(.4, .46, .17), '#3aa17e'), 0, .7, -.3));
  add('bow', at(m(new T.ConeGeometry(.09, .2, 10), '#ff6fa3'), -.1, 1.27, .02, 0, 0, Math.PI / 2 + .1), at(m(new T.ConeGeometry(.09, .2, 10), '#ff6fa3'), .1, 1.27, .02, 0, 0, -Math.PI / 2 - .1), at(m(new T.SphereGeometry(.045, 8, 8), '#ff3d85'), 0, 1.27, .02));
  add('tuft', at(m(new T.ConeGeometry(.1, .3, 10), '#ffb703'), 0, 1.4, 0));
  add('helmet', at(dome(.33, '#ffcc00'), 0, 1.1, 0), at(m(new T.CylinderGeometry(.18, .18, .03, 16, 1, false, -Math.PI / 2, Math.PI), '#e0a800'), 0, 1.12, .31, .15));
  add('box', at(m(new T.BoxGeometry(.52, .5, .42), '#ff6b35'), 0, .86, -.42), at(m(new T.BoxGeometry(.3, .08, .01), '#fff'), 0, .9, -.635));
  add('tie', at(m(new T.BoxGeometry(.08, .24, .025), '#c0392b'), 0, .64, .305, -.12), at(m(new T.BoxGeometry(.09, .06, .03), '#a93226'), 0, .79, .285, -.2));
  add('mohawk', ...[-.17, -.06, .05, .16].map((z, i) => at(m(new T.ConeGeometry(.07, .26 + (i % 2) * .06, 8), '#ff3d7f'), 0, 1.36, z, z * 1.6)));
  { const back = at(m(new T.SphereGeometry(.29, 16, 12), '#3b2a20'), 0, .9, -.1); back.scale.set(1.08, 1.25, .75); add('longhair', at(dome(.3, '#3b2a20'), 0, 1.1, -.01), back); }
  add('mustache', at(m(new T.SphereGeometry(.07, 10, 8), '#3a2a1e'), -.065, .94, .265, 0, 0, .3), at(m(new T.SphereGeometry(.07, 10, 8), '#3a2a1e'), .065, .94, .265, 0, 0, -.3));
  add('crown', at(m(new T.CylinderGeometry(.15, .17, .12, 8, 1, true), '#ffd23f'), 0, 1.31, 0), ...[0, 1, 2, 3, 4].map(i => at(m(new T.SphereGeometry(.03, 8, 6), '#ff4d6d'), Math.sin(i * 1.257) * .155, 1.39, Math.cos(i * 1.257) * .155)));
  ACC.mustache.children.forEach(o => o.scale.set(1.5, .55, .6));
  {
    const pts = [[.2, .26], [.3, .38], [.322, .53], [.283, .7], [.252, .8], [.262, .87]].map(p => new T.Vector2(p[0] * 1.04, p[1]));
    const sh = new T.Mesh(new T.LatheGeometry(pts, 28), new T.MeshStandardMaterial({ color: '#4a90e2', roughness: .7 }));
    const g = new T.Group(); g.add(sh); friend.body.add(g); ACC.shirt = g; g.visible = false;
  }
}
/* 健身仔：粗手臂（肩膀與二頭肌）＋右手一支啞鈴，跟著手臂甩動 */
const MUSCLE = [];
{
  const skinM = friend.skin, iron = new T.MeshStandardMaterial({ color: '#3a3f47', roughness: .4, metalness: .5 });
  friend.arms.forEach((arm, i) => {
    const sh = new T.Mesh(new T.SphereGeometry(.17, 14, 12), skinM); sh.position.set(0, -.02, 0); sh.scale.set(1.05, .95, 1);
    const bi = new T.Mesh(new T.SphereGeometry(.15, 14, 12), skinM); bi.position.set(0, -.15, .02); bi.scale.set(1.05, 1.25, 1);
    arm.add(sh, bi); MUSCLE.push(sh, bi);
    if (i === 1) {
      const bar = new T.Mesh(new T.CylinderGeometry(.02, .02, .42, 8), iron); bar.rotation.z = Math.PI / 2; bar.position.set(0, -.3, .05);
      const w1 = new T.Mesh(new T.CylinderGeometry(.11, .11, .05, 14), iron), w2 = w1.clone();
      w1.rotation.z = w2.rotation.z = Math.PI / 2; w1.position.set(-.2, -.3, .05); w2.position.set(.2, -.3, .05);
      arm.add(bar, w1, w2); MUSCLE.push(bar, w1, w2);
    }
  });
}
const baseScale = 1.75;
function applyLook(k) {
  const lk = MODES[k].look || {};
  friend.skin.color.set(lk.skin || '#ffffff');
  friend.root.scale.set(baseScale * (lk.scale || 1) * (lk.wide || 1), baseScale * (lk.scale || 1), baseScale * (lk.scale || 1) * (lk.wide || 1));
  for (const o of MUSCLE) o.visible = !!lk.muscle;
  for (const a of Object.keys(ACC)) ACC[a].visible = (lk.acc || []).includes(a);
  ACC.shirt.visible = !!lk.shirt; if (lk.shirt) ACC.shirt.children[0].material.color.set(lk.shirt);
}
applyLook('std');
/* 被房子擋住時，仍看得到他的剪影 */
const ghostSkin = new T.MeshBasicMaterial({ color: '#cfe4ff', depthFunc: T.GreaterDepth, depthWrite: false, toneMapped: false });
const parts = [];
friend.root.traverse(o => { if (o.isMesh && !o.material.map) parts.push(o); });
for (const o of parts) {
  o.renderOrder = 2;
  const shadow = new T.Mesh(o.geometry, ghostSkin); shadow.renderOrder = 1; o.add(shadow);
}
const halo = new T.Mesh(new T.RingGeometry(.62, .74, 32), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .85, depthWrite: false }));
halo.rotation.x = -Math.PI / 2; scene.add(halo);
const afro = W.makeAfro(); afro.visible = false; friend.body.add(afro);
/* 暈頭轉向的星星 */
const stars = new T.Group(); stars.position.y = 1.42; stars.visible = false; friend.body.add(stars);
for (let i = 0; i < 3; i++) { const s = new T.Mesh(new T.OctahedronGeometry(.075), new T.MeshBasicMaterial({ color: '#ffe04a', toneMapped: false })); s.position.set(Math.cos(i * 2.09) * .3, Math.sin(i * 2.4) * .05, Math.sin(i * 2.09) * .3); stars.add(s); }
const phoneMesh = W.makePhone(); phoneMesh.position.set(.26, .82, .34); phoneMesh.rotation.x = -.55; phoneMesh.visible = false; friend.body.add(phoneMesh);
const aimArc = W.makeAimArc(); scene.add(aimArc.root);
const spot = W.makeSpot(); spot.scale.setScalar(3.4); scene.add(spot);
const gloom = W.makeCloud(); gloom.root.scale.setScalar(.55); gloom.root.position.y = 1.95; gloom.root.visible = false; friend.root.add(gloom.root);
const rainField = W.makeRainField(); scene.add(rainField);
const PG = W.makePigeons(32); scene.add(PG.body, PG.wing);
const birds = Array.from({ length: 32 }, (_, i) => ({ i, army: i >= 10, mode: 'hide', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, yaw: 0, hx: 0, hz: 0, a: 0 }));
const guideRing = W.makeGuideRing(); guideRing.root.visible = false; scene.add(guideRing.root);
let held = null;
/* 街上所有能點的機關：點擊範圍比圖案大一圈，點到最近的那個 */
const HOTS = [
  ...W.drains.map(u => ({ it: u, at: () => u, r: 1.15, cost: 1, label: '噴水', c: '#7ad8ff', fire: () => triggerDrain(u) })),
  ...W.acUnits.map(u => ({ it: u, at: () => u, r: 1.1, cost: 1, label: '滴冷氣水', c: '#8ce6ff', fire: () => triggerAC(u) })),
  ...W.flyers.map(u => ({ it: u, at: () => u.blob.root.position, r: 1.2, cost: 1, label: '叫推銷員', c: '#ffd23f', fire: () => triggerFlyer(u), busy: () => u.state !== 'idle' })),
  ...W.furnaces.map(u => ({ it: u, at: () => u, r: 1.3, get cost() { return G && G.paradeT > 0 ? 0 : 2; }, label: '放鞭炮', c: '#ff6b5a', fire: () => triggerFurnace(u) })),
  ...W.transformers.map(u => ({ it: u, at: () => u, r: 1.15, cost: 1, label: '漏電', c: '#ffe033', fire: () => triggerTransformer(u) })),
  ...W.ambushSpots.map(u => ({ it: u, at: () => u, r: 1.15, cost: 2, label: '叫機車', c: '#ffb703', fire: () => triggerAmbush(u) })),
  ...W.pits.map(u => ({ it: u, at: () => u, r: 1.1, cost: 2, label: '掀鋼板', c: '#ff9f1c', fire: () => triggerPit(u), busy: () => u.open > 0 })),
  ...W.pigeonSpots.map(u => ({ it: u, at: () => u, r: 1.7, cost: 1, label: '驚動鴿子', c: '#dfe8ff', fire: () => triggerFlock(u) })),
];
const chips = Array.from({ length: 2 }, () => { const el = document.createElement('div'); el.className = 'hs'; el.hidden = true; $('tags').append(el); return el; });

const dots = Array.from({ length: 16 }, () => {
  const m = new T.Mesh(new T.CircleGeometry(.085, 12), new T.MeshBasicMaterial({ color: '#ffe45c', transparent: true, opacity: .9, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); return m;
});
const goal = W.makeFood('🔻'); goal.scale.setScalar(.7); goal.material.depthTest = false; goal.renderOrder = 7; scene.add(goal);

/* ---------- 狀態 ---------- */
let G = null, who = '阿明', selected = 'banana';
const things = []; // 場上的詛咒與掉落物

const cellOf = p => ({ c: clamp(Math.round(p.x + (W.N - 1) / 2), 0, W.N - 1), r: clamp(Math.round(p.z + (W.N - 1) / 2), 0, W.N - 1) });
const pos = (c, r) => new T.Vector3(W.cellX(c), 0, W.cellZ(r));
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

const allFree = [];
for (let r = 0; r < W.N; r++) for (let c = 0; c < W.N; c++) if (W.free(c, r)) allFree.push({ c, r });

/* 找路：八方向，不切牆角 */
function findPath(from, to) {
  const key = (c, r) => r * W.N + c;
  const start = key(from.c, from.r), end = key(to.c, to.r);
  const prev = new Map([[start, -1]]), queue = [start];
  while (queue.length && !prev.has(end)) {
    const k = queue.shift(), c = k % W.N, r = Math.floor(k / W.N);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nc = c + dc, nr = r + dr;
      if (!W.free(nc, nr) || prev.has(key(nc, nr)) || (dc && dr && (!W.free(c + dc, r) || !W.free(c, r + dr)))) continue;
      prev.set(key(nc, nr), k); queue.push(key(nc, nr));
    }
  }
  const out = [];
  for (let k = end; k !== start && prev.has(k); k = prev.get(k)) out.unshift(pos(k % W.N, Math.floor(k / W.N)));
  return out;
}
function walkAlong(obj, path, step) {
  while (step > 0 && path.length) {
    const t = path[0], dx = t.x - obj.x, dz = t.z - obj.z, d = Math.hypot(dx, dz);
    if (d <= step) { obj.x = t.x; obj.z = t.z; path.shift(); step -= d; }
    else { obj.x += dx / d * step; obj.z += dz / d * step; return Math.atan2(dx, dz); }
  }
  return null;
}

/* ---------- 介面 ---------- */
const hint = s => { $('hint').textContent = s; $('hint').classList.remove('tip'); };
let hintLock = 0;
const warn = s => { hint(s); hintLock = 1.6; snd.no(); };
function say(text, sec = 1.6) { $('say').textContent = text; if (G) G.sayT = sec; }
function screenOf(v) {
  const p = v.clone().project(camera);
  return [(p.x + 1) / 2 * canvas.clientWidth, (1 - p.y) / 2 * canvas.clientHeight];
}
function popup(text, at) {
  const el = document.createElement('div'); el.className = 'pop'; el.textContent = text;
  $('tags').append(el);
  const [x, y] = screenOf(at);
  el.style.transform = `translate(${clamp(x - el.offsetWidth / 2, 4, canvas.clientWidth - el.offsetWidth - 4)}px,${Math.max(y - 125, 52)}px)`;
  setTimeout(() => el.remove(), 1000);
}
function owe(base) {
  const tier = clamp((base >= 18 ? 3 : base >= 14 ? 2 : base >= 10 ? 1 : 0) + (G.chain >= 4 ? 1 : 0) + (G.chain >= 7 ? 1 : 0), 0, 4);
  const [name, price] = pick(TREATS[tier]);
  G.debt += price; G.owed[name] = (G.owed[name] || 0) + 1;
  if (G.debt >= 5000) unlock('rich');
  const el = document.createElement('div'); el.className = 'coin'; el.textContent = `+$${price} ${name}`;
  $('tags').append(el);
  const [x, y] = screenOf(friend.root.position), pill = $('owe');
  const tx = pill.offsetLeft + 8, ty = pill.offsetTop;
  el.animate([
    { transform: `translate(${x - 40}px,${y - 70}px) scale(.6)`, opacity: 0 },
    { transform: `translate(${x - 40}px,${y - 100}px) scale(1.15)`, opacity: 1, offset: .3 },
    { transform: `translate(${tx}px,${ty}px) scale(.55)`, opacity: .5 },
  ], { duration: 900, easing: 'cubic-bezier(.55,0,.75,.45)' }).onfinish = () => {
    el.remove(); if (!G) return;
    pill.querySelector('b').textContent = G.debt.toLocaleString();
    pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump');
    snd.coin();
  };
}
function feed(text, ig = false) {
  const box = $('feed'), el = document.createElement('div');
  el.className = ig ? 'toast ig' : 'toast'; el.textContent = text;
  box.append(el); while (box.children.length > 2) box.firstElementChild.remove();
  snd.msgPop(!ig);
  setTimeout(() => el.classList.add('out'), 2600);
  setTimeout(() => el.remove(), 3000);
}
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');
function flash(op) { if (calmMotion.matches) return; $('flash').animate([{ opacity: op }, { opacity: 0 }], 380); }

const cardEls = CARDS.map((c, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = `<b>${ICON[c.id]}</b>${c.name}<small>${c.charge ? '集氣 0%' : c.cost + ' 怨'}</small>`;
  if (c.charge) b.classList.add('storm');
  if (i >= 4) b.style.display = 'none';
  b.setAttribute('aria-label', `${c.name}，${c.charge ? '連鎖集滿才能用' : `花 ${c.cost} 怨氣`}。${c.tip}（快捷鍵 ${i + 1}）`);
  b.onclick = () => choose(c);
  $('cards').append(b);
  return b;
});
$('grudge').innerHTML = '<i></i>'.repeat(GRUDGE_MAX);
const TIPS = {
  stuck: ['他被推銷員纏住了，現在丟什麼都中', 'stuck'],
  run: ['狗在追他！在他前面丟香蕉或掀鋼板', 'runslip'],
  wet: ['他濕了！再按一次烏雲會打雷，碰變電箱會漏電', 'thunder'],
  steal: ['他拿著宵夜，現在放鴿子大軍會被搶走', 'steal'],
  snack: ['他拿著宵夜，讓他滑倒宵夜會飛走', 'snack'],
};
function tipStep(dt) {
  if (G.tut || G.state === 'return' || (G.tipCd -= dt) > 0) return;
  let k = null;
  if (G.state === 'trapped') k = 'stuck';
  else if (G.state === 'flee' && things.some(t => t.type === 'dog')) k = 'run';
  else if (G.wet > 0) k = 'wet';
  else if (held && G.storm >= STORM_FULL) k = 'steal';
  else if (held) k = 'snack';
  if (!k || (G.tipN[k] || 0) >= (dex.has(TIPS[k][1]) ? 1 : 2)) return;
  G.tipN[k] = (G.tipN[k] || 0) + 1; G.tipCd = 9;
  hint(TIPS[k][0]); hintLock = 3.2; $('hint').classList.add('tip');
}
/* 第一次玩：三步教學，教學中時間不走 */
let tutDone = false;
tutDone = rec.tut === true;
const TUT = [null, ['1/3', '點黃點路線，丟香蕉皮讓他滑倒'], ['2/3', '按「烏雲」，淋濕他'], ['3/3', '他濕了！再按一次烏雲，或丟香蕉']];
function tutSet(n) {
  G.tut = n;
  if (!n) { $('coach').hidden = true; return; }
  $('coach').hidden = false;
  $('coach').querySelector('small').textContent = '教學 ' + TUT[n][0];
  $('coach').querySelector('b').textContent = TUT[n][1];
  if (n === 2) selected = 'cloud';
}
function tutStep(dt) {
  G.grudge = GRUDGE_MAX; G.tutT += dt;
  if (G.tut === 1 && G.stats['踩香蕉皮']) tutSet(2);
  else if (G.tut === 2 && G.wet > 0) tutSet(3);
  else if ((G.tut === 3 && G.dex.some(id => ['thunder', 'wetslip', 'wetzap'].includes(id))) || G.tutT > 50) {
    tutSet(0); tutDone = true;
    rec.tut = true; recSave();
    banner('教學完成', '時間開始走了，自由整他吧！');
  }
}
function stampNew(title) {
  const el = $('dexStamp');
  el.querySelector('b').textContent = title;
  el.hidden = false; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  snd.stamp(); navigator.vibrate?.([30, 30, 50]);
  clearTimeout(stampNew.t); stampNew.t = setTimeout(() => { el.hidden = true; }, 2200);
}
function unlock(id) {
  if (!G || G.dex.includes(id)) return;
  G.dex.push(id);
  if (dex.has(id)) return;
  dex.add(id); G.fresh.push(id);
  rec.dex = [...dex]; recSave();
  stampNew(DEX.find(d => d[0] === id)[1]);
}
function banner(big, small) {
  const el = $('phase');
  el.querySelector('b').textContent = big; el.querySelector('span').textContent = small;
  el.hidden = false; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  clearTimeout(banner.t); banner.t = setTimeout(() => { el.hidden = true; }, 2600);
}
const soaked = () => G.wet > 0 || G.drizzle;
const busy = () => ['slip', 'stun', 'return', 'wait', 'pit'].includes(G.state);
function choose(c) {
  if (!G || G.over) return;
  if (c.now) { cast(c.id); return; }
  selected = c.id; snd.tap(); hint(c.tip); hintLock = 2.5;
}

/* ---------- 詛咒 ---------- */
function addThing(type, obj, extra) {
  scene.add(obj);
  const t = { type, obj, age: 0, ...extra };
  things.push(t);
  return t;
}
function drop(t) {
  const i = things.indexOf(t);
  if (i < 0) return;
  scene.remove(t.obj);
  things.splice(i, 1);
  if (t.type === 'closed') t.stall.closed = 0;
}

function spawnBurst(at, color = '#ffe055', count = 9) {
  const b = W.makeBurst(color, count);
  b.root.position.copy(at);
  addThing('burst', b.root, { parts: b.parts, life: .55 });
}
function spawnSmoke(at, color = '#4a4e57', count = 6) {
  const s = W.makeSmoke(color, count);
  s.root.position.copy(at);
  addThing('smoke', s.root, { parts: s.parts, life: .75 });
}
function spawnConfetti(at, count = 20) {
  const c = W.makeConfetti(count);
  c.root.position.copy(at);
  addThing('confetti', c.root, { parts: c.parts, life: 1.35 });
}
function bumpProp(pr, from, power = 1) {
  const dx = pr.root.position.x - from.x, dz = pr.root.position.z - from.z;
  const d = Math.hypot(dx, dz) || .1;
  pr.vx = (dx / d) * (2.6 + Math.random() * 1.6) * power;
  pr.vz = (dz / d) * (2.6 + Math.random() * 1.6) * power;
  pr.vy = (2.8 + Math.random() * 1.4) * power;
  pr.vr = (Math.random() - .5) * 14;
  pr.restT = 5;
}
function stat(key) {
  if (!G) return;
  G.stats[key] = (G.stats[key] || 0) + 1;
  G.lastStat = key;
}

function triggerDrain(d) {
  if (d.cd > 0) { warn('水溝蓋正在蓄壓'); return false; }
  if (G.grudge < 1) { warn('水溝蓋噴水需要 1 怨氣'); return false; }
  G.grudge -= 1; G.casts++;
  d.cd = 7;
  const gey = W.makeGeyser();
  gey.root.position.set(d.x, 0, d.z);
  addThing('geyser', gey.root, { jet: gey.jet, top: gey.top, drain: d, life: 1.4, hitDone: false });
  spawnBurst(gey.root.position, '#7ad8ff', 10);
  snd.geyser();
  navigator.vibrate?.(35);
  return true;
}
function triggerAC(ac) {
  if (ac.cd > 0) { warn('冷氣水還在凝結'); return false; }
  if (G.grudge < 1) { warn('冷氣滴水需要 1 怨氣'); return false; }
  G.grudge -= 1; G.casts++;
  ac.cd = 6; ac.shakeT = .5;
  const dropObj = W.makeWaterDrop();
  dropObj.position.set(ac.x, 1.65, ac.z);
  addThing('acDrop', dropObj, { vy: 0, life: 1.2 });
  snd.drip();
  popup('💧 冷氣滴水！', new T.Vector3(ac.x, 1.4, ac.z));
  return true;
}
function triggerFlyer(fl) {
  if (fl.cd > 0 || fl.state !== 'idle') { warn('推銷員正忙著發傳單'); return false; }
  if (G.grudge < 1) { warn('叫推銷員過去需要 1 怨氣'); return false; }
  G.grudge -= 1; G.casts++;
  fl.state = 'chase'; fl.t = 5.5; fl.cd = 10;
  snd.flyer();
  popup('📄 帥哥看一下！', fl.blob.root.position);
  spawnBurst(fl.blob.root.position, '#ffd23f', 7);
  return true;
}
function triggerFurnace(fn) {
  if (fn.cd > 0) { warn('金爐鞭炮還沒點好'); return false; }
  const fee = G.paradeT > 0 ? 0 : 2;
  if (G.grudge < fee) { warn('放鞭炮需要 2 怨氣'); return false; }
  G.grudge -= fee; G.casts++;
  fn.cd = G.paradeT > 0 ? 2.5 : 9;
  const p = new T.Vector3(fn.x, .3, fn.z);
  spawnConfetti(p, 24);
  spawnSmoke(p, '#d9d4cc', 8);
  snd.cracker(); flash(.35); shake = .32;
  navigator.vibrate?.([30, 30, 45]);
  popup('🧨 劈哩啪啦！', p);
  const f = friend.root.position;
  if (flat(p, f) < 4.4 && !busy()) {
    dropFood(); stat('鞭炮驚魂');
    const dog = things.some(t => t.type === 'dog');
    if (G.paradeT > 0) unlock('parade');
    if (dog) unlock('firedog');
    misfortune(dog ? 20 : G.paradeT > 0 ? 17 : 15, dog ? '🧨 炮聲嚇瘋狗！' : G.paradeT > 0 ? '🏮 遶境炸好炸滿！' : '🧨 鞭炮炸腳邊！', dog ? '狗更兇了啦！！' : '廟口怎麼在放炮啦！！', '#ff4d4d');
    friend.face('scared'); flee(p, 2.5, 3.2);
  }
  return true;
}
function triggerTransformer(tf) {
  if (tf.cd > 0) { warn('變電箱冷卻中'); return false; }
  if (G.grudge < 1) { warn('變電箱跳電需要 1 怨氣'); return false; }
  G.grudge -= 1; G.casts++;
  tf.cd = 7;
  const p = new T.Vector3(tf.x, .5, tf.z);
  spawnBurst(p, '#ffe033', 10);
  snd.zap();
  popup('⚡ 滋滋跳電！', p);
  const f = friend.root.position;
  if (flat(p, f) < 2.2 && !busy()) {
    if (soaked()) { unlock('wetzap'); shockFriend('⚡ 濕身漏電！', '變電箱會電人啦！！'); }
    else { friend.face('scared'); say('變電箱在冒火花！？', 1.4); flee(p, 1.8, 2.8); }
  }
  return true;
}
function triggerAmbush(a) {
  if (a.cd > 0) { warn('巷口還沒來車'); return false; }
  if (G.grudge < 2) { warn('召喚三寶機車需要 2 怨氣'); return false; }
  G.grudge -= 2; G.casts++;
  a.cd = 8;
  const sc = W.makeAmbushScooter(a.style);
  const start = new T.Vector3(a.x - (a.alongX ? a.dir * 2.4 : 0), 0, a.z - (a.alongX ? 0 : a.dir * 2.4));
  sc.position.copy(start);
  sc.rotation.y = a.alongX ? a.dir * Math.PI / 2 : (a.dir > 0 ? 0 : Math.PI);
  addThing('ambush', sc, { dir: a.dir, alongX: a.alongX, style: a.style, v: 6.2, life: 2.8, hitDone: false, smokeT: 0 });
  snd.honk();
  popup(a.style === 'delivery' ? '🛵 外送切西瓜！' : '🛵 阿嬤衝出來了！', new T.Vector3(a.x, .8, a.z));
  navigator.vibrate?.(40);
  return true;
}

function triggerShutter(s) {
  if (s.closed) { warn(`${s.name}已經拉下來了`); return false; }
  if (G.grudge < 1) { warn('拉鐵捲門需要 1 怨氣'); return false; }
  G.grudge -= 1; G.casts++;
  const sh = W.makeShutter(s.w); sh.root.position.set(s.x, 0, s.z + .38);
  s.closed = 12; addThing('closed', sh.root, { stall: s, door: sh.door, life: 12 });
  snd.shutter(); popup(`唰——${s.name}公休！`, sh.root.position);
  if (G.shop === s && G.state === 'walk') { hint('他正要去這家！'); hintLock = 2; }
  return true;
}
function triggerPit(pt) {
  if (pt.cd > 0) { warn('工人剛把鋼板蓋回去'); return false; }
  if (G.grudge < 2) { warn('掀開鋼板需要 2 怨氣'); return false; }
  G.grudge -= 2; G.casts++;
  pt.cd = 11; pt.open = 6.5;
  snd.plate(); popup('🕳️ 鋼板掀開了！', new T.Vector3(pt.x, .6, pt.z));
  spawnSmoke(new T.Vector3(pt.x, .1, pt.z), '#9a8a74', 4);
  return true;
}
function fallInPit(pt) {
  const run = G.state === 'flee', wet = soaked();
  pt.open = Math.min(pt.open, 2.2);
  dropFood(); stat('掉進施工坑');
  if (run) unlock('runpit');
  if (wet) unlock('wetpit');
  misfortune(run || wet ? 17 : 14, wet ? '🌧️ 掉進積水坑！' : run ? '🕳️ 慌不擇路掉坑！' : '🕳️ 掉進施工坑！', pick(['誰把鋼板掀開的啦！！', '我的腳——！', '施工也不圍一下！']), '#ff9f1c');
  G.path = []; friend.root.position.set(pt.x, 0, pt.z);
  spawnBurst(new T.Vector3(pt.x, .2, pt.z), wet ? '#7ad8ff' : '#c9a46a', 10);
  snd.slip(); friend.face('hurt'); setState('pit', 1.9);
}
function triggerFlock(sp) {
  if (sp.cd > 0) { warn('鴿子還在天上，等牠們回來'); return false; }
  if (G.grudge < 1) { warn('驚動鴿子需要 1 怨氣'); return false; }
  G.grudge -= 1; G.casts++;
  sp.cd = 12; scatterFlock(sp, true);
  snd.flutter();
  const f = friend.root.position;
  if (flat(sp, f) < 3.4 && !busy()) {
    const had = Math.random() < .5 && dropFood();
    stat('被鴿子嚇到');
    const dog = things.some(t => t.type === 'dog');
    if (dog) unlock('dogbird');
    misfortune(dog ? 18 : 12, dog ? '🐕 雞飛狗跳！' : had ? '🕊️ 鴿子炸開！宵夜掉了' : '🕊️ 鴿子炸開！', dog ? '前面鴿子後面狗！！' : '哇啊啊滿天鴿子！！', '#e6ecff');
    if (Math.random() < .45) setTimeout(() => G && !G.over && popup('💩 鳥屎命中！', friend.root.position), 450);
    friend.face('scared'); flee(new T.Vector3(sp.x, 0, sp.z), 2.2, 3);
  } else popup('🕊️ 啪啦啪啦——', new T.Vector3(sp.x, 1, sp.z));
  return true;
}
function stallAt(p) {
  return p && W.stalls.find(s => Math.abs(p.x - s.x) < s.w / 2 + .1 && Math.abs(p.z - (s.z - .2)) < .8);
}

function cast(id, at, fromSky = false, at2 = null) {
  if (!G || G.over || paused || G.state === 'return') return false;
  const card = CARDS.find(c => c.id === id);
  const f = friend.root.position;
  /* 場上可直接觸發的台灣街頭環境互動與玩具箱物件 */
  if (at && !fromSky) {
    let hs = null, hd = 1e9;
    for (const h of HOTS) { const d = flat(h.at(), at); if (d < h.r && d < hd) { hd = d; hs = h; } }
    if (hs) return hs.fire();
    /* 點擊黃色垃圾車：急煞擋路或加速衝刺＋播《給愛麗絲》 */
    if (flat(world.truck.root.position, at) < 1.35) {
      if (world.truck.brakeT > 0) { world.truck.brakeT = 0; world.truck.boostT = 2.6; popup('🚛 垃圾車加速！', world.truck.root.position); }
      else { world.truck.brakeT = 3.2; world.truck.boostT = 0; popup('🚛 垃圾車急煞擋路！', world.truck.root.position); }
      snd.truckTune(); spawnBurst(world.truck.root.position, '#f5c400', 8);
      return true;
    }
    const rider = world.riders.find(r => flat(r.holder.position, at) < .9);
    if (rider) {
      rider.honkT = .65; rider.v = Math.min(6.0, rider.v + 1.8);
      snd.honk(); popup('叭叭！衝啊！', rider.holder.position);
      spawnBurst(rider.holder.position, '#ffd23f', 6);
      spawnSmoke(rider.holder.position, '#52565e', 4);
      return true;
    }
    const shop = stallAt(at2);
    if (shop) return triggerShutter(shop);
    /* 0 怨氣玩具箱：點塑膠圓凳／紙箱／垃圾桶、戳朋友 */
    const prop = W.props.find(pr => flat(pr.root.position, at) < .72);
    if (prop) {
      bumpProp(prop, at, 1.1); snd.boing();
      spawnBurst(prop.root.position, '#fff3b0', 5);
      return true;
    }
    if (flat(at, f) < .78 && (G.pokeCd ?? 0) <= 0 && !busy()) {
      G.pokeCd = 2.4;
      friend.kick(.48); snd.tap();
      say(pick(['誰戳我？', '咦？有蚊子？', '剛才什麼聲音？', '別推啦！']), 1.2);
      spawnBurst(f, '#ffffff', 5);
      return true;
    }
  }
  if (rule('banana') && (id === 'dog' || id === 'cloud')) { warn('今日挑戰：只准丟香蕉皮'); return false; }
  if (id === 'pigeon' && rule('nobird')) { warn('今日挑戰：鴿子罷工'); return false; }
  if (id === 'pigeon') {
    if (G.storm < STORM_FULL) { warn('鴿子大軍還在集氣，多連鎖幾次'); return false; }
    G.storm = 0; G.casts++; armyGo();
    return true;
  }
  if (G.grudge < card.cost) { warn('怨氣不夠，等一下'); return false; }
  if ((id === 'mom' || id === 'slipper') && (busy() || G.state === 'trapped' || G.state === 'call')) { warn('他現在正慘，等一下再來'); return false; }
  if (id === 'mom') {
    snd.tap(); stat('媽媽奪命連環call'); friend.face('sad');
    misfortune(6, '📞 媽媽奪命連環call', pick(['喂？媽…有啦有吃飯…', '媽我在忙啦…好好好', '對啦我在外面…']));
    G.path = []; setState('call', 3);
  } else if (id === 'slipper') {
    stat('拖鞋斷掉'); friend.kick(.7); friend.face('scared'); snd.slip();
    misfortune(5, '🩴 拖鞋斷掉！', pick(['我的拖鞋！！', '這雙才剛買的…', '怎麼走啦！']));
    G.limp = 5;
  } else if (id === 'poop') {
    if (things.some(t => t.type === 'poop')) { warn('鳥還在飛，等一下'); return false; }
    const o = new T.Mesh(new T.SphereGeometry(.1, 10, 8), new T.MeshStandardMaterial({ color: '#f4f1ea', roughness: .6 }));
    o.position.set(f.x, 6, f.z); addThing('poop', o, { life: 3, hit: false });
    snd.toss();
  } else if (id === 'cloud') {
    if (G.wet > 0) strike();
    else if (things.some(t => t.type === 'cloud')) { warn('烏雲已經在路上了'); return false; }
    else { const c = W.makeCloud(); c.root.position.set(f.x + pick([-3, 3]), 2.3, f.z - 1); addThing('cloud', c.root, { rain: c.rain, on: false }); }
  } else {
    if (!at) return false;
    const { c, r } = cellOf(at);
    if (!W.free(c, r)) { warn('要放在路上'); return false; }
    const p = pos(c, r);
    if (flat(p, f) < .95) { warn('太近了，他看得到！丟遠一點'); return false; }
    if (things.some(t => t.type === 'banana' && flat(t.obj.position, p) < .5)) { warn('這格已經有了'); return false; }
    if (id === 'banana') {
      const o = W.makeBanana(); o.position.set(p.x, 2.4, p.z);
      addThing('banana', o, { life: 16, dropY: 2.4, landZ: p.z, landX: p.x, squash: 0 });
      snd.toss();
    } else { spawnDog(p); snd.bark(); }
  }
  G.grudge -= card.cost; G.casts++;
  G.guided = true; guideRing.root.visible = false;
  snd.tap();
  navigator.vibrate?.(20);
  return true;
}
function spawnDog(p, barkDelay = 0) {
  const d = W.makeDog(); d.root.position.copy(p); d.root.scale.setScalar(1.3);
  addThing('dog', d.root, { legs: d.legs, path: [], think: 0, life: 9, barkDelay });
}

/* 一次衰事：算連鎖、加倍、微頓挫與粒子回饋 */
function misfortune(base, name, line, burstColor = '#ffe055') {
  G.chain = G.chainT > 0 ? G.chain + 1 : 1;
  G.chainT = 4.5;
  G.best = Math.max(G.best, G.chain);
  let v = base * TUNE.hurt * (1 + .2 * Math.min(G.chain - 1, 5));
  /* 同一招連中三次，他就習慣了 */
  const key = G.lastStat || name; G.lastStat = null;
  G.recent.push(key); if (G.recent.length > 3) G.recent.shift();
  if (G.recent.length === 3 && G.recent.every(k => k === key)) {
    v *= .55; hint('他習慣這招了，換一招！'); hintLock = 2.5;
  }
  if (G.toMRT) { v *= 1.3; name = '🚇 攔截！' + name; }
  if (MODES[modeKey].weak.includes(key)) { v *= 1.3; name = '弱點！' + name; if (MODE_SAY[modeKey] && Math.random() < .75) line = pick(MODE_SAY[modeKey].hurt); }
  if (G.state === 'trapped' && key !== '被推銷員纏住') unlock('stuck');
  if (G.chain >= 5) unlock('chain5');
  const before = G.storm;
  G.storm = Math.min(STORM_FULL, G.storm + 7 + 5 * Math.min(G.chain - 1, 4));
  if (before < STORM_FULL && G.storm >= STORM_FULL) { hint('🕊️ 鴿子大軍集滿了！'); hintLock = 3; snd.combo(9); }
  G.mad = Math.min(100, G.mad + v);
  G.joy = Math.max(0, G.joy - base * TUNE.cheer);
  G.score += Math.round(v * 10 * MODES[modeKey].scoreMul * (rule('fast') ? 1.3 : 1));
  G.hits++;
  popup(name, friend.root.position);
  owe(base);
  spawnBurst(friend.root.position, burstColor, G.chain > 1 ? 12 : 8);
  hitstop = base >= 12 ? .06 : .038;
  if (line) say(line);
  if (G.chain > 1) {
    G.grudge = Math.min(GRUDGE_MAX, G.grudge + 1);
    $('combo').textContent = `連鎖 ×${G.chain} ${CHAIN_WORD[Math.min(G.chain, 5)]}　怨氣 +1`;
    $('combo').classList.remove('bump'); void $('combo').offsetWidth; $('combo').classList.add('bump');
    snd.combo(G.chain);
  }
  shake = .28;
  navigator.vibrate?.(45);
}

function setState(state, time = 0) {
  G.state = state; G.t = time; G.dur = time;
  phoneMesh.visible = state === 'phone' || state === 'call';
  if (state === 'slip') friend.kick(1.4);
  else if (state === 'stun' || state === 'sulk' || state === 'trapped') friend.kick(.8);
  else if (state === 'flee') friend.kick(.5);
}
function dropFood() {
  if (!held) return false;
  const food = held; held = null;
  friend.body.remove(food);
  const f = friend.root.position;
  food.position.set(f.x + rnd(-.7, .7), .22, f.z + rnd(-.5, .5));
  addThing('food', food, { life: 3 });
  if (!things.some(t => t.type === 'dog')) {
    const near = allFree.filter(c => { const d = flat(pos(c.c, c.r), f); return d > 2.6 && d < 4.5; });
    const n = pick(near.length ? near : allFree);
    spawnDog(pos(n.c, n.r), .5);
    popup('香味引來野狗！', pos(n.c, n.r));
  }
  return true;
}
const around = (p, min, max) => allFree.filter(c => { const d = flat(pos(c.c, c.r), p); return d > min && d < max; });
function flee(from, time, speed) {
  const f = friend.root.position;
  const spots = around(f, 3, 7).sort((a, b) => flat(pos(b.c, b.r), from) - flat(pos(a.c, a.r), from));
  G.path = findPath(cellOf(f), spots[Math.floor(Math.random() * Math.min(8, spots.length))] || pick(allFree));
  G.speed = speed * MODES[modeKey].speedMul * (rule('fast') ? 1.25 : 1);
  setState('flee', time);
}
/* 想到哪跑到哪：有時去找吃的，大多數時候就是亂衝 */
function wander() {
  const f = friend.root.position, cfg = MODES[modeKey];
  if (cfg.phoneProb > 0 && Math.random() < cfg.phoneProb && G.state !== 'phone') {
    G.shop = null; G.toMRT = false; G.path = [];
    say(pick(['發個限動先～', '這個一定要拍！', '打卡打卡📸']), 2.2);
    friend.face('happy');
    setState('phone', 2.4);
    return;
  }
  let target = null;
  if (Math.random() < (cfg.stallProb ?? .38)) {
    const near = W.stalls.filter(s => s !== G.last && flat(pos(s.front.c, s.front.r), f) < 13);
    if (near.length) target = pick(near);
  }
  if (G.rush && target && Math.random() < .2) target = null;
  G.shop = target; G.toMRT = G.rush && !target;
  G.path = findPath(cellOf(f), target ? target.front : G.toMRT ? W.MRT : pick(around(f, 3, 10)) || pick(allFree));
  const sprint = !target && !G.toMRT && Math.random() < cfg.sprintProb;
  G.sprint = sprint;
  G.speed = (sprint ? 3.5 : rnd(1.9, 2.7)) * cfg.speedMul * (1 + G.mad / 500) * (G.toMRT ? .7 : 1) * (rule('fast') ? 1.25 : 1);
  if (sprint) say(pick(['衝啊～', '啦啦啦', '好像有什麼！', '欸那邊！']), 1.1);
  else if (G.toMRT && Math.random() < .5) say(pick(['捷運要來了～', '先閃了先閃了', '末班車等等我']), 1.2);
  setState('walk');
}
function shockFriend(title, line) {
  const f = friend.root.position;
  const bolt = W.makeBolt(); bolt.position.copy(f); addThing('bolt', bolt, { life: .45 });
  flash(.8); snd.thunder(); snd.zap();
  friend.skin.color.set('#5a5564');
  afro.visible = true;
  G.char = 4.5; G.wet = 0; G.smokeT = .15;
  things.filter(t => t.type === 'cloud').forEach(drop);
  dropFood(); stat('被電成爆炸頭');
  misfortune(16, title, line, '#fff36b');
  setState('stun', 1.55); friend.face('hurt');
}
function strike() {
  unlock('thunder');
  shockFriend('⚡ 雷公點名', '我頭髮咧！！');
}
function slide(extraHeight = 1) {
  const wet = soaked(), running = G.state === 'flee';
  const had = dropFood();
  stat('踩香蕉皮');
  if (running) unlock('runslip'); else if (wet) unlock('wetslip'); else if (had) unlock('snack');
  if (!running && !wet) G.slips++;
  const name = running ? '逃命滑壘！' : wet ? '落湯雞滑壘！' : had ? `${G.shop?.icon || '🍗'} 飛出去了！` : '滑倒！';
  misfortune(running ? 16 : wet ? 14 : had ? 12 : 9, name, running ? '誰丟的啦！' : had ? '我的宵夜！！' : '哎唷喂！');
  snd.slip();
  const h = friend.root.rotation.y, next = friend.root.position.clone().add(new T.Vector3(Math.sin(h), 0, Math.cos(h)).multiplyScalar(wet ? 1.4 : .75));
  const c = cellOf(next);
  G.slideTo = W.free(c.c, c.r) ? pos(c.c, c.r) : friend.root.position.clone();
  G.flyH = extraHeight;
  G.comboCrash = false;
  setState('slip', 1.5); friend.face('dizzy'); snd.dizzy();
}
function hitByScooter(r, title = '🛵 差點被收走！') {
  if (r.hitCd != null) r.hitCd = 2.4;
  if (r.honkT != null) r.honkT = .6;
  dropFood(); stat('被機車撞飛');
  snd.honk(); snd.hit(); snd.dizzy();
  misfortune(15, title, '騎慢一點啦！！', '#ff9f43');
  const push = new T.Vector3(r.alongX ? r.dir : 0, 0, r.alongX ? 0 : r.dir).multiplyScalar(1.6);
  const next = friend.root.position.clone().add(push);
  const c = cellOf(next);
  G.slideTo = W.free(c.c, c.r) ? pos(c.c, c.r) : friend.root.position.clone();
  G.flyH = 1.7;
  G.comboCrash = true;
  setState('slip', 1.6); friend.face('dizzy');
}
function hitByGeyser(geyPos) {
  dropFood();
  G.wet = 7; stat('水溝噴水');
  snd.slip();
  misfortune(13, '⛲ 免費洗頭！', '水溝蓋爆了啦！！', '#7ad8ff');
  G.slideTo = friend.root.position.clone();
  G.flyH = 2.1;
  setState('slip', 1.65); friend.face('scared');
}
function hitByACDrop() {
  G.wet = 7; stat('冷氣滴水');
  friend.kick(.85); snd.drip();
  misfortune(10, '❄️ 冰水滴後頸！', '好冰！！哪台冷氣漏水啦！', '#8ce6ff');
  friend.face('scared');
  setState('stun', .85);
}

const splat = new T.Group(), splatMat = new T.MeshStandardMaterial({ color: '#cfd3a8', roughness: .35 }), splatDot = new T.MeshStandardMaterial({ color: '#5b4a2e', roughness: .6 });
{ const blob = new T.Mesh(new T.SphereGeometry(.2, 12, 8), splatMat); blob.scale.set(1.15, .3, 1); splat.add(blob);
  for (const [x, z, r] of [[.17, .1, .07], [-.15, .12, .06], [.05, -.18, .065]]) { const d = new T.Mesh(new T.SphereGeometry(r, 8, 6), splatMat); d.position.set(x, -.06, z); d.scale.y = 1.8; splat.add(d); }
  for (const [x, z] of [[.04, .02], [-.05, -.04]]) { const d = new T.Mesh(new T.SphereGeometry(.035, 6, 5), splatDot); d.position.set(x, .05, z); splat.add(d); } }
splat.position.set(.03, 1.38, .05); splat.visible = false; friend.body.add(splat);
function poopHit() {
  stat('鳥屎正中頭頂'); snd.drip(); friend.kick(.5); friend.face('sad');
  splat.visible = true; G.splatT = 6;
  misfortune(4, '💩 鳥屎正中頭頂！', pick(['……我的頭', '今天是不是不該出門', '這是好運的象徵吧…？']), '#f4f1ea');
  if (!busy() && G.state !== 'trapped') setState('sulk', 1);
}

/* ---------- 每一格 ---------- */
function friendStep(dt) {
  const f = friend.root.position;
  let heading = null;
  if (G.limp > 0) G.limp -= dt;
  if (G.splatT > 0 && (G.splatT -= dt) <= 0) splat.visible = false;
  if (G.state === 'walk' || G.state === 'flee' || G.state === 'return') {
    heading = walkAlong(f, G.path, G.speed * (G.wet > 0 ? 1.15 : 1) * (G.limp > 0 ? .5 : 1) * dt);
    if (G.state === 'flee') { G.t -= dt; if (G.t <= 0 || !G.path.length) wander(); }
    else if (G.state === 'walk' && !G.path.length) arrive();
    else if (G.state === 'return' && !G.path.length && (G.downT -= dt) <= 0) finish(true);
  } else {
    G.t -= dt;
    if (G.state === 'slip') f.lerp(G.slideTo, 1 - Math.exp(-dt * 6));
    if (G.t <= 0) {
      if (G.state === 'eat') {
        G.joy = Math.min(100, G.joy + JOY_PER_SHOP);
        popup(`爽度 +${JOY_PER_SHOP}`, f); snd.yum();
        say(pick(['超好吃欸', '再逛一下', '晚點到沒差啦', '下一攤！']));
        if (held) G.heldT = 2.6;
      } else if (G.state === 'phone') {
        G.joy = Math.min(100, G.joy + 8);
        popup('📸 打卡成功 爽度 +8', f); snd.yum();
        say(pick(['讚數狂飆！', '這張超好看', '限動發完再走']));
      }
      if (G.state !== 'wait') wander();
    }
  }
  if (heading != null) {
    let d = heading - friend.root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    friend.root.rotation.y += d * Math.min(1, dt * 12);
  }
  animate(dt, heading != null);
}
function arrive() {
  if (G.toParade) { G.toParade = false; friend.face('happy'); friend.root.rotation.y = 0; say('神明保佑我不用去赴約～', 1.8); setState('look', Math.max(2, G.paradeT - 1)); return; }
  if (G.toMRT && flat(friend.root.position, pos(W.MRT.c, W.MRT.r)) < 1) { finish(false, 'mrt'); return; }
  if (!G.shop) {
    if (Math.random() < .35) { friend.face('happy'); setState(Math.random() < .5 ? 'look' : 'dance', rnd(.6, 1.3)); }
    else wander();
    return;
  }
  G.last = G.shop;
  if (G.shop.closed) {
    const wetClosed = soaked();
    stat('吃閉門羹');
    if (wetClosed) unlock('wetshut');
    misfortune(wetClosed ? 18 : 10, wetClosed ? '🌧️ 落湯雞吃閉門羹！' : '撲空！', wetClosed ? '淋成這樣還沒開！？' : `${G.shop.name}沒開？？`, '#ff6b81');
    snd.sulk(); friend.face('sad'); setState('sulk', 1.7);
  } else {
    if (held) friend.body.remove(held);
    held = W.makeFood(G.shop.icon); held.position.set(.46, .78, .25); friend.body.add(held);
    say(`${G.shop.name}來一份！`); setState('eat', 1.8);
    if (G.mad < 60 && Math.random() < .4) feed(`📸 ${who} 限動：「${G.shop.name}讚啦😋」`, true);
  }
  friend.root.rotation.y = Math.PI;
}
function animate(dt, moving) {
  G.phase += dt * (moving ? G.speed * 5.5 : 0);
  const s = Math.sin(G.phase), p = {};
  let k = 190, damp = 12;
  if (moving) {
    const run = G.state === 'flee' || G.state === 'return' || G.sprint;
    p.llx = s * (run ? 1.2 : .8); p.lrx = -p.llx;
    p.z = s * .17;
    p.y = Math.abs(Math.cos(G.phase)) * .09;
    if (run) { p.x = .3; p.alz = -2.2 + s * .6; p.arz = 2.2 + s * .6; p.alx = s; p.arx = -s; }
    else { p.x = .08; p.alx = -s * .8; p.arx = s * .8; }
  } else {
    p.z = Math.sin(clock * 2.2) * .05;
  }
  if (G.state === 'eat') {
    p.arx = -1.7 - Math.sin(clock * 11) * .35; p.y = Math.abs(Math.sin(clock * 6)) * .08; p.turn = Math.sin(clock * 3) * .35;
  } else if (G.state === 'slip') {
    const t = G.dur - G.t;
    if (G.t > .3) {
      /* 整個人翻飛出去，落地攤平 */
      p.x = -1.55; p.y = .32 + Math.sin(clamp(t / .55, 0, 1) * Math.PI) * (G.flyH || 1);
      p.llx = -1.2 + Math.sin(clock * 17) * .5; p.lrx = -.5 - Math.sin(clock * 15) * .5; p.alz = -2.2; p.arz = 2.2; p.alx = -1.5; p.arx = -1.5;
      k = 75; damp = 6;
    } else { k = 130; damp = 7; }
  } else if (G.state === 'stun') {
    p.z = Math.sin(clock * 34) * .22; p.alz = -1.6 + Math.sin(clock * 29); p.arz = 1.6 + Math.sin(clock * 31);
  } else if (G.state === 'look') {
    p.turn = Math.sin(clock * 7) * .9; p.alx = -2.4; p.alz = .5;
  } else if (G.state === 'dance') {
    p.y = Math.abs(Math.sin(clock * 9)) * .18; p.z = Math.sin(clock * 9) * .3; p.alz = -2 + Math.sin(clock * 9); p.arz = 2 + Math.sin(clock * 9); p.turn = clock * 6 % 6.28;
  } else if (G.state === 'sulk') {
    p.x = .45; p.y = -.02; p.alz = .3; p.arz = -.3;
  } else if (G.state === 'phone') {
    p.x = .24; p.arx = -1.25; p.alx = -1.1; p.turn = Math.sin(clock * 2.5) * .25;
  } else if (G.state === 'call') {
    p.x = .1 + Math.max(0, Math.sin(clock * 5)) * .18; p.arx = -2.5; p.arz = .5; p.turn = Math.sin(clock * 1.6) * .3;
  } else if (G.state === 'trapped') {
    p.z = Math.sin(clock * 14) * .16; p.alx = -1.1; p.arx = -1.1; p.alz = -.9; p.arz = .9;
  } else if (G.state === 'pit') {
    /* 掉進坑裡，最後爬出來 */
    const up = G.t < .45;
    p.y = up ? -.75 * (G.t / .45) : -.75; p.alz = -2.6 + Math.sin(clock * 22) * .5; p.arz = 2.6 - Math.sin(clock * 20) * .5;
    k = up ? 120 : 260; damp = 9;
  } else if (G.state === 'return' && G.endKind === 'kneel' && !G.path.length) {
    /* 跪下來一直鞠躬 */
    p.x = .12 + Math.max(0, Math.sin(clock * 3.6)) * .55; p.y = -.3; p.llx = -1.5; p.lrx = -1.5; p.alx = -1.3; p.arx = -1.3; p.alz = -.2; p.arz = .2;
    k = 120; damp = 9;
  } else if (G.state === 'return') {
    /* 整個人攤在地上，手腳偶爾抽一下 */
    p.x = -1.55; p.y = .3; p.alz = -1.4 + Math.sin(clock * 3) * .15; p.arz = 1.4 - Math.sin(clock * 3.4) * .15;
    p.alx = -.4; p.arx = -.4; p.llx = -.5 + Math.max(0, Math.sin(clock * 5)) * .4; p.lrx = -.2;
    k = 60; damp = 6;
  } else if (G.state === 'wait') {
    p.y = Math.abs(Math.sin(clock * 5)) * .25; p.alz = -2.5; p.arz = 2.5;
  }
  if (G.limp > 0 && moving) { p.y = Math.abs(Math.sin(clock * 10)) * .24; p.lrx = -1.3; p.llx = 0; }
  if (G.mad >= 55 && moving && !G.sprint && G.state === 'walk') { p.x = (p.x || 0) + .22; p.alz = .25; p.arz = -.25; }
  friend.pose(p, dt, k, damp);
  if (['walk', 'eat', 'look', 'dance', 'phone'].includes(G.state)) friend.face(soaked() ? 'wet' : G.mad >= 55 ? 'sad' : 'happy');
  stars.visible = ['slip', 'stun', 'pit'].includes(G.state);
  stars.rotation.y += dt * 7;
}

function hotTick(item, cost, p = item, force = false) {
  if (item.cd > 0) { W.hot(item, 0); return; }
  const near = !G.over && (force || flat(p, friend.root.position) < 4.2) && G.grudge >= cost;
  W.hot(item, near ? .85 + Math.sin(clock * 9) * .15 : 0, near ? 1.05 + Math.sin(clock * 9) * .12 : .85);
}
function thingsStep(dt) {
  const f = friend.root.position;
  const calm = busy();
  for (const t of [...things]) {
    if (!things.includes(t)) continue; // 同一格裡可能已被別的事件收掉
    const o = t.obj, p = o.position;
    t.age += dt;
    if (t.life != null && (t.life -= dt) <= 0) { drop(t); continue; }
    if (t.type === 'banana') {
      if (t.dropY > 0) {
        t.dropY = Math.max(0, t.dropY - dt * 11);
        p.y = t.dropY;
        if (t.dropY === 0) { t.squash = .22; spawnBurst(p, '#ffe055', 4); }
      }
      if (t.squash > 0) {
        t.squash = Math.max(0, t.squash - dt);
        const sq = Math.sin(t.squash / .22 * Math.PI) * .35;
        o.scale.set(1.25 * (1 + sq), 1.25 * (1 - sq), 1.25 * (1 + sq));
      } else {
        o.scale.setScalar(1.25);
      }
      if (!calm && t.dropY <= .05 && flat(p, f) < .5) {
        if (G.slips >= 2 && modeKey !== 'phone' && !soaked() && G.state !== 'flee') {
          drop(t); spawnBurst(p, '#ffe055', 5); friend.kick(.9); snd.boing();
          say(pick(['又想陰我？跳過～', '香蕉皮？看到了啦', '同一招沒用啦']), 1.4);
          hint('他學乖了！先淋濕他、或放狗追他再踩'); hintLock = 3;
        } else { drop(t); slide(); }
      }
    } else if (t.type === 'dog') {
      if (t.barkDelay > 0 && (t.barkDelay -= dt) <= 0) snd.bark();
      if ((t.think -= dt) <= 0) {
        t.think = .35;
        const food = things.find(x => x.type === 'food');
        t.target = food || null;
        t.path = findPath(cellOf(p), cellOf(food ? food.obj.position : f));
        if (!t.path.length) t.path = [(food ? food.obj.position : f).clone().setY(0)];
      }
      const h = walkAlong(p, t.path, 3 * dt);
      if (h != null) o.rotation.y = h;
      p.y = Math.abs(Math.sin(clock * 14)) * .1;
      o.rotation.z = Math.sin(clock * 15) * .12;
      t.legs.forEach((l, i) => { l.rotation.x = Math.sin(clock * 16 + (i % 3 ? Math.PI : 0)) * .9; });
      /* 野狗衝過也會撞飛街邊圓凳與紙箱 */
      for (const pr of W.props) if (pr.vy === 0 && flat(pr.root.position, p) < .52) { bumpProp(pr, p, .9); snd.boing(); }
      if (t.target) { if (flat(p, t.target.obj.position) < .5) drop(t.target); continue; }
      const d = flat(p, f);
      if (!calm && d < .55) {
        drop(t); snd.bite(); dropFood(); stat('被野狗咬屁股');
        misfortune(12, '🦷 咬屁股！', '我的屁股！');
        friend.face('hurt'); flee(p.clone(), 1.6, 3);
      } else if (!calm && d < 2.3 && G.state !== 'flee' && (t.chased ?? 0) < clock) {
        t.chased = clock + 2.5;
        say('有狗啊！'); friend.face('scared'); flee(p.clone(), 2.2, 2.5);
      }
    } else if (t.type === 'cloud') {
      const to = new T.Vector3(f.x - p.x, 0, f.z - p.z), d = to.length();
      if (d > .02) p.addScaledVector(to.normalize(), Math.min(d, dt * 5));
      t.rain.position.y = -((clock * 2.4) % .5);
      if (!t.on && d < .4) {
        t.on = true; t.life = 6; G.wet = 7; snd.rain(); friend.face('sad'); stat('烏雲淋濕');
        misfortune(7, '只有你下雨', '為什麼只淋我？');
      }
    } else if (t.type === 'closed') {
      t.door.scale.y = Math.min(1, .02 + t.age * 4);
    } else if (t.type === 'food') {
      p.y = .22 + Math.max(0, .9 - t.age * 2.5);
    } else if (t.type === 'poop') {
      if (!t.hit) {
        p.x += (f.x - p.x) * Math.min(1, dt * 10); p.z += (f.z - p.z) * Math.min(1, dt * 10);
        p.y -= dt * 9;
        if (p.y <= 1.55) {
          t.hit = true; o.visible = false; t.life = .1;
          poopHit();
        }
      }
    } else if (t.type === 'bolt') {
      o.visible = Math.floor(t.age * 22) % 2 === 0;
    } else if (t.type === 'geyser') {
      const sy = Math.min(1, t.age * 8) * Math.min(1, t.life * 2.5);
      t.jet.scale.set(1, Math.max(.05, sy), 1);
      t.top.position.y = 3.15 * sy;
      t.top.rotation.y += dt * 9;
      if (!t.hitDone && !calm && flat(p, f) < 1.15) {
        t.hitDone = true;
        hitByGeyser(p);
      }
    } else if (t.type === 'acDrop') {
      t.vy += 9.8 * dt;
      p.y -= t.vy * dt;
      if (!calm && p.y < 1.35 && p.y > .1 && flat(p, f) < .82) {
        drop(t); spawnBurst(f, '#8ce6ff', 8); hitByACDrop();
      } else if (p.y <= .05) {
        drop(t); spawnBurst(new T.Vector3(p.x, .05, p.z), '#8ce6ff', 5);
      }
    } else if (t.type === 'ambush') {
      if (t.alongX) p.x += t.dir * t.v * dt; else p.z += t.dir * t.v * dt;
      if ((t.smokeT -= dt) <= 0) { t.smokeT = .12; spawnSmoke(p, '#52565e', 3); }
      if (!t.hitDone && !calm) {
        const d = flat(p, f);
        if (d < .88) {
          t.hitDone = true;
          hitByScooter(t, t.style === 'delivery' ? '🛵 外送切西瓜撞飛！' : '🛵 買菜阿嬤收走！');
        } else if (d < 1.65) {
          t.hitDone = true;
          stat('吃排氣管黑煙');
          misfortune(8, '💨 吃一臉黑煙！', '咳咳咳…排氣管太臭啦！', '#6b7280');
          setState('stun', .95); friend.face('sad');
        }
      }
    } else if (t.type === 'burst') {
      const s = Math.max(0, t.life / .55);
      for (const bp of t.parts) {
        bp.vy -= 9.5 * dt;
        bp.m.position.x += bp.vx * dt;
        bp.m.position.y = Math.max(.04, bp.m.position.y + bp.vy * dt);
        bp.m.position.z += bp.vz * dt;
        bp.m.scale.setScalar(s);
      }
    } else if (t.type === 'smoke') {
      const s = Math.max(0, t.life / .75);
      for (const sp of t.parts) {
        sp.m.position.x += sp.vx * dt;
        sp.m.position.y += sp.vy * dt;
        sp.m.position.z += sp.vz * dt;
        sp.m.scale.setScalar(.5 + (1 - s) * 1.1);
        sp.m.material.opacity = s * .65;
      }
    } else if (t.type === 'confetti') {
      const s = Math.max(0, t.life / 1.35);
      for (const cp of t.parts) {
        cp.vy -= 5.8 * dt;
        cp.m.position.x += cp.vx * dt;
        cp.m.position.y = Math.max(.03, cp.m.position.y + cp.vy * dt);
        cp.m.position.z += cp.vz * dt;
        cp.m.rotation.x += cp.rx * dt;
        cp.m.rotation.z += cp.rz * dt;
        cp.m.scale.setScalar(s);
      }
    }
  }
  for (const s of W.stalls) if (s.closed) s.closed = Math.max(.001, s.closed - dt);
  for (const d of W.drains) {
    if (d.cd > 0) d.cd = Math.max(0, d.cd - dt);
    hotTick(d, 1);
  }
  for (const ac of W.acUnits) {
    if (ac.cd > 0) ac.cd = Math.max(0, ac.cd - dt);
    if (ac.shakeT > 0) { ac.shakeT -= dt; ac.unit.position.x = Math.sin(ac.shakeT * 60) * .04; } else ac.unit.position.x = 0;
    hotTick(ac, 1);
  }
  for (const fn of W.furnaces) {
    if (fn.cd > 0) fn.cd = Math.max(0, fn.cd - dt);
    hotTick(fn, 2);
  }
  for (const tf of W.transformers) {
    if (tf.cd > 0) tf.cd = Math.max(0, tf.cd - dt);
    hotTick(tf, 1, tf, soaked());
    /* 淋濕經過台電變電箱自動觸發濕身漏電連鎖！ */
    if (!calm && G.wet > 0 && tf.cd <= 0 && flat(tf, f) < 1.2) {
      tf.cd = 8;
      unlock('wetzap'); shockFriend('⚡ 變電箱濕身漏電！', '怎麼會漏電啦！！');
    }
  }
  for (const a of W.ambushSpots) {
    if (a.cd > 0) a.cd = Math.max(0, a.cd - dt);
    const on = a.cd <= 0 && Math.floor(clock * 4) % 2 === 0;
    a.beacon.visible = on;
    hotTick(a, 2);
  }
  for (const pt of W.pits) {
    if (pt.cd > 0) pt.cd = Math.max(0, pt.cd - dt);
    if (pt.open > 0) pt.open = Math.max(0, pt.open - dt);
    const k = pt.open > 0 ? 1 : 0;
    pt.plate.position.x += (k * 1.05 - pt.plate.position.x) * Math.min(1, dt * 10);
    pt.plate.rotation.z = -pt.plate.position.x * .12;
    if (pt.open > 0) W.hot(pt, .9 + Math.sin(clock * 12) * .1, 1.1);
    else hotTick(pt, 2);
    if (!calm && pt.open > .3 && flat(pt, f) < .5) fallInPit(pt);
  }
  for (const sp of W.pigeonSpots) {
    if (sp.cd > 0) sp.cd = Math.max(0, sp.cd - dt);
    hotTick(sp, 1);
    if (sp.cd <= 0 && G.state !== 'pit' && flat(sp, f) < 1.1) scatterFlock(sp, false);
  }
  /* 路邊發傳單／愛心筆推銷員 AI */
  for (const fl of W.flyers) {
    if (fl.cd > 0) fl.cd = Math.max(0, fl.cd - dt);
    const fp = fl.blob.root.position;
    hotTick(fl, 1, fp);
    if (fl.state === 'chase') {
      fl.t -= dt;
      const dx = f.x - fp.x, dz = f.z - fp.z, d = Math.hypot(dx, dz) || .1;
      fp.x += dx / d * 3.8 * dt; fp.z += dz / d * 3.8 * dt;
      fl.blob.root.rotation.y = Math.atan2(dx, dz);
      fl.blob.pose({ y: Math.abs(Math.sin(clock * 14)) * .12, arx: -1.3, alz: -.6 }, dt);
      if (!calm && d < .95) {
        fl.state = 'pester'; fl.t = 2.8;
        stat('被推銷員纏住');
        misfortune(8, '📄 帥哥看一下愛心筆！', '我真的不用啦借過！！', '#ffd23f');
        setState('trapped', 2.6); friend.face('sad');
      } else if (fl.t <= 0) fl.state = 'return';
    } else if (fl.state === 'pester') {
      fl.t -= dt;
      fl.blob.root.rotation.y = Math.atan2(f.x - fp.x, f.z - fp.z);
      fl.blob.pose({ arx: -1.5 + Math.sin(clock * 16) * .4, y: Math.abs(Math.sin(clock * 10)) * .1 }, dt);
      if (fl.t <= 0 || G.state === 'slip' || G.state === 'stun') fl.state = 'return';
    } else if (fl.state === 'return') {
      const dx = fl.home.x - fp.x, dz = fl.home.z - fp.z, d = Math.hypot(dx, dz);
      if (d < .15) { fp.copy(fl.home); fl.state = 'idle'; }
      else { fp.x += dx / d * 3 * dt; fp.z += dz / d * 3 * dt; fl.blob.root.rotation.y = Math.atan2(dx, dz); fl.blob.pose({ y: Math.abs(Math.sin(clock * 10)) * .08 }, dt); }
    } else {
      fl.blob.pose({ z: Math.sin(clock * 2.5) * .06, arx: -.6 + Math.sin(clock * 3) * .25 }, dt);
    }
  }
  /* 實體小物件（紅塑膠圓凳、紙箱、垃圾桶）物理彈飛與自動歸位 */
  for (const pr of W.props) {
    const p = pr.root.position;
    if (pr.vy !== 0 || p.y > 0) {
      pr.vy -= 12 * dt;
      p.x += pr.vx * dt; p.y += pr.vy * dt; p.z += pr.vz * dt;
      pr.root.rotation.x += pr.vr * dt; pr.root.rotation.z += pr.vr * .7 * dt;
      if (p.y <= 0) {
        p.y = 0; pr.vx *= .55; pr.vz *= .55; pr.vr *= .5;
        pr.vy = Math.abs(pr.vy) > 1.2 ? -pr.vy * .42 : 0;
      }
    } else if (pr.restT > 0 && (pr.restT -= dt) <= 0) {
      p.copy(pr.home); pr.root.rotation.set(0, 0, 0); pr.vx = pr.vz = pr.vr = 0;
    }
    /* 朋友滑倒／衝刺撞到小物件會撞飛；若滑倒撞上垃圾桶觸發二次連環撞！ */
    if (flat(p, f) < .62 && pr.vy === 0) {
      if (G.state === 'slip' && !G.comboCrash && pr.kind === 'bin') {
        G.comboCrash = true; bumpProp(pr, f, 1.5); snd.tin(); stat('連環撞垃圾桶'); unlock('bin');
        misfortune(11, '💥 滑壘撞翻垃圾桶！', '救命怎麼還有垃圾桶！！', '#ff9f43');
      } else if (G.state === 'slip' || G.state === 'flee' || G.sprint) {
        bumpProp(pr, f, 1.1); snd.boing();
      }
    }
  }
  /* 台灣黃色垃圾車《給愛麗絲》與臭氣互動 */
  const tr = world.truck;
  if (tr.hitCd <= 0) {
    const dtTruck = flat(tr.root.position, f);
    if (dtTruck < 4.6 && (G.truckMusicCd ?? 0) <= 0) {
      G.truckMusicCd = 9;
      snd.truckTune();
      popup('🎵 給愛麗絲響起來了！', tr.root.position);
    }
    if (!calm && dtTruck < 1.35) {
      tr.hitCd = 3.5;
      dropFood(); stat('垃圾車燻臭');
      spawnSmoke(tr.root.position, '#7fb069', 6);
      snd.truckTune();
      misfortune(13, '🚛 垃圾車臭氣燻暈！', '嗚哇好臭！！別擋路啦！', '#9be564');
      friend.face('sad'); flee(tr.root.position.clone(), 2.0, 2.8);
    }
  }
  /* 行駛機車碰撞朋友：正常撞飛，或滑倒時觸發二次連環車禍！ */
  for (const r of world.riders) {
    if (r.hitCd <= 0 && flat(r.holder.position, f) < .76) {
      if (!calm) { hitByScooter(r); break; }
      else if (G.state === 'slip' && !G.comboCrash) {
        G.comboCrash = true;
        unlock('pileup'); hitByScooter(r, '💥 連環車禍！！');
        break;
      }
    }
  }
}

function scatterFlock(sp, big) {
  for (const b of birds) {
    if (b.army || (b.mode !== 'peck' && !(big && b.mode === 'hop'))) continue;
    const a = Math.atan2(b.z - sp.z, b.x - sp.x) + rnd(-.6, .6);
    if (big) { b.mode = 'fly'; b.t = rnd(2.4, 3.2); b.vx = Math.cos(a) * rnd(2.5, 4.5); b.vz = Math.sin(a) * rnd(2.5, 4.5); b.vy = rnd(3.5, 5); }
    else { b.mode = 'hop'; b.t = rnd(.5, .8); b.vx = Math.cos(a) * 1.6; b.vz = Math.sin(a) * 1.6; b.vy = 2.2; }
  }
}
function flockHome(b) {
  const sp = W.pigeonSpots[0];
  b.hx = sp.x + rnd(-1.7, 1.7); b.hz = sp.z + rnd(-.7, .9);
}
function armyGo() {
  const f = friend.root.position;
  G.army = { t: 0, hit: false };
  birds.forEach((b, k) => {
    if (!b.army) return;
    const a = k / 22 * Math.PI * 2;
    Object.assign(b, { mode: 'dive', x: f.x + Math.cos(a) * 10, y: 8 + rnd(0, 2), z: f.z + Math.sin(a) * 10 - 3, a, t: 0 });
  });
  snd.flutter(); snd.flutter();
  banner('🕊️ 鴿子大軍！', '整座廟口的鴿子都來了');
  navigator.vibrate?.([40, 30, 40, 30, 80]);
}
function armyHit() {
  const had = !!held;
  dropFood();
  if (had) { unlock('steal'); popup('🕊️ 宵夜被搶走了！', friend.root.position); }
  stat('鴿子大軍');
  misfortune(20, '🕊️ 鴿子大軍空襲！', pick(['不要啄我啦！！', '我的頭髮！！', '哪來這麼多鴿子！']), '#ffffff');
  setTimeout(() => G && !G.over && popup('💩💩💩 鳥屎雨！', friend.root.position), 500);
  friend.face('scared'); setState('stun', 2.4);
  shake = .4; flash(.3);
}
function birdsStep(dt) {
  const f = friend.root.position;
  if (G?.army) {
    G.army.t += dt;
    if (!G.army.hit && G.army.t > .75) { G.army.hit = true; if (!G.over && G.state !== 'return') armyHit(); }
    if (G.army.t > 3.4) { G.army = null; for (const b of birds) if (b.army) { b.mode = 'leave'; b.vx = rnd(-3, 3); b.vz = rnd(-3, 3); b.vy = 5; b.t = 2; } }
  }
  for (const b of birds) {
    let flap = .25, pitch = 0;
    if (b.mode === 'hide') { PG.set(b.i, 0, -9, 0, 0, 1, 0); continue; }
    if (b.mode === 'peck') {
      b.t -= dt;
      if (b.t <= 0) { b.t = rnd(.4, 1.6); b.yaw += rnd(-1.4, 1.4); }
      const step = Math.max(0, Math.sin(clock * 9 + b.i)) * .35 * dt;
      b.x += Math.sin(b.yaw) * step; b.z += Math.cos(b.yaw) * step;
      if (Math.hypot(b.x - b.hx, b.z - b.hz) > 1.1) b.yaw = Math.atan2(b.hx - b.x, b.hz - b.z);
      b.y = 0; pitch = Math.max(0, Math.sin(clock * 5 + b.i * 1.7)) * .6;
    } else if (b.mode === 'hop' || b.mode === 'fly' || b.mode === 'leave') {
      b.t -= dt; b.vy -= (b.mode === 'hop' ? 9 : 1.2) * dt;
      b.x += b.vx * dt; b.y = Math.max(0, b.y + b.vy * dt); b.z += b.vz * dt;
      b.yaw = Math.atan2(b.vx, b.vz); flap = Math.sin(clock * 38 + b.i);
      if (b.t <= 0) {
        if (b.mode === 'hop') { b.mode = 'peck'; b.y = 0; }
        else if (b.mode === 'leave') b.mode = 'hide';
        else { b.mode = 'back'; flockHome(b); }
      }
    } else if (b.mode === 'back') {
      const dx = b.hx - b.x, dz = b.hz - b.z, d = Math.hypot(dx, dz);
      b.x += dx / (d || 1) * Math.min(d, 4 * dt); b.z += dz / (d || 1) * Math.min(d, 4 * dt);
      b.y = Math.max(0, Math.min(b.y, d * .9)); b.yaw = Math.atan2(dx, dz); flap = Math.sin(clock * 34 + b.i);
      if (d < .05) { b.mode = 'peck'; b.y = 0; b.t = rnd(.3, 1); }
    } else if (b.mode === 'dive' || b.mode === 'orbit') {
      b.a += dt * 3.2;
      const r = .55 + (b.i % 3) * .22, tx = f.x + Math.cos(b.a) * r, tz = f.z + Math.sin(b.a) * r, ty = 1.35 + (b.i % 4) * .22 + Math.sin(clock * 6 + b.i) * .12;
      const k = Math.min(1, dt * (b.mode === 'dive' ? 3.5 : 10));
      b.x += (tx - b.x) * k; b.y += (ty - b.y) * k; b.z += (tz - b.z) * k;
      b.yaw = b.a + Math.PI; flap = Math.sin(clock * 40 + b.i); pitch = .3;
      if (b.mode === 'dive' && Math.hypot(tx - b.x, tz - b.z) < .6) b.mode = 'orbit';
    }
    PG.set(b.i, b.x, b.y, b.z, b.yaw, flap, 1.35, pitch);
  }
  PG.done();
}
function resetBirds() {
  for (const b of birds) {
    if (b.army) { b.mode = 'hide'; continue; }
    flockHome(b); Object.assign(b, { mode: 'peck', x: b.hx, z: b.hz, y: 0, t: rnd(0, 1), yaw: rnd(0, 6.28) });
  }
}

function stepIntro(dt) {
  if (!intro) return;
  intro.t += dt;
  const t = intro.t;
  if (t >= .12 && intro.step < 1) { intro.step = 1; $('bub1').classList.add('show'); snd.msgPop(false); }
  if (t >= .85 && intro.step < 2) { intro.step = 2; $('bub2').classList.add('show'); snd.msgPop(false); }
  if (t >= 1.65 && intro.step < 3) { intro.step = 3; $('bub3').classList.add('show'); snd.msgPop(true); navigator.vibrate?.(35); }
  if (t >= 2.35 && intro.step < 4) { intro.step = 4; $('curseStamp').classList.add('show'); snd.stamp(); flash(.45); navigator.vibrate?.([40, 30, 60]); }
  if (t >= 3.45) finishIntro();
}
function finishIntro() {
  if (!intro) return;
  intro = null;
  $('introOverlay').hidden = true;
  reset();
  /* 鏡頭從高空俯衝鎖定放鳥朋友 */
  view.zoom = 1.65;
  G.swoopT = .85;
  snd.music(true);
}

let clock = 0;
function update(dt) {
  if (paused) return;
  if (intro) { stepIntro(dt); return; }
  if (hitstop > 0) { hitstop -= dt; return; }
  if (slowMo > 0) { slowMo = Math.max(0, slowMo - dt); dt *= .26; if (slowMo === 0) $('finisherBanner').hidden = true; }
  clock += dt;
  if (!G) return;
  if (!G.over) {
    if (G.tut && G.state !== 'return') tutStep(dt);
    else if (G.state !== 'return') {
      G.time -= dt;
      G.grudge = Math.min(GRUDGE_MAX, G.grudge + GRUDGE_RATE * (G.rush ? 1.7 : 1) * (rule('rage') ? 1.6 : 1) * dt);
      const ph = ROUND - G.time >= 80 ? 2 : ROUND - G.time >= 40 ? 1 : 0;
      if (ph > G.ph) phaseTo(ph);
      if (!G.paraded && ROUND - G.time >= 58) paradeStart();
      if (['walk', 'eat', 'look', 'dance', 'phone'].includes(G.state)) G.joy = Math.min(100, G.joy + JOY_RATE * (G.night === 'typhoon' ? 1.35 : 1) * (rule('rage') ? 1.4 : 1) * dt);
    }
    G.chainT -= dt;
    if (G.chainT <= 0 && $('combo').textContent) $('combo').textContent = '';
    if (G.wet > 0) G.wet -= dt;
    if (G.pokeCd > 0) G.pokeCd -= dt;
    if (G.truckMusicCd > 0) G.truckMusicCd -= dt;
    if (G.heldT > 0 && (G.heldT -= dt) <= 0 && held) { friend.body.remove(held); held = null; }
    if (G.char > 0) {
      if ((G.smokeT -= dt) <= 0) { G.smokeT = .28; spawnSmoke(new T.Vector3(friend.root.position.x, 1.5, friend.root.position.z), '#3b3e47', 2); }
      if ((G.char -= dt) <= 0) { friend.skin.color.set('#ffffff'); afro.visible = false; }
    }
    if (G.swoopT > 0) {
      G.swoopT = Math.max(0, G.swoopT - dt);
      view.zoom += (.85 - view.zoom) * Math.min(1, dt * 6);
    }
    /* 開局前 6 秒地面引導圈 */
    if (!G.guided && G.guideT > 0) {
      G.guideT -= dt;
      const gp = G.path[Math.min(2, G.path.length - 1)] || friend.root.position;
      guideRing.root.position.set(gp.x, .04, gp.z);
      guideRing.outer.scale.setScalar(1 + Math.sin(clock * 7) * .16);
      guideRing.label.position.y = 1.05 + Math.sin(clock * 6) * .14;
      guideRing.root.visible = G.guideT > 0;
    } else guideRing.root.visible = false;
    const stage = G.mad >= 85 ? 3 : G.mad >= 60 ? 2 : G.mad >= 30 ? 1 : 0;
    if (stage > G.stage && G.state !== 'return') { G.stage = stage; feed(`📱 ${who}：${MODE_SAY[modeKey] && Math.random() < .5 ? MODE_SAY[modeKey].msg[stage - 1] : pick(BREAK_MSG[stage])}`); }
    friendStep(dt);
    thingsStep(dt);
    paradeStep(dt);
    tipStep(dt);
    if (G.state !== 'return') {
      if (G.mad >= 100) giveUp();
      else if (G.joy >= 100) finish(false, 'joy');
      else if (G.time <= 0) finish(false, 'time');
    }
  } else if (G.endT > 0 && (G.endT -= dt) <= 0) {
    $('endTitle').textContent = G.win ? END_TITLE[G.endKind || 'sorry'] : G.why === 'mrt' ? '他搭捷運跑了' : '他跑回家了';
    $('endMsg').textContent = G.win ? `${who}：「${END_LINE[G.endKind || 'sorry']}」`
      : G.why === 'mrt' ? `${who}：「捷運來了，我先回家嘍～」`
      : G.why === 'joy' ? `${who}：「今天逛超爽～啊忘了跟你約」` : `${who}：「太晚了，我先回家嘍」`;
    $('reportTime').textContent = `${who}（${MODES[modeKey].name}）· ${G.usedSec}秒`;
    const entries = Object.entries(G.stats);
    $('reportList').innerHTML = entries.length
      ? entries.map(([k, v]) => `<li>${k} ×${v}</li>`).join('')
      : '<li>平安無事逛整街…</li>';
    $('billTitle').innerHTML = UI.receipt + (G.win ? ' 他要請你' : ' 他欠你的（先記帳）');
    $('billTotal').textContent = 'NT$ ' + G.debt.toLocaleString();
    $('billList').innerHTML = Object.entries(G.owed).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<li>${k} ×${v}</li>`).join('') || '<li>一份都沒有…</li>';
    $('endText').textContent = `衰事 ${G.hits} 件　・　最長連鎖 ×${G.best}`;
    if (G.daily) {
      dailyRec.plays++;
      const nb = G.debt > dailyRec.best; if (nb) dailyRec.best = G.debt;
      try { localStorage.setItem('fnDaily', JSON.stringify(dailyRec)); } catch {}
      $('dailyLine').hidden = false;
      $('dailyLine').textContent = `今日挑戰「${today.name}」` + (nb ? `新紀錄 NT$ ${G.debt.toLocaleString()}` : `最佳 NT$ ${dailyRec.best.toLocaleString()}`);
    } else $('dailyLine').hidden = true;
    const record = G.debt > best;
    if (record) { best = G.debt; rec.best = best; recSave(); }
    $('bestLine').innerHTML = UI.trophy + (record ? ' 破紀錄！史上欠最多的一次' : ` 最高紀錄 NT$ ${best.toLocaleString()}`);
    $('dexLine').innerHTML = UI.book + ` 天譴圖鑑 ${dex.size}／${DEX.length}` + (G.fresh.length ? `　新收：${G.fresh.map(id => DEX.find(d => d[0] === id)[1]).join('、')}` : '');
    { const it = SHOP[Math.floor(Math.random() * SHOP.length)]; $('shopCard').href = it.u; $('shopImg').src = it.i; $('shopKind').textContent = it.k; $('shopLine').textContent = it.t; }
    $('end').hidden = false;
  }
  birdsStep(dt);
  if (G.sayT > 0 && (G.sayT -= dt) <= 0) $('say').textContent = '';
}
function phaseTo(ph) {
  G.ph = ph;
  if (ph === 1 && G.night === 'typhoon') {
    banner('🌀 風雨變大了', `${who}越逛越開心，快整他`);
  } else if (ph === 1) {
    G.drizzle = true; rainField.visible = true; snd.rain();
    banner('🌧️ 下雨了！', '整條街都濕：香蕉滑更遠、變電箱一點就漏電');
    feed(`📸 ${who} 限動：「下雨也要逛😎」`, true);
  } else {
    G.drizzle = G.night === 'typhoon'; G.rush = true; rainField.visible = G.drizzle;
    banner('⏰ 最後 40 秒！', `${who}要去搭捷運，攔住他！`);
    say('我差不多要回家了～', 2);
    if (['walk', 'look', 'dance'].includes(G.state)) wander();
    snd.music(true, true);
  }
}
const END_LINE = { kneel: '對不起！這頓我請，以後絕對不放鳥了…', sorry: '我以後不會再放鳥了…', meh: '好啦好啦…下次會準時啦' };
const END_TITLE = { kneel: '他跪下來道歉了！', sorry: '他認錯了！', meh: '他勉強認錯' };
/* 中段事件：廟口遶境，他跑去看熱鬧，鞭炮免費 */
const palanquin = W.makePalanquin(); scene.add(palanquin);
const PARADE_LEN = 14;
function paradeStart() {
  G.paraded = true; G.paradeT = PARADE_LEN;
  palanquin.visible = true; palanquin.position.set(W.cellX(10), 0, W.cellZ(21)); palanquin.rotation.y = Math.PI / 2;
  for (const fn of W.furnaces) fn.cd = 0;
  banner('🏮 廟口遶境來了！', `${who}跑去看熱鬧，金爐鞭炮免費放`);
  snd.cracker(); snd.gong(); snd.music(true, 'parade');
  feed(`📸 ${who} 限動：「遶境耶！好熱鬧🙏」`, true);
  if (!busy() && G.state !== 'trapped') {
    G.shop = null; G.toMRT = false; G.toParade = true; G.sprint = false;
    G.path = findPath(cellOf(friend.root.position), { c: 18, r: 19 });
    G.speed = 2.8 * MODES[modeKey].speedMul;
    say('哇～遶境耶！', 1.6); setState('walk');
  }
}
function paradeStep(dt) {
  if (!(G.paradeT > 0)) { palanquin.visible = false; return; }
  G.paradeT -= dt;
  const k = 1 - G.paradeT / PARADE_LEN;
  palanquin.position.x = W.cellX(10) + k * (W.cellX(26) - W.cellX(10));
  palanquin.position.y = Math.abs(Math.sin(clock * 7)) * .08;
  palanquin.rotation.z = Math.sin(clock * 3.5) * .06;
  const f = friend.root.position;
  if ((G.paradeHitCd -= dt) <= 0 && flat(palanquin.position, f) < 1.1 && !busy() && G.state !== 'return') {
    G.paradeHitCd = 3; stat('被神轎撞到'); snd.hit(); snd.gong();
    misfortune(14, '🏮 被神轎撞飛！', '神明恕罪啊！！', '#ff4d4d');
    friend.face('dizzy'); flee(palanquin.position.clone(), 1.8, 3);
  }
  if (G.paradeT <= 0) { palanquin.visible = false; if (!G.over) snd.music(true, !!G.rush); if (G.state === 'look' && G.toParade) wander(); G.toParade = false; }
}
function giveUp() {
  things.filter(t => t.type !== 'food').forEach(drop);
  dropFood(); G.wet = 0; G.drizzle = false; rainField.visible = false;
  G.path = []; G.speed = 0; G.downT = 2.6; setState('return');
  G.paradeT = 0; palanquin.visible = false; $('phase').hidden = true;
  G.endKind = G.debt >= 12000 ? 'kneel' : G.debt >= 4000 ? 'sorry' : 'meh';
  friend.face(G.endKind === 'meh' ? 'sad' : 'cry'); view.follow = true;
  if (G.endKind === 'kneel') { friend.root.rotation.y = 0; G.downT = 3.2; }
  say(END_LINE[G.endKind], 99);
  $('combo').textContent = '他投降了！';
  $('finisherBanner').hidden = false;
  slowMo = .68; punch = 1;
  snd.finisher(); snd.combo(8);
  if (G.endKind === 'kneel') snd.gong();
  if (G.endKind !== 'meh') setTimeout(snd.cry, 700);
  navigator.vibrate?.([60, 40, 90]);
}

function finish(win, why) {
  if (G.over) return;
  G.over = true; G.win = win; G.why = why;
  snd.music(false);
  win ? (G.endKind === 'kneel' ? snd.winBig() : snd.win()) : snd.lose();
  if (!win) setState('wait', 99);
  if (win) { G.score += Math.round(G.time * 50); world.you.face('happy'); }
  G.usedSec = Math.round(ROUND - Math.max(0, G.time));
  G.endT = win ? 1.6 : 1.3;
}

function reset() {
  for (const t of [...things]) drop(t);
  for (const s of W.stalls) s.closed = 0;
  for (const d of W.drains) d.cd = 0;
  for (const u of W.acUnits) { u.cd = 0; u.shakeT = 0; u.unit.position.x = 0; }
  for (const fn of W.furnaces) fn.cd = 0;
  for (const tf of W.transformers) tf.cd = 0;
  for (const a of W.ambushSpots) a.cd = 0;
  for (const pt of W.pits) { pt.cd = 0; pt.open = 0; pt.plate.position.x = 0; pt.plate.rotation.z = 0; }
  for (const sp of W.pigeonSpots) sp.cd = 0;
  resetBirds(); rainField.visible = false; palanquin.visible = false; stars.visible = false;
  for (const fl of W.flyers) { fl.cd = 0; fl.state = 'idle'; fl.t = 0; fl.blob.root.position.copy(fl.home); }
  for (const pr of W.props) { pr.root.position.copy(pr.home); pr.root.rotation.set(0, 0, 0); pr.vx = pr.vy = pr.vz = pr.vr = pr.restT = 0; }
  for (const r of world.riders) { r.hitCd = 0; r.honkT = 0; r.v = r.baseV; }
  world.truck.brakeT = 0; world.truck.boostT = 0; world.truck.hitCd = 0;
  if (held) { friend.body.remove(held); held = null; }
  paused = false; hitstop = 0; slowMo = 0;
  $('pauseOverlay').hidden = true;
  $('finisherBanner').hidden = true;
  $('pause').innerHTML = UI.pause;
  afro.visible = false; phoneMesh.visible = false; aimArc.root.visible = false;
  friend.skin.color.set('#ffffff'); friend.face('happy'); world.you.face('sad');
  G = {
    joy: 0, mad: 0, grudge: 6, time: ROUND, chain: 0, chainT: 0, best: 0, score: 0, hits: 0, casts: 0,
    wet: 0, char: 0, smokeT: 0, limp: 0, splatT: 0, heldT: 0, pokeCd: 0, truckMusicCd: 0, endT: 0, flyH: 1,
    swoopT: 0, guideT: 6.5, guided: false, comboCrash: false, stats: {},
    toMRT: false, toParade: false, paraded: false, paradeT: 0, paradeHitCd: 0, endKind: null, daily: dailyMode ? today.id : null, tut: 0, tutT: 0, tipCd: 4, tipN: {}, night: 'normal', storm: 0, dex: [], fresh: [], slips: 0, recent: [], lastStat: null, ph: 0, drizzle: false, rush: false, army: null, phase: 0, sayT: 0, debt: 0, owed: {}, stage: 0, path: [], shop: null, last: null, sprint: false, over: false,
  };
  /* 起點：第一次玩固定在廟前（教學用），之後在街上隨機找一格，離捷運站、橋下遠一點 */
  { let spawn = pos(18, 19);
    if (tutDone) {
      const ok = allFree.filter(c => { const p = pos(c.c, c.r); return flat(p, pos(W.MRT.c, W.MRT.r)) > 14 && flat(p, pos(W.HOME.c, W.HOME.r)) > 8; });
      if (ok.length) { const c = pick(ok); spawn = pos(c.c, c.r); }
    }
    friend.root.position.copy(spawn); }
  friend.root.rotation.y = Math.random() * Math.PI * 2;
  Object.assign(view, { x: friend.root.position.x, z: friend.root.position.z, zoom: .85, follow: true });
  wander();
  splat.visible = false;
  dealHand(!tutDone || G.daily === 'banana');
  $('phase').hidden = true; $('dexStamp').hidden = true; $('coach').hidden = true;
  $('combo').textContent = ''; $('end').hidden = true; $('mini').hidden = false; $('owe').hidden = false;
  $('owe').querySelector('b').textContent = '0'; $('feed').replaceChildren();
  $('nm').textContent = who;
  say('再五分鐘就到～', 2.2);
  hint(hand.find(c => c.id === selected).tip); hintLock = 4;
  rainField.material.opacity = .4;
  if (!tutDone) tutSet(1);
  else {
    if (G.daily ? G.daily === 'storm' : Math.random() < .3) {
      G.night = 'typhoon'; G.drizzle = true; rainField.visible = true; rainField.material.opacity = .6;
      banner('🌀 今晚颱風夜', '整晚都在下雨，他全身濕透，但爽度漲得比較快');
      say('颱風天也要逛夜市～', 2.2);
    }
    const m = MODES[modeKey];
    const g0 = G; setTimeout(() => G === g0 && !G.over && feed(`${m.name}的弱點：${m.tag}`), 1500);
    if (G.daily) setTimeout(() => G === g0 && !G.over && banner(`今日挑戰：${today.name}`, today.tip), G.night === 'typhoon' && G.daily !== 'storm' ? 2600 : 300);
  }
}
/* 開場 LINE 對話：每次抽一組。{n}＝朋友名字 */
const CHATS = [
  { me: '你在哪？我都點好餐了…', him: '塞車啦再五分鐘！真的快到了！', ig: '夜市排隊好爽喔 🧋🍗' },
  { me: '說好七點的，現在幾點了？', him: '我剛出門！你先點，我馬上到～', ig: '路上遇到網美咖啡廳，先拍一下 ☕' },
  { me: '我已經在門口站二十分鐘了', him: '欸欸我在洗澡，等我一下下', ig: '洗完澡的我，今天也是個清爽的人 🚿' },
  { me: '你人呢？菜都涼了喔', him: '我睡過頭了啦對不起！！', ig: '午覺睡好睡滿，精神超好 😴' },
  { me: '所以你到底來不來？', him: '來啊來啊，我在路上了（其實還在家）', ig: '今天的耍廢日記 🛋️' },
  { me: '大家都到齊了，就差你', him: '我手機沒電了，借別人手機傳的', ig: '新買的遊戲太好玩了！ 🎮' },
  { me: '我幫你占了位子欸', him: '臨時有事…下次一定！', ig: '跟別人去吃飯囉～好滿足 🍜' },
  { me: '你說五分鐘，那是兩小時前', him: '我在找停車位啦快好了', ig: '路邊小貓好可愛 🐱' },
  { me: '已讀不回是怎樣？', him: '剛剛在開會沒看到！我馬上去！', ig: '下班後的小確幸 🍻' },
  { me: '你不會又要放我鳥吧？', him: '怎麼可能！我人在捷運上了', ig: '今天的天空好美 🌇' },
  { me: '約好的珍奶我先幫你點了', him: '我快到了…應該啦…', ig: '買了新鞋，等不及穿出門 👟' },
];
let lastChat = -1;
function pickChat() {
  let i; do { i = Math.floor(Math.random() * CHATS.length); } while (i === lastChat && CHATS.length > 1);
  lastChat = i; const c = CHATS[i], t = n => 19 + Math.floor(Math.random() * 2) + ':' + String(Math.floor(Math.random() * 50) + 5).padStart(2, '0');
  const t1 = t(), t2 = t();
  $('bub1').innerHTML = `${c.me}<small>已讀 ${t1}</small>`;
  $('bub2').innerHTML = `${c.him}<small>${t2}</small>`;
  $('bub3').innerHTML = `📸 <span id="igWho"></span> 剛發佈限動：「${c.ig}」`;
}
function start() {
  snd.init(); snd.tap();
  who = $('who').value.trim() || '阿明';
  modeKey = pickKey === 'rand' ? pick(MODE_KEYS.filter(k => k !== lastMode)) : pickKey; lastMode = modeKey; applyLook(modeKey);
  $('title').hidden = true;
  $('chatTitle').textContent = who;
  pickChat(); $('igWho').textContent = who;
  for (const id of ['bub1', 'bub2', 'bub3', 'curseStamp']) $(id).classList.remove('show');
  $('introOverlay').hidden = false;
  intro = { t: 0, step: 0 };
}
$('introOverlay').onclick = () => { snd.tap(); finishIntro(); };
/* ---------- 操作 ---------- */
const ray = new T.Raycaster(), ground = new T.Plane(new T.Vector3(0, 1, 0), 0);
const cursor = new T.Mesh(new T.RingGeometry(.36, .46, 4, 1, Math.PI / 4), new T.MeshBasicMaterial({ color: '#ffa24a', transparent: true, depthWrite: false, depthTest: false }));
cursor.rotation.x = -Math.PI / 2; cursor.visible = false; cursor.renderOrder = 6; scene.add(cursor);
let cursorT = 0;
function pointAt(x, y, height = 0) {
  const b = canvas.getBoundingClientRect();
  ray.setFromCamera(new T.Vector2((x - b.left) / b.width * 2 - 1, -(y - b.top) / b.height * 2 + 1), camera);
  ground.constant = -height;
  return ray.ray.intersectPlane(ground, new T.Vector3());
}
const touches = new Map();
let dragged = false, aiming = false, aimPt = null, holdTimer = null;
function updateAimArc(p) {
  if (!p) { aimArc.root.visible = false; return; }
  aimPt = p;
  aimArc.root.visible = true;
  aimArc.ring.position.set(p.x, .05, p.z);
  const startP = new T.Vector3(view.x, 5.5, view.z + 3.2);
  for (let i = 0; i < aimArc.beads.length; i++) {
    const u = (i + .5) / aimArc.beads.length;
    const x = startP.x + (p.x - startP.x) * u;
    const z = startP.z + (p.z - startP.z) * u;
    const y = startP.y * (1 - u) + Math.sin(u * Math.PI) * 2.2;
    aimArc.beads[i].position.set(x, Math.max(.08, y), z);
  }
}
canvas.addEventListener('pointerdown', e => {
  e.preventDefault();
  canvas.setPointerCapture?.(e.pointerId);
  clearTimeout(holdTimer);
  if (!touches.size) { dragged = false; aiming = false; } else { dragged = true; aiming = false; aimArc.root.visible = false; }
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
  if (touches.size === 1 && G && !G.over && ['banana', 'dog'].includes(selected)) {
    const sx = e.clientX, sy = e.clientY;
    holdTimer = setTimeout(() => {
      if (touches.size === 1 && !dragged && G && !G.over) {
        aiming = true;
        updateAimArc(pointAt(sx, sy));
        navigator.vibrate?.(15);
      }
    }, 240);
  }
});
canvas.addEventListener('pointermove', e => {
  const t = touches.get(e.pointerId);
  if (!t || !G) return;
  const px = t.x, py = t.y;
  t.x = e.clientX; t.y = e.clientY;
  if (touches.size > 1) {
    clearTimeout(holdTimer); aiming = false; aimArc.root.visible = false;
    const [a, b] = [...touches.values()];
    const o = a === t ? b : a;
    const before = Math.hypot(px - o.x, py - o.y), after = Math.hypot(t.x - o.x, t.y - o.y);
    if (before > 10 && after > 10) view.zoom = clamp(view.zoom * before / after, .55, 1.9);
    return;
  }
  if (aiming) { updateAimArc(pointAt(t.x, t.y)); return; }
  if (!dragged && Math.hypot(t.x - t.sx, t.y - t.sy) < 12) return;
  clearTimeout(holdTimer);
  dragged = true; view.follow = false;
  const a = pointAt(px, py), b = pointAt(t.x, t.y);
  if (a && b) { view.x += a.x - b.x; view.z += a.z - b.z; placeCamera(); }
});
function release(e) {
  clearTimeout(holdTimer);
  const t = touches.get(e.pointerId);
  touches.delete(e.pointerId);
  if (aiming) {
    aiming = false; aimArc.root.visible = false;
    if (e.type === 'pointerup' && aimPt && G && !G.over) {
      if (cast(selected, aimPt, true)) {
        const c = cellOf(aimPt);
        cursor.position.copy(pos(c.c, c.r)).setY(.04); cursorT = .35; cursor.visible = true;
      }
    }
    return;
  }
  if (!t || dragged || e.type !== 'pointerup' || !G || G.over) return;
  const p = pointAt(t.x, t.y);
  if (p && cast(selected, p, false, pointAt(t.x, t.y, .9))) {
    const c = cellOf(p);
    cursor.position.copy(pos(c.c, c.r)).setY(.04); cursorT = .35; cursor.visible = true;
  }
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('wheel', e => { e.preventDefault(); view.zoom = clamp(view.zoom * (1 + Math.sign(e.deltaY) * .1), .55, 1.9); }, { passive: false });
$('find').onclick = follow;
$('arrow').onclick = follow;
const mini = $('mini'), mg = mini.getContext('2d');
mini.width = mini.height = world.map.width;
function miniGo(e) {
  e.preventDefault();
  const b = mini.getBoundingClientRect();
  view.follow = false;
  view.x = (e.clientX - b.left) / b.width * W.N - HALF;
  view.z = (e.clientY - b.top) / b.height * W.N - HALF;
}
mini.addEventListener('pointerdown', e => { mini.setPointerCapture?.(e.pointerId); miniGo(e); });
mini.addEventListener('pointermove', e => { if (e.buttons) miniGo(e); });
function drawMini() {
  const s = mini.width / W.N, dot = (p, color, r) => { mg.fillStyle = color; mg.beginPath(); mg.arc((p.x + HALF) * s, (p.z + HALF) * s, r, 0, 7); mg.fill(); };
  mg.drawImage(world.map, 0, 0);
  for (const t of things) {
    const color = { banana: '#e8b800', dog: '#a0602a', cloud: '#4a5580' }[t.type];
    if (color) dot(t.obj.position, color, 3);
  }
  for (const t of things) if (t.type === 'closed') { mg.fillStyle = '#d0102a'; mg.fillRect((t.stall.x + HALF) * s - 4, (t.stall.z + HALF) * s - 2, 8, 4); }
  dot(friend.root.position, '#e0203a', 6); dot(friend.root.position, '#fff', 3.5);
  const w = 11 * view.zoom * s, h = w / Math.max(.5, camera.aspect);
  mg.strokeStyle = '#222'; mg.lineWidth = 2; mg.strokeRect((view.x + HALF) * s - w / 2, (view.z + HALF) * s - h / 2, w, h);
}
const PAN = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') { if (e.key === 'Enter') start(); return; }
  const c = hand[Number(e.key) - 1];
  if (c) choose(c);
  if (PAN[e.key]) { view.follow = false; view.x += PAN[e.key][0] * 1.5; view.z += PAN[e.key][1] * 1.5; }
  if (e.key === ' ') { e.preventDefault(); follow(); }
});
$('begin').onclick = start;
function showDex() {
  snd.tap();
  $('dexList').innerHTML = DEX.map(([id, name, how]) => dex.has(id)
    ? `<li class="got"><b>${name}</b><small>${how}</small></li>`
    : `<li><b>？？？</b><small>${how}</small></li>`).join('');
  $('dexCount').textContent = `${dex.size}／${DEX.length}`;
  $('dexSheet').hidden = false;
}
$('dexBtn').onclick = showDex;
$('dailyBtn').lastChild.textContent = `今日挑戰：${today.name}`;
$('dailyBtn').onclick = () => { dailyMode = true; start(); };
$('begin').addEventListener('click', () => { dailyMode = false; }, true);
function shareCard() {
  if (!G) return;
  snd.tap();
  const CW = 720, CH = 1000, cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
  const x = cv.getContext('2d'), F = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
  const box = (l, t, w, hh, r, fill, stroke, lw = 0) => { x.beginPath(); x.roundRect(l, t, w, hh, r); x.fillStyle = fill; x.fill(); if (stroke) { x.lineWidth = lw; x.strokeStyle = stroke; x.stroke(); } };
  x.fillStyle = '#1f2a32'; x.fillRect(0, 0, CW, CH);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#e0563a'; x.font = `900 58px ${F}`; x.fillText('你不來我就給你詛咒', CW / 2, 98);
  x.fillStyle = '#fff3d6'; x.fillText('你不來我就給你詛咒', CW / 2, 92);
  x.fillStyle = '#ffb199'; x.font = `900 40px ${F}`; x.fillText($('endTitle').textContent, CW / 2, 172);
  box(70, 212, 580, 78, 22, '#fff');
  x.fillStyle = '#26323b'; x.font = `700 26px ${F}`; x.fillText($('endMsg').textContent, CW / 2, 251, 540);
  box(50, 320, 620, 560, 26, '#fff8ec', '#e0563a', 6);
  x.textAlign = 'left'; x.fillStyle = '#c92a2a'; x.font = `900 30px ${F}`; x.fillText('今日天譴戰報', 86, 370);
  x.textAlign = 'right'; x.fillStyle = '#7a2e0e'; x.font = `700 22px ${F}`; x.fillText(`${who}（${MODES[modeKey].name}）`, 634, 370);
  x.textAlign = 'left'; x.font = `900 22px ${F}`;
  const stats = Object.entries(G.stats).slice(0, 6);
  stats.forEach(([k, v], i) => { const cx = 86 + (i % 2) * 280, cy = 418 + Math.floor(i / 2) * 42; box(cx, cy - 17, 262, 34, 17, '#ffe8cc'); x.fillStyle = '#7a2e0e'; x.fillText(`${k} ×${v}`, cx + 14, cy, 236); });
  const by = 430 + Math.ceil(Math.max(1, stats.length) / 2) * 42;
  x.strokeStyle = '#e0b89a'; x.setLineDash([8, 8]); x.lineWidth = 2; x.beginPath(); x.moveTo(86, by); x.lineTo(634, by); x.stroke(); x.setLineDash([]);
  x.fillStyle = '#26323b'; x.font = `900 28px ${F}`; x.fillText(G.win ? '他要請你' : '他欠你的', 86, by + 46);
  x.textAlign = 'right'; x.fillStyle = '#c92a2a'; x.font = `900 46px ${F}`; x.fillText('NT$ ' + G.debt.toLocaleString(), 634, by + 46);
  x.textAlign = 'left'; x.font = `700 23px ${F}`; x.fillStyle = '#5a3a1a';
  Object.entries(G.owed).sort((a, b) => b[1] - a[1]).slice(0, 6).forEach(([k, v], i) => x.fillText(`${k} ×${v}`, 86 + (i % 2) * 280, by + 100 + Math.floor(i / 2) * 38, 260));
  x.save(); x.translate(470, 830); x.rotate(-.08);
  x.strokeStyle = '#d62828'; x.lineWidth = 5; x.strokeRect(-150, -30, 300, 60);
  x.fillStyle = '#d62828'; x.textAlign = 'center'; x.font = `900 30px ${F}`; x.fillText('你不來我就詛咒你', 0, 2);
  x.restore();
  x.textAlign = 'center'; x.fillStyle = '#c3d4dc'; x.font = `700 24px ${F}`;
  x.fillText(`衰事 ${G.hits} 件・最長連鎖 ×${G.best}`, CW / 2, 932);
  const r = Math.max(0, Math.round(G.debt)), link = 'https://play.sunnu.co/s/fangniao/' + (r > 0 ? '?r=' + r : '');
  x.fillStyle = '#ffd23f'; x.font = `900 24px ${F}`; x.fillText('換你整他 → play.sunnu.co/s/fangniao', CW / 2, 972);
  const text = (r > 0 ? `我讓${who}欠我 NT$ ${r.toLocaleString()}，你能讓他欠更多嗎？` : `${who}又放我鳥，快來幫我詛咒他！`) + '\n' + link;
  cv.toBlob(async blob => {
    if (!blob) return;
    const name = '你不來我就給你詛咒戰報.png', file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], text }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    if (navigator.share) {
      try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }, 'image/png');
}
$('shareBtn').onclick = shareCard;
$('dexBtn2').onclick = showDex;
$('dexClose').onclick = () => { snd.tap(); $('dexSheet').hidden = true; };
/* 換下一局就換場景：記下名字與要不要直接開始，再重新載入 */
function nextScene(auto) {
  try { sessionStorage.setItem('fnNext', JSON.stringify({ who: $('who').value, auto })); } catch {}
  $('moving').hidden = false;
  setTimeout(() => location.reload(), 60);
}
const SHOP = [
  { k: '冷門短T', t: '把詛咒穿出門', i: 'shop_tee.webp', u: 'https://www.sunnu.co/products/%E5%86%B7%E9%96%80%E7%9F%ADt-%E4%BD%A0%E4%B8%8D%E4%BE%86%E6%88%91%E5%B0%B1%E7%B5%A6%E4%BD%A0%E8%A9%9B%E5%92%92' },
  { k: '詛咒燈箱', t: '把詛咒點亮', i: 'shop_lamp.webp', u: 'https://www.sunnu.co/products/%E4%BD%A0%E4%B8%8D%E4%BE%86%E6%88%91%E5%B0%B1%E7%B5%A6%E4%BD%A0%E8%A9%9B%E5%92%92%E7%87%88%E7%AE%B1' },
];
$('again').onclick = () => { snd.tap(); nextScene(true); };
$('home').onclick = () => { if (!$('title').hidden) return; snd.tap(); nextScene(false); };
$('restart').onclick = () => { if ($('title').hidden) { snd.tap(); reset(); snd.music(true); } };
let muted = false;
try { muted = localStorage.getItem('fnMute') === '1'; } catch {}
function applyMute() {
  snd.mute(muted); $('mute').innerHTML = muted ? UI.mute : UI.sound; $('mute').setAttribute('aria-label', muted ? '打開聲音' : '關掉聲音');
}
applyMute();
$('mute').onclick = () => { muted = !muted; applyMute(); try { localStorage.setItem('fnMute', muted ? '1' : '0'); } catch {} };

/* 暫停與切到背景自動停音樂／停時間 */
/* 在地圖裡開啟時：暫停選單多一顆「回地圖」；遊戲進行中通知地圖把外面的按鈕藏起來 */
if (window.parent !== window) {
  $('leave').hidden = false;
  $('leave').onclick = () => parent.postMessage({ sunnuFnExit: 1 }, '*');
  let lastPlaying = null;
  setInterval(() => { const p = $('title').hidden && $('end').hidden; if (p !== lastPlaying) { lastPlaying = p; parent.postMessage({ sunnuFnPlaying: p }, '*'); } }, 250);
}
function setPaused(v) {
  if (!G || G.over) return;
  paused = v;
  $('pauseOverlay').hidden = !v;
  $('pause').innerHTML = v ? UI.play : UI.pause;
  $('pause').setAttribute('aria-label', v ? '繼續遊戲' : '暫停遊戲');
  snd.music(!v, G.paradeT > 0 ? 'parade' : G.mad >= 65);
}
$('pause').innerHTML = UI.pause;
$('pause').onclick = () => { snd.tap(); setPaused(!paused); };
$('resume').onclick = () => { snd.tap(); setPaused(false); };
document.addEventListener('visibilitychange', () => {
  if (document.hidden && G && !G.over && !paused) setPaused(true);
});
window.addEventListener('blur', () => {
  if (G && !G.over && !paused) setPaused(true);
});

/* ---------- 畫 ---------- */
function paint(dt) {
  const f = friend.root.position;
  halo.position.set(f.x, .02, f.z);
  spot.position.set(f.x, .035, f.z);
  gloom.root.visible = !!G && !G.over && G.mad >= 60 && G.state !== 'return';
  if (gloom.root.visible) gloom.rain.position.y = -(clock * 1.6 % .3);
  cursorT -= dt; if (cursorT <= 0) cursor.visible = false;
  world.you.pose({ z: Math.sin(clock * 1.7) * .07, alz: G?.over && G.win ? -2.4 : 0, arz: G?.over && G.win ? 2.4 : 0 }, dt);
  /* 黃點：他接下來要走的路 */
  let n = 0;
  if (G && !G.over && (G.state === 'walk' || G.state === 'flee')) {
    let a = f.clone(), carry = .6 - (clock * .8) % .45;
    for (const b of G.path) {
      const d = flat(a, b);
      while (carry < d && n < dots.length) { dots[n].position.lerpVectors(a, b, carry / d).setY(.025); dots[n++].visible = true; carry += .45; }
      carry -= d; a = b;
    }
  }
  for (; n < dots.length; n++) dots[n].visible = false;
  goal.visible = !!(G && !G.over && G.state === 'walk' && (G.shop || G.toMRT));
  if (goal.visible) {
    const gp = G.shop || { x: W.cellX(W.MRT.c), z: W.cellZ(0) + .3 };
    goal.position.set(gp.x, 2.7 + Math.sin(clock * 6) * .12, gp.z - .3);
  }
  if (G) {
    $('joy').querySelector('i').style.width = G.joy + '%';
    $('mad').querySelector('i').style.width = G.mad + '%';
    const left = Math.ceil(Math.max(0, G.time));
    $('time').textContent = left; $('time').classList.toggle('low', left <= 15);
    [...$('grudge').children].forEach((el, i) => el.classList.toggle('on', i < Math.floor(G.grudge)));
    cardEls.forEach((el, i) => {
      const c = CARDS[i];
      if (!hand.includes(c)) return;
      if (c.charge) {
        const full = G.storm >= STORM_FULL;
        el.classList.toggle('poor', !full); el.classList.toggle('full', full);
        el.style.setProperty('--p', G.storm + '%');
        el.lastElementChild.textContent = full ? '放！' : `集氣 ${Math.floor(G.storm)}%`;
        if (rule('nobird')) { el.classList.add('poor'); el.classList.remove('full'); el.lastElementChild.textContent = '罷工'; }
      } else el.classList.toggle('poor', G.grudge < c.cost || (rule('banana') && c.id !== 'banana'));
      el.classList.toggle('sel', c.id === selected);
      el.classList.toggle('coach', (G.tut === 1 && c.id === 'banana') || (G.tut === 2 && c.id === 'cloud'));
    });
    if ((hintLock -= dt) <= 0) hint(CARDS.find(c => c.id === selected).tip);
  }
  const k = shake > 0 ? (shake -= dt) * (calmMotion.matches ? 0 : .5) : 0;
  /* 中招的瞬間鏡頭湊過去看 */
  const hit = G && view.follow && ((!G.over && (G.state === 'slip' || G.state === 'stun' || G.state === 'pit' || G.state === 'return')) || (G.over && G.win));
  punch += ((hit ? 1 : 0) - punch) * Math.min(1, dt * 7);
  if (view.follow && G) {
    const a = 1 - Math.exp(-dt * 4);
    view.x += (f.x - view.x) * a; view.z += (f.z - view.z) * a;
  }
  placeCamera(k);
  world.sun.target.position.set(view.x, 0, view.z);
  world.sun.position.set(view.x - 9, 10.5, view.z + 7.5);
  if (!paused && hitstop <= 0) world.traffic(dt);
  if (rainField.visible) rainField.position.set(view.x, -(clock * 9 % 8), view.z);
  renderer.render(scene, camera);
  let off = false;
  if (G) {
    const w = canvas.clientWidth, h = canvas.clientHeight, air = G.state === 'slip', tag = $('tag');
    const [fx, fy] = screenOf(new T.Vector3(f.x, .8, f.z));
    off = fx < 0 || fx > w || fy < 0 || fy > h;
    const [x, y] = screenOf(new T.Vector3(f.x, air ? 0 : 2.5, f.z));
    tag.style.transform = `translate(${clamp(x - tag.offsetWidth / 2, 2, w - tag.offsetWidth - 2)}px,${Math.max(0, air ? y + 30 : y - tag.offsetHeight)}px)`;
    if (off) {
      const a = $('arrow'), dx = fx - w / 2, dy = fy - h / 2, s = Math.min((w / 2 - 34) / Math.abs(dx || 1), (h / 2 - 34) / Math.abs(dy || 1));
      a.style.transform = `translate(${w / 2 + dx * s - 24}px,${h / 2 + dy * s - 24}px)`;
      a.firstElementChild.style.rotate = Math.atan2(dy, dx) + 'rad';
    }
    drawMini();
  }
  $('arrow').hidden = !off || G.over;
  $('find').hidden = !G || view.follow;
  $('tag').hidden = !G || off;
  /* 他附近能點的機關，標上會發生什麼 */
  let near = [];
  if (G && !G.over && !intro && G.state !== 'return') {
    near = HOTS.filter(h => h.it.cd <= 0 && !(h.busy && h.busy()) && G.grudge >= h.cost && flat(h.at(), f) < 4.2)
      .sort((a, b) => flat(a.at(), f) - flat(b.at(), f)).slice(0, 2);
  }
  chips.forEach((el, i) => {
    const h = near[i]; el.hidden = !h; if (!h) return;
    const txt = h.cost ? `${h.label}・${h.cost}怨` : `${h.label}・免費`;
    if (el.textContent !== txt) { el.textContent = txt; el.style.setProperty('--c', h.c); }
    const [x, y] = screenOf(new T.Vector3(h.at().x, 0, h.at().z));
    el.style.transform = `translate(${Math.round(x - el.offsetWidth / 2)}px,${Math.round(y + 16)}px)`;
  });
}
let last = performance.now();
/* 流暢優先：連續掉幀先降解析度，再不行關陰影 */
const PERF = { steps: [Math.min(devicePixelRatio || 1, 1.5), 1.25, 1], lv: 0, acc: 0, n: 0, skip: 120, shadowOff: false };
function perfTick(raw) {
  if (document.hidden || paused || intro || !G || raw > .25) return;
  if (PERF.skip > 0) { PERF.skip--; return; }
  PERF.acc += raw; PERF.n++;
  if (PERF.n < 90) return;
  const avg = PERF.acc / PERF.n; PERF.acc = PERF.n = 0;
  if (avg <= 1 / 48) return;
  if (PERF.lv < PERF.steps.length - 1 && PERF.steps[PERF.lv + 1] < PERF.steps[PERF.lv]) {
    PERF.lv++; renderer.setPixelRatio(PERF.steps[PERF.lv]); resize();
  } else if (!PERF.shadowOff) {
    PERF.shadowOff = true; world.sun.castShadow = false;
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  }
}
renderer.setAnimationLoop(now => {
  const raw = (now - last) / 1000;
  const dt = Math.min(.05, Math.max(0, raw));
  last = now;
  perfTick(raw);
  update(dt);
  paint(dt);
});
resize();
friend.root.position.copy(pos(18, 19));
view.x = friend.root.position.x; view.z = friend.root.position.z;
resetBirds(); birdsStep(0);

/* 測試用入口 */
if (new URLSearchParams(location.search).has('debug')) {
  window.__fn = { PERF, TUNE, view, paradeStart, palanquin, today, setDaily: v => { dailyMode = v; }, HOTS, tutSet, shareCard, setMode: k => { modeKey = k; applyLook(k); }, MODES, birds, DEX, get dex() { return dex; }, phaseTo, armyGo, get G() { return G; }, get hand() { return hand.map(c => c.id); }, dealHand, things, cast, update, paint, reset, start, renderer, friend, pos, cellOf, W, screenOf };
}

/* ---------- 選朋友：一排角色頭像，第一個是隨機 ---------- */
{
  const box = $('picker'), info = $('pickInfo');
  const dice = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3.5"/><circle class="dot" cx="9" cy="9" r="1.3"/><circle class="dot" cx="15" cy="15" r="1.3"/><circle class="dot" cx="15" cy="9" r="1.3"/><circle class="dot" cx="9" cy="15" r="1.3"/></svg>';
  const btn = (k, name, inner) => `<button type="button" role="radio" data-k="${k}" aria-checked="false"><span class="av">${inner}</span><b>${name}</b></button>`;
  box.innerHTML = btn('rand', '隨機', dice) + MODE_KEYS.map(k => btn(k, MODES[k].name, `<i style="background:${MODES[k].look.shirt}"></i>`)).join('');
  const show = () => {
    for (const b of box.children) { const on = b.dataset.k === pickKey; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
    info.innerHTML = pickKey === 'rand' ? '每局隨機來一位朋友' : `<b>弱點</b>${MODES[pickKey].tag}`;
    if (pickKey !== 'rand') applyLook(pickKey);
  };
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    snd.init(); snd.tap(); pickKey = b.dataset.k; try { localStorage.setItem('fnPick', pickKey); } catch {}
    show(); box.scrollTo({ left: b.offsetLeft - box.clientWidth / 2 + b.offsetWidth / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  /* 滑塊：電腦沒有手指滑動，拖這條也能左右看角色，跟手指滑動互相同步 */
  const slide = $('pickSlide'); let syncing = false;
  const maxScroll = () => box.scrollWidth - box.clientWidth;
  const fromScroll = () => { if (syncing) return; slide.hidden = maxScroll() < 4; slide.value = maxScroll() > 0 ? Math.round(box.scrollLeft / maxScroll() * 1000) : 0; };
  slide.oninput = () => { syncing = true; box.scrollLeft = slide.value / 1000 * maxScroll(); requestAnimationFrame(() => { syncing = false; }); };
  box.addEventListener('scroll', fromScroll, { passive: true });
  addEventListener('resize', fromScroll);
  show();
  setTimeout(fromScroll, 300);
  { const on = box.querySelector('.on'); if (on) box.scrollLeft = on.offsetLeft - box.clientWidth / 2 + on.offsetWidth / 2; }
  /* 頭像：開頁後用另一個小畫布把每個角色照一張，畫好再換上 */
  const shoot = () => {
    let r; try { r = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); } catch { return; }
    r.setSize(112, 112, false); r.toneMapping = T.NeutralToneMapping;
    const sc = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .5, 30);
    sc.add(new T.HemisphereLight('#ffffff', '#8a8fb0', 2.2)); const sun = new T.DirectionalLight('#fff2dc', 2.2); sun.position.set(3, 6, 5); sc.add(sun);
    cam.position.set(1.1, 2.7, 4.5); cam.lookAt(0, 1.45, 0);
    const parent = friend.root.parent, keep = { p: friend.root.position.clone(), r: friend.root.rotation.y, g: gloom.root.visible };
    ghostSkin.visible = false; gloom.root.visible = false;
    sc.add(friend.root); friend.root.position.set(0, 0, 0); friend.root.rotation.y = .35; friend.face('happy');
    for (const k of MODE_KEYS) {
      applyLook(k); r.render(sc, cam);
      const av = box.querySelector(`[data-k="${k}"] .av`); if (av) av.innerHTML = `<img src="${r.domElement.toDataURL('image/png')}" alt="">`;
    }
    parent.add(friend.root); friend.root.position.copy(keep.p); friend.root.rotation.y = keep.r; gloom.root.visible = keep.g; ghostSkin.visible = true;
    applyLook(pickKey === 'rand' ? modeKey : pickKey);
    r.dispose(); r.forceContextLoss();
  };
  setTimeout(shoot, 120);
}

/* 開始畫面顯示今晚地點；上一局按「再整一次」就直接開下一局 */
$('sceneTag').textContent = '今晚地點：' + world.theme.name;
if (NEXT) {
  if (NEXT.who) $('who').value = NEXT.who;
  if (NEXT.auto) setTimeout(start, 200);
}
/* 測試用：?debug&end 直接跳到結算畫面 */
if (new URLSearchParams(location.search).has('debug') && new URLSearchParams(location.search).has('end')) {
  setTimeout(start, 300);
  let n = 0;
  const jump = setInterval(() => {
    if (++n > 80 || !$('end').hidden) return clearInterval(jump);
    if (G && !G.over) { G.tut = false; G.time = .05; }
  }, 250);
}
/* 自動開局時還沒有點過畫面，聲音要等第一次點擊才能開 */
addEventListener('pointerdown', () => snd.init(), { capture: true, passive: true });
