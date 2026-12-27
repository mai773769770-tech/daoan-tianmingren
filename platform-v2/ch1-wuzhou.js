/* 精修版七幕舞台 adapter. Loaded on demand, kept mounted across pack tools. */
(function (global) {
  'use strict';
  const localStore=global.DaoanReview?.active?global.DaoanReview.storage:localStorage;
  const aliases = { brief: 'intro', qual: 'gate', gate: 'gate', draw: 'draw', translate: 'proof', normalize: 'scale', meditate: 'sit', puzzle: 'atlas', submit: 'report', scroll: 'end' };
  let frame, latest, accountKey, lastStored, memory, previousDone, previousGatePassed, reloadTimer, stale, pendingStep;
  let otherMeditation = false;
  function isGatePassed(saved = read()) {
    if (!saved || typeof saved !== 'object') return false;
    if (saved.gatePassed === true || saved.gate?.passed === true) return true;
    if (saved.gateBypassed === true || saved.gate?.bypassed === true) return false;
    if (saved.gatePassed === false || (saved.gate && typeof saved.gate === 'object')) return false;
    // 旧存档平滑兼容：无 gate 元数据且已领签/推进到摇签之后的任意环节，自动视同已过门槛，绝不踢回老用户
    if (saved.done || saved.sealed || saved.id) return true;
    if (Array.isArray(saved.weighings) && saved.weighings.length > 0) return true;
    if (typeof saved.weighings === 'number' && saved.weighings > 0) return true;
    if (saved.scene && !['home', 'gate'].includes(saved.scene)) return true;
    return false;
  }
  function isGateBypassed(saved = read()) {
    if (!saved || typeof saved !== 'object') return false;
    if (isGatePassed(saved)) return false;
    return !!(saved.gateBypassed === true || saved.gate?.bypassed === true);
  }
  function isGateLocked(saved = read()) {
    return !isGatePassed(saved);
  }
  function openGateRetest() {
    if (global.state?.noAiActive) {
      global.DaoanSFX?.playSeal?.();
      global.toast?.('打坐（禁字诀）无 AI 环节 · 封禁中', '请先完成当前无 AI 静思与火漆封签。');
      return false;
    }
    if (global.DaoanChapterPack) {
      global.DaoanChapterPack.closeTool({ focus: false, audible: false });
      global.DaoanChapterPack.setCurtain(false, false, false);
    }
    if (global.state?.view === 'project' && global.state?.activeChapterId === 1) {
      if (frame?.contentWindow?.GuanlanStage?.openGateForRetest) {
        return frame.contentWindow.GuanlanStage.openGateForRetest();
      }
      goStep('gate');
      return true;
    }
    global.openProject?.(1, 'gate');
    return true;
  }
  function syncGateLock(saved = read()) {
    if (!global.DaoanChapterPack) return;
    if (global.state?.view !== 'project' || global.state?.activeChapterId !== 1) return;
    const locked = isGateLocked(saved);
    const bypassed = isGateBypassed(saved);
    global.DaoanChapterPack.setGateLock(locked, {
      message: bypassed
        ? '尚未通过卷一 5 题资质门槛（答对 ≥ 3 题即启老猴子，每题 2 分，满分 10 分），老猴子仍处于铜锁状态；不靠 AI 也可继续做题，随时可补考解锁并刷新分数（当前领国与笔记完整保留）。'
        : '资质未启 · 请先完成卷一 5 题资质门槛（答对 ≥ 3 题即启老猴子，每题 2 分，满分 10 分）；提交 5 题未达 3 题亦可选择暂不解锁 AI 直接入关。',
      tag: bypassed ? 'AI 铜锁中 · 可随时补考' : '资质未启 · 需过 5 题门槛',
      actionLabel: '去补考资质门槛（解锁老猴子）',
      onAction: () => openGateRetest()
    });
  }
  function key() {
    if (accountKey) return accountKey;
    const auth = global.__DAOAN_AUTH__;
    const identity = auth?.mode === 'teacher_preview'
      ? 'preview:' + auth.teacherSession.account : auth?.studentSession?.account;
    if (!identity) throw new Error('A valid course session is required.');
    return accountKey = 'daoan.guanlan.platform.v3:' + encodeURIComponent(identity);
  }
  function owner() {
    const student = global.__DAOAN_AUTH__.studentSession;
    return {
      name: student?.name || '备课预览',
      className: student?.className || global.D.course.className,
      courseId: global.D.course.id
    };
  }
  function read(forStage = false) {
    try {
      const raw = localStore.getItem(key());
      if (forStage) { lastStored = raw; stale = false; }
      return memory || JSON.parse(raw) || {};
    } catch (_) { return memory || {}; }
  }
  // The host is the sole writer. A stale tab must never undo a seal or a submission.
  function persist(saved, closing = false) {
    const raw = JSON.stringify(saved);
    try {
      if (lastStored !== localStore.getItem(key())) {
        stale = true;
        if (!closing) refresh();
        return false;
      }
      localStore.setItem(key(), raw);
      lastStored = raw;
      memory = null;
      global.DaoanSubmissions?.syncLegacyChapter?.(1, saved);
      return true;
    } catch (_) {
      memory = JSON.parse(raw);
      return false;
    }
  }
  function syncProgress(saved = read()) {
    if (!global.D) return;
    const ch = global.D.chapters.find(c => c.id === 1);
    const next = global.D.chapters.find(c => c.id === 2);
    const done = !!saved.done;
    ch.status = done ? 'completed' : 'in_progress';
    ch.statusLabel = done ? '已结案 · 成绩待评' : '散云可玩';
    ch.gameStatus = '七幕沉浸舞台 · 43国近十年实证';
    ch.doneMeditations = saved.sealed ? 1 : 0;
    ch.noAiPassed = !!saved.sealed; ch.fastDemo = !!saved.skip; ch.rootLit = done;
    ch.noQualRequired = false;
    const gatePassed = isGatePassed(saved);
    ch.qualPassed = gatePassed;
    ch.score = { self: null, selfLocked: done, selfSubmitted: done,
      dualTeacherLead: null, dualTeacherIndustry: null, dualTeacher: null,
      ai: null, total: null, state: '成绩待评', pass: false, rubricPending: true };
    ch.submittedAt = saved.done || null;
    if (done !== previousDone) {
      previousDone = done;
      next.status = done ? 'unlocked' : 'locked';
      next.access = done ? '已解锁' : '未解锁';
      next.statusLabel = done ? '已解锁 · 未开始' : '待卷一呈卷';
      next.lockReason = '卷一正式呈卷后启程。'; next.shrineBlossom = false;
      next.noAiPassed = false; next.doneMeditations = 0;
      next.score = { self: null, selfLocked: false, dualTeacherLead: null, dualTeacherIndustry: null,
        dualTeacher: null, ai: null, total: null, state: '待评价', pass: false, rubricPending: true };
      global.DaoanCh2?.syncProgress();
    }
    const state = global.state;
    if (state.noAiMode !== 'ch1_meditate') otherMeditation = state.noAiActive;
    const prevNoAi = !!state.noAiActive;
    const prevGate = previousGatePassed;
    previousGatePassed = gatePassed;
    const locked = !!(saved.started && !saved.sealed);
    state.noAiActive = locked || otherMeditation;
    state.noAiMode = locked ? 'ch1_meditate' : otherMeditation ? state.noAiMode : 'jinzifa';
    state.ch1GateLocked = !gatePassed;
    global.DaoanChapterPack?.setNoAiLock(state.noAiActive);
    syncGateLock(saved);
    if (prevNoAi !== !!state.noAiActive || prevGate !== gatePassed) {
      global.updateChrome?.();
      global.DaoanMonkeyAgent?.notifyLockChange?.();
      if (global.isPlatformModuleVisible?.('faqi')) global.renderFaqi?.();
    }
    global.DaoanChapterAccess?.sync?.();
  }
  function receive(info) {
    if (stale) return;
    latest = { title: '卷一 · 五洲观澜', sceneLabel: info.label, steps: info.steps, currentStep: info.currentStep };
    syncProgress(info);
    if (global.state.view !== 'project' || global.state.activeChapterId !== 1) return;
    global.state.projTab = Object.keys(aliases).find(k => aliases[k] === info.currentStep) || 'brief';
    global.DaoanChapterPack.update(latest);
  }
  function renderProject() {
    document.body.classList.add('has-guanlan-stage');
    const body = document.getElementById('projBody');
    if (!frame) {
      frame = document.createElement('iframe');
      frame.id = 'guanlanStage'; frame.title = '卷一 · 五洲观澜 · 散云图鉴精修版';
      frame.src = 'ch1-guanlan/index.html?v=20261222-gate-a1';
      frame.addEventListener('load', () => {
        const pack = global.DaoanChapterPack.getState();
        pause(!pack.active || pack.curtainOpen || !!pack.activeTool);
        if (pendingStep) {
          const step = pendingStep;
          pendingStep = null;
          frame.contentWindow?.GuanlanStage?.go(aliases[step] || step);
        }
      });
    }
    if (frame.parentElement !== body) body.replaceChildren(frame);
    syncProgress(); global.DaoanChapterPack.setActive(true); syncGateLock(); pause(false);
    if (latest) global.DaoanChapterPack.update(latest);
  }
  function goStep(id) {
    const target = aliases[id] || id;
    if (frame?.contentWindow?.GuanlanStage) {
      frame.contentWindow.GuanlanStage.go(target);
    } else {
      pendingStep = target;
    }
  }
  function pause(value) {
    if (!frame?.isConnected) return;
    frame.inert = value;
    frame.contentWindow?.GuanlanStage?.pause(value);
  }
  function nextChapter() {
    if (!read().done) return;
    syncProgress(); global.openProject(2, 'brief');
  }
  global.DaoanCh1 = { renderProject, goStep, receive, nextChapter, pause, persist, owner,
    storageKey: key, syncProgress, syncGateLock, isGateLocked, isGatePassed, isGateBypassed, openGateRetest, getState: () => read(), loadForStage: () => read(true), getHeader: () => latest,
    openTools: () => frame?.contentWindow?.GuanlanStage?.tools(),
    openReports: country => {
      global.DaoanCh1Reports.selectCountry(country);
      global.state.selectedMatId = 'CH1-REPORTS';
      global.DaoanChapterPack.openTool('cailiao');
    },
    openFaqi: () => {
      global.DaoanChapterPack.openTool('faqi');
    },
    syncSound: () => frame?.contentWindow?.GuanlanStage?.sound() };
  function refresh() {
    stale = true;
    memory = null;
    const saved = read();
    const changed = previousDone !== !!saved.done ||
      previousGatePassed !== isGatePassed(saved) ||
      (global.state.noAiMode === 'ch1_meditate') !== !!(saved.started && !saved.sealed);
    syncProgress(saved);
    if (changed) {
      global.updateChrome?.();
      if (global.state.view === 'home') global.renderHome();
      if (global.isPlatformModuleVisible?.('faqi')) global.renderFaqi();
      if (global.isPlatformModuleVisible?.('xiuyang')) global.renderXiuyang();
    }
    // Keep the lock immediate, but coalesce draft keystrokes from other tabs.
    clearTimeout(reloadTimer);
    if (frame?.isConnected) reloadTimer = setTimeout(() => {
      if (frame.isConnected && frame.contentWindow.GuanlanStage && lastStored !== localStore.getItem(key())) {
        frame.contentWindow.location.reload();
      }
    }, changed ? 0 : 250);
  }
  global.addEventListener('storage', event => {
    if (global.__DAOAN_AUTH__ && event.key === key() && event.newValue !== lastStored) refresh();
  });
})(window);
