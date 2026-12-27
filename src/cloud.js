// Cloud sync is opt-in. Keep its credential in IndexedDB, separate from the shared file and exports.
const cloudSync = (() => {
  const endpoint = 'https://netlab-zh-sync.immensetrout16.chatgpt.site/api/v1/sync';
  const available = !!(
    window.isSecureContext &&
    window.crypto?.subtle &&
    window.crypto?.randomUUID
  );
  let current = null,
    keys = null,
    running = false,
    queued = false,
    retry = 0,
    timer,
    busyLink = false;
  let started = false,
    untouched = true,
    issue = '',
    status = 'off',
    checked = 0;
  const linkKey = (id) => 'netlab.cloud.v1.' + id;
  const dirty = () =>
    cloudInfo && (cloudInfo.rev === 0 || !identical(learning(saved), cloudInfo.base));
  const online = () => navigator.onLine !== false;
  const active = (id) => canSave && id === cloudInfo?.id;
  const now = () => cloudInfo?.conflicts.length || 0;
  function describe(error) {
    const reason = typeof error === 'string' ? error : error?.message;
    return (
      {
        code: '配对码应有 32 位字母或数字，可保留分隔符。请核对后重试。',
        invalid: '无法验证云端记录。已暂停同步并保留本机内容，请核对配对码或备份。',
        missing: '找不到这个同步空间。请核对配对码，或确认空间是否已删除。',
        lost: '本机未能读取配对码。请先备份，断开后用原配对码重新连接。',
        storage: '浏览器无法持久保存。请先导出备份并检查存储权限。',
        size: '同步数据超出容量。请先导出笔记备份。',
        race: '另一台设备刚刚更新了记录，请同步后重试。',
        limit: '服务暂时达到容量或请求上限，请稍后再试。本机记录仍保留。',
        offline: '当前离线，记录保存在本机。联网后会自动重试。',
        network: '暂时无法连接云端，本机记录已保留。',
        changed: '其他标签页已更改配对，请重新打开云同步。',
      }[reason] || '这次未能同步，记录仍在本机。'
    );
  }
  function label() {
    if (!cloudInfo) return '手机与电脑';
    if (!canSave) return '存储异常';
    if (!online()) return '离线待同步';
    if (status === 'blocked') return issue === 'missing' ? '空间不存在' : '已暂停';
    if (status === 'error') return '等待重试';
    if (now()) return now() + ' 条笔记待确认';
    if (status === 'busy') return '同步中';
    if (dirty()) return '待上传';
    return '已同步';
  }
  function notify() {
    if (started) cloudView.status();
  }
  function set(s, err = '') {
    status = s;
    issue = err;
    notify();
  }
  function schedule(ms) {
    clearTimeout(timer);
    if (!started || !cloudInfo || !online() || !canSave || status === 'blocked' || document.hidden)
      return;
    timer = setTimeout(() => run(), ms);
  }
  function observe() {
    if (!started) return;
    const id = cloudInfo?.id || null;
    if (current !== id) {
      keys = null;
      current = id;
      checked = 0;
      retry = 0;
      clearTimeout(timer);
      set(id ? 'pending' : 'off');
      if (id) schedule(0);
    }
    notify();
  }
  function changed() {
    if (!started || !cloudInfo) return;
    if (current !== cloudInfo.id) observe();
    if (dirty() && status !== 'blocked') {
      if (!running) set('pending');
      if (!retry) schedule(900);
    }
    notify();
  }
  const syncTabs = () => {
    if (readLocalChanges()) progressSync.refresh();
  };
  async function request(auth, op, rev, cipher) {
    if (!online()) throw Error('offline');
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 16000);
    try {
      let response;
      try {
        response = await fetch(endpoint, {
          method: 'POST',
          credentials: 'omit',
          redirect: 'error',
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
          signal: controller.signal,
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: JSON.stringify({ op, auth, rev, cipher }),
        });
      } catch {
        throw Error(online() ? 'network' : 'offline');
      }
      if (response.status === 409) throw Error('race');
      if (response.status === 404) throw Error('missing');
      if (response.status === 413) throw Error('size');
      if (response.status === 429) throw Error('limit');
      if (!response.ok) throw Error('network');
      if (op === 'delete' && response.status === 204) return;
      if (!response.headers.get('content-type')?.toLowerCase().includes('application/json'))
        throw Error('network');
      let result;
      try {
        result = await response.json();
      } catch {
        throw Error('network');
      }
      if (!Number.isSafeInteger(result?.rev) || result.rev < 1) throw Error('invalid');
      return result;
    } finally {
      clearTimeout(deadline);
    }
  }
  async function readSecret(id) {
    const s = await handleStore(linkKey(id)).catch(() => null);
    if (typeof s !== 'string' || !active(id)) throw Error('lost');
    return cloudCrypto.normalize(s);
  }
  async function credentials(id) {
    if (keys?.id === id) return keys;
    const material = await cloudCrypto.derive(await readSecret(id));
    if (!active(id)) throw Error('changed');
    keys = { ...material, id };
    return keys;
  }
  async function pull(k, rev, base) {
    const doc = await request(k.auth, 'pull', rev);
    if (doc.rev < rev) throw Error('invalid');
    const progress =
      doc.cipher === undefined && base && doc.rev === rev
        ? decodeLearning(base)
        : await cloudCrypto.decrypt(k.aes, doc.cipher, doc.rev);
    return { rev: doc.rev, progress };
  }

  // Never write to a room just because its link or code was opened.
  async function preview(text) {
    const code = cloudCrypto.normalize(text);
    const material = await cloudCrypto.derive(code);
    const doc = await pull(material, 0, null);
    return { code, ...doc };
  }
  async function connect(previewData = null) {
    if (busyLink || !available) throw Error('storage');
    syncTabs();
    if (cloudInfo || !canSave) throw Error(cloudInfo ? 'changed' : 'storage');
    if (!online()) throw Error('offline');
    busyLink = true;
    const code = previewData?.code || cloudCrypto.generate();
    const id = crypto.randomUUID();
    try {
      await handleStore(linkKey(id), code).catch(() => {
        throw Error('storage');
      });
      syncTabs();
      if (cloudInfo || !canSave) throw Error('changed');
      let base = decodeLearning(saved),
        conflicts = [];
      const previous = saved;
      if (previewData) {
        base = decodeLearning(previewData.progress);
        const initial = joinLearning(null, learning(saved), base);
        conflicts = initial.conflicts;
        for (const c of conflicts) base.notes[c.i] = '';
        saved = { ...saved, ...initial.joined };
      }
      // Revision zero is reserved for a locally generated space awaiting its first acknowledgement.
      cloudInfo = { id, rev: previewData?.rev || 0, base, conflicts, time: 0 };
      if (!persistLocal()) {
        cloudInfo = null;
        saved = previous;
        throw Error('storage');
      }
      progressSync.refresh();
      if (previewData) progressSync.changed();
      return id;
    } catch (error) {
      if (cloudInfo?.id !== id) await handleStore(linkKey(id), null).catch(() => {});
      throw error;
    } finally {
      busyLink = false;
    }
  }

  async function exchange(id) {
    syncTabs();
    if (!active(id)) return;
    const k = await credentials(id);
    for (let round = 0; round < 4 && active(id); round++) {
      syncTabs();
      if (!active(id)) return;
      const info = cloudInfo;
      const snapshot = decodeLearning(saved);
      let merged, rev;
      try {
        if (info.rev === 0) {
          try {
            const cipher = await cloudCrypto.encrypt(k.aes, snapshot, 1);
            if (!active(id)) return;
            const doc = await request(k.auth, 'new', 0, cipher);
            if (doc.rev !== 1) throw Error('invalid');
            rev = 1;
            merged = { joined: snapshot, next: snapshot, conflicts: [] };
          } catch (e) {
            if (e.message !== 'race') throw e;
            // A prior create may have succeeded just before the connection was lost.
          }
        }
        if (!merged) {
          const remote = await pull(k, info.conflicts.length ? 0 : info.rev, info.base);
          if (!active(id)) return;
          if (remote.rev < info.rev) throw Error('invalid');
          rev = remote.rev;
          merged = joinLearning(info.base, snapshot, remote.progress);
          if (!identical(merged.output, remote.progress)) {
            const cipher = await cloudCrypto.encrypt(k.aes, merged.output, rev + 1);
            syncTabs();
            if (!active(id)) return;
            if (!identical(info, cloudInfo) || !identical(snapshot, learning(saved))) continue;
            const result = await request(k.auth, 'put', rev, cipher);
            if (result.rev !== rev + 1) throw Error('invalid');
            rev = result.rev;
          }
        }
      } catch (error) {
        if (error.message === 'race') continue;
        throw error;
      }
      syncTabs();
      if (!active(id)) return;
      if (!identical(info, cloudInfo)) continue;
      // Edits made during a request must survive its response, including a second edit of a note.
      const currentData = learning(saved);
      const result = rebaseEdits(snapshot, currentData, merged.joined);
      if (!identical(snapshot, currentData)) queued = true;
      for (let i = 0; i < N; i++) {
        if (
          currentData.notes[i] === snapshot.notes[i] ||
          merged.joined.notes[i] === snapshot.notes[i] ||
          currentData.notes[i] === merged.joined.notes[i]
        )
          continue;
        merged.conflicts.push({ i, local: currentData.notes[i], other: merged.joined.notes[i] });
        merged.next.notes[i] = snapshot.notes[i];
      }
      const changedLocal = !identical(currentData, result);
      checked = Date.now();
      const same =
        rev === info.rev &&
        identical(info.base, merged.next) &&
        identical(info.conflicts, merged.conflicts);
      if (!same || changedLocal || !info.time) {
        saved = { ...saved, ...result };
        cloudInfo = { id, rev, base: merged.next, conflicts: merged.conflicts, time: checked };
        if (!persistLocal()) {
          cloudInfo = info;
          throw Error('storage');
        }
        if (changedLocal) {
          if (untouched && !$('modal').open && saved.last !== lab) openLab(saved.last);
          progressSync.refresh();
          progressSync.changed();
        }
      }
      return;
    }
    if (active(id)) throw Error('race');
  }

  async function run() {
    if (running) {
      queued = true;
      return;
    }
    syncTabs();
    if (!available || !cloudInfo || !canSave || busyLink || !online()) {
      notify();
      return;
    }
    clearTimeout(timer);
    running = true;
    const id = cloudInfo.id;
    let next = 60000;
    set('busy');
    try {
      if (navigator.locks) await navigator.locks.request('netlab-cloud:' + id, () => exchange(id));
      else await exchange(id);
      if (!active(id)) return;
      retry = 0;
      set('ok');
    } catch (error) {
      if (!active(id)) return;
      const why = error.message;
      if (['missing', 'invalid', 'lost', 'size', 'storage', 'code'].includes(why))
        set('blocked', why);
      else {
        retry = Math.min(retry + 1, 7);
        next =
          why === 'limit'
            ? 300000
            : Math.min(300000, 3000 * 2 ** (retry - 1)) + Math.random() * 700;
        set('error', why);
      }
    } finally {
      running = false;
      if (queued) {
        queued = false;
        next = 700;
      }
      if (active(id)) schedule(next);
      else observe();
      notify();
    }
  }
  async function disconnect(remove) {
    syncTabs();
    if (!cloudInfo || running || busyLink) throw Error('race');
    const { id, rev } = cloudInfo;
    busyLink = true;
    clearTimeout(timer);
    try {
      if (remove) {
        if (!rev) throw Error('race');
        const k = await credentials(id);
        await request(k.auth, 'delete', rev);
      }
      syncTabs();
      if (cloudInfo?.id !== id) return;
      const previous = cloudInfo;
      cloudInfo = null;
      if (!persistLocal()) {
        cloudInfo = previous;
        throw Error('storage');
      }
      keys = null;
      progressSync.refresh();
      await handleStore(linkKey(id), null).catch(() => {});
    } finally {
      busyLink = false;
      if (cloudInfo) schedule(500);
    }
  }
  function resolveNote(index, choice) {
    syncTabs();
    const c = cloudInfo?.conflicts.find((item) => item.i === index);
    if (!c || running || c.local !== saved.notes[index]) {
      schedule(0);
      return;
    }
    const text =
      choice === 'local' ? c.local : choice === 'both' ? c.local + '\n\n' + c.other : c.other;
    if (text.length > 2000) return;
    cloudInfo.base.notes[index] = c.other;
    saved.notes[index] = text;
    cloudInfo.conflicts = cloudInfo.conflicts.filter((x) => x !== c);
    save();
    progressSync.refresh();
    schedule(0);
  }
  function start() {
    started = true;
    for (const event of ['pointerdown', 'keydown', 'input'])
      document.addEventListener(
        event,
        () => {
          untouched = false;
        },
        { once: true, capture: true },
      );
    const wake = () => {
      if (!document.hidden && cloudInfo) {
        syncTabs();
        notify();
        schedule(150);
      }
    };
    window.addEventListener('online', wake);
    window.addEventListener('offline', () => {
      clearTimeout(timer);
      notify();
    });
    window.addEventListener('focus', wake);
    window.addEventListener('pageshow', wake);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) wake();
      else {
        clearTimeout(timer);
        if (dirty() && !running && online() && status !== 'blocked') run();
      }
    });
    observe();
    cloudView.start();
  }
  return {
    available,
    start,
    observe,
    changed,
    preview,
    connect,
    disconnect,
    resolveNote,
    run,
    label,
    describe,
    code: async () => readSecret(cloudInfo?.id),
    details: () => ({
      running,
      busyLink,
      issue,
      status,
      online: online(),
      time: checked || cloudInfo?.time || 0,
    }),
  };
})();
