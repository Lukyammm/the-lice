/* ==========================================================================
   The Lice · Missão Aniversário (Edição Finlândia -7°C)
   Interactive 3-Act Experience
   ========================================================================== */

(() => {
  'use strict';

  /* ==================== 1. SNOWFALL CANVAS ==================== */
  const snowCanvas = document.getElementById('snowCanvas');
  const snowCtx = snowCanvas.getContext('2d');
  let flakes = [];
  let snowBoost = 1;

  function resizeSnow() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    snowCanvas.width = window.innerWidth * dpr;
    snowCanvas.height = window.innerHeight * dpr;
    snowCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.min(72, Math.floor(window.innerWidth / 6));
    flakes = Array.from({ length: count }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: Math.random() * 2.1 + 0.7,
      vy: Math.random() * 0.75 + 0.3,
      vx: (Math.random() - 0.5) * 0.35,
      alpha: Math.random() * 0.55 + 0.25,
      sway: Math.random() * Math.PI * 2
    }));
  }

  function animateSnow() {
    snowCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (const f of flakes) {
      f.sway += 0.014;
      f.x += f.vx + Math.sin(f.sway) * 0.28;
      f.y += f.vy * snowBoost;

      if (f.y > window.innerHeight + 6) {
        f.y = -6;
        f.x = Math.random() * window.innerWidth;
      }
      if (f.x > window.innerWidth + 6) f.x = -6;
      if (f.x < -6) f.x = window.innerWidth + 6;

      snowCtx.beginPath();
      snowCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      snowCtx.fillStyle = `rgba(232, 242, 255, ${f.alpha})`;
      snowCtx.fill();
    }
    requestAnimationFrame(animateSnow);
  }

  resizeSnow();
  window.addEventListener('resize', resizeSnow);
  requestAnimationFrame(animateSnow);

  /* ==================== 2. NAVIGATION & SOUND ==================== */
  const screens = {
    cover: document.getElementById('screenCover'),
    act1: document.getElementById('screenAct1'),
    act2: document.getElementById('screenAct2'),
    act3: document.getElementById('screenAct3'),
    cake: document.getElementById('screenCake'),
    final: document.getElementById('screenFinal')
  };

  const actDots = document.getElementById('actDots');
  const warmGlow = document.getElementById('warmGlow');
  const soundToggle = document.getElementById('soundToggle');

  function showScreen(key) {
    Object.entries(screens).forEach(([k, el]) => {
      el.classList.toggle('active', k === key);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });

    const actMap = { act1: 1, act2: 2, act3: 3, cake: 3, final: 4 };
    const currentAct = actMap[key] || 0;
    actDots.classList.toggle('visible', currentAct > 0 && currentAct <= 3);
    actDots.querySelectorAll('.act-dot').forEach((dot) => {
      const n = Number(dot.dataset.act);
      dot.classList.toggle('current', n === currentAct);
      dot.classList.toggle('done', n < currentAct);
    });

    if (key === 'final' || key === 'cake') {
      warmGlow.classList.add('lit');
    }
  }

  soundToggle.addEventListener('click', () => {
    SoundEngine.ensureContext();
    const next = !SoundEngine.isMuted();
    SoundEngine.setMuted(next);
    soundToggle.classList.toggle('muted', next);
  });

  document.getElementById('btnStart').addEventListener('click', () => {
    SoundEngine.ensureContext();
    SoundEngine.playSoftTap();
    initAct1();
    showScreen('act1');
  });

  /* ==================== 3. ACT 1: 108 CRYSTAL BALLS ==================== */
  const crystalsGrid = document.getElementById('crystalsGrid');
  const crystalCountEl = document.getElementById('crystalCount');
  const crystalBar = document.getElementById('crystalBar');
  const act1Status = document.getElementById('act1Status');
  const pradaReward = document.getElementById('pradaReward');

  const JUMP_COUNTS = [12, 27, 44, 63, 78, 91, 101, 106, 108];
  const CRYSTAL_QUIPS = [
    'Tirando um por um esses fios...',
    'Água, sabão e paciência finlandesa.',
    'Limpeza metódica nível profissional.',
    'Quem levanta sofá sozinha limpa isso rindo.',
    'Pintou parede à meia-noite e sobreviveu.',
    'Quase lá. A cozinha ainda levou mais horas.',
    'Faltam só algumas bolinhas...',
    'Última bolinha do lustre!',
    '108/108! Brilhando mais que neve nova.'
  ];

  let cleanedCount = 0;
  let isSwipingCrystals = false;

  function initAct1() {
    cleanedCount = 0;
    crystalCountEl.textContent = '0';
    crystalBar.style.width = '0%';
    act1Status.textContent = 'Toque ou passe o dedo nas bolinhas para lavar na mão.';
    pradaReward.classList.remove('show');
    pradaReward.setAttribute('aria-hidden', 'true');
    warmGlow.classList.remove('lit');

    crystalsGrid.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'crystal-item';
      btn.dataset.idx = String(i);
      btn.setAttribute('aria-label', `Cristal ${i + 1}`);
      btn.innerHTML = `
        <span class="crystal-wire"></span>
        <span class="crystal-orb"><span>${i + 1}</span></span>
      `;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        isSwipingCrystals = true;
        polishCrystal(btn);
      });
      crystalsGrid.appendChild(btn);
    }
  }

  crystalsGrid.addEventListener('pointermove', (e) => {
    if (!isSwipingCrystals) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const btn = el && el.closest ? el.closest('.crystal-item') : null;
    if (btn) polishCrystal(btn);
  });

  window.addEventListener('pointerup', () => {
    isSwipingCrystals = false;
  });

  function polishCrystal(btn) {
    if (btn.classList.contains('clean')) return;
    btn.classList.add('clean');

    const ring = document.createElement('span');
    ring.className = 'sparkle-burst';
    btn.querySelector('.crystal-orb').appendChild(ring);
    setTimeout(() => ring.remove(), 600);

    SoundEngine.playCrystalChime(cleanedCount);

    const displayVal = JUMP_COUNTS[cleanedCount] || 108;
    act1Status.textContent = CRYSTAL_QUIPS[cleanedCount] || '';
    cleanedCount += 1;

    crystalCountEl.textContent = String(displayVal);
    crystalBar.style.width = `${Math.round((displayVal / 108) * 100)}%`;

    if (cleanedCount === 9) {
      warmGlow.classList.add('lit');
      setTimeout(() => {
        SoundEngine.playRewardArpeggio();
        pradaReward.classList.add('show');
        pradaReward.setAttribute('aria-hidden', 'false');
      }, 650);
    }
  }

  document.getElementById('btnToAct2').addEventListener('click', () => {
    SoundEngine.playSoftTap();
    pradaReward.classList.remove('show');
    pradaReward.setAttribute('aria-hidden', 'true');
    initAct2();
    showScreen('act2');
  });

  /* ==================== 4. ACT 2: BRAZIL-FINLAND QUIZ ==================== */
  const quizCounter = document.getElementById('quizCounter');
  const quizTag = document.getElementById('quizTag');
  const quizQuestion = document.getElementById('quizQuestion');
  const quizOptions = document.getElementById('quizOptions');
  const quizFeedback = document.getElementById('quizFeedback');
  const quizFeedbackText = document.getElementById('quizFeedbackText');
  const btnQuizNext = document.getElementById('btnQuizNext');
  const passinhoStage = document.getElementById('passinhoStage');
  const btnPassinho = document.getElementById('btnPassinho');
  const nordicFloor = passinhoStage.querySelector('.nordic-floor');

  const QUIZ_CARDS = [
    {
      tag: 'CEARENSÊS',
      question: 'Você já tá contrabandeando gíria cearense pra Finlândia. Quando alguém acorda de manhã cedo já soltando piada sem parar, essa pessoa tá:',
      options: [
        {
          label: 'Frescando',
          reply: 'Acertou, manxo. Você usou "frescando" pela primeira vez na vida e já mandou no timing perfeito.'
        },
        {
          label: 'Pei bufo',
          reply: 'Quase! "Pei bufo" é na hora, de repente (tipo arrematar sapato Prada no brechó sueco). Mas tá aprovada no intercâmbio.'
        },
        {
          label: 'É dentu',
          reply: 'Aí dento! Essa entra em outra categoria de resposta, mas só pela pronúncia já ganhou nota 10 no Ceará.'
        },
        {
          label: 'Hit the road dude',
          reply: 'Hit the road dude Pro Max. Essa é a resposta oficial pra quando a conversa passa do limite.'
        }
      ]
    },
    {
      tag: 'JUSTIÇA NO CINEMA',
      question: 'Hora de encerrar a polêmica em cartório: toca ou não toca "Live and Let Die" no Shrek quando o pai da Fiona morre?',
      options: [
        {
          label: 'Toca SIM, você que tava viajando',
          reply: 'Veredito registrado: você tinha razão, eu fui derrotado pelo meu próprio mansplaining. (E até hoje ninguém sabe quem é Sheila.)'
        },
        {
          label: 'Toca sim, e sem discussão que dá preguiça',
          reply: 'Aceito a derrota com dignidade. Inclusive se eu tentar discutir, já sei tua resposta oficial: "preguiça do caraio".'
        }
      ]
    },
    {
      tag: 'MODO -7°C',
      question: 'Sensação térmica de -7°C lá fora e a tese do mestrado olhando pra sua cara. Qual é o combo oficial pra aguentar?',
      options: [
        {
          label: 'Nocco + cobertor elétrico + vista do castelo',
          reply: 'Combo aprovado. Cafeína sueca na veia, zero suor e vista de castelo medieval enquanto termina a tese.'
        },
        {
          label: 'Desligar tudo e dormir vendo How It’s Made',
          reply: 'Clássico absoluto. Nada como assistir como fabricam peças industriais até o olho fechar de cansaço.'
        },
        {
          label: 'Ligar a sauna do apê (modo Fortaleza)',
          reply: 'Aqui em Fortaleza a sauna já vem instalada no tamanho da cidade inteira, 24h por dia, sem botão de desligar.'
        }
      ]
    },
    {
      tag: 'INAUGURAÇÃO',
      question: 'Registro histórico pendente: esse apartamento finlandês é antigo e nunca presenciou cultura brasileira de alto nível. Vamos inaugurar oficialmente?',
      isPassinho: true
    }
  ];

  let quizIndex = 0;

  function initAct2() {
    quizIndex = 0;
    renderQuizCard();
  }

  function renderQuizCard() {
    const item = QUIZ_CARDS[quizIndex];
    quizCounter.textContent = `ETAPA ${quizIndex + 1} DE ${QUIZ_CARDS.length}`;
    quizTag.textContent = item.tag;
    quizQuestion.textContent = item.question;
    quizFeedback.classList.add('hidden');
    quizOptions.innerHTML = '';

    if (item.isPassinho) {
      quizOptions.classList.add('hidden');
      passinhoStage.classList.remove('hidden');
      nordicFloor.classList.remove('dancing', 'stamped');
      btnPassinho.classList.remove('hidden');
      btnPassinho.disabled = false;
      btnPassinho.textContent = 'Mandar o Passinho do Romano';
      btnQuizNext.textContent = 'Ir pro presente de verdade';
    } else {
      quizOptions.classList.remove('hidden');
      passinhoStage.classList.add('hidden');
      btnQuizNext.textContent = 'Próxima';

      item.options.forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiz-opt';
        btn.textContent = opt.label;
        btn.addEventListener('click', () => {
          SoundEngine.playSoftTap();
          quizOptions.querySelectorAll('.quiz-opt').forEach((b) => {
            b.disabled = true;
            b.classList.remove('selected');
          });
          btn.classList.add('selected');
          quizFeedbackText.textContent = opt.reply;
          quizFeedback.classList.remove('hidden');
        });
        quizOptions.appendChild(btn);
      });
    }
  }

  btnPassinho.addEventListener('click', () => {
    btnPassinho.disabled = true;
    btnPassinho.textContent = 'Inaugurando o piso nórdico...';
    nordicFloor.classList.add('dancing');
    SoundEngine.playPassinhoBeat();

    setTimeout(() => {
      nordicFloor.classList.add('stamped');
      btnPassinho.classList.add('hidden');
      quizFeedbackText.textContent =
        'Oficialmente registrado: primeiro Passinho do Romano da história do prédio. (E a lentilha continua não sendo atípica.)';
      quizFeedback.classList.remove('hidden');
    }, 1500);
  });

  btnQuizNext.addEventListener('click', () => {
    SoundEngine.playSoftTap();
    quizIndex += 1;
    if (quizIndex < QUIZ_CARDS.length) {
      renderQuizCard();
    } else {
      initAct3Intro();
      showScreen('act3');
    }
  });

  /* ==================== 5. ACT 3: PLAYABLE PIANO ==================== */
  // Verified notes of "Je te laisserai des mots" — Patrick Watson (D Major / B Minor, 3/4 waltz)
  const SONG_SEQUENCE = [
    // Phrase 1: "Je te laisserai des mots" (G major waltz)
    { note: 'B4', label: 'Si', chord: ['G2', ['D3', 'B3']], lyric: 'Je te laisserai des mots...' },
    { note: 'A4', label: 'Lá' },
    { note: 'G4', label: 'Sol', chord: ['D3', ['G3', 'B3']] },
    { note: 'E4', label: 'Mi' },
    { note: 'D4', label: 'Ré', chord: ['G2', ['D3', 'B3']] },

    // Phrase 2: "En-dessous de ta porte" (G major waltz)
    { note: 'B4', label: 'Si', lyric: 'En-dessous de ta porte...' },
    { note: 'E5', label: 'Mi', chord: ['D3', ['G3', 'B3']] },
    { note: 'D5', label: 'Ré' },
    { note: 'C#5', label: 'Dó#' },
    { note: 'D5', label: 'Ré', chord: ['G2', ['D3', 'B3']] },

    // Phrase 3: "En-dessous des murs qui chantent" (Bm -> A -> G)
    { note: 'B4', label: 'Si', lyric: 'En-dessous des murs qui chantent...' },
    { note: 'E5', label: 'Mi' },
    { note: 'C#5', label: 'Dó#' },
    { note: 'D5', label: 'Ré', chord: ['B2', ['F#3', 'D4']] },
    { note: 'C#5', label: 'Dó#' },
    { note: 'D5', label: 'Ré' },
    { note: 'C#5', label: 'Dó#', chord: ['A2', ['E3', 'C#4']] },
    { note: 'B4', label: 'Si' },
    { note: 'C#5', label: 'Dó#' },
    { note: 'B4', label: 'Si', chord: ['G2', ['D3', 'B3']] },

    // Phrase 4: Climax "Tout près de la place où tes pieds passent" (Bm -> A -> G)
    { note: 'B4', label: 'Si', lyric: 'Tout près de la place où tes pieds passent...' },
    { note: 'D5', label: 'Ré' },
    { note: 'E5', label: 'Mi' },
    { note: 'F#5', label: 'Fá#', chord: ['B2', ['F#3', 'D4']] },
    { note: 'E5', label: 'Mi' },
    { note: 'D5', label: 'Ré' },
    { note: 'E5', label: 'Mi' },
    { note: 'F#5', label: 'Fá#' },
    { note: 'E5', label: 'Mi', chord: ['A2', ['E3', 'C#4']] },
    { note: 'D5', label: 'Ré' },
    { note: 'E5', label: 'Mi' },
    { note: 'D5', label: 'Ré', chord: ['G2', ['D3', 'B3']], lyric: 'Primeira música concluída.' }
  ];

  // 11 white keys from D4 to G5 + matching black keys
  const WHITE_KEYS = [
    { note: 'D4', label: 'Ré' },
    { note: 'E4', label: 'Mi' },
    { note: 'F4', label: 'Fá' },
    { note: 'G4', label: 'Sol' },
    { note: 'A4', label: 'Lá' },
    { note: 'B4', label: 'Si' },
    { note: 'C5', label: 'Dó' },
    { note: 'D5', label: 'Ré' },
    { note: 'E5', label: 'Mi' },
    { note: 'F5', label: 'Fá' },
    { note: 'G5', label: 'Sol' }
  ];

  // Black keys positioned between white key indices (0-based left edge in white-key units)
  const BLACK_KEYS = [
    { note: 'D#4', label: 'D#', pos: 0.68 },
    { note: 'F#4', label: 'F#', pos: 2.68 },
    { note: 'G#4', label: 'G#', pos: 3.68 },
    { note: 'A#4', label: 'A#', pos: 4.68 },
    { note: 'C#5', label: 'C#', pos: 6.68 },
    { note: 'D#5', label: 'D#', pos: 7.68 },
    { note: 'F#5', label: 'F#', pos: 9.68 }
  ];

  const pianoIntro = document.getElementById('pianoIntro');
  const pianoStage = document.getElementById('pianoStage');
  const pianoKeysEl = document.getElementById('pianoKeys');
  const pianoProgressText = document.getElementById('pianoProgressText');
  const pianoProgressBar = document.getElementById('pianoProgressBar');
  const pianoLyric = document.getElementById('pianoLyric');
  const pianoNextHint = document.getElementById('pianoNextHint');
  const stringLightsEl = document.getElementById('stringLights');
  const pianoParticles = document.getElementById('pianoParticles');
  const btnAutoDemo = document.getElementById('btnAutoDemo');
  const btnSkipToCake = document.getElementById('btnSkipToCake');

  let songStep = 0;
  let pianoFinished = false;
  let autoDemoTimer = null;
  let isFreeReplay = false;
  const keyElements = new Map();

  function buildKeyboard() {
    if (keyElements.size > 0) return;
    pianoKeysEl.innerHTML = '';
    const whiteW = 100 / WHITE_KEYS.length;

    WHITE_KEYS.forEach((k, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'key-white';
      btn.dataset.note = k.note;
      btn.style.left = `${idx * whiteW}%`;
      btn.style.width = `${whiteW}%`;
      btn.innerHTML = `<span class="key-label">${k.label}</span>`;
      attachKeyHandler(btn, k.note);
      pianoKeysEl.appendChild(btn);
      keyElements.set(k.note, btn);
    });

    BLACK_KEYS.forEach((k) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'key-black';
      btn.dataset.note = k.note;
      btn.style.left = `${k.pos * whiteW}%`;
      btn.style.width = `${whiteW * 0.64}%`;
      btn.innerHTML = `<span class="key-label">${k.label}</span>`;
      attachKeyHandler(btn, k.note);
      pianoKeysEl.appendChild(btn);
      keyElements.set(k.note, btn);
    });

    // Build 16 cozy warm string-light bulbs
    stringLightsEl.innerHTML = '';
    for (let i = 0; i < 16; i++) {
      const bulb = document.createElement('span');
      bulb.className = 'bulb';
      stringLightsEl.appendChild(bulb);
    }
  }

  function attachKeyHandler(btn, note) {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      stopAutoDemo();
      handleKeyPress(note, btn);
    });
  }

  function initAct3Intro() {
    stopAutoDemo();
    isFreeReplay = false;
    pianoIntro.classList.remove('hidden');
    pianoStage.classList.add('hidden');
  }

  function startGuidedPiano(replayMode = false) {
    stopAutoDemo();
    buildKeyboard();
    isFreeReplay = replayMode;
    songStep = 0;
    pianoFinished = false;
    pianoIntro.classList.add('hidden');
    pianoStage.classList.remove('hidden');
    btnSkipToCake.classList.toggle('hidden', !replayMode);
    btnSkipToCake.textContent = replayMode ? 'Voltar ao cartão' : 'Ir para o bolo';
    btnAutoDemo.textContent = 'Ouvir tocando sozinho';
    snowBoost = 1.15;

    stringLightsEl.querySelectorAll('.bulb').forEach((b) => b.classList.remove('on'));
    updatePianoTarget();
  }

  function updatePianoTarget() {
    keyElements.forEach((el) => el.classList.remove('target'));

    const total = SONG_SEQUENCE.length;
    pianoProgressText.textContent = `${songStep} / ${total}`;
    pianoProgressBar.style.width = `${Math.round((songStep / total) * 100)}%`;

    // Light up string bulbs proportionally
    const bulbs = stringLightsEl.querySelectorAll('.bulb');
    const litCount = Math.round((songStep / total) * bulbs.length);
    bulbs.forEach((b, i) => b.classList.toggle('on', i < litCount));

    if (songStep >= total) {
      pianoNextHint.textContent = 'Aula 0 concluída · pode tocar livre se quiser';
      return;
    }

    const current = SONG_SEQUENCE[songStep];
    const targetBtn = keyElements.get(current.note);
    if (targetBtn) targetBtn.classList.add('target');

    if (songStep === 0) {
      pianoLyric.textContent = 'Toque a tecla iluminada para começar';
    }
    pianoNextHint.textContent = `Toque: ${current.label} (${current.note.replace(/[45]/g, '')})`;
  }

  function spawnKeyParticle(btn) {
    const rect = btn.getBoundingClientRect();
    const parentRect = pianoKeysEl.getBoundingClientRect();
    const pct = ((rect.left + rect.width / 2 - parentRect.left) / parentRect.width) * 100;
    const dot = document.createElement('span');
    dot.className = 'note-float';
    dot.style.left = `${pct}%`;
    pianoParticles.appendChild(dot);
    setTimeout(() => dot.remove(), 1350);
  }

  function handleKeyPress(note, btn, isAuto = false) {
    SoundEngine.ensureContext();
    if (btn) {
      btn.classList.add('pressed');
      setTimeout(() => btn.classList.remove('pressed'), 180);
      spawnKeyParticle(btn);
    }

    if (!pianoFinished && songStep < SONG_SEQUENCE.length) {
      const expected = SONG_SEQUENCE[songStep];
      if (note === expected.note) {
        SoundEngine.playPianoNote(note, 0.85, 2.5, 0);
        if (expected.chord) {
          SoundEngine.playWaltzChord(expected.chord[0], expected.chord[1], 0.46);
        }
        if (expected.lyric) {
          pianoLyric.textContent = expected.lyric;
        }
        songStep += 1;
        updatePianoTarget();

        if (songStep >= SONG_SEQUENCE.length) {
          finishPianoPiece(isAuto);
        }
        return;
      }
    }

    // Free play note (never punishes a wrong tap!)
    SoundEngine.playPianoNote(note, 0.62, 1.8, 0);
  }

  function finishPianoPiece() {
    pianoFinished = true;
    stopAutoDemo();
    warmGlow.classList.add('lit');

    // Final lush D -> F# -> Gmaj7 resolution arpeggio
    setTimeout(() => {
      SoundEngine.playPianoNote('D3', 0.42, 2.2, 0);
      SoundEngine.playPianoNote('F#3', 0.42, 2.2, 0.35);
      ['G2', 'D3', 'B3', 'D4', 'F#4', 'B4'].forEach((n, i) => {
        SoundEngine.playPianoNote(n, 0.5, 3.4, 0.72 + i * 0.09);
      });
    }, 380);

    if (!isFreeReplay) {
      setTimeout(() => {
        initCakeScreen();
        showScreen('cake');
      }, 2400);
    } else {
      pianoLyric.textContent = 'Mandou bem demais, Lice.';
      btnSkipToCake.classList.remove('hidden');
    }
  }

  function stopAutoDemo() {
    if (autoDemoTimer) {
      clearTimeout(autoDemoTimer);
      autoDemoTimer = null;
      btnAutoDemo.textContent = 'Ouvir tocando sozinho';
    }
  }

  // Natural waltz pacing for optional auto-preview
  const AUTO_DELAYS = [
    780, 320, 760, 320, 860,
    560, 680, 340, 340, 880,
    520, 520, 440, 680, 320, 320, 680, 340, 340, 820,
    460, 460, 460, 760, 320, 320, 320, 460, 640, 340, 340, 900
  ];

  function stepAutoDemo() {
    if (songStep >= SONG_SEQUENCE.length) {
      stopAutoDemo();
      return;
    }
    const item = SONG_SEQUENCE[songStep];
    const btn = keyElements.get(item.note);
    const delay = AUTO_DELAYS[songStep] || 520;
    handleKeyPress(item.note, btn, true);
    if (songStep < SONG_SEQUENCE.length) {
      autoDemoTimer = setTimeout(stepAutoDemo, delay);
    }
  }

  document.getElementById('btnStartPiano').addEventListener('click', () => {
    SoundEngine.ensureContext();
    SoundEngine.playSoftTap();
    startGuidedPiano(false);
  });

  btnAutoDemo.addEventListener('click', () => {
    SoundEngine.ensureContext();
    if (autoDemoTimer) {
      stopAutoDemo();
      return;
    }
    if (pianoFinished) {
      startGuidedPiano(isFreeReplay);
    }
    btnAutoDemo.textContent = 'Pausar demonstração';
    stepAutoDemo();
  });

  btnSkipToCake.addEventListener('click', () => {
    stopAutoDemo();
    SoundEngine.playSoftTap();
    if (isFreeReplay) {
      showScreen('final');
    } else {
      initCakeScreen();
      showScreen('cake');
    }
  });

  /* ==================== 6. CAKE & FINAL CARD ==================== */
  const btnBlowCandle = document.getElementById('btnBlowCandle');
  const cakeTapHint = document.getElementById('cakeTapHint');
  const cakeSub = document.getElementById('cakeSub');
  let candleBlown = false;

  function initCakeScreen() {
    candleBlown = false;
    btnBlowCandle.classList.remove('blown');
    cakeTapHint.textContent = 'Toque na chama';
    cakeSub.textContent =
      'Já que hoje você teve que fazer o próprio bolo, nesse aqui não tem louça pra lavar. Faz um pedido e toca na chama para apagar a vela.';
  }

  btnBlowCandle.addEventListener('click', () => {
    if (candleBlown) return;
    candleBlown = true;
    btnBlowCandle.classList.add('blown');
    cakeTapHint.textContent = 'Pedido registrado...';
    snowBoost = 1.6;
    SoundEngine.playCandleBlow();

    setTimeout(() => {
      snowBoost = 0.9;
      showScreen('final');
    }, 1750);
  });

  /* ==================== 7. FINAL ACTIONS ==================== */
  document.getElementById('btnReplayPiano').addEventListener('click', () => {
    SoundEngine.playSoftTap();
    showScreen('act3');
    startGuidedPiano(true);
  });

  document.getElementById('btnRestartAll').addEventListener('click', () => {
    SoundEngine.playSoftTap();
    warmGlow.classList.remove('lit');
    showScreen('cover');
  });
})();
