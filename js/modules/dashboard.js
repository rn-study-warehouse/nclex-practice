/* 学习记录与进度统计（总览）模块。
   全部数字都由本地做题进度算出：进度存在 localStorage，格式为
   {题号: {correct: true/false, at: 'YYYY-MM-DD'}}，不含题干与答案。
   连续天数按进度里的日期倒推；趋势按最近 7 天每天的答题数与正确率。 */
(function () {
  'use strict';
  var U = window.NCLEXModuleUtil;

  function app() { return window.NCLEXApp || null; }

  function render(view) {
    var a = app();
    view.innerHTML = '<div class="view-head"><h2>学习记录与进度统计</h2>' +
      '<p>总览由本机做题记录算出，不上传任何数据。</p></div><div id="dbBody"></div>';
    var body = view.querySelector('#dbBody');
    if (!a || !a.isLoggedIn()) {
      body.innerHTML = U.emptyNote('请先登录后查看学习记录。');
      return;
    }
    var stats = a.getStats();
    var html = '<div class="stat-grid">' +
      statBox(stats.total, '题库总数') +
      statBox(stats.attempted, '已做题数') +
      statBox(stats.correct, '答对题数') +
      statBox(stats.accuracy + '%', '总体正确率') +
      statBox(stats.days, '学习天数') +
      statBox(stats.streak, '连续学习（天）') +
      '</div>';

    html += '<div class="mod-card"><h3>各分类掌握度</h3>';
    if (!stats.byCat.length) {
      html += U.emptyNote('还没有做题记录，做几道题后这里会显示各分类正确率。');
    } else {
      html += stats.byCat.map(function (c) {
        return '<div class="bar-row"><span class="bar-name">' + U.esc(c.name) + '</span>' +
          '<span class="bar-track"><span class="bar-fill" style="width:' + c.pct + '%"></span></span>' +
          '<span class="bar-val">' + c.correct + '/' + c.total + ' · ' + c.pct + '%</span></div>';
      }).join('');
    }
    html += '</div>';

    html += '<div class="mod-card"><h3>最近 7 天</h3>';
    if (!stats.last7.length) {
      html += U.emptyNote('最近 7 天没有做题记录。');
    } else {
      html += '<table class="data-table"><tr><th>日期</th><th>答题数</th><th>答对</th><th>正确率</th></tr>' +
        stats.last7.map(function (d) {
          return '<tr><td>' + U.esc(d.date) + '</td><td>' + d.total + '</td><td>' + d.correct + '</td><td>' + d.pct + '%</td></tr>';
        }).join('') + '</table>';
    }
    html += '</div>';
    body.innerHTML = html;
  }

  function statBox(num, label) {
    return '<div class="stat-box"><div class="stat-num">' + U.esc(String(num)) + '</div>' +
      '<div class="stat-label">' + U.esc(label) + '</div></div>';
  }

  window.NCLEXLayout.register({
    id: 'dashboard', title: '学习记录与进度统计', group: '我的', icon: '▦',
    render: render,
    onShow: function (view) { render(view); }
  });
})();
