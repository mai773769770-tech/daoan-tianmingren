/* ==========================================================================
 * 道安天命人 · 学生端主线清晰度、双主题穿透、按键直白解释与 4 步轻气泡引导
 * 严格遵循：零内联 onclick、严格 XSS 转义、不破坏任何既有硬规则。
 * ========================================================================== */
(function (global) {
  'use strict';

  const THEME_KEY = 'daoan_student_theme_v1';
  const ONBOARD_PREFIX = 'daoan_onboarding_v1:';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ==================== 1. 双主题引擎（玄墨沉浸 / 素纸阅读） ==================== */
  function readSavedTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      return saved === 'paper' ? 'paper' : 'dark';
    } catch (_) {
      return 'dark';
    }
  }

  let currentTheme = readSavedTheme();

  function syncIframeTheme(frame, theme) {
    if (!frame) return;
    try {
      if (frame.contentDocument?.documentElement) {
        frame.contentDocument.documentElement.setAttribute('data-theme', theme);
      }
    } catch (_) {}
    try {
      frame.contentWindow?.postMessage({ type: 'daoan:theme', theme }, global.location.origin);
    } catch (_) {}
  }

  function updateThemeToggleButtons(theme) {
    const isPaper = theme === 'paper';
    document.querySelectorAll('[data-ux-theme-toggle]').forEach(btn => {
      const compact = btn.hasAttribute('data-compact');
      btn.textContent = compact
        ? (isPaper ? '玄墨' : '素纸')
        : (isPaper ? '玄墨沉浸' : '素纸阅读');
      btn.setAttribute('aria-pressed', String(isPaper));
      const tip = isPaper
        ? '当前：素纸阅读（浅色护眼）· 点击切换玄墨沉浸（深色）'
        : '当前：玄墨沉浸（深色）· 点击切换素纸阅读（浅色护眼）';
      btn.setAttribute('data-ux-tip', tip);
      btn.setAttribute('title', tip);
      btn.setAttribute('aria-label', tip);
    });
  }

  function applyTheme(theme, opts = {}) {
    const next = theme === 'paper' ? 'paper' : 'dark';
    currentTheme = next;
    document.documentElement.setAttribute('data-theme', next);
    if (opts.persist !== false) {
      try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
    }
    updateThemeToggleButtons(next);
    document.querySelectorAll('iframe').forEach(fr => syncIframeTheme(fr, next));
    if (opts.announce) {
      global.playSfx?.('playNavClick');
      global.toast?.(
        next === 'paper' ? '已切换至素纸阅读模式' : '已切换至玄墨沉浸模式',
        next === 'paper'
          ? '已采用高对比暖宣纸浅色阅读风格，全六卷与抽屉同步生效。'
          : '已切换为提亮版玄墨暗色沉浸风格，全六卷与抽屉同步生效。'
      );
    }
    try {
      global.dispatchEvent(new CustomEvent('daoan:themechange', { detail: { theme: next } }));
    } catch (_) {}
  }

  function toggleTheme() {
    applyTheme(currentTheme === 'paper' ? 'dark' : 'paper', { persist: true, announce: true });
    if (global.isPlatformModuleVisible?.('shezhi')) {
      global.renderShezhi?.();
    }
  }

  // Apply saved theme immediately before paint
  applyTheme(currentTheme, { persist: false });

  // Sync any newly added or reloaded iframes automatically
  const frameObserver = new MutationObserver(mutations => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node instanceof HTMLIFrameElement) {
          syncIframeTheme(node, currentTheme);
          node.addEventListener('load', () => syncIframeTheme(node, currentTheme));
        } else if (node instanceof Element) {
          node.querySelectorAll('iframe').forEach(fr => {
            syncIframeTheme(fr, currentTheme);
            fr.addEventListener('load', () => syncIframeTheme(fr, currentTheme));
          });
        }
      }
    }
  });

  /* ==================== 2. 古风按键直白 Tooltip 气泡 ==================== */
  let tipEl = null;
  let tipAnchor = null;

  function ensureTipEl() {
    if (!tipEl) {
      tipEl = document.createElement('div');
      tipEl.id = 'uxTipBubble';
      tipEl.className = 'ux-tip-bubble';
      tipEl.setAttribute('role', 'tooltip');
      document.body.append(tipEl);
    }
    return tipEl;
  }

  function hideTip() {
    tipAnchor = null;
    if (tipEl) tipEl.classList.remove('is-open');
  }

  function showTip(target) {
    const text = target?.getAttribute('data-ux-tip');
    if (!text) return hideTip();
    const bubble = ensureTipEl();
    tipAnchor = target;
    bubble.textContent = text;
    bubble.classList.add('is-open');
    const r = target.getBoundingClientRect();
    const bw = bubble.offsetWidth || 240;
    const bh = bubble.offsetHeight || 36;
    let left = r.left + r.width / 2 - bw / 2;
    left = Math.max(10, Math.min(window.innerWidth - bw - 10, left));
    let top = r.bottom + 8;
    if (top + bh > window.innerHeight - 10) {
      top = Math.max(10, r.top - bh - 8);
    }
    bubble.style.left = Math.round(left) + 'px';
    bubble.style.top = Math.round(top) + 'px';
  }

  function bindGlobalTooltips() {
    document.addEventListener('pointerenter', e => {
      const t = e.target?.closest?.('[data-ux-tip]');
      if (t) showTip(t);
    }, true);
    document.addEventListener('pointerleave', e => {
      const t = e.target?.closest?.('[data-ux-tip]');
      if (t && t === tipAnchor) hideTip();
    }, true);
    document.addEventListener('focusin', e => {
      const t = e.target?.closest?.('[data-ux-tip]');
      if (t) showTip(t);
    }, true);
    document.addEventListener('focusout', e => {
      if (tipAnchor && !tipAnchor.contains(e.relatedTarget)) hideTip();
    }, true);
    window.addEventListener('scroll', hideTip, true);
    window.addEventListener('resize', hideTip);
    window.addEventListener('blur', hideTip);
    document.addEventListener('pointerdown', hideTip, true);
    document.addEventListener('pointermove', e => {
      if (tipAnchor && (!tipAnchor.isConnected || !tipAnchor.contains(e.target))) {
        hideTip();
      }
    }, true);
  }

  /* ==================== 3. 顶栏增强（直白副标 + 主题切换 + 指引入口） ==================== */
  const TOPBAR_TIPS = {
    xiuyang: { sub: '成长·自评', tip: '修养：查看学习成长轨迹、六根进度、卷末自评与我的成绩' },
    faqi: { sub: 'AI助手', tip: '法器：老猴子 AI 助手（DeepSeek），通过每卷 5 题门槛后解锁，打坐期间暂退' },
    zhuangbei: { sub: '国标规范', tip: '装备：查阅国家标准条款、审计尺与模板参考' },
    cailiao: { sub: '文献资料', tip: '材料：原始文献、46 份真实国际报告与项目任务书资料库' },
    yingshentu: { sub: '数据图鉴', tip: '影神图：角色与 21 张真实交通事故统计表图鉴' },
    shezhi: { sub: '主题·账号', tip: '设置：修改座右铭与密码、切换素纸/玄墨阅读主题、音效开关' }
  };

  function enhanceTopbar() {
    document.querySelectorAll('.topbar .nav-tab[data-tab]').forEach(btn => {
      const tab = btn.dataset.tab;
      const meta = TOPBAR_TIPS[tab];
      if (!meta) return;
      if (!btn.querySelector('.nav-tab-sub')) {
        const sub = document.createElement('span');
        sub.className = 'nav-tab-sub';
        sub.textContent = meta.sub;
        btn.append(sub);
      }
      if (!btn.hasAttribute('data-ux-tip') || tab !== 'faqi') {
        btn.setAttribute('data-ux-tip', meta.tip);
      }
      if (tab !== 'faqi' && !btn.title) {
        btn.title = meta.tip;
      }
    });

    const rightBar = document.getElementById('topRightBar');
    if (rightBar && !document.getElementById('uxThemeBtn')) {
      const themeBtn = document.createElement('button');
      themeBtn.type = 'button';
      themeBtn.id = 'uxThemeBtn';
      themeBtn.className = 'ux-theme-btn';
      themeBtn.setAttribute('data-ux-theme-toggle', '1');
      themeBtn.addEventListener('click', toggleTheme);

      const guideBtn = document.createElement('button');
      guideBtn.type = 'button';
      guideBtn.id = 'uxGuideBtn';
      guideBtn.className = 'ux-guide-btn';
      guideBtn.textContent = '? 新手指引';
      guideBtn.setAttribute('data-ux-tip', '重看 4 步新手引导：快速认清主线任务卡、六卷地图、行囊工具与老猴子 AI');
      guideBtn.title = '重看 4 步新手引导';
      guideBtn.addEventListener('click', () => startOnboarding(true));

      rightBar.prepend(guideBtn);
      rightBar.prepend(themeBtn);
      updateThemeToggleButtons(currentTheme);
    }
  }

  /* ==================== 4. 首页「当前主线任务卡」 ==================== */
  function computeChapterChecklist(chId) {
    const ch = global.getChapter?.(chId);
    if (!ch) return { items: [], doneCount: 0, totalCount: 0, nextStep: 'brief', nextLabel: '进入本卷' };

    if (chId === 1) {
      const s = global.DaoanCh1?.getState?.() || {};
      const gateDone = !!(s.gate?.attempted || s.gatePassed || s.gateBypassed || ch.qualPassed);
      const drawDone = !!(s.id || (Array.isArray(s.weighings) && s.weighings.length > 0));
      const sitDone = !!s.sealed;
      const submitDone = !!s.done;
      const items = [
        { label: '入关 5 题资质门槛', done: gateDone, step: 'qual' },
        { label: '摇签领国与数据核验', done: drawDone, step: 'draw' },
        { label: '打坐（禁字诀）封签', done: sitDone, step: 'meditate' },
        { label: '上传专题报告呈卷', done: submitDone, step: 'submit' }
      ];
      const next = items.find(i => !i.done) || items[items.length - 1];
      return { items, doneCount: items.filter(i => i.done).length, totalCount: items.length, nextStep: next.step, nextLabel: next.label };
    }

    if (chId === 2) {
      const s = global.DaoanCh2?.getState?.() || {};
      const gateDone = !!global.DaoanQualification?.hasSubmitted?.(2);
      const evDone = Object.keys(s.decisions || {}).length >= 7 && [0, 1, 2, 3, 4].every(i => (s.assignments?.[i] || []).length > 0);
      const medDone = !!s.thoughtDone;
      const submitDone = !!s.submittedId;
      const items = [
        { label: '入关 5 题资质门槛', done: gateDone, step: 'qual' },
        { label: '四类取证与五方拼图', done: evDone, step: Object.keys(s.decisions || {}).length >= 7 ? 'puzzle' : 'evidence' },
        { label: '独立首判（打坐）', done: medDone, step: 'meditate' },
        { label: '三维析因与 PPT/音频呈卷', done: submitDone, step: 'submit' }
      ];
      const next = items.find(i => !i.done) || items[items.length - 1];
      return { items, doneCount: items.filter(i => i.done).length, totalCount: items.length, nextStep: next.step, nextLabel: next.label };
    }

    if (chId === 3) {
      const s = global.DaoanCh3?.getState?.() || {};
      const gateDone = !!(s.schemaVersion === 6 && (s.gate?.attempted || s.gatePassed || s.gateBypassed));
      const filesDone = !!(s.schemaVersion === 6 && Array.isArray(s.files) && s.files.length > 0);
      const submitDone = !!(s.schemaVersion === 6 && s.submission);
      const items = [
        { label: '入关 5 题 ADAS 门槛', done: gateDone, step: 'gate' },
        { label: '上传思维导图与资料', done: filesDone, step: 'upload' },
        { label: '填写自评反思并呈卷', done: submitDone, step: 'upload' }
      ];
      const next = items.find(i => !i.done) || items[items.length - 1];
      return { items, doneCount: items.filter(i => i.done).length, totalCount: items.length, nextStep: next.step, nextLabel: next.label };
    }

    if (chId === 4) {
      const s = global.DaoanCh4?.getState?.() || {};
      const gateDone = !!global.DaoanQualification?.hasSubmitted?.(4);
      const diagDone = !!(s.site?.location?.trim() && s.site?.standards?.trim() && s.site?.survey?.trim());
      const submitDone = !!s.submittedId;
      const items = [
        { label: '5 题门槛与规范阅读', done: gateDone, step: 'qualify' },
        { label: '交叉口选点与隐患诊断', done: diagDone, step: 'diagnosis' },
        { label: '整改处方与报告呈卷', done: submitDone, step: 'prescription' }
      ];
      const next = items.find(i => !i.done) || items[items.length - 1];
      return { items, doneCount: items.filter(i => i.done).length, totalCount: items.length, nextStep: next.step, nextLabel: next.label };
    }

    if (chId === 5) {
      const s = global.DaoanCh5?.getState?.() || {};
      const gateDone = !!(s.gate?.attempted || s.gatePassed || s.gateBypassed || ch.qualPassed);
      const medDone = !!s.initialSeal;
      const auditCount = Object.keys(s.audits || {}).length;
      const workDone = auditCount >= 21 || !!s.submission;
      const submitDone = !!s.submission;
      const items = [
        { label: '入关 5 题资质门槛', done: gateDone, step: 'gate' },
        { label: '雪夜案前静思封存', done: medDone, step: 'meditate' },
        { label: '21 表验印绘卷与表 13', done: workDone, step: '2' },
        { label: '定案复盘并呈卷', done: submitDone, step: '5' }
      ];
      const next = items.find(i => !i.done) || items[items.length - 1];
      return { items, doneCount: items.filter(i => i.done).length, totalCount: items.length, nextStep: next.step, nextLabel: next.label };
    }

    // Chapter 6
    const s = global.DaoanCh6?.getState?.() || {};
    const gateDone = !!global.DaoanQualification?.hasSubmitted?.(6);
    const medDone = !!s.meditation?.sealed;
    const evDone = ['red', 'blue', 'green', 'yellow'].every(k => s.evidence?.[k]?.savedAt);
    const verdictDone = ['M1', 'M2', 'M3'].every(m => s.verdicts?.[m]?.band && s.verdicts?.[m]?.reason?.trim());
    const submitDone = !!s.submittedId;
    const items = [
      { label: '5 题门槛与独立首判', done: gateDone && medDone, step: gateDone ? 'meditate' : 'qual' },
      { label: '四色取证与学习通查规', done: evDone && (s.citations || []).length > 0, step: evDone ? 'standards' : 'evidence' },
      { label: '三方听证与四档裁决', done: verdictDone, step: (s.hearings || []).length >= 2 ? 'verdict' : 'hearing' },
      { label: '30 秒肃穆与生命判决书', done: submitDone, step: 'soul' }
    ];
    const next = items.find(i => !i.done) || items[items.length - 1];
    return { items, doneCount: items.filter(i => i.done).length, totalCount: items.length, nextStep: next.step, nextLabel: next.label };
  }

  function findChaptersMissingSelfEval() {
    const missing = [];
    const records = global.DaoanAssessmentStore?.all?.() || [];
    for (const ch of (global.D?.chapters || [])) {
      if (ch.status !== 'completed') continue;
      const chRecs = records.filter(r => Number(r.chapterId) === Number(ch.id));
      const hasSelf = chRecs.some(r => r?.reviews?.self?.status === 'submitted');
      if (!hasSelf) missing.push(ch);
    }
    return missing;
  }

  function renderHomeMainline() {
    const stage = document.querySelector('#view-home .home-stage');
    if (!stage || !global.D?.chapters) return;
    let card = document.getElementById('homeMainlineCard');
    if (!card) {
      card = document.createElement('aside');
      card.id = 'homeMainlineCard';
      card.className = 'ux-mainline-card';
      card.setAttribute('aria-label', '当前主线任务卡');
      const pinsEl = document.getElementById('homePins');
      if (pinsEl && pinsEl.parentElement === stage) stage.insertBefore(card, pinsEl);
      else stage.prepend(card);
    }

    const recoveryId = global.DaoanChapterAccess?.getRecoveryChapterId?.();
    const allOpen = !!global.DaoanChapterAccess?.isAllUnlocked?.();
    const completedCount = global.D.chapters.filter(c => c.status === 'completed').length;
    const targetCh = recoveryId
      ? global.getChapter(recoveryId)
      : (global.D.chapters.find(c => c.status !== 'locked' && c.status !== 'completed') || null);

    if (!targetCh) {
      // All 6 chapters completed! Check self-evals
      const pendingSelf = findChaptersMissingSelfEval();
      if (pendingSelf.length > 0) {
        const firstCh = pendingSelf[0];
        card.innerHTML = `
          <div class="ux-mc-head">
            <span class="ux-mc-kicker">当前主线 · 卷末自评待补全</span>
            <span class="ux-mc-progress-pill">六卷已呈卷 · 待自评 ${pendingSelf.length} 卷</span>
          </div>
          <div class="ux-mc-title">全部 6 卷已呈卷，还差 ${pendingSelf.length} 份卷末自评</div>
          <div class="ux-mc-sub">自评占四方总评 15%，补全后即可在「修养 · 我的成绩」完整查看评分与摘箍进度。</div>
          <div class="ux-mc-todos">
            ${pendingSelf.slice(0, 4).map((c, idx) => `<button type="button" class="ux-mc-todo-chip" data-mc-selfeval="${c.id}">①②③④⑤⑥`.slice(0, 0) + `<button type="button" class="ux-mc-todo-chip" data-mc-selfeval="${c.id}">${'①②③④⑤⑥'[idx] || '•'} ${esc(c.vol)}《${esc(c.title)}》自评</button>`).join('')}
          </div>
          <div class="ux-mc-actions">
            <button type="button" class="ux-mc-primary" data-mc-selfeval="${firstCh.id}">去补全${esc(firstCh.vol)}自评 →</button>
          </div>`;
      } else {
        card.innerHTML = `
          <div class="ux-mc-head">
            <span class="ux-mc-kicker">主线已圆满 · 摘箍达标</span>
            <span class="ux-mc-progress-pill">全部进度 6 / 6 卷</span>
          </div>
          <div class="ux-mc-title">六卷呈卷与卷末自评均已完成</div>
          <div class="ux-mc-sub">可随时进入「修养」查验四方评价、数字画像与摘箍进度，或重访任意卷宗回顾参考解析。</div>
          <div class="ux-mc-actions">
            <button type="button" class="ux-mc-primary" data-mc-view="xiuyang">查看修养成绩与摘箍进度 →</button>
          </div>`;
      }
      return;
    }

    const checklist = computeChapterChecklist(targetCh.id);
    const pendingItems = checklist.items.filter(i => !i.done);
    const circled = ['①', '②', '③', '④', '⑤', '⑥'];
    const openNote = allOpen && !recoveryId ? ' · 全关卡已开放（建议优先推进本卷）' : '';

    card.innerHTML = `
      <div class="ux-mc-head">
        <span class="ux-mc-kicker">${recoveryId ? '优先恢复 · 独立环节进行中' : '当前主线任务'}</span>
        <span class="ux-mc-progress-pill">本卷进度 ${checklist.doneCount}/${checklist.totalCount} 项 · 总 ${completedCount}/6 卷</span>
      </div>
      <div class="ux-mc-title">${esc(targetCh.vol)}《${esc(targetCh.title)}》</div>
      <div class="ux-mc-sub">${recoveryId ? '检测到本卷有未封签的打坐（禁字诀）独立环节，请先返回完成封签后再继续其他操作。' : `下一步建议：完成【${esc(checklist.nextLabel)}】${openNote}`}</div>
      <div class="ux-mc-todos" aria-label="本卷待完成清单">
        ${(pendingItems.length ? pendingItems : checklist.items).map((item, idx) => `
          <button type="button" class="ux-mc-todo-chip ${item.done ? 'is-done' : ''}" data-mc-chapter="${targetCh.id}" data-mc-step="${esc(item.step)}" title="点击直达：${esc(item.label)}">
            <span>${item.done ? '✓' : (circled[idx] || '•')}</span>
            <span>${esc(item.label)}</span>
          </button>`).join('')}
      </div>
      <div class="ux-mc-actions">
        <button type="button" class="ux-mc-primary" data-mc-chapter="${targetCh.id}" data-mc-step="${esc(recoveryId ? (targetCh.id === 6 ? (global.DaoanCh6?.resumeStep?.() || 'meditate') : 'meditate') : checklist.nextStep)}">
          ${recoveryId ? `返回${esc(targetCh.vol)} · 完成独立静思 →` : `继续${esc(targetCh.vol)} · 去完成【${esc(checklist.nextLabel)}】→`}
        </button>
        <button type="button" class="ux-mc-secondary" data-mc-select="${targetCh.id}" title="在右侧聚焦查看本卷详情">定位</button>
      </div>`;
  }

  function bindMainlineDelegation() {
    document.addEventListener('click', e => {
      const btn = e.target?.closest?.('[data-mc-chapter], [data-mc-selfeval], [data-mc-view], [data-mc-select]');
      if (!btn) return;
      if (btn.hasAttribute('data-mc-selfeval')) {
        const cid = Number(btn.getAttribute('data-mc-selfeval'));
        global.DaoanOpenSelfEval?.(cid);
        return;
      }
      if (btn.hasAttribute('data-mc-view')) {
        global.openView?.(btn.getAttribute('data-mc-view'));
        return;
      }
      if (btn.hasAttribute('data-mc-select')) {
        const cid = Number(btn.getAttribute('data-mc-select'));
        if (global.state) {
          global.state.selectedChapterId = cid;
          global.playSfx?.('playNavClick');
          global.renderHome?.();
        }
        return;
      }
      const cid = Number(btn.getAttribute('data-mc-chapter'));
      const step = btn.getAttribute('data-mc-step') || 'brief';
      if ([1, 2, 3, 4, 5, 6].includes(cid)) {
        global.openProject?.(cid, step);
      }
    });
  }

  /* ==================== 5. 关内通用组件：流程一览条 + 缺项一键定位 + 上传进度条 ==================== */
  function renderStepStripHtml(steps, currentId, doneChecker, opts = {}) {
    return `<nav class="ux-step-strip" aria-label="${esc(opts.ariaLabel || '本卷流程一览')}">
      <span class="ux-step-strip-label">${esc(opts.label || '本卷流程')}</span>
      ${steps.map(([id, text], idx) => {
        const isCurrent = id === currentId;
        const isDone = !isCurrent && typeof doneChecker === 'function' ? !!doneChecker(id, idx) : false;
        const isDisabled = typeof opts.isDisabled === 'function' ? !!opts.isDisabled(id, idx) : false;
        const icon = isDone ? '✓' : (isCurrent ? '●' : '○');
        const cls = isCurrent ? 'is-current' : (isDone ? 'is-done' : '');
        return `<button type="button" class="ux-step-pill ${cls}" data-ux-step="${esc(id)}" ${isCurrent ? 'aria-current="step"' : ''} ${isDisabled ? 'disabled' : ''}><span>${icon}</span><span>${esc(text)}</span></button>`;
      }).join('')}
    </nav>`;
  }

  function renderMissingPanelHtml(items, opts = {}) {
    if (!items || !items.length) return '';
    const circled = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨'];
    const heading = opts.heading || `还差 ${items.length} 项未完成（点击任意一项即可直达对应位置）`;
    return `<section class="ux-missing-panel" role="region" aria-label="未完成缺项定位清单">
      <div class="ux-missing-head">
        <span>${esc(heading)}</span>
      </div>
      <div class="ux-missing-list">
        ${items.map((it, i) => `<button type="button" class="ux-missing-item" data-ux-locate-idx="${i}" data-ux-locate-step="${esc(it.step || '')}" data-ux-locate-sel="${esc(it.selector || '')}" data-ux-locate-extra="${esc(it.extra || '')}">
          <span>${circled[i] || (i + 1) + '.'} ${esc(it.label)}</span>
          <span class="ux-missing-item-go">去完成 →</span>
        </button>`).join('')}
      </div>
    </section>`;
  }

  function flashTarget(selectorOrEl, doc = document) {
    const el = typeof selectorOrEl === 'string' ? doc.querySelector(selectorOrEl) : selectorOrEl;
    if (!el) return false;
    try {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (_) {
      el.scrollIntoView();
    }
    el.classList.remove('ux-locate-flash');
    void el.offsetWidth;
    el.classList.add('ux-locate-flash');
    if (typeof el.focus === 'function' && /INPUT|TEXTAREA|SELECT|BUTTON/.test(el.tagName)) {
      try { el.focus({ preventScroll: true }); } catch (_) {}
    }
    setTimeout(() => el.classList.remove('ux-locate-flash'), 3100);
    return true;
  }

  function formatMb(bytes) {
    const n = Number(bytes) || 0;
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
    return Math.max(1, Math.round(n / 1024)) + ' KB';
  }

  function renderUploadProgressHtml(progress) {
    if (!progress || !progress.active) return '';
    const pct = Math.max(0, Math.min(100, Math.round(Number(progress.percent) || 0)));
    const loadedStr = formatMb(progress.loaded);
    const totalStr = formatMb(progress.total);
    const fileLabel = progress.fileName ? `正在上传：${progress.fileName}` : '正在上传文件…';
    const seqLabel = progress.count > 1 ? `（第 ${progress.index}/${progress.count} 份）` : '';
    return `<div class="ux-upload-progress" role="status" aria-live="polite" data-ux-upload-progress>
      <div class="ux-up-row">
        <span>${esc(fileLabel)}${esc(seqLabel)}</span>
        <span class="ux-up-pct">${pct}% · ${esc(loadedStr)} / ${esc(totalStr)}</span>
      </div>
      <div class="ux-up-track"><div class="ux-up-bar" style="width:${pct}%"></div></div>
      <div class="ux-up-warn">大文件上传中，请勿关闭或刷新页面……</div>
    </div>`;
  }

  /* ==================== 6. 首次进入 4 步轻气泡新手引导 ==================== */
  const ONBOARD_STEPS = [
    {
      selector: '#homeMainlineCard',
      title: '① 当前主线任务卡',
      desc: '每次登录先看这里：一眼看清本卷还差哪几项，点击金色主按钮就能直接接着做。'
    },
    {
      selector: '#homePins .shrine-pin.selected, #homePins',
      title: '② 六卷地图与关卡状态',
      desc: '画中 6 座土地庙对应 6 卷实战项目；点击任意已解锁土地庙即可切换查看或进入。'
    },
    {
      selector: '.topbar .nav-six',
      title: '③ 顶栏工具与随身行囊',
      desc: '查文献去「材料」，看国标去「装备」，做自评和查成绩去「修养」；进关后在右上「行囊」随时调用，点右上「素纸阅读」可一键切换浅色护眼模式。'
    },
    {
      selector: '.topbar .nav-tab[data-tab="faqi"]',
      title: '④ 老猴子 AI 助手（法器）',
      desc: '每卷通过 5 题资质门槛（答对 ≥ 3 题）即可解锁老猴子解答与翻译，关内右下角也可随时呼出。'
    }
  ];

  let onboardIdx = -1;
  let onboardEls = null;

  function onboardStorageKey() {
    const acc = global.__DAOAN_AUTH__?.studentSession?.account || 'guest';
    return ONBOARD_PREFIX + encodeURIComponent(acc);
  }

  function hasSeenOnboarding() {
    try { return localStorage.getItem(onboardStorageKey()) === '1'; } catch (_) { return true; }
  }

  function markOnboardingSeen() {
    try { localStorage.setItem(onboardStorageKey(), '1'); } catch (_) {}
  }

  function closeOnboarding(markDone = true) {
    if (markDone) markOnboardingSeen();
    onboardIdx = -1;
    if (onboardEls) {
      onboardEls.backdrop.remove();
      onboardEls.ring.remove();
      onboardEls.card.remove();
      onboardEls = null;
    }
    window.removeEventListener('resize', positionOnboarding);
    document.removeEventListener('keydown', onOnboardKeydown, true);
  }

  function onOnboardKeydown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeOnboarding(true);
    }
  }

  function positionOnboarding() {
    if (onboardIdx < 0 || !onboardEls) return;
    const step = ONBOARD_STEPS[onboardIdx];
    const target = document.querySelector(step.selector);
    const { ring, card } = onboardEls;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    if (target && target.getBoundingClientRect().width > 0) {
      const r = target.getBoundingClientRect();
      const pad = 6;
      const left = Math.max(4, r.left - pad);
      const top = Math.max(4, r.top - pad);
      const width = Math.min(vw - left - 4, r.width + pad * 2);
      const height = Math.min(vh - top - 4, r.height + pad * 2);
      ring.style.display = 'block';
      ring.style.left = Math.round(left) + 'px';
      ring.style.top = Math.round(top) + 'px';
      ring.style.width = Math.round(width) + 'px';
      ring.style.height = Math.round(height) + 'px';

      const cw = Math.min(350, vw - 24);
      const ch = card.offsetHeight || 190;
      let cl = left;
      let ct = top + height + 14;
      if (ct + ch > vh - 12) {
        ct = top - ch - 14;
      }
      if (ct < 12) {
        ct = Math.max(12, Math.min(vh - ch - 12, top + 12));
        if (left + width + 14 + cw <= vw - 12) cl = left + width + 14;
        else if (left - cw - 14 >= 12) cl = left - cw - 14;
      }
      cl = Math.max(12, Math.min(vw - cw - 12, cl));
      card.style.left = Math.round(cl) + 'px';
      card.style.top = Math.round(ct) + 'px';
    } else {
      ring.style.display = 'none';
      const cw = Math.min(350, vw - 24);
      card.style.left = Math.round((vw - cw) / 2) + 'px';
      card.style.top = Math.round(Math.max(84, (vh - 200) / 2)) + 'px';
    }
  }

  function renderOnboardingStep() {
    if (onboardIdx < 0 || onboardIdx >= ONBOARD_STEPS.length) {
      closeOnboarding(true);
      return;
    }
    const step = ONBOARD_STEPS[onboardIdx];
    const total = ONBOARD_STEPS.length;
    const isLast = onboardIdx === total - 1;
    onboardEls.card.innerHTML = `
      <div class="ux-ob-head">
        <span class="ux-ob-step">新手指引 · ${onboardIdx + 1} / ${total}</span>
        <button type="button" class="ux-ob-skip" data-ob="skip">跳过引导</button>
      </div>
      <div class="ux-ob-title">${esc(step.title)}</div>
      <p class="ux-ob-desc">${esc(step.desc)}</p>
      <div class="ux-ob-foot">
        <div class="ux-ob-dots" aria-hidden="true">
          ${ONBOARD_STEPS.map((_, i) => `<span class="ux-ob-dot ${i === onboardIdx ? 'is-active' : ''}"></span>`).join('')}
        </div>
        <div class="ux-ob-btns">
          ${onboardIdx > 0 ? '<button type="button" class="ux-ob-btn" data-ob="prev">上一步</button>' : ''}
          <button type="button" class="ux-ob-btn is-primary" data-ob="next">${isLast ? '开始修习' : '下一步 →'}</button>
        </div>
      </div>`;
    positionOnboarding();
  }

  function startOnboarding(force = false) {
    if (!force) {
      if (global.DaoanReview?.active) return;
      if (global.__DAOAN_AUTH__?.mode !== 'student') return;
      if (hasSeenOnboarding()) return;
      if (new URLSearchParams(location.search).has('chapter') || new URLSearchParams(location.search).get('assessment') === '1') return;
    }
    if (global.state?.view !== 'home') {
      global.openView?.('home', { leaveProject: true });
    }
    closeOnboarding(false);
    const backdrop = document.createElement('div');
    backdrop.className = 'ux-onboard-backdrop';
    backdrop.addEventListener('click', () => closeOnboarding(true));
    const ring = document.createElement('div');
    ring.className = 'ux-onboard-ring';
    const card = document.createElement('div');
    card.className = 'ux-onboard-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', '学生端新手指引');
    card.addEventListener('click', e => {
      const btn = e.target?.closest?.('[data-ob]');
      if (!btn) return;
      const act = btn.getAttribute('data-ob');
      if (act === 'skip') closeOnboarding(true);
      else if (act === 'prev') { onboardIdx = Math.max(0, onboardIdx - 1); renderOnboardingStep(); }
      else if (act === 'next') {
        if (onboardIdx >= ONBOARD_STEPS.length - 1) closeOnboarding(true);
        else { onboardIdx += 1; renderOnboardingStep(); }
      }
    });
    document.body.append(backdrop, ring, card);
    onboardEls = { backdrop, ring, card };
    onboardIdx = 0;
    window.addEventListener('resize', positionOnboarding);
    document.addEventListener('keydown', onOnboardKeydown, true);
    renderOnboardingStep();
  }

  /* ==================== 7. 启动初始化 ==================== */
  function initClarity() {
    enhanceTopbar();
    bindGlobalTooltips();
    bindMainlineDelegation();
    frameObserver.observe(document.body, { childList: true, subtree: true });
    applyTheme(currentTheme, { persist: false });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initClarity, { once: true });
  } else {
    initClarity();
  }

  global.DaoanTheme = {
    get: () => currentTheme,
    isPaper: () => currentTheme === 'paper',
    apply: applyTheme,
    toggle: toggleTheme,
    syncFrame: fr => syncIframeTheme(fr, currentTheme)
  };

  global.DaoanClarity = {
    renderHomeMainline,
    enhanceTopbar,
    hideTip,
    renderStepStripHtml,
    renderMissingPanelHtml,
    renderUploadProgressHtml,
    flashTarget,
    formatMb,
    startOnboarding,
    closeOnboarding,
    hasSeenOnboarding
  };
})(window);
