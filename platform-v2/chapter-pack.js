/* 松烟墨帘随身行囊 · independent chapter shell. No chapter DOM is replaced. */
(function (global) {
  'use strict';
  const tools = [
    ['map', '地图', '六卷切换', '<path d="M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16M5 13l2-3m4 1 2 2m4-3 2-2"/>', '查看六卷总进度并随时切换已解锁关卡'],
    ['faqi', '法器', '老猴子AI', '<path d="M8 4h8l2 4-3 4 2 7H7l2-7-3-4zM8 8h8M9 12h6M10 4V2m4 2V2"/>', '老猴子 AI 助手（DeepSeek，过本卷 5 题门槛解锁）'],
    ['cailiao', '典籍', '文献资料库', '<path d="M4 4h7l1 2 1-2h7v15h-7l-1 2-1-2H4zM12 6v15M7 8h2m6 0h2M7 12h2m6 0h2"/>', '原始文献、46 份真实国际报告与项目任务书资料库'],
    ['zhuangbei', '装备', '国标规范', '<path d="M4 18.5 18.5 4l1.8 1.8L5.8 20.3zM9.5 13l1.6 1.6m1.4-4.6 1.6 1.6m1.4-4.6 1.6 1.6M5 5.5h5.5V11"/>', '国家标准条款摘录与安全审计工具尺'],
    ['yingshentu', '影神图', '数据图鉴', '<rect x="4" y="4.5" width="16" height="15" rx="1"/><path d="m4.5 15.5 4.2-4.2 3.2 2.8 3.6-4.4 4 4.8"/><circle cx="9" cy="8" r="1"/>', '角色与 21 张事故统计表知识点图鉴'],
    ['xiuyang', '修养', '成长与自评', '<circle cx="12" cy="12" r="8"/><path d="m12 5.5 2.3 4.3 4.2 2.2-4.2 2.2-2.3 4.3-2.3-4.3L5.5 12l4.2-2.2z"/>', '查看学习成长轨迹、六根进度与卷末自评'],
    ['gongji', '功绩', '我的成绩', '<path d="M6 3h12v8a6 6 0 0 1-12 0zM9 21h6M12 17v4M6 5H3v4l4 3m11-7h3v4l-4 3"/>', '查看四方评分（AI/教师/行业/自评）与结算'],
    ['shezhi', '设置', '音效与账号', '<circle cx="12" cy="12" r="3.4"/><path d="M12 3.5v2.4m0 12.2v2.4M3.5 12h2.4m12.2 0h2.4M6 6l1.7 1.7m8.6 8.6L18 18m0-12-1.7 1.7m-8.6 8.6L6 18"/>', '管理动效、交互提示音、同步与账号']
  ];
  const svg = path => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  let current = null;
  function mount(options = {}) {
    // One active chapter shell per document; remounting cleans up listeners.
    current?.destroy();
    const config = { ...options };
    const root = document.createElement('div');
    root.className = 'daoan-chapter-pack';
    root.hidden = true;
    root.innerHTML = `
      <header class="dcp-topbar">
        <div class="dcp-brand"><span class="dcp-brand-seal">道安<br>天命</span><span class="dcp-chapter-title"></span><span class="dcp-noai-tag" hidden>独立思考 · 严禁使用 AI</span><span class="dcp-gate-tag" hidden>门槛未启 · 法器锁定</span></div>
        <nav class="dcp-jade-rail" aria-label="章节进度玉珠"></nav>
        <div class="dcp-top-right"><button type="button" class="dcp-pouch" aria-expanded="false" aria-controls="daoan-pack-curtain" data-ux-tip="点击打开随身行囊（查资料 · 问AI · 看进度 · 按 Tab 也可开关）" title="点击打开随身行囊（按 Tab 也可开关）">${svg('<path d="M8 3h8l-2 4c6 4 7 12 1 14H9C3 19 4 11 10 7zM8 7h8M9 11l3 2 3-2"/>')}<span>行囊</span><kbd>Tab</kbd></button><button type="button" class="dcp-sound" aria-label="切换玄石音" data-ux-tip="开关界面交互提示音"></button></div>
      </header>
      <div class="dcp-readonly-bar" role="status" aria-live="polite" data-readonly-banner="1" hidden>
        <span class="dcp-readonly-dot" aria-hidden="true"></span>
        <span class="dcp-readonly-label">只读回看</span>
        <span class="dcp-readonly-sep" aria-hidden="true">·</span>
        <button type="button" class="dcp-readonly-btn">返回呈卷页 →</button>
        <button type="button" class="dcp-readonly-close" aria-label="收起只读提示" title="收起只读提示">×</button>
      </div>
      <section class="dcp-curtain" id="daoan-pack-curtain" aria-label="随身行囊松烟墨帘" inert>
        <div class="dcp-curtain-inner"><div class="dcp-curtain-head"><span class="dcp-vertical-seal">行囊</span><div><div class="dcp-curtain-title">随身行囊 · 工具箱</div><div class="dcp-curtain-sub">查资料 · 问AI · 看成绩 · 不离本关</div></div></div>
        <nav class="dcp-tools" aria-label="随身工具">${tools.map(([id, name, sub, path, tip]) => `<button type="button" class="dcp-tool" data-tool="${id}" data-ux-tip="${escape(tip || (name + ' · ' + sub))}" title="${escape(tip || (name + ' · ' + sub))}" aria-label="${name} · ${sub}">${svg(path)}<span class="dcp-tool-name">${name}</span><span class="dcp-tool-sub">${sub}</span>${id === 'faqi' ? '<span class="dcp-seal-strip" hidden><span>禁</span></span>' : ''}</button>`).join('')}</nav>
        <div class="dcp-curtain-right"><button type="button" class="dcp-map">← 返回六境地图</button><button type="button" class="dcp-collapse">收起 ▴</button></div></div>
      </section>
      <div class="dcp-backdrop"></div>
      <section class="dcp-drawer" role="dialog" aria-modal="true" aria-labelledby="daoan-pack-title" aria-hidden="true" inert>
        <header class="dcp-drawer-head"><h2 id="daoan-pack-title"></h2><button type="button" class="dcp-return">合卷归关 <span>(Esc)</span></button></header>
        <div class="dcp-drawer-body"></div>
      </section><div class="dcp-notice" role="status" aria-live="polite"></div>`;
    (config.host || document.body).append(root);
    const find = selector => root.querySelector(selector);
    const curtain = find('.dcp-curtain'), drawer = find('.dcp-drawer'), readonlyBar = find('.dcp-readonly-bar'), readonlyBtn = find('.dcp-readonly-btn'), readonlyClose = find('.dcp-readonly-close');
    const homeButton = document.createElement('button');
    homeButton.type = 'button'; homeButton.className = 'dcp-home'; homeButton.textContent = '← 首页';
    homeButton.addEventListener('click', () => config.onMap?.());
    find('.dcp-brand').append(homeButton);
    const demoButton = document.createElement('button');
    demoButton.type = 'button'; demoButton.className = 'dcp-demo'; demoButton.textContent = '演示工具';
    demoButton.addEventListener('click', () => config.onDemo?.());
    find('.dcp-top-right').prepend(demoButton);
    let active = false, open = false, pinned = false, locked = false, gateLocked = false, gateMessage = '须通过 ADAS 门槛资质后启封', gateTagText = '门槛未启 · 法器锁定', gateActionLabel = '', gateOnAction = null, activeTool = null;
    let readonlyVisible = false, readonlyDismissed = false, readonlyReturnFn = null, lastReadonlyStepKey = '';
    let leaveTimer, noticeTimer, restoreContent, lastFocus, background = [];
    const listeners = new AbortController();
    const listen = (target, event, fn, opts = {}) => target.addEventListener(event, fn, { ...opts, signal: listeners.signal });
    function sound(method) { global.DaoanSFX?.[method]?.(); }
    function syncSound() {
      const enabled = config.isSoundEnabled ? config.isSoundEnabled() : global.DaoanSFX?.isEnabled() !== false;
      find('.dcp-sound').textContent = enabled ? '玄石音' : '玄石音 · 静';
      find('.dcp-sound').setAttribute('aria-pressed', String(enabled));
    }
    function setCurtain(next, pin = next, audible = true, openingTool = false) {
      if (!active || activeTool) return;
      clearTimeout(leaveTimer);
      const changed = open !== !!next;
      open = !!next; pinned = open && !!pin;
      root.classList.toggle('is-curtain-open', open);
      curtain.inert = !open;
      find('.dcp-pouch').setAttribute('aria-expanded', String(open));
      if (changed && audible) sound('playScrollTurn');
      if (open && document.activeElement instanceof HTMLIFrameElement) find('.dcp-collapse').focus({ preventScroll: true });
      if (!open && curtain.contains(document.activeElement)) find('.dcp-pouch').focus({ preventScroll: true });
      if (changed && !openingTool) config.onPause?.(open);
    }
    function hideNotice() {
      clearTimeout(noticeTimer);
      const el = find('.dcp-notice');
      if (el) {
        el.classList.remove('is-visible', 'has-action');
      }
    }
    function notice(message, opts = null) {
      const el = find('.dcp-notice');
      const hasAction = !!(opts && opts.actionLabel && typeof opts.onAction === 'function');
      el.classList.toggle('has-action', hasAction);
      if (hasAction) {
        el.innerHTML = `<div class="dcp-notice-head"><span class="dcp-notice-badge">法器铜锁中 · 资质未启</span><button type="button" class="dcp-notice-close" aria-label="关闭提示">×</button></div><p class="dcp-notice-text">${escape(message)}</p><div class="dcp-notice-actions"><button type="button" class="dcp-notice-action">${escape(opts.actionLabel)}</button></div>`;
        el.querySelector('.dcp-notice-close')?.addEventListener('click', () => hideNotice());
        el.querySelector('.dcp-notice-action')?.addEventListener('click', () => {
          hideNotice();
          setCurtain(false, false, false);
          opts.onAction();
        });
      } else {
        el.textContent = message;
      }
      el.classList.add('is-visible');
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => hideNotice(), hasAction ? 9000 : 2600);
      config.onBlocked?.(message);
    }
    function closeTool({ focus = true, audible = true } = {}) {
      if (!activeTool) return;
      activeTool = null;
      root.classList.remove('is-tool-open'); drawer.inert = true; drawer.setAttribute('aria-hidden', 'true');
      try { restoreContent?.(); } finally {
        restoreContent = null; find('.dcp-drawer-body').replaceChildren();
        background.forEach(([el, wasInert]) => { el.inert = wasInert; }); background = [];
        document.body.style.overflow = savedOverflow;
        global.scrollTo({ left: savedScroll.x, top: savedScroll.y, behavior: 'instant' });
      }
      if (audible) sound('playScrollTurn');
      if (focus && active) (lastFocus?.isConnected && !lastFocus.closest('[inert]') ? lastFocus : find('.dcp-pouch')).focus({ preventScroll: true });
      config.onClose?.();
      config.onPause?.(false);
    }
    let savedOverflow = '';
    let savedScroll = { x: 0, y: 0 };
    function openTool(id) {
      if (!active) return false;
      const tool = tools.find(t => t[0] === id); if (!tool) return false;
      if (id === 'faqi' && locked) { sound('playSeal'); notice('本环节为独立思考环节，严禁使用 AI 工具辅助思考（老猴子已自动封缄）'); return false; }
      if (id === 'faqi' && gateLocked) {
        sound('playSeal');
        notice(
          gateMessage || '须通过 ADAS 门槛资质后启封',
          gateActionLabel && typeof gateOnAction === 'function'
            ? { actionLabel: gateActionLabel, onAction: gateOnAction }
            : null
        );
        return false;
      }
      if (activeTool) closeTool({ focus: false, audible: false });
      lastFocus = document.activeElement;
      setCurtain(false, false, false, true); activeTool = id;
      config.onPause?.(true);
      find('#daoan-pack-title').textContent = `${tool[1]} · ${tool[2]}`;
      drawer.inert = false; drawer.setAttribute('aria-hidden', 'false');
      root.classList.add('is-tool-open');
      savedScroll = { x: global.scrollX, y: global.scrollY };
      savedOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
      const candidates = config.backgroundElements || Array.from(document.body.children).filter(el => el !== root && !['SCRIPT','STYLE','LINK'].includes(el.tagName));
      background = candidates.map(el => [el, el.inert]); background.forEach(([el]) => { el.inert = true; });
      try {
        const callback = config.onTool || config.tools?.[id];
        const result = config.onTool ? callback?.(id, find('.dcp-drawer-body'), api) : callback?.(find('.dcp-drawer-body'), api);
        if (typeof result === 'function') restoreContent = result;
        else if (result instanceof Node) find('.dcp-drawer-body').append(result);
      } catch (error) { closeTool({ focus: true, audible: false }); throw error; }
      sound('playScrollTurn');
      (drawer.querySelector('.monkey-chat-close') || find('.dcp-return')).focus({ preventScroll: true });
      return true;
    }
    function syncFaqiLockUi() {
      const sealed = locked || gateLocked;
      root.classList.toggle('is-noai-locked', locked);
      root.classList.toggle('is-gate-locked', !locked && gateLocked);
      const faqi = find('[data-tool="faqi"]');
      faqi.classList.toggle('is-sealed', sealed);
      faqi.setAttribute('aria-disabled', String(sealed));
      const strip = find('.dcp-seal-strip');
      strip.hidden = !sealed;
      const stripLabel = strip.querySelector('span');
      if (stripLabel) stripLabel.textContent = locked ? '禁' : '锁';
      find('.dcp-noai-tag').hidden = !locked;
      const gateTag = find('.dcp-gate-tag');
      if (gateTag) {
        gateTag.textContent = gateTagText || '门槛未启 · 法器锁定';
        gateTag.hidden = locked || !gateLocked;
      }
    }
    function setNoAiLock(value) {
      locked = !global.DaoanReview?.active && !!value;
      syncFaqiLockUi();
      if (locked && activeTool === 'faqi') { closeTool(); notice('本环节为独立思考环节，严禁使用 AI 工具辅助思考（老猴子已自动封缄）'); }
      if (!locked) {
        const el = find('.dcp-notice');
        if (el && (el.textContent.includes('AI 暂退') || el.textContent.includes('严禁使用 AI'))) { clearTimeout(noticeTimer); el.classList.remove('is-visible'); }
      }
    }
    function setGateLock(value, options = {}) {
      gateLocked = !global.DaoanReview?.active && !!value;
      if (typeof options === 'string') {
        gateMessage = options;
        gateActionLabel = '';
        gateOnAction = null;
      } else if (options && typeof options === 'object') {
        if (options.message) gateMessage = options.message;
        if (options.tag) gateTagText = options.tag;
        gateActionLabel = typeof options.actionLabel === 'string' ? options.actionLabel : '';
        gateOnAction = typeof options.onAction === 'function' ? options.onAction : null;
      } else {
        gateActionLabel = '';
        gateOnAction = null;
      }
      syncFaqiLockUi();
      if (gateLocked && !locked && activeTool === 'faqi') {
        closeTool();
        notice(
          gateMessage || '须通过 ADAS 门槛资质后启封',
          gateActionLabel && gateOnAction ? { actionLabel: gateActionLabel, onAction: gateOnAction } : null
        );
      }
      if (!gateLocked) {
        const el = find('.dcp-notice');
        if (el && (el.classList.contains('has-action') || el.textContent === gateMessage)) { hideNotice(); }
      }
    }
    function shortStepTitle(raw) {
      const s = String(raw || '').trim();
      const idx = s.indexOf('·');
      if (idx > 0 && idx < s.length - 1) return s.slice(idx + 1).trim();
      return s;
    }
    function update(next = {}) {
      if(global.DaoanReview?.active&&next.steps)next={...next,steps:next.steps.map(step=>({...step,disabled:false}))};
      Object.assign(config, next);
      find('.dcp-chapter-title').textContent = config.title || '';
      if (next.steps || Object.hasOwn(next, 'currentStep') || Object.hasOwn(next, 'sceneLabel')) {
        const steps = config.steps || [];
        const index = Math.max(0, steps.findIndex(s => s.id === config.currentStep));
        const total = steps.length || 1;
        const pct = total > 1 ? Math.round((index / (total - 1)) * 100) : 100;
        const activeRaw = next.sceneLabel || steps[index]?.label || '';
        const activeShort = shortStepTitle(activeRaw);
        const rail = find('.dcp-jade-rail');
        const nodesHtml = steps.map((step, i) => {
          const isCur = i === index;
          const isDone = !isCur && (step.done ?? i < index);
          const stateText = isCur ? '当前步' : (isDone ? '已完成' : '待完成');
          const connHtml = i > 0 ? `<span class="dcp-step-line ${i <= index ? 'is-filled' : ''}" aria-hidden="true"></span>` : '';
          if (isCur) {
            return `${connHtml}<button type="button" class="dcp-jade-node is-active" data-step="${escape(step.id)}" aria-label="第 ${i + 1}/${total} 步：${escape(step.label)}（当前步）" aria-current="step"><span class="dcp-step-ratio">${i + 1}/${total}</span><span class="dcp-step-sep" aria-hidden="true">·</span><span class="dcp-step-name">${escape(activeShort || step.label)}</span></button>`;
          }
          return `${connHtml}<button type="button" class="dcp-jade-node ${isDone ? 'is-done' : 'is-todo'}" data-step="${escape(step.id)}" aria-label="第 ${i + 1}/${total} 步：${escape(step.label)}（${stateText}）" ${step.disabled ? 'disabled' : ''}><span class="dcp-step-dot" aria-hidden="true">${isDone ? '✓' : (i + 1)}</span><span class="dcp-jade-tip">${isDone ? '✓ ' : ''}${i + 1}/${total} · ${escape(step.label)}</span></button>`;
        }).join('');
        const options = steps.map((step, i) => `<option value="${escape(step.id)}" ${i === index ? 'selected' : step.disabled ? 'disabled' : ''}>${i + 1}/${total} · ${escape(step.label)}</option>`).join('');
        rail.innerHTML = `<div class="dcp-stepper-desktop">${nodesHtml}</div><div class="dcp-stepper-mobile"><span class="dcp-mobile-track" aria-hidden="true"><i style="width:${pct}%"></i></span><select data-ui-size="compact" class="dcp-mobile-select" aria-label="切换章节步骤" ${steps.length < 2 ? 'disabled' : ''}>${options}</select></div>`;
      }
      if (Object.hasOwn(next, 'noAiLock')) setNoAiLock(next.noAiLock);
      if (Object.hasOwn(next, 'gateLocked')) setGateLock(next.gateLocked, { message: next.gateLockMessage, tag: next.gateTag });
      syncSound();
    }
    function setReadonlyBar(visible, options = {}) {
      readonlyVisible = !!visible;
      const stepKey = `${config.chapterTitle || ''}|${config.currentStep || ''}`;
      if (stepKey !== lastReadonlyStepKey) {
        lastReadonlyStepKey = stepKey;
        readonlyDismissed = false;
      }
      if (!readonlyVisible) readonlyDismissed = false;
      const show = active && readonlyVisible && !readonlyDismissed;
      if (readonlyBar) {
        readonlyBar.hidden = !show;
        const lbl = readonlyBar.querySelector('.dcp-readonly-label');
        const sep = readonlyBar.querySelector('.dcp-readonly-sep');
        if (lbl) lbl.textContent = options.shortLabel || '只读回看';
        const hasReturn = typeof options.onReturn === 'function';
        if (sep) sep.hidden = !hasReturn;
        if (readonlyBtn) {
          readonlyBtn.textContent = options.buttonLabel || '返回呈卷页 →';
          readonlyBtn.hidden = !hasReturn;
        }
      }
      readonlyReturnFn = typeof options.onReturn === 'function' ? options.onReturn : null;
      document.body.classList.toggle('has-readonly-bar', show);
    }
    function setActive(value) {
      const next = !!value; if (next === active) return;
      if (!next) {
        closeTool({ focus: false, audible: false });
        setCurtain(false, false, false);
        readonlyVisible = false;
        readonlyDismissed = false;
        lastReadonlyStepKey = '';
        readonlyReturnFn = null;
        if (readonlyBar) readonlyBar.hidden = true;
        document.body.classList.remove('has-readonly-bar');
      }
      active = next; root.hidden = !active;
      document.body.classList.toggle('has-chapter-pack', active);
      if (active && readonlyVisible && !readonlyDismissed) {
        if (readonlyBar) readonlyBar.hidden = false;
        document.body.classList.add('has-readonly-bar');
      }
      if (config.platformHeader) config.platformHeader.inert = active;
      if (active) syncSound();
      if (!active) config.onPause?.(true);
    }
    const api = { root, update, setActive, setNoAiLock, setGateLock, setReadonlyBar, syncSound, openTool, closeTool, setCurtain,
      getState: () => ({ active, curtainOpen: open, noAiLock: locked, gateLocked, readonlyVisible, activeTool }),
      destroy() { setActive(false); listeners.abort(); clearTimeout(leaveTimer); clearTimeout(noticeTimer); root.remove(); if (current === api) current = null; }
    };
    listen(readonlyBtn, 'click', () => {
      if (typeof readonlyReturnFn === 'function') {
        sound('playScrollTurn');
        readonlyReturnFn();
      }
    });
    if (readonlyClose) {
      listen(readonlyClose, 'click', () => {
        readonlyDismissed = true;
        if (readonlyBar) readonlyBar.hidden = true;
        document.body.classList.remove('has-readonly-bar');
      });
    }
    listen(find('.dcp-pouch'), 'click', () => setCurtain(!open));
    listen(find('.dcp-collapse'), 'click', () => setCurtain(false));
    listen(find('.dcp-map'), 'click', () => { setCurtain(false); config.onMap?.(); });
    listen(find('.dcp-tools'), 'click', e => { const button = e.target.closest('[data-tool]'); if (button) openTool(button.dataset.tool); });
    listen(find('.dcp-jade-rail'), 'click', e => { const button = e.target.closest('[data-step]'); if (button && !button.disabled) { sound('playNavClick'); config.onStep?.(button.dataset.step); } });
    listen(find('.dcp-jade-rail'), 'change', e => {
      if (!e.target.matches('.dcp-mobile-select')) return;
      sound('playNavClick');
      const step = e.target.value;
      e.target.value = config.currentStep;
      config.onStep?.(step);
    });
    listen(find('.dcp-sound'), 'click', () => {
      if (config.onSoundToggle) config.onSoundToggle();
      else if (global.DaoanSFX) global.DaoanSFX.setEnabled(!global.DaoanSFX.isEnabled());
      syncSound();
    });
    listen(document, 'pointerdown', e => {
      if (!active || !open || activeTool) return;
      if (curtain.contains(e.target) || find('.dcp-pouch')?.contains(e.target)) return;
      setCurtain(false, false, false);
    }, { capture: true });
    listen(find('.dcp-backdrop'), 'click', () => closeTool());
    listen(find('.dcp-return'), 'click', () => closeTool());
    listen(document, 'pointerover', e => { if (active && e.target.closest('.dcp-tool, .dcp-pouch, .dcp-map, .dcp-jade-node, .dcp-return')) sound('playHover'); });
    listen(document, 'keydown', e => {
      if (!active || e.isComposing) return;
      if (e.key === 'Escape' && (activeTool || open)) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (activeTool) closeTool(); else setCurtain(false); return;
      }
      if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey) return;
      if (activeTool) {
        const focusables = Array.from(drawer.querySelectorAll('button, a[href], input, textarea, select, [tabindex="0"]'))
          .filter(el => !el.disabled && !el.closest('[inert]') && el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
        const first = focusables[0], last = focusables.at(-1);
        if ((e.shiftKey && document.activeElement === first) || (!e.shiftKey && document.activeElement === last)) { e.preventDefault(); (e.shiftKey ? last : first)?.focus(); }
      } else if (!e.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) {
        e.preventDefault(); setCurtain(!open);
      }
    }, { capture: true });
    update(options);
    current = api;
    return api;
  }
  function renderReadonlyBanner(opts = {}) {
    const label = opts.label || '本卷已封存 · 当前为只读回看';
    const sub = opts.sub || '原答与呈卷记录已封存锁定，不会修改或重新触发计时。';
    const btnLabel = opts.buttonLabel || '返回呈卷页 →';
    const btnAttr = opts.buttonAttr || '';
    const extraCls = opts.className ? ' ' + escape(opts.className) : '';
    return `<aside class="ui-readonly-banner${extraCls}" role="status" aria-live="polite" data-readonly-banner="1"><div class="ui-readonly-banner-copy"><span class="ui-badge ui-badge-jade">已封存</span><strong>${escape(label)}</strong><span class="ui-readonly-sub">${escape(sub)}</span></div>${btnAttr ? `<button type="button" class="ui-btn-secondary ui-btn-sm ui-readonly-banner-btn" ${btnAttr}>${escape(btnLabel)}</button>` : ''}</aside>`;
  }
  global.DaoanChapterPack = {
    version: '1.1.0', mount,
    renderReadonlyBanner,
    update: options => current?.update(options),
    setActive: value => current?.setActive(value),
    setNoAiLock: value => current?.setNoAiLock(value),
    setGateLock: (value, opts) => current?.setGateLock(value, opts),
    setReadonlyBar: (value, opts) => current?.setReadonlyBar(value, opts),
    setCurtain: value => current?.setCurtain(value),
    openTool: id => current?.openTool(id),
    closeTool: () => current?.closeTool(),
    getState: () => current?.getState(),
    destroy: () => current?.destroy()
  };
})(window);
