/* 紀錄合併（iframe 遊戲與主頁共用）：數字取大、布林取 true、陣列聯集、物件逐鍵；賽車紀錄的時間 t／名次 rk 取小，分段 sp 跟著較快的那筆 */
function recMerge(a, b, p) {
  if (a === undefined || a === null) return b; if (b === undefined || b === null) return a;
  if (typeof a === 'number' && typeof b === 'number') return (p === 't' || p === 'rk') ? ((a && b) ? Math.min(a, b) : (a || b)) : Math.max(a, b);
  if (typeof a === 'boolean' && typeof b === 'boolean') return a || b;
  if (Array.isArray(a) && Array.isArray(b)) { var o = a.slice(); b.forEach(function (x) { if (o.indexOf(x) < 0) o.push(x); }); return o; }
  if (typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    var r = {}; Object.keys(b).forEach(function (k) { r[k] = b[k]; }); Object.keys(a).forEach(function (k) { r[k] = recMerge(a[k], b[k], k); });
    if ('sp' in a || 'sp' in b) { var ta = a.t, tb = b.t; r.sp = (ta && (!tb || ta <= tb)) ? (a.sp || b.sp || null) : (b.sp || a.sp || null); }
    return r;
  }
  return a;
}
var REC_KEYS = ['sunnuRaceRec', 'sunnuDinoHI', 'sunnuDinoStats', 'sunnuShooterBest', 'sunnuShooterLevel', 'sunnuStairsBest', 'sunnuStairsMute', 'sunnuRallyRec', 'sunnuFangniaoRec'];
/* 紀錄橋（iframe 遊戲內）：把最佳成績等紀錄同步給主頁（主頁存在 sunnu.co、跟著會員存檔走），開啟時再收回主頁存的較好紀錄。
   主頁用網址 #rec=… 把紀錄帶進來，要在遊戲讀取紀錄之前就合併好，所以這段放在最前面。 */
(function () {
  if (window.parent === window) return;
  var ls, set = Storage.prototype.setItem, get = Storage.prototype.getItem;
  try { ls = window.localStorage; get.call(ls, 'x'); } catch (e) { return; }
  function rd(k) { try { var v = get.call(ls, k); return v === null ? undefined : JSON.parse(v); } catch (e) { return undefined; } }
  function send(keys) { var kv = {}; (keys || REC_KEYS).forEach(function (k) { var v = get.call(ls, k); if (v !== null) kv[k] = v; }); if (Object.keys(kv).length) { try { parent.postMessage({ sunnuRec: 1, kv: kv }, '*'); } catch (e) { } } }
  try {
    var m = /[#&]rec=([^&]+)/.exec(location.hash);
    if (m) { var inc = JSON.parse(decodeURIComponent(escape(atob(m[1])))); Object.keys(inc).forEach(function (k) { if (REC_KEYS.indexOf(k) < 0) return; var cur = rd(k), mg = recMerge(cur, inc[k], k); if (JSON.stringify(mg) !== JSON.stringify(cur)) set.call(ls, k, JSON.stringify(mg)); }); }
  } catch (e) { }
  Storage.prototype.setItem = function (k, v) { set.call(this, k, v); if (this === ls && REC_KEYS.indexOf(k) >= 0) send([k]); };
  addEventListener('load', function () { send(); });
})();
