/* Shared gate layout extracted from chapter one's physical scroll. Chapter adapters own answers and qualification rules. */
(function(global){
  'use strict';
  const NUMS = ['壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖', '拾'];
  const clean=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function getSubmitCount(g, attempted) {
    if (Array.isArray(g?.attempts)) return g.attempts.length || (attempted ? 1 : 0);
    const n = Number(g?.attempts) || 0;
    return n > 0 ? n : (attempted ? 1 : 0);
  }
  function statusLine(score, total, threshold, submitCount, readonly = false, frozenPassed = null) {
    const pts = score * 2;
    const prefix = submitCount > 0 ? `第 ${submitCount} 次已提交 · ` : '';
    if (readonly && frozenPassed === false) {
      return `${prefix}答对 <strong>${score}/${total}</strong> 题（${pts}/10 分）· 本次归档未达到解锁门槛（需答对 ≥${threshold} 题），未解锁老猴子 AI`;
    }
    if (score >= total && total > 0) return `✓ ${prefix}答对 <strong>${score}/${total}</strong> 题（${pts}/10 分）· 满分通关，老猴子 AI 已解锁`;
    if (score >= threshold) return `✓ ${prefix}答对 <strong>${score}/${total}</strong> 题（${pts}/10 分）· 已解锁老猴子 AI`;
    if (readonly) return `${prefix}答对 <strong>${score}/${total}</strong> 题（${pts}/10 分）· 本次归档未达到解锁门槛（需答对 ≥${threshold} 题），未解锁老猴子 AI`;
    return `${prefix}答对 <strong>${score}/${total}</strong> 题（${pts}/10 分），需答对 ≥${threshold} 题解锁 AI（标 ✗ 题可修改后重新提交）`;
  }
  function render({questions:qs=[],passed=false,readonly=false,missingArchiveGate=false,archivedPassed=null,gate:g={},index:gateIdx=0,returnScene='',returnLabel='',hasTask=false,
    attempted=false,bypassed=false,retaking=false,allowRetakeForHigher=true,unfurl=false,reviewOpen:gateReviewOpen=false,reviewAllowed=true,allowBypass=true,
    threshold=3,vol='卷一',chapterTitle='五洲观澜',monkeyImage='ch1-guanlan/assets/old-monkey-avatar.jpg',
    continueLabel='进入本关',bypassLabel='暂不用 AI，继续入关',
    passNote='',
    decorate=html=>html}={}) {
    const answers=g.answers||{};
    const wrongSet=new Set(g.wrongIndices||[]);
    const act=(action,label,cls='',disabled=false,attrs='')=>`<button type="button" class="${cls}" data-a="${action}" ${disabled?'disabled':''} ${attrs}>${label}</button>`;
    const wrap=options=>decorate(global.DaoanRitual.gateScroll(options));
    const recordedScore=(g.lastScore!==null&&g.lastScore!==undefined&&Number.isFinite(Number(g.lastScore)))?Number(g.lastScore):null;
    const hasArchiveDetails = recordedScore !== null || Object.keys(answers).length > 0;
    const effectiveMissingArchive = !!(readonly && (missingArchiveGate || !hasArchiveDetails));
    const submitCount=getSubmitCount(g, attempted);
    const justSubmitted=!!(g.lastSubmittedAt && (Date.now() - Number(g.lastSubmittedAt)) < 1800);
    const lastSub=g.lastSubmittedAnswers||null;
    const isDirtyIndex=i=>!!(!readonly && attempted && lastSub && String(answers[i]||'') !== String(lastSub[i]||''));
    const isDirtyAny=!!(!readonly && attempted && lastSub && qs.some((_,i)=>isDirtyIndex(i)));

  if (effectiveMissingArchive) {
    const frozenState = typeof archivedPassed === 'boolean' ? archivedPassed : (typeof g.passed === 'boolean' ? g.passed : null);
    const statusSuffix = frozenState === true
      ? '（归档状态：已通过，具体得分未记录；不会混用后续实时补考结果。）'
      : frozenState === false
        ? '（归档状态：未通过 · 未解锁老猴子 AI；不会混用后续实时补考结果。）'
        : '（不会混用后续实时补考结果。）';
    return wrap({
      content: `
        <header class="gsHead gateCardHead">
          <h2 class="gsHeading gateHeading">${clean(vol)} · 资质门槛</h2>
          <span class="gsStepCount">归档未记录</span>
        </header>
        <div class="gsAnnotation" role="status">
          <div class="gsAnnotationText">该历史归档未记录门槛明细${statusSuffix}</div>
        </div>
      `,
      passed: false,
      unfurl: unfurl,
      stageClass: 'gateStage',
      cardClass: 'gateCard',
      ariaLabel: vol + ' · 资质门槛（历史归档未记录）',
      role: 'status'
    });
  }

  if (passed && !retaking) {
    const passScore=recordedScore!==null?recordedScore:qs.length;
    const canRetakeScore=!readonly&&allowRetakeForHigher&&!g.demoBypass&&!g.legacyCompat&&qs.length>0&&passScore<qs.length;
    const canShowReview=reviewAllowed&&qs.length>0&&(g.demoBypass||g.legacyCompat||passScore>=qs.length);
    const passStatus = g.demoBypass
      ? '演示通道已启用 · 已解锁老猴子 AI'
      : g.legacyCompat
        ? '已同步进度 · 已解锁老猴子 AI'
        : statusLine(passScore, qs.length, threshold, submitCount, readonly);
    const passInner = `
      <header class="gsHead gateCardHead">
        <h2 class="gsHeading gateHeading">${clean(vol)} · 资质门槛</h2>
        <span class="gsPassBadge" aria-label="已解锁老猴子 AI">已解锁 AI</span>
      </header>

      <div class="gsAnnotation isPass ${justSubmitted ? 'isJustSubmitted' : ''}" role="status" aria-live="polite">
        <div class="gsAnnotationText">${passStatus}</div>
      </div>

      <div class="gsUnlockHero gateUnlockHero">
        <div class="gsMonkeyMirror gateMonkeyGlow">
          <img src="${clean(monkeyImage)}" alt="老猴子已唤醒" />
        </div>
        <div class="gsUnlockCopy gateUnlockCopy">
          <p class="gsUnlockLead gateUnlockLead">老猴子 AI 已解锁</p>
          <p class="gsUnlockSub gateUnlockSub">${returnScene
            ? `原有进度与「${clean(returnLabel)}」笔记已保留，点击下方按钮即可继续。`
            : '顶栏与行囊的「老猴子 AI」现已可用；打坐静思环节仍会暂停 AI。'}</p>
        </div>
      </div>

      <div class="gsPassActions gatePassActions">
        ${returnScene
          ? act('gateReturnPrev', `<span>返回「${clean(returnLabel)}」继续</span><span class="gsBtnArrow" aria-hidden="true">→</span>`, 'gsPrimaryBtn gatePrimaryBtn', false, 'id="gateReturnAfterPassBtn"')
          : act('gateToDraw', `<span>${continueLabel}</span><span class="gsBtnArrow" aria-hidden="true">→</span>`, 'gsPrimaryBtn gatePrimaryBtn', false, 'id="gateToDrawBtn"')}
        ${act('gateOpenMonkey', '问老猴子 AI', 'gsSecondaryBtn gateSecBtn')}
        ${canRetakeScore ? act('gateRetakeForScore', '修改错题刷高分', 'gsSecondaryBtn gateRetakeBtn', false, 'id="gateRetakeScoreBtn"') : ''}
        ${canShowReview ? act('toggleGateReview', gateReviewOpen ? '收起解析 ▴' : '查看 5 题解析 ▾', 'gsReviewToggle gateReviewToggle') : ''}
      </div>

      ${canShowReview && gateReviewOpen ? `
        <div class="gsReviewList gateReviewList" role="region" aria-label="${clean(vol)}门槛五题标准解析复盘">
          ${qs.map(q => `<div class="gsReviewItem gateReviewItem">
            <div class="gsReviewTop gateReviewTop">
              <b>第 ${q.index} 题 · ${clean(q.stem)}</b>
              <span class="gsReviewAns gateReviewAns">答案：${clean(q.answer)}</span>
            </div>
            <p class="gsReviewExp gateReviewExp">${clean(q.explanation)}</p>
          </div>`).join('')}
        </div>
      ` : ''}
    `;
    return wrap({
      content: passInner,
      passed: true,
      unfurl: unfurl,
      stageClass: 'gateStage',
      cardClass: 'gateCard',
      ariaLabel: readonly ? (vol + ' · 资质门槛已通过（归档快照）') : (vol + ' · 资质门槛已通过'),
      role: 'status'
    });
  }

  if (!qs.length) {
    return wrap({
      content: '<h2 class="gsHeading gateHeading">题库加载中…</h2>',
      stageClass: 'gateStage',
      cardClass: 'gateCard',
      ariaLabel: vol+' · 资质门槛'
    });
  }

  if (gateIdx < 0 || gateIdx >= qs.length) gateIdx = 0;
  const q = qs[gateIdx];
  const picked = answers[gateIdx] || '';
  const answeredCount = qs.filter((_, i) => !!answers[i]).length;
  const allAnswered = answeredCount === qs.length;
  const hasAttempted = attempted;
  const showGradedMarks = hasAttempted && (submitCount > 0);
  const isWrongHere = showGradedMarks && wrongSet.has(gateIdx) && !isDirtyIndex(gateIdx);
  const wrongList = showGradedMarks ? (g.wrongIndices || []).slice().sort((a, b) => a - b) : [];
  const isRetestReturn = !retaking && !!returnScene;
  const showDualActions = !retaking && allowBypass && (hasAttempted || isRetestReturn || bypassed);
  const failScore = recordedScore !== null ? recordedScore : Math.max(0, qs.length - wrongList.length);
  const showFailBanner = !retaking && (wrongList.length > 0 || (hasAttempted && !passed));
  const retakeScore = recordedScore !== null ? recordedScore : threshold;
  const cleanBypassLabel = (!bypassLabel || bypassLabel === '暂不解锁 AI，直接入关') ? '暂不用 AI，继续入关' : bypassLabel;

  const quizInner = `
    <header class="gsHead gateCardHead">
      <h2 class="gsHeading gateHeading">${clean(vol)} · ${retaking ? '修改错题刷高分' : '资质门槛'}</h2>
      <div class="gsHeadRight">
        <nav class="gsSteps gateStepBar" role="tablist" aria-label="五道资质门槛题进度">
          ${qs.map((_, i) => {
            const isCur = i === gateIdx;
            const isAns = !!answers[i];
            const isMod = showGradedMarks && isDirtyIndex(i);
            const isWrong = showGradedMarks && !isMod && wrongSet.has(i);
            const isRight = showGradedMarks && !isMod && !isWrong && isAns;
            const mark = isMod ? '•' : isWrong ? '✗' : isRight ? '✓' : '';
            const stateDesc = isMod ? '已修改待重交' : isWrong ? '答错待修改' : isRight ? '答对' : isAns ? '已答' : '未答';
            const cls = [
              'gsStepNode', 'gateStepNode',
              isCur ? 'isCurrent' : '',
              isMod ? 'isModified' : isWrong ? 'isNeedsReview' : isRight ? 'isCorrect' : isAns ? 'isAnswered' : ''
            ].filter(Boolean).join(' ');
            const numLabel = NUMS[i] || String(i + 1);
            return `<button type="button" class="${cls}" data-a="gateJump-${i}" role="tab" aria-selected="${isCur}" aria-label="第 ${i + 1} 题（${stateDesc}）"><span>${numLabel}</span>${mark ? `<span class="gsMark" aria-hidden="true">${mark}</span>` : ''}</button>`;
          }).join('')}
        </nav>
        <span class="gsStepCount" aria-hidden="true">${gateIdx + 1} / ${qs.length}</span>
      </div>
    </header>

    ${g.resultNote ? `<div class="gsAnnotation qualification-result" role="status"><div class="gsAnnotationText">${clean(g.resultNote)}</div></div>` : ''}
    ${isDirtyAny ? `
      <div class="gsAnnotation isDirty gateDirtyBanner" role="status" aria-live="polite">
        <div class="gsAnnotationText">已修改答案，请点击下方「<strong>重新提交验分</strong>」更新成绩（上次：第 ${submitCount} 次 · 答对 ${retaking ? retakeScore : failScore}/${qs.length} 题）</div>
        ${retaking ? `<div class="gsRetryChips gateRetryChips"><button type="button" id="gateCancelRetakeBtn" class="gsRetryChip gateRetryChip" data-a="gateCancelRetake">返回通关页</button></div>` : ''}
      </div>
    ` : retaking ? `
      <div class="gsAnnotation isRetest gateRetestBanner" role="status" aria-live="polite">
        <div class="gsAnnotationText">${statusLine(retakeScore, qs.length, threshold, submitCount)}</div>
        <div class="gsRetryChips gateRetryChips">
          ${wrongList.map(idx => `<button type="button" class="gsRetryChip gateRetryChip ${idx === gateIdx ? 'isActive' : ''}" data-a="gateJump-${idx}">改第 ${idx + 1} 题</button>`).join('')}
          <button type="button" id="gateCancelRetakeBtn" class="gsRetryChip gateRetryChip" data-a="gateCancelRetake">返回通关页</button>
        </div>
      </div>
    ` : showFailBanner ? `
      <div class="gsAnnotation gateRetryBanner ${justSubmitted ? 'isJustSubmitted' : ''}" role="status" aria-live="polite">
        <div class="gsAnnotationText gateRetryTitle">${statusLine(failScore, qs.length, threshold, submitCount, readonly, readonly ? false : null)}</div>
        ${!readonly && wrongList.length > 0 ? `<div class="gsRetryChips gateRetryChips">
          ${wrongList.map(idx => `<button type="button" class="gsRetryChip gateRetryChip ${idx === gateIdx ? 'isActive' : ''}" data-a="gateJump-${idx}">改第 ${idx + 1} 题</button>`).join('')}
        </div>` : ''}
      </div>
    ` : (isRetestReturn ? `
      <div class="gsAnnotation isRetest gateRetestBanner" role="status" aria-live="polite">
        <div class="gsAnnotationText">补考解锁 AI（返回：${clean(returnLabel)}）· 满 ${threshold} 题解锁 AI</div>
      </div>
    ` : '')}

    <div class="gsQuestionBody gateQuestionBox">
      <h3 class="gsStem gateStem" id="gateStem"><span class="gsStemNum gateStemNum">${q.index}.</span>${clean(q.stem)}</h3>
      ${isWrongHere && q.hint ? `
        <div class="gsHint gateHintBox" role="note">
          <span class="gsHintTag gateHintTag">本题答错</span>
          <span>${clean(q.hint)}</span>
        </div>
      ` : ''}
      <div class="gsOptions gateOptions" role="radiogroup" aria-labelledby="gateStem">
        ${q.options.map((opt, optIdx) => {
          const isPicked = picked === opt.key;
          return `<button type="button" class="gsOption gateOption ${isPicked ? 'isPicked' : ''}" data-a="gatePick-${gateIdx}_${opt.key}" id="gateOpt-${optIdx}" role="radio" aria-checked="${isPicked}">
            <span class="gsOptKey gateOptKey">${clean(opt.key)}</span>
            <span class="gsOptText gateOptText">${clean(opt.text)}</span>
          </button>`;
        }).join('')}
      </div>
    </div>

    <footer class="gsFoot gateFoot">
      <button type="button" class="gsSecondaryBtn gateSecBtn" data-a="gatePrev" ${gateIdx === 0 ? 'disabled' : ''}>← 上一题</button>
      <span class="gsProgressNote gateProgressNote">已答 ${answeredCount} / ${qs.length}</span>
      <div class="gsFootRight gateFootRight">
        ${gateIdx < qs.length - 1 ? `<button type="button" class="${(allAnswered || showDualActions || isDirtyAny) ? 'gsSecondaryBtn gateSecBtn' : 'gsPrimaryBtn gateNextBtn'}" data-a="gateNext" ${!picked && !allAnswered ? 'disabled' : ''}><span>下一题</span><span class="gsBtnArrow" aria-hidden="true">→</span></button>` : ''}
        ${(!showDualActions && (gateIdx === qs.length - 1 || allAnswered || isDirtyAny)) ? `<button type="button" id="gateSubmitBtn" class="gsPrimaryBtn gateSubmitBtn ${allAnswered ? 'armed' : 'dormant'}" data-a="gateSubmit" ${allAnswered ? '' : 'disabled'}><span>${isDirtyAny || retaking ? '重新提交验分' : '提交核验'}</span><span class="gsBtnArrow" aria-hidden="true">→</span></button>` : ''}
      </div>
    </footer>

    ${showDualActions ? `
      <div class="gsDualBar gateDualBar" role="group" aria-label="资质未过双路径操作">
        <div class="gsDualButtons gateDualButtons">
          <button type="button" id="gateSubmitBtn" class="gsPrimaryBtn gateSubmitBtn ${allAnswered ? 'armed' : 'dormant'}" data-a="gateRetryOrSubmit" ${isDirtyAny && !allAnswered ? 'disabled' : ''}>
            <span>${isDirtyAny ? '重新提交验分' : '修改错题'}</span>
            <span class="gsBtnArrow" aria-hidden="true">→</span>
          </button>
          ${isRetestReturn
            ? `<button type="button" id="gateReturnPrevBtn" class="gsSecondaryBtn gsBypassBtn gateBypassBtn" data-a="gateReturnPrev">返回「${clean(returnLabel)}」继续</button>`
            : `<button type="button" id="gateBypassBtn" class="gsSecondaryBtn gsBypassBtn gateBypassBtn" data-a="gateBypassEnter">${clean(cleanBypassLabel)}</button>`}
        </div>
      </div>
    ` : ''}
  `;

  return wrap({
    content: quizInner,
    passed: false,
    unfurl: unfurl,
    stageClass: 'gateStage',
    cardClass: 'gateCard',
    ariaLabel: readonly ? (vol + ' · 资质门槛（归档快照 · 未通过）') : (vol + ' · 资质门槛'),
    role: 'group',
    labelledBy: 'gateStem'
  });

  }
  global.DaoanGateScrollView={render};
})(window);
