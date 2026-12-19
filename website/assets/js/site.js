// Shared behaviour for every NetwArc page: loader, menu, page transitions, reveals, progress ring, sound.
{
  const store = {
    get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } },
  };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- loader (full count on the first page of a visit, quick after) ----------
  const loader = document.getElementById('loader');
  const fill = loader && loader.querySelector('.f');
  const pct = document.getElementById('pct');
  const firstVisit = !store.get('nw-seen');
  let ready = false, v = 0;
  window.__netwarcReady = () => { ready = true; };
  const finish = () => {
    loader && loader.classList.add('done');
    store.set('nw-seen', '1');
    const veil = document.getElementById('veil');
    if (veil && store.get('nw-veil')) {
      veil.classList.add('reveal');
      requestAnimationFrame(() => requestAnimationFrame(() => veil.classList.add('go')));
      veil.addEventListener('transitionend', () => veil.classList.remove('reveal', 'go'), {once: true});
      store.set('nw-veil', '');
    }
  };
  if (loader && firstVisit && !reduce) {
    const tick = () => {
      const cap = ready ? 100 : 88;
      v += (cap - v) * (ready ? 0.2 : 0.05);
      const n = Math.min(100, Math.round(v + (ready ? 1 : 0)));
      if (pct) pct.textContent = n + '%';
      if (fill) fill.style.clipPath = `inset(0 ${100 - n}% 0 0)`;
      if (n >= 100) { setTimeout(finish, 300); return; }
      requestAnimationFrame(tick);
    };
    tick();
    setTimeout(() => { if (!ready) { ready = true; document.body.classList.add('nogl'); } }, 9000);
  } else {
    loader && loader.classList.add('done');
    finish();
  }

  // ---------- page transitions: a diagonal sweep of light ----------
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
    const href = a.getAttribute('href');
    if (!href || href.startsWith('#') || /^(https?:|mailto:|tel:)/.test(href) || !/\.html(\?|#|$)/.test(href)) return;
    e.preventDefault();
    const veil = document.getElementById('veil');
    if (reduce || !veil) { location.href = href; return; }
    store.set('nw-veil', '1');
    veil.classList.remove('reveal', 'go');
    veil.classList.add('cover');
    setTimeout(() => { location.href = href; }, 720);
  });
  addEventListener('pageshow', ev => { if (ev.persisted) { const veil = document.getElementById('veil'); veil && veil.classList.remove('cover', 'reveal', 'go'); } });

  // ---------- menu ----------
  const menu = document.getElementById('menu');
  const openBtn = document.getElementById('menuBtn'), closeBtn = document.getElementById('menuClose');
  const setMenu = open => {
    if (!menu) return;
    menu.classList.toggle('open', open);
    menu.setAttribute('aria-hidden', String(!open));
    openBtn && openBtn.setAttribute('aria-expanded', String(open));
    if (open) { const f = menu.querySelector('a'); f && f.focus(); } else { openBtn && openBtn.focus(); }
  };
  openBtn && openBtn.addEventListener('click', () => setMenu(true));
  closeBtn && closeBtn.addEventListener('click', () => setMenu(false));
  addEventListener('keydown', e => { if (e.key === 'Escape' && menu && menu.classList.contains('open')) setMenu(false); });

  // ---------- reveals: text rises in, headlines draw as outlines then fill ----------
  const io = new IntersectionObserver(entries => entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), {threshold: 0.25});
  document.querySelectorAll('[data-reveal], .draw').forEach(el => io.observe(el));

  // ---------- progress ring ----------
  const ringp = document.getElementById('ringp');
  const onScroll = () => {
    document.body.classList.toggle('scrolled', scrollY > 40);
    if (!ringp) return;
    const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    ringp.style.strokeDashoffset = String(125.7 * (1 - Math.min(1, scrollY / max)));
  };
  addEventListener('scroll', onScroll, {passive: true}); onScroll();

  // ---------- sound: a synthesised ambient chord that follows the story (off until clicked) ----------
  let actx, master, oscs = [], on = false, lastChord = -1;
  const CHORDS = [[110, 164.8], [130.8, 196], [146.8, 220], [87.3, 130.8], [130.8, 164.8, 196]];
  const sndBtn = document.getElementById('snd'), sndl = document.getElementById('sndl');
  window.NetwArcSound = {
    chord(k) {
      if (!actx || k === lastChord) return; lastChord = k;
      const ch = CHORDS[k] || CHORDS[0];
      oscs.forEach((x, i) => { x.o.frequency.setTargetAtTime(ch[i % ch.length] * (i === 2 ? 2 : 1), actx.currentTime, .8); x.g.gain.setTargetAtTime(i < ch.length ? .45 : 0, actx.currentTime, .8); });
    },
    blip(f) {
      if (!actx || !on) return;
      const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f;
      g.gain.setValueAtTime(.12, actx.currentTime); g.gain.exponentialRampToValueAtTime(.0001, actx.currentTime + .35);
      o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + .4);
    },
  };
  sndBtn && sndBtn.addEventListener('click', async () => {
    try {
      if (!actx) {
        actx = new (window.AudioContext || window.webkitAudioContext)();
        master = actx.createGain(); master.gain.value = 0;
        const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
        master.connect(lp).connect(actx.destination);
        oscs = [0, 1, 2].map(k => { const o = actx.createOscillator(), g = actx.createGain(); o.type = k ? 'sine' : 'triangle'; o.frequency.value = 110; g.gain.value = k === 2 ? 0 : .5; o.connect(g).connect(master); o.start(); return {o, g}; });
      }
      on = !on;
      if (on) await actx.resume();
      master.gain.setTargetAtTime(on ? .05 : 0, actx.currentTime, .4);
      sndBtn.setAttribute('aria-pressed', String(on)); sndBtn.classList.toggle('on', on);
      if (sndl) sndl.textContent = on ? 'Sound on' : 'Sound off';
      lastChord = -1;
    } catch (e) { if (sndl) sndl.textContent = 'Sound unavailable'; }
  });

  // ---------- typing is never interrupted by touching the background ----------
  // If a field is focused and a tap or click lands on empty background (the moving scene, a gap between
  // cards), keep focus in the field instead of closing the keyboard. Taps on links, buttons and fields work as usual.
  const fieldFocused = () => { const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); };
  const ACTIVE = 'a,button,input,textarea,select,label,summary,video,audio,[role=button],[contenteditable],[tabindex]:not([tabindex="-1"])';
  const keepFocus = e => {
    if (!fieldFocused()) return;
    if (e.target instanceof Element && e.target.closest(ACTIVE)) return;
    if (e.cancelable) e.preventDefault();
  };
  document.addEventListener('touchend', keepFocus, {passive: false});
  document.addEventListener('mousedown', keepFocus);

  // ---------- footer year ----------
  const y = document.getElementById('yr'); if (y) y.textContent = String(new Date().getFullYear());
}
