/* Host-owned, account-isolated chapter five adapter (v14: unified gate scroll + ch1-aligned meditation). */
(function (g) {
  const localStore=g.DaoanReview?.active?g.DaoanReview.storage:localStorage;
  const BUILD = 'v=22&build=20261229-ux4';
  let frame, latest, lastStored, conflict = false, demoId = '', demoStep = 1, demoEntryChecked = false, demoReturnLegacy = false, demoReturnArchive = false, pendingStep = null, prevGatePassed = null, prevNoAi = null;
  const subscribers = new Set();
  const safeUuid = () => g.DaoanApi?.uuid ? g.DaoanApi.uuid() : (Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
  const auth = () => g.__DAOAN_AUTH__;
  const preview = () => auth()?.mode === 'teacher_preview';
  const isDemo = () => g.DaoanReview?.active || preview() && !!demoId;
  const legacy = () => new URLSearchParams(location.search).get('legacy') === '1';
  const firstArchive = () => new URLSearchParams(location.search).get('archive') === '3';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const aliases = { gate: 0, qual: 0, '0': 0, meditate: 1, sit: 1, brief: 1, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5 };

  function key() {
    if(g.DaoanReview?.active)return 'daoan.review.ch5:'+demoStep;
    if (isDemo()) return 'daoan.jianwang.teacher-demo.v3:' + encodeURIComponent(auth().teacherSession.account) + ':' + demoId;
    const trial = new URLSearchParams(location.search).get('trial')?.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
    const identity = preview() ? 'preview:' + auth()?.teacherSession?.account + (trial ? ':trial:' + trial : '') : auth()?.studentSession?.account;
    if (!identity) throw Error('Course session required');
    return (legacy() ? 'daoan.jianwang.platform.v2:' : firstArchive() ? 'daoan.jianwang.platform.v3:' : 'daoan.jianwang.platform.v5:') + encodeURIComponent(identity);
  }
  function read(stage = false) {
    try { const raw = localStore.getItem(key()); if (stage) { lastStored = raw; conflict = false; } return JSON.parse(raw) || {}; } catch (_) { return {}; }
  }
  function isGatePassed(s = read()) {
    if (!s || typeof s !== 'object') return false;
    if (s.gatePassed === true || s.gate?.passed === true) return true;
    if (s.gateBypassed === true || s.gate?.bypassed === true) return false;
    if (s.gatePassed === false || (s.gate && typeof s.gate === 'object')) return false;
    // Legacy v13 and older archive compatibility: never kick back or lock existing progress
    if (s.submission || s.initialSeal || Number(s.step) >= 2 || (s.audits && Object.keys(s.audits).length > 0)) return true;
    return false;
  }
  function isGateBypassed(s = read()) {
    if (!s || typeof s !== 'object' || isGatePassed(s)) return false;
    return !!(s.gateBypassed === true || s.gate?.bypassed === true);
  }
  function isGateLocked(s = read()) {
    return !isGatePassed(s);
  }
  function persist(saved) {
    // Legacy keys are an archive, including unfinished drafts. New work uses v5.
    if ((legacy() || firstArchive()) && !isDemo()) return false;
    try {
      if (conflict || localStore.getItem(key()) !== lastStored) { conflict = true; return false; }
      const old = read();
      if (old.submission && JSON.stringify(saved) !== JSON.stringify(old)) return false;
      // A persisted seal/submission cannot be replaced by an older or edited draft.
      if (old.submission && JSON.stringify(saved.submission) !== JSON.stringify(old.submission)) return false;
      if (old.initialSeal && JSON.stringify(saved.initialSeal) !== JSON.stringify(old.initialSeal)) return false;
      saved.owner ??= {account:auth()?.studentSession?.account,classId:auth()?.studentSession?.classId||'c1'};
      const raw = JSON.stringify(saved); localStore.setItem(key(), raw); lastStored = raw;
      syncProgress(saved); notify();
      if (!isDemo()) g.DaoanSubmissions?.syncLegacyChapter?.(5, saved);
      if (!isDemo() && !isLocked(saved) && !saved.submission) {
        g.DaoanChapterAccess?.enforceMounted?.({ reason: 'recovery_done' });
      }
      return true;
    } catch (_) { return false; }
  }
  function isLocked(s = read()) {
    return (s.schemaVersion === 2 || s.schemaVersion === 3 || s.schemaVersion === 4 || s.schemaVersion === 5 || !!s.claimed) && s.step !== 0 && !s.initialSeal;
  }
  function openGateRetest() {
    if (g.state?.noAiActive) {
      g.DaoanSFX?.playSeal?.();
      g.toast?.('打坐（禁字诀）无 AI 环节 · 封禁中', '请先完成当前案前静思并朱砂封存。');
      return false;
    }
    if (g.DaoanChapterPack) {
      g.DaoanChapterPack.closeTool({ focus: false, audible: false });
      g.DaoanChapterPack.setCurtain(false, false, false);
    }
    if (g.state?.view === 'project' && g.state?.activeChapterId === 5) {
      if (frame?.contentWindow?.JianwangStage?.openGateForRetest) {
        return frame.contentWindow.JianwangStage.openGateForRetest();
      }
      goStep(0);
      return true;
    }
    pendingStep = 'retest';
    g.openProject?.(5, 'gate');
    return true;
  }
  function syncGateLock(s = read()) {
    if (!g.DaoanChapterPack) return;
    if (g.state?.view !== 'project' || g.state?.activeChapterId !== 5) return;
    if (legacy() || firstArchive()) { g.DaoanChapterPack.setGateLock(false); return; }
    const locked = isGateLocked(s);
    const bypassed = isGateBypassed(s);
    g.DaoanChapterPack.setGateLock(locked, {
      message: bypassed
        ? '尚未通过卷五 5 题资质门槛（答对 ≥ 3 题即启老猴子，每题 2 分，满分 10 分），老猴子法器仍处于铜锁状态；不靠 AI 也可继续探案，随时可补考解锁并刷新分数（已有预判、盖章、绘卷与连线进度完整保留）。'
        : '资质未启 · 请先完成卷五 5 题资质门槛（答对 ≥ 3 题即启老猴子，每题 2 分，满分 10 分）；提交 5 题未达 3 题亦可选择暂不解锁 AI 直接入关。',
      tag: bypassed ? 'AI 铜锁中 · 可随时补考' : '资质未启 · 需过 5 题门槛',
      actionLabel: '去补考资质门槛（解锁老猴子）',
      onAction: () => openGateRetest()
    });
  }
  function syncLock(s = read()) {
    if (!g.state) return;
    const one = g.DaoanCh1?.getState();
    const lock1 = !!one?.started && !one.sealed;
    const lock5 = isLocked(s) && (!g.DaoanReview?.active || g.state?.activeChapterId === 5);
    g.state.noAiActive = lock1 || lock5 || (g.state.noAiActive && !['ch1_meditate', 'ch5_meditate'].includes(g.state.noAiMode));
    if (lock5) g.state.noAiMode = 'ch5_meditate';
    else if (lock1) g.state.noAiMode = 'ch1_meditate';
    else if (['ch1_meditate', 'ch5_meditate'].includes(g.state.noAiMode)) { g.state.noAiActive = false; g.state.noAiMode = 'jinzifa'; }
    g.DaoanChapterPack?.setNoAiLock(g.state.noAiActive);
    syncGateLock(s);
  }
  function syncProgress(s = read()) {
    const gateOk = isGatePassed(s);
    if (isDemo()) { syncLock(s); return; }
    if (!g.D || !g.state) return;
    const ch = g.D.chapters.find(c => c.id === 5);
    const done = !!s.submission;
    const hasProgress = !!(
      done ||
      s.claimed ||
      s.initialSeal ||
      s.gate?.attempted ||
      gateOk ||
      isGateBypassed(s) ||
      Number(s.step) >= 1 ||
      (s.audits && Object.keys(s.audits).length > 0)
    );
    Object.assign(ch, {
      completed: done,
      started: hasProgress,
      status: done ? 'completed' : (hasProgress ? 'in_progress' : 'unlocked'),
      access: '已解锁',
      statusLabel: done ? '已呈卷 · 成绩待评' : (hasProgress ? '数据侦探进行中' : '数据侦探可玩'),
      lockReason: '卷四个人完整成果提交后启程；教师可独立备课预览。',
      gameStatus: '五步探案 · 真实交警报表',
      personalTask: '资质门槛、案前预判、21图验印与绘卷、线索串联、表13拨雾、定案复盘。',
      noQualRequired: false,
      requiredMeditations: 1,
      doneMeditations: s.initialSeal ? 1 : 0,
      noAiPassed: !!s.initialSeal,
      qualPassed: gateOk,
      rootLit: done,
      shrineBlossom: done,
      score: { self: null, selfSubmitted: done, selfLocked: done, dualTeacherLead: null, dualTeacherIndustry: null, dualTeacher: null, ai: null, total: null, state: '成绩待评', rubricPending: true }
    });
    syncLock(s);
    const curNoAi = !!g.state.noAiActive;
    if (prevGatePassed !== gateOk || prevNoAi !== curNoAi) {
      prevGatePassed = gateOk;
      prevNoAi = curNoAi;
      g.updateChrome?.();
      if (g.state.view === 'faqi') g.renderFaqi?.();
    }
    g.DaoanChapterAccess?.sync?.();
  }
  function receive(info) {
    latest = { title: '卷五 · 鉴往知来', currentStep: String(info.step), sceneLabel: info.label, steps: info.steps };
    syncProgress();
    if (g.state.view === 'project' && g.state.activeChapterId === 5) {
      g.DaoanChapterPack.update(latest);
      syncGateLock();
    }
  }
  function pause(value) { if (frame?.isConnected) { frame.inert = !!value; frame.contentWindow?.JianwangStage?.pause(value); } }
  function renderProject() {
    if (!demoEntryChecked) {
      demoEntryChecked = true;
      if (preview() && new URLSearchParams(location.search).get('demo') === 'panel') {
        demoReturnLegacy = legacy();
        demoReturnArchive = firstArchive();
        if (demoReturnLegacy || demoReturnArchive) { const freshUrl = new URL(location.href); freshUrl.searchParams.delete('legacy'); freshUrl.searchParams.delete('archive'); history.replaceState(null, '', freshUrl); }
        demoId = safeUuid();
      }
    }
    document.body.classList.add('has-jianwang-stage');
    const url = new URL(location.href); url.searchParams.set('chapter', '5'); history.replaceState(null, '', url);
    if (!frame) {
      frame = document.createElement('iframe');
      frame.id = 'jianwangStage';
      frame.title = '卷五 · 数据侦探';
      frame.src = 'ch5-jianwang/index.html?' + BUILD;
      frame.addEventListener('load', () => {
        g.DaoanTheme?.syncFrame?.(frame);
        const p = g.DaoanChapterPack.getState();
        pause(!p.active || p.curtainOpen || !!p.activeTool);
        if (pendingStep !== null) {
          const target = pendingStep;
          pendingStep = null;
          if (target === 'retest') frame.contentWindow?.JianwangStage?.openGateForRetest?.();
          else frame.contentWindow?.JianwangStage?.go?.(target);
        }
      });
    }
    const body = document.getElementById('projBody'); if (frame.parentElement !== body) body.replaceChildren(frame);
    syncProgress(); g.DaoanChapterPack.setActive(true); syncGateLock(); pause(false);
    if (latest) g.DaoanChapterPack.update(latest);
    if (pendingStep !== null && frame?.contentWindow?.JianwangStage) {
      const target = pendingStep;
      pendingStep = null;
      if (target === 'retest') frame.contentWindow.JianwangStage.openGateForRetest?.();
      else frame.contentWindow.JianwangStage.go?.(target);
    }
  }
  function reloadDemo() {
    latest = null; lastStored = undefined; conflict = false;
    if (frame) frame.src = 'ch5-jianwang/index.html?' + BUILD + '&view=' + Date.now();
    syncProgress(); notify();
  }
  function startDemo() {
    if (!preview()) return false;
    demoReturnLegacy = legacy();
    demoReturnArchive = firstArchive();
    demoId = safeUuid(); demoStep = 1;
    const url = new URL(location.href); url.searchParams.delete('legacy'); url.searchParams.delete('archive'); url.searchParams.set('demo', 'panel'); history.replaceState(null, '', url);
    reloadDemo(); return true;
  }
  function selectDemo(step) {
    if(g.DaoanReview?.active){goStep(String(step));return true;}
    if (!isDemo() || !Number.isInteger(step) || step < 0 || step > (legacy() ? 7 : 6)) return false;
    try { localStore.removeItem(key()); } catch (_) { return false; }
    demoStep = step; reloadDemo(); return true;
  }
  function exitDemo() {
    if(g.DaoanReview?.active){location.assign('student.html');return;}
    if (!isDemo()) return false;
    demoId = '';
    const url = new URL(location.href); url.searchParams.delete('demo'); if (demoReturnLegacy) url.searchParams.set('legacy', '1'); if (demoReturnArchive) url.searchParams.set('archive', '3'); demoReturnLegacy = false; demoReturnArchive = false; history.replaceState(null, '', url);
    reloadDemo(); return true;
  }
  function goStep(id) {
    if(g.DaoanReview?.active){const n=id==='brief'?1:id==='gate'||id==='qual'?0:Number(id);if(Number.isInteger(n)&&n>=0&&n<=6){demoStep=n;localStore.removeItem(key());reloadDemo();}return;}
    const raw = String(id);
    const target = Object.hasOwn(aliases, raw) ? aliases[raw] : Number(id);
    if (!Number.isInteger(target)) return;
    if (frame?.contentWindow?.JianwangStage) {
      if (target === 0 && !isGatePassed()) frame.contentWindow.JianwangStage.openGateForRetest?.();
      else frame.contentWindow.JianwangStage.go(target);
    } else {
      pendingStep = target === 0 ? 'retest' : target;
    }
  }
  function aiState() {
    const s = read();
    const medLocked = isLocked(s) || !!g.state?.noAiActive;
    const gateOk = isGatePassed(s);
    const gateLocked = !medLocked && !gateOk;
    return {
      unlocked: gateOk && !!s.initialSeal && !s.submission && !medLocked,
      gateLocked,
      medLocked,
      gateBypassed: isGateBypassed(s),
      messages: s.aiChat || [],
      isPending: !!g.DaoanMonkeyAgent?.getState().isPending,
      label: g.DaoanMonkeyAgent?.getState().gatewayShortLabel || '正在检测 DeepSeek 服务',
      reason: s.submission
        ? '案卷已封存，追问留痕只读。'
        : medLocked
          ? '打坐（禁字诀）独立预判中 · 老猴子暂退；朱砂封存初判后开放。'
          : gateLocked
            ? '尚未通过卷五 5 题资质门槛（答对 ≥ 3 题即启老猴子，每题 2 分，满分 10 分），老猴子法器处于铜锁状态；补考达 3 题即刻解锁，当前卷五进度完整保留。'
            : ''
    };
  }
  function notify() { for (const fn of subscribers) fn(aiState()); frame?.contentWindow?.JianwangStage?.syncAi?.(aiState()); }
  async function sendMessage(q, options = {}) {
    if (!aiState().unlocked) return { ok: false, error: aiState().reason };
    const text = String(q || '').trim();
    if (!text) return { ok: false, error: '请填写问题。' };
    const storageKey = key(), before = read();
    const result = await g.DaoanMonkeyAgent.send(text, {
      source: options.source || '卷五老猴子',
      history: before.aiChat || [],
      context: { chapterId: 5, chapterVol: '卷五', chapterTitle: '鉴往知来', sceneLabel: getHeaderLabel(), countryId: '', countryName: '', countryEn: '', activeFile: '21张真实交警报表', ...(options.context || {}) }
    });
    if (!result.ok) return { ...result, error: result.reason || '当前无法发问，请稍后再试。' };
    if (key() !== storageKey || !aiState().unlocked) return { ok: false, error: '课堂场景已切换，本次回复未写入新卷。' };
    const saved = read(), messages = [...(saved.aiChat || []), result.userMsg, result.replyMsg];
    const ok = frame?.isConnected && frame.contentWindow?.JianwangStage
      ? frame.contentWindow.JianwangStage.applyAi(messages)
      : persist({ ...saved, aiChat: messages });
    notify();
    return { ...result, ok: !!ok, reply: result.replyMsg.text, error: ok ? '' : '回复尚未写入，请刷新读取最新存档后重试。' };
  }
  function getHeaderLabel() { return latest?.sceneLabel || latest?.label || '卷五方法问答'; }
  function mountChat(container) {
    let draft = '';
    function render(st = aiState()) {
      draft = container.querySelector('textarea')?.value ?? draft;
      if (st.medLocked) {
        container.innerHTML = `<section class="dcp-monkey-locked" aria-label="老猴子法器打坐封缄">
          <h3>打坐 · 禁字诀封缄</h3>
          <p>${esc(st.reason)}</p>
          <p><button type="button" class="dcp-notice-action" data-ch5-return-med>回到案前预判（打坐） →</button></p>
        </section>`;
        container.querySelector('[data-ch5-return-med]')?.addEventListener('click', () => g.openProject?.(5, 'meditate'));
        return;
      }
      if (st.gateLocked) {
        container.innerHTML = `<section class="dcp-monkey-locked" aria-label="老猴子法器铜锁待开">
          <h3>资质未启 · 老猴子铜锁中</h3>
          <p>尚未通过「卷五 · 鉴往知来」5 题资质门槛，老猴子法器保持铜锁锁定态。不靠 AI 亦可顺畅完成卷五全部五步；随时补考答对 ≥ 3 题即启老猴子（每题 2 分，满分 10 分），已有预判、盖章、上传图、画布连线与表 13 计算进度 100% 保留。</p>
          <p><button type="button" id="faqiCh5RetestBtn" class="dcp-notice-action" data-ch5-retest>去补考资质门槛（解锁老猴子）</button></p>
        </section>`;
        container.querySelector('[data-ch5-retest]')?.addEventListener('click', () => openGateRetest());
        return;
      }
      container.innerHTML = `<section class="dcp-monkey-shell"><header class="dcp-monkey-head"><img class="dcp-monkey-avatar" src="ch1-guanlan/assets/old-monkey-avatar.jpg" alt="老猴子"><div><h3>老猴子 · 方法问答</h3><p>${esc(st.label)}</p></div></header>${!st.unlocked ? `<p>${esc(st.reason)}</p>` : `<div class="dcp-monkey-log">${st.messages.map(m => `<div class="dcp-monkey-msg ${m.role === 'user' ? 'is-user' : 'is-assistant'}" ${m.role === 'assistant' ? 'style="white-space:normal"' : ''}>${esc(m.role === 'user' ? '天命人：' : m.provider === 'offline-fallback' || m.gateway === 'local-preset-question' ? '老猴子（离线）：' : '老猴子 · DeepSeek：')}${m.role === 'assistant' ? g.DaoanMonkeyAgent.renderMarkdown(m.text) : esc(m.text)}</div>`).join('') || '<p>可问口径、单位、读表与计算方法；原答与参考在呈卷后对照。</p>'}</div><form class="dcp-monkey-form"><textarea class="dcp-monkey-input" aria-label="向老猴子发问" rows="2" maxlength="2000">${esc(draft)}</textarea><button class="dcp-monkey-send" ${st.isPending ? 'disabled' : ''}>${st.isPending ? '推演中…' : '发问'}</button></form>`}</section>`;
      container.querySelector('form')?.addEventListener('submit', async e => { e.preventDefault(); const text = container.querySelector('textarea').value; draft = ''; container.querySelector('textarea').value = ''; const r = await sendMessage(text); if (!r.ok) g.toast('尚未记录', r.error || '存档失败，请刷新后重试'); });
    }
    render(); subscribers.add(render); return () => subscribers.delete(render);
  }
  function safeTools(id, host) {
    if (id === 'faqi') return mountChat(host);
    if (!['cailiao', 'zhuangbei'].includes(id)) return false;
    const locked = !read().initialSeal;
    host.innerHTML = `<article style="max-width:800px;margin:36px auto;line-height:1.9;color:#eee0c5"><h2>${id === 'cailiao' ? '二十一份真实交警报表' : id === 'zhuangbei' ? '勘数尺 · 统计边界' : '个人调查留痕'}</h2>${locked ? '<p>开局预判尚未封存，所有数据材料暂封。请合卷返回案前预判；可提前提交原答。</p>' : '<p>真实交警报表 · 五步探案。原始.xls完整接入，统计期2025年1月至12月。</p><p>事故起数、死亡人数、受伤人数、直接财产损失各有单位。回到本关正中古卷可逐图验印、下载真表并在本地Excel作图、上传后串联。表13跨年残卷在第四步反算后解锁。</p><p>老猴子与Excel教官通过同源服务端代理提供方法答疑；实时连通状态以对话界面为准。边际表不证明个案关联或因果。</p>'}</article>`;
    return true;
  }
  g.DaoanCh5 = {
    storageKey: key, isPreview: preview, owner: () => preview() ? auth().teacherSession : auth().studentSession,
    getState: read, loadForStage: () => read(true), persist, receive, syncProgress, syncLock, syncGateLock,
    isGatePassed, isGateBypassed, isGateLocked, openGateRetest,
    renderProject, pause, safeTools, getHeader: () => latest, goStep,
    isDemo, demo: { start: startDemo, select: selectDemo, reset: () => selectDemo(demoStep), exit: exitDemo, step: () => demoStep },
    newPreview: () => { if (!preview()) return; const url = new URL(location.href); url.searchParams.set('chapter', '5'); url.searchParams.set('trial', 'preview-' + Date.now()); location.assign(url); },
    nextChapter: () => { if (!isDemo() && read().submission) { syncProgress(); const url = new URL(location.href); url.searchParams.set('chapter', '6'); history.replaceState(null, '', url); g.openProject(6); } },
    ai: { getState: aiState, sendMessage, notify }
  };
  g.DaoanMonkeyAgent?.subscribe(() => { if (g.state?.activeChapterId === 5) notify(); });
  g.addEventListener('storage', e => { if (!auth() || e.key !== key() || e.newValue === lastStored) return; conflict = true; syncProgress(); notify(); g.updateChrome?.(); frame?.contentWindow?.JianwangStage?.conflict?.(); });
})(window);
