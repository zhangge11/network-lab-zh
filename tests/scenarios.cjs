const { open, pageOf } = require('./driver.cjs'),
  assert = require('node:assert/strict');
async function main(edge) {
  const b = await open(edge);
  let p;
  try {
    p = await pageOf(b, 1280, 800);
    p.setDefaultTimeout(4500);
    const $ = (s) => p.locator(s),
      click = (s) => $(s).click(),
      txt = (s) => $(s).innerText(),
      nav = (i) => click('#labs [data-lab="' + i + '"]'),
      end = () => click('#steps button:last-child'),
      jump = (i) => click('[data-jump="' + i + '"]'),
      opt = (k, v) => $('#f-' + k).selectOption(v),
      seg = (k, v) => click('[data-param="' + k + '"][data-v="' + v + '"]'),
      preset = (i) => click('[data-case="' + i + '"]');
    const phase = async (re) => assert.match(await txt('#phase'), re);
    const has = async (s, re) => assert.match(await txt(s), re);
    await click('header [data-do=guide]');
    await has('#dialogBody', /回看/);
    await click('[data-do=close]');
    await click('header [data-do=terms]');
    await $('#query').fill('RTT');
    await has('#matches', /往返时间/);
    await $('#query').fill('*ZZZ');
    await has('#matches', /没有找到/);
    await p.keyboard.press('Escape');
    await $('#f-domain').fill('https://bad.example');
    assert.ok(await $('#play').isDisabled());
    await has('#err', /去掉协议/);
    await $('#f-domain').fill('例子.测试');
    await click('#single');
    await has('.trace', /xn--/);
    await $('#f-domain').fill('my.lab.example');
    await click('#single');
    await has('.trace', /my.lab.example/);
    await $('#single').focus();
    await p.keyboard.press('ArrowRight');
    await phase(/解析网址/);
    await $('#main').focus();
    await p.keyboard.press('ArrowRight');
    await phase(/查询递归/);
    await p.keyboard.press('ArrowLeft');
    await phase(/解析网址/);
    await end();
    await has('#clock', /252 ms/);
    await opt('dns', 'hit');
    await end();
    await has('#clock', /192 ms/);
    await has('.compare', /252 → 192/);
    await seg('scheme', 'HTTP');
    await end();
    await has('#clock', /152 ms/);
    await opt('dns', 'bad');
    await end();
    await phase(/域名不存在/);
    await preset(0);
    assert.equal(await $('#f-dns').inputValue(), 'hit');
    await click('[data-do=defaults]');
    assert.equal(await $('#f-dns').inputValue(), 'cold');
    await nav(1);
    await $('#f-ip').fill('256.1.1.1');
    assert.ok(await $('#single').isDisabled());
    await $('#f-ip').fill('192.168.1.20');
    await has('.bitResult', /直接/);
    await end();
    await phase(/本地回复/);
    await click('[data-bit="23"]');
    assert.equal(await $('#f-ip').inputValue(), '192.168.0.20');
    await has('.bitResult', /需要路由/);
    await opt('prefix', '16');
    await has('.bitResult', /直接/);
    await end();
    await phase(/本地回复/);
    await preset(1);
    await end();
    await phase(/没有到另一私网/);
    await preset(3);
    await end();
    await phase(/无法正常回包/);
    await click('[data-do=defaults]');
    await opt('gateway', 'off');
    await end();
    await phase(/缺少默认/);
    await nav(2);
    await opt('loss', 'yes');
    await jump(6);
    await has('.metrics', /1 \/ 3/);
    await has('.packetRow', /已丢失/);
    await jump(8);
    await has('.packetRow', /已补回/);
    await end();
    await has('.metrics', /1 次/);
    await has('.metrics', /3 \/ 3/);
    await seg('proto', 'UDP');
    await end();
    await has('.metrics', /2 \/ 3/);
    await has('.metrics', /0 次/);
    assert.equal(await $('#steps button').count(), 4);
    await opt('segments', '5');
    await end();
    await has('.metrics', /4 \/ 5/);
    await opt('port', '9001');
    await end();
    await has('.trace', /ICMP/);
    await seg('proto', 'TCP');
    await end();
    await has('.trace', /RST/);
    await nav(3);
    await seg('method', 'POST');
    await jump(5);
    await has('.viewer pre', /内容不可读/);
    await click('[data-point=client]');
    await has('.viewer pre', /color=blue/);
    await click('[data-point=server]');
    await has('.viewer pre', /POST/);
    await click('[data-point=wire]');
    await seg('scheme', 'HTTP');
    assert.ok(await $('#f-cert').isDisabled());
    await jump(2);
    await has('.viewer pre', /color=blue/);
    await seg('scheme', 'HTTPS');
    await opt('cert', 'wrong');
    await end();
    await phase(/域名不匹配/);
    await opt('cert', 'expired');
    await end();
    await phase(/过期/);
    await nav(4);
    await end();
    await has('.metrics', /79.65 Mbps/);
    for (const [field, value] of [
      ['delay', '200'],
      ['rate', '500'],
      ['drop', '10'],
      ['busy', '60'],
    ]) {
      await $('#f-' + field).fill(value);
      assert.equal(await $('#f-' + field).inputValue(), value);
      await has('#out-' + field, new RegExp(value));
    }
    await end();
    await has('.metrics', /272 ms/);
    await has('.compare', /平均速率/);
    assert.equal(await $('#plot circle').count(), 8);
    await click('#plot [data-sample="3"]');
    await phase(/第 3 秒/);
    await nav(5);
    await opt('mode', 'direct');
    await end();
    await phase(/缺少私网/);
    await opt('mode', 'split');
    await opt('access', 'no');
    await end();
    await phase(/被拒绝/);
    await seg('target', 'public');
    await end();
    await phase(/网站回复/);
    assert.ok(await $('#f-access').isDisabled());
    await opt('mode', 'full');
    await end();
    await phase(/沿隧道返回/);
    await nav(6);
    await opt('port', '2222');
    await end();
    await phase(/被拒绝/);
    assert.equal(await $('#cmd').count(), 0);
    await opt('port', '22');
    await opt('identity', 'changed');
    await end();
    await phase(/变化/);
    assert.equal(await $('#cmd').count(), 0);
    await opt('identity', 'trusted');
    await opt('key', 'no');
    await end();
    await phase(/未获授权/);
    assert.equal(await $('#cmd').count(), 0);
    await opt('key', 'yes');
    await end();
    await phase(/登录/);
    await click('.expand');
    await click('[data-do=details]');
    assert.ok(await $('#cmd').isVisible());
    assert.equal(await p.evaluate(() => document.activeElement.id), 'cmd');
    for (const [cmd, out] of [
      ['whoami', /student$/],
      ['hostname', /lab-vps$/],
      ['pwd', /\/home\/student$/],
      ['ls', /notes\//],
      ['cd notes', /cd notes$/],
      ['pwd', /student\/notes$/],
      ['cat hello.txt', /练习完成/],
      ['cat network.txt', /TCP 端口 22/],
      ['cd ..', /cd \.\.$/],
      ['ls /', /home\/$/],
      ['other <img src=x>', /只支持内置/],
      ['help', /退出会话/],
    ]) {
      await $('#cmd').fill(cmd);
      await p.keyboard.press('Enter');
      await has('#history', out);
    }
    await click('[data-cmd=exit]');
    await has('#history', /连接已关闭/);
    assert.ok(!(await $('#cmd').isVisible()));
    await click('[data-do=reconnect]');
    await click('#play');
    await end();
    assert.ok(await $('#cmd').isVisible());
    await nav(0);
    await p.setViewportSize({ width: 390, height: 844 });
    await click('header [data-do=menu]');
    await nav(2);
    await has('#title', /TCP/);
    await seg('proto', 'UDP');
    await end();
    await phase(/结束发送/);
    await click('header [data-do=menu]');
    await click('#progress');
    await has('.summary', /7 \/ 12/);
    await click('#modal [data-lab="6"]');
    assert.ok(!(await $('#sidebar').isVisible()));
    assert.deepEqual(p.issues, []);
    console.log(
      edge ? 'Edge' : 'Chrome',
      'PASS controls, alternate routes, mobile, terminal, no network requests or errors',
    );
  } catch (e) {
    if (p) await p.screenshot({ path: edge ? 'edge-case.png' : 'chrome-case.png' });
    throw e;
  } finally {
    await b.close();
  }
}
Promise.allSettled(require('./driver.cjs').engines.map(main)).then((rr) => {
  for (const r of rr)
    if (r.status === 'rejected') {
      console.error(r.reason);
      process.exitCode = 1;
    }
});
