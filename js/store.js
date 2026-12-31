// Saved boards and preferences, in this browser. One key per board, so two open tabs don't overwrite each other.
import { normalize } from './model.js';
const P = 'cbd.board.';
export const get = (k, def) => { try { return JSON.parse(localStorage.getItem('cbd.' + k)) ?? def; } catch { return def; } };
export const set = (k, v) => { try { localStorage.setItem('cbd.' + k, JSON.stringify(v)); return true; } catch { return false; } };
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export function load(id) { const r = get('board.' + id); return r?.d ? { ...r, id, d: normalize(r.d) } : null; }
export const save = (id, d, idea) => set('board.' + id, { d, idea, updated: Date.now() });
export const remove = id => { try { localStorage.removeItem(P + id); } catch { /* storage is off */ } };
export function all() {
  try { return Object.keys(localStorage).filter(k => k.startsWith(P)).map(k => load(k.slice(P.length))).filter(Boolean).sort((a, b) => b.updated - a.updated); } catch { return []; }
}
