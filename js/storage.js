// localStorage that never throws. Falls back to memory when storage is
// blocked (private mode, disabled cookies) so the game still works.
const memory = new Map();

export function load(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return memory.has(key) ? memory.get(key) : fallback;
  }
}

export function save(key, value) {
  memory.set(key, value);
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* memory only */ }
}
