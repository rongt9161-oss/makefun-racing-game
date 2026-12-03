// Turbo Sprout GP — the pure game logic: geometry, car physics, checkpoint/lap progress,
// car-to-car collision and the small formatting/scoring helpers. Nothing here touches the
// DOM or the canvas, so the same module the browser plays with can be imported by a Node
// test and checked headlessly.

// Distance from a point to a closed-loop centreline (array of {x,y}).

export function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

const TAU = Math.PI * 2;

/** Wrap an angle to (-PI, PI]. */
export function angNorm(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }

/** Interpolate between two angles the short way round. */
export function angLerp(a, b, t) { return a + angNorm(b - a) * t; }

/** Distance from point (px,py) to the segment (x1,y1)-(x2,y2). */
export function distToSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
  t = clamp(t, 0, 1);
  const x = x1 + t * dx, y = y1 + t * dy;
  return Math.hypot(px - x, py - y);
}

/** Distance from a point to a closed-loop centreline (array of {x,y}). */
export function trackDistance(px, py, pts) {
  let m = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const d = distToSeg(px, py, a.x, a.y, b.x, b.y);
    if (d < m) m = d;
  }
  return m;
}

/** True when the point is on the road: within halfWidth of the centreline. */
export function isOnTrack(px, py, pts, halfWidth) { return trackDistance(px, py, pts) <= halfWidth; }

// One physics step for speed. input: {up,down}; returns new speed.
// Tarmac tops out at 300, grass at 110 with heavy drag, so cutting a corner costs real time.
export function updateSpeed(speed, input, dt, onTrack) {
  const MAXF = onTrack ? 300 : 110, MAXR = -80;
  if (input.up) speed += (onTrack ? 260 : 150) * dt;
  if (input.down) speed -= (speed > 5 ? 340 : 120) * dt;
  speed -= speed * (onTrack ? 0.55 : 1.5) * dt;           // drag
  if (!input.up && !input.down) speed -= speed * 0.8 * dt; // engine braking
  return clamp(speed, MAXR, MAXF);
}

// Steering: no grip at a standstill, sharper as speed builds, reversed when reversing.
export function steer(angle, speed, input, dt) {
  if (Math.abs(speed) < 1) return angle;
  const dir = speed >= 0 ? 1 : -1;
  const rate = 2.6 * clamp(Math.abs(speed) / 160, 0.25, 1);
  if (input.left) angle -= rate * dir * dt;
  if (input.right) angle += rate * dir * dt;
  return angle;
}

// Advance a racer's next-checkpoint pointer when close to that waypoint.
// progress = {next, lap, laps, finished, total}; total is a monotonic race-progress score
// used to rank the field. Crossing the start waypoint wraps the lap counter.
export function advanceCheckpoint(p, x, y, pts, totalLaps, radius) {
  const target = pts[p.next];
  if (Math.hypot(x - target.x, y - target.y) <= radius) {
    p.next = (p.next + 1) % pts.length;
    if (p.next === 0) {
      p.lap += 1;
      if (p.lap > totalLaps) { p.finished = true; }
    }
  }
  p.total = (p.lap - 1) * pts.length + p.next;
  return p;
}

// Collision between two cars: they are separated along the line between them, and the
// velocity components along that line are exchanged (damped), as in a real shunt — the
// tangential components are untouched. Exchanging only the normal component is what keeps
// a bunched field from grinding to a halt: cars running side by side, or one following
// another, keep their speed; only a genuine impact costs momentum. Mutates a and b.
export function collide(a, b, radius) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy), min = radius * 2;
  if (d === 0 || d >= min) return false;
  const nx = dx / d, ny = dy / d, push = (min - d) / 2;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  // Velocity vectors from each car's speed along its own heading.
  const avx = Math.cos(a.angle) * a.speed, avy = Math.sin(a.angle) * a.speed;
  const bvx = Math.cos(b.angle) * b.speed, bvy = Math.sin(b.angle) * b.speed;
  const an = avx * nx + avy * ny, bn = bvx * nx + bvy * ny;
  if (an - bn > 0) { // closing along the normal: swap those components, with a little loss
    const loss = 0.92;
    const dax = (bn - an) * loss * nx, day = (bn - an) * loss * ny;
    const dbx = (an - bn) * loss * nx, dby = (an - bn) * loss * ny;
    a.speed = (avx + dax) * Math.cos(a.angle) + (avy + day) * Math.sin(a.angle);
    b.speed = (bvx + dbx) * Math.cos(b.angle) + (bvy + dby) * Math.sin(b.angle);
  }
  return true;
}

/** Seconds as m:ss.t, or an em dash for no time yet. */
export function fmtTime(sec) {
  if (sec == null || !isFinite(sec)) return '—';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

/** Championship points for a finishing position (1-based). */
export function pointsFor(pos) { return [10, 6, 4, 3][pos - 1] || 0; }
