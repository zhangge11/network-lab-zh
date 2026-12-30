// Web Crypto only. Derive independent encryption and server-access material from a random code.
const cloudCrypto = (() => {
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const bytes = (text) => new TextEncoder().encode(text);
  const label = 'NetLab.zh.cloud.v1';
  function encode(buf) {
    let s = '';
    for (let i = 0; i < buf.length; i += 8192)
      s += String.fromCharCode(...buf.subarray(i, i + 8192));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decode(s) {
    if (typeof s !== 'string' || !/^[\w-]{40,210000}$/.test(s)) throw Error('invalid');
    const raw = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  }
  function generate() {
    const values = crypto.getRandomValues(new Uint8Array(32));
    return Array.from(values, (v) => alphabet[v & 31]).join('');
  }
  function normalize(text) {
    let raw = String(text).trim();
    // Parse the fragment locally. Never navigate to or fetch a pasted link.
    const hash = raw.indexOf('#');
    if (hash !== -1) {
      const pair = /^#pair=([^&#]+)$/i.exec(raw.slice(hash));
      if (!pair) throw Error('code');
      try {
        raw = decodeURIComponent(pair[1]);
      } catch {
        throw Error('code');
      }
    }
    const value = raw
      .trim()
      .toUpperCase()
      .replace(/^NL[-\s]/, '')
      .replace(/[-\s]+/g, '')
      .replace(/O/g, '0')
      .replace(/[IL]/g, '1');
    if (value.length !== 32 || !Array.from(value).every((c) => alphabet.includes(c)))
      throw Error('code');
    return value;
  }
  async function derive(text) {
    const key = await crypto.subtle.importKey('raw', bytes(normalize(text)), 'HKDF', false, [
      'deriveKey',
      'deriveBits',
    ]);
    const params = (purpose) => ({
      name: 'HKDF',
      hash: 'SHA-256',
      salt: bytes(label),
      info: bytes(purpose),
    });
    const auth = await crypto.subtle.deriveBits(params('access'), key, 256);
    const aes = await crypto.subtle.deriveKey(
      params('snapshot'),
      key,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
    return { aes, auth: encode(new Uint8Array(auth)) };
  }
  const options = (iv, rev) => ({
    name: 'AES-GCM',
    iv,
    tagLength: 128,
    additionalData: bytes(label + ':' + rev),
  });
  async function encrypt(aes, progress, rev) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plain = bytes(JSON.stringify({ format: label, progress: syncPayload(progress) }));
    const data = new Uint8Array(await crypto.subtle.encrypt(options(iv, rev), aes, plain));
    const result = new Uint8Array(iv.length + data.length);
    result.set(iv);
    result.set(data, iv.length);
    const cipher = encode(result);
    if (cipher.length > 210000) throw Error('size');
    return cipher;
  }
  async function decrypt(aes, cipher, rev) {
    try {
      const raw = decode(cipher);
      const plain = await crypto.subtle.decrypt(
        options(raw.subarray(0, 12), rev),
        aes,
        raw.subarray(12),
      );
      const obj = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain));
      const data = obj.format === label && decodeLearning(obj.progress);
      if (!data) throw Error();
      return data;
    } catch {
      throw Error('invalid');
    }
  }
  return { generate, normalize, derive, encrypt, decrypt };
})();
