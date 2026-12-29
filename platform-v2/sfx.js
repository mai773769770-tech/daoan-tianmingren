/**
 * 道安天命人 · 音色包 A「玄石微叩」Web Audio 交互音效引擎（v3.0-stone-a）
 *
 * 100% 忠实移植自 platform-v2/sfx-lab.html 音色包 A（玄石微叩）：
 * - 声学质感：冷峻极简石器 / 黑曜石轻触，低中频、短促干爽（25–80 ms），落下即止；
 * - 零混响、零长尾、零 ConvolverNode、零低音炮轰鸣与编钟战鼓；
 * - 默认存在感增益 0.65（65% 甜点），零外部音频资源，严格遵循浏览器 Autoplay 策略；
 * - 与设置页「古琴与翻卷提示音」开关及 localStorage['daoan_sound_fx'] 双向同步。
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'daoan_sound_fx';
  const ENGINE_VERSION = '3.0-stone-a';
  const PACK_ID = 'a';
  const PACK_NAME = '玄石微叩';
  const MASTER_GAIN_ENABLED = 0.78;
  const BREATH_BASE = 0.095;
  const TONE_BASE = 0.22;
  const MAX_VOICES = 12;

  // 音色包 A 强度系数（严格对齐 sfx-lab.html）
  const STRENGTH = {
    hover: 0.48,
    navClick: 0.72,
    scrollTurn: 0.58,
    rankShift: 0.80,
    reveal: 0.74,
    confirm: 0.92,
    seal: 0.68
  };

  // 窄区间石器音高微调（围绕 390 Hz 保持纯玄石干爽统一质感）
  const NAV_STONE_HZ = [382, 390, 398, 386, 404, 394];
  const RANK_STONE_HZ = [404, 390, 368, 344];

  let ctx = null;
  let masterGain = null;
  let noiseBuffer = null;
  let unlocked = false;
  let enabled = readPersistedEnabled();

  const activeVoices = new Set();

  // 防连发/防叠音节流时间戳（ms）
  const lastPlayTs = {
    hover: 0,
    nav: 0,
    scroll: 0,
    rank: 0,
    reveal: 0,
    confirm: 0,
    seal: 0
  };

  function readPersistedEnabled() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw === null) return true;
      return raw !== '0' && raw !== 'false';
    } catch (_) {
      return true;
    }
  }

  function persistEnabled(val) {
    try {
      global.localStorage.setItem(STORAGE_KEY, val ? '1' : '0');
    } catch (_) {
      // 受限环境静默忽略
    }
  }

  function createNoiseBuffer(c) {
    const len = Math.ceil(c.sampleRate * 0.16);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    let seed = 104729;
    for (let i = 0; i < len; i++) {
      seed = (seed * 16807) % 2147483647;
      data[i] = (seed / 2147483647) * 2 - 1;
    }
    return buf;
  }

  function ensureContext(fromUserGesture) {
    if (!enabled) return null;
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;

    if (!ctx) {
      if (!fromUserGesture && !unlocked) return null;
      try {
        ctx = new AC();
        masterGain = ctx.createGain();
        masterGain.gain.value = enabled ? MASTER_GAIN_ENABLED : 0;
        masterGain.connect(ctx.destination);
        noiseBuffer = createNoiseBuffer(ctx);
      } catch (_) {
        return null;
      }
    }

    if (ctx.state === 'running') {
      unlocked = true;
    }

    return ctx;
  }

  function runWhenReady(c, renderFn) {
    if (!c || !enabled) return false;
    if (c.state === 'running') {
      unlocked = true;
      renderFn(c);
      return true;
    }
    if (c.state === 'suspended') {
      c.resume().then(() => {
        if (c.state === 'running') {
          unlocked = true;
          if (enabled) renderFn(c);
        }
      }).catch(() => {});
      return true;
    }
    return false;
  }

  function allowChannel(channel, cooldownMs) {
    const now = performance.now();
    if (now - (lastPlayTs[channel] || 0) < cooldownMs) return false;
    lastPlayTs[channel] = now;
    return true;
  }

  function unlockAudio() {
    unlocked = true;
    if (!enabled) return Promise.resolve(false);
    const c = ensureContext(true);
    if (!c) return Promise.resolve(false);
    if (c.state === 'running') return Promise.resolve(true);
    if (c.state === 'suspended') {
      return c.resume().then(() => {
        unlocked = c.state === 'running';
        return unlocked;
      }).catch(() => false);
    }
    return Promise.resolve(false);
  }

  function bindAutoUnlock() {
    if (typeof global.addEventListener !== 'function') return;
    const events = ['pointerdown', 'click', 'keydown', 'touchstart'];
    const onGesture = () => {
      unlockAudio().then((ready) => {
        if (ready) {
          events.forEach((ev) => global.removeEventListener(ev, onGesture, true));
        }
      });
    };
    events.forEach((ev) => global.addEventListener(ev, onGesture, { capture: true, passive: true }));
  }

  function bindGlobalClickSfx() {
    if (typeof global.document === 'undefined') return;
    global.document.addEventListener('click', (event) => {
      if (!enabled) return;
      const target = event.target?.closest?.('button, [role="button"], summary, .ui-select-trigger, .ui-select-option, [data-home-pin]');
      if (!target || target.disabled || target.getAttribute('aria-disabled') === 'true') return;
      const now = performance.now();
      const recent = Math.max(lastPlayTs.nav, lastPlayTs.scroll, lastPlayTs.confirm, lastPlayTs.seal, lastPlayTs.rank, lastPlayTs.reveal);
      if (now - recent < 45) return;
      playNavClick();
    }, false);
  }

  // 所有声部均为有界干声，播放结束立即断开节点，无常驻振荡器、无混响长尾
  function scheduleVoice(c, source, duration, gain, filterType, frequency, q, startAt) {
    if (activeVoices.size >= MAX_VOICES) return;
    const t = startAt == null ? c.currentTime : startAt;
    const env = c.createGain();
    const filter = c.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = frequency;
    filter.Q.value = q == null ? 0.7 : q;

    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.003);
    env.gain.exponentialRampToValueAtTime(0.00001, t + Math.max(0.008, duration - 0.004));
    env.gain.linearRampToValueAtTime(0, t + duration);

    source.connect(filter);
    filter.connect(env);
    env.connect(masterGain);

    activeVoices.add(source);
    source.onended = () => {
      activeVoices.delete(source);
      try {
        source.disconnect();
        filter.disconnect();
        env.disconnect();
      } catch (_) {}
    };

    source.start(t);
    source.stop(t + duration + 0.002);
  }

  // 音色包 A「玄石微叩」核心双层合成：带通微噪石面瞬态 + 低通下滑正弦玄石体音
  function synthStoneTap(c, opts) {
    const now = c.currentTime;
    const breathDur = opts.breathDur;
    const breathGain = opts.breathGain;
    const breathFreq = opts.breathFreq == null ? 760 : opts.breathFreq;
    const toneFreq = opts.toneFreq == null ? 390 : opts.toneFreq;
    const toneDur = opts.toneDur;
    const toneGain = opts.toneGain;
    const fall = opts.fall == null ? 0.76 : opts.fall;

    const noiseSrc = c.createBufferSource();
    noiseSrc.buffer = noiseBuffer || (noiseBuffer = createNoiseBuffer(c));
    scheduleVoice(c, noiseSrc, breathDur, breathGain, 'bandpass', breathFreq, 0.85, now);

    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(toneFreq, now);
    osc.frequency.exponentialRampToValueAtTime(toneFreq * fall, now + toneDur);
    scheduleVoice(c, osc, toneDur, toneGain, 'lowpass', 1700, 0.7, now);
  }

  /**
   * 1. 悬停轻触（90ms 节流防连发，未解锁前静默零报错）
   * 精确对齐 sfx-lab Pack A hover: breath(25ms, 0.014*0.48, 760Hz, Q=0.85) + tone(390Hz, 45ms, 0.032*0.48, fall=0.76)
   */
  function playHover() {
    if (!enabled || !unlocked || !allowChannel('hover', 90)) return false;
    const c = ensureContext(false);
    if (!c || c.state !== 'running') return false;
    const v = STRENGTH.hover;
    synthStoneTap(c, {
      breathDur: 0.025,
      breathGain: BREATH_BASE * v,
      breathFreq: 760,
      toneFreq: 390,
      toneDur: 0.045,
      toneGain: TONE_BASE * v,
      fall: 0.76
    });
    return true;
  }

  /**
   * 2. 导航 / 节点点击（干爽青石微叩）
   * 对齐 sfx-lab Pack A navClick: breath(38ms, 0.014*0.72, 760Hz, Q=0.85) + tone(390Hz, 45ms, 0.032*0.72, fall=0.76)
   */
  function playNavClick(index) {
    if (!enabled || !allowChannel('nav', 45)) return false;
    const c = ensureContext(true);
    const freq = typeof index === 'number' && Number.isFinite(index)
      ? NAV_STONE_HZ[Math.abs(Math.floor(index)) % NAV_STONE_HZ.length]
      : 390;
    const v = STRENGTH.navClick;
    return runWhenReady(c, (audioCtx) => {
      synthStoneTap(audioCtx, {
        breathDur: 0.038,
        breathGain: BREATH_BASE * v,
        breathFreq: 760,
        toneFreq: freq,
        toneDur: 0.045,
        toneGain: TONE_BASE * v,
        fall: 0.76
      });
    });
  }

  /**
   * 3. 翻卷 / 子页签 / 筛选切换
   * 对齐 sfx-lab Pack A scrollTurn: breath(38ms, 0.014*0.58, 760Hz, Q=0.85) + tone(390Hz, 45ms, 0.032*0.58, fall=0.76)
   */
  function playScrollTurn() {
    if (!enabled || !allowChannel('scroll', 55)) return false;
    const c = ensureContext(true);
    const v = STRENGTH.scrollTurn;
    return runWhenReady(c, (audioCtx) => {
      synthStoneTap(audioCtx, {
        breathDur: 0.038,
        breathGain: BREATH_BASE * v,
        breathFreq: 760,
        toneFreq: 390,
        toneDur: 0.045,
        toneGain: TONE_BASE * v,
        fall: 0.76
      });
    });
  }

  /**
   * 4. 成长引擎切阶（80ms 干爽仪式落音，未解锁阶位略低沉）
   * 对齐 sfx-lab Pack A rankShift: breath(38ms, 0.014*0.80, 760Hz, Q=0.85) + tone(390Hz, 80ms, 0.032*0.80, fall=0.76)
   */
  function playRankShift(tierIndex, unlockedTier) {
    if (!enabled || !allowChannel('rank', 80)) return false;
    const c = ensureContext(true);
    const hasIndex = typeof tierIndex === 'number' && Number.isFinite(tierIndex);
    const idx = hasIndex
      ? Math.max(0, Math.min(RANK_STONE_HZ.length - 1, Math.floor(tierIndex)))
      : 1;
    const toneFreq = unlockedTier === false ? 305 : (hasIndex ? RANK_STONE_HZ[idx] : 390);
    const v = STRENGTH.rankShift;
    return runWhenReady(c, (audioCtx) => {
      synthStoneTap(audioCtx, {
        breathDur: 0.038,
        breathGain: BREATH_BASE * v,
        breathFreq: 760,
        toneFreq,
        toneDur: 0.080,
        toneGain: TONE_BASE * v,
        fall: 0.76
      });
    });
  }

  /**
   * 5. 窥见真容 / 恢复隐影（纯玄石 68ms 短促微叩）
   */
  function playReveal(revealing) {
    if (!enabled || !allowChannel('reveal', 70)) return false;
    const c = ensureContext(true);
    const v = STRENGTH.reveal;
    return runWhenReady(c, (audioCtx) => {
      synthStoneTap(audioCtx, {
        breathDur: 0.038,
        breathGain: BREATH_BASE * v,
        breathFreq: 760,
        toneFreq: revealing === false ? 340 : 410,
        toneDur: 0.068,
        toneGain: TONE_BASE * v,
        fall: 0.76
      });
    });
  }

  /**
   * 6. 上香存档 / 确认落定（温润克制玄石确认微叩）
   * 精确对齐 sfx-lab Pack A confirm: breath(38ms, 0.014*0.92, 760Hz, Q=0.85) + tone(390Hz, 80ms, 0.032*0.92, fall=0.76)
   */
  function playConfirm() {
    if (!enabled || !allowChannel('confirm', 80)) return false;
    const c = ensureContext(true);
    const v = STRENGTH.confirm;
    return runWhenReady(c, (audioCtx) => {
      synthStoneTap(audioCtx, {
        breathDur: 0.038,
        breathGain: BREATH_BASE * v,
        breathFreq: 760,
        toneFreq: 390,
        toneDur: 0.080,
        toneGain: TONE_BASE * v,
        fall: 0.76
      });
    });
  }

  /**
   * 7. 禁字诀 / 封禁拦截 / 镇印（低沉冷冽黑曜石微叩）
   * 精确对齐 sfx-lab Pack A seal: breath(38ms, 0.014*0.68, 760Hz, Q=0.85) + tone(260Hz, 80ms, 0.032*0.68, fall=0.76)
   */
  function playSeal() {
    if (!enabled || !allowChannel('seal', 85)) return false;
    const c = ensureContext(true);
    const v = STRENGTH.seal;
    return runWhenReady(c, (audioCtx) => {
      synthStoneTap(audioCtx, {
        breathDur: 0.038,
        breathGain: BREATH_BASE * v,
        breathFreq: 760,
        toneFreq: 260,
        toneDur: 0.080,
        toneGain: TONE_BASE * v,
        fall: 0.76
      });
    });
  }

  function setEnabled(nextVal, options) {
    const opts = options || {};
    enabled = !!nextVal;
    if (!opts.fromStorage) persistEnabled(enabled);

    if (masterGain && ctx) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(masterGain.gain.value, now);
      masterGain.gain.linearRampToValueAtTime(enabled ? MASTER_GAIN_ENABLED : 0, now + 0.015);
    }

    // 开启开关时仅播放一声克制的玄石确认微叩
    if (enabled && !opts.silent) {
      lastPlayTs.confirm = 0;
      playConfirm();
    }
    global.dispatchEvent(new CustomEvent('daoan:soundchange', { detail: { enabled } }));
    return enabled;
  }

  bindAutoUnlock();
  bindGlobalClickSfx();

  const api = {
    version: ENGINE_VERSION,
    pack: PACK_ID,
    packName: PACK_NAME,
    STORAGE_KEY,
    ENGINE_VERSION,
    MASTER_GAIN: MASTER_GAIN_ENABLED,
    isEnabled: () => enabled,
    setEnabled,
    unlock: unlockAudio,
    playNavClick,
    playHover,
    playScrollTurn,
    playRankShift,
    playReveal,
    playConfirm,
    playSeal,
    getState: () => ({
      version: ENGINE_VERSION,
      pack: 'A · 玄石微叩',
      enabled,
      unlocked,
      contextState: ctx ? ctx.state : 'uninitialized',
      masterGain: masterGain ? Number(masterGain.gain.value.toFixed(2)) : (enabled ? MASTER_GAIN_ENABLED : 0),
      activeVoices: activeVoices.size,
      hasConvolver: false
    })
  };

  global.DaoanSFX = api;
  global.addEventListener('storage', event => {
    if (event.key === STORAGE_KEY) setEnabled(readPersistedEnabled(), { silent: true, fromStorage: true });
  });
})(window);
