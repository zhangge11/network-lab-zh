// Evidence from fixed, fictitious machines. Decisions only update the local model.
// Existing slots are part of saved progress. New cases without a slot append in registration order.
const drills = labs
  .flatMap((lesson, lab) => lesson.drill ? [{ ...lesson.drill, lab }] : [])
  .sort((a, b) => (a.slot ?? Infinity) - (b.slot ?? Infinity));
let exercise = null,
  reproducing = null,
  review = null;
// Keep stored IDs stable while showing the cases in lesson order.
const caseOrder = drills.map((_, i) => i).sort((a, b) => drills[a].lab - drills[b].lab);
function clinic() {
  const list = caseOrder.map((i) => {
    const d = drills[i];
    return `<button data-clinic="${i}"><span>${saved.drills[i] ? ico('done', 17) : pad(d.lab + 1)}</span><b>${d.title}</b>${ico('right', 16)}</button>`;
  });
  modal(
    '排障训练',
    `<div class="strip"><b>${saved.drills.filter(Boolean).length} / ${drills.length} 已解决</b>　先读线索，找出最早失败的环节。</div><div class="caseList">${list.join('')}</div>`,
  );
}
function caseView(i, resume = null) {
  const d = drills[i],
    next = caseOrder[caseOrder.indexOf(i) + 1];
  exercise = resume || {
    i, viewed: new Set(), answer: null, order: shuffle(d.options.map((_, k) => k)),
  };
  const clues = d.evidence.map(
    ([title, body], j) => {
      const open = exercise.viewed.has(j);
      return `<button data-clue="${j}" aria-expanded="${open}" aria-controls="clue-${j}"><b>${ico(open ? 'check' : 'lens', 15)}${title}</b><span id="clue-${j}" ${open ? '' : 'hidden'}>${body}</span></button>`;
    },
  );
  const choices = exercise.order.map(
    (k, pos) => `<button class="answer" data-diagnose="${k}" disabled>${'ABC'[pos]}　${d.options[k]}</button>`,
  );
  modal(
    '案例 ' + pad(d.lab + 1) + ' · ' + d.title,
    `<div class="caseView"><p>${d.scenario}</p><h4>点击查看线索</h4><div class="clues">${clues.join('')}</div><h4>根据现有证据，你会先关注什么？</h4>
    ${choices.join('')}
    <p class="feedback" role="status">至少查看一条线索后即可作答。</p>
    <div class="dialogActions"><button class="plain" data-do="clinic">返回案例</button><button class="outline" data-demo="${i}">在实验中复现</button>${next === undefined ? '' : '<button hidden class="primary" data-clinic="' + next + '">下一题</button>'}</div></div>`,
  );
  if (resume) updateCase();
}
function updateCase() {
  const { i, viewed, answer } = exercise,
    d = drills[i],
    ok = answer === d.right,
    dialog = $('dialogBody');
  for (const b of dialog.querySelectorAll('[data-diagnose]')) {
    const picked = answer === +b.dataset.diagnose;
    b.classList.toggle('right', picked && ok);
    b.classList.toggle('miss', picked && !ok);
    // Native disabling would blur the selected button before the feedback is announced.
    b.disabled = ok ? !picked : !viewed.size;
    b.setAttribute('aria-disabled', String(ok || b.disabled));
  }
  dialog.querySelector('.feedback').textContent = ok
    ? '判断正确。' + d.why
    : !viewed.size
      ? '至少查看一条线索后即可作答。'
      : answer !== null
        ? '再看看最先出现异常的那条线索。'
        : '可以继续查看线索，也可以尝试判断。';
  const next = dialog.querySelector('[data-clinic]');
  if (next) next.hidden = !ok;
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
  const context = { exercise, scroll: $('dialogBody').scrollTop };
  $('modal').close();
  const d = drills[i];
  openLab(d.lab);
  reproducing = context;
  $('reproBar').innerHTML = `<span>${ico('target', 17)}<b>正在复现排障案例 ${pad(d.lab + 1)} · ${esc(d.title)}</b></span>
    <button class="plain" data-do="returnCase">返回该案例继续作答 ${ico('right', 15)}</button>
    <button class="plain" data-do="stopRepro" aria-label="结束案例复现">${ico('x', 16)}</button>`;
  $('reproBar').hidden = false;
  params = { ...defaults(d.lab), ...d.preset };
  renderSettings();
  rebuild();
  play();
}
function returnCase() {
  if (!reproducing) return;
  const { exercise: current, scroll } = reproducing;
  caseView(current.i, current);
  const dialog = $('dialogBody');
  dialog.scrollTop = scroll;
  const focus = dialog.querySelector('.answer.miss, .answer.right') ||
    dialog.querySelector('[data-diagnose]:enabled') || dialog.querySelector('[data-clue]');
  focus?.focus({ preventScroll: true });
}
function stopRepro() {
  reproducing = null;
  $('reproBar').hidden = true;
  $('reproBar').replaceChildren();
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
    last = atEnd();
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
  const extra = l.comparison?.report?.(model, idx);
  if (extra) lines.push(extra);
  const ref = comparisonRun();
  if (last && ref) {
    const source = lockedBaseline() ? '锁定基线' : '上轮';
    lines.push(
      '',
      '## ' + source + '对照',
      '',
      mdLiteral(parametersText(lab, ref.params)),
      '',
      source +
        (ref.fail ? '因故障中止' : '执行完成') +
        '，累计 ' +
        ref.time +
        ' ms。' +
        (l.comparison?.summary?.(ref) || ''),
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
      ' / ' + l.quiz.length + ' 题。动手挑战' +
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
  $('themeColor').content = saved.dark ? '#0c1424' : '#2666ee';
  document.documentElement.classList.toggle('reduce', reducedMotion());
  if (reducedMotion()) packetAt(1);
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
  returnCase,
  stopRepro,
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
  if (d.clinic !== undefined) caseView(+d.clinic);
  if (d.clue !== undefined) {
    const v = exercise.viewed,
      k = +d.clue,
      expanded = !v.has(k);
    expanded ? v.add(k) : v.delete(k);
    b.setAttribute('aria-expanded', String(expanded));
    b.querySelector('b').innerHTML =
      ico(expanded ? 'check' : 'lens', 15) + drills[exercise.i].evidence[k][0];
    $('clue-' + k).hidden = !expanded;
    updateCase();
  }
  if (d.diagnose !== undefined) {
    if (!exercise.viewed.size || exercise.answer === drills[exercise.i].right) return;
    exercise.answer = +d.diagnose;
    if (exercise.answer === drills[exercise.i].right) {
      saved.drills[exercise.i] = true;
      save();
    }
    updateCase();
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
