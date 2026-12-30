const field = (id, label, type, value, opts = [], extra = {}) => ({
  id,
  label,
  type,
  value,
  opts,
  ...extra,
});
const scheme = () => field('scheme', '访问协议', 'seg', 'HTTPS', ['HTTP', 'HTTPS']);
const choices = (id, label, value, opts) => field(id, label, 'select', value, opts);
const seg = (id, label, value, opts) => field(id, label, 'seg', value, opts);
const range = (id, label, value, min, max, step, unit) =>
  field(id, label, 'range', value, [], { min, max, step, unit });

// The append order is the v1/v2 progress format. All cross-lesson links use IDs.
const labs = [];
const lessonIndex = new Map();
const courseGroups = ['basic', 'advanced'];
const definitions = [];
const branchPositions = { c: [50, 18], d: [22, 46], a: [22, 78], i: [78, 46], w: [78, 78] };
function registerLab(lesson) {
  const { id, group, task } = lesson;
  if (!/^[a-z][a-z0-9-]*$/.test(id || '') || lessonIndex.has(id) ||
      !courseGroups.includes(group) || !task || typeof lesson.model !== 'function')
    throw new Error('Invalid or duplicate lesson: ' + id);
  lessonIndex.set(id, labs.length);
  labs.push({
    layout: {},
    isDisabled: () => false,
    readMetrics(model, idx, params, step = model.steps[idx - 1]) {
      const values = model.metrics.map((row) => [...row]);
      if (this.measure) {
        const seen = model.steps.slice(0, idx);
        if (idx) seen[idx - 1] = step;
        const has = (key) => seen.some((event) => event[key]);
        this.measure(values, { model, idx, params, step, seen, has });
      }
      return values;
    },
    renderExtra: ({ panel }) => { panel.innerHTML = ''; },
    ...lesson,
  });
  for (const [term, description, ...related] of lesson.terms || [])
    definitions.push([term, description, id, ...related]);
}


[
  {
    id: 'dns', group: 'basic',
    name: '从域名到网页',
    icon: 'globe',
    desc: '输入一个域名，跟随数据包，看看浏览器如何一步步加载出网页。',
    model: dnsModel,
    layout: { mobile: branchPositions },
    measure(values, { model, idx, step }) {
      if (idx < model.dnsStop) {
        values[0][1] = '等待解析';
        values[1][1] = idx > 1 ? step.time - 1 + ' ms' : '—';
      }
    },
    params: [
      field('domain', '目标域名', 'text', 'www.example.com', [], { icon: 'globe', max: 253 }),
      choices('dns', 'DNS 状态', 'cold', [
        ['cold', '未缓存'],
        ['hit', '本机已缓存'],
        ['bad', '解析失败'],
      ]),
      scheme(),
    ],
    validate: (p) => domainError(p.domain),
    cases: [
      ['命中 DNS 缓存', { dns: 'hit' }],
      ['模拟解析失败', { dns: 'bad' }],
      ['改用 HTTP', { scheme: 'HTTP' }],
    ],
    concepts: [
      [
        '域名是给人看的，IP 用来寻址',
        '输入网址后，浏览器识别访问协议、域名与资源路径。DNS 像分层的通讯录，A 记录指向 IPv4 地址，AAAA 记录指向 IPv6 地址。一个域名可能对应多个地址。',
      ],
      [
        '谁去问各级 DNS？',
        '浏览器和操作系统先找自己的缓存。未命中时，本机通常请递归解析器给出答案。若它也没有缓存，就按转介依次询问根、顶级域、区域权威服务器。命中缓存只省下解析时间。',
      ],
      [
        '浏览器怎样画出网页？',
        '本例通过 TCP 建立连接，用 TLS 保护 HTTPS，再用 HTTP 获取内容。浏览器解析 HTML 的结构和 CSS 的样式，计算每个元素的位置并绘制。脚本还能修改页面。',
      ],
      [
        '这个实验简化了什么？',
        '所有有效域名只映射到教学地址，不查询真实 DNS。每轮使用全新连接，同一轮合并部分报文，不考虑网页缓存、连接复用与重定向。HTTP/3 还可走基于 UDP 的 QUIC。选择的缓存状态是每轮起始条件。',
      ],
    ],
    quiz: [
      [
        '浏览器知道域名，但本机没有地址记录。通常先请谁查询？',
        ['网页服务器', '递归 DNS 解析器', '显示器'],
        1,
        '递归解析器替客户端查找记录，最终提供地址或错误。',
        '先找负责替本机查询域名的角色。',
      ],
      [
        '本机 DNS 缓存命中时，本例中哪个步骤仍要做？',
        ['询问根服务器', '询问权威服务器', '向网站请求网页'],
        2,
        'DNS 缓存保存的是解析结果，页面内容仍需获取。',
        '想想 DNS 缓存里存的是地址，还是网页内容。',
      ],
      [
        '已收到 HTML，接下来谁计算页面布局并绘制？',
        ['浏览器', '路由器', 'DNS 服务器'],
        0,
        '浏览器会解析文档与样式，完成布局、绘制和合成。',
        '回想 HTML 到达后，哪个程序在屏幕上显示页面。',
      ],
    ],
    task: {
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
    drill: {
      title: '网址打不开，地址能用',
      slot: 0,
      scenario: '同一台模拟电脑中，访问域名失败，按已知 IP 连接同一测试服务时 TCP 可以建立。',
      evidence: [
        ['本机配置', '地址和网关均正常，另一网站可用。'],
        ['解析日志', 'study.example  →  NXDOMAIN'],
        ['网站日志', '按域名访问时没有收到连接请求。'],
      ],
      options: ['域名记录或主机名有问题', '带宽不足', '浏览器无法绘制 CSS'],
      right: 0,
      why: '域名查询阶段已经返回不存在，因此浏览器还没拿到地址。先核对拼写和负责该区域的 DNS 记录。',
      preset: { dns: 'bad' },
    },
    terms: [
      ['DNS', '域名系统，将主机名解析成 IP 地址等记录。'],
      ['URL', '网址。通常包括协议、主机名与路径，还可能有端口和查询参数。'],
      ['TTL', 'DNS 中表示记录的可缓存时长。IP 头中的同名字段用于限制包的生存期，通常每过一跳减一。', 'routing'],
      ['DOM', '浏览器把 HTML 解析成的文档对象树。'],
    ],
  },
  {
    id: 'ip', group: 'basic',
    name: 'IP、子网与 NAT',
    icon: 'route',
    desc: '改变目标 IP 和子网前缀，观察数据是直接送达，还是需要网关转发和地址转换。',
    model: ipModel,
    layout: {
      mobile: { c: [23, 25], l: [77, 25], g: [23, 68], w: [77, 68] },
      curve: 0.5,
      stage: 'gridStage',
    },
    detail: '查看子网拆解',
    metricNote: (m) => '网络地址 ' + m.sub.start + '　广播地址 ' + m.sub.end,
    renderExtra: ({ panel, errors }) => { panel.innerHTML = errors ? '' : bitEditor(); },
    validate: ipError,
    params: [
      field('ip', '目标 IPv4', 'text', host, [], { icon: 'route', max: 15 }),
      choices(
        'prefix',
        '子网前缀',
        '24',
        ['16', '20', '24', '25', '26', '27'].map((v) => [v, '/' + v]),
      ),
      choices('gateway', '默认网关', 'on', [
        ['on', '已配置'],
        ['off', '未配置'],
      ]),
      seg('nat', '出口 NAT', 'on', [
        ['on', '开启'],
        ['off', '关闭'],
      ]),
    ],
    cases: [
      ['同网段直达', { ip: '192.168.1.20' }],
      ['换成另一私网', { ip: '192.168.2.20' }],
      ['扩大到 /16', { ip: '192.168.2.20', prefix: '16' }],
      ['关闭 NAT', { nat: 'off' }],
    ],
    concepts: [
      [
        '前缀越长，子网越小',
        'IPv4 共 32 位。/24 表示前 24 位固定，剩余 8 位用来区分主机。常规 /24 网络有 256 个地址，除去网络和广播地址，通常可用 254 个。/16 固定前 16 位，范围更大。',
      ],
      [
        '一跳一跳地送达',
        '路由器按最长前缀匹配选择路由。没有更具体的匹配时才使用默认路由。局域网内，ARP 将下一跳 IPv4 地址解析为链路层 MAC 地址。经过路由器时，每一跳换上新的链路层头。',
      ],
      [
        '为什么多个设备可以共享出口？',
        '家庭路由器常用 NAPT，同时转换 IP 和端口。例如内网电脑的 53000 端口映射到出口的 41001，返回流量再根据记录交回原设备。地址转换和是否准许访问是不同问题。',
      ],
      [
        '模型边界',
        '这里只仿真常规 IPv4 子网，默认网关为 192.168.1.1。跨私网没有额外路由，其他有效单播目标都视作可响应的示例远端。扩大前缀的实验假设目标也在同一条链路并使用配套配置。真实网络不能靠改本机掩码打通两个物理网络。',
      ],
    ],
    quiz: [
      [
        '192.168.1.10/24 与谁处于同一个子网？',
        ['192.168.1.63', '192.168.2.10', '10.0.1.10'],
        0,
        '/24 表示前 24 位是网络位。只有 192.168.1.63 的前三段同样是 192.168.1。',
        '把 /24 换算成完整的字节数，再逐段比较。',
      ],
      [
        '发往其他网络且没有更具体路由时，第一跳通常交给谁？',
        ['DNS 服务器', '默认网关', '目标网站的浏览器'],
        1,
        '默认路由指定了下一跳网关。',
        '看路由表中没有更具体匹配时的下一跳。',
      ],
      [
        '本例中网关怎样把公网回包交给正确的电脑？',
        ['只看网页标题', '广播给所有设备', '查找地址和端口的映射记录'],
        2,
        '映射记录把出口端口与原始内网地址和端口关联起来。',
        '观察两台电脑共用出口时，回包靠什么区分。',
      ],
    ],
    task: {
      name: '没有网关，还能到达吗？',
      goal: '保持网关未配置，让电脑直接访问同一链路上的 192.168.2.20。只需改变子网前缀。',
      start: { ip: '192.168.2.20', gateway: 'off' },
      test: (p) => p.gateway === 'off' && p.ip.trim() === '192.168.2.20' && model.same,
      hint: '比较上下两排二进制。试着缩短前缀，让不同的位落在主机部分。',
      why: '两个地址的网络位相同了。本例假定两台设备在同一链路上，并使用相同掩码。',
    },
    drill: {
      title: '能访问室友电脑，打不开外网',
      slot: 1,
      scenario: '电脑能访问同一局域网的文件共享，却无法连接任何已知外网地址。',
      evidence: [
        ['地址', '192.168.1.10/24'],
        ['路由表', '仅有 192.168.1.0/24 直连路由，没有其他条目。'],
        ['目标', '203.0.113.80 不在本机子网中。'],
      ],
      options: ['共享文件过大', '缺少默认路由', '证书已过期'],
      right: 1,
      why: '本地通信不必经过默认路由。这个模拟目标在外网，当前无匹配路径。',
      preset: { gateway: 'off' },
    },
    terms: [
      ['IP', '互联网协议。IP 地址用于标识网络接口，路由器据此转发数据包。', 'routing'],
      ['子网与 CIDR', '用斜线后的数字表示前缀位数，如 /24 固定 24 位。'],
      ['默认网关', '找不到更具体路由时，将数据交给的下一跳路由器。', 'access'],
      ['NAT / NAPT', 'NAT 转换网络地址，NAPT 还转换端口，让多个设备共享出口。'],
    ],
  },
  {
    id: 'transport', group: 'basic',
    name: 'TCP 与 UDP',
    icon: 'arrows',
    desc: '跟踪握手、数据传输和挥手，尝试丢掉一个包，比较两种传输协议的反应。',
    model: transport,
    layout: { stage: 'portStage', prompt: '从左到右发送数据，沿原路返回确认' },
    detail: '查看接收端',
    measure(values, { seen, params }) {
      values[1][1] = seen.filter((s) => s.received).length + ' / ' + params.segments;
      values[2][1] = seen.filter((s) => s.retry).length + ' 次';
    },
    renderExtra: () => renderTransport(),
    params: [
      seg('proto', '传输协议', 'TCP', ['TCP', 'UDP']),
      choices('port', '目标端口', '9000', [
        ['9000', '9000 · 监听'],
        ['9001', '9001 · 关闭'],
      ]),
      choices(
        'segments',
        '发送数量',
        '3',
        ['2', '3', '4', '5'].map((i) => [i, i + ' 包']),
      ),
      choices('loss', '链路状况', 'no', [
        ['no', '正常传输'],
        ['yes', '丢弃第 2 包'],
      ]),
    ],
    cases: [
      ['TCP 丢包重传', { loss: 'yes' }],
      ['UDP 同样丢包', { proto: 'UDP', loss: 'yes' }],
      ['端口关闭', { port: '9001' }],
    ],
    concepts: [
      [
        'IP 找主机，端口找程序',
        'TCP 与 UDP 都带端口号。客户端一般临时选择源端口，服务器在约定的目标端口监听。TCP 9000 和 UDP 9000 可分别由不同程序使用。',
      ],
      [
        '为什么三次握手？',
        'SYN 提出连接并给出起始序号，对方的 SYN + ACK 确认它并给出自己的序号，最后的 ACK 确认对方序号。TCP 传递有序字节流，Seq 是序号，Ack 是下一字节的期望序号。',
      ],
      [
        '可靠传输与四次挥手',
        '丢失的数据可以重传，重复数据由 TCP 处理。两个方向分别关闭，常见顺序是 FIN、ACK、FIN、ACK，确认与关闭可以合并。主动关闭者通常要等一段时间才释放连接。',
      ],
      [
        'UDP 在何时有用？',
        'UDP 按数据报传输，头部简单，不内建可靠性。实时语音有时宁可跳过过期数据。需要可靠性时，上层协议也可以自己实现。本例固定每段 100 字节，每次只发一段，省略滑动窗口等机制。',
      ],
    ],
    quiz: [
      [
        'TCP 三次握手的第二个报文通常是什么？',
        ['FIN', 'SYN + ACK', '纯 ACK'],
        1,
        '服务器同时确认客户端的初始序号并发出自己的 SYN。',
        '服务器既要回应对方，也要说明自己的起始序号。',
      ],
      [
        '第 2 个 UDP 数据报丢失，UDP 自己会怎么做？',
        ['自动重传到成功', '断开 TCP 连接', '不自动重传'],
        2,
        '如果确实需要恢复数据，应由上层机制处理。',
        '对比丢包后两种协议的步骤列表。',
      ],
      [
        'TCP 为什么常用四次挥手？',
        ['两个传输方向要分别关闭并确认', '数据一定会丢两次', '端口号必须交换四次'],
        0,
        '双方结束发送的时间可以不同，确认和自己的 FIN 可以分开发送。',
        '试想一方已说完，另一方还有数据要发。',
      ],
    ],
    task: {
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
    drill: {
      title: '连接立刻被拒绝',
      slot: 11,
      scenario: '客户端准备向练习服务器发送数据。发出第一个 TCP 报文后立刻收到回复，连接却没有建立。',
      evidence: [
        ['客户端', '源端口 51024，目标端口 9001。发出 SYN，序号为 100。'],
        ['返回报文', '服务器返回 RST + ACK，确认号为 101。没有收到 SYN + ACK。'],
        ['服务端', '回显程序正常运行，只监听 TCP 9000。'],
      ],
      options: ['域名没有解析成功', '链路带宽太低', '目标端口没有程序监听'],
      right: 2,
      why: '服务器收到了 SYN，但 9001 端口没有监听程序，因此返回 RST 拒绝连接。把目标端口改回 9000，观察握手的第二个报文。',
      preset: { proto: 'TCP', port: '9001' },
    },
    terms: [
      ['端口', 'TCP 或 UDP 用它区分收发程序。常见示例有 TCP 22、80、443。', 'service'],
      ['数据包', '网络传输的一个数据单位。TCP 中常称报文段，UDP 中常称数据报。', 'mtu'],
      ['TCP', '提供面向连接、可靠、有序的字节流服务。'],
      ['UDP', '独立投递数据报，不内建重传和有序交付。', 'mtu'],
      ['SYN / ACK / FIN', 'TCP 标志。分别用于同步序号、指示确认号有效、表示本端发送完毕。'],
      ['Seq / Ack', 'TCP 中 Seq 标出本段的起始序号。Ack 有效时，表示下一段连续数据应从哪个序号开始。'],
      ['RTO', '重传超时。发出数据后迟迟没有收到确认，TCP 可在计时器到期时重发。'],
    ],
  },
  {
    id: 'https', group: 'basic',
    name: 'HTTP 与 HTTPS',
    icon: 'shield',
    desc: '切换明文与加密传输，从浏览器、链路和服务器三个位置观察同一条请求。',
    model: secure,
    layout: {
      stage: 'portStage', wideLast: true,
      trace: (s, point) => point === 'wire' && s.wire && s.sealed ? 'TLS · 受保护的应用数据' : null,
    },
    detail: '观察报文',
    isDisabled: (id, p) => id === 'cert' && p.scheme === 'HTTP',
    measure(values, { model, idx, step }) {
      if (idx < model.certStep) values[1][1] = '待验证';
      if (!step?.wire && !step?.fail) values[2][1] = '等待发送';
    },
    renderExtra: ({ step }) => renderHttp(step),
    params: [
      scheme(),
      seg('method', '请求方法', 'GET', ['GET', 'POST']),
      choices('cert', '服务器证书', 'ok', [
        ['ok', '有效证书'],
        ['expired', '已过期'],
        ['wrong', '域名不符'],
      ]),
    ],
    cases: [
      ['观察明文 POST', { scheme: 'HTTP', method: 'POST' }],
      ['观察加密 POST', { method: 'POST' }],
      ['过期证书', { cert: 'expired' }],
    ],
    concepts: [
      [
        'HTTP 规定怎样对话',
        '请求含方法、目标、头部和可选消息体。GET 常读取资源，POST 常提交数据。响应包含状态码，例如 200 成功、404 未找到、500 服务端错误。把数据放入 POST 消息体不会自动加密。',
      ],
      [
        'TLS 如何确认身份？',
        '网站用证书把域名和公钥关联起来。客户端验证域名、有效期、可信证书链及握手签名等。如果这些检查失败，就不能按预期确认对方身份。',
      ],
      [
        '内容怎样受到保护？',
        'TLS 1.3 的常见握手中，双方交换临时密钥共享信息，各自在本地派生流量密钥。随后用对称加密及完整性保护传递应用数据，链路中间无法直接读出请求内容。',
      ],
      [
        '仍有哪些信息可见？',
        'IP、端口、时间和大致长度通常可见。域名还可能通过普通 DNS 或未加密的客户端问候暴露。HTTPS 不能证明商家可靠，通信两端也仍能处理明文。本实验以文字模拟保护效果，不处理真实密钥。',
      ],
    ],
    quiz: [
      [
        '把表单从 GET 换成 POST，仍然使用 HTTP，会怎样？',
        ['内容自动加密', '只对路由器加密', '途中仍可能读到内容'],
        2,
        'HTTP 的方法不能代替 TLS。',
        '在“传输途中”对比 GET 和 POST 的报文。',
      ],
      [
        '为什么要检查证书上的域名？',
        ['确认服务端身份与访问目标相符', '加快 DNS 查询', '判断下载带宽'],
        0,
        '证书用于确认身份，签给其他域名的证书不能证明当前网站身份。',
        '想想访问的站点和证书上的名称有什么关系。',
      ],
      [
        'HTTPS 下，沿途一般仍能看到什么？',
        ['完整的表单数据', '目标 IP 和端口', '网页正文'],
        1,
        '加密保护 HTTP 内容，网络层寻址信息仍需要用于转发。',
        '想想沿途的路由器靠什么把包送达。',
      ],
    ],
    task: {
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
    drill: {
      title: '表单提交前出现警告',
      slot: 2,
      scenario: '专用学习网站可以连到 TCP 443，但浏览器在提交前中止。',
      evidence: [
        ['DNS', 'study.example 已取得地址。'],
        ['TCP', '三次握手成功。'],
        ['TLS', '主机名验证失败，证书的名称为 other.example。'],
      ],
      options: ['网站正文不够大', '客户端必须改成 UDP', '证书身份与访问目标不一致'],
      right: 2,
      why: '先核实网址和证书的有效名称，并让服务端采用正确证书。不能直接跳过身份验证。',
      preset: { cert: 'wrong' },
    },
    terms: [
      ['HTTP / HTTPS', 'HTTP 描述资源请求与响应。HTTPS 使用 TLS 保护 HTTP 通信。'],
      ['TLS', '传输层安全协议，提供身份验证、保密性和完整性保护。'],
      ['证书', '把公钥与域名等身份信息关联的数字凭证，需要检查签发关系、域名和有效期等。'],
    ],
  },
  {
    id: 'speed', group: 'basic',
    name: '网络性能与测速',
    icon: 'gauge',
    desc: '调节延迟、带宽、丢包和竞争流量，观察 8 秒模拟下载的速度曲线。',
    model: speedModel,
    layout: { stage: 'plotStage', plot: () => drawCompare(), heightRatio: 0.29 },
    detail: '查看测速对比',
    comparison: {
      baseline: () => speedBaseline,
      describe: (ref, m) => '平均速率 ' + ref.total.toFixed(2) + ' → ' + m.total.toFixed(2) + ' Mbps',
      summary: (ref) => ' 平均速率 ' + ref.total.toFixed(2) + ' Mbps。',
      report: (m, idx) => idx >= 2 ? speedReport(m) : '',
    },
    measure(values, { model, idx, step }) {
      const n = step?.sample || 0;
      const mb = model.samples.slice(0, n).reduce((sum, v) => sum + v / 8, 0);
      if (idx < 2) values[0][1] = '待测量';
      values[1][1] = n ? ((mb * 8) / n).toFixed(2) + ' Mbps' : '—';
      values[2][1] = mb.toFixed(2) + ' MB';
    },
    renderExtra: () => renderSpeedPanel(),
    params: [
      range('delay', '基础 RTT', '40', 10, 300, 10, 'ms'),
      range('rate', '标称带宽', '100', 10, 500, 10, 'Mbps'),
      range('drop', '丢包率', '0', 0, 20, 1, '%'),
      range('busy', '其他流量', '10', 0, 90, 5, '%'),
    ],
    cases: [
      ['空闲链路', { busy: '0' }],
      ['繁忙时段', { busy: '80' }],
      ['高延迟大带宽', { delay: '200', rate: '500', busy: '0' }],
      ['有损链路', { drop: '15' }],
    ],
    concepts: [
      [
        '延迟是等多久，带宽是能装多少',
        'RTT 是往返时间，常以毫秒表示。带宽表示链路每秒最多能传多少比特。小请求更容易受往返延迟影响，大文件下载更容易受持续吞吐量影响。',
      ],
      [
        '为什么越忙等得越久？',
        '多股流量争用出口，包可能先排队，队列装满后还可能丢包。TCP 会调整发送量，必要时重传。高丢包率和高延迟对真实连接的影响可能比这个演示更大。',
      ],
      [
        '测速软件如何算速度？',
        '在一段时间内持续传输，用收到的有效字节数除以时长。1 字节是 8 比特，所以 100 Mbps 的理想值是 12.5 MB/s。这里按十进制单位计算，计时不含前两步准备时间。',
      ],
      [
        '这里的数字怎样产生？',
        '这是一套教学假设。受载 RTT = 基础 RTT + 四舍五入的 200 × 其他流量占比² 毫秒。假设允许在途数据为 1 MB，则窗口上限是 8000 ÷ 受载 RTT（毫秒）Mbps。取窗口上限与剩余带宽的较小值，乘以 1 减丢包率，再按 42%、76%、95%、100%、96%、100%、99%、100% 模拟启动和波动。它不预测真实线路性能。',
      ],
    ],
    quiz: [
      [
        '80 Mbps 在理想情况下约为多少 MB/s？',
        ['640 MB/s', '10 MB/s', '80 MB/s'],
        1,
        '8 比特组成 1 字节，80 除以 8 得到 10。',
        '留意单位中的小写 b 和大写 B。',
      ],
      [
        '带宽很高，小请求仍要等很久，先看哪个指标？',
        ['端口号', '主机名长度', '往返延迟 RTT'],
        2,
        '小请求本身数据量少，来回等待可能占据大部分时间。',
        '如果数据量很小，时间主要花在哪里？',
      ],
      [
        '8 秒收到 50 MB 有效数据，平均速率是多少？',
        ['50 Mbps', '6.25 Mbps', '400 Mbps'],
        0,
        '50 × 8 ÷ 8 = 50 Mbps，换成字节单位才是 6.25 MB/s。',
        '先把总量换算成兆比特，再除以秒数。',
      ],
    ],
    task: {
      name: '不用升级带宽也能提速',
      goal: '固定 100 Mbps 带宽，基础 RTT 为 40 ms。让平均下载达到 80 Mbps，受载 RTT 不超过 50 ms。',
      start: { busy: '80', drop: '5' },
      test: (p) =>
        +p.rate === 100 && +p.delay === 40 && model.total >= 80 && +p.delay + model.queue <= 50,
      hint: '让其他流量少占用一些出口容量，同时尽量减少丢包。',
      why: '减少争用既腾出了容量，也缩短了排队时间。这里的阈值仅用于本教学模型。',
    },
    drill: {
      title: '有带宽，视频通话仍卡顿',
      slot: 3,
      scenario: '标称带宽没有改变。其他设备开始同时下载后，通话明显变慢。',
      evidence: [
        ['基础延迟', '空闲 RTT 40 ms。'],
        ['队列', '其他流量占 80%，受载 RTT 升为 168 ms。'],
        ['丢包', '本例丢包率为 0%。'],
      ],
      options: ['竞争流量造成排队', '主机指纹变化', 'DNS 缓存命中'],
      right: 0,
      why: '链路竞争既挤占容量，也增加了排队时间。试着在相同带宽下减少竞争流量。',
      preset: { busy: '80' },
    },
    terms: [
      ['RTT', '往返时间。一个消息从发出到收到回应的间隔。'],
      ['带宽与吞吐量', '带宽表示链路容量，吞吐量是单位时间实际通过的数据量。有效吞吐量只统计成功交付的有效内容。'],
      ['Mbps / MB/s', '每秒百万比特与每秒百万字节。1 MB/s = 8 Mbps。'],
      ['BDP', '带宽时延积。用可用带宽乘以往返时间，估计要持续用满链路需保留多少在途数据。'],
    ],
  },
  {
    id: 'vpn', group: 'basic',
    name: 'VPS 与 VPN',
    icon: 'cloud',
    desc: '选择公网或私网目标，切换路由方式，追踪客户端、VPS 与虚拟网络之间的路径。',
    model: vpnModel,
    layout: {
      mobile: { c: [50, 18], v: [22, 46], l: [22, 78], i: [78, 46], w: [78, 78] },
      desktop: { l: [83, 25] },
      scale: { l: 0.98 },
      labelY: { w: 17 },
    },
    isDisabled: (id, p) => id === 'access' && p.target === 'public',
    measure(values, { params, idx }) {
      if (params.target === 'public' && !idx) values[2][1] = '等待选路';
    },
    params: [
      choices('mode', '连接方式', 'split', [
        ['direct', '直接连接'],
        ['split', 'VPN 分流'],
        ['full', 'VPN 全隧道'],
      ]),
      seg('target', '访问目标', 'private', [
        ['private', '私网服务'],
        ['public', '公网网站'],
      ]),
      choices('access', '私网权限', 'yes', [
        ['yes', '允许访问'],
        ['no', '拒绝访问'],
      ]),
    ],
    cases: [
      ['直连私网', { mode: 'direct' }],
      ['分流访问公网', { target: 'public' }],
      ['全隧道访问公网', { mode: 'full', target: 'public' }],
      ['权限不足', { access: 'no' }],
    ],
    concepts: [
      [
        '客户端和服务器是角色',
        '发起请求的是客户端，等待和处理请求的是服务器。同一台机器可以同时承担两种角色。例如 VPS 对电脑是服务器，又可以作为客户端向其他服务发起请求。',
      ],
      [
        '租到一台 VPS 意味着什么？',
        'VPS 是虚拟专用服务器。提供商用虚拟化技术分配处理器、内存、存储和网络资源，你可以在里面运行 Linux 和网络服务。买到 VPS 后还需要部署相应服务才能承担 VPN 网关的角色。',
      ],
      [
        'VPN 给哪些流量加了一层保护？',
        '本例用三层 VPN，把原有 IP 包封装并保护后送到网关。分流只接管指定网段，全隧道还接管一般公网流量。加密到 VPN 端点为止，网站连接仍应使用 HTTPS。',
      ],
      [
        '连接成功等于拥有权限吗？',
        '虚拟网卡拿到地址后，还要有能到达目标的路由、允许通信的策略和正常运行的目标服务。本例假设网关已配置好转发和回程，只演示本人获授权的虚拟网络。',
      ],
    ],
    quiz: [
      [
        'VPS 与 VPN 分别是什么？',
        ['虚拟服务器和虚拟专用网络', '两种加密算法', '同一种服务器的两个名字'],
        0,
        'VPS 可以运行 VPN 服务，还能运行网站等其他服务。',
        '分清能运行程序的主机和连接设备的网络。',
      ],
      [
        '本例分流时访问普通公网网站，走哪条路径？',
        ['一定经过 VPS', '从本地出口直接访问', '无法访问任何公网网站'],
        1,
        '本例分流只让 10.8.0.0/24 经过隧道。',
        '核对网站地址是否落在分流规则指定的网段内。',
      ],
      [
        '隧道握手成功，私网服务仍可能拒绝吗？',
        ['不会，已得到全部权限', '不会，只要有 IP 就行', '会，还要看路由和访问策略'],
        2,
        '连接网关和获准访问某项服务是两个独立条件。',
        '把接入网关和使用某项服务分成两步看。',
      ],
    ],
    task: {
      name: '只让私网流量进隧道',
      goal: '用同一种 VPN 分流方式，分别完成一次获授权的私网访问和一次本地出口的公网访问。',
      progress: (flags) => '已完成 ' + flags.size + '/2 条路线。',
      start: { mode: 'direct' },
      test: (p) => {
        if (p.mode === 'split' && !curr().fail) mission.flags.add(p.target);
        return mission.flags.has('private') && mission.flags.has('public');
      },
      hint: '先用分流连接私网，再只切换访问目标，比较两条路线。',
      why: '匹配虚拟私网的流量进入隧道，其余公网流量仍走本地网络。',
    },
    drill: {
      title: '隧道已连接，私网仍不可用',
      slot: 4,
      scenario: '你已接入本人的实验 VPN，但访问获授权的练习服务仍然失败。',
      evidence: [
        ['隧道', '对端身份确认成功，已获得 10.8.0.2。'],
        ['路由', '10.8.0.0/24 经过虚拟接口。'],
        ['网关记录', '目标 10.8.0.9 的服务访问策略未匹配此客户端，拒绝转发。'],
      ],
      options: ['更改域名', '向管理员核对服务访问授权', '隧道没有建立'],
      right: 1,
      why: '网关已经收到并解封装数据，问题出在服务级授权。隧道接入和访问服务是两项检查。',
      preset: { access: 'no' },
    },
    terms: [
      ['VPS', '虚拟专用服务器，通常有独立的操作系统环境，可运行自选服务。', 'service'],
      ['VPN', '虚拟专用网络，可以经由已有网络连接获授权的设备或网络。'],
    ],
  },
  {
    id: 'ssh', group: 'basic',
    name: 'Linux 与 SSH',
    icon: 'term',
    desc: '模拟安全登录一台 Linux 服务器，核对主机身份，再在练习终端里输入你的第一条命令。',
    model: sshModel,
    layout: { prompt: '点击“开始实验”模拟登录' },
    detail: (step) => step?.login ? '进入练习终端' : '',
    measure(values, { idx, step }) {
      if (idx < 3) values[1][1] = '未开始';
      if (!step?.fail && !step?.login) values[2][1] = idx >= 5 ? '验证中' : '未开始';
    },
    renderExtra: ({ step }) => renderTerminal(step),
    params: [
      choices('port', 'SSH 端口', '22', [
        ['22', '22 · 监听'],
        ['2222', '2222 · 关闭'],
      ]),
      choices('identity', '主机指纹', 'trusted', [
        ['trusted', '与可信记录一致'],
        ['changed', '与记录不符'],
      ]),
      choices('key', '用户公钥', 'yes', [
        ['yes', '已授权'],
        ['no', '未授权'],
      ]),
    ],
    cases: [
      ['端口未监听', { port: '2222' }],
      ['主机指纹变化', { identity: 'changed' }],
      ['公钥未授权', { key: 'no' }],
    ],
    concepts: [
      [
        'Linux、终端和 Shell',
        'Linux 是操作系统内核的名称，也常用来指基于它构建的系统。终端提供输入输出窗口，Shell 解释命令。SSH 登录后，你输入的命令通常由远端 Shell 处理。',
      ],
      [
        '登录前准备什么？',
        '在自己的 VPS 控制台确认地址、登录账户、SSH 端口、允许访问的来源和主机指纹。应先掌握控制台恢复方式。使用个人普通账户，按需提升权限，保护私钥和备份，不要把私钥粘贴进网页。',
      ],
      [
        '先认机器，再认用户',
        '客户端用已核实的主机密钥记录确认服务器身份，服务器再用账户下的已授权公钥验证用户签名。主机指纹突变应暂停并核实。SSH 有自己的传输协议，不需要另套 HTTPS。',
      ],
      [
        '练习顺序',
        '先用 whoami 看当前用户，hostname 看主机名，pwd 看工作目录。ls 列出内容，cd notes 进入目录，cat hello.txt 查看文件。cd .. 返回上一级，exit 结束会话。所有输出来自固定的模拟文件树。',
      ],
    ],
    quiz: [
      [
        'ssh student@192.0.2.20 中的 student 是什么？',
        ['服务器端口', '远端用户名', '本地文件路径'],
        1,
        '@ 前写远端登录名，后面写主机名或地址。',
        '把 @ 两侧分别对应到“谁”和“哪台主机”。',
      ],
      [
        '已保存的主机指纹突然改变，应先做什么？',
        ['直接忽略', '发送自己的私钥', '暂停并通过可信渠道核实'],
        2,
        '可能是主机重装或连接目标发生改变，要先核对真实身份。',
        '身份发生变化时，先想想怎样确认对方可信。',
      ],
      [
        '想知道当前所在目录，用哪条命令？',
        ['pwd', 'whoami', 'exit'],
        0,
        'pwd 输出当前工作目录，whoami 输出当前用户，exit 退出会话。',
        '在练习终端输入 help，找与工作目录相关的命令。',
      ],
    ],
    task: {
      name: '完成第一次远程巡检',
      goal: '登录成功后，在练习终端中依次确认用户名、进入 notes 目录、读出 network.txt，最后退出。',
      start: {},
      commands: [
        ['whoami'],
        ['cd notes', '/home/student/notes'],
        ['cat network.txt', '/home/student/notes/network.txt'],
        ['exit'],
      ],
      progress(flags) { return '终端练习已完成 ' + flags.size + '/' + this.commands.length + ' 步。'; },
      hint: '先核对用户，再切换目录。可以按顺序输入 whoami、cd notes、cat network.txt 和 exit。',
      why: '你核对了执行身份，找到了服务器记录，并主动关闭了远程会话。',
    },
    drill: {
      title: '熟悉的 SSH 主机变了',
      slot: 5,
      scenario: '重连个人 VPS 时，终端提示远程主机身份发生变化。',
      evidence: [
        ['传输层', 'TCP 22 已连接。'],
        ['主机校验', '可信记录 LAB-72A9，本次 LAB-33BF。'],
        ['用户认证', '还没有进入用户认证。'],
      ],
      options: ['直接接受新记录', '发送私钥给对端', '暂停并用可信控制台核对主机身份'],
      right: 2,
      why: '重装系统和连接目标改变都可能导致指纹变化。先独立确认主机身份，私钥只在自己手中使用。',
      preset: { identity: 'changed' },
    },
    terms: [
      ['SSH', '用于加密远程登录和执行命令的协议。'],
      ['公钥与私钥', '公钥可供验证身份，私钥由持有者保管，可用于生成签名。'],
      ['主机指纹', '由主机公钥得到的简短标识，用于核对服务器身份。'],
    ],
  },
].forEach(registerLab);
