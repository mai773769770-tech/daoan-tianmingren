/* ==========================================================================
 * 道安天命人 · 极简主线引导条、悬停直白解释、4 步轻引导、折叠缺项定位与大文件进度
 * 单一高定提亮玄墨暗色体系 · 零内联 onclick · 严格 XSS 转义 · 不破坏既有硬规则
 * ========================================================================== */
(function (global) {
  'use strict';

  const LEGACY_THEME_KEY = 'daoan_student_theme_v1';
  const ONBOARD_PREFIX = 'daoan_onboarding_v2:';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* 清理历史浅色模式键，确保全站统一单一提亮玄墨暗色 */
  try {
    localStorage.removeItem(LEGACY_THEME_KEY);
    document.documentElement.removeAttribute('data-theme');
  } catch (_) {}

  /* ==================== 1. 简洁悬停说明气泡（Tooltip） ==================== */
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
    const bw = bubble.offsetWidth || 220;
    const bh = bubble.offsetHeight || 36;
    let left = r.left + r.width / 2 - bw / 2;
    left = Math.max(12, Math.min(window.innerWidth - bw - 12, left));
    let top = r.bottom + 8;
    if (top + bh > window.innerHeight - 12) top = Math.max(12, r.top - bh - 8);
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
      if (tipAnchor && (!tipAnchor.isConnected || !tipAnchor.contains(e.target))) hideTip();
    }, true);
  }

  /* ==================== 2. 单行清爽顶栏 + 悬停直白解释 ==================== */
  const TOPBAR_TIPS = {
    xiuyang: '修养 · 查看学习成长、卷末自评与我的成绩',
    faqi: '法器 · 老猴子 AI 助手（过每卷 5 题门槛解锁，打坐期间暂退）',
    zhuangbei: '装备 · 国家标准规范条款与审计尺',
    cailiao: '材料 · 原始文献、46 份真实国际报告与任务书',
    yingshentu: '影神图 · 角色与 21 张事故统计表图鉴',
    shezhi: '设置 · 动效、提示音、同步校验与账号管理'
  };

  function enhanceTopbar() {
    document.querySelectorAll('.topbar .nav-tab[data-tab]').forEach(btn => {
      const tab = btn.dataset.tab;
      const tip = TOPBAR_TIPS[tab];
      if (!tip) return;
      btn.querySelector('.nav-tab-sub')?.remove();
      if (!btn.hasAttribute('data-ux-tip') || tab !== 'faqi') {
        btn.setAttribute('data-ux-tip', tip);
      }
      if (tab !== 'faqi' && !btn.title) btn.title = tip;
    });

    const rightBar = document.getElementById('topRightBar');
    if (rightBar && !document.getElementById('uxGuideBtn')) {
      const guideBtn = document.createElement('button');
      guideBtn.type = 'button';
      guideBtn.id = 'uxGuideBtn';
      guideBtn.className = 'ux-guide-btn';
      guideBtn.textContent = '? 指引';
      guideBtn.setAttribute('data-ux-tip', '重看 5 步新手引导');
      guideBtn.title = '重看 5 步新手引导';
      guideBtn.addEventListener('click', () => startOnboarding(true));
      rightBar.prepend(guideBtn);
    }
  }

  /* ==================== 3. 首页「当前主线」紧凑暗漆玻璃进度条卡片 ==================== */
  let progressCardCollapsed = false;

  function isSelfEvalSubmitted(chId) {
    const st = global.DaoanAssessmentUI?.getSelfEvalStatus?.(chId);
    if (st?.submitted) return true;
    const records = global.DaoanAssessmentStore?.all?.() || [];
    return records.some(r => Number(r.chapterId) === Number(chId) && r?.reviews?.self?.status === 'submitted');
  }

  function computeChapterProgress(chId) {
    const ch = global.getChapter?.(chId);
    if (!ch) return { items: [], doneCount: 0, totalCount: 0, percent: 0, nextItem: null };
    const selfDone = isSelfEvalSubmitted(chId);

    let items;
    if (chId === 1) {
      const s = global.DaoanCh1?.getState?.() || {};
      const submitted = ch.status === 'completed' || !!s.done;
      items = [
        { label: '资质门槛（5 题）', done: submitted || !!(s.gate?.attempted || s.gatePassed || s.gateBypassed || ch.qualPassed), step: 'qual' },
        { label: '摇签读原件与归一换算', done: submitted || !!(s.id && Array.isArray(s.weighings) && s.weighings.length > 0), step: s.id ? 'translate' : 'draw' },
        { label: '听雪打坐无 AI 封签', done: submitted || !!s.sealed, step: 'meditate' },
        { label: '上传专题报告正式呈卷', done: submitted, step: 'submit' },
        { label: '完成本卷自评（15%）', done: selfDone, action: 'selfeval', requiresSubmit: !submitted }
      ];
    } else if (chId === 2) {
      const s = global.DaoanCh2?.getState?.() || {};
      const submitted = ch.status === 'completed' || !!s.submittedId;
      items = [
        { label: '资质门槛（5 题）', done: submitted || !!global.DaoanQualification?.hasSubmitted?.(2), step: 'qual' },
        { label: '四类取证与五方拼图', done: submitted || (Object.keys(s.decisions || {}).length >= 7 && [0, 1, 2, 3, 4].every(i => (s.assignments?.[i] || []).length > 0)), step: Object.keys(s.decisions || {}).length >= 7 ? 'puzzle' : 'evidence' },
        { label: '独立首判与三维析因', done: submitted || (!!s.thoughtDone && [0, 1, 2].every(i => !!(s.personAnalysis?.[i] || '').trim())), step: s.thoughtDone ? 'matrix' : 'meditate' },
        { label: '上传 PPT 与音频呈卷', done: submitted, step: 'submit' },
        { label: '完成本卷自评（15%）', done: selfDone, action: 'selfeval', requiresSubmit: !submitted }
      ];
    } else if (chId === 3) {
      const s = global.DaoanCh3?.getState?.() || {};
      const submitted = ch.status === 'completed' || !!(s.schemaVersion === 6 && s.submission);
      items = [
        { label: '资质门槛（5 题）', done: submitted || !!(s.schemaVersion === 6 && (s.gate?.attempted || s.gatePassed || s.gateBypassed)), step: 'gate' },
        { label: '上传 ADAS 思维导图', done: submitted || !!(s.schemaVersion === 6 && Array.isArray(s.files) && s.files.length > 0), step: 'upload' },
        { label: '填写心得并正式呈卷', done: submitted, step: 'upload' },
        { label: '完成本卷自评（15%）', done: selfDone, action: 'selfeval', requiresSubmit: !submitted }
      ];
    } else if (chId === 4) {
      const s = global.DaoanCh4?.getState?.() || {};
      const submitted = ch.status === 'completed' || !!s.submittedId;
      items = [
        { label: '规范研读（5 分钟 · 2 分）', done: submitted || !!s.readStandard?.completed, step: 'standard' },
        { label: '资质门槛（5 题）', done: submitted || !!global.DaoanQualification?.hasSubmitted?.(4), step: 'qualify' },
        { label: '选点建档与隐患诊断', done: submitted || !!(s.site?.location?.trim() && s.site?.standards?.trim() && s.site?.survey?.trim()), step: 'diagnosis' },
        { label: '整改处方与报告呈卷', done: submitted, step: 'prescription' },
        { label: '完成本卷自评（15%）', done: selfDone, action: 'selfeval', requiresSubmit: !submitted }
      ];
    } else if (chId === 5) {
      const s = global.DaoanCh5?.getState?.() || {};
      const submitted = ch.status === 'completed' || !!s.submission;
      const qualCount = Object.values(s.audits || {}).filter(a => a?.checked && a?.status === '入链').length;
      const hasChart = Object.keys(s.charts || {}).length > 0;
      const stepNum = Number(s.step ?? -1);
      const reachedNum = Number(s.reached ?? stepNum);
      const galleryDone = submitted || (qualCount >= 21 && hasChart) || reachedNum >= 3;
      const boardDone = submitted || ((Array.isArray(s.links) && s.links.length > 0 && !!String(s.reasoning || '').trim()) || reachedNum >= 4);
      const yoyDoneCount = Object.values(s.yoy || {}).filter(v => v && v.ok).length;
      const mistDone = submitted || (yoyDoneCount >= 4 && !!String(s.interpretation || '').trim()) || reachedNum >= 5;
      items = [
        { label: '资质门槛（5 题）', done: submitted || !!(s.gate?.attempted || s.gatePassed || s.gateBypassed || ch.qualPassed), step: 'gate' },
        { label: '案前静思独立封存', done: submitted || !!s.initialSeal, step: 'meditate' },
        { label: '21 图逐验与 Excel 绘卷', done: galleryDone, step: '2' },
        { label: '线索串联', done: boardDone, step: '3' },
        { label: '表 13 拨雾', done: mistDone, step: '4' },
        { label: '撕封定案呈卷', done: submitted, step: '5' },
        { label: '完成本卷自评（15%）', done: selfDone, action: 'selfeval', requiresSubmit: !submitted }
      ];
    } else {
      const s = global.DaoanCh6?.getState?.() || {};
      const submitted = ch.status === 'completed' || !!s.submittedId;
      items = [
        { label: '资质门槛与无 AI 首判', done: submitted || (!!global.DaoanQualification?.hasSubmitted?.(6) && !!s.meditation?.sealed), step: global.DaoanQualification?.hasSubmitted?.(6) ? 'meditate' : 'qual' },
        { label: '四色取证与国标查规', done: submitted || (['red', 'blue', 'green', 'yellow'].every(k => s.evidence?.[k]?.savedAt) && (s.citations || []).length > 0), step: 'evidence' },
        { label: '三方听证与四档裁决', done: submitted || ['M1', 'M2', 'M3'].every(m => s.verdicts?.[m]?.band && s.verdicts?.[m]?.reason?.trim()), step: (s.hearings || []).length >= 2 ? 'verdict' : 'hearing' },
        { label: '铸安魂正式呈卷', done: submitted, step: 'soul' },
        { label: '完成本卷自评（15%）', done: selfDone, action: 'selfeval', requiresSubmit: !submitted }
      ];
    }
    const doneCount = items.filter(i => i.done).length;
    const totalCount = items.length;
    const percent = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
    const nextItem = items.find(i => !i.done) || null;
    return { items, doneCount, totalCount, percent, nextItem };
  }

  function findChaptersMissingSelfEval() {
    const missing = [];
    for (const ch of (global.D?.chapters || [])) {
      if (ch.status !== 'completed') continue;
      if (!isSelfEvalSubmitted(ch.id)) missing.push(ch);
    }
    return missing;
  }

  function getCurrentMainlineChapter() {
    const recoveryId = global.DaoanChapterAccess?.getRecoveryChapterId?.();
    if (recoveryId) return global.getChapter?.(recoveryId) || null;
    return (global.D?.chapters || []).find(c => c.status !== 'locked' && c.status !== 'completed') || null;
  }

  function renderHomeMainline() {
    const stage = document.querySelector('#view-home .home-stage');
    if (!stage || !global.D?.chapters) return;
    let bar = document.getElementById('homeMainlineCard');
    if (!bar) {
      bar = document.createElement('aside');
      bar.id = 'homeMainlineCard';
      bar.className = 'ux-mainline-strip ux-progress-card';
      bar.setAttribute('aria-label', '主线进度条卡片');
      document.getElementById('homeHero').before(bar);
    }
    bar.classList.remove('ux-checklist-card');
    bar.classList.add('ux-progress-card');
    bar.classList.toggle('is-collapsed', !!progressCardCollapsed);

    const chapters = global.D.chapters || [];
    const submittedTotal = chapters.filter(c => c.status === 'completed').length;
    const recoveryId = global.DaoanChapterAccess?.getRecoveryChapterId?.();
    const pendingSelf = findChaptersMissingSelfEval();
    const selectedPendingSelf = pendingSelf.find(c => Number(c.id) === Number(global.state?.selectedChapterId)) || null;
    const nextUnfinished = getCurrentMainlineChapter();
    const targetCh = recoveryId
      ? (global.getChapter?.(recoveryId) || nextUnfinished)
      : (selectedPendingSelf || (pendingSelf.length ? pendingSelf[pendingSelf.length - 1] : null) || nextUnfinished || null);

    if (!targetCh) {
      bar.innerHTML = `
        <header class="ux-pg-head">
          <div class="ux-pg-head-left">
            <strong class="ux-pg-title">六卷修习圆满</strong>
          </div>
          <div class="ux-pg-head-right">
            <span class="ux-pg-ratio is-done tabular">100%</span>
            <button type="button" class="ux-pg-toggle" data-mc-toggle aria-expanded="${!progressCardCollapsed}" title="${progressCardCollapsed ? '展开进度卡' : '收起进度卡'}">${progressCardCollapsed ? '展开 ▾' : '收起 ▴'}</button>
          </div>
        </header>
        <div class="ux-pg-body">
          <div class="ux-pg-track" role="progressbar" aria-valuenow="100" aria-valuemin="0" aria-valuemax="100" aria-label="全课程已完成">
            <div class="ux-pg-fill is-done" style="width:100%"></div>
          </div>
          <div class="ux-pg-meta">
            <span class="ux-pg-course tabular">全课程总进度：已呈卷 ${submittedTotal} / 6 卷</span>
          </div>
          <div class="ux-pg-task is-done">
            <span class="ux-pg-task-label">当前状态：</span>
            <strong class="ux-pg-task-name">全部六卷呈卷与 15% 自评已完成</strong>
          </div>
          <div class="ux-pg-foot">
            <button type="button" class="ux-pg-cta" data-mc-view="xiuyang">查看四方成绩 →</button>
          </div>
        </div>`;
      return;
    }

    const prog = computeChapterProgress(targetCh.id);
    const viewingOther = Number(global.state?.selectedChapterId) !== Number(targetCh.id);
    const nextItem = prog.nextItem;
    const isSelfEvalTask = !!(nextItem && nextItem.action === 'selfeval' && !nextItem.requiresSubmit);
    const isChapterDone = prog.doneCount >= prog.totalCount;
    const curStepNum = Math.min(prog.totalCount, prog.doneCount + 1);
    const ratioText = isChapterDone ? '100%' : `步骤 ${curStepNum} / ${prog.totalCount}`;
    const taskName = nextItem ? nextItem.label : '本卷全部任务已完成';
    const ctaText = isSelfEvalTask
      ? '去完成本卷自评 →'
      : (prog.doneCount === 0 ? `进入${targetCh.vol} →` : '继续当前任务 →');
    const ctaAttrs = isSelfEvalTask
      ? `data-mc-selfeval-modal="${targetCh.id}"`
      : `data-mc-chapter="${targetCh.id}" data-mc-step="${esc(prog.doneCount === 0 ? 'brief' : (nextItem?.step || 'brief'))}"`;

    bar.innerHTML = `
      <header class="ux-pg-head">
        <div class="ux-pg-head-left">
          <strong class="ux-pg-title">${esc(targetCh.vol)} · ${esc(targetCh.title)}</strong>
          ${recoveryId ? '<span class="ux-pg-lock-pill">待封签</span>' : ''}
        </div>
        <div class="ux-pg-head-right">
          <span class="ux-pg-ratio ${isChapterDone ? 'is-done' : ''} tabular">${esc(ratioText)}</span>
          <button type="button" class="ux-pg-toggle" data-mc-toggle aria-expanded="${!progressCardCollapsed}" title="${progressCardCollapsed ? '展开进度卡' : '收起进度卡'}">${progressCardCollapsed ? '展开 ▾' : '收起 ▴'}</button>
        </div>
      </header>
      <div class="ux-pg-body">
        <div class="ux-pg-bar-wrap">
          <div class="ux-pg-track" role="progressbar" aria-valuenow="${prog.percent}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(targetCh.vol)}当前进度 ${prog.percent}%">
            <div class="ux-pg-fill ${isChapterDone ? 'is-done' : ''}" style="width:${Math.max(prog.percent, prog.doneCount > 0 ? 12 : 4)}%"></div>
          </div>
          <div class="ux-pg-meta">
            <span class="ux-pg-course tabular">全课程已呈卷 ${submittedTotal} / 6 卷</span>
            <span class="ux-pg-pct tabular">本卷进度 ${prog.percent}%</span>
          </div>
        </div>
        <div class="ux-pg-task ${isSelfEvalTask ? 'is-selfeval' : ''}">
          <span class="ux-pg-task-dot" aria-hidden="true"></span>
          <span class="ux-pg-task-label">当前任务：</span>
          <strong class="ux-pg-task-name">${esc(taskName)}</strong>
        </div>
        <div class="ux-pg-foot">
          <button type="button" class="ux-pg-cta" ${ctaAttrs}>${esc(ctaText)}</button>
          ${viewingOther ? `<button type="button" class="ux-pg-back" data-mc-focus="${targetCh.id}">回到主线</button>` : ''}
        </div>
      </div>`;
  }

  function bindMainlineDelegation() {
    document.addEventListener('click', e => {
      const btn = e.target?.closest?.('[data-mc-toggle], [data-mc-chapter], [data-mc-selfeval], [data-mc-selfeval-modal], [data-mc-view], [data-mc-focus]');
      if (!btn) return;
      if (btn.hasAttribute('data-mc-toggle')) {
        progressCardCollapsed = !progressCardCollapsed;
        renderHomeMainline();
        global.playSfx?.('playNavClick');
        return;
      }
      if (btn.hasAttribute('data-mc-focus')) {
        const fid = Number(btn.getAttribute('data-mc-focus'));
        if ([1, 2, 3, 4, 5, 6].includes(fid) && global.state) {
          global.state.selectedChapterId = fid;
          global.renderHome?.();
          global.playSfx?.('playNavClick');
        }
        return;
      }
      if (btn.hasAttribute('data-mc-selfeval-modal')) {
        const cid = Number(btn.getAttribute('data-mc-selfeval-modal'));
        if (global.DaoanOpenSelfEvalModal) global.DaoanOpenSelfEvalModal(cid, '', { auto: false });
        else global.DaoanOpenSelfEval?.(cid);
        return;
      }
      if (btn.hasAttribute('data-mc-selfeval')) {
        global.DaoanOpenSelfEval?.(Number(btn.getAttribute('data-mc-selfeval')));
        return;
      }
      if (btn.hasAttribute('data-mc-view')) {
        global.openView?.(btn.getAttribute('data-mc-view'));
        return;
      }
      const cid = Number(btn.getAttribute('data-mc-chapter'));
      const step = btn.getAttribute('data-mc-step') || 'brief';
      if ([1, 2, 3, 4, 5, 6].includes(cid)) global.openProject?.(cid, step);
    });
  }

  /* ==================== 4. 关内去重步骤说明 + 轻量行内缺项定位 + 上传进度条 ==================== */
  function renderStepLeadHtml(lead) {
    return lead ? `<p class="ux-step-lead-plain">${esc(lead)}</p>` : '';
  }

  function renderMissingPanelHtml(items, opts = {}) {
    if (!items || !items.length) return '';
    const circled = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨'];
    const summaryText = opts.heading || `尚缺 ${items.length} 项未完成`;
    const openAttr = opts.open ? 'open' : '';
    return `<details class="ux-missing-inline" ${openAttr} data-ux-missing-bar>
      <summary class="ux-missing-summary">
        <span class="ux-missing-dot" aria-hidden="true"></span>
        <span>${esc(summaryText)}</span>
        <span class="ux-missing-toggle">查看定位</span>
      </summary>
      <div class="ux-missing-list" role="region" aria-label="未完成缺项定位清单">
        ${items.map((it, i) => `<button type="button" class="ux-missing-item" data-ux-locate-idx="${i}" data-ux-locate-step="${esc(it.step || '')}" data-ux-locate-sel="${esc(it.selector || '')}" data-ux-locate-extra="${esc(it.extra || '')}">
          <span>${circled[i] || (i + 1) + '.'} ${esc(it.label)}</span>
          <span class="ux-missing-item-go">定位 →</span>
        </button>`).join('')}
      </div>
    </details>`;
  }

  function revealMissingPanel(root = document) {
    const bar = root.querySelector('[data-ux-missing-bar]');
    if (!bar) return false;
    bar.open = true;
    flashTarget(bar, root);
    return true;
  }

  function flashTarget(selectorOrEl, doc = document) {
    const el = typeof selectorOrEl === 'string' ? doc.querySelector(selectorOrEl) : selectorOrEl;
    if (!el) return false;
    try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) { el.scrollIntoView(); }
    el.classList.remove('ux-locate-flash');
    void el.offsetWidth;
    el.classList.add('ux-locate-flash');
    if (typeof el.focus === 'function' && /INPUT|TEXTAREA|SELECT|BUTTON/.test(el.tagName)) {
      try { el.focus({ preventScroll: true }); } catch (_) {}
    }
    setTimeout(() => el.classList.remove('ux-locate-flash'), 2900);
    return true;
  }

  function formatMb(bytes) {
    const n = Number(bytes) || 0;
    return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  }

  function renderUploadProgressHtml(progress) {
    if (!progress || !progress.active) return '';
    const pct = Math.max(0, Math.min(100, Math.round(Number(progress.percent) || 0)));
    const fileLabel = progress.fileName ? `正在上传：${progress.fileName}` : '正在上传文件…';
    const seqLabel = progress.count > 1 ? `（第 ${progress.index}/${progress.count} 份）` : '';
    return `<div class="ux-upload-progress" role="status" aria-live="polite" data-ux-upload-progress>
      <div class="ux-up-row">
        <span>${esc(fileLabel)}${esc(seqLabel)}</span>
        <span class="ux-up-pct">${pct}% · ${esc(formatMb(progress.loaded))} / ${esc(formatMb(progress.total))}</span>
      </div>
      <div class="ux-up-track"><div class="ux-up-bar" style="width:${pct}%"></div></div>
      <div class="ux-up-warn">大文件上传中，请勿关闭或刷新页面……</div>
    </div>`;
  }

  /* ==================== 5. 首次进入 5 步实景交互引导（真点击推进 · 绝不黑盒瞬移） ==================== */
  const ONBOARD_STEPS = [
    {
      view: 'home',
      selectors: ['#homeMainlineCard', '.ux-progress-card'],
      title: '① 主线进度条卡片',
      desc: '看这里一眼掌握当前主线章节的推进进度与所在任务，点击底部主按钮即可直接续做当前任务或一键进入本卷 15% 自评；点右上角可随时收起欣赏山水全图。',
      nextLabel: '下一步'
    },
    {
      view: 'home',
      selectors: ['#homePins .shrine-pin.selected', '#homePins .shrine-pin'],
      title: '② 六卷山水地图',
      desc: '地图上的 6 座土地庙对应六大交通安全实战项目：单击节点预览本卷简介，双击节点（或点右侧主按钮）直接进入该卷开始修行。',
      nextLabel: '下一步'
    },
    {
      view: 'home',
      selectors: ['.topbar .nav-tab[data-tab="xiuyang"]'],
      interactive: true,
      title: '③ 先点击顶栏「修养」',
      desc: '想查看本卷 15% 自评与全部总评成绩，先亲手点击上方高亮的「修养」按钮进入修养页面。',
      nextLabel: '点此进入修养'
    },
    {
      view: 'xiuyang-default',
      selectors: ['#xiuyangBody .ink-list-btn[data-xiuyang-tab="eval"]'],
      interactive: true,
      title: '④ 再点击「四方评价与画像」',
      desc: '现在你已进入「修养」页面，接着亲手点击高亮的「四方评价与画像」页签，进入 15% 自评与四方总评中心。',
      nextLabel: '打开四方评价'
    },
    {
      view: 'xiuyang-eval',
      selectors: [
        '#assessmentStudentHost .as-seat-card[data-as-role="self"]',
        '#assessmentStudentHost #asWorkspaceCard',
        '#assessmentStudentHost .as-empty-card',
        '#assessmentStudentHost .as-workbench',
        '#assessmentStudentHost'
      ],
      title: '⑤ 这里就是 15% 正式自评区',
      desc: '每做完一卷呈卷后，章末会自动弹出本卷自评窗口；平时也可以随时按刚才的路径（顶栏「修养」→「四方评价与画像」）回来填写或查看全部成绩。',
      nextLabel: '完成指引'
    }
  ];

  let onboardIdx = -1;
  let onboardEls = null;
  let onboardRepositionTimer = null;
  let onboardElevatedEl = null;
  let onboardTargetClickCleanup = null;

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
  function clearOnboardTimers() {
    if (onboardRepositionTimer) {
      clearTimeout(onboardRepositionTimer);
      onboardRepositionTimer = null;
    }
  }
  function clearOnboardInteractive() {
    if (onboardTargetClickCleanup) {
      onboardTargetClickCleanup();
      onboardTargetClickCleanup = null;
    }
    if (onboardElevatedEl) {
      onboardElevatedEl.classList.remove('ux-ob-elevated');
      onboardElevatedEl = null;
    }
  }
  function ensureOnboardView(stepView) {
    if (stepView === 'home') {
      if (global.state?.view !== 'home') {
        global.openView?.('home', { leaveProject: true, silent: true });
      }
      return;
    }
    if (stepView === 'xiuyang-default') {
      if (global.state) {
        if (!global.state.xiuyangTab || global.state.xiuyangTab === 'eval') {
          global.state.xiuyangTab = 'roots';
        }
      }
      if (global.state?.view !== 'xiuyang') {
        global.openView?.('xiuyang', { leaveProject: true, silent: true });
      } else {
        global.renderXiuyang?.();
      }
      return;
    }
    if (stepView === 'xiuyang-eval') {
      if (global.state) {
        global.state.xiuyangTab = 'eval';
        if (![1, 2, 3, 4, 5, 6].includes(Number(global.state.evalChapterId))) {
          global.state.evalChapterId = Number(global.state.selectedChapterId) || 1;
        }
      }
      if (global.state?.view !== 'xiuyang') {
        global.openView?.('xiuyang', { leaveProject: true, silent: true });
      } else {
        global.renderXiuyang?.();
      }
    }
  }
  function resolveOnboardTarget(step) {
    const list = Array.isArray(step.selectors) ? step.selectors : [step.selector];
    for (const sel of list) {
      if (!sel) continue;
      const el = document.querySelector(sel);
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return el;
      }
    }
    return null;
  }
  function closeOnboarding(markDone = true, restoreHome = true) {
    clearOnboardTimers();
    clearOnboardInteractive();
    if (markDone) markOnboardingSeen();
    const shouldReturnHome = restoreHome && (global.state?.view === 'xiuyang' || (onboardIdx >= 0 && ONBOARD_STEPS[onboardIdx]?.view !== 'home'));
    onboardIdx = -1;
    if (onboardEls) {
      onboardEls.backdrop.remove();
      onboardEls.ring.remove();
      onboardEls.card.remove();
      onboardEls = null;
    }
    window.removeEventListener('resize', positionOnboarding);
    document.removeEventListener('keydown', onOnboardKeydown, true);
    if (shouldReturnHome) {
      global.openView?.('home', { leaveProject: true, silent: true });
    }
  }
  function onOnboardKeydown(e) {
    if (e.key === 'Escape') { e.preventDefault(); closeOnboarding(true, true); }
  }
  function bindInteractiveTarget(stepIdx, target) {
    clearOnboardInteractive();
    const step = ONBOARD_STEPS[stepIdx];
    if (!step?.interactive || !target) return;
    target.classList.add('ux-ob-elevated');
    onboardElevatedEl = target;
    const onDocClick = (e) => {
      if (onboardIdx !== stepIdx) return;
      const curTarget = resolveOnboardTarget(step) || target;
      if (!curTarget || !(e.target === curTarget || curTarget.contains(e.target))) return;
      clearOnboardInteractive();
      setTimeout(() => {
        if (onboardIdx === stepIdx) {
          onboardIdx = stepIdx + 1;
          renderOnboardingStep();
        }
      }, 60);
    };
    document.addEventListener('click', onDocClick, true);
    onboardTargetClickCleanup = () => document.removeEventListener('click', onDocClick, true);
  }
  function positionOnboarding() {
    if (onboardIdx < 0 || !onboardEls) return;
    const step = ONBOARD_STEPS[onboardIdx];
    const target = resolveOnboardTarget(step);
    const { ring, card, backdrop } = onboardEls;
    backdrop.classList.toggle('is-pass-through', !!step.interactive);
    const vw = window.innerWidth, vh = window.innerHeight;
    if (target) {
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

      const cw = Math.min(368, vw - 24);
      const ch = card.offsetHeight || 184;
      const topSafe = 72;
      let cl = left;
      let ct = top + height + 14;
      if (ct + ch > vh - 12) ct = top - ch - 14;
      if (ct < topSafe) {
        ct = Math.max(topSafe, Math.min(vh - ch - 12, top));
        if (left + width + 14 + cw <= vw - 12) cl = left + width + 14;
        else if (left - cw - 14 >= 12) cl = left - cw - 14;
        else ct = Math.max(topSafe, Math.min(vh - ch - 12, top + height + 14));
      }
      cl = Math.max(12, Math.min(vw - cw - 12, cl));
      ct = Math.max(topSafe, Math.min(vh - ch - 12, ct));
      card.style.left = Math.round(cl) + 'px';
      card.style.top = Math.round(ct) + 'px';
      if (step.interactive && onboardElevatedEl !== target) {
        bindInteractiveTarget(onboardIdx, target);
      }
    } else {
      ring.style.display = 'none';
      const cw = Math.min(352, vw - 24);
      card.style.left = Math.round((vw - cw) / 2) + 'px';
      card.style.top = Math.round(Math.max(80, (vh - 180) / 2)) + 'px';
    }
  }
  function scheduleEvalReposition(stepIdx, attempt = 0) {
    clearOnboardTimers();
    if (onboardIdx !== stepIdx || !onboardEls) return;
    const step = ONBOARD_STEPS[stepIdx];
    const hasSpecific = !!(
      document.querySelector('#assessmentStudentHost .as-seat-card[data-as-role="self"]') ||
      document.querySelector('#assessmentStudentHost .as-empty-card')
    );
    positionOnboarding();
    if (!hasSpecific && attempt < 16) {
      onboardRepositionTimer = setTimeout(() => scheduleEvalReposition(stepIdx, attempt + 1), 80);
    } else if (hasSpecific) {
      const target = resolveOnboardTarget(step);
      if (target) {
        const rect = target.getBoundingClientRect();
        if (rect.top < 72 || rect.bottom > window.innerHeight - 24) {
          try { target.scrollIntoView({ behavior: 'instant', block: 'center' }); } catch (_) { target.scrollIntoView(); }
        }
      }
      requestAnimationFrame(positionOnboarding);
    }
  }
  function renderOnboardingStep() {
    clearOnboardTimers();
    clearOnboardInteractive();
    if (onboardIdx < 0 || onboardIdx >= ONBOARD_STEPS.length) { closeOnboarding(true, true); return; }
    const step = ONBOARD_STEPS[onboardIdx];
    ensureOnboardView(step.view);
    const total = ONBOARD_STEPS.length;
    const isLast = onboardIdx === total - 1;
    onboardEls.card.innerHTML = `
      <div class="ux-ob-head">
        <span class="ux-ob-step">新手指引 · ${onboardIdx + 1} / ${total}</span>
        <button type="button" class="ux-ob-skip" data-ob="skip">跳过</button>
      </div>
      <div class="ux-ob-body">
        <div class="ux-ob-title">${esc(step.title)}</div>
        <p class="ux-ob-desc">${esc(step.desc)}</p>
      </div>
      <div class="ux-ob-foot">
        <div class="ux-ob-dots" aria-hidden="true">
          ${ONBOARD_STEPS.map((_, i) => `<span class="ux-ob-dot ${i === onboardIdx ? 'is-active' : ''}"></span>`).join('')}
        </div>
        <div class="ux-ob-btns">
          ${onboardIdx > 0 ? '<button type="button" class="ux-ob-btn" data-ob="prev">上一步</button>' : ''}
          <button type="button" class="ux-ob-btn is-primary" data-ob="next">${esc(step.nextLabel || (isLast ? '完成指引' : '下一步'))}</button>
        </div>
      </div>`;
    if (step.view === 'xiuyang-eval') {
      scheduleEvalReposition(onboardIdx, 0);
    } else {
      positionOnboarding();
      requestAnimationFrame(positionOnboarding);
    }
  }
  function startOnboarding(force = false) {
    if (!force) {
      if (global.DaoanReview?.active || global.__DAOAN_AUTH__?.mode !== 'student' || hasSeenOnboarding()) return;
      if (new URLSearchParams(location.search).has('chapter') || new URLSearchParams(location.search).get('assessment') === '1') return;
    }
    if (global.state?.view !== 'home') global.openView?.('home', { leaveProject: true, silent: true });
    closeOnboarding(false, false);
    const backdrop = document.createElement('div');
    backdrop.className = 'ux-onboard-backdrop';
    backdrop.addEventListener('click', () => {
      if (!ONBOARD_STEPS[onboardIdx]?.interactive) closeOnboarding(true, true);
    });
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
      if (act === 'skip') closeOnboarding(true, true);
      else if (act === 'prev') { onboardIdx = Math.max(0, onboardIdx - 1); renderOnboardingStep(); }
      else if (act === 'next') {
        if (onboardIdx >= ONBOARD_STEPS.length - 1) { closeOnboarding(true, true); return; }
        const curStep = ONBOARD_STEPS[onboardIdx];
        if (curStep?.interactive) {
          const target = resolveOnboardTarget(curStep);
          if (target) { target.click(); return; }
        }
        onboardIdx += 1;
        renderOnboardingStep();
      }
    });
    document.body.append(backdrop, ring, card);
    onboardEls = { backdrop, ring, card };
    onboardIdx = 0;
    window.addEventListener('resize', positionOnboarding);
    document.addEventListener('keydown', onOnboardKeydown, true);
    renderOnboardingStep();
  }

  function initClarity() {
    enhanceTopbar();
    bindGlobalTooltips();
    bindMainlineDelegation();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initClarity, { once: true });
  else initClarity();

  global.DaoanClarity = {
    getCurrentMainlineChapter,
    renderHomeMainline,
    enhanceTopbar,
    hideTip,
    renderStepLeadHtml,
    renderMissingPanelHtml,
    revealMissingPanel,
    renderUploadProgressHtml,
    flashTarget,
    formatMb,
    startOnboarding,
    closeOnboarding,
    hasSeenOnboarding
  };
})(window);
