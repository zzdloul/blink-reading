const PREFIX = 'blink-reading:v1:';
export function readData(storage, key, fallback) {
  try { return JSON.parse(storage.getItem(PREFIX + key)) ?? fallback; } catch { return fallback; }
}
export function writeData(storage, key, value) {
  try { storage.setItem(PREFIX + key, JSON.stringify(value)); return true; } catch { return false; }
}
