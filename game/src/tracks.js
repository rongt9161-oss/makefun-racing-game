// Turbo Sprout GP — the three original circuits and the AI field. Each track is a closed
// centreline loop generated parametrically: an ellipse for the Oval, a wavy modulated loop
// for the Serpent, and a pinched loop for the Peanut. The AI gets a little quicker on each
// track, so the championship tightens as it goes.

import { FIELD_W, FIELD_H } from './config.js';

// A centreline loop of 84 points. kind: 0 Oval, 1 Serpent, 2 Peanut.
export function makeTrack(kind) {
  const pts = [], N = 84, cx = FIELD_W / 2, cy = FIELD_H / 2;
  for (let i = 0; i < N; i++) {
    const t = i / N * Math.PI * 2;
    let rx, ry;
    if (kind === 0) { rx = 370; ry = 215; }                                                 // Oval
    else if (kind === 1) { rx = 360 + 55 * Math.sin(2 * t); ry = 200 + 40 * Math.sin(3 * t + 1); } // Serpent
    else { rx = 330 + 80 * Math.cos(2 * t); ry = 190 + 45 * Math.sin(2 * t); }              // Peanut
    pts.push({ x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) });
  }
  return pts;
}

export const TRACKS = [
  { name: 'Sprout Oval',    pts: makeTrack(0), aiSpeed: 0.86 },
  { name: 'Serpent Run',    pts: makeTrack(1), aiSpeed: 0.95 },
  { name: 'Peanut Circuit', pts: makeTrack(2), aiSpeed: 1.04 },
];

// The three AI rivals: told apart by colour and silhouette on the road (a long sleek car,
// a standard car, a short chunky one), by number, and by skill in the results.
export const AI_DEFS = [
  { name: 'Ruby', color: '#e53935', skill: 0.97, len: 30, wid: 13, number: 1 },
  { name: 'Sky',  color: '#1e88e5', skill: 1.00, len: 26, wid: 14, number: 2 },
  { name: 'Gold', color: '#fdd835', skill: 0.93, len: 23, wid: 15, number: 3 },
];

export const PLAYER_DEF = { name: 'You', color: '#43a047', len: 27, wid: 14, number: 7 };
