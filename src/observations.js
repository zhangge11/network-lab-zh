// Visual readouts track the selected step, including backward scrubbing.
let ipv6Text = '2001:0db8:0000:0000:0000:0000:0042:0080';
const inView = () => model.steps.slice(0, idx);
function newValues(vals) {
  const seen = inView(),
    s = curr(),
    has = (k) => seen.some((step) => step[k]);
  if (lab === 7) {
    if (has('assigned')) {
      vals[0][1] = local;
      vals[1][1] = params.assign === 'auto' ? '3600 s' : '静态';
    }
    if (has('mapped')) vals[2][1] = '已解析';
  }
  if (lab === 8) {
    vals[1][1] = seen.filter((v) => v.tryIP).length + ' 次';
    vals[2][1] = s?.winner ? 'IPv' + s.winner : s?.fail ? '不可达' : '待定';
  }
  if (lab === 9) vals[2][1] = seen.filter((v) => v.piece).length + ' 个';
  if (lab === 10) {
    const chosen = has('chosen'),
      last = seen.filter((v) => v.remaining !== undefined).at(-1);
    vals[0][1] = chosen ? model.best.via : s?.fail ? '无路由' : '待查表';
    if (chosen) vals[1][1] = model.best.hops + ' 台';
    if (last) vals[2][1] = String(last.remaining);
  }
  if (lab === 11) {
    vals[0][1] = has('policy') ? '通过' : s?.fail ? '丢弃' : '待检查';
    vals[1][1] = has('listener') ? '匹配' : s?.listener === false ? '未匹配' : '待检查';
    if (s?.page) vals[2][1] = '200 OK';
  }
  return vals;
}
function insightPanel(title, body, tip, tag = '') {
  return `<section class="panel instrument"><div class="viewerhead"><h3>${ico(labs[lab].icon)}${title}</h3><span>${tag}</span></div>${body}<p>${tip}</p></section>`;
}
function readout() {
  const list = inView(),
    s = curr(),
    has = (k) => list.some((v) => v[k]);
  if (lab === 7) {
    const arp = has('mapped'),
      ready = has('assigned'),
      dhcp = params.assign === 'auto';
    $('node-c').querySelector('.deviceSub').textContent = ready ? local : dhcp ? '等待分配' : local;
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
  if (lab === 8) {
    const bars = model.races
      .map((r) => {
        const started = list.some((v) => v.tryIP === r.ip),
          won = s?.winner === r.ip,
          ended = s?.fail || s?.winner;
        const state = !r.available
          ? '无候选'
          : !started
            ? ended
              ? '未启动'
              : '等待'
            : won
              ? '已连接'
              : ended
                ? s?.fail
                  ? '已超时'
                  : '已取消'
                : '尝试中';
        const start = started ? r.start : 0,
          stop = started ? Math.min(500, Math.max(start, (s?.time || 0) - 14)) : 0;
        return `<div class="race"><b>IPv${r.ip}</b><div><i class="${won ? 'win' : ''}" style="margin-left:${start / 5}%;width:${started ? Math.max(0.8, (stop - start) / 5) : 0}%"></i></div><span>${state}${started ? ' · ' + start + ' ms 启动' : ''}</span></div>`;
      })
      .join('');
    return insightPanel(
      '连接时间线',
      `<div class="races">${bars}<div class="ticks"><span>0</span><span>250 ms</span><span>500 ms</span></div></div><details id="sixBox" ${$('sixBox')?.open ? 'open' : ''}><summary>练习 IPv6 地址缩写</summary><label class="textwrap"><input id="sixInput" type="text" autocomplete="off" maxlength="48" aria-label="十六进制 IPv6 地址" value="${esc(ipv6Text)}"></label><div id="sixResult">${sixResult()}</div></details>`,
      '从 DNS 返回时开始计时，只画前 500 ms。展开下方练习可检查十六进制写法。',
      '优先尝试可用的 IPv6',
    );
  }
  if (lab === 9) {
    const last = list.filter((v) => v.layer).at(-1)?.layer || 0,
      count = list.filter((v) => v.piece).length;
    const bars = `<div class="wrapbar">${last >= 3 ? '<span>IPv' + params.family + ' · ' + model.ipBytes + ' B</span>' : ''}${last >= 2 ? '<span>UDP · 8 B</span>' : ''}<b>数据 · ${params.payload} B</b></div>`;
    let body = '';
    if (model.parts.length > 1 && idx >= 5)
      body = miniTable(
        ['分片', '总长度', '8 B 偏移', 'MF', 'IP 载荷字节区间'],
        model.parts.map((p, i) => [
          i + 1,
          p.total + ' B',
          p.unit,
          p.mf,
          p.start + ' – ' + (p.start + p.size - 1),
        ]),
        count - 1,
      );
    return insightPanel(
      '封装与分片',
      bars + body,
      '图块宽度为示意。IP 载荷包含 UDP 头，分片表中的偏移值乘以 8 就是本片起始位置。',
      count + ' 个包已从出口转发',
    );
  }
  if (lab === 10) {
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
  if (lab === 11) {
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
  return '';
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
