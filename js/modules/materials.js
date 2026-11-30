/* 学习资料清单模块。
   清单来自 content/materials/index.json；文件放在 content/materials/。
   新增资料：把 PDF / Word 文件放进 content/materials/，在 index.json
   里加一行（title、format、category、file、size）。file 为空的条目
   显示“文件待上传”，不产生死链接。 */
(function () {
  'use strict';
  var U = window.NCLEXModuleUtil;

  function render(view) {
    view.innerHTML = '<div class="view-head"><h2>学习资料</h2>' +
      '<p>PDF、Word 等学习资料清单。文件保存在本站 content/materials/，打开即下载，不经过任何第三方。</p></div>' +
      '<div class="mod-card"><div class="tb-group" style="margin-bottom:10px">' +
      '<label class="tb-label">格式 <select id="mtFormat"><option value="all">全部格式</option><option>PDF</option><option>Word</option></select></label>' +
      '<label class="tb-label">分类 <select id="mtCat"><option value="all">全部分类</option></select></label>' +
      '</div><div id="mtList"></div></div>' +
      '<div class="notice-box"><strong>如何添加资料：</strong>把 PDF 或 Word 文件放进 content/materials/ 文件夹，' +
      '然后在 content/materials/index.json 里加一行（标题、格式、分类、文件名、大小），刷新页面即可看到；' +
      '不需要改任何代码。</div>';
    var fmt = view.querySelector('#mtFormat');
    var cat = view.querySelector('#mtCat');
    var box = view.querySelector('#mtList');
    U.fetchJSON('content/materials/index.json').then(function (data) {
      var items = data.items || [];
      var cats = [];
      items.forEach(function (it) { if (it.category && cats.indexOf(it.category) === -1) cats.push(it.category); });
      cat.innerHTML = '<option value="all">全部分类</option>' +
        cats.map(function (c) { return '<option>' + U.esc(c) + '</option>'; }).join('');
      function draw() {
        var f = fmt.value, c = cat.value;
        var rows = items.filter(function (it) {
          return (f === 'all' || it.format === f) && (c === 'all' || it.category === c);
        });
        if (!rows.length) { box.innerHTML = U.emptyNote('该条件下暂无资料。'); return; }
        box.innerHTML = rows.map(function (it) {
          var link = it.file
            ? '<a href="content/materials/' + U.esc(it.file) + '" download>下载</a>'
            : '<span class="tag">文件待上传</span>';
          return '<div class="list-row"><div class="row-main">' +
            '<div class="row-title">' + U.esc(it.title) + '</div>' +
            '<div class="row-sub">' + U.esc(it.category || '') + (it.size ? ' · ' + U.esc(it.size) : '') + '</div></div>' +
            '<span class="tag">' + U.esc(it.format || '') + '</span>' + link + '</div>';
        }).join('');
      }
      fmt.addEventListener('change', draw);
      cat.addEventListener('change', draw);
      draw();
    }).catch(function (e) {
      box.innerHTML = U.emptyNote('资料清单加载失败：' + e.message);
    });
  }

  window.NCLEXLayout.register({
    id: 'materials', title: '学习资料', group: '资料', icon: '▣',
    render: render
  });
})();
