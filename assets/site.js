'use strict';
/* Page logic. Videos are packed so that all runs of a comparison sit in one file and stay in step. */
const D = window.ORIGIN;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const NAMES = {U: 'Uncompressed', W: 'Write-time', R: 'Read-time'};
const make = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids); return e;
};
const draw = (tag, attrs = {}, parent, text) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text !== undefined) e.textContent = text;
  parent?.append(e); return e;
};
const icon = name => {
  const s = draw('svg', {viewBox: '0 0 24 24', class: 'ico', 'aria-hidden': 'true'});
  s.innerHTML = window.ICONS[name]; return s;
};
$$('[data-icon]').forEach(e => e.append(icon(e.dataset.icon)));

/* Theme and navigation */
const repaint = new Set();
const themeButton = $('#theme');
const showTheme = () => themeButton.replaceChildren(icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon'));
themeButton.onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('origin-theme', next); } catch {}
  showTheme(); repaint.forEach(f => f());
};
showTheme();
const nav = $('#nav'), menu = $('#menu');
menu.onclick = () => { const open = nav.classList.toggle('open'); menu.setAttribute('aria-expanded', open); menu.replaceChildren(icon(open ? 'x' : 'menu-2')); if (open) nav.classList.add('solid'); };
$('#links').onclick = () => { if (nav.classList.contains('open')) menu.click(); };
const links = $$('#links a'), spots = links.map(a => $(a.hash));
const onScroll = () => {
  nav.classList.toggle('solid', nav.classList.contains('open') || $('.hero h1').getBoundingClientRect().top < 76);
  let now = -1;
  spots.forEach((s, i) => { if (s.getBoundingClientRect().top < innerHeight * .3) now = i; });
  links.forEach((a, i) => a.classList.toggle('now', i === now));
};
addEventListener('scroll', onScroll, {passive: true}); onScroll();

/* A browser can jump inside a video only if the host answers range requests. For other hosts the page fetches each file whole */
let whole = false;
const fetched = path => fetch(path).then(r => r.blob()).then(b => URL.createObjectURL(b)).catch(() => path);
if (location.protocol.startsWith('http')) fetch('assets/media/card.jpg', {headers: {Range: 'bytes=0-0'}}).then(r => { whole = r.status === 200; if (whole) Reel.all.forEach(q => { if (q.video.src) q.replace(); }); }).catch(() => {});

/* A video that loads when it comes near, plays while it is on screen, and calls paint for every new frame.
   A picture of its first frame stands in until it has arrived */
class Reel {
  constructor(host, file, paint, rest = .6) {
    this.host = host; this.file = file; this.paint = paint; this.wanted = true; this.alone = false; this.seen = false; this.stale = true; this.until = 0;
    const v = this.video = document.createElement('video');
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; v.setAttribute('playsinline', '');
    v.addEventListener('loadeddata', () => { this.first = null; this.stale = true; });
    const first = this.first = Object.assign(new Image(), {currentTime: 0, fetchPriority: 'high'});
    first.onload = () => { first.videoWidth = first.naturalWidth; first.videoHeight = first.naturalHeight; this.stale = true; };
    v.addEventListener('seeked', () => { this.stale = true; });
    if (Reel.still) v.addEventListener('loadedmetadata', () => { if (Reel.still) v.currentTime = v.duration * rest; }, {once: true});
    this.frames = 'requestVideoFrameCallback' in v;
    if (this.frames) { const next = () => { this.stale = true; v.requestVideoFrameCallback(next); }; v.requestVideoFrameCallback(next); }
    Reel.all.push(this); Reel.near.observe(host); Reel.on.observe(host); (host.reels ||= []).push(this);
    repaint.add(() => { this.stale = true; }); addEventListener('resize', () => { this.stale = true; });
  }
  peek() { if (this.first && !this.first.src) this.first.src = 'assets/media/' + this.file.replace('.mp4', '.jpg'); }
  load() {
    if (this.asked) return; this.asked = true; this.peek();
    /* The video waits for the picture, which then has the line to itself */
    const go = () => { if (whole) this.replace(); else { this.video.src = 'assets/media/' + this.file; this.sync(); } };
    if (this.first.complete) go(); else ['load', 'error'].forEach(e => this.first.addEventListener(e, go, {once: true}));
  }
  replace() { fetched('assets/media/' + this.file).then(src => { this.video.src = src; this.sync(); }); }
  show(on) {
    this.seen = on; if (on) this.load();
    this.sync(); if (on && !this.running) { this.running = true; requestAnimationFrame(t => this.tick(t)); }
  }
  get active() { return this.alone || (this.wanted && !Reel.still); }
  sync() { this.seen && this.active ? this.video.play().catch(() => {}) : this.video.pause(); }
  play(on) { this.wanted = on; this.alone = on && Reel.still; this.sync(); }
  busy(ms) { this.until = Math.max(this.until, performance.now() + ms); }
  tick(now) {
    if (!this.seen) { this.running = false; return; }
    const ready = this.video.readyState >= 2, picture = ready ? this.video : this.first;
    if (picture?.videoWidth && (this.stale || now < this.until || (ready && !this.frames && !this.video.paused))) { this.stale = false; this.paint(picture, now); }
    requestAnimationFrame(t => this.tick(t));
  }
}
Reel.all = []; Reel.still = calm.matches;
Reel.near = new IntersectionObserver(all => all.forEach(e => e.isIntersecting && e.target.reels.forEach(r => r.load())), {rootMargin: '900px 0px'});
/* Behind the first screen, the pictures of the next two sections come early */
addEventListener('load', () => Reel.all.slice(1, 3).forEach(r => r.peek()));
Reel.on = new IntersectionObserver(all => all.forEach(e => e.target.reels.forEach(r => r.show(e.isIntersecting))), {rootMargin: '60px 0px'});

const motion = $('#motion');
const showMotion = () => { motion.replaceChildren(icon(Reel.still ? 'player-play' : 'player-pause')); motion.setAttribute('aria-label', Reel.still ? 'Play all videos' : 'Pause all videos'); };
motion.onclick = () => { Reel.still = !Reel.still; showMotion(); Reel.all.forEach(r => { r.alone = false; r.wanted = true; r.sync(); }); dispatchEvent(new Event('motion')); };
showMotion();

const fit = (canvas, cap = 1920) => {
  const box = canvas.getBoundingClientRect(), scale = Math.min(devicePixelRatio || 1, 2, cap / Math.max(1, box.width));
  const w = Math.max(1, Math.round(box.width * scale)), h = Math.max(1, Math.round(box.height * scale));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return canvas.getContext('2d', {alpha: false});
};
/* One view out of a packed video; the inset keeps neighbours out of the filter */
const view = (ctx, v, x, y, w, h, X = 0, Y = 0, W = ctx.canvas.width, H = ctx.canvas.height) => ctx.drawImage(v, x + .75, y + .75, w - 1.5, h - 1.5, X, Y, W, H);

const dragDivider = (bar, host, get, set, {step = () => .05, drop} = {}) => {
  const at = e => { const b = host.getBoundingClientRect(); return clamp((e.clientX - b.left) / b.width, 0, 1); };
  bar.addEventListener('pointerdown', e => { bar.setPointerCapture(e.pointerId); set(at(e), true); e.preventDefault(); });
  bar.addEventListener('pointermove', e => { if (bar.hasPointerCapture(e.pointerId)) set(at(e), true); });
  if (drop) for (const n of ['pointerup', 'pointercancel']) bar.addEventListener(n, drop);
  bar.addEventListener('keydown', e => {
    const by = {ArrowLeft: -step(), ArrowRight: step(), Home: -1, End: 1}[e.key];
    if (by) { set(clamp(get() + by, 0, 1), true); e.preventDefault(); }
  });
};
const radio = (box, key, pick) => {
  const all = $$('[role="radio"]', box);
  const show = value => all.forEach(b => { const on = b.dataset[key] === String(value); b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; });
  all.forEach((b, i) => {
    b.onclick = () => pick(b.dataset[key]);
    b.onkeydown = e => { const d = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[e.key]; if (d) { const n = all[(i + d + all.length) % all.length]; n.focus(); n.click(); e.preventDefault(); } };
  });
  show(all.find(b => b.getAttribute('aria-checked') === 'true').dataset[key]); return show;
};

/* A camera as a view frustum: the tip is the camera centre at (0, 0), the picture lies towards +x */
const camera = (parent, size = 1, dark = true) => {
  const g = draw('g', {}, parent), s = draw('g', {transform: `scale(${size})`}, g);
  const side = dark ? '#7d8690' : '#8b939c', low = dark ? '#565e68' : '#5c646e', face = dark ? '#f3f5f7' : '#eef0f2', edge = dark ? '#0a0c10' : '#14181d';
  draw('path', {d: 'M0 0 20 -11V12Z', fill: side}, s); draw('path', {d: 'M0 0 20 12 34 9Z', fill: low}, s);
  draw('path', {d: 'M20 -11 34 -7V9L20 12Z', fill: face}, s);
  draw('path', {d: 'M0 0 20 -11 34 -7V9L20 12ZM20 -11V12M0 0 34 -7M0 0 34 9', fill: 'none', stroke: edge, 'stroke-width': 1.1, 'stroke-linejoin': 'round', opacity: .8}, s);
  return g;
};
const pin = (parent, size = 1, hole = 'var(--raise)') => { const g = draw('g', {}, parent); draw('circle', {cy: -16.4 * size, r: 5 * size, fill: hole}, g); draw('use', {href: '#pin', x: -10 * size, y: -26 * size, width: 20 * size, height: 26 * size, fill: '#f4a829'}, g); return g; };

/* First screen */
(() => {
  const host = $('#hero'), canvas = $('.hero-view', host), bar = $('.divider', host), H = D.hero, GX = 32, GY = 18;
  const small = innerWidth < 700, svg = $('.map-view', host), scores = {W: $('[data-score="W"]', host), R: $('[data-score="R"]', host)};
  let split = .5, origin = 0, from = 0, start = -1e9, auto = true, still = false;
  const late = Float32Array.from({length: GX * GY}, (_, i) => (i % GX) / GX * 260 + Math.random() * 420);

  const paint = (v, now) => {
    const c = fit(canvas, small ? 1080 : 1920), W = canvas.width, h = canvas.height, vw = v.videoWidth / 2, vh = v.videoHeight / 2;
    const s = Math.max(W / vw, h / vh), w2 = vw * s, h2 = vh * s, x0 = (W - w2) / 2, y0 = (h - h2) * .4, cut = Math.round(split * W);
    const age = now - start, moving = age < 760;
    for (const side of [0, 1]) {
      const a = side ? cut : 0, b = side ? W : cut;
      if (b <= a) continue;
      c.save(); c.beginPath(); c.rect(a, 0, b - a, h); c.clip();
      view(c, v, side * vw, (moving ? from : origin) * vh, vw, vh, x0, y0, w2, h2);
      if (moving) for (let i = 0; i < GX * GY; i++) if (age > late[i]) {
        const gx = i % GX, gy = Math.floor(i / GX), X = Math.floor(x0 + w2 * gx / GX), Y = Math.floor(y0 + h2 * gy / GY);
        const X1 = Math.floor(x0 + w2 * (gx + 1) / GX), Y1 = Math.floor(y0 + h2 * (gy + 1) / GY);
        if (X1 < a || X > b) continue;
        c.drawImage(v, side * vw + (X - x0) / s + .5, origin * vh + (Y - y0) / s + .5, (X1 - X) / s - 1, (Y1 - Y) / s - 1, X, Y, X1 - X, Y1 - Y);
      }
      c.restore();
    }
    const t = v.currentTime;
    if (auto && !still) { const next = t < 2.4 ? 0 : 1; if (next !== origin) move(next); }
    map(t);
  };
  const reel = new Reel(host, small ? 'hero-s.mp4' : 'hero.mp4', paint, .3);

  const setSplit = x => {
    split = clamp(x, .02, .98); bar.style.left = split * 100 + '%'; bar.setAttribute('aria-valuenow', Math.round(split * 100));
    $('.side.write', host).style.opacity = split < .16 ? 0 : 1; $('.side.read', host).style.opacity = split > .84 ? 0 : 1; reel.stale = true;
  };
  dragDivider(bar, host, () => split, setSplit);

  /* The path from above: forward runs to the right, the camera's right side points down */
  const k = 6.7, X0 = 204, X = z => X0 + z * k, Y = x => 172 + x * k;
  svg.setAttribute('viewBox', '0 0 482 204');
  const line = p => p.map(([x, z], i) => (i ? 'L' : 'M') + X(z).toFixed(1) + ' ' + Y(x).toFixed(1)).join('');
  for (let z = -30; z <= 40; z += 5) for (let x = -20; x <= 0; x += 5) draw('circle', {cx: X(z), cy: Y(x), r: .9, fill: 'rgba(255,255,255,.2)'}, svg);
  draw('path', {d: line(H.cached), fill: 'none', stroke: 'rgba(255,255,255,.36)', 'stroke-width': 1.6, 'stroke-linejoin': 'round'}, svg);
  draw('text', {x: X(23), y: Y(-20.5), 'text-anchor': 'end'}, svg, 'recorded input');
  draw('path', {d: `M${X(-25)} ${Y(0)}H${X(0)}`, stroke: 'rgba(244,168,41,.55)', 'stroke-width': 1.6, 'stroke-dasharray': '2 5', 'stroke-linecap': 'round'}, svg);
  for (const z of [-25, 0]) draw('circle', {cx: X(z), cy: Y(0), r: 4, fill: '#0a0c10', stroke: 'rgba(244,168,41,.8)', 'stroke-width': 1.4}, svg);
  const gone = draw('path', {fill: 'none', stroke: '#fff', 'stroke-width': 2.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round'}, svg);
  const arm = draw('path', {stroke: '#f4a829', 'stroke-width': 3.6, 'stroke-linecap': 'round'}, svg);
  const cam = camera(svg, .92), mark = pin(svg, 1.12, '#0a0c10'), metres = draw('text', {class: 'metres', 'text-anchor': 'middle'}, svg);
  const grab = draw('rect', {width: X(0) - X(-25) + 70, height: 70, x: X(-25) - 35, y: Y(0) - 50, fill: 'transparent', style: 'cursor:grab'}, svg);
  let spot = 0, drag = null;
  const map = t => {
    const i = clamp(Math.floor(t * H.fps + .01), 0, H.path.length - 1), [x, z] = H.path[i], cx = X(z), cy = Y(x);
    const target = origin ? -25 : 0; if (drag === null) spot += (target - spot) * (calm.matches ? 1 : .2); else spot = drag;
    if (drag === null && Math.abs(target - spot) > .05) reel.busy(60); else if (drag === null) spot = target;
    const ox = X(spot), oy = Y(0), rest = drag === null && spot === target;
    gone.setAttribute('d', line(H.path.slice(0, i + 1)));
    arm.setAttribute('d', `M${ox} ${oy}L${cx.toFixed(1)} ${cy.toFixed(1)}`);
    cam.setAttribute('transform', `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${(90 - (Math.PI / 2 - H.ahead[i]) * 180 / Math.PI).toFixed(1)})`);
    mark.setAttribute('transform', `translate(${ox.toFixed(1)} ${oy})`);
    metres.textContent = Math.round(rest ? H.distance[origin * 25][i] : Math.hypot(x, z - spot)) + ' m';
    metres.setAttribute('x', clamp((ox + cx) / 2, 30, 440)); metres.setAttribute('y', Math.max(oy, cy) + 24);
  };
  const report = () => { for (const a of 'WR') { const [n, all] = H.tested[origin * 25][a]; scores[a].replaceChildren(`${n} of ${all} `, make('em', {textContent: 'tested frames '}), 'pass'); } };
  const show = radio($('.map', host), 'shift', v => { auto = false; move(+v ? 1 : 0); });
  const move = next => {
    if (next === origin) return;
    from = origin; origin = next; start = performance.now(); show(next * 25); report(); reel.busy(1300);
  };
  const where = e => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return clamp((p.x - X0) / k, -25, 0); };
  grab.addEventListener('pointerdown', e => { auto = false; grab.setPointerCapture(e.pointerId); drag = where(e); reel.busy(9e5); e.preventDefault(); });
  grab.addEventListener('pointermove', e => { if (drag !== null) { drag = where(e); const near = drag < -12.5 ? 1 : 0; if (near !== origin) move(near); } });
  for (const n of ['pointerup', 'pointercancel']) grab.addEventListener(n, () => { drag = null; reel.until = performance.now() + 900; });
  if (calm.matches) { still = true; origin = 1; spot = -25; show(25); }
  report(); setSplit(.5);
  window.heroState = {move: n => { auto = false; move(n); }, reel, setSplit};
})();

/* Illustrations of the three steps */
(() => {
  const arts = $$('.art'), dark = () => document.documentElement.dataset.theme === 'dark', scenes = {};
  scenes.cancel = s => {
    const lines = draw('path', {stroke: '#f4a829', 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round', opacity: .95}, s);
    draw('path', {d: 'M112 52 216 96', stroke: 'var(--ink)', 'stroke-width': 3, 'stroke-linecap': 'round'}, s);
    const a = camera(s, 1.12, dark()), b = camera(s, 1.12, dark()); a.setAttribute('transform', 'translate(112 52) rotate(-24)'); b.setAttribute('transform', 'translate(216 96) rotate(8)');
    const p = pin(s, 1.1);
    return t => { const x = 104 + 70 * Math.cos(t * .55), y = 116 + 14 * Math.sin(t * .82); p.setAttribute('transform', `translate(${x} ${y})`); lines.setAttribute('d', `M${x} ${y}L112 52M${x} ${y}L216 96`); };
  };
  scenes.round = s => {
    const line = draw('path', {stroke: '#f4a829', 'stroke-width': 3, 'stroke-linecap': 'round'}, s), base = draw('path', {stroke: 'var(--write)', 'stroke-width': 1.6}, s);
    const ticks = [0, 1, 2, 3].map(() => draw('path', {stroke: 'var(--write)', 'stroke-width': 2.2, 'stroke-linecap': 'round'}, s));
    const real = [4, 13, 20, 31, 38, 47], links = real.map(() => draw('path', {stroke: 'var(--write)', 'stroke-width': 1.3, opacity: .8}, s));
    const kept = real.map(() => draw('rect', {width: 9, height: 9, rx: 1.6, fill: '#f4a829'}, s)), dots = real.map(() => draw('circle', {r: 3.6, fill: 'var(--raise)', stroke: 'var(--ink)', 'stroke-width': 1.8}, s));
    const p = pin(s, 1.1), c = camera(s, 1, dark());
    return t => {
      const far = 178 * ease(clamp(.5 - .72 * Math.cos(t * .62), 0, 1)), x = 34 + far, left = mix(x + 34, 34, clamp(far / 40, 0, 1)), right = x + 34 + 51, gap = (right - left) / 3;
      p.setAttribute('transform', 'translate(34 56)'); c.setAttribute('transform', `translate(${x} 56)`); line.setAttribute('d', `M34 56H${x}`); base.setAttribute('d', `M${left} 108H${right}`);
      ticks.forEach((e, i) => e.setAttribute('d', `M${left + i * gap} 100V116`));
      real.forEach((r, i) => { const at = x + 34 + r, near = left + Math.round((at - left) / gap) * gap; dots[i].setAttribute('cx', at); dots[i].setAttribute('cy', 84); links[i].setAttribute('d', `M${at} 84L${near} 108`); kept[i].setAttribute('x', near - 4.5); kept[i].setAttribute('y', 103.5); });
    };
  };
  scenes.swap = s => {
    draw('path', {d: 'M20 75H300', stroke: 'var(--sub)', 'stroke-width': 1.8}, s); draw('path', {d: 'm293 69 8 6-8 6', fill: 'none', stroke: 'var(--sub)', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}, s);
    const cache = draw('g', {}, s); for (const o of [8, 4, 0]) draw('rect', {x: -36 + o * .7, y: -29 - o, width: 72, height: 58, rx: 7, fill: 'var(--panel)', stroke: 'var(--ink)', 'stroke-width': 1.8}, cache);
    const cells = []; for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) cells.push(draw('rect', {x: -27 + i * 14, y: -13 + j * 14, width: 11, height: 11, rx: 2}, cache));
    const pose = draw('g', {}, s); draw('rect', {x: -36, y: -29, width: 72, height: 58, rx: 7, fill: 'var(--panel)', stroke: '#f4a829', 'stroke-width': 2.2}, pose);
    draw('path', {d: 'M-22 8 -2 4', stroke: '#f4a829', 'stroke-width': 2.6, 'stroke-linecap': 'round'}, pose); pin(pose, .72).setAttribute('transform', 'translate(-22 8)'); camera(pose, .74, dark()).setAttribute('transform', 'translate(-2 4) rotate(-6)');
    return t => {
      const u = t % 7, q = u < 2.6 ? 0 : u < 3.5 ? ease((u - 2.6) / .9) : u < 6.1 ? 1 : 1 - ease((u - 6.1) / .9), up = Math.sin(Math.PI * q) * 26;
      pose.setAttribute('transform', `translate(${mix(100, 214, q)} ${75 - up})`); cache.setAttribute('transform', `translate(${mix(214, 100, q)} ${75 + up})`); cells.forEach(e => e.setAttribute('fill', q < .5 ? '#f4a829' : 'var(--ink)'));
    };
  };
  let steps = [], seen = new Set();
  const build = () => { steps = arts.map(s => { s.replaceChildren(); const f = scenes[s.dataset.art](s); f(calm.matches ? {cancel: 1, round: 5, swap: 4}[s.dataset.art] : 0); return f; }); };
  build(); repaint.add(build);
  let clock = 0, last = 0;
  const loop = now => { if (!seen.size) { last = 0; return; } if (last && !Reel.still) clock += Math.min(250, now - last); last = now; arts.forEach((s, i) => seen.has(s) && steps[i](clock / 1000)); requestAnimationFrame(loop); };
  if (!calm.matches) { const o = new IntersectionObserver(all => { const idle = !seen.size; all.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)); if (idle && seen.size) requestAnimationFrame(loop); }); arts.forEach(s => o.observe(s)); }
})();

/* Explainer chapters */
(() => {
  const film = $('#explainer'), list = $('#chapters'), start = $('#start');
  film.controls = false; start.hidden = false; let ready;
  /* The film starts at once; the whole file takes its place at the same second */
  const later = () => ready ||= fetched(film.currentSrc || film.src).then(src => new Promise(done => { const at = film.currentTime, on = !film.paused; film.addEventListener('loadedmetadata', () => { film.currentTime = at; if (on) film.play().catch(() => {}); done(); }, {once: true}); film.src = src; }));
  const open = () => { start.hidden = true; film.controls = true; film.play().catch(() => {}); if (whole) later(); }; start.onclick = open; film.onclick = () => { if (!start.hidden) open(); };
  addEventListener('motion', () => { if (Reel.still) film.pause(); });
  const all = [[0, 'One origin moves'], [31.5, 'What the model remembers'], [65.4, 'Why the origin cancels'], [89.1, 'What a write-time cache stores'], [137.8, 'The fix: swap two steps'], [160.3, 'Error against distance'], [178.1, 'Five world models'], [206.9, 'Long paths and MIND'], [249.3, 'Cost and limits'], [275.4, 'Where is the origin?']];
  const buttons = all.map(([t, name]) => {
    const b = make('button', {type: 'button'}, make('time', {textContent: `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`}), make('span', {textContent: name}));
    b.onclick = () => { const go = () => { film.currentTime = t; open(); }; if (whole) { open(); later().then(go); } else if (film.readyState) go(); else { film.addEventListener('loadedmetadata', go, {once: true}); film.load(); } };
    list.append(make('li', {}, b)); return b;
  });
  film.addEventListener('timeupdate', () => { let now = 0; all.forEach(([t], i) => { if (film.currentTime >= t - .05) now = i; }); buttons.forEach((b, i) => b.classList.toggle('now', i === now)); });
})();

/* Fifty clips */
(() => {
  const host = $('#wall'), stage = $('.wall-stage', host), canvas = $('canvas', stage), bar = $('.divider', stage), tip = $('.tip', stage), W = D.wall, side = new Float32Array(50);
  let split = .5, shift = 25, cols = 10, played = calm.matches, last = 0, tour = null, glide = null;
  const lay = () => { cols = stage.clientWidth < 620 ? 5 : 10; canvas.style.aspectRatio = `${cols * 16} / ${50 / cols * 9}`; };
  lay();
  /* The line rests between two columns, so each label stands over its own clips */
  const middle = () => Math.floor(cols / 2) / cols, snap = () => Math.round(split * cols) / cols;
  const paint = (v, now) => {
    const c = fit(canvas, 2200), rows = 50 / cols, tw = canvas.width / cols, th = canvas.height / rows, sw = v.videoWidth / 10, sh = v.videoHeight / 20, dt = Math.min(60, now - last); last = now;
    if (tour) { const u = (now - tour) / 3600; if (u >= 1) { tour = null; set(middle()); } else set(u < .3 ? 1 : u < .72 ? 1 - ease((u - .3) / .42) : ease((u - .72) / .28) * middle()); }
    if (glide) { const u = clamp((now - glide.at) / 180, 0, 1); set(glide.from + (glide.to - glide.from) * ease(u)); if (u >= 1) glide = null; }
    c.fillStyle = '#07090c'; c.fillRect(0, 0, canvas.width, canvas.height);
    let busy = !!tour || !!glide;
    for (let i = 0; i < 50; i++) {
      const x = i % cols, y = Math.floor(i / cols), goal = (x + .5) / cols < split ? 0 : 1;
      if (side[i] !== goal) { side[i] = calm.matches ? goal : clamp(side[i] + Math.sign(goal - side[i]) * dt / 300, 0, 1); busy = true; }
      const f = Math.abs(Math.cos(Math.PI * side[i])), read = side[i] >= .5 ? 1 : 0, band = (shift ? 0 : 2) + read, w = (tw - 2) * f;
      if (w > .5) c.drawImage(v, (i % 10) * sw + .5, (band * 5 + Math.floor(i / 10)) * sh + .5, sw - 1, sh - 1, x * tw + 1 + (tw - 2 - w) / 2, y * th + 1, w, th - 2);
    }
    if (busy) reel.busy(80);
  };
  const reel = new Reel(stage, 'wall.mp4', paint), names = $$('b', bar);
  /* A label steps aside where its side of the wall is too narrow for it */
  const room = () => names.forEach((b, i) => b.classList.toggle('out', (i ? 1 - split : split) * stage.clientWidth < b.offsetWidth + 14));
  const set = x => { split = clamp(x, 0, 1); bar.style.left = clamp(split, .012, .988) * 100 + '%'; bar.setAttribute('aria-valuenow', Math.round(split * 100)); room(); reel.busy(80); };
  dragDivider(bar, stage, () => split, x => { tour = glide = null; played = true; set(x); }, {step: () => 1 / cols, drop: () => { glide = {from: split, to: snap(), at: performance.now()}; reel.busy(80); }});
  set(middle()); side.forEach((_, i) => { side[i] = (i % cols + .5) / cols < split ? 0 : 1; });
  addEventListener('resize', () => { lay(); if (!tour) set(snap()); });
  const pass = (model, arm) => D.mind.table[`${model}/${shift}/${arm}`].passing;
  /* The numbers stand from the start and keep the layout still; the bars grow when they come into view */
  const numbers = () => {
    $$('.bars [data-arm]', host).forEach(row => { $('b', row).textContent = pass('HY', row.dataset.arm).toFixed(1) + '%'; });
    const other = (arm, cls) => make('b', {className: cls, textContent: pass('LOCI', arm).toFixed(1) + '%'});
    $('.also', host).replaceChildren('LOCI on the same clips: ', other('W', 'w'), ' write-time, ', other('R', 'r'), ' read-time, ', other('U', ''), ' uncompressed.');
  };
  const bars = () => {
    $$('.bars [data-arm]', host).forEach(row => $('i', row).style.setProperty('--v', pass('HY', row.dataset.arm) + '%'));
    numbers();
  };
  numbers();
  const show = radio($('.wall-foot .switch', host), 'shift', v => { shift = +v; show(shift); bars(); reel.stale = true; });
  new IntersectionObserver((all, o) => { if (all.some(e => e.isIntersecting)) { bars(); o.disconnect(); } }, {threshold: .4}).observe($('.bars', host));
  /* The line sweeps once at the first visit; a paused page keeps it still */
  new IntersectionObserver((all, o) => { if (!played && !Reel.still && all.some(e => e.isIntersecting)) { played = true; o.disconnect(); const go = () => { if (!Reel.still) { tour = performance.now(); reel.busy(200); } }; reel.video.readyState >= 2 ? go() : reel.video.addEventListener('loadeddata', go, {once: true}); } }, {threshold: .7}).observe(stage);
  addEventListener('motion', () => { if (Reel.still && tour) { tour = null; set(middle()); reel.busy(400); } });
  canvas.onpointermove = e => {
    const b = canvas.getBoundingClientRect(), x = clamp(Math.floor((e.clientX - b.left) / b.width * cols), 0, cols - 1), y = clamp(Math.floor((e.clientY - b.top) / b.height * 50 / cols), 0, 50 / cols - 1), i = y * cols + x;
    tip.hidden = false; tip.innerHTML = `Clip ${W.clips[i]}: tested frames that pass, of ${W.tested}<br>uncompressed ${W['U' + shift][i]} &ensp; <b class="w">write-time ${W['W' + shift][i]}</b> &ensp; <b class="r">read-time ${W['R' + shift][i]}</b>`;
    const half = tip.offsetWidth / 2 + 8; tip.style.left = clamp(e.clientX - b.left, half, b.width - half) + 'px'; tip.style.top = Math.max(e.clientY - b.top, 70) + 'px';
  };
  canvas.onpointerleave = () => { tip.hidden = true; };
})();

/* A bar under each video: a tested frame that fails switches it off, a tested frame that passes switches it on */
const track = (run, arm, first, count, given = first) => {
  const t = make('div', {className: 'track'}), end = first + count, at = f => clamp((f - first) / count, 0, 1) * 100; t.dataset.arm = arm;
  const put = (a, b, kind = '') => { const p = make('i', {className: kind}); p.style.left = at(a) + '%'; p.style.width = Math.max(0, at(b) - at(a)) + '%'; t.append(p); };
  if (given > first) put(first, given, 'given');
  let from = given, on = true;
  run.ids.forEach((id, i) => { const ok = run.ok[i] === '1'; if (id > given && ok !== on) { if (on) put(from, id); from = id; on = ok; } });
  if (on) put(from, end);
  const head = make('u'); t.append(head); t.move = f => { head.style.left = `calc(${at(f)}% - 1px)`; }; return t;
};
const cell = (arm, run, {given = 0, note} = {}) => {
  const canvas = make('canvas'), tag = make('span', {className: 'tag'}), box = make('div', {className: 'cell'}, canvas, tag); let was;
  box.dataset.arm = arm; box.canvas = canvas;
  box.at = f => {
    const is = f < given ? 'given' : run.fail !== null && f >= run.fail ? 'failed' : note && f >= note[0] ? 'noted' : '';
    if (is === was) return; was = is; box.classList.toggle('given', is === 'given'); box.classList.toggle('failed', is === 'failed' || is === 'noted');
    if (is === 'given') tag.replaceChildren('recorded'); else if (is === 'failed') tag.replaceChildren('fails at ', make('em', {textContent: 'frame '}), String(run.fail)); else if (is === 'noted') tag.replaceChildren(note[1]);
  }; return box;
};

/* One street, four origins */
(() => {
  const O = D.origins, grid = $('#origin-grid'), cells = [], lanes = [], dark = () => document.documentElement.dataset.theme === 'dark';
  ['Mid-path', 'At the first camera', '12.5 m behind it', '25 m behind it'].forEach((name, k) => {
    const away = O.path.map(([x, z]) => Math.hypot(x, z + O.shifts[k]));
    const map = draw('svg', {viewBox: '0 0 300 48', class: 'mini', 'aria-hidden': 'true'}), X = z => 13 + (z + 25) * 4.05;
    draw('path', {d: `M${X(0)} 34H${X(36.9)}`, stroke: 'var(--sub)', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-dasharray': '1 5'}, map);
    const arm = draw('path', {stroke: '#f4a829', 'stroke-width': 3.4, 'stroke-linecap': 'round'}, map), cam = draw('g', {}, map); let shape = camera(cam, .84, dark());
    repaint.add(() => { shape.remove(); shape = camera(cam, .84, dark()); });
    pin(map, .95, 'var(--bg)').setAttribute('transform', `translate(${X(O.origin[k][1])} 34)`);
    const lane = make('div', {className: 'lane'}, make('header', {}, make('b', {textContent: name}), make('span', {textContent: `cameras ${Math.round(Math.min(...away))}–${Math.round(Math.max(...away))} m away`})), map);
    for (const side of 'WR') {
      const run = O.runs[side][k], box = cell(side, run), t = track(run, side, O.first, O.frames * O.step), label = make('span', {className: 'label', textContent: NAMES[side]});
      label.dataset.arm = side; box.sx = k; box.sy = side === 'W' ? 0 : 1; box.track = t; cells.push(box); lane.append(make('div', {}, label, box, t));
    }
    lanes.push({arm, cam, X, k}); grid.append(lane);
  });
  const bar = $('#origin-bar'), button = make('button', {type: 'button'}), range = make('input', {type: 'range', min: 0, max: O.frames - 1, value: 0}), out = make('output');
  range.setAttribute('aria-label', 'Frame of the four-origin comparison'); const scrub = make('div', {className: 'scrub'}, range);
  O.runs.W.forEach(r => { const s = make('s', {}, make('small', {textContent: r.fail})); s.style.setProperty('--at', (r.fail - O.first) / (O.frames * O.step)); scrub.append(s); });
  bar.append(button, scrub, out);
  const along = O.path.map(p => p[1]);
  const paint = v => {
    const n = clamp(Math.floor(v.currentTime * O.fps + .01), 0, O.frames - 1), frame = O.first + n * O.step, w = v.videoWidth / 4, h = v.videoHeight / 2;
    cells.forEach(b => { view(fit(b.canvas, 960), v, b.sx * w, b.sy * h, w, h); b.at(frame); b.track.move(frame); });
    const i = clamp(frame / 4, 0, along.length - 1), lo = Math.floor(i), z = mix(along[lo], along[Math.min(lo + 1, along.length - 1)], i - lo);
    lanes.forEach(({arm, cam, X, k}) => { const o = X(O.origin[k][1]); arm.setAttribute('d', `M${o} 34H${X(z).toFixed(1)}`); cam.setAttribute('transform', `translate(${X(z).toFixed(1)} 34)`); });
    range.value = n; out.textContent = 'frame ' + frame;
  };
  const reel = new Reel(grid, 'origins.mp4', paint), show = () => { button.replaceChildren(icon(reel.active ? 'player-pause' : 'player-play')); button.setAttribute('aria-label', reel.active ? 'Pause' : 'Play'); };
  button.onclick = () => { reel.play(!reel.active); show(); }; addEventListener('motion', show);
  range.oninput = () => { reel.play(false); show(); reel.load(); reel.video.currentTime = (+range.value + .5) / O.fps; };
  show(); out.textContent = 'frame ' + O.first;
})();

/* Rows of three synchronized views */
const strip = (name, more = {}) => {
  const S = D.strips[name], row = make('div', {className: 'live-row'});
  const cells = [...'UWR'].map((arm, i) => { const b = cell(arm, S.runs[arm], {given: more.given, note: arm === 'W' ? more.note : null}); b.track = track(S.runs[arm], arm, S.first, S.frames, more.given); b.i = i; return b; });
  const head = make('header', {}, make('b', {textContent: more.title || S.model}), make('span', {textContent: more.text || S.cache}));
  if (S.shift) { const p = draw('svg', {class: 'pin', 'aria-hidden': 'true'}); draw('use', {href: '#pin'}, p); head.append(make('span', {className: 'shift'}, p, `origin moved ${more.shift || S.shift}`)); }
  if (more.remark) head.append(make('span', {className: 'remark', textContent: more.remark}));
  const later = b => { const f = S.runs[b.dataset.arm].fail; return f !== null && f >= S.first + S.frames ? [make('p', {className: 'later'}, make('em', {textContent: `fails at frame ${f}, after this clip`}), make('small', {textContent: `fails later, at ${f}`}))] : []; };
  row.append(head, ...cells.map(b => make('div', {}, b, b.track, ...later(b)))); row.head = head;
  const reel = new Reel(row, name + '.mp4', v => {
    const f = S.first + clamp(Math.floor(v.currentTime * S.fps + .01), 0, S.frames - 1), w = v.videoWidth / 3;
    cells.forEach(b => { view(fit(b.canvas, 960), v, b.i * w, 0, w, v.videoHeight); b.at(f); b.track.move(f); }); more.frame?.(f - S.first);
  });
  /* A late collapse starts within three seconds of the first look */
  const wait = (more.note?.[0] ?? S.runs.W.fail) - S.first - 2.5 * S.fps;
  if (wait > S.fps) reel.video.addEventListener('loadedmetadata', () => { if (!Reel.still) reel.video.currentTime = wait / S.fps; }, {once: true});
  return row;
};
const heads = () => { const h = make('div', {className: 'live-head'}, make('span')); for (const a of 'UWR') { const s = make('span', {textContent: NAMES[a]}); if (a !== 'U') s.dataset.arm = a; h.append(s); } return h; };
(() => {
  const box = $('#table-live'), tabs = $$('#models .tabs button'), sets = {
    models: [['row-echowm'], ['row-hy', {text: '2-bit camera cache, a real KITTI street'}], ['row-loci', {text: '2-bit main and camera caches'}], ['row-minwm', {shift: '25 model units'}], ['row-sana', {note: [46, 'another street'], remark: 'Write-time jumps to another street at frame 46; our check flags it at 160. Later, plants fill the view and every run fails.'}]],
    codecs: [['row-int4', {title: '4-bit codes', text: 'both caches of LOCI'}], ['row-fp8', {title: 'FP8', text: 'both caches of LOCI, scale 1 as in serving frameworks'}], ['row-top32', {title: 'Pruning', text: 'LOCI keeps 32 of 128 camera channels'}], ['row-quantwm', {title: 'QuantWM', text: 'both caches of HY-WorldPlay'}], ['row-qvg', {title: 'Quant VideoGen', text: 'both caches of HY-WorldPlay', remark: 'The picture breaks at frame 16; our check already flags it at 8.'}]]}, built = {};
  const show = key => {
    for (const k in built) if (k !== key) built[k].forEach(r => { r.reels.forEach(x => x.show(false)); r.remove(); });
    built[key] ||= sets[key].map(([name, more]) => strip(name, more)); box.replaceChildren(heads(), ...built[key]);
    tabs.forEach(t => { const on = t.dataset.set === key; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; if (on) box.setAttribute('aria-labelledby', t.id); });
  };
  tabs.forEach((t, i) => { t.onclick = () => show(t.dataset.set); t.onkeydown = e => { if (['ArrowLeft', 'ArrowRight'].includes(e.key)) { const n = tabs[1 - i]; n.focus(); n.click(); } }; });
  show('models');

  const live = $('#path-live'); live.append(heads());
  for (const [name, title, text, more] of [['path-corridor', 'A game corridor', 'LOCI on Unvanquished', {given: 80}], ['path-snow', 'A snow village', 'LOCI on MIND 45', {remark: 'The camera starts 29 m out and drives back. Write-time recovers on the way.'}], ['path-park', 'A park road', 'HY-WorldPlay on CARLA 051', {remark: 'The uncompressed camera ends in a tree crown.'}]]) {
    const S = D.strips[name], num = make('b'), fill = make('i');
    const go = n => { const d = S.distance[n]; num.textContent = d.toFixed(d < 9.95 ? 1 : 0) + ' m'; fill.style.width = d / 45 * 100 + '%'; };
    const row = strip(name, {title, text, frame: go, ...more});
    row.head.append(make('div', {className: 'odo'}, num, make('small', {textContent: 'from the origin'})), make('div', {className: 'odo-bar'}, fill)); go(0); live.append(row);
  }
})();

/* Drawings in CSS pixels: they are rebuilt when their width or the theme changes */
const flex = (host, build) => {
  let width = 0;
  const run = () => { const w = Math.round(host.clientWidth); if (w) { width = w; host.replaceChildren(); build(w); } };
  new ResizeObserver(() => { if (Math.abs(host.clientWidth - width) > 1) run(); }).observe(host);
  repaint.add(run); run();
};
const isDark = () => document.documentElement.dataset.theme === 'dark';

/* What the cache stores */
(() => {
  const box = $('#lattice'), STOPS = [0, 4, 8, 12], ERR = {W: [.426, 1.253, 3.523, 7.533], R: [.418, .423, .422, .422]};
  const F = [[46, -52], [61, -19], [70, -66], [84, -38], [92, 2], [103, -58], [112, -14], [126, -41], [131, 8], [54, 9]], low = [46, -66], high = [131, 9];
  let d = 0, aim = 0, held = false, touched = false, drive = 'next', ruler = null; const panels = {};
  const rulerBox = $('#ruler');
  rulerBox.setAttribute('role', 'slider'); rulerBox.tabIndex = 0; rulerBox.setAttribute('aria-label', 'Distance of the camera from the origin in metres'); rulerBox.setAttribute('aria-valuemin', 0); rulerBox.setAttribute('aria-valuemax', 12);
  flex(rulerBox, w => {
    const size = w < 520 ? 1.15 : 1.5, x0 = 18 * size, x1 = w - 40 * size - 6, X = v => x0 + (x1 - x0) * v / 12, y = 54;
    const s = draw('svg', {viewBox: `0 0 ${w} 98`, 'aria-hidden': 'true'}, rulerBox);
    draw('path', {d: `M${X(0)} ${y}H${X(12)}`, stroke: 'var(--off)', 'stroke-width': 3, 'stroke-linecap': 'round'}, s);
    STOPS.forEach(v => { draw('path', {d: `M${X(v)} ${y - 7}V${y + 7}`, stroke: 'var(--sub)', 'stroke-width': 1.6}, s); draw('text', {x: X(v), y: 94, 'text-anchor': 'middle'}, s, v + ' m'); });
    const line = draw('path', {stroke: '#f4a829', 'stroke-width': 6, 'stroke-linecap': 'round'}, s), cam = camera(s, size, isDark()), hint = draw('text', {y: 24, 'text-anchor': 'middle', class: 'hint'}, s, 'drag the camera');
    pin(s, size, 'var(--bg)').setAttribute('transform', `translate(${X(0)} ${y})`);
    ruler = {at: px => (px - x0) / (x1 - x0) * 12, paint: () => {
      line.setAttribute('d', `M${X(0)} ${y}H${X(d).toFixed(1)}`); cam.setAttribute('transform', `translate(${X(d).toFixed(1)} ${y})`);
      hint.setAttribute('x', clamp(X(d) + 18 * size, 60, w - 56)); hint.setAttribute('opacity', touched || d < 4 ? 0 : 1); rulerBox.setAttribute('aria-valuenow', d.toFixed(0));
    }}; paint();
  });
  for (const arm of 'WR') {
    const fig = $(arm === 'W' ? '.twin .write' : '.twin .read', box), host = $('.drawing', fig), c = arm === 'W' ? 'var(--write)' : 'var(--read)', stack = $('.stack', fig);
    const pics = STOPS.map(v => { const i = make('img', {src: `assets/media/cache-${arm === 'W' ? 'write' : 'read'}-${v}.jpg`, alt: `Picture decoded from the ${NAMES[arm].toLowerCase()} cache ${v} m from the origin`, loading: 'lazy'}); stack.append(i); return i; });
    const p = panels[arm] = {pics, num: $(`[data-err="${arm}"]`, fig), paint: () => {}};
    flex(host, w => {
      const k = clamp(w / 540, .56, 1.12), sq = 11 * clamp(k, .68, 1), O = 16 * k, tipMax = w - high[0] * k - 34, rise = .2 * (tipMax - O), base = rise + 66 * k + 10, h = Math.round(base + high[1] * k + 28);
      const s = draw('svg', {viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true'}, host);
      const area = draw('rect', {fill: arm === 'W' ? 'var(--write-tint)' : 'var(--read-tint)'}, s), lines = Array.from({length: 8}, () => draw('path', {stroke: c, 'stroke-width': 1.5, opacity: .85}, s));
      const codes = Array.from({length: 8}, () => draw('text', {'text-anchor': 'middle', class: 'bits', style: `fill:${c}`}, s));
      const reach = draw('path', {stroke: '#f4a829', 'stroke-width': arm === 'W' ? 6 : 3, 'stroke-linecap': 'round'}, s), cam = camera(s, 1.2 * k, isDark()); pin(s, 1.35 * k).setAttribute('transform', `translate(${O} ${base})`);
      const links = F.map(() => draw('path', {stroke: c, 'stroke-width': 2}, s)), kept = F.map(() => draw('rect', {width: sq, height: sq, rx: 2, fill: arm === 'W' ? '#f4a829' : 'var(--ink)'}, s)), dots = F.map(() => draw('circle', {r: sq * .42, fill: 'var(--raise)', stroke: 'var(--ink)', 'stroke-width': k < .8 ? 1.5 : 2}, s));
      p.paint = () => {
        const far = d / 12 * (tipMax - O), tx = O + far, ty = base - far * .2, u = arm === 'W' ? clamp(d / 1.6, 0, 1) : 0;
        const a = [mix(tx + low[0] * k, O, u), ty + low[1] * k], b = [tx + high[0] * k, mix(ty + high[1] * k, base, u)], gx = (b[0] - a[0]) / 3, gy = (b[1] - a[1]) / 3;
        area.setAttribute('x', a[0]); area.setAttribute('y', a[1]); area.setAttribute('width', b[0] - a[0]); area.setAttribute('height', b[1] - a[1]);
        for (let i = 0; i < 4; i++) {
          const code = i.toString(2).padStart(2, '0'), X = codes[i], Y = codes[4 + i];
          lines[i].setAttribute('d', `M${a[0] + i * gx} ${a[1]}V${b[1]}`); lines[4 + i].setAttribute('d', `M${a[0]} ${a[1] + i * gy}H${b[0]}`);
          X.textContent = code; X.setAttribute('x', a[0] + i * gx); X.setAttribute('y', b[1] + 20); X.setAttribute('opacity', gx < 21 && i % 3 ? 0 : 1);
          Y.textContent = code; Y.setAttribute('x', b[0] + 18); Y.setAttribute('y', b[1] - i * gy + 5); Y.setAttribute('opacity', gy < 15 && i % 3 ? 0 : 1);
        }
        reach.setAttribute('d', `M${O} ${base}L${tx} ${ty}`); cam.setAttribute('transform', `translate(${tx} ${ty}) rotate(-11)`);
        F.forEach((f, i) => { const x = tx + f[0] * k, y = ty + f[1] * k, X = a[0] + Math.round((x - a[0]) / gx) * gx, Y = a[1] + Math.round((y - a[1]) / gy) * gy; dots[i].setAttribute('cx', x); dots[i].setAttribute('cy', y); links[i].setAttribute('d', `M${x} ${y}L${X} ${Y}`); kept[i].setAttribute('x', X - sq / 2); kept[i].setAttribute('y', Y - sq / 2); });
      }; p.paint();
    });
  }
  function paint() {
    const near = STOPS.reduce((a, b, i) => Math.abs(b - d) < Math.abs(STOPS[a] - d) ? i : a, 0); ruler?.paint();
    for (const arm of 'WR') { const p = panels[arm]; if (!p) continue; p.paint(); p.pics.forEach((e, i) => e.classList.toggle('on', i === near)); p.num.textContent = ERR[arm][near].toFixed(2); }
  }
  let live = false; const run = () => { d += (aim - d) * (calm.matches ? 1 : .14); if (Math.abs(aim - d) < .01) d = aim; paint(); if (d !== aim) requestAnimationFrame(run); else { live = false; if (drive === 'on') drive = 'over'; } };
  const go = v => { aim = clamp(v, 0, 12); if (!live) { live = true; requestAnimationFrame(run); } };
  const at = e => ruler.at(e.clientX - rulerBox.getBoundingClientRect().left);
  rulerBox.addEventListener('pointerdown', e => { held = touched = true; rulerBox.setPointerCapture(e.pointerId); go(at(e)); e.preventDefault(); });
  rulerBox.addEventListener('pointermove', e => { if (held) go(at(e)); });
  for (const n of ['pointerup', 'pointercancel']) rulerBox.addEventListener(n, () => { held = false; go(STOPS.reduce((a, b) => Math.abs(b - aim) < Math.abs(a - aim) ? b : a)); });
  rulerBox.addEventListener('keydown', e => { const k = {ArrowRight: 4, ArrowUp: 4, ArrowLeft: -4, ArrowDown: -4}[e.key]; if (k) { touched = true; go(aim + k); e.preventDefault(); } });
  /* The camera drives off once, at the first visit. A paused page shows it at the end of the drive */
  const place = () => { if (touched || drive === 'over') return; if (Reel.still) { d = aim = 12; if (drive === 'on') drive = 'over'; } else if (drive === 'next') d = aim = 0; paint(); };
  paint(); place(); addEventListener('motion', place);
  new IntersectionObserver((all, o) => { if (!all.some(e => e.isIntersecting)) return; o.disconnect(); drive = Reel.still ? 'over' : 'on'; setTimeout(() => { if (drive === 'on' && !touched) go(12); }, 700); }, {threshold: .4}).observe($('.twin', box));
})();

/* Charts */
const sym = (v, knee) => v <= knee ? v / knee * .62 : .62 + Math.log10(v / knee);
const chart = (host, w, {h, pad: [t, r, b, l], x, y, series, dots = [], read, area, name}) => {
  const s = draw('svg', {viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': name}, host), sx = v => l + (w - l - r) * (x.map(v) - x.map(x.range[0])) / (x.map(x.range[1]) - x.map(x.range[0])), sy = v => h - b - (h - t - b) * (y.map(v) - y.map(y.range[0])) / (y.map(y.range[1]) - y.map(y.range[0]));
  y.ticks.forEach(([v, n]) => { draw('path', {d: `M${l} ${sy(v)}H${w - r}`, stroke: v === y.zero ? 'var(--sub)' : 'var(--line)', 'stroke-width': 1}, s); draw('text', {x: l - 10, y: sy(v) + 5, 'text-anchor': 'end'}, s, n); });
  x.ticks.forEach(([v, n]) => draw('text', {x: sx(v), y: h - b + 22, 'text-anchor': 'middle'}, s, n)); draw('text', {x: (l + w - r) / 2, y: h - 4, 'text-anchor': 'middle'}, s, x.label);
  area?.(s, sx, {w, h, l, r});
  if (y.label) draw('text', {x: 0, y: 12}, s, y.label);
  dots.forEach(({pts, color, open}) => pts.forEach(([a, c]) => draw('circle', open ? {cx: sx(a), cy: sy(c), r: 3.1, fill: 'none', stroke: color, 'stroke-width': 1.5, opacity: .6} : {cx: sx(a), cy: sy(c), r: 3.6, fill: color, opacity: .55}, s)));
  series.forEach(q => { draw('path', {d: q.pts.map(([a, c], i) => (i ? 'L' : 'M') + sx(a).toFixed(1) + ' ' + sy(c).toFixed(1)).join(''), fill: 'none', stroke: q.color, 'stroke-width': q.wide || 2.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: q.alpha || 1}, s); if (q.marks) q.pts.forEach(([a, c]) => draw('circle', {cx: sx(a), cy: sy(c), r: 5, fill: q.color, stroke: 'var(--bg)', 'stroke-width': 2}, s)); });
  series.forEach(q => { if (!q.name) return; const [a, c, anchor = 'start'] = q.at(sx, sy, w - r); draw('text', {class: 'name', x: a, y: c, 'text-anchor': anchor, style: `fill:${q.color}`}, s, q.name); });
  const guide = draw('path', {stroke: 'var(--sub)', 'stroke-width': 1, opacity: 0}, s), tip = make('div', {className: 'tip', hidden: true}); host.append(tip);
  s.onpointermove = e => { const px = e.clientX - s.getBoundingClientRect().left, got = read(px, sx, sy); guide.setAttribute('d', `M${got.x} ${t}V${h - b}`); guide.setAttribute('opacity', 1); tip.hidden = false; tip.innerHTML = got.html; const half = tip.offsetWidth / 2 + 4; tip.style.left = clamp(got.x, half, w - half) + 'px'; tip.style.top = got.y + 'px'; };
  s.onpointerleave = () => { guide.setAttribute('opacity', 0); tip.hidden = true; };
};
const near = (list, f, x) => list.reduce((a, b, i) => Math.abs(f(b) - x) < Math.abs(f(list[a]) - x) ? i : a, 0);
(() => {
  const E = D.error, W = 'var(--write)', R = 'var(--read)', log = v => Math.log10(v), sig = v => v >= 100 ? Math.round(v).toLocaleString('en') : v >= 1 ? v.toFixed(1) : v.toPrecision(2);
  const drive = E.drive, top = Math.max(...drive.distance), peak = drive.distance.indexOf(top);
  flex($('#chart-drive .plot'), w => chart($('#chart-drive .plot'), w, {name: 'Attention error along a drive: the write-time error follows the distance to the origin, the read-time error stays flat', h: 360, pad: [112, 12, 46, 44], x: {range: [84, 1184], map: v => v, ticks: [[84, '84'], [400, '400'], [800, '800'], [1184, '1184']], label: 'Frame'}, y: {range: [.1, 30], map: log, ticks: [[.1, '0.1'], [1, '1'], [10, '10']]},
    series: [{pts: drive.frame.map((f, i) => [f, drive.W[i]]), color: W, name: 'Write-time', at: (sx, sy) => [sx(w < 480 ? 262 : 300), sy(13.5), 'middle']}, {pts: drive.frame.map((f, i) => [f, drive.R[i]]), color: R, name: 'Read-time', at: (sx, sy) => [sx(634), sy(.17), 'middle']}],
    area: (s, sx, {r, l}) => { const y = v => 90 - v / top * 66; draw('path', {d: `M${l} 90` + drive.frame.map((f, i) => `L${sx(f).toFixed(1)} ${y(drive.distance[i]).toFixed(1)}`).join('') + `L${w - r} 90Z`, fill: 'rgba(244,168,41,.2)'}, s); draw('path', {d: drive.frame.map((f, i) => (i ? 'L' : 'M') + sx(f).toFixed(1) + ' ' + y(drive.distance[i]).toFixed(1)).join(''), fill: 'none', stroke: '#f4a829', 'stroke-width': 2.4}, s); draw('text', {x: sx(drive.frame[peak]), y: 80, 'text-anchor': 'middle'}, s, 'distance to the origin'); draw('text', {x: l - 10, y: 29, 'text-anchor': 'end'}, s, Math.round(top) + ' m'); draw('text', {x: l - 10, y: 95, 'text-anchor': 'end'}, s, '0'); },
    read: (px, sx) => { const i = near(drive.frame, sx, px); return {x: sx(drive.frame[i]), y: 108, html: `frame ${drive.frame[i]}, ${Math.round(drive.distance[i])} m away<br><b class="w">write-time ${sig(drive.W[i])}</b> &ensp; <b class="r">read-time ${sig(drive.R[i])}</b>`}; }}));
  const S = E.shift, last = q => q.filter(p => p[1] > 0 && p[0] <= 2000), tail = (key, dy = 0) => (sx, sy, right) => [right + 12, sy(last(S[key]).at(-1)[1]) + 5 + dy];
  flex($('#chart-shift .plot'), w => chart($('#chart-shift .plot'), w, {name: 'Attention error against the distance of the origin: write-time grows at 2, 4 and 8 bits, read-time stays constant', h: 360, pad: [14, 82, 46, 66], x: {range: [0, 2000], map: v => sym(v, 10), ticks: [[0, '0'], [10, '10'], [100, '100'], [1000, '1,000']], label: 'Distance to the origin (m, log beyond 10)'}, y: {range: [3e-4, 1e6], map: log, ticks: [[.001, '0.001'], [.1, '0.1'], [10, '10'], [1000, '1,000'], [1e5, '100,000']]},
    series: [{pts: last(S.W2), color: W, name: '2 bits', at: tail('W2')}, {pts: last(S.W4), color: W, alpha: .72, name: '4 bits', at: tail('W4', 4)}, {pts: last(S.W8), color: W, alpha: .48, name: '8 bits', at: tail('W8')}, {pts: last(S.R2), color: R, name: 'read-time', at: tail('R2')}, {pts: last(S.U), color: 'var(--plain)', wide: 1.8, name: w < 480 ? 'BF16' : 'BF16, uncompressed', at: (sx, sy, right) => [right - 4, sy(w < 480 ? .008 : .0042), 'end']}],
    read: (px, sx) => { const i = near(last(S.W2), p => sx(p[0]), px), b2 = last(S.W2)[i], a = b2[0], r2 = S.R2.find(p => p[0] === a); return {x: sx(a), y: 34, html: `${a.toLocaleString('en')} m from the origin, 2 bits<br><b class="w">write-time ${sig(b2[1])}</b>${r2 ? ` &ensp; <b class="r">read-time ${sig(r2[1])}</b>` : ''}`}; }}));
  const M = D.mind, tabs = $('#chart-mind .tabs'), host = $('#chart-mind .plot'), models = {HY: 'HY-WorldPlay', LOCI: 'LOCI', SANA: 'SANA-WM'}; let key = 'HY';
  const plot = w => { const P = M.points[key], Q = M.middle[key], narrow = w < 480;
    chart(host, w, {name: `LPIPS added by the cache on MIND against the mean distance of the cached cameras, ${models[key]}`, h: narrow ? 350 : 416, pad: [34, 14, 48, 42], x: {range: [0, 100], map: v => sym(v, 10), ticks: [[0, '0'], [5, '5'], [10, '10'], [25, '25'], [50, '50'], [100, '100']], label: narrow ? 'Mean camera distance (m, log beyond 10)' : 'Mean distance of the cached cameras from the origin (m, log beyond 10)'}, y: {label: 'added LPIPS', range: [-.12, .5], map: v => v, zero: 0, ticks: [[0, '0'], [.1, '0.1'], [.2, '0.2'], [.3, '0.3'], [.4, '0.4'], [.5, '0.5']]},
      dots: [0, 50].flatMap(at => [{pts: P.W.slice(at, at + 50), color: W, open: at > 0}, {pts: P.R.slice(at, at + 50), color: R, open: at > 0}]), series: [{pts: Q.W, color: W, marks: true, wide: 3}, {pts: Q.R, color: R, marks: true, wide: 3}],
      read: (px, sx, sy) => { const i = near(Q.W, p => sx(p[0]), px), at = Q.W[i]; return {x: sx(at[0]), y: sy(Math.max(at[1], 0)), html: `cameras about ${Math.round(at[0])} m away, mean loss<br><b class="w">write-time ${at[1].toFixed(2)}</b> &ensp; <b class="r">read-time ${Q.R[near(Q.R, p => p[0], at[0])][1].toFixed(2)}</b>`}; }}); };
  const show = m => { key = m; $$('button', tabs).forEach(b => { const on = b.dataset.m === m; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }); host.replaceChildren(); plot(Math.round(host.clientWidth)); };
  const all = Object.keys(models).map(m => { const b = make('button', {type: 'button', textContent: models[m]}); b.dataset.m = m; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', m === key); b.onclick = () => show(m); tabs.append(b); return b; });
  all.forEach((b, i) => { b.onkeydown = e => { const step = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (step) { const n = all[(i + step + all.length) % all.length]; n.focus(); n.click(); } }; });
  flex(host, plot); show(key);

  const T = M.table, rows = make('table'), head = make('tr'); ['', 'LPIPS', '≤10 m', '10–25', '>25', 'Passing', 'LPIPS +25', 'Passing +25'].forEach(n => head.append(make('th', {textContent: n}))); rows.append(head);
  for (const m in models) for (const a of 'UWR') { const p = T[`${m}/0/${a}`], q = T[`${m}/25/${a}`], row = make('tr', {className: a === 'U' ? 'first' : ''}), name = make('td', {textContent: a === 'U' ? models[m] : NAMES[a]}); if (a !== 'U') name.className = a.toLowerCase(); else name.style.fontWeight = 560; row.append(name); [p.lpips.toFixed(3), p.near.toFixed(3), p.mid.toFixed(3), p.far.toFixed(3), p.passing.toFixed(1), q.lpips.toFixed(3), q.passing.toFixed(1)].forEach(v => row.append(make('td', {textContent: v}))); rows.append(row); }
  $('#mind-table').append(make('div', {className: 'scroll'}, rows), make('p', {className: 'note', textContent: 'The first row of each model is its uncompressed run; the others keep a 2-bit camera cache. LPIPS: lower is better. ≤10 m, 10–25, >25: clips by the distance of their farthest cached camera (16, 23, 11 clips for HY-WorldPlay, 12, 23, 15 for LOCI, 19, 29, 2 for SANA-WM). Passing: share of tested frames in percent. +25: origin moved by 25 m.'}));
})();

/* The pipeline with two blocks that change places */
(() => {
  const box = $('#pipe'), s = $('svg', box), note = $('.pipe-note', box), A = 262, B = 512, MIDY = 104, text = {write: 'The cache holds world coordinates. Their rounding error grows with the distance.', read: 'The cache holds camera coordinates. The pose stays exact.'};
  draw('path', {d: `M92 ${MIDY}H716`, stroke: 'var(--sub)', 'stroke-width': 2}, s); draw('path', {d: `m706 ${MIDY - 7} 10 7-10 7`, fill: 'none', stroke: 'var(--sub)', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}, s);
  for (const [x, y] of [[36, -22], [60, -22], [36, 2], [60, 2]]) draw('rect', {x, y: MIDY + y, width: 20, height: 20, rx: 3, fill: 'var(--ink)'}, s);
  draw('text', {x: 58, y: 196, 'text-anchor': 'middle'}, s, 'K, V'); draw('text', {x: 808, y: 196, 'text-anchor': 'middle'}, s, 'attention');
  const pics = ['write', 'read'].map(n => draw('image', {href: `assets/media/attention-${n}.jpg`, x: 724, y: MIDY - 56, width: 168, height: 112, preserveAspectRatio: 'xMidYMid slice', style: 'transition:opacity .35s'}, s)); const frame = draw('rect', {x: 724, y: MIDY - 56, width: 168, height: 112, rx: 4, fill: 'none', 'stroke-width': 3}, s);
  const beads = Array.from({length: 7}, () => draw('rect', {width: 11, height: 11, rx: 2, y: MIDY - 5.5}, s));
  const cache = draw('g', {}, s), pose = draw('g', {}, s), cells = [];
  for (const o of [14, 7, 0]) draw('rect', {x: -62 + o * .7, y: -50 - o, width: 124, height: 100, rx: 10, fill: 'var(--panel)', stroke: 'var(--ink)', 'stroke-width': 2.2}, cache);
  for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) cells.push(draw('rect', {x: -44 + i * 23, y: -21 + j * 23, width: 18, height: 18, rx: 3}, cache)); const words = [draw('text', {y: 92, 'text-anchor': 'middle'}, cache, '2-bit cache')];
  draw('rect', {x: -62, y: -50, width: 124, height: 100, rx: 10, fill: 'var(--panel)', stroke: '#f4a829', 'stroke-width': 3}, pose); draw('path', {d: 'M-36 16 -4 8', stroke: '#f4a829', 'stroke-width': 4.5, 'stroke-linecap': 'round'}, pose); pin(pose, 1.15).setAttribute('transform', 'translate(-36 16)'); const holder = draw('g', {transform: 'translate(-4 8) rotate(-8)'}, pose); words.push(draw('text', {y: 92, 'text-anchor': 'middle'}, pose, 'camera pose'));
  const cams = () => { holder.replaceChildren(); camera(holder, 1.25, document.documentElement.dataset.theme === 'dark'); }; cams(); repaint.add(cams);
  let q = 0, goal = 0, t0 = 0, from = 0, auto = !calm.matches, seen = false, next = 0, run = 0, clock = 0, last = 0;
  const show = radio($('.switch', box), 'order', v => { auto = false; set(v === 'read' ? 1 : 0); });
  const set = v => { from = q; goal = v; t0 = clock; show(v ? 'read' : 'write'); note.textContent = text[v ? 'read' : 'write']; pics[0].style.opacity = v ? 0 : 1; pics[1].style.opacity = v ? 1 : 0; frame.setAttribute('stroke', v ? 'var(--read)' : 'var(--write)'); };
  const paint = () => {
    q = calm.matches ? goal : mix(from, goal, ease(clamp((clock - t0) / 800, 0, 1))); const up = Math.sin(Math.PI * q) * 62, px = mix(A, B, q), cx = mix(B, A, q);
    pose.setAttribute('transform', `translate(${px} ${MIDY - up})`); cache.setAttribute('transform', `translate(${cx} ${MIDY + up * .35})`); cells.forEach(e => e.setAttribute('fill', q < .5 ? '#f4a829' : 'var(--ink)')); words.forEach(e => e.setAttribute('opacity', clamp(Math.abs(q - .5) * 5 - 1.5, 0, 1).toFixed(2)));
    beads.forEach((e, i) => { const x = 96 + ((run / 1000 * 92 + i * 89) % 610); e.setAttribute('x', x); e.setAttribute('fill', x > px ? '#f4a829' : 'var(--ink)'); });
  };
  const loop = now => {
    if (!seen) { last = 0; return; }
    const dt = last ? Math.min(250, now - last) : 0; last = now;
    if (!Reel.still) run += dt; if (!Reel.still || !auto) clock += dt;
    if (auto && !Reel.still) { if (!next) next = clock + 3600; if (clock > next) { set(goal ? 0 : 1); next = clock + 4600; } }
    paint(); requestAnimationFrame(loop);
  };
  set(0); paint(); if (!calm.matches) new IntersectionObserver(all => { const on = all.some(e => e.isIntersecting); if (on && !seen) { seen = true; requestAnimationFrame(loop); } seen = on; }).observe(box); else repaint.add(paint), box.addEventListener('click', paint);
})();

/* A link to a folded answer opens it */
const unfold = () => { const e = location.hash.length > 1 && document.getElementById(location.hash.slice(1)); if (e && e.tagName === 'DETAILS') e.open = true; };
$$('a.jump').forEach(a => a.addEventListener('click', () => { document.getElementById(a.hash.slice(1)).open = true; })); addEventListener('hashchange', unfold); unfold();

/* Citation */
$('#copy').onclick = async () => {
  const text = $('#bibtex').textContent, label = $('#copy span'); let done = false;
  try { await navigator.clipboard.writeText(text); done = true; } catch { const r = document.createRange(); r.selectNodeContents($('#bibtex')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); try { done = document.execCommand('copy'); } catch {} }
  label.textContent = done ? 'Copied' : 'Press Ctrl+C'; setTimeout(() => { label.textContent = 'Copy'; }, 1800);
};
