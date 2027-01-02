/* Versioned evaluation store: backend API in browser, localStorage fallback for unit tests. */
(function (g) {
  'use strict';
  const C = g.DaoanAssessmentCore, prefix = 'daoan.assessment.v1:';
  const serverCache = new Map();

  const key = scope => prefix + [C.schema.version, scope.courseId || 'CRS-2026-AUT-01', scope.classId || 'all', scope.studentId, scope.chapterId, scope.submissionId].map(encodeURIComponent).join(':');

  function hasBackend() {
    if (!g.DaoanApi) return false;
    if (g.DaoanReview?.active || g.__DAOAN_AUTH__?.mode === 'teacher_preview') return false;
    return !!(g.__DAOAN_TEACHER_SESSION__?.account || g.__DAOAN_AUTH__?.studentSession?.account);
  }

  function currentPortal() {
    return g.__DAOAN_TEACHER_SESSION__?.account ? 'teacher' : 'student';
  }

  const read = scope => {
    if (scope?.submissionId && serverCache.has(scope.submissionId)) {
      return serverCache.get(scope.submissionId);
    }
    try { return JSON.parse(localStorage.getItem(key(scope))) || null; }
    catch (_) { return null; }
  };

  const actor = () => {
    if (g.DaoanReview?.active || g.__DAOAN_AUTH__?.mode === 'teacher_preview') return { role: null };
    const teacher = g.__DAOAN_TEACHER_SESSION__;
    if (teacher) {
      const r = teacher.backendRole || teacher.role;
      return { role: r === 'teacher' ? 'teacher' : (r === 'mentor' || r === 'industry') ? 'industry' : null, account: teacher.account };
    }
    const s = g.__DAOAN_AUTH__?.studentSession;
    return { role: s ? 'self' : null, account: s?.account, studentId: g.DAOAN_DATA?.student?.accountId || ('stu_' + s?.account), classId: s?.classId || 'c1' };
  };

  function write(scope, record) {
    localStorage.setItem(key(scope), JSON.stringify(record));
    g.dispatchEvent(new Event('daoan:assessment'));
    return record;
  }

  function create(scope) {
    if (!actor().role) throw Error('演示或只读账号不能建立正式评价');
    if (actor().role === 'self') assertOwner(scope);
    return read(scope) || write(scope, { ...scope, version: C.schema.version, createdAt: new Date().toISOString(), reviews: {}, history: [] });
  }

  function assertOwner(scope) {
    const a = actor();
    if (a.role !== 'self' || (scope.classId && a.classId && scope.classId !== 'all' && a.classId !== 'all' && scope.classId !== a.classId) || ![a.studentId, a.account, 'stu_' + a.account].includes(scope.studentId)) {
      throw Error('只能提交本人自评');
    }
  }

  function save(scope, role, review) {
    const a = actor();
    if (role === 'ai' ? !['teacher', 'industry'].includes(a.role) : a.role !== role) throw Error('不能修改其他评价主体的记录');
    if (role === 'self') assertOwner(scope);
    C.validateReview(scope.chapterId, role, review);
    const record = read(scope);
    if (!record) throw Error('请先显式启用本版量表');
    const previous = record.reviews[role];
    if (previous?.status === 'submitted' && role === 'self') throw Error('自评已锁定，不可修改');
    if (previous) record.history.push({ role, ...previous });
    record.reviews[role] = { ...review, account: role === 'ai' ? 'deepseek' : a.account, at: new Date().toISOString() };
    return write(scope, record);
  }

  function all() {
    if (hasBackend() && serverCache.size > 0) {
      return [...serverCache.values()];
    }
    const result = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k.startsWith(prefix)) continue;
      try { const r = JSON.parse(localStorage.getItem(k)); if (r.version === C.schema.version) result.push(r); } catch (_) {}
    }
    return result;
  }

  function plain(value, depth = 0) {
    if (depth > 9) return '[深层记录省略]';
    if (value instanceof Blob) return '[原附件需人工阅读，未发送正文]';
    if (typeof value === 'string') return /^(data:|blob:)/.test(value) ? '[图像内容未读取]' : value.slice(0, 12000);
    if (Array.isArray(value)) return value.slice(0, 100).map(v => plain(v, depth + 1));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).filter(([k]) => !['image', 'src', 'url', 'materialSnapshot', 'blob'].includes(k)).map(([k, v]) => [k, plain(v, depth + 1)]));
    return value;
  }

  async function syncServerRecords(params = {}) {
    if (!hasBackend()) return all();
    const qs = new URLSearchParams();
    if (params.studentAccount) qs.set('student_account', params.studentAccount);
    if (params.chapterId) qs.set('chapter_id', String(params.chapterId));
    if (params.submissionId) qs.set('submission_id', params.submissionId);
    const suffix = qs.toString() ? '?' + qs.toString() : '';
    const res = await g.DaoanApi.get('/assessments' + suffix, { portal: currentPortal() });
    const records = res.records || [];
    if (!params.studentAccount && !params.chapterId && !params.submissionId) {
      serverCache.clear();
    }
    for (const rec of records) {
      serverCache.set(rec.submissionId, rec);
    }
    return records;
  }

  function removeStudentCache(accounts) {
    const accSet = new Set((accounts || []).map(a => String(a ?? '')));
    if (!accSet.size) return;
    const canonicalIds = new Set([...accSet].map(a => 'stu_' + a));
    for (const [subId, rec] of serverCache.entries()) {
      const exactAcc = rec?.studentAccount != null ? String(rec.studentAccount) : '';
      if (exactAcc) {
        if (accSet.has(exactAcc)) serverCache.delete(subId);
        continue;
      }
      const sid = String(rec?.studentId || '');
      if (canonicalIds.has(sid)) serverCache.delete(subId);
    }
  }

  function cacheRecord(record) {
    if (!record || !record.submissionId) return record || null;
    serverCache.set(record.submissionId, record);
    g.dispatchEvent(new Event('daoan:assessment'));
    return record;
  }

  async function saveAsync(scope, role, review) {
    if (!hasBackend()) {
      return save(scope, role, review);
    }
    C.validateReview(scope.chapterId, role, review);
    const body = {
      version: review.version || C.schema.version,
      status: review.status || 'draft',
      items: review.items || {},
      reflection: review.reflection || ''
    };
    if (review.expectedUpdatedAt !== undefined) {
      body.expectedUpdatedAt = review.expectedUpdatedAt === null ? '' : String(review.expectedUpdatedAt);
    }
    const res = await g.DaoanApi.put(
      '/assessments/' + encodeURIComponent(scope.submissionId) + '/seat/' + encodeURIComponent(role),
      body,
      { portal: currentPortal() }
    );
    if (res.record) {
      return cacheRecord(res.record);
    }
    return null;
  }

  async function evaluateAiAsync(scope, process, supplement) {
    const res = await g.DaoanApi.post('/ai/evaluate', {
      version: C.schema.version,
      chapterId: Number(scope.chapterId),
      submissionId: scope.submissionId,
      noAiActive: false,
      gateLocked: false,
      process: plain(process),
      supplement: String(supplement || '')
    }, { portal: currentPortal(), signal: AbortSignal.timeout(65000) });
    if (res.provider !== 'deepseek') throw Error('未收到真实DeepSeek评价，保留待评。');
    if (res.record) {
      serverCache.set(res.record.submissionId, res.record);
      g.dispatchEvent(new Event('daoan:assessment'));
    }
    return res;
  }

  async function fetchPortrait(studentAccount) {
    if (!hasBackend()) return null;
    if (currentPortal() === 'student') {
      return g.DaoanApi.get('/portraits/me', { portal: 'student' });
    }
    if (!studentAccount) return null;
    return g.DaoanApi.get('/portraits/students/' + encodeURIComponent(studentAccount), { portal: 'teacher' });
  }

  async function fetchOverview() {
    if (!hasBackend()) return null;
    return g.DaoanApi.get('/portraits/overview', { portal: 'teacher' });
  }

  async function submissions(context) {
    const courseId = g.DAOAN_DATA?.course?.id || 'CRS-2026-AUT-01';
    if (hasBackend()) {
      const rows = await g.DaoanSubmissions.list();
      await syncServerRecords();
      return rows.map(r => ({
        courseId,
        classId: 'all',
        studentId: r.studentId || ('stu_' + r.studentAccount),
        studentAccount: r.studentAccount || r.studentNo || String(r.studentId || '').replace(/^stu_/, ''),
        studentName: r.studentName || r.studentAccount || r.studentId,
        chapterId: Number(r.chapterId),
        chapterTitle: r.chapterTitle || '',
        submissionId: r.id || r.submissionId,
        version: r.version || 1,
        submittedAt: r.submittedAt,
        aiEvalStatus: r.aiEvalStatus || null,
        aiEvalMessage: r.aiEvalMessage || null,
        process: r.process || {},
        files: r.files || []
      })).sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')) || (Number(b.version || 0) - Number(a.version || 0)));
    }

    // Legacy local prototype fallback
    const rows = await g.DaoanSubmissions.list();
    const roster = context.roster || [];
    const accepts = (studentId, studentName) => context.mode === 'student'
      ? [context.studentId, context.account, 'stu_' + context.account].includes(studentId)
      : (!roster.length || roster.some(s => ['stu_' + s.no, s.no].includes(studentId) || s.name === studentName));
    const normalized = rows.filter(r => r.courseId === courseId && accepts(r.studentId, r.studentName)).map(r => ({
      courseId, classId: r.classId || 'all', studentId: r.studentId, studentName: r.studentName || r.studentId, chapterId: r.chapterId,
      submissionId: r.id, submittedAt: r.submittedAt, process: r.process || {}, files: r.files || []
    }));
    return normalized.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  }

  g.DaoanAssessmentStore = {
    key, read, actor, create, save, all, plain, submissions,
    hasBackend, syncServerRecords, removeStudentCache, cacheRecord, saveAsync, evaluateAiAsync, fetchPortrait, fetchOverview
  };
})(window);
