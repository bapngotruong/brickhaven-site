// Case Files: Juno questions three suspects. Every lie drops an engraved block (pre-rendered clip),
// then the player names the culprit, the block that proves it, and why that lie was told.
(() => {
const B = window.BH, D = window.BH_CASES, CFG = window.BH_CONFIG, $ = B.$;
const S_ = {
 en: { notebook: 'Notebook', accuse: 'Accuse', close: 'Close', cancel: 'Cancel', whatIf: 'What if…? A game story, not part of the show.',
   left: n => `❓ ${n}`, casesSub: (a, b) => `${a} of ${b} cases solved`, caseN: n => `Case ${n}`, locked: 'In the full game', soon: 'Coming soon',
   empty: 'Nothing yet. Ask someone a question.', noAnswer: '(no answer: not a lie)', juno: 'Juno',
   who: 'Who did it?', which: 'Which block proves it?', why: 'Why was that lie told?', noBlock: 'No block proves it',
   wrongT: 'Not quite…', hintPlus: 'You get one more question.', solvedT: 'Case solved!', next: 'Continue', retry: 'Keep asking',
   noLeft: 'No questions left. Time to accuse!', tapSkip: 'Tap to start', buy: 'Get the full game', tip: 'Tip: a careful culprit never lies. Look at who lied, and for whom.', hatHides: 'POP! The hat hides the words.', seenT: 'Already on their heads', painted: 'painted over', cover: 'Who covered for the culprit?' },
 vi: { notebook: 'Sổ tay', accuse: 'Buộc tội', close: 'Đóng', cancel: 'Huỷ', whatIf: 'Nếu như…? Chuyện trong game, không thuộc phim.',
   left: n => `❓ ${n}`, casesSub: (a, b) => `Đã phá ${a} / ${b} vụ`, caseN: n => `Vụ ${n}`, locked: 'Có trong bản đầy đủ', soon: 'Sắp có',
   empty: 'Chưa có gì. Hãy hỏi ai đó một câu.', noAnswer: '(không trả lời: không phải nói dối)', juno: 'Juno',
   who: 'Ai là thủ phạm?', which: 'Khối nào chứng minh?', why: 'Vì sao lời dối đó được nói ra?', noBlock: 'Không có khối nào chứng minh',
   wrongT: 'Chưa đúng…', hintPlus: 'Bạn được hỏi thêm một câu.', solvedT: 'Phá án thành công!', next: 'Tiếp tục', retry: 'Hỏi tiếp',
   noLeft: 'Hết câu hỏi. Buộc tội thôi!', tapSkip: 'Chạm để bắt đầu', buy: 'Mua bản đầy đủ', tip: 'Mẹo: thủ phạm khôn không bao giờ nói dối. Hãy xem ai nói dối, và vì ai.', hatHides: 'POP! Cái mũ che mất chữ.', seenT: 'Có sẵn trên đầu', painted: 'bị sơn che', cover: 'Ai bao che cho thủ phạm?' }
};
const L = () => B.lang(), tx = k => S_[L()][k] || B.t(k);
const st = () => { const s = B.st(); s.cases = s.cases || {}; return s; };
let S = null, busy = false;

// --- video (own double buffer for the case stage) ---
const vids = [$('cv0'), $('cv1')]; let front = 0;
vids.forEach(v => { v.muted = true; v.defaultMuted = true; });
function still(c, pose) { const p = $('cportrait'); p.src = B.img(c, pose); p.classList.remove('hidden'); }
function play(name, loop) {
  return new Promise((res, rej) => {
    const nv = vids[1 - front], ov = vids[front]; let done = false;
    const fail = w => { if (!done) { done = true; clearTimeout(to); rej(w); } };
    const to = setTimeout(() => fail('timeout'), 3000);
    nv.onplaying = () => { if (done) return; done = true; clearTimeout(to); nv.classList.remove('back'); ov.classList.add('back'); ov.pause(); front = 1 - front; $('cportrait').classList.add('hidden'); res(nv); };
    nv.onerror = () => fail('error'); nv.onended = null; nv.loop = loop; nv.src = B.clip(name);
    const p = nv.play(); if (p && p.catch) p.catch(() => fail('blocked'));
  });
}
// a suspect may reuse another case's talk loop (suspect.talk); after a hat comes off, the reveal clip's last frame stands in
const sus = ch => S.c.suspects.find(s => s.char === ch);
const talkClip = ch => sus(ch).talk || `c${S.c.id}_talk_${ch.toLowerCase()}`;
const hatClip = ch => S.hatOff[ch];
function holdEnd(v) { const f = () => { v.pause(); v.currentTime = Math.max(0, v.duration - 0.05); }; v.loop = false; if (v.duration) f(); else v.onloadedmetadata = f; }
function idle(ch) {
  if (hatClip(ch)) return play(hatClip(ch), false).then(holdEnd).catch(() => still(ch, 'talk'));
  return play(talkClip(ch), true).then(v => { setTimeout(() => { if (S && !busy) { v.pause(); v.currentTime = 0; } }, 60); }).catch(() => still(ch, 'talk'));
}
function talking(ch, ms) {
  if (hatClip(ch)) return idle(ch).then(() => new Promise(r => setTimeout(r, ms)));
  return play(talkClip(ch), true).then(v => new Promise(r => setTimeout(() => { v.pause(); r(); }, ms))).catch(() => { still(ch, 'talk'); return new Promise(r => setTimeout(r, ms)); });
}
const unseen = q => (q.hidden || q.painted) && !S.revealed[q.id];   // a POP under a hat, or a painted block: words not read yet
const seenB = () => S.c.seen || [];
const words = q => unseen(q) ? '?' : q.engrave;

// --- case list ---
function openList() {
  B.SFX.init(); B.SFX.tap(); renderList(); B.show('s-cases');
}
function renderList() {
  const box = $('case-list'); box.innerHTML = '';
  for (let n = 1; n <= D.total; n++) {
    const c = D.cases.find(x => x.id === n), el = document.createElement('button'); el.className = 'case-card' + (c ? '' : ' locked');
    const got = (st().cases[n] || {}).stars || 0;
    el.innerHTML = c ? `<small>${tx('caseN')(n)}</small><b>${c['title_' + L()]}</b><span class="stars">${'★'.repeat(got)}${'☆'.repeat(3 - got)}</span>`
                     : `<small>${tx('caseN')(n)}</small><b>🔒</b><span>${CFG.edition === 'demo' ? tx('locked') : tx('soon')}</span>`;
    if (c) el.onclick = () => openCase(c);
    else if (CFG.edition === 'demo' && /^https?:/.test(CFG.itchUrl)) el.onclick = () => window.open(CFG.itchUrl, '_blank', 'noopener');
    box.appendChild(el);
  }
}
function solvedCount() { return D.cases.filter(c => (st().cases[c.id] || {}).stars).length; }

// --- one case ---
function openCase(c) {
  B.SFX.tap();
  S = { c, left: c.ask_limit || D.ask_limit, asked: [], notes: [], wrong: 0, sel: c.suspects[0].char, hatOff: {}, revealed: {},
        blocks: Object.fromEntries(c.suspects.map(s => [s.char, s.blocks])), intro: true };
  $('case-title').textContent = c['title_' + L()];
  ['notes', 'accuse', 'verdict-box', 'cbubble', 'ccounter'].forEach(i => $(i).classList.add('hidden'));
  $('hook-text').textContent = c['hook_' + L()]; $('hook-intro').textContent = c['intro_' + L()]; $('hook').classList.remove('hidden');
  renderAll(); B.show('s-case');
  const endIntro = () => { if (!S || !S.intro) return; S.intro = false; $('hook').classList.add('hidden'); selectSuspect(S.sel); };
  $('hook').onclick = endIntro;
  play(`c${c.id}_intro`, false).then(v => { v.onended = () => setTimeout(endIntro, 1200); }).catch(() => { still(c.suspects[0].char, 'talk'); });
}
function renderAll() { renderTop(); renderSuspects(); renderQuestions(); }
function renderTop() { $('case-left').textContent = tx('left')(S.left); }
function renderSuspects() {
  const box = $('suspects'); box.innerHTML = '';
  S.c.suspects.forEach(s => {
    const b = document.createElement('button'), add = S.blocks[s.char] - s.blocks;
    b.className = 'suspect' + (s.char === S.sel && !S.intro ? ' active' : '');
    b.innerHTML = `<b>${B.nm(s.char)}</b><span><i class="cube"></i>${S.blocks[s.char]}${add ? ` <em>+${add}</em>` : ''}</span>`;
    b.onclick = () => { if (busy) return; if (S.intro) { S.intro = false; $('hook').classList.add('hidden'); } B.SFX.tap(); selectSuspect(s.char); };
    box.appendChild(b);
  });
}
function renderQuestions() {
  const box = $('qpanel'); box.innerHTML = '';
  if (S.intro) { box.innerHTML = `<p class="qhint">${tx('tip')}</p>`; return; }
  if (S.left <= 0) { box.innerHTML = `<p class="qhint">${tx('noLeft')}</p>`; return; }
  S.c.questions.filter(q => q.to === S.sel && (!q.requires || S.asked.includes(q.requires))).forEach(q => {
    const b = document.createElement('button'), done = S.asked.includes(q.id);
    b.className = 'qbtn' + (done ? ' done' : ''); b.disabled = done; b.textContent = (done ? '✓ ' : '') + q['q_' + L()];
    b.onclick = () => ask(q); box.appendChild(b);
  });
}
function selectSuspect(ch) {
  S.sel = ch; $('ccount').textContent = S.blocks[ch]; $('ccounter').classList.remove('hidden'); $('cbubble').classList.add('hidden');
  renderSuspects(); renderQuestions(); idle(ch);
}
function bubble(who, text) { $('cq').textContent = who; $('ca').textContent = text; $('cbubble').classList.remove('hidden'); }
function ask(q) {
  if (busy || S.left <= 0 || S.asked.includes(q.id)) return;
  busy = true; B.SFX.init(); B.SFX.tap(); S.left--; S.asked.push(q.id); renderTop();
  Array.from($('qpanel').children).forEach(b => b.disabled = true);
  bubble(tx('juno'), q['q_' + L()]);
  const done = () => { S.notes.push(q.id); busy = false; renderAll(); };
  setTimeout(() => {
    if (q.kind === 'lie') {
      $('cbubble').classList.add('hidden');
      let popped = false, fin = false;
      const pop = () => { if (popped) return; popped = true; B.SFX.pop(); S.blocks[q.to]++; $('ccount').textContent = S.blocks[q.to];
        const c = $('ccounter'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump');
        const sg = $('case-stage'); sg.classList.remove('shake'); void sg.offsetWidth; sg.classList.add('shake'); renderSuspects(); };
      const finish = () => { if (fin) return; fin = true; pop(); bubble(B.nm(q.to), q['a_' + L()] + '  ▸ ' + (unseen(q) ? tx('hatHides') : q.engrave)); setTimeout(done, 300); };
      bubble(B.nm(q.to), q['a_' + L()]);
      setTimeout(() => {
        $('cbubble').classList.add('hidden');
        play(`c${S.c.id}_${'lie'}_${q.id}`, false).then(v => {
          B.SFX.whoosh(); const tick = () => { if (fin) return; if (v.currentTime >= B.POP_AT) pop(); if (!popped) requestAnimationFrame(tick); };
          requestAnimationFrame(tick); v.onended = () => setTimeout(finish, 150); setTimeout(finish, 4000);
        }).catch(() => { still(q.to, 'lie'); setTimeout(finish, 500); });
      }, 900);
    } else if (q.reveal) {
      const r = S.c.questions.find(x => x.id === q.reveal) || seenB().find(x => x.id === q.reveal), clip = `c${S.c.id}_reveal_${q.reveal}`;
      bubble(B.nm(q.to), q['a_' + L()]);
      const fin = () => { S.revealed[r.id] = true; S.hatOff[q.to] = clip; bubble(B.nm(q.to), q['a_' + L()] + '  ▸ ' + r.engrave); B.SFX.calm(); setTimeout(done, 300); };
      setTimeout(() => play(clip, false).then(v => { let f = false; const once = () => { if (!f) { f = true; fin(); } }; v.onended = once; setTimeout(once, 5000); })
        .catch(() => { still(q.to, 'lie'); fin(); }), 700);
    } else {
      bubble(B.nm(q.to), q['a_' + L()] + (q.kind === 'refuse' ? '  ' + tx('noAnswer') : ''));
      talking(q.to, 1700).then(() => { if (q.kind === 'truth') B.SFX.calm(); done(); });
    }
  }, 800);
}

// --- notebook ---
function openNotes() {
  B.SFX.tap(); const box = $('notes-list'); box.innerHTML = '';
  if (seenB().length || S.c['seen_note_' + L()]) {
    seenB().forEach(b => { const d = document.createElement('div'); d.className = 'note-row lie';
      d.innerHTML = `<small>${seenTitle()}</small><p><b>${B.nm(b.char)}</b>${unseen(b) ? ' <i>(' + tx('painted') + ')</i>' : ''}</p><div class="block note-block${unseen(b) ? ' gold' : ''}"><span>${esc(words(b))}</span></div>`;
      box.appendChild(d); });
    if (S.c['seen_note_' + L()]) box.insertAdjacentHTML('beforeend', `<div class="note-row"><small>${tx('juno')}</small><p><i>${esc(S.c['seen_note_' + L()])}</i></p></div>`);
  }
  if (!S.notes.length) box.insertAdjacentHTML('beforeend', `<p class="qhint">${tx('empty')}</p>`);
  S.notes.forEach(id => {
    const q = S.c.questions.find(x => x.id === id), d = document.createElement('div'); d.className = 'note-row' + (q.kind === 'lie' ? ' lie' : '');
    d.innerHTML = `<small>${B.nm(q.to)}</small><p>${esc(q['q_' + L()])}</p><p><b>${esc(q['a_' + L()])}</b>${q.kind === 'refuse' ? ' <i>' + tx('noAnswer') + '</i>' : ''}</p>` +
      (q.kind === 'lie' ? `<div class="block note-block"><span>${esc(words(q))}</span></div>` : '');
    box.appendChild(d);
  });
  $('notes').classList.remove('hidden');
}
const seenTitle = () => S.c['seen_title_' + L()] || tx('seenT');
const esc = s => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

// --- accusation: who, which block, why ---
function accuse() {
  if (busy || S.intro) return; B.SFX.tap(); const pick = {};
  const step = (title, opts, cb) => {
    $('acc-title').textContent = title; const box = $('acc-opts'); box.innerHTML = '';
    opts.forEach(o => { const b = document.createElement('button'); b.className = 'acc-opt'; b.innerHTML = o.html; b.onclick = () => { B.SFX.tap(); cb(o.v); }; box.appendChild(b); });
    $('accuse').classList.remove('hidden');
  };
  const lies = S.notes.map(id => S.c.questions.find(q => q.id === id)).filter(q => q.kind === 'lie');
  const A = S.c.accuse;
  step(tx('who'), S.c.suspects.map(s => ({ v: s.char, html: `<b>${B.nm(s.char)}</b>` })), who => {
    pick.who = who;
    if (A.coverer) step(A['cover_' + L()] || tx('cover'), S.c.suspects.filter(s => s.char !== who).map(s => ({ v: s.char, html: `<b>${B.nm(s.char)}</b>` })), cv => { pick.cover = cv; keyStep(); });
    else keyStep();
  });
  function keyStep() {
    step(S.c.accuse['which_' + L()] || tx('which'), seenB().concat(lies).map(q => ({ v: q.id, html: `<span class="block mini-block${q.painted && unseen(q) ? ' gold' : ''}"><span>${esc(words(q))}</span></span><small>${B.nm(q.to || q.char)}</small>` }))
      .concat([{ v: null, html: `<b>${tx('noBlock')}</b>` }]), key => {
      pick.key = key;
      const ms = S.c.accuse['motives_' + L()];
      step(S.c.accuse['why_' + L()] || tx('why'), ms.map((m, i) => ({ v: i, html: esc(m) })), why => { pick.why = why; $('accuse').classList.add('hidden'); judge(pick); });
    });
  }
}
function judge(p) {
  const A = S.c.accuse, parts = [['culprit', p.who === A.culprit]].concat(A.coverer ? [['cover', p.cover === A.coverer]] : [], [['key', A.key.includes(p.key)], ['motive', p.why === A.motive]]);
  const bad = parts.find(x => !x[1]);
  if (bad) {
    S.wrong++; S.left++; B.SFX.wrong(); renderAll();
    $('vb-title').textContent = tx('wrongT'); $('vb-stars').textContent = stars();
    $('vb-text').textContent = S.c['hints_' + L()][bad[0]] + ' ' + tx('hintPlus');
    $('btn-vb').textContent = tx('retry'); $('btn-vb').onclick = () => { B.SFX.tap(); $('verdict-box').classList.add('hidden'); };
    $('verdict-box').classList.remove('hidden'); return;
  }
  const n = Math.max(1, 3 - S.wrong), s = st(), prev = (s.cases[S.c.id] || {}).stars || 0;
  s.cases[S.c.id] = { stars: Math.max(prev, n) }; B.save(); B.SFX.right();
  busy = true; $('cbubble').classList.add('hidden'); $('ccounter').classList.add('hidden');
  let shown = false;
  const show = () => { if (shown) return; shown = true; busy = false;
    $('vb-title').textContent = tx('solvedT'); $('vb-stars').textContent = stars();
    $('vb-text').textContent = S.c['ending_' + L()]; $('btn-vb').textContent = tx('next');
    $('btn-vb').onclick = () => { B.SFX.tap(); $('verdict-box').classList.add('hidden'); S = null; renderList(); B.show('s-cases'); };
    $('verdict-box').classList.remove('hidden'); };
  play(`c${S.c.id}_end`, false).then(v => { v.onended = () => setTimeout(show, 400); setTimeout(show, 8000); }).catch(show);
}
function stars() { const n = Math.max(1, 3 - S.wrong); return '★'.repeat(n) + '☆'.repeat(3 - n); }

// --- wiring ---
$('btn-cases').onclick = openList;
$('btn-cases-home').onclick = () => { B.SFX.tap(); B.home(); };
$('btn-case-back').onclick = () => { if (busy) return; B.SFX.tap(); vids.forEach(v => v.pause()); S = null; renderList(); B.show('s-cases'); };
$('btn-notes').onclick = () => { if (S && !S.intro) openNotes(); };
$('btn-notes-close').onclick = () => { B.SFX.tap(); $('notes').classList.add('hidden'); };
$('btn-accuse').onclick = () => { if (S) accuse(); };
$('btn-acc-cancel').onclick = () => { B.SFX.tap(); $('accuse').classList.add('hidden'); };
window.BH_CASES_UI = { lang() {
  document.querySelectorAll('[data-i18n]').forEach(e => { const v = S_[L()][e.dataset.i18n]; if (typeof v === 'string') e.textContent = v; });
  $('cases-sub').textContent = tx('casesSub')(solvedCount(), D.total);
  if ($('s-cases').classList.contains('active')) renderList();
  if (S && $('s-case').classList.contains('active')) { $('case-title').textContent = S.c['title_' + L()]; $('hook-text').textContent = S.c['hook_' + L()]; $('hook-intro').textContent = S.c['intro_' + L()]; renderAll(); }
} };
window.BH_CASES_UI.lang();
})();
