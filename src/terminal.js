// Simulated, fixed read-only command output. Nothing is passed to a shell.
const demoCommands = new Map([
  ['ip addr', '1: lo    UP    127.0.0.1/8\n2: eth0  UP    192.0.2.20/24    2001:db8:20::20/64'],
  ['ip route', 'default via 192.0.2.1 dev eth0\n192.0.2.0/24 dev eth0  scope link  src 192.0.2.20'],
  ['ss -lt', 'State    Local Address:Port\nLISTEN   192.0.2.20:ssh\nLISTEN   127.0.0.1:8080'],
  ['ss -lnt', 'State    Local Address:Port\nLISTEN   192.0.2.20:22\nLISTEN   127.0.0.1:8080'],
  [
    'df -h',
    'Filesystem   Size   Used   Avail   Use%   Mounted on\n/dev/vda1     40G    12G     28G    30%   /',
  ],
  [
    'free -h',
    '       total  used  free  shared  buff/cache  available\nMem:   2.0Gi  620Mi 440Mi   20Mi     988Mi      1.2Gi',
  ],
  ['id', 'uid=1000(student) gid=1000(student) groups=1000(student)'],
  ['uptime', ' 09:41:00 up 2 days, 3:06, 1 user, load average: 0.08, 0.07, 0.04'],
  ['cat /etc/os-release', 'NAME="Linux Lab"\nVERSION_ID="2"\nPRETTY_NAME="Linux Lab 2 (教学模型)"'],
  [
    'ping 192.0.2.1',
    'PING 192.0.2.1 (192.0.2.1) 56(84) bytes of data.\n' +
      '64 bytes from 192.0.2.1: icmp_seq=1 ttl=64 time=1.00 ms\n' +
      '64 bytes from 192.0.2.1: icmp_seq=2 ttl=64 time=1.20 ms\n' +
      '64 bytes from 192.0.2.1: icmp_seq=3 ttl=64 time=1.10 ms\n' +
      '--- 192.0.2.1 ping statistics ---\n3 packets transmitted, 3 received, 0% packet loss\n' +
      'rtt min/avg/max/mdev = 1.000/1.100/1.200/0.082 ms',
  ],
  [
    'dig www.example.com',
    ';; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 201\n' +
      ';; QUESTION SECTION:\n;www.example.com.  IN  A\n' +
      ';; ANSWER SECTION:\nwww.example.com.  300  IN  A  203.0.113.80\n' +
      ';; Query time: 60 msec\n;; SERVER: 192.0.2.53#53(192.0.2.53)',
  ],
  [
    'curl -I http://127.0.0.1:8080',
    'HTTP/1.1 200 OK\nContent-Type: text/html; charset=utf-8\nContent-Length: 128\nServer: LabHTTP/1.0',
  ],
  [
    'traceroute 203.0.113.80',
    'traceroute to 203.0.113.80 (203.0.113.80), 30 hops max, 60 byte packets\n' +
      ' 1  192.0.2.1     1.0 ms   1.2 ms   1.1 ms\n' +
      ' 2  198.51.100.1  9.0 ms   9.4 ms   9.1 ms\n' +
      ' 3  203.0.113.80  23.8 ms  24.0 ms  24.2 ms',
  ],
]);
const networkExamples = [
  ['ping 192.0.2.1', '查看到网关的往返时间和丢包率'],
  ['dig www.example.com', '查看 DNS 应答和缓存 TTL'],
  ['curl -I http://127.0.0.1:8080', '读取本机服务的 HTTP 响应头'],
  ['traceroute 203.0.113.80', '观察逐跳路径'],
];
const demoHelp =
  'ls -l  查看详细信息    ls -la  包含隐藏项\n' +
  'ip addr  查看网卡与地址    ip route  查看 IPv4 路由\nss -lnt  查看模拟 TCP 监听端点    ss -lt  按服务名显示\nid  查看用户与组    uptime  运行时间与负载    free -h  内存    df -h  磁盘\ncat /etc/os-release  查看教学系统名称\n' +
  networkExamples.map(([cmd, intro]) => cmd + '  ' + intro).join('\n') +
  '\n以上网络命令只展示固定样例。按 Tab 补全命令或路径，Shift + Tab 离开输入框。';
const hints = {
  'ls -l': '最左侧 d 表示目录，- 表示普通文件。后面三组 rwx 分别对应所有者、所属组和其他用户的权限。',
  'ls -la': '增加 -a 后还会显示隐藏项。点号 . 代表当前目录，.. 代表上级目录。',
  'ping 192.0.2.1': '实验 05 · 此处只演示三次回显。time 是一次往返用时，0% packet loss 表示这三次都收到了回应。',
  'dig www.example.com': '实验 01 · ANSWER 中的 300 表示 TTL 为 300 秒。A 记录给出模拟网站的 IPv4 地址。',
  'curl -I http://127.0.0.1:8080': '实验 04 与 12 · -I 发出 HEAD 请求，只看响应头。试试 ss -lnt，找到仅本机可用的 8080 端口。',
  'traceroute 203.0.113.80': '实验 11 · 逐渐增加 TTL 得到沿途各跳的回应。每行是到该跳的往返用时，不能把各行相加。',
  'ip addr': 'lo 是本机回环接口，eth0 是服务器的虚拟网卡。公网地址仅作示例。',
  'ip route': 'default 表示默认路由。目的不在直连网段时，包先交给 192.0.2.1。',
  'ss -lnt': '22 端口监听网卡，8080 只监听回环地址。能否从外部使用还要看授权和访问策略。',
  'df -h': 'Use% 是已用磁盘空间占比，最后一列是挂载点。',
  'free -h': 'available 是估计可供新程序使用的内存，包含部分可回收的缓存。',
  whoami: '此处显示远端登录账户。使用个人账户便于区分身份。',
  pwd: '这是远端模拟文件树中的当前位置。用 ls 查看可以进入的目录。',
  exit: '离开远程会话不会自动关闭服务器。',
};
const shellBuiltins = ['pwd', 'whoami', 'ls', 'cat', 'cd', 'hostname', 'uname', 'help', 'clear', 'exit'];
const shellNames = [...new Set([...shellBuiltins, ...Array.from(demoCommands.keys(), (s) => s.split(' ')[0])])];
function shellPath(cwd, input = '~') {
  const parts = input.startsWith('/') ? [] : cwd.split('/').filter(Boolean);
  for (const part of input.split('/')) {
    if (part === '..') parts.pop();
    else if (part === '~') parts.splice(0, parts.length, 'home', 'student');
    else if (part && part !== '.') parts.push(part);
  }
  return '/' + parts.join('/');
}
function listDirectory(cwd, args) {
  const options = ['-l', '-la', '-al', '-a'].includes(args[0]) ? args.shift() : '';
  if (args.length > 1 || args[0]?.startsWith('-')) return '支持 ls、ls -l 和 ls -la，可在最后指定目录。';
  const path = shellPath(cwd, args[0] || '.');
  if (!dirs[path]) return '找不到目录，试试 ls 或 ls /home/student';
  const names = options.includes('a') ? ['.', '..', ...dirs[path]] : dirs[path];
  if (!options.includes('l')) return names.join('    ');
  return names.map((name) => {
    const absolute = shellPath(path, name);
    const isDir = !!dirs[absolute], owner = absolute.startsWith('/home/student') ? 'student' : 'root';
    const size = isDir ? 4096 : new TextEncoder().encode(files[absolute]).length;
    const mode = isDir ? 'drwxr-xr-x ' + (2 + dirs[absolute].filter((n) => n.endsWith('/')).length) : '-rw-r--r-- 1';
    return `${mode} ${owner} ${owner} ${String(size).padStart(4)} Jan  1 09:00 ${name.replace(/\/$/, '')}`;
  }).join('\n');
}
function shellSuggestions(prefix, cwd) {
  if (!/\s/.test(prefix)) return shellNames.filter((name) => name.startsWith(prefix));
  const matches = [...demoCommands.keys(), 'uname -a', 'ls -l', 'ls -la'].filter((s) => s.startsWith(prefix));
  const pathArg = /^(cd |cat |ls (?:-(?:la?|al?) )?)(\S*)$/.exec(prefix);
  if (!pathArg) return matches;
  const [, command, arg] = pathArg;
  const dir = arg.slice(0, arg.lastIndexOf('/') + 1);
  const names = dirs[shellPath(cwd, dir || '.')] || [];
  for (const name of names) {
    if (command === 'cd ' && !name.endsWith('/')) continue;
    const candidate = command + dir + name;
    if (candidate.startsWith(prefix)) matches.push(candidate);
  }
  return matches;
}
function completeCommand() {
  const input = $('cmd');
  if (!input || !session || session.exited || input.selectionStart !== input.selectionEnd) return false;
  const caret = input.selectionStart;
  const prefix = input.value.slice(0, caret).trimStart().replace(/\s+/g, ' ');
  if (!prefix) return false;
  const matches = shellSuggestions(prefix, session.cwd);
  const hint = $('shellHint');
  if (!matches.length) {
    hint.textContent = '没有匹配的内置命令或路径。输入 help 查看示例。';
    return false;
  }
  let common = matches[0];
  while (!matches.every((name) => name.startsWith(common))) common = common.slice(0, -1);
  const choices = '可选项　' + matches.join('　') + '。继续输入可缩小范围，再按 Tab 可离开输入框。';
  if (common.length <= prefix.length) {
    // Keep focus on the first ambiguous completion, but don't trap keyboard navigation.
    if (matches.length === 1 || hint.textContent === choices) return false;
    hint.textContent = choices;
    return true;
  }
  const suffix = input.value.slice(caret).match(/^\S*/)[0];
  if (suffix && !common.startsWith(prefix + suffix)) return false;
  hint.textContent = matches.length > 1 ? choices : '已补全，按回车执行。';
  input.setRangeText(common, 0, caret + suffix.length, 'end');
  return true;
}
function recallCmd(e) {
  if (e.target.id === 'cmd' && !e.isComposing && e.key === 'Tab' &&
      !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey) {
    if (completeCommand()) e.preventDefault();
    return;
  }
  if (!session || !['ArrowUp', 'ArrowDown'].includes(e.key) || e.target.id !== 'cmd') return;
  e.preventDefault();
  const history = session.typed;
  const i = Math.min(history.length, Math.max(0, session.index + (e.key === 'ArrowUp' ? -1 : 1)));
  session.index = i;
  e.target.value = history[i] || '';
  e.target.setSelectionRange(e.target.value.length, e.target.value.length);
}
document.addEventListener('keydown', recallCmd);
