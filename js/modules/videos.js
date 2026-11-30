/* 视频与课程模块。
   清单来自 content/videos/index.json；视频文件放在 content/videos/，
   用原生 <video> 播放，不嵌入任何外部视频。新增课程：把 mp4 文件
   放进 content/videos/，在 index.json 里加一行（标题、分类、时长、
   文件名）。file 为空的条目显示“待上传”，不产生死链接。 */
(function () {
  'use strict';
  var U = window.NCLEXModuleUtil;

  function render(view) {
    view.innerHTML = '<div class="view-head"><h2>视频与课程</h2>' +
      '<p>课程视频列表，点击条目在线播放。视频文件保存在本站，不经过任何第三方。</p></div>' +
      '<div class="mod-card"><div id="vdList"></div><div id="vdPlayer"></div></div>' +
      '<div class="notice-box"><strong>如何添加视频：</strong>把 mp4 文件放进 content/videos/ 文件夹，' +
      '然后在 content/videos/index.json 里加一行（标题、分类、时长、文件名），刷新页面即可看到；不需要改任何代码。</div>';
    var box = view.querySelector('#vdList');
    var player = view.querySelector('#vdPlayer');
    U.fetchJSON('content/videos/index.json').then(function (data) {
      var items = data.items || [];
      if (!items.length) { box.innerHTML = U.emptyNote('暂无课程，后续补充。'); return; }
      box.innerHTML = items.map(function (it, i) {
        return '<div class="list-row" data-i="' + i + '"><div class="row-main">' +
          '<div class="row-title">' + U.esc(it.title) + '</div>' +
          '<div class="row-sub">' + U.esc(it.category || '') + (it.duration ? ' · ' + U.esc(it.duration) : '') + '</div></div>' +
          (it.file ? '<span class="tag primary">可播放</span>' : '<span class="tag">待上传</span>') + '</div>';
      }).join('');
      box.querySelectorAll('.list-row').forEach(function (row) {
        row.addEventListener('click', function () {
          var it = items[+row.getAttribute('data-i')];
          if (!it.file) {
            player.innerHTML = '<div class="empty-note">《' + U.esc(it.title) + '》视频文件待上传，上传后可在此播放。</div>';
            return;
          }
          player.innerHTML = '<h3>' + U.esc(it.title) + '</h3>' +
            '<video controls preload="metadata" style="width:100%;max-width:820px;background:#000;border-radius:10px" src="content/videos/' + U.esc(it.file) + '"></video>';
          player.scrollIntoView({ block: 'nearest' });
        });
      });
    }).catch(function (e) {
      box.innerHTML = U.emptyNote('课程清单加载失败：' + e.message);
    });
  }

  window.NCLEXLayout.register({
    id: 'videos', title: '视频与课程', group: '资料', icon: '▶',
    render: render
  });
})();
