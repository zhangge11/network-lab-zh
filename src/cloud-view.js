// Pairing is always explicit. Secrets are rendered only while showing the pairing view.
const cloudView = (() => {
  let stage = 'home',
    preview = null,
    session = 0,
    hideTimer,
    working = false,
    previousID = null;
  const host = netlabConfig.appHost;
  const service = new URL(netlabConfig.syncEndpoint).host;
  const active = () => $('modal').open && $('cloudView');
  const button = (action, text, style = 'outline', disabled = false) =>
    `<button class="${style}" data-cloud="${action}" ${disabled ? 'disabled' : ''}>${text}</button>`;
  const actions = (...buttons) => `<div class="syncActions">${buttons.join('')}</div>`;
  const title = (icon, text) => `<div class="syncTitle">${ico(icon, 20)}<h3>${text}</h3></div>`;
  const stats = (data) =>
    `<div class="cloudStats"><div><b>${data.runs.filter((n, i) => n && data.correct[i].every(Boolean)).length} / ${N}</b>完成实验</div><div><b>${data.correct.flat().filter(Boolean).length} / ${Q}</b>答对题目</div><div><b>${data.notes.filter(Boolean).length}</b>篇笔记</div></div>`;
  const warning =
    '<p class="cloudWarn">配对码和二维码相当于钥匙。持有人可以读取、修改或删除云端记录。请只在自己的设备上使用，勿公开或发给他人。</p>';
  const cancel = () => button('home', '返回', 'plain');
  function clear() {
    clearTimeout(hideTimer);
    preview = null;
    session++;
    working = false;
    if ($('cloudView')) $('cloudView').replaceChildren();
  }
  function open(input = '') {
    clear();
    modal('云同步', '<div id="cloudView"></div>');
    previousID = cloudInfo?.id || null;
    change(input && !cloudInfo ? 'join' : 'home');
    if (input && !cloudInfo) {
      if (!$('pairCode')) return;
      $('pairCode').value = input;
      $('cloudHint').textContent = '已从二维码读取配对码，确认这是你自己的设备后再继续。';
    } else if (input) hint('本机已连接一个空间。若要更换，请先备份并断开原连接。');
  }
  function hint(s) {
    if (active() && $('cloudHint')) $('cloudHint').textContent = s;
  }
  function change(next) {
    if (!active()) return;
    clearTimeout(hideTimer);
    if (next !== 'preview') preview = null;
    stage = next;
    render();
    $('dialogBody').scrollTop = 0;
  }
  function home() {
    if (!cloudSync.available || !canSave)
      return `<section class="syncIntro">${title('cloud', '暂时无法配对')}<p>请使用允许保存数据的浏览器普通窗口，打开 <a href="${host}" rel="noreferrer noopener" target="_blank">HTTPS 在线版</a>。如果当前记录只在内存中，请先导出备份。</p></section>`;
    if (!cloudInfo)
      return `<section class="syncIntro cloudWelcome">
      ${title('cloud', '手机和电脑，接着上次学')}
      <p>首次使用时只需配对一次。断网时保存在本机，联网并打开实验室后自动合并进度、错题和笔记。</p>
      ${stats(saved)}</section>
      <div class="pairChoice">
      <button data-cloud="create">${ico('shield', 22)}<span><b>创建加密空间</b><small>第一台设备从这里开始</small></span>${ico('right', 16)}</button>
      <button data-cloud="join">${ico('arrows', 22)}<span><b>输入配对码</b><small>已有空间，连接另一台设备</small></span>${ico('right', 16)}</button></div>
      <p class="cloudFoot">云同步默认关闭，无需注册。只用一台设备，也可以选择<button class="inlineLink plain" data-do="sync">本机离线与文件同步</button>。</p>`;
    const d = cloudSync.details();
    const info = cloudInfo;
    const text = !d.online
      ? '离线期间可以继续学习。重新联网并回到页面后，会自动检查并合并。'
      : d.issue
        ? cloudSync.describe(d.issue) + (d.status === 'error' ? ' 稍后自动重试。' : '')
        : info.conflicts.length
          ? '两边分别编辑过同一篇笔记。请在下方核对，其他记录仍会同步。'
          : !info.rev
            ? '正在创建加密空间，请稍候。'
            : '进度、错题和笔记随学习自动同步。切回页面或恢复联网时会再次检查。';
    const showTime = d.time
      ? new Date(d.time).toLocaleString('zh-CN', {
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
      : '首次同步中';
    const details = info.conflicts
      .map(
        ({ i, local, other }) =>
          `<section class="syncConflict">${title('note', pad(i + 1) + '　' + esc(labs[i].name))}
      <b>本机笔记</b><pre class="noteView">${esc(local || '（空白）')}</pre>
      <b>云端笔记</b><pre class="noteView">${esc(other || '（空白）')}</pre>
      <p>两边都修改过。请选择要同步的内容，未选择前保留两个版本。</p>
      ${actions(
        button('local-' + i, '保留本机', 'outline', d.running),
        button('other-' + i, '使用云端', 'outline', d.running),
        local && other && local.length + other.length + 2 <= 2000
          ? button('both-' + i, '合并两份', 'outline', d.running)
          : '',
      )}</section>`,
      )
      .join('');
    return `<section class="syncIntro">
      <div class="syncTitle">${ico('cloud', 21)}<h3>我的加密空间</h3><strong id="cloudStatus" role="status">${cloudSync.label()}</strong></div>
      <p>${esc(text)}</p>${stats(saved)}
      <p class="cloudFoot">${d.time ? '上次同步　' : ''}${showTime}　·　云端版本 ${info.rev}</p></section>
      ${details}
      ${actions(
        button(
          'show',
          '配对另一台设备',
          'primary',
          !info.rev || d.issue === 'lost' || d.issue === 'missing',
        ),
        button('now', '立即同步', 'outline', d.running || !d.online),
        lab !== saved.last
          ? `<button class="outline" data-lab="${saved.last}">继续实验 ${pad(saved.last + 1)}</button>`
          : '',
      )}
      <p class="cloudFoot">上次学习　${pad(saved.last + 1)} · ${esc(labs[saved.last].name)}。配对码仅保留在本机，请在更换浏览器或清理数据前妥善保存。</p>
      <div class="cloudManage">${button('leave', '断开本机', 'plain', d.running)}
      ${button('remove', '删除云端空间', 'plain danger', d.running || !d.online || !info.rev || d.issue === 'missing' || d.issue === 'lost')}</div>`;
  }
  function render() {
    if (!active()) return;
    let html = '';
    switch (stage) {
      case 'create':
        html = `<section class="syncIntro">${title('shield', '创建我的加密空间')}<p>即将同步这台设备上的学习记录，包括进度、错题、挑战、排障、上次课程和个人笔记。主题和终端输入不会上传。</p>${stats(saved)}</section>
      <p>浏览器会生成私密配对码，在本机加密后同步到 <bdi>${esc(service)}</bdi>。服务端保存密文、空间标识摘要、版本和时间。</p>
      <p>容量满时，超过 180 天未同步的空间可能被回收。请定期导出本机备份。若配对码和设备数据都丢失，将无法找回云端内容。</p>${warning}
      ${actions(button('new', '创建并同步', 'primary'), cancel())}`;
        break;
      case 'join':
        html = `<section class="syncIntro">${title('arrows', '连接已有空间')}<p>在第一台设备打开“云同步 → 配对另一台设备”。可以用手机相机扫码，也可以在这里输入配对码。</p></section>
       <div class="pairFieldHead"><label for="pairCode" class="pairLabel">私密配对码</label>
       <button type="button" class="plain" id="togglePairCode" data-cloud="toggle-code" aria-controls="pairCode" aria-pressed="false">显示配对码</button></div>
       <input type="password" id="pairCode" class="pairInput" maxlength="${Math.max(160, host.length + 45)}" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off" aria-describedby="cloudHint" placeholder="粘贴 32 位配对码或完整链接">
       <p>下一步会下载密文并在本机显示摘要。确认连接后才会上传本机进度和笔记。</p>
       ${actions(button('check', '核对空间', 'primary'), cancel())}`;
        break;
      case 'preview':
        html = `<section class="syncIntro">${title('cloud', '云端记录')}${stats(preview.progress)}</section>
       <section class="syncFiles">${title('file', '本机记录')}${stats(saved)}</section>
       <p>确认是你自己的空间后再连接。两边已取得的学习成果都会保留。两边不同的非空笔记会请你核对。</p>${warning}
       ${actions(button('accept', '确认连接并合并', 'primary'), cancel())}`;
        break;
      case 'show':
        html = `<div class="cloudShare">${title('arrows', '在另一台设备上连接')}
       <p>用手机相机扫描二维码，在常用浏览器打开并确认连接。也可在另一端选择“输入配对码”。</p>
       <div id="pairQR"></div>
       <label for="pairSecret" class="pairLabel">我的私密配对码</label>
       <textarea id="pairSecret" rows="2" class="pairOutput" readonly autocomplete="off" spellcheck="false"></textarea>
       ${actions(button('copy', '复制配对码', 'primary'), button('home', '隐藏并返回'))}
       ${warning}<p class="cloudFoot">二维码含私密配对码，浏览器和扫码工具可能保留访问历史。两分钟后本页自动隐藏。</p></div>`;
        break;
      case 'leave':
        html = `<section class="syncIntro">${title('cloud', '断开本机连接')}<p>本机进度和云端空间都会保留，但本机保存的配对码将被移除。下次连接需要再次输入配对码。请先确认已保存它，或另一台设备仍在线。</p></section>
        ${actions(button('disconnect', '确认断开', 'outline danger'), cancel())}`;
        break;
      case 'remove':
        html = `<section class="syncIntro">${title('cloud', '删除整个云端空间？')}<p>云端记录将被删除，所有设备的配对码会失效。本机和其他设备已保存的副本仍会保留。此操作无法撤销。</p></section>
        <label class="cloudConsent"><input type="checkbox" id="deleteCheck">我了解其他设备也将停止同步</label>
        ${actions(button('delete', '确认删除云端空间', 'outline danger', true), cancel())}`;
        break;
      default:
        html = home();
    }
    if (stage === 'home')
      html += `<div class="syncActions"><button class="plain" data-do="progress">${ico('left', 14)}学习记录</button></div>`;
    $('cloudView').innerHTML = html + '<div id="cloudHint" role="status" aria-live="polite"></div>';
  }
  function showInput(visible) {
    const input = $('pairCode'),
      toggle = $('togglePairCode');
    if (!input || !toggle) return;
    input.type = visible ? 'text' : 'password';
    toggle.setAttribute('aria-pressed', String(visible));
    toggle.textContent = visible ? '隐藏配对码' : '显示配对码';
  }
  function status() {
    const label = cloudSync.label();
    updateSyncHint();
    if ($('cloudBar')) $('cloudBar').textContent = label;
    const top = $('cloudTop');
    if (top) {
      top.title = cloudInfo ? '云同步 · ' + label : '手机与电脑云同步';
      top.classList.toggle('isLinked', !!cloudInfo);
      top.classList.toggle(
        'needsHelp',
        !!cloudInfo && (cloudInfo.conflicts.length > 0 || !!cloudSync.details().issue),
      );
    }
    if (cloudInfo && $('noteStatus') && $('modal').open) noteStatus();
    if (!active() || working) return;
    const id = cloudInfo?.id || null;
    if (previousID !== id) {
      previousID = id;
      change('home');
    } else if (stage === 'home' && cloudInfo) render();
  }
  async function show() {
    const id = cloudInfo?.id;
    const code = await cloudSync.code();
    if (!active() || cloudInfo?.id !== id || document.hidden) return;
    change('show');
    const grouped = code.match(/.{4}/g).join('-');
    $('pairSecret').value = grouped;
    hideTimer = setTimeout(() => {
      if (stage === 'show') change('home');
    }, 120000);
    const qr = qrcode(0, 'M');
    qr.addData(host + '#pair=' + grouped, 'Byte');
    qr.make();
    const svg = qr.createSvgTag({ cellSize: 5, margin: 20, scalable: true });
    $('pairQR').innerHTML = svg;
    $('pairQR').setAttribute('aria-label', '包含私密配对码的二维码');
  }
  async function action(name) {
    if (working || !active()) return;
    const task = ++session;
    working = true;
    hint('');
    const valid = () => task === session && active();
    try {
      if (['create', 'home', 'join', 'leave', 'remove'].includes(name)) {
        change(name);
        return;
      }
      if (name === 'now') {
        await cloudSync.run();
        return;
      }
      if (name === 'show') {
        await show();
        return;
      }
      if (name === 'copy') {
        try {
          await navigator.clipboard.writeText($('pairSecret').value);
          hint('已复制，请只在自己的设备上使用。');
        } catch {
          if ($('pairSecret')) {
            $('pairSecret').select();
            hint('已选中配对码，请手动复制。');
          }
        }
        return;
      }
      if (name === 'check') {
        hint('正在读取并核对版本…');
        const data = await cloudSync.preview($('pairCode').value);
        if (valid()) {
          preview = data;
          change('preview');
        }
        return;
      }
      if (name === 'new' || name === 'accept') {
        const fresh = name === 'new';
        if (!fresh && !preview) return;
        hint('正在保存配对信息…');
        await cloudSync.connect(fresh ? null : preview);
        if (valid()) {
          previousID = cloudInfo?.id;
          change('home');
        }
        await cloudSync.run();
        if (fresh && valid() && cloudInfo?.rev > 0 && !document.hidden) await show();
        return;
      }
      if (name === 'disconnect' || name === 'delete') {
        if (name === 'delete' && !$('deleteCheck')?.checked) return;
        hint('正在处理…');
        await cloudSync.disconnect(name === 'delete');
        if (valid()) {
          previousID = null;
          change('home');
          hint(
            name === 'delete' ? '云端空间已删除。本机记录已保留。' : '本机已断开，学习记录仍在。',
          );
        }
        return;
      }
      const match = name.match(/^(local|other|both)-(\d+)$/);
      if (match) cloudSync.resolveNote(Number(match[2]), match[1]);
    } catch (err) {
      if (valid())
        hint(
          !cloudInfo && err.message === 'offline'
            ? '首次配对需要联网。本机进度已保留，请联网后继续。'
            : cloudSync.describe(err),
        );
    } finally {
      if (task === session) {
        working = false;
        if (active() && stage === 'home' && cloudInfo) status();
      }
    }
  }
  function start() {
    document.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-cloud]');
      if (!b || b.disabled) return;
      if (b.dataset.cloud === 'toggle-code') showInput($('pairCode').type === 'password');
      else action(b.dataset.cloud);
    });
    document.addEventListener('change', (e) => {
      if (e.target.id === 'deleteCheck') {
        const b = document.querySelector('[data-cloud=delete]');
        if (b) b.disabled = !e.target.checked;
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.target.id === 'pairCode' && e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        action('check');
      }
    });
    $('modal').addEventListener('close', () => {
      if (!$('modal').open) clear();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && active() && stage === 'show') change('home');
      if (document.hidden && active() && stage === 'join') showInput(false);
    });
    const fromLink = () => {
      const hash = location.hash;
      if (hash !== '#cloud' && !hash.startsWith('#pair=')) return;
      try {
        history.replaceState(null, '', location.pathname + location.search);
      } catch {}
      let code = hash.startsWith('#pair=') ? hash.slice(6, 166) : '';
      try {
        code = decodeURIComponent(code);
      } catch {
        // Let the input validation explain malformed links without logging their contents.
      }
      open(code);
    };
    window.addEventListener('hashchange', fromLink);
    fromLink();
    status();
  }
  return { start, open, status };
})();
