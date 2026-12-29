/* Shared physical mission scroll & gate scroll across all six chapters. */
(function (global) {
  'use strict';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  let unfurlSettleTimer = 0;
  let unfurlAnimBound = false;
  function settleUnfurlingNodes() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.missionScroll.unfurling').forEach(el => {
      el.classList.remove('unfurling');
    });
  }
  function scheduleUnfurlSettle() {
    if (typeof document === 'undefined') return;
    if (!unfurlAnimBound) {
      unfurlAnimBound = true;
      document.addEventListener('animationend', e => {
        if (!e || (e.animationName !== 'scrollUnroll' && e.animationName !== 'scrollUnrollMobile' && e.animationName !== 'msPaperUnfurl')) return;
        const scroll = e.target?.closest?.('.missionScroll.unfurling');
        if (scroll) scroll.classList.remove('unfurling');
      }, true);
    }
    if (unfurlSettleTimer) clearTimeout(unfurlSettleTimer);
    unfurlSettleTimer = setTimeout(() => {
      unfurlSettleTimer = 0;
      settleUnfurlingNodes();
    }, 840);
  }
  function isMissionUnfurling(container) {
    const scope = container || (typeof document !== 'undefined' ? document : null);
    return !!(scope && scope.querySelector && scope.querySelector('.missionScroll.unfurling'));
  }
  function patchMissionCta(container, label) {
    const scope = container || (typeof document !== 'undefined' ? document : null);
    const btn = scope?.querySelector?.('#acceptOrderBtn, .missionScroll .msPrimaryCta');
    if (!btn || !label) return false;
    const textSpan = btn.querySelector('span:first-child');
    if (textSpan) textSpan.textContent = label;
    else btn.textContent = label;
    return true;
  }

  function mission({ left = '', right = '', unfurl = true, label = '审计任务书', extraClass = '' }) {
    if (unfurl) scheduleUnfurlSettle();
    const cls = ['missionScroll', unfurl ? 'unfurling' : '', extraClass].filter(Boolean).join(' ');
    return `<section class="missionScrollStage" aria-label="${esc(label)}">
    <article class="${cls}">
      <div class="msRoller left" aria-hidden="true">
        <span class="msRollerCap top"></span>
        <span class="msRollerShaft"></span>
        <span class="msRollerCap bot"></span>
      </div>
      <div class="msCanvas">
        <svg class="msFretSvg" viewBox="0 0 1000 540" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="msGoldLine" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#8b5d26" stop-opacity=".68"/>
              <stop offset="50%" stop-color="#b4833e" stop-opacity=".46"/>
              <stop offset="100%" stop-color="#7c4e1c" stop-opacity=".68"/>
            </linearGradient>
          </defs>
          <rect x="14" y="14" width="972" height="512" fill="none" stroke="url(#msGoldLine)" stroke-width="1.35" vector-effect="non-scaling-stroke"/>
          <rect x="21" y="21" width="958" height="498" fill="none" stroke="#996b30" stroke-width=".75" opacity=".52" vector-effect="non-scaling-stroke"/>
          <g fill="none" stroke="#8a5a24" stroke-width="1.2" opacity=".78" vector-effect="non-scaling-stroke">
            <path d="M14 40 H31 V26 H24 V33 H28 M40 14 V31"/>
            <path d="M986 40 H969 V26 H976 V33 H972 M960 14 V31"/>
            <path d="M14 500 H31 V514 H24 V507 H28 M40 526 V509"/>
            <path d="M986 500 H969 V514 H976 V507 H972 M960 526 V509"/>
          </g>
        </svg>
        <div class="msInner">
          <div class="msLeft">${left}</div>
          <div class="msDivider" aria-hidden="true"></div>
          <div class="msRight">${right}</div>
        </div>
      </div>
      <div class="msRoller right" aria-hidden="true">
        <span class="msRollerCap top"></span>
        <span class="msRollerShaft"></span>
        <span class="msRollerCap bot"></span>
      </div>
    </article>
  </section>`;
  }

  /* Unified high-SNR six-chapter Mission Scroll component (4px spacing + vermilion primary CTA + unroll animation). */
  function missionScroll({
    eyebrow = '',
    seal = '任务书',
    title = '',
    lead = '',
    deliverableTitle = '最终交付要求',
    deliverableTag = '',
    deliverableText = '',
    deliverableNote = '',
    stepsTitle = '本卷你要做什么',
    steps = [],
    ctaLabel = '启卷入关 · 进入资质门槛',
    ctaId = 'acceptOrderBtn',
    ctaAttr = '',
    ctaClass = '',
    extraHtml = '',
    unfurl = true,
    label = ''
  } = {}) {
    const left = `
      <div class="msEyebrowRow">
        <span class="msEyebrow">${esc(eyebrow)}</span>
        ${seal ? `<span class="msSealStamp" aria-label="朱砂方印：${esc(seal)}">${esc(seal)}</span>` : ''}
      </div>
      <h1 class="msTitle">${esc(title)}</h1>
      ${lead ? `<p class="msLead">${esc(lead)}</p>` : ''}
      <section class="msDeliverable" aria-label="${esc(deliverableTitle)}">
        <div class="msDeliverableHead">
          <span class="msDeliverableTitle">${esc(deliverableTitle)}</span>
          ${deliverableTag ? `<span class="msDeliverableTag">${esc(deliverableTag)}</span>` : ''}
        </div>
        <p class="msDeliverableText">${esc(deliverableText)}</p>
        ${deliverableNote ? `<p class="msDeliverableNote">${esc(deliverableNote)}</p>` : ''}
      </section>
      ${extraHtml ? `<div class="msExtraRow">${extraHtml}</div>` : ''}
    `;

    const right = `
      <div class="msRightHead">
        <span class="msRightKicker">${esc(stepsTitle)}</span>
        <span class="msRightRule" aria-hidden="true"></span>
      </div>
      <ol class="msRoadmap">
        ${steps.map((step, i) => `<li class="msStep">
          <span class="msStepNode" aria-hidden="true"><em>${esc(step.num || String(i + 1))}</em></span>
          <div class="msStepBody">
            <b>${esc(step.title || '')}</b>
            <p>${esc(step.desc || '')}</p>
          </div>
        </li>`).join('')}
      </ol>
      <div class="msFooterAction">
        <button type="button" ${ctaId ? `id="${esc(ctaId)}"` : ''} class="msPrimaryCta ${esc(ctaClass)}" ${ctaAttr}>
          <span>${esc(ctaLabel)}</span>
          <span class="msCtaArrow" aria-hidden="true">→</span>
        </button>
      </div>
    `;

    return mission({
      left,
      right,
      unfurl,
      label: label || `${title || eyebrow}任务书`,
      extraClass: 'msUnified'
    });
  }

  /* Shared Xuan-paper double-roller scroll for Chapter Gate Quiz (Ch1 - Ch6). */
  function gateScroll({ content = '', passed = false, unfurl = false, stageClass = '', cardClass = '', ariaLabel = '序 · 资质门槛', role = 'group', labelledBy = '' }) {
    const stageCls = ['gsStage', stageClass].filter(Boolean).join(' ');
    const scrollCls = ['gsScroll', passed ? 'isPassed' : '', unfurl ? 'isUnfurling' : ''].filter(Boolean).join(' ');
    const innerCls = ['gsInner', cardClass, passed ? 'isPassed is-passed' : ''].filter(Boolean).join(' ');
    const roleAttr = role ? ` role="${role}"` : '';
    const labelledAttr = labelledBy ? ` aria-labelledby="${labelledBy}"` : '';
    return `<section class="${stageCls}" aria-label="${ariaLabel}">
      <div class="${scrollCls}">
        <div class="gsRoller left" aria-hidden="true">
          <span class="gsRollerCap top"></span>
          <span class="gsRollerShaft"></span>
          <span class="gsRollerCap bot"></span>
        </div>
        <div class="gsCanvas">
          <svg class="gsFrameSvg" viewBox="0 0 1040 580" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="gsVermilionGold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#9e3927" stop-opacity=".56"/>
                <stop offset="50%" stop-color="#9e6d32" stop-opacity=".46"/>
                <stop offset="100%" stop-color="#8b3424" stop-opacity=".56"/>
              </linearGradient>
              <linearGradient id="gsInkMist" x1="0" y1="1" x2="1" y2="0">
                <stop offset="0%" stop-color="#3c2a18" stop-opacity=".06"/>
                <stop offset="65%" stop-color="#5a4124" stop-opacity=".035"/>
                <stop offset="100%" stop-color="#5a4124" stop-opacity="0"/>
              </linearGradient>
            </defs>
            <path d="M560 568 C640 510, 710 526, 785 486 C850 452, 922 468, 1026 410 L1026 568 Z" fill="url(#gsInkMist)"/>
            <path d="M680 568 C755 524, 835 538, 910 496 C958 470, 995 474, 1026 456 L1026 568 Z" fill="url(#gsInkMist)"/>
            <rect x="13" y="13" width="1014" height="554" fill="none" stroke="url(#gsVermilionGold)" stroke-width="1.35" vector-effect="non-scaling-stroke"/>
            <rect x="20" y="20" width="1000" height="540" fill="none" stroke="#a06c30" stroke-width=".75" opacity=".46" vector-effect="non-scaling-stroke"/>
            <g fill="none" stroke="#96422a" stroke-width="1.15" opacity=".72" vector-effect="non-scaling-stroke">
              <path d="M13 38 H30 V25 H23 V32 H27 M38 13 V30"/>
              <path d="M1027 38 H1010 V25 H1017 V32 H1013 M1002 13 V30"/>
              <path d="M13 542 H30 V555 H23 V548 H27 M38 567 V550"/>
              <path d="M1027 542 H1010 V555 H1017 V548 H1013 M1002 567 V550"/>
            </g>
          </svg>
          <article class="${innerCls}"${roleAttr}${labelledAttr}>
            ${content}
          </article>
        </div>
        <div class="gsRoller right" aria-hidden="true">
          <span class="gsRollerCap top"></span>
          <span class="gsRollerShaft"></span>
          <span class="gsRollerCap bot"></span>
        </div>
      </div>
    </section>`;
  }

  global.DaoanRitual = { mission, missionScroll, gateScroll, isMissionUnfurling, patchMissionCta };
})(window);
