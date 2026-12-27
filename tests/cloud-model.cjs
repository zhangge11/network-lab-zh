// Protocol correctness only. No external credentials, endpoints or real user records.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { webcrypto } = require('node:crypto');
const read = (file) => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
const { cloudCrypto, blank, readCloud, learning } = vm.runInNewContext(
  read('state.js') + '\n' + read('cloud-crypto.js') + '\n;({cloudCrypto,blank,readCloud,learning})',
  {
    labs: Array.from({ length: 12 }, () => ({ quiz: [0, 1, 2] })),
    drills: new Array(11),
    localStorage: { getItem: () => null },
    crypto: webcrypto,
    btoa,
    atob,
    TextEncoder,
    TextDecoder,
    Uint8Array,
  },
);
(async () => {
  const code = cloudCrypto.generate(),
    a = await cloudCrypto.derive(code);
  const b = await cloudCrypto.derive(code.match(/.{4}/g).join('-').toLowerCase());
  assert.equal(code.length, 32);
  assert.equal(a.auth.length, 43);
  assert.equal(a.auth === b.auth, true);
  assert.equal(a.aes.extractable, false);
  assert.throws(() => cloudCrypto.normalize('invalid'));
  const model = blank();
  model.last = 3;
  model.tasks[2] = true;
  model.misses[1][1] = true;
  model.notes[5] = '中文 🛰️\n两行记录';
  model.dark = true;
  const encrypted = await cloudCrypto.encrypt(a.aes, model, 12);
  assert.notEqual(await cloudCrypto.encrypt(a.aes, model, 12), encrypted);
  // Compare data in one realm. The fixture's outer array and the VM's JSON arrays have different prototypes.
  const decoded = await cloudCrypto.decrypt(b.aes, encrypted, 12);
  assert.deepEqual(structuredClone(decoded), structuredClone(learning(model)));
  assert.equal('dark' in decoded,false);
  await assert.rejects(cloudCrypto.decrypt(b.aes, encrypted, 13), /invalid/);
  await assert.rejects(cloudCrypto.decrypt(b.aes, 'not-a-snapshot', 12), /invalid/);
  const other = await cloudCrypto.derive(cloudCrypto.generate());
  await assert.rejects(cloudCrypto.decrypt(other.aes, encrypted, 12), /invalid/);
  model.notes = Array.from({ length: 12 }, () => '\u0001'.repeat(2000));
  const full = await cloudCrypto.encrypt(a.aes, model, 13);
  assert.ok(full.length <= 210000);
  assert.equal((await cloudCrypto.decrypt(b.aes, full, 13)).notes[7].length, 2000);
  const info = {
    id: webcrypto.randomUUID(),
    base: learning(model),
    rev: 1,
    conflicts: [],
    time: Date.now(),
  };
  assert.ok(readCloud(info));
  assert.equal(readCloud({ ...info, rev: -1 }), null);
  assert.equal(readCloud({ ...info, conflicts: [{ i: 150, local: '', other: '' }] }), null);
  console.log(
    'PASS Web Crypto round trip, code normalization, metadata validation, maximum note size',
  );
})().catch((e) => {
  console.error(e.name, e.stack.split('\n').slice(-2).join(' '));
  process.exitCode = 1;
});
