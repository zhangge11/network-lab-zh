// Exercise the catalog without a browser or any persistent data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = (name) => fs.readFileSync(path.resolve(__dirname, '../src', name + '.js'), 'utf8');
function catalog(extra = '') {
  const context = vm.createContext({
    URL, icons: {}, document: { addEventListener() {} }, localStorage: { getItem: () => null },
  });
  const before = ['models', 'course', 'advanced'].map(read).join('\n');
  return vm.runInContext([before, extra, read('study'), read('state'),
    ';({ labs, lessonIndex, registerLab, definitions, drills, caseOrder, blank, decodeSave,',
    'decodeLearning, syncPayload, joinLearning, N, Q })',
  ].join('\n'), context);
}

const base = catalog();
assert.equal(base.lessonIndex.size, base.N);
for (const [index, lesson] of base.labs.entries()) {
  assert.equal(base.lessonIndex.get(lesson.id), index);
  assert.ok(lesson.layout && lesson.task && lesson.drill);
  assert.equal(base.drills[lesson.drill.slot].lab, index);
  const defaults = Object.fromEntries(lesson.params.map((f) => [f.id, f.value]));
  for (const f of lesson.params) assert.equal(typeof lesson.isDisabled(f.id, defaults), 'boolean');
  assert.equal(typeof lesson.renderExtra, 'function');
  const model = lesson.model(defaults);
  const original = JSON.stringify(model.metrics);
  const start = lesson.readMetrics(model, 0, defaults);
  for (let i = 0; i <= model.steps.length; i++) {
    const values = lesson.readMetrics(model, i, defaults);
    assert.equal(values.length, model.metrics.length);
    for (const [label, value] of values) {
      assert.ok(label);
      assert.doesNotMatch(String(value), /NaN|undefined/);
    }
  }
  assert.deepEqual(lesson.readMetrics(model, 0, defaults), start);
  assert.equal(JSON.stringify(model.metrics), original, 'readings must not mutate model data');
}
for (const [, , ...ids] of base.definitions) {
  assert.ok(ids.length && ids.every((id) => base.lessonIndex.has(id)));
}
assert.throws(() => base.registerLab(base.labs[0]), /duplicate/);
assert.throws(() => base.registerLab({ ...base.labs[0], id: 'new', group: 'other' }), /Invalid/);

// Append only one definition. It must receive its own parameters, callbacks,
// question row, glossary links and drill slot without another switch statement.
const expanded = catalog(`
  registerLab({
    id: 'extra', group: 'advanced', name: '示例', layout: { stage: 'gridStage' },
    params: [{ id: 'sample', value: 1 }], model: () => ({ steps: [], metrics: [] }),
    isDisabled: (id, p) => id === 'sample' && !p.sample,
    readMetrics: (m, i, p) => [['样本', p.sample + i]],
    renderExtra: ({ panel, idx }) => { panel.textContent = '样本 ' + idx; },
    quiz: [['题目', ['甲', '乙'], 0]], task: { name: '示例挑战', test: () => true },
    drill: { title: '示例排障' }, terms: [['示例术语', '示例说明', 'ip']],
  });
`);
const extra = expanded.labs.at(-1);
assert.equal(expanded.N, base.N + 1);
assert.equal(expanded.Q, base.Q + 1);
assert.equal(expanded.lessonIndex.get('extra'), base.N);
assert.equal(expanded.drills.at(-1).lab, base.N);
assert.deepEqual(Array.from(expanded.caseOrder).slice(0, -1), Array.from(base.caseOrder));
assert.deepEqual(Array.from(expanded.definitions.at(-1)).slice(2), ['extra', 'ip']);
assert.equal(extra.isDisabled('sample', { sample: 0 }), true);
assert.equal(extra.readMetrics(extra.model(), 2, { sample: 7 })[0][1], 9);
const panel = {};
extra.renderExtra({ panel, idx: 2 });
assert.equal(panel.textContent, '样本 2');

const old = base.blank();
old.notes[0] = '保留笔记';
old.misses[1][0] = old.tasks[2] = old.drills[11] = true;
old.runs[11] = 7;
for (const record of [expanded.decodeSave(old), expanded.decodeLearning(base.syncPayload(old))]) {
  assert.equal(record.notes.length, expanded.N);
  assert.equal(record.notes[0], old.notes[0]);
  assert.equal(record.notes.at(-1), '');
  assert.equal(record.runs[11], 7);
  assert.equal(record.runs.at(-1), 0);
  assert.ok(record.misses[1][0] && record.tasks[2] && record.drills[11]);
  assert.deepEqual(Array.from(record.correct.at(-1)), [false]);
  assert.deepEqual(Array.from(record.misses.at(-1)), [false]);
  assert.equal(record.drills.at(-1), false);
  assert.equal(expanded.decodeLearning(expanded.syncPayload(record)).drills[11], true);
}
assert.equal(expanded.decodeSave({ ...old, runs: old.runs.slice(0, -1) }), null);
assert.equal(base.decodeSave(expanded.blank()), null, 'do not truncate saves from newer clients');
console.log('PASS lesson metadata, step readings, glossary links, extra lesson and save migration');
