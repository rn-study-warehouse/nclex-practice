/* 模块共用小工具（不含任何业务逻辑）。
   fetchJSON：读本地内容文件，cache:'no-store'，保证在线时总能拿到
   最新内容；失败时抛出中文错误，由各模块自己显示空状态。 */
(function () {
  'use strict';

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  async function fetchJSON(path) {
    var res = await fetch(path, { cache: 'no-store' });
    if (!res.ok) throw new Error('加载失败：' + path + '（HTTP ' + res.status + '）');
    return res.json();
  }

  async function fetchText(path) {
    var res = await fetch(path, { cache: 'no-store' });
    if (!res.ok) throw new Error('加载失败：' + path + '（HTTP ' + res.status + '）');
    return res.text();
  }

  function emptyNote(text) {
    return '<div class="empty-note">' + esc(text) + '</div>';
  }

  window.NCLEXModuleUtil = { esc: esc, fetchJSON: fetchJSON, fetchText: fetchText, emptyNote: emptyNote };
})();
