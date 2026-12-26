let motion = [],
  ball = null;
function layout() {
  if (!model) return;
  const scene = $('scene'),
    w = scene.clientWidth,
    h = scene.clientHeight,
    sm = w < 590,
    complex = [0, 1, 5, 8].includes(lab);
  if (!w || !h) return;
  let coords = {};
  const tiny =
    lab === 1
      ? { c: [23, 25], l: [77, 25], g: [23, 68], w: [77, 68] }
      : lab === 5
        ? { c: [50, 18], v: [22, 46], l: [22, 78], i: [78, 46], w: [78, 78] }
        : { c: [50, 18], d: [22, 46], a: [22, 78], i: [78, 46], w: [78, 78] };
  const sz = Math.min(
    w * (complex ? 0.142 : 0.17),
    h * (lab === 4 ? 0.29 : complex ? 0.35 : 0.44),
    complex ? 174 : 205,
  );
  let items = '',
    paths = '',
    tags = '';
  for (const obj of model.nodes) {
    const pos = sm && complex ? tiny[obj.id] : [obj.x, obj.y];
    if (lab === 5 && obj.id === 'l' && !sm) {
      pos[0] = 83;
      pos[1] = 25;
    }
    const inset = sm && !complex ? Math.max(0, 59 - w * 0.13) : 0;
    const x = (w * pos[0]) / 100 + (obj.x < 25 ? inset : obj.x > 75 ? -inset : 0),
      y = (h * pos[1]) / 100;
    const k =
      lab === 5 && obj.id === 'l'
        ? 0.98
        : obj.art === 'pc' || obj.art === 'shell'
          ? 1.17
          : obj.art === 'cloud'
            ? 0.98
            : 1;
    const width = sm && complex ? Math.min(104, w * 0.26) : sz * k;
    const height = width * 0.81;
    coords[obj.id] = { x, y, width, height };
    const sub =
      sm && !complex && obj.sub.includes(':') ? esc(obj.sub).replace(':', '<br>端口 ') : esc(obj.sub);
    items += `<button class="device" id="node-${obj.id}" data-node="${obj.id}" style="left:${x}px;top:${y}px;--wide:${width}px;--high:${height}px" aria-label="${esc(obj.name + '，' + obj.sub + '，查看说明')}"><span class="artbox">${svgArt(obj.art)}</span><span class="deviceName">${obj.name}</span><span class="deviceSub">${sub}</span></button>`;
  }
  for (const e of model.links) {
    const A = coords[e.a],
      B = coords[e.b],
      dx = B.x - A.x,
      dy = B.y - A.y,
      isVert = sm && complex && Math.abs(dy) > 50;
    let sx = A.x + A.width * 0.49,
      sy = A.y,
      ex = B.x - B.width * 0.49,
      ey = B.y,
      tx = (sx + ex) * 0.5,
      ty = sy - 18,
      path = '',
      alt = false;
    if (isVert) {
      sx = A.x;
      sy = A.y + A.height * 0.49 + 40;
      ex = B.x;
      ey = B.y - B.height * 0.5;
      if (Math.abs(dx) > 35) {
        if (e.bend) {
          sx = A.x + A.width * 0.46;
          sy = A.y;
          ex = B.x - B.width * 0.5;
          ey = B.y;
          path = `M${sx},${sy} C${sx + 70},${sy} ${ex - 70},${ey} ${ex},${ey}`;
        } else {
          sx = A.x + Math.sign(dx) * A.width * 0.54;
          sy = A.y;
          path = `M${sx},${sy} Q${ex},${sy} ${ex},${ey}`;
        }
        tx = ex;
        ty = sy - 13;
      } else {
        path = `M${sx},${sy} L${ex},${ey}`;
        tx = sx + (A.x > w / 2 ? -1 : 1) * 53;
        ty = (sy + ey) / 2;
        alt = true;
      }
    } else if (Math.abs(dy) > 22) {
      const len = ex - sx;
      const off = e.bend || lab === 1 ? 0.5 : 0.4;
      path = `M${sx},${sy} C${sx + len * off},${sy} ${sx + len * (1 - off) - len * 0.25},${ey} ${ex},${ey}`;
      tx = sx + len * 0.64;
      ty = ey + (dy < 0 ? -15 : 14);
    } else {
      path = `M${sx},${sy} L${ex},${ey}`;
      if (lab === 5 && e.id === 'w') ty = sy + 17;
    }
    paths += `<g class="edge ${e.color}" id="edge-${e.id}"><path d="${path}"/><circle cx="${sx}" cy="${sy}" r="3.5"/><circle cx="${ex}" cy="${ey}" r="3.5"/></g>`;
    if (e.label && (!sm || complex))
      tags += `<span class="pathTag ${e.color}${alt ? ' vertical' : ''}" id="tag-${e.id}" style="left:${tx}px;top:${ty}px">${esc(e.label)}</span>`;
  }
  scene.innerHTML =
    `<svg class="routes" width="${w}" height="${h}" aria-hidden="true">${paths}</svg>${tags}${items}<div id="packet"></div>` +
    (lab === 4 ? '<div id="plot"></div>' : '') +
    (!complex && lab !== 4 ? '<div id="bubble"></div>' : '');
  showFrame();
}
function showFrame() {
  if (!$('packet')) return;
  const s = curr();
  const finished = idx === model.steps.length && s;
  const label = errors
    ? '请检查参数'
    : !s
      ? '等待开始'
      : s.fail
        ? s.title
        : finished
          ? '完成 · ' + s.title
          : s.title;
  $('phase').className = s?.fail || s?.drop ? 'warn' : finished ? 'ok' : s ? 'active' : '';
  $('phase').innerHTML = '<i></i>' + esc(label);
  $('clock').innerHTML = ico('clock', 15) + (s?.time || 0) + ' ms';
  motion = [];
  ball = $('packet');
  ball.hidden = true;
  const route = s?.route?.split(' ') || [];
  const hot = new Set();
  for (const e of model.links) {
    const on = route.includes(e.id) || route.includes('-' + e.id);
    $('edge-' + e.id).classList.toggle('moving', on);
    $('edge-' + e.id).classList.toggle('lost', !!(on && s?.drop));
    if ($('tag-' + e.id)) $('tag-' + e.id).classList.toggle('moving', on);
    if (on) {
      hot.add(e.a);
      hot.add(e.b);
    }
  }
  for (const k of route) {
    const path = $('edge-' + k.replace('-', ''))?.querySelector('path');
    if (path) motion.push({ path, len: path.getTotalLength(), flip: k.startsWith('-') });
    else hot.add(k);
  }
  for (const o of model.nodes) {
    const el = $('node-' + o.id);
    el.classList.toggle('on', hot.has(o.id));
    el.classList.toggle('local', hot.has(o.id) && !motion.length);
    if (o.id === 'c' && o.art === 'pc') {
      const kind = s?.page ? 'page' : 'pc';
      if (el.dataset.kind !== kind) {
        el.querySelector('.artbox').innerHTML = svgArt(kind);
        el.dataset.kind = kind;
      }
    }
  }
  if (motion.length) {
    ball.hidden = false;
    ball.className = (s.sealed ? 'sealed' : '') + (s.drop ? ' dropped' : '');
    ball.innerHTML = s.sealed
      ? ico('lock', 16)
      : '<svg width="20" height="16" viewBox="0 0 20 16" fill="none"><rect x="1" y="1" width="18" height="14" rx="2" stroke="white" stroke-width="1.6"/><path d="M2 3l8 6 8-6" stroke="white" stroke-width="1.6"/></svg>';
    packetAt(fraction);
  }
  if (lab === 4) drawCompare();
  if ($('bubble')) {
    const b = $('bubble'),
      text = s
        ? s.trace.split('\n')[0]
        : [
            '',
            '',
            '从左到右发送数据，沿原路返回确认',
            '点击设备可以查看它的作用',
            '',
            '',
            '点击“开始实验”模拟登录',
          ][lab];
    b.className = s?.fail ? 'bad' : s ? 'shown' : '';
    b.innerHTML = s
      ? '<code>' +
        esc(lab === 3 && point === 'wire' && s.wire && s.sealed ? 'TLS · 受保护的应用数据' : text) +
        '</code>'
      : text || '点击设备可以查看它的作用';
  }
}
function packetAt(t) {
  if (!motion.length || !ball) return;
  if (saved.reduced) t = 1;
  const drop = curr()?.drop;
  const f = Math.max(0, Math.min(drop ? 0.58 : 0.9999, t));
  const pos = f * motion.length,
    m = motion[Math.floor(pos)];
  const u = pos % 1;
  const pt = m.path.getPointAtLength(m.len * (m.flip ? 1 - u : u));
  ball.style.left = pt.x + 'px';
  ball.style.top = pt.y + 'px';
  if (drop && t >= 0.58 && !ball.classList.contains('crossed')) {
    ball.innerHTML = ico('x');
    ball.classList.add('crossed');
  }
  if (drop && t < 0.58 && ball.classList.contains('crossed')) {
    ball.innerHTML = ico('file', 16);
    ball.classList.remove('crossed');
  }
}
