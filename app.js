(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const theatre = byId('theatre');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const config = window.GIFT_CONFIG;

  for (let i = 0; i < 88; i++) {
    const star = document.createElement('i');
    star.style.left = Math.random() * 100 + '%';
    star.style.top = Math.random() * 100 + '%';
    star.style.width = (i % 7 ? 3 + Math.random() * 6 : 15) + 'px';
    star.style.animationDelay = -Math.random() * 4 + 's';
    byId('stars').append(star);
  }

  // Fireworks sit behind the cake. Foil falls in front along the outer edges.
  const sky = byId('fireworks').getContext('2d');
  const foil = byId('confetti').getContext('2d');
  const colors = ['#ffde88', '#fff4d5', '#ff8e9a', '#ffb332', '#ff546a', '#fff9ba'];
  const tau = Math.PI * 2;
  let frame, particles = [], start;
  let width, height, unit;

  function resetEffects() {
    cancelAnimationFrame(frame);
    particles = [];
    for (const ctx of [sky, foil]) {
      if (ctx) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    }
  }

  function resize() {
    if (!sky || !foil) return;
    resetEffects();
    width = theatre.clientWidth;
    height = theatre.clientHeight;
    unit = Math.min(width, height, 850);
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    for (const ctx of [sky, foil]) {
      ctx.canvas.width = Math.round(width * scale);
      ctx.canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    }
  }

  function burst(x, y, delay, n) {
    const hue = colors[n % colors.length];
    for (let i = 0; i < 74; i++) {
      const angle = tau * i / 74;
      const velocity = unit * (.14 + .2 * Math.random());
      particles.push({
        x: x * width, y: y * height, delay, life: .9 + Math.random() * .75,
        vx: velocity * Math.cos(angle), vy: velocity * Math.sin(angle),
        color: i % 3 ? hue : '#fff6cf', size: .9 + Math.random() * 1.8
      });
    }
  }

  function celebrate(delay = 0) {
    if (reduced.matches || !sky || !foil) return;
    resetEffects();
    start = performance.now() + delay;
    const edge = width > height ? .24 : .16;
    burst(edge, .31, 0, 0);
    burst(1 - edge, .25, .18, 2);
    burst(.68, .48, .65, 3);
    burst(.31, .46, .9, 1);
    burst(edge, .17, 1.45, 2);
    burst(1 - edge, .35, 1.6, 0);
    for (let i = 0; i < 145; i++) {
      const sign = i % 2 ? 1 : -1;
      const x = .5 + sign * (.17 + Math.random() * .34);
      particles.push({
        foil: true, x: x * width, y: -14, delay: Math.random() * 1.25,
        vx: sign * (Math.random() - .42) * unit * .065,
        vy: height * (.12 + .17 * Math.random()), life: 3.65,
        color: colors[i % colors.length], size: 3 + Math.random() * 4, spin: Math.random() * 6 + 3
      });
    }
    frame = requestAnimationFrame(draw);
  }

  function draw(now) {
    const time = (now - start) / 1000;
    sky.clearRect(0, 0, width, height);
    foil.clearRect(0, 0, width, height);
    let remaining = false;
    for (const p of particles) {
      const t = time - p.delay;
      if (t >= p.life) continue;
      remaining = true;
      if (t < 0) continue;
      if (p.foil) {
        const angle = t * p.spin;
        const x = p.x + p.vx * t + Math.sin(angle * .5) * 15;
        const y = p.y + p.vy * t + .075 * height * t * t;
        if (y > height + 15 || Math.abs(x / width - .5) < .16) continue;
        foil.save();
        foil.translate(x, y);
        foil.rotate(angle * .55);
        foil.globalAlpha = .75 * Math.min(1, (p.life - t) * 2);
        foil.fillStyle = p.color;
        foil.fillRect(-p.size, -p.size / 2, p.size * 2, p.size * Math.cos(angle));
        foil.restore();
      } else {
        const distance = (1 - Math.exp(-2.1 * t)) / 2.1;
        const tail = Math.min(t, .07) * Math.exp(-2.1 * t);
        const x = p.x + distance * p.vx;
        const y = p.y + distance * p.vy + unit * .046 * t * t;
        sky.globalAlpha = Math.pow(1 - t / p.life, 1.4);
        sky.strokeStyle = p.color;
        sky.lineWidth = p.size;
        sky.lineCap = 'round';
        sky.beginPath();
        sky.moveTo(x - tail * p.vx, y - tail * p.vy - t * 2);
        sky.lineTo(x, y);
        sky.stroke();
      }
    }
    if (remaining) frame = requestAnimationFrame(draw);
    else resetEffects();
  }

  let audio;
  const sound = byId('sound');
  function chime(delay = 0) {
    if (sound.getAttribute('aria-pressed') !== 'true') return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      audio ??= new Audio();
      audio.resume().catch(() => {});
      const time = audio.currentTime + delay;
      [523.25, 659.25, 784, 1046.5].forEach((hz, i) => {
        const when = time + i * .12;
        const note = audio.createOscillator();
        const level = audio.createGain();
        note.frequency.value = hz;
        level.gain.setValueAtTime(0, when);
        level.gain.linearRampToValueAtTime(.05, when + .015);
        level.gain.exponentialRampToValueAtTime(.0001, when + .9);
        note.connect(level).connect(audio.destination);
        note.start(when);
        note.stop(when + 1);
      });
    } catch { sound.setAttribute('aria-pressed', 'false'); }
  }
  function silence() {
    if (audio) audio.close().catch(() => {});
    audio = null;
  }
  sound.addEventListener('click', () => {
    const enabled = sound.getAttribute('aria-pressed') !== 'true';
    sound.setAttribute('aria-pressed', String(enabled));
    if (enabled) chime();
    else silence();
  });

  function setScene(open) {
    theatre.classList.toggle('playing', open);
    const active = byId(open ? 'show' : 'cover');
    const inactive = byId(open ? 'cover' : 'show');
    active.inert = false;
    active.removeAttribute('aria-hidden');
    byId(open ? 'greeting' : 'open').focus({preventScroll: true});
    inactive.inert = true;
    inactive.setAttribute('aria-hidden', 'true');
    if (open) {
      celebrate(430);
      chime(.38);
    } else {
      resetEffects();
      silence();
    }
  }

  const act = byId('act');
  const speech = byId('speech');
  const initialSpeech = speech.textContent;
  const hint = byId('hint');
  const initialHint = hint.textContent;
  const trigger = byId('open');
  const initialLabel = trigger.getAttribute('aria-label');
  let timer;

  // Schedule only the next beat, so a suspended tab cannot fire all lines at once.
  function cue(name) {
    clearTimeout(timer);
    act.dataset.cue = name;
    switch (name) {
      case 'waiting':
        speech.textContent = initialSpeech;
        hint.textContent = initialHint;
        trigger.setAttribute('aria-label', initialLabel);
        break;
      case 'reply':
        speech.textContent = config.reply;
        hint.textContent = '跳过对话';
        trigger.setAttribute('aria-label', '跳过对话');
        timer = setTimeout(() => cue('call'), 1300);
        break;
      case 'call':
        speech.textContent = '喵——';
        timer = setTimeout(() => cue('exit'), 800);
        break;
      case 'exit':
        speech.textContent = config.answer;
        timer = setTimeout(() => cue('birthday'), reduced.matches ? 950 : 1550);
        break;
      case 'birthday':
        setScene(true);
        break;
    }
  }

  trigger.addEventListener('click', () => {
    if (act.dataset.cue === 'waiting') cue('reply');
    else if (act.dataset.cue !== 'birthday') cue('birthday');
  });
  byId('replay').addEventListener('click', () => {
    cue('waiting');
    setScene(false);
  });
  byId('cake').addEventListener('click', () => {
    celebrate();
    chime();
  });

  const picker = byId('gift-dialog');
  const form = byId('gift-form');
  const giftTitle = byId('gift-title');
  const giftHint = byId('gift-hint');
  const confirmGift = byId('confirm-gift');
  const otherChoice = byId('all-gifts');
  const giftLabel = byId('gift-label');
  const chooseTitle = giftTitle.textContent;
  const chooseHint = giftHint.textContent;

  const delivery = document.documentElement?.dataset.delivery === 'enabled';
  const details = byId('delivery-form');
  const prompt = byId('delivery-prompt');
  const send = byId('send-delivery');
  let sending = false;
  let requestId;

  function setChosen(chosen) {
    const offer = chosen && delivery;
    prompt.hidden = !offer;
    otherChoice.hidden = confirmGift.hidden = offer;

    form.classList.toggle('chosen', chosen);
    for (const input of form.elements.gift) {
      input.closest('label').hidden = chosen && !input.checked;
    }
    giftTitle.textContent = offer ? '礼物准备发货啦 📦' : chosen ? '就它啦！' : chooseTitle;
    giftHint.textContent = chooseHint;
    confirmGift.textContent = chosen ? '回到生日贺卡' : '就选这个';
    otherChoice.textContent = chosen ? '重新挑一件' : '小孩子才做选择';
    giftLabel.textContent = chosen ? '看看选的礼物' : '还有一份礼物';
    giftTitle.focus();
  }

  byId('pick-gift').addEventListener('click', () => {
    picker.showModal();
    giftTitle.focus();
  });
  byId('close-gift').addEventListener('click', () => picker.close());
  form.addEventListener('change', () => {
    confirmGift.disabled = !form.elements.gift.value;
    giftTitle.textContent = chooseTitle;
    giftHint.textContent = chooseHint;
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (form.classList.contains('chosen')) return picker.close();
    if (!form.elements.gift.value) return;
    setChosen(true);
    chime();
  });
  otherChoice.addEventListener('click', () => {
    if (form.classList.contains('chosen')) return setChosen(false);
    giftTitle.textContent = '三件都想要？';
    giftHint.textContent = '今天寿星可以讨价还价。';
    giftTitle.focus();
  });

  if (delivery) {
    const error = byId('delivery-error');
    const done = byId('delivery-done');
    const backToOffer = () => {
      if (details.hidden) return;
      details.reset();
      details.hidden = true;
      error.textContent = '';
      requestId = null;
      form.hidden = false;
      setChosen(true);
    };
    picker.addEventListener('cancel', e => { if (sending) e.preventDefault(); });
    picker.addEventListener('close', backToOffer);
    byId('choose-again').addEventListener('click', () => setChosen(false));
    for (const id of ['later','skip-delivery','finish-delivery']) {
      byId(id).addEventListener('click', () => picker.close());
    }
    byId('fill-address').addEventListener('click', () => {
      form.hidden = true;
      details.hidden = false;
      giftTitle.textContent = '寄到哪里呀？';
      byId('chosen-name').textContent = form.elements.gift.value;
      giftTitle.focus();
    });
    details.addEventListener('input', () => { error.textContent = ''; requestId = null; });
    details.addEventListener('submit', async event => {
      event.preventDefault();
      if (sending || details.hidden) return;
      const recipient = byId('recipient').value.trim();
      const phone = byId('phone').value.replace(/[\s-]/g, '');
      const station = byId('station').value.trim().replace(/\s+/g,' ');
      if (!recipient) { error.textContent = '填个取件时用的称呼吧。'; return; }
      if (!/^1[3-9]\d{9}$/.test(phone)) { error.textContent = '请检查一下 11 位手机号。'; return; }
      if (station.length < 5) { error.textContent = '请补充所在地区和驿站全名。'; return; }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const controls = [...details.elements, byId('close-gift')];
      sending = true;
      controls.forEach(el => el.disabled = true);
      send.textContent = '提交中…';
      error.textContent = '';
      try {
        requestId ||= crypto.randomUUID();
        const res = await fetch('/api/deliveries', {
          method: 'POST', headers: {'Content-Type':'application/json'},
          body: JSON.stringify({ id:requestId, gift:form.elements.gift.value, recipient, phone, station }),
          signal: controller.signal, cache: 'no-store'
        });
        if (res.status === 429) { error.textContent = '提交次数有点多，稍后再试吧。'; return; }
        if (res.status === 400) { error.textContent = '请检查收件信息再试。'; return; }
        if (!res.ok || !(await res.json()).ok) throw Error();
        details.reset();
        details.hidden = true;
        done.hidden = false;
        giftTitle.textContent = '收件信息已提交';
        giftLabel.textContent = '收件信息已提交';
        giftTitle.focus();
        chime();
      } catch {
        error.textContent = '暂时没能确认提交结果，可以重试，也可以下次再说。';
      } finally {
        clearTimeout(timer);
        controls.forEach(el => el.disabled = false);
        sending = false;
        send.textContent = '提交收件信息';
      }
    });
  }

  resize();
  window.addEventListener('resize', resize);
  reduced.addEventListener('change', resetEffects);
})();
