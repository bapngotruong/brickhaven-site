(() => {
const CFG = window.BH_CONFIG, ED = CFG.edition, LV = window.BH_LEVELS, PM = window.BH_PORTRAITS;
const NAMES = { MILO: 'Milo', JUNO: 'Juno', REX: 'Rex', VIV: 'Viv', GUS: 'Old Gus', MAYOR: { en: 'Mayor Plumb', vi: 'Thị trưởng Plumb' } };
const T = {
 en: { subtitle: 'A Brickhaven Tales game', ruleLine: 'In Brickhaven, every lie drops a glowing block on your head. Forever.', ruleShort: 'Every lie = 1 block',
   play: 'Play', cont: 'Continue', restart: 'Start over', canonNote: 'Just for fun: stacks are shown as of Episode 15. Any block dropped in a level stays in the game, not the show.',
   truth: 'Truth', lie: 'Lie', next: 'Next', finish: 'See results', level: 'Level', right: 'Correct!', wrong: 'Not quite!', wasLie: 'It was a LIE. POP!', wasTruth: 'It was the TRUTH. No block.',
   demoEndT: 'Demo complete!', demoEnd: 'You played 10 of 30 Quick Play lines. The full game has all 30, plus every case file.',
   fullEndT: 'Brickhaven sees you!', fullEnd: 'You finished all 30 Quick Play lines. Catch the newest story on the channel.',
   getAll: 'Get the full game', watch: 'Watch the series', watchLong: 'Watch the newest long video', playAgain: 'Play again', score: (s, n) => `${s} / ${n} correct`,
   cases: 'Case Files', quick: 'Quick Play', quickSub: '10 seconds a line', tooSlow: 'Too slow!', best: 'Best streak', back: 'Back' },
 vi: { subtitle: 'Game từ loạt phim Brickhaven Tales', ruleLine: 'Ở Brickhaven, mỗi lời nói dối là một khối phát sáng rơi lên đầu. Mãi mãi.', ruleShort: 'Mỗi lời dối = 1 khối',
   play: 'Chơi', cont: 'Chơi tiếp', restart: 'Chơi lại từ đầu', canonNote: 'Chơi cho vui: số khối tính tới tập 15. Khối rơi trong game chỉ có trong game, không tính vào phim.',
   truth: 'Thật', lie: 'Dối', next: 'Tiếp', finish: 'Xem kết quả', level: 'Màn', right: 'Đúng rồi!', wrong: 'Chưa đúng!', wasLie: 'Câu này DỐI. POP!', wasTruth: 'Câu này THẬT. Không có khối nào.',
   demoEndT: 'Hết bản chơi thử!', demoEnd: 'Bạn đã chơi 10 trên 30 câu Chơi nhanh. Bản đầy đủ có đủ 30 câu và mọi hồ sơ vụ án.',
   fullEndT: 'Brickhaven chịu bạn rồi!', fullEnd: 'Bạn đã qua cả 30 câu Chơi nhanh. Xem chuyện mới nhất trên kênh nhé.',
   getAll: 'Mua bản đầy đủ', watch: 'Xem loạt phim', watchLong: 'Xem video dài mới nhất', playAgain: 'Chơi lại', score: (s, n) => `Đúng ${s} / ${n}`,
   cases: 'Hồ sơ vụ án', quick: 'Chơi nhanh', quickSub: '10 giây mỗi câu', tooSlow: 'Chậm quá!', best: 'Chuỗi đúng dài nhất', back: 'Quay lại' }
};
const KEY = 'bh-lie-or-not-' + ED;
const $ = id => document.getElementById(id);
let st = load(), lang = st.lang || ((navigator.language || '').startsWith('vi') ? 'vi' : 'en'), busy = false;
SFX.setOn(st.sound !== false);

function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
function t(k) { return T[lang][k]; }
function nm(c) { const n = NAMES[c]; return typeof n === 'string' ? n : n[lang]; }
function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach(e => { const v = t(e.dataset.i18n); if (typeof v === 'string') e.textContent = v; });
  $('btn-lang').textContent = lang === 'en' ? 'VI' : 'EN';
  $('btn-play').textContent = t('quick') + ((st.idx > 0 && st.idx < LV.length) ? ' ▸' : '');
  $('btn-restart').classList.toggle('hidden', !(st.idx > 0));
  $('quick-best').textContent = st.best ? `${t('best')}: ${st.best}` : t('quickSub');
  if (window.BH_CASES_UI) window.BH_CASES_UI.lang();
  if ($('s-level').classList.contains('active')) renderLevel(true);
  if ($('s-end').classList.contains('active')) renderEnd();
}
function img(c, pose) { return `img/${c.toLowerCase()}_${pose}.webp`; }

// map normalized portrait coords (1080x1350 render) to stage pixels under object-fit: cover
function toStage(nx, ny) {
  const s = $('portrait').parentElement.getBoundingClientRect(), iw = 1080, ih = 1350;
  const k = Math.max(s.width / iw, s.height / ih), w = iw * k, h = ih * k;
  return { x: (s.width - w) / 2 + nx * w, y: (s.height - h) / 2 + ny * h, k };
}

const vids = [$('v0'), $('v1')]; let front = 0;
vids.forEach(v => { v.muted = true; v.defaultMuted = true; });
function clip(name) { return `clips/${name}.mp4`; }
function stillOn(c, pose) { const p = $('portrait'); p.src = img(c, pose); p.classList.remove('hidden'); }
function stillOff() { $('portrait').classList.add('hidden'); }
// double-buffered video: the new clip is shown only once it is actually playing, so there is no black flash
function playClip(src, loop, poster) {
  return new Promise((res, rej) => {
    const nv = vids[1 - front], ov = vids[front]; let done = false;
    const fail = why => { if (!done) { done = true; clearTimeout(to); rej(why); } };
    const to = setTimeout(() => fail('timeout'), 3000);
    nv.onplaying = () => { if (done) return; done = true; clearTimeout(to); nv.classList.remove('back'); ov.classList.add('back'); ov.pause(); front = 1 - front; stillOff(); res(nv); };
    nv.onerror = () => fail('error');
    nv.loop = loop; nv.poster = poster || ''; nv.src = src;
    const p = nv.play(); if (p && p.catch) p.catch(() => fail('blocked'));
  });
}
function renderLevel(keepState) {
  const L = LV[st.idx]; if (!L) return renderEnd();
  $('hud-level').textContent = `${t('level')} ${st.idx + 1}/${LV.length}`;
  $('hud-score').textContent = `★ ${st.score || 0}` + (st.streak ? ` 🔥${st.streak}` : '');
  $('who').textContent = nm(L.char);
  $('line').textContent = L[lang];
  if (!keepState) {
    $('count').textContent = PM[L.char].stack;
    $('drop').classList.add('hidden'); $('answer').style.visibility = 'visible'; $('result').classList.add('hidden'); $('bubble').classList.remove('hidden');
    playClip(clip('talk_' + L.char.toLowerCase()), true, img(L.char, 'talk')).catch(() => stillOn(L.char, 'talk'));
    startTimer();
    // warm the cache for this level's reaction clip
    try { fetch(L.answer === 'LIE' ? clip('lie_' + L.n) : clip('truth_' + L.char.toLowerCase())).catch(() => {}); } catch (e) {}
  } else if (!$('result').classList.contains('hidden')) fillResult(L, st.lastOk);
}
function fillResult(L, ok) {
  const v = $('verdict'); v.textContent = (ok ? t('right') : (st.lastSlow ? t('tooSlow') : t('wrong'))) + ' ' + (L.answer === 'LIE' ? t('wasLie') : t('wasTruth'));
  v.className = 'verdict ' + (ok ? 'ok' : 'bad');
  $('why').textContent = L['why_' + lang];
  $('engraved').classList.toggle('hidden', L.answer !== 'LIE');
  $('engraved-text').textContent = L.engrave || '';
  $('btn-next').textContent = st.idx + 1 >= LV.length ? t('finish') : t('next');
}
const POP_AT = 0.75;   // seconds into a lie clip when the block lands (game/render/anim.py)
const TIME = 10;       // seconds per Quick Play line
let timer = null;
function startTimer() {
  stopTimer(); const bar = $('timebar'), t0 = performance.now(); bar.style.width = '100%'; bar.classList.remove('low');
  timer = setInterval(() => { const left = TIME - (performance.now() - t0) / 1000; bar.style.width = Math.max(0, left / TIME * 100) + '%'; bar.classList.toggle('low', left < 3);
    if (left <= 0) { stopTimer(); answer('TIMEOUT'); } }, 100);
}
function stopTimer() { clearInterval(timer); timer = null; }
function answer(choice) {
  if (busy) return; busy = true; stopTimer(); SFX.init(); SFX.tap();
  const L = LV[st.idx], ok = choice === L.answer, P = PM[L.char];
  st.score = (st.score || 0) + (ok ? 1 : 0); st.lastOk = ok; st.lastSlow = choice === 'TIMEOUT';
  st.streak = ok ? (st.streak || 0) + 1 : 0; st.best = Math.max(st.best || 0, st.streak); save();
  $('answer').style.visibility = 'hidden';
  let finished = false, popped = false;
  const finish = () => { if (finished) return; finished = true; $('bubble').classList.add('hidden'); fillResult(L, ok); $('result').classList.remove('hidden'); $('hud-score').textContent = `★ ${st.score}` + (st.streak ? ` 🔥${st.streak}` : ''); (ok ? SFX.right : SFX.wrong)(); busy = false; };
  const pop = () => { if (popped) return; popped = true; SFX.pop(); $('count').textContent = P.stack + 1;
    const c = $('counter'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump');
    const sg = $('portrait').parentElement; sg.classList.remove('shake'); void sg.offsetWidth; sg.classList.add('shake'); };
  if (L.answer === 'LIE') {
    $('bubble').classList.add('hidden');
    playClip(clip('lie_' + L.n), false).then(v => {
      SFX.whoosh();
      const tick = () => { if (finished) return; if (v.currentTime >= POP_AT) pop(); if (!popped) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
      v.onended = () => setTimeout(finish, 150); setTimeout(() => { pop(); finish(); }, 4000);
    }).catch(() => drop2d(L, P, pop, finish));
  } else {
    playClip(clip('truth_' + L.char.toLowerCase()), false, img(L.char, 'truth')).then(v => {
      setTimeout(SFX.calm, 150); v.onended = finish; setTimeout(finish, 3000);
    }).catch(() => { stillOn(L.char, 'truth'); SFX.calm(); setTimeout(finish, 800); });
  }
}
// fallback when a clip can't play (very old browser, data saver): still image + 2D block
function drop2d(L, P, pop, finish) {
  stillOn(L.char, 'talk');
  const p = toStage(P.stack_top[0], P.stack_top[1]), size = Math.max(26, P.block_px * p.k);
  const landY = Math.max(p.y, size + 8), d = $('drop');
  d.style.width = d.style.height = size + 'px'; d.style.fontSize = Math.max(5, size / 7) + 'px';
  $('drop-text').textContent = L.engrave; d.style.left = p.x + 'px';
  d.classList.remove('hidden'); d.animate([{ top: '-40px' }, { top: landY + 'px', offset: 0.85 }, { top: (landY - 6) + 'px', offset: 0.93 }, { top: landY + 'px' }],
    { duration: 650, easing: 'ease-in', fill: 'forwards' });
  SFX.whoosh();
  setTimeout(() => { pop(); stillOn(L.char, 'lie'); }, 560);
  setTimeout(finish, 1300);
}
function next() {
  SFX.tap(); st.idx++; save();
  if (st.idx >= LV.length) { renderEnd(); show('s-end'); } else renderLevel();
}
function renderEnd() {
  const demo = ED === 'demo';
  $('end-title').textContent = demo ? t('demoEndT') : t('fullEndT');
  $('end-score').textContent = t('score')(st.score || 0, LV.length);
  $('end-text').textContent = demo ? t('demoEnd') : t('fullEnd');
  const buy = $('btn-buy'), w = $('btn-watch');
  buy.classList.toggle('hidden', !(demo && /^https?:/.test(CFG.itchUrl)));
  buy.href = CFG.itchUrl; buy.textContent = t('getAll');
  w.href = demo ? CFG.channelUrl : (CFG.latestLongUrl || CFG.channelUrl);
  w.textContent = demo ? t('watch') : t('watchLong');
}
function start(fresh) {
  SFX.init(); SFX.music(true);
  if (fresh || st.idx >= LV.length) { st.idx = 0; st.score = 0; st.streak = 0; save(); }
  st.idx = st.idx || 0; renderLevel(); show('s-level');
}
// preload portraits
Object.keys(PM).forEach(c => ['talk', 'lie', 'truth'].forEach(p => { const i = new Image(); i.src = img(c, p); }));
{ const tv = $('title-vid'); tv.muted = true; tv.poster = img('MILO', 'talk'); tv.src = clip('talk_milo'); const p = tv.play(); if (p && p.catch) p.catch(() => {}); }
$('btn-play').onclick = () => start(false);
$('btn-restart').onclick = () => start(true);
$('btn-truth').onclick = () => answer('TRUTH');
$('btn-lie').onclick = () => answer('LIE');
$('btn-next').onclick = next;
$('btn-again').onclick = () => start(true);
$('btn-home').onclick = () => { stopTimer(); busy = false; SFX.tap(); applyLang(); show('s-title'); };
$('btn-end-home').onclick = () => { SFX.tap(); applyLang(); show('s-title'); };
$('btn-lang').onclick = () => { lang = lang === 'en' ? 'vi' : 'en'; st.lang = lang; save(); applyLang(); };
$('btn-sound').onclick = () => { const v = !SFX.isOn(); SFX.setOn(v); st.sound = v; save(); $('btn-sound').style.opacity = v ? 1 : 0.45; if (v) { SFX.init(); SFX.music(true); } };
$('btn-sound').style.opacity = SFX.isOn() ? 1 : 0.45;
window.addEventListener('resize', () => { $('drop').classList.add('hidden'); });
// shared with cases.js
window.BH = { $, show, t: k => t(k), lang: () => lang, nm, playClip, clip, img, stillOn, stillOff, SFX, save, st: () => st, POP_AT, home: () => { applyLang(); show('s-title'); } };
applyLang();
if (st.idx >= LV.length) { renderEnd(); }
})();
