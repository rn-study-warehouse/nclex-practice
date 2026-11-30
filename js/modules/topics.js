/* 知识点分类与总结模块。
   分类体系与题库 category 一致；要点来自 content/topics.json，
   全部自写、通用护理知识。新增分类或要点：只改 topics.json 即可。
   分类下暂无要点时显示“内容建设中”，不编造内容。 */
(function () {
  'use strict';
  var U = window.NCLEXModuleUtil;
  var dataCache = null;
  var selectedId = null;

  async function loadData() {
    if (dataCache) return dataCache;
    dataCache = await U.fetchJSON('content/topics.json');
    return dataCache;
  }

  function render(view, data) {
    view.innerHTML = '<div class="view-head"><h2>知识点分类与总结</h2>' +
      '<p>按 NCLEX 类别整理的要点总结，点击左侧分类查看。</p></div>' +
      '<div class="topic-layout"><div class="topic-list mod-card" id="tpList"></div>' +
      '<div class="topic-body" id="tpBody"></div></div>';
    var list = view.querySelector('#tpList');
    var body = view.querySelector('#tpBody');
    var cats = data.categories || [];
    if (!cats.length) {
      list.innerHTML = U.emptyNote('暂无分类，后续补充。');
      return;
    }
    if (!selectedId) selectedId = cats[0].id;
    list.innerHTML = cats.map(function (c) {
      var n = (c.points || []).length;
      return '<div class="list-row" data-id="' + U.esc(c.id) + '">' +
        '<div class="row-main"><div class="row-title">' + U.esc(c.name) + '</div>' +
        '<div class="row-sub">' + (n ? n + ' 个要点' : '内容建设中') + '</div></div></div>';
    }).join('');
    list.querySelectorAll('.list-row').forEach(function (row) {
      row.addEventListener('click', function () {
        selectedId = row.getAttribute('data-id');
        showCategory(list, body, data);
      });
    });
    showCategory(list, body, data);
  }

  function showCategory(list, body, data) {
    list.querySelectorAll('.list-row').forEach(function (row) {
      row.classList.toggle('active', row.getAttribute('data-id') === selectedId);
    });
    var cat = null;
    (data.categories || []).forEach(function (c) { if (c.id === selectedId) cat = c; });
    if (!cat) { body.innerHTML = ''; return; }
    var html = '<div class="mod-card"><h3>' + U.esc(cat.name) + '</h3>';
    if (cat.desc) html += '<p class="muted">' + U.esc(cat.desc) + '</p>';
    if (cat.points && cat.points.length) {
      html += '<ul>' + cat.points.map(function (p) { return '<li>' + U.esc(p) + '</li>'; }).join('') + '</ul>';
    } else {
      html += U.emptyNote('该分类的要点正在整理中，后续补充。');
    }
    html += '<p class="notice-box">要点为自写学习总结，供复习参考，不能代替教材与临床规范。</p></div>';
    body.innerHTML = html;
  }

  /* 从搜索模块跳进来时直接打开某分类。 */
  function openById(id) {
    selectedId = id;
    var view = document.getElementById('view-topics');
    if (!view) return;
    if (window.NCLEXLayout) window.NCLEXLayout.showModule('topics');
    if (dataCache) render(view, dataCache);
  }

  window.NCLEXLayout.register({
    id: 'topics', title: '知识点分类与总结', group: '学习', icon: '☰',
    render: function (view) {
      view.innerHTML = '<div class="view-head"><h2>知识点分类与总结</h2></div><p class="muted">正在加载…</p>';
      loadData().then(function (data) { render(view, data); }).catch(function (e) {
        view.innerHTML = '<div class="view-head"><h2>知识点分类与总结</h2></div>' +
          U.emptyNote('知识点加载失败：' + e.message);
      });
    },
    openById: openById
  });
})();
