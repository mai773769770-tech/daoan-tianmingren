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
      guideBtn.setAttribute('data-ux-tip', '重看 4 步新手引导');
      guideBtn.title = '重看 4 步新手引导';
      guideBtn.addEventListener('click', () => startOnboarding(true));
      rightBar.prepend(guideBtn);
    }
  }

  /* ==================== 3. 首页轻量化「当前主线引导条」（绝不与右侧主按钮打架） ==================== */
  function computeChapterChecklist(chId) {
    const ch = global.getChapter?.(chId);
    if (!ch) return { items: [], doneCount: 0, totalCount: 0, nextStep: 'brief', nextLabel: '进入本卷' };

    if (chId === 1) {
      const s = global.DaoanCh1?.getState?.() || {};
      const items = [
        { label: '5 题资质门槛', done: !!(s.gate?.attempted || s.gatePassed || s.gateBypassed || ch.qualPassed), step: 'qual' },
        { label: '摇签领国与核验', done: !!(s.id || (Array.isArray(s.weighings) && s.weighings.length > 0)), step: 'draw' },
        { label: '打坐静思封签', done: !!s.sealed, step: 'meditate' },
        { label: '上传专题报告', done: !!s.done, step: 'submit' }
      ];
      const next = items.find(i => !i.done) || items[items.length - 1];
      return { items, doneCount: items.filter(i => i.done).length, totalCount: items.length, nextStep: next.step, nextLabel: next.label };
    }
    if (chId === 2) {
      const s = global.DaoanCh2?.getState?.() || {};
      const items = [
        { label: '5 题资质门槛', done: !!global.DaoanQualification?.hasSubmitted?.(2), step: 'qual' },
        { label: '四类取证与拼图', done: Object.keys(s.decisions || {}).length >= 7 && [0, 1, 2, 3, 4].every(i => (s.assignments?.[i] || []).length > 0), step: Object.keys(s.decisions || {}).length >= 7 ? 'puzzle' : 'evidence' },
        { label: '独立首判', done: !!s.thoughtDone, step: 'meditate' },
        { label: 'PPT 与音频呈卷', done: !!s.submittedId, step: 'submit' }
      ];
      const next = items.find(i => !i.done) || items[items.length - 1];
      return { items, doneCount: items.filter(i => i.done).length, totalCount: items.length, nextStep: next.step, nextLabel: next.label };
    }
    if (chId === 3) {
      const s = global.DaoanCh3?.getState?.() || {};
      const items = [
        { label: '5 题 ADAS 门槛', done: !!(s.schemaVersion === 6 && (s.gate?.attempted || s.gatePassed || s.gateBypassed)), step: 'gate' },
        { label: '上传思维导图', done: !!(s.schemaVersion === 6 && Array.isArray(s.files) && s.files.length > 0), step: 'upload' },
        { label: '反思并呈卷', done: !!(s.schemaVersion === 6 && s.submission), step: 'upload' }
      ];
      const next = items.find(i => !i.done) || items[items.length - 1];
      return { items, doneCount: items.filter(i => i.done).length, totalCount: items.length, nextStep: next.step, nextLabel: next.label };
    }
    if (chId === 4) {
      const s = global.DaoanCh4?.getState?.() || {};
      const items = [
        { label: '门槛与规范阅读', done: !!global.DaoanQualification?.hasSubmitted?.(4), step: 'qualify' },
        { label: '选点与隐患诊断', done: !!(s.site?.location?.trim() && s.site?.standards?.trim() && s.site?.survey?.trim()), step: 'diagnosis' },
        { label: '整改处方与报告', done: !!s.submittedId, step: 'prescription' }
      ];
      const next = items.find(i => !i.done) || items[items.length - 1];
      return { items, doneCount: items.filter(i => i.done).length, totalCount: items.length, nextStep: next.step, nextLabel: next.label };
    }
    if (chId === 5) {
      const s = global.DaoanCh5?.getState?.() || {};
      const items = [
        { label: '5 题资质门槛', done: !!(s.gate?.attempted || s.gatePassed || s.gateBypassed || ch.qualPassed), step: 'gate' },
        { label: '案前静思封存', done: !!s.initialSeal, step: 'meditate' },
        { label: '21 表验印与表 13', done: Object.keys(s.audits || {}).length >= 21 || !!s.submission, step: '2' },
        { label: '定案复盘呈卷', done: !!s.submission, step: '5' }
      ];
      const next = items.find(i => !i.done) || items[items.length - 1];
      return { items, doneCount: items.filter(i => i.done).length, totalCount: items.length, nextStep: next.step, nextLabel: next.label };
    }
    const s = global.DaoanCh6?.getState?.() || {};
    const items = [
      { label: '门槛与独立首判', done: !!global.DaoanQualification?.hasSubmitted?.(6) && !!s.meditation?.sealed, step: global.DaoanQualification?.hasSubmitted?.(6) ? 'meditate' : 'qual' },
      { label: '四色取证与查规', done: ['red', 'blue', 'green', 'yellow'].every(k => s.evidence?.[k]?.savedAt) && (s.citations || []).length > 0, step: 'evidence' },
      { label: '听证与四档裁决', done: ['M1', 'M2', 'M3'].every(m => s.verdicts?.[m]?.band && s.verdicts?.[m]?.reason?.trim()), step: (s.hearings || []).length >= 2 ? 'verdict' : 'hearing' },
      { label: '铸安魂呈卷', done: !!s.submittedId, step: 'soul' }
    ];
    const next = items.find(i => !i.done) || items[items.length - 1];
    return { items, doneCount: items.filter(i => i.done).length, totalCount: items.length, nextStep: next.step, nextLabel: next.label };
  }

  function findChaptersMissingSelfEval() {
    const missing = [];
    const records = global.DaoanAssessmentStore?.all?.() || [];
    for (const ch of (global.D?.chapters || [])) {
      if (ch.status !== 'completed') continue;
      const hasSelf = records.some(r => Number(r.chapterId) === Number(ch.id) && r?.reviews?.self?.status === 'submitted');
      if (!hasSelf) missing.push(ch);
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
      bar.className = 'ux-mainline-strip';
      bar.setAttribute('aria-label', '当前主线进度');
      document.getElementById('homeHero').before(bar);
    }

    const recoveryId = global.DaoanChapterAccess?.getRecoveryChapterId?.();
    const targetCh = getCurrentMainlineChapter();

    if (!targetCh) {
      const pendingSelf = findChaptersMissingSelfEval();
      if (pendingSelf.length > 0) {
        const firstCh = pendingSelf[0];
        bar.innerHTML = `
          <div class="ux-ms-top">
            <span class="ux-ms-label">卷末自评待补全</span>
            <span class="ux-ms-ratio">待评 ${pendingSelf.length} 卷</span>
          </div>
          <div class="ux-ms-row">
            <span class="ux-ms-title">六卷已呈卷</span>
            <button type="button" class="ux-ms-link" data-mc-selfeval="${firstCh.id}">去补全${esc(firstCh.vol)}自评 →</button>
          </div>`;
      } else {
        bar.innerHTML = `
          <div class="ux-ms-top">
            <span class="ux-ms-label">修习圆满</span>
            <span class="ux-ms-ratio">6 / 6 卷</span>
          </div>
          <div class="ux-ms-row">
            <span class="ux-ms-title">全部呈卷与自评已完成</span>
            <button type="button" class="ux-ms-link" data-mc-view="xiuyang">查看成绩 →</button>
          </div>`;
      }
      return;
    }

    const checklist = computeChapterChecklist(targetCh.id);
    const pendingItems = checklist.items.filter(i => !i.done);
    const shownTodos = pendingItems.slice(0, 2);
    const viewingOther = Number(global.state?.selectedChapterId) !== Number(targetCh.id);

    bar.innerHTML = `
      <div class="ux-ms-top">
        <span class="ux-ms-label">${recoveryId ? '独立环节待封签' : '当前主线'}</span>
        <span class="ux-ms-ratio">${checklist.doneCount} / ${checklist.totalCount}</span>
      </div>
      <div class="ux-ms-row">
        <strong class="ux-ms-title">${esc(targetCh.vol)}《${esc(targetCh.title)}》</strong>
        ${viewingOther ? `<button type="button" class="ux-ms-link" data-mc-focus="${targetCh.id}">回到主线 →</button>` : ''}
      </div>
      ${shownTodos.length ? `<div class="ux-ms-todos" aria-label="本卷待办">
        ${shownTodos.map((item, idx) => `<button type="button" class="ux-ms-todo" data-mc-chapter="${targetCh.id}" data-mc-step="${esc(item.step)}" title="直达：${esc(item.label)}">${idx === 0 ? '待办：' : '· '}${esc(item.label)}</button>`).join('')}
        ${pendingItems.length > 2 ? `<span class="ux-ms-more">等 ${pendingItems.length} 项</span>` : ''}
      </div>` : ''}`;
  }

  function bindMainlineDelegation() {
    document.addEventListener('click', e => {
      const btn = e.target?.closest?.('[data-mc-chapter], [data-mc-selfeval], [data-mc-view], [data-mc-focus]');
      if (!btn) return;
      if (btn.hasAttribute('data-mc-focus')) {
        const fid = Number(btn.getAttribute('data-mc-focus'));
        if ([1, 2, 3, 4, 5, 6].includes(fid) && global.state) {
          global.state.selectedChapterId = fid;
          global.renderHome?.();
          global.playSfx?.('playNavClick');
        }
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

  /* ==================== 5. 首次进入 4 步轻气泡引导 ==================== */
  const ONBOARD_STEPS = [
    { selector: '#uxMainlineStrip, .ux-mainline-strip', title: '① 主线与进关', desc: '看这里掌握当前进度与待办；每卷先答 5 道资质门槛题（3/5 解锁 AI），上传成果最大支持 200 MB，打坐环节禁用 AI 须独立封签。' },
    { selector: '#homePins .shrine-pin.selected, #homePins .shrine-pin', title: '② 六卷地图与双击进关', desc: '单击地图卷节点可预览本卷简介，双击节点（或点右侧主按钮）直接进入该卷开始修行。' },
    { selector: '.topbar .nav-tab[data-tab="xiuyang"]', title: '③ 呈卷后务必去「修养」自评（15%）', desc: '每卷呈卷后，一定要进「修养 → 四方评价与画像」完成本卷自评（占总评 15%，AI 40% + 教师 30% + 行业 15% + 自评 15%），并查看 AI 循证反馈与个人画像。' },
    { selector: '.topbar .nav-tab[data-tab="faqi"]', title: '④ 老猴子 AI 与随身资料库', desc: '顶栏「法器 / 材料」及关内右上角「行囊」与右下角老猴子头像，可随时查 46 份原版报告、国标与交警原表，过门槛即可让老猴子帮翻译、辨口径、理思路。' }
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
    if (e.key === 'Escape') { e.preventDefault(); closeOnboarding(true); }
  }
  function positionOnboarding() {
    if (onboardIdx < 0 || !onboardEls) return;
    const step = ONBOARD_STEPS[onboardIdx];
    const target = document.querySelector(step.selector);
    const { ring, card } = onboardEls;
    const vw = window.innerWidth, vh = window.innerHeight;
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

      const cw = Math.min(352, vw - 24);
      const ch = card.offsetHeight || 176;
      const topSafe = 68;
      let cl = left;
      let ct = top + height + 12;
      if (ct + ch > vh - 12) ct = top - ch - 12;
      if (ct < topSafe) {
        ct = Math.max(topSafe, Math.min(vh - ch - 12, top));
        if (left + width + 12 + cw <= vw - 12) cl = left + width + 12;
        else if (left - cw - 12 >= 12) cl = left - cw - 12;
        else ct = Math.max(topSafe, top + height + 12);
      }
      cl = Math.max(12, Math.min(vw - cw - 12, cl));
      ct = Math.max(topSafe, Math.min(vh - ch - 12, ct));
      card.style.left = Math.round(cl) + 'px';
      card.style.top = Math.round(ct) + 'px';
    } else {
      ring.style.display = 'none';
      const cw = Math.min(336, vw - 24);
      card.style.left = Math.round((vw - cw) / 2) + 'px';
      card.style.top = Math.round(Math.max(80, (vh - 180) / 2)) + 'px';
    }
  }
  function renderOnboardingStep() {
    if (onboardIdx < 0 || onboardIdx >= ONBOARD_STEPS.length) { closeOnboarding(true); return; }
    const step = ONBOARD_STEPS[onboardIdx];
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
          <button type="button" class="ux-ob-btn is-primary" data-ob="next">${isLast ? '开始修习' : '下一步'}</button>
        </div>
      </div>`;
    positionOnboarding();
  }
  function startOnboarding(force = false) {
    if (!force) {
      if (global.DaoanReview?.active || global.__DAOAN_AUTH__?.mode !== 'student' || hasSeenOnboarding()) return;
      if (new URLSearchParams(location.search).has('chapter') || new URLSearchParams(location.search).get('assessment') === '1') return;
    }
    if (global.state?.view !== 'home') global.openView?.('home', { leaveProject: true });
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
