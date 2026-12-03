// Turbo Sprout GP — the game itself: championship flow (title, countdown, three races,
// results, the cup), the AI rivals' driving, the player's driving, the race loop and the
// HUD. The rules live in logic.js, the circuits in tracks.js, the painting in render.js and
// the held keys in input.js; this file owns the state and the order things happen in.

import { FIELD_W, FIELD_H, TRACK_HALF_WIDTH, TOTAL_LAPS, RACES, CUP_TARGET } from './config.js';
import { clamp, angLerp, angNorm, isOnTrack, updateSpeed, steer, advanceCheckpoint, collide, fmtTime, pointsFor } from './logic.js';
import { TRACKS, AI_DEFS, PLAYER_DEF } from './tracks.js';
import { createKeyboard } from './input.js';
import { createTrackLayer, drawCar, drawStartLights } from './render.js';

const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const overlay = document.getElementById('overlay');
const hud = id => document.getElementById(id);
const keyboard = createKeyboard();

let mode = 'title'; // title | count | race | raceOver | champOver
let raceIdx = 0, racers = [], player = null;
let countT = 0, raceTime = 0, lapStart = 0, lastTs = 0;
let champPoints = 0, results = [];
let goFlashT = 0; // seconds of green-lamp flash left after the countdown ends
let autoDrive = false; // screenshot scenes drive the player's car with the autopilot

function newProg() { return { next: 1, lap: 1, laps: TOTAL_LAPS, finished: false, total: 0, finishTime: null }; }

// A grid slot behind the start line, staggered two by two, far enough apart that the
// field is not one pile-up when the lights go out.
function placeOnGrid(pts, slot) {
  const p0 = pts[0], p1 = pts[1];
  const dir = Math.atan2(p1.y - p0.y, p1.x - p0.x);
  const back = slot * 44, side = (slot % 2 === 0 ? -1 : 1) * 24;
  return {
    x: p0.x - Math.cos(dir) * back + Math.cos(dir + Math.PI / 2) * side,
    y: p0.y - Math.sin(dir) * back + Math.sin(dir + Math.PI / 2) * side,
    angle: dir,
  };
}

function setupRace() {
  const pts = TRACKS[raceIdx].pts;
  racers = [];
  const me = Object.assign(placeOnGrid(pts, 3), { speed: 0, color: PLAYER_DEF.color, name: PLAYER_DEF.name, len: PLAYER_DEF.len, wid: PLAYER_DEF.wid, number: PLAYER_DEF.number, human: true, prog: newProg(), lapTimes: [] });
  player = me; racers.push(me);
  AI_DEFS.forEach((d, i) => {
    racers.push(Object.assign(placeOnGrid(pts, i),
      { speed: 0, color: d.color, name: d.name, len: d.len, wid: d.wid, number: d.number, human: false, skill: d.skill, prog: newProg(), lapTimes: [] }));
  });
  raceTime = 0; lapStart = 0; countT = 3.999; mode = 'count';
  showOverlay('<h2>' + TRACKS[raceIdx].name + ' — Race ' + (raceIdx + 1) + ' of ' + RACES + '</h2>' +
    '<p>' + TOTAL_LAPS + ' laps. Finish in the points (1st 10 · 2nd 6 · 3rd 4 · 4th 3). ' +
    'Best championship total wins the cup.</p><p class="small">Get ready…</p>');
}

function showOverlay(html) { overlay.innerHTML = html; }

function showTitleOverlay() {
  showOverlay('<h2>🏆 Turbo Sprout GP</h2>' +
    '<p>A 3-race championship on three original circuits. Beat Ruby, Sky and Gold, ' +
    'stay on the tarmac (grass is slow!), and stack up points.</p>' +
    '<button id="startBtn">Start Championship</button>' +
    '<p class="small">Arrows / WASD to drive · R restarts a race</p>');
  document.getElementById('startBtn').onclick = () => setupRace();
}

function titleScreen() {
  mode = 'title'; raceIdx = 0; champPoints = 0; results = [];
  racers = []; player = null;
  showTitleOverlay();
}

// Live ranking: finishers by finish time, then everyone else by race progress.
function positionOf(r) {
  const sorted = racers.slice().sort((a, b) => {
    if (a.prog.finished && b.prog.finished) return a.prog.finishTime - b.prog.finishTime;
    if (a.prog.finished) return -1; if (b.prog.finished) return 1;
    return b.prog.total - a.prog.total;
  });
  return sorted.indexOf(r) + 1;
}

function resultsRows() {
  return results.map(r => '<li>' + r.track + ': finished ' + r.pos + ' — ' + r.pts + ' pts</li>').join('');
}

function showRaceResult(pos, pts) {
  showOverlay('<h2>Race over — you finished ' + pos + ' of 4 (+' + pts + ' pts)</h2><ul style="text-align:left;display:inline-block">' +
    resultsRows() + '</ul><p>Championship points: <b>' + champPoints + '</b></p>' +
    '<button id="nextBtn">Next Race ▶</button>');
  document.getElementById('nextBtn').onclick = () => { raceIdx++; setupRace(); };
}

function showChampResult() {
  const won = champPoints >= CUP_TARGET;
  mode = 'champOver';
  showOverlay('<h2>' + (won ? '🏆 You win the Turbo Sprout Cup!' : 'Championship over — the cup slips away') + '</h2>' +
    '<ul style="text-align:left;display:inline-block">' + resultsRows() + '</ul>' +
    '<p>Final points: <b>' + champPoints + '</b> (cup needs ' + CUP_TARGET + ')</p>' +
    '<button id="againBtn">Play Again</button>');
  document.getElementById('againBtn').onclick = titleScreen;
}

function endRace() {
  mode = 'raceOver';
  const pos = positionOf(player), pts = pointsFor(pos);
  champPoints += pts; results.push({ track: TRACKS[raceIdx].name, pos, pts });
  if (raceIdx < RACES - 1) showRaceResult(pos, pts); else showChampResult();
}

// How sharply the track turns at each waypoint (the angle between the segments either
// side), computed once per circuit: the AI reads it to brake for corners instead of
// arriving at full speed and wallowing wide.
const turnCache = {};
function turnProfile(trackIdx) {
  if (turnCache[trackIdx]) return turnCache[trackIdx];
  const pts = TRACKS[trackIdx].pts;
  const prof = pts.map((p, i) => {
    const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
    const v1 = Math.atan2(p.y - a.y, p.x - a.x), v2 = Math.atan2(b.y - p.y, b.x - p.x);
    return Math.abs(angNorm(v2 - v1));
  });
  return turnCache[trackIdx] = prof;
}

// An AI rival: aim at its next checkpoint, ease toward a cruise speed that is cut back
// when the waypoints just ahead turn sharply, and remember the grass is slow for
// everyone. Rubber-banding comes from each track's aiSpeed and the rival's own skill,
// so the field stays close without ever teleporting.
function stepAI(r, dt) {
  const pts = TRACKS[raceIdx].pts;
  const target = pts[r.prog.next];
  const want = Math.atan2(target.y - r.y, target.x - r.x);
  r.angle = angLerp(r.angle, want, clamp(dt * 3.2, 0, 1));
  const on = isOnTrack(r.x, r.y, pts, TRACK_HALF_WIDTH);
  const prof = turnProfile(raceIdx);
  let maxTurn = 0;
  for (let k = 0; k < 7; k++) maxTurn = Math.max(maxTurn, prof[(r.prog.next + k) % pts.length]);
  const cruise = 265 * TRACKS[raceIdx].aiSpeed * r.skill * (1 - 0.52 * clamp(maxTurn / 1.1, 0, 1));
  r.speed += clamp(cruise - r.speed, -300 * dt, 120 * dt);
  if (!on) r.speed = Math.min(r.speed, 100);
  r.x += Math.cos(r.angle) * r.speed * dt;
  r.y += Math.sin(r.angle) * r.speed * dt;
}

function stepPlayer(dt) {
  const pts = TRACKS[raceIdx].pts;
  const on = isOnTrack(player.x, player.y, pts, TRACK_HALF_WIDTH);
  const input = autoDrive ? autopilotInput(player) : keyboard.driving();
  player.angle = steer(player.angle, player.speed, input, dt);
  player.speed = updateSpeed(player.speed, input, dt, on);
  player.x = clamp(player.x + Math.cos(player.angle) * player.speed * dt, 12, FIELD_W - 12);
  player.y = clamp(player.y + Math.sin(player.angle) * player.speed * dt, 12, FIELD_H - 12);
}

/* ================= Effect particles: collision sparks and grass dust ================= */
let particles = [];

function spawnSparks(x, y) {
  if (particles.length > 240) return;
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 130;
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.3 + Math.random() * 0.2, color: Math.random() < 0.5 ? '#ffd54f' : '#ff7043', size: 2 + Math.random() * 2 });
  }
}

function spawnDust(r) {
  particles.push({ x: r.x - Math.cos(r.angle) * 10, y: r.y - Math.sin(r.angle) * 10, vx: (Math.random() - 0.5) * 20, vy: (Math.random() - 0.5) * 20, life: 0, max: 0.5 + Math.random() * 0.3, color: '#bcaa82', size: 3 + Math.random() * 3 });
}

function updateParticles(dt) {
  particles = particles.filter(p => (p.life += dt) < p.max);
  particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; });
}

function drawParticles() {
  particles.forEach(p => {
    ctx.globalAlpha = 1 - p.life / p.max;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  });
  ctx.globalAlpha = 1;
}

function update(dt) {
  updateParticles(dt);
  if (mode === 'count') { countT -= dt; if (countT <= 0) { mode = 'race'; goFlashT = 0.9; showOverlay('<p class="small">🏁 GO! — R restarts the race · the grass is slow, so brake for the corners</p>'); } return; }
  if (mode !== 'race') return;
  if (goFlashT > 0) goFlashT -= dt;
  stepRace(dt);
}

// One tick of a running race: every unfinished racer drives, checkpoints and laps are
// counted, collisions are resolved, and the race ends when the player finishes.
function stepRace(dt) {
  raceTime += dt;
  const pts = TRACKS[raceIdx].pts;
  racers.forEach(r => {
    if (r.prog.finished) return;
    if (r.human) stepPlayer(dt); else stepAI(r, dt);
    if (Math.abs(r.speed) > 130 && !isOnTrack(r.x, r.y, pts, TRACK_HALF_WIDTH) && Math.random() < 0.4) spawnDust(r);
    const prevLap = r.prog.lap;
    advanceCheckpoint(r.prog, r.x, r.y, pts, TOTAL_LAPS, 40);
    if (r.prog.lap !== prevLap && !r.prog.finished) {
      r.lapTimes.push(raceTime - lapStart);
      if (r.human) lapStart = raceTime;
    }
    if (r.prog.finished && r.prog.finishTime == null) {
      r.prog.finishTime = raceTime;
      if (r.human) r.lapTimes.push(raceTime - lapStart);
    }
  });
  for (let i = 0; i < racers.length; i++)
    for (let j = i + 1; j < racers.length; j++)
      if (collide(racers[i], racers[j], 13)) spawnSparks((racers[i].x + racers[j].x) / 2, (racers[i].y + racers[j].y) / 2);
  if (player.prog.finished) endRace();
}

let trackLayer = null, trackLayerFor = -1;

function draw() {
  if (trackLayerFor !== raceIdx) { trackLayer = createTrackLayer(TRACKS[raceIdx].pts, raceIdx); trackLayerFor = raceIdx; }
  ctx.drawImage(trackLayer, 0, 0);
  racers.forEach(r => drawCar(ctx, r));
  drawParticles();
  if (mode === 'count') {
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, FIELD_W, FIELD_H);
    ctx.fillStyle = '#ffeb3b'; ctx.font = 'bold 90px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(String(Math.ceil(countT)), FIELD_W / 2, FIELD_H / 2 + 30);
    drawStartLights(ctx, 3 - Math.floor(countT));
  } else if (mode === 'race' && goFlashT > 0) {
    drawStartLights(ctx, 'go');
    ctx.fillStyle = '#69f06e'; ctx.font = 'bold 64px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('GO!', FIELD_W / 2, FIELD_H / 2 + 22);
  }
  // HUD
  hud('hRace').textContent = 'Race ' + (raceIdx + 1) + '/' + RACES + ' · ' + TRACKS[raceIdx].name;
  hud('hLap').textContent = 'Lap ' + Math.min(player ? player.prog.lap : 1, TOTAL_LAPS) + '/' + TOTAL_LAPS;
  hud('hPos').textContent = player ? 'Pos ' + positionOf(player) + '/4' : 'Pos —';
  hud('hSpeed').textContent = player ? Math.round(Math.abs(player.speed) * 0.6) + ' km/h' : '0 km/h';
  hud('hTime').textContent = 'Lap ' + fmtTime(mode === 'race' ? raceTime - lapStart : 0);
  const best = player && player.lapTimes.length ? Math.min.apply(null, player.lapTimes) : null;
  hud('hBest').textContent = 'Best ' + fmtTime(best);
}

function frame(ts) {
  const dt = Math.min((ts - lastTs) / 1000 || 0, 0.05); lastTs = ts;
  update(dt); draw();
  requestAnimationFrame(frame);
}

addEventListener('keydown', e => {
  if (e.code === 'KeyR' && (mode === 'race' || mode === 'count')) setupRace();
  if (e.code === 'Enter') {
    if (mode === 'title') setupRace();
    else if (mode === 'raceOver' && raceIdx < RACES - 1) { raceIdx++; setupRace(); }
    else if (mode === 'champOver') titleScreen();
  }
});

/* ================= Screenshot scenes (?shot=start|race|serpent|end) =================
 * Each scene plays the real rules forward from a fresh grid for a fixed number of steps,
 * the player's car steered by the autopilot below, so the frame a screenshot shows is a
 * frame a short game really reaches — the same staging pattern the kit's starter uses. */

// Driving input that steers a car at its next checkpoint: full throttle on the straights,
// off the throttle and braking when the corner ahead is sharp.
function autopilotInput(r) {
  const pts = TRACKS[raceIdx].pts;
  const target = pts[r.prog.next];
  const want = Math.atan2(target.y - r.y, target.x - r.x);
  const diff = angNorm(want - r.angle);
  return {
    up: Math.abs(diff) < 1.3,
    down: Math.abs(diff) >= 1.3 && r.speed > 70,
    left: diff < -0.06,
    right: diff > 0.06,
  };
}

// Play the current race forward in fixed steps (used only to stage screenshot scenes).
function runRaceSteps(seconds) {
  const dt = 1 / 30;
  for (let t = 0; t < seconds; t += dt) stepRace(dt);
}

function stageShot(name) {
  document.body.classList.add('shot');
  if (name === 'race' || name === 'serpent') {
    raceIdx = name === 'race' ? 0 : 1;
    setupRace();
    mode = 'race'; autoDrive = true;
    showOverlay('<p class="small">🏁 GO! — R restarts the race · the grass is slow, so brake for the corners</p>');
    runRaceSteps(name === 'race' ? 8.5 : 10);
  } else if (name === 'end') {
    raceIdx = RACES - 1;
    setupRace();
    results = [
      { track: TRACKS[0].name, pos: 1, pts: pointsFor(1) },
      { track: TRACKS[1].name, pos: 2, pts: pointsFor(2) },
      { track: TRACKS[2].name, pos: 1, pts: pointsFor(1) },
    ];
    champPoints = results.reduce((sum, r) => sum + r.pts, 0);
    showChampResult();
  } else {
    // Title scene: the grid is set on the Oval behind the title panel.
    raceIdx = 0; champPoints = 0; results = [];
    setupRace();
    mode = 'title';
    showTitleOverlay();
  }
}

const shotScene = new URLSearchParams(location.search).get('shot');
if (shotScene) stageShot(shotScene); else titleScreen();
requestAnimationFrame(frame);
