/* Chapter 3 · 智行合一 adapter (v6: 4-act ADAS mindmap upload + 5-question gate-quiz-bank + global Old Monkey DeepSeek). */
(function (global) {
  'use strict';
  const localStore=global.DaoanReview?.active?global.DaoanReview.storage:localStorage;

  const aliases = {
    brief: 'intro',
    intro: 'intro',
    '0': 'intro',
    qual: 'gate',
    gate: 'gate',
    '1': 'gate',
    upload: 'upload',
    mindmap: 'upload',
    submit: 'upload',
    worksheet: 'upload',
    '2': 'upload',
    end: 'end',
    scroll: 'end',
    review: 'end',
    '3': 'end'
  };

  let frame, latest, accountKey, lastStored, memory, stale = false, previousDone, previousGatePassed, reloadTimer, pendingStep;

  const auth = () => global.__DAOAN_AUTH__;
  const isPreview = () => auth()?.mode === 'teacher_preview';

  function key() {
    if (accountKey) return accountKey;
    const identity = isPreview() ? 'preview:' + auth().teacherSession.account : auth()?.studentSession?.account;
    if (!identity) throw new Error('Course session required');
    return (accountKey = 'daoan.zhixing.platform.v1:' + encodeURIComponent(identity));
  }

  function owner() {
    const student = auth()?.studentSession;
    return {
      name: isPreview() ? '备课预览' : (student?.name || '天命人'),
      account: isPreview() ? auth()?.teacherSession?.account : (student?.account || ''),
      className: student?.className || global.D?.course?.className || ''
    };
  }

  function read(forStage = false) {
    try {
      const raw = localStore.getItem(key());
      if (forStage) {
        lastStored = raw;
        stale = false;
      }
      return memory || JSON.parse(raw) || {};
    } catch (_) {
      return memory || {};
    }
  }

  function persist(saved, closing = false) {
    // P1-3: Archived Ch3 read-only review NEVER writes back localStorage or cloud PUT /progress/3!
    const current = read();
    if (current?.submission && saved?.submission) return true;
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
      syncProgress(saved);
      if (!saved?.submission) global.DaoanSubmissions?.syncLegacyChapter?.(3, saved);
      return true;
    } catch (_) {
      memory = JSON.parse(raw);
      syncProgress(saved);
      return false;
    }
  }

  function isGatePassed(saved = read()) {
    if (!saved || typeof saved !== 'object') return false;
    if (saved.schemaVersion !== 6) return false;
    return saved.gatePassed === true || saved.gate?.passed === true;
  }

  function isGateBypassed(saved = read()) {
    if (!saved || typeof saved !== 'object') return false;
    if (saved.schemaVersion !== 6) return false;
    if (isGatePassed(saved)) return false;
    return !!(saved.gateBypassed === true || saved.gate?.bypassed === true);
  }

  function isGateLocked(saved = read()) {
    return !isGatePassed(saved);
  }

  function syncMonkeyContext(sceneLabel) {
    global.DaoanMonkeyAgent?.setContext?.({
      chapterId: 3,
      chapterVol: '卷三',
      chapterTitle: '智行合一',
      countryId: '',
      countryName: '',
      countryEn: '',
      sceneLabel: sceneLabel || latest?.sceneLabel || '序 · 任务书',
      activeFile: '项目3：汽车安全保障技术发展趋势——最新汽车主动安全技术概述（电动汽车 ADAS 智驾思维导图与参考资料）'
    });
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
    if (global.state?.view === 'project' && global.state?.activeChapterId === 3) {
      if (frame?.contentWindow?.ZhixingStage?.openGateForRetest) {
        return frame.contentWindow.ZhixingStage.openGateForRetest();
      }
      goStep('gate');
      return true;
    }
    global.openProject?.(3, 'gate');
    return true;
  }

  function syncGateLock(saved = read()) {
    if (!global.DaoanChapterPack) return;
    if (global.state?.view !== 'project' || global.state?.activeChapterId !== 3) return;
    const locked = isGateLocked(saved);
    const bypassed = isGateBypassed(saved);
    global.DaoanChapterPack.setGateLock(locked, {
      message: bypassed
        ? '尚未通过卷三 5 题 ADAS 资质门槛（答对 ≥ 3 题即启老猴子，每题 2 分，满分 10 分），老猴子仍处于铜锁状态；不靠 AI 也可继续上传文件并呈卷，随时可补考解锁并刷新分数（已上传文件与自评 100% 保留）。'
        : '资质未启 · 请先完成卷三 5 题 ADAS 资质门槛（答对 ≥ 3 题即启老猴子，每题 2 分，满分 10 分）；提交 5 题未达 3 题亦可选择暂不解锁 AI 直接入关。',
      tag: bypassed ? 'AI 铜锁中 · 可随时补考' : '资质未启 · 需过 5 题门槛',
      actionLabel: '去补考资质门槛（解锁老猴子）',
      onAction: () => openGateRetest()
    });
  }

  function syncProgress(saved = read()) {
    if (!global.D || !global.state) return;
    const ch = global.D.chapters.find(c => c.id === 3);
    const isV6 = saved?.schemaVersion === 6;
    const done = isV6 && !!saved.submission;
    const gatePassed = isGatePassed(saved);
    const gateBypassed = isGateBypassed(saved);
    const hasProgress = isV6 && !!(
      done ||
      saved.gate?.attempted ||
      gatePassed ||
      gateBypassed ||
      (Array.isArray(saved.files) && saved.files.length > 0) ||
      (saved.scene && saved.scene !== 'intro')
    );

    ch.completed = done;
    ch.started = hasProgress;
    ch.status = done ? 'completed' : (hasProgress ? 'in_progress' : 'unlocked');
    ch.access = '已解锁';
    ch.statusLabel = done ? '已呈卷 · 成绩待评' : (hasProgress ? '智驾修习中' : '智驾可玩');
    ch.gameStatus = '四幕直通 · ADAS 思维导图呈卷';
    ch.rootLit = done;
    ch.shrineBlossom = done;
    ch.quizRecorded = isV6 && !!(saved.gate?.attempted || gatePassed);
    ch.qualPassed = gatePassed;
    ch.gateBypassed = gateBypassed;
    ch.noQualRequired = false;
    ch.noAiPassed = false;
    ch.doneMeditations = 0;
    ch.requiredMeditations = 0;
    ch.submittedAt = done ? (saved.submission?.at || null) : null;
    ch.score = {
      self: null,
      selfLocked: done,
      selfSubmitted: done,
      dualTeacherLead: null,
      dualTeacherIndustry: null,
      dualTeacher: null,
      ai: null,
      total: null,
      state: done ? '成绩待评' : '待评价',
      pass: false,
      rubricPending: true
    };
    previousDone = done;

    // Chapter 3 never locks via meditation/noAi. Clean up any legacy marker safely.
    if (global.state.noAiMode === 'ch3_meditate') {
      global.state.noAiActive = false;
      global.state.noAiMode = 'jinzifa';
      global.DaoanChapterPack?.setNoAiLock(false);
    }

    const prevGate = previousGatePassed;
    previousGatePassed = gatePassed;
    global.state.ch3GateLocked = !gatePassed;
    syncGateLock(saved);

    if (prevGate !== gatePassed) {
      global.updateChrome?.();
      global.DaoanMonkeyAgent?.notifyLockChange?.();
      if (global.isPlatformModuleVisible?.('faqi')) global.renderFaqi?.();
    }
    global.DaoanChapterAccess?.sync?.();
  }

  function receive(info) {
    if (stale) return;
    latest = {
      title: '卷三 · 智行合一',
      sceneLabel: info.label,
      steps: info.steps,
      currentStep: info.currentStep
    };
    syncProgress(info);
    if (global.state.view !== 'project' || global.state.activeChapterId !== 3) return;
    global.state.projTab = info.currentStep || 'intro';
    syncMonkeyContext(info.label);
    global.DaoanChapterPack.update(latest);
  }

  function renderProject() {
    document.body.classList.add('has-zhixing-stage');
    const url = new URL(location.href);
    url.searchParams.set('chapter', '3');
    history.replaceState(null, '', url);
    const body = document.getElementById('projBody');
    if (!frame) {
      frame = document.createElement('iframe');
      frame.id = 'zhixingStage';
      frame.title = '卷三 · 智行合一 · 电动汽车 ADAS 思维导图呈卷';
      frame.src = 'ch3-zhixing/index.html?v=20261231-hotfix4';
      frame.addEventListener('load', () => {
        const p = global.DaoanChapterPack.getState();
        pause(!p.active || p.curtainOpen || !!p.activeTool);
        if (pendingStep) {
          const step = pendingStep;
          pendingStep = null;
          frame.contentWindow?.ZhixingStage?.go(aliases[step] || step);
        }
      });
    }
    if (frame.parentElement !== body) body.replaceChildren(frame);
    syncProgress();
    syncMonkeyContext(latest?.sceneLabel || '序 · 任务书');
    global.DaoanChapterPack.setActive(true);
    syncGateLock();
    pause(false);
    if (latest) {
      global.DaoanChapterPack.update(latest);
    } else {
      global.DaoanChapterPack.update({
        title: '卷三 · 智行合一',
        steps: [
          { id: 'intro', label: '序 · 任务书' },
          { id: 'gate', label: '一 · 资质门槛' },
          { id: 'upload', label: '二 · 思维导图呈卷' },
          { id: 'end', label: '终 · 回顾长卷', disabled: true }
        ],
        currentStep: 'intro',
        sceneLabel: '序 · 任务书'
      });
    }
  }

  function goStep(id) {
    const target = aliases[String(id)] || 'intro';
    if (frame?.contentWindow?.ZhixingStage) {
      frame.contentWindow.ZhixingStage.go(target);
    } else {
      pendingStep = target;
    }
  }

  function pause(value) {
    if (!frame?.isConnected) return;
    frame.inert = !!value;
    frame.contentWindow?.ZhixingStage?.pause?.(!!value);
  }

  function nextChapter() {
    const saved = read();
    if (saved?.schemaVersion === 6 && saved.submission) {
      syncProgress(saved);
      global.openProject(4, 'brief');
    }
  }

  function refresh() {
    stale = true;
    memory = null;
    const saved = read();
    const changed = previousDone !== (saved?.schemaVersion === 6 && !!saved.submission) ||
      previousGatePassed !== isGatePassed(saved);
    syncProgress(saved);
    if (changed) {
      global.updateChrome?.();
      if (global.state.view === 'home') global.renderHome();
      if (global.isPlatformModuleVisible?.('faqi')) global.renderFaqi();
      if (global.isPlatformModuleVisible?.('xiuyang')) global.renderXiuyang();
    }
    clearTimeout(reloadTimer);
    if (frame?.isConnected) {
      reloadTimer = setTimeout(() => {
        if (frame.isConnected && frame.contentWindow?.ZhixingStage && lastStored !== localStore.getItem(key())) {
          frame.contentWindow.location.reload();
        }
      }, changed ? 0 : 250);
    }
  }

  global.DaoanCh3 = {
    storageKey: key,
    owner,
    isPreview,
    loadForStage: () => read(true),
    getState: () => read(),
    persist,
    receive,
    syncProgress,
    syncGateLock,
    syncMonkeyContext,
    isGatePassed,
    isGateBypassed,
    isGateLocked,
    openGateRetest,
    renderProject,
    pause,
    nextChapter,
    getHeader: () => latest,
    goStep,
    openTools: () => frame?.contentWindow?.ZhixingStage?.openTools?.(),
    openFaqi: () => global.DaoanChapterPack?.openTool?.('faqi'),
    safeTools: () => false,
    home: () => global.openView('home')
  };

  global.addEventListener('storage', event => {
    if (auth() && event.key === key() && event.newValue !== lastStored) refresh();
  });
})(window);
