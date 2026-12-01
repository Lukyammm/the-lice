/* Som do site: piano, cristais e efeitos, gerados no navegador (Web Audio). */

const SoundEngine = (() => {
  let ctx = null;
  let masterGain = null;
  let reverbNode = null;
  const muted = false; // o site nao tem mais botao de mudo: o som fica sempre ligado
  const MASTER = 1.25;

  // iPhone: sem isso o Web Audio fica mudo quando o celular esta no modo silencioso.
  // iOS 17+ tem a Audio Session API. Alem dela, a Orbiter toca num elemento <audio>
  // que nunca para (fica em volume zero no piano e no bolo): enquanto um <audio> toca,
  // o iPhone trata a pagina como "reproducao" e o piano sai mesmo no silencioso.
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
  } catch (e) { /* segue com a musica como garantia */ }

  /* ---------- Orbiter de fundo ---------- */
  let musicEl = document.getElementById('bgMusic');
  const LEVEL = { bg: 0.42, full: 1, off: 0 };
  let musicGain = null;
  let musicAnalyser = null;
  let needPlain = false;
  let plainMode = false;
  let musicRouted = false;
  let musicFailed = !musicEl;
  let musicStarted = false;
  let musicMode = 'bg';
  let resumeAt = 0;
  let fadeTimer = null;

  if (musicEl) {
    musicEl.addEventListener('error', () => {
      musicFailed = true;
      unlockSilentMode();
    });
  }

  function playMusicEl() {
    if (musicFailed || !musicEl.paused) return;
    try {
      const p = musicEl.play();
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* tenta de novo no proximo toque */ }
  }

  // Passa a musica pelo Web Audio: e o unico jeito de mudar o volume dela no iPhone.
  function routeMusic() {
    if (musicRouted || musicFailed || !ctx) return;
    try {
      const src = ctx.createMediaElementSource(musicEl);
      musicAnalyser = ctx.createAnalyser();
      musicAnalyser.fftSize = 2048;
      musicGain = ctx.createGain();
      musicGain.gain.value = 0;
      src.connect(musicAnalyser);
      musicAnalyser.connect(musicGain);
      musicGain.connect(ctx.destination);
      musicRouted = true;
    } catch (e) {
      musicRouted = false;
    }
  }

  // Confere se a musica esta mesmo saindo pelo Web Audio. Se estiver muda (audio travado,
  // bug do aparelho), no proximo toque ela passa a tocar direto pelo navegador.
  function verifyMusic() {
    if (!musicRouted || plainMode || musicFailed || document.hidden) return;
    if (musicEl.paused || musicEl.currentTime < 0.8) {
      setTimeout(verifyMusic, 1500);
      return;
    }
    if (!ctx || ctx.state !== 'running') {
      needPlain = true;
      return;
    }
    const data = new Float32Array(musicAnalyser.fftSize);
    let reads = 0;
    let peak = 0;
    const probe = setInterval(() => {
      try {
        musicAnalyser.getFloatTimeDomainData(data);
        for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
      } catch (e) { /* sem leitura: conta como mudo */ }
      reads += 1;
      if (reads >= 6) {
        clearInterval(probe);
        if (peak === 0) needPlain = true;
      }
    }, 120);
  }

  function switchToPlainMusic() {
    if (plainMode) return;
    plainMode = true;
    needPlain = false;
    const at = musicEl.currentTime || 0;
    const src = musicEl.currentSrc || musicEl.src;
    try { musicEl.pause(); } catch (e) { /* segue */ }
    const el = document.createElement('audio');
    el.setAttribute('playsinline', '');
    el.preload = 'auto';
    el.loop = true;
    el.src = src;
    document.body.appendChild(el);
    musicEl = el;
    musicRouted = false;
    try { el.currentTime = at; } catch (e) { /* comeca do inicio */ }
    try { el.volume = LEVEL[musicMode]; } catch (e) { /* iPhone: volume fixo */ }
    if (musicMode !== 'off') playMusicEl();
  }

  function applyLevel(level, seconds) {
    if (musicRouted) {
      const now = ctx.currentTime;
      musicGain.gain.cancelScheduledValues(now);
      musicGain.gain.setValueAtTime(musicGain.gain.value, now);
      musicGain.gain.linearRampToValueAtTime(level, now + seconds);
      return;
    }
    // Sem Web Audio: volume do proprio elemento (no iPhone ele nao muda, entao pausa no zero)
    clearInterval(fadeTimer);
    const from = musicEl.volume;
    const steps = Math.max(1, Math.round(seconds * 20));
    let i = 0;
    if (level > 0) playMusicEl();
    fadeTimer = setInterval(() => {
      i += 1;
      try { musicEl.volume = Math.min(1, Math.max(0, from + (level - from) * (i / steps))); } catch (e) { /* iPhone */ }
      if (i >= steps) {
        clearInterval(fadeTimer);
        if (level === 0) musicEl.pause();
      }
    }, 50);
  }

  function startMusic(mode = 'bg') {
    ensureContext();
    // Garantia extra do modo silencioso: um <audio> mudo, iniciado uma vez so, antes da musica
    startSilentLoop();
    if (musicFailed) return;
    routeMusic();
    musicStarted = true;
    musicMode = mode;
    if (!musicRouted) {
      try { musicEl.volume = 0; } catch (e) { /* iPhone */ }
    }
    playMusicEl();
    applyLevel(LEVEL[mode], 1.5);
    setTimeout(verifyMusic, 2500);
  }

  function setMusicMode(mode) {
    if (musicFailed || !musicStarted || mode === musicMode) return;
    const prev = musicMode;
    musicMode = mode;
    if (mode === 'off') {
      resumeAt = musicEl.currentTime || 0;
      applyLevel(0, 1.4);
      return;
    }
    if (prev === 'off' && mode === 'full') {
      // no cartao final a musica continua de onde parou antes do piano
      try { musicEl.currentTime = resumeAt; } catch (e) { /* segue de onde estiver */ }
    }
    playMusicEl();
    applyLevel(LEVEL[mode], mode === 'full' ? 2.2 : 1.2);
    setTimeout(verifyMusic, 2500);
  }

  function musicShouldPlay() {
    return musicStarted && !musicFailed && (musicRouted || musicMode !== 'off');
  }

  function musicState() {
    return {
      mode: musicMode,
      routed: musicRouted,
      plain: plainMode,
      needPlain,
      failed: musicFailed,
      paused: musicEl ? musicEl.paused : null,
      time: musicEl ? Math.round(musicEl.currentTime * 10) / 10 : null,
      gain: musicGain ? Math.round(musicGain.gain.value * 100) / 100 : null,
      ctx: ctx ? ctx.state : null
    };
  }

  /* ---------- Audio mudo para o modo silencioso do iPhone ---------- */
  let silentEl = null;
  let silentStarted = false;

  function startSilentLoop() {
    if (silentStarted) return;
    silentStarted = true;
    try {
      silentEl = document.createElement('audio');
      silentEl.setAttribute('playsinline', '');
      silentEl.setAttribute('x-webkit-airplay', 'deny');
      silentEl.preload = 'auto';
      silentEl.loop = true;
      silentEl.src = makeSilentWavUrl();
      const p = silentEl.play();
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* a musica e o ajuste do iOS seguem valendo */ }
  }

  function makeSilentWavUrl() {
    const rate = 8000;
    const samples = 4000;
    const buf = new ArrayBuffer(44 + samples * 2);
    const v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + samples * 2, true); w(8, 'WAVE');
    w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, samples * 2, true);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }

  // Se a musica nao carregar, o audio mudo passa a ser a garantia e volta a tocar a cada toque
  function unlockSilentMode() {
    if (!musicFailed) return;
    try {
      if (!silentEl) {
        silentStarted = false;
        startSilentLoop();
        return;
      }
      if (silentEl.paused) {
        const p = silentEl.play();
        if (p && p.catch) p.catch(() => {});
      }
    } catch (e) { /* sem plano B, o resto do site segue */ }
  }

  // Saiu do site (WhatsApp, tela bloqueada): pausa a musica. Voltou: retoma.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (silentEl && !silentEl.paused) silentEl.pause();
      if (musicEl && !musicEl.paused) musicEl.pause();
      return;
    }
    if (ctx && ctx.state !== 'running') {
      try {
        const p = ctx.resume();
        if (p && p.catch) p.catch(() => {});
      } catch (e) { /* tenta de novo no proximo toque */ }
    }
    if (musicShouldPlay()) playMusicEl();
  });

  const NOTE_FREQS = {
    'G2': 98.00,
    'A2': 110.00,
    'B2': 123.47,
    'D3': 146.83,
    'E3': 164.81,
    'F#3': 185.00,
    'G3': 196.00,
    'A3': 220.00,
    'A#3': 233.08,
    'B3': 246.94,
    'C#4': 277.18,
    'D4': 293.66,
    'D#4': 311.13,
    'E4': 329.63,
    'F4': 349.23,
    'F#4': 369.99,
    'G4': 392.00,
    'G#4': 415.30,
    'A4': 440.00,
    'A#4': 466.16,
    'B4': 493.88,
    'C5': 523.25,
    'C#5': 554.37,
    'D5': 587.33,
    'D#5': 622.25,
    'E5': 659.25,
    'F5': 698.46,
    'F#5': 739.99,
    'G5': 783.99,
    'A5': 880.00,
    'B5': 987.77,
    'D6': 1174.66
  };

  // Eco leve feito com dois atrasos realimentados. O reverb anterior (convolucao de 2,2 s)
  // pesava demais no processador do celular e o piano chiava.
  function buildLightReverb(c, out) {
    const input = c.createGain();
    const wet = c.createGain();
    wet.gain.value = 0.3;
    [[0.113, 0.34], [0.171, 0.28]].forEach(([time, feedback]) => {
      const d = c.createDelay(1);
      d.delayTime.value = time;
      const damp = c.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 2400;
      const fb = c.createGain();
      fb.gain.value = feedback;
      input.connect(d);
      d.connect(damp);
      damp.connect(fb);
      fb.connect(d);
      damp.connect(wet);
    });
    wet.connect(out);
    return input;
  }

  // Limite de notas soando juntas: passou disso, a mais antiga some rapido.
  const MAX_VOICES = 14;
  const voices = [];

  function registerVoice(c, voiceGain, endTime, oscs) {
    const now = c.currentTime;
    for (let i = voices.length - 1; i >= 0; i--) {
      if (voices[i].end <= now) voices.splice(i, 1);
    }
    voices.push({ g: voiceGain, end: endTime, oscs });
    while (voices.length > MAX_VOICES) {
      const old = voices.shift();
      try { old.g.gain.setTargetAtTime(0, now, 0.015); } catch (e) { /* ja acabou */ }
      // desliga de verdade, senao os osciladores seguem gastando processador ate o fim da nota
      old.oscs.forEach((o) => {
        try { o.stop(now + 0.09); } catch (e) { /* ja parou */ }
      });
    }
  }

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        try {
          ctx = new AudioCtx({ latencyHint: 'balanced' });
        } catch (e) {
          ctx = new AudioCtx();
        }
        masterGain = ctx.createGain();
        masterGain.gain.value = MASTER;

        // Limitador: segura os picos para o som nunca estourar no alto-falante
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -12;
        comp.knee.value = 4;
        comp.ratio.value = 12;
        comp.attack.value = 0.002;
        comp.release.value = 0.2;
        comp.connect(ctx.destination);

        reverbNode = buildLightReverb(ctx, masterGain);

        masterGain.connect(comp);
      } catch (e) {
        ctx = null;
        return null;
      }
    }
    // No iPhone o estado pode ser "suspended" ou "interrupted" (ligacao, troca de app).
    if (ctx.state !== 'running') {
      try {
        const p = ctx.resume();
        if (p && p.catch) p.catch(() => {});
      } catch (e) { /* tenta de novo no proximo toque */ }
    }
    unlockSilentMode();
    return ctx;
  }

  // Todo toque reabre o audio se o iPhone tiver pausado (volta do WhatsApp, ligacao).
  ['touchend', 'click'].forEach((type) => {
    document.addEventListener(type, () => {
      if (ctx && ctx.state !== 'running') ensureContext();
      if (needPlain) switchToPlainMusic();
      if (musicShouldPlay() && musicEl.paused) playMusicEl();
      if (musicFailed) unlockSilentMode();
    }, { passive: true, capture: true });
  });

  // Nota de piano leve: 2 osciladores por nota (antes eram 5), cauda curta.
  function playPianoNote(noteName, velocity = 0.72, duration = 1.8, delaySec = 0) {
    const c = ensureContext();
    if (!c || muted) return;
    const freq = NOTE_FREQS[noteName];
    if (!freq) return;

    const now = c.currentTime + delaySec;
    const dur = Math.min(duration, 2.2);

    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(3000, freq * 5), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(520, freq * 2), now + dur * 0.6);
    filter.Q.value = 0.6;

    const noteGain = c.createGain();
    const peak = 0.3 * velocity;
    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.linearRampToValueAtTime(peak, now + 0.012);
    noteGain.gain.exponentialRampToValueAtTime(peak * 0.4, now + 0.3);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const body = c.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(freq, now);

    const bright = c.createOscillator();
    bright.type = 'sine';
    bright.frequency.setValueAtTime(freq * 2, now);
    const brightGain = c.createGain();
    brightGain.gain.value = 0.22;

    body.connect(filter);
    bright.connect(brightGain);
    brightGain.connect(filter);
    filter.connect(noteGain);

    const voiceGain = c.createGain();
    noteGain.connect(voiceGain);
    voiceGain.connect(masterGain);
    voiceGain.connect(reverbNode);

    body.start(now);
    bright.start(now);
    body.stop(now + dur + 0.05);
    bright.stop(now + dur + 0.05);

    registerVoice(c, voiceGain, now + dur + 0.05, [body, bright]);
  }

  function playWaltzChord(bassNote, upperNotes = [], velocity = 0.44) {
    playPianoNote(bassNote, velocity * 0.95, 2.0, 0);
    upperNotes.forEach((n, idx) => {
      playPianoNote(n, velocity * 0.6, 1.5, 0.18 + idx * 0.03);
    });
  }

  function playCrystalChime(stepIndex) {
    const c = ensureContext();
    if (!c || muted) return;
    const scale = ['D5', 'E5', 'F#5', 'A5', 'B5', 'D5', 'F#5', 'A5', 'D6'];
    const note = scale[stepIndex % scale.length];
    const freq = NOTE_FREQS[note] || 880;
    const now = c.currentTime;

    const osc1 = c.createOscillator();
    const osc2 = c.createOscillator();
    const g = c.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2.004, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);

    const g2 = c.createGain();
    g2.gain.value = 0.25;

    osc1.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(masterGain);
    g.connect(reverbNode);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.15);
    osc2.stop(now + 1.15);
  }

  function playRewardArpeggio() {
    const notes = ['D4', 'F#4', 'A4', 'C#5', 'D5', 'F#5'];
    notes.forEach((n, i) => {
      playPianoNote(n, 0.55, 2.2, i * 0.085);
    });
  }

  function playPassinhoBeat() {
    const c = ensureContext();
    if (!c || muted) return;
    const now = c.currentTime;
    const kickTimes = [0, 0.26, 0.44, 0.72, 0.98, 1.16];
    kickTimes.forEach((t, i) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i % 2 === 0 ? 150 : 120, now + t);
      osc.frequency.exponentialRampToValueAtTime(42, now + t + 0.14);
      g.gain.setValueAtTime(0.28, now + t);
      g.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.16);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now + t);
      osc.stop(now + t + 0.18);
    });
    ['D5', 'F#5', 'G5', 'A5'].forEach((n, i) => {
      playPianoNote(n, 0.42, 0.35, 0.12 + i * 0.28);
    });
  }

  function playCandleBlow() {
    const c = ensureContext();
    if (!c || muted) return;
    const now = c.currentTime;

    const bufSize = Math.floor(c.sampleRate * 0.45);
    const buffer = c.createBuffer(1, bufSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = c.createBufferSource();
    noise.buffer = buffer;

    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.4);
    filter.Q.value = 1.4;

    const g = c.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.2, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    noise.connect(filter);
    filter.connect(g);
    g.connect(masterGain);
    noise.start(now);

    ['G2', 'D3', 'B3', 'D4', 'F#4', 'B4', 'D5'].forEach((n, i) => {
      playPianoNote(n, 0.52, 3.2, 0.35 + i * 0.08);
    });
  }

  function playSoftTap() {
    playPianoNote('A4', 0.5, 0.6, 0);
  }

  // Se o audio falhar por qualquer motivo, o site continua andando sem som.
  const safe = (fn) => (...args) => {
    try {
      return fn(...args);
    } catch (e) {
      return null;
    }
  };

  return {
    ensureContext: safe(ensureContext),
    startMusic: safe(startMusic),
    setMusicMode: safe(setMusicMode),
    musicState: safe(musicState),
    playPianoNote: safe(playPianoNote),
    playWaltzChord: safe(playWaltzChord),
    playCrystalChime: safe(playCrystalChime),
    playRewardArpeggio: safe(playRewardArpeggio),
    playPassinhoBeat: safe(playPassinhoBeat),
    playCandleBlow: safe(playCandleBlow),
    playSoftTap: safe(playSoftTap)
  };
})();
