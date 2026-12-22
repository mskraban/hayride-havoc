// Settings and progress live in localStorage (if the browser allows it).
const KEY = 'hayride-havoc.v1';
export const DEFAULT_SETTINGS = {
  master: 0.8, music: 0.65, sfx: 0.85, muted: false, ui: 1, quality: 'auto', touch: 'auto', autoGas: true, shake: true, tips: true, fps: false,
  difficulty: 'normal', laps: 3,
};
let data = { settings: { ...DEFAULT_SETTINGS }, best: {}, lastChar: 'pip', lastTrack: 'farm', races: 0, wins: 0, tutorialDone: false };

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw);
      data = { ...data, ...d, settings: { ...DEFAULT_SETTINGS, ...(d.settings || {}) }, best: d.best || {} };
    }
  } catch { /* storage blocked: play without saving */ }
  return data;
}
export function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* ignore */ } }
export const store = () => data;
export function resetProgress() { data.best = {}; data.races = 0; data.wins = 0; save(); }

// Returns which records were broken.
export function recordRace(trackId, laps, place, raceTime, bestLap) {
  const b = data.best[trackId] || (data.best[trackId] = {});
  const out = { lap: false, race: false, place: false };
  if (bestLap && (!b.lap || bestLap < b.lap)) { b.lap = bestLap; out.lap = true; }
  const rk = 'race' + laps;
  if (raceTime && (!b[rk] || raceTime < b[rk])) { b[rk] = raceTime; out.race = true; }
  if (!b.place || place < b.place) { b.place = place; out.place = true; }
  data.races++;
  if (place === 1) data.wins++;
  save();
  return out;
}
