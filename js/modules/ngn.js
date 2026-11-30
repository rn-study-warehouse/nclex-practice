/* NGN 专项训练模块（v5 模块框架）。
   数据来自 js/app.js 的只读桥 window.NCLEXApp.getNGNQuestions()
   （解密后题库 bank.ngn，全部在内存里）；题型定义、校验、评分与
   渲染全部在 js/ngn.js（NCLEXNGN），本模块只负责流程：首页、
   组卷、做题、交卷、成绩。进度与 MCQ 共用同一套本地进度（只存
   题号 + 对错 + 日期）：满分算答对，其余算答错；按点得分本身只
   显示在反馈里，不存。
   本站只训练 NGN 题型格式，不是 CAT 自适应模拟，没有自适应算法与
   校准题库，不预测 NCLEX 结果。 */
(function () {
  'use strict';
  var U = window.NCLEXModuleUtil;

  function app() { return window.NCLEXApp || null; }
  function ngn() { return window.NCLEXNGN || null; }
  function esc(s) { return U ? U.esc(s) : String(s); }

  var state = {
    screen: 'home',   // 'home' | 'quiz' | 'results'
    quiz: [], index: 0,
    answers: {},      // id -> NCLEXNGN.gradeNGN 形状的作答
    submitted: {},    // id -> true（已在 Tutor 模式提交并记过进度）
    renderer: null,   // 当前 NCLEXNGN 渲染句柄 {getAnswer}
    qStart: null,
    resultsHtml: '',
    homeNote: ''
  };

  function $(view, id) { return view.querySelector('#' + id); }

  function shellHtml() {
    return '<div class="view-head"><h2>NGN 专项训练 <span class="badge sample">SAMPLE 示例题</span></h2>' +
      '<p>练的是 NGN 题型格式：蝴蝶题、趋势题、矩阵、下拉填空、拖拽、高亮、选 N 项、排序，以及 Unfolding Case Study（一个病例带多道题）。全部题目均为自编虚构示例题。</p>' +
      '<p><strong>诚实说明：本站只训练 NGN 题型格式，不是 CAT 自适应模拟。</strong>本站没有自适应算法与校准题库，不能预测 NCLEX 考试结果。计分按题型说明执行：多数题型按点给分；下拉推理与拖拽推理无部分分，须整题全对才得分；矩阵每行独立计分；蝴蝶题按条件、行动、监测参数分别计分。</p></div>' +
      '<div class="mod-card" id="ngnHomeCard">' +
      '<div class="tb-group"><button id="ngnModeBtn" class="btn" type="button">模式：Tutor 辅导</button></div>' +
      '<h3>Unfolding Case Study（病例连续做题）</h3><div id="ngnCaseList"></div>' +
      '<h3>单项题型（按题型练）</h3><div id="ngnTypeList"></div></div>' +
      '<div class="mod-card hidden" id="ngnQuizCard">' +
      '<div class="qmeta"><span id="ngnCounter">第 1 / 1 题</span>' +
      '<span id="ngnTypeBadge" class="badge sample"></span> <span id="ngnSkillBadge" class="badge"></span></div>' +
      '<p id="ngnMeta" class="muted"></p><div id="ngnCasePanel"></div>' +
      '<p id="ngnStem" class="stem"></p><p id="ngnScoring" class="muted"></p>' +
      '<div id="ngnBody"></div><div id="ngnFeedback" class="feedback hidden"></div>' +
      '<div class="bottombar">' +
      '<button id="ngnPrevBtn" class="btn" type="button">上一题</button>' +
      '<button id="ngnSubmitBtn" class="btn primary" type="button">提交本题</button>' +
      '<button id="ngnNextBtn" class="btn" type="button">下一题</button>' +
      '<button id="ngnFinishBtn" class="btn" type="button">交卷</button></div>' +
      '<div class="bottombar"><button id="ngnBackBtn" class="btn" type="button">返回 NGN 首页</button></div></div>' +
      '<div id="ngnResultsScreen" class="mod-card hidden"></div>';
  }

  function buildHome(view) {
    var a = app(), N = ngn();
    var list = $(view, 'ngnCaseList');
    var tl = $(view, 'ngnTypeList');
    if (!a || !a.isLoggedIn()) {
      list.innerHTML = U.emptyNote('请先登录后查看 NGN 训练。');
      tl.innerHTML = '';
      return;
    }
    if (!N) {
      list.innerHTML = U.emptyNote('NGN 模块未加载，请刷新页面重试。');
      tl.innerHTML = '';
      return;
    }
    var questions = a.getNGNQuestions();
    list.innerHTML = '';
    var cases = {};
    questions.forEach(function (q) { if (q.caseId) (cases[q.caseId] = cases[q.caseId] || []).push(q); });
    var caseIds = Object.keys(cases).sort();
    if (!caseIds.length) list.innerHTML = '<p class="muted">本期题库没有 Unfolding Case Study。</p>';
    caseIds.forEach(function (cid) {
      var items = cases[cid].slice().sort(function (x, y) { return (x.caseOrder || 0) - (y.caseOrder || 0); });
      var title = (items[0].case && items[0].case.title) || cid;
      var row = document.createElement('div');
      row.className = 'ngn-type-row';
      var grow = document.createElement('div');
      grow.className = 'grow';
      grow.innerHTML = '<strong>' + esc(title) + '</strong><div class="muted">' + items.length +
        ' 道关联题 · ' + esc(items.map(function (q) { return N.typeLabel(q.type); }).join('、')) + '</div>';
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn primary'; btn.textContent = '开始病例';
      btn.addEventListener('click', function () { startQuiz(view, items); });
      row.appendChild(grow); row.appendChild(btn);
      list.appendChild(row);
    });
    tl.innerHTML = '';
    var byType = {};
    questions.forEach(function (q) { if (!q.caseId) (byType[q.type] = byType[q.type] || []).push(q); });
    var types = Object.keys(byType).sort();
    if (!types.length) tl.innerHTML = '<p class="muted">本期题库没有单项 NGN 题。</p>';
    types.forEach(function (t) {
      var items = byType[t];
      var row = document.createElement('div');
      row.className = 'ngn-type-row';
      var grow = document.createElement('div');
      grow.className = 'grow';
      grow.innerHTML = '<strong>' + esc(N.typeLabel(t)) + '</strong><div class="muted">' +
        items.length + ' 道 · ' + esc(N.scoringNote(items[0])) + '</div>';
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn'; btn.textContent = '练这组';
      btn.addEventListener('click', function () { startQuiz(view, items); });
      row.appendChild(grow); row.appendChild(btn);
      tl.appendChild(row);
    });
    if (!questions.length) {
      list.innerHTML = '<p class="muted">本期题库没有 NGN 题。</p>';
      tl.innerHTML = '';
    }
    if (state.homeNote) {
      var n = document.createElement('p');
      n.className = 'error';
      n.textContent = state.homeNote;
      state.homeNote = '';
      $(view, 'ngnHomeCard').insertBefore(n, $(view, 'ngnHomeCard').firstChild);
    }
  }

  // 三张卡的显隐只由 state.screen 决定，任何路径都不许同时显示两张卡。
  function syncCards(view) {
    var home = $(view, 'ngnHomeCard');
    var quiz = $(view, 'ngnQuizCard');
    var res = $(view, 'ngnResultsScreen');
    if (!home || !quiz || !res) return;
    home.classList.toggle('hidden', state.screen !== 'home');
    quiz.classList.toggle('hidden', state.screen !== 'quiz');
    res.classList.toggle('hidden', state.screen !== 'results');
  }

  // 把指定的卡滚动到视野内（手机上做题卡在首页卡下面，必须滚过去；
  // 不要用 window.scrollTo(0, 0)，滚动容器是 .shell-main）。
  function scrollCardIntoView(view, id) {
    var c = $(view, id);
    if (c && typeof c.scrollIntoView === 'function') {
      try { c.scrollIntoView({ block: 'start' }); } catch (e) { c.scrollIntoView(); }
    }
  }

  function startQuiz(view, list) {
    if (!list || !list.length) {
      state.screen = 'home';
      state.homeNote = '这组没有题目，已返回首页。';
      syncCards(view);
      buildHome(view);
      scrollCardIntoView(view, 'ngnHomeCard');
      return;
    }
    state.quiz = list.slice();
    state.index = 0;
    state.answers = {}; state.submitted = {}; state.renderer = null;
    state.screen = 'quiz';
    syncCards(view);
    renderQuestion(view);
    scrollCardIntoView(view, 'ngnQuizCard');
  }

  function current() { return state.quiz[state.index]; }

  function collectAnswer() {
    var q = current();
    if (q && state.renderer && state.renderer.getAnswer) {
      state.answers[q.id] = state.renderer.getAnswer();
    }
  }

  function renderQuestion(view) {
    var a = app(), N = ngn();
    var q = current();
    var fb = $(view, 'ngnFeedback');
    if (!q) {
      $(view, 'ngnStem').textContent = '这组没有题目。';
      $(view, 'ngnBody').innerHTML = '';
      fb.classList.add('hidden');
      return;
    }
    var submitted = !!state.submitted[q.id];
    $(view, 'ngnCounter').textContent = '第 ' + (state.index + 1) + ' / ' + state.quiz.length + ' 题';
    $(view, 'ngnTypeBadge').textContent = N.typeLabel(q.type);
    $(view, 'ngnSkillBadge').textContent = N.skillLabel(q.skill);
    $(view, 'ngnMeta').textContent = q.category + ' · 难度 ' + (q.difficulty || 2) + ' · ' + q.id +
      (q.caseId ? ' · ' + q.caseId + ' 第 ' + (q.caseOrder || '?') + ' 题' : '') +
      ' · 模式：' + (a.getMode() === 'tutor' ? 'Tutor 辅导' : 'Timed 限时');
    var panel = $(view, 'ngnCasePanel');
    panel.innerHTML = '';
    var caseEl = N.renderCase(q.case, q.phase);
    if (caseEl) panel.appendChild(caseEl);
    $(view, 'ngnStem').textContent = q.stem;
    $(view, 'ngnScoring').textContent = N.scoringNote(q);
    state.qStart = Date.now();
    var body = $(view, 'ngnBody');
    var saved = state.answers[q.id] !== undefined ? state.answers[q.id] : N.defaultAnswer(q);
    state.renderer = N.renderNGNItem(body, q, { answer: saved, submitted: submitted });
    if (submitted) {
      var g = N.gradeNGN(q, state.answers[q.id]);
      fb.classList.remove('hidden');
      fb.innerHTML = '<p><strong>' + (g.full ? '✅ 满分' : '得分 ' + g.earned + ' / ' + g.max) + '</strong> ' +
        esc(N.correctText(q)) + '</p><p>' + esc(q.rationale) + '</p>' +
        (q.takeaway ? '<h3>要点</h3><p>' + esc(q.takeaway) + '</p>' : '');
    } else {
      fb.classList.add('hidden');
      fb.innerHTML = '';
    }
    $(view, 'ngnSubmitBtn').style.display = (a.getMode() === 'tutor' && !submitted) ? '' : 'none';
    $(view, 'ngnModeBtn').textContent = a.getMode() === 'tutor' ? '模式：Tutor 辅导' : '模式：Timed 限时';
    $(view, 'ngnNextBtn').textContent = state.index === state.quiz.length - 1 ? '交卷并看成绩' : '下一题';
  }

  function submitCurrent(view) {
    var a = app(), N = ngn();
    var q = current();
    if (!q) return;
    collectAnswer();
    var g = N.gradeNGN(q, state.answers[q.id]);
    if (a && !state.submitted[q.id]) a.recordResult(q.id, g.full);
    state.submitted[q.id] = true;
    renderQuestion(view);
  }

  function finish(view) {
    var a = app(), N = ngn();
    if (!state.quiz.length) return;
    collectAnswer();
    var totalMax = 0, totalEarned = 0, fullCount = 0;
    var wrong = [];
    state.quiz.forEach(function (q) {
      var g = N.gradeNGN(q, state.answers[q.id]);
      totalMax += g.max; totalEarned += g.earned;
      if (g.full) fullCount++;
      else wrong.push({ q: q, g: g });
      if (a && !state.submitted[q.id]) {
        a.recordResult(q.id, g.full);
        state.submitted[q.id] = true;
      }
    });
    var pct = totalMax ? Math.round(totalEarned / totalMax * 100) : 0;
    var html = '<h2>成绩：' + totalEarned + ' / ' + totalMax + ' 分（' + pct + '%）· 满分 ' + fullCount + ' / ' + state.quiz.length + ' 题</h2>' +
      '<p>模式：' + (a.getMode() === 'tutor' ? 'Tutor（辅导）' : 'Timed Test（限时模拟）') + '</p>' +
      '<p class="muted">这是 NGN 题型格式练习的得分，不能预测 NCLEX 考试结果。</p>';
    if (wrong.length) {
      html += '<h3>未满分的题（' + wrong.length + ' 道）</h3>' + wrong.map(function (w) {
        return '<div class="wrong-item"><p><strong>' + esc(w.q.id) + ' · ' + esc(N.typeLabel(w.q.type)) +
          '</strong>（' + w.g.earned + ' / ' + w.g.max + ' 分）</p><p>' + esc(w.q.stem) +
          '</p><p>' + esc(N.correctText(w.q)) + '</p><p>' + esc(w.q.rationale) + '</p></div>';
      }).join('');
    } else {
      html += '<p>🎉 全部满分！</p>';
    }
    html += '<button id="ngnRestartBtn" class="btn primary" type="button">再练一次这组题</button> ' +
      '<button id="ngnBackBtn2" class="btn" type="button">返回 NGN 首页</button>';
    state.resultsHtml = html;
    state.screen = 'results';
    syncCards(view);
    var res = $(view, 'ngnResultsScreen');
    res.innerHTML = html;
    wireResultButtons(view, res);
    scrollCardIntoView(view, 'ngnResultsScreen');
  }

  function wireResultButtons(view, res) {
    $(view, 'ngnRestartBtn').addEventListener('click', function () {
      state.answers = {}; state.submitted = {}; state.renderer = null;
      state.index = 0;
      state.screen = 'quiz';
      syncCards(view);
      renderQuestion(view);
      scrollCardIntoView(view, 'ngnQuizCard');
    });
    $(view, 'ngnBackBtn2').addEventListener('click', function () {
      state.screen = 'home';
      syncCards(view);
      buildHome(view);
      scrollCardIntoView(view, 'ngnHomeCard');
    });
  }

  function render(view) {
    var a = app();
    view.innerHTML = shellHtml();
    $(view, 'ngnModeBtn').addEventListener('click', function () {
      if (!a) return;
      a.setMode(a.getMode() === 'tutor' ? 'timed' : 'tutor');
      if (state.screen === 'quiz') renderQuestion(view);
      else $(view, 'ngnModeBtn').textContent = a.getMode() === 'tutor' ? '模式：Tutor 辅导' : '模式：Timed 限时';
    });
    $(view, 'ngnSubmitBtn').addEventListener('click', function () { submitCurrent(view); });
    $(view, 'ngnPrevBtn').addEventListener('click', function () {
      if (state.index > 0) { collectAnswer(); state.index--; renderQuestion(view); }
    });
    $(view, 'ngnNextBtn').addEventListener('click', function () {
      collectAnswer();
      if (state.index < state.quiz.length - 1) { state.index++; renderQuestion(view); }
      else finish(view);
    });
    $(view, 'ngnFinishBtn').addEventListener('click', function () { finish(view); });
    $(view, 'ngnBackBtn').addEventListener('click', function () {
      collectAnswer();
      state.screen = 'home';
      syncCards(view);
      buildHome(view);
      scrollCardIntoView(view, 'ngnHomeCard');
    });
    // 空组保护：quiz 状态但没有题，不得显示空白，直接回首页并提示。
    if (state.screen === 'quiz' && !state.quiz.length) {
      state.screen = 'home';
      state.homeNote = '这组没有题目，已返回首页。';
    }
    syncCards(view);
    if (state.screen === 'quiz') {
      renderQuestion(view);
    } else if (state.screen === 'results') {
      var res = $(view, 'ngnResultsScreen');
      res.innerHTML = state.resultsHtml;
      wireResultButtons(view, res);
    } else {
      buildHome(view);
    }
  }

  function jumpToQuestion(id) {
    var a = app();
    if (!a) return;
    var found = null;
    a.getNGNQuestions().forEach(function (q) { if (q.id === id) found = q; });
    if (!found) return;
    state.quiz = [found];
    state.index = 0;
    state.answers = {}; state.submitted = {}; state.renderer = null;
    state.screen = 'quiz';
    if (window.NCLEXLayout) window.NCLEXLayout.showModule('ngn');
    var c = document.getElementById('ngnQuizCard');
    if (c && typeof c.scrollIntoView === 'function') {
      try { c.scrollIntoView({ block: 'start' }); } catch (e) { c.scrollIntoView(); }
    }
  }

  window.NCLEXNGNModule = {
    startQuiz: function (list) {
      if (!list || !list.length) {
        state.screen = 'home';
        state.homeNote = '这组没有题目，已返回首页。';
        if (window.NCLEXLayout) window.NCLEXLayout.showModule('ngn');
        return;
      }
      state.quiz = list.slice();
      state.index = 0;
      state.answers = {}; state.submitted = {}; state.renderer = null;
      state.screen = 'quiz';
      if (window.NCLEXLayout) window.NCLEXLayout.showModule('ngn');
      var c = document.getElementById('ngnQuizCard');
      if (c && typeof c.scrollIntoView === 'function') {
        try { c.scrollIntoView({ block: 'start' }); } catch (e) { c.scrollIntoView(); }
      }
    },
    jumpToQuestion: jumpToQuestion
  };

  window.NCLEXLayout.register({
    id: 'ngn', title: 'NGN 专项训练', group: '学习', icon: '🦋',
    render: render
  });
})();
