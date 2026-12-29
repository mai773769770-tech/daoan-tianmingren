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
        ${torn ? '' : btn('撕开封条', 'tear', 'tear-handle', 'aria-label="撕开封条" aria-description="点击亦可开启，或按住横向拖撕"')}
        <span class="folded-label">开局原话 · 定案方启</span>` : ''}
    </section>`;
  }

  function gate({ questions = [], idx = 0, reviewOpen = false, retaking = false, scrollFresh = false, returnStep = null, returnLabel = '' } = {}) {
    const s = state();
    const g = C.ensureGate(s);
    const isStale = !!(g.staleLocalGate && g.gateAuthoritySource !== 'server_gate_submit_v2');
    const passed = !isStale && C.isGatePassed(s);
    const answers = g.answers || {};
    const isRetaking = passed && !!retaking;
    const wrongSet = isRetaking ? new Set() : new Set(g.wrongIndices || []);
    const totalPoints = questions.length * 2;
    const recordedScore = Number.isFinite(Number(g.lastScore)) ? Number(g.lastScore) : null;

    if (passed && !isRetaking) {
      const passScore = recordedScore !== null ? recordedScore : questions.length;
      const passPoints = passScore * 2;
      const canRetakeScore = !s.submission && !g.demoBypass && !g.legacyCompat && questions.length > 0 && passScore < questions.length;
      const canShowReview = questions.length > 0 && (g.demoBypass || g.legacyCompat || passScore >= questions.length);
      const passInner = `
        <header class="gsHead gateCardHead">
          <div class="gsHeadLeft">
            <span class="gsTitleSeal" aria-hidden="true">验讫</span>
            <div class="gsTitleGroup">
              <div class="gsEyebrow kicker">卷五 · 鉴往知来 · 资质试炼</div>
              <h2 class="gsHeading gateHeading">资质已核 · 老猴子法器已启</h2>
            </div>
          </div>
          <span class="gsPassStamp gateStatusSeal isUnlocked" aria-label="准予启法">准予启法</span>
        </header>

        <div class="gsUnlockHero gateUnlockHero">
          <div class="gsMonkeyMirror gateMonkeyGlow">
            <img src="../ch1-guanlan/assets/old-monkey-avatar.jpg" alt="老猴子已唤醒">
          </div>
          <div class="gsUnlockCopy gateUnlockCopy">
            <p class="gsUnlockLead gateUnlockLead">${g.demoBypass
              ? '已通过教师演示快捷通道启用本关资质，顶栏「法器」、随身行囊「法器」与卷五 Excel 区老猴子已同步启封。'
              : g.legacyCompat
                ? '已平滑兼容你的既有探案存档，顶栏「法器」、随身行囊「法器」与卷五 Excel 区老猴子保持启封状态。'
                : `已通过门槛解锁老猴子（答对 ${passScore}/${questions.length} 题 · 计 ${passPoints}/${totalPoints} 分）。顶栏「法器」、随身行囊「法器」与卷五 Excel 区老猴子已同步解锁。`}</p>
            <p class="gsUnlockSub gateUnlockSub">${returnStep
              ? `你先前的案前预判、验卷盖章、上传图、画布连线与表 13 计算进度均完整保留，点击下方按钮即可无缝返回「${esc(returnLabel)}」继续；第一步案前打坐期间禁字诀仍严格封缄。`
              : '提醒：老猴子可在第二步盖章原表与第四步表 13 解锁后的 Excel 制图区随时助你避坑选区与双轴作图；第一步「一 · 案前预判（打坐）」开启禁字诀期间仍严格封缄，封签后即时恢复。'}</p>
          </div>
        </div>

        <div class="gsPassActions gatePassActions">
          ${returnStep
            ? `<button type="button" id="gateReturnAfterPassBtn" class="gsPrimaryBtn gatePrimaryBtn" data-act="gateReturnPrev"><span class="gsBtnSeal" aria-hidden="true">返</span><span>返回刚才环节继续（${esc(returnLabel)}）</span><span class="gsBtnArrow" aria-hidden="true">→</span></button>`
            : `<button type="button" id="gateEnterBtn" class="gsPrimaryBtn gatePrimaryBtn" data-act="gateEnterChapter"><span class="gsBtnSeal" aria-hidden="true">启</span><span>${s.initialSeal ? '返回影神图鉴继续探案' : '启程静思 · 进入案前预判'}</span><span class="gsBtnArrow" aria-hidden="true">→</span></button>`}
          ${canRetakeScore ? `<button type="button" id="gateRetakeScoreBtn" class="gsSecondaryBtn gateRetakeBtn" data-act="gateRetakeForScore">重考刷高分</button>` : ''}
          ${canShowReview ? `<button type="button" id="toggleGateReviewBtn" class="gsReviewToggle gateReviewToggle" data-act="toggleGateReview">${reviewOpen ? '收起 5 题原解析 ▴' : '查看 5 题原解析复盘 ▾'}</button>` : ''}
        </div>

        ${canShowReview && reviewOpen ? `
          <div class="gsReviewList gateReviewList" role="region" aria-label="卷五门槛五题标准解析复盘">
            ${questions.map(q => `<div class="gsReviewItem gateReviewItem">
              <div class="gsReviewTop gateReviewTop">
                <b>第 ${q.index} 题 · ${esc(q.stem)}</b>
                <span class="gsReviewAns gateReviewAns">标准答案：${esc(q.answer)}</span>
              </div>
              <p class="gsReviewExp gateReviewExp">解析：${esc(q.explanation)}</p>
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
        ariaLabel: '卷五资质已核 · 老猴子法器已启',
        role: 'status'
      });
    }

    if (!questions.length) {
      return window.DaoanRitual.gateScroll({
        content: '<h2 class="gsHeading gateHeading">题库加载中…</h2>',
        stageClass: 'gateStage',
        cardClass: 'gateCard',
        ariaLabel: '序 · 资质门槛'
      });
    }

    const safeIdx = Math.max(0, Math.min(questions.length - 1, idx));
    const q = questions[safeIdx];
    const picked = answers[safeIdx] || '';
    const answeredCount = questions.filter((_, i) => !!answers[i]).length;
    const allAnswered = answeredCount === questions.length;
    const isWrongHere = !isRetaking && wrongSet.has(safeIdx);
    const wrongList = isRetaking ? [] : (g.wrongIndices || []).slice().sort((a, b) => a - b);
    const hasAttempted = !!(g.attempted || (g.attempts || 0) > 0);
    const isRetestReturn = !isRetaking && !!returnStep;
    const showDualActions = !isRetaking && (hasAttempted || isRetestReturn || C.isGateBypassed(s));
    const failScore = recordedScore !== null ? recordedScore : Math.max(0, questions.length - wrongList.length);
    const showFailBanner = !isRetaking && (wrongList.length > 0 || (hasAttempted && !passed));
    const zhCaps = ['壹', '贰', '叁', '肆', '伍'];

    const quizInner = `
      <header class="gsHead gateCardHead">
        <div class="gsHeadLeft">
          <span class="gsTitleSeal" aria-hidden="true">${isRetaking ? '刷分' : '启法'}</span>
          <div class="gsTitleGroup">
            <div class="gsEyebrow kicker">卷五 · 鉴往知来 · 资质试炼${isRetaking ? ' · 重考刷高分' : isRetestReturn ? ` · 补考通道（来自 ${esc(returnLabel)}）` : ''}</div>
            <h2 class="gsHeading gateHeading">${isRetaking ? '重考五题 · 冲刺满分' : '五题启法 · 唤醒老猴子'}</h2>
          </div>
        </div>
        <nav class="gsSteps gateStepBar" role="tablist" aria-label="五道资质门槛题进度">
          ${questions.map((_, i) => {
            const isCur = i === safeIdx;
            const isAns = !!answers[i];
            const isRev = !isRetaking && wrongSet.has(i);
            const cls = ['gsStepNode', 'gateStepNode', isCur ? 'isCurrent' : '', isAns ? 'isAnswered' : '', isRev ? 'isNeedsReview' : ''].filter(Boolean).join(' ');
            return `<button type="button" class="${cls}" data-act="gateJump" data-idx="${i}" role="tab" aria-selected="${isCur}" aria-label="第 ${i + 1} 题${isRev ? '（待重审）' : isAns ? '（已择）' : '（待答）'}">
              <span class="gsStepNum gateStepIdx">${zhCaps[i] || (i + 1)}</span>
              <span class="gsStepMark gateStepState">${isRev ? '待重审' : isAns ? `已择 ${esc(answers[i])}` : '待答'}</span>
            </button>`;
          }).join('')}
        </nav>
      </header>

      ${isRetaking ? `
        <div class="gsAnnotation isRetest gateRetestBanner" role="status" aria-live="polite">
          <div class="gsAnnotationText">重考刷高分 · 老猴子已保持解锁（当前记录答对 <strong>${recordedScore ?? 3}/${questions.length}</strong> 题 · 计 <strong>${(recordedScore ?? 3) * 2}/${totalPoints} 分</strong>）。提交完整 5 题后将按本次作答更新权威门槛分。</div>
          <div class="gsRetryChips gateRetryChips">
            <button type="button" id="gateCancelRetakeBtn" class="gsRetryChip gateRetryChip" data-act="gateCancelRetake">返回通关页</button>
          </div>
        </div>
      ` : showFailBanner ? `
        <div class="gsAnnotation gateRetryBanner" role="status" aria-live="polite">
          <div class="gsAnnotationText gateRetryTitle">朱批笺注 · 当前答对 <strong>${failScore}/${questions.length}</strong> 题（计 <strong>${failScore * 2}/${totalPoints} 分</strong>，未达 3 题解锁线；本次实分已记录，不剧透答案）：修改重验达 3 题即刻解锁老猴子，亦可${isRetestReturn ? `先返回「${esc(returnLabel)}」继续` : '暂不解锁 AI 直接入关'}。</div>
          ${wrongList.length > 0 ? `<div class="gsRetryChips gateRetryChips">
            ${wrongList.map(i => `<button type="button" class="gsRetryChip gateRetryChip ${i === safeIdx ? 'isActive' : ''}" data-act="gateJump" data-idx="${i}">重审第 ${i + 1} 题 →</button>`).join('')}
          </div>` : ''}
        </div>
      ` : (isRetestReturn ? `
        <div class="gsAnnotation isRetest gateRetestBanner" role="status" aria-live="polite">
          <div class="gsAnnotationText">正在从「<strong>${esc(returnLabel)}</strong>」补考资质门槛 · 已有预判、盖章、上传图与推论完整保留，答对 ≥ 3 题即启老猴子（每题 2 分，满分 10 分）。</div>
        </div>
      ` : '')}

      <div class="gsQuestionBody gateQuestionBox">
        <h3 class="gsStem gateStem" id="gateStem"><span class="gsStemNum gateStemNum">${q.index}.</span>${esc(q.stem)}</h3>
        ${isWrongHere ? `
          <div class="gsHint gateHintBox" role="note">
            <span class="gsHintTag gateHintTag">朱批方向提示</span>
            <span>${esc(q.hint)}</span>
          </div>
        ` : ''}
        <div class="gsOptions gateOptions" role="radiogroup" aria-labelledby="gateStem">
          ${q.options.map((opt, optIdx) => {
            const isPicked = picked === opt.key;
            return `<button type="button" class="gsOption gateOption ${isPicked ? 'isPicked' : ''}" data-act="gatePick" data-idx="${safeIdx}" data-key="${esc(opt.key)}" id="gateOpt-${optIdx}" role="radio" aria-checked="${isPicked}">
              <span class="gsOptKey gateOptKey">${esc(opt.key)}</span>
              <span class="gsOptText gateOptText">${esc(opt.text)}</span>
              <span class="gsOptPickedSeal" aria-hidden="true">已择</span>
            </button>`;
          }).join('')}
        </div>
      </div>

      <footer class="gsFoot gateFoot">
        <button type="button" class="gsSecondaryBtn gateSecBtn" data-act="gatePrev" ${safeIdx === 0 ? 'disabled' : ''}>← 上一题</button>
        <span class="gsProgressNote gateProgressNote">已答 ${answeredCount} / ${questions.length} 题<span class="gsProgressSub">${showDualActions ? '本次实分已记录 · 不靠 AI 亦可完成全卷' : '答对 ≥ 3 题即启老猴子（每题 2 分，满分 10 分）'}</span></span>
        <div class="gsFootRight gateFootRight">
          ${safeIdx < questions.length - 1 ? `<button type="button" class="${(allAnswered || showDualActions) ? 'gsSecondaryBtn gateSecBtn' : 'gsPrimaryBtn gateNextBtn'}" data-act="gateNext" ${!picked && !allAnswered ? 'disabled' : ''}><span>下一题</span><span class="gsBtnArrow" aria-hidden="true">→</span></button>` : ''}
          ${(!showDualActions && (safeIdx === questions.length - 1 || allAnswered)) ? `<button type="button" id="gateSubmitBtn" class="gsPrimaryBtn gateSubmitBtn ${allAnswered ? 'armed' : 'dormant'}" data-act="gateSubmit" ${allAnswered ? '' : 'disabled'}><span class="gsBtnSeal" aria-hidden="true">${isRetaking ? '刷' : '呈'}</span><span>${isRetaking ? '提交五题 · 更新门槛分' : '呈验五题 · 唤醒老猴子'}</span><span class="gsBtnArrow" aria-hidden="true">→</span></button>` : ''}
        </div>
      </footer>

      ${showDualActions ? `
        <div class="gsDualBar gateDualBar" role="group" aria-label="资质未过双路径操作">
          <div class="gsDualButtons gateDualButtons">
            <button type="button" id="gateSubmitBtn" class="gsPrimaryBtn gateSubmitBtn ${allAnswered ? 'armed' : 'dormant'}" data-act="gateRetryOrSubmit">
              <span class="gsBtnSeal" aria-hidden="true">验</span>
              <span>重新作答 · 解锁老猴子</span>
              <span class="gsBtnArrow" aria-hidden="true">→</span>
            </button>
            ${isRetestReturn
              ? `<button type="button" id="gateReturnPrevBtn" class="gsSecondaryBtn gsBypassBtn gateBypassBtn" data-act="gateReturnPrev">返回刚才环节继续（${esc(returnLabel)}）</button>`
              : `<button type="button" id="gateBypassBtn" class="gsSecondaryBtn gsBypassBtn gateBypassBtn" data-act="gateBypassEnter">暂不解锁 AI，直接入关</button>`}
          </div>
          <p class="gsDualNote gateDualNote">${isRetestReturn
            ? '修改待重审题目后点主钮即刻复验解锁；暂不解锁亦可随时返回原环节，进度零丢失。'
            : '本次 5 题实分已记录；暂不解锁 AI 亦可顺畅完成全卷并呈卷，随时可点 Excel 区铜锁头像、顶栏「法器」或门槛节点重考解锁并刷新分数。'}</p>
        </div>
      ` : ''}
    `;

    return window.DaoanRitual.gateScroll({
      content: quizInner,
      passed: false,
      unfurl: scrollFresh,
      stageClass: 'gateStage',
      cardClass: 'gateCard',
      ariaLabel: '序 · 资质门槛：5 题唤醒老猴子法器',
      role: 'group',
      labelledBy: 'gateStem'
    });
  }

  function initial(meta = { phase: 'active', timeText: '05:00', seal: '禁', badgeText: '禁字诀 · AI 暂退', tip: '封存案前预判后老猴子法器自动解封；写妥可随时提前封签' }) {
    const s = state();
    const angleChoices = [
      { value: '事故频数', title: '事故频数', sub: '按全年各类事故发生起数高低判断' },
      { value: '单起死亡人数（人/起）', title: '单起死亡人数（人/起）', sub: '按单起事故致死严重程度判断' }
    ];
    const causeChoices = ['汽车事故最多', '摩托车事故最多', '无隔离超过九成', '正面相撞单起最致命', '坠车单起最致命', '财损与伤亡同向变化', '财损与伤亡走势背离'];
    const ready = !!(s.prediction.causes.length && s.prediction.text.trim());
    const sealCls = meta.phase === 'ready' ? 'isReady' : meta.phase === 'done' ? 'isDone' : '';

    return `
      <div class="time sit-time" id="clock" data-phase="${meta.phase}" aria-live="off">
        <strong id="timer">${meta.timeText}</strong>
        <span class="jinQuietBadge" tabindex="0" aria-describedby="jinQuietTip">
          <span class="jinMiniSeal ${sealCls}" aria-hidden="true">${meta.seal}</span>
          <span class="jinQuietText">${meta.badgeText}</span>
          <span class="jinQuietTip" id="jinQuietTip" role="tooltip">${meta.tip}</span>
        </span>
      </div>

      <section class="quiet sit-ch5-quiet" aria-label="听雪静思案前预判区">
        <header class="sitHeader">
          <div class="sitCountryTag">卷五 · 鉴往知来（打坐点 · 真实交警 21 表）</div>
          <h2 class="sitTitle">听雪静思</h2>
        </header>
        <div class="sitForm">
          <div class="sitQ">
            <div class="sitQLabel">一 · 我判断的角度：先以何种尺子审视本区事故？</div>
            <div class="picks sitPicks sitPicks2" role="radiogroup" aria-label="我判断的角度">
              ${angleChoices.map(a => {
                const isOn = angle(s.prediction.angle) === a.value;
                return `<label class="sitPickBtn ${isOn ? 'chosen' : ''}" data-pick-angle="${esc(a.value)}">
                  <input type="radio" name="angle" value="${esc(a.value)}" class="sr-only" ${isOn ? 'checked' : ''}>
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
                const isOn = s.prediction.causes.includes(c);
                return `<label class="sitPickBtn sitCauseBtn ${isOn ? 'chosen' : ''}" data-pick-cause="${esc(c)}">
                  <input type="checkbox" name="cause" value="${esc(c)}" class="sr-only" ${isOn ? 'checked' : ''}>
                  <span>${esc(c)}</span>
                </label>`;
              }).join('')}
            </div>
          </div>

          <div class="sitQ">
            <label class="sitQLabel" for="ch5PredText">三 · 简述判断依据（封存后开卷查证，写妥即可提前封签）</label>
            <textarea id="ch5PredText" class="sitInkField" rows="2" maxlength="4000" data-field="prediction.text" aria-label="简述判断依据" placeholder="写下你的初步判断：最常发生与后果最重可是同一回事？财损与伤亡走势是否同向？">${esc(s.prediction.text)}</textarea>
            <p class="sitTimeoutHint" id="timeoutHint" hidden></p>
          </div>

          <div class="sitActionRow">
            <button type="button" id="sealSitBtn" class="btnInkD sitSealBtn ${ready ? 'armed' : 'pending'}" data-act="seal">
              <span>朱砂封存 · 开卷验图</span>
              <span class="inkArrow" aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </section>

      <div class="sit-jinzi-pill" role="status">打坐静思中 · AI 暂退</div>
      <div class="sit-footbar" aria-hidden="true">
        <span class="sit-foot-badge">真实交警报表 · 21 份原卷（2025）</span>
        <span class="sit-foot-save">本机已存档</span>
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
                    <input aria-label="2024${m.label}" data-yoy="${y.metric}" inputmode="decimal" value="${esc(a?.value || '')}" ${qual ? '' : 'disabled'} placeholder="反算基数">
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
        ? `<div class="mist-scroll mist-writing-panel">${field('我对背离趋势与机理的解读', 'interpretation', s.interpretation, '写下你对四指标背离走势的解读与尚需核查的证据……')}${advance('携残卷 · 前往定案复盘 →')}</div>`
        : '<p class="quiet-hint">容差 ±0.5% · 点数字旁「↗」可送入右上角勘数算盘。</p>'}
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
    const a = submitted ? s.submission : null;
    const pred = submitted ? a.prediction.answers : s.initialSeal.answers;
    const links = submitted ? a.links : C.activeLinks(s);
    const reasoning = submitted ? a.reasoning : s.reasoning;
    const interpretation = submitted ? a.interpretation : (C.yoyReady(s) ? s.interpretation : '');
    const chartIds = submitted ? Object.keys(a.charts) : Object.keys(s.charts);
    const chartHtml = chartIds.map(id => chartSVG(id)).filter(Boolean).join('');
    const serial = String(s.seed).slice(-4);
    const stampDate = new Date((submitted ? a.at : s.initialSeal?.at) || Date.now()).toLocaleDateString('zh-CN');
    const selfSt = submitted && typeof parent !== 'undefined' && parent?.DaoanAssessmentUI?.getSelfEvalStatus
      ? parent.DaoanAssessmentUI.getSelfEvalStatus(5)
      : { submitted: false, submissionId: a?.id || '' };
    const selfDone = !!selfSt.submitted;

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

        ${submitted ? `<aside class="daoan-self-eval-reminder is-paper ${selfDone ? 'is-done' : 'is-pending'}" data-self-eval-chapter="5" role="region" aria-label="卷五自评提醒">
          <div class="dser-copy">
            <span class="dser-tag">${selfDone ? '自评已锁定' : '15% 自评待完成'}</span>
            <strong>${selfDone ? '本卷 15% 自评已完成并锁定' : '本卷已呈卷！还差一步：请完成本卷自评（占总评 15%）'}</strong>
            <p>${selfDone ? '你的本卷自评已归档锁定，可随时查看四方总评与四维数字画像更新。' : '四方评价由 AI 40% · 教师 30% · 行业 15% · 自评 15% 构成；自评可随时完成，不阻塞前往卷六。'}</p>
          </div>
          <div class="dser-ops">
            <button type="button" class="dser-btn ${selfDone ? 'is-secondary' : 'is-primary'}" data-act="openSelfEval">${selfDone ? '查看四方评价与画像 →' : '立即前往完成本卷自评 →'}</button>
            <button type="button" class="dser-btn is-next" data-act="nextChapter">前往卷六 · 审患护安 →</button>
          </div>
        </aside>` : ''}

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
                <p>${esc(a.reflection)}</p>
              </div>
              <div class="xuan-final-block">
                <h4>交通安全改善建议</h4>
                <p>${esc(a.suggestion)}</p>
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
            ${(a.isolated?.links.length || a.isolated?.charts.length) ? `
              <p class="xuan-isolated-note">隔离草稿留痕：${a.isolated?.links.length || 0} 条旧线、${a.isolated?.charts.length || 0} 张旧图未计入定案。</p>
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

  return { gate, initial, gallery, mist, xChart, finale, review, card, stampMark, repairPanel };
};
