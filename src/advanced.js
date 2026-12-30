// Additional network experiments. Each step may expose a small state change to the inspector.
function accessModel(p) {
  const dh = p.assign === 'auto',
    warm = p.arp === 'hit',
    server = p.dhcp === 'on',
    respond = p.reply === 'yes',
    ip = '192.168.1.10',
    gw = '192.168.1.1',
    mac = '02:00:00:00:01:01';
  const m = entry(
    [
      pc(13, 42, dh ? '等待分配' : ip),
      n(
        'g',
        'router',
        50,
        42,
        '家用路由器',
        gw,
        '同时提供 DHCP 服务和默认网关功能。关闭 DHCP 服务不会自动关闭网关转发。',
      ),
      web(87, 42),
    ],
    [edge('lan', 'c', 'g', '局域网'), edge('outside', 'g', 'w', '网关出口', 'green')],
    [
      ['本机地址', '未分配'],
      ['租期', '—'],
      ['下一跳', '待查询'],
    ],
    '想一想，手动配置 IP 后，还需不需要知道网关的 MAC 地址？比较 DHCP 与 ARP 的职责。',
  );
  m.readDevice = (id, history, step) => {
    const ready = history.some((s) => s.assigned);
    const mapped = history.some((s) => s.mapped);
    const phase = { Discover: '寻找 DHCP 服务器', Offer: '已收到提议', Request: '等待确认' };
    if (id === 'c') {
      const lease = !dh ? '静态配置 · 无需租约' : ready ? '已生效 · 3600 s' :
        step?.fail ? '申请超时 · 无租约' : phase[step?.dhcp] || '尚未申请';
      const known = mapped || warm;
      return [
        ['IP 租约状态', lease],
        ['本机 IPv4', ready || !dh ? ip + '/24' :
          ['Offer', 'Request'].includes(step?.dhcp) ? ip + ' · 候选地址' : '未分配'],
        ['ARP 缓存表 · IP → MAC', known ? gw + ' → ' + mac : '暂无记录'],
        ['邻居解析', mapped ? (warm ? '命中已有记录' : '已学习网关地址') :
          ready && step?.fail ? 'ARP 无应答' : ready && step?.route === 'lan' ? '等待应答' : '尚未查询'],
      ];
    }
    if (id === 'g') return [
      ['DHCP 服务', server ? '已开启' : '已关闭'],
      ['发放租约', dh && ready ? ip + ' · 3600 s' : '暂无租约'],
      ['本机 MAC', mac],
    ];
    return [
      ['本机地址', host],
      ['入站数据', step?.route === 'outside' ? '网关已转发至本站' : '未收到数据'],
    ];
  };
  if (dh) {
    m.add(
      '广播寻找 DHCP 服务',
      '电脑尚无可用地址，向本地网络广播寻找配置。这里有一台可提供地址的路由器。',
      'DHCPDISCOVER   0.0.0.0:68 → 255.255.255.255:67',
      1,
      'lan',
      { dhcp: 'Discover' },
    );
    if (!server) {
      m.add(
        '无人提供地址',
        'DHCP 服务未响应，电脑没有取得本实验需要的配置。真实系统可能重试或使用链路本地地址。',
        'DHCP · 未收到 OFFER，本轮停止',
        4000,
        'c',
        { fail: true },
      );
      return m;
    }
    m.add(
      '服务器提出租约',
      '服务器提供可用的 IPv4 地址，并建议默认网关、DNS 等参数。此时租约尚未最终确认。',
      'DHCPOFFER   地址 ' + ip + '   租期 3600 s',
      3,
      '-lan',
      { dhcp: 'Offer' },
    );
    m.add(
      '广播请求所选地址',
      '客户端声明接受哪台服务器提供的地址，使其他服务器可以收回未选中的提议。',
      'DHCPREQUEST   请求 ' + ip,
      1,
      'lan',
      { dhcp: 'Request' },
    );
    m.add(
      '确认租约并应用配置',
      '收到确认后，客户端可以检查冲突并启用配置。本例假设地址未被占用。',
      'DHCPACK   ' + ip + '/24    网关 ' + gw + '    DNS 192.0.2.53',
      2,
      '-lan',
      { dhcp: 'ACK', assigned: true },
    );
  } else
    m.add(
      '读取静态配置',
      '预先指定 IP、掩码、网关和 DNS，不必再申请租约。本例地址已保留给此设备，不会冲突。',
      ip + '/24   网关 ' + gw,
      0,
      'c',
      { assigned: true },
    );
  m.add(
    '确定下一跳',
    '目标是其他网络上的网站。先从路由表找出默认网关的 IP，再确定怎样把帧交给它。',
    '目标 ' + host + '   via ' + gw,
    0,
    'c',
  );
  if (warm)
    m.add(
      '命中 ARP 缓存',
      '缓存中已有有效的网关 IP 与 MAC 对照记录，可以跳过本次 ARP 广播。',
      gw + ' → ' + mac,
      0,
      'c',
      { mapped: true },
    );
  else {
    m.add(
      '广播询问网关的 MAC',
      '电脑向本地链路广播 ARP 请求，询问谁拥有默认网关的 IP 地址。',
      'ARP   Who has ' + gw + '?   Tell ' + ip,
      1,
      'lan',
    );
    if (!respond) {
      m.add(
        '网关没有回答 ARP',
        '已取得 IP，但仍不知道如何在本地交付以太网帧。恢复网关的 ARP 响应再试。',
        '邻居解析失败 · 未得到 MAC 地址',
        1000,
        'c',
        { fail: true },
      );
      return m;
    }
    m.add(
      '网关返回自己的 MAC',
      '网关通常用单播回复，电脑把结果暂存在 ARP 表里。',
      'ARP   ' + gw + ' is at ' + mac,
      1,
      '-lan',
      { mapped: true },
    );
  }
  m.add(
    '把以太网帧交给网关',
    '以太网目标是网关的 MAC，IP 的目的地仍然是远端网站。',
    '目标 MAC ' + mac + '  ·  目标 IP ' + host,
    1,
    'lan',
  );
  m.add(
    '数据包得到转发',
    '路由器去掉旧的链路层头部，选择出口，再按下一段链路重新封装。这里合并了出口 NAT。',
    '已转发至 ' + host,
    22,
    'outside',
  );
  return m;
}
// RFC 5952, restricted to hexadecimal addresses, no scope ID or embedded IPv4.
function parseSix(input) {
  const s = input.trim().toLowerCase();
  if (!s || !/^[a-f0-9:]+$/.test(s) || s.includes(':::')) return null;
  const sides = s.split('::');
  if (sides.length > 2) return null;
  const list = (x) => (x ? x.split(':') : []);
  const a = list(sides[0]),
    b = list(sides[1]),
    missing = 8 - a.length - b.length;
  if (
    (sides.length === 1 ? missing !== 0 : missing < 1) ||
    [...a, ...b].some((x) => !/^[\da-f]{1,4}$/.test(x))
  )
    return null;
  const parts = [...a, ...Array(missing).fill('0'), ...b].map((x) => parseInt(x, 16).toString(16));
  let best = -1,
    len = 1;
  for (let i = 0; i < 8; ) {
    if (parts[i] !== '0') {
      i++;
      continue;
    }
    let j = i + 1;
    while (parts[j] === '0') j++;
    if (j - i > len) {
      len = j - i;
      best = i;
    }
    i = j;
  }
  return {
    parts,
    full: parts.map((n) => n.padStart(4, '0')).join(':'),
    short:
      best < 0
        ? parts.join(':')
        : parts.slice(0, best).join(':') + '::' + parts.slice(best + len).join(':'),
    best,
    len,
  };
}
function dualModel(p) {
  const v6 = '2001:db8:42::80',
    a = p.records !== 'aaaa',
    aaaa = p.records !== 'a',
    is4 = p.stack !== '6',
    is6 = p.stack !== '4';
  const can4 = a && is4,
    can6 = aaaa && is6,
    black = can6 && p.six === 'lost',
    t6 = can6 && !black ? (p.six === 'slow' ? 430 : 45) : Infinity;
  const wait = can6 ? 250 : 0,
    t4 = can4 ? wait + 65 : Infinity;
  const m = entry(
    [
      pc(13, 44, p.stack === 'dual' ? '双栈' : 'IPv' + p.stack),
      n(
        'd',
        'router',
        49,
        23,
        'IPv6 网关',
        'fe80::1',
        '使用邻居发现协议判定本链路上的邻居地址。fe80::1 是本链路的示例网关。',
      ),
      n(
        'a',
        'vps',
        85,
        23,
        '网站的 IPv6 入口',
        v6,
        '这是与下方同一站点的另一个入口。AAAA 记录提供 128 位的 IPv6 地址。',
      ),
      n(
        'i',
        'router',
        49,
        68,
        'IPv4 网关',
        '192.168.1.1',
        '处理 IPv4 数据包。这里省略常见的出口 NAT。',
      ),
      n(
        'w',
        'web',
        85,
        68,
        '网站的 IPv4 入口',
        host,
        'A 记录提供网站的 IPv4 地址。两种地址可以指向同一项应用服务。',
      ),
    ],
    [
      edge('v6', 'c', 'd', 'IPv6'),
      edge('b6', 'd', 'a', 'AAAA 记录'),
      edge('v4', 'c', 'i', 'IPv4', 'green'),
      edge('b4', 'i', 'w', 'A 记录', 'green'),
    ],
    [
      ['DNS 应答', [a ? 'A' : '', aaaa ? 'AAAA' : ''].filter(Boolean).join(' + ')],
      ['连接尝试', '0 次'],
      ['选中路径', '待定'],
    ],
    '对比 IPv6 正常、缓慢和无响应。即使网站返回两种地址，本机也必须有可用的对应路径。',
  );
  m.winner = !Number.isFinite(Math.min(t4, t6)) ? null : t6 < t4 ? 6 : 4;
  m.races = [
    { ip: 6, available: can6, start: 0, finish: t6 },
    { ip: 4, available: can4, start: wait, finish: t4 },
  ];
  m.raceState = (r, history) => {
    const step = history.at(-1);
    if (!r.available) return '无候选';
    if (!history.some((s) => s.tryIP === r.ip)) return step?.fail || step?.winner ? '未启动' : '等待';
    if (step?.winner === r.ip) return '已连接';
    if (step?.fail) return '已超时';
    return step?.winner ? '已取消' : '尝试中';
  };
  m.readDevice = (id, history, step) => {
    if (id === 'c') return [
      ['DNS 应答', step ? m.metrics[0][1] : '等待解析'],
      ...m.races.map((r) => ['IPv' + r.ip + ' 连接', m.raceState(r, history)]),
    ];
    const r = m.races[id === 'd' || id === 'a' ? 0 : 1];
    return [
      ['候选目标', r.ip === 6 ? '[' + v6 + ']:443' : host + ':443'],
      ['本次连接', m.raceState(r, history)],
      ['尝试开始', history.some((s) => s.tryIP === r.ip) ? 'DNS 应答后 ' + r.start + ' ms' : '尚未尝试'],
    ];
  };
  m.add(
    '收到网站地址',
    '本例合并 DNS 查询，用 A 记录表示 IPv4，用 AAAA 表示 IPv6。两种地址属于同一个网站。',
    [a ? 'A     ' + host : '', aaaa ? 'AAAA  ' + v6 : ''].filter(Boolean).join('\n'),
    14,
    'c',
  );
  if (!can4 && !can6) {
    m.add(
      '协议栈与地址不匹配',
      '本机没有与 DNS 应答相匹配的可用地址族。这里不模拟协议转换服务。',
      '没有可尝试的目的地址',
      0,
      'c',
      { fail: true },
    );
    return m;
  }
  if (can6) {
    m.add(
      '优先尝试 IPv6',
      '此客户端先使用 IPv6。路径已提前配置好地址和默认网关，省略邻居发现过程。',
      'IPv6   →   [' + v6 + ']:443',
      0,
      'v6 b6',
      { tryIP: 6 },
    );
    if (t6 < wait || (!can4 && Number.isFinite(t6))) {
      m.add(
        'IPv6 连接就绪',
        '在其他候选路径成功之前，IPv6 先完成连接。若有备用 IPv4，就没有必要继续等待它。',
        'IPv6 已连接，握手用时 ' + t6 + ' ms',
        t6,
        '-b6 -v6',
        { winner: 6 },
      );
      return m;
    }
    if (!can4) {
      m.add(
        'IPv6 等待超时',
        '当前唯一可尝试的 IPv6 路径没有响应，此例又没有可用的 IPv4 候选。',
        '示例超时 1500 ms',
        1500,
        'v6 b6',
        { drop: true, fail: true },
      );
      return m;
    }
  }
  m.add(
    can6 ? '并行尝试 IPv4' : '尝试 IPv4',
    can6
      ? '首条路径还没完成。本模型等 250 ms 后尝试 IPv4，先前的连接暂不取消。'
      : '客户端找到了匹配的 IPv4 地址，直接向网站的 IPv4 入口建立连接。',
    'IPv4   →   ' + host + ':443',
    wait,
    'v4 b4',
    { tryIP: 4 },
  );
  m.add(
    'IPv4 连接就绪',
    can6
      ? 'IPv4 先握手成功，客户端使用它并取消更慢的尝试。'
      : '这是本轮可用的路径，客户端在连接建立后使用它。',
    'IPv4 已连接，握手用时 65 ms',
    65,
    '-b4 -v4',
    { winner: 4 },
  );
  return m;
}
function fragmentPlan(bytes, mtu) {
  const capacity = Math.floor((mtu - 20) / 8) * 8;
  const parts = [];
  let offset = 0;
  while (offset < bytes) {
    const remaining = bytes - offset;
    const count = remaining <= mtu - 20 ? remaining : capacity;
    parts.push({
      start: offset,
      size: count,
      total: count + 20,
      unit: offset / 8,
      mf: offset + count < bytes ? 1 : 0,
    });
    offset += count;
  }
  return parts;
}
function mtuModel(p) {
  const size = +p.payload,
    mtu = +p.mtu,
    v6 = p.family === '6',
    ip = v6 ? 40 : 20,
    whole = size + 8 + ip,
    large = whole > mtu,
    canSplit = !v6 && p.df === 'allow';
  const m = entry(
    [
      pc(13, 42, '应用数据 ' + size + ' B'),
      n(
        'g',
        'router',
        50,
        42,
        '中间路由器',
        '出口 MTU ' + mtu,
        '模拟入口的 MTU 为 4000 B，出口较小。MTU 约束整个 IP 包的长度，通常不计以太网帧头和帧尾。',
      ),
      n(
        'w',
        'web',
        87,
        42,
        '接收主机',
        v6 ? '2001:db8:42::80' : host,
        '此处运行模拟的 UDP 接收程序，收到的数据会从 IP 层向上交给应用。',
      ),
    ],
    [edge('in', 'c', 'g', 'MTU 4000'), edge('out', 'g', 'w', 'MTU ' + mtu, 'green')],
    [
      ['原 IP 包', whole + ' B'],
      ['单包数据上限', mtu - ip - 8 + ' B'],
      ['出口数据包', '0 个'],
    ],
    '把应用数据调到 1472 B，再增加 1 B。观察 IPv4 的 1500 B 链路什么时候开始需要分片。',
  );
  m.parts =
    large && !canSplit
      ? []
      : large
        ? fragmentPlan(size + 8, mtu)
        : [{ start: 0, size: size + 8, total: whole, unit: 0, mf: 0 }];
  m.ipBytes = ip;
  m.whole = whole;
  m.readDevice = (id, history, step) => {
    const sent = history.filter((s) => s.piece).length;
    if (id === 'c') return [
      ['应用数据', step ? size + ' B' : '等待生成'],
      ['UDP 数据报', history.some((s) => s.layer === 2) ? size + 8 + ' B' : '等待添加头部'],
      ['IPv' + p.family + ' 包', history.some((s) => s.layer === 3) ? whole + ' B' : '尚未封装'],
    ];
    if (id === 'g') return [
      ['出口 MTU', mtu + ' B'],
      ['原 IP 包', history.some((s) => s.layer === 4) ? whole + ' B' : '尚未到达'],
      ['转发状态', step?.fail ? '超出 MTU · 已丢弃' : '已转发 ' + sent + ' 个包'],
    ];
    if (id === 'w') return [
      ['收到 IP 包', sent + ' 个'],
      ['UDP 交付', step && step === m.steps.at(-1) && !step.fail ? size + ' B' : '等待完整报文'],
    ];
  };
  m.add(
    '应用产生数据',
    '应用把一整份数据交给 UDP。这里选择 UDP，是为了直观看清一份消息如何封装和分片。',
    '应用数据 ' + size + ' B',
    0,
    'c',
    { layer: 1 },
  );
  m.add(
    '添加 UDP 头部',
    'UDP 加上端口、长度与校验和等字段，共 8 字节。',
    'UDP 数据报 ' + (size + 8) + ' B',
    0,
    'c',
    { layer: 2 },
  );
  m.add(
    '封装为 IPv' + p.family + ' 包',
    '再添加源和目的 IP 等信息。使用基本头部，不计 IPv4 选项或 IPv6 扩展头。',
    'IP ' + ip + ' B  +  UDP 8 B  +  数据 ' + size + ' B  =  ' + whole + ' B',
    0,
    'c',
    { layer: 3 },
  );
  m.add(
    '第一段链路可以通过',
    '入口链路支持更大的帧，整个 IP 包能到达路由器。路由器再检查下一段链路。',
    '入口 MTU 4000 B ≥ ' + whole + ' B',
    1,
    'in',
    { layer: 4 },
  );
  if (large && !canSplit) {
    m.add(
      v6 ? '收到包过大通知' : '收到需要分片通知',
      v6
        ? 'IPv6 路由器不分片。它丢弃过大的包并回报路径限制。此例没有模拟发送端重新分片。'
        : 'IPv4 的 DF 位置为 1，禁止中间路由器分片。路由器丢弃并通知发送端，应用可减小消息。',
      (v6 ? 'ICMPv6 Packet Too Big' : 'ICMP Fragmentation Needed') + '   MTU ' + mtu,
      1,
      '-in',
      { fail: true },
    );
    return m;
  }
  if (large)
    m.add(
      '按出口 MTU 分片',
      '每片都需要自己的 IP 头。除了最后一片，IP 载荷长度必须是 8 字节的整数倍，偏移量以 8 字节为单位。',
      'IPv4  ·  相同标识  ·  ' + m.parts.length + ' 片',
      0,
      'g',
      { split: true },
    );
  m.parts.forEach((part, i) =>
    m.add(
      large ? '转发第 ' + (i + 1) + ' 片' : '完整包直接通过',
      large
        ? '分片总长度包含该片的 20 B IP 头。' +
            (i === 0 ? '只有第一片携带原来的 UDP 头。' : '这片延续前面的数据，不再添加 UDP 头。')
        : '整个 IP 包不超过出口 MTU，无需分片。',
      large
        ? '长度 ' + part.total + ' B   Offset=' + part.unit + '   MF=' + part.mf
        : '长度 ' + whole + ' B ≤ ' + mtu + ' B',
      2,
      'out',
      { piece: i + 1 },
    ),
  );
  m.add(
    large ? '目的主机重组' : '逐层解封装',
    large
      ? '接收端按标识和偏移把所有片拼回一个 IP 包，再交给 UDP。缺少一片时不能交付完整数据报。'
      : '目的主机取出 UDP 数据报，再把原始有效数据交给应用。',
    '交付应用 ' + size + ' B',
    1,
    'w',
  );
  return m;
}

function routeModel(p) {
  const target = p.dest,
    ttl = +p.ttl;
  const rows = [
    { ip: '203.0.113.0', pre: 25, cost: 90, via: '出口 A', hops: 2, up: p.special === 'yes' },
    { ip: '203.0.113.0', pre: 24, cost: 20, via: '出口 B', hops: 3, up: true },
    { ip: '0.0.0.0', pre: 0, cost: 1, via: '默认出口', hops: 4, up: p.fallback === 'yes' },
  ];
  for (const r of rows) r.match = r.up && (r.pre === 0 || subnet(target, r.pre).start === r.ip);
  const best = rows.filter((r) => r.match).sort((a, b) => b.pre - a.pre || a.cost - b.cost)[0];
  const m = entry(
    [
      pc(13, 42, '初始 TTL ' + ttl),
      n(
        'g',
        'router',
        50,
        42,
        '路由器 R1',
        '查表选路',
        '第一台路由器比较所有可用路由，根据目标地址选择更具体的匹配。后续链路上的更多路由器合并为一条线路。',
      ),
      n(
        'w',
        'web',
        87,
        42,
        '目标主机',
        target,
        '本实验的授权虚拟目标。数据包送达主机时不再因转发而减少 TTL。',
      ),
    ],
    [edge('x', 'c', 'g', '第一跳'), edge('y', 'g', 'w', '后续链路', 'green')],
    [
      ['路由选择', '待查表'],
      ['转发节点', '—'],
      ['剩余 TTL', String(ttl)],
    ],
    '比较 /25、/24 和默认路由。再把初始 TTL 调到与转发节点数相同，看看能否送达。',
  );
  m.rows = rows;
  m.best = best;
  m.readDevice = (id, history, step) => {
    const chosen = history.some((s) => s.chosen);
    const hop = history.filter((s) => s.hop).at(-1);
    const remaining = step?.remaining ?? ttl;
    if (id === 'c') return [
      ['目的地址', target],
      ['初始 TTL', String(ttl)],
      ['回传消息', step?.fail ? chosen ? 'ICMP 超时' : 'ICMP 不可达' : '暂无差错报告'],
    ];
    if (id === 'g') return [
      ['最长前缀匹配', chosen ? best.ip + '/' + best.pre + ' → ' + best.via :
        step?.fail ? '无匹配路由' : '待查表'],
      ['R1 收到 → 转发', hop ? ttl + ' → ' + (ttl === 1 ? '丢弃' : ttl - 1) :
        !step ? '等待数据包' : '收到 TTL ' + ttl],
      ['包的剩余 TTL', remaining + (hop ? ' · 经过 R' + hop.hop : '') + (remaining === 0 ? ' · 已耗尽' : '')],
    ];
    if (id === 'w') return [
      ['目标 IP', target],
      ['接收状态', step?.route === 'w' ? '已到达 · TTL ' + remaining : '尚未收到'],
    ];
  };
  m.add(
    '发给第一台路由器',
    '电脑把包交给下一跳。TTL 可以防止数据包在路由环路中无限兜圈。',
    '目标 ' + target + '    TTL=' + ttl,
    2,
    'x',
  );
  if (!best) {
    m.add(
      '找不到匹配路由',
      '目标不属于两条已知网段，默认路由也未启用。这里假设路由器会返回不可达消息。',
      'ICMP Destination Unreachable',
      2,
      '-x',
      { fail: true },
    );
    return m;
  }
  m.add(
    '比较匹配的前缀长度',
    '同时匹配的表项中选择前缀最长的一条。较小的开销不能让不够具体的路由胜过它。',
    '选中 ' + best.ip + '/' + best.pre + '  ·  ' + best.via,
    0,
    'g',
    { chosen: true },
  );
  for (let i = 1; i <= best.hops; i++) {
    const val = ttl - i;
    if (val === 0) {
      m.add(
        'TTL 在 R' + i + ' 耗尽',
        '本轮 TTL 不足以通过这台路由器。它丢弃数据包，本例假设它返回 ICMP 超时消息。实际设备可能限制回复。',
        'ICMP Time Exceeded    R' + i + '    TTL=0',
        i * 2,
        i === 1 ? '-x' : '-y -x',
        { remaining: 0, hop: i, fail: true },
      );
      return m;
    }
    m.add(
      'R' + i + ' 转发数据包',
      '路由器转发前将 TTL 减 1。' +
        (i < best.hops ? '沿途的转发过程在下方逐跳展示。' : '下一站就是目的主机。'),
      'R' + i + '     TTL ' + (val + 1) + ' → ' + val,
      2,
      i === best.hops ? 'y' : 'g',
      { hop: i, remaining: val },
    );
  }
  m.add(
    '到达目标主机',
    '共经过 ' + best.hops + ' 台转发路由器。这里统计的是单程到达，不包含应答路径。',
    '到达 ' + target + '  ·  TTL=' + (ttl - best.hops),
    1,
    'w',
    { remaining: ttl - best.hops },
  );
  return m;
}
function serviceModel(p) {
  const numPort = p.service === '443' ? '443' : '8443',
    live = p.bind !== 'stopped',
    open = p.rule === 'allow',
    dest = p.connect;
  const m = entry(
    [
      pc(13, 42, '授权客户端'),
      n(
        'g',
        'shield',
        50,
        42,
        '访问策略',
        '入站 TCP ' + dest,
        '在这个虚拟网络中，只有已授权的客户端可以按策略访问指定服务。这里只模拟这一条连接。',
      ),
      n(
        'w',
        'vps',
        87,
        42,
        'Linux VPS',
        '192.0.2.20',
        'VPS 运行一个测试 HTTPS 服务。本例没有额外的端口转发、反向代理或其他服务。',
      ),
    ],
    [edge('x', 'c', 'g', 'TCP ' + dest), edge('y', 'g', 'w', '策略检查', 'green')],
    [
      ['入站策略', '待检查'],
      ['服务监听', '待检查'],
      ['应用响应', '尚未到达'],
    ],
    '用同一台授权客户端，比较入站静默丢弃、服务未监听、端口选错和仅本机监听的不同表现。',
  );
  const bindIP = p.bind === 'loop' ? '127.0.0.1' : '192.0.2.20';
  m.listen = live ? bindIP + ':' + numPort : '未运行';
  m.readDevice = (id, history, step) => {
    const policy = history.find((s) => s.policy !== undefined)?.policy;
    const matched = history.find((s) => s.listener !== undefined)?.listener;
    if (id === 'c') return [
      ['连接目标', '192.0.2.20:' + dest],
      ['连接状态', !step ? '等待发起' : policy === false ? '超时 · 未收到响应' :
        matched === false ? '连接被拒绝 · RST' : step.sealed ? 'TLS 已验证' :
        matched ? '收到 SYN + ACK' : 'SYN 已发送'],
      ['HTTP 响应', step?.page ? '200 OK' : '尚未收到'],
    ];
    if (id === 'g') return [
      ['入站规则', 'TCP · 目标端口 ' + dest],
      ['规则动作', open ? 'ALLOW · 允许' : 'DROP · 静默丢弃'],
      ['本次请求', policy === undefined ? '等待匹配' : policy ? '已放行' : '已丢弃 · 无响应'],
    ];
    if (id === 'w') return [
      ['服务监听端点', live ? 'LISTEN ' + m.listen : '无 LISTEN 端点 · 服务已停止'],
      ['本次连接', policy === false ? '策略已丢弃 · 未到达' : policy === undefined ? '等待请求' :
        matched === undefined ? '正在匹配端点' : !matched ? '未匹配 · 返回 RST' :
          step.sealed ? 'ESTABLISHED · TLS 已验证' : '匹配 · 返回 SYN + ACK'],
      ['应用响应', step?.page ? '200 OK' : '尚未响应'],
    ];
  };
  m.add(
    '确认目标服务',
    '已从管理控制台核实自己的服务器地址。浏览器按预设端口尝试建立一条连接。',
    '192.0.2.20:' + dest + '   TCP SYN',
    8,
    'x',
  );
  if (!open) {
    m.add(
      '入站流量被静默丢弃',
      '本例策略未允许这个授权来源，包没有到达服务。实际超时还可能与路由、主机状态等因素有关。',
      '模拟等待 3000 ms · 没有收到响应',
      3000,
      'x',
      { fail: true, drop: true, policy: false },
    );
    return m;
  }
  m.add(
    '请求通过入站策略',
    '本例只允许这台授权客户端访问所选端口。到达主机后，还要看服务是否监听目标地址和端口。',
    '策略匹配 · 允许 TCP ' + dest,
    1,
    'y',
    { policy: true },
  );
  if (!live || numPort !== dest || p.bind === 'loop') {
    const title = !live
      ? '服务没有运行'
      : numPort !== dest
        ? '请求端口与监听端口不同'
        : '服务只监听本机';
    const explanation = !live
      ? '没有进程在提供服务。即使入站策略允许，请求也无法被应用接收。'
      : numPort !== dest
        ? '服务运行在 ' + numPort + '，请求发到了 ' + dest + '。请按已知配置选择目标端口。'
        : '127.0.0.1 是本机回环地址。服务可在 VPS 内部使用，但这条从网卡来的连接不能与该监听地址匹配。';
    m.add(
      title,
      explanation + ' 本例由主机明确拒绝。',
      'TCP RST   ·   Connection refused',
      9,
      '-y -x',
      { fail: true, listener: false },
    );
    return m;
  }
  m.add(
    '找到匹配的监听端点',
    '服务运行中，并且监听的地址和端口都与请求一致。主机响应握手。',
    'LISTEN ' + m.listen + '   ·   SYN + ACK',
    9,
    '-y -x',
    { listener: true },
  );
  m.add(
    '完成 TCP 和 TLS 握手',
    '此例假设服务端身份校验成功。握手细节可回到实验 03 和 04 查看。',
    'TCP ESTABLISHED   ·   TLS 已验证',
    19,
    'x y -y -x',
    { sealed: true },
  );
  m.add('应用收到请求', '连接建立后才能交换实际的 HTTP 消息。', 'GET / HTTP/1.1', 9, 'x y', {
    sealed: true,
  });
  m.add(
    '网站正常响应',
    '入站策略、监听端点和应用三层都满足条件，浏览器收到页面。仅用本例训练排查顺序，真实系统的现象可能有多种原因。',
    'HTTP/1.1 200 OK',
    12,
    '-y -x',
    { sealed: true, page: true },
  );
  return m;
}
const both = (id, label, yes = '开启', no = '关闭') =>
  seg(id, label, 'yes', [
    ['yes', yes],
    ['no', no],
  ]);

[
  {
    id: 'access', group: 'advanced',
    name: 'DHCP 与 ARP',
    icon: 'router',
    desc: '从电脑接入局域网开始，看看谁分配 IP，谁告诉你下一跳的 MAC 地址。',
    model: accessModel,
    layout: {
      subtitle: (node, m, idx) => node.id === 'c' && m.steps.slice(0, idx).some((s) => s.assigned) ? local : node.sub,
    },
    detail: '查看观察区',
    isDisabled: (id, p) => (id === 'dhcp' && p.assign === 'manual') || (id === 'reply' && p.arp === 'hit'),
    measure(values, { has, params }) {
      if (has('assigned')) {
        values[0][1] = local;
        values[1][1] = params.assign === 'auto' ? '3600 s' : '静态';
      }
      if (has('mapped')) values[2][1] = '已解析';
    },
    renderExtra: ({ panel }) => { panel.innerHTML = accessReadout(); },
    params: [
      choices('assign', '地址来源', 'auto', [
        ['auto', 'DHCP 自动'],
        ['manual', '静态配置'],
      ]),
      choices('dhcp', 'DHCP 服务', 'on', [
        ['on', '正常'],
        ['off', '无响应'],
      ]),
      choices('arp', 'ARP 缓存', 'cold', [
        ['cold', '无记录'],
        ['hit', '已有记录'],
      ]),
      both('reply', '网关 ARP', '应答', '沉默'),
    ],
    cases: [
      ['无人分配地址', { dhcp: 'off' }],
      ['静态地址与 ARP', { assign: 'manual' }],
      ['有地址，找不到网关', { reply: 'no' }],
      ['命中 ARP 缓存', { arp: 'hit' }],
    ],
    concepts: [
      [
        '刚连上 Wi-Fi 就能上网吗？',
        '接入无线链路后，还需要地址、路由和其他配置。家用路由器通常兼任 DHCP 服务器、交换设备与三层网关，但这些角色可以分开。',
      ],
      [
        '四条消息完成首次租约',
        'Discover 寻找服务，Offer 提出可用配置，Request 选择提议，ACK 确认租约。DHCPv4 通常使用 UDP 67 和 68 端口。续租时不一定重新走完这四步。',
      ],
      [
        'IP 与 MAC 各负责一段',
        'IP 用于跨网络寻址。以太网 MAC 用于本链路的交付。找外网目标时，电脑通常询问下一跳网关的 MAC。ARP 表有有效记录时就不必重复广播。',
      ],
      [
        '实验假设',
        '下一跳在同一局域网内，静态地址已保留。ARP 应答与 DHCP 服务独立。这里跳过无线认证、地址冲突检测、租约续期和 DNS 查询。IPv6 的邻居解析使用 NDP。',
      ],
    ],
    quiz: [
      [
        '首次通过 DHCP 取得租约，最后一条成功确认是什么？',
        ['Discover', 'ACK', 'Offer'],
        1,
        'ACK 确认分配。Offer 仅表示服务器愿意提供某个配置。',
        '按顺序回看租约流程，区分提议和最终确认。',
      ],
      [
        '电脑访问外网，通常需要 ARP 查询谁的地址？',
        ['下一跳网关', '远端网站', '所有互联网设备'],
        0,
        'ARP 查询发生在本地链路上，远端主机通常不在该链路。',
        '先判断本地链路上谁会接收这一帧。',
      ],
      [
        '已经手动设置 IP，还可能需要什么？',
        ['重新租用同一地址', '向根 DNS 请求 MAC', '解析下一跳 MAC'],
        2,
        '手动设定 IP 并不会自动填满 ARP 表。',
        '想想 IP 地址之外，链路层还缺什么信息。',
      ],
    ],
    task: {
      name: '找回下一跳',
      goal: '保持 DHCP 服务无响应并清空 ARP 缓存，让电脑成功把数据包交给网关。',
      start: { dhcp: 'off', reply: 'no' },
      test: (p) => p.dhcp === 'off' && p.arp === 'cold' && p.assign === 'manual' && p.reply === 'yes',
      hint: '选择预留的静态配置，检查网关能否回答本地地址查询。',
      why: '手动配置解决了 IP 的来源问题，ARP 应答解决了下一跳的链路地址问题。',
    },
    drill: {
      title: '接入了 Wi-Fi，仍没有地址',
      slot: 6,
      scenario: '无线链路显示已经关联，客户端一直在获取 IPv4 地址。',
      evidence: [
        ['链路', '局域网关联正常。'],
        ['地址配置', '客户端已广播 DHCPDISCOVER，尚无可用租约。'],
        ['服务状态', '实验路由器没有返回 DHCPOFFER。'],
      ],
      options: ['检查 DHCP 分配服务', '修改 HTTPS 证书', '更换网页字体'],
      right: 0,
      why: '缺少 DHCP 提议是首个失败环节，后续网页和网关通信暂时还没有条件发生。',
      preset: { dhcp: 'off' },
    },
    terms: [
      ['MAC 与 ARP', 'MAC 是链路层地址，ARP 在本地网络中通过 IPv4 地址查询它。'],
      ['DHCP', '自动向客户端提供地址、网关、DNS 等网络配置。'],
      ['租约', '分配给客户端在一定时间内使用地址的约定，过期前可以续租。'],
    ],
  },
  {
    id: 'dual', group: 'advanced',
    name: 'IPv6 与双栈',
    icon: 'dual',
    desc: '观察同一网站的两种地址如何参与连接，练习展开和压缩 IPv6 地址。',
    model: dualModel,
    layout: { mobile: branchPositions },
    detail: '查看观察区',
    isDisabled: (id, p) => id === 'six' && (p.records === 'a' || p.stack === '4'),
    measure(values, { seen, step }) {
      values[1][1] = seen.filter((s) => s.tryIP).length + ' 次';
      values[2][1] = step?.winner ? 'IPv' + step.winner : step?.fail ? '不可达' : '待定';
    },
    renderExtra: () => renderDual(),
    params: [
      choices('stack', '本机协议栈', 'dual', [
        ['dual', '双栈'],
        ['4', '仅 IPv4'],
        ['6', '仅 IPv6'],
      ]),
      choices('records', '网站记录', 'both', [
        ['both', 'A 和 AAAA'],
        ['a', '只有 A'],
        ['aaaa', '只有 AAAA'],
      ]),
      choices('six', 'IPv6 链路', 'fast', [
        ['fast', '正常 · 45 ms'],
        ['slow', '较慢 · 430 ms'],
        ['lost', '无响应'],
      ]),
    ],
    cases: [
      ['IPv4 先连接', { six: 'slow' }],
      ['失去 IPv6 路径', { six: 'lost' }],
      ['只有 AAAA', { records: 'aaaa', stack: '4' }],
    ],
    concepts: [
      [
        '两个地址族',
        'IPv4 长 32 位，IPv6 长 128 位。IPv6 常写成 8 组十六进制数。双方都能用两种协议时称为双栈。DNS 的 A 与 AAAA 记录分别给出两种地址。',
      ],
      [
        '压缩 IPv6 地址',
        '每组的前导零可以省略。连续多个全零组可写为双冒号，在一个地址里只能用一次。规范化时压缩最长的一段，长度相同时取最左边。单个零组保留为 0。',
      ],
      [
        '怎样选择路径？',
        '本例简化了 Happy Eyeballs。假设两种地址已同时返回，优先尝试 IPv6；如果 250 ms 后仍未成功，再开始 IPv4。两者竞争，先成功的路径被采用。具体实现和实际延迟会变化。',
      ],
      [
        '地址从哪里来？',
        'IPv6 主机可以借助路由器通告和 SLAAC 自动配置地址，也可使用 DHCPv6 获取配置。IPv6 通过 ICMPv6 的邻居发现协议处理邻居解析。此例不模拟翻译网关或其他过渡机制。',
      ],
    ],
    quiz: [
      [
        'AAAA 记录通常指向哪一类地址？',
        ['IPv4', 'IPv6', 'MAC'],
        1,
        'AAAA 为域名提供 IPv6 地址。',
        '对照 A 和 AAAA 两种记录返回的地址写法。',
      ],
      [
        '为什么一个地址不应写两次双冒号？',
        ['导致连接过慢', '只能压缩最后一组', '无法唯一确定省略了多少组零'],
        2,
        '双冒号省略一个连续区间，两个区间会产生歧义。',
        '试着把两个省略区间还原成八组数。',
      ],
      [
        '在本例中 IPv6 需 430 ms，IPv4 延后 250 ms 启动且需 65 ms，谁先成功？',
        ['IPv4', 'IPv6', '同时成功'],
        0,
        '从 IPv6 启动算起，IPv4 在 250 + 65 = 315 ms 时完成，早于 430 ms。',
        '把启动等待和连接用时相加，再比较完成时刻。',
      ],
    ],
    task: {
      name: '保留两条备用路径',
      goal: '保持双栈、A 和 AAAA 都启用。让 IPv6 先尝试，IPv4 先成功。',
      start: {},
      test: (p) =>
        p.stack === 'dual' &&
        p.records === 'both' &&
        model.winner === 4 &&
        model.steps.some((s) => s.tryIP === 6),
      hint: '试着让 IPv6 变慢，给 IPv4 留出竞争机会。',
      why: '客户端没有等到首选路径彻底超时，就启动了另一种地址的连接。',
    },
    drill: {
      title: '网站提供地址，客户端却无可用路径',
      slot: 7,
      scenario: '新站点只提供一种地址，旧网络中的客户端无法连接。',
      evidence: [
        ['DNS', '只返回 AAAA 记录 2001:db8:42::80。'],
        ['协议栈', '客户端只有 IPv4。'],
        ['网络设施', '这个示例没有地址族转换服务。'],
      ],
      options: ['ARP 缓存太久', '缺少相同地址族的可用路径', '端口被占用'],
      right: 1,
      why: '只支持 IPv4 的客户端和只有 AAAA 记录的网站入口无法直接建立本例连接。',
      preset: { records: 'aaaa', stack: '4' },
    },
    terms: [
      ['IPv6', '使用 128 位地址的互联网协议。示例 2001:db8::1。'],
      ['AAAA 与 A', 'AAAA 记录对应 IPv6，A 记录对应 IPv4。', 'dns'],
      ['双栈', '一台设备同时支持 IPv4 与 IPv6。'],
      ['NDP', 'IPv6 邻居发现协议，承担邻居地址解析、路由器发现等任务。'],
      ['SLAAC', '无状态地址自动配置，主机可结合路由器通告生成 IPv6 地址。'],
    ],
  },
  {
    id: 'mtu', group: 'advanced',
    name: '封装与 MTU',
    icon: 'layers',
    desc: '把应用数据装进 UDP 和 IP 头部，观察出口装不下整个包时会发生什么。',
    model: mtuModel,
    detail: '查看观察区',
    isDisabled: (id, p) => id === 'df' && p.family === '6',
    measure(values, { seen }) {
      values[2][1] = seen.filter((s) => s.piece).length + ' 个';
    },
    renderExtra: () => renderEncapsulation(),
    params: [
      range('payload', '数据量', '1472', 1, 3800, 1, 'B'),
      choices(
        'mtu',
        '出口 MTU',
        '1500',
        ['1280', '1400', '1492', '1500'].map((x) => [x, x + ' B']),
      ),
      seg('family', '网络协议', '4', [
        ['4', 'IPv4'],
        ['6', 'IPv6'],
      ]),
      choices('df', 'IPv4 分片', 'allow', [
        ['allow', '允许分片'],
        ['block', '禁止 · DF=1'],
      ]),
    ],
    cases: [
      ['多出一个字节', { payload: '1473' }],
      ['禁止分片', { payload: '1800', df: 'block' }],
      ['IPv6 包过大', { family: '6' }],
      ['连续三片', { payload: '3500' }],
    ],
    concepts: [
      [
        '什么叫封装？',
        '应用交付数据，UDP 添加 8 字节头部，IP 再添加自己的头部，链路层为这一跳装入帧。接收端反向解封装。',
      ],
      [
        'MTU 限制哪一层？',
        '此处 MTU 限制整个 IP 包。没有选项的 IPv4 头为 20 B，IPv6 基本头为 40 B。在 1500 B MTU 下，单个 UDP 包能装的应用数据上限分别是 1472 B 和 1452 B。',
      ],
      [
        '分片怎样重组？',
        '允许 IPv4 分片时，路由器可拆分包。每片保留同一标识，偏移量以 8 B 为单位。MF 为 1 表示后面还有片。接收端按标识和偏移量等信息重组。',
      ],
      [
        '为何避免分片？',
        '任一片丢失都可能让整个数据报无法交付。IPv6 的中间路由器不进行分片。发送端可按路径 MTU 调整大小。本例只展示一个 UDP 数据报和一个较小出口，不模拟真实路径发现与超时。',
      ],
    ],
    quiz: [
      [
        'IPv4 头 20 B、UDP 头 8 B，出口 MTU 为 1500 B，单包最多装多少应用数据？',
        ['1472 B', '1480 B', '1500 B'],
        0,
        '需要给两层头部共留出 28 B。',
        '别忘了两层头部也会占用出口容量。',
      ],
      [
        'IPv4 的 DF 位为 1，路由器能把大包分片吗？',
        ['总可以', '不能', '只分成两片'],
        1,
        'DF 表示不得分片。过大的包通常会触发需要分片的通知。',
        '想想 DF 中的 D 和 F 分别代表什么。',
      ],
      [
        'IPv6 包超过路由器出口 MTU，通常由谁调整？',
        ['DNS 服务器', '中间交换机', '发送端'],
        2,
        '中间路由器应丢弃并发回 Packet Too Big 消息。',
        '观察谁会收到 Packet Too Big 消息。',
      ],
    ],
    task: {
      name: '正好装满一个 IPv6 包',
      goal: '固定 IPv6 和 1500 B 出口，调整应用数据量，让一个 IP 包恰好装满并到达目标。',
      start: { family: '6', payload: '1500' },
      test: (p) => p.family === '6' && p.mtu === '1500' && model.whole === 1500,
      hint: '从 1500 中减去 40 B 的 IPv6 头和 8 B 的 UDP 头。可以用方向键微调数据量。',
      why: '1452 B 应用数据加上两层 48 B 的头部，正好通过这个出口。',
    },
    drill: {
      title: '多发一个字节就不通',
      slot: 8,
      scenario: 'UDP 应用发送 1472 B 正常，1473 B 时收到分片相关的差错。',
      evidence: [
        ['出口', 'MTU 1500 B。'],
        ['封装', 'IPv4 无选项，UDP 头 8 B。'],
        ['差错', 'DF=1，ICMP Fragmentation Needed。'],
      ],
      options: ['默认网关没有地址', 'TLS 证书未更新', '封装后超过 MTU 且禁止分片'],
      right: 2,
      why: '1473 + 8 + 20 = 1501 B，超过上限。小幅减少应用单次数据量就能观察到差别。',
      preset: { payload: '1473', df: 'block' },
    },
    terms: [
      ['MTU', '最大传输单元，此处指单次链路传输所能容纳的最大 IP 包长度。'],
      ['以太网帧 / L2', '以太网在链路层传输帧。未打标签的以太网 II 帧含 14 B 帧头和 4 B 帧校验序列，载荷不足 46 B 时要填充。'],
      ['DF 与 MF', 'IPv4 分片相关标志，DF 表示禁止分片，MF 表示后面还有分片。'],
    ],
  },
  {
    id: 'routing', group: 'advanced',
    name: '路由表与 TTL',
    icon: 'sign',
    desc: '从一张小型路由表中找出选中的出口，再沿路径逐跳查看 TTL 的变化。',
    model: routeModel,
    detail: '查看观察区',
    measure(values, { has, model, seen, step }) {
      const chosen = has('chosen');
      const last = seen.filter((s) => s.remaining !== undefined).at(-1);
      values[0][1] = chosen ? model.best.via : step?.fail ? '无路由' : '待查表';
      if (chosen) values[1][1] = model.best.hops + ' 台';
      if (last) values[2][1] = String(last.remaining);
    },
    renderExtra: ({ panel }) => { panel.innerHTML = routeReadout(); },
    params: [
      choices('dest', '目标 IPv4', '203.0.113.70', ['203.0.113.70', '203.0.113.220', '192.0.2.50']),
      range('ttl', '初始 TTL', '5', 1, 8, 1, '跳'),
      both('special', '/25 路由'),
      both('fallback', '默认路由'),
    ],
    cases: [
      ['TTL 过小', { ttl: '2' }],
      ['关闭细分路由', { special: 'no' }],
      ['仅匹配默认路由', { dest: '192.0.2.50' }],
      ['没有可选出口', { dest: '192.0.2.50', fallback: 'no' }],
    ],
    concepts: [
      [
        '路由表在解决什么问题？',
        '根据目的 IP，寻找可以送达它的下一跳和出接口。不同路由器各自查表，不需要在起点提前指定全程。',
      ],
      [
        '先看前缀长度',
        '本例的 203.0.113.70 同时符合 /25、/24 和 /0。最长前缀 /25 最具体，因此优先。这里开销仅作同等前缀下的简化示例，真实选路还可能涉及策略和路由来源。',
      ],
      [
        'TTL 如何防止循环？',
        'IPv4 路由器转发时会减少 TTL。这里每台减 1，当它无法继续转发时就丢弃包，一般会发送 ICMP 超时通知。IPv6 有对应的 Hop Limit 字段。',
      ],
      [
        '什么是路径观察？',
        '逐步提高初始 TTL，有时能观察到不同节点返回的超时消息。某一跳不回复可能是响应策略所致，不能单独证明它无法转发。本页只计算固定的虚拟路径。',
      ],
    ],
    quiz: [
      [
        '203.0.113.70 同时匹配三条路由，本例会先选哪条？',
        ['/0', '/24', '/25'],
        2,
        '前缀越长，匹配的网络范围越具体。',
        '把三条路由的前缀长度排个序。',
      ],
      [
        '经过两台转发路由器，初始 TTL 为 3，到达主机时剩多少？',
        ['1', '2', '0'],
        0,
        '两个转发节点各减少 1，目的主机本身不用再转发。',
        '只在路由器转发时扣减 TTL。',
      ],
      [
        '没有更具体路由，哪个前缀可以兜底？',
        ['203.0.113.0/25', '0.0.0.0/0', '192.168.0.0/16'],
        1,
        '/0 没有必须匹配的前缀位。',
        '想想哪个前缀对目标地址的限制最少。',
      ],
    ],
    task: {
      name: '恰好剩下 1 跳',
      goal: '保持目标 203.0.113.70，关闭 /25 路由，让包经过出口 B 且到达时只剩 1 个 TTL 单位。',
      start: { ttl: '2' },
      test: (p) =>
        p.dest === '203.0.113.70' &&
        p.special === 'no' &&
        model.best?.via === '出口 B' &&
        curr().remaining === 1,
      hint: '出口 B 有三台路由器。初始 TTL 需要比转发节点数多 1。',
      why: '匹配的 /24 路由接替 /25 路由，初始 TTL 为 4，转发 3 次后还剩 1。',
    },
    drill: {
      title: '目的主机未收到数据',
      slot: 9,
      scenario: '初始 TTL 为 2，路径包含两台需要转发的路由器。',
      evidence: [
        ['R1', 'TTL 从 2 降到 1。'],
        ['R2', '没有继续转发。'],
        ['返回消息', 'ICMP Time Exceeded。'],
      ],
      options: ['TTL 在 R2 耗尽', 'DNS 无记录', '网站端口改变'],
      right: 0,
      why: '经过两台转发设备后需要至少剩下 1 个 TTL 单位，因此初始值至少为 3。',
      preset: { ttl: '2' },
    },
    terms: [
      ['ICMP', '用于传达网络差错和控制信息，例如超时与不可达。', 'mtu'],
      ['最长前缀匹配', '多条路由都匹配时，优先选择前缀更长的一条。'],
    ],
  },
  {
    id: 'service', group: 'advanced',
    name: 'VPS 服务可达性',
    icon: 'server',
    desc: '从一台获授权的客户端访问模拟 VPS，逐层核对入站策略、监听地址、端口和应用响应。',
    model: serviceModel,
    detail: '查看观察区',
    isDisabled: (id, p) => id === 'service' && p.bind === 'stopped',
    measure(values, { has, step }) {
      values[0][1] = has('policy') ? '通过' : step?.fail ? '丢弃' : '待检查';
      values[1][1] = has('listener') ? '匹配' : step?.listener === false ? '未匹配' : '待检查';
      if (step?.page) values[2][1] = '200 OK';
    },
    renderExtra: ({ panel }) => { panel.innerHTML = serviceReadout(); },
    params: [
      choices('connect', '访问端口', '443', ['443', '8443']),
      choices('rule', '入站策略', 'allow', [
        ['allow', '允许此客户端'],
        ['deny', '静默丢弃'],
      ]),
      choices('bind', '服务状态', 'nic', [
        ['nic', '监听网卡'],
        ['loop', '仅本机'],
        ['stopped', '已停止'],
      ]),
      choices('service', '服务端口', '443', ['443', '8443']),
    ],
    cases: [
      ['入站策略丢弃', { rule: 'deny' }],
      ['端口不匹配', { service: '8443' }],
      ['仅回环可用', { bind: 'loop' }],
      ['服务已停止', { bind: 'stopped' }],
    ],
    concepts: [
      [
        '云端与主机有不同职责',
        '云平台的入站策略、主机防火墙与应用监听是不同环节。这里将两种过滤合并在一处，只比较来自指定授权客户端的请求。',
      ],
      [
        '看清监听地址',
        '绑定 127.0.0.1 的服务通常只接受本机回环访问。要通过目标网卡访问，服务需要接受发往该地址和端口的请求。某些内部服务本来就适合仅本机使用。',
      ],
      [
        '超时和拒绝有何区别？',
        '模拟器把静默丢弃表现为超时，把没有匹配监听端点表现为 TCP 复位。真实网络中还会有其他可能，排查时请以自己服务器上的配置和日志为准。',
      ],
      [
        '最小权限',
        '只给所需的来源、协议、服务和端口授权，保留可信的管理与恢复渠道。能建立 TCP 连接也不代表 TLS 验证和应用请求一定会成功。这里只处理模拟参数。',
      ],
    ],
    quiz: [
      [
        '只有本机可以使用的测试网站绑定在哪个地址最符合本例？',
        ['127.0.0.1', '192.0.2.20', '默认网关地址'],
        0,
        '127.0.0.1 是 IPv4 回环地址。',
        '回看只在本机内部传送的那种地址。',
      ],
      [
        '入站策略已允许，但 VPS 上服务停了，能看到正常页面吗？',
        ['能，策略会生成页面', '不能，还需要正常监听与应用响应', '一定可以，只要 DNS 正常'],
        1,
        '过滤策略不负责响应应用请求。',
        '策略检查通过后，还有谁负责处理请求？',
      ],
      [
        '本页的静默丢弃表现为什么现象？',
        ['立即返回网页', '证书过期', '等待到超时'],
        2,
        '本例没有收到响应。真实环境中的超时原因还可能是路由或其他问题。',
        '区分收到拒绝报文和始终没有回复。',
      ],
    ],
    task: {
      name: '恢复获授权的服务',
      goal: '保持服务端口 8443，让授权客户端通过 VPS 网卡访问服务，并收到应用的 200 响应。',
      start: { service: '8443', bind: 'loop', rule: 'deny' },
      test: (p) => p.service === '8443' && curr().page,
      hint: '依次检查目标端口、授权客户端的入站策略和服务绑定地址。',
      why: '策略允许已授权来源，服务同时匹配地址和端口，应用才能响应。',
    },
    drill: {
      title: '服务在本机正常，在外部被拒绝',
      slot: 10,
      scenario: 'VPS 内部访问练习服务成功，授权电脑从网卡地址访问失败。',
      evidence: [
        ['入站策略', '允许这台客户端到达 TCP 443。'],
        ['服务状态', '应用在运行。'],
        ['监听表', 'LISTEN 127.0.0.1:443，仅回环。'],
      ],
      options: ['DNS 服务器离线', '服务未监听目标网卡地址', '把 SSH 端口设为 443'],
      right: 1,
      why: '这个服务绑定了回环接口。先确认它是否应该对外服务，只在明确授权的模拟范围内修改监听条件。',
      preset: { bind: 'loop' },
    },
    terms: [
      ['回环地址', '指向自身的特殊地址。常用 127.0.0.1 或 ::1。', 'ssh'],
      ['防火墙', '按规则允许、拒绝或丢弃网络流量的机制。'],
      ['监听', '应用在指定的本机地址和端口上等待通信请求。', 'ssh'],
    ],
  },
].forEach(registerLab);

Object.assign(icons, {
  router:
    '<rect x="2" y="13" width="20" height="8" rx="2"/><path d="M6 17h.5m3 0h.5M5 13V8m14 5V8M7 5q5-5 10 0M10 8q2-2 4 0"/>',
  dual: '<path d="M2 7h19l-4-4m4 14H2l4 4"/><circle cx="8" cy="7" r="3" fill="white"/><circle cx="16" cy="17" r="3" fill="white"/>',
  layers: '<path d="M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  sign: '<path d="M12 2v2m0 6v3m0 6v3M4 4h14l3 3-3 3H4zM20 13H6l-3 3 3 3h14z"/>',
  server:
    '<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h1m-1 11h1"/>',
  moon: '<path d="M21 12A9 9 0 0 1 12 3a9 9 0 1 0 9 9Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
  note: '<path d="M5 2h14v20H5zM2 7h5m-5 5h5m-5 5h5M10 7h5m-5 5h5m-5 5h3"/>',
  undo: '<path d="M4 5v6h6M4 11a8 8 0 1 1 1 6m7-9v5l3 2"/>',
});
