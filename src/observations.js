// Visual readouts track the selected step, including backward scrubbing.
let ipv6Text = '2001:0db8:0000:0000:0000:0000:0042:0080';
function inView() {
  const steps = model.steps.slice(0, idx);
  if (idx) steps[idx - 1] = curr();
  return steps;
}
function insightPanel(title, body, tip, tag = '') {
  return `<section class="panel instrument"><div class="viewerhead"><h3>${ico(labs[lab].icon)}${title}</h3><span>${tag}</span></div>${body}<p>${tip}</p></section>`;
}
function renderDual() {
  // Keep <details>, its selection and any active IME composition intact across step changes.
  if ($('raceTimeline')) {
    $('raceTimeline').innerHTML = raceTimeline();
    return;
  }
  $('extras').innerHTML = dualReadout();
}
// Untagged Ethernet II. MTU counts the IP packet, excluding padding, header and FCS.
function ethernetFrame(ipBytes) {
  const padding = Math.max(0, 46 - ipBytes);
  return { padding, total: 14 + ipBytes + padding + 4 };
}
function fragmentTable() {
  const headings = ['分片', 'IP 总长度', '8 B 偏移', 'MF', 'IP 载荷字节区间', 'L2 帧长'];
  const rows = model.parts.map((part, index) => {
    const step = model.steps.findIndex((s) => s.piece === index + 1) + 1;
    const cells = [
      `<button aria-label="回看第 ${index + 1} 片的转发步骤">${ico('play', 12)} 第 ${index + 1} 片</button>`,
      part.total + ' B', part.unit, part.mf, part.start + ' – ' + (part.start + part.size - 1),
      ethernetFrame(part.total).total + ' B',
    ];
    return `<tr data-fragment="${step}">${cells.map((cell, i) =>
      `<td data-label="${headings[i]}">${cell}</td>`).join('')}</tr>`;
  });
  return `<p>点击任意一行回看该片转发。偏移量乘以 8 即为本片在原 IP 载荷中的起点。</p>
    <div class="tableBox"><table aria-label="分片与出口帧长度"><thead><tr>
      ${headings.map((h) => '<th scope="col">' + h + '</th>').join('')}
    </tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}
function renderEncapsulation() {
  const history = inView(), current = curr();
  const layer = history.filter((s) => s.layer).at(-1)?.layer || 0;
  const sent = history.filter((s) => s.piece).length;
  const split = history.some((s) => s.split);
  const piece = current?.piece, part = piece && model.parts[piece - 1];
  const udp = layer >= 2 && (!part || piece === 1);
  const data = part ? part.size - (udp ? 8 : 0) : +params.payload;
  const ipBytes = part ? part.total : model.whole;
  const frame = ethernetFrame(ipBytes);
  if (!$('encapsulation')) {
    $('extras').innerHTML = insightPanel('封装与分片',
      `<div id="encapsulation"></div><div id="fragments"></div>`,
      '图块宽度仅作示意。每个 IP 分片各用一帧，只有第一片携带原 UDP 头。以太网 MTU 不包含帧头、填充和帧尾。此处不计 VLAN 标签、前导码和帧间隙。',
      '<span id="forwardCount"></span>');
  }
  $('forwardCount').textContent = sent + ' 个包已从出口转发';
  const note = current?.fail ? '出口无法转发原包，未发出数据帧。' :
    split && !part ? (sent ? '出口共发送 ' + sent + ' 帧，接收端重组后向上交付。' : '选择下表的一片，查看它的出口帧长。') :
    layer < 3 ? '封装到 IP 层后可计算以太网帧长度。' :
      `${part ? (split ? '第 ' + piece + ' 片' : '出口') : '入口'} · 帧头 14 B + IP 包 ${ipBytes} B${frame.padding ? ' + 填充 ' + frame.padding + ' B' : ''} + 帧尾 FCS 4 B = ${frame.total} B`;
  $('encapsulation').innerHTML = `<div class="wrapbar">
    ${layer >= 3 ? '<span>IPv' + params.family + ' · ' + model.ipBytes + ' B</span>' : ''}
    ${udp ? '<span>UDP · 8 B</span>' : ''}<b>数据 · ${data} B</b></div>
    <div class="ethernet"><b>L2 以太网帧</b><span>${note}</span></div>`;
  // Updating just the markers keeps the table's horizontal scroll and keyboard focus.
  const fragments = $('fragments');
  if (!split) {
    fragments.replaceChildren();
    return;
  }
  if (!fragments.firstElementChild) fragments.innerHTML = fragmentTable();
  for (const row of fragments.querySelectorAll('[data-fragment]')) {
    const selected = +row.dataset.fragment === idx;
    row.classList.toggle('selected', selected);
    if (selected) row.querySelector('button').setAttribute('aria-current', 'step');
    else row.querySelector('button').removeAttribute('aria-current');
  }
}
function raceTimeline() {
  const list = inView(),
    s = curr();
  const bars = model.races
    .map((r) => {
      const started = list.some((v) => v.tryIP === r.ip),
        won = s?.winner === r.ip;
      const state = model.raceState(r, list);
      const start = started ? r.start : 0,
        stop = started ? Math.min(500, Math.max(start, (s?.time || 0) - 14)) : 0;
      return `<div class="race"><b>IPv${r.ip}</b><div><i class="${won ? 'win' : ''}" style="margin-left:${start / 5}%;width:${started ? Math.max(0.8, (stop - start) / 5) : 0}%"></i></div><span>${state}${started ? ' · ' + start + ' ms 启动' : ''}</span></div>`;
    })
    .join('');
  return bars + '<div class="ticks"><span>0</span><span>250 ms</span><span>500 ms</span></div>';
}
function accessReadout() {
  const list = inView(),
    s = curr(),
    has = (k) => list.some((v) => v[k]);
  const arp = has('mapped'),
    ready = has('assigned'),
    dhcp = params.assign === 'auto';
  const flow = dhcp
    ? [
        ['Discover', '寻找'],
        ['Offer', '提议'],
        ['Request', '选择'],
        ['ACK', '确认'],
      ]
    : [['static', '静态配置']];
  const data = flow
    .map(([k, title]) => [k, title, list.some((v) => v.dhcp === k) || ready])
    .concat([['ARP', '解析下一跳', arp]]);
  const done = data.filter(([, _, v]) => v).length;
  return insightPanel(
    '本机配置',
    milestones(data, s?.fail ? done : -1),
    arp
      ? 'ARP 表已记录网关 192.168.1.1 对应的 MAC 为 02:00:00:00:01:01。'
      : ready
        ? '本机已取得 192.168.1.10/24，接下来要在本地链路上找到网关。'
        : '先获得地址配置，再观察链路上的地址解析。',
    ready ? (dhcp ? '租约 3600 秒' : '预留地址') : '尚未配置',
  );
}
function dualReadout() {
  return insightPanel(
    '连接时间线',
    `<div class="races" id="raceTimeline">${raceTimeline()}</div><details id="sixBox"><summary>练习 IPv6 地址缩写</summary><label class="textwrap"><input id="sixInput" type="text" autocomplete="off" maxlength="48" aria-label="十六进制 IPv6 地址" value="${esc(ipv6Text)}"></label><div id="sixResult">${sixResult()}</div></details>`,
    '从 DNS 返回时开始计时，只画前 500 ms。展开下方练习可检查十六进制写法。',
    '优先尝试可用的 IPv6',
  );
}
function routeReadout() {
  const list = inView(),
    s = curr(),
    has = (k) => list.some((v) => v[k]);
  const chosen = has('chosen'),
    hit = list.filter((x) => x.hop).at(-1);
  const rows = model.rows.map((r) => [
    r.ip + '/' + r.pre,
    r.via,
    r.cost,
    !r.up
      ? '已关闭'
      : idx === 0
        ? '未查表'
        : !r.match
          ? '不匹配'
          : chosen && model.best === r
            ? '选中'
            : '匹配',
  ]);
  let hops = '';
  if (chosen)
    hops = milestones(
      Array.from({ length: model.best.hops }, (_, k) => [
        'R' + (k + 1),
        hit?.hop >= k + 1 ? 'TTL ' + (+params.ttl - k - 1) : '等待',
        hit?.hop >= k + 1 && +params.ttl > k + 1,
      ]),
      s?.fail ? hit.hop - 1 : -1,
    );
  return insightPanel(
    'R1 转发表',
    miniTable(
      ['目标网段', '下一跳', '开销', '匹配状态'],
      rows,
      chosen ? model.rows.indexOf(model.best) : -1,
    ) + hops,
    '依次看表项是否启用、目标是否属于该网段、匹配的前缀是否最长。',
    '目标 ' + params.dest,
  );
}
function serviceReadout() {
  const list = inView(),
    s = curr(),
    has = (k) => list.some((v) => v[k]);
  const vals = [
    ['策略', '允许来源', has('policy')],
    ['主机', '匹配监听', has('listener')],
    ['TLS', '验证通过', has('sealed')],
    ['应用', '200 OK', s?.page],
  ];
  return insightPanel(
    '访问检查',
    milestones(vals, s?.fail ? (s?.policy === false ? 0 : 1) : -1),
    '模拟控制台显示的监听端点为 ' +
      model.listen +
      '。本次请求要到达 192.0.2.20:' +
      params.connect +
      '。',
    '仅指定的授权客户端',
  );
}
function sixResult() {
  const r = parseSix(ipv6Text);
  if (!r)
    return '<p class="redtext">无法展开。请输入 8 组十六进制数，或用一次双冒号省略全零组。不要附带前缀、区域标识或端口。</p>';
  return `<div class="sixSeries">${r.parts.map((v, i) => '<span class="' + (r.best >= 0 && i >= r.best && i < r.best + r.len ? 'compress' : '') + '">' + v.padStart(4, '0') + '</span>').join('')}</div><p>规范缩写　<code>${r.short}</code></p>`;
}
function milestones(rows, fail = -1) {
  return (
    '<div class="milestones">' +
    rows
      .map(
        ([k, v, ok], i) =>
          `<div class="${i === fail ? 'stopped' : ok ? 'lit' : ''}"><b>${ok ? ico('check', 14) : i === fail ? ico('x', 14) : ''}${esc(k)}</b><span>${esc(v)}</span></div>`,
      )
      .join('') +
    '</div>'
  );
}
function miniTable(head, rows, hit = -1) {
  return `<div class="tableBox"><table><thead><tr>${head.map((s) => '<th>' + esc(s) + '</th>').join('')}</tr></thead><tbody>${rows.map((r, j) => '<tr class="' + (j === hit ? 'selected' : '') + '">' + r.map((s) => '<td>' + esc(s) + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`;
}
document.addEventListener('input', (e) => {
  if (e.target.id === 'sixInput') {
    ipv6Text = e.target.value;
    $('sixResult').innerHTML = sixResult();
  }
});
document.addEventListener('focusin', (e) => {
  if (e.target.id === 'sixInput') pause();
});
