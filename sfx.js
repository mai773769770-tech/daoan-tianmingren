/**
 * 道安天命人 · 程序化中国风游戏音效引擎 (Web Audio API，零外部资源依赖)
 */
window.GameSFX = (() => {
  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type = "sine", vol = 0.14, delay = 0) {
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  return {
    isMuted: () => muted,
    toggleMute: () => { muted = !muted; return muted; },

    // 古筝/五声音阶拨弦 (C D E G A)
    chime(idx = 0) {
      const pentatonic = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
      const f = pentatonic[idx % pentatonic.length];
      tone(f, 0.55, "triangle", 0.12, 0);
      tone(f * 2, 0.25, "sine", 0.05, 0.02);
    },

    // 土地庙上香 / 青铜磬音
    incenseBell() {
      tone(392.0, 1.4, "sine", 0.16, 0);
      tone(587.33, 1.1, "sine", 0.07, 0.04);
      tone(784.0, 0.9, "triangle", 0.04, 0.08);
    },

    // 通关金光三连音
    victoryGong() {
      tone(261.63, 0.8, "triangle", 0.15, 0);
      tone(329.63, 0.8, "triangle", 0.14, 0.12);
      tone(392.0, 1.3, "triangle", 0.18, 0.24);
      tone(523.25, 1.6, "sine", 0.14, 0.36);
    },

    // 惊堂木 / 朱砂印章重击
    gavelStrike() {
      const c = ensureCtx();
      if (!c) return;
      const t0 = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(160, t0);
      osc.frequency.exponentialRampToValueAtTime(42, t0 + 0.18);
      gain.gain.setValueAtTime(0.28, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    },

    // 警报 / 刹车碰撞
    alertBeep() {
      tone(740, 0.11, "sawtooth", 0.08, 0);
      tone(520, 0.14, "sawtooth", 0.08, 0.11);
    },

    // 散云 / 扫除噪声
    whoosh() {
      const c = ensureCtx();
      if (!c) return;
      const bufferSize = c.sampleRate * 0.09;
      const buf = c.createBuffer(1, bufferSize, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      const src = c.createBufferSource();
      src.buffer = buf;
      const filter = c.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 620;
      const gain = c.createGain();
      gain.gain.value = 0.05;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start();
    }
  };
})();
