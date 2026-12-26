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
]);
const demoHelp =
  'ip addr  查看网卡与地址    ip route  查看 IPv4 路由\nss -lnt  查看模拟 TCP 监听端点    ss -lt  按服务名显示\nid  查看用户与组    uptime  运行时间与负载    free -h  内存    df -h  磁盘\ncat /etc/os-release  查看教学系统名称';
const hints = {
  'ip addr': 'lo 是本机回环接口，eth0 是服务器的虚拟网卡。公网地址仅作示例。',
  'ip route': 'default 表示默认路由。目的不在直连网段时，包先交给 192.0.2.1。',
  'ss -lnt': '22 端口监听网卡，8080 只监听回环地址。能否从外部使用还要看授权和访问策略。',
  'df -h': 'Use% 是已用磁盘空间占比，最后一列是挂载点。',
  'free -h': 'available 是估计可供新程序使用的内存，包含部分可回收的缓存。',
  whoami: '此处显示远端登录账户。使用个人账户便于区分身份。',
  pwd: '这是远端模拟文件树中的当前位置。用 ls 查看可以进入的目录。',
  exit: '离开远程会话不会自动关闭服务器。',
};
function recallCmd(e) {
  if (!session || !['ArrowUp', 'ArrowDown'].includes(e.key) || e.target.id !== 'cmd') return;
  e.preventDefault();
  const history = session.typed;
  const i = Math.min(history.length, Math.max(0, session.index + (e.key === 'ArrowUp' ? -1 : 1)));
  session.index = i;
  e.target.value = history[i] || '';
  e.target.setSelectionRange(e.target.value.length, e.target.value.length);
}
document.addEventListener('keydown', recallCmd);
