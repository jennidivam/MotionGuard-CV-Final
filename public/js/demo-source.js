// demo-source.js: deterministic synthetic scene as a MediaStream (Contract D, owner: Camila).
// Never calls getUserMedia. Feed the stream through webcam.js attach()/grabFrame()/captureSnapshot().
// No user-facing strings. The scene is driven by a frame counter and a seeded PRNG, so it is
// identical on every run (timing aside).

const W = 640;
const H = 360;
const FPS = 15;
const LOOP = 450;            // frames per cycle (30 s)

let canvas = null;
let stream = null;
let timer = null;

function mulberry32(a) {
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeBackground(rand) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  // wall + floor
  g.fillStyle = '#8a8d90'; g.fillRect(0, 0, W, 250);
  g.fillStyle = '#6e7174'; g.fillRect(0, 250, W, H - 250);
  // furniture: window, shelf, door, rug (static texture so the room is not flat)
  g.fillStyle = '#b9c2c8'; g.fillRect(60, 40, 120, 90);
  g.strokeStyle = '#555a5e'; g.lineWidth = 4; g.strokeRect(60, 40, 120, 90);
  g.beginPath(); g.moveTo(120, 40); g.lineTo(120, 130); g.moveTo(60, 85); g.lineTo(180, 85); g.stroke();
  g.fillStyle = '#5b4a3a'; g.fillRect(430, 70, 150, 12); g.fillRect(430, 120, 150, 12);
  g.fillStyle = '#7a6a58'; g.fillRect(445, 45, 28, 25); g.fillRect(500, 95, 34, 25);
  g.fillStyle = '#4e5256'; g.fillRect(290, 60, 70, 190);
  g.fillStyle = '#5f6a74'; g.fillRect(160, 285, 320, 55);
  // speckle texture
  for (let i = 0; i < 6000; i++) {
    const v = 90 + Math.floor(rand() * 90);
    g.fillStyle = `rgba(${v},${v},${v},0.25)`;
    g.fillRect(Math.floor(rand() * W), Math.floor(rand() * H), 2, 2);
  }
  return c;
}

function makeNoiseTiles(rand, count) {
  const tiles = [];
  for (let k = 0; k < count; k++) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const img = g.createImageData(W, H);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = rand() < 0.5 ? 0 : 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = rand() < 0.5 ? 6 : 0;      // very faint, sparse
    }
    g.putImageData(img, 0, 0);
    tiles.push(c);
  }
  return tiles;
}

// Timeline in frames (loop of 450): [start, end) -> actor.
//   30-120  person walks in from the left to x=260      (90 f = 6 s)
//  120-180  person pauses (no motion except noise)       (60 f = 4 s)
//  180-270  person continues off to the right            (90 f)
//  300-390  smaller object crosses right to left         (90 f)
function drawPerson(g, x, walking, n) {
  const bob = walking ? Math.sin(n * 0.7) * 4 : 0;
  const y = 120;
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.beginPath(); g.ellipse(x + 40, 335, 50, 10, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#2c4a7a'; g.fillRect(x, y + 50 + bob, 80, 120);             // torso
  g.fillStyle = '#1d2b44';
  const step = walking ? Math.sin(n * 0.7) * 12 : 0;
  g.fillRect(x + 8 + step, y + 170, 26, 150); g.fillRect(x + 46 - step, y + 170, 26, 150); // legs
  g.fillStyle = '#d2a679';
  g.beginPath(); g.arc(x + 40, y + 20 + bob, 28, 0, Math.PI * 2); g.fill(); // head
}

function drawSmall(g, x, n) {
  const bob = Math.sin(n * 0.9) * 3;
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.beginPath(); g.ellipse(x + 30, 330, 34, 7, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#9a3d3d'; g.fillRect(x, 270 + bob, 60, 55);
  g.fillStyle = '#d9d9d9'; g.fillRect(x + 12, 282 + bob, 36, 14);
}

function scene(g, bg, noise, n, rand) {
  g.drawImage(bg, 0, 0);
  const f = n % LOOP;
  if (f >= 30 && f < 120) drawPerson(g, -80 + (f - 30) * (340 / 90), true, n);
  else if (f >= 120 && f < 180) drawPerson(g, 260, false, n);
  else if (f >= 180 && f < 270) drawPerson(g, 260 + (f - 180) * (480 / 90), true, n);
  else if (f >= 300 && f < 390) drawSmall(g, 700 - (f - 300) * (780 / 90), n);
  g.globalAlpha = 1;
  g.drawImage(noise[Math.floor(rand() * noise.length)], 0, 0);   // slight sensor noise
}

/**
 * Start the synthetic camera. Idempotent: returns the running stream if already started.
 * @returns {MediaStream}
 */
export function startDemo() {
  if (stream) return stream;
  const rand = mulberry32(20261203);
  canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const bg = makeBackground(rand);
  const noise = makeNoiseTiles(rand, 6);
  let n = 0;
  scene(g, bg, noise, n, rand);                    // first frame before the stream exists
  stream = canvas.captureStream(FPS);
  timer = setInterval(() => { n += 1; scene(g, bg, noise, n, rand); }, 1000 / FPS);
  return stream;
}

/** Stop the timer and every track of the demo stream. Idempotent. */
export function stopDemo() {
  if (timer !== null) { clearInterval(timer); timer = null; }
  if (stream) for (const t of stream.getTracks()) t.stop();
  stream = null;
  canvas = null;
}
