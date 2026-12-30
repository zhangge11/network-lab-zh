const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');
const src = (name) => fs.readFileSync(path.join(__dirname, '..', 'src', name + '.js'), 'utf8');
const api = vm.runInNewContext(
  src('state') +
    '\n' +
    src('sync').split('const progressSync =')[0] +
    '\n;({learning,blank,decodeSave,decodeLearning,joinLearning,rebaseEdits,readPair,syncFormat,syncPayload,syncDocument,exchangeFile})',
  {
    labs: Array.from({ length: 12 }, () => ({ quiz: [1, 2, 3] })),
    drills: new Array(12),
    crypto: { randomUUID },
    localStorage: { getItem: () => null },
  },
);
const { learning, blank, joinLearning, rebaseEdits, decodeLearning, syncFormat, exchangeFile } =
  api;
const empty = () => learning(blank());
const left = empty(),
  right = empty();
left.tasks[0] = true;
right.tasks[1] = true;
left.runs[0] = 2;
right.runs[0] = 1;
right.correct[0][2] = true;
left.correct[0][0] = true;
left.misses[0][0] = true;
right.drills[0] = true;
left.notes[0] = '我的观察';
right.notes[1] = '另一节课';
right.last = 1;
const initial = joinLearning(null, left, right);
assert.equal(initial.conflicts.length, 0);
assert.ok(initial.joined.tasks[0] && initial.joined.tasks[1] && initial.joined.drills[0]);
assert.ok(initial.joined.correct[0][0] && initial.joined.correct[0][2]);
assert.equal(initial.joined.runs[0], 2);
assert.equal(initial.joined.notes[0], left.notes[0]);
assert.equal(initial.joined.notes[1], right.notes[1]);
assert.equal(initial.joined.last, 1);
assert.deepEqual(initial.output, initial.joined);
assert.deepEqual(joinLearning(initial.next, initial.joined, initial.output).joined, initial.joined);
assert.equal(right.tasks[0], false);
assert.equal('speed' in initial.output, false);
assert.equal('dark' in initial.output, false);
assert.equal('pairing' in initial.output, false);
const base = initial.next;
const a = decodeLearning(base),
  b = decodeLearning(base);
a.misses[0][0] = false;
b.misses[2][1] = true;
b.notes[0] = '';
a.last = 4;
const review = joinLearning(base, a, b);
assert.equal(review.joined.misses[0][0], false);
assert.equal(review.joined.misses[2][1], true);
assert.equal(review.joined.notes[0], '');
assert.equal(review.joined.last, 4);
a.notes[0] = '改过的笔记';
const duel = joinLearning(base, a, b);
assert.equal(duel.conflicts.length, 1);
assert.equal(duel.joined.notes[0], a.notes[0]);
assert.equal(duel.output.notes[0], b.notes[0]);
assert.equal(duel.next.notes[0], base.notes[0]);
assert.equal(joinLearning(duel.next, duel.joined, duel.output).conflicts.length, 1);
const almost = empty(),
  more = empty();
almost.notes[0] = '甲'.repeat(2000);
more.notes[0] = '乙'.repeat(2000);
assert.equal(joinLearning(null, almost, more).conflicts.length, 1);
more.notes[0] += '丙';
assert.equal(decodeLearning(more), null);
const latest = empty(),
  concurrent = empty();
latest.runs[3] = 1;
concurrent.tasks[0] = true;
const rebased = rebaseEdits(empty(), concurrent, latest);
assert.equal(rebased.runs[3], 1);
assert.equal(rebased.tasks[0], true);
assert.equal(api.readPair({ id: 'wrong', base }), null);
const id = randomUUID();
const encode = (progress) => JSON.stringify({ id, format: syncFormat, progress });
// Storage IDs 0..10 keep their old meanings. Only the new TCP case starts unsolved.
const oldFlags = Array.from({ length: 11 }, (_, i) => i % 2 === 0);
const legacy = { ...blank(), drills: oldFlags, last: 6, dark: true };
legacy.notes[6] = '升级前的 SSH 笔记';
for (const upgraded of [
  api.decodeSave(legacy),
  decodeLearning(learning(legacy)),
  api.readPair({ id, base: learning(legacy) }).base,
  api.syncDocument(encode(learning(legacy))).progress,
]) {
  assert.deepEqual([...upgraded.drills], [...oldFlags, false]);
  assert.equal(upgraded.notes[6], legacy.notes[6]);
  assert.equal(upgraded.last, 6);
}
assert.equal(legacy.drills.length, 11);
const tcp = empty();
tcp.drills[11] = true;
const migrated = api.syncDocument(encode(learning(legacy))).progress;
assert.deepEqual([...joinLearning(null, tcp, migrated).joined.drills], [...oldFlags, true]);
const payload = api.syncPayload(tcp);
assert.equal(payload.drills.length, 11, 'v2.2.0 expects eleven flags on the wire');
assert.deepEqual([...payload.extraDrills], [true]);
assert.equal(api.syncDocument(encode(payload)).progress.drills[11], true);
assert.equal(tcp.drills.length, 12);
assert.ok(!Object.hasOwn(api.syncPayload(migrated), 'extraDrills'));
assert.equal(decodeLearning({ ...payload, extraDrills: ['yes'] }), null);
assert.equal(decodeLearning({ ...payload, extraDrills: [true, false] }), null);
assert.equal(decodeLearning({ ...tcp, extraDrills: [true] }), null);
assert.deepEqual([...joinLearning(null, learning(legacy), tcp).joined.drills], [...oldFlags, true]);
assert.deepEqual([...joinLearning(null, tcp, learning(legacy)).joined.drills], [...oldFlags, true]);
for (const bad of [null, oldFlags.slice(0, 10), [...oldFlags, 1], [...oldFlags, false, true]]) {
  assert.equal(api.decodeSave({ ...legacy, drills: bad }), null);
}
for (const x of [
  '',
  '{}',
  JSON.stringify(blank()),
  encode(null),
  encode(more),
  encode({ ...base, correct: [true] }),
])
  assert.throws(() => api.syncDocument(x), { name: 'SyntaxError' });

(async () => {
  let body = encode(right),
    next = null,
    writes = 0,
    aborted = 0;
  const fake = {
    async getFile() {
      const snapshot = body;
      return { size: Buffer.byteLength(body), text: async () => snapshot };
    },
    async createWritable(opts) {
      assert.equal(opts.mode, 'exclusive');
      if (next !== null) {
        body = next;
        next = null;
      }
      let temp;
      return {
        write: async (x) => {
          temp = x;
        },
        close: async () => {
          body = temp;
          writes++;
        },
        abort: async () => {
          aborted++;
        },
      };
    },
  };
  const run = (pair, data, create = false, active = () => true) =>
    exchangeFile(fake, pair, data, create, active);
  const changed = decodeLearning(right);
  changed.tasks[7] = true;
  next = encode(changed);
  const result = await run(null, left);
  assert.ok(result.joined.tasks[7]);
  assert.equal(writes, 1);
  const pair = { id, base: result.next };
  await run(pair, result.joined);
  assert.equal(writes, 1, 'read-only check must not rewrite');
  await assert.rejects(run({ id: randomUUID(), base }, left), { name: 'SyntaxError' });
  await assert.rejects(run(null, left, true), { name: 'SyntaxError' });
  body = encode(empty());
  next = 'unrelated';
  await assert.rejects(run(null, left), { name: 'SyntaxError' });
  assert.equal(aborted, 1);
  assert.equal(body, 'unrelated');
  assert.equal(writes, 1);
  body = '';
  await assert.rejects(run(pair, left));
  const created = await run(null, left, true);
  assert.equal(created.id, JSON.parse(body).id);
  assert.equal(JSON.parse(body).progress.notes[0], left.notes[0]);
  console.log(
    'PASS progress merge, notes, review, schema, concurrent updates, file identity and safe writes',
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
