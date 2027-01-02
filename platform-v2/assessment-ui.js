/* Shared student, teacher and industry rubric workbench (3-layer clarity + auto AI guidance). */
(function (g) {
  'use strict';
  const C = g.DaoanAssessmentCore, Store = g.DaoanAssessmentStore, S = C.schema;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const roleNames = { self: '自评', teacher: '教师评分', industry: '行业评分', ai: 'AI 评分' };
  const SEAT_ORDER = ['self', 'teacher', 'industry', 'ai'];
  const VOL_CHARS = '一二三四五六';
  const show = n => n == null ? '待评' : C.round(n).toFixed(1);
  const pct = n => Math.round((n || 0) * 100) + '%';

  let selectedChapter = 1,
    explicitSubmission = '',
    conflictPinnedSubmission = '',
    lastRenderedKey = '',
    lastRenderedSubmission = '',
    openRole = '',
    mounted = null,
    profileContext = null,
    selectedProfileStudent = '',
    selectedEvaluationStudent = '',
    autoPickChapterForStudent = false,
    pendingScrollToWorkspace = false;
  const drafts = new Map();
  const draftBaselines = new Map();

  function safeNotify(title, desc) {
    const text = desc ? `${title}：${desc}` : String(title || '');
    try {
      if (typeof g.notify === 'function') { g.notify(text); return; }
      if (typeof g.showToast === 'function') { g.showToast(text); return; }
      if (typeof g.toast === 'function') { g.toast(title, desc || ''); return; }
    } catch (_) {}
  }

  function clearExplicitSubmission() {
    explicitSubmission = '';
    conflictPinnedSubmission = '';
  }

  function reviewTimestamp(record, role) {
    const rev = record?.reviews?.[role];
    if (!rev) return '';
    return String(rev.updatedAt || rev.at || '');
  }

  function scopeOf(row) {
    return Object.fromEntries(['courseId', 'classId', 'studentId', 'studentAccount', 'chapterId', 'submissionId', 'submittedAt', 'studentName'].map(k => [k, row[k]]));
  }
  function latestFor(records, row) {
    return S.chapters.map(ch => records.filter(r => r.studentId === row.studentId && r.chapterId === ch.id).sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')))[0]).filter(Boolean);
  }
  function dimShownVal(d) {
    return d?.value != null ? d.value : (d?.effectiveValue != null ? d.effectiveValue : null);
  }
  function actorShownVal(a) {
    return a?.value != null ? a.value : (a?.observedValue != null ? a.observedValue : null);
  }
  function radar(profile) {
    const dimVals = profile.dimensions.map(d => dimShownVal(d));
    const hasAny = dimVals.some(v => v != null);
    const allFull = profile.dimensions.every(d => d.value != null);
    const points = profile.dimensions.map((d, i) => {
      const a = i * Math.PI / 2 - Math.PI / 2;
      const v = dimShownVal(d);
      const r = (v != null ? v : 0) * 1.12;
      return `${(160 + Math.cos(a) * r).toFixed(1)},${(153 + Math.sin(a) * r).toFixed(1)}`;
    }).join(' ');
    const dots = profile.dimensions.map((d, i) => {
      const v = dimShownVal(d);
      if (v == null) return '';
      const a = i * Math.PI / 2 - Math.PI / 2;
      const r = v * 1.12;
      return `<circle cx="${(160 + Math.cos(a) * r).toFixed(1)}" cy="${(153 + Math.sin(a) * r).toFixed(1)}" r="4" fill="currentColor"/>`;
    }).join('');
    return `<figure class="as-radar"><svg viewBox="0 0 320 320" role="img" aria-label="四维能力画像，${profile.dimensions.map(d => d.label + show(dimShownVal(d))).join('，')}">
      ${[.25, .5, .75, 1].map(r => `<polygon points="160,${153 - 112 * r} ${160 + 112 * r},153 160,${153 + 112 * r} ${160 - 112 * r},153" fill="none" stroke="currentColor" opacity=".22"/>`).join('')}
      <path d="M160 41V265M48 153H272" stroke="currentColor" opacity=".2"/>
      ${hasAny ? `<polygon points="${points}" fill="currentColor" fill-opacity="${allFull ? '.18' : '.14'}" stroke="currentColor" stroke-width="2"${allFull ? '' : ' stroke-dasharray="5 3"'}/>${dots}` : '<text x="160" y="156" text-anchor="middle" opacity=".75">证据待齐</text>'}
      ${profile.dimensions.map((d, i) => { const pos = [[160, 18], [280, 147], [160, 292], [40, 147]][i]; const v = dimShownVal(d); return `<text x="${pos[0]}" y="${pos[1]}" text-anchor="middle">${d.label}<tspan x="${pos[0]}" dy="17">${show(v)}</tspan></text>`; }).join('')}</svg>
      <figcaption>${allFull ? '服务端权威核算 · 四维四方完整定评' : hasAny ? '服务端实时阶段画像 · 已评席位按有效权重归一化（缺项不计0分）' : '服务端权威核算 · 任一章节出分后即时亮起四维画像'}</figcaption></figure>`;
  }
  function profileHtml(profile) {
    const courseVal = profile.course != null ? profile.course : profile.effectiveCourse;
    const courseIsPartial = profile.course == null && profile.effectiveCourse != null;
    const indexVal = profile.index != null ? profile.index : profile.effectiveIndex;
    const indexIsPartial = profile.index == null && profile.effectiveIndex != null;
    const activeChapters = profile.activeChapters ?? (profile.chapters || []).filter(c => c.effectiveTotal != null || c.total != null).length;
    const headChip = profile.coverage === 100
      ? `已定评权重 100%`
      : activeChapters > 0
        ? `阶段画像 · 已出分 ${activeChapters}/6 关（完整定评 ${profile.coverage}%）`
        : `已评关卡权重 ${profile.coverage}%`;
    return `<section class="as-profile-card">
      <div class="as-profile">
        <div class="as-profile-visual">${radar(profile)}</div>
        <div class="as-profile-body">
          <div class="as-profile-head">
            <h3>四维四方数字画像</h3>
            <span class="as-chip">${esc(headChip)}</span>
          </div>
          <div class="as-profile-metrics">
            <div class="as-metric-cell"><span>${courseIsPartial ? '课程总评（阶段参考）' : '课程总评'}</span><strong class="tabular">${show(courseVal)}</strong>${courseIsPartial ? '<small>已评席位有效权重归一 · 四方齐备后转为正式定评</small>' : ''}</div>
            <div class="as-metric-cell"><span>${indexIsPartial ? '画像观察指数（阶段）' : '画像观察指数'}</span><strong class="tabular">${show(indexVal)}</strong><small>知识25% · 工程30% · 数字25% · 价值20%</small></div>
          </div>
          <div class="as-dim-details">
            ${profile.dimensions.map(d => {
              const dv = dimShownVal(d);
              const partialTag = d.value == null && d.effectiveValue != null ? ' · 阶段' : '';
              return `<details><summary><span>${d.label}</span><strong class="tabular">${show(dv)}</strong><small>证据覆盖 ${pct(d.coverage)}${partialTag}</small></summary><p>${d.actors.filter(a => a.applicable).map(a => `${roleNames[a.role]} ${show(actorShownVal(a))}（${pct(a.coverage)}）`).join('；')}</p><p class="as-dim-items">映射指标：${d.actors.filter(a => a.applicable).flatMap(a => a.items).filter((x, i, a) => a.indexOf(x) === i).join('、')}</p></details>`;
            }).join('')}
          </div>
          <div class="as-badges">${profile.badges.map(b => `<span class="as-badge ${b.met ? 'is-met' : ''}">${b.label} · ${b.met === null ? '待核' : b.met ? '已达成' : '继续修习'}</span>`).join('')}</div>
          <p class="as-note">四主体缺项保持待评，绝不计零分；已出分席位按有效权重实时归一化展示四维画像，0分仅代表证实未达成。</p>
        </div>
      </div>
    </section>`;
  }

  function studentContext() {
    const a = g.__DAOAN_AUTH__?.studentSession || {};
    return { mode: 'student', account: a.account, studentId: g.DAOAN_DATA?.student?.accountId || ('stu_' + a.account), studentName: a.name, classId: 'all' };
  }

  function draftFor(scope, role, record) {
    const key = Store.key(scope) + ':' + role;
    if (!drafts.has(key)) {
      drafts.set(key, structuredClone(record?.reviews?.[role] || { version: S.version, status: 'draft', items: {}, reflection: '' }));
      draftBaselines.set(key, reviewTimestamp(record, role));
    }
    return drafts.get(key);
  }

  function matchesStudentFilter(row, filterVal) {
    if (!filterVal) return true;
    return [filterVal, 'stu_' + filterVal].includes(row.studentId) || row.studentAccount === filterVal;
  }

  function chapterChipStatus(chapterId, rows, context, allowedRole) {
    const chRows = rows.filter(r => r.chapterId === chapterId && (context.mode !== 'teacher' || matchesStudentFilter(r, selectedEvaluationStudent)));
    if (!chRows.length) return { cls: 'is-none', text: '未呈卷' };
    const latest = chRows[0];
    const rec = Store.read(scopeOf(latest));
    const vals = rec?.computed || C.chapterResult(chapterId, rec);
    if (vals.total != null) return { cls: 'is-done', text: `${show(vals.total)}分` };
    if (allowedRole && vals.roles?.[allowedRole]?.value != null) return { cls: 'is-partial', text: '已评·待他方' };
    if (allowedRole && rec?.reviews?.[allowedRole]?.status === 'draft') return { cls: 'is-draft', text: '草稿中' };
    return { cls: 'is-wait', text: '待评' };
  }

  function seatState(role, values, review, aiStatus, record) {
    const roleVal = values.roles[role];
    const isDone = roleVal.value != null;
    const isDraft = !isDone && review?.status === 'draft' && (Object.values(review.items || {}).some(it => it?.score != null || String(it?.evidence || '').trim()) || String(review.reflection || '').trim());
    let scoreText = isDone ? `${show(roleVal.value)}` : isDraft ? '草稿中' : '待评';
    let subTag = isDone ? '已完成' : isDraft ? '草稿中' : '待评';
    let stateCls = isDone ? 'is-done' : isDraft ? 'is-draft' : 'is-pending';
    if (role === 'ai' && !isDone) {
      if (record?.aiEvalStatus === 'queued' || record?.aiEvalStatus === 'running') {
        scoreText = '评价中';
        subTag = '后台评阅中';
        stateCls = 'is-draft';
      } else if (review?.status === 'submitted' && roleVal.evaluated > 0 && roleVal.evaluated < roleVal.count) {
        const missingCnt = roleVal.count - roleVal.evaluated;
        scoreText = `已评 ${roleVal.evaluated}/${roleVal.count} 项`;
        if (aiStatus && !aiStatus.enabled) {
          subTag = `${missingCnt} 项待补（AI 已暂停）`;
        } else if (aiStatus && !aiStatus.configured) {
          subTag = `${missingCnt} 项待补（未配置 AI）`;
        } else {
          subTag = `${missingCnt} 项待补`;
        }
        stateCls = 'is-draft';
      } else if (aiStatus && !aiStatus.enabled) {
        subTag = '服务已暂停';
      } else if (aiStatus && !aiStatus.configured) {
        subTag = '未配置 Key';
      } else if (record?.aiEvalStatus === 'failed') {
        subTag = '待重评';
      } else if (review?.status === 'submitted' && roleVal.evaluated === 0) {
        scoreText = '待评';
        subTag = '证据缺失';
        stateCls = 'is-pending';
      }
    }
    return { isDone, isDraft, scoreText, subTag, stateCls, evaluated: roleVal.evaluated, count: roleVal.count };
  }

  function buildAiCallout(role, row, record, context, actor, aiStatus) {
    if (role !== 'ai' || !row) return '';
    const hasAiReview = !!record?.reviews?.ai && record.reviews.ai.status === 'submitted';
    const isStaff = context.mode === 'teacher' && ['teacher', 'industry'].includes(actor.role);
    const isCampusTeacher = context.mode === 'teacher' && actor.role === 'teacher';
    const configured = !!aiStatus?.configured;
    const enabled = aiStatus ? aiStatus.enabled !== false : true;
    const keyStatus = aiStatus?.keyStatus || '';

    // 1. Disabled
    if (!enabled) {
      return `<div class="as-ai-callout is-warn" role="status">
        <div class="as-ai-callout-copy">
          <strong>平台 DeepSeek 服务已暂停（服务端核验分已先行展示，其余主观项待补）</strong>
          <p>${isCampusTeacher ? '如需启用自动与手动 AI 循证评价补全其余主观项，请前往「DeepSeek 配置」开启服务开关。' : isStaff ? '仅校内任课教师可在「DeepSeek 配置」中启用 AI 服务；服务端核验项（门槛/规范阅读）已直接展示。' : '教师暂未开启平台 DeepSeek 服务，服务端已核定门槛/规范阅读分已先行展示，不影响你完成本卷自评与通关。'}</p>
        </div>
        ${isCampusTeacher ? '<div class="as-ai-callout-ops"><button type="button" class="as-btn-primary" data-as="goto-ai-settings">前往 DeepSeek 配置 →</button></div>' : ''}
      </div>`;
    }

    // 2. Unconfigured
    if (!configured) {
      const reasonDetail = keyStatus === 'decrypt_failed_reenter_required'
        ? '数据库已存 API Key 解密失败，需校内任课教师重新录入并保存；服务端已核定门槛/规范阅读分已先行展示。'
        : keyStatus === 'env_key_url_mismatch'
          ? '当前网关地址尚未配置对应的 API Key，请先补全配置；服务端已核定门槛/规范阅读分已先行展示。'
          : (isCampusTeacher
            ? '服务端已核定门槛与卷四规范阅读分已先行落库展示；配置 DeepSeek API Key 后，即可自动及手动补评其余主观过程项。'
            : isStaff
              ? '服务端已核定门槛与卷四规范阅读分已先行展示；请由校内任课教师在「DeepSeek 配置」中填入 API Key 后补评其余主观项。'
              : '服务端已核定门槛与卷四规范阅读分已先行展示，其余主观项待服务端配置 DeepSeek API Key 后补评，不影响本卷自评与通关。');
      return `<div class="as-ai-callout is-warn" role="status">
        <div class="as-ai-callout-copy">
          <strong>尚未配置 DeepSeek API Key（服务端核验分已先行展示，其余主观项待补）</strong>
          <p>${esc(reasonDetail)}</p>
        </div>
        ${isCampusTeacher ? '<div class="as-ai-callout-ops"><button type="button" class="as-btn-primary" data-as="goto-ai-settings">前往 DeepSeek 配置 →</button></div>' : ''}
      </div>`;
    }

    // 3. Configured, not yet scored
    if (!hasAiReview) {
      const st = record?.aiEvalStatus || '';
      const heading = (st === 'queued' || st === 'running')
        ? '正在后台执行 DeepSeek 循证评价'
        : st === 'failed'
          ? '自动 AI 循证评价未完成，可一键重试'
          : '本份呈卷尚未生成 AI 循证评分';
      const detail = record?.aiEvalMessage || (isStaff
        ? '系统将按服务端过程快照（门槛题与卷四规范阅读由服务端权威核算）调用 DeepSeek 逐项循证评分并实时更新总评。'
        : '新呈卷会自动触发后台 DeepSeek 循证评价，稍候点击「刷新」即可查看最新得分。');

      if (!isStaff) {
        return `<div class="as-ai-callout is-info" role="status">
          <div class="as-ai-callout-copy">
            <strong>${esc(heading)}</strong>
            <p>${esc(detail)}</p>
          </div>
          <div class="as-ai-callout-ops"><button type="button" class="as-btn-secondary" data-as="refresh-inline">刷新查看</button></div>
        </div>`;
      }

      return `<div class="as-ai-callout is-ready">
        <div class="as-ai-callout-top">
          <div class="as-ai-callout-copy">
            <strong>${esc(heading)}</strong>
            <p>${esc(detail)}</p>
          </div>
          <div class="as-ai-callout-ops">
            <button type="button" class="as-btn-primary" data-as="ai">立即执行 AI 循证评价</button>
          </div>
        </div>
        <details class="as-ai-supplement">
          <summary>补充可读文字摘录后再评（可选）</summary>
          <p class="as-note">系统自动提取已绑定文档/PPT/导图正文，并结合服务端过程快照与下方文字摘录循证评阅；门槛与卷四规范阅读由服务端权威核算。</p>
          <textarea data-as="ai-evidence" rows="3" maxlength="20000" placeholder="可选：粘贴学生原件关键页摘录、来源页码或补充事实依据"></textarea>
        </details>
        <p class="as-ai-status" data-as="ai-status" role="status"></p>
      </div>`;
    }

    // 4. Configured & already evaluated -> check whether partial (some items still null) or fully scored
    const chItems = C.itemsFor(row.chapterId, 'ai');
    const scoredCnt = chItems.filter(it => {
      const v = record.reviews.ai?.items?.[it.id];
      return v && v.score != null && String(v.evidence || '').trim();
    }).length;
    const missingCnt = Math.max(0, chItems.length - scoredCnt);

    if (missingCnt > 0) {
      const partialHead = `AI 已评 ${scoredCnt}/${chItems.length} 项 · ${missingCnt} 项待补`;
      const partialMsg = record?.aiEvalMessage || '部分指标因缺少服务端门槛原答、阅读记录或上次模型异常暂为待补；补齐证据或点击右侧按钮可一键重评。';
      if (!isStaff) {
        return `<div class="as-ai-callout is-info" role="status">
          <div class="as-ai-callout-copy">
            <strong>${esc(partialHead)}</strong>
            <p>${esc(partialMsg)}</p>
          </div>
          <div class="as-ai-callout-ops"><button type="button" class="as-btn-secondary" data-as="refresh-inline">刷新查看</button></div>
        </div>`;
      }
      return `<div class="as-ai-callout is-ready">
        <div class="as-ai-callout-top">
          <div class="as-ai-callout-copy">
            <strong>${esc(partialHead)}</strong>
            <p>${esc(partialMsg)}</p>
          </div>
          <div class="as-ai-callout-ops">
            <button type="button" class="as-btn-primary" data-as="ai">一键重新执行 AI 循证评价</button>
          </div>
        </div>
        <details class="as-ai-supplement">
          <summary>补充可读文字摘录后再重评（可选）</summary>
          <p class="as-note">重评将保留历史修订记录；已提取的附件正文、服务端门槛与卷四规范阅读自动合流。</p>
          <textarea data-as="ai-evidence" rows="3" maxlength="20000" placeholder="可选：补充来源页码、原件文字摘录或说明"></textarea>
        </details>
        <p class="as-ai-status" data-as="ai-status" role="status"></p>
      </div>`;
    }

    // 5. Configured & all AI items scored -> compact re-evaluate drawer for staff
    if (isStaff) {
      return `<details class="as-ai-reval">
        <summary>补充阅读摘录并重新执行 AI 循证评价</summary>
        <div class="as-ai-reval-body">
          <p class="as-note">重评将保留历史修订记录；已提取的附件正文、服务端门槛与卷四规范阅读始终以权威记录为准。</p>
          <textarea data-as="ai-evidence" rows="3" maxlength="20000" placeholder="可选：补充来源页码、原件文字摘录或说明"></textarea>
          <div class="as-ai-reval-ops">
            <button type="button" class="as-btn-secondary" data-as="ai">重新执行 AI 循证评价</button>
            <span class="as-ai-status" data-as="ai-status" role="status"></span>
          </div>
        </div>
      </details>`;
    }

    return '';
  }

  async function mount(host, context = studentContext(), opts = {}) {
    const token = {};
    host.assessmentToken = token;
    mounted = { host, context };
    host.innerHTML = '<p class="as-loading" role="status">正在从服务端同步成果与四方评价记录……</p>';

    const backendMode = Store.hasBackend();
    const portal = context.mode === 'teacher' ? 'teacher' : 'student';
    let rows, aiStatus = null;
    try {
      const [subRows, aiResp] = await Promise.all([
        Store.submissions(context),
        backendMode && g.DaoanApi
          ? g.DaoanApi.get('/ai/status', { portal }).catch(() => null)
          : Promise.resolve(null)
      ]);
      rows = subRows;
      aiStatus = aiResp;
    } catch (err) {
      host.innerHTML = `<p class="as-error" role="alert">无法读取成果与评价：${esc(err?.message || '请稍后重试')}。</p>`;
      return;
    }
    if (!host.isConnected || host.assessmentToken !== token) return;

    const redraw = (redrawOpts) => mount(host, context, redrawOpts);
    const roster = context.roster || [];
    const actor = Store.actor();
    const allowedRole = context.mode === 'student' ? 'self' : actor.role;

    // Scheme B (Teacher/Industry): compute per-student pending chapters & eliminate "All Students" option
    let studentMetaList = [];
    let pendingQueue = [];
    let prevPendingTarget = null;
    let nextPendingTarget = null;
    if (context.mode === 'teacher') {
      const latestByStuCh = new Map();
      for (const r of rows) {
        const acc = String(r.studentAccount || String(r.studentId || '').replace(/^stu_/, ''));
        const key = acc + ':' + Number(r.chapterId);
        if (!latestByStuCh.has(key)) latestByStuCh.set(key, r);
      }
      studentMetaList = roster.map(s => {
        const no = String(s.no || s.account || '');
        const submittedChapters = [];
        const pendingChapters = [];
        for (const c of S.chapters) {
          const latest = latestByStuCh.get(no + ':' + c.id);
          if (!latest) continue;
          submittedChapters.push(c.id);
          const rec = Store.read(scopeOf(latest));
          const vals = rec?.computed || C.chapterResult(c.id, rec);
          const myDone = allowedRole && vals?.roles?.[allowedRole]?.value != null;
          if (!myDone) pendingChapters.push(c.id);
        }
        return {
          no,
          name: s.name || no,
          submittedChapters,
          pendingChapters
        };
      });
      pendingQueue = studentMetaList.filter(m => m.pendingChapters.length > 0);

      const existsInRoster = selectedEvaluationStudent && studentMetaList.some(m => m.no === selectedEvaluationStudent || ('stu_' + m.no) === selectedEvaluationStudent);
      if (!existsInRoster) {
        const firstChoice = pendingQueue[0] || studentMetaList.find(m => m.submittedChapters.length > 0) || studentMetaList[0] || null;
        selectedEvaluationStudent = firstChoice ? firstChoice.no : '';
        explicitSubmission = '';
        conflictPinnedSubmission = '';
        if (firstChoice) {
          selectedChapter = firstChoice.pendingChapters[0] || firstChoice.submittedChapters[0] || 1;
        }
        autoPickChapterForStudent = false;
      } else {
        // Normalize stu_ prefix if passed
        const matched = studentMetaList.find(m => m.no === selectedEvaluationStudent || ('stu_' + m.no) === selectedEvaluationStudent);
        if (matched) {
          selectedEvaluationStudent = matched.no;
          if (autoPickChapterForStudent && !explicitSubmission && !conflictPinnedSubmission) {
            selectedChapter = matched.pendingChapters[0] || matched.submittedChapters[0] || selectedChapter || 1;
          }
        }
        autoPickChapterForStudent = false;
      }

      const curPendingIdx = pendingQueue.findIndex(m => m.no === selectedEvaluationStudent);
      if (curPendingIdx !== -1) {
        prevPendingTarget = curPendingIdx > 0 ? pendingQueue[curPendingIdx - 1] : null;
        nextPendingTarget = curPendingIdx < pendingQueue.length - 1 ? pendingQueue[curPendingIdx + 1] : null;
      } else if (pendingQueue.length > 0) {
        const curRosterIdx = studentMetaList.findIndex(m => m.no === selectedEvaluationStudent);
        const before = studentMetaList.slice(0, Math.max(0, curRosterIdx)).filter(m => m.pendingChapters.length > 0);
        const after = studentMetaList.slice(Math.max(0, curRosterIdx + 1)).filter(m => m.pendingChapters.length > 0);
        prevPendingTarget = before.length ? before[before.length - 1] : null;
        nextPendingTarget = after.length ? after[0] : pendingQueue[0];
      }
    }

    const ch = C.chapter(selectedChapter);
    const candidates = rows.filter(r => r.chapterId === ch.id && (context.mode !== 'teacher' || matchesStudentFilter(r, selectedEvaluationStudent)));
    const hasExplicit = !!explicitSubmission;
    let row = null;
    if (hasExplicit) {
      row = candidates.find(r => r.submissionId === explicitSubmission) || null;
    } else if (conflictPinnedSubmission) {
      row = candidates.find(r => r.submissionId === conflictPinnedSubmission) || null;
      if (!row) {
        conflictPinnedSubmission = '';
        row = candidates[0] || null;
      }
    } else {
      row = candidates[0] || null;
    }
    const missingExplicit = hasExplicit && !row;
    const hasNewerSubmission = !!(row && candidates[0] && candidates[0].submissionId !== row.submissionId);
    const viewKey = `${context.mode}:${context.mode === 'teacher' ? (selectedEvaluationStudent || '') : (context.account || '')}:${ch.id}`;
    const prevSubId = lastRenderedKey === viewKey ? lastRenderedSubmission : '';
    lastRenderedKey = viewKey;
    lastRenderedSubmission = row?.submissionId || '';
    const scope = row ? scopeOf(row) : null;
    const record = scope ? (Store.read(scope) || (backendMode ? { ...scope, version: S.version, reviews: {}, history: [], aiEvalStatus: row.aiEvalStatus, aiEvalMessage: row.aiEvalMessage } : null)) : null;
    const editable = !!record && (context.mode === 'student' ? actor.role === 'self' : ['teacher', 'industry'].includes(actor.role));
    if (!C.roles.includes(openRole)) openRole = allowedRole || 'teacher';
    const role = openRole;
    const values = record?.computed || C.chapterResult(ch.id, record);

    let profile;
    if (backendMode) {
      try {
        const targetAcc = context.mode === 'student' ? context.account : (row?.studentAccount || selectedEvaluationStudent || roster[0]?.no);
        const portraitResp = targetAcc ? await Store.fetchPortrait(targetAcc) : null;
        profile = portraitResp?.profile || C.profile([]);
      } catch (_) {
        const people = row ? latestFor(rows, row) : [];
        profile = C.profile(people.map(r => Store.read(scopeOf(r))).filter(Boolean));
      }
    } else {
      const people = row ? latestFor(rows, row) : [];
      profile = C.profile(people.map(r => Store.read(scopeOf(r))).filter(Boolean));
    }
    if (!host.isConnected || host.assessmentToken !== token) return;

    const rubricItems = C.itemsFor(ch.id, role);
    const review = record?.reviews?.[role];
    const locked = role === 'self' && review?.status === 'submitted';
    const canEdit = editable && allowedRole === role && role !== 'ai' && !locked;
    const draft = scope ? draftFor(scope, role, record) : { items: {} };
    const selectedStudent = roster.find(s => [s.no, 'stu_' + s.no].includes(selectedEvaluationStudent));
    const doneSeats = SEAT_ORDER.filter(r => values.roles[r].value != null).length;
    const filledCount = rubricItems.filter(i => {
      const v = (canEdit ? draft.items?.[i.id] : review?.items?.[i.id]) || {};
      return C.valid(v.score, i.max);
    }).length;

    // Workspace header copy
    const wsTitle = role === 'self'
      ? (context.mode === 'student' ? `你的自评席位（占 ${S.weights.self}%）` : `学生自评席位（占 ${S.weights.self}%）`)
      : role === 'teacher'
        ? `教师评价席位（占 ${S.weights.teacher}%）`
        : role === 'industry'
          ? `行业评价席位（占 ${S.weights.industry}%）`
          : `AI 循证评分席位（占 ${S.weights.ai}%）`;
    const wsDesc = role === 'ai'
      ? '仅评价过程板块（40 分）；门槛测试与卷四规范阅读由服务端权威核算，缺证保持待评。'
      : canEdit
        ? (role === 'self' ? '逐项输入分值（评分证据为选填）；保存草稿可随时续写，正式提交后即锁定。' : '教师与行业导师独立评阅、互不覆盖（评分证据为选填）；留空表示待评，支持提交后修订并留痕。')
        : locked
          ? '本卷 15% 自评已正式提交并锁定，仅可查看。'
          : '当前席位为只读视图，与本人评阅席位互不覆盖。';

    const roleVal = values.roles[role];
    const isAiZeroValid = role === 'ai' && review?.status === 'submitted' && roleVal.evaluated === 0;
    const isAiPartial = role === 'ai' && review?.status === 'submitted' && roleVal.evaluated > 0 && roleVal.evaluated < roleVal.count;
    const aiPartialSuffix = (aiStatus && !aiStatus.enabled)
      ? '（AI 已暂停）'
      : (aiStatus && !aiStatus.configured)
        ? '（未配置 AI）'
        : (review?.model && review.model !== 'server-deterministic' ? ' · ' + esc(review.model) : '');
    const wsStatusBadge = isAiZeroValid
      ? `<span class="as-status-pill is-pending">证据缺失 · 已评 0/${roleVal.count} 项${aiPartialSuffix}</span>`
      : isAiPartial
        ? `<span class="as-status-pill is-draft">已评 ${roleVal.evaluated}/${roleVal.count} 项 · ${roleVal.count - roleVal.evaluated} 项待补${aiPartialSuffix}</span>`
        : review?.status === 'submitted'
          ? `<span class="as-status-pill is-done">已提交${review.at ? ' · ' + esc(new Date(review.at).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })) : ''}${review.model ? ' · ' + esc(review.model) : ''}</span>`
          : review?.status === 'draft'
            ? `<span class="as-status-pill is-draft">草稿已存 · ${filledCount}/${rubricItems.length} 项</span>`
            : canEdit
              ? `<span class="as-status-pill is-mine">当前可评 · ${filledCount}/${rubricItems.length} 项</span>`
              : `<span class="as-status-pill is-pending">待评 · 0/${rubricItems.length} 项</span>`;

    const aiCalloutHtml = buildAiCallout(role, row, record, context, actor, aiStatus);
    const dimMap = Object.fromEntries(S.dimensions.map(d => [d.id, d.label]));

    if (context.mode === 'teacher') {
      g.DaoanTeacherWorkView?.revokeScopeUrls?.('eval');
    }

    host.innerHTML = `<section class="as-workbench ${context.mode === 'student' ? '' : 'as-light'}" aria-label="六关四方评价工作台">

      <!-- 第一层 · 顶部聚焦导航栏（方案 B 选人连批 + 六卷切换） -->
      <div class="as-layer as-nav-layer">
        <div class="as-toolbar">
          <div class="as-toolbar-filters">
            ${context.mode === 'teacher' ? `<label class="as-select-field as-select-wide">
              <span>学生</span>
              <select data-as="student" aria-label="选择评阅学生">
                ${studentMetaList.length ? studentMetaList.map(m => {
                  const tag = m.pendingChapters.length > 0
                    ? `待评 ${m.pendingChapters.length} 卷`
                    : m.submittedChapters.length > 0
                      ? `已交 ${m.submittedChapters.length} 卷 · 已评完`
                      : '未呈卷';
                  return `<option value="${esc(m.no)}" ${selectedStudent?.no === m.no ? 'selected' : ''}>${esc(m.name)} · ${esc(m.no)}（${tag}）</option>`;
                }).join('') : '<option value="">暂无选课学生</option>'}
              </select>
            </label>
            <div class="as-pending-nav" role="group" aria-label="连续批改待评学生导航">
              <button type="button" class="as-btn-ghost" data-as="prev-pending"${prevPendingTarget ? '' : ' disabled'} title="${prevPendingTarget ? '切换到 ' + esc(prevPendingTarget.name) + ' 待评卷' : '已是第一位待评学生'}">← 上一位待评</button>
              <button type="button" class="as-btn-ghost" data-as="next-pending"${nextPendingTarget ? '' : ' disabled'} title="${nextPendingTarget ? '切换到 ' + esc(nextPendingTarget.name) + ' 待评卷' : '无更多待评学生'}">下一位待评 →</button>
              <span class="as-pending-count tabular">${pendingQueue.length ? `待评 ${pendingQueue.length} 人` : '本席位已全部评完'}</span>
            </div>` : ''}
            ${row
              ? `<div class="as-sub-meta-pill">${context.mode === 'teacher' ? `${esc(row.studentName)}（${esc(row.studentAccount || '')}）· ` : '本卷'}已呈卷 · ${esc(new Date(row.submittedAt).toLocaleString('zh-CN'))}${(!hasExplicit && conflictPinnedSubmission && hasNewerSubmission) ? ' · 有更新呈卷（点「刷新」切换）' : ''}</div>`
              : missingExplicit
                ? `<div class="as-no-sub-pill">未找到指定呈卷记录</div>`
                : `<div class="as-no-sub-pill">${selectedStudent ? `${esc(selectedStudent.name)} 本卷尚未呈卷` : `卷${VOL_CHARS[ch.id - 1]}暂无已呈卷成果`}</div>`}
          </div>
          <div class="as-toolbar-actions">
            ${context.mode === 'teacher' ? '<button type="button" class="as-btn-ghost" data-as="export-csv">导出成绩 CSV</button>' : ''}
            <button type="button" class="as-btn-ghost" data-as="refresh">刷新</button>
            <a class="as-btn-ghost" href="../docs/requirements/assessment-rubric-v3.docx" download>量表说明 ↓</a>
          </div>
        </div>

        <nav class="as-chapter-strip" aria-label="六卷切换">
          ${S.chapters.map(c => {
            const st = chapterChipStatus(c.id, rows, context, allowedRole);
            const active = c.id === ch.id;
            return `<button type="button" class="as-ch-btn ${active ? 'is-active' : ''}" data-as-chapter="${c.id}" aria-pressed="${active}">
              <span class="as-ch-top"><b>卷${VOL_CHARS[c.id - 1]}</b><small>${c.weight}%</small></span>
              <span class="as-ch-title">${esc(c.title)}</span>
              <span class="as-ch-state ${st.cls}">${esc(st.text)}</span>
            </button>`;
          }).join('')}
        </nav>
      </div>

      ${!row ? (() => {
        if (missingExplicit) {
          return `<div class="as-empty-card" data-as="missing-explicit-submission">
            <div class="as-empty-copy">
              <h3>未找到指定呈卷记录</h3>
              <p>指定的呈卷编号（${esc(explicitSubmission)}）不存在、不属于卷${VOL_CHARS[ch.id - 1]}或尚未同步。为避免误评其他版本，已禁用评分输入与提交操作。</p>
            </div>
            ${candidates.length ? `<div class="as-empty-actions"><button type="button" class="as-empty-cta" data-as="show-latest">查看本卷最新呈卷</button></div>` : ''}
          </div>`;
        }
        const isStu = context.mode === 'student';
        const unlocked = isStu ? (g.DaoanChapterAccess?.canOpen ? g.DaoanChapterAccess.canOpen(ch.id) : (g.getChapter?.(ch.id)?.status !== 'locked')) : false;
        const activeFallback = isStu ? (g.DaoanClarity?.getCurrentMainlineChapter?.() || 1) : ch.id;
        return `<div class="as-empty-card">
          <div class="as-empty-copy">
            <h3>卷${VOL_CHARS[ch.id - 1]} · ${esc(ch.title)} 暂无已提交成果</h3>
            <p>${selectedStudent ? `${esc(selectedStudent.name)} 本卷尚未正式呈卷，可切换其他卷次或等待呈卷后再评分。` : isStu ? (unlocked ? '完成本卷学习并正式呈卷后，即可在此提交你的 15% 自评并查看四方总评。' : `本卷尚未解锁，请先完成当前前置卷（卷${VOL_CHARS[activeFallback - 1]}）解锁后再进入本卷。`) : '当前卷次尚无学生呈卷记录，请切换上方其他已有呈卷的卷次。'}</p>
          </div>
          ${isStu ? `<div class="as-empty-actions"><button type="button" class="as-empty-cta" data-as="goto-chapter" data-chapter="${ch.id}">${unlocked ? '去完成' : '前往前置卷'}</button></div>` : ''}
        </div>`;
      })() : `

      ${!record && !backendMode ? `<div class="as-empty-card"><p>该成果尚未按本版量表建立评价，原成果和历史评阅保持原样。</p>${actor.role ? '<button type="button" class="as-btn-primary" data-as="create">对该成果启用本版量表</button>' : ''}</div>` : ''}

      <!-- 第二层 · 本卷总评与四方进度总览卡 -->
      <section class="as-layer as-overview-card" aria-label="本卷评价总览">
        <div class="as-total-box">
          <div class="as-total-kicker">卷${VOL_CHARS[ch.id - 1]} · ${esc(ch.title)} · 权重 ${ch.weight}%</div>
          <div class="as-total-main">
            ${values.total != null
              ? `<strong class="as-total-num tabular">${show(values.total)}</strong><span class="as-total-unit">分</span><em class="as-level-seal">${esc(values.level)} 级</em>`
              : `<strong class="as-total-num is-pending">待评</strong><em class="as-progress-seal tabular">${doneSeats} / 4 方已评</em>`}
          </div>
          <p class="as-total-sub">作品 60 分（自评/教师/行业归一）+ 过程 40 分（AI 循证）</p>
        </div>

        <div class="as-seats-grid" role="tablist" aria-label="四方评价席位切换">
          ${SEAT_ORDER.map(r => {
            const st = seatState(r, values, record?.reviews?.[r], aiStatus, record);
            const isMine = r === allowedRole;
            const isLockedSelf = r === 'self' && record?.reviews?.self?.status === 'submitted';
            const isSelected = r === role;
            let roleBadge = '';
            if (isMine && !isLockedSelf && editable) roleBadge = '<em class="as-seat-tag is-mine">当前可评</em>';
            else if (isMine && isLockedSelf) roleBadge = '<em class="as-seat-tag is-done">已锁定</em>';
            else if (st.isDone) roleBadge = '<em class="as-seat-tag is-done">已完成</em>';
            else if (st.isDraft || (r === 'ai' && st.stateCls === 'is-draft' && st.subTag)) roleBadge = `<em class="as-seat-tag is-draft">${esc(st.subTag)}</em>`;
            else if (r === 'ai' && aiStatus && (!aiStatus.enabled || !aiStatus.configured)) roleBadge = `<em class="as-seat-tag is-warn">${!aiStatus.enabled ? '已暂停' : '未配置'}</em>`;
            else roleBadge = '<em class="as-seat-tag is-readonly">只读</em>';

            return `<button type="button" class="as-seat-card ${st.stateCls} ${isSelected ? 'is-selected' : ''} ${isMine ? 'is-mine' : ''}" data-as-role="${r}" role="tab" aria-selected="${isSelected}" aria-pressed="${isSelected}">
              <span class="as-seat-top">
                <span class="as-seat-name">${roleNames[r]}</span>
                <span class="as-seat-weight tabular">${S.weights[r]}%</span>
              </span>
              <span class="as-seat-score tabular">${esc(st.scoreText)}${st.isDone ? '<small>分</small>' : ''}</span>
              <span class="as-seat-foot">
                <span class="as-seat-count tabular">${st.evaluated}/${st.count} 项</span>
                ${roleBadge}
              </span>
            </button>`;
          }).join('')}
        </div>
      </section>

      <!-- 前置成果卡（教师与行业导师边看原件与结构化中文过程边评分） -->
      ${context.mode === 'teacher' && g.DaoanTeacherWorkView ? `<section class="as-layer as-work-preview-layer" aria-label="学生本卷成果与原文件">${g.DaoanTeacherWorkView.renderWorkCard(row, { variant: 'eval' })}</section>` : ''}

      <!-- 第三层 · 当前席位逐项评分工作区 -->
      <section class="as-layer as-workspace-card" id="asWorkspaceCard" aria-label="${esc(wsTitle)}">
        <header class="as-ws-head">
          <div class="as-ws-head-copy">
            <h3>${esc(wsTitle)}</h3>
            <p>${esc(wsDesc)}</p>
          </div>
          <div class="as-ws-head-meta">${wsStatusBadge}</div>
        </header>

        ${aiCalloutHtml}

        <div class="as-rubric-list">
          ${rubricItems.map((i, idx) => {
            const v = (canEdit ? draft.items?.[i.id] : review?.items?.[i.id]) || {};
            const rawScoreValid = C.valid(v.score, i.max);
            const hasValidEv = C.hasRequiredEvidence ? C.hasRequiredEvidence(role, v) : true;
            const isEffectiveScored = rawScoreValid && hasValidEv;
            const safeEvStr = typeof v.evidence === 'string' ? v.evidence.trim() : '';
            const showEvidenceText = role === 'ai' ? (hasValidEv ? safeEvStr : '') : safeEvStr;
            const hasScore = rawScoreValid;
            return `<article class="as-rubric-row ${canEdit ? 'is-editable' : 'is-readonly'}">
              <div class="as-rubric-info">
                <div class="as-rubric-head">
                  <span class="as-item-idx tabular">${String(idx + 1).padStart(2, '0')}</span>
                  <h4 class="as-item-title">${esc(i.title)}</h4>
                  <span class="as-dim-tag">${esc(dimMap[i.dimension] || i.dimension)}</span>
                  <span class="as-max-tag tabular">满分 ${i.max} 分</span>
                </div>
                <p class="as-item-criterion">${esc(i.criterion)}</p>
                <p class="as-item-evidence-guide">取证要点：${esc(i.evidence)}</p>
              </div>
              <div class="as-rubric-control">
                ${canEdit ? `
                  <div class="as-score-input-row">
                    <label for="asScore_${esc(i.id)}">评分</label>
                    <div class="as-score-box">
                      <input id="asScore_${esc(i.id)}" class="as-score-input tabular" aria-label="${esc(i.title)}评分" data-score="${i.id}" type="number" min="0" max="${i.max}" step="0.1" placeholder="待评" value="${hasScore ? C.round(v.score) : ''}">
                      <span class="as-score-max tabular">/ ${i.max} 分</span>
                    </div>
                  </div>
                  <textarea class="as-evidence-input" aria-label="${esc(i.title)}评分证据（选填）" data-evidence="${i.id}" rows="2" placeholder="评分证据（选填）：可简述作品页码、图表或过程依据…">${esc(safeEvStr)}</textarea>
                ` : `
                  <div class="as-readonly-card">
                    <div class="as-readonly-score ${isEffectiveScored ? 'is-scored' : 'is-pending'}">
                      <strong class="tabular">${isEffectiveScored ? C.round(v.score).toFixed(1) : (role === 'ai' && !hasValidEv ? '未计入' : '待评')}</strong>
                      ${isEffectiveScored ? `<span class="tabular">/ ${i.max} 分</span>` : ''}
                    </div>
                    <p class="as-readonly-evidence ${showEvidenceText ? '' : 'is-empty'}">${esc(showEvidenceText || (role === 'ai' ? '证据缺失 / 未计入有效评分' : '未填写评分证据（选填）'))}</p>
                  </div>
                `}
              </div>
            </article>`;
          }).join('')}
        </div>

        ${canEdit ? `
          <label class="as-reflection-box">
            <span>${role === 'self' ? '本人反思与 AI 使用说明（选填）' : '本席位总评语（选填）'}</span>
            <textarea data-as="reflection" rows="3" placeholder="选填：说明本卷收获、关键依据、仍待核实的问题及改进计划">${esc(draft.reflection || '')}</textarea>
          </label>
          <div class="as-action-bar">
            <div class="as-action-bar-left">
              <span class="as-progress-hint tabular" data-as="progress-hint">已填 ${filledCount} / ${rubricItems.length} 项${role === 'self' ? ' · 提交后将锁定自评' : ''}</span>
              <span class="as-feedback" data-as="feedback" role="status"></span>
            </div>
            <div class="as-action-btns">
              <button type="button" class="as-btn-secondary" data-as="draft">保存草稿</button>
              <button type="button" class="as-btn-primary" data-as="submit">${role === 'self' ? '提交并锁定自评' : '提交本人席位评价'}</button>
            </div>
          </div>
        ` : `
          ${review?.reflection ? `<div class="as-readonly-reflection"><span>${role === 'self' ? '学生自评反思' : '本席位总评语'}</span><p>${esc(review.reflection)}</p></div>` : ''}
          <p class="as-feedback" data-as="feedback" role="status"></p>
        `}
      </section>

      <!-- 次级折叠详情：过程文本与附件（学生端）+ 修订记录 -->
      <div class="as-drawers">
        ${!(context.mode === 'teacher' && g.DaoanTeacherWorkView) ? `<details class="as-drawer">
          <summary>查看本次评价的过程文本与附件清单（${(row.files || []).length} 份附件）</summary>
          <div class="as-drawer-body">
            <p class="as-note">${(row.files || []).map(f => f.downloadUrl ? `<a href="#" data-as-download="${esc(f.downloadUrl)}" data-as-fname="${esc(f.name || '原附件')}">${esc(f.name || '原附件')}</a>` : esc(f.name || f.filename || '原附件')).join(' / ') || '无单独附件'}（文件名不证明内容达标）。</p>
            <pre>${esc(JSON.stringify(Store.plain(row.process), null, 2).slice(0, 60000))}</pre>
          </div>
        </details>` : ''}
        ${record?.history?.length ? `<details class="as-drawer"><summary>历史评价修订记录（${record.history.length} 条）</summary><div class="as-drawer-body">${record.history.map(h => `<p class="as-note">${roleNames[h.role] || h.role} · ${esc(h.at ? new Date(h.at).toLocaleString('zh-CN') : '')} · ${esc(h.status)} · ${esc(h.account || '')}</p>`).join('')}</div></details>` : ''}
      </div>
      `}

      ${profileHtml(profile)}
    </section>`;

    const notice = msg => { const el = host.querySelector('[data-as=feedback]'); if (el) el.textContent = msg; };
    const updateProgressHint = () => {
      const hint = host.querySelector('[data-as=progress-hint]');
      if (!hint) return;
      const doneNow = rubricItems.filter(i => {
        const it = draft.items?.[i.id];
        return it && C.valid(it.score, i.max);
      }).length;
      hint.textContent = `已填 ${doneNow} / ${rubricItems.length} 项${role === 'self' ? ' · 提交后将锁定自评' : ''}`;
    };

    host.querySelector('[data-as=refresh]')?.addEventListener('click', () => {
      if (!explicitSubmission) conflictPinnedSubmission = '';
      redraw({ isRefresh: true });
    });
    host.querySelector('[data-as=refresh-inline]')?.addEventListener('click', () => {
      if (!explicitSubmission) conflictPinnedSubmission = '';
      redraw({ isRefresh: true });
    });
    host.querySelector('[data-as="show-latest"]')?.addEventListener('click', () => {
      explicitSubmission = '';
      conflictPinnedSubmission = '';
      redraw();
    });
    host.querySelector('[data-as="goto-chapter"]')?.addEventListener('click', e => {
      const targetId = Number(e.currentTarget?.dataset?.chapter) || ch.id;
      const canOpen = g.DaoanChapterAccess?.canOpen ? g.DaoanChapterAccess.canOpen(targetId) : (g.getChapter?.(targetId)?.status !== 'locked');
      if (canOpen && typeof g.openProject === 'function') {
        g.DaoanChapterPack?.closeTool?.();
        g.openProject(targetId);
        return;
      }
      const nextId = g.DaoanClarity?.getCurrentMainlineChapter?.() || 1;
      safeNotify(`卷${VOL_CHARS[targetId - 1]}尚未解锁`, `请先完成卷${VOL_CHARS[nextId - 1]}并呈卷，已为你跳转至当前可推进章节。`);
      if (typeof g.openProject === 'function') {
        g.DaoanChapterPack?.closeTool?.();
        g.openProject(nextId);
      }
    });
    host.querySelector('[data-as=goto-ai-settings]')?.addEventListener('click', () => {
      if (typeof g.openSec === 'function') g.openSec('ai-settings');
    });
    host.querySelector('[data-as=export-csv]')?.addEventListener('click', e => {
      g.DaoanTeacherWorkView?.downloadAssessmentsCsv?.('all', e.currentTarget);
    });
    host.querySelector('[data-as=prev-pending]')?.addEventListener('click', () => {
      if (!prevPendingTarget) return;
      selectedEvaluationStudent = prevPendingTarget.no;
      selectedChapter = prevPendingTarget.pendingChapters[0] || selectedChapter;
      explicitSubmission = '';
      conflictPinnedSubmission = '';
      lastRenderedSubmission = '';
      redraw();
    });
    host.querySelector('[data-as=next-pending]')?.addEventListener('click', () => {
      if (!nextPendingTarget) return;
      selectedEvaluationStudent = nextPendingTarget.no;
      selectedChapter = nextPendingTarget.pendingChapters[0] || selectedChapter;
      explicitSubmission = '';
      conflictPinnedSubmission = '';
      lastRenderedSubmission = '';
      redraw();
    });
    host.querySelector('[data-as=student]')?.addEventListener('change', e => {
      selectedEvaluationStudent = e.target.value;
      explicitSubmission = '';
      conflictPinnedSubmission = '';
      lastRenderedSubmission = '';
      const meta = studentMetaList.find(m => m.no === selectedEvaluationStudent);
      if (meta && !meta.submittedChapters.includes(selectedChapter)) {
        selectedChapter = meta.pendingChapters[0] || meta.submittedChapters[0] || selectedChapter;
      }
      redraw();
    });
    host.querySelectorAll('[data-as-chapter]').forEach(b => b.onclick = () => { selectedChapter = Number(b.dataset.asChapter); explicitSubmission = ''; conflictPinnedSubmission = ''; lastRenderedSubmission = ''; redraw(); });
    host.querySelectorAll('[data-as-role]').forEach(b => b.onclick = () => { openRole = b.dataset.asRole; redraw(); });
    host.querySelector('[data-as=submission]')?.addEventListener('change', e => { explicitSubmission = e.target.value || ''; conflictPinnedSubmission = ''; redraw(); });
    host.querySelector('[data-as=create]')?.addEventListener('click', () => { try { Store.create(scope); redraw(); } catch (e) { notice(e.message); } });
    host.querySelectorAll('[data-score]').forEach(input => input.oninput = () => {
      const id = input.dataset.score;
      draft.items[id] ??= {};
      draft.items[id].score = input.value === '' ? null : input.valueAsNumber;
      updateProgressHint();
    });
    host.querySelectorAll('[data-evidence]').forEach(input => input.oninput = () => {
      draft.items[input.dataset.evidence] ??= {};
      draft.items[input.dataset.evidence].evidence = input.value;
      updateProgressHint();
    });
    host.querySelector('[data-as=reflection]')?.addEventListener('input', e => draft.reflection = e.target.value);
    host.querySelectorAll('[data-as-download]').forEach(link => link.addEventListener('click', async e => {
      e.preventDefault();
      const targetPortal = context.mode === 'teacher' ? 'teacher' : 'student';
      if (g.DaoanApi?.downloadFile) {
        await g.DaoanApi.downloadFile(link.dataset.asDownload, link.dataset.asFname || 'attachment', targetPortal, link);
      } else {
        try {
          const blob = await g.DaoanApi.fetchBlob(link.dataset.asDownload, targetPortal);
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = link.dataset.asFname || 'attachment';
          a.style.display = 'none';
          (document.body || document.documentElement).appendChild(a);
          a.click();
          setTimeout(() => { try { a.remove(); URL.revokeObjectURL(url); } catch (_) {} }, 60000);
        } catch (err) {
          safeNotify('附件下载失败', err?.message || '请稍后重试');
        }
      }
    }));

    if (context.mode === 'teacher' && row && g.DaoanTeacherWorkView) {
      const previewEl = host.querySelector('.as-work-preview-layer');
      if (previewEl) {
        g.DaoanTeacherWorkView.hydrateMediaAndReadable(previewEl, row, { portal: 'teacher' });
      }
    }

    async function saveSeat(status) {
      const draftBtn = host.querySelector('[data-as=draft]');
      const submitBtn = host.querySelector('[data-as=submit]');
      const dKey = Store.key(scope) + ':' + role;
      const baseTs = draftBaselines.has(dKey) ? draftBaselines.get(dKey) : reviewTimestamp(record, role);
      const payload = { ...structuredClone(draft), version: S.version, status, expectedUpdatedAt: baseTs };
      try {
        C.validateReview(ch.id, role, payload);
      } catch (valErr) {
        notice(valErr?.message || '请检查评分输入后再提交。');
        return;
      }
      if (draftBtn) draftBtn.disabled = true;
      if (submitBtn) submitBtn.disabled = true;
      notice(status === 'submitted' ? '正在提交并核算……' : '正在保存草稿……');
      try {
        await Store.saveAsync(scope, role, payload);
        drafts.delete(dKey);
        draftBaselines.delete(dKey);
        await redraw();
      } catch (e) {
        if (e?.status === 409 && (e.code === 'DRAFT_CONFLICT' || e.code === 'SELF_LOCKED')) {
          drafts.delete(dKey);
          draftBaselines.delete(dKey);
          if (!explicitSubmission) {
            conflictPinnedSubmission = scope.submissionId;
          }
          if (e.data?.record) {
            Store.cacheRecord?.(e.data.record);
          } else {
            try { await Store.syncServerRecords({ submissionId: scope.submissionId }); } catch (_) {}
          }
          const seatLabel = role === 'self' ? '本卷自评' : (role === 'teacher' ? '教师评分' : '行业评分');
          const baseMsg = e.code === 'SELF_LOCKED'
            ? '本卷自评已在另一页面正式提交并锁定，已为你切换为只读展示。'
            : `检测到另一页面已更新${seatLabel}，已为你刷新当前呈卷的最新草稿，请核对后再保存。`;
          let finalMsg = baseMsg;
          try {
            const meta = await redraw();
            if (meta?.hasNewerSubmission) {
              finalMsg = `${baseMsg}另检测到学生已提交更新版本，如需评阅最新呈卷请点击顶部「刷新」切换。`;
            }
            notice(finalMsg);
          } finally {
            safeNotify(`${seatLabel}已同步最新内容`, finalMsg);
          }
          return;
        }
        notice(e?.message || '保存失败，请检查输入后重试。');
        if (draftBtn) draftBtn.disabled = false;
        if (submitBtn) submitBtn.disabled = false;
      }
    }
    host.querySelector('[data-as=draft]')?.addEventListener('click', () => saveSeat('draft'));
    host.querySelector('[data-as=submit]')?.addEventListener('click', () => saveSeat('submitted'));
    host.querySelector('[data-as=ai]')?.addEventListener('click', async e => {
      const button = e.currentTarget;
      const statusEl = host.querySelector('[data-as=ai-status]');
      const origLabel = button.textContent;
      button.disabled = true;
      button.textContent = '正在调用 DeepSeek 循证评价……';
      if (statusEl) statusEl.textContent = '正在按本卷量表核对过程证据与服务端权威记录……';
      try {
        const supplement = host.querySelector('[data-as=ai-evidence]')?.value || '';
        await Store.evaluateAiAsync(scope, row.process, supplement);
        drafts.delete(Store.key(scope) + ':ai');
        redraw();
      } catch (error) {
        if (statusEl) statusEl.textContent = error.message || 'AI 循证评价失败，请稍后重试。';
        button.textContent = origLabel;
        button.disabled = false;
      }
    });

    if (opts?.isRefresh && !hasExplicit && row && prevSubId && row.submissionId !== prevSubId) {
      const updatedMsg = `已更新至最新呈卷（${new Date(row.submittedAt).toLocaleString('zh-CN')}）。`;
      notice(updatedMsg);
      safeNotify('已更新至最新呈卷', updatedMsg);
    }

    if (pendingScrollToWorkspace) {
      pendingScrollToWorkspace = false;
      requestAnimationFrame(() => {
        const target = host.querySelector('#asWorkspaceCard') || host;
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
    return { submissionId: row?.submissionId || '', hasNewerSubmission };
  }

  function mountStudent(host, id) {
    if (id) selectedChapter = Number(id) || selectedChapter;
    return mount(host, studentContext());
  }
  function mountTeacher(host, context) { return mount(host, { ...context, mode: 'teacher' }); }

  function openSelfEvalTarget(chapterId, submissionId) {
    selectedChapter = Number(chapterId) || 1;
    explicitSubmission = submissionId ? String(submissionId) : '';
    conflictPinnedSubmission = '';
    openRole = 'self';
    pendingScrollToWorkspace = true;
  }

  function getSelfEvalStatus(chapterId, submissionId = '') {
    const cid = Number(chapterId);
    const records = Store.all()
      .filter(r => Number(r.chapterId) === cid)
      .sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')));
    const target = submissionId
      ? (records.find(r => r.submissionId === String(submissionId)) || null)
      : (records[0] || null);
    const selfRev = target?.reviews?.self;
    const vals = target ? (target.computed || C.chapterResult(cid, target)) : null;
    const score = vals?.roles?.self?.value ?? null;
    return {
      submitted: !!(selfRev && selfRev.status === 'submitted'),
      draft: !!(selfRev && selfRev.status === 'draft'),
      submissionId: target?.submissionId || String(submissionId || ''),
      score
    };
  }

  function renderSelfEvalReminder(chapterId, opts = {}) {
    const cid = Number(chapterId) || 1;
    const explicitSubId = opts.submissionId ? String(opts.submissionId) : '';
    const status = getSelfEvalStatus(cid, explicitSubId);
    const subId = explicitSubId || status.submissionId || '';
    const theme = opts.theme === 'paper' ? 'is-paper' : 'is-dark';
    const isPreSubmit = opts.submitted === false && !subId && !status.submitted;
    if (isPreSubmit) {
      return `<aside class="daoan-self-eval-reminder ${theme} is-presubmit" data-self-eval-chapter="${cid}" role="region" aria-label="卷${VOL_CHARS[cid - 1]}本卷自评提示">
        <div class="dser-copy">
          <span class="dser-tag">章末自评 · 占总评 15%</span>
          <strong>正式呈卷后将自动弹出本卷自评窗口</strong>
          <p>提交成果后可当场按官方 15% 量表完成本卷自评，并与「修养 → 四方评价与画像」实时双向同步。</p>
        </div>
      </aside>`;
    }
    const done = !!status.submitted;
    const scoreBadge = done && status.score != null ? ` · ${show(status.score)} 分` : '';
    const openModalAttr = opts.buttonAttr
      ? opts.buttonAttr
      : `data-dser-action="modal" data-dser-chapter="${cid}" data-dser-sub="${esc(subId)}"`;
    const gotoXiuyangAttr = opts.xiuyangAttr
      ? opts.xiuyangAttr
      : `data-dser-action="xiuyang" data-dser-chapter="${cid}" data-dser-sub="${esc(subId)}"`;

    return `<aside class="daoan-self-eval-reminder ${theme} ${done ? 'is-done' : 'is-pending'}" data-self-eval-chapter="${cid}" role="region" aria-label="卷${VOL_CHARS[cid - 1]}本卷自评">
      <div class="dser-copy">
        <span class="dser-tag">${done ? `已完成本卷自评${scoreBadge}` : '待完成本卷自评 · 占总评 15%'}</span>
        <strong>${done ? `本卷自评已归档锁定${scoreBadge}` : '本卷已呈卷 · 请当场完成本卷自评（占总评 15%）'}</strong>
        <p>${done ? '已同步至「修养 → 四方评价与画像」，可点击查看评分明细或前往查看四方总评。' : '点击右侧按钮直接在本页完成 15% 官方量表自评，提交后与「修养」四方总评实时同步。'}</p>
      </div>
      <div class="dser-ops">
        <button type="button" class="dser-btn ${done ? 'is-secondary' : 'is-primary'}" ${openModalAttr}>${done ? '查看本卷自评' : '完成本卷自评'}</button>
        <button type="button" class="dser-link" ${gotoXiuyangAttr}>去修养看四方评价 →</button>
      </div>
    </aside>`;
  }

  /* ==================== 全六卷共享「章末本卷自评」模态窗口 ==================== */
  let selfEvalModalRoot = null;
  let selfEvalModalToken = null;
  let selfEvalEscHandler = null;

  function notifySelfEvalSynced(chapterId) {
    try {
      if (typeof g.renderHome === 'function' && g.state?.view === 'home') g.renderHome();
      if (typeof g.renderXiuyang === 'function' && g.state?.view === 'xiuyang') g.renderXiuyang();
      if (g.state?.view === 'project') {
        const cid = Number(chapterId);
        if (cid === 2 && g.state.activeChapterId === 2) g.DaoanCh2?.renderProject?.();
        if (cid === 4 && g.state.activeChapterId === 4) g.DaoanCh4?.renderProject?.();
        if (cid === 6 && g.state.activeChapterId === 6) g.DaoanCh6?.renderProject?.();
      }
      ['guanlanStage', 'zhixingStage', 'jianwangStage'].forEach(fid => {
        const fr = document.getElementById(fid);
        try {
          fr?.contentWindow?.postMessage({ type: 'daoan:selfEvalUpdated', chapterId: Number(chapterId) }, window.location.origin);
        } catch (_) {}
      });
    } catch (_) {}
  }

  function closeSelfEvalModal() {
    selfEvalModalToken = null;
    if (selfEvalEscHandler) {
      document.removeEventListener('keydown', selfEvalEscHandler, true);
      selfEvalEscHandler = null;
    }
    if (selfEvalModalRoot) {
      selfEvalModalRoot.remove();
      selfEvalModalRoot = null;
    }
  }

  async function openSelfEvalModal(chapterId, submissionId = '', opts = {}) {
    if (g.__DAOAN_AUTH__?.mode === 'teacher_preview') return false;
    const cid = [1, 2, 3, 4, 5, 6].includes(Number(chapterId)) ? Number(chapterId) : 1;
    const ch = C.chapter(cid);
    const context = studentContext();
    const token = {};
    selfEvalModalToken = token;

    let rows = [];
    try {
      rows = await Store.submissions(context);
    } catch (_) {
      rows = [];
    }
    if (selfEvalModalToken !== token) return false;

    const explicitId = submissionId ? String(submissionId) : '';
    const candidates = rows.filter(r => Number(r.chapterId) === cid);
    // Lock strictly to explicit submissionId when given (never silently fall back to an unrelated version).
    const row = explicitId
      ? (candidates.find(r => r.submissionId === explicitId) || null)
      : (candidates[0] || null);
    let syncedExplicit = null;
    if (explicitId && !row && Store.hasBackend()) {
      try {
        const recs = await Store.syncServerRecords({ submissionId: explicitId });
        syncedExplicit = (recs || []).find(r => r.submissionId === explicitId) || null;
      } catch (_) {}
      if (selfEvalModalToken !== token) return false;
    }
    const existingExplicit = explicitId ? (row || syncedExplicit || Store.read({
      courseId: g.DAOAN_DATA?.course?.id || 'CRS-2026-AUT-01',
      classId: g.__DAOAN_AUTH__?.studentSession?.classId || 'c1',
      studentId: context.studentId,
      chapterId: cid,
      submissionId: explicitId
    })) : null;
    if (explicitId && !existingExplicit) {
      if (!opts.auto) {
        safeNotify('未找到对应呈卷记录', '该呈卷记录不存在或尚未同步，请刷新页面后重试。');
      }
      return false;
    }
    const scope = row ? scopeOf(row) : (explicitId && existingExplicit ? {
      courseId: g.DAOAN_DATA?.course?.id || 'CRS-2026-AUT-01',
      classId: g.__DAOAN_AUTH__?.studentSession?.classId || 'c1',
      studentId: context.studentId,
      studentAccount: context.account,
      chapterId: cid,
      submissionId: explicitId,
      submittedAt: existingExplicit.submittedAt || new Date().toISOString(),
      studentName: context.studentName || g.DAOAN_DATA?.student?.name || ''
    } : null);

    if (!scope) {
      if (!opts.auto) {
        safeNotify('暂无可自评的呈卷记录', '请先在本卷正式呈卷，呈卷后即可当场完成 15% 自评。');
      }
      return false;
    }

    const backendMode = Store.hasBackend();
    const record = Store.read(scope) || (backendMode ? { ...scope, version: S.version, reviews: {}, history: [] } : Store.create(scope));
    const review = record?.reviews?.self || null;
    const alreadySubmitted = !!(review && review.status === 'submitted');
    if (opts.auto && alreadySubmitted) return false;

    closeSelfEvalModal();
    selfEvalModalToken = token;

    const root = document.createElement('div');
    root.id = 'daoanSelfEvalModal';
    root.className = 'as-se-modal-backdrop';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'asSeModalTitle');
    document.body.append(root);
    selfEvalModalRoot = root;

    const rubricItems = C.itemsFor(cid, 'self');
    const dimMap = Object.fromEntries(S.dimensions.map(d => [d.id, d.label]));
    // Keep modal draft & optimistic-lock baseline isolated from other open views so concurrent edits never silently clobber.
    let draft = structuredClone(record?.reviews?.self || { version: S.version, status: 'draft', items: {}, reflection: '' });
    let baseUpdatedAt = reviewTimestamp(record, 'self');

    function renderModal(currentRecord, initialFeedback = '') {
      if (!root.isConnected || selfEvalModalToken !== token) return;
      const curReview = currentRecord?.reviews?.self || null;
      const isSubmitted = !!(curReview && curReview.status === 'submitted');
      const values = currentRecord?.computed || C.chapterResult(cid, currentRecord);
      const selfScore = values?.roles?.self?.value ?? null;
      const canEdit = !isSubmitted;
      const filledCount = rubricItems.filter(it => {
        const v = (canEdit ? draft.items?.[it.id] : curReview?.items?.[it.id]) || {};
        return C.valid(v.score, it.max);
      }).length;

      root.innerHTML = `<article class="as-se-modal-sheet">
        <header class="as-se-modal-head">
          <div class="as-se-head-copy">
            <span class="as-se-kicker">卷${VOL_CHARS[cid - 1]} · ${esc(ch.title)} · 官方自评量表（占总评 ${S.weights.self}%）</span>
            <h2 id="asSeModalTitle">${isSubmitted ? `本卷自评已完成（${show(selfScore)} 分）` : '完成本卷自评'}</h2>
            <p>${isSubmitted ? '你的本卷 15% 自评已归档锁定，并与「修养 → 四方评价与画像」实时同步。' : '逐项填写分值（评分证据为选填），提交后立刻同步至「修养 → 四方评价与画像」。'}</p>
          </div>
          <button type="button" class="as-se-close" data-se="close" aria-label="关闭自评窗口">×</button>
        </header>

        <div class="as-se-modal-body">
          <div class="as-se-list">
            ${rubricItems.map((it, idx) => {
              const v = (canEdit ? draft.items?.[it.id] : curReview?.items?.[it.id]) || {};
              const hasScore = v.score != null && Number.isFinite(Number(v.score));
              return `<div class="as-se-item">
                <div class="as-se-item-top">
                  <span class="as-item-idx tabular">${String(idx + 1).padStart(2, '0')}</span>
                  <strong class="as-se-item-title">${esc(it.title)}</strong>
                  <span class="as-dim-tag">${esc(dimMap[it.dimension] || it.dimension)}</span>
                  <span class="as-max-tag tabular">满分 ${it.max} 分</span>
                </div>
                <p class="as-se-criterion">${esc(it.criterion)}</p>
                ${canEdit ? `
                  <div class="as-se-controls">
                    <div class="as-se-score-wrap">
                      <label for="seScore_${esc(it.id)}">自评分</label>
                      <div class="as-score-box">
                        <input id="seScore_${esc(it.id)}" class="as-score-input tabular" type="number" min="0" max="${it.max}" step="0.1" data-se-score="${esc(it.id)}" placeholder="0-${it.max}" value="${hasScore ? C.round(v.score) : ''}">
                        <span class="as-score-max tabular">/ ${it.max}</span>
                      </div>
                    </div>
                    <textarea class="as-se-evidence" data-se-evidence="${esc(it.id)}" rows="2" placeholder="评分证据（选填）：可简述作品页码、图表或过程依据…">${esc(v.evidence || '')}</textarea>
                  </div>
                ` : `
                  <div class="as-se-readonly">
                    <span class="as-se-readonly-score tabular">${hasScore ? `${C.round(v.score).toFixed(1)} / ${it.max} 分` : '待评'}</span>
                    <p>${esc(v.evidence || '未填写评分证据（选填）')}</p>
                  </div>
                `}
              </div>`;
            }).join('')}
          </div>

          ${canEdit ? `
            <label class="as-se-refl">
              <span>本人反思与 AI 使用说明（选填）</span>
              <textarea data-se="reflection" rows="3" placeholder="选填：简述本卷收获、核心依据、仍待改进之处及是否使用 AI 辅助…">${esc(draft.reflection || '')}</textarea>
            </label>
          ` : (curReview?.reflection ? `<div class="as-se-readonly-refl"><span>本人自评反思</span><p>${esc(curReview.reflection)}</p></div>` : '')}
        </div>

        <footer class="as-se-modal-foot">
          <div class="as-se-foot-meta">
            <span class="as-se-progress tabular" data-se="progress">${isSubmitted ? `已完成全部 ${rubricItems.length} 项 · 已同步修养` : `已填 ${filledCount} / ${rubricItems.length} 项`}</span>
            <span class="as-se-feedback" data-se="feedback" role="status"></span>
          </div>
          <div class="as-se-foot-actions">
            ${canEdit ? `
              <button type="button" class="as-se-btn-secondary" data-se="later">稍后在修养中补评</button>
              <button type="button" class="as-se-btn-ghost" data-se="draft">保存草稿</button>
              <button type="button" class="as-se-btn-primary" data-se="submit">提交本卷自评</button>
            ` : `
              <button type="button" class="as-se-btn-secondary" data-se="close">返回本卷</button>
              <button type="button" class="as-se-btn-primary" data-se="goto-xiuyang">查看修养四方评价 →</button>
            `}
          </div>
        </footer>
      </article>`;

      const setFeedback = msg => {
        const el = root.querySelector('[data-se="feedback"]');
        if (el) el.textContent = msg || '';
      };
      if (initialFeedback) setFeedback(initialFeedback);
      const updateProg = () => {
        const el = root.querySelector('[data-se="progress"]');
        if (!el) return;
        const n = rubricItems.filter(it => {
          const v = draft.items?.[it.id];
          return v && C.valid(v.score, it.max);
        }).length;
        el.textContent = `已填 ${n} / ${rubricItems.length} 项`;
      };

      root.querySelectorAll('[data-se-score]').forEach(inp => {
        inp.addEventListener('input', () => {
          const id = inp.dataset.seScore;
          draft.items[id] ??= {};
          draft.items[id].score = inp.value === '' ? null : inp.valueAsNumber;
          updateProg();
        });
      });
      root.querySelectorAll('[data-se-evidence]').forEach(inp => {
        inp.addEventListener('input', () => {
          const id = inp.dataset.seEvidence;
          draft.items[id] ??= {};
          draft.items[id].evidence = inp.value;
          updateProg();
        });
      });
      root.querySelector('[data-se="reflection"]')?.addEventListener('input', e => {
        draft.reflection = e.target.value;
      });

      root.querySelectorAll('[data-se="close"], [data-se="later"]').forEach(b => {
        b.addEventListener('click', () => closeSelfEvalModal());
      });
      root.querySelector('[data-se="goto-xiuyang"]')?.addEventListener('click', () => {
        closeSelfEvalModal();
        g.DaoanOpenSelfEval?.(cid, scope.submissionId);
      });

      async function saveModalSelf(status) {
        const subBtn = root.querySelector('[data-se="submit"]');
        const drBtn = root.querySelector('[data-se="draft"]');
        const payload = { ...structuredClone(draft), version: S.version, status, expectedUpdatedAt: baseUpdatedAt };
        try {
          C.validateReview(cid, 'self', payload);
        } catch (valErr) {
          setFeedback(valErr?.message || '请检查每项评分是否完整且在有效分值范围内。');
          return;
        }
        if (subBtn) subBtn.disabled = true;
        if (drBtn) drBtn.disabled = true;
        setFeedback(status === 'submitted' ? '正在提交本卷自评并同步…' : '正在保存草稿…');
        try {
          const saved = await Store.saveAsync(scope, 'self', payload);
          drafts.delete(Store.key(scope) + ':self');
          draftBaselines.delete(Store.key(scope) + ':self');
          const freshRecord = saved || Store.read(scope) || currentRecord;
          draft = structuredClone(freshRecord?.reviews?.self || { version: S.version, status: 'draft', items: {}, reflection: '' });
          baseUpdatedAt = reviewTimestamp(freshRecord, 'self');
          notifySelfEvalSynced(cid);
          if (status === 'submitted') {
            g.DaoanSFX?.playConfirm?.();
            renderModal(freshRecord);
            safeNotify('本卷自评已提交', `卷${VOL_CHARS[cid - 1]} 15% 自评已锁定并同步至「修养 → 四方评价与画像」。`);
          } else {
            setFeedback('草稿已保存。');
            if (subBtn) subBtn.disabled = false;
            if (drBtn) drBtn.disabled = false;
            safeNotify('自评草稿已保存', '可随时在本卷末尾或「修养 → 四方评价与画像」继续完成。');
          }
        } catch (err) {
          if (err?.status === 409 && (err.code === 'DRAFT_CONFLICT' || err.code === 'SELF_LOCKED')) {
            let latestRec = err.data?.record || null;
            if (latestRec) {
              Store.cacheRecord?.(latestRec);
            } else {
              try {
                await Store.syncServerRecords({ submissionId: scope.submissionId });
                latestRec = Store.read(scope);
              } catch (_) {}
            }
            drafts.delete(Store.key(scope) + ':self');
            draftBaselines.delete(Store.key(scope) + ':self');
            if (latestRec) {
              draft = structuredClone(latestRec.reviews?.self || { version: S.version, status: 'draft', items: {}, reflection: '' });
              baseUpdatedAt = reviewTimestamp(latestRec, 'self');
            }
            const conflictMsg = err.code === 'SELF_LOCKED'
              ? '本卷自评已在另一页面正式提交并锁定，已切换为只读展示。'
              : '检测到另一页面已更新本卷自评，已为你刷新最新内容，请核对后再保存。';
            try {
              notifySelfEvalSynced(cid);
              renderModal(latestRec || currentRecord, conflictMsg);
            } finally {
              safeNotify('自评已同步最新内容', conflictMsg);
            }
            return;
          }
          setFeedback(err?.message || '提交失败，请检查每项评分是否完整且在有效分值范围内。');
          if (subBtn) subBtn.disabled = false;
          if (drBtn) drBtn.disabled = false;
        }
      }

      root.querySelector('[data-se="draft"]')?.addEventListener('click', () => saveModalSelf('draft'));
      root.querySelector('[data-se="submit"]')?.addEventListener('click', () => saveModalSelf('submitted'));
    }

    root.addEventListener('click', e => {
      if (e.target === root) closeSelfEvalModal();
    });
    selfEvalEscHandler = e => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSelfEvalModal();
      }
    };
    document.addEventListener('keydown', selfEvalEscHandler, true);
    renderModal(record);
    return true;
  }

  function classHtml(context) {
    profileContext = context;
    const overview = context.overview || null;
    const roster = context.roster || [];
    const members = roster.map(s => {
      const ov = overview?.students?.find(x => x.account === s.no);
      return {
        id: 'stu_' + s.no,
        name: s.name,
        no: s.no,
        submittedCount: ov ? ov.submittedCount : (s.completedCount || 0),
        profile: ov?.profile || C.profile([])
      };
    });
    const student = members.find(s => s.id === selectedProfileStudent) || members[0];
    if (student) selectedProfileStudent = student.id;
    const completeChapters = student?.profile?.chapters?.filter(c => c.total != null).length || 0;
    const activeChapters = student?.profile?.activeChapters ?? (student?.profile?.chapters?.filter(c => c.effectiveTotal != null || c.total != null).length || 0);
    const courseDims = overview?.dimensions || [];
    return `<section class="as-workbench as-light">
      <div class="as-layer as-nav-layer">
        <div class="as-toolbar">
          <div class="as-toolbar-filters">
            <label class="as-select-field as-select-wide">
              <span>选择学生</span>
              <select data-as="profile-student">${members.map(s => `<option value="${esc(s.id)}" ${s.id === student?.id ? 'selected' : ''}>${esc(s.name)} · ${esc(s.no)}</option>`).join('')}</select>
            </label>
          </div>
          ${student ? `<div class="as-toolbar-actions"><button type="button" class="as-btn-primary" data-as="open-student-eval">查看/评分该生成果 →</button></div>` : ''}
        </div>
        ${courseDims.length ? `<div class="as-course-dims">${courseDims.map(d => {
          const hasFormal = d.display != null;
          const hasEff = d.effectiveDisplay != null;
          const shown = hasFormal ? d.display.toFixed(1) : (hasEff ? d.effectiveDisplay.toFixed(1) : '待评');
          const sub = hasFormal
            ? `${d.validSamples}/${d.totalStudents} 有效样本`
            : (hasEff ? `阶段参考 · ${d.effectiveValidSamples}/${d.totalStudents} 已有分` : `${d.validSamples}/${d.totalStudents} 有效样本`);
          return `<div class="as-course-dim"><span>全体${esc(d.label)}</span><strong class="tabular">${shown}</strong><small>${sub}</small></div>`;
        }).join('')}</div>` : ''}
      </div>
      ${student ? `<section class="as-student-profile">
        <div class="as-student-profile-head">
          <div><h3>${esc(student.name)}</h3><p>学号 ${esc(student.no)} · 已呈卷 ${student.submittedCount}/6 关 · 已有分 ${activeChapters}/6 关 · 四方定评 ${completeChapters}/6 关</p></div>
        </div>
        ${profileHtml(student.profile)}
      </section>` : '<p class="as-empty-card">当前暂无学生名册，请先在「学生账号管理」导入学生名单。</p>'}
      <p class="as-note">由服务端实时按当前量表版本核算，展示全体选课学生（不按班级切割）。缺项显示「待评」绝不补零，已评席位按有效权重归一化即时呈现四维画像。</p>
    </section>`;
  }

  function selectProfile(id) { selectedProfileStudent = id; if (profileContext) g.openSec('analytics'); }
  function openStudentEvaluation() { if (!profileContext) return; selectedChapter = 1; explicitSubmission = ''; conflictPinnedSubmission = ''; lastRenderedSubmission = ''; autoPickChapterForStudent = true; openRole = profileContext.role === 'dual' ? 'industry' : 'teacher'; g.openSec('eval', selectedProfileStudent.replace(/^stu_/, '')); }
  function setEvaluationStudent(id = '') { selectedEvaluationStudent = id; explicitSubmission = ''; conflictPinnedSubmission = ''; lastRenderedSubmission = ''; autoPickChapterForStudent = !!id; }
  function setEvaluationTarget(target = {}) {
    if (!target || typeof target !== 'object') return;
    if (target.account !== undefined) selectedEvaluationStudent = String(target.account || '');
    if (target.chapterId !== undefined && Number(target.chapterId) >= 1 && Number(target.chapterId) <= 6) {
      selectedChapter = Number(target.chapterId);
      autoPickChapterForStudent = false;
    } else {
      autoPickChapterForStudent = !!selectedEvaluationStudent;
    }
    explicitSubmission = target.submissionId ? String(target.submissionId) : '';
    conflictPinnedSubmission = '';
    lastRenderedSubmission = '';
  }
  function getEvaluationStudent() { return selectedEvaluationStudent; }
  function extractDraftStudentId(draftKey) {
    const prefix = 'daoan.assessment.v1:';
    if (!String(draftKey || '').startsWith(prefix)) return '';
    const segments = String(draftKey).slice(prefix.length).split(':');
    if (segments.length < 4) return '';
    try { return decodeURIComponent(segments[3]); }
    catch (_) { return segments[3]; }
  }
  function reconcileRoster(roster, deletedAccounts = []) {
    const list = Array.isArray(roster) ? roster : [];
    const validNos = new Set(list.map(s => String(s.no || s.account || '')));
    const validProfileIds = new Set(list.map(s => 'stu_' + String(s.no || s.account || '')));
    const deletedExact = new Set((deletedAccounts || []).map(a => String(a ?? '')));
    const deletedCanonicalIds = new Set([...deletedExact].map(acc => 'stu_' + acc));
    if (selectedEvaluationStudent) {
      const curEval = String(selectedEvaluationStudent);
      if (!validNos.has(curEval) || deletedExact.has(curEval)) {
        selectedEvaluationStudent = list[0]?.no || '';
        explicitSubmission = '';
        conflictPinnedSubmission = '';
        lastRenderedSubmission = '';
      }
    }
    if (selectedProfileStudent) {
      const curProf = String(selectedProfileStudent);
      if (!validProfileIds.has(curProf) || deletedCanonicalIds.has(curProf)) {
        selectedProfileStudent = list[0]?.no ? ('stu_' + list[0].no) : '';
      }
    }
    if (deletedCanonicalIds.size) {
      // Strictly match the unique canonical Store.key studentId format (`stu_${account}`),
      // so deleting legacy `stu_101abc` (`stu_stu_101abc`) NEVER deletes `101abc`'s draft (`stu_101abc`).
      for (const k of [...drafts.keys()]) {
        const sid = extractDraftStudentId(k);
        if (sid && deletedCanonicalIds.has(sid)) {
          drafts.delete(k);
        }
      }
    }
    if (mounted && mounted.host && mounted.host.isConnected && mounted.context?.mode === 'teacher') {
      mount(mounted.host, { ...mounted.context, roster: list });
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('change', e => {
      const sel = e.target && e.target.closest ? e.target.closest('select[data-as="profile-student"]') : null;
      if (sel) selectProfile(sel.value);
    });
    document.addEventListener('click', e => {
      const btn = e.target && e.target.closest ? e.target.closest('button[data-as="open-student-eval"]') : null;
      if (btn) openStudentEvaluation();
      const dser = e.target && e.target.closest ? e.target.closest('[data-dser-action]') : null;
      if (dser) {
        const action = dser.dataset.dserAction;
        const cid = Number(dser.dataset.dserChapter) || 1;
        const subId = dser.dataset.dserSub || '';
        if (action === 'modal') {
          if (typeof g.DaoanOpenSelfEvalModal === 'function') g.DaoanOpenSelfEvalModal(cid, subId);
          else if (typeof g.DaoanOpenSelfEval === 'function') g.DaoanOpenSelfEval(cid, subId);
        } else if (action === 'xiuyang') {
          if (typeof g.DaoanOpenSelfEval === 'function') g.DaoanOpenSelfEval(cid, subId);
        }
      }
    });
  }

  g.DaoanAssessmentUI = {
    mountStudent,
    mountTeacher,
    classHtml,
    selectProfile,
    openStudentEvaluation,
    setEvaluationStudent,
    setEvaluationTarget,
    getEvaluationStudent,
    reconcileRoster,
    extractDraftStudentId,
    openSelfEvalTarget,
    clearExplicitSubmission,
    openSelfEvalModal,
    closeSelfEvalModal,
    getSelfEvalStatus,
    renderSelfEvalReminder
  };
})(window);
