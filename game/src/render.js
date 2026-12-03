// Turbo Sprout GP — canvas rendering. The track layer (grass with mow stripes, red-and-
// white kerbs, tarmac, dashed centreline, chequered start line, trees and tyre stacks
// beside the road) never changes during a race, so it is painted once per circuit into an
// offscreen canvas and blitted each frame; the cars, the effect particles and the start
// lights are drawn live on top.

import { FIELD_W, FIELD_H, TRACK_HALF_WIDTH } from './config.js';
import { trackDistance } from './logic.js';

// A tiny deterministic PRNG (mulberry32): the same circuit always grows the same trees.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function traceLoop(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath();
}

/** Paint the whole circuit into an offscreen canvas and return it. `variant` seeds the
 *  trackside dressing so each of the three circuits looks like its own place. */
export function createTrackLayer(pts, variant) {
  const layer = document.createElement('canvas');
  layer.width = FIELD_W; layer.height = FIELD_H;
  const ctx = layer.getContext('2d');
  const rand = mulberry32(1234 + variant * 777);

  // Grass, with mow stripes: a soft checkerboard of two greens over the whole field.
  ctx.fillStyle = '#2e7d32'; ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  ctx.fillStyle = '#2a7230';
  const cell = 60;
  for (let y = 0; y < FIELD_H / cell; y++)
    for (let x = 0; x < FIELD_W / cell; x++)
      if ((x + y) % 2 === 0) ctx.fillRect(x * cell, y * cell, cell, cell);

  // Trackside dressing first (the road paints over anything that strays): trees are a
  // dark canopy circle with a lighter crown; a tyre stack is three dark rings.
  for (let n = 0; n < 26; n++) {
    const x = 24 + rand() * (FIELD_W - 48), y = 24 + rand() * (FIELD_H - 48);
    if (trackDistance(x, y, pts) < TRACK_HALF_WIDTH + 30) continue;
    if (rand() < 0.72) {
      ctx.fillStyle = '#1b5e20'; ctx.beginPath(); ctx.arc(x, y, 13 + rand() * 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#388e3c'; ctx.beginPath(); ctx.arc(x - 3, y - 3, 8 + rand() * 4, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#263238';
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(x + (k - 1) * 7, y, 6.5, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#90a4ae';
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(x + (k - 1) * 7, y, 2.2, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  // Kerbs: a white band under the road edge, then red dashes over it, so the edge reads
  // as alternating red and white all the way round.
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#eceff1'; ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 14;
  traceLoop(ctx, pts); ctx.stroke();
  ctx.strokeStyle = '#d32f2f'; ctx.setLineDash([30, 30]);
  traceLoop(ctx, pts); ctx.stroke();
  ctx.setLineDash([]);

  // Tarmac, with a darker worn line where the tyres run and a dashed white centreline.
  ctx.strokeStyle = '#424242'; ctx.lineWidth = TRACK_HALF_WIDTH * 2;
  traceLoop(ctx, pts); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 3; ctx.setLineDash([20, 26]);
  traceLoop(ctx, pts); ctx.stroke();
  ctx.setLineDash([]);

  // Chequered start line across the road at the first centreline point.
  const p0 = pts[0], p1 = pts[1], dir = Math.atan2(p1.y - p0.y, p1.x - p0.x);
  ctx.save(); ctx.translate(p0.x, p0.y); ctx.rotate(dir);
  for (let row = 0; row < 2; row++)
    for (let i = -4; i < 4; i++) {
      ctx.fillStyle = (i + row) % 2 === 0 ? '#fafafa' : '#111';
      ctx.fillRect(-6 + row * 6, i * 11, 6, 11);
    }
  ctx.restore();
  return layer;
}

/** One car: soft shadow, a coloured body (each rival's own length and width), a pale
 *  stripe, a dark nose, four wheels and its number in a white roundel. The player's car
 *  is labelled YOU above it. */
export function drawCar(ctx, r) {
  const len = r.len || 26, wid = r.wid || 14;
  ctx.save(); ctx.translate(r.x, r.y);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(3, 5, len / 2, wid / 2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(r.angle);
  ctx.fillStyle = r.color; ctx.fillRect(-len / 2, -wid / 2, len, wid);
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(-len / 2, -1.6, len, 3.2);
  ctx.fillStyle = '#111'; ctx.fillRect(len / 2 - 7, -wid / 2 + 2, 7, wid - 4);
  ctx.fillStyle = '#000';
  [[-len / 2 + 2, -wid / 2 - 2], [len / 2 - 7, -wid / 2 - 2], [-len / 2 + 2, wid / 2 - 1], [len / 2 - 7, wid / 2 - 1]]
    .forEach(w => ctx.fillRect(w[0], w[1], 6, 3));
  if (r.number != null) {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-len / 2 + 7, 0, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111'; ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(r.number), -len / 2 + 7, 0.5);
  }
  ctx.restore();
  if (r.human) { ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('YOU', r.x, r.y - 16); }
}

/** The start lamps: three circles that light red one by one through the countdown and
 *  flash green on GO. `lit` is 0..3 reds, or 'go' for the green flash. */
export function drawStartLights(ctx, lit) {
  const cx = FIELD_W / 2, cy = 54, R = 17, gap = 46;
  ctx.save();
  ctx.fillStyle = 'rgba(10,20,8,0.85)';
  ctx.fillRect(cx - gap - R - 10, cy - R - 10, (gap + R) * 2 + 20, R * 2 + 20);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.arc(cx + (i - 1) * gap, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = lit === 'go' ? '#69f06e' : (i < lit ? '#ff5252' : '#37474f');
    ctx.fill();
    ctx.strokeStyle = '#eceff1'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.restore();
}
