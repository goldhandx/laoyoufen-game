// Procedural Web Audio Engine: Dynamic Upbeat Kitchen Funk BGM + Crisp SFX
// Features adaptive tempo & arrangement across Title / Wave 1 / Wave 2 / Wave 3 Rush!
const AudioFX = (() => {
  let ctx = null;
  let masterComp = null;
  let sfxBus = null;
  let bgmBus = null;

  let sfxMuted = false;
  let bgmMuted = false;

  // Rain ambience
  let rainNode = null;
  let rainGain = null;
  let currentRainVol = 0;

  // BGM Sequencer State
  let bgmMode = 'off'; // 'off' | 'title' | 'wave1' | 'wave2' | 'wave3' | 'crisis'
  let seqTimer = null;
  let nextNoteTime = 0;
  let stepIdx = 0; // 0..127 (8 bars of 16th notes)
  let noiseBuf = null;

  // D Major Pentatonic + Funky Passing Tones (MIDI notes)
  // Chord progression (8 bars = 128 steps, 16 steps per bar):
  // Bar 0: Dmaj7  | Bar 1: Bm7   | Bar 2: Gmaj7  | Bar 3: A7
  // Bar 4: Dmaj7  | Bar 5: F#m7  | Bar 6: Gmaj7  | Bar 7: A7sus4 -> A7
  const CHORDS = [
    [62, 66, 69, 73], // Dmaj7
    [59, 62, 66, 69], // Bm7
    [55, 59, 62, 66], // Gmaj7
    [57, 61, 64, 67], // A7
    [62, 66, 69, 73], // Dmaj7
    [54, 57, 61, 64], // F#m7
    [55, 59, 62, 66], // Gmaj7
    [57, 62, 64, 67], // A7sus4
  ];

  // Funky bouncing bassline (16 steps per bar, null = rest, MIDI notes in octave 2-3)
  const BASS_BARS = [
    [38, null, null, 38, null, 50, 38, null, 45, null, 38, null, 45, null, 47, null], // D
    [35, null, null, 35, null, 47, 35, null, 42, null, 35, null, 42, null, 45, null], // Bm
    [43, null, null, 43, null, 55, 43, null, 50, null, 43, null, 47, null, 45, null], // G
    [45, null, 45, null, 57, null, 45, null, 52, null, 45, 47, 50, null, 52, null],   // A7
    [38, null, null, 38, null, 50, 38, null, 45, null, 38, null, 50, null, 49, null], // D
    [42, null, null, 42, null, 54, 42, null, 49, null, 42, null, 45, null, 47, null], // F#m
    [43, null, null, 43, null, 55, 43, null, 50, null, 43, null, 47, null, 50, null], // G
    [45, null, 57, null, 45, null, 52, null, 45, 45, 47, null, 49, null, 52, null],   // A turnaround
  ];

  // Catchy upbeat cooking-dash melody (Guangxi pentatonic bounce + electro-swing energy!)
  const LEAD_BARS = [
    [74, null, 76, null, 78, null, 81, 78, null, 76, 74, null, 71, null, 74, null],
    [71, null, 74, null, 78, null, 76, null, 74, null, 71, null, 69, null, null, null],
    [67, null, 71, null, 74, null, 78, 76, null, 74, 71, null, 74, null, 76, null],
    [76, null, 78, 76, 74, null, 73, null, 69, null, 73, 76, 81, null, 78, null],
    [81, null, 83, null, 86, null, 83, 81, null, 78, 76, null, 74, null, 78, null],
    [78, null, 81, null, 78, null, 76, null, 73, null, 76, null, 78, null, null, null],
    [79, null, 78, null, 74, null, 71, 74, null, 78, 76, null, 74, null, 71, null],
    [76, null, 78, null, 81, null, 83, null, 81, 78, 76, null, 73, null, 76, null],
  ];

  // Extra energetic counter-riff for Wave 2 & Wave 3 Rush!
  const ARPEGGIO_STEPS = [0, 2, 1, 3, 2, 3, 1, 2];

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();

      // Master compressor so upbeat music + dense SFX stay punchy and never clip
      masterComp = ctx.createDynamicsCompressor();
      masterComp.threshold.value = -12;
      masterComp.knee.value = 16;
      masterComp.ratio.value = 4;
      masterComp.attack.value = 0.005;
      masterComp.release.value = 0.14;
      masterComp.connect(ctx.destination);

      sfxBus = ctx.createGain();
      sfxBus.gain.value = sfxMuted ? 0 : 0.95;
      sfxBus.connect(masterComp);

      bgmBus = ctx.createGain();
      bgmBus.gain.value = bgmMuted ? 0 : 0.42;
      bgmBus.connect(masterComp);

      // Shared white-noise buffer for snappy drums & shakers
      const nLen = Math.floor(ctx.sampleRate * 0.5);
      noiseBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < nLen; i++) ch[i] = Math.random() * 2 - 1;
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  // Aggressive iOS Safari / WeChat WKWebView & Android X5 hardware audio wake-up
  let iosUnlocked = false;
  function unlock() {
    const c = ensureCtx();
    if (!c) return null;
    if (c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    if (!iosUnlocked) {
      try {
        const silent = c.createBuffer(1, 1, 22050);
        const src = c.createBufferSource();
        src.buffer = silent;
        src.connect(c.destination);
        src.start(0);
        iosUnlocked = true;
      } catch {}
    }
    return c;
  }

  // Auto-resume audio cleanly when returning to WeChat tab after answering a message
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) {
        if (ctx.state === 'running') ctx.suspend().catch(() => {});
      } else {
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      }
    });
    document.addEventListener('WeixinJSBridgeReady', () => {
      unlock();
    }, false);
  }

  // ==================== BGM SYNTH VOICES ====================
  function playKick(t, gainAmt = 0.44) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    g.gain.setValueAtTime(gainAmt, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(bgmBus);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  function playSnare(t, gainAmt = 0.24) {
    // Crisp snare noise + punchy tone body
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 2100;
    filt.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainAmt, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    src.connect(filt);
    filt.connect(g);
    g.connect(bgmBus);
    src.start(t);
    src.stop(t + 0.12);

    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(210, t);
    body.frequency.exponentialRampToValueAtTime(110, t + 0.06);
    bg.gain.setValueAtTime(gainAmt * 0.6, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    body.connect(bg);
    bg.connect(bgmBus);
    body.start(t);
    body.stop(t + 0.08);
  }

  function playHat(t, open = false, gainAmt = 0.11) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.value = open ? 6500 : 8200;
    const dur = open ? 0.11 : 0.038;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainAmt, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(bgmBus);
    src.start(t);
    src.stop(t + dur + 0.01);
  }

  function playWoodblock(t, high = true, gainAmt = 0.14) {
    // Crisp Asian street-food percussive bounce!
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const f = high ? 1180 : 860;
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(f * 0.88, t + 0.045);
    g.gain.setValueAtTime(gainAmt, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(g);
    g.connect(bgmBus);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  function playBass(t, midi, dur, gainAmt = 0.28) {
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    const f = midiToFreq(midi);
    osc.type = 'sawtooth';
    sub.type = 'triangle';
    osc.frequency.setValueAtTime(f, t);
    sub.frequency.setValueAtTime(f, t);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(980, t);
    filt.frequency.exponentialRampToValueAtTime(280, t + dur);
    filt.Q.value = 3.2;

    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(gainAmt, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(filt);
    sub.connect(filt);
    filt.connect(g);
    g.connect(bgmBus);
    osc.start(t);
    sub.start(t);
    osc.stop(t + dur + 0.02);
    sub.stop(t + dur + 0.02);
  }

  function playLead(t, midi, dur, bright = false, gainAmt = 0.17) {
    // Warm bouncy marimba / plucked synth lead (with optional octave shimmer in Wave 3)
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    const f = midiToFreq(midi);
    osc.type = bright ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(f, t);

    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(bright ? 3400 : 2400, t);
    filt.frequency.exponentialRampToValueAtTime(900, t + dur);

    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(gainAmt, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(filt);
    filt.connect(g);
    g.connect(bgmBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);

    // Subtle crisp overtone pluck
    const over = ctx.createOscillator();
    const og = ctx.createGain();
    over.type = 'sine';
    over.frequency.setValueAtTime(f * 2, t);
    og.gain.setValueAtTime(gainAmt * (bright ? 0.36 : 0.22), t);
    og.gain.exponentialRampToValueAtTime(0.001, t + Math.min(0.08, dur * 0.6));
    over.connect(og);
    og.connect(bgmBus);
    over.start(t);
    over.stop(t + 0.09);
  }

  function playChordStab(t, notes, dur, gainAmt = 0.065) {
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 1550;
    filt.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(gainAmt, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    filt.connect(g);
    g.connect(bgmBus);

    notes.forEach((m) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(midiToFreq(m), t);
      osc.connect(filt);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  }

  // ==================== BGM SCHEDULER ====================
  function getBpmForMode(mode) {
    switch (mode) {
      case 'title': return 116;
      case 'wave1': return 128;
      case 'wave2': return 138;
      case 'wave3': return 148;
      case 'crisis': return 152;
      default: return 124;
    }
  }

  function scheduleStep(step, t) {
    if (bgmMuted || bgmMode === 'off') return;
    const bpm = getBpmForMode(bgmMode);
    const stepDur = 60 / bpm / 4; // 16th note
    const bar = Math.floor(step / 16) % 8;
    const s = step % 16;
    const isTitle = bgmMode === 'title';
    const isHot = bgmMode === 'wave2' || bgmMode === 'wave3';
    const isFever = bgmMode === 'wave3' || bgmMode === 'crisis';

    // 1. Drums (Groovy Four-on-the-Floor + Funk Syncopation)
    if (bgmMode === 'crisis') {
      // Dramatic heartbeat rush percussion
      if (s === 0 || s === 4 || s === 8 || s === 12) playKick(t, 0.42);
      if (s === 6 || s === 14) playWoodblock(t, true, 0.16);
      if (s % 2 === 0) playHat(t, s === 14, 0.1);
    } else {
      // Kick pattern: 1, 2, 3, 4 + syncopated upbeat push in hot waves
      if (s === 0 || s === 4 || s === 8 || s === 12) {
        playKick(t, isTitle ? 0.3 : 0.44);
      } else if (isHot && (s === 10 || (bar % 2 === 1 && s === 14))) {
        playKick(t, 0.3);
      }

      // Snare on 2 & 4 (steps 4 & 12) + ghost note in hot rush
      if (s === 4 || s === 12) {
        playSnare(t, isTitle ? 0.15 : 0.24);
      } else if (isFever && s === 15) {
        playSnare(t, 0.14);
      }

      // Hats / Shaker
      if (isHot) {
        // Driving 16th-note disco/funk hi-hats!
        playHat(t, s === 2 || s === 10, s % 2 === 0 ? 0.1 : 0.055);
      } else if (s % 2 === 0) {
        playHat(t, s === 10, 0.085);
      }

      // Street-food woodblock bounce!
      if (s === 3 || s === 6 || s === 11) {
        playWoodblock(t, s !== 6, isTitle ? 0.11 : 0.13);
      }
    }

    // 2. Bouncy Funk Bassline
    const bassNote = BASS_BARS[bar][s];
    if (bassNote !== null) {
      playBass(t, bassNote, stepDur * 1.65, isTitle ? 0.22 : 0.29);
    }

    // 3. Funky Off-beat Chord Stabs (Overcooked / Airplane Chefs energy!)
    const chord = CHORDS[bar];
    if (bgmMode !== 'crisis') {
      if (s === 2 || s === 6 || s === 10 || s === 14) {
        if (!isTitle || s === 6 || s === 14) {
          playChordStab(t, chord, stepDur * 1.1, isHot ? 0.072 : 0.052);
        }
      }
    }

    // 4. Catchy Lead Melody (Marimba / Bright Electro-Pluck)
    if (bgmMode === 'crisis') {
      // Urgent rhythmic arpeggio pulse during crisis modal
      const n = chord[s % 4] + (s >= 8 ? 12 : 0);
      if (s % 2 === 0) playLead(t, n, stepDur * 1.1, true, 0.13);
    } else {
      const leadNote = LEAD_BARS[bar][s];
      if (leadNote !== null) {
        playLead(t, leadNote, stepDur * 1.9, isFever, isTitle ? 0.15 : 0.18);
        // Fever octave sparkle in Wave 3!
        if (isFever && s % 4 === 0) {
          playLead(t, leadNote + 12, stepDur * 1.1, false, 0.07);
        }
      } else if (isHot && (s === 3 || s === 11)) {
        // Bouncy syncopated sparkle fill
        const arp = chord[ARPEGGIO_STEPS[(bar + s) % ARPEGGIO_STEPS.length]] + 12;
        playLead(t, arp, stepDur * 0.9, false, 0.07);
      }
    }
  }

  function schedulerLoop() {
    if (!ctx || bgmMode === 'off') return;
    const lookahead = 0.12;
    while (nextNoteTime < ctx.currentTime + lookahead) {
      scheduleStep(stepIdx, nextNoteTime);
      const bpm = getBpmForMode(bgmMode);
      const stepDur = 60 / bpm / 4;
      // Subtle funk swing feel on odd 16th notes!
      const swing = stepIdx % 2 === 0 ? 1.08 : 0.92;
      nextNoteTime += stepDur * swing;
      stepIdx = (stepIdx + 1) % 128;
    }
  }

  function setBgmMode(mode) {
    if (bgmMode === mode && seqTimer) return;
    bgmMode = mode;
    if (mode === 'off') {
      if (seqTimer) {
        clearInterval(seqTimer);
        seqTimer = null;
      }
      return;
    }
    const c = ensureCtx();
    if (!c) return;
    if (!seqTimer) {
      nextNoteTime = c.currentTime + 0.05;
      stepIdx = 0;
      seqTimer = setInterval(schedulerLoop, 30);
    } else if (nextNoteTime < c.currentTime) {
      nextNoteTime = c.currentTime + 0.04;
    }
  }

  // ==================== CONTROLS ====================
  function setMuted(m) {
    // Master toggle (legacy helper: mutes SFX + rain)
    sfxMuted = !!m;
    if (sfxBus && ctx) {
      sfxBus.gain.setTargetAtTime(sfxMuted ? 0 : 0.95, ctx.currentTime, 0.05);
    }
    if (rainGain && ctx) {
      rainGain.gain.setTargetAtTime(sfxMuted ? 0 : currentRainVol, ctx.currentTime, 0.12);
    }
  }

  function setBgmMuted(m) {
    bgmMuted = !!m;
    if (bgmBus && ctx) {
      bgmBus.gain.setTargetAtTime(bgmMuted ? 0 : 0.42, ctx.currentTime, 0.06);
    }
  }

  function isMuted() { return sfxMuted; }
  function isBgmMuted() { return bgmMuted; }

  // ==================== SFX PRIMITIVES ====================
  function tone(freq, dur, type = 'sine', vol = 0.14, slideTo = null, delay = 0) {
    if (sfxMuted) return;
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(sfxBus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst(dur, vol = 0.09, filterFreq = 1800, filterType = 'bandpass', delay = 0) {
    if (sfxMuted) return;
    const c = ensureCtx();
    if (!c) return;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    const filt = c.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.value = filterFreq;
    const g = c.createGain();
    const t0 = c.currentTime + delay;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(sfxBus);
    src.start(t0);
  }

  function setRainIntensity(level) {
    currentRainVol = Math.max(0, Math.min(1, level)) * 0.022;
    const c = ensureCtx();
    if (!c) return;
    if (!rainNode && level > 0) {
      const dur = 3.0;
      const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
      const d = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        d[i] = (b0 + b1 + b2 + w * 0.08) * 0.55;
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filt = c.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 1200;
      filt.Q.value = 0.6;
      rainGain = c.createGain();
      rainGain.gain.value = 0.0001;
      src.connect(filt);
      filt.connect(rainGain);
      rainGain.connect(sfxBus);
      src.start();
      rainNode = src;
    }
    if (rainGain) {
      rainGain.gain.setTargetAtTime(sfxMuted ? 0 : currentRainVol, c.currentTime, 0.35);
    }
  }

  return {
    unlock,
    setMuted,
    isMuted,
    setBgmMuted,
    isBgmMuted,
    setBgmMode,
    setRainIntensity,
    click() {
      tone(540, 0.055, 'triangle', 0.1, 720);
    },
    swoosh() {
      noiseBurst(0.16, 0.06, 1000, 'bandpass');
      tone(290, 0.13, 'sine', 0.06, 540);
    },
    wokServe() {
      noiseBurst(0.22, 0.09, 2700, 'highpass');
      tone(880, 0.08, 'triangle', 0.1, 640, 0.02);
      tone(1280, 0.08, 'sine', 0.08, 980, 0.05);
    },
    grabBowl() {
      tone(360, 0.075, 'triangle', 0.12, 560);
    },
    boxSelect(isSplit) {
      tone(isSplit ? 500 : 410, 0.07, 'square', 0.05, isSplit ? 680 : 480);
      if (isSplit) tone(700, 0.07, 'triangle', 0.08, 860, 0.045);
    },
    topping(pitch = 0) {
      const base = 480 + pitch * 58;
      tone(base, 0.065, 'sine', 0.11, base * 1.3);
      noiseBurst(0.045, 0.035, 3400, 'highpass');
    },
    pourDrink() {
      noiseBurst(0.15, 0.055, 1450, 'bandpass');
      tone(440, 0.13, 'sine', 0.08, 760);
    },
    sealTick(progress) {
      tone(340 + progress * 400, 0.05, 'triangle', 0.05);
    },
    sealSnap() {
      noiseBurst(0.04, 0.11, 2500, 'highpass');
      tone(560, 0.07, 'triangle', 0.14, 1020);
      tone(1020, 0.11, 'sine', 0.12, 1380, 0.045);
    },
    spill() {
      noiseBurst(0.26, 0.13, 720, 'lowpass');
      tone(240, 0.2, 'sawtooth', 0.09, 110);
    },
    wipe() {
      noiseBurst(0.13, 0.08, 2100, 'bandpass');
      tone(640, 0.08, 'sine', 0.07, 880);
    },
    printer() {
      for (let i = 0; i < 4; i++) {
        tone(1140 + (i % 2) * 180, 0.035, 'square', 0.05, null, i * 0.055);
      }
    },
    scooterHorn() {
      tone(650, 0.11, 'sawtooth', 0.07);
      tone(650, 0.14, 'sawtooth', 0.07, null, 0.15);
    },
    deliverGood(combo = 1) {
      const shift = Math.min(6, combo - 1) * 48;
      tone(587 + shift, 0.085, 'triangle', 0.14);
      tone(784 + shift, 0.11, 'triangle', 0.14, null, 0.065);
      tone(1046 + shift, 0.17, 'sine', 0.13, null, 0.13);
    },
    deliverBad() {
      tone(280, 0.13, 'sawtooth', 0.1, 210);
      tone(200, 0.21, 'sawtooth', 0.1, 130, 0.11);
    },
    alert() {
      tone(780, 0.09, 'square', 0.08);
      tone(600, 0.12, 'square', 0.08, null, 0.11);
    },
    huoShout() {
      tone(195, 0.16, 'sawtooth', 0.1, 145);
      noiseBurst(0.16, 0.07, 1200, 'bandpass');
    },
    victory() {
      const notes = [587, 740, 880, 1175]; // D major celebratory fanfare!
      notes.forEach((f, i) => tone(f, 0.24, 'triangle', 0.14, null, i * 0.1));
      tone(1480, 0.36, 'sine', 0.11, null, 0.32);
    },
  };
})();
