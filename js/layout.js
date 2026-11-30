/* NCLEX 学习平台 — 统一布局层（layout.js）。
   职责只有三件：① 顶栏 / 工具栏 / 左侧导航 / 内容区外壳；
   ② 模块注册表（register + showModule）；③ 全局搜索框的接线。
   它不碰加密、题库解密、进度存储；只调用各模块的 render/onShow。
   新模块接入方法：新建 js/modules/<name>.js，在文件里调
   NCLEXLayout.register({ id, title, group, icon, render, onShow })，
   再在 index.html 里加一行 <script src="js/modules/<name>.js">。
   不需要改 layout.js，也不需要改其他模块。 */
(function () {
  'use strict';

  /* 模块注册表：顺序即导航顺序。practice 是内置项（刷题视图由
     js/app.js 驱动，没有 render 函数；导航高亮与工具栏切换仍走这里）。 */
  var modules = [
    { id: 'practice', title: '题库与模拟考试', group: '学习', icon: '✎', builtin: true }
  ];
  var currentId = 'practice';
  var navBuilt = false;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function register(m) {
    if (!m || !m.id || !m.title) return;
    if (modules.some(function (x) { return x.id === m.id; })) return;
    modules.push(m);
    if (navBuilt) buildNav();
  }

  function getModule(id) {
    for (var i = 0; i < modules.length; i++) if (modules[i].id === id) return modules[i];
    return null;
  }

  /* ---------- 导航 ---------- */
  function buildNav() {
    var nav = $('moduleNav');
    if (!nav) return;
    nav.innerHTML = '';
    var groups = [];
    modules.forEach(function (m) {
      if (groups.indexOf(m.group || '学习') === -1) groups.push(m.group || '学习');
    });
    groups.forEach(function (g) {
      var gEl = document.createElement('div');
      gEl.className = 'nav-group';
      var t = document.createElement('div');
      t.className = 'nav-group-title';
      t.textContent = g;
      gEl.appendChild(t);
      modules.filter(function (m) { return (m.group || '学习') === g; }).forEach(function (m) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'nav-item' + (m.id === currentId ? ' active' : '');
        b.setAttribute('data-module', m.id);
        b.innerHTML = '<i class="nav-ico">' + esc(m.icon || '•') + '</i>' +
          '<span class="nav-text">' + esc(m.title) + '</span>' +
          (m.badge ? '<span class="nav-badge">' + esc(m.badge) + '</span>' : '');
        b.addEventListener('click', function () { showModule(m.id); });
        gEl.appendChild(b);
      });
      nav.appendChild(gEl);
    });
    navBuilt = true;
  }

  function setActiveNav(id) {
    var items = document.querySelectorAll('#moduleNav .nav-item');
    for (var i = 0; i < items.length; i++) {
      items[i].classList.toggle('active', items[i].getAttribute('data-module') === id);
    }
  }

  /* ---------- 工具栏 ---------- */
  /* 工具栏分两块：#toolbar-practice（刷题专用，静态写在 index.html，
     只有刷题模块显示）和 #toolbar-dynamic（其他模块用 setToolbar 写入）。 */
  function setToolbar(html) {
    var dyn = $('toolbar-dynamic');
    var bar = $('moduleToolbar');
    if (!dyn) return;
    dyn.innerHTML = html || '';
    dyn.style.display = html ? '' : 'none';
    if (bar) bar.style.display = html ? '' : 'none';
  }
  function updateToolbar() {
    var p = $('toolbar-practice');
    var dyn = $('toolbar-dynamic');
    var bar = $('moduleToolbar');
    if (p) p.style.display = currentId === 'practice' ? '' : 'none';
    if (dyn) { dyn.innerHTML = ''; dyn.style.display = 'none'; }
    // 非刷题模块默认隐藏整个工具栏；有自定义工具栏的模块
    // （如手册的“返回列表”）在 render 里用 setToolbar 再打开。
    if (bar) bar.style.display = currentId === 'practice' ? '' : 'none';
  }

  /* ---------- 视图切换 ---------- */
  function showModule(id) {
    var m = getModule(id);
    if (!m) return;
    currentId = id;
    var views = document.querySelectorAll('.module-view');
    for (var i = 0; i < views.length; i++) views[i].classList.add('hidden');
    var view = $('view-' + id);
    if (view) view.classList.remove('hidden');
    setActiveNav(id);
    updateToolbar();
    // render 每次切到模块都执行（错题本、总览、搜索需要最新数据）；
    // 没有 render 的模块才用 onShow。
    if (typeof m.render === 'function') {
      try { m.render(view); } catch (e) { /* 模块自己的错误不炸掉导航 */ }
    } else if (typeof m.onShow === 'function') {
      try { m.onShow(view); } catch (e) { /* 模块自己的错误不炸掉导航 */ }
    }
    if (id === 'practice' && window.NCLEXApp && typeof window.NCLEXApp.refreshPractice === 'function') {
      try { window.NCLEXApp.refreshPractice(); } catch (e) {}
    }
    var main = document.querySelector('.shell-main');
    if (main) main.scrollTop = 0;
  }

  /* ---------- 进入应用（登录成功后由 js/app.js 调用） ---------- */
  function enterApp(displayName) {
    var nameEl = $('userName');
    if (nameEl) nameEl.textContent = displayName || '';
    var login = $('loginScreen');
    if (login) login.classList.add('hidden');
    var wrap = $('loginWrap');
    if (wrap) wrap.classList.add('hidden');
    var app = $('appScreen');
    if (app) app.classList.remove('hidden');
    if (!navBuilt) buildNav();
    showModule('practice');
  }

  /* ---------- 顶栏：导航收起 + 全局搜索 ---------- */
  function init() {
    buildNav();
    var toggle = $('navToggle');
    if (toggle) toggle.addEventListener('click', function () {
      var shell = $('appScreen');
      if (shell) shell.classList.toggle('collapsed');
    });
    var input = $('globalSearch');
    var btn = $('globalSearchBtn');
    function doSearch() {
      var q = input ? input.value.trim() : '';
      var search = getModule('search');
      if (!search) return;
      showModule('search');
      if (typeof search.search === 'function') {
        try { search.search(q); } catch (e) {}
      }
    }
    if (btn) btn.addEventListener('click', doSearch);
    if (input) input.addEventListener('keydown', function (e) { if (e.key === 'Enter') doSearch(); });
  }

  window.NCLEXLayout = {
    register: register,
    init: init,
    showModule: showModule,
    setToolbar: setToolbar,
    enterApp: enterApp,
    getModule: getModule,
    esc: esc
  };
})();
