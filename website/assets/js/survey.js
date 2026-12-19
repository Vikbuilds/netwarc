// NetwArc waitlist + survey, in one flow on the waitlist page.
//  - Name and email first: the person is on the waitlist the moment they press OK.
//  - Then short questions. Every answer is saved to the Google Sheet as soon as it is given
//    (no submit button), so someone who stops halfway still leaves their answers so far.
//  - Answer options are fixed (so data stays comparable); the wording of each question adapts to
//    earlier answers: built-in rules always, plus an AI rewrite when the backend has a key.
(() => {
  'use strict';
  const root = document.getElementById('sv');
  if (!root) return;
  const cfg = window.NETWARC_CONFIG || {};
  const ENDPOINT = cfg.surveyEndpoint || '';
  const AI_WAIT_MS = 2600;
  const MAX_REC_SEC = 90;

  // ---------- widget shell ----------
  const $count = el('span', { class: 'sv-count', 'aria-live': 'polite' });
  const $back = el('button', { class: 'sv-back', type: 'button', 'aria-label': 'Previous question', hidden: true }, '↑');
  const $fill = el('i');
  const $stage = el('div', { class: 'sv-stage', 'aria-live': 'polite' });
  const $saved = el('p', { class: 'sv-saved', 'aria-live': 'polite' });
  root.textContent = '';
  root.append(el('div', { class: 'sv-head' }, $count, $back), el('div', { class: 'sv-bar', 'aria-hidden': 'true' }, $fill), $stage, $saved);

  const params = new URLSearchParams(location.search);
  const state = {
    id: (window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'r' + Date.now() + Math.random().toString(16).slice(2)),
    started: Date.now(), a: {}, other: {}, asked: {}, audio: null, audioSent: false, i: 0, history: [], joined: false,
    source: params.get('src') || params.get('utm_source') || (document.referrer ? safeHost(document.referrer) : 'direct'),
  };
  function safeHost(u) { try { return new URL(u).hostname; } catch (e) { return 'direct'; } }
  const first = () => (state.a.name || '').trim().split(/\s+/)[0] || '';
  const has = (key, val) => [].concat(state.a[key] || []).includes(val);

  // ---------- question bank (template) ----------
  const NO_EXCHANGE = "I usually don't exchange contact information";
  const NOTHING = 'Nothing. My current way works well';
  const STEPS = [
    { id: 'name', type: 'text', key: 'name', ai: false,
      local: () => ({ lead: 'Join in 20 seconds. Then, if you have 2 more minutes, help us shape NetwArc.', question: "Let's start with your name." }) },
    { id: 'contact', type: 'contact', ai: false,
      local: () => ({ lead: `Nice to meet you, ${first()}.`, question: 'Where can we reach you?' }) },
    { id: 'category', type: 'single', key: 'category', other: true, ai: false,
      base: 'Which category best describes you?',
      options: ['College student', 'Working professional', 'Founder / Entrepreneur', 'Freelancer / Independent professional', 'Business owner', 'Content creator / Influencer', 'Other'],
      local: () => ({ lead: `You're on the list, ${first()}. A few quick questions so we build NetwArc around how you really network.`, question: 'Which of these describes you best?' }) },
    { id: 'frequency', type: 'single', key: 'frequency',
      base: 'How often do you meet new people and exchange contact information?',
      options: ['Almost every day', 'A few times a week', 'A few times a month', 'Occasionally', 'Rarely'],
      local: () => {
        const leads = {
          'College student': 'Classes, fests, internships, hackathons: student life is full of new faces.',
          'Working professional': 'Meetings, client calls, conferences: work keeps introducing you to people.',
          'Founder / Entrepreneur': 'For founders, the next customer, hire or investor is usually one introduction away.',
          'Freelancer / Independent professional': 'As a freelancer, your next project often starts with someone you just met.',
          'Business owner': 'Customers, suppliers, partners: running a business means meeting people all the time.',
          'Content creator / Influencer': 'Collabs, brand meetings, fans: creators meet a lot of people.',
        };
        return { lead: leads[state.a.category] || 'Everyone meets people differently.', question: 'How often do you meet someone new and swap contact details?' };
      } },
    { id: 'exchange', type: 'multi', key: 'exchange', other: true, exclusive: [NO_EXCHANGE],
      base: 'How do you usually exchange contact information?', hint: 'Pick all that apply',
      options: ['Phone number / WhatsApp', 'Instagram', 'LinkedIn', 'Email', 'QR code / Digital business card', 'Physical business card', 'NFC card / Device', NO_EXCHANGE, 'Other'],
      local: () => {
        const f = state.a.frequency || '';
        const busy = /every day|week/.test(f);
        return { lead: busy ? "That's a lot of hellos." : /month/.test(f) ? 'A steady stream of new people, then.' : 'Fair enough. When it does happen, it usually matters.',
          question: busy ? 'With that many introductions, how do you usually share your details?' : 'When you do meet someone, how do you usually share your details?' };
      } },
    { id: 'after', type: 'single', key: 'after',
      skipIf: () => { const x = [].concat(state.a.exchange || []); return x.length === 1 && x[0] === NO_EXCHANGE; },
      base: 'What happens after you meet someone and exchange contact details?', hint: 'Pick the one that happens most often',
      options: ['I save their details and stay in touch', 'I save their details but rarely follow up', 'I often forget who they are or where we met', 'I struggle to find their contact details later', 'I connect with them on social media instead', "I usually don't bother saving their details", "I don't face any particular difficulty"],
      local: () => {
        let lead = 'Now the part most people skip.';
        if (has('exchange', 'Physical business card')) lead = 'Business cards have a way of disappearing into pockets and drawers.';
        else if (has('exchange', 'Phone number / WhatsApp')) lead = 'Phone numbers get saved fast, and often with names like "Rahul Event".';
        else if (has('exchange', 'Instagram') || has('exchange', 'LinkedIn')) lead = 'A follow is quick, but it rarely remembers why you met.';
        return { lead, question: 'After you swap details with someone, what usually happens next?' };
      } },
    { id: 'help', type: 'multi', key: 'help', other: true, max: 3, exclusive: [NOTHING],
      base: 'What, if anything, would make networking or maintaining connections easier for you?', hint: 'Pick up to 3',
      options: ['Easier ways to exchange contact information', 'More control over what information I share', 'Managing multiple professional and personal identities', 'Keeping all my connections organised', 'Remembering people, where we met and our interactions', "Finding and reconnecting with people I've met", NOTHING, 'Other'],
      local: () => {
        const a = state.a.after || '';
        let lead = "Thanks for being honest. That's exactly what we need.";
        if (/forget/.test(a)) lead = "You're not alone. Forgetting who someone was is the most common thing we hear.";
        else if (/struggle to find/.test(a)) lead = 'Losing a contact you know you saved somewhere is frustrating.';
        else if (/rarely follow up/.test(a)) lead = 'Saving is easy. Following up is where most connections fade.';
        else if (/stay in touch/.test(a)) lead = "Nice, you're better at this than most people.";
        else if (/social media/.test(a)) lead = 'Social media keeps people close, but not always the context of how you met.';
        else if (/don't bother/.test(a)) lead = 'Fair. Saving contacts often feels like more effort than it is worth.';
        return { lead, question: 'What would make networking easier for you?' };
      } },
    { id: 'story', type: 'voice', key: 'story',
      base: 'Tell us, in your own words, about a time you met someone worth staying in touch with. What happened after?',
      hint: 'Record a voice note (up to 90 seconds) or type. Optional, but it helps us the most.',
      local: () => {
        const a = state.a.after || '';
        let question = 'Tell us about someone you met who was worth staying in touch with. What happened after?';
        if (/forget|struggle|rarely/.test(a)) question = 'Tell us about a time you lost touch with someone you wished you had kept. What got in the way?';
        else if (/stay in touch/.test(a)) question = "Tell us about a connection you kept that turned into something valuable. What's your secret?";
        else if (/social media/.test(a)) question = 'Tell us about a time a social media connection did, or did not, turn into a real relationship.';
        return { lead: `Last real question, ${first()}, and the one we learn the most from.`, question };
      } },
    { id: 'updates', type: 'single', key: 'updates', ai: false,
      options: ['Email', 'WhatsApp', 'Both'],
      local: () => ({ lead: `That's everything, ${first()}. Thank you.`, question: 'How should we keep you posted about early access?' }) },
  ];
  const QUESTION_IDS = ['category', 'frequency', 'exchange', 'after', 'help', 'story', 'updates'];

  // ---------- helpers ----------
  function el(tag, attrs = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === false || v == null) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach(c => c != null && n.append(c.nodeType ? c : document.createTextNode(c)));
    return n;
  }
  const visible = () => STEPS.filter(s => !(s.skipIf && s.skipIf()));
  const questions = () => visible().filter(s => QUESTION_IDS.includes(s.id));
  const qNumber = step => questions().indexOf(step) + 1;
  function progress() {
    const vs = visible(); const k = vs.indexOf(STEPS[state.i]);
    $fill.style.width = Math.round((Math.max(k, 0) / vs.length) * 100) + '%';
    const n = qNumber(STEPS[state.i]);
    $count.textContent = n ? `Question ${n} of ${questions().length}` : (state.i === 0 ? 'Join the waitlist' : 'Almost on the list');
    $back.hidden = state.history.length === 0;
  }
  swap.count = 0;
  async function swap(build) {
    const old = $stage.querySelector('.sv-card');
    if (old) { old.classList.add('sv-out'); await new Promise(r => setTimeout(r, 220)); }
    $stage.textContent = '';
    const card = build();
    $stage.append(card);
    if (swap.count++) {   // not on first load: keep the intro visible until they start
      const top = root.getBoundingClientRect().top;
      if (top < 0 || top > innerHeight * 0.6) root.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    const f = card.querySelector('[data-autofocus]') || (card.hasAttribute('data-autofocus') ? card : null);
    if (f && matchMedia('(min-width: 601px)').matches) f.focus({ preventScroll: true });
  }

  // ---------- talking to the Google Sheet ----------
  async function post(body, timeoutMs, keepalive) {
    const ctrl = new AbortController();
    const t = timeoutMs ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    const opts = { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctrl.signal, redirect: 'follow', keepalive: !!keepalive };
    try {
      try { const res = await fetch(ENDPOINT, opts); return await res.json(); }
      catch (e) {
        if (e.name === 'AbortError') throw e;
        // The reply could not be read (rare browser/network quirk): send again without reading it.
        // The server updates the same row by response ID, so this never creates a duplicate.
        await fetch(ENDPOINT, Object.assign({}, opts, { mode: 'no-cors' }));
        return { ok: true, unconfirmed: true };
      }
    } finally { if (t) clearTimeout(t); }
  }
  // Saves run one after another so the Sheet always receives them in order.
  let queue = Promise.resolve();
  let lastSaveOk = true;
  function save(fields, extra) {
    if (!ENDPOINT) return queue;
    const body = Object.assign({ action: 'save', id: state.id, fields }, extra || {});
    const small = !body.audio;
    queue = queue.then(() => post(body, body.audio ? 60000 : 20000, small)).then(r => {
      lastSaveOk = !!(r && r.ok);
      if (lastSaveOk) { $saved.textContent = 'Saved ✓'; clearTimeout(save.t); save.t = setTimeout(() => $saved.textContent = '', 1800); }
      return r;
    }).catch(() => { lastSaveOk = false; $saved.textContent = 'Connection is slow. Your answers will be sent when it is back.'; });
    return queue;
  }
  const joinVal = k => [].concat(state.a[k] || []).join(', ');
  function fieldsFor(step) {
    const f = { progress: step.id, asked: formatAsked(), seconds: Math.round((Date.now() - state.started) / 1000) };
    if (step.key === 'story') f.story = state.a.story || '';
    else if (step.key) {
      f[step.key] = joinVal(step.key);
      if (step.other) f[step.key + 'Other'] = state.other[step.key] || '';
    }
    if (step.id === 'help' && STEPS.find(s => s.id === 'after').skipIf()) f.after = 'Not applicable';
    return f;
  }
  function formatAsked() {
    return QUESTION_IDS.filter(k => state.asked[k]).map(k => `Q${QUESTION_IDS.indexOf(k) + 1}: ${state.asked[k]}`).join('\n');
  }

  // ---------- adaptive wording ----------
  const phraseCache = {};
  let aiOff = false;
  function aiAnswers() {   // only answers and first name go to the AI, never email or mobile
    const out = { firstName: first() };
    ['category', 'frequency', 'exchange', 'after', 'help'].forEach(k => {
      if (state.a[k] != null) out[k] = [].concat(state.a[k]).map(v => v === 'Other' && state.other[k] ? 'Other: ' + state.other[k] : v);
    });
    return out;
  }
  function phraseFor(step) {
    const fallback = step.local();
    if (step.ai === false || !ENDPOINT || aiOff) return Promise.resolve(fallback);
    const key = step.id + '|' + JSON.stringify(aiAnswers());
    if (!phraseCache[key]) {
      phraseCache[key] = post({ action: 'phrase', step: step.id, template: step.base, draft: fallback, answers: aiAnswers() }, AI_WAIT_MS)
        .then(r => { if (r && r.reason === 'no-key') aiOff = true; return (r && r.ok && r.question) ? { lead: String(r.lead || fallback.lead).slice(0, 220), question: String(r.question).slice(0, 220) } : fallback; })
        .catch(() => fallback);
    }
    return phraseCache[key];
  }

  // ---------- screens ----------
  const shown = {};
  async function show(i) {
    state.i = i;
    const step = STEPS[i];
    if (!step) return finish();
    if (step.skipIf && step.skipIf()) { state.a[step.key] = 'Not applicable'; return show(i + 1); }
    progress();
    const ck = step.id + '|' + JSON.stringify(aiAnswers());
    let w = shown[ck];
    if (!w) {
      if (step.ai !== false && ENDPOINT && !aiOff) await swap(() => el('div', { class: 'sv-card' }, el('div', { class: 'sv-typing', 'aria-label': 'Loading next question' }, el('i'), el('i'), el('i'))));
      w = shown[ck] = await phraseFor(step);
    }
    if (QUESTION_IDS.includes(step.id)) state.asked[step.id] = (w.lead ? w.lead + ' ' : '') + w.question;
    await swap(() => render(step, w));
  }
  function head(step, w) {
    const n = qNumber(step);
    return [
      w.lead ? el('p', { class: 'sv-lead' }, el('span', { class: 'sv-dot', 'aria-hidden': 'true' }), w.lead) : null,
      el('h2', { class: 'sv-q' }, n ? el('span', { class: 'sv-n' }, n + ' →') : null, w.question),
      step.hint ? el('p', { class: 'sv-hint', text: step.hint }) : null,
    ];
  }
  const errLine = () => el('p', { class: 'sv-err', role: 'alert' });
  const okBtn = (label, onclick) => el('button', { class: 'sv-btn sv-primary', type: 'button', onclick }, label);
  const enterHint = () => el('span', { class: 'sv-kbd' }, 'press ', el('b', { text: 'Enter ↵' }));
  function render(step, w) {
    return ({ text: renderName, contact: renderContact, single: renderChoice, multi: renderChoice, voice: renderVoice })[step.type](step, w);
  }

  function renderName(step, w) {
    const input = el('input', { class: 'sv-in', autocomplete: 'name', 'aria-label': 'Your name', placeholder: 'Your name', 'data-autofocus': true, maxlength: 80, value: state.a.name || '' });
    const err = errLine();
    const go = () => { const v = input.value.trim(); if (!v) { err.textContent = 'Please add your name.'; input.focus(); return; } state.a.name = v; next(); };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    return el('div', { class: 'sv-card' }, ...head(step, w), el('div', { class: 'sv-field' }, input), el('div', { class: 'sv-act' }, okBtn('OK  ✓', go), enterHint()), err);
  }

  function renderContact(step, w) {
    const email = el('input', { class: 'sv-in', type: 'email', inputmode: 'email', autocomplete: 'email', placeholder: 'you@example.com', 'data-autofocus': true, maxlength: 120, value: state.a.email || '' });
    const phone = el('input', { class: 'sv-in', type: 'tel', inputmode: 'tel', autocomplete: 'tel', placeholder: '+91 98xxx xxxxx', maxlength: 20, value: state.a.phone || '' });
    const consent = el('input', { type: 'checkbox', checked: state.consent !== false });
    const err = errLine();
    const go = () => {
      const e = email.value.trim(), p = phone.value.trim().replace(/[^\d+]/g, '');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) { err.textContent = 'Please add a valid email address.'; email.focus(); return; }
      if (p && !/^\+?\d{10,15}$/.test(p)) { err.textContent = 'That mobile number looks incomplete. Leave it empty if you prefer.'; phone.focus(); return; }
      if (!consent.checked) { err.textContent = 'Please tick the box so we can contact you about early access.'; return; }
      state.a.email = e; state.a.phone = p; state.consent = true; state.joined = true;
      // This is the moment they join the waitlist: save right away.
      save({ name: state.a.name, email: e, phone: p, consent: 'Yes', progress: 'joined', source: state.source,
        device: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'Mobile' : 'Desktop', seconds: Math.round((Date.now() - state.started) / 1000) });
      next();
    };
    [email, phone].forEach(x => x.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } }));
    return el('div', { class: 'sv-card' }, ...head(step, w),
      el('label', { class: 'sv-field' }, el('span', {}, 'Email ', el('b', { text: '*' })), email),
      el('label', { class: 'sv-field' }, el('span', { text: 'Mobile (optional)' }), phone),
      el('label', { class: 'check', style: 'margin:0 0 18px' }, consent, el('span', { text: 'NetwArc may contact me about early access and product updates.' })),
      el('div', { class: 'sv-act' }, okBtn('Join the waitlist  ✓', go), enterHint()), err,
      el('p', { class: 'sv-fine', text: 'We use your details only to contact you about NetwArc. We never sell them, and you can ask us to delete them at any time.' }));
  }

  function renderChoice(step, w) {
    const multi = step.type === 'multi';
    let sel = new Set([].concat(state.a[step.key] || []).filter(v => v && v !== 'Not applicable'));
    let advancing = false;
    const err = errLine();
    const otherIn = step.other ? el('input', { class: 'sv-in', placeholder: 'Tell us (optional)', maxlength: 200, value: state.other[step.key] || '', 'aria-label': 'Other, please specify' }) : null;
    const otherWrap = otherIn ? el('div', { class: 'sv-other', hidden: !sel.has('Other') }, otherIn) : null;
    const buttons = step.options.map((o, idx) => {
      const b = el('button', { class: 'sv-opt' + (multi ? ' sv-multi' : ''), type: 'button', role: multi ? 'checkbox' : null, 'data-v': o },
        el('span', { class: 'sv-k', 'aria-hidden': 'true' }, String.fromCharCode(65 + idx)), el('span', { text: o }));
      b.addEventListener('click', () => toggle(o));
      return b;
    });
    const okB = (multi || step.other) ? okBtn('OK  ✓', () => go()) : null;
    const sync = () => {
      buttons.forEach(b => b.setAttribute(multi ? 'aria-checked' : 'aria-pressed', String(sel.has(b.dataset.v))));
      if (otherWrap) otherWrap.hidden = !sel.has('Other');
      if (okB) okB.disabled = sel.size === 0;
    };
    const commit = () => {
      state.a[step.key] = multi ? [...sel] : [...sel][0];
      if (otherIn) state.other[step.key] = sel.has('Other') ? otherIn.value.trim() : '';
    };
    const toggle = o => {
      err.textContent = '';
      if (!multi) {
        if (advancing) return;
        sel = new Set([o]); sync();
        const b = buttons.find(x => x.dataset.v === o); b && b.classList.add('sv-pick');
        if (o === 'Other' && otherIn) { otherIn.focus(); return; }
        advancing = true; commit(); setTimeout(next, 360);
        return;
      }
      if (sel.has(o)) sel.delete(o);
      else {
        if ((step.exclusive || []).includes(o)) sel = new Set();
        else (step.exclusive || []).forEach(x => sel.delete(x));
        if (step.max && sel.size >= step.max) { err.textContent = `You can pick up to ${step.max}. Unselect one to change it.`; return; }
        sel.add(o);
      }
      sync();
      if (o === 'Other' && sel.has('Other') && otherIn) otherIn.focus();
    };
    const go = () => { if (advancing) return; if (!sel.size) { err.textContent = multi ? 'Pick at least one.' : 'Pick one to continue.'; return; } advancing = true; commit(); next(); };
    if (otherIn) otherIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    const card = el('div', { class: 'sv-card', tabindex: '-1', 'data-autofocus': true }, ...head(step, w),
      el('div', { class: 'sv-opts', role: multi ? 'group' : 'radiogroup' }, buttons), otherWrap,
      okB ? el('div', { class: 'sv-act' }, okB, el('span', { class: 'sv-kbd', text: 'or press a letter key' })) : el('span', { class: 'sv-kbd', text: 'Tap an answer, or press a letter key' }),
      err);
    card.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      const k = e.key.length === 1 ? e.key.toUpperCase().charCodeAt(0) - 65 : -1;
      if (k >= 0 && k < step.options.length) { e.preventDefault(); toggle(step.options[k]); }
      else if (e.key === 'Enter' && okB) { e.preventDefault(); go(); }
    });
    sync();
    return card;
  }

  function renderVoice(step, w) {
    const err = errLine();
    const text = el('textarea', { class: 'sv-in', placeholder: 'Or type your answer here…', maxlength: 2000, 'aria-label': 'Type your answer' }, state.a.story || '');
    const canRec = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
    let rec = null, chunks = [], timer = null, sec = 0, stream = null, raf = null;
    const mic = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z"/></svg>';
    const stopI = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';
    const recBtn = el('button', { class: 'sv-rec', type: 'button', 'aria-label': 'Start recording' }); recBtn.innerHTML = mic;
    const title = el('strong', { text: state.audio ? 'Voice note recorded' : 'Tap to record a voice note' });
    const sub = el('small', { text: state.audio ? `${state.audio.sec}s · listen below, or record again` : `Up to ${MAX_REC_SEC} seconds, in any language you like.` });
    const wave = el('div', { class: 'sv-wave', hidden: true }, Array.from({ length: 24 }, () => el('i')));
    const player = el('audio', { controls: true, hidden: !state.audio });
    if (state.audio) player.src = URL.createObjectURL(state.audio.blob);
    const box = el('div', { class: 'sv-voice' }, recBtn, el('div', { class: 'sv-vmeta' }, title, sub, wave), player);
    const pickMime = () => ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'].find(m => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
    let stopped = null;
    async function start() {
      err.textContent = '';
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
      catch (e) { err.textContent = 'Microphone access was blocked. You can type your answer instead.'; return; }
      const mime = pickMime();
      rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
      chunks = []; sec = 0;
      stopped = new Promise(res => {
        rec.onstop = () => {
          stream.getTracks().forEach(t => t.stop()); cancelAnimationFrame(raf); wave.hidden = true;
          const type = (rec.mimeType || mime || 'audio/webm').split(';')[0];
          const blob = new Blob(chunks, { type });
          if (sec < 1 || blob.size < 1000) { title.textContent = 'That was too short. Try again?'; sub.textContent = ''; return res(); }
          state.audio = { blob, mime: type, sec }; state.audioSent = false;
          player.src = URL.createObjectURL(blob); player.hidden = false;
          title.textContent = 'Voice note recorded'; sub.textContent = `${sec}s · listen below, or tap to record again`;
          res();
        };
      });
      rec.ondataavailable = e => e.data && e.data.size && chunks.push(e.data);
      rec.start(1000);
      recBtn.classList.add('sv-on'); recBtn.innerHTML = stopI; recBtn.setAttribute('aria-label', 'Stop recording');
      title.textContent = 'Recording… 0s'; sub.textContent = 'Tap the button to stop'; player.hidden = true; wave.hidden = false;
      timer = setInterval(() => { sec++; title.textContent = `Recording… ${sec}s`; if (sec >= MAX_REC_SEC) stop(); }, 1000);
      try {
        const ac = new (window.AudioContext || window.webkitAudioContext)();
        const an = ac.createAnalyser(); an.fftSize = 64; ac.createMediaStreamSource(stream).connect(an);
        const data = new Uint8Array(an.frequencyBinCount); const bars = [...wave.children];
        const loop = () => { an.getByteFrequencyData(data); bars.forEach((b, k) => b.style.height = (4 + (data[k] || 0) / 255 * 22) + 'px'); raf = requestAnimationFrame(loop); };
        loop();
      } catch (e) { /* level meter is optional */ }
    }
    function stop() {
      clearInterval(timer);
      recBtn.classList.remove('sv-on'); recBtn.innerHTML = mic; recBtn.setAttribute('aria-label', 'Record again');
      if (rec && rec.state !== 'inactive') rec.stop();
    }
    recBtn.addEventListener('click', () => (rec && rec.state === 'recording') ? stop() : start());
    const go = async () => {
      if (rec && rec.state === 'recording') { stop(); await stopped; }
      state.a.story = text.value.trim();
      next();
    };
    return el('div', { class: 'sv-card' }, ...head(step, w),
      canRec ? box : null, canRec ? el('p', { class: 'sv-or', text: 'or type' }) : null, text,
      el('div', { class: 'sv-act', style: 'margin-top:16px' }, okBtn('Continue  →', go), el('button', { class: 'sv-link', type: 'button', onclick: go, text: 'Skip this one' })),
      err);
  }

  // ---------- flow ----------
  function blobToB64(blob) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(blob); }); }
  async function next() {
    const step = STEPS[state.i];
    // Save this answer right away (questions only; name+contact are saved together when they join).
    if (state.joined && QUESTION_IDS.includes(step.id)) {
      const extra = {};
      if (step.id === 'story' && state.audio && !state.audioSent) {
        extra.audio = { b64: await blobToB64(state.audio.blob), mime: state.audio.mime, sec: state.audio.sec };
        state.audioSent = true;
      }
      if (step.id === 'updates') extra.complete = true;
      save(fieldsFor(step), extra);
    }
    state.history.push(state.i);
    show(state.i + 1);
  }
  $back.addEventListener('click', () => { if (state.history.length) show(state.history.pop()); });

  async function finish() {
    $fill.style.width = '100%'; $count.textContent = 'Done'; $back.hidden = true;
    await swap(() => el('div', { class: 'sv-card' }, el('div', { class: 'sv-saving' }, el('div', { class: 'sv-spin' }), el('span', { text: 'Saving your answers…' }))));
    await queue;
    if (!ENDPOINT) {
      return swap(() => el('div', { class: 'sv-card' }, el('h2', { class: 'sv-q', text: 'Almost there.' }),
        el('p', { class: 'sv-hint', text: 'This page is not connected to its Google Sheet yet, so your answers were not saved.' })));
    }
    try { localStorage.setItem('nw-joined', '1'); } catch (e) { /* ignore */ }
    await swap(() => el('div', { class: 'sv-card' },
      el('p', { class: 'sv-lead' }, el('span', { class: 'sv-dot', 'aria-hidden': 'true' }), "You're on the early-access list."),
      el('h2', { class: 'sv-q', text: `Thank you, ${first() || 'friend'}.` }),
      el('p', { class: 'sv-hint', text: lastSaveOk ? 'Your answers are saved. Here is the 60-second NetwArc story, if you would like to watch it again.' : 'Your connection dropped for a moment, so some answers may not have reached us. Here is the 60-second NetwArc story.' }),
      el('div', { class: 'sv-vbox' }, el('video', { controls: true, playsinline: true, preload: 'metadata', poster: 'assets/video/netwarc-explainer-poster.jpg' },
        el('source', { src: 'assets/video/netwarc-explainer.mp4', type: 'video/mp4' }),
        el('track', { kind: 'captions', src: 'assets/video/netwarc-explainer.vtt', srclang: 'en', label: 'English' }))),
      el('div', { class: 'sv-act' }, el('a', { class: 'sv-btn sv-primary', href: 'index.html' }, 'Explore NetwArc  →'), el('a', { class: 'sv-btn', href: 'solution.html' }, 'See how it works'))));
  }

  show(0);
})();
