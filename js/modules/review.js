/* 错题本与收藏夹模块。
   数据来源全部是本地已有记录，不新增任何网络请求：
   - 错题：localStorage 里的做题进度（只存题号 + 对错 + 日期）中
     答错的题，对照内存里已解密的题目显示题干与解析。
   - 收藏：只存题号的 localStorage 列表（key 与进度 key 同一套
     命名方式：'nclex-favorites-' + 显示名 SHA-256）。
   - “已掌握”：把题号记入本地“已掌握”列表（只存题号），错题本里
     不再显示，但不改动原始做题进度。 */
(function () {
  'use strict';
  var U = window.NCLEXModuleUtil;

  function app() { return window.NCLEXApp || null; }

  function isNGN(q) { return !!q && typeof q.id === 'string' && q.id.indexOf('NGN') === 0; }

  function questionHtml(q, showAnswer, actions) {
    var ngn = isNGN(q);
    var html = '<div class="wrong-item"><p><strong>' + U.esc(q.id) + ' · ' + U.esc(q.category) + '</strong> ' +
      '<span class="tag">' + (ngn ? (window.NCLEXNGN ? U.esc(window.NCLEXNGN.typeLabel(q.type)) : 'NGN') : (q.type === 'SATA' ? '多选' : '单选')) + '</span></p>' +
      '<p>' + U.esc(q.stem) + '</p>';
    if (showAnswer) {
      if (ngn && window.NCLEXNGN) {
        html += '<p>' + U.esc(window.NCLEXNGN.correctText(q)) + '</p><p>' + U.esc(q.rationale) + '</p>';
      } else {
        html += '<p>正确答案：' + U.esc(q.correct.join(', ')) + '</p><p>' + U.esc(q.rationale) + '</p>';
      }
    }
    if (actions) html += '<p>' + actions + '</p>';
    return html + '</div>';
  }

  function render(view) {
    var a = app();
    view.innerHTML = '<div class="view-head"><h2>错题本与收藏夹</h2>' +
      '<p>错题来自你的做题记录，收藏只存题号，都只保存在本机浏览器里。</p></div>' +
      '<div class="mod-card"><div class="tb-group">' +
      '<button type="button" class="btn primary" id="rvWrongTab">错题本</button>' +
      '<button type="button" class="btn" id="rvFavTab">收藏夹</button>' +
      '</div><div id="rvBody" style="margin-top:12px"></div></div>';
    var body = view.querySelector('#rvBody');
    var tabWrong = view.querySelector('#rvWrongTab');
    var tabFav = view.querySelector('#rvFavTab');

    function drawWrong() {
      tabWrong.classList.add('primary'); tabFav.classList.remove('primary');
      if (!a || !a.isLoggedIn()) { body.innerHTML = U.emptyNote('请先登录后查看错题。'); return; }
      var wrong = a.getWrongQuestions();
      if (!wrong.length) { body.innerHTML = U.emptyNote('暂无错题，继续加油。'); return; }
      body.innerHTML = '<p class="muted">共 ' + wrong.length + ' 道错题，点击“重做”跳到题库中该题。</p>' +
        wrong.map(function (q) {
          return questionHtml(q, true,
            '<button type="button" class="btn" data-redo="' + U.esc(q.id) + '">重做本题</button> ' +
            '<button type="button" class="btn" data-master="' + U.esc(q.id) + '">已掌握</button>');
        }).join('');
      body.querySelectorAll('[data-redo]').forEach(function (b) {
        b.addEventListener('click', function () { a.jumpToQuestion(b.getAttribute('data-redo')); });
      });
      body.querySelectorAll('[data-master]').forEach(function (b) {
        b.addEventListener('click', function () { a.markMastered(b.getAttribute('data-master')); drawWrong(); });
      });
    }

    function drawFav() {
      tabFav.classList.add('primary'); tabWrong.classList.remove('primary');
      if (!a || !a.isLoggedIn()) { body.innerHTML = U.emptyNote('请先登录后查看收藏。'); return; }
      var favs = a.getFavoriteQuestions();
      if (!favs.length) { body.innerHTML = U.emptyNote('暂无收藏，刷题时点工具栏里的“☆ 收藏”即可加入。'); return; }
      body.innerHTML = '<p class="muted">共收藏 ' + favs.length + ' 道题。</p>' +
        favs.map(function (q) {
          return questionHtml(q, true,
            '<button type="button" class="btn" data-redo="' + U.esc(q.id) + '">去做题</button> ' +
            '<button type="button" class="btn" data-unfav="' + U.esc(q.id) + '">取消收藏</button>');
        }).join('');
      body.querySelectorAll('[data-redo]').forEach(function (b) {
        b.addEventListener('click', function () { a.jumpToQuestion(b.getAttribute('data-redo')); });
      });
      body.querySelectorAll('[data-unfav]').forEach(function (b) {
        b.addEventListener('click', function () { a.toggleFavorite(b.getAttribute('data-unfav')); drawFav(); });
      });
    }

    tabWrong.addEventListener('click', drawWrong);
    tabFav.addEventListener('click', drawFav);
    drawWrong();
  }

  window.NCLEXLayout.register({
    id: 'review', title: '错题本与收藏夹', group: '我的', icon: '✩',
    render: render,
    onShow: function (view) { render(view); }
  });
})();
