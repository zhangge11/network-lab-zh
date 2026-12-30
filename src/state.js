// Keep the old file's storage key readable without modifying legacy records.
const key = 'network-lab.zh.2',
  legacy = 'network-lab.zh.1';
const N = labs.length,
  Q = labs.reduce((n, l) => n + l.quiz.length, 0);
// Historical schema sizes, independent of the current lesson groups.
const v1Lessons = 7, firstV2Lessons = 12, legacyDrillCount = 11;
const motionPreference = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const reducedMotion = () => saved.reduced || !!motionPreference?.matches;
const flags = (n) => Array(n).fill(false),
  matrix = () => labs.map((l) => flags(l.quiz.length));
const blank = () => ({
  format: 'NetLab.zh.v2',
  last: 0,
  speed: '1',
  tasks: flags(N),
  runs: Array(N).fill(0),
  correct: matrix(),
  misses: matrix(),
  notes: Array(N).fill(''),
  drills: flags(drills.length),
  dark: false,
  reduced: false,
});
function decodeSave(r) {
  const s = blank(),
    v1 = r?.format === 'NetLab.zh.v1',
    n = v1 ? v1Lessons : r?.runs?.length;
  const vector = (a, len, fn) => Array.isArray(a) && a.length === len && a.every(fn),
    yes = (x) => typeof x === 'boolean';
  const isBits = (v, len) => vector(v, len, yes);
  const grid = (v) => vector(v, n, (a, i) => isBits(a, labs[i].quiz.length));
  if (
    !r ||
    !Number.isInteger(n) || n > N || (!v1 && n < firstV2Lessons) ||
    (!v1 && r.format !== s.format) ||
    !Number.isInteger(r.last) ||
    r.last < 0 ||
    r.last >= n ||
    !['.5', '1', '1.5', '2', '3'].includes(r.speed) ||
    !isBits(r.tasks, n) ||
    !grid(r.correct) ||
    !vector(r.runs, n, (x) => Number.isSafeInteger(x) && x >= 0 && x < 1e9)
  )
    return null;
  s.last = r.last;
  s.speed = r.speed;
  for (let i = 0; i < n; i++) {
    s.tasks[i] = r.tasks[i];
    s.runs[i] = r.runs[i];
    s.correct[i] = [...r.correct[i]];
  }
  if (!v1) {
    if (
      !grid(r.misses) ||
      !Array.isArray(r.drills) || r.drills.length < legacyDrillCount ||
      r.drills.length > drills.length || !r.drills.every(yes) ||
      !vector(r.notes, n, (v) => typeof v === 'string' && v.length <= 2000) ||
      !yes(r.dark) ||
      !yes(r.reduced)
    )
      return null;
    // The catalog is append-only. Fill new lessons with their own blank rows.
    for (let i = 0; i < n; i++) {
      s.misses[i] = [...r.misses[i]];
      s.notes[i] = r.notes[i];
    }
    // v2.2.0 stored eleven cases. Keep all previous IDs, including the sync merge base.
    s.drills = s.drills.map((_, i) => r.drills[i] ?? false);
    s.dark = r.dark;
    s.reduced = r.reduced;
  }
  return s;
}
let saved = blank(),
  canSave = true,
  unreadable = false,
  pairing = null,
  cloudInfo = null,
  localRaw = null;
saved.dark = !!globalThis.matchMedia?.('(prefers-color-scheme: dark)')?.matches;
try {
  localRaw = localStorage.getItem(key);
  const raw = localRaw ?? localStorage.getItem(legacy);
  if (raw !== null) {
    const data = JSON.parse(raw);
    const restored = decodeSave(data);
    if (restored) {
      saved = restored;
      pairing = readPair(data.pairing);
      cloudInfo = readCloud(data.cloudInfo);
    } else unreadable = true;
  }
} catch (error) {
  canSave = false;
  unreadable = error.name === 'SyntaxError';
}
let localCopy = decodeSave(saved);

// Only apply actual edits on top of a newer save from a sibling tab or an async file read.
function rebaseEdits(before, here, incoming) {
  const merge = (a, b, c) =>
    Array.isArray(a) ? a.map((v, i) => merge(v, b[i], c[i])) : a === b ? c : b;
  return Object.fromEntries(
    Object.keys(incoming).map((k) => [k, merge(before[k], here[k], incoming[k])]),
  );
}
function readLocalChanges() {
  if (unreadable) return false;
  try {
    const raw = localStorage.getItem(key);
    if (raw === localRaw || raw === null) return false;
    const data = JSON.parse(raw);
    const incoming = decodeSave(data);
    if (!incoming) throw Error();
    saved = rebaseEdits(localCopy, saved, incoming);
    pairing = readPair(data.pairing);
    cloudInfo = readCloud(data.cloudInfo);
    localCopy = incoming;
    localRaw = raw;
    return true;
  } catch (e) {
    if (e.name !== 'SecurityError') unreadable = true;
    canSave = false;
    return false;
  }
}
function persistLocal() {
  if (unreadable) {
    canSave = false;
    return false;
  }
  try {
    const raw = JSON.stringify({
      ...saved,
      pairing: pairing || undefined,
      cloudInfo: cloudInfo || undefined,
    });
    if (raw !== localRaw) localStorage.setItem(key, raw);
    localRaw = raw;
    localCopy = decodeSave(saved);
    canSave = true;
  } catch {
    canSave = false;
  }
  return canSave;
}
function save() {
  if (readLocalChanges()) progressSync.refresh();
  if (persistLocal()) {
    progressSync.changed();
    cloudSync.changed();
  }
}

// Keep revision and merge base atomic with the local learning record. No pairing code in backups.
function readCloud(value) {
  const p = readPair(value);
  if (
    !p ||
    !Number.isSafeInteger(value.rev) ||
    value.rev < 0 ||
    !Number.isSafeInteger(value.time) ||
    value.time < 0 ||
    value.time > 8640000000000000 ||
    !Array.isArray(value.conflicts) ||
    value.conflicts.length > N
  )
    return null;
  const conflicts = [];
  for (const row of value.conflicts) {
    if (
      !row ||
      !Number.isInteger(row.i) ||
      row.i < 0 ||
      row.i >= N ||
      typeof row.local !== 'string' ||
      row.local.length > 2000 ||
      typeof row.other !== 'string' ||
      row.other.length > 2000
    )
      return null;
    conflicts.push({ i: row.i, local: row.local, other: row.other });
  }
  return { ...p, rev: value.rev, time: value.time, conflicts };
}

// Sync includes course data only. Theme, animation and speed stay local.
function learning(s) {
  const { last, tasks, runs, correct, misses, notes, drills } = s;
  return { last, tasks, runs, correct, misses, notes, drills };
}
// v2.2.0 requires exactly 11 flags and ignores unknown fields. Keep that wire format
// readable on older devices. In-memory state, local saves and backups use all flags.
function syncPayload(s) {
  const data = learning(s);
  const extra = data.drills.slice(legacyDrillCount);
  data.drills = data.drills.slice(0, legacyDrillCount);
  if (extra.some(Boolean)) data.extraDrills = extra;
  return data;
}
function decodeLearning(x) {
  if (!x || typeof x !== 'object') return null;
  const data = learning(x);
  if (Object.hasOwn(x, 'extraDrills')) {
    if (
      !Array.isArray(data.drills) ||
      data.drills.length !== legacyDrillCount ||
      !Array.isArray(x.extraDrills) ||
      !x.extraDrills.length || x.extraDrills.length > drills.length - legacyDrillCount
    )
      return null;
    data.drills = data.drills.concat(x.extraDrills);
  }
  const s = decodeSave({ ...blank(), ...data });
  return s && learning(s);
}
function readPair(p) {
  if (!p || typeof p.id !== 'string' || !/^[a-f0-9-]{36}$/.test(p.id)) return null;
  const base = decodeLearning(p.base);
  return base ? { id: p.id, base } : null;
}
const syncFormat = 'NetLab.zh.sync.v1';
function syncDocument(text) {
  const doc = JSON.parse(text);
  const data = doc?.format === syncFormat && readPair({ id: doc.id, base: doc.progress });
  if (!data) throw new SyntaxError();
  return { id: data.id, progress: data.base };
}

// Three-way merge against the last common record. Never resolve two edited notes by time.
function joinLearning(base, here, there) {
  const joined = decodeLearning(here);
  const either = (left, right) => left.map((v, i) => v || right[i]);
  joined.tasks = either(here.tasks, there.tasks);
  joined.drills = joined.drills.map((v, i) => v || there.drills[i] === true);
  joined.runs = here.runs.map((n, i) => Math.max(n, there.runs[i]));
  joined.correct = here.correct.map((v, i) => either(v, there.correct[i]));
  joined.misses = here.misses.map((row, i) =>
    row.map((v, j) =>
      base ? (v === base.misses[i][j] ? there.misses[i][j] : v) : v || there.misses[i][j],
    ),
  );
  if (!base || here.last === base.last) joined.last = there.last;
  const conflicts = [];
  for (let i = 0; i < N; i++) {
    const a = here.notes[i],
      b = there.notes[i],
      old = base?.notes[i] ?? '';
    if (a === old) joined.notes[i] = b;
    else if (b !== old && b !== a) conflicts.push({ i, local: a, other: b });
  }
  const output = decodeLearning(joined);
  const next = decodeLearning(joined);
  for (const { i, other } of conflicts) {
    output.notes[i] = other;
    next.notes[i] = base?.notes[i] ?? '';
  }
  return { joined, output, next, conflicts };
}
