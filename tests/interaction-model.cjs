// Exercise the real playback state machine one frame at a time without a browser clock.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const read = (name) => fs.readFileSync(path.join(__dirname, '../src', name + '.js'), 'utf8');
const elements = new Map();
function getElementById(id) {
  if (!elements.has(id)) elements.set(id, { children: [], style: { setProperty() {} } });
  return elements.get(id);
}
const preference = { matches: false, addEventListener() {} };
const ctx = vm.createContext({
  document: {
    getElementById,
    addEventListener() {},
    body: { classList: { add() {}, remove() {} } },
  },
  localStorage: { getItem: () => null },
  matchMedia: (q) => (q.includes('motion') ? preference : { matches: true }),
  performance: { now: () => 0 },
  cancelAnimationFrame() {},
  requestAnimationFrame: () => 1,
  URL,
});
const run = (code) => vm.runInContext(code, ctx);
const modules = ['graphics', 'models', 'course', 'scene', 'widgets', 'advanced', 'study', 'state'];
run(modules.map(read).join('\n') + '\n' + read('app').split("$('symbols').innerHTML")[0]);
const { labs, drills, caseOrder } = run('({ labs, drills, caseOrder })');
assert.equal(labs.length, 12);
assert.equal(drills.length, 12);
assert.deepEqual(
  Array.from(caseOrder, (id) => drills[id].lab),
  Array.from(labs.keys()),
);
assert.deepEqual(
  Array.from(drills, (d) => d.lab),
  [0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 2],
);
for (const d of drills) {
  assert.ok(d.options[d.right] && d.evidence.length > 0);
  const p = Object.fromEntries(labs[d.lab].params.map((f) => [f.id, f.value]));
  const demo = labs[d.lab].model({ ...p, ...d.preset });
  if (d.lab === 2) assert.match(demo.steps.at(-1).trace, /RST \+ ACK/);
}
assert.equal(run('Q'), 36);
for (const lesson of labs) {
  for (const [, options, right, explanation, hint] of lesson.quiz) {
    assert.ok(hint && !hint.includes(explanation) && !hint.includes(options[right]));
    assert.doesNotMatch(explanation, /第[一二三123]个选项|选项\s*[ABC]|[ABC]\s*选项/);
  }
}
assert.match(labs[1].quiz[0][3], /192\.168\.1\.63/);
assert.equal(run('saved.dark'), true);
assert.equal(run('reducedMotion()'), false);
preference.matches = true;
assert.equal(run('reducedMotion()'), true);
preference.matches = false;
assert.equal(run('saved.reduced = true; reducedMotion()'), true);

// Stub only rendering and persistence effects. Keep play, tick, seek, refresh and finish intact.
run(`
  let finishes = 0, checks = 0;
  const settle = finish;
  finish = () => { finishes++; settle(); };
  checkTask = () => { checks++; };
  showFrame = observe = terminalView = save = nav = () => {};
  saved.reduced = false;
  lab = 6;
  params = defaults(lab);
  model = labs[lab].model(params);
  seek(model.steps.length - 1);
  play();
`);
const snapshot = () => Array.from(run('[finishes, checks, saved.runs[lab], complete, !!session]'));
assert.equal(run('idx === model.steps.length && fraction === 0 && playing'), true);
assert.deepEqual(snapshot(), [0, 0, 0, false, false]);
assert.equal(run('!!curr().login'), false);
assert.doesNotMatch(getElementById('focusInfo').innerHTML, /进入练习终端/);
run('fraction = 0.99; pause(); refresh();');
assert.deepEqual(snapshot(), [0, 0, 0, false, false]);
run('play(); tick(100)');
assert.deepEqual(snapshot(), [1, 1, 1, true, true]);
assert.equal(run('atEnd() && !playing && curr().login'), true);
run('refresh(); seek(idx - 1); seek(model.steps.length)');
assert.deepEqual(snapshot(), [1, 1, 1, true, true]);
run('complete = false; seek(1); play(); pause(); seek(model.steps.length, true)');
assert.deepEqual(snapshot(), [2, 2, 2, true, true]);
run('fraction = 1.01; refresh()');
assert.deepEqual(snapshot(), [2, 2, 2, true, true]);

// Both kinds of dropped packet must recover their own icon when the animation rewinds.
run(`
  const classes = new Set();
  ball = { style: {}, classList: {
    contains: k => classes.has(k), add: k => classes.add(k), remove: k => classes.delete(k)
  } };
  motion = [{len: 100, path: {getPointAtLength: x => ({ x, y: 0 })}}];
  idx = 1;
  model = { steps: [{ drop: true }] };
`);
for (const sealed of [false, true]) {
  ctx.sealed = sealed;
  run('model.steps[0].sealed = sealed; packetAt(0.58)');
  assert.ok(run("classes.has('crossed')"));
  run('packetAt(0.57)');
  assert.equal(run("classes.has('crossed')"), false);
  if (sealed) assert.equal(run('ball.innerHTML'), run("ico('lock', 16)"));
  else assert.match(run('ball.innerHTML'), /M2 3l8 6 8-6/);
}
preference.matches = true;
run('packetAt(0.01)');
assert.ok(run("classes.has('crossed')"));
console.log(
  'PASS 12 diagnoses, 36 hints, playback settlement, SSH timing, preferences and packet rewind',
);
