/* The five-step playable stage v14 (unified gate scroll + ch1-aligned meditation). Host owns authentication, storage and common tools. */
(async () => {
  const BUILD = 'v=14&build=20270101-ux25';
  const H = parent.DaoanCh5, C = window.JW5;
  const main = document.querySelector('main');
  const legacyFoot = document.querySelector('footer');
  if (legacyFoot) legacyFoot.hidden = true;
  const monkeyDock = document.querySelector('#monkeyDock');
  if (monkeyDock) monkeyDock.hidden = true;

  const scrollTo = (...args) => main.scrollTo(...args);
  const titles = ['案前预判', '验图绘卷', '线索串联', '残卷拨雾', '定案复盘'];
  const stepDefs = [
    { id: -1, label: '序 · 任务书' },
    { id: 0, label: '一 · 资质门槛' },
    { id: 1, label: '二 · 案前预判' },
    { id: 2, label: '三 · 21图逐验' },
    { id: 3, label: '四 · 线索串联' },
    { id: 4, label: '五 · 表13拨雾' },
    { id: 5, label: '终 · 撕封定案' }
  ];
  const stepLabel = n => stepDefs.find(x => x.id === n)?.label || '刚才环节';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const script = f => new Promise((resolve, reject) => {
    const x = document.createElement('script');
    x.src = `${f}.js?${BUILD}`;
    x.onload = resolve;
    x.onerror = reject;
    document.body.append(x);
  });

  let s = H.loadForStage(), D, paused = false, failed = false, opened = null, returning = false, noticeTimer;
  let gateIdx = 0, gateReviewOpen = false, gateRetaking = false, gateScrollFresh = true, missionScrollFresh = true, gateLastSubmittedAnswers = null;
  const stageKey = H.storageKey();

  function getGateQuestions() {
    return window.DAOAN_GATE_QUIZ_BANK?.getChapter?.(5)?.questions || [];
  }

  function gateAnswersDirtySinceSubmit() {
    if (!gateLastSubmittedAnswers) return true;
    const cur = s.gate?.answers || {};
    const qs = getGateQuestions();
    return qs.some((_, i) => (cur[i] || '') !== (gateLastSubmittedAnswers[i] || ''));
  }

  async function loadData() {
    if (!D) {
      await script('real-data');
      await script('five-data');
      D = window.JW5Data;
    }
    return D;
  }

  const demo = () => H.isDemo();
  if (s.schemaVersion !== 5) {
    s = C.fresh();
    if (demo()) {
      await loadData();
      await script('five-demo');
      const dStep = H.demo.step();
      if (dStep === -1) {
        s = C.fresh();
        s.step = -1;
      } else {
        s = window.JW5Demo(dStep);
      }
    }
    save();
  } else {
    const base = C.fresh();
    s = {
      ...base,
      ...s,
      prediction: { ...base.prediction, ...(s.prediction && typeof s.prediction === 'object' ? s.prediction : {}) },
      audits: (s.audits && typeof s.audits === 'object') ? s.audits : {},
      charts: (s.charts && typeof s.charts === 'object') ? s.charts : {},
      links: Array.isArray(s.links) ? s.links : [],
      yoy: (s.yoy && typeof s.yoy === 'object') ? s.yoy : {},
      mistakes: (s.mistakes && typeof s.mistakes === 'object') ? s.mistakes : {},
      aiChat: Array.isArray(s.aiChat) ? s.aiChat : [],
      reasoning: typeof s.reasoning === 'string' ? s.reasoning : '',
      interpretation: typeof s.interpretation === 'string' ? s.interpretation : '',
      reflection: typeof s.reflection === 'string' ? s.reflection : '',
      suggestion: typeof s.suggestion === 'string' ? s.suggestion : '',
      clue: s.clue || base.clue
    };
  }
  async function ensureServerMeditationStarted() {
    if (s.submission || s.initialSeal) return { ok: true, alreadySealed: true };
    if (!isStudentBackend()) {
      if (!s.started) s.started = Date.now();
      return { ok: true, alreadySealed: false };
    }
    try {
      const res = await parent.DaoanSubmissions.startMeditationSafe(5);
      if (res.alreadySealed) {
        const srvNotes = res.progress?.meditationData?.sealedNotes || res.progress?.meditationData?.notes;
        const sealedMs = Date.parse(res.progress?.meditationSealedAt) || Date.now();
        s.started = Date.parse(res.progress?.meditationStartedAt) || sealedMs;
        if (!s.initialSeal) {
          const pred = (srvNotes && typeof srvNotes === 'object') ? srvNotes : s.prediction;
          s.initialSeal = {
            at: sealedMs,
            answers: {
              angle: pred.angle || '事故频数',
              causes: Array.isArray(pred.causes) ? pred.causes.slice() : [],
              text: String(pred.text || '')
            }
          };
        }
        return { ok: true, alreadySealed: true };
      }
      s.started = Date.parse(res.progress?.meditationStartedAt) || s.started || Date.now();
      return { ok: true, alreadySealed: false };
    } catch (err) {
      toast((err?.message || '无法连接服务端启动打坐') + '，请检查网络后重试。');
      return { ok: false, alreadySealed: false };
    }
  }
  C.ensureGate(s);
  if (s.initialSeal || s.submission) {
    await loadData();
    if (C.yoyReady(s) || s.submission) await script('table13-full');
  } else if (s.step === 0 && C.isGateBypassed(s) && !s.gate.returnStep) {
    const startRes = await ensureServerMeditationStarted();
    if (startRes.ok) {
      s.step = startRes.alreadySealed ? 2 : 1;
      if (s.step === 2) await loadData();
      save();
    }
  } else if (s.step === 1 && !s.started) {
    const startRes = await ensureServerMeditationStarted();
    if (startRes.ok) {
      if (startRes.alreadySealed) { s.step = 2; await loadData(); }
      save();
    } else {
      s.step = -1;
    }
  }

  function sound(type = 'playConfirm') { parent.DaoanSFX?.[type]?.(); }

  function save() {
    if (s.submission) return true;
    if (failed) return false;
    if (H.storageKey() !== stageKey) return false;
    C.ensureGate(s);
    const ok = H.persist(C.clone(s));
    document.body.classList.toggle('save-error', !ok);
    if (!ok) {
      failed = true;
      toast('存档冲突或空间不足，请保留本页，另开新卷；勿覆盖原档。');
    }
    return ok;
  }

  function toast(text) {
    const n = document.querySelector('#notice');
    n.textContent = text;
    n.classList.add('visible');
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => n.classList.remove('visible'), 4200);
  }

  const btn = (label, action, cls = '', extra = '') => `<button type="button" class="${cls}" data-act="${action}" ${extra}>${label}</button>`;
  const field = (label, path, value, placeholder = '') => `<label class="writing">${label}<textarea data-field="${path}" aria-label="${label}" maxlength="4000" placeholder="${placeholder}">${esc(value)}</textarea></label>`;

  function teacherCapsule() {
    if (!H.isPreview()) return '';
    if (!demo()) {
      return btn('教师一键演示', 'startDemo', 'teacher-quick-btn', 'title="本地预览 · 仅保存在本浏览器"');
    }
    return `<details class="teacher-capsule">
      <summary>教师演示台 ▾</summary>
      <div class="teacher-popover">
        <span class="teacher-note">教师独立样例 · 不计入学生存档</span>
        <div class="teacher-btn-grid">
          ${btn('0 资质门槛', 'demo', s.step === 0 ? 'active' : '', 'data-step="0"')}
          ${titles.map((t, i) => btn(`${i + 1} ${t}`, 'demo', s.step === i + 1 && !s.submission ? 'active' : '', `data-step="${i + 1}"`)).join('')}
          ${btn('结局预览', 'demo', s.submission ? 'active' : '', 'data-step="6"')}
          ${btn('一键通过门槛', 'demoPassGate')}
          ${btn('重置门槛', 'demoResetGate')}
          ${btn('重置演示', 'reset')}
          ${btn('退出演示', 'exit')}
        </div>
      </div>
    </details>`;
  }

  function progress() {
    const c = C.counts(s);
    const qualCount = s.initialSeal ? c.qualified : 0;
    return `<div class="atlas-progress" role="region" aria-label="影神图鉴点亮进度">
      <span class="hud-brand">影神图鉴 <b>${qualCount}/21</b></span>
      <div class="dots" aria-hidden="true">${Array.from({ length: 21 }, (_, i) => `<i class="${s.initialSeal && C.qualified(s, String(i + 1).padStart(2, '0')) ? 'lit' : ''}"></i>`).join('')}</div>
      <span class="hud-stat">${s.initialSeal ? `已验 ${c.qualified}/21 · 已传 Excel 图 ${c.excel} 张${c.doubt ? ' · 待复核 ' + c.doubt : ''}` : '案前静思'}</span>
      <span class="hud-spacer"></span>
      <div class="hud-right">
        ${teacherCapsule()}
        <div id="countingSlot"></div>
      </div>
    </div>`;
  }

  function header(kicker, sub = '') {
    return `<header class="scene-heading">
      <div>
        <p class="eyebrow">${kicker}</p>
        <h1>${s.submission ? '鉴往知来，规律已现' : titles[Math.max(0, s.step - 1)]}</h1>
        ${sub ? `<p class="lead">${sub}</p>` : ''}
      </div>
    </header>`;
  }

  function monkey(t) {
    return `<p class="monkey-word"><img src="../ch1-guanlan/assets/old-monkey-avatar.jpg" alt="老猴子"><span>「道安天命人，${t}」</span></p>`;
  }

  function advance(label) {
    return `<div class="next-action">${btn(label, 'next', 'primary')}</div>`;
  }

  function sitTimerMeta() {
    if (s.initialSeal || s.submission) {
      return {
        phase: 'done',
        sec: 0,
        timeText: '00:00',
        seal: '解',
        badgeText: s.submission ? '本卷已封存 · 只读回看' : '封签出定 · 禁字已解',
        tip: '已完成案前预判封存，禁字诀已解'
      };
    }
    const startTs = s.started || Date.now();
    const sec = Math.max(0, 300 - Math.floor((Date.now() - startTs - (s.pausedTime || 0)) / 1000));
    const timeText = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    if (sec === 0) {
      return {
        phase: 'ready',
        sec: 0,
        timeText: '00:00',
        seal: '禁',
        badgeText: '香尽待封签 · 禁字仍封',
        tip: '长香已尽，完成案前预判并点击朱砂封存即可入卷'
      };
    }
    return {
      phase: 'active',
      sec,
      timeText,
      seal: '禁',
      badgeText: '禁字诀 · AI 暂退',
      tip: '案前打坐期间 AI 暂退；写妥预判可随时提前朱砂封存入卷'
    };
  }

  /* ==========================================================================
     1:1 CH1 SNOW-TEMPLE & INCENSE EMBER CANVAS FX (Step 1 only)
     ========================================================================== */
  const sitFx = (() => {
    let rafId = null;
    let canvas, ctx, w = 0, h = 0, dpr = 1;
    const snow = [];
    const wisps = [];
    for (let i = 0; i < 95; i++) {
      const layer = i < 45 ? 0 : i < 80 ? 1 : 2;
      snow.push({
        x: Math.random(),
        y: Math.random(),
        r: layer === 0 ? 1.1 + Math.random() * 1.1 : layer === 1 ? 2 + Math.random() * 1.6 : 3.4 + Math.random() * 2.4,
        vy: (layer === 0 ? 0.00045 : layer === 1 ? 0.00085 : 0.00135) * (0.75 + Math.random() * 0.5),
        vx: (0.00012 + Math.random() * 0.00024) * (layer + 1) * 0.55,
        phase: Math.random() * Math.PI * 2,
        alpha: layer === 0 ? 0.32 : layer === 1 ? 0.58 : 0.78
      });
    }
    for (let i = 0; i < 18; i++) {
      wisps.push({
        life: Math.random(),
        stick: i % 3,
        drift: (Math.random() - 0.5) * 0.65,
        speed: 0.0018 + Math.random() * 0.0014
      });
    }

    function resize() {
      canvas = document.querySelector('#fxCanvas');
      if (!canvas) return;
      ctx = canvas.getContext('2d');
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw(now) {
      if (!ctx || !canvas) return;
      ctx.clearRect(0, 0, w, h);
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const sceneEl = document.querySelector('#scene');
      const sr = sceneEl ? sceneEl.getBoundingClientRect() : { left: 0, top: 0, width: w, height: h };

      if (sr.width > 40 && sr.height > 40) {
        const meta = sitTimerMeta();
        const emberLvl = meta.phase === 'done' || meta.sec === 0 ? 0.15 : 1.0;
        const tips = [
          { u: 0.21083, v: 0.52763, phase: 0.0 },
          { u: 0.21980, v: 0.52657, phase: 2.15 },
          { u: 0.23056, v: 0.53082, phase: 4.35 }
        ];
        const scale = Math.max(0.75, Math.min(1.18, sr.width / 1500));
        const haloR = 3.6 * scale;
        const coreR = 1.65 * scale;

        // Delicate rising incense wisps above the 3 sticks
        if (!reduced && emberLvl > 0.2) {
          ctx.save();
          for (const p of wisps) {
            p.life += p.speed;
            if (p.life > 1) p.life = 0;
            const tip = tips[p.stick];
            const t = p.life;
            const sx = sr.left + sr.width * tip.u + Math.sin(t * 4.8 - now * 0.0012 + tip.phase) * (3 + t * 14) + p.drift * t * 14;
            const sy = sr.top + sr.height * tip.v - t * (sr.height * 0.16);
            const rad = 3.5 + t * 12;
            const alpha = Math.sin(t * Math.PI) * 0.055 * emberLvl;
            const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad);
            g.addColorStop(0, `rgba(208,224,236,${alpha.toFixed(3)})`);
            g.addColorStop(1, 'rgba(208,224,236,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(sx, sy, rad, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // Exact ch1 ember breathing halos
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const tip of tips) {
          const tx = sr.left + sr.width * tip.u;
          const ty = sr.top + sr.height * tip.v;
          const breath = reduced
            ? 0.88
            : 0.68 + 0.24 * Math.sin(now * 0.0042 + tip.phase) + 0.08 * Math.sin(now * 0.0115 + tip.phase * 1.7);
          const lvl = emberLvl * breath;
          const r = haloR * (0.9 + 0.16 * breath);
          const halo = ctx.createRadialGradient(tx, ty, 0, tx, ty, r);
          halo.addColorStop(0.0, `rgba(255,196,118,${(0.56 * lvl).toFixed(3)})`);
          halo.addColorStop(0.42, `rgba(255,104,36,${(0.40 * lvl).toFixed(3)})`);
          halo.addColorStop(0.78, `rgba(218,52,18,${(0.14 * lvl).toFixed(3)})`);
          halo.addColorStop(1.0, 'rgba(200,42,14,0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(tx, ty, r, 0, Math.PI * 2);
          ctx.fill();

          const core = ctx.createRadialGradient(tx, ty, 0, tx, ty, coreR);
          core.addColorStop(0.0, `rgba(255,236,192,${(0.62 * lvl).toFixed(3)})`);
          core.addColorStop(0.6, `rgba(255,134,54,${(0.32 * lvl).toFixed(3)})`);
          core.addColorStop(1.0, 'rgba(255,96,32,0)');
          ctx.fillStyle = core;
          ctx.beginPath();
          ctx.arc(tx, ty, coreR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Exact ch1 multi-layer falling snow particles
      if (!reduced) {
        for (const f of snow) {
          f.y += f.vy;
          f.x += f.vx + Math.sin(now * 0.001 + f.phase) * 0.00018;
          if (f.y > 1.03) { f.y = -0.03; f.x = Math.random(); }
          if (f.x > 1.03) f.x = -0.03;
          const px = f.x * w, py = f.y * h;
          const g = ctx.createRadialGradient(px, py, 0, px, py, f.r * 1.6);
          g.addColorStop(0, `rgba(240,248,255,${f.alpha})`);
          g.addColorStop(1, 'rgba(240,248,255,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, f.r * 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (s.step === 1) rafId = requestAnimationFrame(draw);
    }

    return {
      start() {
        resize();
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(draw);
      },
      stop() {
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        if (ctx && canvas) ctx.clearRect(0, 0, w, h);
      },
      resize
    };
  })();

  function openGateForRetest(fromTableId = null) {
    if (s.step === 1 && !s.initialSeal) {
      sound('playSeal');
      toast('打坐（禁字诀）静思中，请先完成案前预判并朱砂封存。');
      return false;
    }
    const g = C.ensureGate(s);
    const curStep = s.step;
    const curTable = fromTableId || opened || null;
    if (curStep >= 1) {
      g.returnStep = curStep;
      g.returnTableId = curTable;
    }
    if (opened) closeTable();
    if (Array.isArray(g.wrongIndices) && g.wrongIndices.length > 0) {
      gateIdx = g.wrongIndices[0];
    }
    s.step = 0;
    gateScrollFresh = true;
    save();
    render();
    scrollTo(0, 0);
    return true;
  }

  const V = window.JW5Views({
    state: () => s,
    data: () => D,
    C, esc, btn, field, header, monkey, advance, chartSVG,
    complete13: () => X.table(D.table('13'), !s.showZero) + X.actions(D.table('13'))
  });

  const X = window.JW5Excel({
    state: () => s,
    data: () => D,
    C, esc, btn, save, openTable,
    gatePassed: () => C.isGatePassed(s),
    onOpenGateRetest: tableId => openGateForRetest(tableId),
    onChartChanged: () => {
      const y = main.scrollTop;
      render();
      scrollTo(0, y);
    }
  });
  function chartSVG(id, small = false) { return X.image(id, small); }
  function dataTable(t) { return X.table(t, !s.showZero); }
  function drawing(t, opts = {}) { return X.actions(t, opts); }

  /* Strictly scope floating Old Monkey Excel coach ONLY to unlocked Excel areas:
     1) Step 2 open dialog on a qualified & unlocked table (01-12, 14-21; or 13 only after Step 4 unlock)
     2) Step 4 after Table 13 mist is fully cleared (inline unlocked area or full-screen Table 13 dialog)
     When gate is not passed yet, Excel dock renders copper-locked avatar with retest popover.
     On Step 0 (Gate) & Step 1 (Meditation), floating Old Monkey is strictly hidden. */
  function syncExcelCoach() {
    const dialog = document.querySelector('#chartDialog');
    if (!s.initialSeal || !D || s.submission || s.step <= 1) {
      dialog?.classList.remove('has-excel-coach');
      document.body.classList.remove('has-excel-coach');
      X.unmountCoach();
      return;
    }
    if (dialog?.open && opened) {
      const t = D.table(opened);
      const unlocked = !!t && (t.id !== '13' || C.yoyReady(s));
      const allowedInDialog = !!t && C.qualified(s, t.id) && unlocked && (
        s.step === 2 || (s.step === 4 && t.id === '13')
      );
      if (allowedInDialog) {
        document.body.classList.remove('has-excel-coach');
        dialog.classList.add('has-excel-coach');
        X.mountCoach(t, dialog);
      } else {
        dialog.classList.remove('has-excel-coach');
        document.body.classList.remove('has-excel-coach');
        X.unmountCoach();
      }
      return;
    }
    dialog?.classList.remove('has-excel-coach');
    if (s.step === 4 && C.yoyReady(s)) {
      document.body.classList.add('has-excel-coach');
      X.mountCoach(D.table('13'), document.body);
      return;
    }
    document.body.classList.remove('has-excel-coach');
    X.unmountCoach();
  }

  function openTable(id, review = false) {
    if (!s.initialSeal || !D) return;
    opened = id;
    if (review !== null) returning = !!review;
    const isReview = returning;
    const t = D.table(id);
    const record = s.audits[id];
    const isQual = C.qualified(s, id);
    const isLegacyDoubt = !!(record?.checked && record.status === '存疑');
    const draft = s.auditDrafts?.[id] || record?.pick || {};
    const dialog = document.querySelector('#chartDialog');
    dialog.setAttribute('aria-label', `影神原卷${id} ${t.title}`);

    dialog.innerHTML = `<article class="data-scroll" data-id="${id}">
      <header class="scroll-top">
        <div class="scroll-top-title">
          <span class="scroll-top-index">影神原卷 ${id} / 21 · 已验 ${C.counts(s).qualified}/21</span>
          <h2>${t.title}</h2>
          <div class="scroll-top-meta">
            <p class="paper-meta ${isReview ? 'clue-highlight' : ''}">${t.period} · ${t.release}</p>
            <p class="scope-facts ${isReview ? 'clue-highlight' : ''}">四指标合计：${t.total.join(' / ')}</p>
          </div>
        </div>
        <div class="scroll-top-nav">
          ${btn('← 上一卷', 'previous')}
          ${btn(isReview ? '复核完毕' : '下一未验卷 →', 'following', 'primary')}
          ${btn('合卷', 'close')}
        </div>
      </header>
      <div class="scroll-workbench">
        <section class="scroll-ledger">
          ${dataTable(t)}
          <p class="ledger-foot">边际统计，不表示个案交叉。</p>
        </section>
        <aside class="scroll-desk ${isQual ? 'is-stamped' : ''}">
          <div class="scroll-identity">
            <h3 class="desk-section-title">验卷印签</h3>
            ${isQual ? V.stampMark('已入链') : isLegacyDoubt ? V.stampMark('存疑') : ''}
          </div>
          <div class="inline-picks">
            <fieldset data-check="coverage" tabindex="-1">
              <legend>统计口径</legend>
              <div class="pick-row">${['全项', '快报'].map(x => btn(x, 'pick', draft.coverage === x ? 'active' : '', `data-group="coverage" data-value="${x}"`)).join('')}</div>
            </fieldset>
            <fieldset data-check="scope" tabindex="-1">
              <legend>总体关系</legend>
              <div class="pick-row">${['总量', '子集'].map(x => btn(x, 'pick', draft.scope === x ? 'active' : '', `data-group="scope" data-value="${x}"`)).join('')}</div>
            </fieldset>
          </div>
          ${s.submission ? '' : `<div class="stamp-tray single-tray" ${isQual ? 'data-stamped="1"' : ''}>
            ${btn('确认验卷 · 盖朱砂印', 'stamp', 'wood-stamp vermilion single-confirm', isQual ? 'hidden' : '')}
            <div id="stampGuidance" class="monkey-guidance" hidden role="status" aria-live="polite"></div>
            <p id="stampFeedback" role="status" ${isQual || !isLegacyDoubt ? 'hidden' : ''}>${isLegacyDoubt ? '历史存疑卷，可核对上方两项后重新盖印入链。' : ''}</p>
          </div>`}
          <div id="chartArea">${drawing(t, { justStamped: false, hasNext: C.unchecked(s).length > 0, showNext: !isReview })}</div>
        </aside>
      </div>
    </article>`;

    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    dialog.querySelector('.scroll-top-nav button:last-child')?.focus();
    if (s.submission) dialog.querySelectorAll('[data-act=pick]').forEach(b => (b.disabled = true));
    X.hydrateImages?.();
    syncExcelCoach();
  }

  const W = window.JW5Workspace({ state: () => s, data: () => D, C, esc, btn, field, header, chartSVG, save, render, toast, openTable });
  const missionView = () => {
    const html = V.mission({ scrollFresh: missionScrollFresh });
    missionScrollFresh = false;
    return html;
  };
  const gateView = () => {
    const g = C.ensureGate(s);
    const rs = g.returnStep || null;
    const html = V.gate({
      questions: getGateQuestions(),
      idx: gateIdx,
      reviewOpen: gateReviewOpen,
      retaking: gateRetaking,
      scrollFresh: gateScrollFresh,
      returnStep: rs,
      returnLabel: rs ? stepLabel(rs) : ''
    });
    gateScrollFresh = false;
    return html;
  };
  const initial = () => V.initial(sitTimerMeta());
  const gallery = () => V.gallery();
  const board = () => W.board();
  const mist = () => V.mist();
  const finale = () => V.finale();

  function syncHostReadonlyBar() {
    const show = !!(s.submission && s.step !== 5);
    parent?.DaoanChapterPack?.setReadonlyBar?.(show, {
      onReturn: () => window.JianwangStage?.go?.(5)
    });
  }

  function applyCh5ReadonlyDom() {
    if (!s.submission || s.step === 5) return;
    main.querySelectorAll('textarea, input[type="text"], input[type="number"]').forEach(el => { el.readOnly = true; });
    main.querySelectorAll('input[type="file"], input[type="checkbox"], input[type="radio"], select').forEach(el => { el.disabled = true; });
    main.querySelectorAll('[data-act="seal"], [data-act="verify"], [data-act="stamp"], [data-act="submit"], [data-act="tear"], [data-act="gatePick"], [data-act="gateSubmit"], [data-act="gateRetryOrSubmit"], [data-act="gateBypassEnter"], [data-act="gateRetakeForScore"]').forEach(el => { el.disabled = true; });
  }

  function render() {
    if (opened) closeTable();
    C.ensureGate(s);
    if (!s.submission && s.step > 0) s.reached = Math.max(s.reached || 1, s.step);
    document.body.dataset.step = s.step;
    document.body.classList.toggle('brief', s.step === -1);
    document.body.classList.toggle('gate', s.step === 0);
    document.body.classList.toggle('sit', s.step === 1);
    document.body.classList.toggle('final-review', !!s.submission);
    document.querySelector('.atlas-progress')?.remove();
    document.querySelector('.teacher-float-wrap')?.remove();

    const showLocalHud = s.step >= 2;
    syncHostReadonlyBar();
    if (s.step === -1 && window.DaoanRitual?.isMissionUnfurling?.(main)) {
      const ctaLabel = s.submission ? '查看定案复盘卷' : (C.canEnterChapter(s) ? '继续进入案前预判' : '启卷入关 · 进入资质门槛');
      window.DaoanRitual.patchMissionCta(main, ctaLabel);
    } else {
      const bodyHtml = s.step === -1 ? missionView() : [gateView, initial, gallery, board, mist, finale][s.step]();
      main.innerHTML = (showLocalHud ? progress() : '')
        + (!s.submission && s.repairReturn && s.step !== 5 && s.step >= 2 ? `<div class="repair-return">${btn('返回定案', 'returnFinal')}</div>` : '')
        + bodyHtml;
      applyCh5ReadonlyDom();
      X.hydrateImages?.();
    }

    if (showLocalHud) {
      document.body.prepend(main.querySelector('.atlas-progress'));
    } else if (H.isPreview()) {
      const wrap = document.createElement('div');
      wrap.className = 'teacher-float-wrap';
      wrap.innerHTML = teacherCapsule();
      document.body.prepend(wrap);
    }

    const inMeditation = !s.submission && s.step === 1 && !s.initialSeal && !!s.started;
    const canEnter = C.canEnterChapter(s);
    const reached = s.reached || (canEnter ? 1 : 0);
    H.receive({
      step: s.step,
      label: s.submission ? `${stepLabel(s.step)}（只读回看）` : stepLabel(s.step),
      steps: stepDefs.map(def => {
        const i = def.id;
        let disabled = false;
        if (s.submission) disabled = false;
        else if (inMeditation) disabled = i !== 1;
        else if (i === -1 || i === 0) disabled = false;
        else if (i === 1) disabled = !!s.initialSeal || !canEnter;
        else disabled = !s.initialSeal || i > reached;
        const done = !!s.submission || (i === -1 ? s.step >= 0 : (i === 0 ? C.isGatePassed(s) : (reached > i)));
        return { id: String(i), label: def.label, done, disabled };
      })
    });
    H.syncLock();
    if (s.step === 1 && !s.submission && !s.initialSeal) {
      tick();
      sitFx.start();
    } else {
      sitFx.stop();
    }
    W.mounted();
    syncExcelCoach();
  }

  function tick() {
    if (s.step !== 1 || paused) return;
    const wrap = document.querySelector('.sit-time');
    const timerEl = document.querySelector('#timer');
    if (!wrap || !timerEl) return;
    const meta = sitTimerMeta();
    if (timerEl.textContent !== meta.timeText) timerEl.textContent = meta.timeText;
    wrap.dataset.phase = meta.phase;
    const sealEl = wrap.querySelector('.jinMiniSeal');
    if (sealEl) {
      if (sealEl.textContent !== meta.seal) sealEl.textContent = meta.seal;
      sealEl.classList.toggle('isReady', meta.phase === 'ready');
      sealEl.classList.toggle('isDone', meta.phase === 'done');
    }
    const txtEl = wrap.querySelector('.jinQuietText');
    if (txtEl && txtEl.textContent !== meta.badgeText) txtEl.textContent = meta.badgeText;
    if (meta.sec === 0) {
      const hint = document.querySelector('#timeoutHint');
      if (hint) {
        hint.hidden = false;
        hint.textContent = '香尽，原答已保留，准备好后即可点击朱砂封存。';
      }
    }
  }

  function syncSealBtnState() {
    const b = document.querySelector('#sealSitBtn');
    if (!b) return;
    const ready = !!(s.prediction.causes.length && s.prediction.text.trim());
    b.classList.toggle('armed', ready);
    b.classList.toggle('pending', !ready);
  }

  function closeTable() {
    const dialog = document.querySelector('#chartDialog');
    dialog.classList.remove('has-excel-coach');
    if (dialog.open) dialog.close();
    opened = null;
    returning = false;
    syncExcelCoach();
  }

  function refreshProgress() {
    const el = document.querySelector('.atlas-progress');
    if (el) el.outerHTML = progress();
    W.resized();
    const top = document.querySelector('.scroll-top-index');
    if (opened && top) top.textContent = '影神原卷 ' + opened + ' / 21 · 已验 ' + C.counts(s).qualified + '/21';
  }

  function finishTear() {
    if (s.torn || s.submission) return;
    s.torn = true;
    save();
    sound('playSeal');
    const card = document.querySelector('#sealCard');
    card?.classList.remove('is-tearing');
    card?.classList.add('is-torn');
    setTimeout(() => {
      const y = main.scrollTop;
      render();
      scrollTo(0, y);
    }, 550);
  }

  let submittingCh5 = false;
  function isStudentBackend() {
    return !!(parent.DaoanApi && parent.__DAOAN_AUTH__?.mode === 'student' && !parent.DaoanReview?.active && !H.isDemo?.() && !H.isPreview?.());
  }
  function dataUrlToBlob(dataUrl) {
    const parts = String(dataUrl || '').split(',');
    if (parts.length < 2) return null;
    const mimeMatch = parts[0].match(/data:([^;]+)/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/webp';
    const bin = atob(parts[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  async function submitGateQuiz() {
    const qs = getGateQuestions();
    if (!qs.length) return;
    const g = C.ensureGate(s);
    const missingIdx = qs.findIndex((_, i) => !g.answers[i]);
    if (missingIdx >= 0) {
      gateIdx = missingIdx;
      render();
      toast(`第 ${missingIdx + 1} 题尚未作答，请完成后再呈验。`);
      return;
    }
    gateLastSubmittedAnswers = { ...g.answers };
    g.lastSubmittedAnswers = { ...g.answers };
    g.lastSubmittedAt = Date.now();
    const wasRetaking = gateRetaking;
    let res;
    const bankVersion = parent.DAOAN_GATE_QUIZ_BANK?.schemaVersion || window.DAOAN_GATE_QUIZ_BANK?.schemaVersion || '2026-12-16-gate-quiz-v1';
    if (isStudentBackend()) {
      try {
        const srv = await parent.DaoanApi.submitGate(5, g.answers, bankVersion);
        res = C.evaluateGate(s, qs);
        res.passed = !!(srv.gatePassed || srv.passed);
        res.correctCount = typeof srv.correctCount === 'number' ? srv.correctCount : res.correctCount;
        res.wrongIndices = Array.isArray(srv.wrongIndices) ? srv.wrongIndices : res.wrongIndices;
        g.lastScore = res.correctCount;
        g.passed = res.passed;
        g.bypassed = res.passed ? false : g.bypassed;
        g.wrongIndices = res.wrongIndices;
        g.serverVerified = true;
        g.gateAuthoritySource = srv.progress?.gateAuthoritySource || 'server_gate_submit_v2';
        g.gateGradedAt = srv.progress?.gateGradedAt || new Date().toISOString();
        g.staleLocalGate = false;
        C.ensureGate(s);
      } catch (err) {
        toast(err?.message || '资质门槛核验失败，请检查网络后重试。');
        return;
      }
    } else {
      res = C.evaluateGate(s, qs);
      g.wrongIndices = res.wrongIndices;
    }
    if (wasRetaking) {
      gateRetaking = false;
      delete g.prevAnswersBackup;
    }
    save();
    H.syncProgress();
    H.syncGateLock();
    H.ai?.notify?.();
    parent.updateChrome?.();
    const sc = Number.isFinite(Number(g.lastScore)) ? Number(g.lastScore) : res.correctCount;
    const attemptNum = Number(g.attempts) || 1;
    if (wasRetaking) {
      sound('playSeal');
      gateScrollFresh = false;
      render();
      toast(`✓ 资质卷已提交（第 ${attemptNum} 次）：答对 ${sc}/5 题（计 ${sc * 2}/10 分），权威门槛分已更新。`);
    } else if (res.passed) {
      sound('playSeal');
      gateScrollFresh = false;
      render();
      toast(`✓ 资质卷已提交（第 ${attemptNum} 次）：答对 ${sc}/5 题（计 ${sc * 2}/10 分），已解锁老猴子 AI。`);
    } else {
      sound('playConfirm');
      gateIdx = res.wrongIndices[0] ?? 0;
      render();
      toast(`已提交（第 ${attemptNum} 次）：答对 ${sc}/5 题（计 ${sc * 2}/10 分），可修改标 ✗ 错题后重新提交。`);
    }
  }

  document.addEventListener('input', e => {
    if (s.submission) return;
    const path = e.target.dataset.field;
    if (path && path !== 'caseReasoning') {
      if (path === 'prediction.text') {
        s.prediction.text = e.target.value;
        syncSealBtnState();
      } else s[path] = e.target.value;
      save();
    }
    if (e.target.dataset.yoy) {
      const old = s.yoy[e.target.dataset.yoy];
      s.yoy[e.target.dataset.yoy] = { value: e.target.value, ok: old?.ok && old.value === e.target.value };
      save();
    }
  });

  document.addEventListener('change', e => {
    if (s.submission) return;
    if (e.target.name === 'angle') {
      s.prediction.angle = e.target.value;
      main.querySelectorAll('[data-pick-angle]').forEach(el => el.classList.toggle('chosen', el.dataset.pickAngle === s.prediction.angle));
    }
    if (e.target.name === 'cause') {
      s.prediction.causes = [...main.querySelectorAll('[name=cause]:checked')].map(n => n.value);
      main.querySelectorAll('[data-pick-cause]').forEach(el => el.classList.toggle('chosen', s.prediction.causes.includes(el.dataset.pickCause)));
      syncSealBtnState();
    }
    if (['angle', 'cause'].includes(e.target.name)) save();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && X.isCoachOpen()) {
      e.preventDefault();
      e.stopPropagation();
      X.closeCoach();
    }
  }, true);

  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]');
    if (!b) {
      const openCap = document.querySelector('.teacher-capsule[open]');
      if (openCap && !e.target.closest('.teacher-capsule')) openCap.open = false;
      return;
    }
    const a = b.dataset.act;
    if (a === 'returnFinalSubmitted') {
      sound('playScrollTurn');
      s.step = 5;
      await loadData();
      if (C.yoyReady(s) || s.submission) await script('table13-full');
      render();
      scrollTo(0, 0);
      return;
    }
    if (a === 'gotoGallery') {
      sound('playScrollTurn');
      await loadData();
      s.step = 2;
      if (!s.submission) save();
      render();
      scrollTo(0, 0);
      return;
    }
    if (a === 'enterFromMission') {
      sound('playScrollTurn');
      if (s.submission) {
        s.step = 5;
        render();
        scrollTo(0, 0);
        return;
      }
      if (C.canEnterChapter(s)) {
        let targetStep = s.initialSeal ? 2 : 1;
        if (targetStep === 1 && !s.started) {
          const st = await ensureServerMeditationStarted();
          if (!st.ok) return;
          if (st.alreadySealed) targetStep = 2;
        }
        if (targetStep >= 2) await loadData();
        s.step = targetStep;
      } else {
        s.step = 0;
        gateScrollFresh = true;
      }
      save();
      render();
      scrollTo(0, 0);
      return;
    }
    if (a === 'openSelfEval') {
      const subId = s.submission?.id || parent?.DaoanAssessmentUI?.getSelfEvalStatus?.(5)?.submissionId || '';
      try {
        window.parent.postMessage({ type: 'daoan:openSelfEvalModal', chapterId: 5, submissionId: subId, auto: false }, window.location.origin);
      } catch (_) {
        parent?.DaoanOpenSelfEvalModal?.(5, subId, { auto: false });
      }
      return;
    }
    if (a === 'gotoXiuyangEval') {
      const subId = s.submission?.id || parent?.DaoanAssessmentUI?.getSelfEvalStatus?.(5)?.submissionId || '';
      try {
        window.parent.postMessage({ type: 'daoan:gotoXiuyangEval', chapterId: 5, submissionId: subId }, window.location.origin);
      } catch (_) {
        parent?.DaoanOpenSelfEval?.(5, subId);
      }
      return;
    }
    if (a === 'nextChapter') {
      parent?.DaoanCh5?.nextChapter?.();
      return;
    }
    if (a === 'startDemo') return H.demo.start();
    if (a === 'demo') return H.demo.select(Number(b.dataset.step));
    if (a === 'reset') return H.demo.reset();
    if (a === 'exit') return H.demo.exit();
    if (a === 'demoPassGate') {
      const g = C.ensureGate(s);
      g.passed = true; g.bypassed = false; g.attempted = true; g.wrongIndices = []; g.demoBypass = true; g.passedAt = Date.now();
      C.ensureGate(s);
      save(); H.syncProgress(); H.syncGateLock(); H.ai?.notify?.(); parent.updateChrome?.();
      sound('playSeal');
      render();
      toast('演示：已一键通过卷五资质门槛，老猴子全站解锁。');
      return;
    }
    if (a === 'demoResetGate') {
      const g = C.ensureGate(s);
      g.passed = false; g.bypassed = false; g.attempted = false; g.attempts = 0; g.answers = {}; g.wrongIndices = []; g.demoBypass = false; g.legacyCompat = false; g.passedAt = null; g.bypassedAt = null;
      gateIdx = 0; gateReviewOpen = false; gateLastSubmittedAnswers = null; gateScrollFresh = true;
      C.ensureGate(s);
      if (s.step === 0 || !s.initialSeal) s.step = 0;
      save(); H.syncProgress(); H.syncGateLock(); H.ai?.notify?.(); parent.updateChrome?.();
      render();
      toast('演示：已重置卷五资质门槛状态。');
      return;
    }

    /* Gate quiz actions */
    if (a === 'gateJump') {
      gateIdx = Number(b.dataset.idx) || 0;
      sound('playNavClick');
      render();
      return;
    }
    if (a === 'gatePick') {
      if (s.submission || (C.isGatePassed(s) && !gateRetaking)) return;
      const idx = Number(b.dataset.idx);
      const key = b.dataset.key;
      const g = C.ensureGate(s);
      if (!Object.keys(g.answers || {}).length && g.lastSubmittedAnswers) {
        g.answers = { ...g.lastSubmittedAnswers };
      }
      g.answers[idx] = key;
      sound('playConfirm');
      save();
      render();
      return;
    }
    if (a === 'gateRetakeForScore') {
      if (!C.isGatePassed(s) || s.submission) return;
      const g = C.ensureGate(s);
      gateRetaking = true;
      gateReviewOpen = false;
      g.prevAnswersBackup = { ...g.answers };
      gateLastSubmittedAnswers = { ...(g.lastSubmittedAnswers || g.answers) };
      const qs = getGateQuestions();
      if (!Array.isArray(g.wrongIndices) || !g.wrongIndices.length) {
        g.wrongIndices = qs.flatMap((q, i) => (g.answers[i] !== q.answer ? [i] : []));
      }
      gateIdx = g.wrongIndices[0] ?? 0;
      gateScrollFresh = false;
      sound('playNavClick');
      render();
      return;
    }
    if (a === 'gateCancelRetake') {
      if (!gateRetaking) return;
      const g = C.ensureGate(s);
      gateRetaking = false;
      if (g.prevAnswersBackup) {
        g.answers = { ...g.prevAnswersBackup };
        delete g.prevAnswersBackup;
      }
      sound('playNavClick');
      render();
      return;
    }
    if (a === 'gatePrev') {
      gateIdx = Math.max(0, gateIdx - 1);
      sound('playNavClick');
      render();
      return;
    }
    if (a === 'gateNext') {
      const qs = getGateQuestions();
      gateIdx = Math.min(qs.length - 1, gateIdx + 1);
      sound('playNavClick');
      render();
      return;
    }
    if (a === 'gateSubmit') {
      submitGateQuiz();
      return;
    }
    if (a === 'gateRetryOrSubmit') {
      const g = C.ensureGate(s);
      const qs = getGateQuestions();
      const lastSub = g.lastSubmittedAnswers || gateLastSubmittedAnswers;
      const isDirty = !lastSub || qs.some((_, i) => (g.answers[i] || '') !== (lastSub[i] || ''));
      if ((g.attempted || g.attempts > 0) && g.wrongIndices.length > 0 && !isDirty) {
        const firstWrong = g.wrongIndices[0];
        gateIdx = firstWrong;
        sound('playConfirm');
        render();
        toast(`已定位至第 ${firstWrong + 1} 题（✗），改选新答案后点击下方「重新提交验分」更新成绩。`);
        return;
      }
      submitGateQuiz();
      return;
    }
    if (a === 'gateBypassEnter') {
      const g = C.ensureGate(s);
      if (!C.isGatePassed(s) && !(g.attempted || (g.attempts || 0) > 0)) {
        toast('请先完成并提交全部 5 道门槛题，系统记录实分后方可选择暂不解锁 AI 直接入关。');
        return;
      }
      if (!C.isGatePassed(s)) {
        g.attempted = true;
        g.bypassed = true;
        g.bypassedAt = Date.now();
      }
      let targetStep = g.returnStep || (s.initialSeal ? 2 : 1);
      const targetTable = g.returnTableId || null;
      g.returnStep = null;
      g.returnTableId = null;
      if (targetStep === 1 && !s.started) {
        const st = await ensureServerMeditationStarted();
        if (!st.ok) return;
        if (st.alreadySealed) targetStep = 2;
      }
      if (targetStep >= 2) await loadData();
      s.step = targetStep;
      C.ensureGate(s);
      sound('playScrollTurn');
      save(); H.syncProgress(); H.syncGateLock(); H.ai?.notify?.(); parent.updateChrome?.();
      render();
      scrollTo(0, 0);
      if (targetTable && D?.table(targetTable) && (targetStep === 2 || targetStep === 4)) openTable(targetTable);
      toast('已暂不解锁 AI 直接入关 · 随时可点 Excel 区铜锁头像或门槛节点补考解锁。');
      return;
    }
    if (a === 'gateReturnPrev' || a === 'gateEnterChapter') {
      if (s.submission) {
        s.step = 5;
        render();
        scrollTo(0, 0);
        return;
      }
      const g = C.ensureGate(s);
      let targetStep = a === 'gateReturnPrev'
        ? (g.returnStep || (s.initialSeal ? 2 : 1))
        : (s.initialSeal ? 2 : 1);
      const targetTable = a === 'gateReturnPrev' ? (g.returnTableId || null) : null;
      if (!C.isGatePassed(s)) {
        g.bypassed = true;
        g.bypassedAt = g.bypassedAt || Date.now();
      }
      g.returnStep = null;
      g.returnTableId = null;
      if (targetStep === 1 && !s.started) {
        const st = await ensureServerMeditationStarted();
        if (!st.ok) return;
        if (st.alreadySealed) targetStep = 2;
      }
      if (targetStep >= 2) await loadData();
      s.step = targetStep;
      C.ensureGate(s);
      sound('playScrollTurn');
      save(); H.syncProgress(); H.syncGateLock(); H.ai?.notify?.(); parent.updateChrome?.();
      render();
      scrollTo(0, 0);
      if (targetTable && D?.table(targetTable) && (targetStep === 2 || targetStep === 4)) openTable(targetTable);
      return;
    }
    if (a === 'toggleGateReview') {
      if (!C.isGatePassed(s)) return;
      gateReviewOpen = !gateReviewOpen;
      sound('playNavClick');
      render();
      return;
    }

    if (a === 'open') return openTable(b.dataset.id);
    if (a === 'close') { closeTable(); const y = main.scrollTop; render(); scrollTo(0, y); return; }
    if (a === 'tab') { s.viewTab = b.dataset.tab; save(); render(); return; }
    if (a === 'review') return openTable(b.dataset.id, true);
    if (a === 'following' || a === 'previous') {
      if (a === 'following' && returning) {
        closeTable();
        const y = main.scrollTop;
        render();
        scrollTo(0, y);
        return;
      }
      const id = a === 'following'
        ? (C.unchecked(s).find(x => Number(x) > Number(opened)) || C.unchecked(s)[0] || String(Number(opened) % 21 + 1).padStart(2, '0'))
        : String((Number(opened) + 19) % 21 + 1).padStart(2, '0');
      openTable(id);
      return;
    }
    if (a === 'mistNext') {
      sound('playScrollTurn');
      if (s.submission) {
        s.step = 5;
        await loadData();
        if (!window.JW5Full13) await script('table13-full');
        render();
        scrollTo(0, 0);
        return;
      }
      const qual = C.qualified(s, '13');
      const okCount = (D?.yoy || []).filter(y => qual && s.yoy[y.metric]?.ok && C.correctYoy(y.metric, s.yoy[y.metric].value)).length;
      const remain = Math.max(0, (D?.yoy?.length || 4) - okCount);
      s.step = 5;
      s.reached = Math.max(s.reached || 1, 5);
      save();
      render();
      scrollTo(0, 0);
      if (remain > 0) {
        toast(`尚有 ${remain} 项未通过验算，可继续定案或随时返回表 13 复算。`);
      }
      return;
    }
    if (a === 'next' && s.submission) {
      sound('playScrollTurn');
      s.step = Math.min(5, (Number(s.step) || 2) + 1);
      await loadData();
      if (s.step >= 4 && !window.JW5Full13) await script('table13-full');
      render();
      scrollTo(0, 0);
      return;
    }
    if (s.submission) return;

    if (a === 'seal') {
      if (b.dataset.sealing === '1') return;
      if (s.initialSeal || s.submission || !s.prediction.causes.length || !s.prediction.text.trim()) {
        return toast('先勾选案前直觉并写下判断依据。');
      }
      // Save draft prediction before contacting server so answers survive any failure.
      save();
      b.dataset.sealing = '1';
      b.disabled = true;
      let sealedFromServer = null;
      if (isStudentBackend()) {
        try {
          sealedFromServer = await parent.DaoanSubmissions.completeMeditationSafe(5, { notes: s.prediction });
        } catch (err) {
          delete b.dataset.sealing;
          b.disabled = false;
          if (err?.status === 409 && err?.code === 'MEDITATION_NOT_ACTIVE' && err?.alreadySealed === false) {
            // Preserve draft prediction; restart server meditation cleanly on explicit retry rather than backfilling!
            s.started = null;
            save();
            toast(err.message);
            parent.toast?.('服务端尚未登记打坐会话', err.message);
            render();
            return;
          }
          toast('云端封签未完成，已保留你的预判作答，请稍后重试。');
          parent.toast?.('云端封签未完成', (err?.message || '服务端暂时不可用') + '，已保留你的作答与恢复入口，请稍后重试。');
          return;
        }
      }
      if (sealedFromServer?.progress?.meditationSealedAt) {
        // P1-1: Adopt authoritative server sealed notes, timestamp & serverElapsedSeconds (especially on alreadySealed!)
        const srvProg = sealedFromServer.progress;
        const srvMed = srvProg.meditationData || {};
        const srvNotes = srvMed.sealedNotes || srvMed.notes;
        const sealedMs = Date.parse(srvProg.meditationSealedAt) || Date.now();
        const startedMs = Date.parse(srvProg.meditationStartedAt) || s.started || sealedMs;
        const srvElapsed = Number.isFinite(Number(srvMed.serverElapsedSeconds)) ? Number(srvMed.serverElapsedSeconds) : 0;
        const authPred = (sealedFromServer.alreadySealed && srvNotes && typeof srvNotes === 'object') ? srvNotes : s.prediction;
        s.started = startedMs;
        s.initialSeal = {
          at: sealedMs,
          serverVerified: true,
          serverElapsedSeconds: srvElapsed,
          answers: {
            angle: authPred.angle || '事故频数',
            causes: Array.isArray(authPred.causes) ? authPred.causes.slice() : [],
            text: String(authPred.text || '')
          }
        };
        s.step = 2;
      } else if (!C.seal(s)) {
        delete b.dataset.sealing;
        b.disabled = false;
        return toast('先勾选案前直觉并写下判断依据。');
      }
      if (!save()) {
        delete b.dataset.sealing;
        b.disabled = false;
        return;
      }
      delete b.dataset.sealing;
      if (parent.state?.view !== 'project' || parent.state?.activeChapterId !== 5) {
        return;
      }
      const ritual = document.createElement('div');
      ritual.id = 'sealRitual';
      ritual.innerHTML = V.card(s.initialSeal.answers, true, false);
      document.body.append(ritual);
      sound('playSeal');
      requestAnimationFrame(() => ritual.classList.add('attached'));
      await loadData();
      setTimeout(() => { ritual.remove(); render(); scrollTo(0, 0); }, 1350);
      return;
    }

    if (a === 'pick') {
      s.auditDrafts ??= {};
      s.auditDrafts[opened] ??= { ...(s.audits[opened]?.pick || {}) };
      s.auditDrafts[opened][b.dataset.group] = b.dataset.value;
      const fs = b.closest('fieldset');
      fs.classList.remove('needs-input', 'needs-recheck');
      fs.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
      const confirmBtn = document.querySelector('#chartDialog .single-confirm');
      if (confirmBtn && confirmBtn.hidden) confirmBtn.hidden = false;
      save();
      return;
    }

    if (a === 'stamp') {
      const id = opened;
      const pick = s.auditDrafts?.[id] || s.audits[id]?.pick || {};
      const hint = C.inspectHint(id, pick);
      const dialog = document.querySelector('#chartDialog');
      const fb = document.querySelector('#stampFeedback');
      const guideBox = document.querySelector('#stampGuidance');
      dialog.querySelectorAll('.needs-input,.needs-recheck').forEach(el => el.classList.remove('needs-input', 'needs-recheck'));
      dialog.querySelectorAll('.hint-glow-header,.hint-glow-sum').forEach(el => el.classList.remove('hint-glow-header', 'hint-glow-sum'));

      if (hint.incomplete) {
        if (guideBox) { guideBox.hidden = true; guideBox.innerHTML = ''; }
        if (fb) { fb.hidden = false; fb.textContent = hint.message; }
        for (const group of ['coverage', 'scope']) {
          dialog.querySelector(`[data-check="${group}"]`)?.classList.toggle('needs-input', !pick[group]);
        }
        dialog.querySelector('.needs-input')?.focus();
        return;
      }

      if (!hint.ok) {
        if (guideBox) {
          guideBox.innerHTML = `<div class="monkey-guidance-inner">
            <img src="../ch1-guanlan/assets/old-monkey-avatar.jpg" alt="老猴子">
            <div>
              <strong>老猴子提示</strong>
              <p>${esc(hint.message)}</p>
            </div>
          </div>`;
          guideBox.hidden = false;
        }
        if (fb) { fb.hidden = true; fb.textContent = ''; }
        if (hint.wrongCoverage) dialog.querySelector('[data-check="coverage"]')?.classList.add('needs-recheck');
        if (hint.wrongScope) dialog.querySelector('[data-check="scope"]')?.classList.add('needs-recheck');
        if (hint.highlightHeader) {
          dialog.querySelector('.paper-meta')?.classList.add('hint-glow-header');
          dialog.querySelector('.real-table thead tr')?.classList.add('hint-glow-header');
        }
        if (hint.highlightSum) {
          dialog.querySelector('.scope-facts')?.classList.add('hint-glow-sum');
          dialog.querySelector('.real-table tbody tr.sum')?.classList.add('hint-glow-sum');
        }
        const rt = dialog.querySelector('.real-table');
        if (rt) rt.scrollTop = 0;
        return;
      }

      C.stamp(s, id, pick, false);
      save();
      sound('playSeal');
      if (guideBox) { guideBox.hidden = true; guideBox.innerHTML = ''; }
      if (fb) { fb.hidden = true; fb.textContent = ''; }
      const confirmBtn = dialog.querySelector('.single-confirm');
      if (confirmBtn) confirmBtn.hidden = true;
      dialog.querySelector('.scroll-desk')?.classList.add('is-stamped');
      const where = dialog.querySelector('.scroll-identity');
      where.querySelector('.ink-impression')?.remove();
      where.insertAdjacentHTML('beforeend', V.stampMark('已入链'));
      const motion = document.createElement('i');
      motion.className = 'stamp-descent';
      where.append(motion);
      setTimeout(() => motion.remove(), 620);
      const area = dialog.querySelector('#chartArea');
      area.innerHTML = drawing(D.table(id), { justStamped: true, hasNext: C.unchecked(s).length > 0, showNext: !returning });
      refreshProgress();
      W.refreshIsolation();
      syncExcelCoach();
      const desk = dialog.querySelector('.scroll-desk');
      if (desk) desk.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return;
    }

    if (a === 'clue') { s.clue = b.dataset.clue; save(); render(); return; }
    if (a === 'findUnchecked') {
      const id = C.unchecked(s)[0];
      if (id) openTable(id);
      else toast('21幅均已完成验卷。');
      return;
    }
    if (a === 'repairStep') { s.repairReturn = 5; s.step = Number(b.dataset.step); save(); render(); scrollTo(0, 0); return; }
    if (a === 'returnFinal') { s.step = 5; delete s.repairReturn; save(); render(); scrollTo(0, 0); return; }

    if (a === 'next') {
      if (!C.canAdvance(s)) {
        return toast(s.step === 2
          ? '需完成 21 卷验印并上传至少 1 张本人 Excel 图。'
          : s.step === 3
            ? '至少连成一条有效链，并写下本案独立推论。'
            : '请先完成表 13 验算与趋势解读。');
      }
      s.step++;
      save();
      render();
      scrollTo(0, 0);
      return;
    }

    if (a === 'verify') {
      const m = b.dataset.metric;
      const input = document.querySelector(`[data-yoy="${m}"]`);
      const r = C.calc(s, m, input.value);
      save();
      if (C.yoyReady(s) && !window.JW5Full13) await script('table13-full');
      const pos = main.scrollTop;
      if (r.ok) {
        sound('playReveal');
        document.querySelector(`[data-mist="${m}"]`)?.classList.add('dissolving');
      }
      setTimeout(() => {
        render();
        if (C.yoyReady(s)) {
          document.querySelector('.x-chart')?.scrollIntoView({ block: 'start' });
          document.querySelector('.x-chart')?.focus({ preventScroll: true });
        } else scrollTo(0, pos);
      }, r.ok ? 500 : 0);
      if (r.ok && C.yoyReady(s)) document.querySelector('#notice').classList.remove('visible');
      else toast(r.hint || r.error);
      return;
    }

    if (a === 'tear') { finishTear(); return; }

    if (a === 'submit') {
      if (submittingCh5) return;
      const candidate = C.clone(s);
      if (!C.submit(candidate)) {
        render();
        document.querySelector('.repair-panel')?.focus();
        document.querySelector('.repair-panel')?.scrollIntoView({ block: 'start' });
        return toast(C.blockers(s).map(x => x.text).join('；'));
      }
      if (isStudentBackend() && parent.DaoanSubmissions?.submitLegacyChapter) {
        submittingCh5 = true;
        toast('正在向云端正式呈卷并封存 Excel 图证……');
        try {
          const fileIds = [];
          for (const [tid, ch] of Object.entries(candidate.submission.charts || {})) {
            if (ch?.serverId) {
              fileIds.push(ch.serverId);
            } else if (ch?.image && String(ch.image).startsWith('data:')) {
              const blob = dataUrlToBlob(ch.image);
              if (blob) {
                const fname = ch.filename || `ch5-table-${tid}.webp`;
                const meta = await parent.DaoanApi.uploadFile(new File([blob], fname, { type: blob.type || 'image/webp' }), 5, 'chart_' + tid);
                ch.serverId = meta.id;
                ch.downloadUrl = meta.downloadUrl;
                ch.sha256 = meta.sha256 || '';
                if (s.charts[tid]) {
                  s.charts[tid].serverId = meta.id;
                  s.charts[tid].downloadUrl = meta.downloadUrl;
                  s.charts[tid].sha256 = meta.sha256 || '';
                }
                fileIds.push(meta.id);
              }
            }
          }
          const res = await parent.DaoanSubmissions.submitLegacyChapter(5, {
            chapterTitle: '卷五 · 鉴往知来',
            processSnapshot: candidate,
            fileIds
          });
          if (res?.submission?.id) {
            candidate.submission.id = res.submission.id;
            candidate.submission.version = res.submission.version || 1;
            candidate.submission.files = res.submission.files || [];
          }
        } catch (err) {
          submittingCh5 = false;
          toast('云端呈卷失败（尚未封存，进度与图证已保留，请重试）：' + (err?.message || '网络异常'));
          return;
        } finally {
          submittingCh5 = false;
        }
      }
      s.submission = candidate.submission;
      s.step = 5;
      save();
      sound('playSeal');
      render();
      X.hydrateImages?.();
      scrollTo(0, 0);
      toast('卷五案卷已正式呈卷，请顺手完成本卷 15% 自评。');
      try {
        window.parent.postMessage({ type: 'daoan:openSelfEvalModal', chapterId: 5, submissionId: s.submission?.id || '', auto: true }, window.location.origin);
      } catch (_) {
        parent?.DaoanOpenSelfEvalModal?.(5, s.submission?.id || '', { auto: true });
      }
      return;
    }
  });

  let sealDrag = null;
  document.addEventListener('pointerdown', e => {
    const h = e.target.closest('.tear-handle');
    if (!h || s.torn) return;
    sealDrag = { x: e.clientX, pointer: e.pointerId, handle: h };
    document.querySelector('#sealCard')?.classList.add('is-tearing');
    h.setPointerCapture(e.pointerId);
  });
  document.addEventListener('pointermove', e => {
    if (!sealDrag) return;
    const dx = e.clientX - sealDrag.x;
    const card = document.querySelector('#sealCard');
    card?.style.setProperty('--tear-x', dx + 'px');
    card?.style.setProperty('--tear-reveal', Math.min(1, Math.abs(dx) / 100));
  });
  document.addEventListener('pointerup', e => {
    if (!sealDrag) return;
    const dx = e.clientX - sealDrag.x;
    sealDrag = null;
    if (Math.abs(dx) > 55) finishTear();
    else {
      document.querySelector('#sealCard')?.style.setProperty('--tear-x', '0px');
      document.querySelector('#sealCard')?.classList.remove('is-tearing');
    }
  });
  document.addEventListener('pointercancel', () => {
    sealDrag = null;
    document.querySelector('#sealCard')?.style.setProperty('--tear-x', '0px');
  });

  document.querySelector('#chartDialog').addEventListener('cancel', e => {
    e.preventDefault();
    if (X.isCoachOpen()) {
      X.closeCoach();
      return;
    }
    closeTable();
    const y = main.scrollTop;
    render();
    scrollTo(0, y);
  });
  document.querySelector('#chartDialog').addEventListener('click', e => {
    if (e.target === e.currentTarget) {
      closeTable();
      const y = main.scrollTop;
      render();
      scrollTo(0, y);
    }
  });

  let pauseStart = 0;
  window.JianwangStage = {
    pause(value) {
      if (value && !paused) pauseStart = Date.now();
      if (!value && paused) {
        s.pausedTime = (s.pausedTime || 0) + Date.now() - pauseStart;
        if (!s.submission) save();
      }
      paused = !!value;
    },
    async go(n) {
      if(parent.DaoanReview?.active){H.goStep(String(n));return;}
      if (s.submission) {
        if (!Number.isInteger(n) || n < -1 || n > 5) return;
        if (n >= 2) await loadData();
        if (n >= 4 && !window.JW5Full13) await script('table13-full');
        if (n === -1) missionScrollFresh = true;
        s.step = n;
        render();
        scrollTo(0, 0);
        return;
      }
      if (s.step === 1 && !s.initialSeal && s.started && n !== 1) {
        toast('打坐（禁字诀）静思中，请先完成案前预判并朱砂封存。');
        return;
      }
      if (n === -1) {
        s.step = -1;
        missionScrollFresh = true;
        if (!s.submission) save();
        render();
        return;
      }
      if (n === 0) {
        openGateForRetest();
        return;
      }
      if (n === 1 && !s.initialSeal && C.canEnterChapter(s)) {
        const st = await ensureServerMeditationStarted();
        if (!st.ok) return;
        if (st.alreadySealed) {
          await loadData();
          s.step = 2;
        } else {
          s.step = 1;
        }
        save();
        render();
        return;
      }
      if (n >= 2 && s.initialSeal && n <= (s.reached || s.step)) {
        await loadData();
        s.step = n;
        save();
        render();
      }
    },
    openGateForRetest,
    applyAi(messages) {
      if (!s.initialSeal || s.submission || !C.isGatePassed(s)) return false;
      s.aiChat = messages;
      return save();
    },
    syncAi() { syncExcelCoach(); },
    conflict() {
      failed = true;
      toast('另一页已更新此卷，本页只读；请刷新读取新档。');
      main.inert = true;
    }
  };

  addEventListener('resize', () => {
    W.resized();
    if (s.step === 1) sitFx.resize();
  });
  window.addEventListener('message', e => {
    if (e.origin === window.location.origin && e.data?.type === 'daoan:selfEvalUpdated' && Number(e.data.chapterId) === 5) {
      if (s.submission) render();
    }
  });
  setInterval(tick, 1000);
  render();
})();
