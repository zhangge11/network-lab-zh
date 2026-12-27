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
db.close();
console.log(
  'PASS D1-compatible SQL, CORS, record isolation, atomic revision check, size and room caps, delete',
);
