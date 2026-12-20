// Shift the sheet's foil with the mouse, like tilting a holo card. CSS ignores it under reduced motion.
for (const paper of document.querySelectorAll('.paper')) {
  let frame = 0;

  paper.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const box = paper.getBoundingClientRect();
      paper.style.setProperty('--foil-x', ((event.clientX - box.left) / box.width - 0.5).toFixed(3));
      paper.style.setProperty('--foil-y', ((event.clientY - box.top) / box.height - 0.5).toFixed(3));
    });
  });

  paper.addEventListener('pointerleave', () => {
    cancelAnimationFrame(frame);
    paper.style.removeProperty('--foil-x');
    paper.style.removeProperty('--foil-y');
  });
}

// Let the sheet paint before laying out the decorative type.
requestAnimationFrame(() => setTimeout(imprint, 0));

function imprint() {
  const spectrum = document.querySelector('.spectrum');
  const floor = document.querySelector('.floor');
  const page = document.querySelector('.page');
  if (!spectrum || !floor || !page) return;

  const light = document.createElement('canvas').getContext('2d');
  const silver = document.createElement('canvas').getContext('2d');
  const type = document.createElement('canvas').getContext('2d');
  if (!light || !silver || !type) {
    console.warn('Canvas unavailable; leaving the prism unprinted.');
    return;
  }

  light.canvas.className = 'print print-light';
  silver.canvas.className = 'print print-silver';
  const layers = [light, silver];
  for (const ctx of layers) ctx.canvas.setAttribute('aria-hidden', 'true');
  floor.after(light.canvas, silver.canvas);
  // An older cached stylesheet must not put the canvases in the document flow.
  if (getComputedStyle(light.canvas).position !== 'fixed') {
    for (const ctx of layers) ctx.canvas.remove();
    console.warn('Imprint styles unavailable; leaving the prism unprinted.');
    return;
  }

  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const keywords = [
    'rendering', 'lighting tools', 'openusd', 'scene composition', 'houdini', 'artist tools',
    'lookdev', 'materials', 'shading', 'textures', 'geometry', 'meshes', 'normals', 'uv',
    'light transport', 'ray tracing', 'sampling', 'pixels', 'frames', 'animation', 'film',
    'tech art', 'visualization', 'asset resolution', 'production pipelines', 'scene graphs',
    'scene editing', 'lighting', 'pipeline engineering', 'visual effects',
    'game engines', 'godot', 'physics', 'gameplay', 'simulation', 'particles', 'vfx',
    'compute shaders', 'gpu', 'hlsl', 'directx 12', 'webgpu', 'glsl', 'opengl', 'mandelbrot',
    'fractals', 'shaders', 'path tracing', 'render passes', 'light', 'color', 'code',
    'graphics', 'real time', 'performance', 'engine integration', 'middleware', 'xbox',
    'playfab', 'platform tools', 'devrel', 'developer experience', 'studios', 'games',
    'gdk', 'gpu programming', 'developer relations', 'game development',
    'sdk', 'samples', 'open source', 'prototyping', 'debugging', 'creator tools', 'broadcasting',
    'c++', 'python', 'c#', 'typescript', 'cmake', 'linux', 'git', 'distributed systems',
  ];

  // Cache each character at four times its resting size for the magnified strokes.
  const alphabet = [...new Set(keywords.join('') + '/')];
  const cell = 40;
  type.canvas.width = alphabet.length * cell;
  type.canvas.height = cell;
  type.font = '600 28px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  type.textAlign = 'center';
  type.fillStyle = 'white';
  alphabet.forEach((char, i) => type.fillText(char, (i + 0.5) * cell, 28));
  const advance = type.measureText('M').width / 4 + 0.2;
  const glyphs = [];
  let width, height, unit, scale, radius;

  function lettering(row, budget) {
    const core = ['game engines', 'godot / vfx', 'lighting', 'rendering'][row];
    if (core && core.length <= budget) return core;
    let words = '';
    const stride = 1 + row % 5;
    for (let i = 0; i < budget && budget - words.length > 5; i++) {
      const word = keywords[(row * 13 + i * stride) % keywords.length];
      const next = words ? `${words} / ${word}` : word;
      if (next.length <= budget) words = next;
    }
    return words;
  }

  function place(char, x, y, angle) {
    if (char === ' ' || x < -8 || x > width + 8 || y < -8 || y > height + 8) return;
    const pressure = 0.74 + 0.13 * Math.sin(x / 101 + y / 67) + 0.12 * Math.cos(y / 131 - x / 54);
    const glyph = {x, y, cos: Math.cos(angle), sin: Math.sin(angle), source: alphabet.indexOf(char) * cell, pressure};
    glyphs.push(glyph);
    draw(glyph);
  }

  // Follow arc length, not angle, to keep letters evenly spaced through tight turns.
  function ridge(points, row) {
    if (points[0][0] > points.at(-1)[0]) points.reverse();
    const arc = [0];
    for (let i = 1; i < points.length; i++) {
      arc.push(arc[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    }

    const length = arc.at(-1);
    const words = lettering(row, Math.floor((length - 3) / advance));
    if (!words) return;
    const spacing = Math.min(advance + 0.24, (length - 3) / words.length);
    const offset = (length - (words.length - 1) * spacing) / 2;
    let segment = 1;
    for (let i = 0; i < words.length; i++) {
      if (words[i] === ' ') continue;
      const distance = offset + i * spacing;
      while (arc[segment] < distance) segment++;
      const [x, y] = points[segment - 1];
      const dx = points[segment][0] - x;
      const dy = points[segment][1] - y;
      const t = (distance - arc[segment - 1]) / (arc[segment] - arc[segment - 1]);
      place(words[i], x + t * dx, y + t * dy, Math.atan2(dy, dx));
    }
  }

  function* layout() {
    const portrait = height > width * 1.1 || width < 590;
    const dx = portrait ? width * 0.11 : Math.max(width * 0.33, width * 0.24 + 110);
    const dy = -height * (portrait ? 0.36 : 0.087);
    const mid = height * (portrait ? 0.5 : 0.327);
    const gap = Math.hypot(dx, dy);
    const neck = Math.min(120, gap * 0.3);
    const axis = Math.hypot(gap, neck);
    const lean = Math.min(118, gap * 0.39);

    function bend(x, y) {
      const v = y + 32 * Math.tanh(y / 58);
      const u = x - lean * Math.tanh(x / (gap * 0.7)) * Math.tanh(v / (lean * 2.3)) +
        12 * Math.sin(v / 71) + 3 * Math.sin(v / 31 + x / 68);
      const wave = v + 21 * Math.sin(u / 158 + 0.7) + 8 * Math.sin(u / 57) + 2 * Math.sin(u / 24 - v / 53);
      return [width / 2 + (u * dx - wave * dy) / gap, mid + (wave * dx + u * dy) / gap];
    }

    let row = 0;
    function loop(points) {
      let left = 0, right = 0;
      for (let i = 1; i < points.length; i++) {
        if (points[i][0] < points[left][0]) left = i;
        if (points[i][0] > points[right][0]) right = i;
      }
      // Stagger the change in reading direction so word spaces don't form a seam.
      left = (points.length + left + Math.round(5 * Math.sin(row * 2.37))) % points.length;
      right = (points.length + right + Math.round(5 * Math.cos(row * 1.83))) % points.length;
      const a = Math.min(left, right), b = Math.max(left, right);
      ridge(points.slice(a, b + 1), row++);
      ridge(points.slice(b).concat(points.slice(0, a + 1)), row++);
    }

    for (const hand of [-1, 1]) {
      const core = hand < 0 ? 'games' : 'film';
      const [cx, cy] = bend(hand * gap, 0);
      for (let i = 0; i < core.length; i++) place(core[i], cx + (i - (core.length - 1) / 2) * advance, cy, 0);
    }

    // At the saddle between the whorls, the two loops join into one outer ridge.
    const limit = Math.hypot(width, height) * 0.74 + 170;
    for (let r = 14; r < limit; r += 9.6) {
      const merged = r >= axis - neck;
      const angle = merged ? Math.acos((neck - axis) / r) : Math.PI;
      const count = Math.max(64, Math.ceil(r * angle / 3));
      const west = [], east = [];
      for (let i = 0; i <= count; i++) {
        const t = 2 * i / count - 1;
        const a = angle * (merged ? Math.sin(t * Math.PI / 2) : t);
        const u = axis + r * Math.cos(a);
        const x = Math.sqrt(Math.max(0, u * u - neck * neck));
        const y = r * Math.sin(a);
        west.push(bend(-x, y));
        east.push(bend(x, y));
      }
      if (merged) loop(west.concat(east.reverse()));
      else {
        loop(west);
        loop(east);
      }
      yield;
    }
  }

  const glass = document.createElement('div');
  glass.className = 'glass';
  glass.hidden = true;
  glass.setAttribute('aria-hidden', 'true');
  glass.innerHTML = `
    <svg width="0" height="0">
      <filter id="refraction" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
        <feImage preserveAspectRatio="none" result="field" />
        <feDisplacementMap in="SourceGraphic" in2="field" xChannelSelector="R" yChannelSelector="G" result="bent" />
        <feColorMatrix in="field" values="0 0 1 0 0  0 0 1 0 0  0 0 1 0 0  0 0 0 0 1" result="focus" />
        <feComposite in="bent" in2="focus" operator="arithmetic" k1="1.3" k2="0.8" />
      </filter>
    </svg>
    <div class="glass-window"><div class="glass-scene"></div></div>`;
  const field = glass.querySelector('feImage');
  const refraction = glass.querySelector('feDisplacementMap');
  const scene = glass.querySelector('.glass-scene');
  const prism = spectrum.cloneNode(true);
  prism.querySelector('.breeze svg')?.remove(); // Share the original Breeze shutter.
  scene.append(prism, floor.cloneNode(true));
  floor.after(glass);

  const lens = {x: 0, y: 0, depth: 0};
  const target = {...lens};
  // The red/green channels of glass.webp invert this displacement; blue focuses light at the rim.
  const maxDepth = 1.55;
  const map = new Image();
  map.onload = () => {
    field.setAttribute('href', map.getAttribute('src'));
    if (lens.depth) refract();
  };
  map.onerror = () => console.warn('Glass texture unavailable; magnifying only the imprint.');
  map.src = '/assets/glass.webp';

  function refract() {
    if (!lens.depth || !map.naturalWidth || !refraction.scale) {
      glass.hidden = true;
      return;
    }
    if (glass.hidden) {
      // Keep the duplicate lights off when idle. Rejoin the existing animation on entry.
      glass.hidden = false;
      const start = spectrum.querySelector('.streak')?.getAnimations?.()[0]?.startTime;
      if (start != null) {
        for (const animation of scene.getAnimations({subtree: true})) animation.startTime = start;
      }
    }
    const rect = light.canvas.getBoundingClientRect();
    const x = lens.x * unit + rect.left;
    const y = lens.y * unit + rect.top;
    const r = radius * unit;
    const strength = lens.depth / maxDepth;
    refraction.scale.baseVal = r * strength / 2;
    glass.style.opacity = strength;
    glass.style.transform = `translate(${x - r}px, ${y - r}px)`;
    scene.style.transform = `translate(${r - x}px, ${r - y}px)`;
    glass.style.setProperty('--incidence', `${Math.atan2(rect.width * 0.45 - x, y + 120)}rad`);
  }

  function draw({x, y, cos, sin, source, pressure}) {
    const dx = x - lens.x, dy = y - lens.y;
    const distance = lens.depth ? Math.hypot(dx, dy) : 0;
    const falloff = Math.max(0, 1 - distance / radius);
    const swell = lens.depth * falloff ** 2;
    // Apply both the displacement and its local stretch to the glyph.
    const slope = distance ? -2 * lens.depth * falloff / (radius * distance) : 0;
    const xx = 1 + swell + slope * dx * dx;
    const yy = 1 + swell + slope * dy * dy;
    const xy = slope * dx * dy;
    for (const ctx of layers) {
      ctx.setTransform(
        (xx * cos + xy * sin) * scale, (xy * cos + yy * sin) * scale,
        (xy * cos - xx * sin) * scale, (yy * cos - xy * sin) * scale,
        (x + dx * swell) * scale, (y + dy * swell) * scale,
      );
      ctx.globalAlpha = pressure * (ctx === light ? 1 : 0.06 + swell * (0.25 - 0.37 * dy / radius));
      ctx.drawImage(type.canvas, source, 0, cell, cell, -5, -5, 10, 10);
    }
  }

  // Repaint only the old and new footprints of the lens.
  function paint(left, top, right, bottom) {
    const x0 = Math.floor(left * scale), y0 = Math.floor(top * scale);
    const w = Math.ceil(right * scale) - x0, h = Math.ceil(bottom * scale) - y0;
    for (const ctx of layers) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0, w, h);
      ctx.clip();
      ctx.clearRect(x0, y0, w, h);
    }
    for (const glyph of glyphs) {
      const {x, y} = glyph;
      if (x >= left - 9 && x <= right + 9 && y >= top - 9 && y <= bottom + 9) draw(glyph);
    }
    for (const ctx of layers) ctx.restore();
  }

  let frame, last, release, resizeTimer, build;
  function move(now) {
    const step = motion.matches ? 1 - Math.exp(-Math.max(0, now - last) / 70) : 1;
    const {x, y} = lens;
    let moving = false;
    for (const key of ['x', 'y', 'depth']) {
      const diff = target[key] - lens[key];
      if (step === 1 || Math.abs(diff) < (key === 'depth' ? 0.002 : 0.1)) {
        lens[key] = target[key];
      } else {
        lens[key] += step * diff;
        moving = true;
      }
    }
    refract();
    const pad = radius + 10;
    paint(Math.min(x, lens.x) - pad, Math.min(y, lens.y) - pad,
      Math.max(x, lens.x) + pad, Math.max(y, lens.y) + pad);
    last = now;
    frame = moving ? requestAnimationFrame(move) : null;
  }

  function updateLens(depth) {
    target.depth = depth;
    if (frame == null && build == null) {
      last = performance.now();
      frame = requestAnimationFrame(move);
    }
  }

  function relax() {
    clearTimeout(release);
    if (target.depth) updateLens(0);
  }

  function aim(event) {
    if (!event.isPrimary) return;
    if (event.target !== page) return relax();
    clearTimeout(release);
    const rect = light.canvas.getBoundingClientRect();
    target.x = (event.clientX - rect.left) / unit;
    target.y = (event.clientY - rect.top) / unit;
    if (!lens.depth) Object.assign(lens, {x: target.x, y: target.y});
    updateLens(maxDepth);
  }

  function resize() {
    clearTimeout(release);
    cancelAnimationFrame(frame);
    cancelAnimationFrame(build);
    frame = null;
    target.depth = lens.depth = 0;
    glass.hidden = true;
    const w = light.canvas.clientWidth, h = light.canvas.clientHeight;
    // Bound both the number of letters and the two bitmap allocations on large displays.
    unit = Math.max(1, w / 2048, h / 2048, Math.sqrt(w * h / 2_160_000));
    width = w / unit;
    height = h / unit;
    scale = Math.min(2, Math.sqrt(8_000_000 / (width * height)));
    const diameter = 2 * Math.min(160, Math.round(w * 0.32));
    radius = diameter / (2 * unit);
    // WebKit needs explicit filter image dimensions rather than percentages.
    field.setAttribute('width', diameter);
    field.setAttribute('height', diameter);
    glass.style.width = `${diameter}px`;
    scene.style.width = `${document.documentElement.clientWidth}px`;
    scene.style.height = `${document.documentElement.clientHeight}px`;
    for (const ctx of layers) {
      ctx.canvas.style.visibility = 'hidden';
      ctx.canvas.width = Math.round(width * scale);
      ctx.canvas.height = Math.round(height * scale);
      ctx.imageSmoothingQuality = 'medium';
    }
    glyphs.length = 0;
    // Yield between ridges and reveal both layers together once the print is complete.
    const ridges = layout();
    function batch() {
      const deadline = performance.now() + 7;
      while (!ridges.next().done) {
        if (performance.now() >= deadline) {
          build = requestAnimationFrame(batch);
          return;
        }
      }
      build = null;
      for (const ctx of layers) {
        ctx.resetTransform();
        ctx.canvas.style.visibility = '';
      }
      if (target.depth) updateLens(target.depth);
    }
    batch();
  }

  resize();
  window.addEventListener('resize', () => {
    relax();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 120);
  });
  document.addEventListener('pointerdown', aim);
  document.addEventListener('pointermove', aim);
  document.addEventListener('pointerup', event => {
    if (event.isPrimary && event.pointerType === 'touch') release = setTimeout(relax, 450);
  });
  document.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'touch') relax();
  });
  document.addEventListener('pointercancel', relax);
  window.addEventListener('blur', relax);
  window.addEventListener('scroll', relax, {passive: true});
}
