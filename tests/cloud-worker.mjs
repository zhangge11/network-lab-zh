// SQLite-backed local fixture for the Worker. Requires Node.js 22.13+.
import { DatabaseSync } from 'node:sqlite';
import { webcrypto, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import worker from '../cloud/worker.mjs';
globalThis.crypto ??= webcrypto;
const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../cloud/schema.sql', import.meta.url), 'utf8'));
const env = {
  DB: {
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {
        bind(...args) {
          return {
            run: () => ({ meta: stmt.run(...args) }),
            first: () => stmt.get(...args) || null,
          };
        },
      };
    },
  },
};
const origin = 'https://zhangge11.github.io';
const url = 'https://worker.example/api/v1/sync';
const token = () => randomBytes(32).toString('base64url');
const send = (body, src = origin) =>
  worker.fetch(
    new Request(url, {
      method: 'POST',
      headers: { origin: src, 'content-type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify(body),
    }),
    env,
  );
const auth = token();
const create = { auth, op: 'new', rev: 0, cipher: token() };
assert.equal((await send(create, 'https://example.org')).status, 403);
assert.equal((await send({ ...create, auth: 'short' })).status, 400);
assert.equal((await send({ ...create, cipher: 'x'.repeat(220000) })).status, 413);
assert.equal((await send(create)).status, 201);
assert.equal((await send(create)).status, 409);
const row = db.prepare('SELECT room,rev FROM netlab_spaces').get();
assert.ok(row.room !== auth && row.rev === 1);
const pull = { auth, op: 'pull', rev: 0 };
assert.equal((await send({ ...pull, auth: token() })).status, 404);
const response = await send(pull, 'null');
assert.equal(response.headers.get('access-control-allow-origin'), 'null');
assert.equal((await response.json()).cipher === create.cipher, true);
assert.deepEqual(await (await send({ ...pull, rev: 1 })).json(), { rev: 1 });
const push = { auth, op: 'put', rev: 1, cipher: token() };
const race = await Promise.all([send(push), send({ ...push, cipher: token() })]);
assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
assert.equal((await send({ auth, op: 'delete', rev: 1 })).status, 409);
assert.equal((await send({ auth, op: 'delete', rev: 2 })).status, 204);
assert.equal((await send(pull)).status, 404);
for (let i = 0; i < 40; i++) assert.equal((await send({ ...create, auth: token() })).status, 201);
assert.equal((await send({ ...create, auth: token() })).status, 429);

// Use fixed timestamps so the exact 180-day and one-minute boundaries cannot
// drift during a CI run. All data lives in this process's in-memory database.
const realNow = Date.now;
const day = 86400000, now = 1800000000000, cutoff = now - 180 * day;
const count = () => db.prepare('SELECT count(*) AS n FROM netlab_spaces').get().n;
const byId = (id) => db.prepare('SELECT * FROM netlab_spaces WHERE room=?').get(id);
const add = db.prepare('INSERT INTO netlab_spaces VALUES(?,7,?,?,?)');
function fillTo(size) {
  for (let i = count(); i < size; i++) add.run('filler-' + i, token(), now - 2 * day, now - day);
}
const fresh = () => ({ ...create, auth: token(), cipher: token() });
try {
  Date.now = () => now;
  db.exec('DELETE FROM netlab_spaces');
  const reader = fresh();
  assert.equal((await send(reader)).status, 201);
  const readerID = db.prepare('SELECT room FROM netlab_spaces').get().room;
  db.prepare('UPDATE netlab_spaces SET created=?, modified=?').run(cutoff - day, cutoff - 10);
  assert.deepEqual(await (await send({ ...pull, auth: reader.auth, rev: 1 })).json(), { rev: 1 });
  assert.equal(byId(readerID).modified, now);
  Date.now = () => now + day - 1;
  assert.deepEqual(await (await send({ ...pull, auth: reader.auth })).json(), { rev: 1, cipher: reader.cipher });
  assert.equal(byId(readerID).modified, now);
  Date.now = () => now;

  add.run('old-b', token(), cutoff - 2 * day, cutoff - 2);
  add.run('old-a', token(), cutoff - 2 * day, cutoff - 2);
  add.run('old-c', token(), cutoff - day, cutoff - 1);
  add.run('exact', token(), cutoff - day, cutoff);
  add.run('recent-write', token(), cutoff - day, now - 10);
  fillTo(2047);
  const first = fresh();
  assert.equal((await send(first)).status, 201);
  assert.equal(count(), 2048);
  assert.ok(byId('old-a')); // no cleanup below capacity
  assert.equal((await send(first)).status, 409);
  assert.ok(byId('old-a')); // duplicates do not reclaim a room

  // A new registration must not consume a stale room to bypass the rate limit.
  db.prepare("UPDATE netlab_spaces SET created=? WHERE room IN (SELECT room FROM netlab_spaces WHERE room LIKE 'filler-%' LIMIT 39)").run(now - 59999);
  assert.equal(db.prepare('SELECT count(*) AS n FROM netlab_spaces WHERE created>?').get(now - 60000).n, 40);
  assert.equal((await send(fresh())).status, 429);
  assert.ok(byId('old-a'));
  db.prepare('UPDATE netlab_spaces SET created=? WHERE created=?').run(now - 60000, now - 59999);

  // A failed replacement cannot orphan either space or remove its old data.
  const old = byId('old-a');
  db.exec("CREATE TRIGGER reject_move BEFORE UPDATE OF room ON netlab_spaces BEGIN SELECT RAISE(ABORT,'fixture'); END;");
  assert.equal((await send(fresh())).status, 503);
  assert.deepEqual(byId('old-a'), old);
  db.exec('DROP TRIGGER reject_move');

  const replacement = fresh();
  assert.equal((await send(replacement)).status, 201);
  assert.equal(count(), 2048);
  assert.equal(byId('old-a'), undefined);
  assert.ok(byId('old-b') && byId('old-c'));
  const restored = db.prepare('SELECT * FROM netlab_spaces WHERE cipher=?').get(replacement.cipher);
  assert.deepEqual([restored.rev,restored.created,restored.modified], [1,now,now]);
  assert.deepEqual(await (await send({ ...pull, auth: replacement.auth })).json(),
    { rev: 1, cipher: replacement.cipher });
  const contenders = [fresh(),fresh(),fresh()];
  const responses = await Promise.all(contenders.map((v) => send(v)));
  assert.deepEqual(responses.map((v) => v.status).sort(), [201,201,429]);
  assert.equal(byId('old-b'), undefined);
  assert.equal(byId('old-c'), undefined);
  assert.equal(count(), 2048);
  assert.equal((await send(fresh())).status, 429);
  assert.equal(byId('exact').modified, cutoff);
  assert.equal(byId('recent-write').modified, now - 10);
  assert.equal(byId(readerID).cipher, reader.cipher);
  Date.now = () => now + 1;
  assert.equal((await send(fresh())).status, 201);
  assert.equal(byId('exact'), undefined);
  assert.equal(count(), 2048);
  assert.equal((await send({ ...push, auth: reader.auth })).status, 200);
  assert.equal(byId(readerID).modified, now + 1);

  Date.now = () => now + day + 1;
  const current = { ...pull, auth: reader.auth, rev: 2 };
  assert.deepEqual(await (await send(current)).json(), { rev: 2 });
  assert.equal(byId(readerID).modified, now + day + 1);
  // Simulate a concurrent deletion winning between the SELECT and idle refresh.
  db.exec(`CREATE TRIGGER gone BEFORE UPDATE OF modified ON netlab_spaces BEGIN
    DELETE FROM netlab_spaces WHERE room=OLD.room;
    SELECT RAISE(IGNORE);
  END;`);
  Date.now = () => now + 2 * day + 1;
  assert.equal((await send(current)).status, 404);
  assert.equal(byId(readerID), undefined);
  assert.equal(count(), 2047);
  db.exec('DROP TRIGGER gone');
} finally {
  Date.now = realNow;
}
db.close();
console.log(
  'PASS D1-compatible SQL, CORS, CAS, size and room caps, delete, atomic idle turnover, daily read touch and boundaries',
);
