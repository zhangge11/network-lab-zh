function bitEditor() {
  const bits = (x) => num(x).toString(2).padStart(32, '0'),
    home = bits(local),
    dest = bits(model.dest),
    prefix = +params.prefix;
  const tiles = (i, other) => {
    let html = '';
    for (let j = i * 8; j < i * 8 + 8; j++) {
      const cls = j >= prefix ? 'devicebit' : dest[j] === home[j] ? 'netbit' : 'diffbit';
      const tip =
        '第 ' +
        (j + 1) +
        ' 位，' +
        (j < prefix ? '网络位' : '主机位') +
        '，当前 ' +
        dest[j] +
        '，点击翻转';
      html += other
        ? `<button class="${cls}" data-bit="${j}" title="${tip}" aria-label="${tip}">${dest[j]}</button>`
        : `<span class="${cls}">${home[j]}</span>`;
    }
    return html;
  };
  const block = (i) =>
    `<div class="octet"><div class="bitline"><b>本机 ${local.split('.')[i]}</b><span>${i * 8 + 1} – ${i * 8 + 8} 位</span></div><div class="bitrow">${tiles(i, false)}</div><div class="bitrow">${tiles(i, true)}</div><div class="bitline"><b>目标 ${model.dest.split('.')[i]}</b></div></div>`;
  return `<section class="panel bitpanel"><div class="viewerhead"><h3>${ico('route')}子网拆解</h3><span class="bitResult ${model.same ? 'same' : ''}">${model.same ? '网络位相同 · 直接投递' : '网络位不同 · 需要路由'}</span></div>
 <p>将本机和目标的 32 位地址上下对齐。点击下排任意一位即可在 0 和 1 之间切换。</p>
 <div class="octets">${[0, 1, 2, 3].map(block).join('')}</div>
 <div class="bitLegend"><span class="netbit">网络位</span><span class="diffbit">不相同的网络位</span><span class="devicebit">主机位</span><b>前 ${prefix} 位决定网络地址</b></div></section>`;
}
function flipBit(index) {
  const ip = dotted((num(model.dest) ^ (1 << (31 - index))) >>> 0);
  const msg = ipError({ ...params, ip });
  if (msg) {
    toast(msg);
    return;
  }
  $('f-ip').value = ip;
  updateValues('ip', ip);
  document.querySelector('[data-bit="' + index + '"]')?.focus({ preventScroll: true });
}
function receiveBoard() {
  const seen = model.steps.slice(0, idx),
    count = +params.segments;
  const rows = Array.from({ length: count }, (_, k) => {
    const i = k + 1,
      at = seen.findIndex((s) => s.received === i),
      loss = seen.find((s) => s.missing === i),
      dup = at >= 0 && seen[at].retry;
    const state = dup ? '已补回' : at >= 0 ? '已收到' : loss ? '已丢失' : '等待中';
    const pos = at >= 0 ? at : loss ? seen.indexOf(loss) : -1;
    const content = '<span>第 ' + i + ' 包</span><b>' + state + '</b>';
    return pos >= 0
      ? `<button data-jump="${pos + 1}" class="${at >= 0 ? 'received' : 'missing'}" title="回看这一步">${content}</button>`
      : `<div>${content}</div>`;
  });
  return `<section class="panel receiving"><div class="viewerhead"><h3>${ico('arrows')}接收端的数据</h3><span>每包有效数据 100 B · 已收到 ${seen.filter((s) => s.received).length * 100} B</span></div><div class="packetRow">${rows.join('')}</div><p>${params.proto === 'TCP' ? '握手、确认与挥手不计入有效数据。点击有结果的包可以回看。' : 'UDP 本身不恢复丢失的数据报。点击有结果的包可以回看。'}</p></section>`;
}
function drawCompare() {
  const n = curr()?.sample || 0,
    vals = model.samples,
    old = previous?.samples;
  const both = old && old.some((v, i) => Math.abs(v - vals[i]) > 0.001);
  const max = Math.max(...vals, ...(both ? old : [])) * 1.1;
  const xy = (v, i) => [12 + i * 75, 75 - (v * 63) / max];
  const points = vals.slice(0, n).map(xy);
  const line = (pts) => pts.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join(' ');
  const last = points.at(-1);
  $('plot').innerHTML =
    `<div><span>实时下载</span><strong>${n ? vals[n - 1].toFixed(2) : '0.00'} <small>Mbps</small></strong><span>采样 ${n} / 8 秒${both ? ' · 虚线上一轮' : ''}</span></div><svg viewBox="0 0 550 90" preserveAspectRatio="none" aria-label="八秒速度变化图"><defs><linearGradient id="curve" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#4588ff" stop-opacity=".29"/><stop offset="1" stop-color="#4588ff" stop-opacity=".02"/></linearGradient></defs>
 <path d="M0 20h550M0 48h550M0 75h550" stroke="#d9e2f1" stroke-dasharray="5 3"/>${both ? `<path d="${line(old.map(xy))}" fill="none" stroke="#879aba" stroke-width="2" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>` : ''}
 ${n > 1 ? `<path d="${line(points)} L${last[0]} 75 H12 Z" fill="url(#curve)"/><path d="${line(points)}" stroke="#3476f5" stroke-width="2.5" fill="none" vector-effect="non-scaling-stroke"/>` : ''}
 ${points.map(([x, y], i) => `<g><circle cx="${x}" cy="${y}" r="4" fill="#3575f4" stroke="white" stroke-width="1.4"/><rect data-sample="${i + 1}" x="${x - 26}" y="0" width="52" height="90" fill="transparent"><title>第 ${i + 1} 秒 · ${vals[i].toFixed(2)} Mbps${both ? ' / 上轮 ' + old[i].toFixed(2) + ' Mbps' : ''}</title></rect></g>`).join('')}</svg>`;
}

const tasks = [
  {
    name: '加快第二次访问',
    goal: '保持 HTTPS，访问 www.example.com，让网页在 200 ms 内渲染完成。',
    start: {},
    test: (p) =>
      p.scheme === 'HTTPS' &&
      asciiDomain(p.domain) === 'www.example.com' &&
      curr().page &&
      curr().time <= 200,
    hint: '连接依然要加密。试着省掉向 DNS 服务器问路的时间。',
    why: '缓存命中让你省下了 60 ms，HTTPS 的身份验证和加密仍然保留。',
  },
  {
    name: '没有网关，还能到达吗？',
    goal: '保持网关未配置，让电脑直接访问同一链路上的 192.168.2.20。只需改变子网前缀。',
    start: { ip: '192.168.2.20', gateway: 'off' },
    test: (p) => p.gateway === 'off' && p.ip.trim() === '192.168.2.20' && model.same,
    hint: '比较上下两排二进制。试着缩短前缀，让不同的位落在主机部分。',
    why: '两个地址的网络位相同了。本例假定两台设备在同一链路上，并使用相同掩码。',
  },
  {
    name: '找回第 2 包',
    goal: '发送 4 包并保持第 2 包丢失，让接收端最终收到完整的 400 B。',
    start: { proto: 'UDP', loss: 'yes', segments: '4' },
    test: (p) =>
      p.segments === '4' &&
      p.loss === 'yes' &&
      model.steps.some((s) => s.retry) &&
      model.steps.filter((s) => s.received).length === 4,
    hint: '不可以关闭丢包。想一想，哪种协议会等待确认并自动重传？',
    why: '第 2 段以相同序号再次发送，接收方拿到了全部字节。',
  },
  {
    name: '保护一次表单提交',
    goal: '用 POST 发送表单，保证证书验证通过，而且传输途中无法直接读到 color=blue。',
    start: { scheme: 'HTTP', cert: 'expired' },
    test: (p) =>
      p.method === 'POST' &&
      p.scheme === 'HTTPS' &&
      p.cert === 'ok' &&
      model.steps.some((s) => s.wire && s.sealed),
    hint: '仅把参数放在消息体里还不够。模拟切换到已续期的有效证书后再试。',
    why: 'HTTPS 保护了传输过程。切换到浏览器或服务器视角，仍能看到应用处理的明文。',
  },
  {
    name: '不用升级带宽也能提速',
    goal: '固定 100 Mbps 带宽，基础 RTT 为 40 ms。让平均下载达到 80 Mbps，受载 RTT 不超过 50 ms。',
    start: { busy: '80', drop: '5' },
    test: (p) =>
      +p.rate === 100 && +p.delay === 40 && model.total >= 80 && +p.delay + model.queue <= 50,
    hint: '让其他流量少占用一些出口容量，同时尽量减少丢包。',
    why: '减少争用既腾出了容量，也缩短了排队时间。这里的阈值仅用于本教学模型。',
  },
  {
    name: '只让私网流量进隧道',
    goal: '用同一种 VPN 分流方式，分别完成一次获授权的私网访问和一次本地出口的公网访问。',
    start: { mode: 'direct' },
    test: (p) => {
      if (p.mode === 'split' && !curr().fail) mission.flags.add(p.target);
      return mission.flags.has('private') && mission.flags.has('public');
    },
    hint: '先用分流连接私网，再只切换访问目标，比较两条路线。',
    why: '匹配虚拟私网的流量进入隧道，其余公网流量仍走本地网络。',
  },
  {
    name: '完成第一次远程巡检',
    goal: '登录成功后，在练习终端中依次确认用户名、进入 notes 目录、读出 network.txt，最后退出。',
    start: {},
    test: () => false,
    hint: '先核对用户，再切换目录。可以按顺序输入 whoami、cd notes、cat network.txt 和 exit。',
    why: '你核对了执行身份，找到了服务器记录，并主动关闭了远程会话。',
  },
];
let mission = null;
function drawTask() {
  const task = tasks[lab],
    ok = saved.tasks[lab];
  $('challenge').innerHTML =
    `<div class="taskGlyph ${ok ? 'passed' : ''}">${ico(ok ? 'done' : 'target', 23)}</div><div><h3>${ok ? '挑战已完成' : '动手挑战'} · ${task.name}</h3><p>${task.goal}</p></div><button class="outline" data-do="mission">${mission ? '重新开始' : ok ? '再试一次' : '开始挑战'} ${ico('next', 16)}</button>`;
  $('mission').hidden = !mission;
  if (!mission) return;
  const label = mission.ok ? '挑战成功' : mission.tried ? '继续尝试' : '挑战中';
  let hint = '';
  if (!mission.ok && lab === 5) hint = '已完成 ' + mission.flags.size + '/2 条路线。';
  if (!mission.ok && lab === 6) hint = '终端练习已完成 ' + mission.flags.size + '/4 步。';
  $('mission').classList.toggle('passed', mission.ok);
  $('mission').innerHTML =
    `<div><b>${ico(mission.ok ? 'done' : 'target', 18)} ${label} · ${task.name}</b><p>${mission.ok ? task.why : task.goal + ' ' + hint}</p>${mission.help && !mission.ok ? '<p class="advice">' + task.hint + '</p>' : ''}</div><div>${mission.ok ? '' : '<button class="plain" data-do="hint">' + ico('bulb', 16) + (mission.help ? '收起提示' : '看提示') + '</button>'}<button class="plain" data-do="stopMission">${mission.ok ? '完成' : '退出挑战'}</button></div>`;
}
function beginTask() {
  const task = tasks[lab];
  mission = { flags: new Set(), help: false, tried: false, ok: false };
  currentPreset = '';
  tab = 0;
  previous = lastResult[lab] || null;
  params = { ...defaults(lab), ...task.start };
  renderSettings();
  rebuild();
  drawTask();
  $('mission').scrollIntoView({ block: 'start' });
  $('play').focus({ preventScroll: true });
}
function passTask() {
  mission.ok = true;
  saved.tasks[lab] = true;
  save();
  drawTask();
  toast('挑战成功 · ' + tasks[lab].name);
}
function checkTask() {
  if (!mission || mission.ok) return;
  if (lab === 6) {
    mission.flags.clear();
    mission.tried = !!curr().fail;
    drawTask();
    return;
  }
  if (tasks[lab].test(params) && !curr().fail) {
    passTask();
    return;
  }
  mission.tried = true;
  drawTask();
}
function commandTask(cmd, path) {
  if (!mission || mission.ok || lab !== 6) return;
  const f = mission.flags,
    i = f.size;
  if (
    (i === 0 && cmd === 'whoami') ||
    (i === 1 && cmd === 'cd' && path === '/home/student/notes') ||
    (i === 2 && cmd === 'cat' && path === '/home/student/notes/network.txt') ||
    (i === 3 && cmd === 'exit')
  )
    f.add(i);
  if (f.size === 4) passTask();
  else {
    if (cmd === 'exit') {
      mission.tried = true;
      toast('巡检未完成。点击重新连接再试一次。');
    }
    drawTask();
  }
}
