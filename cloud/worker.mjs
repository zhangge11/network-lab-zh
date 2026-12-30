// D1 stores the latest encrypted snapshot. Never log a body or a bearer capability.
const MAX_CIPHER = 210000;
const MAX_BODY = MAX_CIPHER + 1024;
const ROOM_LIMIT = 2048;
const CREATIONS_PER_MINUTE = 40;
const DAY = 86400000;
const IDLE_MS = 180 * DAY;
const DEFAULT_APP = 'https://zhangge11.github.io';
const alphabet = /^[a-zA-Z0-9_-]+$/;
const validRev = n => Number.isSafeInteger(n) && n >= 0 && n < Number.MAX_SAFE_INTEGER;
const validCipher = value => typeof value === 'string' &&
  value.length >= 40 && value.length <= MAX_CIPHER && alphabet.test(value);

async function readBody(request) {
  const input = request.body?.getReader();
  if (!input) throw Error();
  const decoder = new TextDecoder('utf-8',{fatal:true});
  let size=0, raw='';
  for (;;) {
    const {value,done} = await input.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) {
      await input.cancel().catch(()=>{});
      throw new RangeError();
    }
    raw += decoder.decode(value,{stream:true});
  }
  return JSON.parse(raw+decoder.decode());
}

async function identify(auth) {
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode('netlab-sync-v1:'+auth));
  return Array.from(new Uint8Array(hash), b=>b.toString(16).padStart(2,'0')).join('');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const dev = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;
    const allowed = !origin || origin==='null' || origin===url.origin ||
      origin===(env.APP_ORIGIN || DEFAULT_APP) || (dev.test(url.origin) && dev.test(origin));
    const headers = {
      'Content-Type':'application/json; charset=utf-8',
      'Cache-Control':'no-store, private, max-age=0',
      'X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'no-referrer',
      'Vary':'Origin',
    };
    const reply = (status, body={})=>new Response(status===204?null:JSON.stringify(body),{status,headers});
    if (!allowed) return reply(403);
    if (origin) headers['Access-Control-Allow-Origin']=origin;
    if(request.method==='OPTIONS'){
      headers['Access-Control-Allow-Headers']='Content-Type';
      headers['Access-Control-Allow-Methods']='GET, POST, OPTIONS';
      headers['Access-Control-Max-Age']='600';
      return reply(204);
    }
    if(request.method==='GET' && url.pathname==='/api/v1/status')
      return reply(200,{service:'network-lab-zh', protocol:1});
    if (url.pathname!=='/api/v1/sync' || url.search) return reply(404);
    if (request.method!=='POST') return reply(405);
    const length=Number(request.headers.get('Content-Length'));
    if (length>MAX_BODY) return reply(413);
    if (!/^(text\/plain|application\/json)(?:;|$)/i.test(request.headers.get('Content-Type')||'')) return reply(415);
    let doc;
    try {doc=await readBody(request)} catch(err) {return reply(err instanceof RangeError?413:400)}
    if (!doc || typeof doc.auth!=='string' || doc.auth.length!==43 || !alphabet.test(doc.auth)) return reply(400);
    const {op,rev,cipher}=doc;
    if (!validRev(rev) || !['new','pull','put','delete'].includes(op)) return reply(400);
    if ((op==='new'||op==='put') && !validCipher(cipher)) return reply(400);
    if ((op==='new' && rev!==0) || ((op==='put'||op==='delete') && !rev)) return reply(400);

    try {
      const db=env.DB;
      const room=await identify(doc.auth);
      const now=Date.now();
      if (op==='new') {
        const since = now - 60000;
        const result=await db.prepare(
          'INSERT OR IGNORE INTO netlab_spaces (room,rev,cipher,created,modified) '+
          'SELECT ?,1,?,?,? WHERE (SELECT count(*) FROM netlab_spaces WHERE created>?)<? '+
          'AND (SELECT count(*) FROM netlab_spaces)<?'
        ).bind(room,cipher,now,now,since,CREATIONS_PER_MINUTE,ROOM_LIMIT).run();
        if (result.meta.changes===1) return reply(201,{rev:1});

        // Replace one expired space atomically. Repeat both limits and the duplicate
        // check in this statement so races or a failed write cannot delete data.
        const cutoff = now - IDLE_MS;
        const recycled = await db.prepare(`
          UPDATE netlab_spaces SET room=?, rev=1, cipher=?, created=?, modified=?
          WHERE room=(
            SELECT room FROM netlab_spaces WHERE modified < ? AND created < ?
            ORDER BY modified ASC, room ASC LIMIT 1
          )
          AND NOT EXISTS (SELECT 1 FROM netlab_spaces WHERE room=?)
          AND (SELECT count(*) FROM netlab_spaces)=?
          AND (SELECT count(*) FROM netlab_spaces WHERE created>?)<?
        `).bind(room,cipher,now,now,cutoff,cutoff,room,ROOM_LIMIT,since,CREATIONS_PER_MINUTE).run();
        if (recycled.meta.changes===1) return reply(201,{rev:1});
        const dupe = await db.prepare('SELECT rev FROM netlab_spaces WHERE room=?').bind(room).first();
        return reply(dupe?409:429);
      }
      if (op==='pull') {
        const read = () => db.prepare(
          'SELECT rev, modified, CASE WHEN rev = ? THEN NULL ELSE cipher END AS cipher FROM netlab_spaces WHERE room=?'
        ).bind(rev,room).first();
        let row = await read();
        if (!row) return reply(404);
        // Read-only devices count as active too. Coalesce periodic polls into
        // at most one timestamp-only write per space per day. Never bump rev.
        if (row.modified <= now - DAY) {
          const touch = await db.prepare(
            'UPDATE netlab_spaces SET modified=? WHERE room=? AND modified=?'
          ).bind(now,room,row.modified).run();
          if (!touch.meta.changes) {
            // A simultaneous write, deletion or reclamation won. Use the new state.
            row = await read();
            if (!row) return reply(404);
          }
        }
        return reply(200,row.cipher===null?{rev:row.rev}:{rev:row.rev,cipher:row.cipher});
      }
      if (op==='delete') {
        const result=await db.prepare('DELETE FROM netlab_spaces WHERE room=? AND rev=?').bind(room,rev).run();
        return reply(result.meta.changes===1?204:409);
      }
      // A stale client must fetch and merge again. No blind last-writer-wins updates.
      const result=await db.prepare(
        'UPDATE netlab_spaces SET cipher=?,rev=rev+1,modified=? WHERE room=? AND rev=?'
      ).bind(cipher,now,room,rev).run();
      return result.meta.changes===1?reply(200,{rev:rev+1}):reply(409);
    } catch {
      return reply(503);
    }
  }
};
