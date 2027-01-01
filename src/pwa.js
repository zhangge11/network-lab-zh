// Installation is optional. The file:// edition must never request the manifest, icons or worker.
const labApp = (() => {
  const web = /^https?:$/.test(location.protocol);
  const root = web ? new URL('./', location.href).href : '';
  const firstVisit = !localRaw && canSave && !unreadable && !saved.runs.some(Boolean) &&
    !saved.correct.some((answers) => answers.some(Boolean));
  const appMode = matchMedia('(display-mode: standalone), (display-mode: window-controls-overlay)');
  const standalone = () => appMode.matches || navigator.standalone === true;
  const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/.test(navigator.userAgent);
  const windowsEdge = /Windows NT/.test(navigator.userAgent) && /Edg\//.test(navigator.userAgent);
  const mac = !appleMobile && /Macintosh/.test(navigator.userAgent) &&
    !/Chrome|Chromium|Edg|Firefox/.test(navigator.userAgent);
  const interval = 30 * 60 * 1000;
  let promptEvent, installed = false, installMessage = '', asking = false;
  let cacheState = web ? 'preparing' : 'file', updateReady = false, dismissed = false;
  let checking = false, failed = false, checked = 0, retry = false, notify;
  const connected = () => navigator.onLine !== false;
  const isApp = () => installed || standalone();

  function render() {
    const entry = $('appEntry');
    const app = isApp();
    const label = app ? '应用与更新' : '安装到桌面';
    entry.querySelector('span').textContent = label;
    entry.querySelector('i').hidden = !updateReady;
    entry.title = updateReady ? '新版已下载，打开查看' : label;
    $('appNotice').hidden = !updateReady || dismissed;
    if (!$('appView')) return;
    $('appMode').textContent = standalone() ? '独立应用' : installed ? '已安装' : '浏览器';
    $('appInstall').hidden = app;
    $('installNow').hidden = !promptEvent && !asking;
    $('installNow').disabled = asking;
    $('installSteps').hidden = !!promptEvent || asking;
    $('installMessage').textContent = installMessage;
    const ready = cacheState === 'ready';
    $('appCache').textContent = ready ? '断网可用' : cacheState === 'preparing' ? '正在准备' : '缓存未就绪';
    $('appCache').classList.toggle('available', ready);
    $('appUpdate').textContent = updateReady ? '新版已下载，下次打开自动生效。' :
      !connected() ? (ready ? '正在离线使用，联网后会自动检查更新。' : '请联网完成首次缓存。') :
      checking ? '正在检查更新和离线文件…' :
      !ready ? '暂时无法缓存，请联网重试，并允许浏览器保存网站数据。' :
      failed ? '更新未完成，已保留可用版本，稍后自动重试。' :
      '已是最新版本 · ' + new Date(checked).toLocaleTimeString('zh-CN', { hour12: false }) + ' 检查';
    $('appCheck').disabled = checking || !connected();
    $('appCheck').textContent = checking ? '检查中…' : !ready ? '重新缓存' : '检查更新';
    $('appApply').hidden = !updateReady;
    $('appApply').disabled = !canSave;
    if (updateReady && !canSave) $('appUpdate').textContent = '当前记录无法保存，请先导出备份再重新打开。';
  }

  // A browser may not expose a native install prompt (notably Safari).
  function instructions() {
    if (appleMobile) return ['在 Safari 中打开本页，点共享按钮。', '选择“添加到主屏幕”，如有“作为网页 App 打开”请开启，再点“添加”。'];
    if (android) return ['在 Chrome 中打开本页，点右上角的 ⋮ 菜单。', '选择“添加到主屏幕”或“安装应用”，按系统提示确认安装。'];
    if (mac) return ['在 Safari 中打开本页，打开“文件”菜单或点共享按钮。', '选择“添加到程序坞”，确认名称后点“添加”。'];
    return ['在 Chrome 或 Edge 中打开本页，点击地址栏右侧的安装图标。', '没有图标时，打开浏览器菜单，查找“安装网页应用”或“应用”。'];
  }

  function open() {
    if (!web) {
      modal('安装到桌面', `<div class="syncIntro"><h3>从在线版安装</h3>
        <p>当前是单文件版，可直接断网使用。安装到桌面前，请先备份本页记录，或在云同步里保存配对码。</p>
        <a href="${esc(netlabConfig.appHost)}#install" target="_blank" rel="noopener noreferrer">打开在线版安装页 ↗</a></div>
        <div class="syncActions"><button class="outline" data-do="progress">学习记录</button><button class="outline" data-do="cloud">云同步</button></div>`);
      return;
    }
    modal('安装与更新', `<div id="appView">
      <div class="appIdentity"><img src="icons/app-192.png" alt="" width="52" height="52">
        <div><h3>网络实验室</h3><span>v${esc(netlabConfig.version)} · <span id="appMode"></span></span></div>
        <strong id="appCache"></strong></div>
      <section id="appInstall">
        <h3>${appleMobile || android ? '添加到主屏幕' : mac ? '添加到程序坞' : '安装到桌面'}</h3>
        <button class="primary" data-do="installNow" id="installNow" hidden>${ico('install', 18)}安装网络实验室</button>
        <p id="installMessage" role="status"></p>
        <ol id="installSteps">${instructions().map((step) => '<li>' + step + '</li>').join('')}</ol>
        <p>${windowsEdge ? '安装后勾选“创建桌面快捷方式”。' : '安装后，'}从新图标联网打开一次，等到显示“断网可用”。</p>
      </section>
      ${windowsEdge ? `<details id="edgeShortcut"${isApp() ? ' open' : ''}>
        <summary>Edge 已安装，桌面没有图标？</summary>
        <p>在 Edge 地址栏输入 <code>edge://apps</code> 并按回车，找到“网络实验室”，点“详细信息 → 创建桌面快捷方式”。请使用安装时的浏览器配置。</p>
      </details>` : ''}
      <section class="appVersion">
        <div class="appRow"><h3>联网自动更新</h3><button id="appCheck" class="outline" data-do="checkApp">检查更新</button></div>
        <p id="appUpdate" role="status"></p>
        <p>打开应用或恢复联网时自动检查。下次打开时启用新版，当前实验可继续。</p>
        <button class="primary" id="appApply" data-do="useUpdate" hidden>刷新并启用新版</button>
      </section>
      <section><h3>接着上次的进度</h3>
        <p>${appleMobile || mac
          ? '主屏幕或程序坞应用可能有独立存档。请先在原浏览器导出记录或保存私密配对码，再从新图标打开，导入备份或连接原云空间。'
          : '同一浏览器和用户配置通常共用进度与笔记。若新应用里没有原记录，可连接原云空间或导入备份。'}</p>
        <div class="syncActions"><button class="outline" data-do="cloud">${ico('cloud', 16)}云同步</button><button class="outline" data-do="progress">备份与导入</button></div>
      </section></div>`);
    render();
  }

  async function install() {
    if (!promptEvent || asking || isApp()) return;
    const event = promptEvent;
    promptEvent = null;
    asking = true;
    installMessage = '';
    render();
    try {
      await event.prompt();
      const choice = await event.userChoice;
      installMessage = choice.outcome === 'accepted'
        ? '已提交安装，请留意系统提示。' : '已取消安装。稍后可从浏览器菜单再试。';
    } catch {
      installMessage = '请通过浏览器菜单安装。';
    } finally {
      asking = false;
      render();
    }
  }

  // Ask the active worker, not a staging cache. A new worker can activate while
  // this window is editing a note. Only explicit user action reloads this document.
  function status(worker, online = connected()) {
    return new Promise((resolve, reject) => {
      const { port1, port2 } = new MessageChannel();
      const finish = (result) => {
        clearTimeout(timer);
        port1.close();
        if (typeof result?.ready === 'boolean' && typeof result.buildId === 'string') resolve(result);
        else reject(Error('离线检查超时'));
      };
      const timer = setTimeout(finish, 23000);
      port1.onmessage = (event) => finish(event.data);
      try {
        worker.postMessage({ type: 'netlab-status', online }, [port2]);
      } catch { finish(); }
    });
  }

  function showCache(info) {
    cacheState = info.ready ? 'ready' : 'failed';
    updateReady = info.ready && info.buildId !== netlabBuild;
    notify(cacheState);
    render();
  }

  function activated(worker) {
    return new Promise((resolve, reject) => {
      const done = () => {
        clearTimeout(timer);
        worker.removeEventListener('statechange', changed);
        if (worker.state === 'activated') resolve();
        else reject(Error('新版未就绪'));
      };
      const changed = () => {
        if (worker.state === 'activated' || worker.state === 'redundant') done();
      };
      const timer = setTimeout(done, 25000);
      worker.addEventListener('statechange', changed);
      changed();
    });
  }

  async function check(force = false) {
    if (!web) return;
    if (checking) { retry ||= force; return; }
    if (!force && Date.now() - checked < (failed ? 60000 : interval)) return;
    checking = true;
    render();
    try {
      if (!window.isSecureContext || !navigator.serviceWorker || !window.caches) throw Error();
      const sw = navigator.serviceWorker;
      let reg = await sw.getRegistration(root);
      if (reg?.scope !== root || reg.active?.scriptURL !== root + 'sw.js') reg = null;
      failed = false;
      if (!reg) {
        if (!connected()) throw Error();
        reg = await sw.register('./sw.js', { scope: './', updateViaCache: 'none' });
      } else if (connected() && !reg.installing && !reg.waiting) {
        // A slow network check must not obscure an already usable offline copy.
        const active = reg.active;
        if (cacheState === 'preparing') {
          status(active, false).then((info) => {
            if (info.ready && reg.active === active && cacheState === 'preparing') showCache(info);
          }).catch(() => {});
        }
        try { await reg.update(); } catch { failed = true; }
      }
      const next = reg.installing || reg.waiting || reg.active;
      if (next && next.state !== 'activated') {
        try { await activated(next); } catch { failed = true; }
      }
      if (!reg.active || reg.scope !== root) throw Error();
      const info = await status(reg.active);
      showCache(info);
      failed ||= !info.ready;
    } catch {
      failed = true;
      if (cacheState !== 'ready') cacheState = 'failed';
    } finally {
      checked = Date.now();
      checking = false;
      notify(cacheState);
      render();
      if (retry) {
        retry = false;
        check(true);
      }
    }
  }

  function useUpdate() {
    if (!updateReady) return;
    readLocalChanges();
    if (!canSave || !persistLocal()) {
      progress();
      return;
    }
    location.reload();
  }

  function start(onState) {
    if (!web) return;
    notify = onState;
    $('appEntry').hidden = false;
    if (standalone() && firstVisit) $('appRestore').hidden = false;
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      promptEvent = event;
      installMessage = '';
      render();
    });
    window.addEventListener('appinstalled', () => {
      installed = true;
      promptEvent = null;
      if ($('edgeShortcut')) $('edgeShortcut').open = true;
      render();
      toast(windowsEdge ? '已安装网络实验室，可在 Edge 的应用列表中打开' : '已安装网络实验室，可从桌面打开');
    });
    appMode.addEventListener?.('change', render);
    for (const [rel, href] of [['manifest', 'manifest.webmanifest'], ['apple-touch-icon', 'icons/apple-touch-icon.png']]) {
      const link = document.createElement('link');
      link.rel = rel;
      link.href = href;
      document.head.append(link);
    }
    const shortcut = () => {
      const action = new Map([['#install', open], ['#notes', notebook], ['#practice', practice]]).get(location.hash);
      if (!action) return;
      try { history.replaceState(null, '', location.pathname + location.search); } catch {}
      action();
    };
    window.addEventListener('hashchange', shortcut);
    shortcut();
    const wake = () => { if (!document.hidden) check(); };
    try {
      navigator.serviceWorker?.addEventListener('controllerchange', () => {
        if (!checking) check(true);
      });
    } catch { /* Some private windows deny even reading serviceWorker. */ }
    window.addEventListener('online', () => check(true));
    window.addEventListener('offline', render);
    window.addEventListener('pageshow', wake);
    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', wake);
    setInterval(wake, 60000);
    check(true);
  }
  function dismiss() { dismissed = true; render(); }
  return { start, open, check, install, useUpdate, dismiss };
})();
