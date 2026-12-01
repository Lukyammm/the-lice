/* Som do site: piano, cristais e efeitos, gerados no navegador (Web Audio). */

const SoundEngine = (() => {
  let ctx = null;
  let masterGain = null;
  let reverbNode = null;
  const muted = false; // o site nao tem mais botao de mudo: o som fica sempre ligado
  const MASTER = 1.25;

  // iPhone: sem isso o Web Audio fica mudo quando o celular esta no modo silencioso.
  // iOS 17+ tem a Audio Session API. Alem dela, um <audio> toca o tempo todo (Orbiter ou
  // audio mudo): enquanto ele toca, o iPhone trata a pagina como musica e o piano sai.
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
  } catch (e) { /* segue com a musica como garantia */ }

  /* ---------- Orbiter de fundo ---------- */
  // Um unico <audio> que nunca para de tocar enquanto ela esta no site:
  // Orbiter baixa (arquivo ja gravado 8 dB mais baixo) na capa e nos Atos I e II,
  // audio mudo no piano e no bolo, Orbiter normal no cartao final, do ponto onde parou.
  // Tocar direto pelo navegador, sem passar pelo Web Audio, e o caminho mais garantido no
  // iPhone: toca com a chave no silencioso e, enquanto toca, libera o som do piano tambem.
  const musicEl = document.getElementById('bgMusic');
  const SRC = { bg: 'orbiter_fundo.mp3?v=6', full: 'orbiter.mp3?v=6' };
  let silentUrl = null;
  let musicStarted = false;
  let musicMode = 'bg';
  let curKind = musicEl && musicEl.getAttribute('src') === SRC.bg ? 'bg' : null;
  let resumeAt = 0;
  let lastError = null;

  function makeSilentWavUrl() {
    const rate = 8000;
    const samples = 8000;
    const buf = new ArrayBuffer(44 + samples * 2);
    const v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + samples * 2, true); w(8, 'WAVE');
    w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, samples * 2, true);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }

  function playMusicEl() {
    if (!musicEl) return;
    try {
      const p = musicEl.play();
      if (p && p.catch) p.catch((e) => { lastError = (e && e.name) || 'erro'; });
    } catch (e) {
      lastError = (e && e.name) || 'erro';
    }
  }

  function setSource(kind, at) {
    if (!musicEl) return;
    if (curKind === kind) {
      if (musicEl.paused) playMusicEl();
      return;
    }
    curKind = kind;
    let url = SRC[kind];
    if (kind === 'silent') {
      if (!silentUrl) silentUrl = makeSilentWavUrl();
      url = silentUrl;
    }
    musicEl.loop = true;
    musicEl.src = url;
    if (at > 0.5) {
      const seek = () => {
        musicEl.removeEventListener('loadedmetadata', seek);
        try { musicEl.currentTime = at; } catch (e) { /* segue do inicio */ }
      };
      musicEl.addEventListener('loadedmetadata', seek);
    }
    playMusicEl();
  }

  if (musicEl) {
    musicEl.addEventListener('error', () => {
      // a musica nao carregou (rede): fica o audio mudo, que mantem o piano com som no iPhone
      if (curKind !== 'silent') {
        lastError = 'musica nao carregou';
        curKind = null;
        setSource('silent', 0);
      }
    });
  }

  function songTime() {
    return (curKind === 'bg' || curKind === 'full') ? (musicEl.currentTime || 0) : resumeAt;
  }

  // Chamar dentro do toque em "Abrir presente", antes de criar o Web Audio
  function startMusic(mode = 'bg') {
    if (!musicEl) return;
    musicStarted = true;
    musicMode = mode;
    setSource(mode === 'off' ? 'silent' : mode, 0);
  }

  function setMusicMode(mode) {
    if (!musicEl || !musicStarted || mode === musicMode) return;
    if (mode === 'off') {
      resumeAt = songTime();
      musicMode = mode;
      setSource('silent', 0);
      return;
    }
    const at = musicMode === 'off' ? resumeAt : songTime();
    musicMode = mode;
    setSource(mode, at);
  }

  function musicShouldPlay() {
    return musicStarted && !!musicEl && !document.hidden;
  }

  function musicState() {
    return {
      mode: musicMode,
      kind: curKind,
      paused: musicEl ? musicEl.paused : null,
      time: musicEl ? Math.round(musicEl.currentTime * 10) / 10 : null,
      src: musicEl ? (musicEl.currentSrc || '').split('/').pop().slice(0, 24) : null,
      ctx: ctx ? ctx.state : null,
      lastError
    };
  }

  // Saiu do site (WhatsApp, tela bloqueada): pausa. Voltou: retoma (ou no proximo toque).
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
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
    return ctx;
  }

  // Todo toque reabre o audio se o iPhone tiver pausado (volta do WhatsApp, ligacao).
  ['touchend', 'click'].forEach((type) => {
    document.addEventListener(type, () => {
      if (ctx && ctx.state !== 'running') ensureContext();
      if (musicShouldPlay() && musicEl.paused) playMusicEl();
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
