// 3:4 商品展示以單一影片播放，體驗時才載入即時 3D。
const video = document.createElement('video');
video.muted = video.defaultMuted = video.playsInline = true;
video.preload = 'auto';
video.poster = './assets/start307.jpg';
video.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:contain;background:#100e0b;z-index:2;touch-action:none';
document.body.classList.add('embed-mode');
document.body.append(video);
const bar = document.querySelector('#embedBar');
bar.style.backdropFilter = 'none';
bar.style.background = 'rgba(28,24,20,.9)';
const button = document.querySelector('#embedPlayBtn');
const label = document.querySelector('#embedPlayLabel');
const tabs = [...document.querySelectorAll('.embed-tab')];
const progress = document.querySelector('#progressFill');
const cue = document.querySelector('#scrollCue');
const events = new AbortController();
const options = { signal: events.signal };
let timer, idle, visible = false, resume = true;
function wake() {
  document.body.classList.remove('bar-idle');
  clearTimeout(idle);
  if (!video.paused) idle = setTimeout(() => document.body.classList.add('bar-idle'), 2500);
}
function showState() {
  button.classList.toggle('active', !video.paused);
  button.setAttribute('aria-pressed', String(!video.paused));
  label.textContent = video.paused ? '播放' : '播放中';
  wake();
}
function start() {
  clearTimeout(timer);
  resume = true;
  if (visible) video.play().catch(showState);
}
function stop() {
  clearTimeout(timer);
  resume = false;
  video.pause();
  wake();
}
function resumeLater(delay) {
  clearTimeout(timer);
  timer = setTimeout(start, delay);
}
const observer = new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  if (!visible) { clearTimeout(timer); video.pause(); }
  else if (resume) resumeLater(video.currentTime ? 0 : 5000);
});
observer.observe(video);
async function live(interact) {
  stop();
  observer.disconnect();
  events.abort();
  if (interact) document.body.classList.add('start-play');
  label.textContent = '載入中';
  bar.style.removeProperty('backdrop-filter');
  bar.style.removeProperty('background');
  video.style.pointerEvents = 'none';
  video.style.zIndex = '9';
  video.style.transition = 'opacity .35s';
  await import('../main.js?v=308');
  const reveal = () => {
    if (!document.body.classList.contains('gl-ready')) return requestAnimationFrame(reveal);
    video.style.opacity = '0';
    setTimeout(() => video.remove(), 380);
  };
  requestAnimationFrame(reveal);
}
button.addEventListener('click', () => video.paused ? start() : stop(), options);
tabs.forEach((tab, i) => tab.addEventListener('click', () => {
  if (i === 6) return live(true);
  stop();
  video.currentTime = [0, 15.6, 29.8, 46.8, 71, 79.8][i] * .3;
  resumeLater(3000);
}, options));
video.onplay = video.onpause = showState;
video.ontimeupdate = () => {
  const pct = video.currentTime / .3;
  cue.style.opacity = String(Math.max(0, 1 - pct / 2));
  progress.style.width = Math.min(100, pct) + '%';
  const active = [0, 9, 23, 41, 67, 76, 95].findLastIndex(at => pct >= at);
  tabs.forEach((tab, i) => {
    tab.classList.toggle('active', i === active);
    tab.setAttribute('aria-selected', String(i === active));
  });
};
let drag;
video.onpointerdown = e => {
  if (video.ended) return live(true);
  stop();
  video.setPointerCapture(e.pointerId);
  drag = { y: e.clientY, time: video.currentTime };
};
video.onpointermove = e => {
  if (drag) video.currentTime = Math.min(30, Math.max(0, drag.time + (drag.y - e.clientY) * .042));
};
video.onpointerup = video.onpointercancel = () => {
  drag = null;
  if (video.currentTime < 30) resumeLater(3000);
};
video.onwheel = e => {
  stop();
  video.currentTime = Math.min(30, Math.max(0, video.currentTime + e.deltaY * .0096));
  if (video.currentTime < 30) resumeLater(3000);
};
video.onended = stop;
video.onerror = () => live(false);
video.setAttribute('aria-label', '燈箱功能展示，上下滑動調整進度');
showState();
// 本機靜態伺服器沒有 Range，使用完整檔案才能精準跳章。
const source = './assets/show308.mp4';
if (location.protocol === 'http:') {
  const blob = await fetch(source).then(r => r.blob());
  video.src = URL.createObjectURL(blob);
} else {
  video.src = source;
}
