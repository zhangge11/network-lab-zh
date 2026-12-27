const $ = (id) => document.getElementById(id);
const esc = (x) =>
  String(x).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const pad = (x) => String(x).padStart(2, '0');
let toastId;
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').hidden = false;
  clearTimeout(toastId);
  toastId = setTimeout(() => ($('toast').hidden = true), 3500);
}
let lab = saved.last,
  params = {},
  model,
  idx = 0,
  tab = 0,
  playing = false,
  fraction = 0,
  raf = 0,
  before = 0,
  complete = false,
  currentPreset = '',
  errors = '',
  point = 'wire',
  attempts = {},
  lastResult = {},
  previous = null,
  session = null;
const done = (i) => saved.runs[i] > 0 && saved.correct[i].every(Boolean);
const countCorrect = (i) => saved.correct[i].filter(Boolean).length;
const curr = () => model?.steps[idx - 1];
const defaults = (i) => Object.fromEntries(labs[i].params.map((f) => [f.id, f.value]));
let group = lab >= 7 ? 1 : 0;
function nav() {
  document
    .querySelectorAll('[data-group]')
    .forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.group === group)));
  $('wrongTotal').textContent = questionIds(true).length || '';
  $('labs').innerHTML = labs
    .map(
      (l, i) =>
        `<button data-lab="${i}" ${(i >= 7 ? 1 : 0) !== group ? 'hidden' : ''} ${i === lab ? 'aria-current="page"' : ''}>${ico(l.icon, 20)}<span>${l.name}</span>${done(i) ? '<span class="complete">' + ico('done', 16) + '</span>' : i === lab ? '<i></i>' : ''}</button>`,
    )
    .join('');
  const total = labs.filter((l, i) => done(i)).length;
  $('progress').innerHTML =
    `<span class="progressHead">学习进度 <span><strong>${total}</strong> / ${N}</span></span><span class="bars">${labs.map((l, i) => `<i class="${done(i) ? 'full' : saved.runs[i] || countCorrect(i) ? 'some' : ''}"></i>`).join('')}</span><span class="progressLink">学习记录 · <span id="syncHint">${progressSync.label()}</span>${ico('right', 15)}</span>`;
}
function openLab(i) {
  pause();
  group = i >= 7 ? 1 : 0;
  mission = null;
  appearance();
  $('toast').hidden = true;
  lab = i;
  saved.last = i;
  save();
  params = defaults(lab);
  tab = 0;
  point = 'wire';
  attempts = {};
  currentPreset = '';
  previous = lastResult[lab] || null;
  const l = labs[lab];
  document.title = l.name + ' · 网络实验室';
  $('badge').textContent = '实验 ' + pad(lab + 1);
  $('title').textContent = l.name;
  $('subtitle').textContent = l.desc;
  $('speed').value = saved.speed;
  $('bottom').innerHTML =
    `<button class="plain" data-do="progress">${ico('chart', 16)}学习记录</button><div>${lab > 0 ? '<button class="plain" data-lab="' + (lab - 1) + '">' + ico('prev', 16) + '上一个实验</button>' : ''}${lab < N - 1 ? '<button class="plain next" data-lab="' + (lab + 1) + '">下一个实验' + ico('next', 16) + '</button>' : '<button class="plain next" data-do="progress">查看成果' + ico('next', 16) + '</button>'}</div>`;
  document.body.classList.remove('menu-open', 'focused');
  drawTask();
  updateExpand();
  nav();
  renderSettings();
  rebuild();
  window.scrollTo({ top: 0, behavior: 'instant' });
}
const opts = (f) => f.opts.map((t) => (typeof t === 'string' ? [t, t] : t));
function renderSettings() {
  $('settings').className = 'config' + lab;
  $('settings').innerHTML =
    labs[lab].params
      .map((f) => {
        const v = params[f.id],
          id = 'f-' + f.id,
          labFor = f.type === 'seg' ? 'span' : 'label';
        let input = '';
        if (f.type === 'text')
          input = `<span class="textwrap">${ico(f.icon, 18)}<input id="${id}" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="${f.max}" value="${esc(v)}" placeholder="${esc(f.value)}"></span>`;
        if (f.type === 'range')
          input = `<input type="range" id="${id}" min="${f.min}" max="${f.max}" step="${f.step}" value="${v}">`;
        if (f.id === 'payload')
          input = `<div class="byteRow">${input}<input id="byteCount" type="number" min="1" max="3800" step="1" inputmode="numeric" value="${v}" title="应用数据量，1 至 3800 字节" aria-label="输入应用数据字节数"></div>`;
        if (f.type === 'select')
          input = `<span class="selectwrap"><select id="${id}">${opts(f)
            .map(
              ([val, name]) => `<option value="${val}" ${val === v ? 'selected' : ''}>${name}</option>`,
            )
            .join('')}</select>${ico('down', 16)}</span>`;
        if (f.type === 'seg')
          input = `<div class="seg" id="${id}" role="group" aria-label="${f.label}">${opts(f)
            .map(
              ([val, name]) =>
                `<button aria-pressed="${val === v}" data-param="${f.id}" data-v="${val}">${name}</button>`,
            )
            .join('')}</div>`;
        return `<div class="field ${f.type}" id="group-${f.id}"><${labFor} class="fieldLabel" ${labFor === 'label' ? 'for="' + id + '"' : ''}>${f.label}${f.type === 'range' ? '<output id="out-' + f.id + '">' + v + ' ' + f.unit + '</output>' : ''}</${labFor}>${input}</div>`;
      })
      .join('') +
    `<button class="restore" data-do="defaults" aria-label="恢复默认参数" title="恢复默认参数">${ico('reset', 17)}<span>恢复默认</span></button>`;
  syncSettings();
}
function fillRange(el) {
  const min = Number(el.min),
    max = Number(el.max);
  el.style.setProperty('--fill', ((el.value - min) * 100) / (max - min) + '%');
}
function syncSettings() {
  for (const f of labs[lab].params) {
    const el = $('f-' + f.id);
    const disabled =
      (lab === 3 && f.id === 'cert' && params.scheme === 'HTTP') ||
      (lab === 5 && f.id === 'access' && params.target === 'public') ||
      (lab === 7 && f.id === 'dhcp' && params.assign === 'manual') ||
      (lab === 7 && f.id === 'reply' && params.arp === 'hit') ||
      (lab === 8 && f.id === 'six' && (params.records === 'a' || params.stack === '4')) ||
      (lab === 9 && f.id === 'df' && params.family === '6') ||
      (lab === 11 && f.id === 'service' && params.bind === 'stopped');
    if (f.type === 'seg') {
      el.setAttribute('aria-disabled', String(disabled));
      for (const b of el.children) {
        b.disabled = disabled;
        b.setAttribute('aria-pressed', b.dataset.v === params[f.id]);
      }
    } else if (f.type === 'range') {
      $('out-' + f.id).textContent = params[f.id] + ' ' + f.unit;
      fillRange(el);
      if (f.id === 'payload') $('byteCount').value = params.payload;
    } else {
      el.disabled = disabled;
      $('group-' + f.id).classList.toggle('disabled', disabled);
    }
  }
}
function rebuild() {
  pause();
  idx = 0;
  fraction = 0;
  complete = false;
  session = null;
  hideHint();
  const l = labs[lab];
  errors = l.validate?.(params) || '';
  $('err').hidden = !errors;
  $('err').textContent = errors;
  $('settings').querySelector('input[type=text]')?.setAttribute('aria-invalid', !!errors);
  model = l.model(errors ? defaults(lab) : params);
  $('timeline').max = model.steps.length;
  $('stepTotal').textContent = '共 ' + model.steps.length + ' 步';
  $('steps').innerHTML = model.steps
    .map(
      (s, i) =>
        `<button data-jump="${i + 1}"><span class="num">${i + 1}</span><span>${esc(s.title)}</span><small>${s.time} ms</small></button>`,
    )
    .join('');
  if (tab === 2) tab = 0;
  document.querySelector('[data-do=inspect]').disabled = !!errors;
  layout();
  renderTabs();
  refresh();
  $('steps').scrollTop = 0;
}
function controlLabels() {
  $('play').innerHTML =
    ico(playing ? 'pause' : idx === model.steps.length && fraction >= 1 ? 'reset' : 'play', 17) +
    (playing
      ? '暂停'
      : idx === model.steps.length && fraction >= 1
        ? '重新播放'
        : (idx && fraction < 1) || (idx > 0 && idx < model.steps.length)
          ? '继续实验'
          : '开始实验');
  $('play').disabled = $('timeline').disabled = !!errors;
  $('backStep').disabled = !!errors || !idx;
  $('single').disabled = !!errors || idx === model.steps.length;
}
function refresh() {
  controlLabels();
  showFrame();
  $('timeline').value = idx;
  fillRange($('timeline'));
  $('count').innerHTML = '<b>' + idx + '</b> / ' + model.steps.length;
  const s = curr();
  const more =
    lab === 1
      ? '查看子网拆解'
      : lab === 2
        ? '查看接收端'
        : lab === 3
          ? '观察报文'
          : s?.login
            ? '进入练习终端'
            : lab >= 7
              ? '查看观察区'
              : '';
  $('focusInfo').innerHTML =
    (s ? '<b>' + esc(s.title) + '</b>　' + esc(s.body) : esc(model.tip)) +
    (more && !errors
      ? ' <button class="linkbutton" data-do="details">' + more + ico('next', 16) + '</button>'
      : '');
  const list = $('steps');
  Array.from(list.children).forEach((el, i) => {
    const now = i + 1 === idx,
      past = i + 1 < idx;
    el.className = now ? 'now' : past ? 'past' : '';
    el.disabled = !!errors;
    if (now) el.setAttribute('aria-current', 'step');
    else el.removeAttribute('aria-current');
    el.firstElementChild.innerHTML = past ? ico('check', 13) : i + 1;
    if (
      now &&
      (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight ||
        el.offsetTop < list.scrollTop)
    )
      list.scrollTop = Math.max(0, el.offsetTop - list.clientHeight / 2 + el.offsetHeight / 2);
  });
  if (!idx) list.scrollTop = 0;
  if (tab === 0) observe();
  extras();
  if (idx === model.steps.length && !complete) finish();
}
function pause() {
  playing = false;
  cancelAnimationFrame(raf);
  document.body.classList.remove('running');
  if (model) controlLabels();
}
function play() {
  if (errors) return;
  if (playing) {
    pause();
    return;
  }
  hideHint();
  if (tab !== 0) {
    tab = 0;
    renderTabs();
  }
  if (idx === model.steps.length && fraction >= 1) resetFlow();
  playing = true;
  document.body.classList.add('running');
  if (!idx || fraction >= 1) {
    idx++;
    fraction = 0;
    refresh();
  }
  controlLabels();
  before = performance.now();
  raf = requestAnimationFrame(tick);
}
function tick(now) {
  if (!playing) return;
  const elapsed = Math.max(0, Math.min(120, now - before));
  before = now;
  fraction += (elapsed * Number(saved.speed)) / (2350 + Math.max(0, motion.length - 2) * 240);
  packetAt(Math.min(1, fraction * 1.26));
  if (fraction >= 1) {
    fraction = 1;
    if (idx === model.steps.length) {
      pause();
      finish();
      return;
    }
    idx++;
    fraction = 0;
    refresh();
  }
  raf = requestAnimationFrame(tick);
}
function seek(to, animate = false) {
  if (errors) return;
  hideHint();
  pause();
  cancelAnimationFrame(raf);
  const dest = Math.min(model.steps.length, Math.max(0, to));
  if (dest === 0) {
    resetFlow();
    return;
  }
  if (idx !== dest) session = null;
  idx = dest;
  fraction = 1;
  if (tab !== 0) {
    tab = 0;
    renderTabs();
  }
  refresh();
  if (animate && motion.length && !saved.reduced) {
    const start = performance.now();
    packetAt(0);
    const draw = (now) => {
      const t = Math.min(1, (now - start) / 870);
      packetAt(t);
      if (t < 1) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
  }
  if (idx === model.steps.length) finish();
}
function finish() {
  if (!complete) {
    const was = done(lab);
    complete = true;
    saved.runs[lab]++;
    save();
    nav();
    previous = lastResult[lab] || null;
    lastResult[lab] = {
      time: curr().time,
      fail: !!curr().fail,
      total: model.total,
      samples: model.samples,
      params: { ...params },
      name: currentPreset,
    };
    checkTask();
    if (!was && done(lab)) toast('已完成实验 ' + pad(lab + 1) + '，学习进度已更新');
  }
  if (tab === 0) observe();
  controlLabels();
}
function resetFlow() {
  pause();
  idx = 0;
  fraction = 0;
  session = null;
  complete = false;
  previous = lastResult[lab] || null;
  hideHint();
  tab = 0;
  renderTabs();
  refresh();
}
function renderTabs() {
  $('tabs').innerHTML = [
    ['activity', '现象观察'],
    ['bulb', '原理讲解'],
    ['quiz', '随堂练习'],
  ]
    .map(
      ([icon, label], i) =>
        `<button role="tab" aria-selected="${tab === i}" data-tab="${i}">${ico(icon, 18)}${label}${i === 2 ? '<span>' + countCorrect(lab) + '/3</span>' : ''}</button>`,
    )
    .join('');
  if (tab === 0) observe();
  else if (tab === 1)
    $('pane').innerHTML =
      '<div class="concepts">' +
      labs[lab].concepts
        .map(([k, v], i) => `<article><h3><span>${pad(i + 1)}</span>${k}</h3><p>${v}</p></article>`)
        .join('') +
      '</div>';
  else quiz();
}
function compare() {
  if (!previous || !complete || idx !== model.steps.length) return '';
  const diffs = labs[lab].params
    .filter((f) => previous.params[f.id] !== params[f.id])
    .map((f) => {
      const v = previous.params[f.id],
        pv = opts(f).find((x) => x[0] === v)?.[1] || v + (f.unit || '');
      return f.label + ' ' + pv;
    });
  if (!diffs.length) return '';
  let text = '';
  if (lab === 4)
    text = '平均速率 ' + previous.total.toFixed(2) + ' → ' + model.total.toFixed(2) + ' Mbps';
  else if (previous.fail || curr().fail)
    text = (previous.fail ? '中止' : '完成') + ' → ' + (curr().fail ? '中止' : '完成');
  else text = '总用时 ' + previous.time + ' → ' + curr().time + ' ms';
  return (
    '<div class="compare"><b>和上一轮对比</b>　' +
    esc(text) +
    '<br>上一轮的不同条件　' +
    esc(diffs.join('，')) +
    '</div>'
  );
}
function liveReadings() {
  const metrics = model.metrics.map((x) => [...x]);
  const seen = model.steps.slice(0, idx),
    s = curr();
  if (lab === 0 && idx < model.dnsStop) {
    metrics[0][1] = '等待解析';
    metrics[1][1] = idx > 1 ? s.time - 1 + ' ms' : '—';
  }
  if (lab === 2) {
    metrics[1][1] = seen.filter((x) => x.received).length + ' / ' + params.segments;
    metrics[2][1] = seen.filter((x) => x.retry).length + ' 次';
  }
  if (lab === 3) {
    if (idx < model.certStep) metrics[1][1] = '待验证';
    if (!s?.wire && !s?.fail) metrics[2][1] = '等待发送';
  }
  if (lab === 4) {
    const n = s?.sample || 0,
      mb = model.samples.slice(0, n).reduce((x, y) => x + y / 8, 0);
    if (idx < 2) metrics[0][1] = '待测量';
    metrics[1][1] = n ? ((mb * 8) / n).toFixed(2) + ' Mbps' : '—';
    metrics[2][1] = mb.toFixed(2) + ' MB';
  }
  if (lab === 5 && params.target === 'public' && idx === 0) metrics[2][1] = '等待选路';
  if (lab === 6) {
    if (idx < 3) metrics[1][1] = '未开始';
    if (!s?.fail && !s?.login) metrics[2][1] = idx === 5 ? '验证中' : '未开始';
  }
  return newValues(metrics);
}
function observe() {
  const s = curr(),
    l = labs[lab],
    end = idx === model.steps.length;
  $('pane').innerHTML =
    `<div class="observation"><h3>${s ? '<span class="stepNo">第 ' + idx + ' 步</span>' + esc(s.title) : '观察重点'}</h3><p>${esc(s ? s.body : model.tip)}</p>
 ${s ? '<pre class="trace' + (s.fail ? ' red' : '') + '">' + esc(s.trace) + '</pre>' : ''}
 ${compare()}
 ${end && complete ? '<button data-tab="2" class="linkbutton">' + (countCorrect(lab) === 3 ? '回顾练习解析' : '做随堂练习') + ico('next', 16) + '</button>' : ''}
 <div class="metrics">${liveReadings()
   .map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`)
   .join('')}</div>
 ${lab === 1 ? '<p class="subinfo">网络地址 ' + model.sub.start + '　广播地址 ' + model.sub.end + '</p>' : ''}
 <div class="presets"><h4>${ico('spark', 16)}试一试</h4>${l.cases.map(([name], i) => `<button data-case="${i}" class="${currentPreset === name ? 'picked' : ''}">${name}</button>`).join('')}</div>
 </div>`;
}
function quiz() {
  const n = countCorrect(lab);
  $('pane').innerHTML =
    '<div class="questions">' +
    labs[lab].quiz
      .map(([q, options, correct, why], i) => {
        const ok = saved.correct[lab][i],
          chosen = attempts[i];
        return `<article><h3>${i + 1}. ${q}</h3>${options.map((x, j) => `<button data-question="${i}" data-option="${j}" class="${ok && j === correct ? 'correct' : !ok && chosen === j ? 'wrong' : ''}" ${ok ? 'disabled' : ''}><span>${'ABC'[j]}</span>${x}${ok && j === correct ? ico('check', 17) : !ok && chosen === j ? ico('x', 17) : ''}</button>`).join('')}${ok ? '<p class="oktext">答对了！' + why + '</p>' : chosen !== undefined ? '<p class="redtext">再想一想。' + why + ' 请重新选择。</p>' : ''}</article>`;
      })
      .join('') +
    `<div class="quizfoot">${n === 3 ? (done(lab) ? '本实验已完成' : '已全部答对，再把实验运行到结尾。') : '已答对 ' + n + ' / 3 题'}${n === 3 ? (done(lab) ? (lab < N - 1 ? '<button class="primary" data-lab="' + (lab + 1) + '">下一个实验 ' + ico('next') + '</button>' : '<button class="primary" data-do="progress">查看学习记录</button>') : '<button class="outline" data-do="runTop">运行实验</button>') : ''}</div></div>`;
}

function extras() {
  const s = curr();
  if (lab >= 7) {
    $('extras').innerHTML = readout();
    return;
  }
  if (lab === 1 && !errors) $('extras').innerHTML = bitEditor();
  else if (lab === 2) $('extras').innerHTML = receiveBoard();
  else if (lab === 3) {
    const wire = point === 'wire',
      sealed = s?.sealed && wire;
    const text = s?.wire
      ? sealed
        ? 'TLS Application Data\n[已加密的应用数据 · 内容不可读]'
        : s.wire
      : s?.fail
        ? '连接中止，未发送 HTTP 数据。'
        : '等待发送 HTTP 请求…';
    $('extras').innerHTML =
      `<section class="panel viewer"><div class="viewerhead"><h3>${ico('lens')}报文观察</h3><div class="seg">${[
        ['client', '浏览器'],
        ['wire', '传输途中'],
        ['server', '服务器'],
      ]
        .map(([k, v]) => `<button data-point="${k}" aria-pressed="${point === k}">${v}</button>`)
        .join(
          '',
        )}</div></div><pre>${esc(text)}</pre><p>${wire ? '沿途仍可观察 IP 地址、端口与数据长度等信息。' : '端点视角展示应用程序处理的明文。'} 此处只展示模拟 HTTP 消息。</p></section>`;
  } else if (lab === 6 && s?.login) {
    if (!session) {
      session = {
        cwd: '/home/student',
        typed: [],
        index: 0,
        logs: ['已连接模拟主机 lab-vps。输入 help 查看可用命令。'],
        exited: false,
      };
      $('extras').innerHTML =
        `<section class="panel terminal"><div class="viewerhead"><h3>${ico('term')}练习终端</h3><span>仅在页面内模拟，勿输入真实口令或私钥</span></div><div class="console"><pre id="history" role="log"></pre><div class="cmdline"><label for="cmd" id="prompt"></label><input type="text" id="cmd" maxlength="100" autocomplete="off" spellcheck="false" autocapitalize="none" placeholder="输入命令，按回车执行"><button class="plain" data-do="send">执行</button></div></div><div class="shortcuts"></div><p id="shellHint">输入 help 查看内置命令。按 ↑ 和 ↓ 可回看本次会话输入。</p></section>`;
      terminalView();
    }
  } else {
    $('extras').innerHTML = '';
    session = null;
  }
}
const files = {
  '/home/student/hello.txt': '你好，欢迎进入你的第一台模拟 Linux 主机。',
  '/home/student/notes/hello.txt': '练习完成！你已经能查看 Linux 上的文本文件了。',
  '/home/student/notes/network.txt': 'SSH 服务使用 TCP 端口 22。',
};
const dirs = {
  '/': ['home/'],
  '/home': ['student/'],
  '/home/student': ['hello.txt', 'notes/'],
  '/home/student/notes': ['hello.txt', 'network.txt'],
};
function terminalView() {
  $('history').textContent = session.logs.join('\n');
  $('history').scrollTop = $('history').scrollHeight;
  $('prompt').textContent = 'student@lab-vps:' + session.cwd.replace('/home/student', '~') + '$ ';
  $('cmd').parentElement.hidden = session.exited;
  document.querySelector('.shortcuts').innerHTML = session.exited
    ? '<button data-do="reconnect">重新连接</button>'
    : [
        'whoami',
        'hostname',
        'pwd',
        'ls',
        'cd notes',
        'cat hello.txt',
        'cd ..',
        'ip addr',
        'ip route',
        'ss -lnt',
        'free -h',
        'df -h',
        'help',
        'exit',
      ]
        .map((c) => '<button data-cmd="' + c + '">' + c + '</button>')
        .join('');
}
function runCmd(v) {
  if (!session || session.exited || !v.trim()) return;
  const s = v.trim(),
    [cmd, arg, ...rest] = s.split(/\s+/),
    t = session;
  let res = '';
  const base = arg?.startsWith('/') ? [] : t.cwd.split('/').filter(Boolean);
  for (const part of (arg || '~').split('/')) {
    if (part === '..') base.pop();
    else if (part === '~') base.splice(0, base.length, 'home', 'student');
    else if (part && part !== '.') base.push(part);
  }
  const path = '/' + base.join('/');
  const full = s.split(/\s+/).join(' ');
  if (demoCommands.has(full)) res = demoCommands.get(full);
  else if (
    rest.length ||
    !['pwd', 'whoami', 'ls', 'cat', 'cd', 'hostname', 'uname', 'help', 'clear', 'exit'].includes(cmd) ||
    (arg && !['cat', 'cd', 'ls', 'uname'].includes(cmd)) ||
    (cmd === 'uname' && arg && arg !== '-a')
  ) {
    res = '只支持内置的练习命令。输入 help 查看示例。';
  } else if (cmd === 'ls') {
    res = dirs[arg ? path : t.cwd]?.join('    ') || '找不到目录，试试 ls 或 ls /home/student';
  } else if (cmd === 'cd') {
    if (dirs[path]) t.cwd = path;
    else res = '没有这个目录。用 pwd 和 ls 查看当前位置。';
  } else if (cmd === 'cat') res = files[path] || '找不到文件。请先用 ls 查看文件名。';
  else if (cmd === 'exit') {
    res = '连接已关闭，已回到本地。';
    t.exited = true;
  } else
    res = {
      whoami: 'student',
      pwd: t.cwd,
      hostname: 'lab-vps',
      uname: arg ? 'Linux lab-vps 6.1.0 x86_64 GNU/Linux (模拟)' : 'Linux',
      clear: '',
      help: 'whoami  当前用户    hostname  主机名    uname  内核\npwd  当前位置    ls  列出目录    cd notes  进入目录    cd ..  返回上级\ncat hello.txt  读取文件    clear  清屏    exit  退出会话',
    }[cmd];
  if (cmd === 'help' && !arg) res += '\n' + demoHelp;
  t.typed.push(s);
  t.typed = t.typed.slice(-40);
  t.index = t.typed.length;
  $('shellHint').textContent = Object.hasOwn(hints, full)
    ? hints[full]
    : '所有输出均为教学示例。可用 ↑ 和 ↓ 回看当前会话的输入。';
  if (cmd === 'clear' && !arg) t.logs = [];
  else t.logs.push($('prompt').textContent + s, ...(res ? [res] : []));
  if (
    !rest.length &&
    ((cmd === 'whoami' && !arg) ||
      (cmd === 'exit' && !arg) ||
      (cmd === 'cd' && dirs[path]) ||
      (cmd === 'cat' && files[path]))
  )
    commandTask(cmd, path);
  t.logs = t.logs.slice(-80);
  $('cmd').value = '';
  terminalView();
  if (!t.exited) $('cmd').focus({ preventScroll: true });
}
function guide() {
  modal(
    '使用指南',
    `<div class="guide"><div class="strip">网络实验室 2.2　·　12 个实验，36 道练习，11 个排障案例。</div>
 <h3>第一次使用</h3><p>从实验 01 开始。先按“开始实验”看完整过程，再用“单步”慢慢观察。点击拓扑图中的设备可以查看它的作用。右上角的放大按钮可进入专注视图。</p>
 <h3>改变条件，比较结果</h3><p>修改参数会回到起点。“重置”保留当前参数，“恢复默认”恢复本实验的初始条件。下方“试一试”会按预设重新设置本轮参数。连续完成两次不同设置的实验，就能比较结果。</p>
 <h3>播放与回看</h3><p>拖动时间轴或点击步骤可直接定位。焦点在空白处时，空格键播放或暂停，左右方向键回看或前进，Esc 退出放大视图。动画按便于观察的节奏播放，图上的毫秒数是累计模拟时间。</p>
 <h3>怎样动手挑战？</h3><p>每个实验底部都有一道选做挑战。点击“开始挑战”会载入起始条件，请按要求调整参数并运行到结尾。卡住时可以看提示。实验 06 需要两次访问，实验 07 需要在模拟终端操作。切换实验会结束当前挑战，已经通过的挑战会保留。</p>
 <h3>怎样完成一个实验？</h3><p>把流程看到最后一步（包括故障结尾），再答对 3 道随堂练习。顺序不限。学习记录自动保存在当前浏览器，可以导出 JSON 备份。移动 HTML 文件、使用隐私窗口或清理浏览器数据后，记录可能不可用。</p>
 <h3>怎样在线、离线接着学？</h3><p>首次联网打开网页版，等“学习记录”里显示“断网可用”后收藏网址。断网时用同一浏览器打开书签即可继续。如果也常双击单文件版，请在两端连接同一个同步文件，自动合并进度、错题和笔记。</p><button class="outline" data-do="sync">设置自动同步</button>
 <h3>手机和电脑怎么同步？</h3><p>在第一台设备打开“云同步”，创建加密空间。另一台设备扫码或输入配对码，核对后确认合并。断网时先保存在本机，联网并打开实验室后自动补传。两端都改过同一篇笔记时，在云同步里对照选用。配对码可读写和删除云端记录，请妥善保管。</p><button class="outline" data-do="cloud">打开云同步</button>
 <h3>排查、复习与记录</h3><p>左侧切换“基础”和“进阶”可查看全部课程。“排障训练”可以从线索判断原因并复现故障。“错题与自测”可以重练未掌握的题，独立自测不改变课程成绩。点击“实验步骤”右侧的“明细”搜索事件，或从“笔记与报告”导出 Markdown。笔记随进度一起备份。</p>
 <button id="motionSwitch" aria-pressed="${saved.reduced}" class="outline" data-do="motion">${saved.reduced ? '已减少动态效果' : '减少动态效果'}</button>
 <h3>安全与范围</h3><p>实验中的网络、文件、证书和命令均为模拟。网页版会下载离线页面。仅在主动配对后，云同步才会传递加密的学习记录。选择同步文件后，浏览器只读写你授权的学习记录文件。不会连接输入的域名或服务器，不执行系统命令，不更改网络设置。示例 IP 使用私网或文档地址。实际操作仅限自己的设备或明确获授权的环境。</p>
 <h3>拓展阅读</h3><p>可按名称查阅 MDN《浏览器的工作原理》、RFC 1034（DNS）、3022（NAT）、9293（TCP）、768（UDP）、9110（HTTP）、8446（TLS 1.3）、6349（吞吐量）、WireGuard 概念介绍及 OpenBSD ssh(1) 手册。进阶部分可查 RFC 2131、826、4861、5952、8305、8200、1191、1812 和 792。阅读本实验无需联网。</p></div>`,
  );
}
function terms() {
  modal(
    '网络术语表',
    '<div class="textwrap">' +
      ico('lens') +
      '<input type="search" placeholder="搜索术语，例如 DNS、端口、带宽" id="query" aria-label="搜索术语"></div><div id="matches"></div>',
  );
  matchTerms('');
  $('query').focus();
}
function matchTerms(q) {
  $('matches').innerHTML =
    definitions
      .filter((x) => x.join('').toLowerCase().includes(q.trim().toLowerCase()))
      .map(([k, v]) => '<article><h3>' + k + '</h3><p>' + v + '</p></article>')
      .join('') || '<p>没有找到匹配项，试试其他关键词。</p>';
}
function progress() {
  modal(
    '学习记录',
    `<div class="summary"><div><b>${labs.filter((_, i) => done(i)).length} / ${N}</b>完成实验</div><div><b>${saved.correct.flat().filter(Boolean).length} / ${Q}</b>答对题目</div><div><b>${saved.runs.filter(Boolean).length} / ${N}</b>已看完流程</div><div><b>${saved.tasks.filter(Boolean).length} / ${N}</b>通过挑战</div></div>
 <p class="extraScore">排障训练　${saved.drills.filter(Boolean).length} / ${drills.length}　　待复习　${questionIds(true).length} 题</p><button class="syncBar cloudBar" data-do="cloud">${ico('cloud',19)}<b>云同步</b><span id="cloudBar">${cloudSync.label()}</span>${ico('right',16)}</button><button class="syncBar" data-do="sync">${ico('arrows',18)}<b>自动同步</b><span id="syncBar">${progressSync.label()}</span>${ico('right',16)}</button><div class="records">${labs.map((l, i) => `<button data-lab="${i}">${ico(done(i) ? 'done' : l.icon, 18)}<b>${l.name}${saved.tasks[i] ? '<em title="已通过挑战">' + ico('target', 14) + '</em>' : ''}</b><span>${saved.runs[i] ? '已看完' : '未看完'} · ${countCorrect(i)}/3 题</span>${ico('right', 16)}</button>`).join('')}</div>
 <p>${canSave ? '记录保存在当前浏览器。清理浏览器数据前请先备份。' : '当前浏览器未允许持久保存，关闭页面前请导出记录。'}备份含进度、错题、笔记和偏好，不含终端输入。${pairing||cloudInfo?'请先断开文件同步和云同步，再导入或清空本页记录。':''}</p>
 <div class="recordButtons"><button class="outline" data-do="export">${ico('downfile', 16)}导出记录</button><button class="outline" data-do="import" ${pairing||cloudInfo?"disabled":""}>${ico('upfile', 16)}导入记录</button><button class="plain danger" data-do="clear" ${pairing||cloudInfo?"disabled":""}>清空记录</button><input type="file" hidden accept="application/json,.json" id="importFile"></div><div id="confirm" role="status"></div>`,
  );
}
let pending;
function modal(title, html) {
  pause();
  hideHint();
  $('dialogTitle').textContent = title;
  $('dialogBody').innerHTML = html;
  if (!$('modal').open) $('modal').showModal();
  $('dialogBody').scrollTop = 0;
}
function exportProgress() {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(saved, null, 2)], { type: 'application/json' }),
  );
  link.download = '网络实验室-学习记录.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 6000);
}
async function importProgress(file) {
  if (!file) return;
  try {
    if (file.size > 220000) throw Error();
    const data = JSON.parse(await file.text());
    pending = decodeSave(data);
    if (!pending) throw Error();
    $('confirm').innerHTML =
      '<p>备份含 ' +
      data.correct.flat().filter(Boolean).length +
      ' 道已答对的题。导入会替换当前进度和笔记。</p><button class="outline" data-do="replace">确认导入</button> <button class="plain" data-do="progress">取消</button>';
  } catch {
    if ($('confirm'))
      $('confirm').textContent = '无法识别这个文件。请使用本实验室导出的 JSON 备份，原进度已保留。';
  }
}
function hideHint() {
  $('annotation').hidden = true;
  $('annotation').innerHTML = '';
}
function updateExpand() {
  const focus = document.body.classList.contains('focused'),
    el = document.querySelector('.expand');
  el.innerHTML = ico(focus ? 'shrink' : 'expand', 17);
  el.title = focus ? '退出放大（Esc）' : '放大实验';
  el.setAttribute('aria-label', el.title);
}
function expand() {
  document.body.classList.toggle('focused');
  updateExpand();
  hideHint();
  layout();
}
function updateValues(k, v) {
  if (params[k] === v) return;
  currentPreset = '';
  params[k] = v;
  previous = lastResult[lab] || null;
  syncSettings();
  rebuild();
}
function preset(k) {
  const data = labs[lab].cases[k];
  currentPreset = data ? data[0] : '';
  params = { ...defaults(lab), ...(data ? data[1] : {}) };
  previous = lastResult[lab] || null;
  renderSettings();
  tab = 0;
  rebuild();
  document.querySelector('.bench').scrollIntoView({ block: 'nearest' });
  if (data) toast('已载入「' + data[0] + '」，点击开始实验');
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) {
    if (e.target.dataset.sample) {
      seek(2 + Number(e.target.dataset.sample));
      return;
    }
    if (
      e.target === $('modal') &&
      (e.clientX < $('modal').getBoundingClientRect().left ||
        e.clientX > $('modal').getBoundingClientRect().right ||
        e.clientY < $('modal').getBoundingClientRect().top ||
        e.clientY > $('modal').getBoundingClientRect().bottom)
    )
      $('modal').close();
    if (!e.target.closest('#annotation')) hideHint();
    return;
  }
  const d = b.dataset;
  if (d.group !== undefined) {
    group = +d.group;
    nav();
    return;
  }
  if (d.lab !== undefined) {
    $('modal').close();
    openLab(+d.lab);
    return;
  }
  if (d.tab !== undefined) {
    if (+d.tab !== 0) pause();
    tab = +d.tab;
    renderTabs();
    return;
  }
  if (d.jump) {
    seek(+d.jump, true);
    return;
  }
  if (d.bit !== undefined) {
    flipBit(+d.bit);
    return;
  }
  if (d.param) {
    updateValues(d.param, d.v);
    return;
  }
  if (d.case !== undefined) {
    preset(+d.case);
    return;
  }
  if (d.point) {
    point = d.point;
    showFrame();
    extras();
    return;
  }
  if (d.node) {
    pause();
    const obj = model.nodes.find((x) => x.id === d.node),
      anno = $('annotation');
    anno.innerHTML =
      '<button class="plain" aria-label="关闭说明" data-do="hide">' +
      ico('x', 16) +
      '</button><b>' +
      obj.name +
      ' · ' +
      esc(obj.sub) +
      '</b><p>' +
      obj.intro +
      '</p>';
    anno.hidden = false;
    return;
  }
  if (d.question !== undefined) {
    let q = +d.question,
      o = +d.option,
      was = done(lab);
    attempts[q] = o;
    if (labs[lab].quiz[q][2] === o) saved.correct[lab][q] = true;
    else saved.misses[lab][q] = true;
    save();
    nav();
    renderTabs();
    if (!was && done(lab)) toast('实验 ' + pad(lab + 1) + ' 已完成！');
    return;
  }
  if (d.cmd) {
    runCmd(d.cmd);
    return;
  }
  const actions = {
    details: () => {
      pause();
      if (document.body.classList.contains('focused')) expand();
      $('extras').scrollIntoView({ block: 'center' });
      if ($('cmd') && !session?.exited) $('cmd').focus({ preventScroll: true });
    },
    mission: beginTask,
    stopMission: () => {
      mission = null;
      drawTask();
    },
    hint: () => {
      if (mission) {
        mission.help = !mission.help;
        drawTask();
      }
    },
    play,
    back: () => seek(idx - 1, true),
    step: () => seek(idx + 1, true),
    reset: resetFlow,
    defaults: () => preset(-1),
    expand,
    terms,
    guide,
    progress,
    hide: hideHint,
    send: () => runCmd($('cmd').value),
    reconnect: () => {
      resetFlow();
      play();
    },
    menu: () => document.body.classList.toggle('menu-open'),
    close: () => $('modal').close(),
    sync: progressSync.open,
    cloud: () => cloudView.open(),
    export: exportProgress,
    import: () => $('importFile').click(),
    clear: () => {
      pending = blank();
      $('confirm').innerHTML =
        '<p>清空后会丢失进度、答题记录、错题及所有笔记。此操作无法撤销。</p><button class="outline danger" data-do="replace">确认清空</button> <button class="plain" data-do="progress">取消</button>';
    },
    replace: () => {
      if (pending && !pairing && !cloudInfo) {
        unreadable = false;
        saved = pending;
        pending = null;
        lastResult = {};
        persistLocal();
        save();
        $('modal').close();
        openLab(saved.last);
        toast('学习记录已更新');
      }
    },
    runTop: () => {
      window.scrollTo(0, 0);
      play();
    },
  };
  if (d.do && actions[d.do]) actions[d.do]();
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'timeline') seek(+el.value);
  if (el.id === 'query') matchTerms(el.value);
  if (el.id === 'byteCount' && el.validity.valid && el.value) {
    $('f-payload').value = el.value;
    updateValues('payload', String(Number(el.value)));
  }
  if (el.id.startsWith('f-')) updateValues(el.id.slice(2), el.value);
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'speed') {
    saved.speed = el.value;
    save();
  }
  if (el.id === 'byteCount') {
    const n = Number(el.value);
    if (!Number.isInteger(n) || n < 1 || n > 3800) {
      el.value = params.payload;
      toast('请输入 1 至 3800 的整数字节数');
      return;
    }
    $('f-payload').value = String(n);
    updateValues('payload', String(n));
  }
  if (el.id === 'importFile') {
    importProgress(el.files[0]);
    el.value = '';
  }
  if (el.id.startsWith('f-')) updateValues(el.id.slice(2), el.value);
});
document.addEventListener('keydown', (e) => {
  if ($('modal').open) {
    if (e.key === 'Escape') {
      e.preventDefault();
      $('modal').close();
    }
    return;
  }
  if (e.key === 'Escape') {
    if (!$('annotation').hidden) hideHint();
    else if (document.body.classList.contains('focused')) expand();
    else document.body.classList.remove('menu-open');
    return;
  }
  if (e.key === 'Enter' && e.target.id === 'byteCount') {
    e.target.blur();
    return;
  }
  if (e.key === 'Enter' && !e.isComposing && e.target.id === 'cmd') {
    runCmd(e.target.value);
    return;
  }
  if (e.key === 'Enter' && !e.isComposing && e.target.closest('#settings .textwrap')) {
    if (!errors) {
      e.target.blur();
      play();
    }
    return;
  }
  if (
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.target.matches('select, input, textarea') ||
    document.body.classList.contains('menu-open')
  )
    return;
  if (e.code === 'Space' && !e.target.matches('button')) {
    e.preventDefault();
    play();
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    seek(idx + (e.key === 'ArrowLeft' ? -1 : 1), true);
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
$('symbols').innerHTML = symbols();
document.querySelectorAll('[data-icon]').forEach((el) => {
  el.insertAdjacentHTML('afterbegin', ico(el.dataset.icon));
});
openLab(lab);
progressSync.start();
cloudSync.start();
new ResizeObserver(() => layout()).observe($('scene'));
if (!canSave)
  toast(
    unreadable
      ? '本地记录格式异常，已保留原数据。请导出临时记录或导入有效备份。'
      : '当前浏览器只保留临时进度，请通过学习记录导出备份。',
  );
