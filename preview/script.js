/* ==========================================================================
   Syed Nabil Kabir — "Lamplight & Signal"
   Vanilla JS · GSAP + ScrollTrigger + Lenis
   ========================================================================== */
(() => {
  'use strict';

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const isMobile = () => matchMedia('(max-width: 767px)').matches;
  const conn = navigator.connection || {};
  // Only skip heavy media for Data Saver or true 2G: '3g' estimates are common on perfectly usable connections
  const saveData = !!conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '');
  const hasGSAP = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';

  let lenis = null;
  let ctaTrigger = null;

  /* ------------------------------------------------------------------------
     Utilities
     ------------------------------------------------------------------------ */
  function splitText(el) {
    if (el.dataset.splitDone) return;
    const mode = el.dataset.split;
    const label = el.textContent.replace(/\s+/g, ' ').trim();
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = label;
    const wrap = document.createElement('span');
    wrap.setAttribute('aria-hidden', 'true');
    while (el.firstChild) wrap.appendChild(el.firstChild);
    splitNode(wrap, mode);
    el.append(sr, wrap);
    el.dataset.splitDone = '1';
  }

  function splitNode(node, mode) {
    Array.from(node.childNodes).forEach((child) => {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
          const word = document.createElement('span');
          word.className = 'split-word split-mask';
          if (mode === 'chars') {
            for (const ch of part) {
              const c = document.createElement('span');
              c.className = 'split-char';
              c.textContent = ch;
              word.appendChild(c);
            }
          } else {
            const w = document.createElement('span');
            w.className = 'split-char';
            w.textContent = part;
            word.appendChild(w);
          }
          frag.appendChild(word);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === 1) {
        splitNode(child, mode);
      }
    });
  }

  const units = (el) => $$('.split-char', el);

  function toast(msg) {
    const t = $('.toast');
    t.textContent = msg;
    t.classList.add('is-visible');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('is-visible'), 2200);
  }

  /* ------------------------------------------------------------------------
     Always-on basics (work without GSAP)
     ------------------------------------------------------------------------ */
  function initCopy() {
    $$('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const text = btn.dataset.copy;
        try {
          await navigator.clipboard.writeText(text);
        } catch (e) {
          const ta = document.createElement('textarea');
          ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select();
          try { document.execCommand('copy'); } catch (err) { /* ignore */ }
          ta.remove();
        }
        toast('Email copied');
      });
    });
  }

  // Film grain: one small noise tile rendered once, tiled and jittered by CSS
  function initGrain() {
    try {
      const size = 160;
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(size, size);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() * 255;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = Math.random() * 200;
      }
      ctx.putImageData(img, 0, 0);
      document.documentElement.style.setProperty('--grain-img', `url(${c.toDataURL('image/png')})`);
    } catch (e) { /* grain is decorative */ }
  }

  function initClock() {
    const el = $('.footer__time');
    if (!el) return;
    const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit' });
    const tick = () => { el.textContent = fmt.format(new Date()); };
    tick();
    setInterval(tick, 30000);
  }

  function initMenu() {
    const burger = $('.header__burger');
    const menu = $('#menu');
    const links = $$('a', menu);
    const open = (state) => {
      burger.setAttribute('aria-expanded', String(state));
      menu.classList.toggle('is-open', state);
      document.body.style.overflow = state ? 'hidden' : '';
      if (lenis) state ? lenis.stop() : lenis.start();
      if (state) {
        $('.header').classList.remove('is-hidden');
        if (hasGSAP && !reduceMotion) {
          gsap.fromTo(links, { yPercent: 60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: .9, ease: 'expo.out', stagger: .06, delay: .1 });
        }
        setTimeout(() => links[0].focus(), 50);
      }
    };
    burger.addEventListener('click', () => open(burger.getAttribute('aria-expanded') !== 'true'));
    document.addEventListener('keydown', (e) => {
      if (!menu.classList.contains('is-open')) return;
      if (e.key === 'Escape') { open(false); burger.focus(); }
      if (e.key === 'Tab') {
        const items = [burger, ...links];
        const i = items.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); items[items.length - 1].focus(); }
        else if (!e.shiftKey && i === items.length - 1) { e.preventDefault(); items[0].focus(); }
      }
    });
    initMenu.close = () => { if (menu.classList.contains('is-open')) open(false); };
  }

  function initAnchors() {
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute('href');
      if (id === '#' || id === '#main') return;
      const target = $(id);
      if (!target) return;
      e.preventDefault();
      if (initMenu.close) initMenu.close();
      let dest = id === '#top' ? 0 : target;
      // Land on the assembled CTA rather than the start of its pin
      if (id === '#contact' && ctaTrigger) {
        dest = ctaTrigger.start + (ctaTrigger.end - ctaTrigger.start) * 0.98;
      }
      if (lenis) lenis.scrollTo(dest, { duration: 1.6, easing: (t) => 1 - Math.pow(1 - t, 4) });
      else if (typeof dest === 'number') window.scrollTo({ top: dest, behavior: reduceMotion ? 'auto' : 'smooth' });
      else dest.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  }

  /* ------------------------------------------------------------------------
     Mini charts (case files)
     ------------------------------------------------------------------------ */
  function chartSVG(type) {
    const defs = '<defs><linearGradient id="mcGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5CC6E8" stop-opacity=".55"/><stop offset="1" stop-color="#5CC6E8" stop-opacity="0"/></linearGradient></defs>';
    const grid = [40, 80, 120, 160].map((y) => `<line class="mc-grid" x1="0" x2="320" y1="${y}" y2="${y}"/>`).join('');
    let body = '';
    if (type === 'drop') {
      const vals = [240, 180, 120, 60, 20];
      const bars = vals.map((v, i) => {
        const h = (v / 240) * 130; const x = 24 + i * 60;
        return `<rect class="mc-bar${i === vals.length - 1 ? ' mc-bar--hot' : ''}" x="${x}" y="${170 - h}" width="36" height="${h}" rx="3"/>`;
      }).join('');
      const pts = vals.map((v, i) => `${42 + i * 60},${170 - (v / 240) * 130 - 8}`).join(' ');
      body = `${bars}<polyline class="mc-line mc-line--amber" points="${pts}"/>
        <text class="mc-text" x="24" y="190">4 HRS</text><text class="mc-text mc-text--amber" x="264" y="190">20 MIN</text>`;
    } else if (type === 'aging') {
      const vals = [30, 38, 52, 80, 110, 140, 158];
      const pts = vals.map((v, i) => `${10 + i * 50},${v}`);
      body = `<path class="mc-area" d="M${pts.join(' L')} L310,170 L10,170 Z"/>
        <polyline class="mc-line" points="${pts.join(' ')}"/>
        <circle class="mc-dot" cx="310" cy="158" r="5"/>
        <text class="mc-text" x="10" y="190">AT-RISK STOCK</text><text class="mc-text mc-text--amber" x="200" y="146">$100K PROTECTED</text>`;
    } else if (type === 'margin') {
      const vals = [-5, -4.6, -3.8, -2.5, -1, .6, 1.4, 2];
      const y = (v) => 100 - v * 13;
      const pts = vals.map((v, i) => `${14 + i * 42},${y(v)}`).join(' ');
      body = `<line class="mc-axis" x1="0" x2="320" y1="100" y2="100"/>
        <polyline class="mc-line mc-line--amber" points="${pts}"/>
        <circle class="mc-node" cx="14" cy="${y(-5)}" r="5"/><circle class="mc-dot" cx="308" cy="${y(2)}" r="5"/>
        <text class="mc-text" x="286" y="94">0%</text><text class="mc-text" x="24" y="${y(-5) + 4}">−5%</text>
        <text class="mc-text mc-text--amber" x="272" y="${y(2) - 12}">+2%</text>`;
    } else {
      const markets = ['BD', 'PK', 'LK', 'NP', 'MM'];
      body = markets.map((m, i) => {
        const ny = 22 + i * 38;
        return `<path class="mc-line" d="M60,${ny} C160,${ny} 170,100 250,100"/>
          <circle class="mc-node" cx="52" cy="${ny}" r="7"/><text class="mc-text" x="18" y="${ny + 4}">${m}</text>`;
      }).join('') + `<circle class="mc-hub" cx="258" cy="100" r="11"/><text class="mc-text mc-text--amber" x="276" y="104">WBR</text>`;
    }
    return `<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid meet">${defs}${grid}${body}</svg>`;
  }

  function drawLines(container) {
    if (!hasGSAP || reduceMotion) return;
    $$('.mc-line', container).forEach((p) => {
      const len = p.getTotalLength ? p.getTotalLength() : 400;
      gsap.fromTo(p, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1.4, ease: 'power3.out' });
    });
    gsap.fromTo($$('.mc-bar, .mc-dot, .mc-hub, .mc-node', container),
      { scale: 0, transformOrigin: '50% 100%' },
      { scale: 1, duration: .8, ease: 'expo.out', stagger: .05 });
  }

  // A case with data-shot shows that screenshot instead of a drawn mini chart
  const caseVisual = (c) => c.dataset.shot
    ? `<img src="${c.dataset.shot}" alt="" loading="lazy" decoding="async">`
    : chartSVG(c.dataset.chart);

  function initCases() {
    const cases = $$('.case');
    cases.forEach((c) => {
      if (!c.dataset.shot) $('.case__chart', c).innerHTML = chartSVG(c.dataset.chart);
      const row = $('.case__row', c);
      row.dataset.cursorLabel = 'View';
      row.addEventListener('click', () => {
        const open = !c.classList.contains('is-open');
        c.classList.toggle('is-open', open);
        row.setAttribute('aria-expanded', String(open));
        if (open) drawLines($('.case__chart', c));
        if (hasGSAP) setTimeout(() => ScrollTrigger.refresh(), 850);
      });
    });

    // Cursor-following preview (desktop)
    const preview = $('.case-preview');
    if (!finePointer || !hasGSAP || !preview) return;
    const inner = $('.case-preview__inner', preview);
    const xTo = gsap.quickTo(preview, 'x', { duration: .6, ease: 'power3' });
    const yTo = gsap.quickTo(preview, 'y', { duration: .6, ease: 'power3' });
    let current = null;   // case whose chart is loaded in the card
    let shown = null;     // case the card is currently shown for
    let px = -1, py = -1; // last known pointer position

    const show = (c) => {
      if (shown === c) return;
      shown = c;
      if (current !== c) { inner.innerHTML = caseVisual(c); drawLines(inner); current = c; }
      gsap.to(preview, { opacity: 1, scale: 1, duration: .5, ease: 'expo.out', overwrite: 'auto' });
    };
    const hide = () => {
      if (!shown) return;
      shown = null;
      gsap.to(preview, { opacity: 0, scale: .6, duration: .35, ease: 'power3.out', overwrite: 'auto' });
    };
    // Decide from what is actually under the pointer. Hover events alone miss the
    // case where the page scrolls under a still mouse (no "leave" event fires),
    // which used to leave the card stuck on screen in other sections.
    const update = () => {
      const el = px < 0 ? null : document.elementFromPoint(px, py);
      const c = el && el.closest('.case__row') ? el.closest('.case') : null;
      if (c && !c.classList.contains('is-open')) show(c); else hide();
    };

    window.addEventListener('pointermove', (e) => {
      px = e.clientX; py = e.clientY;
      xTo(px); yTo(py);
      update();
    }, { passive: true });
    window.addEventListener('scroll', update, { passive: true }); // Lenis drives native scroll, so this fires either way
    document.addEventListener('pointerleave', () => { px = py = -1; hide(); });
    cases.forEach((c) => $('.case__row', c).addEventListener('click', () => setTimeout(update, 0)));
  }

  /* ------------------------------------------------------------------------
     Procedural canvas fields (video fallbacks)
     ------------------------------------------------------------------------ */
  const TEAL = [92, 198, 232];
  const AMBER = [242, 179, 91];
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  class Field {
    constructor(canvas) {
      this.c = canvas;
      this.ctx = canvas.getContext('2d');
      this.mode = canvas.dataset.mode;
      this.progress = 0;
      this.t = Math.random() * 100;
      this.visible = false;
      this.resize();
      new ResizeObserver(() => this.resize()).observe(canvas);
      new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; }, { rootMargin: '10% 0px' }).observe(canvas);
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.w = this.c.clientWidth;
      this.h = this.c.clientHeight;
      if (!this.w || !this.h) return;
      this.c.width = Math.round(this.w * dpr);
      this.c.height = Math.round(this.h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.setup();
    }

    setup() {
      const { w, h } = this;
      const mobile = w < 768;
      if (this.mode === 'bars') {
        this.setupBars();
      } else if (this.mode === 'trend') {
        this.setupTrend();
      } else if (this.mode === 'motes') {
        const n = mobile ? 50 : 120;
        // Where the trend line forms, chosen by screen shape so it stays clear of faces:
        // landscape rises through the sunset window; portrait (phones, upright tablets)
        // arcs over the wall above Nabil's head.
        const portrait = h > w;
        this.pts = Array.from({ length: n }, (_, i) => {
          const f = i / (n - 1);
          const tx = w * (portrait ? .30 + f * .63 : .62 + f * .31);
          const trend = Math.pow(f, 1.4) + Math.sin(f * 9) * .05;
          const ty = h * (portrait ? .20 - trend * .10 : .45 - trend * .29);
          return {
            x: Math.random() * w, y: Math.random() * h,
            vx: (Math.random() - .5) * .25, vy: -(.15 + Math.random() * .45),
            r: .6 + Math.random() * 1.8, amber: Math.random() < .22, tx, ty,
            ph: Math.random() * Math.PI * 2,
          };
        });
      } else if (this.mode === 'charts') {
        const n = mobile ? 4 : 7;
        this.panels = Array.from({ length: n }, (_, i) => ({
          x: (i / n) * w * 1.6 + Math.random() * 80,
          y: h * (.14 + Math.random() * .6),
          pw: (mobile ? 140 : 200) + Math.random() * 120,
          ph: (mobile ? 90 : 120) + Math.random() * 70,
          depth: .35 + Math.random() * .9,
          kind: i % 3,
          seed: Math.random() * 10,
          hot: i === 2 || i === 5,
        }));
      } else if (this.mode === 'corridor') {
        this.screens = Array.from({ length: 14 }, (_, i) => ({ z: 1 + i * .6, seed: Math.random() * 10 }));
      }
    }

    frame(dt) {
      if (!this.visible || !this.w) return;
      this.t += dt / 1000;
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.w, this.h);
      if (this.mode === 'motes') this.drawMotes();
      else if (this.mode === 'bars') this.drawBars();
      else if (this.mode === 'trend') this.drawTrend();
      else if (this.mode === 'charts') this.drawCharts();
      else this.drawCorridor();
    }

    drawMotes() {
      const { ctx, w, h, pts } = this;
      // data-form="off" keeps the motes drifting without forming the chart.
      const k = this.c.dataset.form === 'off' ? 0 : smooth(.08, .72, this.progress);
      ctx.globalCompositeOperation = 'lighter';
      const pos = pts.map((p) => {
        p.x += p.vx; p.y += p.vy;
        if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
        if (p.x < -10) p.x = w + 10; else if (p.x > w + 10) p.x = -10;
        const x = p.x + (p.tx - p.x) * k;
        const y = p.y + (p.ty - p.y) * k;
        return [x, y];
      });
      if (k > .25) {
        ctx.beginPath();
        pos.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.strokeStyle = rgba(TEAL, (k - .25) * .6);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      pts.forEach((p, i) => {
        const [x, y] = pos[i];
        const tw = .55 + Math.sin(this.t * 2 + p.ph) * .35;
        const col = p.amber ? AMBER : TEAL;
        ctx.fillStyle = rgba(col, .08 * tw);
        ctx.beginPath(); ctx.arc(x, y, p.r * 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(col, .85 * tw);
        ctx.beginPath(); ctx.arc(x, y, p.r, 0, Math.PI * 2); ctx.fill();
      });
      if (k > .6) {
        const [ex, ey] = pos[pos.length - 1];
        const a = (k - .6) / .4;
        const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, 60);
        g.addColorStop(0, rgba(AMBER, .7 * a)); g.addColorStop(1, rgba(AMBER, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ex, ey, 60, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(AMBER, a); ctx.beginPath(); ctx.arc(ex, ey, 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // Mission section: particles settle into a bar chart in the open space next to
    // (desktop) or below (phones) the statement. The area is measured from the text
    // itself so it adapts to any screen and font size.
    barsRegion() {
      const st = $('.mission__statement');
      const body = $('.mission__body');
      const inner = $('.mission__inner');
      if (!st || !body || !inner) return null;
      const cr = this.c.getBoundingClientRect();
      const sr = st.getBoundingClientRect();
      const ir = inner.getBoundingClientRect();
      const bodyTop = body.getBoundingClientRect().top - (gsap.getProperty(body, 'y') || 0);
      if (this.w >= 768) {
        let right = sr.left;
        $$('.split-word', st).forEach((wd) => { right = Math.max(right, wd.getBoundingClientRect().right); });
        const x1 = ir.right - cr.left;
        const x0 = Math.max(right - cr.left + this.w * .05, x1 - 440);
        const r = { x0, x1, y0: sr.top - cr.top + sr.height * .06, y1: sr.bottom - cr.top - sr.height * .04 };
        return r.x1 - r.x0 >= 170 && r.y1 - r.y0 >= 140 ? r : null;
      }
      const r = { x0: ir.left - cr.left + 4, x1: ir.right - cr.left - 4, y0: sr.bottom - cr.top + 28, y1: bodyTop - cr.top - 28 };
      return r.y1 - r.y0 >= 90 ? r : null;
    }

    setupBars() {
      const { w, h } = this;
      const reg = this.region = this.barsRegion();
      const heights = [.34, .47, .42, .6, .68, .82, 1];
      const n = heights.length;
      this.bars = [];
      const targets = [];
      if (reg) {
        const bw = (reg.x1 - reg.x0) / (n + (n - 1) * .45);
        const sp = Math.min(9, Math.max(5, bw / 4));
        const cols = Math.max(2, Math.round(bw / sp));
        const maxH = reg.y1 - reg.y0;
        heights.forEach((hf, b) => {
          const bx = reg.x0 + b * bw * 1.45;
          const bh = maxH * hf;
          const hot = b === n - 1;
          this.bars.push({ x: bx, y: reg.y1 - bh, w: bw, h: bh, hot });
          const rows = Math.max(1, Math.floor(bh / sp));
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              // bottom rows land first so the bars grow upward
              targets.push({ tx: bx + (c + .5) * (bw / cols), ty: reg.y1 - (r + .5) * (bh / rows), hot, d: (r / rows) * .45 + Math.random() * .08 });
            }
          }
        });
      }
      // A few extra free-floating motes keep the drift lively before the chart forms
      const extra = w < 768 ? 30 : 60;
      for (let i = 0; i < extra; i++) targets.push({ tx: null });
      this.pts = targets.map((t) => ({
        ...t,
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - .5) * .3, vy: (Math.random() - .5) * .3 - .1,
        r: .8 + Math.random() * 1.2, ph: Math.random() * Math.PI * 2,
        amber: t.hot || Math.random() < .12,
      }));
    }

    drawBars() {
      const { ctx, w, h, pts, bars, region: reg } = this;
      const k = smooth(.12, .82, this.progress);
      ctx.globalCompositeOperation = 'lighter';
      if (reg && k > .35) {
        const a = (k - .35) / .65;
        bars.forEach((b) => { ctx.fillStyle = rgba(b.hot ? AMBER : TEAL, .08 * a); ctx.fillRect(b.x, b.y, b.w, b.h); });
        ctx.strokeStyle = rgba(TEAL, .4 * a);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(reg.x0 - 6, reg.y1 + 5); ctx.lineTo(reg.x1 + 6, reg.y1 + 5); ctx.stroke();
      }
      pts.forEach((p) => {
        p.x += p.vx; p.y += p.vy;
        if (p.y < -10) p.y = h + 10; else if (p.y > h + 10) p.y = -10;
        if (p.x < -10) p.x = w + 10; else if (p.x > w + 10) p.x = -10;
        const kp = p.tx === null || !reg ? 0 : smooth(p.d, p.d + .55, k);
        const x = kp ? p.x + (p.tx - p.x) * kp : p.x;
        const y = kp ? p.y + (p.ty - p.y) * kp : p.y;
        const tw = .55 + Math.sin(this.t * 2 + p.ph) * .35;
        const col = p.amber ? AMBER : TEAL;
        const s = p.r * (1 + kp * .4);
        ctx.fillStyle = rgba(col, (.45 + .45 * kp) * (kp > .9 ? 1 : tw));
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
      });
      if (reg && k > .65) {
        const hot = bars[bars.length - 1];
        const a = (k - .65) / .35;
        const cx = hot.x + hot.w / 2, cy = hot.y - 4;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 70);
        g.addColorStop(0, rgba(AMBER, .55 * a)); g.addColorStop(1, rgba(AMBER, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 70, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // Hero: particles settle into a dot matrix area chart in the open space left of the
    // coded dashboard, above "to decisions.". Measured from layout boxes (not transforms),
    // so it fits any screen; desktop with the intro clip only.
    trendRegion() {
      const hero = this.c.closest('.hero');
      const dash = hero && $('.hero__dash', hero);
      const content = hero && $('.hero__content', hero);
      const signal = hero && $('.hero__line--signal', hero);
      if (!dash || !content || !signal || this.w < 768 || !dash.offsetWidth) return null;
      // "to decisions." grows 12% from its bottom left and rises 10% while the dashboard builds
      const signalTop = content.offsetTop + signal.offsetTop - signal.offsetHeight * .22;
      const r = {
        x0: content.offsetLeft + 6,
        x1: dash.offsetLeft - Math.max(36, this.w * .035),
        y0: dash.offsetTop + dash.offsetHeight * .12,
        y1: Math.min(dash.offsetTop + dash.offsetHeight, signalTop - 24),
      };
      r.x1 = Math.min(r.x1, r.x0 + (r.y1 - r.y0) * 2.2); // keep the curve's shape on very wide screens
      return r.x1 - r.x0 >= 200 && r.y1 - r.y0 >= 120 ? r : null;
    }

    setupTrend() {
      const { h } = this;
      const reg = this.region = this.trendRegion();
      this.pts = [];
      this.curve = [];
      if (!reg) return;
      const W = reg.x1 - reg.x0, H = reg.y1 - reg.y0;
      const val = (u) => Math.min(1, Math.max(.08, .16 + .74 * Math.pow(u, 1.35) + .05 * Math.sin(u * 9.5) * (1 - u * .4)));
      const sp = Math.min(9, Math.max(6, W / 60));
      const cols = Math.floor(W / sp);
      const targets = [];
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const x = reg.x0 + u * W;
        const top = reg.y1 - H * val(u);
        this.curve.push([x, top]);
        const rows = Math.max(1, Math.floor((reg.y1 - top) / sp));
        for (let r = 0; r < rows; r++) {
          // the area thins toward the baseline, so it reads as a soft glow under the line
          const depth = (r + 1) / rows;
          if (Math.random() > .22 + .78 * depth * depth) continue;
          targets.push({ tx: x, ty: reg.y1 - (r + .5) * sp, hot: u > .86, d: u * .3 + depth * .1 + Math.random() * .04 });
        }
      }
      // the line itself: a dense run of brighter particles drawn left to right
      const n = Math.round(W / 3);
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        targets.push({ tx: reg.x0 + u * W, ty: reg.y1 - H * val(u), hot: u > .86, d: u * .3 + .08, line: true });
      }
      for (let i = 0; i < 40; i++) targets.push({ tx: null });
      // loose particles drift only over the left side, never across the dashboard
      this.band = reg.x1 + 60;
      this.pts = targets.map((t) => ({
        ...t,
        x: Math.random() * this.band, y: Math.random() * h,
        vx: (Math.random() - .5) * .3, vy: (Math.random() - .5) * .3 - .1,
        r: t.line ? 1.4 + Math.random() * .6 : .8 + Math.random() * 1.1, ph: Math.random() * Math.PI * 2,
        amber: t.hot || (!t.line && Math.random() < .08),
      }));
    }

    drawTrend() {
      const { ctx, h, pts, region: reg, curve } = this;
      if (!reg) return;
      const k = smooth(.05, .85, this.progress);
      ctx.globalCompositeOperation = 'lighter';
      if (k > .3) {
        const a = (k - .3) / .7;
        ctx.lineWidth = 1;
        ctx.strokeStyle = rgba(TEAL, .07 * a);
        ctx.beginPath();
        [.25, .5, .75].forEach((f) => { const y = reg.y0 + (reg.y1 - reg.y0) * f; ctx.moveTo(reg.x0, y); ctx.lineTo(reg.x1, y); });
        ctx.stroke();
        ctx.strokeStyle = rgba(TEAL, .4 * a);
        ctx.beginPath(); ctx.moveTo(reg.x0 - 6, reg.y1 + 5); ctx.lineTo(reg.x1 + 6, reg.y1 + 5); ctx.stroke();
      }
      const drawn = Math.floor(curve.length * smooth(.25, .95, k));
      if (drawn > 1) {
        ctx.beginPath();
        curve.slice(0, drawn).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.strokeStyle = rgba(TEAL, .35 * Math.min(1, (k - .25) / .4));
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      pts.forEach((p) => {
        p.x += p.vx; p.y += p.vy;
        if (p.y < -10) p.y = h + 10; else if (p.y > h + 10) p.y = -10;
        if (p.x < -10) p.x = this.band; else if (p.x > this.band) p.x = -10;
        const kp = p.tx === null ? 0 : smooth(p.d, p.d + .5, k);
        const x = kp ? p.x + (p.tx - p.x) * kp : p.x;
        const y = kp ? p.y + (p.ty - p.y) * kp : p.y;
        const tw = .55 + Math.sin(this.t * 2 + p.ph) * .35;
        const col = p.amber ? AMBER : TEAL;
        const s = p.r * (1 + kp * (p.line ? .6 : .3));
        ctx.fillStyle = rgba(col, (.4 + (p.line ? .55 : .4) * kp) * (kp > .9 ? 1 : tw));
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
      });
      if (k > .7) {
        const a = (k - .7) / .3;
        const [cx, cy] = curve[curve.length - 1];
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 70);
        g.addColorStop(0, rgba(AMBER, .55 * a)); g.addColorStop(1, rgba(AMBER, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 70, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(AMBER, a); ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    drawCharts() {
      const { ctx, w, h } = this;
      // Grid
      ctx.strokeStyle = 'rgba(92,198,232,.05)';
      ctx.lineWidth = 1;
      const step = 64;
      const off = (this.progress * 400) % step;
      ctx.beginPath();
      for (let x = -off; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
      for (let y = 0; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
      ctx.stroke();

      // Flowing background series
      ctx.globalCompositeOperation = 'lighter';
      [[TEAL, .22, .72, 1], [TEAL, .12, .5, 1.7], [AMBER, .28, .82, .6]].forEach(([col, a, base, f], s) => {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 12) {
          const u = x / w;
          const y = h * base - Math.sin(u * 6 * f + this.t * .5 + s) * 26 - Math.sin(u * 17 + this.t * .9) * 8 - u * h * .12 * (1 + this.progress);
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.strokeStyle = rgba(col, a);
        ctx.lineWidth = s === 2 ? 1.6 : 1.1;
        ctx.stroke();
      });

      // Floating holographic panels
      this.panels.forEach((p) => {
        const span = w * 1.8;
        let x = ((p.x - this.progress * w * 1.2 * p.depth - this.t * 6 * p.depth) % span + span) % span - w * .3;
        const y = p.y + Math.sin(this.t * .6 + p.seed) * 8;
        const s = .6 + p.depth * .5;
        const pw = p.pw * s; const ph = p.ph * s;
        const col = p.hot ? AMBER : TEAL;
        const alpha = .25 + p.depth * .35;
        ctx.fillStyle = rgba(col, .035 * alpha * 2);
        ctx.strokeStyle = rgba(col, .35 * alpha);
        ctx.lineWidth = 1;
        ctx.fillRect(x, y, pw, ph);
        ctx.strokeRect(x + .5, y + .5, pw, ph);
        // header ticks
        ctx.fillStyle = rgba(col, .5 * alpha);
        ctx.fillRect(x + 10, y + 10, pw * .3, 2);
        ctx.fillRect(x + 10, y + 16, pw * .18, 2);
        const ix = x + 10, iy = y + 28, iw = pw - 20, ih = ph - 38;
        if (p.kind === 0) {
          const n = 7;
          for (let i = 0; i < n; i++) {
            const v = .3 + .7 * Math.abs(Math.sin(i * 1.3 + p.seed + this.t * .4));
            ctx.fillStyle = rgba(col, (.25 + (i === n - 1 ? .5 : 0)) * alpha * 1.6);
            ctx.fillRect(ix + i * (iw / n) + 2, iy + ih * (1 - v), iw / n - 5, ih * v);
          }
        } else if (p.kind === 1) {
          ctx.beginPath();
          for (let i = 0; i <= 20; i++) {
            const u = i / 20;
            const yy = iy + ih * (.8 - u * .55 - Math.sin(u * 8 + p.seed + this.t * .7) * .12);
            i ? ctx.lineTo(ix + u * iw, yy) : ctx.moveTo(ix, yy);
          }
          ctx.strokeStyle = rgba(col, .8 * alpha);
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else {
          const cx = ix + iw / 2, cy = iy + ih / 2, r = Math.min(iw, ih) * .4;
          ctx.lineWidth = 5;
          ctx.strokeStyle = rgba(col, .18 * alpha);
          ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = rgba(col, .8 * alpha);
          ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (.55 + .3 * Math.sin(this.t * .5 + p.seed))); ctx.stroke();
        }
      });
      ctx.globalCompositeOperation = 'source-over';
    }

    drawCorridor() {
      const { ctx, w, h } = this;
      const cx = w / 2, cy = h * .48;
      // Amber light at the end of the corridor
      const glowR = Math.max(w, h) * .35;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowR);
      g.addColorStop(0, rgba(AMBER, .55 + this.progress * .25));
      g.addColorStop(.12, rgba(AMBER, .18));
      g.addColorStop(1, rgba(AMBER, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Perspective rails
      ctx.strokeStyle = 'rgba(92,198,232,.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      [[0, 0], [w, 0], [0, h], [w, h], [0, h * .78], [w, h * .78], [0, h * .2], [w, h * .2]].forEach(([x, y]) => { ctx.moveTo(cx, cy); ctx.lineTo(x, y); });
      ctx.stroke();

      // Screens moving toward the viewer
      ctx.globalCompositeOperation = 'lighter';
      const speed = .25 + this.progress * .6;
      const zMax = 1 + this.screens.length * .6;
      const sorted = this.screens.map((s) => {
        s.z -= speed * .016;
        if (s.z < .35) { s.z += zMax - .35; s.seed = Math.random() * 10; }
        return s;
      }).sort((a, b) => b.z - a.z);
      sorted.forEach((s) => {
        const sc = 1 / s.z;
        const a = Math.min(1, sc * .9) * Math.min(1, (zMax - s.z) / 2);
        [-1, 1].forEach((side) => {
          const xNear = cx + side * w * .62 * sc;
          const xFar = cx + side * w * .62 * (1 / (s.z + .45));
          const top = cy - h * .42 * sc, bot = cy + h * .3 * sc;
          const topF = cy - h * .42 / (s.z + .45), botF = cy + h * .3 / (s.z + .45);
          ctx.beginPath();
          ctx.moveTo(xNear, top); ctx.lineTo(xFar, topF); ctx.lineTo(xFar, botF); ctx.lineTo(xNear, bot); ctx.closePath();
          const hot = s.seed > 8.6;
          ctx.fillStyle = rgba(hot ? AMBER : TEAL, .05 * a);
          ctx.fill();
          ctx.strokeStyle = rgba(hot ? AMBER : TEAL, .35 * a);
          ctx.stroke();
          // chart line inside the screen
          ctx.beginPath();
          for (let i = 0; i <= 10; i++) {
            const u = i / 10;
            const x = xNear + (xFar - xNear) * u;
            const t0 = top + (topF - top) * u, b0 = bot + (botF - bot) * u;
            const y = b0 - (b0 - t0) * (.3 + .4 * Math.abs(Math.sin(u * 5 + s.seed + this.t)));
            i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          }
          ctx.strokeStyle = rgba(hot ? AMBER : TEAL, .6 * a);
          ctx.stroke();
        });
      });
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  const fields = new Map();
  function initFields() {
    // Only reserve room for the mission chart when it will actually be drawn
    // (no gap for reduced-motion visitors or if the libraries fail to load)
    const bars = $('canvas.field[data-mode="bars"]');
    if (bars) bars.closest('section').classList.add('has-chart');
    $$('canvas.field').forEach((c) => fields.set(c.dataset.mode, new Field(c)));
    // Chart areas measured from text need re-measuring after fonts load or layout refreshes
    ScrollTrigger.addEventListener('refresh', () => fields.forEach((f) => { if (f.mode === 'bars' || f.mode === 'trend') f.resize(); }));
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(64, now - last); last = now;
      if (!document.hidden) fields.forEach((f) => f.frame(dt));
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  const setField = (mode, p) => { const f = fields.get(mode); if (f) f.progress = p; };

  /* ------------------------------------------------------------------------
     Scroll-scrubbed videos
     ------------------------------------------------------------------------ */
  function initScrubVideos() {
    const useVideo = !reduceMotion && !saveData;
    $$('.scrub-video').forEach((v, i) => {
      const section = v.closest('section');
      const ctrl = { target: 0, current: 0, ready: false, dur: 0, set(p) { this.target = p; } };
      v._scrub = ctrl;
      if (!useVideo) { v.remove(); return; }

      const load = () => {
        if (v.src) return;
        v.addEventListener('loadedmetadata', () => { ctrl.dur = v.duration || 0; }, { once: true });
        v.addEventListener('loadeddata', () => { ctrl.ready = true; v.pause(); section.classList.add('has-video'); }, { once: true });
        v.addEventListener('error', () => { ctrl.ready = false; v.remove(); }, { once: true });
        v.preload = 'auto';
        v.src = isMobile() && v.dataset.srcMobile ? v.dataset.srcMobile : v.dataset.src;
        v.load();
      };

      if (i === 0) load();
      else {
        const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { load(); io.disconnect(); } }, { rootMargin: '150% 0px' });
        io.observe(section);
      }

      gsap.ticker.add(() => {
        if (!ctrl.ready || !ctrl.dur || !v.isConnected) return;
        const t = ctrl.target * (ctrl.dur - .05);
        ctrl.current += (t - ctrl.current) * .12;
        if (Math.abs(v.currentTime - ctrl.current) > .01 && !v.seeking) v.currentTime = ctrl.current;
      });
    });
  }
  /* ------------------------------------------------------------------------
     Scroll-scrubbed image sequences
     Every frame of a clip is a small WebP drawn straight onto a canvas, so
     scrubbing never waits on video decoding (which made seeking feel laggy).
     Same controller API as the videos: el._scrub.set(progress 0–1).
     ------------------------------------------------------------------------ */
  function initScrubSequences() {
    $$('.scrub-seq').forEach((cv) => {
      if (saveData) { cv.remove(); return; } // data-saver: keep the still photo
      const section = cv.closest('section');
      const count = +cv.dataset.count;
      const pattern = isMobile() && cv.dataset.framesMobile ? cv.dataset.framesMobile : cv.dataset.frames;
      const url = (i) => pattern.replace('{i}', String(i).padStart(3, '0'));
      const frames = new Array(count);
      const ctx = cv.getContext('2d');
      const ctrl = { target: 0, drawn: -1, set(p) { this.target = p; } };
      cv._scrub = ctrl;

      // Never draw at more pixels than the frames actually have: extra resolution
      // adds GPU work on every frame without making the picture any sharper.
      const FRAME_W = +(isMobile() && cv.dataset.framesMobile ? cv.dataset.wMobile : cv.dataset.w) || 1280;
      const size = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const scale = Math.min(dpr, Math.max(1, (FRAME_W * 1.15) / cv.clientWidth));
        cv.width = Math.round(cv.clientWidth * scale);
        cv.height = Math.round(cv.clientHeight * scale);
        ctrl.drawn = -1;
      };
      // object-fit: cover, centred
      const draw = (img) => {
        const s = Math.max(cv.width / img.naturalWidth, cv.height / img.naturalHeight);
        const w = img.naturalWidth * s, h = img.naturalHeight * s;
        ctx.drawImage(img, (cv.width - w) / 2, (cv.height - h) / 2, w, h);
      };
      // Nearest frame that has finished loading (while the rest stream in)
      const nearest = (i) => {
        for (let d = 0; d < count; d++) {
          if (frames[i - d] && frames[i - d].complete && frames[i - d].naturalWidth) return i - d;
          if (frames[i + d] && frames[i + d].complete && frames[i + d].naturalWidth) return i + d;
        }
        return -1;
      };
      const load = (i) => new Promise((res) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          // Pre-decode in the background so the first draw of this frame doesn't stall.
          // Not awaited: browsers may postpone decoding in hidden tabs.
          img.decode().catch(() => {});
          res(img);
        };
        img.onerror = () => res(img);
        img.src = url(i);
        frames[i] = img;
      });

      size();
      new ResizeObserver(size).observe(cv);

      // Coarse to fine: every 16th frame first, then the gaps in between, so wherever the
      // visitor is in the clip a nearby frame is ready early instead of only the opening ones
      const order = [0, count - 1];
      for (let step = 16; step >= 1; step /= 2) {
        for (let i = 0; i < count; i += step) if (!order.includes(i)) order.push(i);
      }
      // First frame unlocks the section; the rest load a few at a time
      let started = false;
      const start = () => {
        if (started) return Promise.resolve();
        started = true;
        return load(0).then((first) => {
          if (!first.naturalWidth) { cv.remove(); return; }
          section.classList.add('has-video');
          cv.dataset.ready = '1';
          cv.dispatchEvent(new Event('seqready'));
          let next = 1;
          const worker = () => {
            if (next >= order.length) return null;
            return load(order[next++]).then(() => { ctrl.drawn = -1; return worker(); });
          };
          return Promise.all(Array.from({ length: 6 }, worker)).then(() => { ctrl.loaded = true; });
        });
      };
      cv._start = start;
      // The hero loads straight away; later sections start once the hero has finished,
      // or earlier if the visitor is already scrolling towards them
      if (section.classList.contains('hero')) cv._first = true;
      // refreshPriority -1: measured after the pins above it exist, so the distance is right
      else ScrollTrigger.create({ trigger: section, start: 'top bottom+=300%', once: true, onEnter: start, refreshPriority: -1 });

      gsap.ticker.add(() => {
        if (!cv.isConnected || !cv.dataset.ready) return;
        // Follow the scroll directly: Lenis already smooths the scroll itself, and a
        // second layer of easing here made the clip trail behind (felt like lag).
        // Between two frames, blend them by the in-between amount, so motion looks
        // continuous instead of stepping from frame to frame.
        const pos = ctrl.target * (count - 1);
        const key = Math.round(pos * 20) / 20;           // redraw only on visible change
        if (key === ctrl.drawn) return;
        const a = Math.floor(pos), b = Math.min(count - 1, a + 1), t = pos - a;
        const ok = (i) => frames[i] && frames[i].complete && frames[i].naturalWidth;
        if (ok(a) && ok(b)) {
          ctx.globalAlpha = 1; draw(frames[a]);
          if (t > .02 && b !== a) { ctx.globalAlpha = t; draw(frames[b]); ctx.globalAlpha = 1; }
        } else {
          const idx = nearest(Math.round(pos));
          if (idx < 0) return;
          draw(frames[idx]);
        }
        ctrl.drawn = key;
      });
    });

    // Hero first, then each later clip in page order, in the background
    const seqs = $$('.scrub-seq').filter((cv) => cv._start);
    const hero = seqs.find((cv) => cv._first);
    const rest = seqs.filter((cv) => cv !== hero);
    rest.reduce((p, cv) => p.then(() => cv.isConnected && cv._start()), hero ? hero._start() : Promise.resolve());
  }

  const scrubOf = (sel) => { const v = $(sel + ' .scrub-seq, ' + sel + ' .scrub-video'); return v && v._scrub ? v._scrub : { set() {} }; };

  /* ------------------------------------------------------------------------
     Lenis
     ------------------------------------------------------------------------ */
  function initLenis() {
    if (reduceMotion || typeof window.Lenis === 'undefined') return;
    lenis = new Lenis({ lerp: .085, wheelMultiplier: 1, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
    lenis.stop();
  }

  /* ------------------------------------------------------------------------
     Header, progress, cursor, magnetic, velocity skew, marquee
     ------------------------------------------------------------------------ */
  function initChrome() {
    const header = $('.header');
    const bar = $('.progress i');
    const onScroll = (y, dir, prog) => {
      bar.style.transform = `scaleX(${prog})`;
      if ($('#menu').classList.contains('is-open')) return;
      header.classList.toggle('is-hidden', y > 240 && dir > 0);
    };
    if (lenis) lenis.on('scroll', (e) => onScroll(e.scroll, e.direction, e.progress || 0));
    else {
      let lastY = scrollY;
      addEventListener('scroll', () => {
        const max = document.documentElement.scrollHeight - innerHeight;
        onScroll(scrollY, scrollY > lastY ? 1 : -1, max > 0 ? scrollY / max : 0);
        lastY = scrollY;
      }, { passive: true });
    }

    // Velocity skew on section titles + reactive marquee
    const titles = $$('.title');
    const skewTo = titles.map((el) => gsap.quickTo(el, 'skewX', { duration: .6, ease: 'power3' }));
    const track = $('.marquee__track');
    track.innerHTML += track.innerHTML;
    let x = 0, dir = 1;
    gsap.ticker.add((time, dt) => {
      const vel = lenis ? lenis.velocity : 0;
      if (lenis && Math.abs(vel) > .1) dir = vel > 0 ? 1 : -1;
      const skew = gsap.utils.clamp(-6, 6, -vel * .3);
      skewTo.forEach((f) => f(skew));
      const half = track.scrollWidth / 2;
      if (half) {
        x -= (1 + Math.min(Math.abs(vel) * .35, 10)) * dir * dt * .06;
        x = gsap.utils.wrap(-half, 0, x);
        track.style.transform = `translate3d(${x}px,0,0)`;
      }
    });

    if (!finePointer) return;

    // Custom cursor
    const cursor = $('.cursor');
    const dot = $('.cursor__dot');
    const ring = $('.cursor__ring');
    const label = $('.cursor__label');
    const dx = gsap.quickTo(dot, 'x', { duration: .12, ease: 'power3' });
    const dy = gsap.quickTo(dot, 'y', { duration: .12, ease: 'power3' });
    const rx = gsap.quickTo(ring, 'x', { duration: .5, ease: 'power3' });
    const ry = gsap.quickTo(ring, 'y', { duration: .5, ease: 'power3' });
    addEventListener('pointermove', (e) => { dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY); cursor.classList.remove('is-hidden'); }, { passive: true });
    document.addEventListener('pointerleave', () => cursor.classList.add('is-hidden'));
    document.addEventListener('pointerover', (e) => {
      const lab = e.target.closest('[data-cursor-label]');
      const hov = e.target.closest('a, button');
      if (lab && !(hov && hov !== lab)) {
        cursor.classList.add('is-label'); cursor.classList.remove('is-hover');
        label.textContent = lab.dataset.cursorLabel;
      } else {
        cursor.classList.remove('is-label');
        cursor.classList.toggle('is-hover', !!hov);
      }
    });

    // Magnetic buttons
    $$('.magnetic').forEach((el) => {
      const mx = gsap.quickTo(el, 'x', { duration: .6, ease: 'power3' });
      const my = gsap.quickTo(el, 'y', { duration: .6, ease: 'power3' });
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        mx((e.clientX - (r.left + r.width / 2)) * .35);
        my((e.clientY - (r.top + r.height / 2)) * .35);
      });
      el.addEventListener('pointerleave', () => gsap.to(el, { x: 0, y: 0, duration: 1, ease: 'elastic.out(1, .4)' }));
    });
  }

  /* ------------------------------------------------------------------------
     Sections
     ------------------------------------------------------------------------ */
  function initHero(mm) {
    const hero = $('.hero');
    const noise = units($('.hero__line--noise'));
    const scrub = scrubOf('.hero');

    // Initial (pre-reveal) states
    gsap.set(units($('.hero__title')), { yPercent: 115 });
    gsap.set('.hero__eyebrow', { clipPath: 'inset(0 100% 0 0)' });
    gsap.set(['.hero__lede', '.hero__cue'], { opacity: 0, y: 24 });
    gsap.set('.hero__fallback', { scale: 1.15 });
    gsap.set('.header', { opacity: 0, y: -20 });

    // With the intro clip loaded, the scroll plays in two acts: the laptop clip scrubs
    // through the first half, crossfades into the boardroom photo, then the particle
    // chart forms over the photo. Without the clip, the photo and chart use the whole scroll.
    const VIDEO_END = .5;                   // clip finishes scrubbing here
    const FADE_FROM = .42, FADE_TO = .58;   // crossfade clip → coded dashboard
    const DASH_FROM = .5, DASH_TO = .8;     // dashboard numbers & charts animate in
    const clamp01 = (x) => Math.min(1, Math.max(0, x));

    // The "inside the laptop" dashboard, driven by scroll (scrubbed, not timed)
    const dashTl = gsap.timeline({ paused: true });
    $$('.hero__dash [data-dash]').forEach((el, i) => {
      const o = { v: 0 }, end = +el.dataset.dash;
      el.textContent = '0';
      dashTl.to(o, { v: end, duration: .5, ease: 'power2.out', onUpdate: () => { el.textContent = Math.round(o.v); } }, i * .06);
    });
    dashTl.fromTo('.hero__dash .dash__bar', { scaleY: 0, transformOrigin: '50% 100%' }, { scaleY: 1, duration: .45, stagger: .06, ease: 'power3.out' }, .15)
      .fromTo('.dash__card--line svg', { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: .6, ease: 'power2.inOut' }, .1)
      .fromTo('.dash__end', { scale: 0, transformOrigin: '50% 50%' }, { scale: 1, duration: .15, ease: 'back.out(3)' }, .66);
    const RING = 2 * Math.PI * 44;
    $$('.hero__dash .dash__seg').forEach((s, i) => {
      const a = +s.dataset.from, b = +s.dataset.to;
      gsap.set(s, { strokeDasharray: `0 ${RING}`, strokeDashoffset: -a * RING });
      dashTl.to(s, { strokeDasharray: `${(b - a) * RING} ${RING}`, duration: .3, ease: 'power2.out' }, .25 + i * .07);
    });
    dashTl.progress(0);

    const onHeroUpdate = (self) => {
      const p = self.progress;
      if (hero.classList.contains('has-video')) {
        scrub.set(clamp01(p / VIDEO_END));
        hero.style.setProperty('--reveal', smooth(FADE_FROM, FADE_TO, p).toFixed(3));
        dashTl.progress(clamp01((p - DASH_FROM) / (DASH_TO - DASH_FROM)));
        setField('trend', clamp01((p - DASH_FROM) / (DASH_TO - DASH_FROM)));
      } else {
        setField('motes', p);
      }
    };

    mm.add({ desktop: '(min-width: 768px)', mobile: '(max-width: 767px)' }, (ctx) => {
      const len = ctx.conditions.desktop ? 3 : 2;
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: hero, start: 'top top', end: () => '+=' + innerHeight * len,
          pin: true, scrub: true, anticipatePin: 1,
          invalidateOnRefresh: true, // re-read values that depend on whether the intro clip loaded
          onUpdate: onHeroUpdate,
        },
      });
      tl.fromTo('.hero__fallback', { scale: 1.15, yPercent: 0 }, { scale: 1, yPercent: -3, ease: 'none', duration: 1 }, 0)
        .fromTo(noise, { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1 }, {
          x: () => gsap.utils.random(-180, 180), y: () => gsap.utils.random(-240, 60),
          rotation: () => gsap.utils.random(-45, 45), scale: () => gsap.utils.random(.4, 1.6), opacity: 0,
          ease: 'power1.in', duration: .45, stagger: { each: .02, from: 'random' },
        }, .06)
        // With the dashboard filling the upper area, "to decisions." stays low instead of rising into it
        .fromTo('.hero__line--signal', { scale: 1, yPercent: 0 }, {
          scale: 1.12, yPercent: () => (hero.classList.contains('has-video') ? -10 : -95), ease: 'power2.inOut', duration: .5,
        }, .2)
        .fromTo(['.hero__eyebrow', '.hero__foot'], { opacity: 1 }, { opacity: 0, ease: 'none', duration: .2 }, .04)
        .fromTo('.hero__stage', { scale: 1, borderRadius: 0 }, { scale: .92, borderRadius: 28, ease: 'power2.in', duration: .2 }, .8)
        .fromTo('.hero__dim', { opacity: 0 }, { opacity: .6, ease: 'power2.in', duration: .2 }, .8);
    });
  }

  function heroIntro() {
    const tl = gsap.timeline();
    tl.to(units($('.hero__title')), {
      yPercent: 0, duration: 1.5, ease: 'expo.out', stagger: .028,
      onComplete: () => $('.hero__title').classList.add('is-free'),
    }, 0)
      .to('.hero__eyebrow', { clipPath: 'inset(0 0% 0 0)', duration: 1.4, ease: 'expo.inOut' }, .2)
      .to(['.hero__lede', '.hero__cue'], { opacity: 1, y: 0, duration: 1.2, ease: 'expo.out', stagger: .12 }, .6)
      .to('.header', { opacity: 1, y: 0, duration: 1, ease: 'expo.out', clearProps: 'transform' }, .7);
  }

  function initStats() {
    gsap.from('.stat', {
      y: 50, opacity: 0, duration: 1.2, ease: 'expo.out', stagger: .08,
      scrollTrigger: { trigger: '.stats__grid', start: 'top 85%' },
    });
    $$('[data-count]').forEach((el) => {
      const end = +el.dataset.count;
      const o = { v: 0 };
      el.textContent = '0';
      ScrollTrigger.create({
        trigger: el, start: 'top 88%', once: true,
        onEnter: () => gsap.to(o, { v: end, duration: 2.2, ease: 'power3.out', onUpdate: () => { el.textContent = Math.round(o.v); } }),
      });
    });
  }

  function initMission(mm) {
    const words = units($('.mission__statement'));
    mm.add({ desktop: '(min-width: 768px)', mobile: '(max-width: 767px)' }, (ctx) => {
      gsap.set(words, { opacity: .14 });
      gsap.set('.mission__body', { opacity: 0, y: 30 });
      const tl = gsap.timeline({
        scrollTrigger: ctx.conditions.desktop
          ? { trigger: '.mission', start: 'top top', end: '+=150%', pin: true, scrub: true, onUpdate: (self) => setField('bars', self.progress) }
          : { trigger: '.mission', start: 'top 70%', end: 'bottom 70%', scrub: true, onUpdate: (self) => setField('bars', self.progress) },
      });
      tl.to(words, { opacity: 1, ease: 'none', stagger: .1, duration: .3 })
        .to('.mission__body', { opacity: 1, y: 0, ease: 'power2.out', duration: .6 }, '-=.2');
    });
  }

  function prepDraw(svg) {
    $$('path, rect, circle, line, polyline', svg).forEach((p) => {
      const len = p.getTotalLength ? p.getTotalLength() : 200;
      gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
    });
  }
  const drawIn = (svg) => gsap.to($$('path, rect, circle, line, polyline', svg), { strokeDashoffset: 0, duration: 1.6, ease: 'power3.inOut', stagger: .08 });

  function initPillars(mm) {
    const section = $('.pillars');
    const track = $('.pillars__track');
    const cards = $$('.pillar');
    const count = $('.pillars__count b');
    const scrub = scrubOf('.pillars');
    cards.forEach((c) => prepDraw($('.pillar__icon', c)));

    mm.add('(min-width: 768px)', () => {
      section.dataset.cursorLabel = 'Scroll';
      const dist = () => Math.max(0, track.scrollWidth - innerWidth);
      let lastIdx = 1;
      const tween = gsap.to(track, {
        x: () => -dist(), ease: 'none',
        scrollTrigger: {
          trigger: section, start: 'top top', end: () => '+=' + dist(),
          pin: true, scrub: 1, invalidateOnRefresh: true,
          onUpdate: (self) => {
            setField('charts', self.progress);
            const idx = Math.min(3, Math.floor(self.progress * 3) + 1);
            if (idx !== lastIdx) { lastIdx = idx; count.textContent = '0' + idx; }
          },
        },
      });
      // Slow drift across the background photo while the cards travel
      gsap.fromTo('.pillars__fallback img', { scale: 1.14, xPercent: 3 }, {
        scale: 1.04, xPercent: -3, ease: 'none',
        scrollTrigger: { trigger: section, start: 'top top', end: () => '+=' + dist(), scrub: true, invalidateOnRefresh: true },
      });
      // Reveal each card once it has slid into view, or already slid past it (a fast
      // scroll can jump over a card). Checked whenever the track actually moves, which
      // is more reliable than per-card triggers inside the horizontal scroll.
      const shown = new Set();
      gsap.set(cards, { opacity: 0, y: 80, rotation: 3 });
      const revealCards = () => {
        cards.forEach((c) => {
          if (shown.has(c) || c.getBoundingClientRect().left > innerWidth * .92) return;
          shown.add(c);
          gsap.to(c, { opacity: 1, y: 0, rotation: 0, duration: 1, ease: 'expo.out', overwrite: 'auto' });
          drawIn($('.pillar__icon', c));
        });
      };
      // The clip follows the cards' actual (smoothed) movement, so both glide together
      tween.eventCallback('onUpdate', () => { scrub.set(tween.progress()); revealCards(); });
      ScrollTrigger.addEventListener('refresh', revealCards);
      revealCards();

      // Subtle tilt toward the cursor
      const tilts = cards.map((c) => {
        const rx = gsap.quickTo(c, 'rotationX', { duration: .6, ease: 'power3' });
        const ry = gsap.quickTo(c, 'rotationY', { duration: .6, ease: 'power3' });
        gsap.set(c, { transformPerspective: 900 });
        const move = (e) => {
          const r = c.getBoundingClientRect();
          ry(((e.clientX - r.left) / r.width - .5) * 8);
          rx(-((e.clientY - r.top) / r.height - .5) * 8);
        };
        const leave = () => { rx(0); ry(0); };
        c.addEventListener('pointermove', move);
        c.addEventListener('pointerleave', leave);
        return () => { c.removeEventListener('pointermove', move); c.removeEventListener('pointerleave', leave); };
      });
      return () => { delete section.dataset.cursorLabel; tilts.forEach((f) => f()); ScrollTrigger.removeEventListener('refresh', revealCards); };
    });

    mm.add('(max-width: 767px)', () => {
      ScrollTrigger.create({
        trigger: section, start: 'top bottom', end: 'bottom top',
        onUpdate: (self) => setField('charts', self.progress),
      });
      // The clip plays by itself while on screen, forwards then backwards: tied to the
      // scroll it froze whenever the thumb paused. Waits for all frames so it never stutters.
      let visible = false, p = 0, dir = 1;
      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
      io.observe($('.pillars__media'));
      const play = (time, dt) => {
        if (!visible || !scrub.loaded) return;
        p += dir * Math.min(dt, 100) / 5200;
        if (p >= 1 || p <= 0) { p = Math.max(0, Math.min(1, p)); dir = -dir; }
        scrub.set(p);
      };
      if (reduceMotion) scrub.set(.6);
      else gsap.ticker.add(play);
      cards.forEach((c) => {
        gsap.from(c, { opacity: 0, y: 60, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: c, start: 'top 88%' } });
        ScrollTrigger.create({ trigger: c, start: 'top 75%', once: true, onEnter: () => drawIn($('.pillar__icon', c)) });
      });
      return () => { io.disconnect(); gsap.ticker.remove(play); };
    });
  }

  function initStory() {
    gsap.to('.timeline__line i', {
      scaleY: 1, ease: 'none',
      scrollTrigger: { trigger: '.story__timeline', start: 'top 60%', end: 'bottom 60%', scrub: true },
    });
    gsap.fromTo('.story__portrait img', { yPercent: -12 }, {
      yPercent: 0, ease: 'none',
      scrollTrigger: { trigger: '.story__portrait', start: 'top bottom', end: 'bottom top', scrub: true },
    });
    gsap.from('.story__portrait', { scale: .6, opacity: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: '.story__portrait', start: 'top 85%' } });

    const yearEl = $('.story__year-num');
    const yr = { v: 2012 };
    const setYear = (y) => gsap.to(yr, { v: +y, duration: .9, ease: 'power3.out', onUpdate: () => { yearEl.textContent = Math.round(yr.v); } });

    $$('.tl').forEach((item) => {
      gsap.from(item, { opacity: 0, y: 50, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: item, start: 'top 88%' } });
      ScrollTrigger.create({
        trigger: item, start: 'top 60%', end: 'bottom 60%',
        onToggle: (self) => {
          item.classList.toggle('is-active', self.isActive);
          if (self.isActive) setYear(item.dataset.year);
        },
      });
    });
  }

  function initCaps(mm) {
    const cards = $$('.cap');
    mm.add('(min-width: 768px)', () => {
      cards.forEach((card, i) => {
        const next = cards[i + 1];
        if (!next) return;
        gsap.to(card, {
          scale: .94, '--dim': .5, ease: 'none',
          scrollTrigger: { trigger: next, start: 'top bottom', end: 'top 25%', scrub: true },
        });
      });
    });
    cards.forEach((card) => {
      gsap.from($$('.cap__title, .cap__text, .cap__tags li', card), {
        opacity: 0, y: 30, duration: 1, ease: 'expo.out', stagger: .05,
        scrollTrigger: { trigger: card, start: 'top 80%' },
      });
    });
    gsap.from('.cert', { opacity: 0, y: 40, duration: 1, ease: 'expo.out', stagger: .1, scrollTrigger: { trigger: '.certs', start: 'top 88%' } });
  }

  function initWork() {
    gsap.from('.case', { opacity: 0, y: 50, duration: 1.1, ease: 'expo.out', stagger: .08, scrollTrigger: { trigger: '.cases', start: 'top 85%' } });
    gsap.from('.work__note', { opacity: 0, y: 20, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '.work__note', start: 'top 90%' } });
  }

  function initGlance() {
    if (!$('.glance__card')) return;
    const st = { trigger: '.glance__card', start: 'top 85%' };
    gsap.from('.glance__card', { opacity: 0, y: 40, duration: 1.1, ease: 'expo.out', scrollTrigger: st });
    gsap.from('.glance__grid > div', { opacity: 0, y: 16, duration: .8, ease: 'expo.out', stagger: .04, delay: .15, scrollTrigger: st });
  }

  function initVoices() {
    if (!$('.voice')) return;
    const st = { trigger: '.voice', start: 'top 80%' };
    gsap.from('.voice__quote p', { opacity: 0, y: 40, duration: 1.2, ease: 'expo.out', scrollTrigger: st });
    gsap.from(['.voice__row', '.voice__full', '.voices__note'], { opacity: 0, y: 24, duration: 1, ease: 'expo.out', stagger: .12, delay: .2, scrollTrigger: st });
  }

  // Opening or closing a <details> fold out changes the page height: re-measure so the
  // pinned sections below (CTA) start in the right place
  function initToggles() {
    $$('details').forEach((d) => d.addEventListener('toggle', () => setTimeout(() => ScrollTrigger.refresh(), 50)));
  }

  function initCTA(mm) {
    const scrub = scrubOf('.cta');
    const clamp01 = (x) => Math.min(1, Math.max(0, x));
    const l1 = units($$('.cta__line')[0]);
    const l2 = units($$('.cta__line')[1]);
    const rest = ['.cta__content .label', '.cta__sub', '.cta__actions', '.cta__meta'];

    // Where the laptop's lit display sits in the clip's final frame (fractions of the frame),
    // measured from the last frame. Used to put the closing text ON the laptop screen.
    const SCREEN = { x0: .2547, y0: .3264, x1: .6969, y1: .8278 };
    const FRAME_AR = 1280 / 720;
    const cta = $('.cta');
    const placeOnScreen = () => {
      const stage = $('.cta__stage');
      const W = stage.clientWidth, H = stage.clientHeight;
      // Same "cover" fit the frame canvas uses
      const s = Math.max(W / FRAME_AR, H) / H;
      const dw = H * s * FRAME_AR, dh = H * s;
      const ox = (W - dw) / 2, oy = (H - dh) / 2;
      const r = { x: ox + SCREEN.x0 * dw, y: oy + SCREEN.y0 * dh, w: (SCREEN.x1 - SCREEN.x0) * dw, h: (SCREEN.y1 - SCREEN.y0) * dh };
      const fits = cta.classList.contains('has-video') && r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H && r.w >= 460;
      cta.classList.toggle('on-screen', fits);
      if (fits) {
        // A hair inside the bezel so the panel never shows a seam
        const inset = r.w * .006;
        const u = { x: r.x + inset, y: r.y + inset, w: r.w - inset * 2, h: r.h - inset * 2 };
        // Zoom further into the laptop so the screen (and the text on it) is as large as the
        // window comfortably allows: below the menu bar, inside the edges.
        const top = 84, bottom = 10, side = 24;
        const Z = Math.max(1, Math.min(1.6, (H - top - bottom) / u.h, (W - side * 2) / u.w));
        const zx = (W - u.w * Z) / 2 - u.x * Z;            // centre the screen horizontally
        const zy = top + (H - top - bottom - u.h * Z) / 2 - u.y * Z;
        const set = (k, v) => cta.style.setProperty(k, v);
        set('--z', Z); set('--zx', zx + 'px'); set('--zy', zy + 'px');
        // Display panel lives inside the zoomed media layer: unzoomed coordinates
        set('--ux', u.x + 'px'); set('--uy', u.y + 'px'); set('--uw', u.w + 'px'); set('--uh', u.h + 'px');
        // Text sits outside it: final, zoomed coordinates
        set('--sx', (u.x * Z + zx) + 'px'); set('--sy', (u.y * Z + zy) + 'px');
        set('--sw', (u.w * Z) + 'px'); set('--sh', (u.h * Z) + 'px');
      }
    };

    mm.add({ desktop: '(min-width: 768px)', mobile: '(max-width: 767px)' }, (ctx) => {
      if (ctx.conditions.desktop) {
        placeOnScreen();
        const seq = $('.cta .scrub-seq');
        if (seq) seq.addEventListener('seqready', placeOnScreen);
        addEventListener('resize', placeOnScreen);
        ScrollTrigger.addEventListener('refresh', placeOnScreen);
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: '.cta', start: 'top top', end: '+=200%', pin: true, scrub: true,
            // The laptop-turn clip (if loaded) plays through the first 55% of the pin
            onUpdate: (self) => {
              scrub.set(clamp01(self.progress / .55));
              // Zoom into the laptop as the clip finishes (only used in the on-screen layout)
              cta.style.setProperty('--zp', smooth(.42, .55, self.progress).toFixed(3));
            },
          },
        });
        ctaTrigger = tl.scrollTrigger;
        // Act 1: the laptop-turn clip plays (or, without it, the photo pushes in). Act 2: light
        // blooms from the laptop screen, a warm veil settles, then the headline and buttons appear.
        tl.fromTo('.cta__fallback', { scale: 1 }, { scale: 1.3, ease: 'power1.in', duration: .6 }, 0)
          .fromTo('.cta__bloom', { opacity: 0, scale: .12 }, { opacity: .95, scale: 1, ease: 'sine.inOut', duration: .3 }, .3)
          .fromTo('.cta__veil', { opacity: 0 }, { opacity: .7, ease: 'power1.inOut', duration: .22 }, .48)
          .fromTo('.cta__display', { opacity: 0 }, { opacity: 1, ease: 'power1.inOut', duration: .08 }, .55)
          .fromTo(rest[0], { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: .08 }, .55)
          .fromTo(l1, { yPercent: 115, rotation: 6 }, { yPercent: 0, rotation: 0, ease: 'power3.out', stagger: .01, duration: .18 }, .57)
          .fromTo(l2, { yPercent: 115, rotation: 6 }, { yPercent: 0, rotation: 0, ease: 'power3.out', stagger: .015, duration: .18 }, .68)
          .fromTo(rest.slice(1), { opacity: 0, y: 30 }, { opacity: 1, y: 0, ease: 'power2.out', stagger: .04, duration: .12 }, .8);
        return () => {
          ctaTrigger = null;
          if (seq) seq.removeEventListener('seqready', placeOnScreen);
          removeEventListener('resize', placeOnScreen);
          ScrollTrigger.removeEventListener('refresh', placeOnScreen);
          cta.classList.remove('on-screen');
        };
      }
      // Phones: the same push-in and bloom, linked to scrolling the section into view
      gsap.timeline({ scrollTrigger: { trigger: '.cta', start: 'top 85%', end: 'center 45%', scrub: true, onUpdate: (self) => scrub.set(clamp01(self.progress / .6)) } })
        .fromTo('.cta__fallback', { scale: 1 }, { scale: 1.25, ease: 'none' }, 0)
        .fromTo('.cta__bloom', { opacity: 0, scale: .12 }, { opacity: .9, scale: 1, ease: 'sine.inOut', duration: .45 }, .35)
        .fromTo('.cta__veil', { opacity: 0 }, { opacity: .7, ease: 'none', duration: .5 }, .5);
      const tl = gsap.timeline({ scrollTrigger: { trigger: '.cta__content', start: 'top 80%' } });
      tl.from([...l1, ...l2], { yPercent: 115, duration: 1.2, ease: 'expo.out', stagger: .02 })
        .from(rest, { opacity: 0, y: 30, duration: 1, ease: 'expo.out', stagger: .08 }, '-=.8');
    });
  }

  function initFooter() {
    gsap.from(units($('.footer__word')), {
      yPercent: 110, duration: 1.4, ease: 'expo.out', stagger: .03,
      scrollTrigger: { trigger: '.footer__word', start: 'top 95%' },
    });
    gsap.from('.footer__cols > div', { opacity: 0, y: 30, duration: 1, ease: 'expo.out', stagger: .08, scrollTrigger: { trigger: '.footer', start: 'top 85%' } });
  }

  function initGenericReveals() {
    // Section titles & quotes: characters / words rise from masks
    $$('.title[data-split], .story__quote [data-split]').forEach((el) => {
      if (el.closest('.pillars')) return; // handled with the pinned track below
      gsap.from(units(el), {
        yPercent: 115, duration: 1.3, ease: 'expo.out', stagger: el.dataset.split === 'chars' ? .025 : .05,
        scrollTrigger: { trigger: el, start: 'top 85%' },
      });
    });
    const pillarTitle = $('.pillars .title');
    if (pillarTitle) {
      gsap.from(units(pillarTitle), { yPercent: 115, duration: 1.3, ease: 'expo.out', stagger: .03, scrollTrigger: { trigger: '.pillars', start: 'top 60%' } });
    }
    $$('.label').forEach((el) => {
      if (el.closest('.hero, .cta, .footer')) return;
      gsap.from(el, { opacity: 0, x: -20, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 90%' } });
    });
  }

  /* ------------------------------------------------------------------------
     Preloader
     ------------------------------------------------------------------------ */
  function runPreloader(onReveal) {
    const pre = $('.preloader');
    const countEl = $('.preloader__count');
    const bar = $('.preloader__bar i');
    const img = $('.hero__fallback img');
    const imgReady = new Promise((r) => {
      if (img.complete) r();
      else { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); }
    });
    const fonts = document.fonts ? document.fonts.ready : Promise.resolve();
    const minTime = new Promise((r) => setTimeout(r, reduceMotion ? 200 : 1100));
    const cap = new Promise((r) => setTimeout(r, 3500));
    // Hold the curtain until the intro clip's first frame is ready too (or it fails / isn't
    // used), so visitors don't see the boardroom photo flash before the laptop clip.
    const heroVideo = $('.hero .scrub-seq, .hero .scrub-video');
    const videoReady = new Promise((r) => {
      if (!heroVideo || !heroVideo.isConnected || heroVideo.readyState >= 2 || heroVideo.dataset.ready) return r();
      heroVideo.addEventListener('loadeddata', r, { once: true });
      heroVideo.addEventListener('seqready', r, { once: true });
      heroVideo.addEventListener('error', r, { once: true });
      new MutationObserver(() => { if (!heroVideo.isConnected) r(); }).observe(heroVideo.parentNode, { childList: true });
    });
    const ready = Promise.race([Promise.all([imgReady, fonts, minTime, videoReady]), cap]);

    const s = { v: 0 };
    const render = () => {
      countEl.textContent = String(Math.round(s.v)).padStart(3, '0');
      bar.style.transform = `scaleX(${s.v / 100})`;
    };
    const t1 = gsap.to(s, { v: 86, duration: 2.2, ease: 'power2.out', onUpdate: render });

    ready.then(() => {
      t1.kill();
      ScrollTrigger.refresh();
      gsap.timeline()
        .to(s, { v: 100, duration: .45, ease: 'power2.inOut', onUpdate: render })
        .to('.preloader__inner', { opacity: 0, y: -20, duration: .4, ease: 'power2.in' })
        .to('.preloader__panel--top', { yPercent: -100, duration: 1.2, ease: 'expo.inOut' })
        .to('.preloader__panel--bottom', { yPercent: 100, duration: 1.2, ease: 'expo.inOut' }, '<')
        .add(() => { pre.style.pointerEvents = 'none'; onReveal(); }, '<.35')
        .add(() => pre.remove());
    });
  }

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  function boot() {
    initGrain();
    initCopy();
    initClock();
    initMenu();
    initAnchors();

    if (!hasGSAP) {
      // Libraries failed to load: show the static, fully readable page
      const pre = $('.preloader'); if (pre) pre.remove();
      $$('.scrub-video, .scrub-seq').forEach((v) => v.remove());
      initCases();
      return;
    }

    gsap.registerPlugin(ScrollTrigger);
    initCases();

    if (reduceMotion) {
      // Calm version: no smooth scroll, pins, splits or scrubbing
      $$('.scrub-video, .scrub-seq').forEach((v) => v.remove());
      $$('canvas.field').forEach((c) => c.remove());
      const bar = $('.progress i');
      addEventListener('scroll', () => {
        const max = document.documentElement.scrollHeight - innerHeight;
        bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
      }, { passive: true });
      const pre = $('.preloader'); if (pre) pre.remove();
      return;
    }

    $$('[data-split]').forEach(splitText);
    initLenis();
    initFields();
    initScrubVideos();
    initScrubSequences();
    initChrome();

    const mm = gsap.matchMedia();
    initHero(mm);
    initStats();
    initMission(mm);
    initPillars(mm);
    initStory();
    initCaps(mm);
    initWork();
    initGlance();
    initVoices();
    initToggles();
    initCTA(mm);
    initFooter();
    initGenericReveals();

    runPreloader(() => {
      heroIntro();
      if (lenis) lenis.start();
    });

    if (document.fonts) document.fonts.ready.then(() => ScrollTrigger.refresh());
    addEventListener('load', () => ScrollTrigger.refresh());
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
