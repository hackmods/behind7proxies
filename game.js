/* behind7proxies.com — the trace. Links at the end live in links.js. */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const stage = $('#stage');
  const logEl = $('#log');
  const clockEl = $('#clock');
  const hopCountEl = $('#hop-count');
  const mapStateEl = $('#map-state');
  const skipButton = $('#skip');
  const linksButton = $('#links');
  const door = $('#door');
  // Each folder in links.js gets an address: #play, #comedy, #comedy-tools, #code.
  const slug = dir => dir.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
  const FOLDERS = (window.B7P_LINKS || []).map(f => slug(f.dir));
  const isRoute = hash => hash === '#stuff' || /^#hop[1-7]$/.test(hash) || FOLDERS.includes(hash.slice(1));
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasHover = matchMedia('(hover: hover)').matches;

  // Storage can throw in private windows; the game works without it.
  const store = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* fine */ } }
  };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const clockText = ms => {
    const total = Math.floor(ms / 1000);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  };

  /* ------------------------------- sound ------------------------------- */
  // All synthesized. No audio files, nothing to load.

  const Sound = (() => {
    let ctx, master;
    let on = store.get('b7p.sound') !== '0';

    function audio() {
      if (!on) return null;
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      if (!ctx) {
        ctx = new Ctor();
        master = ctx.createGain();
        master.gain.value = 0.16;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }

    function tone({ type = 'square', from, to = from, dur = 0.1, peak = 0.3, delay = 0 }) {
      const c = audio();
      if (!c) return;
      const t = c.currentTime + delay;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + dur);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(peak, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }

    function hiss({ filter = 'highpass', freq = 3000, dur = 0.2, peak = 0.3, delay = 0 }) {
      const c = audio();
      if (!c) return;
      const t = c.currentTime + delay;
      const length = Math.max(1, Math.floor(c.sampleRate * dur));
      const buffer = c.createBuffer(1, length, c.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource();
      src.buffer = buffer;
      const band = c.createBiquadFilter();
      band.type = filter;
      band.frequency.value = freq;
      const gain = c.createGain();
      gain.gain.setValueAtTime(peak, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(band).connect(gain).connect(master);
      src.start(t);
    }

    const sounds = {
      blip() { tone({ from: 880, dur: 0.05, peak: 0.2 }); },
      key() { tone({ from: 300 + Math.random() * 500, dur: 0.03, peak: 0.14 }); },
      nope() { tone({ type: 'sawtooth', from: 180, to: 90, dur: 0.18, peak: 0.3 }); },
      ok() { [523, 659, 784].forEach((f, i) => tone({ from: f, dur: 0.11, peak: 0.25, delay: i * 0.08 })); },
      modem() { tone({ from: pick([980, 1180, 1650, 1850, 2100, 2400]), dur: 0.08, peak: 0.1 }); if (Math.random() < 0.3) hiss({ filter: 'bandpass', freq: 2200, dur: 0.07, peak: 0.12 }); },
      grandma() { tone({ type: 'sawtooth', from: 240, to: 200, dur: 0.12, peak: 0.22 }); },
      zap() { tone({ type: 'sawtooth', from: 200, to: 1600, dur: 0.22, peak: 0.2 }); hiss({ freq: 4000, dur: 0.12, peak: 0.12, delay: 0.1 }); },
      douse() { hiss({ filter: 'highpass', freq: 2500, dur: 0.16, peak: 0.3 }); },
      ignite() { hiss({ filter: 'lowpass', freq: 700, dur: 0.12, peak: 0.16 }); },
      ding() { tone({ type: 'sine', from: 1320, dur: 0.3, peak: 0.3 }); tone({ type: 'sine', from: 1760, dur: 0.4, peak: 0.2, delay: 0.02 }); },
      chord() { [392, 494, 587].forEach(f => tone({ type: 'sine', from: f, dur: 0.5, peak: 0.16 })); },
      fanfare() { [392, 523, 659, 784, 1047].forEach((f, i) => tone({ from: f, dur: i === 4 ? 0.6 : 0.14, peak: 0.25, delay: i * 0.12 })); }
    };

    return {
      play(name) { try { sounds[name]?.(); } catch { /* sound is optional */ } },
      get on() { return on; },
      toggle() { on = !on; store.set('b7p.sound', on ? '1' : '0'); return on; }
    };
  })();

  /* ---------------------------- the seven proxies ---------------------------- */
  // Each `play` builds its game inside `root`, calls `win(line)` when beaten,
  // and may return a function that stops its timers and listeners.

  const HOPS = [
    {
      title: 'Tim Hortons guest WiFi',
      host: 'tims-guest-wifi.niagara.on.ca',
      place: 'Niagara Falls, Ontario',
      lat: 43.1, lon: -79.1, ms: '4 ms',
      brief: 'Every trace starts at a captive portal. Accept the terms to get online.',
      play: portal
    },
    {
      title: 'Library computer #4',
      host: 'pc04.moosejaw-library.sk.ca',
      place: 'Moose Jaw, Saskatchewan',
      lat: 50.4, lon: -105.5, ms: '212 ms',
      brief: 'The password is on a sticky note on the monitor. Somebody typed it out for you.',
      play: library
    },
    {
      title: 'Grandma’s dial-up',
      host: 'grandma.aol.boca-raton.fl.us',
      place: 'Boca Raton, Florida',
      lat: 26.4, lon: -80.1, ms: '28800 ms',
      brief: 'This proxy is a 56k modem on Grandma’s phone line. Hold to dial. Let go when she picks up.',
      play: dialup
    },
    {
      title: 'TV crime lab',
      host: 'enhance.crimelab.vegas.tv',
      place: 'Las Vegas, Nevada',
      lat: 36.2, lon: -115.1, ms: '88 ms',
      brief: 'Security footage of whoever is running this proxy. It’s a little blurry. You know what to do.',
      play: enhance
    },
    {
      title: 'A smart fridge',
      host: 'smartfridge.reykjavik.is',
      place: 'Reykjavík, Iceland',
      lat: 64.1, lon: -21.9, ms: '41 ms',
      brief: 'The fridge has a firewall. It is a wall, and it is on fire. Put it out before it spreads.',
      play: firewall
    },
    {
      title: 'A beige tower under a desk',
      host: 'vb6-gui.beige-tower.duesseldorf.de',
      place: 'Düsseldorf, Germany',
      lat: 51.2, lon: 6.8, ms: '1998 ms',
      brief: 'Time to create a GUI interface using Visual Basic and see if you can track an IP address.',
      play: visualBasic
    },
    {
      title: 'Two penguins, one keyboard',
      host: 'two-penguins.one-keyboard.aq',
      place: 'A research station, Antarctica',
      lat: -77.8, lon: 166.7, ms: '9001 ms',
      brief: 'They’re counter-hacking, and there are two of them on one keyboard. Match them: alternate left and right as fast as you can.',
      play: duel
    }
  ];

  const STOPS = [
    { mark: 'U', lat: 0, lon: 0 },                     // Null Island: where you are when you refuse to say where you are
    ...HOPS.map((hop, i) => ({ mark: String(i + 1), lat: hop.lat, lon: hop.lon })),
    { mark: 'R', lat: 36.5, lon: -69.5 }               // home, nudged so it doesn't sit on top of proxy 1
  ];

  /* --- 1. captive portal: the button runs away --- */
  function portal(root, { win, say }) {
    root.innerHTML = `
      <div class="portal">
        <p class="portal__brand">TIM’S GUEST WIFI</p>
        <p class="dim">Free with the purchase of one (1) Timbit.</p>
        <div class="portal__terms" tabindex="0" role="region" aria-label="Terms of service">
          <p>1. You agree not to trace anyone through this network.</p>
          <p>2. You agree that “double-double” is a complete sentence.</p>
          <p>3. You agree this is proxy 1 of 7 and you are already tired.</p>
          <p>4. You agree that you did not read this far.</p>
          <p>5. If you did: the button moves. Be persistent.</p>
        </div>
        <div class="portal__field">
          <button type="button" class="btn btn--go portal__go">ACCEPT &amp; CONNECT</button>
        </div>
      </div>`;
    const field = $('.portal__field', root);
    const button = $('.portal__go', root);
    const quips = ['Nope.', 'Too slow.', 'Roll up the rim to try again.'];
    const spots = [[1, 1], [0, 1], [1, 0]];
    let dodges = 0;

    function dodge() {
      const [fx, fy] = spots[dodges];
      const x = Math.max(0, field.clientWidth - button.offsetWidth) * fx;
      const y = Math.max(0, field.clientHeight - button.offsetHeight) * fy;
      button.style.transform = `translate(${x}px, ${y}px)`;
      say(quips[dodges], 'warn');
      Sound.play('nope');
      dodges++;
    }

    button.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && dodges < 3) dodge(); });
    button.addEventListener('click', () => {
      if (dodges < 3) { dodge(); return; }
      win('Connected. Somehow the WiFi is slower than the trace.');
    });
  }

  /* --- 2. the library: hunter2 --- */
  function library(root, { win, say }) {
    root.innerHTML = `
      <div class="lib">
        <div class="lib__note" role="img" aria-label="Sticky note on the monitor. It says: password, seven asterisks.">password:<b>*******</b></div>
        <form class="lib__form" autocomplete="off">
          <label for="lib-pw">MOOSE JAW PUBLIC LIBRARY · PC #4 · SIGN IN</label>
          <div class="lib__row">
            <input id="lib-pw" name="b7p-answer" type="text" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="24" placeholder="type the password">
            <button class="btn btn--go">LOG IN</button>
          </div>
        </form>
        <button type="button" class="linkish lib__hint">ask the librarian for a hint</button>
        <p class="dim small">Session expires in <b class="lib__time">14:59</b>. No food. No tracing.</p>
      </div>`;
    const input = $('#lib-pw', root);
    const hints = [
      'Librarian: “It’s on the sticky note, dear. All I see is stars.”',
      'Librarian: “It’s the most famous password on the old internet. Somebody posted it in a chat in 2004 and thought it would show up as stars.”',
      'Librarian: “Oh, for heaven’s sake. It’s hunter2.”'
    ];
    let hintLevel = 0;
    let tries = 0;

    function hint() {
      say(hints[Math.min(hintLevel, hints.length - 1)], 'warn');
      if (hintLevel >= 2) input.placeholder = 'hunter2';
      hintLevel++;
    }

    $('.lib__form', root).addEventListener('submit', e => {
      e.preventDefault();
      const guess = input.value.trim().toLowerCase();
      if (guess === 'hunter2') { win('Password accepted: *******. See? Stars.'); return; }
      tries++;
      Sound.play('nope');
      input.select();
      if (tries === 3 || tries === 5 || tries === 7) { hint(); return; }
      if (!guess) say('You have to type something. That’s how typing works.', 'bad');
      else if (/^\*+$/.test(guess)) say('That’s only what it looks like when somebody else types it.', 'bad');
      else if (['password', '123456', 'admin', 'letmein', 'qwerty', '12345678'].includes(guess)) say('This is a library, not a Fortune 500 company.', 'bad');
      else say('ACCESS DENIED. The note says *******.', 'bad');
    });
    $('.lib__hint', root).addEventListener('click', hint);

    let left = 14 * 60 + 59;
    const timeEl = $('.lib__time', root);
    const timer = setInterval(() => {
      left = Math.max(0, left - 1);
      timeEl.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    }, 1000);
    if (hasHover) input.focus({ preventScroll: true });
    return () => clearInterval(timer);
  }

  /* --- 3. dial-up: hold to dial, let go when Grandma picks up --- */
  function dialup(root, { win, say }) {
    root.innerHTML = `
      <div class="modem">
        <div class="meter" role="progressbar" aria-label="Connection" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>
        <p class="modem__line">PHONE LINE: <b>CLEAR</b></p>
        <button type="button" class="btn btn--go btn--big modem__dial">HOLD TO DIAL</button>
        <p class="dim small">Hold it down. Let go the moment Grandma picks up, or she knocks you offline.</p>
      </div>`;
    const bar = $('.meter', root);
    const fill = $('.meter i', root);
    const line = $('.modem__line b', root);
    const button = $('.modem__dial', root);
    const TICK = 50;
    let progress = 0;
    let holding = false;
    let phase = 'clear';        // clear -> warn -> grandma -> clear
    let phaseTime = 0;
    let dialed = 0;
    let pickupAt = 1300 + Math.random() * 800;
    let beat = 0;
    let finished = false;

    function setPhase(next) {
      phase = next;
      phaseTime = 0;
      root.firstElementChild.dataset.phase = next;
      line.textContent = next === 'clear' ? 'CLEAR' : next === 'warn' ? 'FOOTSTEPS…' : 'GRANDMA: “HELLO? IS SOMEONE ON THE LINE?”';
      if (next === 'grandma') say('Let go!', 'bad');
      if (next === 'clear') say('', 'ok');
    }

    const timer = setInterval(() => {
      if (finished) return;
      beat++;
      phaseTime += TICK;
      if (phase === 'clear') {
        if (holding) {
          progress += 1.3;
          dialed += TICK;
          if (beat % 2 === 0) Sound.play('modem');
          if (dialed >= pickupAt && progress < 86) setPhase('warn');
        }
      } else if (phase === 'warn') {
        if (holding) { progress += 1.3; if (beat % 2 === 0) Sound.play('modem'); }
        if (phaseTime >= 600) setPhase('grandma');
      } else {
        if (holding) { progress = Math.max(0, progress - 3); if (beat % 3 === 0) Sound.play('grandma'); }
        if (phaseTime >= 1500) { dialed = 0; pickupAt = 1200 + Math.random() * 1000; setPhase('clear'); }
      }
      const shown = Math.min(100, Math.round(progress));
      fill.style.width = `${shown}%`;
      bar.setAttribute('aria-valuenow', String(shown));
      if (progress >= 100) {
        finished = true;
        clearInterval(timer);
        win('Connected at 56k. You’ve got mail. It’s a chain letter.');
      }
    }, TICK);

    const press = () => { holding = true; button.classList.add('is-held'); };
    const release = () => { holding = false; button.classList.remove('is-held'); };
    button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture?.(e.pointerId); press(); });
    ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(type => button.addEventListener(type, release));
    button.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(); } });
    button.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') release(); });
    button.addEventListener('contextmenu', e => e.preventDefault());

    return () => clearInterval(timer);
  }

  /* --- 4. the crime lab: enhance --- */
  function enhance(root, { win, say }) {
    root.innerHTML = `
      <div class="cctv">
        <canvas class="cctv__screen" width="320" height="200" role="img" aria-label="Blurry security camera footage"></canvas>
        <button type="button" class="btn btn--go btn--big cctv__go">ENHANCE</button>
      </div>`;
    const canvas = $('.cctv__screen', root);
    const button = $('.cctv__go', root);
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    // The footage, drawn once at full quality on a spare canvas.
    const film = document.createElement('canvas');
    film.width = W;
    film.height = H;
    const f = film.getContext('2d');
    f.fillStyle = '#06130c'; f.fillRect(0, 0, W, H);
    f.fillStyle = '#0a2014'; f.fillRect(0, 0, W, 150);
    f.fillStyle = '#0d2b1a'; f.fillRect(0, 150, W, 50);
    // monitor
    f.fillStyle = '#143f27'; f.fillRect(22, 58, 96, 74);
    f.fillStyle = '#2b8f55'; f.fillRect(29, 65, 82, 56);
    f.fillStyle = '#0a2014';
    for (let row = 0; row < 6; row++) f.fillRect(35, 71 + row * 8, 22 + ((row * 37) % 46), 3);
    f.fillStyle = '#143f27'; f.fillRect(62, 132, 16, 18);
    // keyboard
    f.fillStyle = '#17482c'; f.fillRect(112, 152, 190, 28);
    f.fillStyle = '#2f9e5b';
    for (let row = 0; row < 3; row++) for (let col = 0; col < 17; col++) f.fillRect(117 + col * 10.7, 156 + row * 7.5, 8, 5);
    // the cat
    f.fillStyle = '#4fd884';
    f.beginPath(); f.ellipse(214, 126, 50, 32, 0, 0, Math.PI * 2); f.fill();          // body
    f.beginPath(); f.arc(164, 96, 26, 0, Math.PI * 2); f.fill();                        // head
    f.beginPath(); f.moveTo(142, 84); f.lineTo(144, 56); f.lineTo(162, 74); f.fill();   // ears
    f.beginPath(); f.moveTo(186, 84); f.lineTo(186, 56); f.lineTo(168, 74); f.fill();
    f.lineWidth = 9; f.lineCap = 'round'; f.strokeStyle = '#4fd884';
    f.beginPath(); f.moveTo(258, 136); f.quadraticCurveTo(296, 132, 290, 96); f.stroke(); // tail
    f.fillStyle = '#eafff0';
    f.beginPath(); f.ellipse(154, 94, 6, 7, 0, 0, Math.PI * 2); f.fill();
    f.beginPath(); f.ellipse(175, 94, 6, 7, 0, 0, Math.PI * 2); f.fill();
    f.fillStyle = '#06130c'; f.fillRect(153, 88, 2.5, 12); f.fillRect(174, 88, 2.5, 12);
    f.beginPath(); f.moveTo(161, 104); f.lineTo(168, 104); f.lineTo(164.5, 108); f.fill();
    f.strokeStyle = '#06130c'; f.lineWidth = 1.5;
    f.beginPath(); f.moveTo(148, 106); f.lineTo(132, 103); f.moveTo(148, 109); f.lineTo(132, 112);
    f.moveTo(181, 106); f.lineTo(197, 103); f.moveTo(181, 109); f.lineTo(197, 112); f.stroke();
    f.fillStyle = '#eafff0';
    f.beginPath(); f.ellipse(176, 152, 11, 6, 0, 0, Math.PI * 2); f.fill();             // paws on the keys
    f.beginPath(); f.ellipse(204, 154, 11, 6, 0, 0, Math.PI * 2); f.fill();
    // camera furniture
    f.fillStyle = '#7dffb0'; f.font = '12px monospace'; f.fillText('CAM 04  03:14:07', 10, 18);
    f.fillStyle = '#ff5c5c'; f.beginPath(); f.arc(300, 14, 4, 0, Math.PI * 2); f.fill();

    const small = document.createElement('canvas');
    function show(block) {
      ctx.imageSmoothingEnabled = false;
      if (block <= 1) { ctx.drawImage(film, 0, 0); return; }
      small.width = Math.ceil(W / block);
      small.height = Math.ceil(H / block);
      const s = small.getContext('2d');
      s.imageSmoothingEnabled = true;
      s.drawImage(film, 0, 0, small.width, small.height);
      ctx.drawImage(small, 0, 0, small.width, small.height, 0, 0, W, H);
    }

    const blocks = [36, 22, 12, 6, 1];
    const lines = ['Enhance.', 'Enhance.', 'Rotate 75 degrees around the vertical. Enhance.', 'Uncrop. Enhance.'];
    const labels = ['ENHANCE', 'ENHANCE', 'ENHANCE HARDER', 'ENHANCE ONE MORE'];
    let step = 0;
    show(blocks[0]);

    button.addEventListener('click', () => {
      if (step >= lines.length) return;
      say(lines[step], 'ok');
      Sound.play('zap');
      step++;
      show(blocks[step]);
      canvas.classList.remove('is-zapped');
      void canvas.offsetWidth;
      canvas.classList.add('is-zapped');
      if (step >= lines.length) { win('It’s a cat. It’s on the keyboard. It has admin.'); return; }
      button.textContent = labels[step];
    });
  }

  /* --- 5. the fridge: a literal wall of fire --- */
  function firewall(root, { win }) {
    const COLS = 6;
    const ROWS = 4;
    const total = COLS * ROWS;
    root.innerHTML = `
      <div class="fire">
        <p class="fire__count">FIRES LEFT: <b></b></p>
        <div class="fire__grid" style="--cols:${COLS}">
          ${Array.from({ length: total }, (_, i) => `<button type="button" class="fire__cell" data-i="${i}"></button>`).join('')}
        </div>
        <p class="dim small">Tap a fire to put it out. They spread.</p>
      </div>`;
    const cells = $$('.fire__cell', root);
    const countEl = $('.fire__count b', root);
    const burning = new Array(total).fill(false);
    let finished = false;

    const neighbours = i => {
      const col = i % COLS;
      return [i - COLS, i + COLS, col > 0 ? i - 1 : -1, col < COLS - 1 ? i + 1 : -1].filter(n => n >= 0 && n < total);
    };
    function paint() {
      let left = 0;
      cells.forEach((cell, i) => {
        cell.classList.toggle('is-burning', burning[i]);
        cell.textContent = burning[i] ? '🔥' : '·';
        cell.setAttribute('aria-label', burning[i] ? 'Fire. Tap to put out.' : 'Out');
        if (burning[i]) left++;
      });
      countEl.textContent = left;
      return left;
    }

    // Start with a scattered blaze.
    const order = cells.map((_, i) => i).sort(() => Math.random() - 0.5);
    order.slice(0, 10).forEach(i => { burning[i] = true; });
    paint();

    const started = Date.now();
    const timer = setInterval(() => {
      // After half a minute the fridge takes pity and stops spreading.
      if (finished || Date.now() - started > 30000) return;
      const sources = burning.map((b, i) => (b ? i : -1)).filter(i => i >= 0 && neighbours(i).some(n => !burning[n]));
      if (!sources.length) return;
      const target = pick(neighbours(pick(sources)).filter(n => !burning[n]));
      burning[target] = true;
      Sound.play('ignite');
      paint();
    }, 1100);

    root.addEventListener('click', e => {
      const cell = e.target.closest('.fire__cell');
      if (!cell || finished) return;
      const i = Number(cell.dataset.i);
      if (!burning[i]) return;
      burning[i] = false;
      Sound.play('douse');
      if (paint() === 0) {
        finished = true;
        clearInterval(timer);
        win('Firewall extinguished. The fridge is now just a fridge. The milk is fine.');
      }
    });

    return () => clearInterval(timer);
  }

  /* --- 6. a GUI interface using Visual Basic --- */
  function visualBasic(root, { win }) {
    root.innerHTML = `
      <div class="w95">
        <div class="w95__title"><span>IP Tracker 2000 - Microsoft Visual Basic [run]</span><span aria-hidden="true">_ □ ×</span></div>
        <div class="w95__body">
          <label class="w95__label">Target: <input class="w95__input" value="ryan" readonly aria-label="Target"></label>
          <button type="button" class="w95__btn w95__track">Track IP</button>
          <div class="w95__progress" aria-hidden="true"><i></i></div>
          <p class="w95__out" aria-live="polite">Ready.</p>
          <div class="w95__popups"></div>
        </div>
      </div>`;
    const track = $('.w95__track', root);
    const fill = $('.w95__progress i', root);
    const out = $('.w95__out', root);
    const popups = $('.w95__popups', root);
    const errors = [
      { text: 'Run-time error ‘13’:\nType mismatch', buttons: ['OK'] },
      { text: 'Not enough memory.\nDownload more RAM?', buttons: ['Yes', 'Also yes'] },
      { text: 'This program has performed an illegal operation and feels terrible about it.', buttons: ['OK'] },
      { text: 'Are you sure you want to track this IP?', buttons: ['Yes', 'Yes, but louder'] },
      { text: 'Keyboard not found.\nPress F1 to continue.', buttons: ['F1'] },
      { text: 'Task failed successfully.', buttons: ['OK'] }
    ];
    let at = 0;
    let timer;

    function popup() {
      if (at >= errors.length) {
        fill.style.width = '100%';
        out.textContent = 'IP tracked: 10.0.0.NOPE. Forwarding to proxy 7.';
        win('GUI interface created. IP address tracked. Nobody knows how.');
        return;
      }
      const error = errors[at];
      const box = document.createElement('div');
      box.className = 'w95 w95--popup';
      box.setAttribute('role', 'alertdialog');
      box.setAttribute('aria-label', error.text.replace(/\n/g, ' '));
      box.style.setProperty('--n', at);
      box.innerHTML = `
        <div class="w95__title"><span>Microsoft Visual Basic</span><span aria-hidden="true">×</span></div>
        <div class="w95__body w95__body--popup">
          <p class="w95__msg"><span class="w95__icon" aria-hidden="true">!</span><span>${esc(error.text).replace(/\n/g, '<br>')}</span></p>
          <p class="w95__actions">${error.buttons.map(b => `<button type="button" class="w95__btn">${esc(b)}</button>`).join('')}</p>
        </div>`;
      popups.appendChild(box);
      Sound.play('chord');
      $('.w95__btn', box).focus({ preventScroll: true });
      out.textContent = `Tracking… ${at + 1} of ${errors.length} problems.`;
    }

    popups.addEventListener('click', e => {
      if (!e.target.closest('.w95__btn')) return;
      e.target.closest('.w95--popup').remove();
      Sound.play('ding');
      at++;
      popup();
    });

    track.addEventListener('click', () => {
      track.disabled = true;
      out.textContent = 'Tracking…';
      Sound.play('blip');
      fill.style.width = '99%';
      timer = setTimeout(popup, reduceMotion ? 200 : 1400);
    });

    return () => clearTimeout(timer);
  }

  /* --- 7. two penguins, one keyboard --- */
  function duel(root, { win, say }) {
    root.innerHTML = `
      <div class="duel">
        <pre class="duel__art" aria-hidden="true">    __            __
   ( o&gt;          &lt;o )
   /) )          ( (\\
  ==^^==[::::::]==^^==</pre>
        <div class="meter meter--duel" role="progressbar" aria-label="Trace lock" aria-valuemin="0" aria-valuemax="100" aria-valuenow="25"><i></i></div>
        <p class="duel__code" aria-hidden="true">&gt; _</p>
        <div class="duel__pads">
          <button type="button" class="btn btn--go duel__pad" data-side="L">LEFT<small>${hasHover ? 'any key on the left half' : 'left thumb'}</small></button>
          <button type="button" class="btn btn--go duel__pad" data-side="R">RIGHT<small>${hasHover ? 'any key on the right half' : 'right thumb'}</small></button>
        </div>
      </div>`;
    const bar = $('.meter', root);
    const fill = $('.meter i', root);
    const code = $('.duel__code', root);
    const pads = { L: $('[data-side="L"]', root), R: $('[data-side="R"]', root) };
    const LEFT = new Set(['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'ArrowLeft']);
    const RIGHT = new Set(['KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'KeyN', 'KeyM', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Semicolon', 'Comma', 'Period', 'Slash', 'ArrowRight']);
    const gibberish = [
      'bypass --mainframe', 'sudo make me a sandwich', 'reroute encryption through the flux capacitor',
      'ping -t penguin', 'download_more_ram.exe', 'hack --harder', 'chmod 777 everything', 'rm -rf doubts/',
      'git push --force (sorry)', 'decrypting… it was ROT13, twice', 'reverse the polarity', 'accessing the dark web (it’s just dark mode)',
      'compiling a virus in Notepad', 'I’m in.'
    ];
    const TICK = 50;
    const started = Date.now();
    let meter = 25;
    let last = '';
    let finished = false;

    function paint() {
      const shown = Math.max(0, Math.min(100, Math.round(meter)));
      fill.style.width = `${shown}%`;
      bar.setAttribute('aria-valuenow', String(shown));
    }

    function hit(side) {
      if (finished) return;
      const pad = pads[side];
      pad.classList.remove('is-hit');
      void pad.offsetWidth;
      pad.classList.add('is-hit');
      if (side === last) { say('Alternate! Left, right, left, right.', 'warn'); return; }
      last = side;
      meter += 5;
      Sound.play('key');
      code.textContent = `> ${pick(gibberish)}`;
      paint();
      if (meter >= 100) {
        finished = true;
        clearInterval(timer);
        win('They unplugged the monitor. That only turns off the monitor. You’re in.');
      }
    }

    const timer = setInterval(() => {
      if (finished) return;
      // The penguins ease off the longer it takes, so nobody gets stuck here.
      const age = Date.now() - started;
      const drain = age > 35000 ? 0 : age > 20000 ? 3 : 6;
      meter = Math.max(0, meter - drain * (TICK / 1000));
      paint();
    }, TICK);

    const onKey = e => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (LEFT.has(e.code)) { e.preventDefault(); hit('L'); }
      else if (RIGHT.has(e.code)) { e.preventDefault(); hit('R'); }
    };
    document.addEventListener('keydown', onKey);
    // pointerdown, not click, so two thumbs can drum without waiting on each other
    root.addEventListener('pointerdown', e => {
      const pad = e.target.closest('.duel__pad');
      if (pad) { e.preventDefault(); hit(pad.dataset.side); }
    });
    paint();

    return () => { clearInterval(timer); document.removeEventListener('keydown', onKey); };
  }

  /* ------------------------------ the board ------------------------------ */

  const board = window.B7P_MAP.create($('#map'), STOPS);

  function paintBoard(cleared, target) {
    // Stop 0 is the visitor; 1-7 the proxies; 8 is home.
    board.paint(STOPS.map((_, i) => (i === 0 || i <= cleared ? 'done' : i === target ? 'target' : 'hidden')));
  }

  function log(text, tone = '') {
    const line = document.createElement('li');
    line.textContent = text;
    if (tone) line.className = `log--${tone}`;
    logEl.appendChild(line);
    while (logEl.children.length > 30) logEl.firstElementChild.remove();
    logEl.scrollTop = logEl.scrollHeight;
  }

  /* ------------------------------ the flow ------------------------------ */

  const run = { hop: 0, startedAt: 0, elapsed: 0, ticking: null, stopGame: null, skippedAhead: false };

  function stopClock() {
    clearInterval(run.ticking);
    run.ticking = null;
  }
  function startClock() {
    stopClock();
    run.startedAt = Date.now();
    clockEl.textContent = '00:00';
    run.ticking = setInterval(() => { clockEl.textContent = clockText(Date.now() - run.startedAt); }, 250);
  }

  function setScreen(html) {
    run.stopGame?.();
    run.stopGame = null;
    stage.innerHTML = html;
    stage.scrollTop = 0;
    // The links window is the other door on the start screen; wide screens put it under the map (see .crt.is-intro).
    const isIntro = html.includes('class="screen intro"');
    door.hidden = !isIntro;
    document.querySelector('.crt').classList.toggle('is-intro', isIntro);
    // The directory is long: on wide screens it takes the full width under the map (see .crt.is-hub).
    document.querySelector('.crt').classList.toggle('is-hub', html.includes('class="screen hub"'));
  }
  const focusFirst = sel => $(sel, stage)?.focus({ preventScroll: true });
  // On a fresh load (#play, #hop3) the screen is still booting in, and anything measured then lands wrong.
  // Run fn once that animation is over, or right away if nothing is animating.
  function afterBoot(fn) {
    const booting = (document.querySelector('.crt').getAnimations?.() || []).filter(anim => anim.playState === 'running' && anim.animationName);
    if (booting.length) Promise.all(booting.map(anim => anim.finished)).catch(() => {}).then(fn);
    else fn();
  }

  function showIntro() {
    stopClock();
    run.hop = 0;
    hopCountEl.textContent = '0';
    clockEl.textContent = '00:00';
    mapStateEl.textContent = 'STANDING BY';
    skipButton.hidden = false;
    linksButton.hidden = false;
    paintBoard(0, -1);
    // Back at the start: drop a #stuff / #play / #hopN from the address so the next one fires again.
    if (isRoute(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    logEl.innerHTML = '';
    log('> whois ryan');
    log('ERROR: subject has replied to your comment.', 'warn');

    const best = Number(store.get('b7p.best')) || 0;
    setScreen(`
      <section class="screen intro">
        <p class="dim">INCOMING MESSAGE</p>
        <h1 class="quote">“Good luck, I’m behind 7&nbsp;proxies.”</h1>
        <p>The internet’s least convincing threat since 2007. Today we call the bluff.</p>
        <p class="shall">SHALL WE PLAY A GAME?<span class="cursor" aria-hidden="true"></span></p>
        <div class="actions">
          <button type="button" class="btn btn--go btn--big" id="start">START TRACE</button>
        </div>
        <p class="dim small">Seven proxies. About two minutes. Works with one thumb, until proxy 7.${best ? ` Your best: ${clockText(best)}.` : ''}</p>
      </section>`);
    $('#start', stage).addEventListener('click', () => startTrace(1));
  }

  function startTrace(from = 1) {
    Sound.play('blip');
    run.skippedAhead = from > 1;
    logEl.innerHTML = '';
    log('> traceroute ryan --max-hops 7 --call-bluff');
    if (from > 1) log(`url tampering detected: jumped straight to hop ${from}. respect.`, 'warn');
    startClock();
    showHop(from);
  }

  function showHop(n) {
    const hop = HOPS[n - 1];
    run.hop = n;
    hopCountEl.textContent = String(n - 1);
    mapStateEl.textContent = `TRACING HOP ${n} OF 7`;
    paintBoard(n - 1, n);
    log(` ${n}  ${hop.host}  * * *`);

    setScreen(`
      <article class="screen hop">
        <header>
          <p class="hop__count">PROXY ${n} OF 7 · ${esc(hop.place)}</p>
          <h1 class="hop__title">${esc(hop.title)}</h1>
          <p class="hop__brief">${esc(hop.brief)}</p>
        </header>
        <div class="hop__game"></div>
        <p class="hop__say" aria-live="polite"></p>
        <div class="hop__result" hidden></div>
      </article>`);

    const game = $('.hop__game', stage);
    const sayEl = $('.hop__say', stage);
    let beaten = false;

    const api = {
      say(text, tone = '') {
        sayEl.textContent = text;
        sayEl.dataset.tone = tone;
      },
      win(line) {
        if (beaten) return;
        beaten = true;
        run.stopGame?.();
        run.stopGame = null;
        Sound.play('ok');
        hopCountEl.textContent = String(n);
        paintBoard(n, -1);
        mapStateEl.textContent = `HOP ${n} BYPASSED`;
        logEl.lastElementChild?.remove();
        log(` ${n}  ${hop.host}  ${hop.ms}  BYPASSED`, 'ok');
        game.hidden = true;
        sayEl.hidden = true;
        const result = $('.hop__result', stage);
        result.hidden = false;
        result.innerHTML = `
          <p class="hop__win"><b>PROXY ${n} BYPASSED.</b> ${esc(line)}</p>
          <button type="button" class="btn btn--go btn--big" id="next">${n < HOPS.length ? `ON TO PROXY ${n + 1} ▸` : 'FINISH THE TRACE ▸'}</button>`;
        const next = $('#next', stage);
        next.addEventListener('click', () => (n < HOPS.length ? showHop(n + 1) : showFinale()));
        next.focus({ preventScroll: true });
      }
    };

    run.stopGame = hop.play(game, api) || null;
    if (!document.activeElement || document.activeElement === document.body) stage.focus({ preventScroll: true });
    // Line the board up with the top of the screen so it and the game are visible together.
    afterBoot(() => {
      const board = $('.map');
      const barHeight = $('.bar').getBoundingClientRect().height;
      const top = window.innerWidth < 1000 ? Math.max(0, board.getBoundingClientRect().top + window.scrollY - barHeight - 6) : 0;
      window.scrollTo({ top, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  }

  function showFinale() {
    run.elapsed = Date.now() - run.startedAt;
    stopClock();
    clockEl.textContent = clockText(run.elapsed);
    const best = Number(store.get('b7p.best')) || 0;
    // A run that skipped ahead through the URL doesn't get to set the record.
    const isBest = !run.skippedAhead && (!best || run.elapsed < best);
    if (isBest) store.set('b7p.best', String(run.elapsed));

    mapStateEl.textContent = 'ORIGIN LOCATED';
    paintBoard(7, 8);
    setTimeout(() => paintBoard(8, -1), reduceMotion ? 0 : 1600);
    log(' 8  localhost (127.0.0.1)  0 ms  ORIGIN', 'ok');
    Sound.play('fanfare');

    setScreen(`
      <section class="screen finale">
        <p class="dim">TRACE COMPLETE · SEVEN PROXIES IN ${clockText(run.elapsed)}${isBest && best ? ' · NEW BEST' : ''}</p>
        <p>The origin server is</p>
        <h1 class="ip">127.0.0.1</h1>
        <p>It’s localhost. He’s at home in Niagara Falls, down the road from proxy one. He was never behind seven proxies. Nobody ever is.</p>
        <div class="actions">
          <button type="button" class="btn btn--go btn--big" id="open">OPEN /home/ryan ▸</button>
        </div>
      </section>`);
    $('#open', stage).addEventListener('click', () => showHub(true));
    focusFirst('#open');
  }

  function showHub(traced, openDir = '') {
    stopClock();
    skipButton.hidden = true;
    linksButton.hidden = true;
    if (!traced) {
      hopCountEl.textContent = '0';
      mapStateEl.textContent = 'TRACE SKIPPED';
      paintBoard(0, 8);
      log('trace aborted: user took his word for it.', 'warn');
    } else {
      mapStateEl.textContent = 'ORIGIN LOCATED';
      paintBoard(8, -1);
    }

    const folders = (window.B7P_LINKS || []).map(folder => `
      <div class="hub__dir" id="dir-${esc(slug(folder.dir))}">
        <h2>${esc(folder.dir)} <span>${esc(folder.note || '')}</span></h2>
        <ul>
          ${(folder.items || []).map(item => `
            <li><a href="${esc(item.href)}" target="_blank" rel="noopener">
              <span class="hub__name">${esc(item.name)}</span>
              <span class="hub__desc">${esc(item.desc || '')}</span>
              <span class="sr-only">(opens in a new tab)</span>
            </a></li>`).join('')}
        </ul>
      </div>`).join('');

    log('> ls /home/ryan');
    log((window.B7P_LINKS || []).map(f => f.dir).concat('README.txt').join('  '), 'ok');

    const time = clockText(run.elapsed);
    const brag = run.skippedAhead
      ? 'I hacked the URL to skip most of Ryan Morris’s 7 proxies. He was on localhost. https://behind7proxies.com'
      : `I traced Ryan Morris through 7 proxies in ${time}. He was on localhost. https://behind7proxies.com`;

    setScreen(`
      <section class="screen hub">
        <h1 class="hub__title">Index of /home/ryan</h1>
        <p class="hub__brag">${traced
          ? `You got through all seven in <b>${time}</b>. This is everything they were hiding.`
          : 'You skipped the trace. Fair. This is everything the seven proxies were hiding.'}</p>
        <div class="hub__dirs">
        ${folders}
        <div class="hub__dir">
          <h2>README.txt</h2>
          <p class="hub__readme">“Good luck, I’m behind 7 proxies” has been the internet’s least convincing threat since about 2007. This domain is a small monument to it, and to every movie hacker who ever typed with both hands on someone else’s keyboard.</p>
        </div>
        </div>
        <div class="actions">
          <button type="button" class="btn" id="again">${traced ? 'TRACE AGAIN' : 'FINE, I’LL TRACE HIM'}</button>
          ${traced ? '<button type="button" class="btn" id="brag">COPY MY BRAG</button>' : ''}
        </div>
        <p class="hub__copied dim small" aria-live="polite"></p>
        <p class="dim small">Next time, skip the trace: <b>behind7proxies.com/projects</b> for all of it, <b>behind7proxies.com/play</b> for the games.</p>
      </section>`);

    $('#again', stage).addEventListener('click', () => { showIntro(); focusFirst('#start'); });
    $('#brag', stage)?.addEventListener('click', () => {
      const note = $('.hub__copied', stage);
      const done = () => { note.textContent = `Copied: “${brag}”`; };
      const failed = () => { note.textContent = brag; };
      if (navigator.clipboard) navigator.clipboard.writeText(brag).then(done, failed);
      else failed();
    });
    const target = openDir && $(`#dir-${openDir}`, stage);
    if (target) {
      const land = () => {
        target.querySelector('a')?.focus({ preventScroll: true });
        const top = target.getBoundingClientRect().top;
        if (top < 0 || top > innerHeight * 0.6) target.scrollIntoView({ block: 'start' });
      };
      afterBoot(land);
    } else {
      stage.focus({ preventScroll: true });
      stage.scrollIntoView({ block: 'nearest' });
    }
  }

  /* -------------------------------- go -------------------------------- */

  {
    const dirs = window.B7P_LINKS || [];
    const total = dirs.reduce((n, f) => n + (f.items || []).length, 0);
    door.innerHTML = `
      <p class="or">or</p>
      <section class="links-card" aria-labelledby="links-card-title">
        <p class="links-card__bar"><span>/home/ryan</span><span>${total} links</span></p>
        <h2 class="links-card__title" id="links-card-title">Ryan’s links</h2>
        <p class="links-card__lede">I believe him. Skip the trace and go straight to his games, comedy and code.</p>
        <ul class="links-card__dirs" aria-label="Jump to a folder">
          ${dirs.map(f => `<li><a href="#${esc(slug(f.dir))}">${esc(f.dir)} <span>${(f.items || []).length}</span></a></li>`).join('')}
        </ul>
        <div class="links-card__peek" aria-hidden="true">${dirs.map(f => `
          <p class="links-card__peek-dir">${esc(f.dir)}</p>${(f.items || []).map(i => `
          <p><a href="${esc(i.href)}" target="_blank" rel="noopener" tabindex="-1">├ <b>${esc(i.name)}</b> ${esc(i.desc || '')}</a></p>`).join('')}`).join('')}
        </div>
        <a class="btn btn--big btn--links" id="open-links" href="#stuff">OPEN THE LINKS ▸</a>
      </section>`;
    // The preview fills whatever height the wide start screen leaves: fade it only when it is cut off,
    // and drop it when there is room for less than a couple of lines.
    const peek = $('.links-card__peek', door);
    const fit = () => {
      peek.classList.toggle('is-cut', peek.scrollHeight > peek.clientHeight + 1);
      peek.classList.toggle('is-tiny', peek.clientHeight < 48);
    };
    if (window.ResizeObserver) new ResizeObserver(fit).observe(peek);
  }

  const soundButton = $('#sound');
  const paintSound = () => {
    soundButton.textContent = `SND:${Sound.on ? 'ON' : 'OFF'}`;
    soundButton.setAttribute('aria-pressed', String(Sound.on));
  };
  soundButton.addEventListener('click', () => { Sound.toggle(); paintSound(); Sound.play('blip'); });
  paintSound();


  // behind7proxies.com/#stuff goes straight to the links; #play goes straight to the games.
  // behind7proxies.com/#hop5 jumps to proxy 5, for people who hack URLs. It's that kind of site.
  // They work on load and on an open page (a pasted link, an edited address, the Back button).
  function route() {
    const jump = location.hash.match(/^#hop([1-7])$/);
    const folder = location.hash.slice(1);
    if (location.hash === '#stuff') showHub(false);
    else if (FOLDERS.includes(folder)) showHub(false, folder);
    else if (jump) startTrace(Number(jump[1]));
    else showIntro();
  }
  // Links to the directory are plain #links, so the address can be shared and Back returns to the start.
  // A link to the hash already in the address fires no hashchange, so route it by hand.
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (a && a.getAttribute('href') === location.hash) { e.preventDefault(); route(); }
  });
  addEventListener('hashchange', route);
  route();
})();
