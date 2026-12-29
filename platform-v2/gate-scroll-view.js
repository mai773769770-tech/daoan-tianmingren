/* Shared gate layout extracted from chapter one's physical scroll. Chapter adapters own answers and qualification rules. */
(function(global){
  'use strict';
  const clean=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function statusLine(score, total, threshold) {
    const pts = score * 2;
    if (score >= total && total > 0) return `<strong>${score}/${total}</strong> 题全对（${pts} 分）· 已解锁老猴子 AI`;
    if (score >= threshold) return `答对 <strong>${score}/${total}</strong> 题（${pts} 分）· 已解锁老猴子 AI`;
    return `答对 <strong>${score}/${total}</strong> 题（${pts} 分）· 满 ${threshold} 题解锁 AI`;
  }
  function render({questions:qs=[],passed=false,gate:g={},index:gateIdx=0,returnScene='',returnLabel='',hasTask=false,
    attempted=false,bypassed=false,retaking=false,allowRetakeForHigher=true,unfurl=false,reviewOpen:gateReviewOpen=false,reviewAllowed=true,allowBypass=true,
    threshold=3,vol='卷一',chapterTitle='五洲观澜',monkeyImage='ch1-guanlan/assets/old-monkey-avatar.jpg',
    continueLabel='进入本关',bypassLabel='暂不用 AI，继续入关',
    passNote='',
    decorate=html=>html}={}) {
    const answers=g.answers||{},wrongSet=new Set(g.wrongIndices||[]);
    const act=(action,label,cls='',disabled=false,attrs='')=>`<button type="button" class="${cls}" data-a="${action}" ${disabled?'disabled':''} ${attrs}>${label}</button>`;
    const wrap=options=>decorate(global.DaoanRitual.gateScroll(options));
    const recordedScore=Number.isFinite(Number(g.lastScore))?Number(g.lastScore):null;

  if (passed && !retaking) {
    const passScore=recordedScore!==null?recordedScore:qs.length;
    const canRetakeScore=allowRetakeForHigher&&!g.demoBypass&&!g.legacyCompat&&qs.length>0&&passScore<qs.length;
    const canShowReview=reviewAllowed&&qs.length>0&&(g.demoBypass||g.legacyCompat||passScore>=qs.length);
    const passStatus = g.demoBypass
      ? '演示通道已启用 · 已解锁老猴子 AI'
      : g.legacyCompat
        ? '已同步进度 · 已解锁老猴子 AI'
        : statusLine(passScore, qs.length, threshold);
    const passInner = `
      <header class="gsHead gateCardHead">
        <h2 class="gsHeading gateHeading">${clean(vol)} · 资质门槛</h2>
        <span class="gsPassBadge" aria-label="已解锁老猴子 AI">已解锁 AI</span>
      </header>

      <div class="gsAnnotation isPass" role="status">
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
        ${canRetakeScore ? act('gateRetakeForScore', '重考刷高分', 'gsSecondaryBtn gateRetakeBtn', false, 'id="gateRetakeScoreBtn"') : ''}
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
      ariaLabel: vol+' · 资质门槛已通过',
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
  const isWrongHere = !retaking && wrongSet.has(gateIdx);
  const wrongList = retaking ? [] : (g.wrongIndices || []).slice().sort((a, b) => a - b);
  const hasAttempted = attempted;
  const isRetestReturn = !retaking && !!returnScene;
  const showDualActions = !retaking && allowBypass && (hasAttempted || isRetestReturn || bypassed);
  const failScore = recordedScore !== null ? recordedScore : Math.max(0, qs.length - wrongList.length);
  const showFailBanner = !retaking && (wrongList.length > 0 || (hasAttempted && !passed));
  const retakeScore = recordedScore !== null ? recordedScore : threshold;
  const cleanBypassLabel = (!bypassLabel || bypassLabel === '暂不解锁 AI，直接入关') ? '暂不用 AI，继续入关' : bypassLabel;

  const quizInner = `
    <header class="gsHead gateCardHead">
      <h2 class="gsHeading gateHeading">${clean(vol)} · ${retaking ? '重考刷高分' : '资质门槛'}</h2>
      <div class="gsHeadRight">
        <nav class="gsSteps gateStepBar" role="tablist" aria-label="五道资质门槛题进度">
          ${qs.map((_, i) => {
            const isCur = i === gateIdx;
            const isAns = !!answers[i];
            const isRev = !retaking && wrongSet.has(i);
            const cls = ['gsStepNode', 'gateStepNode', isCur ? 'isCurrent' : '', isAns ? 'isAnswered' : '', isRev ? 'isNeedsReview' : ''].filter(Boolean).join(' ');
            return `<button type="button" class="${cls}" data-a="gateJump-${i}" role="tab" aria-selected="${isCur}" aria-label="第 ${i + 1} 题${isRev ? '（待重审）' : isAns ? '（已答）' : '（未答）'}">${i + 1}</button>`;
          }).join('')}
        </nav>
        <span class="gsStepCount" aria-hidden="true">${gateIdx + 1} / ${qs.length}</span>
      </div>
    </header>

    ${g.resultNote ? `<div class="gsAnnotation qualification-result" role="status"><div class="gsAnnotationText">${clean(g.resultNote)}</div></div>` : ''}
    ${retaking ? `
      <div class="gsAnnotation isRetest gateRetestBanner" role="status" aria-live="polite">
        <div class="gsAnnotationText">${statusLine(retakeScore, qs.length, threshold)}</div>
        <div class="gsRetryChips gateRetryChips">
          <button type="button" id="gateCancelRetakeBtn" class="gsRetryChip gateRetryChip" data-a="gateCancelRetake">返回通关页</button>
        </div>
      </div>
    ` : showFailBanner ? `
      <div class="gsAnnotation gateRetryBanner" role="status" aria-live="polite">
        <div class="gsAnnotationText gateRetryTitle">${statusLine(failScore, qs.length, threshold)}</div>
        ${wrongList.length > 0 ? `<div class="gsRetryChips gateRetryChips">
          ${wrongList.map(idx => `<button type="button" class="gsRetryChip gateRetryChip ${idx === gateIdx ? 'isActive' : ''}" data-a="gateJump-${idx}">第 ${idx + 1} 题</button>`).join('')}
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
          <span class="gsHintTag gateHintTag">提示</span>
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
        ${gateIdx < qs.length - 1 ? `<button type="button" class="${(allAnswered || showDualActions) ? 'gsSecondaryBtn gateSecBtn' : 'gsPrimaryBtn gateNextBtn'}" data-a="gateNext" ${!picked && !allAnswered ? 'disabled' : ''}><span>下一题</span><span class="gsBtnArrow" aria-hidden="true">→</span></button>` : ''}
        ${(!showDualActions && (gateIdx === qs.length - 1 || allAnswered)) ? `<button type="button" id="gateSubmitBtn" class="gsPrimaryBtn gateSubmitBtn ${allAnswered ? 'armed' : 'dormant'}" data-a="gateSubmit" ${allAnswered ? '' : 'disabled'}><span>${retaking ? '提交更新分数' : '提交核验'}</span><span class="gsBtnArrow" aria-hidden="true">→</span></button>` : ''}
      </div>
    </footer>

    ${showDualActions ? `
      <div class="gsDualBar gateDualBar" role="group" aria-label="资质未过双路径操作">
        <div class="gsDualButtons gateDualButtons">
          <button type="button" id="gateSubmitBtn" class="gsPrimaryBtn gateSubmitBtn ${allAnswered ? 'armed' : 'dormant'}" data-a="gateRetryOrSubmit">
            <span>重新作答解锁 AI</span>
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
    ariaLabel: vol+' · 资质门槛',
    role: 'group',
    labelledBy: 'gateStem'
  });

  }
  global.DaoanGateScrollView={render};
})(window);
