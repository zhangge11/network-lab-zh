// Keep the old file's storage key readable without modifying legacy records.
const key = 'network-lab.zh.2',
  legacy = 'network-lab.zh.1';
const N = labs.length,
  Q = labs.reduce((n, l) => n + l.quiz.length, 0);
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
    n = v1 ? 7 : N;
  const vector = (a, len, fn) => Array.isArray(a) && a.length === len && a.every(fn),
    yes = (x) => typeof x === 'boolean';
  const isBits = (v, len) => vector(v, len, yes);
  const grid = (v) => vector(v, n, (a, i) => isBits(a, labs[i].quiz.length));
  if (
    !r ||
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
      !isBits(r.drills, drills.length) ||
      !vector(r.notes, n, (v) => typeof v === 'string' && v.length <= 2000) ||
      !yes(r.dark) ||
      !yes(r.reduced)
    )
      return null;
    s.misses = r.misses.map((v) => [...v]);
    s.notes = [...r.notes];
    s.drills = [...r.drills];
    s.dark = r.dark;
    s.reduced = r.reduced;
  }
  return s;
}
let saved = blank(),
  canSave = true,
  unreadable = false;
try {
  const raw = localStorage.getItem(key) ?? localStorage.getItem(legacy);
  if (raw) {
    const restored = decodeSave(JSON.parse(raw));
    if (restored) saved = restored;
    else unreadable = true;
  }
} catch (error) {
  canSave = false;
  unreadable = error.name === 'SyntaxError';
}
function save() {
  if (unreadable) {
    canSave = false;
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(saved));
    canSave = true;
  } catch {
    canSave = false;
  }
}
