const fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
const src = ['models', 'course', 'advanced']
  .map((p) => fs.readFileSync(require('node:path').resolve(__dirname, '..', 'src', p + '.js'), 'utf8'))
  .join('\n');
const lib = vm.runInNewContext(
  src + '\n;({labs,domainError,ipError,subnet,v4,definitions,asciiDomain,fragmentPlan,parseSix})',
  { URL, icons: {}, tasks: [] },
);
const { labs, domainError, ipError, subnet, v4 } = lib;
assert.equal(lib.asciiDomain('例子.测试'), 'xn--fsqu00a.xn--0zwm56d');
assert.equal(lib.asciiDomain('WWW.EXAMPLE.COM.'), 'www.example.com');
const defaults = (i) => Object.fromEntries(labs[i].params.map((f) => [f.id, f.value]));
const run = (i, p) => labs[i].model({ ...defaults(i), ...p });
let count = 0,
  stepCount = 0;
assert.equal(labs.length, 12);
for (let i = 0; i < labs.length; i++) {
  const l = labs[i],
    set = [];
  for (const f of l.params) {
    const vars =
      f.type === 'range'
        ? [f.min, +f.value, Math.round(f.max / 2), f.max].map(String)
        : f.type === 'text'
          ? i === 0
            ? ['s.study.example', 'www.example.com', 's.invalid']
            : [
                '192.168.1.120',
                '192.168.1.22',
                '192.168.2.20',
                '10.0.0.3',
                '198.51.100.5',
                '172.16.10.3',
                '172.32.0.5',
              ]
          : f.opts.map((t) => (typeof t === 'string' ? t : t[0]));
    if (f.id === 'payload')
      vars.splice(
        0,
        vars.length,
        ...[1, 1232, 1233, 1252, 1253, 1352, 1372, 1452, 1453, 1464, 1472, 1473, 2960, 3800].map(
          String,
        ),
      );
    if (f.id === 'ttl') vars.splice(0, vars.length, ...[1, 2, 3, 4, 5, 6, 7, 8].map(String));
    set.push([...new Set(vars)].map((v) => ({ [f.id]: v })));
  }
  const variants = set.reduce((a, b) => a.flatMap((p) => b.map((v) => ({ ...p, ...v }))), [{}]);
  for (const v of variants) {
    const m = run(i, v);
    assert.ok(!l.validate?.(v));
    assert.ok(m.steps.length >= 2);
    let time = 0;
    for (const e of m.links) {
      assert.ok(m.nodes.some((n) => n.id === e.a));
      assert.ok(m.nodes.some((n) => n.id === e.b));
    }
    for (const step of m.steps) {
      assert.equal(step.cost + time, step.time);
      time = step.time;
      assert.ok(
        /[^\s]/.test(step.body) &&
          step.trace &&
          !step.trace.includes('undefined') &&
          !step.trace.includes('NaN'),
      );
      const a = step.route.split(' ');
      for (let j = 0; j < a.length; j++) {
        const k = a[j].replace('-', ''),
          edge = m.links.find((x) => x.id === k);
        if (!edge) {
          assert.ok(m.nodes.some((n) => n.id === k));
          assert.equal(a.length, 1);
          continue;
        }
        if (j > 0) {
          const prev = m.links.find((x) => x.id === a[j - 1].replace('-', ''));
          assert.equal(a[j - 1][0] === '-' ? prev.a : prev.b, a[j][0] === '-' ? edge.b : edge.a);
        }
      }
      stepCount++;
    }
    const end = m.steps.at(-1);
    switch (i) {
      case 0:
        assert.equal(!!end.fail, v.dns === 'bad' || v.domain.endsWith('invalid'));
        if (!end.fail) {
          assert.equal(end.time, (v.scheme === 'HTTPS' ? 252 : 212) - (v.dns === 'hit' ? 60 : 0));
          assert.equal(
            m.steps.some((s) => s.route === 'q'),
            v.dns !== 'hit',
          );
          assert.ok(end.page);
        }
        break;
      case 1:
        assert.equal(
          m.same,
          v.ip.startsWith('192.168.1.')
            ? v.ip.endsWith('.22') || +v.prefix <= 25
            : v.ip === '192.168.2.20' && +v.prefix <= 20,
        );
        assert.equal(
          !!end.fail,
          !m.same && (v.gateway === 'off' || v.nat === 'off' || !/^(198|172\.32)/.test(v.ip)),
        );
        if (m.same) assert.ok(!m.steps.some((s) => s.route.includes('g')));
        break;
      case 2:
        assert.equal(!!end.fail, v.port !== '9000');
        if (!end.fail) {
          assert.equal(
            m.steps.filter((s) => s.received).length,
            +v.segments - (v.proto === 'UDP' && v.loss === 'yes' ? 1 : 0),
          );
          assert.equal(
            m.steps.filter((s) => s.retry).length,
            v.proto === 'TCP' && v.loss === 'yes' ? 1 : 0,
          );
          assert.equal(
            m.steps.filter((s) => s.title.includes('挥手')).length,
            v.proto === 'TCP' ? 4 : 0,
          );
          assert.equal(
            m.steps.filter((s) => s.title.includes('握手')).length,
            v.proto === 'TCP' ? 3 : 0,
          );
        }
        break;
      case 3:
        assert.equal(!!end.fail, v.scheme === 'HTTPS' && v.cert !== 'ok');
        if (end.fail) assert.ok(!m.steps.some((s) => s.wire));
        else {
          assert.equal(m.steps.find((s) => s.wire).wire.startsWith(v.method), true);
          assert.equal(end.sealed, v.scheme === 'HTTPS');
        }
        break;
      case 4:
        assert.equal(m.samples.length, 8);
        assert.ok(m.total >= 0 && m.total <= +v.rate);
        assert.ok(m.samples.every((t) => t <= +v.rate * (1 - v.busy / 100)));
        assert.equal(
          end.time,
          8000 + 2 * Number(v.delay) + Math.round(200 * (Number(v.busy) / 100) ** 2),
        );
        break;
      case 5:
        assert.equal(!!end.fail, v.target === 'private' && (v.access === 'no' || v.mode === 'direct'));
        assert.equal(
          m.steps.some((s) => s.route === 't'),
          v.mode === 'full' || (v.mode === 'split' && v.target === 'private'),
        );
        break;
      case 6:
        assert.equal(!!end.login, v.port === '22' && v.identity === 'trusted' && v.key === 'yes');
        assert.notEqual(!!end.login, !!end.fail);
        break;
      case 7: {
        const noLease = v.assign === 'auto' && v.dhcp === 'off';
        assert.equal(!!end.fail, noLease || (v.arp === 'cold' && v.reply === 'no'));
        assert.equal(
          m.steps.some((s) => s.assigned),
          !noLease,
        );
        assert.equal(m.steps.filter((s) => s.dhcp).length, noLease ? 1 : v.assign === 'auto' ? 4 : 0);
        assert.equal(
          m.steps.some((s) => s.mapped),
          !end.fail,
        );
        break;
      }
      case 8: {
        const has4 = v.stack !== '6' && v.records !== 'aaaa',
          has6 = v.stack !== '4' && v.records !== 'a';
        const winner = has6 && v.six === 'fast' ? 6 : has4 ? 4 : has6 && v.six === 'slow' ? 6 : null;
        assert.equal(m.winner, winner);
        assert.equal(end.winner ?? null, winner);
        assert.equal(!!end.fail, !winner);
        if (winner === 4) assert.equal(end.time, 14 + (has6 ? 250 : 0) + 65);
        if (winner === 6) assert.equal(end.time, 14 + (v.six === 'slow' ? 430 : 45));
        break;
      }
      case 9: {
        const whole = +v.payload + (v.family === '6' ? 48 : 28);
        assert.equal(m.whole, whole);
        assert.equal(!!end.fail, whole > +v.mtu && (v.family === '6' || v.df === 'block'));
        if (!end.fail) {
          assert.equal(
            m.parts.reduce((sum, p) => sum + p.size, 0),
            8 + Number(v.payload),
          );
          assert.equal(m.steps.filter((s) => s.piece).length, m.parts.length);
          assert.ok(m.parts.every((part) => part.total <= +v.mtu && part.unit === part.start / 8));
        } else assert.equal(m.parts.length, 0);
        break;
      }
      case 10: {
        const hops =
          v.dest === '192.0.2.50'
            ? v.fallback === 'yes'
              ? 4
              : 0
            : v.dest === '203.0.113.70' && v.special === 'yes'
              ? 2
              : 3;
        assert.equal(m.best?.hops ?? 0, hops);
        assert.equal(!!end.fail, !hops || +v.ttl <= hops);
        if (hops) assert.equal(end.remaining, Math.max(0, +v.ttl - hops));
        break;
      }
      case 11: {
        const success = v.bind === 'nic' && v.rule === 'allow' && v.connect === v.service;
        assert.equal(!!end.fail, !success);
        assert.equal(!!end.page, success);
        assert.equal(!!end.drop, v.rule === 'deny');
        break;
      }
    }
    count++;
  }
  console.log('Lab', i + 1, variants.length, 'settings passed');
}
assert.equal(subnet('192.168.1.10', 24).count, 254);
assert.equal(subnet('192.168.1.10', 16).end, '192.168.255.255');
assert.equal(subnet('192.168.1.10', 27).mask, '255.255.255.224');
for (let d of ['https://abc.com', 'test', '', 'a..b', '-ab.com', 'foo.123', '1.2.3.4', 'a.foo\nbar'])
  assert.ok(domainError(d));
for (let d of ['256.0.0.1', '012.3.4.5', '3.2.1', 'a.b.c.d', '1..0.4']) assert.ok(!v4(d));
for (let d of [
  '127.0.0.1',
  '0.0.0.0',
  '192.168.1.255',
  '192.168.1.1',
  '192.168.1.10',
  '255.255.255.255',
  '224.0.0.1',
])
  assert.ok(ipError({ ...defaults(1), ip: d }));
assert.ok(run(4, { busy: '10' }).total > run(4, { busy: '50' }).total);
assert.ok(run(4, { drop: '0' }).total > run(4, { drop: '10' }).total);
console.log('PASS', count, 'scenarios,', stepCount, 'steps, plus input checks');

for (const addr of [
  '1:2:3:4:5:6:7:8',
  '::',
  '1::',
  '::1',
  '2001:0db8:0:0:ff00:42:8329:0001',
  '2001:db8::42',
]) {
  const parsed = lib.parseSix(addr);
  assert.ok(parsed);
  assert.equal(parsed.full.length, 39);
  assert.equal(lib.parseSix(parsed.short).full, parsed.full);
}
for (const bad of [
  '2:::f',
  '::1::',
  '1:2:3:4',
  '2001:abcg::1',
  '12345::1',
  '2001:db8::1/64',
  '1:2:3:4:5:6:7:8:9',
  '1:2:3:4:5:6:7::8',
])
  assert.equal(lib.parseSix(bad), null);
assert.equal(lib.parseSix('2001:0:0:1:0:0:1:2').short, '2001::1:0:0:1:2');
assert.equal(lib.parseSix('2001:0:1:2:3:4:5:6').short, '2001:0:1:2:3:4:5:6');
let plans = 0;
for (const mtu of [1280, 1400, 1492, 1500])
  for (let payload = 1; payload <= 3800; payload++) {
    const parts = lib.fragmentPlan(payload + 8, mtu);
    let offset = 0;
    for (const p of parts) {
      assert.ok(p.total <= mtu);
      assert.ok(p.total > 20);
      assert.equal(p.start, offset);
      assert.equal(p.unit * 8, offset);
      if (p.mf) assert.equal(p.size % 8, 0);
      offset += p.size;
    }
    assert.equal(offset, payload + 8);
    assert.equal(parts.at(-1).mf, 0);
    plans++;
  }
console.log('PASS IPv6 normalization and', plans, 'IPv4 fragmentation cases');
