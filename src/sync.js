// Stores one user-selected handle, never a directory or an account credential.
async function handleStore(id, handle) {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open('network-lab.zh.links', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('files', handle === undefined ? 'readonly' : 'readwrite');
      const store = tx.objectStore('files');
      const req =
        handle === undefined ? store.get(id) : handle ? store.put(handle, id) : store.delete(id);
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

async function readSyncFile(file, expected) {
  if (!file.size || file.size > 220000) throw new SyntaxError();
  const data = syncDocument(await file.text());
  if (expected && data.id !== expected) throw new SyntaxError();
  return data;
}

const identical = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Open a writer only for changes. Reread after locking so stale tabs cannot replace a newer file.
async function exchangeFile(handle, pair, local, create, active) {
  const combine = async (file, id) => {
    if (create) {
      if (file.size) throw new SyntaxError();
      return { id, joined: local, next: local, output: local, conflicts: [], write: true };
    }
    const doc = await readSyncFile(file, id);
    const merged = joinLearning(pair?.base, local, doc.progress);
    return { id: doc.id, ...merged, write: !identical(merged.output, doc.progress) };
  };
  let result = await combine(await handle.getFile(), create ? crypto.randomUUID() : pair?.id);
  if (!result.write || !active()) return result;
  const stream = await handle.createWritable({ mode: 'exclusive' });
  try {
    result = await combine(await handle.getFile(), result.id);
    if (!result.write || !active()) {
      await stream.abort();
      return result;
    }
    await stream.write(
      JSON.stringify({ format: syncFormat, id: result.id, progress: result.output }),
    );
    if (!active()) {
      await stream.abort();
      return result;
    }
    await stream.close();
  } catch (err) {
    await stream.abort().catch(() => {});
    throw err;
  }
  return result;
}

const progressSync = (() => {
  const web = location.protocol === 'https:' || location.protocol === 'http:';
  const supported =
    window.isSecureContext &&
    typeof window.showOpenFilePicker === 'function' &&
    typeof window.showSaveFilePicker === 'function' &&
    typeof crypto.randomUUID === 'function';
  const access = { mode: 'readwrite' };
  let offline = web ? 'preparing' : 'file';
  let handle = null,
    state = 'idle',
    error = '',
    conflicts = [],
    lastTime = '';
  let busy = false,
    again = false,
    timer,
    activeID = null,
    remember = true,
    untouched = true;
  const label = () => {
    if (!canSave) return '临时记录';
    if (state === 'permission') return '需重新授权';
    if (state === 'missing') return '需重选文件';
    if (error) return '同步已暂停';
    if (conflicts.length) return conflicts.length + ' 条笔记待确认';
    if (state === 'pending') return '等待同步';
    if (state === 'working') return '正在同步';
    if (state === 'ok') return '已同步';
    if (pairing) return '正在连接';
    if (offline === 'ready') return '断网可用';
    if (offline === 'preparing') return '缓存准备中';
    if (offline === 'failed') return '缓存未就绪';
    return '设置自动同步';
  };

  function update() {
    if ($('syncHint')) $('syncHint').textContent = label();
    if ($('syncBar')) $('syncBar').textContent = label();
    if ($('noteStatus') && $('modal').open) noteStatus();
    if ($('syncView') && $('modal').open) renderSyncView();
    if (cloudInfo) cloudView.status();
  }

  function refresh() {
    if (activeID !== (pairing?.id || null)) restore();
    cloudSync.observe();
    nav();
    appearance();
    $('speed').value = saved.speed;
    renderTabs();
    drawTask();
    if ($('modal').open) {
      if ($('note') && $('note').value !== saved.notes[lab]) $('note').value = saved.notes[lab];
      if ($('syncBar') && !$('confirm').textContent) {
        const y = $('dialogBody').scrollTop;
        progress();
        $('dialogBody').scrollTop = y;
      }
    }
    update();
  }

  // No automatic permission requests. A click on the reconnect button is always required.
  async function restore() {
    handle = null;
    activeID = pairing?.id || null;
    error = lastTime = '';
    conflicts = [];
    state = 'idle';
    remember = true;
    update();
    if (!activeID) return;
    const id = activeID;
    const current = await handleStore(id).catch(() => null);
    if (activeID !== id) return;
    handle = current;
    if (handle) schedule(0);
    else {
      state = 'missing';
      update();
    }
  }

  function schedule(ms) {
    clearTimeout(timer);
    if (!handle || !canSave) return;
    timer = setTimeout(() => run(), ms);
  }

  function changed() {
    if (!pairing || !handle || state === 'permission' || state === 'missing' || error) return;
    if (!identical(learning(saved), pairing.base)) {
      state = 'pending';
      update();
      schedule(230);
    }
  }

  function explain(err) {
    if (err.name === 'SyntaxError')
      return '文件为空、格式有误或不是原来的同步文件。已保留本页记录，请重新选择正确的文件。';
    if (err.name === 'NotFoundError') return '找不到同步文件。若移动了文件，请重新选择。';
    if (err.name === 'NotAllowedError' || err.name === 'SecurityError')
      return '浏览器未允许读写。请允许访问所选文件，或使用同一浏览器的离线网址。';
    if (err.name === 'NoModificationAllowedError')
      return '文件正在被其他窗口使用，稍后会自动重试。';
    return '本次未能同步。请检查文件权限和磁盘空间，进度仍保存在本页。';
  }

  async function run(action = 'auto') {
    if (busy) {
      again = true;
      return;
    }
    if (!canSave) return;
    if (readLocalChanges()) refresh();
    if (!canSave) return;
    const picking = action === 'new' || action === 'choose';
    if (!picking && !handle) return;
    if (action === 'new' && pairing) return;
    busy = true;
    const initial = activeID,
      original = handle;
    const active = () => initial === activeID && original === handle;
    const previous = state,
      previousError = error;
    if (action !== 'auto' || state === 'pending' || state === 'idle') state = 'working';
    error = '';
    update();
    try {
      let candidate = handle;
      if (picking) {
        const opts = {
          types: [{ description: '网络实验室同步文件', accept: { 'application/json': ['.json'] } }],
          excludeAcceptAllOption: true,
        };
        if (action === 'new') {
          candidate = await window.showSaveFilePicker({
            ...opts,
            suggestedName: '网络实验室-同步.netlab.json',
          });
        } else {
          [candidate] = await window.showOpenFilePicker({ ...opts, multiple: false });
          await readSyncFile(await candidate.getFile(), pairing?.id);
        }
      }
      if (action !== 'auto') {
        if ((await candidate.requestPermission(access)) !== 'granted')
          throw new DOMException('', 'NotAllowedError');
      } else if ((await candidate.queryPermission(access)) !== 'granted') {
        state = 'permission';
        return;
      }
      if (readLocalChanges()) refresh();
      if (!active() || !canSave) return;
      const before = decodeLearning(saved);
      const cursor = pairing;
      const result = await exchangeFile(candidate, cursor, before, action === 'new', active);
      if (readLocalChanges()) refresh();
      if (!active() || !canSave) return;
      // Another tab may have already committed a newer file exchange.
      if (pairing !== cursor && !identical(pairing, cursor)) {
        again = true;
        return;
      }
      const edited = !identical(before, learning(saved));
      const merged = rebaseEdits(before, learning(saved), result.joined);
      const different = !identical(merged, learning(saved));
      const received = different || !identical(conflicts, result.conflicts);
      const prior = pairing;
      pairing = { id: result.id, base: result.next };
      saved = { ...saved, ...merged };
      if (!persistLocal()) {
        pairing = prior;
        error = '浏览器空间不足，请导出备份。';
        refresh();
        return;
      }
      activeID = result.id;
      handle = candidate;
      conflicts = result.conflicts;
      state = 'ok';
      if (!lastTime || received || result.write || action !== 'auto') {
        lastTime = new Date().toLocaleTimeString('zh-CN', { hour12: false });
      }
      if (picking) {
        remember = await handleStore(activeID, handle).then(
          () => true,
          () => false,
        );
      }
      if (edited) again = true;
      if (different) cloudSync.changed();
      if (received || picking) {
        if (untouched && saved.last !== lab && !$('modal').open) openLab(saved.last);
        refresh();
      }
    } catch (err) {
      if (!active()) return;
      if (err.name === 'AbortError' && picking) {
        state = previous;
        error = previousError;
      } else if (handle && (err.name === 'NotAllowedError' || err.name === 'SecurityError'))
        state = 'permission';
      else {
        state = 'error';
        error = explain(err);
        if (err.name === 'NoModificationAllowedError') schedule(850);
      }
    } finally {
      busy = false;
      update();
      if (again) {
        again = false;
        schedule(100);
      }
    }
  }

  function disconnect() {
    if (busy || !pairing) return;
    const old = pairing;
    pairing = null;
    if (!persistLocal()) {
      pairing = old;
      update();
      return;
    }
    clearTimeout(timer);
    restore();
    handleStore(old.id, null).catch(() => {});
    update();
  }

  function resolveNote(index, choice) {
    const conflict = conflicts.find((c) => c.i === index);
    if (!conflict || busy || !pairing) return;
    if (readLocalChanges() || saved.notes[index] !== conflict.local) {
      refresh();
      schedule(0);
      return;
    }
    const { local, other } = conflict;
    const value = choice === 'file' ? other : choice === 'both' ? local + '\n\n' + other : local;
    if (value.length > 2000) return;
    pairing.base.notes[index] = other;
    saved.notes[index] = value;
    conflicts = conflicts.filter((c) => c !== conflict);
    persistLocal();
    cloudSync.changed();
    state = 'pending';
    update();
    schedule(0);
  }

  // Cache the exact application, never the user's records. No worker is requested from file://.
  async function prepareOffline() {
    if (!web) return;
    try {
      if (!navigator.serviceWorker || !window.caches) throw Error();
      const root = new URL('./', location.href).href;
      const existing = async () => {
        const registration = await navigator.serviceWorker.getRegistration(root);
        if (!registration?.active || registration.scope !== root) return false;
        const names = await caches.keys();
        for (const name of names) {
          if (
            name.startsWith('netlab.zh:' + root + ':') &&
            (await caches.match(new URL('index.html', root).href, { cacheName: name }))
          )
            return true;
        }
        return false;
      };
      if (await existing()) {
        offline = 'ready';
        update();
      }
      const reg = await navigator.serviceWorker.register('./sw.js', {
        scope: './',
        updateViaCache: 'none',
      });
      if (!reg.active) {
        await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((_, reject) => setTimeout(reject, 20000)),
        ]);
      }
      if (!(await existing())) {
        if (!reg.active || reg.scope !== root) throw Error();
        const restored = await new Promise((resolve) => {
          const channel = new MessageChannel();
          const finish = (ok) => {
            clearTimeout(timeout);
            channel.port1.close();
            resolve(ok);
          };
          const timeout = setTimeout(() => finish(false), 15000);
          channel.port1.onmessage = (e) => finish(e.data === true);
          reg.active.postMessage('check-netlab-cache', [channel.port2]);
        });
        if (!restored) throw Error();
      }
      offline = 'ready';
    } catch {
      if (offline !== 'ready') offline = 'failed';
    }
    update();
  }

  function start() {
    for (const type of ['pointerdown', 'input', 'keydown']) {
      document.addEventListener(
        type,
        () => {
          untouched = false;
        },
        { once: true, capture: true },
      );
    }
    window.addEventListener('storage', (event) => {
      if (event.key === key && readLocalChanges()) refresh();
    });
    const wake = () => {
      if (document.hidden) return;
      if (readLocalChanges()) refresh();
      if (handle && state !== 'permission' && !error) schedule(0);
    };
    window.addEventListener('focus', wake);
    window.addEventListener('pageshow', wake);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) wake();
      else if (state === 'pending') run();
    });
    window.addEventListener('online', () => {
      if (offline === 'failed') prepareOffline();
    });
    setInterval(() => {
      if (handle && !document.hidden && state === 'ok' && !busy) schedule(0);
    }, 4000);
    restore();
    prepareOffline();
  }

  function open() {
    modal('自动同步', '<div id="syncView"></div>');
    renderSyncView();
  }
  function renderSyncView() {
    const container = $('syncView');
    const canChoose = supported && canSave;
    const btn = (action, text, style = 'outline') =>
      `<button class="${style}" data-sync="${action}" ${busy && state === 'working' ? 'disabled' : ''}>${text}</button>`;
    const webDetail = {
      preparing: '正在保存网页，请先保持联网，等到显示“断网可用”再离线。',
      ready: '收藏当前网址。断网后用同一浏览器、同一用户配置打开这个书签，进度和笔记会自动延续。',
      failed: '暂未完成缓存。请联网重试，或使用下载的单文件版。隐私窗口可能无法保留记录。',
    };
    const needsHelp = state === 'permission' || state === 'missing' || error || !canSave;
    const summary = !canSave
      ? '浏览器暂时无法保存学习记录。请先导出备份并检查网站存储权限。'
      : error ||
        (state === 'permission'
          ? '浏览器需要你再次允许读写。授权后会自动合并这段时间的进度。'
          : state === 'missing'
            ? '未找到已保存的文件授权。请重新选择原来的同步文件。'
            : !supported
              ? '此浏览器不支持直接读写文件。可用桌面版 Chrome 或 Edge 配对，或直接使用上方的书签方式。'
              : pairing
                ? '本页和同步文件会自动合并。打开页面、切回窗口或更改记录时都会检查。'
                : '适合经常双击 HTML 文件学习的人。同一台电脑上，网页和本地版各设置一次。');
    const buttons = !canChoose
      ? ''
      : pairing
        ? (handle
            ? btn('retry', state === 'permission' ? '重新授权' : '立即同步', 'primary')
            : '') +
          (needsHelp ? btn('choose', '重选原文件') : '') +
          btn('disconnect', '断开同步', 'plain danger')
        : btn('new', '新建同步文件', 'primary') + btn('choose', '连接已有文件');
    const details = conflicts
      .map(({ i, local, other }) => {
        const action = (id, text) =>
          `<button class="outline" data-note-choice="${id}" data-idx="${i}">${text}</button>`;
        return `<section class="syncConflict"><h3>${pad(i + 1)}　${labs[i].name}</h3><p>两边都改过这篇笔记，请选择要同步的内容。其他进度会继续同步。</p>
        <b>本页</b><pre class="noteView">${esc(local || '（空白）')}</pre>
        <b>文件</b><pre class="noteView">${esc(other || '（空白）')}</pre>
        <div class="syncActions">${action('local', '保留本页')}${action('file', '使用文件')}${local && other && local.length + other.length + 2 <= 2000 ? action('both', '合并两份') : ''}</div></section>`;
      })
      .join('');
    const html = `<button class="syncBar cloudBar" data-do="cloud">${ico("cloud",19)}<b>手机与电脑云同步</b>${ico("right",16)}</button><div class="syncIntro">
      <div class="syncTitle">${ico('globe', 20)}<h3>同一网址，在线离线接着学</h3></div>
      ${
        web
          ? `<p><strong id="cacheStatus">${offline === 'ready' ? '断网可用' : offline === 'failed' ? '缓存未就绪' : '正在准备'}</strong>　${webDetail[offline]}</p>${offline === 'failed' ? btn('cache', '重新缓存') : ''}`
          : '<p>首次联网打开<a href="https://zhangge11.github.io/network-lab-zh/" target="_blank" rel="noopener noreferrer">在线实验室</a>，等“断网可用”后收藏网址。以后直接用书签，联网和断网共用进度。</p>'
      }
      </div>
      <section class="syncFiles">
      <div class="syncTitle">${ico('file', 20)}<h3>与本地 HTML 同步</h3>
      <strong id="linkStatus" role="status" class="${needsHelp ? 'warn' : ''}">${!pairing && !needsHelp && state !== 'working' ? '未连接' : esc(label())}</strong></div>
      <p>${esc(summary)}</p>
      ${!pairing && canChoose ? `<ol><li>在任意一端<strong>新建同步文件</strong>，存到自己的文件夹，请使用新文件名。</li><li>在另一端打开“学习记录 → 自动同步”，点<strong>连接已有文件</strong>，选择同一份文件并允许读写。</li></ol>` : ''}
      ${pairing && handle ? `<div class="syncFileName">${ico('file', 15)}<span>${esc(handle.name)}</span>${lastTime ? `<time>上次同步 ${lastTime}</time>` : ''}</div>` : ''}
      ${pairing && !remember ? '<p>浏览器无法记住授权，重开时请重新选择原文件。</p>' : ''}
      <div class="syncActions">${buttons}</div>
      ${canChoose ? '<p class="syncTip">文件包含进度、错题和个人笔记，请勿公开分享。只读写你选定的文件，学习记录不会上传到 GitHub。浏览器可能要求再次授权。</p>' : ''}
      ${pairing ? '<p class="syncTip">断开仅停止本端同步，两边记录都会保留。如需导入或清空记录，请先断开。</p>' : ''}
      </section>${details}
      <div class="syncActions"> <button class="plain" data-do="progress">${ico('left', 15)}学习记录</button>
      ${lab !== saved.last ? `<button class="outline" data-lab="${saved.last}">继续实验 ${pad(saved.last + 1)}</button>` : ''}</div>`;
    if (container._lastHTML !== html) {
      const focused = document.activeElement?.dataset.sync;
      container.innerHTML = html;
      container._lastHTML = html;
      if (focused)
        container.querySelector('[data-sync="' + focused + '"]')?.focus({ preventScroll: true });
    }
  }

  document.addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button || button.disabled) return;
    const action = button.dataset.sync;
    if (action === 'cache') {
      offline = 'preparing';
      update();
      prepareOffline();
    } else if (action === 'disconnect') disconnect();
    else if (action) run(action);
    else if (button.dataset.noteChoice) resolveNote(+button.dataset.idx, button.dataset.noteChoice);
  });
  return { start, open, changed, refresh, label };
})();
