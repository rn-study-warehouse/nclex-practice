/* 护理知识手册模块。
   目录来自 content/handbook/index.json，文章是本地 HTML 片段
   （content/handbook/*.html），全部自写、通用护理知识，不含任何
   付费教材原文。新增文章：把 HTML 文件放进 content/handbook/，
   再在 index.json 里加一行即可。 */
(function () {
  'use strict';
  var U = window.NCLEXModuleUtil;
  var indexCache = null;
  var currentId = null;

  async function loadIndex() {
    if (indexCache) return indexCache;
    indexCache = await U.fetchJSON('content/handbook/index.json');
    return indexCache;
  }

  function viewHead() {
    return '<div class="view-head"><h2>护理知识手册</h2>' +
      '<p>基础护理知识速查，内容为自写总结，供学习参考，不能代替教材与临床规范。</p></div>';
  }

  async function renderList(view) {
    view.innerHTML = viewHead() + '<div class="mod-card"><div id="hbList"></div></div>';
    var box = view.querySelector('#hbList');
    try {
      var idx = await loadIndex();
      if (!idx.articles || !idx.articles.length) {
        box.innerHTML = U.emptyNote('暂无文章，后续补充。');
        return;
      }
      box.innerHTML = idx.articles.map(function (a) {
        return '<div class="list-row" data-id="' + U.esc(a.id) + '">' +
          '<div class="row-main"><div class="row-title">' + U.esc(a.title) + '</div>' +
          '<div class="row-sub">' + U.esc(a.desc || '') + '</div></div>' +
          '<span class="tag">' + U.esc(a.category || '手册') + '</span></div>';
      }).join('');
      box.querySelectorAll('.list-row').forEach(function (row) {
        row.addEventListener('click', function () { openArticle(view, row.getAttribute('data-id')); });
      });
    } catch (e) {
      box.innerHTML = U.emptyNote('手册目录加载失败：' + e.message);
    }
  }

  async function openArticle(view, id) {
    currentId = id;
    var idx = await loadIndex();
    var art = null;
    (idx.articles || []).forEach(function (a) { if (a.id === id) art = a; });
    if (!art) { renderList(view); return; }
    if (window.NCLEXLayout) window.NCLEXLayout.setToolbar('<button class="back-link" id="hbBack" type="button">← 返回目录</button>');
    view.innerHTML = viewHead() +
      '<div class="mod-card"><div class="article"><h3>' + U.esc(art.title) + '</h3>' +
      '<p class="muted">' + U.esc(art.desc || '') + ' · 示例文章，供学习参考</p>' +
      '<div id="hbBody"><p class="muted">正在加载文章…</p></div></div></div>';
    var back = document.getElementById('hbBack');
    if (back) back.addEventListener('click', function () {
      currentId = null;
      if (window.NCLEXLayout) window.NCLEXLayout.setToolbar('');
      renderList(view);
    });
    try {
      var html = await U.fetchText('content/handbook/' + art.file);
      view.querySelector('#hbBody').innerHTML = html;
    } catch (e) {
      view.querySelector('#hbBody').innerHTML = U.emptyNote('文章加载失败：' + e.message);
    }
  }

  /* 从搜索模块跳进来时直接打开某篇文章。 */
  function openById(id) {
    var view = document.getElementById('view-handbook');
    if (!view) return;
    if (window.NCLEXLayout) window.NCLEXLayout.showModule('handbook');
    openArticle(view, id);
  }

  window.NCLEXLayout.register({
    id: 'handbook', title: '护理知识手册', group: '学习', icon: '▤',
    render: function (view) { renderList(view); },
    onShow: function (view) {
      if (!currentId) renderList(view);
    },
    openById: openById
  });
})();
