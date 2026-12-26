const icons = {
  globe:
    '<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.1" ry="9.5"/><path d="M3 12h18M4.6 6.7q7.4 3 14.8 0M4.6 17.3q7.4-3 14.8 0"/>',
  route:
    '<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M8 6h9a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h9"/>',
  arrows: '<path d="M3 7h17l-4.5-4.5M21 17H4l4.5 4.5"/>',
  shield: '<path d="M12 2 4 5v6q0 7 8 11 8-4 8-11V5Z"/><path d="m8.4 11.9 2.5 2.5 4.9-5"/>',
  gauge:
    '<path d="M3.6 18a10 10 0 1 1 16.8 0H3.6ZM12 14l5-6M5.5 12h1M8 7l.6 1M12 5.5V7"/><circle cx="12" cy="14" r="1.3"/>',
  cloud: '<path d="M6.5 19a5.4 5.4 0 0 1-1-10.7A7 7 0 0 1 19 10.5 4.3 4.3 0 0 1 18 19Z"/>',
  term: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m6.5 9 3 3-3 3M12.5 15H17"/>',
  check: '<path d="m4.5 12.5 5 5 10-11"/>',
  done: '<circle cx="12" cy="12" r="9.5"/><path d="m7.5 12 3 3 6-6"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9.1 9a3 3 0 1 1 4.6 2.5c-1.1.7-1.7 1.2-1.7 2.4M12 17v.1"/>',
  book: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14Z"/>',
  play: '<path d="M6 4q0-2 2-.9l12 7.8q1.7 1.1 0 2.2L8 21q-2 1-2-1Z" stroke="none" fill="currentColor"/>',
  pause: '<path d="M6 4h4v16H6zM14 4h4v16h-4z" stroke="none" fill="currentColor"/>',
  step: '<path d="M5.5 5 15 12l-9.5 7ZM19 5v14"/>',
  reset: '<path d="M3 4v6h6M3.5 9a9 9 0 1 1 .5 7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  next: '<path d="M3 12h17M14 5l7 7-7 7"/>',
  prev: '<path d="M21 12H4M10 5l-7 7 7 7"/>',
  expand: '<path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/>',
  shrink: '<path d="M3 8h5V3M21 8h-5V3M3 16h5v5M21 16h-5v5"/>',
  activity: '<path d="M2 12h5l3-9 4.5 18 3-9H22"/>',
  bulb: '<path d="M9 17c0-3-4-4-4-8a7 7 0 1 1 14 0c0 4-4 5-4 8ZM10 21h4"/>',
  quiz: '<path d="M9 5H6q-2 0-2 2v13q0 2 2 2h12q2 0 2-2V7q0-2-2-2h-3M8.5 13l2 2 5-5"/><rect x="9" y="2" width="6" height="5" rx="1.5"/>',
  list: '<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1"/>',
  x: '<path d="M5 5l14 14M19 5 5 19"/>',
  menu: '<path d="M3 5h18M3 12h18M3 19h18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  chart: '<path d="M4 20v-8M12 20V4M20 20V9" stroke-width="3"/>',
  file: '<path d="M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h6"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M7 10V7a5 5 0 1 1 10 0v3M12 14v3"/>',
  lens: '<circle cx="10" cy="10" r="7.5"/><path d="m16 16 5 5"/>',
  info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5M12 7.5v.2"/>',
  spark:
    '<path d="M11 3c1.4 6.2 2.6 7.5 9 9-6.4 1.5-7.6 2.8-9 9-1.5-6.2-2.7-7.5-9-9 6.3-1.5 7.5-2.8 9-9ZM19 2v5M16.5 4.5h5"/>',
  target:
    '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.5"/>',
  downfile: '<path d="M12 2v13M7 10l5 5 5-5M3 16v5h18v-5"/>',
  upfile: '<path d="M12 16V3M7 8l5-5 5 5M3 16v5h18v-5"/>',
  sliders:
    '<path d="M3 6h4M11 6h10M3 18h10M17 18h4"/><circle cx="9" cy="6" r="2.2"/><circle cx="15" cy="18" r="2.2"/>',
};
function ico(name, sz = 18) {
  return (
    '<svg class="ic" width="' +
    sz +
    '" height="' +
    sz +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    icons[name] +
    '</svg>'
  );
}
function symbols() {
  const gradients = {
    screen: ['#73d4ff', '#246bfc', '#224bd2'],
    metal: ['#eef7ff', '#c1d7ff'],
    side: ['#b1cbf9', '#7ba3ec'],
    night: ['#465b88', '#172c54'],
    aqua: ['#41deca', '#0ca9a2'],
    purple: ['#a29afd', '#6452ea'],
    cloud: ['#ffffff', '#e0f0ff'],
    base: ['#7cb0ff', '#2467ef'],
  };
  return (
    '<svg width="0" height="0"><defs>' +
    Object.entries(gradients)
      .map(
        ([k, c]) =>
          '<linearGradient id="g' +
          k +
          '" x1="0" x2="0.7" y1="0" y2="1">' +
          c
            .map((s, i) => '<stop offset="' + i / (c.length - 1) + '" stop-color="' + s + '"/>')
            .join('') +
          '</linearGradient>',
      )
      .join('') +
    '</defs></svg>'
  );
}
function svgArt(type, label) {
  const art = (s, view = '0 0 160 130') =>
    '<svg class="art" viewBox="' +
    view +
    '" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linejoin="round" stroke-linecap="round">' +
    s +
    '</svg>';
  const globe = (x, y, k, c) =>
    `<g transform="translate(${x} ${y}) scale(${k})" stroke="${c}" stroke-width="2.4"><circle r="18"/><ellipse rx="8.3" ry="18"/><path d="M-18 0H18M-15-10Q0-4 15-10M-15 10Q0 4 15 10"/></g>`;
  const soft = '<ellipse cx="80" cy="108" rx="60" ry="13" fill="#5792e9" opacity=".11"/>';
  if (['pc', 'shell', 'page'].includes(type)) {
    const keys = Array.from({ length: 4 }, (_, i) =>
      Array.from(
        { length: 10 },
        (_, j) => `<rect x="${j * 8}" y="${i * 5.2}" width="6.5" height="3.8" rx=".7"/>`,
      ).join(''),
    ).join('');
    return art(
      `<path d="m8 94 55-25 91 28-55 31Z" fill="#6297e7" opacity=".16"/>
<path d="M18 82 14 14q0-6 5-8l4-1q2-1 6 0l78 19q6 2 6 7l4 66Z" fill="url(#gside)" stroke="#547fd1" stroke-width="1.6"/>
<g transform="matrix(1 .245 .067 1 16 7)"><rect width="93" height="73" rx="5" fill="#1c3566" stroke="#19336a" stroke-width="1.8"/><rect x="4" y="5" width="85" height="63" rx="2" fill="url(#gscreen)"/><circle cx="46" cy="2.5" r=".94" fill="#bbd9ff"/>
<path d="M4 61Q18 40 41 46T89 29V68H4Z" fill="#a0eaff" opacity=".17"/>
<rect x="13" y="12" width="66" height="47" rx="3" fill="${type === 'shell' ? '#102644' : '#fff'}" opacity=".99"/>
<path d="M13 20v-5q0-3 3-3h60q3 0 3 3v5Z" fill="#e2edff"/>
<circle cx="17.5" cy="16" r="1.3" fill="#f87672"/><circle cx="22" cy="16" r="1.3" fill="#ffbd54"/><circle cx="26.5" cy="16" r="1.3" fill="#2acead"/>
${type === 'shell' ? '<path d="m21 29 6 5-6 5m10 0h9" stroke="#60ebce" stroke-width="2.4"/>' : type === 'page' ? '<rect x="19" y="25" width="54" height="14" rx="2" fill="#1bb7a0"/><path d="M20 45h48M20 51h35" stroke="#9ab9ec" stroke-width="3"/>' : globe(46, 39.5, 0.82, '#2c72f7')}</g>
<g transform="translate(18 0)"><path d="M-31 98v5q0 3 5 4l86 22q4 1 8-2l28-19q2-1 2-7L64 122Z" fill="url(#gside)" stroke="#517cca" stroke-width="1.5"/><g transform="matrix(1 .249 -1 .61 4 78) translate(0 0)"><rect width="94" height="35" rx="3" x="0" fill="url(#gmetal)" stroke="#628bd3" stroke-width="1.3"/><g transform="translate(8 3)" fill="#526e9b">${keys}</g><rect x="34" y="25.5" width="29" height="8" rx="1" fill="#b0c8ef" stroke="#96b4e3"/></g></g>`,
      '-18 0 157 134',
    );
  }
  if (type === 'cloud')
    return art(
      soft +
        `<path d="M36 102C8 101 2 59 35 52 46 3 110 4 119 50c37 0 40 52 6 52Z" fill="#a3caff" stroke="#6ca5f2" stroke-width="2.2"/><path d="M36 95C6 94 6 55 37 48 46 3 109 1 117 46c38-1 40 49 7 49Z" fill="url(#gcloud)" stroke="#7db3fa" stroke-width="2.3"/>${globe(79, 56, 1.42, '#4889f4')}`,
    );
  if (type === 'router')
    return art(
      soft +
        `<path d="M42 70 31 16M118 66l10-54" stroke="#35548d" stroke-width="7"/><path d="m13 70 63-22 71 16v22l-55 26-79-22Z" fill="url(#gside)" stroke="#4876c5" stroke-width="1.6"/><path d="m13 70 78 19 56-25-77-17Z" fill="url(#gcloud)" stroke="#77a1e8" stroke-width="1.6"/><path d="m13 70 78 19v23L13 90Z" fill="url(#gnight)"/><path d="m25 83 12 3m7 2 3 .8m6 1.2 3 .8" stroke="#3dedd2" stroke-width="3"/><path d="M62 37q17-16 34 0M68 45q11-11 22 0M75 52q4-4 8 0" stroke="#3e80f9" stroke-width="4.5"/>`,
    );
  if (type === 'lock' || type === 'shield')
    return art(
      soft +
        `<path d="M80 7q23 16 48 18v35q0 33-48 57Q32 93 32 60V25Q57 23 80 7Z" fill="url(#gaqua)" stroke="#088a99" stroke-width="2.4"/><path d="M80 17q21 14 39 15v27q0 28-39 48-39-20-39-48V32q18-1 39-15Z" stroke="white" stroke-width="2" opacity=".7"/>${type === 'lock' ? '<path d="M66 56V45a14 14 0 0 1 28 0v11" stroke="white" stroke-width="6"/><rect x="58" y="53" width="44" height="32" rx="5" fill="white"/><path d="M80 65v8" stroke="#16b2a1" stroke-width="5"/>' : '<path d="m58 57 16 16 29-32" stroke="white" stroke-width="8"/>'}`,
    );
  if (type === 'eye')
    return art(
      soft +
        `<circle cx="80" cy="62" r="48" fill="url(#gmetal)" stroke="#84acf1" stroke-width="2"/><path d="M41 62Q80 8 119 62 80 116 41 62Z" fill="white" stroke="#386fed" stroke-width="3"/><circle cx="80" cy="62" r="17" fill="url(#gbase)"/><circle cx="86" cy="56" r="5" fill="#fff"/>`,
    );
  const dns = type === 'dns',
    auth = type === 'auth',
    vps = type === 'vps',
    count = dns ? 2 : 3,
    fc = auth ? '#887af2' : dns ? '#3175ec' : '#304875',
    sc = auth ? '#6b58d2' : dns ? '#3b70d2' : '#1d3661';
  let parts = soft;
  for (let i = 0; i < count; i++) {
    const y = 67 - i * 24;
    parts += `<g transform="translate(0 ${y})"><path d="m20 18 55-16q4-1 8 0l56 15v21L86 58 20 40Z" fill="${sc}" stroke="${sc}" stroke-width="2"/>
<path d="M20 18 86 36v22L20 40Z" fill="url(#g${auth ? 'purple' : dns ? 'base' : 'night'})" stroke="${sc}" stroke-width="1.5"/>
<path d="m20 18 54-17q4-1.4 9 0l56 16-53 19Z" fill="${auth ? '#e3dfff' : 'url(#gmetal)'}" stroke="${auth ? '#9e91ef' : '#8aaee9'}" stroke-width="1.6"/>
<g transform="matrix(1 .268 0 1 20 18)"><rect x="6" y="5" width="53" height="12" fill="#112d60" rx="2.4" opacity=".64"/><circle cx="14" cy="11" r="2.6" fill="#4aefc9"/><circle cx="23" cy="11" r="2.6" fill="#78cbff"/><path d="M37 11h14" stroke="#94b8ff" stroke-width="2.5"/></g><path d="m94 41 35-13" stroke="#95baff" opacity=".55" stroke-width="2"/></g>`;
  }
  if (dns)
    parts += `<g transform="translate(110 40) rotate(-12)"><circle r="25" fill="#f6fbff" stroke="#275ec8" stroke-width="5"/>${globe(0, 0, 0.9, '#5393fc')}<path d="m18 18 16 17" stroke="#2657b7" stroke-width="9"/></g>`;
  else if (auth)
    parts += `<g transform="matrix(.98 -.22 0 1 95 46)"><rect width="50" height="55" rx="6" fill="#fff" stroke="#8670e9" stroke-width="2.6"/><path d="M11 15h27M11 24h19M11 33h22M11 42h14" stroke="#9b8af2" stroke-width="4"/></g>`;
  else if (vps)
    parts += `<path d="M97 80c-16 0-16-24-2-25 5-29 39-23 41-3 20 2 20 28 2 28Z" fill="#c6fff7" stroke="#17bfa9" stroke-width="3"/>`;
  else
    parts += `<g transform="matrix(1 -.235 0 1 91 52)"><rect width="62" height="49" rx="6" fill="#fff" stroke="#149f9c" stroke-width="2.6"/><path d="M0 13V6q0-6 6-6h50q6 0 6 6v7Z" fill="url(#gaqua)"/><path d="M7 7h1m5 0h1m5 0h1" stroke="white" stroke-width="2.6"/><path d="m19 23-8 7 8 7m22-14 8 7-8 7m-8-17-7 20" stroke="#0aa59c" stroke-width="3.4"/></g>`;
  return art(parts, '0 0 162 132');
}
