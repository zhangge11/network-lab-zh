// Deterministic simulation. All addresses belong to this teaching model.
const local = '192.168.1.10',
  host = '203.0.113.80',
  wan = '198.51.100.7';
const entry = (nodes, links, metrics, tip) => {
  let ms = 0;
  const m = { nodes, links, metrics, tip, steps: [] };
  m.add = (title, body, trace, cost, route, more = {}) => {
    ms += cost;
    m.steps.push({ title, body, trace, cost, time: ms, route, ...more });
  };
  // Read a step boundary from the model. Seeking backwards must undo every later event.
  m.inspect = (id, index, shell = null) => {
    const history = m.steps.slice(0, Math.max(0, index));
    return m.readDevice(id, history, history.at(-1), shell);
  };
  return m;
};
const n = (id, art, x, y, name, sub, intro) => ({ id, art, x, y, name, sub, intro });
const edge = (id, a, b, label = '', color = 'blue', bend = '') => ({ id, a, b, label, color, bend });
const pc = (x = 13, y = 44, sub = local, art = 'pc') =>
  n(
    'c',
    art,
    x,
    y,
    '你的电脑',
    sub,
    '客户端主动发起访问，浏览器或终端都运行在这里。地址与设备均为示例。',
  );
const web = (x = 87, y = 44, sub = host) =>
  n('w', 'web', x, y, '网站服务器', sub, '服务器上的程序监听指定端口，接收请求并返回网页或数据。');
const net = (x = 50, y = 44) =>
  n(
    'i',
    'cloud',
    x,
    y,
    '互联网',
    '多跳转发',
    '这里把沿途的路由器画成一朵云。它们根据目的 IP 选择下一跳，去程和回程也可能不同。',
  );
function asciiDomain(raw) {
  const d = raw
    .trim()
    .replace(/[。．｡]/g, '.')
    .replace(/\.$/, '');
  if (!d || /[\s:/?#@%<>\\\[\]]/.test(d) || /^\d+(?:\.\d+)*$/.test(d)) return '';
  try {
    return new URL('https://' + d + '/').hostname.toLowerCase();
  } catch {
    return '';
  }
}
function domainError(raw) {
  const d = asciiDomain(raw);
  if (
    !d ||
    d.length > 253 ||
    !d.includes('.') ||
    !d.split('.').every((t) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(t)) ||
    /^\d+$/.test(d.split('.').pop())
  )
    return '请输入完整域名，例如 www.example.com。请去掉协议、端口和路径。';
}
function dnsModel(p) {
  const d = asciiDomain(p.domain),
    tls = p.scheme === 'HTTPS',
    cached = p.dns === 'hit',
    fail = p.dns === 'bad' || d.endsWith('.invalid'),
    port = tls ? 443 : 80;
  const a = entry(
    [
      pc(13, 44),
      n(
        'd',
        'dns',
        49,
        23,
        '递归 DNS',
        '192.0.2.53',
        '接收电脑发来的完整查询。它会先查看缓存，再按需向其他 DNS 服务器问路。',
      ),
      n(
        'a',
        'auth',
        85,
        23,
        '权威 DNS',
        '域名记录',
        '这里代表分层 DNS 查询的另一端。根与顶级域服务器提供转介，最终由负责该区域的权威服务器提供记录。',
      ),
      net(49, 68),
      web(85, 68),
    ],
    [
      edge('q', 'c', 'd', 'DNS 查询'),
      edge('r', 'd', 'a', '迭代查询'),
      edge('u', 'c', 'i', '网页访问', 'green'),
      edge('v', 'i', 'w', p.scheme, 'green'),
    ],
    [
      ['目标地址', fail ? '解析失败' : host],
      ['DNS 用时', !fail && cached ? '0 ms' : fail ? '58 ms' : '60 ms'],
      ['目标端口', p.scheme + ' · ' + port],
    ],
    '先看蓝色的 DNS 查询，再看绿色的网页访问。试着让本机缓存命中，找出消失的步骤。',
  );
  const url = p.scheme.toLowerCase() + '://' + d + '/';
  a.dnsStop = cached && !fail ? 2 : fail ? 4 : 5;
  a.readDevice = (id, history, step) => {
    const hit = cached && !fail;
    const answered = history.length >= a.dnsStop;
    if (id === 'c') {
      const valid = hit || (answered && !fail);
      const elapsed = (step?.time || 0) - (hit || !answered ? 0 : history[a.dnsStop - 1].time);
      const ttl = (hit ? 180 : 300) - Math.floor(elapsed / 1000);
      return [
        ['本机 DNS 缓存 · A 记录', valid ? d + ' → ' + host : '暂无地址记录'],
        ['剩余 TTL', valid ? ttl + ' s' : '—'],
        ['查询结果', !answered ? '等待解析' : fail ? 'NXDOMAIN' : hit ? '本机命中' : '已写入缓存'],
      ];
    }
    if (id === 'd') {
      const phases = ['空闲', '等待查询', '收到查询 · 缓存未命中', '跟随根与顶级域转介',
        fail ? '已返回 NXDOMAIN' : '已取得权威应答', '已向电脑返回地址'];
      return [
        ['查询阶段', hit && answered ? '本机命中 · 无需递归' : phases[hit ? 0 : Math.min(history.length, 5)]],
        ['查询名称', !hit && history.length >= 2 ? 'A · ' + d : '尚未收到查询'],
        ['递归缓存 · A 记录', !hit && !fail && history.length >= 4 ? host + ' · TTL 300 s' : '暂无地址记录'],
      ];
    }
    if (id === 'a') return [
      ['迭代查询', hit || history.length < 3 ? '未收到请求' : history.length === 3 ? '已给出转介' : '已完成'],
      ['权威应答', hit || history.length < 4 ? '未发送' : fail ? 'NXDOMAIN' : d + ' → ' + host],
    ];
    const webSteps = history.slice(a.dnsStop);
    const traffic = webSteps.filter((s) => s.route !== 'c');
    if (id === 'w') return [
      ['监听端口', 'TCP · ' + port],
      ['连接状态', !traffic.length ? '等待连接' : tls && traffic.length >= 2 ? 'TLS 已建立' : 'TCP 已建立'],
      ['HTTP 请求', traffic.length < (tls ? 3 : 2) ? '未收到' : traffic.length === (tls ? 3 : 2) ? '已收到 GET /' : '已返回 HTML'],
    ];
    return [
      ['网站流量', traffic.length ? 'TCP · 目标端口 ' + port : '暂无流量'],
      ['链路保护', !traffic.length ? '尚未连接' : !tls ? 'HTTP 明文' : traffic.length > 1 ? 'TLS 加密' : '等待 TLS 握手'],
    ];
  };
  a.add(
    '浏览器解析网址',
    '浏览器分出协议、主机名和路径。' +
      (/[^\x00-\x7F]/.test(p.domain) ? '国际化域名会先转成 DNS 可用的 ASCII 形式。' : '') +
      '电脑需要先找到 ' +
      d +
      ' 对应的 IP，才能向网站发起连接。',
    url,
    1,
    'c',
  );
  if (cached && !fail)
    a.add(
      '命中本机 DNS 缓存',
      '本机已经有一条尚未过期的记录，可以直接使用对应的 IP。网页本身仍然要重新请求。',
      d + '  →  ' + host + '    TTL 180 s',
      0,
      'c',
    );
  else {
    a.add(
      '查询递归 DNS',
      '本机没有可用记录，向递归解析器询问域名的 IPv4 地址。这里假设递归解析器的缓存也是空的。',
      'A?  ' + d + '  →  192.0.2.53',
      3,
      'q',
    );
    a.add(
      '从根查到顶级域',
      '解析器向根服务器问路，再跟随转介找到顶级域服务器。图中将各级服务器合并展示。',
      '根 (.)  →  .' + d.split('.').pop() + '  →  区域权威服务器',
      32,
      'r',
    );
    if (fail) {
      a.add(
        '域名不存在',
        '解析器返回域名不存在的错误。没有目标 IP，就不会开始建立连接。换用有效示例并把 DNS 改回未缓存。',
        'NXDOMAIN  ·  未连接网站',
        23,
        '-r -q',
        { fail: true },
      );
      return a;
    }
    a.add(
      '权威服务器给出地址',
      '负责该区域的权威服务器返回 A 记录。这里把任意有效示例域名映射到同一台教学服务器。',
      d + '  300  IN  A  ' + host,
      22,
      '-r',
    );
    a.add(
      '电脑收到 IP 地址',
      '递归解析器把结果返回给电脑。TTL 表示这条记录还可以缓存多久，单位为秒。',
      'DNS Answer  ·  ' + host + '   TTL 300 s',
      3,
      '-q',
    );
  }
  a.add(
    'TCP 三次握手',
    '电脑与服务器用三次报文交换确认双方的初始序号和收发状态。这里把握手合成一步，实验 03 可以拆开看。',
    'SYN  →  SYN + ACK  ←  ACK  →    :' + port,
    40,
    'u v -v -u u v',
  );
  if (tls)
    a.add(
      'TLS 建立安全通道',
      '浏览器验证服务器证书和域名，双方协商出会话密钥。这里假设新建 TLS 1.3 连接，验证成功。',
      'TLS 1.3  ·  证书有效  ·  生成流量密钥',
      40,
      'u v -v -u',
      { sealed: true },
    );
  a.add(
    '浏览器请求网页',
    '浏览器请求根路径 / 的 HTML 文档。' +
      (tls ? '这里展示加密前的请求行，沿途看不到正文。' : '使用 HTTP 时，这段内容可被沿途观察。'),
    'GET / HTTP/1.1\nHost: ' + d,
    20,
    'u v',
    { sealed: tls },
  );
  a.add(
    '服务器返回 HTML',
    '服务器处理请求并返回状态码和页面内容。200 表示这次请求成功。',
    'HTTP/1.1 200 OK\nContent-Type: text/html',
    32,
    '-v -u',
    { sealed: tls },
  );
  a.add(
    '解析并加载资源',
    '浏览器边解析 HTML 边构建页面结构（DOM），发现样式表和图片时还会发起请求。这里合并成一次往返。',
    'HTML → DOM    CSS → CSSOM    /style.css  /logo.svg',
    45,
    'u v -v -u',
    { sealed: tls },
  );
  a.add(
    '渲染网页',
    '浏览器计算样式、排版，绘制像素并合成画面。现实中解析、资源下载与绘制可以交错发生。',
    '样式计算  →  布局  →  绘制  →  合成',
    14,
    'c',
    { page: true },
  );
  return a;
}
function v4(s) {
  return (
    /^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/.test(s) && s.split('.').every((t) => +t <= 255)
  );
}
function num(s) {
  return s.split('.').reduce((v, b) => v * 256 + Number(b), 0);
}
function dotted(v) {
  return [24, 16, 8, 0].map((s) => (v >>> s) & 255).join('.');
}
function subnet(ip, prefix) {
  const mask = (0xffffffff << (32 - prefix)) >>> 0,
    start = (num(ip) & mask) >>> 0;
  return {
    mask: dotted(mask),
    start: dotted(start),
    end: dotted(start + 2 ** (32 - prefix) - 1),
    count: 2 ** (32 - prefix) - 2,
  };
}
function ipError(p) {
  let d = p.ip.trim();
  if (!v4(d)) return 'IPv4 应有四段，每段为 0 到 255 的十进制数，例如 192.168.1.30。';
  if (
    d === local ||
    d === '192.168.1.1' ||
    +d.split('.')[0] === 0 ||
    +d.split('.')[0] === 127 ||
    +d.split('.')[0] >= 224
  )
    return '请换一个普通单播目标，避开本机、默认网关、回环和特殊用途地址。';
  const sub = subnet(local, +p.prefix);
  if ([sub.start, sub.end].includes(d))
    return '这个地址是本子网的网络地址或广播地址，请改用可分配给主机的地址。';
}
function ipModel(p) {
  const d = p.ip.trim(),
    pre = +p.prefix,
    sub = subnet(local, pre),
    same = subnet(d, pre).start === sub.start,
    gw = '192.168.1.1',
    nat = p.nat === 'on',
    bad = p.gateway === 'off',
    privateDst = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(d);
  const a = entry(
    [
      pc(12, 45, local + '/' + pre),
      n(
        'g',
        'router',
        42,
        63,
        '默认网关',
        bad ? '未配置' : gw,
        '家用路由器在本地网络上的接口。它可以在不同网络间转发，还能维护 NAT 映射。',
      ),
      n(
        'l',
        'pc',
        68,
        23,
        '同网段设备',
        same ? d : '192.168.1.20',
        '同一子网的设备可以通过本地链路直接通信，通常不需要默认网关。',
      ),
      n(
        'w',
        'web',
        87,
        63,
        '远端设备',
        same ? host : d,
        '图中网关只接入一个模拟公网。跨私网需要额外的路由或隧道。',
      ),
    ],
    [
      edge('direct', 'c', 'l', '局域网直达', 'green'),
      edge('g1', 'c', 'g', '交给网关'),
      edge('g2', 'g', 'w', '路由转发'),
    ],
    [
      ['本机网络', sub.start + '/' + pre],
      ['子网掩码', sub.mask],
      ['可用主机', sub.count.toLocaleString('en-US') + ' 个'],
    ],
    '把目标改成 192.168.2.20，再切换 /24 与 /16。看同一个目标什么时候能在本地直接送达。',
  );
  a.sub = sub;
  a.same = same;
  a.dest = d;
  a.readDevice = (id, history, step) => {
    const mapping = history.find((s) => s.mapping)?.mapping;
    if (id === 'c') return [
      ['本机网络', sub.start + '/' + pre],
      ['目标判断', !step ? '待比较' : same ? '同一子网' : '不同子网'],
      ['下一跳', history.length < 2 ? '待查表' : same ? d + ' · 直连' : bad ? '无默认路由' : gw],
    ];
    if (id === 'l' || id === 'w') {
      const reached = history.some((s) => !s.drop && s.route === (id === 'l' ? 'direct' : 'g2'));
      return [
        ['本轮目标', same === (id === 'l') ? d + ':443' : '未选择本设备'],
        ['请求来源', reached ? mapping ? wan + ':41001' : local + ':53000' : '尚未收到请求'],
      ];
    }
    return [
      ['NAT 映射表 · 内网 ⇄ 出口', mapping || '暂无映射'],
      ['NAT 功能', nat ? '已开启' : '已关闭'],
      ['转发路径', same ? '同网段直达' : bad ? '未配置网关' : privateDst ? '无私网路由' : '公网出口'],
    ];
  };
  a.add(
    '用掩码判断网段',
    '把本机与目标 IP 分别和掩码逐位做“与”运算。两者的网络地址' +
      (same ? '相同，优先走直连路由。' : '不同，查找其他匹配路由。'),
    local + '  →  ' + sub.start + '\n' + d + '  →  ' + subnet(d, pre).start,
    0,
    'c',
  );
  if (same) {
    a.add(
      '查找目标的链路地址',
      '电脑广播询问谁在使用这个 IP，目标通过 ARP 返回自己的 MAC 地址。',
      'ARP  ·  Who has ' + d + '?',
      2,
      'direct -direct',
    );
    a.add(
      '本地直接投递',
      '电脑把帧交给目标设备。即使家里还有无线路由器，数据也不需要通过它的三层网关转发。',
      local + ':53000  →  ' + d + ':443',
      1,
      'direct',
    );
    a.add(
      '收到本地回复',
      '应答也在本地链路完成。此时更改网关或 NAT 不影响这次访问。',
      '局域网往返  ·  没有地址转换',
      1,
      '-direct',
    );
    return a;
  }
  if (bad) {
    a.add(
      '缺少默认路由',
      '目标不在本地，也没有更具体的路由或默认网关。补上网关再试。',
      'Network is unreachable',
      0,
      'c',
      { fail: true },
    );
    return a;
  }
  a.add(
    '选择默认路由',
    '没有更具体的路由，使用默认路由。电脑用 ARP 找的是网关的 MAC，IP 包的目的地址仍是远端。',
    '0.0.0.0/0  via  ' + gw,
    2,
    'g1 -g1',
  );
  a.add(
    '把帧交给网关',
    '链路层目的地是网关，网络层目的地仍是 ' + d + '。路由器将按路由表选择出口。',
    '源 ' + local + ':53000  →  目的 ' + d + ':443',
    1,
    'g1',
  );
  if (privateDst) {
    a.add(
      '没有到另一私网的路由',
      '目标属于不同的私网，本例没有连接两个私网的路由。试试改为 /16（适用于 192.168.2.20），或在实验 06 体验隧道。',
      '无可用的私网下一跳',
      1,
      'g',
      { fail: true },
    );
    return a;
  }
  if (!nat) {
    a.add(
      '公网无法正常回包',
      '网关没有转换本机的私有源地址。这里假设上游没有第二层 NAT，也没有私网回程路由。',
      '源 ' + local + '  ·  上游丢弃',
      5,
      'g2',
      { drop: true, fail: true },
    );
    return a;
  }
  const mapping = local + ':53000  ⇄  ' + wan + ':41001';
  a.add(
    '建立 NAT 映射',
    '网关把私有源 IP 和端口替换为出口 IP 和新端口，并记住对应关系，方便处理回包。',
    mapping,
    1,
    'g',
    { mapping },
  );
  a.add(
    '路由到远端',
    '沿途路由器逐跳选择下一跳。远端看到的源地址是网关的出口地址。',
    wan + ':41001  →  ' + d + ':443',
    25,
    'g2',
  );
  a.add(
    '回复到达公网出口',
    '远端按收到的源地址回复。网关可以根据连接记录找到接收者。',
    d + ':443  →  ' + wan + ':41001',
    25,
    '-g2',
  );
  a.add(
    '反向转换并送达',
    '网关把回包目的 IP 和端口改回本机信息，转交给内网电脑。',
    wan + ':41001  →  ' + local + ':53000',
    1,
    '-g1',
  );
  return a;
}

// Sequence numbers on the wire and the two endpoints' next sequence numbers
// are different. A dropped segment consumes send space but cannot advance RCV.NXT.
function transportState(id, history, tcp, good, port) {
  if (id === 'i') {
    const transit = history.filter((s) => s.route === 'x y' || s.route === '-y -x');
    const last = transit.at(-1);
    return [
      ['最近方向', !last ? '暂无流量' : last.route === 'x y' ? '客户端 → 服务端' : '服务端 → 客户端'],
      ['经过的报文', transit.length + ' 个'],
      ['丢失报文', transit.filter((s) => s.drop).length + ' 个'],
    ];
  }
  const client = id === 'c';
  if (!tcp) {
    const sent = history.filter((s) => s.route === 'x y').length;
    const received = history.filter((s) => s.received).length;
    return [
      ['UDP 状态', '无连接 · 无 Seq/Ack'],
      [client ? '已发送' : '已交付', (client ? sent : received) + ' 个数据报'],
      ['目标端口', port + (good ? ' · 已绑定' : ' · 未绑定')],
    ];
  }
  let state = client || !good ? 'CLOSED' : 'LISTEN';
  let seq = null, ack = null, last;
  for (const s of history) {
    if (s.states) state = s.states[client ? 0 : 1];
    if (state === 'SYN_RECEIVED' && seq === null) seq = 800;
    if (!s.segment) continue;
    const seg = s.segment;
    const sending = client === (s.route === 'x y');
    const next = seg.seq + seg.length;
    if (sending) {
      last = seg;
      seq = next;
    } else if (!s.drop && state !== 'CLOSED') ack = next;
  }
  const active = state !== 'CLOSED' && state !== 'LISTEN';
  return [
    ['TCP 状态 · ' + (client ? '客户端' : '服务端'), state],
    ['下一发送 Seq / 期望接收 Ack', 'Seq=' + (active ? seq ?? '—' : '—') + '  Ack=' + (active ? ack ?? '—' : '—')],
    ['最近发出', last ? segmentText(last) : '尚未发报文'],
  ];
}
function segmentText(seg) {
  return seg.flags + '  Seq=' + seg.seq + (seg.ack == null ? '' : '  Ack=' + seg.ack);
}
function transport(p) {
  const tcp = p.proto === 'TCP',
    port = +p.port,
    good = port === 9000,
    loss = p.loss === 'yes',
    size = +p.segments;
  const a = entry(
    [
      pc(13, 42, local + ':51024'),
      net(50, 42),
      n(
        'w',
        'web',
        87,
        42,
        '接收程序',
        host + ':9000',
        '本例在服务端同时开有 TCP 和 UDP 的 9000 号回显服务，其他端口都没有服务。',
      ),
    ],
    [edge('x', 'c', 'i', p.proto + ' · 51024'), edge('y', 'i', 'w', '目标端口 ' + port)],
    [
      ['传输协议', p.proto],
      ['数据到达', !good ? '0 / ' + size : size - (!tcp && loss ? 1 : 0) + ' / ' + size],
      ['重传', tcp && loss && good ? '1 次' : '0 次'],
    ],
    '改用 UDP 并丢弃第 2 包，比较最终到达的数据量。也可以换一个目标端口，看接收程序会不会响应。',
  );
  const out = 'x y',
    back = '-y -x';
  const segment = (flags, seq, ack, length = 0) => ({ flags, seq, ack, length });
  a.readDevice = (id, history) => transportState(id, history, tcp, good, port);
  if (tcp)
    a.add(
      '第一次握手 · SYN',
      '客户端选择起始序号 100，向服务器请求建立连接。SYN 自身占用一个序号。',
      'SYN    Seq=100    51024 → ' + port,
      25,
      out,
      { segment: segment('SYN', 100, null, 1), states: ['SYN_SENT', good ? 'SYN_RECEIVED' : 'CLOSED'] },
    );
  if (!good) {
    if (!tcp)
      a.add(
        '发出数据报',
        'UDP 不必先与对端握手，客户端直接发送第一份数据。',
        'UDP    51024 → ' + port,
        25,
        out,
      );
    a.add(
      '端口没有程序监听',
      tcp
        ? '主机可达，但目标端口没有服务。此例服务器主动拒绝连接，改回 9000 再试。'
        : 'UDP 数据报没有接收者。这里假设目标主机发回 ICMP 端口不可达消息，实际也可能静默丢弃。',
      tcp ? 'RST + ACK    Ack=101' : 'ICMP  ·  Port unreachable',
      25,
      back,
      { fail: true, segment: tcp ? segment('RST + ACK', 0, 101) : null, states: ['CLOSED', 'CLOSED'] },
    );
    return a;
  }
  if (tcp) {
    a.add(
      '第二次握手 · SYN + ACK',
      '服务器确认客户端的 SYN，并告诉客户端自己的初始序号 800。Ack 表示下一次期望收到的序号。',
      'SYN, ACK    Seq=800   Ack=101',
      25,
      back,
      { segment: segment('SYN + ACK', 800, 101, 1), states: ['ESTABLISHED', 'SYN_RECEIVED'] },
    );
    a.add(
      '第三次握手 · ACK',
      '客户端确认服务器的 SYN。服务端收到确认后，双方都可以发送数据。单纯的 ACK 不占序号。',
      'ACK    Seq=101   Ack=801    ESTABLISHED',
      25,
      out,
      { segment: segment('ACK', 101, 801), states: ['ESTABLISHED', 'ESTABLISHED'] },
    );
  }
  for (let i = 1; i <= size; i++) {
    const data = tcp ? segment('DATA', 101 + (i - 1) * 100, 801, 100) : null;
    const trace = tcp
      ? 'Seq=' + data.seq + '   Ack=801   Len=100'
      : 'UDP   51024 → 9000    数据 100 B';
    if (i === 2 && loss) {
      const beforeLoss = 12, rto = 1000;
      a.add(
        '第 2 包在途中丢失',
        tcp
          ? '链路丢了一段数据，接收方无法确认它。此例让发送方等待重传计时器到期。'
          : 'UDP 本身不会等待确认或补发，应用程序可能只收到不完整的内容。',
        trace + '    ×',
        beforeLoss,
        out,
        { drop: true, missing: i, segment: data },
      );
      if (!tcp) continue;
      a.add(
        '重传计时器到期',
        '示例发送方等不到确认，再用相同序号重发这一段。真实 TCP 也可能根据重复确认等信号提前重传。',
        'RTO    计时示意 ' + rto + ' ms',
        rto - beforeLoss,
        'c',
        { rto },
      );
    }
    a.add(
      i === 2 && loss ? '重传第 2 段' : '发送第 ' + i + (tcp ? ' 段' : ' 个数据报'),
      tcp
        ? '按字节编号，每段带 100 字节数据。为了便于观察，此例每发一段就等待一次确认。'
        : '每份数据报独立投递，UDP 自身不保证顺序和到达，也不提供传输层确认。',
      trace,
      25,
      out,
      { received: i, retry: i === 2 && loss, segment: data },
    );
    if (tcp)
      a.add(
        '确认第 ' + i + ' 段',
        '接收方发回累计确认，表示已经连续收到序号 ' + (100 + i * 100) + ' 为止的所有字节。',
        'ACK    Seq=801   Ack=' + (101 + i * 100),
        25,
        back,
        { segment: segment('ACK', 801, 101 + i * 100) },
      );
  }
  if (!tcp) {
    a.add(
      '结束发送',
      'UDP 没有 TCP 式挥手。' +
        (loss
          ? '第 2 份数据缺失，若需要补发，要由上层协议处理。'
          : '接收方这次收到了全部数据报，下一次未必如此。'),
      '接收 ' + (size - (loss ? 1 : 0)) * 100 + ' B    无自动重传',
      0,
      'w',
    );
    return a;
  }
  const end = 101 + size * 100;
  a.add(
    '第一次挥手 · FIN',
    '客户端没有更多数据要发了，先关闭自己的发送方向。此时仍可接收。',
    'FIN, ACK    Seq=' + end + '   Ack=801',
    25,
    out,
    { segment: segment('FIN + ACK', end, 801, 1), states: ['FIN_WAIT_1', 'CLOSE_WAIT'] },
  );
  a.add(
    '第二次挥手 · ACK',
    '服务器确认这个 FIN。客户端到服务器的发送方向已经关闭。',
    'ACK    Seq=801   Ack=' + (end + 1),
    25,
    back,
    { segment: segment('ACK', 801, end + 1), states: ['FIN_WAIT_2', 'CLOSE_WAIT'] },
  );
  a.add(
    '第三次挥手 · FIN',
    '服务器也发送完毕，通知客户端关闭另一个方向。中间两次报文有时可以合并。',
    'FIN, ACK    Seq=801   Ack=' + (end + 1),
    25,
    back,
    { segment: segment('FIN + ACK', 801, end + 1, 1), states: ['FIN_WAIT_2', 'LAST_ACK'] },
  );
  a.add(
    '第四次挥手 · ACK',
    '客户端发出最后的确认，进入 TIME_WAIT，以便必要时再次确认。这里不再演示等待期。',
    'ACK    Seq=' + (end + 1) + '   Ack=802    TIME_WAIT',
    25,
    out,
    { segment: segment('ACK', end + 1, 802), states: ['TIME_WAIT', 'CLOSED'] },
  );
  return a;
}
function secure(p) {
  const tls = p.scheme === 'HTTPS',
    fail = tls && p.cert !== 'ok',
    post = p.method === 'POST',
    body = post ? 'color=blue' : '',
    req =
      p.method +
      ' /note' +
      (post ? '' : '?color=blue') +
      ' HTTP/1.1\nHost: study.example' +
      (post ? '\nContent-Length: 10\n\n' + body : ''),
    res = 'HTTP/1.1 200 OK\n\n' + (post ? 'Saved' : 'Blue notebook');
  const a = entry(
    [
      pc(13, 43, '浏览器'),
      n(
        'i',
        'eye',
        50,
        43,
        '途中观察点',
        '只读视角',
        '在链路中间观察经过的数据。模拟器不读取真实网络流量，密文只用图形表示。',
      ),
      web(87, 43, host + ':' + (tls ? 443 : 80)),
    ],
    [
      edge('x', 'c', 'i', tls ? 'TLS 保护' : '明文传送', tls ? 'green' : 'blue'),
      edge('y', 'i', 'w', 'TCP / ' + (tls ? 443 : 80), tls ? 'green' : 'blue'),
    ],
    [
      ['传输方式', p.scheme],
      ['证书验证', !tls ? '不使用' : fail ? '失败' : '通过'],
      ['HTTP 内容', fail ? '未发送' : tls ? '途中不可读' : '途中可读'],
    ],
    '切换观察位置，看浏览器、沿途设备和网站能读到哪些内容。试试证书过期时，浏览器还会发送请求吗？',
  );
  a.certStep = tls ? 4 : 0;
  a.readDevice = (id, history, step) => {
    const hasRequest = history.some((s) => s.wire);
    const protectedData = tls && history.length >= a.certStep && !step?.fail;
    if (id === 'i') return [
      ['可见的传输信息', step ? host + ':' + (tls ? 443 : 80) : '等待连接'],
      ['域名', tls && history.length >= 2 ? 'ClientHello · study.example' :
        !tls && hasRequest ? 'Host · study.example' : '尚未观察到'],
      ['HTTP 内容', !hasRequest ? '暂无应用数据' : tls ? '已加密 · 正文不可读' : '明文 · 可读取'],
    ];
    const handshake = !tls ? '未启用 TLS' : step?.fail ? '验证失败 · 已中止' :
      protectedData ? 'TLS 1.3 · 应用密钥就绪' :
      history.length === 3 ? '已交换握手密钥' : history.length === 2 ? '已发出 ClientHello' : '等待握手';
    return [
      ['安全通道', handshake],
      [id === 'c' ? '服务器身份' : '证书发送', !tls ? '不使用证书' : history.length < 3 ? '等待中' :
        id === 'w' ? '已加密发送' : step?.fail ? step.title : protectedData ? '已验证' : '待验证'],
      ['应用层', step?.page ? 'HTTP 200 OK' : hasRequest ? p.method + ' /note' : '尚无请求'],
    ];
  };
  a.add(
    '建立 TCP 连接',
    '先建立可靠的传输通道。TCP 本身不为应用内容加密。这里使用 HTTP/1.1。',
    'TCP  ·  ' + host + ':' + (tls ? 443 : 80),
    36,
    'x y -y -x x y',
  );
  if (tls) {
    a.add(
      '客户端问候',
      '浏览器给出支持的 TLS 版本、算法选项与临时密钥共享信息。此例没有使用加密客户端问候，域名可能可见。',
      'ClientHello   ·   TLS 1.3   ·   study.example',
      18,
      'x y',
    );
    a.add(
      '服务器问候与证书',
      '双方通过密钥协商各自得到握手密钥。服务器在 TLS 1.3 中加密发送证书和签名，证明自己持有对应私钥。',
      'ServerHello  →  加密的证书、签名与 Finished',
      18,
      '-y -x',
      { sealed: true },
    );
    if (fail) {
      a.add(
        p.cert === 'expired' ? '证书已经过期' : '证书域名不匹配',
        '浏览器无法确认服务器身份，在发送 HTTP 请求前停止。检查时间、访问的域名和服务端证书，不要忽略警告。',
        p.cert === 'expired' ? '证书有效期检查失败' : '期望 study.example，证书签给 other.example',
        1,
        'c',
        { fail: true },
      );
      return a;
    }
    a.add(
      '验证身份并完成握手',
      '浏览器验证可信链、有效期、域名和握手签名等。双方派生应用流量密钥，用对称加密保护后续内容。',
      '验证通过   ·   Finished  →  应用流量密钥就绪',
      1,
      'c',
      { sealed: true },
    );
  }
  a.add(
    '发送 ' + p.method + ' 请求',
    post
      ? '参数放在消息体中。POST 只描述请求方式，本身不提供保密性。'
      : '这里把参数放在网址的查询字符串里。HTTPS 保护传输中的路径和查询参数，但浏览器和网站仍看得到。',
    req,
    18,
    'x y',
    { sealed: tls, wire: req },
  );
  a.add(
    '网站处理请求',
    tls
      ? '服务端校验并解密消息，再交给网站程序。途中被篡改的数据无法通过完整性校验。'
      : '网站直接读取明文。沿途也能读到相同内容。',
    req,
    12,
    'w',
    { wire: req, sealed: tls },
  );
  a.add(
    '返回 HTTP 响应',
    '服务器给出状态码 200 和正文。' +
      (tls
        ? '途中只能看见受保护的记录与部分元数据，浏览器收到后解密。'
        : '即使内容放在响应体内，仍是明文传输。'),
    res,
    18,
    '-y -x',
    { wire: res, sealed: tls, page: true },
  );
  return a;
}

function speedModel(p) {
  const rtt = Number(p.delay),
    bw = Number(p.rate),
    loss = Number(p.drop),
    busy = Number(p.busy) / 100;
  const free = bw * (1 - busy),
    queue = Math.round(200 * busy * busy),
    loaded = rtt + queue,
    cap = 8000 / loaded;
  const goal = Math.min(free, cap) * (1 - loss / 100);
  const samples = Array.from(
    { length: 8 },
    (_, i) => goal * [0.42, 0.76, 0.95, 1, 0.96, 1, 0.99, 1][i],
  );
  const total = samples.reduce((x, y) => x + y, 0) / 8;
  const a = entry(
    [
      pc(13, 31, '测速客户端'),
      n(
        'g',
        'router',
        50,
        31,
        '瓶颈链路',
        free.toFixed(1) + ' Mbps 可用',
        '最窄的一段链路限制整条路径。本例中其他流量占用部分带宽，还会增加等待。',
      ),
      n(
        'w',
        'web',
        87,
        31,
        '测速服务器',
        '持续发送数据',
        '假设测试服务器的能力足够大，从这里向电脑下载模拟数据。',
      ),
    ],
    [edge('x', 'c', 'g', '往返 ' + rtt + ' ms'), edge('y', 'g', 'w', bw + ' Mbps', 'green')],
    [
      ['受载 RTT', loaded + ' ms'],
      ['平均有效速率', total.toFixed(2) + ' Mbps'],
      ['有效下载量', total.toFixed(2) + ' MB'],
    ],
    '保持带宽不变，提高其他流量占比。比较两轮的受载延迟和平均速率，看看为什么高带宽也会卡顿。',
  );
  a.samples = samples;
  a.peak = goal;
  a.total = total;
  a.queue = queue;
  a.capacity = { free, cap, loaded, bdp: (free * loaded) / 8000 };
  a.readDevice = (id, history, step) => [
    ['链路状态', !step ? '等待开始' : history.length === 1 ? '测量基础 RTT' : '受载 RTT ' + loaded + ' ms'],
    ['当前采样', step?.sample ? step.sample + ' / 8 · ' + samples[step.sample - 1].toFixed(2) + ' Mbps' : '尚未采样'],
    [id === 'g' ? '排队延迟' : '累计下载', id === 'g' ? (history.length >= 2 ? queue : 0) + ' ms' :
      (samples.slice(0, step?.sample || 0).reduce((sum, v) => sum + v, 0) / 8).toFixed(2) + ' MB'],
  ];
  a.add(
    '测量基础延迟',
    '先发送一个很小的探测消息，记录收到回复需要多久。这里显示往返延迟 RTT，不是单程耗时。',
    '空闲 RTT = ' + rtt + ' ms',
    rtt,
    'x y -y -x',
  );
  a.add(
    '启动下载并观察排队',
    '链路开始承载流量。其他流量占了 ' +
      p.busy +
      '% 的标称带宽，排队额外增加了 ' +
      queue +
      ' ms 的往返延迟。',
    '可用容量 ' + free.toFixed(2) + ' Mbps   ·   窗口上限 ' + cap.toFixed(2) + ' Mbps',
    loaded,
    'x y',
  );
  let mb = 0;
  samples.forEach((v, i) => {
    mb += v / 8;
    const observations = [
      '刚开始传输，发送方还在逐渐增加发送量。',
      '模拟发送窗口逐步打开，速度接近瓶颈上限。',
      '每秒收到的有效字节数乘以 8，可换算为每秒传送的比特数。',
      '带宽、可用窗口和往返时间共同限制传输速度。',
      '丢失或重传会占用容量。这里用一个固定比例近似损失。',
      '相同带宽下，排队会让网页交互变慢。',
      '测速要看一段时间内实际接收的数据，峰值只代表短时表现。',
      '统计 8 秒内收到的有效数据，除以时长。此处 1 MB = 8 Mb，平均 Mbps 的数值恰好等于总 MB 数。',
    ];
    a.add(
      i === 7 ? '计算平均下载速率' : '采样 · 第 ' + (i + 1) + ' 秒',
      observations[i],
      '本秒 ' +
        v.toFixed(2) +
        ' Mbps    累计 ' +
        mb.toFixed(2) +
        ' MB' +
        (i === 7 ? '\n平均 ' + total.toFixed(2) + ' Mbps  ≈  ' + (total / 8).toFixed(2) + ' MB/s' : ''),
      1000,
      '-y -x',
      { sample: i + 1 },
    );
  });
  return a;
}
function vpnModel(p) {
  const inner = p.target === 'private',
    tunnel = p.mode === 'full' || (inner && p.mode === 'split'),
    permitted = p.access === 'yes',
    dst = inner ? '10.8.0.9' : host;
  const a = entry(
    [
      pc(12, 44, tunnel ? '10.8.0.2' : local),
      n(
        'v',
        'vps',
        48,
        23,
        'VPS 网关',
        '10.8.0.1',
        '这台虚拟专用服务器运行了 VPN 程序，公网入口是 198.51.100.7，虚拟网卡地址为 10.8.0.1。VPS 也可以只运行普通网站。',
      ),
      n(
        'l',
        'shell',
        86,
        23,
        '私网服务',
        '10.8.0.9',
        '实验中仅与 VPS 的私网相连，且只对已授权的虚拟客户端开放。',
      ),
      net(48, 68),
      web(86, 68),
    ],
    [
      edge('t', 'c', 'v', '加密隧道'),
      edge('p', 'v', 'l', '虚拟网络'),
      edge('d', 'c', 'i', '本地出口', 'green'),
      edge('w', 'i', 'w', '公网网站', 'green'),
      edge('e', 'v', 'w', '', 'green', 'elbow'),
    ],
    [
      ['目标地址', dst],
      ['路由选择', tunnel ? 'VPN 隧道' : '本地出口'],
      ['出口地址', inner ? '私网目标' : tunnel ? wan : '192.0.2.8'],
    ],
    '先用分流模式访问私网服务，再切换到公网网站，观察哪些数据经过 VPS。全隧道模式会怎样？',
  );
  a.readDevice = (id, history, step) => {
    const up = history.some((s) => s.route === 't -t');
    const unpacked = history.some((s) => s.route === 'v');
    const sent = history.some((s) => ['p', 'e', 'd w'].includes(s.route));
    const tunnelState = !tunnel ? '本次不经过隧道' : up ? '已连接 · 10.8.0.2' : '尚未建立';
    if (id === 'c') return [
      ['本次选路', !step ? '尚未选择' : tunnel ? '虚拟接口 vpn0' : inner ? '缺少私网路由' : '本地出口'],
      ['VPN 会话', tunnelState],
      ['收到回复', sent && step === a.steps.at(-1) ? '已收到 ' + dst + ' 的回复' : '暂无回复'],
    ];
    if (id === 'v') return [
      ['VPN 会话', tunnelState],
      ['内层目的地', unpacked ? dst : '尚未解封装'],
      ['转发状态', sent && up ? inner ? '已送往私网' : '出口 NAT · ' + wan :
        up && step.fail ? '策略拒绝' : '等待转发'],
    ];
    const reached = sent && (id === 'l' ? inner : id === 'w' && !inner);
    if (id === 'i') return [
      ['本地公网出口', !tunnel && sent ? '192.0.2.8' : '暂无直连网站流量'],
      ['传输保护', !tunnel && sent ? 'HTTPS' : up ? '走 VPN 逻辑链路' : '等待数据'],
    ];
    return [
      ['请求状态', reached ? '已收到请求' : '等待访问'],
      ['可见来源', !reached ? '—' : inner ? '10.8.0.2' : tunnel ? wan : '192.0.2.8'],
    ];
  };
  a.add(
    '选择目的地址',
    '路由表会根据目标选择路径。' +
      (p.mode === 'direct'
        ? '当前没有虚拟接口。'
        : p.mode === 'split'
          ? '只有发往 10.8.0.0/24 的数据交给虚拟接口。'
          : '默认流量交给虚拟接口，通向 VPN 入口本身的路径仍走原有网络。'),
    dst + ' → ' + (tunnel ? '虚拟接口 vpn0' : '本地默认路由'),
    1,
    'c',
  );
  if (!tunnel && inner) {
    a.add(
      '缺少私网路径',
      '本机没有到实验私网的路由，互联网也不负责转发这个私网地址。启用已授权的隧道后再试。',
      '10.8.0.0/24  ·  不可达',
      0,
      'c',
      { fail: true },
    );
    return a;
  }
  if (!tunnel) {
    a.add(
      '从本地访问网站',
      '这条连接从本地网络直接去公网网站，不经过 VPN 网关。网站看到本地公网出口。',
      '192.0.2.8  →  ' + host,
      23,
      'd w',
      { sealed: true },
    );
    a.add(
      '收到网站回复',
      '网站使用独立的 HTTPS 保护内容。网络中是否经过 VPN，与网站是否使用 HTTPS 是两个问题。',
      'HTTPS  ·  网站可见来源 192.0.2.8',
      23,
      '-w -d',
      { sealed: true, page: true },
    );
    return a;
  }
  a.add(
    '连接 VPS 上的 VPN 服务',
    'VPN 服务运行在 VPS 里。通过底层公网到达入口，并让双方确认对端身份。',
    '公网入口  ' + wan + '    虚拟地址  10.8.0.2',
    32,
    't -t',
    { sealed: true },
  );
  a.add(
    '封装并加密原始数据包',
    '原包目的地是最终服务。它被保护后放进外层数据包，外层先送到 VPS。蓝线是一条经过真实互联网的逻辑通道。',
    '内层 10.8.0.2 → ' + dst + '\n外层 192.0.2.8 → ' + wan,
    16,
    't',
    { sealed: true },
  );
  a.add(
    'VPS 解封装并查路由',
    '隧道在 VPS 终止。网关取出内层包，按最终目的地址查找路由，并检查访问权限。',
    '内层目标  ' + dst,
    1,
    'v',
  );
  if (inner && !permitted) {
    a.add(
      '私网访问被拒绝',
      '隧道已经连通，但策略没有允许这个客户端访问目标服务。在模拟器中切换私网权限再观察。',
      '访问策略  ·  拒绝 10.8.0.2',
      1,
      'v',
      { fail: true },
    );
    return a;
  }
  a.add(
    inner ? '转发至私网服务' : '通过 VPS 出口访问网站',
    inner
      ? '授权通过后，VPS 将包交给连接在虚拟网络上的服务器。'
      : '这里假设 VPS 提供出口 NAT。VPN 本身只保护到网关这一程，独立的 HTTPS 继续保护到网站。',
    inner ? '10.8.0.2 → 10.8.0.9' : wan + ' → ' + host,
    inner ? 3 : 20,
    inner ? 'p' : 'e',
    { sealed: !inner },
  );
  a.add(
    '回复沿隧道返回',
    '回复先回到网关，再通过隧道送回客户端。' +
      (inner ? '无需为这台私网服务配置直接的公网入口。' : '额外绕经网关会改变路径与延迟。'),
    dst + '  →  VPS  →  10.8.0.2',
    inner ? 19 : 36,
    inner ? '-p -t' : '-e -t',
    { sealed: true, page: !inner },
  );
  return a;
}
function sshModel(p) {
  const badPort = +p.port !== 22,
    badKey = p.identity === 'changed',
    denied = p.key === 'no';
  const a = entry(
    [
      pc(13, 42, '本地终端', 'shell'),
      n(
        'i',
        'lock',
        50,
        42,
        'SSH 会话',
        '加密通道',
        '这把锁代表 SSH 的安全会话，实际两端是电脑上的 SSH 客户端与 Linux 上的 sshd 服务。',
      ),
      n(
        'w',
        'vps',
        87,
        42,
        'Linux VPS',
        '192.0.2.20',
        'Linux 是操作系统，sshd 是它运行的一项远程登录服务。此例只在 TCP 22 端口监听。',
      ),
    ],
    [edge('x', 'c', 'i', 'SSH 客户端'), edge('y', 'i', 'w', 'TCP / ' + p.port, 'green')],
    [
      ['登录用户', 'student'],
      ['主机校验', badPort ? '未开始' : badKey ? '不匹配' : '匹配'],
      ['用户认证', badPort || badKey ? '未开始' : denied ? '未通过' : '公钥认证'],
    ],
    '先模拟登录，在下方终端里试试 whoami 和 pwd。再改变主机指纹，观察连接何时中止。',
  );
  a.readDevice = (id, history, step, shell) => {
    const transport = history.length < 2 ? '等待连接' : badPort ? 'TCP 连接被拒绝' :
      step.fail ? '连接已中止' : step.sealed ? 'SSH 加密已启用' : 'TCP 已建立';
    const fields = [
      [id === 'w' ? 'sshd 监听' : '连接目标', '192.0.2.20:' + (id === 'w' ? 22 : p.port)],
      ['连接状态', shell?.exited ? 'SSH 会话已关闭' : transport],
      ['主机身份', history.length < 3 ? '尚未核对' : badKey ? '指纹不匹配' : '指纹匹配'],
      ['用户认证', history.length < 5 ? '未开始' : step.login ? 'student · 认证通过' :
        step.fail ? '公钥未获授权' : '等待确认'],
    ];
    if (id === 'w' && shell && !shell.exited) fields.push(['终端工作目录', shell.cwd]);
    return fields;
  };
  a.add(
    '解析登录命令',
    'ssh 启动客户端，student 是远端账户，@ 后是服务器地址。-p 指定服务器端口。这里只解析示例。',
    'ssh -p ' + p.port + ' student@192.0.2.20',
    1,
    'c',
  );
  if (badPort) {
    a.add(
      '连接被拒绝',
      '这台模拟服务器只有 TCP 22 端口在监听 SSH。此例其他端口主动拒绝连接，还没进入身份验证。',
      'Connection refused',
      40,
      'x y -y -x',
      { fail: true },
    );
    return a;
  }
  a.add(
    '连接 SSH 服务',
    '客户端连到 sshd，在 TCP 上协商 SSH 版本和算法。远端命令行还没有打开。',
    'TCP 22  ·  SSH-2.0  ·  协商算法',
    40,
    'x y -y -x',
  );
  a.add(
    '核对主机指纹',
    '服务器用主机密钥证明身份。首次连接要通过可信的独立渠道核对指纹，此处已有模拟可信记录。',
    '可信记录  LAB-72A9\n本次指纹  ' + (badKey ? 'LAB-33BF' : 'LAB-72A9') + '   （教学代号）',
    40,
    '-y -x',
  );
  if (badKey) {
    a.add(
      '主机身份发生变化',
      '停止连接，先通过服务商控制台等可信渠道核实是否重装或更换过密钥。不要忽略告警或盲目删除记录。',
      'REMOTE HOST IDENTIFICATION HAS CHANGED!',
      1,
      'c',
      { fail: true },
    );
    return a;
  }
  a.add(
    '确认加密通道',
    '主机身份核对成功，双方使用协商得到的密钥保护接下来的认证与会话。',
    '主机验证通过  ·  SSH 加密启用',
    2,
    'i',
    { sealed: true },
  );
  a.add(
    '证明用户身份',
    '客户端用本机私钥签名，服务器用已授权公钥验证。私钥留在本机。这里用预设结果模拟，不需要任何真实密钥。',
    'student  ·  publickey',
    20,
    'x y',
    { sealed: true },
  );
  if (denied) {
    a.add(
      '公钥未获授权',
      '主机验证已通过，但服务器不接受此账户的公钥。需要管理员为正确账户授权。',
      'Permission denied (publickey).',
      20,
      '-y -x',
      { fail: true, sealed: true },
    );
    return a;
  }
  a.add(
    '登录 Linux 主机',
    '模拟终端已经打开。在下方输入 whoami 确认当前用户，再用 pwd 确认工作目录，最后用 exit 退出。',
    'student@lab-vps:~$',
    20,
    '-y -x',
    { login: true, sealed: true },
  );
  return a;
}
