/* User app UI. Talks to the data layer (NCLEXDataLoader) and the crypto
   layer (NCLEXCrypto) only — it never fetches the bank or handles raw keys
   itself beyond holding them in memory for this session.
   Decrypted questions and keys live in memory only. They are never written
   to localStorage, IndexedDB, cookies or logs. Progress is saved by
   question ID + result only (localStorage key includes a SHA-256 hash of
   the user's display name, e.g. 'nclex-progress-<hash>').
   SATA grading: exact set match, no partial credit. */
(function () {
  'use strict';

  var state = {
    bankFile: null,       // encrypted bank file object (public data)
    session: null,        // { name, dataKey, dataKeyRaw, bank } — memory only
    questions: [],        // decrypted questions — memory only
    filtered: [],         // questions after category filter
    index: 0,
    mode: 'tutor',        // 'tutor' | 'timed'
    category: 'all',
    answers: {},          // id -> array of selected option letters
    submitted: {},        // id -> true once graded in Tutor mode
    flagged: {},          // id -> true
    startTime: null,
    progressKey: null, // 'nclex-progress-' + SHA-256(display name), set at login
    timerId: null,
    elapsed: 0,
    finished: false
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- theme ---------- */
  function applyTheme() {
    var saved = null;
    try { saved = localStorage.getItem('nclex-theme'); } catch (e) {}
    var dark = saved ? saved === 'dark'
      : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    var btn = $('themeToggle');
    if (btn) btn.textContent = dark ? '☀️ 浅色' : '🌙 深色';
  }
  function toggleTheme() {
    var cur = document.documentElement.getAttribute('data-theme');
    var next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('nclex-theme', next); } catch (e) {}
    applyTheme();
  }

  /* ---------- watermark ---------- */
  function buildWatermark() {
    var old = $('watermark');
    if (old) old.remove();
    var wm = document.createElement('div');
    wm.id = 'watermark';
    wm.setAttribute('aria-hidden', 'true');
    // Tile the name many times so it covers the whole screen.
    var name = state.session ? state.session.name : '';
    wm.textContent = Array(90).fill(name).join('   ');
    document.body.appendChild(wm);
    return wm;
  }
  function watchWatermark() {
    // Restore the watermark if it is removed or emptied from the DOM.
    var observer = new MutationObserver(function () {
      var wm = $('watermark');
      var expected = state.session ? Array(90).fill(state.session.name).join('   ') : '';
      if (!wm || wm.textContent !== expected) {
        buildWatermark();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  /* ---------- anti-copy deterrence (cannot block screenshots) ---------- */
  function installDeterrence() {
    document.addEventListener('copy', function (e) { e.preventDefault(); });
    document.addEventListener('cut', function (e) { e.preventDefault(); });
    document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('dragstart', function (e) { e.preventDefault(); });
    document.addEventListener('selectstart', function (e) {
      // Allow selection only inside inputs / textareas.
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      e.preventDefault();
    });
  }

  /* ---------- progress (ID + result only) ---------- */
  function progressKey() { return state.progressKey || 'nclex-progress-v1'; }
  async function progressKeyForName(name) {
    try {
      var digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(name));
      var hex = Array.from(new Uint8Array(digest)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
      return 'nclex-progress-' + hex;
    } catch (e) { return 'nclex-progress-v1'; }
  }
  function loadProgress() {
    try { return JSON.parse(localStorage.getItem(progressKey()) || '{}'); } catch (e) { return {}; }
  }
  function saveProgress(id, correct) {
    try {
      var p = loadProgress();
      p[id] = { correct: !!correct, at: new Date().toISOString().slice(0, 10) };
      localStorage.setItem(progressKey(), JSON.stringify(p));
    } catch (e) {}
  }

  /* ---------- login ---------- */
  async function doLogin() {
    var pass = $('passInput').value.trim();
    var err = $('loginError');
    err.textContent = '';
    if (!$('noticeCheck').checked) {
      err.textContent = '请先勾选并确认使用须知。';
      return;
    }
    if (!pass) { err.textContent = '请输入口令。'; return; }
    $('loginBtn').disabled = true;
    $('loginBtn').textContent = '验证中…';
    var t0 = Date.now();
    var result = null;
    try {
      result = await NCLEXCrypto.tryUnlock(state.bankFile, pass);
    } catch (e) { result = null; }
    // Generic error after a short delay; never reveal which part failed.
    var wait = 800 - (Date.now() - t0);
    if (wait > 0) await new Promise(function (r) { setTimeout(r, wait); });
    $('loginBtn').disabled = false;
    $('loginBtn').textContent = '进入练习';
    if (!result) {
      err.textContent = '口令不正确，请重试。';
      $('passInput').value = '';
      return;
    }
    state.session = result;
    state.progressKey = await progressKeyForName(result.name);
    state.questions = result.bank.questions || [];
    state.mode = $('modeSelect').value;
    $('loginScreen').classList.add('hidden');
    $('appScreen').classList.remove('hidden');
    $('userName').textContent = result.name;
    buildWatermark();
    watchWatermark();
    buildCategoryFilter();
    applyFilter();
    startTimer();
  }

  function buildCategoryFilter() {
    var cats = [];
    state.questions.forEach(function (q) { if (cats.indexOf(q.category) === -1) cats.push(q.category); });
    var sel = $('categoryFilter');
    sel.innerHTML = '<option value="all">全部类别</option>' +
      cats.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('');
  }

  function applyFilter() {
    state.category = $('categoryFilter').value;
    state.filtered = state.category === 'all'
      ? state.questions.slice()
      : state.questions.filter(function (q) { return q.category === state.category; });
    state.index = 0;
    state.finished = false;
    $('resultsScreen').classList.add('hidden');
    $('quizArea').classList.remove('hidden');
    renderNavigator();
    renderQuestion();
  }

  /* ---------- timer ---------- */
  function startTimer() {
    state.startTime = Date.now();
    state.elapsed = 0;
    clearInterval(state.timerId);
    state.timerId = setInterval(function () {
      state.elapsed = Math.floor((Date.now() - state.startTime) / 1000);
      var m = String(Math.floor(state.elapsed / 60)).padStart(2, '0');
      var s = String(state.elapsed % 60).padStart(2, '0');
      var el = $('timer');
      if (el) el.textContent = m + ':' + s;
    }, 1000);
  }

  /* ---------- rendering ---------- */
  function currentQ() { return state.filtered[state.index]; }

  function renderNavigator() {
    var nav = $('navigator');
    nav.innerHTML = '';
    state.filtered.forEach(function (q, i) {
      var b = document.createElement('button');
      b.className = 'nav-btn' + (i === state.index ? ' current' : '') +
        (state.answers[q.id] ? ' answered' : '') +
        (state.flagged[q.id] ? ' flagged' : '');
      b.textContent = (i + 1) + (state.flagged[q.id] ? ' ⚑' : '');
      b.addEventListener('click', function () { state.index = i; renderNavigator(); renderQuestion(); });
      nav.appendChild(b);
    });
  }

  function grade(q) {
    var sel = (state.answers[q.id] || []).slice().sort();
    var correct = q.correct.slice().sort();
    return sel.length === correct.length && sel.every(function (v, i) { return v === correct[i]; });
  }

  function renderQuestion() {
    var q = currentQ();
    if (!q) { $('stem').textContent = '该类别下没有题目。'; return; }
    $('qCounter').textContent = '第 ' + (state.index + 1) + ' / ' + state.filtered.length + ' 题';
    $('flagBtn').textContent = state.flagged[q.id] ? '⚑ 已标记' : '⚑ 标记';
    $('stem').textContent = q.stem;
    $('qMeta').textContent = q.category + ' · ' + (q.type === 'SATA' ? '多选 (SATA)：选出所有正确项' : '单选 (MCQ)') +
      ' · ' + q.id;
    var box = $('options');
    box.innerHTML = '';
    var submitted = !!state.submitted[q.id];
    q.options.forEach(function (opt, i) {
      var letter = String.fromCharCode(65 + i); // A, B, C...
      var label = document.createElement('label');
      label.className = 'option';
      var input = document.createElement('input');
      input.type = q.type === 'SATA' ? 'checkbox' : 'radio';
      input.name = 'opt-' + q.id;
      input.value = letter;
      input.checked = (state.answers[q.id] || []).indexOf(letter) !== -1;
      input.disabled = submitted && state.mode === 'tutor';
      input.addEventListener('change', function () {
        var cur = state.answers[q.id] || [];
        if (q.type === 'SATA') {
          if (input.checked && cur.indexOf(letter) === -1) cur.push(letter);
          if (!input.checked) cur = cur.filter(function (v) { return v !== letter; });
        } else {
          cur = [letter];
        }
        state.answers[q.id] = cur;
        renderNavigator();
      });
      var span = document.createElement('span');
      span.innerHTML = '<strong>' + letter + '.</strong> ' + esc(opt);
      label.appendChild(input);
      label.appendChild(span);
      if (submitted && state.mode === 'tutor') {
        if (q.correct.indexOf(letter) !== -1) label.classList.add('correct-opt');
        else if ((state.answers[q.id] || []).indexOf(letter) !== -1) label.classList.add('wrong-opt');
      }
      box.appendChild(label);
    });
    // Feedback area
    var fb = $('feedback');
    if (submitted && state.mode === 'tutor') {
      var ok = grade(q);
      fb.classList.remove('hidden');
      fb.innerHTML = '<p><strong>' + (ok ? '✅ 答对了' : '❌ 答错了') +
        '</strong> 正确答案：' + esc(q.correct.join(', ')) + '</p><p>' + esc(q.rationale) + '</p>';
    } else {
      fb.classList.add('hidden');
      fb.innerHTML = '';
    }
    $('submitBtn').style.display = (state.mode === 'tutor' && !submitted) ? '' : 'none';
    $('nextBtn').textContent = state.index === state.filtered.length - 1 ? '交卷并看成绩' : '下一题';
    renderNavigator();
  }

  function submitCurrent() {
    var q = currentQ();
    if (!q) return;
    if (!(state.answers[q.id] && state.answers[q.id].length)) {
      alert('请先选择一个答案。');
      return;
    }
    state.submitted[q.id] = true;
    saveProgress(q.id, grade(q));
    renderQuestion();
  }

  function finishTest() {
    clearInterval(state.timerId);
    state.finished = true;
    var total = state.filtered.length;
    var correctCount = 0;
    var byCat = {};
    var wrong = [];
    state.filtered.forEach(function (q) {
      var ok = grade(q);
      if (!byCat[q.category]) byCat[q.category] = { total: 0, correct: 0 };
      byCat[q.category].total++;
      if (ok) { correctCount++; byCat[q.category].correct++; }
      else wrong.push(q);
      saveProgress(q.id, ok);
    });
    $('quizArea').classList.add('hidden');
    var res = $('resultsScreen');
    res.classList.remove('hidden');
    var pct = total ? Math.round(correctCount / total * 100) : 0;
    var html = '<h2>成绩：' + correctCount + ' / ' + total + '（' + pct + '%）</h2>' +
      '<p>用时：' + Math.floor(state.elapsed / 60) + ' 分 ' + (state.elapsed % 60) + ' 秒 · 模式：' +
      (state.mode === 'tutor' ? 'Tutor（辅导）' : 'Timed Test（限时模拟）') + '</p><h3>按类别正确率</h3><ul>' +
      Object.keys(byCat).map(function (c) {
        var b = byCat[c];
        return '<li>' + esc(c) + '：' + b.correct + ' / ' + b.total + '（' + Math.round(b.correct / b.total * 100) + '%）</li>';
      }).join('') + '</ul>';
    if (wrong.length) {
      html += '<h3>错题（' + wrong.length + ' 道）</h3>' + wrong.map(function (q) {
        return '<div class="wrong-item"><p><strong>' + esc(q.id) + ' · ' + esc(q.category) + '</strong></p>' +
          '<p>' + esc(q.stem) + '</p><p>正确答案：' + esc(q.correct.join(', ')) + '</p><p>' + esc(q.rationale) + '</p></div>';
      }).join('');
    } else {
      html += '<p>🎉 全部答对！</p>';
    }
    html += '<button id="restartBtn" class="btn primary">再练一次</button>';
    res.innerHTML = html;
    $('restartBtn').addEventListener('click', function () {
      state.answers = {}; state.submitted = {}; state.flagged = {};
      res.classList.add('hidden');
      $('quizArea').classList.remove('hidden');
      state.index = 0;
      applyFilter();
      startTimer();
    });
    window.scrollTo(0, 0);
  }

  /* ---------- init ---------- */
  async function init() {
    // Register the service worker (PWA). It caches only the app shell;
    // bank files always go to the network (see sw.js). A failed
    // registration must never break the app, so errors are ignored.
    if ('serviceWorker' in navigator) {
      try { await navigator.serviceWorker.register('sw.js'); } catch (e) {}
    }
    applyTheme();
    installDeterrence();
    $('themeToggle').addEventListener('click', toggleTheme);
    try {
      state.bankFile = await NCLEXDataLoader.loadBankFile();
      $('bankStatus').textContent = '题库已加载（加密，版本 ' + state.bankFile.version + '）。请输入你的口令。';
    } catch (e) {
      $('bankStatus').textContent = '题库加载失败：' + e.message;
      $('loginBtn').disabled = true;
    }
    $('loginBtn').addEventListener('click', doLogin);
    $('passInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });
    $('logoutBtn').addEventListener('click', function () {
      // Clear all in-memory secrets by reloading the page.
      location.reload();
    });
    $('categoryFilter').addEventListener('change', applyFilter);
    $('modeSelect').addEventListener('change', function () { state.mode = $('modeSelect').value; });
    $('flagBtn').addEventListener('click', function () {
      var q = currentQ(); if (!q) return;
      state.flagged[q.id] = !state.flagged[q.id];
      renderQuestion();
    });
    $('submitBtn').addEventListener('click', submitCurrent);
    $('prevBtn').addEventListener('click', function () {
      if (state.index > 0) { state.index--; renderQuestion(); }
    });
    $('nextBtn').addEventListener('click', function () {
      if (state.index < state.filtered.length - 1) { state.index++; renderQuestion(); }
      else finishTest();
    });
    $('finishBtn').addEventListener('click', finishTest);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
