/* Shared student, teacher and industry rubric workbench (connected to real backend APIs). */
(function (g) {
  'use strict';
  const C = g.DaoanAssessmentCore, Store = g.DaoanAssessmentStore, S = C.schema;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const roleNames = { ai: 'AI评分', teacher: '教师评分', industry: '行业评分', self: '自评' };
  const show = n => n == null ? '待评' : C.round(n).toFixed(1);
  const pct = n => Math.round((n || 0) * 100) + '%';
  let selectedChapter = 1, selectedSubmission = '', openRole = '', mounted, profileContext = null, selectedProfileStudent = '', selectedEvaluationStudent = '';
  const drafts = new Map();

  function scopeOf(row) {
    return Object.fromEntries(['courseId', 'classId', 'studentId', 'studentAccount', 'chapterId', 'submissionId', 'submittedAt', 'studentName'].map(k => [k, row[k]]));
  }
  function latestFor(records, row) {
    return S.chapters.map(ch => records.filter(r => r.studentId === row.studentId && r.chapterId === ch.id).sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')))[0]).filter(Boolean);
  }
  function radar(profile) {
    const points = profile.dimensions.map((d, i) => {
      const a = i * Math.PI / 2 - Math.PI / 2, r = (d.value || 0) * 1.12;
      return `${160 + Math.cos(a) * r},${153 + Math.sin(a) * r}`;
    }).join(' ');
    return `<figure class="as-radar"><svg viewBox="0 0 320 320" role="img" aria-label="四维能力画像，${profile.dimensions.map(d => d.label + show(d.value)).join('，')}">
      ${[.25, .5, .75, 1].map(r => `<polygon points="160,${153 - 112 * r} ${160 + 112 * r},153 160,${153 + 112 * r} ${160 - 112 * r},153" fill="none" stroke="currentColor" opacity=".22"/>`).join('')}
      <path d="M160 41V265M48 153H272" stroke="currentColor" opacity=".2"/>
      ${profile.dimensions.every(d => d.value != null) ? `<polygon points="${points}" fill="currentColor" fill-opacity=".13" stroke="currentColor" stroke-width="2"/>` : '<text x="160" y="156" text-anchor="middle">证据待齐</text>'}
      ${profile.dimensions.map((d, i) => { const pos = [[160, 18], [280, 147], [160, 292], [40, 147]][i]; return `<text x="${pos[0]}" y="${pos[1]}" text-anchor="middle">${d.label}<tspan x="${pos[0]}" dy="17">${show(d.value)}</tspan></text>`; }).join('')}</svg>
      <figcaption>服务端权威核算 · 四维结构与游戏修为分别计算</figcaption></figure>`;
  }
  function profileHtml(profile) {
    return `<section class="as-profile"><div>${radar(profile)}</div><div><h3>四维四方数字画像</h3><p>课程总评 <strong>${show(profile.course)}</strong> · 已评关卡权重 ${profile.coverage}%</p>
      <p>画像观察指数 <strong>${show(profile.index)}</strong> · 知识25% / 工程30% / 数字25% / 价值20%</p>
      ${profile.dimensions.map(d => `<details><summary>${d.label} <strong>${show(d.value)}</strong> · 证据覆盖 ${pct(d.coverage)}</summary><p>${d.actors.filter(a => a.applicable).map(a => `${roleNames[a.role]} ${show(a.value)}（${pct(a.coverage)}）`).join('；')}</p><p>映射指标 ${d.actors.filter(a => a.applicable).flatMap(a => a.items).filter((x, i, a) => a.indexOf(x) === i).join('、')}</p></details>`).join('')}
      <p class="as-note">适用主体缺分时保持待评，不把缺项记零；0分仅代表证实未达成。画像指数不重复计入课程总评。</p>
      <div class="as-badges">${profile.badges.map(b => `<span>${b.label} · ${b.met === null ? '待核' : b.met ? '已达成' : '继续修习'}</span>`).join('')}</div><p class="as-note">发展性称号不代替自动摘箍条件。</p></div></section>`;
  }
  function studentContext() {
    const a = g.__DAOAN_AUTH__?.studentSession || {};
    return { mode: 'student', account: a.account, studentId: g.DAOAN_DATA.student.accountId, studentName: a.name, classId: 'all' };
  }
  function draftFor(scope, role, record) {
    const key = Store.key(scope) + ':' + role;
    if (!drafts.has(key)) drafts.set(key, structuredClone(record?.reviews?.[role] || { version: S.version, status: 'draft', items: {}, reflection: '' }));
    return drafts.get(key);
  }

  async function mount(host, context = studentContext()) {
    const token = {};
    host.assessmentToken = token;
    mounted = { host, context };
    host.innerHTML = '<p class="as-note" role="status">正在从服务端同步成果与四方评价记录……</p>';
    let rows;
    try { rows = await Store.submissions(context); }
    catch (err) { host.innerHTML = `<p role="alert">无法读取成果与评价：${esc(err?.message || '请稍后重试')}。</p>`; return; }
    if (!host.isConnected || host.assessmentToken !== token) return;

    const redraw = () => mount(host, context);
    const ch = C.chapter(selectedChapter);
    const candidates = rows.filter(r => r.chapterId === ch.id && (!selectedEvaluationStudent || context.mode !== 'teacher' || [selectedEvaluationStudent, 'stu_' + selectedEvaluationStudent].includes(r.studentId) || r.studentAccount === selectedEvaluationStudent));
    const row = candidates.find(r => r.submissionId === selectedSubmission) || candidates[0];
    selectedSubmission = row?.submissionId || '';
    const scope = row ? scopeOf(row) : null;
    const backendMode = Store.hasBackend();
    const record = scope ? (Store.read(scope) || (backendMode ? { ...scope, version: S.version, reviews: {}, history: [] } : null)) : null;
    const actor = Store.actor();
    const editable = !!record && (context.mode === 'student' ? actor.role === 'self' : ['teacher', 'industry'].includes(actor.role));
    const allowedRole = context.mode === 'student' ? 'self' : actor.role;
    if (!C.roles.includes(openRole)) openRole = allowedRole || 'teacher';
    const role = openRole;
    const values = record?.computed || C.chapterResult(ch.id, record);

    let profile;
    if (backendMode) {
      try {
        const targetAcc = context.mode === 'student' ? context.account : (row?.studentAccount || selectedEvaluationStudent || context.roster?.[0]?.no);
        const portraitResp = await Store.fetchPortrait(targetAcc);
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
    const policy = S.chapters.map(c => `${c.title}${c.weight}%`).join(' / ');
    const seatLabel = allowedRole === 'teacher' ? '教师评分' : allowedRole === 'industry' ? '行业评分' : roleNames[allowedRole];
    const viewingLabel = role === 'teacher' ? '教师评分' : role === 'industry' ? '行业评分' : roleNames[role];
    const roster = context.roster || [];
    const selectedStudent = roster.find(s => [s.no, 'stu_' + s.no].includes(selectedEvaluationStudent));

    host.innerHTML = `<section class="as-workbench ${context.mode === 'student' ? '' : 'as-light'}" aria-label="六关四方评价工作台">
      <header class="as-heading"><div><h2>六关评价与数字画像</h2></div><button type="button" data-as="refresh">刷新评价</button></header>
      ${context.mode === 'teacher' ? `<label class="as-selector as-student-picker">选择学生<select data-as="student"><option value="">全部学生（${roster.length}人）</option>${roster.map(s => `<option value="${esc(s.no)}" ${selectedStudent?.no === s.no ? 'selected' : ''}>${esc(s.name)} · ${esc(s.no)}</option>`).join('')}</select></label>` : ''}
      <p class="as-seat-label">当前登录席位：<strong>${esc(seatLabel || '只读')}</strong>${context.mode === 'teacher' ? ` · 当前查看：${esc(viewingLabel)}${allowedRole === role ? '（可提交）' : '（只读）'}。教师与行业导师独立评阅、互不覆盖。` : ''}</p>
      <div class="as-weights">${C.roles.map(r => `<span>${roleNames[r]} <strong>${S.weights[r]}%</strong></span>`).join('')}</div>
      <p class="as-note">个人独立成果 · 服务端持久归档 · 评价异步进行不影响通关。 <a href="../docs/requirements/assessment-rubric-v3.docx" download>下载评分量表与画像说明</a></p>
      <nav class="as-chapters" aria-label="评价卷次">${S.chapters.map(c => `<button type="button" data-as-chapter="${c.id}" aria-pressed="${c.id === ch.id}">卷${'一二三四五六'[c.id - 1]} · ${c.title}<small>${c.weight}%</small></button>`).join('')}</nav>
      <p class="as-flow">${esc(ch.flow)}</p>
      ${row ? `<label class="as-selector">${context.mode === 'student' ? '个人成果版本' : selectedStudent ? '学生成果版本' : '全部学生成果版本'}<select data-as="submission">${candidates.map(r => `<option value="${esc(r.submissionId)}" ${r.submissionId === row.submissionId ? 'selected' : ''}>${esc(r.studentName)}（${esc(r.studentAccount || '')}）· v${r.version || 1} · ${esc(new Date(r.submittedAt).toLocaleString('zh-CN'))}</option>`).join('')}</select></label>` : `<p class="as-empty">${selectedStudent ? `${esc(selectedStudent.name)} 本卷尚未提交正式成果。请选择其他关卡，或等待该生提交后再评分。` : '本卷暂无已提交的正式成果。请先切换已有提交的关卡，或等待学生呈卷。'}</p>`}
      ${row && !record && !backendMode ? `<div class="as-empty"><p>该成果尚未按本版量表建立评价，原成果和历史评阅保持原样。</p>${actor.role ? '<button type="button" data-as="create">对该成果启用本版量表</button>' : ''}</div>` : ''}
      <div class="as-summary"><strong>本卷总评 ${show(values.total)}${values.total == null ? '' : ' · ' + values.level}</strong><span>作品60分按各真人席位归一；过程40分归一为AI主体分。</span></div>
      <div class="as-role-tabs" aria-label="评价主体">${C.roles.map(r => `<button type="button" data-as-role="${r}" aria-pressed="${r === role}">${roleNames[r]} ${S.weights[r]}%<small>${show(values.roles[r].value)} · ${values.roles[r].evaluated}/${values.roles[r].count}项</small></button>`).join('')}</div>
      <p class="as-note">${role === 'ai' ? 'AI只评价过程板块。未读取的附件、外部查询与缺失资料不推定达标；门槛按正式原答每题2分。' : canEdit ? '在0至满分范围内逐项评分并写证据和理由，留空表示待评。' : locked ? '自评已正式提交并锁定，仅可查看。' : '本席位只读。教师、行业导师和本人分别保存，互不覆盖。'}</p>
      <div class="as-table-wrap"><table class="as-table"><thead><tr><th>指标及评分标准</th><th>满分 / 主维度</th><th>评分</th><th>证据与理由</th></tr></thead><tbody>${rubricItems.map(i => {
        const v = draft.items?.[i.id] || {};
        return `<tr><th scope="row"><span>${esc(i.title)}</span><p>${esc(i.criterion)}</p><small>取证 ${esc(i.evidence)}</small></th><td>${i.max}<small>${S.dimensions.find(d => d.id === i.dimension).label}</small></td><td>${canEdit ? `<input aria-label="${esc(i.title)}评分" data-score="${i.id}" type="number" min="0" max="${i.max}" step="0.1" placeholder="待评" value="${v.score == null ? '' : C.round(v.score)}">` : `<strong>${v.score == null ? '待评' : C.round(v.score)}</strong>`}</td><td>${canEdit ? `<textarea aria-label="${esc(i.title)}证据与理由" data-evidence="${i.id}" rows="3" placeholder="引用具体记录或作品位置；留空表示待评">${esc(v.evidence || '')}</textarea>` : `<p>${esc(v.evidence || '证据待补')}</p>`}</td></tr>`;
      }).join('')}</tbody></table></div>
      ${canEdit ? `<label class="as-reflection">${role === 'self' ? '本人反思与AI使用说明' : '本席位评语'}<textarea data-as="reflection" rows="3" placeholder="说明收获、仍待核实的问题及改进计划">${esc(draft.reflection || '')}</textarea></label><div class="as-actions"><button type="button" data-as="draft">保存草稿</button><button type="button" data-as="submit">${role === 'self' ? '提交并锁定自评' : '提交本人席位评价'}</button></div>` : ''}
      ${role === 'ai' && editable && context.mode !== 'student' ? `<details class="as-ai"><summary>补充可读证据并请求AI评价</summary><p>系统发送该成果的服务端过程快照与下方补充文字摘录，不发送二进制附件正文；门槛与卷四规范阅读由服务端权威重算并覆盖。</p><textarea data-as="ai-evidence" rows="4" maxlength="20000" placeholder="可选：来源、页码、学生原答或成果文字摘录"></textarea><button type="button" data-as="ai">请求DeepSeek评价过程指标</button><p data-as="ai-status" role="status"></p></details>` : ''}
      ${review?.at ? `<p class="as-note">${review.status === 'submitted' ? '已提交' : '草稿'} · ${esc(new Date(review.at).toLocaleString('zh-CN'))} · ${esc(review.account)}${review.model ? ' · ' + esc(review.model) : ''} · ${esc(review.version)}</p>` : ''}
      ${row ? `<details class="as-source"><summary>查看本次评价可用的过程文本与附件清单（${(row.files || []).length}份附件）</summary><p>${(row.files || []).map(f => f.downloadUrl ? `<a href="#" data-as-download="${esc(f.downloadUrl)}" data-as-fname="${esc(f.name || '原附件')}">${esc(f.name || '原附件')}</a>` : esc(f.name || f.filename || '原附件')).join(' / ') || '无单独附件'}。文件名不证明内容达标。</p><pre>${esc(JSON.stringify(Store.plain(row.process), null, 2).slice(0, 60000))}</pre></details>` : ''}
      ${profileHtml(profile)}
      <p class="as-note">关卡权重 ${policy} · 服务端实时核算与跨端持久化。</p>
      ${record?.history?.length ? `<details><summary>历史评价修订记录 ${record.history.length} 条</summary>${record.history.map(h => `<p>${roleNames[h.role] || h.role} · ${esc(h.at)} · ${esc(h.status)} · ${esc(h.account || '')}</p>`).join('')}</details>` : ''}
      <p class="as-feedback" data-as="feedback" role="status"></p>
    </section>`;

    const notice = msg => { const el = host.querySelector('[data-as=feedback]'); if (el) el.textContent = msg; };
    host.querySelector('[data-as=refresh]').onclick = redraw;
    host.querySelector('[data-as=student]')?.addEventListener('change', e => { selectedEvaluationStudent = e.target.value; selectedSubmission = ''; redraw(); });
    host.querySelectorAll('[data-as-chapter]').forEach(b => b.onclick = () => { selectedChapter = Number(b.dataset.asChapter); selectedSubmission = ''; redraw(); });
    host.querySelectorAll('[data-as-role]').forEach(b => b.onclick = () => { openRole = b.dataset.asRole; redraw(); });
    host.querySelector('[data-as=submission]')?.addEventListener('change', e => { selectedSubmission = e.target.value; redraw(); });
    host.querySelector('[data-as=create]')?.addEventListener('click', () => { try { Store.create(scope); redraw(); } catch (e) { notice(e.message); } });
    host.querySelectorAll('[data-score]').forEach(input => input.oninput = () => { const id = input.dataset.score; draft.items[id] ??= {}; draft.items[id].score = input.value === '' ? null : input.valueAsNumber; });
    host.querySelectorAll('[data-evidence]').forEach(input => input.oninput = () => { draft.items[input.dataset.evidence] ??= {}; draft.items[input.dataset.evidence].evidence = input.value; });
    host.querySelector('[data-as=reflection]')?.addEventListener('input', e => draft.reflection = e.target.value);
    host.querySelectorAll('[data-as-download]').forEach(link => link.addEventListener('click', async e => {
      e.preventDefault();
      try {
        const blob = await g.DaoanApi.fetchBlob(link.dataset.asDownload, context.mode === 'teacher' ? 'teacher' : 'student');
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = link.dataset.asFname || 'attachment'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } catch (err) { notice(err.message); }
    }));

    async function saveSeat(status) {
      const draftBtn = host.querySelector('[data-as=draft]');
      const submitBtn = host.querySelector('[data-as=submit]');
      if (draftBtn) draftBtn.disabled = true;
      if (submitBtn) submitBtn.disabled = true;
      try {
        const payload = { ...structuredClone(draft), version: S.version, status };
        await Store.saveAsync(scope, role, payload);
        drafts.delete(Store.key(scope) + ':' + role);
        redraw();
      } catch (e) {
        notice(e.message);
        if (draftBtn) draftBtn.disabled = false;
        if (submitBtn) submitBtn.disabled = false;
      }
    }
    host.querySelector('[data-as=draft]')?.addEventListener('click', () => saveSeat('draft'));
    host.querySelector('[data-as=submit]')?.addEventListener('click', () => saveSeat('submitted'));
    host.querySelector('[data-as=ai]')?.addEventListener('click', async e => {
      const button = e.currentTarget, status = host.querySelector('[data-as=ai-status]');
      button.disabled = true; status.textContent = '正在按本卷量表核对过程证据……';
      try {
        const supplement = host.querySelector('[data-as=ai-evidence]').value;
        await Store.evaluateAiAsync(scope, row.process, supplement);
        drafts.delete(Store.key(scope) + ':ai');
        redraw();
      } catch (error) { status.textContent = error.message; button.disabled = false; }
    });
  }

  function mountStudent(host, id) { selectedChapter = Number(id) || selectedChapter; return mount(host, studentContext()); }
  function mountTeacher(host, context) { return mount(host, { ...context, mode: 'teacher' }); }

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
    const courseDims = overview?.dimensions || [];
    return `<section class="as-workbench as-light"><header class="as-heading"><div><p class="as-kicker">全课程学生成长记录 · ${esc(S.version)}</p><h2>学生个人四维画像</h2></div><label class="as-selector">选择学生<select data-as="profile-student" onchange="DaoanAssessmentUI.selectProfile(this.value)">${members.map(s => `<option value="${esc(s.id)}" ${s.id === student?.id ? 'selected' : ''}>${esc(s.name)} · ${esc(s.no)}</option>`).join('')}</select></label></header>
      ${courseDims.length ? `<div class="as-weights">${courseDims.map(d => `<span>课程全体${esc(d.label)} <strong>${d.display == null ? '待评' : d.display.toFixed(1)}</strong>（有效样本 ${d.validSamples}/${d.totalStudents}）</span>`).join('')}</div>` : ''}
      ${student ? `<section class="as-student-profile"><div class="as-student-profile-head"><div><h3>${esc(student.name)}</h3><p>学号 ${esc(student.no)} · 已呈卷 ${student.submittedCount}/6 关 · 已完整评定 ${completeChapters}/6 关</p></div><button type="button" onclick="DaoanAssessmentUI.openStudentEvaluation()">查看/评分该生成果</button></div>${profileHtml(student.profile)}</section>` : '<p class="as-empty">当前暂无学生名册，请先在「学生账号管理」导入学生名单。</p>'}
      <p class="as-note">由服务端实时按当前量表版本核算，展示全体选课学生（不按班级切割）。缺项显示「待评」，绝不补零。</p></section>`;
  }

  function selectProfile(id) { selectedProfileStudent = id; if (profileContext) g.openSec('analytics'); }
  function openStudentEvaluation() { if (!profileContext) return; selectedChapter = 1; selectedSubmission = ''; openRole = profileContext.role === 'dual' ? 'industry' : 'teacher'; g.openSec('eval', selectedProfileStudent.replace(/^stu_/, '')); }
  function setEvaluationStudent(id = '') { selectedEvaluationStudent = id; }
  g.DaoanAssessmentUI = { mountStudent, mountTeacher, classHtml, selectProfile, openStudentEvaluation, setEvaluationStudent };
})(window);
