/* 全站知识检索模块。
   查两部分，全部本地、不联网：
   ① 静态索引 content/search-index.json（手册标题、知识点、资料、
      视频标题与关键词，不含任何题目原文）；
   ② 内存里的已解密题目（登录后才有）：按题干、选项、解析全文匹配，
      只在内存里比对，绝不写入任何文件或 localStorage。
   顶栏搜索框由 js/layout.js 接线到这里的 search()。 */
(function () {
  'use strict';
  var U = window.NCLEXModuleUtil;
  var staticIndex = null;
  var lastQuery = '';

  async function loadStatic() {
    if (staticIndex) return staticIndex;
    try {
      staticIndex = await U.fetchJSON('content/search-index.json');
    } catch (e) {
      staticIndex = { entries: [] };
    }
    return staticIndex;
  }

  function match(text, q) {
    return String(text || '').toLowerCase().indexOf(q) !== -1;
  }

  async function doSearch(view, query) {
    lastQuery = query || '';
    var box = view.querySelector('#srBody');
    if (!box) return;
    if (!lastQuery) {
      box.innerHTML = '<div class="empty-note">在上方搜索框输入关键词，例如“手卫生”“ABCDE”“华法林”，可查题目、手册、知识点、资料与视频。</div>';
      return;
    }
    var q = lastQuery.toLowerCase();
    var idx = await loadStatic();
    var groups = { question: [], handbook: [], topic: [], material: [], video: [] };

    /* ① 静态索引（公开内容） */
    (idx.entries || []).forEach(function (e) {
      var hay = [e.title, e.category, (e.keywords || []).join(' ')].join(' ');
      if (match(hay, q)) groups[e.type] ? groups[e.type].push(e) : null;
    });

    /* ② 内存里的已解密题目（登录后才有；只在内存里比对） */
    var a = window.NCLEXApp;
    if (a && a.isLoggedIn()) {
      a.getQuestions().forEach(function (qt) {
        var hay = [qt.id, qt.category, qt.type, qt.stem, qt.options.join(' '), qt.rationale].join(' ');
        if (match(hay, q)) {
          groups.question.push({ type: 'question', title: qt.id + ' · ' + qt.category, sub: qt.stem.slice(0, 60) + '…', ref: qt.id });
        }
      });
    }

    var labels = { question: '题目', handbook: '手册', topic: '知识点', material: '学习资料', video: '视频课程' };
    var total = 0;
    var html = '<p class="muted">搜索“' + U.esc(lastQuery) + '”的结果：</p>';
    Object.keys(groups).forEach(function (type) {
      var list = groups[type];
      if (!list.length) return;
      total += list.length;
      html += '<div class="search-group">' + labels[type] + '（' + list.length + '）</div>';
      html += list.map(function (e, i) {
        return '<div class="list-row" data-type="' + type + '" data-ref="' + U.esc(e.ref || '') + '" data-i="' + i + '">' +
          '<div class="row-main"><div class="row-title">' + U.esc(e.title) + '</div>' +
          (e.sub ? '<div class="row-sub">' + U.esc(e.sub) + '</div>' : '') + '</div></div>';
      }).join('');
    });
    if (!total) {
      var needLogin = !(a && a.isLoggedIn());
      html += U.emptyNote('没有找到相关内容。' + (needLogin ? '（题目需登录后才能搜索）' : '换个关键词试试。'));
    }
    box.innerHTML = html;
    box.querySelectorAll('.list-row').forEach(function (row) {
      row.addEventListener('click', function () {
        openResult(row.getAttribute('data-type'), row.getAttribute('data-ref'));
      });
    });
  }

  function openResult(type, ref) {
    var L = window.NCLEXLayout, a = window.NCLEXApp;
    if (!L) return;
    if (type === 'question') {
      if (a && a.jumpToQuestion) a.jumpToQuestion(ref);
    } else if (type === 'handbook') {
      var hb = L.getModule('handbook');
      if (hb && hb.openById) hb.openById(ref);
    } else if (type === 'topic') {
      var tp = L.getModule('topics');
      if (tp && tp.openById) tp.openById(ref);
    } else if (type === 'material') {
      L.showModule('materials');
    } else if (type === 'video') {
      L.showModule('videos');
    }
  }

  function render(view) {
    view.innerHTML = '<div class="view-head"><h2>全站检索</h2>' +
      '<p>搜索题目、手册、知识点、学习资料与视频课程，全部在本地完成。</p></div>' +
      '<div class="mod-card"><div id="srBody"></div></div>';
    doSearch(view, lastQuery);
  }

  window.NCLEXLayout.register({
    id: 'search', title: '全站检索', group: '学习', icon: '⌕',
    render: render,
    onShow: function (view) { render(view); },
    search: function (q) {
      var view = document.getElementById('view-search');
      if (!view) return;
      if (view.querySelector('#srBody')) doSearch(view, q);
      else { render(view); doSearch(view, q); }
    }
  });
})();
