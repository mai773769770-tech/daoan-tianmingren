/* Local chapter views v13; host still owns the shared toolbar and pouch tools. */
window.JW5Views = ({ state, data, C, esc, btn, field, header, monkey, advance, chartSVG, complete13 }) => {
  const fmt = v => Number(Number(v).toFixed(3)).toLocaleString('zh-CN');
  const angle = v => /致死风险/.test(v) ? '单起死亡人数（人/起）' : v;

  const categoryTotem = {
    '时序分布': { src: '../assets/root_02_ear.png', screen: false },
    '道路设施': { src: 'assets/v11-totem-road.png', screen: false },
    '形态原因': { src: '../assets/root_01_eye.png', screen: false },
    '人车伤亡': { src: '../assets/root_05_body.png', screen: false }
  };

  const divider = () => '<img class="wukong-divider" src="../../wukong-ui-refs/08_ui_ornaments_icons/ui_divider_circle.png" alt="" aria-hidden="true">';

  const stampMark = status => `<span class="ink-impression ${status === '入链' || status === '已入链' ? 'red-ink' : 'black-ink'} ${status.length > 2 ? 'is-three' : ''}" aria-label="卷面印泥 ${status}"><b>${status}</b><small>道安验卷</small></span>`;

  function card(p, sealed = false, torn = false, form = '') {
    const s = state();
    const serial = String(s.seed).slice(-4);
    return `<section class="physical-prediction ${sealed ? 'folded-card' : ''} ${torn ? 'is-torn' : ''}" id="sealCard" style="--tear-x:0px">
      <div class="card-fiber"></div>
      <header><span>开局预判卡</span><b>道安 · ${serial}</b></header>
      ${form || `<div class="original-writing" ${!torn ? 'aria-hidden="true"' : ''}>
        <h3>${esc(angle(p.angle))}</h3>
        <p>${esc(p.causes.join('、'))}</p>
        <blockquote>${esc(p.text)}</blockquote>
      </div>`}
      ${sealed ? `<div class="paper-cover cover-left"></div>
        <div class="paper-cover cover-right"></div>
        <div class="seal-half seal-left"><span>道安</span></div>
        <div class="seal-half seal-right"><span>封存</span></div>
        <img class="sealed-emblem" src="assets/prediction-seal.svg" alt="朱砂封卷印纹">
        ${torn ? '' : btn('', 'tear', 'tear-handle', 'aria-label="撕开封条" aria-description="点击亦可开启，或按住横向拖撕"')}
        <span class="folded-label">开局原话 · 定案方启</span>` : ''}
    </section>`;
  }

  function mission({ scrollFresh = true } = {}) {
    const s = state();
    const gPassed = C.isGatePassed(s);
    const gBypassed = C.isGateBypassed(s);
    const ctaLabel = s.submission
      ? '查看已封存定案卷'
      : (gPassed || gBypassed)
        ? (s.initialSeal ? '继续 21 图数据侦探' : '继续进入案前预判')
        : '启卷入关 · 进入资质门槛';
    return window.DaoanRitual.missionScroll({
      unfurl: scrollFresh,
      label: '卷五任务书：鉴往知来',
      eyebrow: '第五回 · 任务书',
      seal: '任务书',
      title: '卷五 · 鉴往知来',
      lead: '21 份真实交警事故统计原表皆藏案情：从独立预判出发，验明口径、亲手 Excel 绘图并串联证据链。',
      deliverableTitle: '最终交付要求',
      deliverableTag: '21 表验印 + Excel 绘卷 + 表 13 反算定案',
      deliverableText: '完成案前无 AI 预判封存、21 份原表口径核验、上传本人 Excel 绘图、跨表串联推理、表 13 同比反算与撕封定案呈卷。',
      deliverableNote: '正式呈卷后将自动弹出官方 15% 自评窗口，也可随时在「修养 → 四方评价与画像」查看与同步。',
      stepsTitle: '本卷你要做什么',
      steps: [
        { num: '一', title: '资质门槛与案前静思', desc: '通过 5 题门槛测试解锁老猴子 AI，再无 AI 独立封存案前直觉预判。' },
        { num: '二', title: '21 表逐验与 Excel 绘卷', desc: '逐卷核对统计口径（全项/快报）与总体关系（总量/子集），上传亲手绘制的 Excel 图。' },
        { num: '三', title: '线索串联与表 13 拨雾', desc: '将不同原表与图证串联成推理链，反算表 13 基期数据并解读趋势机理。' },
        { num: '四', title: '撕封定案与当场自评', desc: '拆封对照初判完成复盘定案呈卷，并当场完成本卷 15% 自评。' }
      ],
      ctaLabel,
      ctaId: 'acceptOrderBtn',
      ctaAttr: 'data-act="enterFromMission"'
    });
  }

  function gate({ questions = [], idx = 0, reviewOpen = false, retaking = false, scrollFresh = false, returnStep = null, returnLabel = '' } = {}) {
    const s = state();
    const g = C.ensureGate(s);
    const hasCh5ArchiveDetails = (g.lastScore !== null && g.lastScore !== undefined && Number.isFinite(Number(g.lastScore)))
      || Object.keys(g.answers || {}).length > 0;
    if (s.submission && (s.gateArchiveMissing || !hasCh5ArchiveDetails)) {
      const frozenState = typeof s.gateArchivePassed === 'boolean'
        ? s.gateArchivePassed
        : (typeof g.passed === 'boolean' ? g.passed : null);
      const statusSuffix = frozenState === true
        ? '（归档状态：已通过，具体得分未记录；不会混用后续实时补考结果。）'
        : frozenState === false
          ? '（归档状态：未通过 · 未解锁老猴子 AI；不会混用后续实时补考结果。）'
          : '（不会混用后续实时补考结果。）';
      return window.DaoanRitual.gateScroll({
        content: `<header class="gsHead gateCardHead"><h2 class="gsHeading gateHeading">卷五 · 资质门槛</h2><span class="gsStepCount">归档未记录</span></header><div class="gsAnnotation" role="status"><div class="gsAnnotationText">该历史归档未记录门槛明细${statusSuffix}</div></div>`,
        passed: false,
        unfurl: scrollFresh,
        stageClass: 'gateStage',
        cardClass: 'gateCard',
        ariaLabel: '卷五 · 资质门槛（历史归档未记录）',
        role: 'status'
      });
    }
    const isStale = !!(g.staleLocalGate && g.gateAuthoritySource !== 'server_gate_submit_v2');
    const passed = !isStale && C.isGatePassed(s);
    const answers = g.answers || {};
    const isRetaking = passed && !!retaking;
    const wrongSet = isRetaking ? new Set() : new Set(g.wrongIndices || []);
    const totalPoints = questions.length * 2;
    const recordedScore = Number.isFinite(Number(g.lastScore)) ? Number(g.lastScore) : null;

    if (passed && !isRetaking) {
      const passScore = recordedScore !== null ? recordedScore : questions.length;
      const submitCount = Number(g.attempts) || (g.attempted ? 1 : 0);
      const justSubmitted = !!(g.lastSubmittedAt && (Date.now() - Number(g.lastSubmittedAt)) < 1800);
      const canRetakeScore = !s.submission && !g.demoBypass && !g.legacyCompat && questions.length > 0 && passScore < questions.length;
      const canShowReview = questions.length > 0 && (g.demoBypass || g.legacyCompat || passScore >= questions.length);
      const statusLine = (sc, tot) => {
        const pts = sc * 2;
        const prefix = submitCount > 0 ? `第 ${submitCount} 次已提交 · ` : '';
        if (sc >= tot && tot > 0) return `✓ ${prefix}答对 <strong>${sc}/${tot}</strong> 题（${pts}/10 分）· 满分通关，老猴子 AI 已解锁`;
        if (sc >= 3) return `✓ ${prefix}答对 <strong>${sc}/${tot}</strong> 题（${pts}/10 分）· 已解锁老猴子 AI`;
        return `${prefix}答对 <strong>${sc}/${tot}</strong> 题（${pts}/10 分）· 满 3 题解锁 AI`;
      };
      const passStatus = g.demoBypass
        ? '演示通道已启用 · 已解锁老猴子 AI'
        : g.legacyCompat
          ? '已同步进度 · 已解锁老猴子 AI'
          : statusLine(passScore, questions.length);
      const passInner = `
        <header class="gsHead gateCardHead">
          <h2 class="gsHeading gateHeading">卷五 · 资质门槛</h2>
          <span class="gsPassBadge" aria-label="已解锁老猴子 AI">已解锁 AI</span>
        </header>

        <div class="gsAnnotation isPass ${justSubmitted ? 'isJustSubmitted' : ''}" role="status" aria-live="polite">
          <div class="gsAnnotationText">${passStatus}</div>
        </div>

        <div class="gsUnlockHero gateUnlockHero">
          <div class="gsMonkeyMirror gateMonkeyGlow">
            <img src="../ch1-guanlan/assets/old-monkey-avatar.jpg" alt="老猴子已唤醒">
          </div>
          <div class="gsUnlockCopy gateUnlockCopy">
            <p class="gsUnlockLead gateUnlockLead">老猴子 AI 已解锁</p>
            <p class="gsUnlockSub gateUnlockSub">${returnStep
              ? `原有预判、盖章与推论均已保留，点击下方按钮即可返回「${esc(returnLabel)}」继续。`
              : '顶栏与行囊的「老猴子 AI」现已可用；第一步案前预判打坐期间仍会暂停 AI。'}</p>
          </div>
        </div>

        <div class="gsPassActions gatePassActions">
          ${returnStep
            ? `<button type="button" id="gateReturnAfterPassBtn" class="gsPrimaryBtn gatePrimaryBtn" data-act="gateReturnPrev"><span>返回「${esc(returnLabel)}」继续</span><span class="gsBtnArrow" aria-hidden="true">→</span></button>`
            : `<button type="button" id="gateEnterBtn" class="gsPrimaryBtn gatePrimaryBtn" data-act="gateEnterChapter"><span>${s.initialSeal ? '返回影神图鉴继续探案' : '进入案前预判'}</span><span class="gsBtnArrow" aria-hidden="true">→</span></button>`}
          ${canRetakeScore ? `<button type="button" id="gateRetakeScoreBtn" class="gsSecondaryBtn gateRetakeBtn" data-act="gateRetakeForScore">修改错题刷高分</button>` : ''}
          ${canShowReview ? `<button type="button" id="toggleGateReviewBtn" class="gsReviewToggle gateReviewToggle" data-act="toggleGateReview">${reviewOpen ? '收起解析 ▴' : '查看 5 题解析 ▾'}</button>` : ''}
        </div>

        ${canShowReview && reviewOpen ? `
          <div class="gsReviewList gateReviewList" role="region" aria-label="卷五门槛五题标准解析复盘">
            ${questions.map(q => `<div class="gsReviewItem gateReviewItem">
              <div class="gsReviewTop gateReviewTop">
                <b>第 ${q.index} 题 · ${esc(q.stem)}</b>
                <span class="gsReviewAns gateReviewAns">答案：${esc(q.answer)}</span>
              </div>
              <p class="gsReviewExp gateReviewExp">${esc(q.explanation)}</p>
            </div>`).join('')}
          </div>
        ` : ''}
      `;
      return window.DaoanRitual.gateScroll({
        content: passInner,
        passed: true,
        unfurl: scrollFresh,
        stageClass: 'gateStage',
        cardClass: 'gateCard',
        ariaLabel: '卷五 · 资质门槛已通过',
        role: 'status'
      });
    }

    if (!questions.length) {
      return window.DaoanRitual.gateScroll({
        content: '<h2 class="gsHeading gateHeading">题库加载中…</h2>',
        stageClass: 'gateStage',
        cardClass: 'gateCard',
        ariaLabel: '卷五 · 资质门槛'
      });
    }

    const NUMS = ['壹', '贰', '叁', '肆', '伍'];
    const safeIdx = Math.max(0, Math.min(questions.length - 1, idx));
    const q = questions[safeIdx];
    const picked = answers[safeIdx] || '';
    const answeredCount = questions.filter((_, i) => !!answers[i]).length;
    const allAnswered = answeredCount === questions.length;
    const submitCount = Number(g.attempts) || (g.attempted ? 1 : 0);
    const hasAttempted = !!(g.attempted || submitCount > 0);
    const showGradedMarks = hasAttempted && submitCount > 0;
    const lastSub = g.lastSubmittedAnswers || null;
    const isDirtyIndex = i => !!(showGradedMarks && lastSub && String(answers[i] || '') !== String(lastSub[i] || ''));
    const isDirtyAny = !!(showGradedMarks && lastSub && questions.some((_, i) => isDirtyIndex(i)));
    const isWrongHere = showGradedMarks && wrongSet.has(safeIdx) && !isDirtyIndex(safeIdx);
    const wrongList = showGradedMarks ? (g.wrongIndices || []).slice().sort((a, b) => a - b) : [];
    const isRetestReturn = !isRetaking && !!returnStep;
    const showDualActions = !isRetaking && (hasAttempted || isRetestReturn || C.isGateBypassed(s));
    const failScore = recordedScore !== null ? recordedScore : Math.max(0, questions.length - wrongList.length);
    const showFailBanner = !isRetaking && (wrongList.length > 0 || (hasAttempted && !passed));
    const retakeScore = recordedScore !== null ? recordedScore : 3;
    const justSubmitted = !!(g.lastSubmittedAt && (Date.now() - Number(g.lastSubmittedAt)) < 1800);
    const statusLine = (sc, tot) => {
      const pts = sc * 2;
      const prefix = submitCount > 0 ? `第 ${submitCount} 次已提交 · ` : '';
      if (s.submission && !passed) {
        return `${prefix}答对 <strong>${sc}/${tot}</strong> 题（${pts}/10 分）· 本次归档未达到解锁门槛（需答对 ≥3 题），未解锁老猴子 AI`;
      }
      if (sc >= tot && tot > 0) return `✓ ${prefix}答对 <strong>${sc}/${tot}</strong> 题（${pts}/10 分）· 满分通关，老猴子 AI 已解锁`;
      if (sc >= 3) return `✓ ${prefix}答对 <strong>${sc}/${tot}</strong> 题（${pts}/10 分）· 已解锁老猴子 AI`;
      return `${prefix}答对 <strong>${sc}/${tot}</strong> 题（${pts}/10 分），需答对 ≥3 题解锁 AI（标 ✗ 题可修改后重新提交）`;
    };

    const quizInner = `
      <header class="gsHead gateCardHead">
        <h2 class="gsHeading gateHeading">卷五 · ${isRetaking ? '修改错题刷高分' : '资质门槛'}</h2>
        <div class="gsHeadRight">
          <nav class="gsSteps gateStepBar" role="tablist" aria-label="五道资质门槛题进度">
            ${questions.map((_, i) => {
              const isCur = i === safeIdx;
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
              return `<button type="button" class="${cls}" data-act="gateJump" data-idx="${i}" role="tab" aria-selected="${isCur}" aria-label="第 ${i + 1} 题（${stateDesc}）"><span>${NUMS[i] || (i + 1)}</span>${mark ? `<span class="gsMark" aria-hidden="true">${mark}</span>` : ''}</button>`;
            }).join('')}
          </nav>
          <span class="gsStepCount" aria-hidden="true">${safeIdx + 1} / ${questions.length}</span>
        </div>
      </header>

      ${isDirtyAny ? `
        <div class="gsAnnotation isDirty gateDirtyBanner" role="status" aria-live="polite">
          <div class="gsAnnotationText">已修改答案，请点击下方「<strong>重新提交验分</strong>」更新成绩（上次：第 ${submitCount} 次 · 答对 ${isRetaking ? retakeScore : failScore}/${questions.length} 题）</div>
          ${isRetaking ? `<div class="gsRetryChips gateRetryChips"><button type="button" id="gateCancelRetakeBtn" class="gsRetryChip gateRetryChip" data-act="gateCancelRetake">返回通关页</button></div>` : ''}
        </div>
      ` : isRetaking ? `
        <div class="gsAnnotation isRetest gateRetestBanner" role="status" aria-live="polite">
          <div class="gsAnnotationText">${statusLine(retakeScore, questions.length)}</div>
          <div class="gsRetryChips gateRetryChips">
            ${wrongList.map(i => `<button type="button" class="gsRetryChip gateRetryChip ${i === safeIdx ? 'isActive' : ''}" data-act="gateJump" data-idx="${i}">改第 ${i + 1} 题</button>`).join('')}
            <button type="button" id="gateCancelRetakeBtn" class="gsRetryChip gateRetryChip" data-act="gateCancelRetake">返回通关页</button>
          </div>
        </div>
      ` : showFailBanner ? `
        <div class="gsAnnotation gateRetryBanner ${justSubmitted ? 'isJustSubmitted' : ''}" role="status" aria-live="polite">
          <div class="gsAnnotationText gateRetryTitle">${statusLine(failScore, questions.length)}</div>
          ${wrongList.length > 0 ? `<div class="gsRetryChips gateRetryChips">
            ${wrongList.map(i => `<button type="button" class="gsRetryChip gateRetryChip ${i === safeIdx ? 'isActive' : ''}" data-act="gateJump" data-idx="${i}">改第 ${i + 1} 题</button>`).join('')}
          </div>` : ''}
        </div>
      ` : (isRetestReturn ? `
        <div class="gsAnnotation isRetest gateRetestBanner" role="status" aria-live="polite">
          <div class="gsAnnotationText">补考解锁 AI（返回：${esc(returnLabel)}）· 满 3 题解锁 AI</div>
        </div>
      ` : '')}

      <div class="gsQuestionBody gateQuestionBox">
        <h3 class="gsStem gateStem" id="gateStem"><span class="gsStemNum gateStemNum">${q.index}.</span>${esc(q.stem)}</h3>
        ${isWrongHere ? `
          <div class="gsHint gateHintBox" role="note">
            <span class="gsHintTag gateHintTag">本题答错</span>
            <span>${esc(q.hint)}</span>
          </div>
        ` : ''}
        <div class="gsOptions gateOptions" role="radiogroup" aria-labelledby="gateStem">
          ${q.options.map((opt, optIdx) => {
            const isPicked = picked === opt.key;
            return `<button type="button" class="gsOption gateOption ${isPicked ? 'isPicked' : ''}" data-act="gatePick" data-idx="${safeIdx}" data-key="${esc(opt.key)}" id="gateOpt-${optIdx}" role="radio" aria-checked="${isPicked}">
              <span class="gsOptKey gateOptKey">${esc(opt.key)}</span>
              <span class="gsOptText gateOptText">${esc(opt.text)}</span>
            </button>`;
          }).join('')}
        </div>
      </div>

      <footer class="gsFoot gateFoot">
        <button type="button" class="gsSecondaryBtn gateSecBtn" data-act="gatePrev" ${safeIdx === 0 ? 'disabled' : ''}>← 上一题</button>
        <span class="gsProgressNote gateProgressNote">已答 ${answeredCount} / ${questions.length}</span>
        <div class="gsFootRight gateFootRight">
          ${safeIdx < questions.length - 1 ? `<button type="button" class="${(allAnswered || showDualActions || isDirtyAny) ? 'gsSecondaryBtn gateSecBtn' : 'gsPrimaryBtn gateNextBtn'}" data-act="gateNext" ${!picked && !allAnswered ? 'disabled' : ''}><span>下一题</span><span class="gsBtnArrow" aria-hidden="true">→</span></button>` : ''}
          ${(!showDualActions && (safeIdx === questions.length - 1 || allAnswered || isDirtyAny)) ? `<button type="button" id="gateSubmitBtn" class="gsPrimaryBtn gateSubmitBtn ${allAnswered ? 'armed' : 'dormant'}" data-act="gateSubmit" ${allAnswered ? '' : 'disabled'}><span>${isDirtyAny || isRetaking ? '重新提交验分' : '提交核验'}</span><span class="gsBtnArrow" aria-hidden="true">→</span></button>` : ''}
        </div>
      </footer>

      ${showDualActions ? `
        <div class="gsDualBar gateDualBar" role="group" aria-label="资质未过双路径操作">
          <div class="gsDualButtons gateDualButtons">
            <button type="button" id="gateSubmitBtn" class="gsPrimaryBtn gateSubmitBtn ${allAnswered ? 'armed' : 'dormant'}" data-act="gateRetryOrSubmit" ${isDirtyAny && !allAnswered ? 'disabled' : ''}>
              <span>${isDirtyAny ? '重新提交验分' : '修改错题'}</span>
              <span class="gsBtnArrow" aria-hidden="true">→</span>
            </button>
            ${isRetestReturn
              ? `<button type="button" id="gateReturnPrevBtn" class="gsSecondaryBtn gsBypassBtn gateBypassBtn" data-act="gateReturnPrev">返回「${esc(returnLabel)}」继续</button>`
              : `<button type="button" id="gateBypassBtn" class="gsSecondaryBtn gsBypassBtn gateBypassBtn" data-act="gateBypassEnter">暂不用 AI，继续入关</button>`}
          </div>
        </div>
      ` : ''}
    `;

    return window.DaoanRitual.gateScroll({
      content: quizInner,
      passed: false,
      unfurl: scrollFresh,
      stageClass: 'gateStage',
      cardClass: 'gateCard',
      ariaLabel: '卷五 · 资质门槛',
      role: 'group',
      labelledBy: 'gateStem'
    });
  }

  function initial(meta = { phase: 'active', timeText: '05:00', seal: '禁', badgeText: '独立思考 · 严禁使用 AI', tip: '本环节为独立思考环节，严禁使用 AI 工具辅助思考（老猴子已自动封缄）' }) {
    const s = state();
    const locked = !!(s.submission || s.initialSeal);
    const pred = (s.submission ? s.submission.prediction?.answers : null) || s.initialSeal?.answers || s.prediction || { angle: '事故频数', causes: [], text: '' };
    const causesList = Array.isArray(pred.causes) ? pred.causes : [];
    const angleChoices = [
      { value: '事故频数', title: '事故频数', sub: '按全年各类事故发生起数高低判断' },
      { value: '单起死亡人数（人/起）', title: '单起死亡人数（人/起）', sub: '按单起事故致死严重程度判断' }
    ];
    const causeChoices = ['汽车事故最多', '摩托车事故最多', '无隔离超过九成', '正面相撞单起最致命', '坠车单起最致命', '财损与伤亡同向变化', '财损与伤亡走势背离'];
    const ready = !!(causesList.length && String(pred.text || '').trim());
    const sealCls = meta.phase === 'ready' ? 'isReady' : meta.phase === 'done' ? 'isDone' : '';

    return `
      <div class="time sit-time" id="clock" data-phase="${locked ? 'done' : meta.phase}" aria-live="off">
        <strong id="timer">${locked ? '00:00' : meta.timeText}</strong>
        <span class="jinQuietBadge" tabindex="0" aria-describedby="jinQuietTip">
          <span class="jinMiniSeal ${locked ? 'isDone' : sealCls}" aria-hidden="true">${locked ? '解' : meta.seal}</span>
          <span class="jinQuietText">${locked ? (s.submission ? '本卷已封存 · 只读回看' : '封签出定 · 禁字已解') : meta.badgeText}</span>
          <span class="jinQuietTip" id="jinQuietTip" role="tooltip">${locked ? '已完成案前预判封存，当前为只读展示' : meta.tip}</span>
        </span>
        ${locked ? '' : '<div class="sitNoAiNotice" role="note">独立思考环节，严禁使用 AI 工具辅助思考</div>'}
      </div>

      <section class="quiet sit-ch5-quiet" aria-label="听雪静思案前预判区">
        <header class="sitHeader">
          <div class="sitCountryTag">卷五 · 鉴往知来（打坐点 · 真实交警 21 表）</div>
          <h2 class="sitTitle">${locked ? '案前预判 · 已封存' : '听雪静思'}</h2>
          ${locked ? '' : '<div class="sitNoAiBanner" role="status"><span class="sitNoAiDot" aria-hidden="true">禁</span><span>本环节为独立思考环节，严禁使用 AI 工具辅助思考（老猴子已自动封缄）</span></div>'}
        </header>
        <div class="sitForm">
          <div class="sitQ">
            <div class="sitQLabel">一 · 我判断的角度：先以何种尺子审视本区事故？</div>
            <div class="picks sitPicks sitPicks2" role="radiogroup" aria-label="我判断的角度">
              ${angleChoices.map(a => {
                const isOn = angle(pred.angle) === a.value;
                return `<label class="sitPickBtn ${isOn ? 'chosen' : ''}" data-pick-angle="${esc(a.value)}">
                  <input type="radio" name="angle" value="${esc(a.value)}" class="sr-only" ${isOn ? 'checked' : ''} ${locked ? 'disabled' : ''}>
                  <b>${esc(a.title)}</b>
                  <small>${esc(a.sub)}</small>
                </label>`;
              }).join('')}
            </div>
          </div>

          <div class="sitQ">
            <div class="sitQLabel">二 · 案前直觉：凭既有认知勾选你预判成立的命题（可多选）</div>
            <div class="picks sitPicks sitCausesGrid" role="group" aria-label="案前直觉">
              ${causeChoices.map(c => {
                const isOn = causesList.includes(c);
                return `<label class="sitPickBtn sitCauseBtn ${isOn ? 'chosen' : ''}" data-pick-cause="${esc(c)}">
                  <input type="checkbox" name="cause" value="${esc(c)}" class="sr-only" ${isOn ? 'checked' : ''} ${locked ? 'disabled' : ''}>
                  <span>${esc(c)}</span>
                </label>`;
              }).join('')}
            </div>
          </div>

          <div class="sitQ">
            <label class="sitQLabel" for="ch5PredText">三 · 简述判断依据（${locked ? '已封存只读原答' : '封存后开卷查证，写妥即可提前封签'}）</label>
            <textarea id="ch5PredText" class="sitInkField" rows="2" maxlength="4000" data-field="prediction.text" aria-label="简述判断依据" placeholder="写下你的初步判断：最常发生与后果最重可是同一回事？财损与伤亡走势是否同向？" ${locked ? 'readonly' : ''}>${esc(pred.text || '')}</textarea>
            <p class="sitTimeoutHint" id="timeoutHint" hidden></p>
          </div>

          <div class="sitActionRow">
            ${locked
              ? `<button type="button" class="btnInkD sitSealBtn armed" data-act="${s.submission ? 'returnFinalSubmitted' : 'gotoGallery'}"><span>${s.submission ? '返回定案呈卷页' : '前往 21 图逐验'}</span><span class="inkArrow" aria-hidden="true">→</span></button>`
              : `<button type="button" id="sealSitBtn" class="btnInkD sitSealBtn ${ready ? 'armed' : 'pending'}" data-act="seal"><span>朱砂封存 · 开卷验图</span><span class="inkArrow" aria-hidden="true">→</span></button>`}
          </div>
        </div>
      </section>

      ${locked ? '' : '<div class="sit-jinzi-pill" role="status">独立思考环节 · 严禁使用 AI</div>'}
      <div class="sit-footbar" aria-hidden="true">
        <span class="sit-foot-badge">真实交警报表 · 21 份原卷（2025）</span>
        <span class="sit-foot-save">${s.submission ? '本卷已封存' : '本机已存档'}</span>
      </div>`;
  }

  function gallery() {
    const s = state();
    const D = data();
    const n = C.unchecked(s).length;
    const groups = D.tabs.slice(1);

    return `<div class="stage-shell">
      ${header('二十一幅影神图')}
      <div class="gallery-top-bar">
        <nav class="dimension-tabs" aria-label="二十一卷分类筛选">
          ${D.tabs.map(t => btn(t, 'tab', t === (s.viewTab || '总览') ? 'active' : '', `data-tab="${t}"`)).join('')}
          ${btn('待验 ' + n, 'tab', s.viewTab === '待核验' ? 'active' : '', 'data-tab="待核验"')}
        </nav>
        <div class="gallery-quick-actions">
          ${n ? btn('下一待验卷', 'findUnchecked') : ''}
          ${btn('前往线索白板 →', 'next', 'primary')}
        </div>
      </div>
      ${groups.map(g => {
        const tables = D.tables.filter(t => t.category === g && (!s.viewTab || s.viewTab === '总览' || s.viewTab === g || (s.viewTab === '待核验' && C.unchecked(s).includes(t.id))));
        const totem = categoryTotem[g] || { src: '../assets/root_01_eye.png', screen: false };
        return tables.length ? `<section class="atlas-group">
          <h2>${g}<small>${g === '时序分布' ? '01–03' : g === '道路设施' ? '04–11' : g === '形态原因' ? '12–15' : '16–21'}</small></h2>
          <div class="atlas-grid">
            ${tables.map(t => {
              const a = s.audits[t.id];
              const isQual = C.qualified(s, t.id);
              const isDoubt = !!(a?.checked && a.status === '存疑');
              return `<button type="button" class="atlas-card ${isQual ? 'qualified' : ''} ${isDoubt ? 'is-doubt' : ''}" data-act="open" data-id="${t.id}">
                <span class="card-num">${t.id}</span>
                ${C.chartUsable(s, t.id) ? '<span class="card-excel-tag">已传图</span>' : ''}
                <span class="wood-totem"><img class="${totem.screen ? 'blend-screen' : ''}" src="${totem.src}" alt=""></span>
                <h3>${t.title}</h3>
                <span class="card-state">${isQual ? (t.scope === '子集' ? '已入链 · 子集' : '已入链') : isDoubt ? '待复核' : '待验'}</span>
              </button>`;
            }).join('')}
          </div>
        </section>` : '';
      }).join('')}
      <div class="gallery-footer">
        ${advance('携证据 · 前往线索白板 →')}
      </div>
    </div>`;
  }

  function xChart(paperMode = false) {
    const s = state();
    const D = data();
    if (!C.yoyReady(s)) return '';
    const colors = paperMode
      ? ['#a46b14', '#b43828', '#1e7153', '#494e98']
      : ['#ebd08a', '#ed9678', '#8ad0b3', '#b9b1eb'];
    const gridStroke = paperMode ? 'rgba(116, 86, 46, 0.24)' : 'rgba(218, 184, 122, 0.28)';
    const axisStroke = paperMode ? 'rgba(84, 60, 32, 0.68)' : 'rgba(224, 192, 130, 0.68)';
    const bases = D.yoy.map((y, i) => y.current - window.JW5Full13.raw[window.JW5Full13.totalExcelRow - 1][window.JW5Full13.columns[i] + 1]);
    const Y = v => 250 - (v - 60) * 3;
    const rows = D.yoy.map((y, i) => ({
      ...y,
      base: bases[i],
      color: colors[i],
      end: 100 * (1 + y.rate / 100),
      unit: D.metrics[y.metric].unit,
      label: D.metrics[y.metric].label
    }));

    return `<figure class="x-chart ${paperMode ? 'on-paper' : ''}" tabindex="-1">
      <figcaption>四指标背离 · 2024＝100</figcaption>
      <div class="x-chart-grid">
        <div>
          <svg viewBox="0 0 500 310" role="img" aria-label="真实四指标背离折线图">
            ${[60, 80, 100, 120].map(v => `<path d="M55 ${Y(v)}H310" stroke="${gridStroke}" stroke-dasharray="4 5"/><text x="14" y="${Y(v) + 5}">${v}</text>`).join('')}
            <path d="M55 20V270H315" stroke="${axisStroke}" fill="none"/>
            <text x="38" y="294">2024</text>
            <text x="277" y="294">2025</text>
            ${[...rows].sort((a, b) => b.end - a.end).map((r, i) => `<path d="M65 ${Y(100)}L300 ${Y(r.end)}" stroke="${r.color}" stroke-width="3" fill="none"/><circle cx="300" cy="${Y(r.end)}" r="4.5" fill="${r.color}"/><path d="M300 ${Y(r.end)}L325 ${40 + i * 64}H330" stroke="${r.color}" fill="none"/><text x="340" y="${44 + i * 64}" fill="${r.color}">${r.metric === 'loss' ? '财产损失' : r.label} ${r.rate > 0 ? '+' : ''}${r.rate}%</text>`).join('')}
          </svg>
          <small>各指标独立归一，仅比较相对方向；原单位不同不可相加。</small>
        </div>
        <table class="trend-original">
          <caption>2024 vs 2025 原值</caption>
          <thead><tr><th>指标</th><th>2024</th><th>2025</th><th>同比</th></tr></thead>
          <tbody>${rows.map(r => `<tr><th>${r.label}</th><td>${fmt(r.base)}${r.unit}</td><td>${fmt(r.current)}${r.unit}</td><td class="${r.rate < 0 ? 'is-down' : 'is-up'}">${r.rate > 0 ? '+' : ''}${r.rate}%</td></tr>`).join('')}</tbody>
        </table>
      </div>
    </figure>`;
  }

  function mist() {
    const s = state();
    const D = data();
    const qual = C.qualified(s, '13');
    const all = C.yoyReady(s);
    const totalCount = D.yoy.length;
    const okCount = D.yoy.filter(y => qual && s.yoy[y.metric]?.ok && C.correctYoy(y.metric, s.yoy[y.metric].value)).length;
    const remainCount = Math.max(0, totalCount - okCount);
    const isNextPrimary = all || !!s.submission;

    return `<div class="stage-shell">
      ${header('表13 · 2025 同期残卷')}
      ${!qual ? `<div class="missing-evidence"><span>表13尚未入链，验算暂隔离。</span>${btn('复核原卷13', 'review', '', 'data-id="13"')}</div>` : ''}
      <section class="mist-scroll">
        <div class="data-table-wrap">
          <table>
            <caption>表13 · 2025 快报</caption>
            <thead>
              <tr><th>指标</th><th>2025现期</th><th>同比增减</th><th>2024基数</th><th>验算</th></tr>
            </thead>
            <tbody>
              ${D.yoy.map(y => {
                const m = D.metrics[y.metric];
                const a = s.yoy[y.metric];
                const ok = qual && a?.ok && C.correctYoy(y.metric, a.value);
                const wrong = s.mistakes[y.metric] || 0;
                return `<tr>
                  <th>${m.label}<small>（${m.unit}）</small></th>
                  <td>${y.current}${btn('↗', 'wcNumber', 'number-ref', `data-value="${y.current}" aria-label="带入${y.current}到算盘"`)}</td>
                  <td>${y.rate > 0 ? '+' : ''}${y.rate}%${btn('↗', 'wcNumber', 'number-ref', `data-value="${y.rate}" aria-label="带入同比${y.rate}到算盘"`)}</td>
                  <td class="base-cell ${ok ? 'clear' : 'ink-mist'}" data-mist="${y.metric}">
                    <input class="mist-base-input tabular" aria-label="2024${m.label}" data-yoy="${y.metric}" inputmode="decimal" value="${esc(a?.value || '')}" ${qual ? '' : 'disabled'} placeholder="反算基数">
                    <div class="ink-cloud-layer" aria-hidden="true"><i></i><i></i><i></i></div>
                  </td>
                  <td>
                    ${btn(ok ? '已验' : '验算', 'verify', ok ? 'passed' : '', `data-metric="${y.metric}" ${qual ? '' : 'disabled'}`)}
                    ${ok || wrong ? `<p class="calc-hint">${ok ? '墨雾已散' : wrong >= 2 ? '基期＝现期 ÷ (1＋同比÷100)' : '核对同比正负号'}</p>` : ''}
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
        <p class="quiet-hint">容差 ±0.5% · 点数字旁「↗」可送入右上角勘数算盘。</p>
        <div class="mist-action-bar" role="region" aria-label="表13拨雾推进操作栏">
          <div class="mist-action-status">
            <span class="ui-badge ${isNextPrimary ? 'ui-badge-jade' : 'ui-badge-gold'} tabular">${all ? `${totalCount} 项已验算拨雾` : `已验算 ${okCount} / ${totalCount} 项`}</span>
            <span class="mist-action-note">${s.submission ? '本卷已封存 · 可直接前往定案复盘卷回看。' : all ? '四指标已验算拨雾，背离图已展开，可直接进入撕封定案。' : `尚有 ${remainCount} 项未通过验算，可继续定案或随时返回复算`}</span>
          </div>
          ${btn('下一步 · 撕封定案 →', 'mistNext', isNextPrimary ? 'ui-btn-primary mist-next-btn is-ready' : 'ui-btn-secondary mist-next-btn')}
        </div>
        ${all ? xChart(false) + `<section class="unlocked13">
          <div class="unlocked13-head">
            <div>
              <h2>残卷已解锁 · 表 13 完整明细</h2>
              <p class="unlocked-detail">坠车 10 起致 14 死（死亡同比 +100%）。</p>
            </div>
            ${btn('全屏查表13 →', 'review', 'primary', 'data-id="13"')}
          </div>
          <details open><summary>完整明细与 Excel 制图</summary>${complete13()}</details>
        </section>` : ''}
      </section>
      ${all
        ? `<div class="mist-scroll mist-writing-panel">${field('我对背离趋势与机理的解读', 'interpretation', s.interpretation, '写下你对四指标背离走势的解读与尚需核查的证据……')}<div class="next-action">${btn('下一步 · 撕封定案 →', 'mistNext', 'ui-btn-primary mist-next-btn is-ready')}</div></div>`
        : ''}
    </div>`;
  }

  function repairPanel() {
    const s = state();
    const items = C.blockers(s).filter(b => b.step !== 5);
    return items.length ? `<details class="repair-panel ux-missing-bar" tabindex="-1">
      <summary class="ux-missing-summary"><span>定案前尚缺 ${items.length} 项证据</span><span class="ux-missing-toggle">查看并定位</span></summary>
      <div class="ux-missing-list">
        ${items.map((b, i) => `<span style="display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;">${btn(`${'①②③④⑤⑥'[i] || (i + 1) + '.'} ${b.text} · 去第${b.step}步 →`, 'repairStep', 'ux-missing-item', 'data-step="' + b.step + '"')}${b.ids.map(id => btn('复核原卷' + id, 'review', 'ux-missing-item', 'data-id="' + id + '"')).join('')}</span>`).join('')}
      </div>
    </details>` : '';
  }

  function finalPaper(submitted = false) {
    const s = state();
    const D = data();
    const a = submitted ? (s.submission || {}) : null;
    const rawPred = (submitted ? (a?.prediction?.answers || a?.prediction) : null) || s.initialSeal?.answers || s.prediction || {};
    const pred = {
      angle: rawPred.angle || '事故频数',
      causes: Array.isArray(rawPred.causes) ? rawPred.causes : [],
      text: String(rawPred.text || '')
    };
    const links = submitted ? (Array.isArray(a?.links) ? a.links : C.activeLinks(s)) : C.activeLinks(s);
    const reasoning = String((submitted ? (a?.reasoning ?? s.reasoning) : s.reasoning) || '');
    const interpretation = String((submitted ? (a?.interpretation ?? s.interpretation) : (C.yoyReady(s) ? s.interpretation : '')) || '');
    const chartIds = Object.keys((submitted && a?.charts && typeof a.charts === 'object') ? a.charts : (s.charts || {}));
    const chartHtml = chartIds.map(id => chartSVG(id)).filter(Boolean).join('');
    const serial = String(s.seed || '0000').slice(-4);
    const stampDate = new Date((submitted ? a?.at : s.initialSeal?.at) || Date.now()).toLocaleDateString('zh-CN');
    const selfSt = submitted && typeof parent !== 'undefined' && parent?.DaoanAssessmentUI?.getSelfEvalStatus
      ? parent.DaoanAssessmentUI.getSelfEvalStatus(5, a?.id || '')
      : { submitted: false, submissionId: a?.id || '', score: null };
    const selfDone = !!selfSt.submitted;
    const selfScoreTxt = selfDone && selfSt.score != null ? ` · ${Number(selfSt.score).toFixed(1)} 分` : '';

    return `<article class="final-xuan-paper ${submitted ? 'is-submitted' : ''}" aria-label="卷五定案复盘宣纸全卷">
      <div class="xuan-inner-frame">
        <header class="xuan-scroll-head">
          <h2>卷五 · 鉴往知来 · 定案复盘卷</h2>
          <div class="xuan-head-meta">
            <span>道安 · ${serial}</span>
            <span>${stampDate}</span>
            <em class="xuan-status-chop ${submitted ? 'is-done' : ''}">${submitted ? '已定案' : '核对中'}</em>
          </div>
        </header>

        ${submitted ? `<aside class="daoan-self-eval-reminder is-paper ${selfDone ? 'is-done' : 'is-pending'}" data-self-eval-chapter="5" role="region" aria-label="卷五本卷自评">
          <div class="dser-copy">
            <span class="dser-tag">${selfDone ? `已完成本卷自评${selfScoreTxt}` : '待完成本卷自评 · 占总评 15%'}</span>
            <strong>${selfDone ? `本卷 15% 自评已归档锁定${selfScoreTxt}` : '本卷已呈卷 · 请当场完成本卷自评（占总评 15%）'}</strong>
            <p>${selfDone ? '已同步至「修养 → 四方评价与画像」，可点击查看明细或前往查看四方总评。' : '点击右侧按钮直接弹出官方 15% 自评窗，提交后与「修养」四方总评实时同步。'}</p>
          </div>
          <div class="dser-ops">
            <button type="button" class="dser-btn ${selfDone ? 'is-secondary' : 'is-primary'}" data-act="openSelfEval">${selfDone ? '查看本卷自评' : '完成本卷自评'}</button>
            <button type="button" class="dser-link" data-act="gotoXiuyangEval">去修养看四方评价 →</button>
            <button type="button" class="dser-btn is-next" data-act="nextChapter">前往卷六 →</button>
          </div>
        </aside>` : `<aside class="daoan-self-eval-reminder is-paper is-presubmit" data-self-eval-chapter="5" role="region" aria-label="卷五本卷自评提示">
          <div class="dser-copy">
            <span class="dser-tag">章末自评 · 占总评 15%</span>
            <strong>定案呈卷后将自动弹出本卷自评窗口</strong>
            <p>正式呈卷后可当场完成本卷 15% 官方自评，并与「修养 → 四方评价与画像」实时双向同步。</p>
          </div>
        </aside>`}

        <section class="xuan-band xuan-compare-band">
          <div class="xuan-col xuan-col-pred">
            <h3 class="xuan-sec-title"><span>壹</span>开局预判原话</h3>
            <div class="xuan-pred-clean">
              <p class="xuan-pred-angle"><b>初判视角：</b>${esc(angle(pred.angle))}</p>
              <div class="xuan-cause-pills">${pred.causes.map(c => `<span>${esc(c)}</span>`).join('')}</div>
              <blockquote class="xuan-quote">${esc(pred.text)}</blockquote>
            </div>
          </div>

          <div class="xuan-col xuan-col-evidence">
            <h3 class="xuan-sec-title"><span>贰</span>绘卷与证据链</h3>
            ${chartHtml ? `<div class="xuan-charts">${chartHtml}</div>` : '<p class="xuan-empty-note">尚未上传有效 Excel 绘卷图，请回第二步上传。</p>'}
            <div class="xuan-links-clean">
              ${links.length ? links.map(l => `<p class="xuan-link-item">◆ ${esc(l.text)}</p>`).join('') : '<p class="xuan-empty-note">尚无有效连线，请回第三步串联。</p>'}
              ${reasoning ? `<div class="xuan-reasoning-quote"><p>${esc(reasoning)}</p></div>` : ''}
            </div>
          </div>
        </section>

        <section class="xuan-band xuan-yoy-band">
          <h3 class="xuan-sec-title"><span>叁</span>表 13 同期背离印证</h3>
          ${C.yoyReady(s) || submitted ? xChart(true) : '<p class="xuan-empty-note">请先回第四步完成表 13 拨雾验算。</p>'}
          ${interpretation ? `<div class="xuan-interp-clean"><b>趋势解读：</b><span>${esc(interpretation)}</span></div>` : ''}
        </section>

        <section class="xuan-band xuan-verdict-band">
          <h3 class="xuan-sec-title"><span>肆</span>落笔定案</h3>
          ${submitted ? `
            <div class="xuan-verdict-final">
              <div class="xuan-final-block">
                <h4>事故规律归纳</h4>
                <p>${esc(a?.reflection || s.reflection || '')}</p>
              </div>
              <div class="xuan-final-block">
                <h4>交通安全改善建议</h4>
                <p>${esc(a?.suggestion || s.suggestion || '')}</p>
              </div>
              <div class="final-vermilion-chop" aria-label="朱砂定案大印 鉴往知来 · 规律已现">
                <b>鉴往知来</b>
                <span>规律已现</span>
              </div>
            </div>
          ` : `
            <div class="xuan-writing-grid">
              <label class="xuan-field">
                <span>事故规律归纳</span>
                <textarea data-field="reflection" aria-label="我的规律与预判复盘" maxlength="4000" placeholder="对照开局预判与各表数据，归纳事故规律……">${esc(s.reflection)}</textarea>
              </label>
              <label class="xuan-field">
                <span>交通安全改善建议</span>
                <textarea data-field="suggestion" aria-label="我的具体改善建议" maxlength="4000" placeholder="面向具体风险路段、人群或设施，提出可验证措施……">${esc(s.suggestion)}</textarea>
              </label>
            </div>
            <div class="xuan-submit-row">
              ${btn('正式呈卷定案', 'submit', 'xuan-submit-chop')}
            </div>
          `}
        </section>

        ${submitted ? `
          <section class="xuan-band xuan-reference-band">
            <h3 class="xuan-sec-title"><span>伍</span>参考复盘对照</h3>
            <div class="xuan-ref-body">
              <p><b>频数与后果背离：</b>表 12 正面相撞 44 起致 11 死，坠车仅 10 起却致 14 死（1.4 人/起），频数最高与单起后果最重并非同一形态。表 14 快报 149 起与表 15 全项 144 起是同年登记口径差异，不能视为年度下降。</p>
              <p><b>总体与子集边界：</b>表 18 全项 144 起中机动车 143 起；表 16 无驾驶证 36 起，表 17 持证有驾龄 107 起。表 11 无隔离 141/144＝97.92%；表 18 摩托车 69 起、汽车 67 起。应进一步查表 3 时段、表 20 人员类型和表 21 年龄；边际分布不直接证明个案重合或因果。</p>
              <p><b>跨年背离警示：</b>表 13 起数、死亡、受伤分别上升 14.62%、8.70%、20.10%，直接财产损失下降 36.68%；不宜用财损下降代替伤亡改善。</p>
            </div>
            ${(a?.isolated?.links?.length || a?.isolated?.charts?.length) ? `
              <p class="xuan-isolated-note">隔离草稿留痕：${a?.isolated?.links?.length || 0} 条旧线、${a?.isolated?.charts?.length || 0} 张旧图未计入定案。</p>
            ` : ''}
            <details class="xuan-atlas-drawer">
              <summary>二十一卷原表留痕</summary>
              <div class="review-atlas">${D.tables.map(t => btn(`${t.id} ${t.title}`, 'open', '', 'data-id="' + t.id + '"')).join('')}</div>
            </details>
            <footer class="xuan-colophon">真实交警 21 表 · 本地 Excel 成图 · 离线规则教官 · 本浏览器存档</footer>
          </section>
        ` : ''}
      </div>
    </article>`;
  }

  function finale() {
    const s = state();
    if (s.submission) return review();
    const isolated = C.isolatedLinks(s).length;
    const oldCharts = Object.keys(s.charts).filter(id => !C.chartUsable(s, id)).length;

    const staleGateWarn = (s.gate?.staleLocalGate && s.gate?.gateAuthoritySource !== 'server_gate_submit_v2')
      ? `<aside class="draft-warning" role="alert">检测到本地旧版门槛记录尚未在服务端核验计分，请重新完成本卷 5 题门槛（占 10 分）以确保 AI 评分完整（已做的验卷、图证与草稿均保留）。${btn('去补测 5 题门槛 →', 'repairStep', '', 'data-step="0"')}</aside>`
      : '';

    return `<div class="stage-shell finale-scroll">
      ${s.torn ? '' : header('撕封条 · 定案复盘')}
      ${staleGateWarn}
      ${repairPanel()}
      ${isolated || oldCharts ? `<aside class="draft-warning">旧线 ${isolated} 条、失格绘卷 ${oldCharts} 张已隔离，不阻定案。${btn('回白板复核', 'repairStep', '', 'data-step="3"')}</aside>` : ''}
      ${s.torn ? finalPaper(false) : `<section class="seal-stage">
        ${card(s.initialSeal.answers, true, false)}
        <p class="tear-instruction">拖撕或点击朱砂封条，启封定案复盘卷</p>
      </section>`}
    </div>`;
  }

  function review() {
    return `<div class="stage-shell review-scroll">
      ${finalPaper(true)}
    </div>`;
  }

  return { mission, gate, initial, gallery, mist, xChart, finale, review, card, stampMark, repairPanel };
};
