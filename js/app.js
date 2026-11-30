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
    ngnQuestions: [],     // decrypted NGN questions (bank.ngn) — memory only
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

  /* ---------- 对其他模块的只读桥（NCLEXApp） ----------
     【与数据流相关的改动，在此集中说明】
     新增 window.NCLEXApp，只读暴露内存里的题目与本地进度，供本站
     其他模块（错题本、收藏夹、总览、搜索）使用；同源同页，不经过
     网络，不改变任何存储格式：
     - 题目仍只在内存里（state.questions），不写入任何存储；
     - 进度仍只存题号 + 对错 + 日期（原有 localStorage key）；
     - 新增两个同模式的本地 key，只存题号数组：
       'nclex-favorites-<显示名SHA-256>'（收藏）、
       'nclex-mastered-<显示名SHA-256>'（已掌握，用于从错题本隐藏）。
     crypto.js、解密流程、UPDATE/REVOKE、进度格式均未动。 */
  function hashSuffix() {
    var k = state.progressKey || 'nclex-progress-v1';
    return k.replace(/^nclex-progress-/, '');
  }
  function favKey() { return 'nclex-favorites-' + hashSuffix(); }
  function masteredKey() { return 'nclex-mastered-' + hashSuffix(); }
  function loadIdList(key) {
    try { var v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; }
    catch (e) { return []; }
  }
  function saveIdList(key, list) {
    try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) {}
  }
  function findQuestion(id) {
    for (var i = 0; i < state.questions.length; i++) if (state.questions[i].id === id) return state.questions[i];
    return null;
  }
  function findNGNQuestion(id) {
    for (var i = 0; i < state.ngnQuestions.length; i++) if (state.ngnQuestions[i].id === id) return state.ngnQuestions[i];
    return null;
  }
  function isNGNId(id) { return typeof id === 'string' && id.indexOf('NGN') === 0; }
  function getStats() {
    var p = loadProgress();
    var total = state.questions.length, attempted = 0, correct = 0;
    var dates = {}, byCatMap = {}, last7Map = {};
    var today = new Date();
    state.questions.forEach(function (q) {
      if (!byCatMap[q.category]) byCatMap[q.category] = { name: q.category, total: 0, correct: 0 };
      byCatMap[q.category].total++;
      var rec = p[q.id];
      if (rec) {
        attempted++;
        if (rec.correct) { correct++; byCatMap[q.category].correct++; }
        if (rec.at) {
          dates[rec.at] = true;
          last7Map[rec.at] = last7Map[rec.at] || { total: 0, correct: 0 };
          last7Map[rec.at].total++;
          if (rec.correct) last7Map[rec.at].correct++;
        }
      }
    });
    var byCat = Object.keys(byCatMap).map(function (k) {
      var b = byCatMap[k];
      return { name: b.name, total: b.total, correct: b.correct,
        pct: b.total ? Math.round(b.correct / b.total * 100) : 0 };
    });
    var last7 = [];
    for (var d = 6; d >= 0; d--) {
      var dt = new Date(today.getTime() - d * 86400000);
      var ds = dt.toISOString().slice(0, 10);
      var r = last7Map[ds];
      if (r) last7.push({ date: ds, total: r.total, correct: r.correct,
        pct: r.total ? Math.round(r.correct / r.total * 100) : 0 });
    }
    var streak = 0;
    for (var s = 0; s < 365; s++) {
      var sd = new Date(today.getTime() - s * 86400000).toISOString().slice(0, 10);
      if (dates[sd]) streak++;
      else break;
    }
    return {
      total: total, attempted: attempted, correct: correct,
      accuracy: attempted ? Math.round(correct / attempted * 100) : 0,
      days: Object.keys(dates).length, streak: streak,
      byCat: byCat, last7: last7
    };
  }
  window.NCLEXApp = {
    isLoggedIn: function () { return !!state.session; },
    getUserName: function () { return state.session ? state.session.name : ''; },
    getQuestions: function () { return state.questions.slice(); },
    getNGNQuestions: function () { return state.ngnQuestions.slice(); },
    getMode: function () { return state.mode; },
    setMode: function (m) { if (m === 'tutor' || m === 'timed') state.mode = m; },
    // NGN 进度与 MCQ 共用同一套本地进度（只存题号 + 对错 + 日期）：
    // 满分算答对，其余算答错；按点得分本身只显示在反馈里，不存。
    recordResult: function (id, correct) { saveProgress(id, !!correct); },
    getProgress: function () { return loadProgress(); },
    getWrongQuestions: function () {
      var p = loadProgress(), mastered = loadIdList(masteredKey());
      return state.questions.concat(state.ngnQuestions).filter(function (q) {
        return p[q.id] && !p[q.id].correct && mastered.indexOf(q.id) === -1;
      });
    },
    getFavoriteQuestions: function () {
      var favs = loadIdList(favKey());
      return favs.map(findQuestion).filter(function (q) { return !!q; });
    },
    isFavorite: function (id) { return loadIdList(favKey()).indexOf(id) !== -1; },
    toggleFavorite: function (id) {
      var list = loadIdList(favKey());
      var i = list.indexOf(id);
      if (i === -1) list.push(id); else list.splice(i, 1);
      saveIdList(favKey(), list);
      return i === -1;
    },
    markMastered: function (id) {
      var list = loadIdList(masteredKey());
      if (list.indexOf(id) === -1) list.push(id);
      saveIdList(masteredKey(), list);
    },
    jumpToQuestion: function (id) {
      if (!state.session) return;
      // NGN 题交给 NGN 模块（单题开练）；MCQ/SATA 走原有刷题视图。
      if (isNGNId(id) && window.NCLEXNGNModule && typeof window.NCLEXNGNModule.jumpToQuestion === 'function') {
        window.NCLEXNGNModule.jumpToQuestion(id);
        return;
      }
      if (window.NCLEXLayout) window.NCLEXLayout.showModule('practice');
      var sel = $('categoryFilter');
      if (sel) sel.value = 'all';
      applyFilter();
      for (var i = 0; i < state.filtered.length; i++) {
        if (state.filtered[i].id === id) { state.index = i; break; }
      }
      renderQuestion();
      window.scrollTo(0, 0);
    },
    getStats: getStats,
    refreshPractice: function () {
      if (state.session && state.filtered.length) renderQuestion();
    }
  };

  /* ---------- theme ---------- */
  function applyTheme() {
    var saved = null;
    try { saved = localStorage.getItem('nclex-theme'); } catch (e) {}
    var dark = saved ? saved === 'dark'
      : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    var label = dark ? '☀️ 浅色' : '🌙 深色';
    var btn = $('themeToggle');
    if (btn) btn.textContent = label;
    var btnApp = $('themeToggleApp');
    if (btnApp) btnApp.textContent = label;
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

  /* ---------- anti-copy deterrence (cannot block screenshots) ----------
     【与数据流相关的改动】防复制范围缩小到刷题区（#view-practice）、
     NGN 训练区（#view-ngn）与登录页：题目与解析仍受保护；手册、知识
     点、资料等自写学习内容改为允许选中与复制（便于查词、做笔记），
     因为它们不是受保护的题目。 */
  function inProtectedArea(e) {
    var t = e.target;
    if (!t || !t.closest) return false;
    return !!t.closest('#view-practice, #view-ngn, #loginScreen');
  }
  function installDeterrence() {
    document.addEventListener('copy', function (e) { if (inProtectedArea(e)) e.preventDefault(); });
    document.addEventListener('cut', function (e) { if (inProtectedArea(e)) e.preventDefault(); });
    document.addEventListener('contextmenu', function (e) { if (inProtectedArea(e)) e.preventDefault(); });
    document.addEventListener('dragstart', function (e) { if (inProtectedArea(e)) e.preventDefault(); });
    document.addEventListener('selectstart', function (e) {
      // Allow selection only inside inputs / textareas, or outside the
      // protected quiz area (handbook / topics / etc. are copyable).
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (!inProtectedArea(e)) return;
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
    state.ngnQuestions = result.bank.ngn || [];
    state.mode = $('modeSelect').value;
    // 【外壳改动】登录成功后由布局层显示应用外壳（顶栏/导航/工具栏）
    // 并切到刷题模块；题目解密与进度 key 的逻辑未动。
    if (window.NCLEXLayout) window.NCLEXLayout.enterApp(result.name);
    else {
      $('loginScreen').classList.add('hidden');
      $('appScreen').classList.remove('hidden');
      $('userName').textContent = result.name;
    }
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
    var favBtn = $('favBtn');
    if (favBtn) favBtn.textContent = window.NCLEXApp.isFavorite(q.id) ? '★ 已收藏' : '☆ 收藏';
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
    // 【外壳改动】初始化统一布局（顶栏/导航/工具栏/搜索接线）。
    if (window.NCLEXLayout) window.NCLEXLayout.init();
    applyTheme();
    installDeterrence();
    $('themeToggle').addEventListener('click', toggleTheme);
    var themeApp = $('themeToggleApp');
    if (themeApp) themeApp.addEventListener('click', toggleTheme);
    var favBtn = $('favBtn');
    if (favBtn) favBtn.addEventListener('click', function () {
      var q = currentQ(); if (!q) return;
      window.NCLEXApp.toggleFavorite(q.id);
      renderQuestion();
    });
    // 键盘快捷键（仅刷题模块内、且焦点不在输入框时生效）：
    // ← 上一题，→ 下一题，F 标记本题。
    document.addEventListener('keydown', function (e) {
      if (!state.session || state.finished) return;
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      var view = $('view-practice');
      if (!view || view.classList.contains('hidden')) return;
      if (e.key === 'ArrowLeft' && state.index > 0) { state.index--; renderQuestion(); }
      else if (e.key === 'ArrowRight') {
        if (state.index < state.filtered.length - 1) { state.index++; renderQuestion(); }
        else finishTest();
      } else if (e.key === 'f' || e.key === 'F') {
        var q = currentQ(); if (!q) return;
        state.flagged[q.id] = !state.flagged[q.id];
        renderQuestion();
      }
    });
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
