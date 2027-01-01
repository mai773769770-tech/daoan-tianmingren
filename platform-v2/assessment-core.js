/* Scoring is independent of chapter completion, unlocking and certification. */
(function (g) {
  'use strict';
  const S = g.DAOAN_ASSESSMENT;
  const roles = ['ai', 'teacher', 'industry', 'self'];
  const chapter = id => S.chapters.find(c => c.id === Number(id));
  const itemsFor = (id, role) => {
    if (!roles.includes(role)) throw Error('未知评价主体');
    return chapter(id).items.filter(i => i.block === (role === 'ai' ? 'process' : 'work'));
  };
  const valid = (value, max = 100) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max;
  const requiresEvidence = role => role === 'ai';
  const hasRequiredEvidence = (role, entry) => {
    if (!requiresEvidence(role)) return true;
    const ev = entry?.evidence;
    if (typeof ev !== 'string') return false;
    const trimmed = ev.trim();
    return trimmed.length > 0 && trimmed.replace(/`/g, '').trim().length > 0;
  };
  const round = n => {
    if (n === null || n === undefined || typeof n === 'boolean') return null;
    const f = Number(n);
    if (!Number.isFinite(f)) return null;
    const sign = f < 0 ? -1 : 1;
    // Normalize IEEE-754 noise to 12 significant digits, then apply exact decimal HALF_UP (matches Python round1 100%)
    const normalized = Number(Math.abs(f).toPrecision(12));
    const scaled = Math.floor(normalized * 10 + 0.5 + 1e-12) / 10;
    const res = sign * scaled;
    return Object.is(res, -0) ? 0 : res;
  };
  function roleResult(id, role, review) {
    const items = itemsFor(id, role);
    const points = items.reduce((n, i) => n + i.max, 0);
    const applicable = review?.version === S.version && review?.status === 'submitted';
    const done = items.filter(i => applicable && valid(review.items?.[i.id]?.score, i.max) && hasRequiredEvidence(role, review.items?.[i.id]));
    const donePoints = done.reduce((n, i) => n + i.max, 0);
    const value = done.length === items.length && points > 0 ? done.reduce((n, i) => n + review.items[i.id].score, 0) / points * 100 : null;
    const observedValue = done.length > 0 && donePoints > 0 ? done.reduce((n, i) => n + review.items[i.id].score, 0) / donePoints * 100 : null;
    return { value, display: round(value), observedValue, observedDisplay: round(observedValue),
      coverage: points > 0 ? donePoints / points : 0, evaluated: done.length, count: items.length };
  }
  function chapterResult(id, record) {
    const results = Object.fromEntries(roles.map(role => [role, roleResult(id, role, record?.reviews?.[role])]));
    const complete = roles.every(role => results[role].value != null);
    const total = complete ? roles.reduce((n, role) => n + results[role].value * S.weights[role] / 100, 0) : null;
    const activeRoles = roles.filter(role => results[role].observedValue != null);
    const activeWeightPct = activeRoles.reduce((n, role) => n + S.weights[role], 0);
    const effectiveTotal = activeRoles.length && activeWeightPct > 0
      ? activeRoles.reduce((n, role) => n + results[role].observedValue * S.weights[role], 0) / activeWeightPct
      : null;
    return {
      roles: results, total, display: round(total), level: level(total),
      effectiveTotal, effectiveDisplay: round(effectiveTotal), effectiveLevel: level(effectiveTotal),
      effectiveWeightPct: activeWeightPct, evaluatedSeats: activeRoles.length
    };
  }
  const level = score => score == null ? '待评' : score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : 'E';
  function profile(records = []) {
    const byChapter = new Map(records.filter(r => r.version === S.version).map(r => [Number(r.chapterId), r]));
    const chapters = S.chapters.map(c => ({ id: c.id, weight: c.weight, ...chapterResult(c.id, byChapter.get(c.id)) }));
    const course = chapters.every(c => c.total != null) ? chapters.reduce((n, c) => n + c.weight * c.total / 100, 0) : null;
    const activeChs = chapters.filter(c => c.effectiveTotal != null);
    const activeChWeight = activeChs.reduce((n, c) => n + c.weight, 0);
    const effectiveCourse = activeChs.length && activeChWeight > 0
      ? activeChs.reduce((n, c) => n + c.weight * c.effectiveTotal, 0) / activeChWeight
      : null;
    const dimensions = S.dimensions.map(dim => {
      const actors = roles.map(role => {
        const applicable = S.chapters.flatMap(c => itemsFor(c.id, role).filter(i => i.dimension === dim.id).map(i => ({ chapterId: c.id, item: i, weight: c.weight * i.max })));
        const denominator = applicable.reduce((n, a) => n + a.weight, 0);
        const ready = applicable.filter(a => {
          const r = byChapter.get(a.chapterId)?.reviews?.[role];
          const v = r?.items?.[a.item.id];
          return r?.version === S.version && r.status === 'submitted' && valid(v?.score, a.item.max) && hasRequiredEvidence(role, v);
        });
        const readyWeight = ready.reduce((n, a) => n + a.weight, 0);
        const coverage = denominator ? readyWeight / denominator : null;
        const value = denominator && coverage === 1 ? ready.reduce((n, a) => n + byChapter.get(a.chapterId).reviews[role].items[a.item.id].score / a.item.max * 100 * a.weight, 0) / denominator : null;
        const observedValue = ready.length && readyWeight > 0 ? ready.reduce((n, a) => n + byChapter.get(a.chapterId).reviews[role].items[a.item.id].score / a.item.max * 100 * a.weight, 0) / readyWeight : null;
        return { role, applicable: !!denominator, value, display: round(value), observedValue, observedDisplay: round(observedValue), coverage, items: applicable.map(a => a.item.id) };
      });
      const applicable = actors.filter(a => a.applicable);
      const denominator = applicable.reduce((n, a) => n + S.weights[a.role], 0);
      const value = applicable.every(a => a.value != null) ? applicable.reduce((n, a) => n + a.value * S.weights[a.role], 0) / denominator : null;
      const readyActors = applicable.filter(a => a.observedValue != null);
      const readyWeight = readyActors.reduce((n, a) => n + S.weights[a.role], 0);
      const effectiveValue = readyActors.length && readyWeight > 0
        ? readyActors.reduce((n, a) => n + a.observedValue * S.weights[a.role], 0) / readyWeight
        : null;
      return {
        ...dim, value, display: round(value), effectiveValue, effectiveDisplay: round(effectiveValue),
        isPartial: value == null && effectiveValue != null,
        actors, coverage: denominator ? applicable.reduce((n, a) => n + (a.coverage || 0) * S.weights[a.role], 0) / denominator : 0
      };
    });
    const index = dimensions.every(d => d.value != null) ? dimensions.reduce((n, d) => n + d.weight * d.value / 100, 0) : null;
    const effDims = dimensions.filter(d => d.effectiveValue != null);
    const effDimW = effDims.reduce((n, d) => n + d.weight, 0);
    const effectiveIndex = effDims.length && effDimW > 0
      ? effDims.reduce((n, d) => n + d.weight * d.effectiveValue, 0) / effDimW
      : null;
    function itemValue(id, itemId) {
      const item = chapter(id).items.find(i => i.id === itemId);
      const actors = item.block === 'process' ? ['ai'] : ['teacher','industry','self'];
      const ready = actors.every(role => {
        const review = byChapter.get(id)?.reviews?.[role];
        return review?.version === S.version && review.status === 'submitted' && valid(review.items?.[itemId]?.score,item.max) && hasRequiredEvidence(role, review.items?.[itemId]);
      });
      return ready ? actors.reduce((n, role) => n + byChapter.get(id).reviews[role].items[itemId].score / item.max * 100 * S.weights[role],0) / actors.reduce((n,role)=>n+S.weights[role],0) : null;
    }
    const atLeast = (value, threshold) => value == null ? null : value >= threshold;
    const combine = values => values.some(v=>v===null) ? null : values.every(Boolean);
    const badges = [
      {label:'见习洞察者',met:combine([atLeast(chapters[0].total,0),atLeast(chapters[1].total,0),...dimensions.map(d=>atLeast(d.value,70))])},
      {label:'识因者',met:atLeast(itemValue(2,'c2-02'),80)},
      {label:'辨伪者',met:combine([atLeast(itemValue(3,'c3-06'),60),atLeast(itemValue(3,'c3-07'),80),atLeast(itemValue(3,'c3-09'),80)])},
      {label:'诊断者',met:combine(['c4-02','c4-03','c4-05'].map(id=>atLeast(itemValue(4,id),70)))},
      {label:'独判者',met:combine([atLeast(itemValue(5,'c5-06'),80),atLeast(itemValue(6,'c6-06'),80)])},
      {label:'守护者',met:combine([atLeast(course,90),atLeast(itemValue(6,'c6-09'),90)])}
    ];
    return {
      course, courseDisplay: round(course), courseLevel: level(course),
      effectiveCourse, effectiveCourseDisplay: round(effectiveCourse), effectiveCourseLevel: level(effectiveCourse),
      activeChapters: activeChs.length, activeCoverage: activeChWeight,
      chapters, dimensions,
      index, indexDisplay: round(index),
      effectiveIndex, effectiveIndexDisplay: round(effectiveIndex),
      badges, coverage: chapters.filter(c => c.total != null).reduce((n, c) => n + c.weight, 0)
    };
  }
  function validateReview(id, role, review) {
    const expected = itemsFor(id, role);
    if (!review || review.version !== S.version) throw Error('量表版本不一致');
    if (!['draft','submitted'].includes(review.status)) throw Error('无效评价状态');
    const allowed = new Set(expected.map(i => i.id));
    if (Object.keys(review.items || {}).some(id => !allowed.has(id))) throw Error('存在非本席位指标');
    for (const i of expected) {
      const entry = review.items?.[i.id];
      const score = entry?.score;
      if (score != null && !valid(score, i.max)) throw Error(i.title + '分数超出范围');
      if (requiresEvidence(role) && score != null && !hasRequiredEvidence(role, entry)) throw Error(i.title + '缺少评分证据');
    }
    if (['self', 'teacher', 'industry'].includes(role) && review.status === 'submitted') {
      const missing = expected.filter(i => !valid(review.items?.[i.id]?.score, i.max));
      if (missing.length) {
        throw Error(role === 'self'
          ? '请完成全部自评指标评分后再锁定；也可先保存草稿。'
          : `请完成全部评分指标后再正式提交（缺少：${missing[0].title}等 ${missing.length} 项）；也可先保存草稿。`);
      }
    }
    return true;
  }
  g.DaoanAssessmentCore = { schema: S, roles, chapter, itemsFor, valid, requiresEvidence, hasRequiredEvidence, round, level, roleResult, chapterResult, profile, validateReview };
})(typeof window === 'undefined' ? globalThis : window);
