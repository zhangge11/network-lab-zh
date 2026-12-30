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
  return `<p>每包有效数据 100 B · 已收到 ${seen.filter((s) => s.received).length * 100} B</p>
    <div class="packetRow">${rows.join('')}</div>
    <p>${params.proto === 'TCP' ? '握手、确认与挥手不计入有效数据。' : 'UDP 本身不恢复丢失的数据报。'}点击有结果的包可以回看。</p>`;
}
function sequenceBoard() {
  const rows = model.steps.map((s, i) => {
    const back = s.route === '-y -x', localStep = s.route === 'c' || s.route === 'w';
    const direction = localStep ? (s.route === 'c' ? '客户端计时' : '服务端统计') :
      back ? '服务端到客户端' : s.drop ? '客户端发出，途中丢失' : '客户端到服务端';
    const detail = s.rto ? 'RTO ' + s.rto + ' ms · 等待确认' :
      s.segment ? segmentText(s.segment) : s.fail ? 'ICMP · 端口不可达' :
      localStep ? 'UDP · 结束发送' : 'UDP · 数据报 ' + (s.missing || s.received || 1) + ' · 100 B';
    const kind = s.rto ? 'timeout' : localStep ? 'summaryStep' : s.drop ? 'lost' : back ? 'reverse' : 'forward';
    return `<button class="laneRow ${kind}" data-sequence="${i + 1}"
      aria-label="第 ${i + 1} 步，${direction}，${esc(s.title)}，${esc(detail)}，累计 ${s.time} 毫秒">
      <span class="laneTime">${pad(i + 1)}<small>${s.time} ms</small></span>
      <span class="laneTrack">
        <span class="laneCaption">${s.drop ? '途中丢失' : s.retry ? '重传第 2 段' : s.rto ? '重传计时器到期' : esc(s.title)}</span>
        <b>${esc(detail)}</b><i aria-hidden="true">${s.drop ? '<em>×</em>' : ''}</i>
      </span></button>`;
  });
  const timer = model.steps.find((s) => s.rto);
  const timing = timer
    ? `RTO 从首次发出该段算起。途中经过 ${timer.rto - timer.cost} ms，再等 ${timer.cost} ms，共 ${timer.rto} ms。`
    : '';
  return `<p>从上往下读，点击任意行回看。左侧是累计用时，行距不代表时长。${timing}</p>
    <div id="laneScroll" role="group" aria-label="泳道时序图">
      <div class="laneHead"><span>步骤</span><b>客户端 · 51024</b><b>服务端 · ${esc(params.port)}</b></div>
      ${rows.join('')}
    </div>`;
}
let transportModel;
function renderTransport() {
  const lanes = transportView === 'sequence';
  if (transportModel !== model || !$('transportPanel')) {
    transportModel = model;
    $('extras').innerHTML = `<section id="transportPanel" class="panel receiving">
      <div class="viewerhead"><h3>${ico('arrows')}<span id="transportTitle"></span></h3>
        <div class="seg" role="group" aria-label="传输观察视图">
          <button data-view="packets" aria-controls="packetBoard">接收端数据</button>
          <button data-view="sequence" aria-controls="sequenceBoard">泳道时序图</button>
        </div></div>
      <div id="packetBoard"></div><div id="sequenceBoard">${sequenceBoard()}</div></section>`;
  }
  $('transportTitle').textContent = lanes ? params.proto + ' 收发时序' : '接收端的数据';
  $('transportPanel').querySelectorAll('[data-view]').forEach((b) =>
    b.setAttribute('aria-pressed', b.dataset.view === transportView));
  $('packetBoard').hidden = lanes;
  $('sequenceBoard').hidden = !lanes;
  if (!lanes) {
    const jump = $('packetBoard').contains(document.activeElement) && document.activeElement.dataset.jump;
    $('packetBoard').innerHTML = receiveBoard();
    if (jump) $('packetBoard').querySelector(`[data-jump="${jump}"]`)?.focus({ preventScroll: true });
    return;
  }
  const list = $('laneScroll');
  const top = list.firstElementChild.offsetHeight;
  list.querySelectorAll('[data-sequence]').forEach((row, i) => {
    row.disabled = !!errors;
    row.classList.toggle('future', i + 1 > idx);
    if (idx !== i + 1) return row.removeAttribute('aria-current');
    row.setAttribute('aria-current', 'step');
    if (row.offsetTop < list.scrollTop + top ||
        row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = row.offsetTop - top - (list.clientHeight - top - row.offsetHeight) / 2;
  });
  if (!idx) list.scrollTop = 0;
}
function lockedBaseline() {
  return labs[lab].comparison?.baseline?.();
}
function comparisonRun() {
  return lockedBaseline() || previous;
}
function setSpeedBaseline(lock) {
  if (!labs[lab].comparison?.baseline || (lock && (!complete || !atEnd()))) return;
  // Completed runs are replaced, never mutated. Keep the selected run across later replays.
  speedBaseline = lock ? lastResult[lab] : null;
  drawCompare();
  renderSpeedPanel();
  if (tab === 0) observe();
  const action = lock ? 'releaseBaseline' : 'lockBaseline';
  const next = document.querySelector('[data-do="' + action + '"]');
  (next.disabled ? $('play') : next).focus({ preventScroll: true });
}
function speedReport(m) {
  const { free, cap, bdp } = m.capacity;
  return '- 当前瓶颈　' + capacityLimit(m) + '，剩余带宽 ' + free.toFixed(2) +
    ' Mbps，窗口上限 ' + cap.toFixed(2) + ' Mbps，BDP ' + bdp.toFixed(3) + ' MB';
}
function capacityLimit(m = model) {
  const { free, cap } = m.capacity;
  return Math.abs(free - cap) < 1e-8 ? '两者相同' : free < cap ? '剩余带宽' : '窗口上限（BDP）';
}
function renderSpeedPanel() {
  const { free, cap, loaded, bdp } = model.capacity;
  const limit = capacityLimit();
  const locked = speedBaseline && speedBaseline === lastResult[lab] && complete;
  if (!$('capacityPanel'))
    $('extras').innerHTML = `<section id="capacityPanel" class="panel instrument">
      <div class="viewerhead"><h3>${ico('chart')}测速对比</h3><div class="capacityActions">
        <button class="outline" data-do="lockBaseline" aria-describedby="baselineInfo">锁定本轮为对比基线</button>
        <button class="plain" data-do="releaseBaseline">解除锁定</button>
      </div></div>
      <div id="baselineInfo" role="status"></div>
      <div id="limits"></div><p id="capacityNote"></p>
    </section>`;
  const lock = document.querySelector('[data-do="lockBaseline"]');
  lock.disabled = !complete || !atEnd() || !!locked;
  lock.textContent = locked ? '本轮已锁定' : speedBaseline ? '用本轮替换基线' : '锁定本轮为对比基线';
  document.querySelector('[data-do="releaseBaseline"]').hidden = !speedBaseline;
  const n = curr()?.sample;
  if (speedBaseline) {
    const ref = speedBaseline;
    const delta = n ? model.samples[n - 1] - ref.samples[n - 1] : 0;
    const info = n ? '第 ' + n + ' 秒比基线 ' + (delta > 0 ? '+' : '') + delta.toFixed(2) + ' Mbps' :
      '开始采样后可按秒比较';
    $('baselineInfo').textContent = '已锁定基线 · 平均 ' + ref.total.toFixed(2) + ' Mbps　' +
      parametersText(4, ref.params).replaceAll('\n', '，') + '。' + info + '。';
  } else {
    $('baselineInfo').textContent = '完成一轮后可锁定曲线，跨多轮对比。锁定仅在当前页面有效。';
  }
  const bar = (name, value) => {
    const constrained = limit === '两者相同' || limit === name;
    return `<div class="limitRow ${constrained ? 'constrained' : ''}">
      <span>${name}</span><div aria-hidden="true"><i style="width:${(100 * value / Math.max(free, cap)).toFixed(2)}%"></i></div>
      <b>${value.toFixed(2)} Mbps</b></div>`;
  };
  $('limits').innerHTML = `<div class="limitSummary"><b>${idx < 2 ? '预计' : '当前'}瓶颈 · ${limit}</b>
    <span>扣除 ${esc(params.drop)}% 丢包后，预计峰值 ${model.peak.toFixed(2)} Mbps</span></div>
    ${bar('剩余带宽', free)}${bar('窗口上限（BDP）', cap)}`;
  let hint = '当前窗口刚好够用。';
  if (limit !== '两者相同') {
    if (free < cap)
      hint = +params.busy ? '窗口还有余量，试着减少其他流量。' : '窗口还有余量，增加带宽或延迟再比较。';
    else
      hint = +params.delay > 10 ? '窗口不足，试着减小 RTT。' : '减少其他流量可以缩短排队时间。';
  }
  $('capacityNote').textContent = '取两条上限中较小的值。受载 RTT 为 ' + loaded + ' ms，' +
    '1 MB 窗口的速率上限为 8000 ÷ ' + loaded + ' ≈ ' + cap.toFixed(2) + ' Mbps。' +
    '要用满剩余带宽，需要约 ' + bdp.toFixed(3) + ' MB 在途数据（带宽时延积 BDP）。' + hint;
}
function drawCompare() {
  const n = curr()?.sample || 0,
    vals = model.samples,
    old = comparisonRun()?.samples,
    label = speedBaseline ? '锁定基线' : '上一轮';
  const both = old && (!!speedBaseline || old.some((v, i) => Math.abs(v - vals[i]) > 0.001));
  const plot = $('plot');
  plot.innerHTML =
    `<div><span>实时下载</span><strong>${n ? vals[n - 1].toFixed(2) : '0.00'} <small>Mbps</small></strong><span>采样 ${n} / ${vals.length} 秒${both ? '<span class="plotReference">' + label + '</span>' : ''}</span></div><svg aria-label="八秒速度变化图"></svg>`;
  // Measure after laying out the speed label. The scene's ResizeObserver redraws on resize.
  const svg = plot.querySelector('svg');
  const { width, height } = svg.getBoundingClientRect();
  if (!width || !height) return;
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const step = width / vals.length,
    bottom = height - 7,
    max = Math.max(...vals, ...(both ? old : [])) * 1.1 || 1;
  const xy = (v, i) => [(i + 0.5) * step, bottom - (v * (bottom - 6)) / max];
  const points = vals.slice(0, n).map(xy);
  const line = (pts) => pts.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join(' ');
  const grid = [6, (6 + bottom) / 2, bottom].map((y) => `M0 ${y}h${width}`).join(' ');
  svg.innerHTML =
    `<defs><linearGradient id="curve" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#4588ff" stop-opacity=".29"/><stop offset="1" stop-color="#4588ff" stop-opacity=".02"/></linearGradient></defs>
 <path d="${grid}" stroke="#d9e2f1" stroke-dasharray="5 3"/>${both ? `<path d="${line(old.map(xy))}" fill="none" stroke="#879aba" stroke-width="2" stroke-dasharray="4 4"/>` : ''}
 ${n > 1 ? `<path d="${line(points)} L${points.at(-1)[0]} ${bottom} H${points[0][0]} Z" fill="url(#curve)"/><path d="${line(points)}" stroke="#3476f5" stroke-width="2.5" fill="none"/>` : ''}
 ${points.map(([x, y], i) => `<g><circle cx="${x}" cy="${y}" r="4" fill="#3575f4" stroke="white" stroke-width="1.4"/><rect data-sample="${i + 1}" x="${i * step}" y="0" width="${step}" height="${height}" fill="transparent"><title>第 ${i + 1} 秒 · ${vals[i].toFixed(2)} Mbps${both ? ' / ' + label + ' ' + old[i].toFixed(2) + ' Mbps' : ''}</title></rect></g>`).join('')}`;
}

let mission = null;
function visitChecklist() {
  const commands = labs[lab].task.commands;
  if (!commands || !mission) return '';
  return `<ol class="visitSteps" aria-label="巡检进度">${commands.map(([cmd], i) => {
    const done = mission.flags.has(i);
    return `<li class="${done ? 'checked' : ''}"${i === mission.flags.size ? ' aria-current="step"' : ''}>
      <span aria-label="${done ? '已完成' : '第 ' + (i + 1) + ' 步'}">${done ? ico('check', 14) : i + 1}</span>
      <code>${cmd}</code></li>`;
  }).join('')}</ol>`;
}
function drawTask() {
  const task = labs[lab].task,
    ok = saved.tasks[lab];
  $('challenge').innerHTML =
    `<div class="taskGlyph ${ok ? 'passed' : ''}">${ico(ok ? 'done' : 'target', 23)}</div><div><h3>${ok ? '挑战已完成' : '动手挑战'} · ${task.name}</h3><p>${task.goal}</p></div><button class="outline" data-do="mission">${mission ? '重新开始' : ok ? '再试一次' : '开始挑战'} ${ico('next', 16)}</button>`;
  $('mission').hidden = !mission;
  if (!mission) return;
  const label = mission.ok ? '挑战成功' : mission.tried ? '继续尝试' : '挑战中';
  const hint = mission.ok ? '' : task.progress?.(mission.flags) || '';
  $('mission').classList.toggle('passed', mission.ok);
  $('mission').innerHTML =
    `<div><b>${ico(mission.ok ? 'done' : 'target', 18)} ${label} · ${task.name}</b><p>${mission.ok ? task.why : task.goal + ' ' + hint}</p>${visitChecklist()}${mission.help && !mission.ok ? '<p class="advice">' + task.hint + '</p>' : ''}</div><div>${mission.ok ? '' : '<button class="plain" data-do="hint">' + ico('bulb', 16) + (mission.help ? '收起提示' : '看提示') + '</button>'}<button class="plain" data-do="stopMission">${mission.ok ? '完成' : '退出挑战'}</button></div>`;
}
function beginTask() {
  const task = labs[lab].task;
  stopRepro();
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
  toast('挑战成功 · ' + labs[lab].task.name);
}
function checkTask() {
  if (!mission || mission.ok) return;
  if (labs[lab].task.commands) {
    mission.flags.clear();
    mission.tried = !!curr().fail;
    drawTask();
    return;
  }
  if (labs[lab].task.test(params) && !curr().fail) {
    passTask();
    return;
  }
  mission.tried = true;
  drawTask();
}
function commandTask(cmd, path) {
  const commands = labs[lab].task.commands;
  if (!mission || mission.ok || !commands) return;
  const f = mission.flags,
    i = f.size,
    [expected, target] = commands[i];
  if (cmd === expected.split(' ')[0] && (!target || target === path)) f.add(i);
  if (f.size === commands.length) passTask();
  else {
    if (cmd === 'exit') {
      mission.tried = true;
      toast('巡检未完成。点击重新连接再试一次。');
    }
    drawTask();
  }
}
