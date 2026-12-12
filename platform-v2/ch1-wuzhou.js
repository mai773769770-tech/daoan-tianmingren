/* 精修版七幕舞台 adapter. Loaded on demand, kept mounted across pack tools. */
(function (global) {
  'use strict';
  const aliases = { brief: 'intro', translate: 'proof', normalize: 'scale', meditate: 'sit', puzzle: 'atlas', submit: 'report', scroll: 'end' };
  let frame, latest, accountKey, lastStored, memory, previousDone, reloadTimer, stale;
  let otherMeditation = false;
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
      const raw = localStorage.getItem(key());
      if (forStage) { lastStored = raw; stale = false; }
      return memory || JSON.parse(raw) || {};
    } catch (_) { return memory || {}; }
  }
  // The host is the sole writer. A stale tab must never undo a seal or a submission.
  function persist(saved, closing = false) {
    const raw = JSON.stringify(saved);
    try {
      if (lastStored !== localStorage.getItem(key())) {
        stale = true;
        if (!closing) refresh();
        return false;
      }
      localStorage.setItem(key(), raw);
      lastStored = raw;
      memory = null;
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
    ch.gameStatus = '精修版七幕沉浸舞台（演示数据）';
    ch.doneMeditations = saved.sealed ? 1 : 0;
    ch.noAiPassed = !!saved.sealed; ch.fastDemo = !!saved.skip; ch.rootLit = done;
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
    }
    const state = global.state;
    if (state.noAiMode !== 'ch1_meditate') otherMeditation = state.noAiActive;
    const locked = !!(saved.started && !saved.sealed);
    state.noAiActive = locked || otherMeditation;
    state.noAiMode = locked ? 'ch1_meditate' : 'jinzifa';
    global.DaoanChapterPack?.setNoAiLock(state.noAiActive);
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
      frame.src = 'ch1-guanlan/index.html';
      frame.addEventListener('load', () => {
        const pack = global.DaoanChapterPack.getState();
        pause(!pack.active || pack.curtainOpen || !!pack.activeTool);
      });
    }
    if (frame.parentElement !== body) body.replaceChildren(frame);
    syncProgress(); global.DaoanChapterPack.setActive(true); pause(false);
    if (latest) global.DaoanChapterPack.update(latest);
  }
  function goStep(id) { frame?.contentWindow?.GuanlanStage?.go(aliases[id] || id); }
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
    storageKey: key, syncProgress, getState: () => read(), loadForStage: () => read(true), getHeader: () => latest,
    openTools: () => frame?.contentWindow?.GuanlanStage?.tools(),
    syncSound: () => frame?.contentWindow?.GuanlanStage?.sound() };
  function refresh() {
    stale = true;
    memory = null;
    const saved = read();
    const changed = previousDone !== !!saved.done ||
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
      if (frame.isConnected && frame.contentWindow.GuanlanStage && lastStored !== localStorage.getItem(key())) {
        frame.contentWindow.location.reload();
      }
    }, changed ? 0 : 250);
  }
  global.addEventListener('storage', event => {
    if (global.__DAOAN_AUTH__ && event.key === key() && event.newValue !== lastStored) refresh();
  });
})(window);
