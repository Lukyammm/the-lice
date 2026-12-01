/* Som do site: piano, cristais e efeitos, gerados no navegador (Web Audio). */

const SoundEngine = (() => {
  let ctx = null;
  let masterGain = null;
  let reverbNode = null;
  let muted = false;

  // iPhone: sem isso o Web Audio fica mudo quando o celular esta no modo silencioso.
  // iOS 17+ tem a Audio Session API; nos mais antigos, um audio HTML silencioso em loop
  // muda a sessao de audio para "reproducao" e o som passa a sair mesmo no silencioso.
  const hasAudioSession = (() => {
    try {
      if (navigator.audioSession) {
        navigator.audioSession.type = 'playback';
        return true;
      }
    } catch (e) { /* segue com o plano B */ }
    return false;
  })();

  let silentEl = null;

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

  function unlockSilentMode() {
    if (hasAudioSession) return;
    try {
      if (!silentEl) {
        silentEl = document.createElement('audio');
        silentEl.setAttribute('playsinline', '');
        silentEl.setAttribute('x-webkit-airplay', 'deny');
        silentEl.preload = 'auto';
        silentEl.loop = true;
        silentEl.src = makeSilentWavUrl();
      }
      if (silentEl.paused) {
        const p = silentEl.play();
        if (p && p.catch) p.catch(() => {});
      }
    } catch (e) { /* sem plano B, o resto do site segue */ }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (silentEl && !silentEl.paused) silentEl.pause();
    } else if (ctx && ctx.state !== 'running') {
      try {
        const p = ctx.resume();
        if (p && p.catch) p.catch(() => {});
      } catch (e) { /* tenta de novo no proximo toque */ }
    }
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

  function createImpulseResponse(audioCtx, duration = 2.4, decay = 2.8) {
    const rate = audioCtx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = audioCtx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.45;
      }
    }
    return impulse;
  }

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
        masterGain = ctx.createGain();
        masterGain.gain.value = muted ? 0 : 0.85;

        // Reverb leve de sala
        reverbNode = ctx.createConvolver();
        reverbNode.buffer = createImpulseResponse(ctx, 2.2, 2.6);

        const wetGain = ctx.createGain();
        wetGain.gain.value = 0.34;
        reverbNode.connect(wetGain);
        wetGain.connect(masterGain);

        masterGain.connect(ctx.destination);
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
    }, { passive: true, capture: true });
  });

  function setMuted(isMuted) {
    muted = isMuted;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, ctx.currentTime, 0.03);
    }
  }

  function isMuted() {
    return muted;
  }

  function playPianoNote(noteName, velocity = 0.72, duration = 2.4, delaySec = 0) {
    const c = ensureContext();
    if (!c || muted) return;
    const freq = NOTE_FREQS[noteName];
    if (!freq) return;

    const now = c.currentTime + delaySec;

    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(2600, freq * 5.2), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 1.9), now + duration * 0.7);
    filter.Q.value = 0.7;

    const noteGain = c.createGain();
    const peak = 0.24 * velocity;
    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.linearRampToValueAtTime(peak, now + 0.014);
    noteGain.gain.exponentialRampToValueAtTime(peak * 0.42, now + 0.32);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const partials = [
      { mult: 1.0, type: 'triangle', gain: 0.78, detune: -2 },
      { mult: 1.0, type: 'sine', gain: 0.55, detune: 2.2 },
      { mult: 2.0, type: 'sine', gain: 0.22, detune: 0 },
      { mult: 3.0, type: 'sine', gain: 0.06, detune: 1 }
    ];

    partials.forEach((p) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = p.type;
      osc.frequency.setValueAtTime(freq * p.mult, now);
      osc.detune.setValueAtTime(p.detune, now);
      g.gain.value = p.gain;
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      osc.stop(now + duration + 0.05);
    });

    const hammerOsc = c.createOscillator();
    const hammerGain = c.createGain();
    hammerOsc.type = 'sine';
    hammerOsc.frequency.setValueAtTime(freq * 0.5, now);
    hammerGain.gain.setValueAtTime(0.035 * velocity, now);
    hammerGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    hammerOsc.connect(hammerGain);
    hammerGain.connect(noteGain);
    hammerOsc.start(now);
    hammerOsc.stop(now + 0.05);

    filter.connect(noteGain);
    noteGain.connect(masterGain);
    noteGain.connect(reverbNode);
  }

  function playWaltzChord(bassNote, upperNotes = [], velocity = 0.44) {
    playPianoNote(bassNote, velocity * 1.05, 2.8, 0);
    upperNotes.forEach((n, idx) => {
      playPianoNote(n, velocity * 0.72, 2.0, 0.18 + idx * 0.025);
      playPianoNote(n, velocity * 0.45, 1.5, 0.52 + idx * 0.02);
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
    playPianoNote('A4', 0.32, 0.55, 0);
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
    setMuted: safe(setMuted),
    isMuted,
    playPianoNote: safe(playPianoNote),
    playWaltzChord: safe(playWaltzChord),
    playCrystalChime: safe(playCrystalChime),
    playRewardArpeggio: safe(playRewardArpeggio),
    playPassinhoBeat: safe(playPassinhoBeat),
    playCandleBlow: safe(playCandleBlow),
    playSoftTap: safe(playSoftTap)
  };
})();
