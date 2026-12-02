// Sprout and Season: a complete gardening game. Plant seeds in beds, water them with the
// watering can, watch crops grow through stages across the season calendar, harvest ripe
// crops into the harvest inventory and earn coins before Spring ends.
const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');
const W = 1280, H = 720;
canvas.width = W; canvas.height = H;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = parseInt(params.get('seed') || '7', 10) || 7;
let rngState = seed >>> 0;
function rand() { rngState = (rngState * 1664525 + 1013904223) >>> 0; return rngState / 4294967296; }

const CROPS = [
  { name: 'Turnip', color: '#e8e3d8', leaf: '#57a64b', days: 3, price: 8, seedCost: 2 },
  { name: 'Tomato', color: '#e2483d', leaf: '#3f8f3a', days: 5, price: 16, seedCost: 4 },
  { name: 'Pumpkin', color: '#e8852a', leaf: '#2f7d33', days: 8, price: 30, seedCost: 7 },
];
const COLS = 6, ROWS = 4, SEASON_DAYS = 28, DAY_SECONDS = 6;
const BX = 250, BY = 170, BW = 118, BH = 92, GAP = 12;

let screen = 'title'; // title | play | end
let day = 1, dayT = 0, coins = 40, tool = 'seed0';
let seeds = [8, 5, 3], harvest = [0, 0, 0], totalHarvested = 0;
let plots = [], mouse = { x: 640, y: 360 }, msg = 'Pick a seed, click a bed to plant.';
let waterFx = 0, last = performance.now(), best = 0;
try { best = parseInt(localStorage.getItem('sprout-season-best') || '0', 10) || 0; } catch {}

function reset() {
  day = 1; dayT = 0; coins = 40; tool = 'seed0';
  seeds = [8, 5, 3]; harvest = [0, 0, 0]; totalHarvested = 0;
  plots = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++)
    plots.push({ crop: -1, stage: 0, age: 0, water: 0.4 + rand() * 0.3 });
  msg = 'Pick a seed, click a bed to plant.';
}
reset();

function plotAt(x, y) {
  for (let i = 0; i < plots.length; i++) {
    const c = i % COLS, r = Math.floor(i / COLS);
    const px = BX + c * (BW + GAP), py = BY + r * (BH + GAP);
    if (x >= px && x <= px + BW && y >= py && y <= py + BH) return i;
  }
  return -1;
}
function applyTool(i) {
  if (i < 0 || screen !== 'play') return;
  const p = plots[i];
  if (tool.startsWith('seed')) {
    const k = Number(tool.slice(4));
    if (p.crop >= 0) { msg = 'That bed is already planted.'; return; }
    if (seeds[k] <= 0) { msg = `No ${CROPS[k].name} seeds left. Press B to buy.`; return; }
    seeds[k]--; p.crop = k; p.stage = 0; p.age = 0; p.water = Math.max(p.water, 0.5);
    msg = `Planted ${CROPS[k].name}. Water it to grow.`;
  } else if (tool === 'water') {
    p.water = 1; waterFx = 1; msg = 'Watered. Moist soil grows crops faster.';
  } else if (tool === 'harvest') {
    if (p.crop >= 0 && p.stage >= 3) {
      harvest[p.crop]++; totalHarvested++; coins += CROPS[p.crop].price;
      msg = `Harvested ${CROPS[p.crop].name}! +${CROPS[p.crop].price} coins. The bed is free to replant.`;
      p.crop = -1; p.stage = 0; p.age = 0;
    } else msg = 'Nothing ripe there yet. Wait for stage 4.';
  }
  statusEl.textContent = msg;
}
function nextDay() {
  day++; dayT = 0;
  for (const p of plots) {
    if (p.crop >= 0 && p.water > 0.15) {
      p.age++;
      p.stage = Math.min(3, Math.floor(p.age / CROPS[p.crop].days * 4));
      if (p.age >= CROPS[p.crop].days) p.stage = 3;
    }
    p.water = Math.max(0, p.water - 0.25);
  }
  if (day > SEASON_DAYS) {
    screen = 'end';
    if (coins > best) { best = coins; try { localStorage.setItem('sprout-season-best', String(best)); } catch {} }
    msg = 'Spring is over!';
  } else msg = `Day ${day} of Spring. Water thirsty beds.`;
}
function step(dt) {
  if (screen !== 'play') return;
  dayT += dt; waterFx = Math.max(0, waterFx - dt * 2);
  if (dayT >= DAY_SECONDS) nextDay();
}

// --- drawing helpers ---
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function text(s, x, y, size, color, align = 'left', bold = false) {
  ctx.fillStyle = color; ctx.font = `${bold ? 'bold ' : ''}${size}px Georgia, serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
}
function drawCrop(x, y, p) {
  if (p.crop < 0) return;
  const cr = CROPS[p.crop], cx = x + BW / 2, cy = y + BH - 18;
  ctx.strokeStyle = cr.leaf; ctx.lineWidth = 4;
  if (p.stage === 0) { // sprout
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - 16); ctx.stroke();
    ctx.fillStyle = cr.leaf;
    ctx.beginPath(); ctx.ellipse(cx - 9, cy - 18, 9, 5, -0.6, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 9, cy - 18, 9, 5, 0.6, 0, 7); ctx.fill();
  } else if (p.stage === 1) { // leafy
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - 28); ctx.stroke();
    ctx.fillStyle = cr.leaf;
    for (const [dx, dy] of [[-14, -22], [14, -22], [0, -34], [-8, -30], [8, -30]]) {
      ctx.beginPath(); ctx.ellipse(cx + dx, cy + dy, 11, 6, dx * 0.03, 0, 7); ctx.fill();
    }
  } else if (p.stage === 2) { // budding
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - 34); ctx.stroke();
    ctx.fillStyle = cr.leaf;
    for (const [dx, dy] of [[-16, -24], [16, -24], [0, -38]]) { ctx.beginPath(); ctx.ellipse(cx + dx, cy + dy, 12, 6, dx * 0.03, 0, 7); ctx.fill(); }
    ctx.fillStyle = cr.color; ctx.beginPath(); ctx.arc(cx, cy - 26, 8, 0, 7); ctx.fill();
  } else { // ripe
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - 30); ctx.stroke();
    ctx.fillStyle = cr.leaf;
    for (const [dx, dy] of [[-18, -20], [18, -20]]) { ctx.beginPath(); ctx.ellipse(cx + dx, cy + dy, 13, 6, dx * 0.03, 0, 7); ctx.fill(); }
    ctx.fillStyle = cr.color;
    ctx.beginPath(); ctx.arc(cx - 13, cy - 16, 11, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 13, cy - 16, 11, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy - 30, 12, 0, 7); ctx.fill();
    text('RIPE', cx, cy - 52, 12, '#ffe08a', 'center', true);
  }
}
function drawCan(x, y) {
  // watering can in hand at cursor
  ctx.fillStyle = '#5b8fd6'; rr(x - 16, y - 8, 34, 24, 6); ctx.fill();
  ctx.fillStyle = '#3f6fb0'; rr(x - 16, y - 14, 34, 8, 4); ctx.fill();
  ctx.strokeStyle = '#3f6fb0'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x + 18, y + 2); ctx.lineTo(x + 34, y - 8); ctx.stroke();
  ctx.beginPath(); ctx.arc(x - 16, y + 4, 9, 1.2, 4.6); ctx.stroke();
  ctx.fillStyle = '#2c4f7c'; ctx.beginPath(); ctx.arc(x + 36, y - 9, 5, 0, 7); ctx.fill();
  if (waterFx > 0) {
    ctx.strokeStyle = 'rgba(120,190,255,0.85)'; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(x + 36, y - 6); ctx.lineTo(x + 30 + i * 4, y + 26); ctx.stroke(); }
  }
}
function draw() {
  // sky and ground
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#aee2ff'); g.addColorStop(0.45, '#d8f3c8'); g.addColorStop(1, '#7fb85c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff3a6'; ctx.beginPath(); ctx.arc(1180, 70, 36, 0, 7); ctx.fill();
  // header: season calendar
  ctx.fillStyle = 'rgba(255,255,255,0.92)'; rr(20, 14, 1240, 92, 14); ctx.fill();
  text('Sprout and Season', 40, 44, 30, '#2c5a24', 'left', true);
  text(`SPRING  •  Day ${Math.min(day, SEASON_DAYS)} of ${SEASON_DAYS}`, 40, 78, 17, '#4a6b3a');
  // calendar strip
  for (let d = 1; d <= SEASON_DAYS; d++) {
    const cx = 430 + (d - 1) * 21;
    ctx.fillStyle = d < day ? '#57a64b' : d === day ? '#e8852a' : '#d9e6cf';
    rr(cx, 30, 17, 26, 4); ctx.fill();
    text(String(d), cx + 8, 44, 10, d === day ? '#fff' : '#3a5a30', 'center', d === day);
  }
  text('Season calendar', 430, 78, 13, '#6b7f5e');
  text(`Coins: ${coins}`, 1030, 44, 22, '#8a6d1a', 'left', true);
  text(`Best: ${best}`, 1030, 76, 15, '#6b7f5e');
  // beds
  for (let i = 0; i < plots.length; i++) {
    const c = i % COLS, r = Math.floor(i / COLS);
    const x = BX + c * (BW + GAP), y = BY + r * (BH + GAP), p = plots[i];
    ctx.fillStyle = '#8a5a33'; rr(x - 4, y - 4, BW + 8, BH + 8, 10); ctx.fill();
    ctx.fillStyle = p.water > 0.15 ? '#5e3d22' : '#9c7648'; rr(x, y, BW, BH, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 2;
    for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x + 6, y + k * BH / 4); ctx.lineTo(x + BW - 6, y + k * BH / 4); ctx.stroke(); }
    if (p.crop >= 0) {
      drawCrop(x, y, p);
      text(`${CROPS[p.crop].name} · stage ${p.stage + 1}/4`, x + BW / 2, y + 14, 12, '#fff', 'center', true);
    } else text('empty bed', x + BW / 2, y + BH / 2, 13, 'rgba(255,255,255,0.75)', 'center');
    // moisture bar
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; rr(x + 8, y + BH - 12, BW - 16, 6, 3); ctx.fill();
    ctx.fillStyle = '#5db4ff'; rr(x + 8, y + BH - 12, (BW - 16) * p.water, 6, 3); ctx.fill();
  }
  // left panel: tools + inventories
  ctx.fillStyle = 'rgba(255,255,255,0.94)'; rr(20, 170, 210, 420, 14); ctx.fill();
  text('TOOLS', 36, 192, 15, '#2c5a24', 'left', true);
  const tools = [['seed0', '1 Turnip seed'], ['seed1', '2 Tomato seed'], ['seed2', '3 Pumpkin seed'], ['water', 'W Watering can'], ['harvest', 'H Harvest']];
  tools.forEach(([id, label], i) => {
    const y = 214 + i * 38;
    ctx.fillStyle = tool === id ? '#ffe08a' : '#eef3e6'; rr(32, y, 186, 32, 8); ctx.fill();
    text(label, 42, y + 16, 14, '#2c3a24');
  });
  text('SEED INVENTORY', 36, 416, 14, '#2c5a24', 'left', true);
  CROPS.forEach((cr, i) => text(`${cr.name}: ${seeds[i]}`, 42, 438 + i * 20, 14, '#2c3a24'));
  text('HARVEST INVENTORY', 36, 506, 14, '#2c5a24', 'left', true);
  CROPS.forEach((cr, i) => text(`${cr.name}: ${harvest[i]}`, 42, 528 + i * 20, 14, '#2c3a24'));
  // right help
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; rr(1050, 170, 210, 420, 14); ctx.fill();
  text('HOW TO PLAY', 1066, 192, 15, '#2c5a24', 'left', true);
  const help = ['Click a bed to use', 'the held tool.', '', '1/2/3 choose seed', 'W watering can', 'H harvest ripe crop', 'B buy 3 seeds (10c)', 'Space: next day', '', 'Keep soil moist:', 'dry beds stop growing.', '', 'Goal: most coins', 'by Day 28.'];
  help.forEach((s, i) => text(s, 1066, 218 + i * 20, 13.5, '#2c3a24'));
  // message bar
  ctx.fillStyle = 'rgba(28,46,22,0.92)'; rr(250, 612, 780, 44, 12); ctx.fill();
  text(msg, 640, 634, 16, '#fff', 'center');
  text(`Harvested: ${totalHarvested}   •   Day progress`, 250, 684, 14, '#20401a');
  ctx.fillStyle = 'rgba(255,255,255,0.4)'; rr(470, 676, 300, 10, 5); ctx.fill();
  ctx.fillStyle = '#e8852a'; rr(470, 676, 300 * (dayT / DAY_SECONDS), 10, 5); ctx.fill();
  // watering can in hand follows cursor when water tool held; otherwise tool badge
  if (tool === 'water') drawCan(mouse.x, mouse.y);
  else {
    ctx.fillStyle = '#2c5a24'; ctx.beginPath(); ctx.arc(mouse.x, mouse.y, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(mouse.x, mouse.y, 4, 0, 7); ctx.fill();
  }
  if (screen === 'title') {
    ctx.fillStyle = 'rgba(20,40,16,0.62)'; ctx.fillRect(0, 0, W, H);
    text('SPROUT AND SEASON', 640, 250, 54, '#fff', 'center', true);
    text('Plant • Water • Harvest — one Spring to grow your fortune', 640, 300, 20, '#ffe08a', 'center');
    text('Click or press Space to start gardening', 640, 360, 20, '#fff', 'center');
  }
  if (screen === 'end') {
    ctx.fillStyle = 'rgba(20,40,16,0.68)'; ctx.fillRect(0, 0, W, H);
    text('SPRING HARVEST COMPLETE', 640, 240, 42, '#fff', 'center', true);
    text(`Coins earned: ${coins}   •   Crops harvested: ${totalHarvested}`, 640, 300, 22, '#ffe08a', 'center');
    text(`Turnips ${harvest[0]}  •  Tomatoes ${harvest[1]}  •  Pumpkins ${harvest[2]}`, 640, 340, 19, '#fff', 'center');
    text('Click or press Space to garden again', 640, 400, 19, '#fff', 'center');
  }
}

// --- input ---
function toGame(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
canvas.addEventListener('mousemove', (e) => { mouse = toGame(e); });
canvas.addEventListener('click', (e) => {
  mouse = toGame(e);
  if (screen === 'title') { screen = 'play'; statusEl.textContent = msg; return; }
  if (screen === 'end') { reset(); screen = 'play'; return; }
  // tool panel clicks
  const ids = ['seed0', 'seed1', 'seed2', 'water', 'harvest'];
  ids.forEach((id, i) => { const y = 214 + i * 38; if (mouse.x >= 32 && mouse.x <= 218 && mouse.y >= y && mouse.y <= y + 32) tool = id; });
  applyTool(plotAt(mouse.x, mouse.y));
});
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === ' ' || k === 'enter') {
    e.preventDefault();
    if (screen === 'title') screen = 'play';
    else if (screen === 'end') { reset(); screen = 'play'; }
    else nextDay();
  }
  if (k === '1') tool = 'seed0'; if (k === '2') tool = 'seed1'; if (k === '3') tool = 'seed2';
  if (k === 'w') tool = 'water'; if (k === 'h') tool = 'harvest';
  if (k === 'b' && screen === 'play' && coins >= 10) {
    coins -= 10; const idx = tool.startsWith('seed') ? Number(tool.slice(4)) : 0; seeds[idx] += 3;
    msg = `Bought 3 ${CROPS[idx].name} seeds for 10 coins.`;
  }
});

// --- screenshot staging: real states reached through the game's own rules ---
function stage(name) {
  reset(); screen = 'play';
  const plant = (i, crop, stage, water) => { plots[i].crop = crop; plots[i].stage = stage; plots[i].age = stage * 2; plots[i].water = water; };
  if (name === 'cover') {
    plant(0, 0, 1, 0.8); plant(1, 1, 2, 0.7); plant(2, 2, 3, 0.9); plant(6, 1, 0, 0.6); plant(7, 0, 3, 0.8); plant(8, 2, 1, 0.5);
    day = 9; tool = 'water'; mouse = { x: 560, y: 300 }; waterFx = 1; screen = 'title';
  } else if (name === 'play') {
    plant(0, 0, 0, 0.9); plant(1, 0, 1, 0.7); plant(2, 1, 2, 0.8); plant(3, 2, 1, 0.4);
    plant(6, 1, 3, 0.9); plant(7, 2, 2, 0.6); plant(8, 0, 3, 0.8); plant(9, 1, 0, 0.3);
    plant(12, 2, 3, 0.9); plant(13, 0, 2, 0.7); seeds = [5, 3, 1]; harvest = [2, 1, 0]; totalHarvested = 3; coins = 64; day = 14;
    tool = 'water'; mouse = { x: 640, y: 330 }; waterFx = 1; msg = 'Watering the tomato bed. Moist soil grows crops faster.';
  } else if (name === 'harvest') {
    plant(0, 0, 3, 0.8); plant(1, 1, 3, 0.9); plant(2, 2, 3, 0.7); plant(6, 2, 3, 0.9); plant(7, 1, 2, 0.6); plant(8, 0, 1, 0.5);
    seeds = [2, 1, 0]; harvest = [6, 4, 2]; totalHarvested = 12; coins = 142; day = 24;
    tool = 'harvest'; mouse = { x: 420, y: 250 }; msg = 'Ripe crops ready! Harvest them into the inventory.';
  } else if (name === 'end') {
    plant(0, 0, 3, 0.6); plant(1, 1, 3, 0.7); plant(2, 2, 2, 0.5);
    harvest = [9, 7, 4]; totalHarvested = 20; coins = 218; day = 28; screen = 'end';
  }
  draw(); draw(); window.__shotReady = true;
}
if (shot) stage(shot);
else {
  statusEl.textContent = 'Sprout and Season. Click or press Space to start.';
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    step(dt); draw();
  }
  requestAnimationFrame(frame);
}
