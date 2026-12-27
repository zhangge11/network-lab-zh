// Evidence from fixed, fictitious machines. Decisions only update the local model.
const drills = [
  {
    title: '网址打不开，地址能用',
    lab: 0,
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
  {
    title: '能访问室友电脑，打不开外网',
    lab: 1,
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
  {
    title: '表单提交前出现警告',
    lab: 3,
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
  {
    title: '有带宽，视频通话仍卡顿',
    lab: 4,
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
  {
    title: '隧道已连接，私网仍不可用',
    lab: 5,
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
  {
    title: '熟悉的 SSH 主机变了',
    lab: 6,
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
  {
    title: '接入了 Wi-Fi，仍没有地址',
    lab: 7,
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
  {
    title: '网站提供地址，客户端却无可用路径',
    lab: 8,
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
  {
    title: '多发一个字节就不通',
    lab: 9,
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
  {
    title: '目的主机未收到数据',
    lab: 10,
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
  {
    title: '服务在本机正常，在外部被拒绝',
    lab: 11,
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
];
let exercise = null,
  review = null;
function clinic() {
  modal(
    '排障训练',
    `<div class="strip"><b>${saved.drills.filter(Boolean).length} / ${drills.length} 已解决</b>　先读线索，找出最早失败的环节。</div><div class="caseList">${drills.map((d, i) => `<button data-clinic="${i}"><span>${saved.drills[i] ? ico('done', 17) : pad(i + 1)}</span><b>${d.title}</b>${ico('right', 16)}</button>`).join('')}</div>`,
  );
}
function caseView() {
  const { i, viewed, answer } = exercise,
    d = drills[i],
    ok = answer === d.right;
  modal(
    '案例 ' + pad(i + 1) + ' · ' + d.title,
    `<div class="caseView"><p>${d.scenario}</p><h4>点击查看线索</h4><div class="clues">${d.evidence.map(([title, body], j) => `<button data-clue="${j}" aria-expanded="${viewed.has(j)}"><b>${ico(viewed.has(j) ? 'check' : 'lens', 15)}${title}</b>${viewed.has(j) ? '<span>' + body + '</span>' : ''}</button>`).join('')}</div><h4>根据现有证据，你会先关注什么？</h4>
 ${d.options.map((x, j) => `<button class="answer ${answer === j ? (ok ? 'right' : 'miss') : ''}" data-diagnose="${j}" ${ok || !viewed.size ? 'disabled' : ''}>${'ABC'[j]}　${x}</button>`).join('')}
 <p class="feedback">${ok ? '判断正确。' + d.why : answer !== null ? '再看看最先出现异常的那条线索。' : !viewed.size ? '至少查看一条线索后即可作答。' : ''}</p><div class="dialogActions"><button class="plain" data-do="clinic">返回案例</button><button class="outline" data-demo="${i}">在实验中复现</button>${ok && i + 1 < drills.length ? '<button class="primary" data-clinic="' + (i + 1) + '">下一题</button>' : ''}</div></div>`,
  );
}
function questionIds(wrong) {
  const ids = [];
  labs.forEach((l, i) =>
    l.quiz.forEach((_, j) => {
      if (!wrong || saved.misses[i][j]) ids.push([i, j]);
    }),
  );
  return ids;
}
function shuffle(a) {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
function practice() {
  const ids = questionIds(true);
  modal(
    '错题与自测',
    `<div class="strip">共 ${Q} 道随堂题，目前有 <b>${ids.length} 道错题</b>待复习。错题重练答对后移出，独立自测不改变课程完成度。</div>
 <div class="dialogActions"><button class="primary" data-review="test">随机自测 10 题</button><button class="outline" data-review="wrong" ${ids.length ? '' : 'disabled'}>错题重练</button></div>
 <div class="caseList">${ids.map(([i, j]) => `<button data-practice="${i},${j}"><span>${pad(i + 1)}</span><b>${labs[i].quiz[j][0]}</b>${ico('right', 16)}</button>`).join('')}</div>
 ${ids.length ? '' : '<p>目前没有待复习的题。可以先做一轮自测，看看哪里还需要巩固。</p>'}`,
  );
}
function startReview(ids, wrong) {
  review = { questions: ids, index: 0, score: 0, answer: null, wrong, sort: shuffle([0, 1, 2]) };
  reviewView();
}
function reviewView() {
  const { index, questions, score, answer, sort } = review;
  if (index === questions.length) {
    modal(
      '本次练习结果',
      `<div class="reviewScore"><b>${score} / ${questions.length}</b><p>${score === questions.length ? '本轮全部答对。' : '本轮未答对的题已经加入错题本。'}</p></div><div class="dialogActions"><button class="outline" data-do="practice">回到错题本</button><button class="primary" data-review="test">再测一次</button></div>`,
    );
    return;
  }
  const [i, j] = questions[index],
    [q, options, correct, why] = labs[i].quiz[j];
  modal(
    (review.wrong ? '错题重练' : '随机自测') + ' · ' + (index + 1) + ' / ' + questions.length,
    `<div class="caseView"><div class="strip">实验 ${pad(i + 1)}　${labs[i].name}</div><h3>${q}</h3>${sort.map((k, n) => `<button class="answer ${answer === null ? '' : k === correct ? 'right' : answer === k ? 'miss' : ''}" data-response="${k}" ${answer === null ? '' : 'disabled'}>${'ABC'[n]}　${options[k]}</button>`).join('')}
 <p class="feedback">${answer === null ? '' : (answer === correct ? '答对了！' : '本题已加入错题本。') + why}</p>
 <div class="dialogActions"><button class="plain" data-do="practice">结束本轮</button><button class="primary" data-do="nextReview" ${answer === null ? 'disabled' : ''}>${index + 1 === questions.length ? '查看成绩' : '下一题'}</button></div></div>`,
  );
}
function answerReview(k) {
  if (!review || review.answer !== null) return;
  const [i, j] = review.questions[review.index],
    ok = k === labs[i].quiz[j][2];
  review.answer = k;
  if (ok) review.score++;
  if (!ok || review.wrong) saved.misses[i][j] = !ok;
  save();
  nav();
  reviewView();
}
function repro(i) {
  $('modal').close();
  const d = drills[i];
  openLab(d.lab);
  params = { ...defaults(d.lab), ...d.preset };
  renderSettings();
  rebuild();
  play();
}

function downloadText(data, name, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: type + ';charset=utf-8' }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 8000);
}
function mdLiteral(s) {
  return String(s)
    .replace(/\r/g, '')
    .split('\n')
    .map((x) => '    ' + x)
    .join('\n');
}
function parametersText(i, p) {
  return labs[i].params
    .map(
      (f) =>
        f.label +
        '　' +
        (opts(f).find((x) => x[0] === p[f.id])?.[1] || p[f.id] + (f.unit ? ' ' + f.unit : '')),
    )
    .join('\n');
}
function reportBody() {
  const l = labs[lab],
    s = curr(),
    last = idx === model.steps.length;
  const lines = [
    '# 网络实验室 · ' + pad(lab + 1) + ' ' + l.name,
    '',
    l.desc,
    '',
    '本报告来自离线教学模型。所有用时、地址和协议交互均为模拟。',
    '',
    '## 实验条件',
    '',
    mdLiteral(parametersText(lab, params)),
    '',
    '## 观察结果',
    '',
    `进度 ${idx} / ${model.steps.length} 步，模拟累计 ${s?.time || 0} ms。` +
      (last ? (s?.fail ? '流程在故障处中止。' : '已完成本轮。') : '仅记录当前已执行的步骤。'),
    '',
    ...liveReadings().map(([k, v]) => '- ' + k + '　' + v),
  ];
  if (last && previous) {
    lines.push(
      '',
      '## 上轮对照',
      '',
      mdLiteral(parametersText(lab, previous.params)),
      '',
      '上轮' +
        (previous.fail ? '因故障中止' : '执行完成') +
        '，累计 ' +
        previous.time +
        ' ms。' +
        (lab === 4 ? ' 平均速率 ' + previous.total.toFixed(2) + ' Mbps。' : ''),
    );
  }
  if (idx)
    lines.push(
      '',
      '## 步骤记录',
      '',
      ...inView().flatMap((step, j) => [
        '### ' + (j + 1) + '　' + step.title + '　' + step.time + ' ms',
        '',
        step.body,
        '',
        mdLiteral(step.trace),
        '',
      ]),
    );
  lines.push(
    '',
    '## 学习笔记',
    '',
    mdLiteral(saved.notes[lab] || '暂未记录。'),
    '',
    '本课已答对 ' +
      countCorrect(lab) +
      ' / 3 题。动手挑战' +
      (saved.tasks[lab] ? '已通过。' : '尚未完成。'),
  );
  return lines.join('\n');
}
function notebook() {
  modal(
    '实验笔记与报告',
    `<div class="strip">正在记录 <b>实验 ${pad(lab + 1)} · ${labs[lab].name}</b>，当前进行到 ${idx} / ${model.steps.length} 步。</div><label class="noteTitle" for="note">我的观察</label>
 <textarea id="note" maxlength="2000" placeholder="我改变了哪个条件？看到了什么？还有什么没弄懂？"></textarea><div class="noteLine"><span id="noteStatus"></span><span id="noteLength"></span></div><p>导出的 Markdown 包含本轮参数、到当前为止的步骤、笔记和可用的上轮对照。不会包含终端输入。请勿在笔记中填写机密信息。</p>
 <div class="dialogActions"><button class="outline" data-do="notesAll">全部笔记</button><button class="primary" data-do="downloadReport" ${errors ? 'disabled' : ''}>${ico('downfile', 15)}导出本轮报告</button></div>`,
  );
  $('note').value = saved.notes[lab];
  noteStatus();
}
function noteStatus() {
  $('noteStatus').textContent = canSave ? cloudInfo ? "本机已保存 · 云端" + cloudSync.label() : (pairing ? '已保存 · ' + progressSync.label() : '保存在当前浏览器') : '仅临时保存，请导出备份';
  $('noteLength').textContent = saved.notes[lab].length + ' / 2000';
}
function notesAll() {
  modal(
    '全部笔记',
    `<div class="caseList">${labs.map((l, i) => `<button data-notes="${i}"><span>${pad(i + 1)}</span><b>${l.name}　${saved.notes[i] ? '已记录' : '待记录'}</b>${ico('right', 15)}</button>${saved.notes[i] ? '<pre class="noteView">' + esc(saved.notes[i]) + '</pre>' : ''}`).join('')}</div><div class="dialogActions"><button class="outline" data-do="notebook">返回本课</button><button class="primary" data-do="collect">导出全部笔记</button></div>`,
  );
}
function collectNotes() {
  const text = [
    '# 网络实验室 · 课程笔记',
    '',
    ...labs.flatMap((l, i) => [
      '## ' + pad(i + 1) + ' ' + l.name,
      '',
      mdLiteral(saved.notes[i] || '暂未记录。'),
      '',
    ]),
  ].join('\n');
  downloadText(text, '网络实验室-全部笔记.md', 'text/markdown');
}
function inspect() {
  modal(
    '逐步记录 · ' + labs[lab].name,
    `<div class="textwrap">${ico('lens')}<input id="traceQuery" type="search" placeholder="按步骤、报文或关键词筛选" aria-label="筛选记录"></div><p>显示模拟流程的全部事件，点击一行可回看。这里只读取教学数据。</p><div id="traceList"></div><div class="dialogActions"><button class="outline" data-do="notebook">${ico('note', 16)}笔记与报告</button></div>`,
  );
  filterTrace('');
  $('traceQuery').focus();
}
function filterTrace(q) {
  const norm = q.trim().toLowerCase();
  $('traceList').innerHTML =
    model.steps
      .map((s, i) => [s, i])
      .filter(([s]) => (s.title + ' ' + s.body + ' ' + s.trace).toLowerCase().includes(norm))
      .map(
        ([s, i]) =>
          `<button class="logLine ${idx === i + 1 ? 'live' : ''}" data-log="${i + 1}"><b>${pad(i + 1)}　${s.title}<small>+${s.cost} ms</small></b><code>${esc(s.trace)}</code></button>`,
      )
      .join('') || '<p>没有匹配项，换个关键词试试。</p>';
}
function appearance() {
  document.documentElement.classList.toggle('dark', saved.dark);
  document.documentElement.classList.toggle('reduce', saved.reduced);
  document.querySelectorAll('[data-do="theme"]').forEach((b) => {
    b.innerHTML = ico(saved.dark ? 'sun' : 'moon', 17);
    b.title = saved.dark ? '切换到浅色' : '切换到深色';
    b.setAttribute('aria-label', b.title);
    b.setAttribute('aria-pressed', saved.dark);
  });
}
const learningActions = {
  practice,
  clinic,
  inspect,
  notebook,
  notesAll,
  collect: collectNotes,
  theme: () => {
    saved.dark = !saved.dark;
    appearance();
    save();
  },
  motion: () => {
    saved.reduced = !saved.reduced;
    appearance();
    save();
    $('motionSwitch').setAttribute('aria-pressed', String(saved.reduced));
    $('motionSwitch').textContent = saved.reduced ? '已减少动态效果' : '减少动态效果';
  },
  nextReview: () => {
    if (review && review.answer !== null) {
      review.index++;
      review.answer = null;
      review.sort = shuffle([0, 1, 2]);
      reviewView();
    }
  },
  downloadReport: () => {
    if (!errors)
      downloadText(reportBody(), '实验' + pad(lab + 1) + '-' + labs[lab].name + '.md', 'text/markdown');
  },
};
document.addEventListener('input', (e) => {
  if (e.target.id === 'note') {
    saved.notes[lab] = e.target.value.slice(0, 2000);
    save();
    noteStatus();
  }
  if (e.target.id === 'traceQuery') filterTrace(e.target.value);
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.do && Object.hasOwn(learningActions, d.do)) learningActions[d.do]();
  if (d.clinic !== undefined) {
    exercise = { i: +d.clinic, viewed: new Set(), answer: null };
    caseView();
  }
  if (d.clue !== undefined) {
    const v = exercise.viewed,
      k = +d.clue;
    v.has(k) ? v.delete(k) : v.add(k);
    caseView();
  }
  if (d.diagnose !== undefined) {
    exercise.answer = +d.diagnose;
    if (exercise.answer === drills[exercise.i].right) {
      saved.drills[exercise.i] = true;
      save();
    }
    caseView();
  }
  if (d.demo !== undefined) repro(+d.demo);
  if (d.log) {
    $('modal').close();
    seek(+d.log, true);
    document.querySelector('.bench').scrollIntoView({ block: 'nearest' });
  }
  if (d.notes !== undefined) {
    if (lab !== +d.notes) openLab(+d.notes);
    notebook();
  }
  if (d.review) {
    const isWrong = d.review === 'wrong',
      ids = shuffle(questionIds(isWrong));
    if (ids.length) startReview(isWrong ? ids : ids.slice(0, 10), isWrong);
  }
  if (d.practice) startReview([d.practice.split(',').map(Number)], true);
  if (d.response !== undefined) answerReview(+d.response);
});
