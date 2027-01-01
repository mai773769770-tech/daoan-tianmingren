/* 五洲观澜 · 散云图鉴（精修版）主交互状态机 · 43 国真实国际原典全量版 */
// The same snow, incense, timer and seal engine can host another chapter's questions.
const MEDITATION_OWNER = ({ch2MeditationStage:parent.DaoanCh2,ch4MeditationStage:parent.DaoanCh4,ch6MeditationStage:parent.DaoanCh6})[window.frameElement?.id];
const REVIEW_MODE = !!parent.DaoanReview?.active;
const MEDITATION_PROFILE = MEDITATION_OWNER?.getMeditationProfile() || null;
const STAGE_HOST = MEDITATION_OWNER?.meditationHost || parent.DaoanCh1;
const CONFIG = {
  // 全六章统一教学反馈红线：做题过程中彻底取消即时纠错，仅忠实记录学生原答，
  // 全部参考答案对照与解析统一于正式呈卷后的终幕回顾长卷揭晓。
  instantErrorHint: false,
  extraReportSentences: []
};
window.GUANLAN_CONFIG = CONFIG;

const main = $('main');
const dlg = $('#modal');
const M = $('#modalBody');
const C = id => COUNTRIES.find(c => c.id === id);
const num = n => (n === null || n === undefined || !Number.isFinite(Number(n))) ? '—' : Number(n).toLocaleString('en-US');
const rate = c => (c?.ratePop && Number.isFinite(c.ratePop.value)) ? String(c.ratePop.raw) : '—';
const clean = v => String(v ?? '').replace(/[&<>"']/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
const realReportLink = (id = '', label = '进材料典籍库查原件 ↗') => `<button type="button" class="realReportLink" data-report-country="${id}">${label}</button>`;
const pdfDirectLink = (ev, label) => ev?.href
  ? `<a class="realReportLink pdfPageLink" href="${clean(ev.href)}" target="_blank" rel="noopener">${clean(label || `查原 PDF 第 ${ev.page} 页 ↗`)}</a>`
  : '';

const fresh = () => ({
  v: 3,
  scene: 'home',
  id: null,
  gateAttempted: false,
  gateBypassed: false,
  gatePassed: false,
  gate: {
    answers: {},
    wrongIndices: [],
    attempts: 0,
    attempted: false,
    bypassed: false,
    bypassedAt: null,
    passed: false,
    passedAt: null,
    demoBypass: false,
    returnScene: null
  },
  proof: {},
  proofWork: {},
  scaleWork: {
    selectedMetric: 'pop100k',
    defMatches: {},
    numInput: '',
    denInput: '',
    factorInput: '',
    calcInput: '',
    weighedAt: null
  },
  aiUsage: { mirror: [], monkey: [], docs: [] },
  metric: null,
  den: null,
  weighings: [],
  started: null,
  skip: false,
  sealed: null,
  prediction: '',
  notes: {},
  cleared: [],
  revealed: false,
  file: null,
  done: null,
  log: [],
  mute: false,
  low: matchMedia('(prefers-reduced-motion: reduce)').matches
});

let s = fresh();
try {
  const saved = STAGE_HOST.loadForStage();
  if (saved && (saved.v === 3 || saved.done || saved.submissionId || saved.gatePassed || saved.sealed || saved.id)) {
    const legacyMonkey = saved.aiUsage?.monkey || saved.aiUsage?.firefly || [];
    const base = fresh();
    const hasGateMeta = !!(
      (saved.gate && typeof saved.gate === 'object') ||
      typeof saved.gatePassed === 'boolean' ||
      typeof saved.gateBypassed === 'boolean' ||
      typeof saved.gateAttempted === 'boolean'
    );
    const isLegacyProgressed = !hasGateMeta && !!(
      saved.done || saved.sealed || saved.id ||
      (Array.isArray(saved.weighings) && saved.weighings.length > 0) ||
      (saved.scene && !['home', 'gate'].includes(saved.scene))
    );
    const merged = {
      ...base,
      ...saved,
      gate: {
        ...base.gate,
        ...(saved.gate && typeof saved.gate === 'object' ? saved.gate : {}),
        answers: { ...(saved.gate?.answers || {}) },
        wrongIndices: Array.isArray(saved.gate?.wrongIndices) ? saved.gate.wrongIndices.slice() : []
      },
      proofWork: saved.proofWork && typeof saved.proofWork === 'object' ? saved.proofWork : {},
      scaleWork: {
        ...base.scaleWork,
        ...(saved.scaleWork && typeof saved.scaleWork === 'object' ? saved.scaleWork : {}),
        defMatches: { ...(saved.scaleWork?.defMatches || {}) }
      },
      aiUsage: {
        mirror: saved.aiUsage?.mirror || [],
        monkey: legacyMonkey,
        docs: Array.isArray(saved.aiUsage?.docs) ? saved.aiUsage.docs : []
      }
    };
    if (saved.gatePassed === true) merged.gate.passed = true;
    if (saved.gateAttempted === true || (merged.gate.attempts || 0) > 0) merged.gate.attempted = true;
    if (saved.gateBypassed === true && !merged.gate.passed) merged.gate.bypassed = true;
    if (merged.gate.passed) merged.gate.bypassed = false;
    if (isLegacyProgressed && !merged.gate.passed && !saved.gateArchiveMissing) {
      merged.gate.passed = true;
      merged.gate.bypassed = false;
      merged.gate.legacyCompat = true;
    }
    merged.gatePassed = !!merged.gate.passed;
    merged.gateAttempted = !!(merged.gate.attempted || (merged.gate.attempts || 0) > 0);
    merged.gateBypassed = !!(merged.gate.bypassed && !merged.gate.passed);
    merged.gateArchiveMissing = !!saved.gateArchiveMissing;
    merged.gateArchivePassed = typeof saved.gateArchivePassed === 'boolean' ? saved.gateArchivePassed : (typeof saved.gate?.passed === 'boolean' ? saved.gate.passed : null);
    // 旧 v3 存档平滑兼容：若旧档抽中已清理的巴西/印度等无原表国家，保留旧档字段不毁坏，界面安全回退到有效真实国家
    if (merged.id && !C(merged.id)) {
      merged.legacyId = merged.legacyId || merged.id;
      merged.id = ['home', 'draw'].includes(merged.scene) ? null : (COUNTRIES[0]?.id || 'de');
    }
    if (Array.isArray(merged.cleared)) {
      const removed = merged.cleared.filter(cid => !C(cid));
      if (removed.length) merged.legacyCleared = [...new Set([...(merged.legacyCleared || []), ...removed])];
      merged.cleared = merged.cleared.filter(cid => !!C(cid));
    }
    if (merged.exam && !C(merged.exam)) merged.exam = merged.id;
    s = merged;
  }
} catch (_) {}

// 瞬态 UI 状态（不污染存档）
let packPausedAt = null;
let toastTimer = null;
let activeProofDocId = '';
let floatMonkeyOpen = false;
let monkeyGatePopOpen = false;
let gateIdx = 0;
let gateReviewOpen = false;
let gateRetaking = false;
let gateLastSubmittedAnswers = null;
let countryId = '';
let lastCleared = '';
let lastPointer = { x: 520, y: 380 };
let scrollFresh = true;
let gateScrollFresh = true;
let slipFresh = false;
let drawLock = false;
let pickerOpen = false;
let pickerRegion = 'single';
let abacusOpen = false;
let abacusExpr = '';
let abacusResult = '';
let scaleTrendIdx = -1;
let rankMode = 'rate'; // 'rate' | 'count' | 'trend10y'
let rankRegion = 'all';
let uploading = false;
let submittingSeal = false;
let sealingSit = false;
function isStudentBackend() {
  return !!(parent.DaoanApi && parent.__DAOAN_AUTH__?.mode === 'student' && !REVIEW_MODE && !MEDITATION_PROFILE);
}
function dataUrlToBlob(dataUrl) {
  const parts = String(dataUrl || '').split(',');
  if (parts.length < 2) return null;
  const mimeMatch = parts[0].match(/data:([^;]+)/);
  const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
  if (parts[0].includes(';base64')) {
    const bin = atob(parts[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }
  return new Blob([decodeURIComponent(parts[1])], { type: mime });
}
let chimePlayed = false;
let jinSealFresh = false;
let jinSealTimer = null;
let lastScaleDrop = '';
let scaleDropTimer = null;
let tubeHold = null;
let tubeSparkTimer = null;
let tubeChargeRaf = null;
let atlasRegion = 'all';
let atlasDrawer = '';
let atlasJustLocked = '';
let atlasLockTimer = null;
let puzzleDrag = null;
let suppressAtlasClickUntil = 0;
let atlasCam = { scale: 1, tx: 0, ty: 0 };
let atlasPan = null;
let reportTab = 'body';
let reportInlineTip = '';
let reportExportNotice = '';
let sessionFileBlobUrl = '';
let endActiveStage = 'lot';
let endScrollTab = 'summary';

const own = () => C(s.id);
const quiet = () => !s.done && !!(s.started && !s.sealed) && (!REVIEW_MODE || s.scene === 'sit');
const waiting = () => (s.skip || s.done || s.sealed) ? 0 : Math.max(0, 300 - Math.floor(((packPausedAt ?? Date.now()) - (s.started || Date.now())) / 1000));
const proofFieldsFor = id => C(id)?.proofFields || [];

function getCh1GateQuestions() {
  const bank = window.DAOAN_GATE_QUIZ_BANK || parent.DAOAN_GATE_QUIZ_BANK;
  return bank?.getChapter?.(1)?.questions || [];
}

function ensureGateState() {
  if (!s.gate || typeof s.gate !== 'object') {
    s.gate = {
      answers: {},
      wrongIndices: [],
      attempts: 0,
      attempted: false,
      bypassed: false,
      bypassedAt: null,
      passed: false,
      passedAt: null,
      demoBypass: false,
      returnScene: null
    };
  }
  s.gate.answers = s.gate.answers && typeof s.gate.answers === 'object' ? s.gate.answers : {};
  s.gate.wrongIndices = Array.isArray(s.gate.wrongIndices) ? s.gate.wrongIndices : [];
  return s.gate;
}

function gatePassed() {
  if (isStudentBackend() && s.gate?.staleLocalGate && s.gate?.gateAuthoritySource !== 'server_gate_submit_v2') {
    return false;
  }
  return !!s.gate?.passed;
}

function gateIsStaleLocal() {
  if (!isStudentBackend()) return false;
  if (s.gate?.gateAuthoritySource === 'server_gate_submit_v2') return false;
  if (parent.DaoanSubmissions?.hasServerAuthoritativeGate?.(1)) return false;
  return !!(s.gate?.staleLocalGate || (s.gate?.passed && !s.gate?.serverVerified));
}

function gateAttempted() {
  return !!(s.gate?.attempted || (s.gate?.attempts || 0) > 0 || s.gateAttempted);
}

function gateBypassed() {
  return !!(s.gate?.bypassed && !s.gate?.passed);
}

function gateCanEnterChapter() {
  return gatePassed() || gateBypassed();
}

function getGateReturnScene() {
  const rs = s.gate?.returnScene;
  if (!rs || ['home', 'gate'].includes(rs)) return null;
  if (rs === 'draw') return 'draw';
  if (['proof', 'scale', 'sit', 'atlas', 'rank', 'report', 'end'].includes(rs)) {
    return s.id ? rs : 'draw';
  }
  return null;
}

function getSceneLabel(sceneKey) {
  return scenes[sceneKey]?.[1] || '刚才环节';
}

function gateAnswersDirtySinceSubmit() {
  if (!gateLastSubmittedAnswers) return true;
  const cur = s.gate?.answers || {};
  const qs = getCh1GateQuestions();
  return qs.some((_, i) => (cur[i] || '') !== (gateLastSubmittedAnswers[i] || ''));
}

function syncGateTopLevelFields() {
  const g = ensureGateState();
  if (g.passed) g.bypassed = false;
  if ((g.attempts || 0) > 0) g.attempted = true;
  s.gatePassed = !!g.passed;
  s.gateAttempted = !!g.attempted;
  s.gateBypassed = !!(g.bypassed && !g.passed);
}

function openGateFromScene(fromScene = s.scene) {
  if (s.done) {
    // P1-3: Archived chapter read-only navigation NEVER mutates state or saves to cloud!
    monkeyGatePopOpen = false;
    if (s.scene === 'gate') {
      redraw();
      return true;
    }
    jump('gate', null);
    return true;
  }
  if (!REVIEW_MODE && quiet()) {
    toast('打坐即禁字诀 · 香未尽不可离席，请先独立完成三问。');
    return false;
  }
  if (s.scene === 'proof') syncProofWorkFromDom();
  const g = ensureGateState();
  if (!gatePassed() && fromScene && !['home', 'gate'].includes(fromScene)) {
    g.returnScene = fromScene;
  }
  monkeyGatePopOpen = false;
  if (Array.isArray(g.wrongIndices) && g.wrongIndices.length > 0) {
    gateIdx = g.wrongIndices[0];
  }
  if (s.scene === 'gate') {
    redraw();
    toast('当前已在资质门槛答题页，答对 ≥ 3 题即启老猴子（每题 2 分，满分 10 分）。');
    return true;
  }
  jump('gate', null);
  return true;
}

function getProofWork(id) {
  if (!id) return { trendStart: '', trendEnd: '', trendDir: '', trendSource: '', scopeNote: '', featuresNote: '', stampedAt: null };
  s.proofWork = s.proofWork || {};
  if (!s.proofWork[id]) {
    s.proofWork[id] = { trendStart: '', trendEnd: '', trendDir: '', trendSource: '', scopeNote: '', featuresNote: '', stampedAt: null };
  }
  return s.proofWork[id];
}

function proofNoteFilledCount(id) {
  const pw = s.proofWork?.[id];
  if (!pw) return 0;
  const hasTrend = !!((pw.trendStart?.trim() || pw.trendEnd?.trim()) && pw.trendDir);
  const hasScope = !!(pw.scopeNote?.trim());
  const hasFeat = !!(pw.featuresNote?.trim());
  return (hasTrend ? 1 : 0) + (hasScope ? 1 : 0) + (hasFeat ? 1 : 0);
}

const proofComplete = id => {
  if (!id) return false;
  if (s.proofWork?.[id]?.stampedAt) return true;
  // 向后兼容旧 v3 存档（曾用旧 4 玉符落印者仍可通行与复盘）
  const fields = proofFieldsFor(id);
  return !!(fields.length > 0 && fields.every((_, i) => s.proof[id]?.[i]));
};

const chosenWeigh = () => s.weighings.at(-1) || null;

function calcScaleTiltFromValue(val, mode = 'pop_div') {
  const v = Number(val);
  if (!Number.isFinite(v) || v <= 0) return -6.5;
  if (mode === 'rate_to_million') {
    const norm = v / 10;
    return Number(Math.max(-5.8, Math.min(5.8, (norm - 6) * 0.42)).toFixed(2));
  }
  // 真实物理倾角映射（不暗示对错，仅按数值大小令天平呈不同倾斜角度）
  return Number(Math.max(-5.8, Math.min(5.8, (v - 6) * 0.42)).toFixed(2));
}

function trendDirLabel(key) {
  return TREND_DIRECTION_CHOICES.find(x => x.key === key)?.label || (key || '未选');
}

function indicatorLabel(key) {
  return CORE_INDICATORS.find(x => x.key === key)?.title || (LEGACY_UNIT_LABELS[key] || key || '未选');
}

function indicatorDefOptionLabel(key) {
  return INDICATOR_DEF_OPTIONS.find(x => x.key === key)?.label || '未选';
}

function predictionLabel(pred) {
  if (!pred) return '未选';
  const hit = PRED_CHOICES.find(x => x.key === pred);
  if (hit) return hit.label;
  if (C(pred)) return C(pred).name;
  return LEGACY_COUNTRY_NAMES[pred] || pred;
}

const QUEST_META = [
  { num: '序', name: '资质门槛 · 5 题启法', desc: '先完成 5 道基础题解锁老猴子（DeepSeek）辅助；首次未过可重考，也可暂不解锁 AI 直接入关并随时补考。' },
  { num: '壹', name: '译云 · 原版 PDF 研读', desc: '抽取或自选 1 国翻阅完整原版 PDF，梳理近十年死亡人数趋势、统计口径与主要事故特点。' },
  { num: '贰', name: '归一 · 统一尺子换算', desc: '用原件原始亡数与人口亲手换算「每 10 万人死亡率」，消除体量差异后再做跨国对比。' },
  { num: '叁', name: '打坐 · 星图 · 呈交专题报告', desc: '无 AI 独立预判 → 43 国五洲星图横向对比 → 一键导出素材并上传 ≥5000 字项目专题报告。' }
];

const STEP_LIST = [
  { key: 'intro', label: '序 · 任务书', scenes: ['home'], target: () => 'home' },
  { key: 'gate', label: '序 · 资质门槛', scenes: ['gate'], target: () => 'gate' },
  { key: 'draw', label: '序 · 摇签', scenes: ['draw'], target: () => 'draw' },
  { key: 'proof', label: '一 · 译云', scenes: ['proof'], target: () => { resetProof(s.id); return 'proof'; } },
  { key: 'scale', label: '二 · 归一', scenes: ['scale'], target: () => 'scale' },
  { key: 'sit', label: '三 · 打坐静思', scenes: ['sit'], target: () => 'sit' },
  { key: 'atlas', label: '四 · 散云拼图', scenes: ['atlas', 'rank'], target: () => s.revealed ? 'rank' : 'atlas' },
  { key: 'report', label: '五 · 个人呈卷', scenes: ['report'], target: () => 'report' },
  { key: 'end', label: '终 · 回顾长卷', scenes: ['end'], target: () => 'end' }
];

function getBits(c) {
  return (c?.proofTokens || []).map(t => t.text);
}

function shortRuneVal(txt, c = null) {
  if (!txt) return '';
  if (c?.proofTokens) {
    const tok = c.proofTokens.find(t => t.text === txt);
    if (tok?.short) return tok.short;
  }
  const sTxt = String(txt).trim();
  const yr = sTxt.match(/^(\d{4})\b/);
  if (yr && sTxt.includes('full year')) return yr[1];
  const dm = sTxt.match(/^([\d,]+)\s+fatalit/i);
  if (dm) return dm[1];
  return sTxt.length > 11 ? sTxt.slice(0, 10) + '…' : sTxt;
}

function getSentences(c) {
  const base = buildLongReport(c).map(item => ({ ...item }));
  if (Array.isArray(CONFIG.extraReportSentences) && CONFIG.extraReportSentences.length) {
    CONFIG.extraReportSentences.forEach(item => {
      if (!item) return;
      const sec = ['overview', 'definition', 'exposure'].includes(item.sec)
        ? item.sec
        : (item.sec === 'metrics' ? 'exposure' : 'overview');
      base.push({
        sec,
        en: typeof item.en === 'function' ? item.en : () => clean(item.en || ''),
        zh: item.zh || '补充段落译注：供官方报告阅读与核验使用。',
        term: item.term || '长文背景段落：核对数据时请区分核心实证指标与背景说明。'
      });
    });
  }
  return base;
}

function getScopeTablets(c) {
  const firstYr = c?.series?.[0]?.year || c?.latestYear || '';
  const endYr = c?.latestYear || '';
  return [
    { key: 'scope30', title: '30天死亡口径', sub: '国际跨国可比基准', desc: '事故后 30 日内因伤死亡统一界限' },
    { key: 'boundary', title: c?.scopeMeta?.boundaryTitle || '地域与版次边界', sub: '核查原表脚注口径', desc: c?.scopeMeta?.boundaryDesc || '核对终值、暂定值与地域范围' },
    { key: 'series', title: `${firstYr}–${endYr} 纵轴`, sub: `${c?.series?.length || 0} 个完整自然年`, desc: c?.h1_2023 ? '完整年连线，2023 上半年暂定单列不混连' : '仅连接完整自然年，零估算插值' }
  ];
}

function getScaleReading(c, metricKey, denKey) {
  if (!c) return { valueText: '—', unitText: '待定尺度', sourceEv: null, note: '' };
  const tab = getScopeTablets(c).find(x => x.key === denKey);
  const scopeTag = tab ? tab.title : (LEGACY_UNIT_LABELS[denKey] || denKey || '');
  if (metricKey === 'pop') {
    if (c.ratePop) {
      return {
        valueText: c.ratePop.raw,
        unitText: `${c.ratePop.unit}（${c.ratePop.year} 年实证）`,
        sourceEv: c.ratePop.evidence,
        note: `结合「${scopeTag}」核验：${c.name}最新完整年死亡 ${num(c.deaths)} 人（${c.latestYear} 年），原件披露每十万人口死亡率为 ${c.ratePop.raw}（${c.ratePop.year} 年）。`
      };
    }
    if (c.rateMillion) {
      return {
        valueText: c.rateMillion.raw,
        unitText: `${c.rateMillion.unit}（${c.rateMillion.year} 年实证）`,
        sourceEv: c.rateMillion.evidence,
        note: `结合「${scopeTag}」核验：${c.name}原件以每百万人口披露为 ${c.rateMillion.raw}（${c.rateMillion.year} 年）。`
      };
    }
    return {
      valueText: '原件未单列',
      unitText: '零估算 · 不补数',
      sourceEv: c.deathsEvidence,
      note: `本批 46 份真实原件未单列${c.name}的每十万人口死亡率，仅保留 ${c.latestYear} 年死亡 ${num(c.deaths)} 人与「${scopeTag}」边界说明。`
    };
  }
  if (metricKey === 'veh') {
    if (c.rateVeh) {
      return {
        valueText: c.rateVeh.raw,
        unitText: `${c.rateVeh.unit}（${c.rateVeh.year} 年实证）`,
        sourceEv: c.rateVeh.evidence,
        note: `结合「${scopeTag}」核验：${c.name}原件披露车辆风险率为 ${c.rateVeh.raw}（${c.rateVeh.unit}，${c.rateVeh.year} 年）；跨国比较时须留意「每万辆」与「每十万辆」量纲。`
      };
    }
    return {
      valueText: '原件未单列',
      unitText: '该国未列车辆率表',
      sourceEv: c.deathsEvidence,
      note: `本批原件未单列${c.name}的注册机动车死亡率，恪守零估算原则不予补数。`
    };
  }
  // dist: 里程风险率或近十年真实降幅
  if (c.rateVkt) {
    const chTxt = c.change10y ? `；${c.change10y.fromYear}→${c.change10y.toYear} 累计 ${c.change10y.pct > 0 ? '+' : ''}${c.change10y.pct}%` : '';
    return {
      valueText: c.rateVkt.raw,
      unitText: `${c.rateVkt.unit}（${c.rateVkt.year} 年实证）`,
      sourceEv: c.rateVkt.evidence,
      note: `结合「${scopeTag}」核验：${c.name}里程风险率为 ${c.rateVkt.raw}（${c.rateVkt.unit}）${chTxt}。`
    };
  }
  if (c.change10y) {
    const sign = c.change10y.pct > 0 ? '+' : '';
    return {
      valueText: `${sign}${c.change10y.pct}%`,
      unitText: `${c.change10y.fromYear}→${c.change10y.toYear} 完整年亡数变化`,
      sourceEv: c.deathsEvidence,
      note: `原件未单列${c.name}车公里风险率；按实证完整年序列（${c.change10y.fromYear} 年 ${num(c.change10y.fromVal)} 人 → ${c.change10y.toYear} 年 ${num(c.change10y.toVal)} 人）累计变化 ${sign}${c.change10y.pct}%。`
    };
  }
  return {
    valueText: num(c.deaths),
    unitText: `${c.latestYear} 年全年死亡人数`,
    sourceEv: c.deathsEvidence,
    note: `已结合「${scopeTag}」记录该国实证基线。`
  };
}

function save(event) {
  if (s.done) {
    if (window.GuanlanStage) publishChapter();
    return true;
  }
  syncGateTopLevelFields();
  if (event) s.log.push([new Date().toISOString(), event]);
  const stored = STAGE_HOST.persist(s);
  if (window.GuanlanStage) publishChapter();
  return stored;
}

function toast(msg) {
  clearTimeout(toastTimer);
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'on';
  toastTimer = setTimeout(() => { t.className = ''; }, 3200);
}

function act(id, text, cls = 'gold', off = false, extra = '') {
  return `<button type="button" class="${cls}" data-a="${id}" ${off ? 'disabled' : ''} ${extra}>${text}</button>`;
}

const title = (k, t) => `<div class="kicker">${k}</div><h2>${t}</h2>`;

function modal(html) {
  M.innerHTML = html;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}

function originalText() {
  const w = chosenWeigh();
  if (!w) return '尚未换算称衡';
  if (w.summary) return w.summary;
  if (SCALE_METRICS[w.metric]) {
    const rd = getScaleReading(own(), w.metric, w.den);
    return `${SCALE_METRICS[w.metric].title}：${rd.valueText}（口径：${w.denLabel || w.den}）`;
  }
  const mLbl = LEGACY_UNIT_LABELS[w.metric] || w.metric || '自选尺度';
  const vTxt = Number.isFinite(w.value) ? w.value.toFixed(2) : String(w.value ?? '—');
  return `${vTxt} ${mLbl}（旧档保留）`;
}

function ownRefText(c = own()) {
  if (!c) return '—';
  if (c.ratePop) return `${c.ratePop.raw} 人/十万人口（${c.ratePop.year}）`;
  if (c.rateMillion) return `${c.rateMillion.raw} 人/百万人口（${c.rateMillion.year}）`;
  return `${num(c.deaths)} 人（${c.latestYear} 全年 · 无人口率原表）`;
}

function trackBar() {
  if (!own()) return '';
  return s.done
    ? `<div class="trace">我的归一原答：<b>${clean(originalText())}</b><br>本国实证参考：<b>${clean(ownRefText())}</b></div>`
    : `<div class="trace">我的归一原答：<b>${clean(originalText())}</b></div>`;
}

let scrollFreshTimer = null;

function getMonkeyTurnCount() {
  const agentTurns = parent.DaoanMonkeyAgent?.getState?.()?.messages?.filter(m => m.role === 'user').length || 0;
  return Math.max(s.aiUsage?.monkey?.length || 0, agentTurns);
}

function getOpenedDocCount() {
  return Array.isArray(s.aiUsage?.docs) ? s.aiUsage.docs.length : 0;
}

function aiSummaryText() {
  const docsN = getOpenedDocCount();
  const k = getMonkeyTurnCount();
  const filled = s.id ? proofNoteFilledCount(s.id) : 0;
  const clearedCount = new Set(s.cleared).size;
  return `查阅原件 ${docsN} 份 · 老猴子对话 ${k} 次 · 译证归纳 ${filled}/3 项 · 五洲星图 ${clearedCount}/${COUNTRIES.length}`;
}

function syncProofTraceText() {
  const tr = $('.proofTrace');
  if (tr) tr.textContent = `已阅原件 ${getOpenedDocCount()} 份 · 老猴子对话 ${getMonkeyTurnCount()} 次`;
}

function logOpenedPdf(docId) {
  if (!docId || s.done) return;
  s.aiUsage = s.aiUsage || { mirror: [], monkey: [], docs: [] };
  s.aiUsage.docs = Array.isArray(s.aiUsage.docs) ? s.aiUsage.docs : [];
  if (!s.aiUsage.docs.includes(docId)) {
    s.aiUsage.docs.push(docId);
    save();
    syncProofTraceText();
  }
}

function logAiMonkeyChat(question) {
  if (quiet() || s.done) return;
  const id = countryId || s.id;
  s.aiUsage = s.aiUsage || { mirror: [], monkey: [], docs: [] };
  s.aiUsage.monkey = Array.isArray(s.aiUsage.monkey) ? s.aiUsage.monkey : [];
  s.aiUsage.monkey.push({ id: id || '', q: String(question || '').slice(0, 60), at: Date.now() });
  save(`${C(id)?.name || '卷一'} · 向老猴子（DeepSeek）提问`);
  syncProofTraceText();
}

function stepDoneStatus(key) {
  switch (key) {
    case 'intro': return gateCanEnterChapter() || s.scene !== 'home';
    case 'gate': return gatePassed();
    case 'draw': return !!s.id;
    case 'proof': return proofComplete(s.id);
    case 'scale': return s.weighings.length > 0;
    case 'sit': return !!s.sealed;
    case 'atlas': return s.cleared.length >= 1 && s.revealed;
    case 'report': return !!s.done;
    case 'end': return !!s.done;
    default: return false;
  }
}

function stepCanOpen(key) {
  if (REVIEW_MODE) return true;
  if (s.done) return true;
  if (quiet()) return key === 'sit';
  if (key === 'intro' || key === 'gate') return true;
  if (!gateCanEnterChapter()) return false;
  if (key === 'draw') return true;
  if (!s.id) return false;
  if (key === 'proof') return true;
  if (key === 'scale') return proofComplete(s.id);
  if (key === 'sit') return s.weighings.length > 0;
  if (key === 'atlas') return true; // 允许未打坐进入以验证硬隔离态
  if (key === 'report') return true; // 允许查看五符验匣并跳回补齐
  if (key === 'end') return true;    // 允许未呈卷预览以验证终幕拦截红线
  return false;
}

const scenes = {
  home: ['opening', '序 · 任务书', homeView],
  gate: ['opening', '序 · 资质门槛', gateView],
  draw: ['draw', '序 · 摇签领命', drawView],
  proof: ['desk', '一 · 译云', proofView],
  scale: ['scale', '二 · 归一', scaleView],
  sit: ['snow', '三 · 打坐静思', sitView],
  atlas: ['opening', '四 · 散云拼图', atlasView],
  rank: ['opening', '四 · 破漆揭榜', rankView],
  report: ['desk', '五 · 个人呈卷', reportView],
  end: ['opening', '终 · 回顾长卷', endView]
};

function jump(nextScene, event, useInk = true) {
  if (MEDITATION_PROFILE && nextScene !== 'sit') { if(s.sealed)STAGE_HOST.next(); return; }
  if (!REVIEW_MODE && !s.done && quiet() && nextScene !== 'sit') {
    toast('打坐即禁字诀 · 请先完成独立作答并封签，请先独立完成三问。');
    return;
  }
  if (!REVIEW_MODE && !s.done && !gateCanEnterChapter() && !['home', 'gate'].includes(nextScene)) {
    toast('请先完成入关 5 题资质门槛测试（首次未过亦可暂不解锁 AI 直接入关）。');
    nextScene = 'gate';
  }
  if((REVIEW_MODE||s.done)&&!MEDITATION_PROFILE&&!s.id&&!['home','gate','draw'].includes(nextScene)){s.id=COUNTRIES[0].id;countryId=s.id;}
  const doJump = () => {
    FX.AtlasClouds.unmount();
    if (nextScene !== 'atlas') atlasDrawer = '';
    if (nextScene !== 'draw') pickerOpen = false;
    if (nextScene === 'scale') scaleTrendIdx = -1;
    if (nextScene === 'sit' && !s.sealed && !s.done) floatMonkeyOpen = false;
    if (nextScene === 'gate') monkeyGatePopOpen = false;
    if (nextScene === 'report') {
      reportTab = 'body';
      reportInlineTip = '';
      reportExportNotice = '';
    }
    if (nextScene === 'end') {
      endScrollTab = 'summary';
    }
    scrollFresh = nextScene === 'home';
    gateScrollFresh = nextScene === 'gate';
    if (nextScene !== 'draw') slipFresh = false;
    if (dlg.open) dlg.close();
    s.scene = nextScene;
    if (s.done) {
      if (window.GuanlanStage) publishChapter();
    } else {
      save(event);
    }
    paint();
    scrollTo(0, 0);
    main.focus({ preventScroll: true });
  };
  if (useInk && s.scene !== nextScene) {
    FX.inkTransition(doJump);
  } else {
    doJump();
  }
}

function syncMonkeyContextToHost() {
  if(MEDITATION_PROFILE)return;
  const agent = parent.DaoanMonkeyAgent;
  if (!agent) return;
  const c = C(countryId || s.id);
  const doc = c ? getActiveDocument(c, activeProofDocId) : null;
  agent.setContext({
    chapterId: 1,
    chapterVol: '卷一',
    chapterTitle: '五洲观澜',
    countryId: c?.id || '',
    countryName: c?.name || '',
    countryEn: c?.en || '',
    activeFile: doc?.filename || '',
    sceneLabel: scenes[s.scene]?.[1] || ''
  });
}

function syncHostReadonlyBar() {
  const show = !!(s.done && !MEDITATION_PROFILE && s.scene !== 'end');
  if (parent?.DaoanChapterPack?.setReadonlyBar) {
    parent.DaoanChapterPack.setReadonlyBar(show, {
      onReturn: () => {
        SFX.play('scrollUnroll');
        jump('end', null);
      }
    });
  }
}

function applyReadonlyReviewDom() {
  if (!s.done || MEDITATION_PROFILE || s.scene === 'end') return;
  main.querySelectorAll('textarea, input[type="text"], input[type="number"]').forEach(el => { el.readOnly = true; });
  main.querySelectorAll('input[type="file"], input[type="checkbox"], input[type="radio"], select').forEach(el => { el.disabled = true; });
  main.querySelectorAll('[data-a="gateSubmit"], [data-a="gateRetryOrSubmit"], [data-a="gateBypassEnter"], [data-a="gateRetakeForScore"], [data-a^="gatePick-"], [data-a="light"], [data-a="sealSit"], [data-a="submit"], [data-a="removeFile"], [data-a="make"], [data-a="draw"], [data-a="drawBtn"], [data-a="rePickLot"], [data-a="pickCountry"], [data-a="stampProof"], [data-a="weigh"]').forEach(el => { el.disabled = true; });
}

function paint() {
  main.classList.remove('interacting');
  const [artKey, , fn] = scenes[s.scene] || scenes.home;
  document.body.className = `${s.scene}${s.scene === 'draw' && s.id ? ' hasSlip' : ''}${s.low ? ' low' : ''}${quiet() ? ' silent' : ''}${s.done ? ' is-readonly-review' : ''}`;
  $('#scene').style.backgroundImage = `url(${art[artKey]})`;
  if (window.GuanlanStage) publishChapter();
  syncHostReadonlyBar();
  main.innerHTML = fn();
  applyReadonlyReviewDom();
  afterMount();
  syncMonkeyContextToHost();
  syncFloatingMonkey();
  tick();
}

function redraw(focusAction) {
  main.classList.add('interacting');
  const pos = scrollY;
  const prevReportScroll = $('#reportScrollBody')?.scrollTop || 0;
  const prevEndScroll = $('#endScrollBody')?.scrollTop || 0;
  const prevNotebookScroll = $('#proofNotebook')?.scrollTop || 0;
  // 保持当前整份 PDF iframe 实例不断链，切趋势按钮或落章时零闪烁不丢阅读位置
  let preservedPdfFrame = null;
  if (s.scene === 'proof') {
    const existing = $('#fullPdfFrame');
    if (existing && existing.dataset.docId === activeProofDocId) {
      preservedPdfFrame = existing;
      existing.remove();
    }
  }
  const [, , fn] = scenes[s.scene];
  if (window.GuanlanStage) publishChapter();
  if (s.scene === 'home' && window.DaoanRitual?.isMissionUnfurling?.(main)) {
    const ctaLabel = gatePassed() ? (s.id ? '继续本局研读' : '启程摇签 · 领取本局国别') : (gateBypassed() ? '继续研读（AI 待补考）' : '启卷入关 · 进入资质门槛');
    window.DaoanRitual.patchMissionCta(main, ctaLabel);
    syncMonkeyContextToHost();
    syncFloatingMonkey();
    return;
  }
  syncHostReadonlyBar();
  main.innerHTML = fn();
  applyReadonlyReviewDom();
  if (preservedPdfFrame && s.scene === 'proof') {
    const placeholder = $('#fullPdfFrame');
    if (placeholder && placeholder.dataset.docId === preservedPdfFrame.dataset.docId) {
      placeholder.replaceWith(preservedPdfFrame);
    }
  }
  afterMount();
  const nb = $('#proofNotebook');
  if (nb && prevNotebookScroll > 0) nb.scrollTop = prevNotebookScroll;
  const rsb = $('#reportScrollBody');
  if (rsb && prevReportScroll > 0) {
    rsb.scrollTop = prevReportScroll;
    syncReportScrollViewport();
  }
  const esb = $('#endScrollBody');
  if (esb && prevEndScroll > 0) {
    esb.scrollTop = prevEndScroll;
    syncEndScrollViewport();
  }
  scrollTo(0, pos);
  syncMonkeyContextToHost();
  syncFloatingMonkey();
  if (focusAction) {
    const b = main.querySelector(`[data-a="${focusAction}"]`) || document.querySelector(`[data-a="${focusAction}"]`);
    b?.focus({ preventScroll: true });
    if (innerWidth <= 760 && b) {
      const r = b.getBoundingClientRect();
      if (r.top < 80 || r.bottom > innerHeight - 40) b.scrollIntoView({ block: 'center', behavior: s.low ? 'instant' : 'smooth' });
    }
  }
}

function afterMount() {
  clearTimeout(scrollFreshTimer);
  if (s.scene === 'home' && scrollFresh && !s.low) {
    scrollFreshTimer = setTimeout(() => {
      scrollFresh = false;
      $('.missionScroll')?.classList.remove('unfurling');
    }, 820);
  } else if (s.scene === 'home') {
    scrollFresh = false;
  }
  if (s.scene === 'gate' && gateScrollFresh && !s.low) {
    scrollFreshTimer = setTimeout(() => {
      gateScrollFresh = false;
      $('.gsScroll')?.classList.remove('isUnfurling');
    }, 680);
  } else if (s.scene === 'gate') {
    gateScrollFresh = false;
  }
  const orderBtn = $('#acceptOrderBtn');
  if (orderBtn) {
    orderBtn.addEventListener('pointerenter', () => SFX.play('tap', { freq: 432 }), { passive: true });
  }
  if (s.scene === 'draw') {
    Draw25D.mount();
  } else {
    Draw25D.unmount();
  }
  if (s.scene === 'proof') {
    if (activeProofDocId) logOpenedPdf(activeProofDocId);
    syncProofReadyState();
  }
  if (s.scene === 'scale') {
    syncScaleCalcState();
    const c = own();
    const w = chosenWeigh();
    const hasWeighed = !!(w && (Number.isFinite(w.calcValue) || s.weighings.length > 0));
    const targetDeg = hasWeighed
      ? (Number.isFinite(w?.calcValue) ? calcScaleTiltFromValue(w.calcValue, c?.conversion?.mode) : 0)
      : -6.2;
    FX.setScaleTarget(targetDeg, 0);
  }
  if (s.scene === 'atlas' && s.sealed) {
    FX.AtlasClouds.unmount();
    applyAtlasCam();
    const avp = $('#atlasViewport');
    if (avp) {
      avp.addEventListener('wheel', e => {
        e.preventDefault();
        const pt = clientToAtlasSvg(e.clientX, e.clientY);
        const factor = e.deltaY < 0 ? 1.16 : 1 / 1.16;
        zoomAtlasAt(atlasCam.scale * factor, pt.x, pt.y);
      }, { passive: false });
    }
  }
  if (s.scene === 'report') {
    const rsb = $('#reportScrollBody');
    if (rsb) {
      rsb.addEventListener('scroll', syncReportScrollViewport, { passive: true });
    }
    autoSizeReportTextarea();
    syncReportScrollViewport();
    syncReportReadyState();
  }
  if (s.scene === 'end' && s.done) {
    const esb = $('#endScrollBody');
    if (esb) {
      esb.addEventListener('scroll', syncEndScrollViewport, { passive: true });
    }
    syncEndScrollViewport();
  }
}

/* ========== 01. 第一幕·入卷：实体横幅古卷任务书 ========== */
function assignmentBriefHtml(variant = 'mission') {
  return `<section class="assignmentBriefBox is-${variant}" aria-label="本关最终作业要求">
    <div class="abHead">
      <span class="abTitle">最终作业要求</span>
      <span class="abTag">≥ 5000 字 · 图文并茂 · 可借助 AI</span>
    </div>
    <dl class="abList">
      <div class="abRow">
        <dt>任务要求</dt>
        <dd>根据附件资料翻译、归纳并总结全球各国近十年道路交通安全的现状及趋势，对比国内外交通事故率高低，阐述全球各国近年来交通安全发展趋势及事故特点。</dd>
      </div>
      <div class="abRow">
        <dt>作业形式及要求</dt>
        <dd>撰写项目专题报告，图文并茂，总字数不少于 <strong>5000 字</strong>，可以借助 AI 辅助工具完成。</dd>
      </div>
      <div class="abRow isNote">
        <dt>国内数据提示</dt>
        <dd>中国（国内）的交通事故数据请自行检索权威资料补充完成国内外对比，本平台仅展示已提供附件资料中涵盖的国家数据。</dd>
      </div>
    </dl>
  </section>`;
}

function homeView() {
  const ctaLabel = gatePassed()
    ? (s.id ? '继续本局研读' : '启卷入关 · 前往摇签')
    : gateBypassed()
      ? (s.id ? '继续研读（AI 待补考）' : '直接入关（AI 待补考）')
      : '启卷入关 · 进入资质门槛';
  return DaoanRitual.missionScroll({
    unfurl: scrollFresh && !s.low,
    label: '卷一任务书：五洲观澜',
    eyebrow: '第一回 · 任务书',
    seal: '任务书',
    title: '卷一 · 五洲观澜',
    lead: '研读真实国际道路交通安全年报，对比全球各国近十年趋势与国内外事故率差异。',
    deliverableTitle: '最终交付要求',
    deliverableTag: '≥ 5000 字 · 图文并茂 · 可借助 AI',
    deliverableText: '撰写全球道路交通安全现状与趋势专题报告（Word / PDF，总字数不少于 5000 字，图文并茂，需自行补充中国数据完成国内外对比）。',
    deliverableNote: '正式呈卷后将弹出官方 15% 自评窗口，也可随时在「修养 → 四方评价与画像」查看与同步。',
    stepsTitle: '本卷你要做什么',
    steps: [
      { num: '一', title: '资质门槛与摇签领国', desc: '先完成 5 题资质门槛解锁老猴子 AI，再摇签或自选 1 国真实国际年报。' },
      { num: '二', title: '译云读原件与归一换算', desc: '阅读原件 PDF 提炼核心指标与走势，并在青铜天平上换算统一尺子。' },
      { num: '三', title: '听雪打坐无 AI 静思', desc: 'AI 暂退，独立写下你对本国趋势特征与全球格局的初步预判并封签。' },
      { num: '四', title: '探索五洲星图并呈卷', desc: '浏览 43 国实证星图，上传专题报告正式呈卷，并当场完成 15% 自评。' }
    ],
    ctaLabel,
    ctaId: 'acceptOrderBtn',
    ctaAttr: 'data-a="open"',
    extraHtml: `<span>附件：46 份真实国际年报（涵盖 ${COUNTRIES.length} 国近十年数据）</span>${realReportLink('', '典籍库 ↗')}`
  });
}

/* ========== 01b. 序·资质门槛（5 题唤醒老猴子法器 · 双路径放行 · 随时补考 · 零剧透） ========== */
async function submitGateQuiz() {
  const qs = getCh1GateQuestions();
  if (!qs.length) return;
  const g = ensureGateState();
  const unanswered = qs.findIndex((_, i) => !g.answers[i]);
  if (unanswered >= 0) {
    gateIdx = unanswered;
    SFX.play('stoneDull');
    toast(`尚有第 ${unanswered + 1} 题未选，请先完成全部 ${qs.length} 题再递签核验。`);
    redraw('gateJump-' + unanswered);
    return;
  }
  let wrongIndices = [];
  let passed = false;
  let lastScore = 0;
  const bankVersion = parent.DAOAN_GATE_QUIZ_BANK?.schemaVersion || window.DAOAN_GATE_QUIZ_BANK?.schemaVersion || '2026-12-16-gate-quiz-v1';
  if (isStudentBackend()) {
    try {
      const res = await parent.DaoanApi.submitGate(1, g.answers, bankVersion);
      wrongIndices = Array.isArray(res.wrongIndices) ? res.wrongIndices : [];
      lastScore = typeof res.correctCount === 'number' ? res.correctCount : (qs.length - wrongIndices.length);
      passed = !!(res.gatePassed || res.passed);
      g.serverVerified = true;
      g.gateAuthoritySource = res.progress?.gateAuthoritySource || 'server_gate_submit_v2';
      g.gateGradedAt = res.progress?.gateGradedAt || new Date().toISOString();
      g.staleLocalGate = false;
    } catch (err) {
      SFX.play('stoneDull');
      toast(err?.message || '资质门槛核验失败，请检查网络后重试。');
      return;
    }
  } else {
    qs.forEach((q, i) => {
      if (g.answers[i] !== q.answer) wrongIndices.push(i);
    });
    lastScore = qs.length - wrongIndices.length;
    passed = lastScore >= 3;
  }
  const wasPassed = gatePassed();
  const wasRetaking = gateRetaking;
  g.attempts = (g.attempts || 0) + 1;
  g.attempted = true;
  g.wrongIndices = wrongIndices;
  gateLastSubmittedAnswers = { ...g.answers };

  g.lastScore = lastScore;
  g.lastSubmittedAnswers = { ...g.answers };
  g.lastSubmittedAt = Date.now();
  g.questionVersion = parent.DAOAN_GATE_QUIZ_BANK?.schemaVersion || window.DAOAN_GATE_QUIZ_BANK?.schemaVersion || '2026-12-16-gate-quiz-v1';
  const finalPassed = wasPassed || passed;
  const attemptNum = g.attempts;
  if (wasRetaking) {
    gateRetaking = false;
    delete g.prevAnswersBackup;
    g.passed = true;
    g.bypassed = false;
    g.wrongIndices = wrongIndices;
    save(`卷一门槛重考刷分（第 ${attemptNum} 次 · 答对 ${lastScore}/5 题 · 计 ${lastScore * 2}/10 分）`);
    SFX.play('cinnabarSeal');
    const retScene = getGateReturnScene();
    redraw(retScene ? 'gateReturnPrev' : 'gateToDraw');
    toast(`✓ 资质卷已提交（第 ${attemptNum} 次）：答对 ${lastScore}/5 题（计 ${lastScore * 2}/10 分），权威门槛分已更新。`);
  } else if (finalPassed) {
    g.passed = true;
    g.passedAt = g.passedAt || Date.now();
    g.bypassed = false;
    g.wrongIndices = wrongIndices;
    monkeyGatePopOpen = false;
    gateReviewOpen = false;
    save(`通过卷一 5 题资质门槛（第 ${attemptNum} 次 · 答对 ${lastScore}/5 题 · 计 ${lastScore * 2}/10 分）`);
    SFX.play('cinnabarSeal');
    setTimeout(() => SFX.play('balanceLevel'), 150);
    if (!s.low) {
      FX.goldBurst(window.innerWidth * 0.5, window.innerHeight * 0.42, 26);
    }
    const retScene = getGateReturnScene();
    redraw(retScene ? 'gateReturnPrev' : 'gateToDraw');
    toast(`✓ 资质卷已提交（第 ${attemptNum} 次）：答对 ${lastScore}/5 题（计 ${lastScore * 2}/10 分），已解锁老猴子 AI。`);
  } else {
    gateIdx = wrongIndices[0] ?? 0;
    save(`卷一资质门槛已记录实分（第 ${attemptNum} 次 · 答对 ${lastScore}/5 题 · 计 ${lastScore * 2}/10 分）`);
    SFX.play('stoneDull');
    redraw('gateJump-' + gateIdx);
    toast(`已提交（第 ${attemptNum} 次）：答对 ${lastScore}/5 题（计 ${lastScore * 2}/10 分），可修改标 ✗ 错题后重新提交。`);
  }
}

function gateView() {
  const returnScene=getGateReturnScene();
  const staleBanner = gateIsStaleLocal()
    ? `<div role="alert" style="margin:0 auto 12px;max-width:980px;padding:11px 16px;border:1px solid rgba(212,168,79,.6);background:rgba(142,108,58,.18);color:#f5e7cb;font-size:13px;line-height:1.65;">检测到本地旧版门槛记录尚未在服务端核验计分，请重新完成本卷 5 题门槛（占 10 分）以确保 AI 评分完整（你已写的译云笔记、打坐原答与草稿均完整保留）。</div>`
    : '';
  const gObj = ensureGateState();
  const hasCh1ArchiveDetails = (gObj.lastScore !== null && gObj.lastScore !== undefined && Number.isFinite(Number(gObj.lastScore)))
    || Object.keys(gObj.answers || {}).length > 0;
  const ch1ArchiveMissing = !!(s.done && (s.gateArchiveMissing || !hasCh1ArchiveDetails));
  const ch1FrozenPassed = typeof s.gateArchivePassed === 'boolean' ? s.gateArchivePassed : (typeof gObj.passed === 'boolean' ? gObj.passed : null);
  return staleBanner + window.DaoanGateScrollView.render({
    questions:getCh1GateQuestions(), passed:ch1ArchiveMissing ? false : gatePassed(),
    readonly:!!s.done, missingArchiveGate:ch1ArchiveMissing, archivedPassed:ch1FrozenPassed,
    retaking:!s.done&&gatePassed()&&gateRetaking, allowRetakeForHigher:!s.done,
    gate:gObj, index:gateIdx,
    returnScene, returnLabel:returnScene?getSceneLabel(returnScene):'', hasTask:!!s.id,
    attempted:ch1ArchiveMissing ? false : gateAttempted(), bypassed:ch1ArchiveMissing ? false : gateBypassed(), unfurl:gateScrollFresh&&!s.low,
    reviewOpen:gateReviewOpen, monkeyImage:art.monkey,
    continueLabel:s.done?'返回已封存呈卷':(s.id?'前往摇签 / 继续本局研读':'启程摇签 · 领取本局国别（43 国）')
  });
}

/* ========== 02. 序·实体红头雕刻竹签弹射仪式 ========== */
function bambooSlipSvg(c) {
  const chars = [...c.name];
  const n = chars.length;
  const fontSize = n <= 2 ? 38 : n === 3 ? 32 : n === 4 ? 26 : 22;
  const stepY = n <= 2 ? 66 : n === 3 ? 45 : n === 4 ? 33 : 27;
  const startY = n <= 2 ? 186 : n === 3 ? 168 : n === 4 ? 160 : 155;
  const uid = 'bs_' + c.id;
  return `<svg class="bambooSlipSvg" viewBox="0 0 92 430" role="img" aria-label="红头雕刻竹签：${c.name}">
    <defs>
      <!-- 朱砂漆红斜切尖头渐变（与画中签筒内红头竹签 100% 统一深朱漆质感） -->
      <linearGradient id="${uid}_redL" x1="0" y1="0" x2="1" y2=".25">
        <stop offset="0%" stop-color="#560b0a"/>
        <stop offset="100%" stop-color="#8b1714"/>
      </linearGradient>
      <linearGradient id="${uid}_redR" x1="0" y1="0" x2="1" y2=".35">
        <stop offset="0%" stop-color="#b4221b"/>
        <stop offset="62%" stop-color="#921612"/>
        <stop offset="100%" stop-color="#690e0c"/>
      </linearGradient>
      <!-- 陈年炙竹木纹主签身渐变（温润古铜金竹色，呼应夕阳暖侧光） -->
      <linearGradient id="${uid}_wood" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#7c4e1c"/>
        <stop offset="10%" stop-color="#be8740"/>
        <stop offset="38%" stop-color="#e2bd79"/>
        <stop offset="70%" stop-color="#d5a358"/>
        <stop offset="90%" stop-color="#eec985"/>
        <stop offset="100%" stop-color="#8d5b24"/>
      </linearGradient>
      <linearGradient id="${uid}_sheen" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fff2cc" stop-opacity=".22"/>
        <stop offset="30%" stop-color="#c98e3d" stop-opacity="0"/>
        <stop offset="80%" stop-color="#4e2c0c" stop-opacity=".2"/>
        <stop offset="100%" stop-color="#2f1806" stop-opacity=".42"/>
      </linearGradient>
      <clipPath id="${uid}_clip">
        <path d="M46 3 L82 28 L78 422 L14 422 L10 28 Z"/>
      </clipPath>
    </defs>

    <!-- 立体厚边暗影（左侧微露竹签厚度与木棱） -->
    <path d="M46 3 L10 28 L14 422 L8.5 419 L4.5 29 L42 4 Z" fill="#3c210a" opacity=".9"/>

    <!-- 主签身轮廓 -->
    <g clip-path="url(#${uid}_clip)">
      <!-- 竹身底色 -->
      <rect x="8" y="2" width="76" height="424" fill="url(#${uid}_wood)"/>
      <!-- 纵向天然竹丝木纹 -->
      <g stroke="#6c4014" stroke-width=".65" opacity=".26">
        <line x1="19" y1="84" x2="21" y2="422"/>
        <line x1="26" y1="84" x2="27" y2="422"/>
        <line x1="34" y1="84" x2="34" y2="422"/>
        <line x1="43" y1="84" x2="43" y2="422"/>
        <line x1="52" y1="84" x2="51" y2="422"/>
        <line x1="61" y1="84" x2="60" y2="422"/>
        <line x1="70" y1="84" x2="68" y2="422"/>
      </g>
      <!-- 天然微淡竹节横纹 -->
      <path d="M14 316 Q46 312 78 316" fill="none" stroke="#75471a" stroke-width="1.35" opacity=".36"/>
      <path d="M14 318.4 Q46 314.4 78 318.4" fill="none" stroke="#ffedc0" stroke-width=".75" opacity=".28"/>
      <!-- 整体光影覆层 -->
      <rect x="8" y="2" width="76" height="424" fill="url(#${uid}_sheen)"/>

      <!-- 顶部朱砂漆红斜切尖头（左暗右亮双斜面 + 漆面高光） -->
      <path d="M46 3 L10 28 L11.2 86 Q28 84 46 86 Z" fill="url(#${uid}_redL)"/>
      <path d="M46 3 L82 28 L80.8 86 Q64 87.2 46 86 Z" fill="url(#${uid}_redR)"/>
      <!-- 漆红尖头中脊高光与漆线收边 -->
      <path d="M46 5 L46 85" stroke="#ea866a" stroke-width=".85" opacity=".28"/>
      <path d="M46 5 L79 28" stroke="#f6ad92" stroke-width="1.15" opacity=".42"/>
      <path d="M11 86 Q46 88.5 81 86" fill="none" stroke="#450a08" stroke-width="1.4" opacity=".72"/>
      <path d="M11.5 87.6 Q46 90 80.5 87.6" fill="none" stroke="#ffd89c" stroke-width=".7" opacity=".32"/>

      <!-- 立体倒角侧边高光与暗影 -->
      <path d="M10 28 L14 422" stroke="#48280c" stroke-width="2.4" opacity=".64"/>
      <path d="M82 28 L78 422" stroke="#ffe3a8" stroke-width="1.8" opacity=".62"/>

      <!-- 精细暗金双线回纹内框 -->
      <g fill="none" stroke="#663f16" opacity=".78">
        <rect x="19" y="96" width="54" height="310" stroke-width="1.1"/>
        <rect x="22.5" y="99.5" width="47" height="303" stroke-width=".6"/>
        <!-- 四角回纹细折 -->
        <path d="M19 107 H26 V102.5 H23.2 V104.8 M73 107 H66 V102.5 H68.8 V104.8" stroke-width=".8"/>
        <path d="M19 395 H26 V399.5 H23.2 V397.2 M73 395 H66 V399.5 H68.8 V397.2" stroke-width=".8"/>
      </g>

      <!-- 顶部微刻签头铭文（留足回纹呼吸间距） -->
      <text x="46" y="124" text-anchor="middle" fill="#643c15" font-family="Songti SC,STSong,Noto Serif SC,serif" font-size="8.6" font-weight="700" letter-spacing="3.2" opacity=".88">天命国签</text>
      <line x1="31" y1="132" x2="61" y2="132" stroke="#7c4e1f" stroke-width=".7" opacity=".55"/>

      <!-- 中央竖排阴刻浮雕国名（浅金受光边 + 深墨炭刻字，自适应 2–5 字国名） -->
      ${chars.map((ch, idx) => {
        const cy = startY + idx * stepY;
        return `<text x="47.1" y="${cy + 1.1}" text-anchor="middle" fill="#ffedc0" opacity=".52" font-family="Songti SC,STSong,Noto Serif SC,serif" font-size="${fontSize}" font-weight="700">${ch}</text>
        <text x="46" y="${cy}" text-anchor="middle" fill="#281406" font-family="Songti SC,STSong,Noto Serif SC,serif" font-size="${fontSize}" font-weight="700">${ch}</text>`;
      }).join('')}

      <!-- 国别编号微刻 -->
      <line x1="33" y1="286" x2="59" y2="286" stroke="#7c4e1f" stroke-width=".65" opacity=".5"/>
      <text x="46" y="303" text-anchor="middle" fill="#643c15" font-family="Georgia,serif" font-size="10" letter-spacing="1.6" opacity=".84">${c.id.toUpperCase()} · ${c.latestYear}</text>
    </g>

    <!-- 外轮廓微金边 -->
    <path d="M46 3 L82 28 L78 422 L14 422 L10 28 Z" fill="none" stroke="#7d5020" stroke-width=".85" opacity=".72"/>
  </svg>`;
}

/* ========== 02A. 2.5D 五层无损拆图物理签筒引擎（空案台视差 + 筒腔内壁 + 7 支独立竹签物理蹿动 + 青铜前身遮挡 + 桌面动态投影） ========== */
const Draw25D = (() => {
  const STICK_SPECS = [
    { x: 20, y: 12, rot: -10.4, shade: 0.82, depthPx: 1.4, freq: 14.2, phase: 0.3, hop: 20, rAmp: 6.2, dur: 4.5, delay: 0.0 },
    { x: 30, y: 4,  rot: -6.4,  shade: 0.94, depthPx: 2.3, freq: 17.4, phase: 1.4, hop: 28, rAmp: 7.4, dur: 3.9, delay: 0.6 },
    { x: 40, y: 7,  rot: -2.6,  shade: 0.89, depthPx: 1.8, freq: 19.8, phase: 2.7, hop: 25, rAmp: 5.8, dur: 4.8, delay: 1.1 },
    { x: 51, y: -4, rot: 1.8,   shade: 1.00, depthPx: 2.8, freq: 15.6, phase: 3.9, hop: 34, rAmp: 6.6, dur: 3.7, delay: 0.3 },
    { x: 61, y: -6, rot: 5.4,   shade: 1.03, depthPx: 3.0, freq: 21.1, phase: 5.1, hop: 32, rAmp: 7.8, dur: 4.3, delay: 0.9 },
    { x: 71, y: 3,  rot: 8.6,   shade: 0.88, depthPx: 1.7, freq: 16.5, phase: 0.9, hop: 26, rAmp: 7.1, dur: 4.6, delay: 1.5 },
    { x: 80, y: 11, rot: 11.4,  shade: 0.95, depthPx: 2.2, freq: 13.7, phase: 2.2, hop: 22, rAmp: 7.6, dur: 4.1, delay: 0.4 }
  ];

  let mounted = false;
  let stageEl = null;
  let rigEl = null;
  let sticksWrap = null;
  let frontStageEl = null;
  let stickEls = [];
  let rafId = null;
  let lastTs = 0;
  let pxTarget = 0, pyTarget = 0, pxCur = 0, pyCur = 0;
  let shaking = false;
  let shakeTime = 0;
  let angle = 0, angVel = 0, lift = 0;
  let stickState = STICK_SPECS.map(() => ({ y: 0, x: 0, rot: 0, scale: 1 }));
  let emerge = null; // { idx, start, dur, cleared, onClear, onDone }
  let chosenIdx = 3;

  function innerRimSvg() {
    return `<svg viewBox="0 0 200 105" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="d25RimBack" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#2b1708"/>
          <stop offset="28%" stop-color="#69421d"/>
          <stop offset="68%" stop-color="#b98744"/>
          <stop offset="92%" stop-color="#f2cd86"/>
          <stop offset="100%" stop-color="#7c5023"/>
        </linearGradient>
        <radialGradient id="d25Throat" cx="62%" cy="32%" r="64%">
          <stop offset="0%" stop-color="#3a200c"/>
          <stop offset="48%" stop-color="#170b04"/>
          <stop offset="100%" stop-color="#070301"/>
        </radialGradient>
      </defs>
      <!-- 筒腔内暗底（防止摇晃时竹签缝隙透出背后天光） -->
      <path d="M7 15 L193 15 L191 98 L9 98 Z" fill="url(#d25Throat)"/>
      <!-- 弧形青铜内壁后沿与受光金边 -->
      <ellipse cx="100" cy="15" rx="94.5" ry="9.5" fill="url(#d25Throat)" stroke="url(#d25RimBack)" stroke-width="2.6"/>
      <path d="M12 15 A88 8 0 0 1 188 15" fill="none" stroke="#ffdf9e" stroke-width="1.15" opacity=".46"/>
    </svg>`;
  }

  function stickSvg(idx) {
    const id = 'ds' + idx;
    return `<svg viewBox="0 0 36 260" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="${id}_b" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#4e2a0d"/>
          <stop offset="16%" stop-color="#946028"/>
          <stop offset="48%" stop-color="#c48d48"/>
          <stop offset="78%" stop-color="#dfae66"/>
          <stop offset="92%" stop-color="#9c6429"/>
          <stop offset="100%" stop-color="#522c0e"/>
        </linearGradient>
        <linearGradient id="${id}_rl" x1="0" y1="0" x2="1" y2=".5">
          <stop offset="0%" stop-color="#3b0705"/>
          <stop offset="55%" stop-color="#68100b"/>
          <stop offset="100%" stop-color="#80150f"/>
        </linearGradient>
        <linearGradient id="${id}_rr" x1="0" y1="0" x2="1" y2=".6">
          <stop offset="0%" stop-color="#841610"/>
          <stop offset="48%" stop-color="#a62218"/>
          <stop offset="100%" stop-color="#610e0a"/>
        </linearGradient>
        <linearGradient id="${id}_rimShade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#000" stop-opacity="0"/>
          <stop offset="48%" stop-color="#000" stop-opacity="0"/>
          <stop offset="72%" stop-color="#1a0b03" stop-opacity=".44"/>
          <stop offset="100%" stop-color="#090301" stop-opacity=".86"/>
        </linearGradient>
      </defs>
      <!-- 陈年竹签主体 -->
      <path d="M18 2 L33.5 19 L31.6 258 L4.4 258 L2.5 19 Z" fill="url(#${id}_b)"/>
      <!-- 竖向细竹丝纹理与竹节微痕 -->
      <g stroke="#784718" stroke-width=".65" opacity=".28">
        <line x1="9" y1="68" x2="9.4" y2="255"/>
        <line x1="15" y1="68" x2="15.1" y2="255"/>
        <line x1="22" y1="68" x2="21.8" y2="255"/>
        <line x1="27" y1="68" x2="26.6" y2="255"/>
      </g>
      <path d="M4.2 142 Q18 145 31.8 142" fill="none" stroke="#6f4116" stroke-width="1.1" opacity=".35"/>
      <path d="M4.2 143.6 Q18 146.6 31.8 143.6" fill="none" stroke="#ffdfa2" stroke-width=".6" opacity=".28"/>
      <!-- 顶部朱砂漆红斜切双斜面尖头 -->
      <path d="M18 2 L2.5 19 L3.4 64 Q11 63 18 64.2 Z" fill="url(#${id}_rl)"/>
      <path d="M18 2 L33.5 19 L32.6 64 Q25 65 18 64.2 Z" fill="url(#${id}_rr)"/>
      <!-- 尖头受光高光与漆线收边 -->
      <path d="M18 3.2 L18 63.5" stroke="#ee8c70" stroke-width=".75" opacity=".26"/>
      <path d="M18 3.2 L32.2 18.8" stroke="#f9beaa" stroke-width="1.25" opacity=".52"/>
      <path d="M3.2 64 Q18 66.2 32.8 64" fill="none" stroke="#3c0806" stroke-width="1.35" opacity=".76"/>
      <path d="M3.4 65.5 Q18 67.6 32.6 65.5" fill="none" stroke="#ffdfa6" stroke-width=".65" opacity=".32"/>
      <!-- 立体倒角侧边明暗 -->
      <path d="M2.5 19 L4.4 258" stroke="#3d2008" stroke-width="1.8" opacity=".68"/>
      <path d="M33.5 19 L31.6 258" stroke="#ffe7b2" stroke-width="1.45" opacity=".64"/>
      <!-- 筒口自然落影（插入青铜筒身部分渐暗） -->
      <path d="M18 2 L33.5 19 L31.6 258 L4.4 258 L2.5 19 Z" fill="url(#${id}_rimShade)"/>
      <path d="M18 2 L33.5 19 L31.6 258 L4.4 258 L2.5 19 Z" fill="none" stroke="#4d2c0e" stroke-width=".75" opacity=".7"/>
    </svg>`;
  }

  function syncSize() {
    if (!stageEl) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const AR = 1344 / 756;
    let sw, sh;
    if (vw / vh > AR) {
      sw = vw;
      sh = vw / AR;
    } else {
      sh = vh;
      sw = vh * AR;
    }
    const left = (vw - sw) * 0.5;
    const top = (vh - sh) * 0.45;
    stageEl.style.width = sw.toFixed(2) + 'px';
    stageEl.style.height = sh.toFixed(2) + 'px';
    stageEl.style.left = left.toFixed(2) + 'px';
    stageEl.style.top = top.toFixed(2) + 'px';
  }

  function applyVars() {
    if (!stageEl || !rigEl) return;
    stageEl.style.setProperty('--px', pxCur.toFixed(4));
    stageEl.style.setProperty('--py', pyCur.toFixed(4));
    rigEl.style.setProperty('--tilt', angle.toFixed(3));
    rigEl.style.setProperty('--tilt-abs', Math.min(1, Math.abs(angle) / 7).toFixed(3));
    rigEl.style.setProperty('--shift-x', (angle * 0.72).toFixed(2));
    rigEl.style.setProperty('--lift', lift.toFixed(2));
    for (let i = 0; i < stickEls.length; i++) {
      const el = stickEls[i];
      const st = stickState[i];
      el.style.setProperty('--sx', st.x.toFixed(2) + 'px');
      el.style.setProperty('--sy', st.y.toFixed(2) + 'px');
      el.style.setProperty('--srot', st.rot.toFixed(2) + 'deg');
      el.style.setProperty('--sscale', st.scale.toFixed(3));
    }
  }

  function step(ts) {
    if (!mounted) return;
    if (packPausedAt !== null) { rafId = requestAnimationFrame(step); return; }
    const dt = Math.min(0.05, Math.max(0.008, lastTs ? (ts - lastTs) / 1000 : 0.016));
    lastTs = ts;

    // 1. 平滑 2.5D 鼠标景深视差
    const low = !!s.low || !!s.id;
    const tx = low ? 0 : pxTarget;
    const ty = low ? 0 : pyTarget;
    const follow = 1 - Math.exp(-dt * 7.5);
    pxCur += (tx - pxCur) * follow;
    pyCur += (ty - pyCur) * follow;

    // 2. 筒身真实物理弹簧阻尼倾摆（绕底部圆心 50% 94%）
    if (shaking && !s.low) {
      shakeTime += dt;
      const drive = Math.sin(shakeTime * 17.5) * 320 + Math.sin(shakeTime * 29.4 + 0.8) * 115;
      const spring = -angle * 58 - angVel * 5.2;
      angVel += (drive + spring) * dt;
      angle += angVel * dt;
      angle = Math.max(-9.5, Math.min(9.5, angle));
      lift = -Math.abs(Math.sin(shakeTime * 17.5)) * 4.2 - Math.abs(Math.sin(shakeTime * 31)) * 1.4;

      // 7 支独立竹签各自按不同频率/相位/振幅上下蹿动、错位摇摆碰撞！
      for (let i = 0; i < STICK_SPECS.length; i++) {
        const sp = STICK_SPECS[i];
        const w1 = Math.sin(shakeTime * sp.freq + sp.phase);
        const w2 = Math.cos(shakeTime * (sp.freq * 1.43) + sp.phase * 1.7);
        const hop = Math.pow(Math.max(0, w1), 1.35) * sp.hop + Math.max(0, w2) * (sp.hop * 0.36);
        stickState[i].y = -hop;
        stickState[i].x = Math.sin(shakeTime * (sp.freq * 0.85) + sp.phase) * 4.5 - angle * 0.45;
        stickState[i].rot = w2 * sp.rAmp - angVel * 0.045;
        stickState[i].scale = 1 + hop * 0.0014;
      }
    } else if (emerge) {
      // 3. 抽中竹签从 Layer 2 与 Layer 4 之间的筒腔内部真实加速向上滑出！
      const p = Math.min(1, (ts - emerge.start) / emerge.dur);
      const easeOut = 1 - Math.pow(1 - p, 2.6);
      // 签筒平滑回正
      const spring = -angle * 90 - angVel * 11;
      angVel += spring * dt;
      angle += angVel * dt;
      lift *= Math.exp(-dt * 14);

      const rigH = rigEl ? rigEl.getBoundingClientRect().height : 436;
      const travelPx = rigH * 0.56; // 完整滑出青铜回纹铜口上沿

      for (let i = 0; i < STICK_SPECS.length; i++) {
        if (i === emerge.idx) {
          stickState[i].y = -easeOut * travelPx;
          stickState[i].x = (50 - STICK_SPECS[i].x) * 0.01 * (rigH * 0.46) * easeOut;
          stickState[i].rot = -STICK_SPECS[i].rot * easeOut;
          stickState[i].scale = 1 + easeOut * 0.22;
        } else {
          // 其余 6 支竹签阻尼回落筒腔内
          const damp = Math.exp(-dt * 11);
          stickState[i].y *= damp;
          stickState[i].x *= damp;
          stickState[i].rot *= damp;
          stickState[i].scale = 1 + (stickState[i].scale - 1) * damp;
        }
      }

      if (p >= 0.58 && !emerge.cleared) {
        emerge.cleared = true;
        const chosenEl = stickEls[emerge.idx];
        if (chosenEl && frontStageEl) frontStageEl.appendChild(chosenEl);
        emerge.onClear?.();
      }
      if (p >= 1) {
        const doneCb = emerge.onDone;
        stickEls[emerge.idx]?.classList.add('chosenHidden');
        emerge = null;
        document.body.classList.remove('emerging');
        doneCb?.();
      }
    } else {
      // 4. 待机平滑回弹归零
      const spring = -angle * 84 - angVel * 9.5;
      angVel += spring * dt;
      angle += angVel * dt;
      if (Math.abs(angle) < 0.01 && Math.abs(angVel) < 0.02) { angle = 0; angVel = 0; }
      lift *= Math.exp(-dt * 12);
      if (Math.abs(lift) < 0.02) lift = 0;
      const damp = Math.exp(-dt * 10);
      for (let i = 0; i < STICK_SPECS.length; i++) {
        stickState[i].y *= damp;
        stickState[i].x *= damp;
        stickState[i].rot *= damp;
        stickState[i].scale = 1 + (stickState[i].scale - 1) * damp;
      }
    }

    applyVars();
    rafId = requestAnimationFrame(step);
  }

  function mount() {
    const host = $('#draw25dMount');
    if (!host) return;
    if (!mounted) {
      host.innerHTML = `<div class="draw25dStage" id="draw25dStage">
        <div class="drawL1Bg" id="drawL1Bg" style="background-image:url(${art.draw})"></div>
        <div class="drawL1Vignette"></div>
        <div class="drawRig" id="drawRig">
          <div class="drawL5Shadow">
            <div class="drawCastShadow"></div>
            <div class="drawContactShadow"></div>
            <div class="drawDeskGoldGlow"></div>
            <div class="drawDeskRefl"><img class="drawDeskReflImg" src="${art.drawCyl}" alt="" draggable="false"></div>
          </div>
          <div class="drawTiltBody" id="drawTiltBody">
            <div class="drawL2Inner">${innerRimSvg()}</div>
            <div class="drawL3Sticks" id="drawL3Sticks">
              ${STICK_SPECS.map((sp, i) => `<div class="drawStick idleShimmer" data-stick="${i}" style="--base-x:${sp.x}%;--base-y:${sp.y}%;--base-rot:${sp.rot}deg;--shade:${sp.shade};--depth-px:${sp.depthPx}px;--breath-dur:${sp.dur}s;--breath-delay:${sp.delay}s">${stickSvg(i)}</div>`).join('')}
            </div>
            <div class="drawL4Front">
              <img class="drawCylImg" src="${art.drawCyl}" alt="" draggable="false">
              <div class="drawL4Sheen" style="-webkit-mask-image:url(${art.drawCyl});mask-image:url(${art.drawCyl})"></div>
            </div>
            <div class="drawL3FrontStage" id="drawL3FrontStage"></div>
          </div>
        </div>
      </div>`;
      stageEl = $('#draw25dStage');
      rigEl = $('#drawRig');
      sticksWrap = $('#drawL3Sticks');
      frontStageEl = $('#drawL3FrontStage');
      stickEls = [...host.querySelectorAll('.drawStick')];
      mounted = true;
      lastTs = 0;
      syncSize();
      rafId = requestAnimationFrame(step);
    } else {
      syncSize();
    }
    // 若尚未领签，确保全部 7 支竹签可见且归位
    if (!s.id && !emerge) {
      resetSticks();
    }
  }

  function resetSticks() {
    shaking = false;
    emerge = null;
    angle = 0; angVel = 0; lift = 0;
    document.body.classList.remove('shaking', 'emerging');
    stickEls.forEach((el, i) => {
      if (sticksWrap && el.parentElement !== sticksWrap) sticksWrap.appendChild(el);
      el.classList.remove('chosenEmerging', 'chosenHidden');
      stickState[i] = { y: 0, x: 0, rot: 0, scale: 1 };
    });
    applyVars();
  }

  function unmount() {
    if (!mounted) return;
    cancelAnimationFrame(rafId);
    rafId = null;
    mounted = false;
    shaking = false;
    emerge = null;
    document.body.classList.remove('shaking', 'emerging');
    const host = $('#draw25dMount');
    if (host) host.innerHTML = '';
    stageEl = rigEl = sticksWrap = frontStageEl = null;
    stickEls = [];
  }

  function setParallax(clientX, clientY) {
    if (!mounted || s.low || s.id) return;
    pxTarget = Math.max(-1, Math.min(1, (clientX / Math.max(1, window.innerWidth) - 0.5) * 2));
    pyTarget = Math.max(-1, Math.min(1, (clientY / Math.max(1, window.innerHeight) - 0.5) * 2));
  }

  function setShaking(active) {
    shaking = !!active;
    if (active) {
      emerge = null;
      stickEls.forEach(el => {
        if (sticksWrap && el.parentElement !== sticksWrap) sticksWrap.appendChild(el);
      });
    }
  }

  function impulse(dx) {
    if (!mounted || s.low) return;
    angVel += Math.max(-42, Math.min(42, dx * 1.45));
    // 拖拽瞬间给每支竹签附加一次额外错位跳动冲量
    for (let i = 0; i < STICK_SPECS.length; i++) {
      stickState[i].y = Math.min(stickState[i].y, -(14 + ((i * 7) % 18)));
    }
  }

  function startEmerge(onClear, onDone) {
    if (!mounted || s.low) {
      onClear?.();
      onDone?.();
      return;
    }
    shaking = false;
    document.body.classList.remove('shaking');
    document.body.classList.add('emerging');
    chosenIdx = 3;
    stickEls.forEach(el => {
      if (sticksWrap && el.parentElement !== sticksWrap) sticksWrap.appendChild(el);
      el.classList.remove('chosenEmerging', 'chosenHidden');
    });
    stickEls[chosenIdx]?.classList.add('chosenEmerging');
    emerge = {
      idx: chosenIdx,
      start: performance.now(),
      dur: 300,
      cleared: false,
      onClear,
      onDone
    };
  }

  function getMouthScreenPos() {
    if (rigEl) {
      const r = rigEl.getBoundingClientRect();
      return {
        x: r.left + r.width * 0.5 + angle * 2.2,
        y: r.top + r.height * 0.02
      };
    }
    return null;
  }

  window.addEventListener('resize', syncSize, { passive: true });

  return { mount, unmount, syncSize, resetSticks, setParallax, setShaking, impulse, startEmerge, getMouthScreenPos };
})();

function pickerCountries(tabKey) {
  if (tabKey === 'single') return COUNTRIES.filter(c => SINGLE_REPORT_IDS.includes(c.id));
  return COUNTRIES.filter(c => c.region === tabKey);
}

function drawView() {
  const c = own();
  if (!c) {
    const tabs = [
      { key: 'single', label: '单国原件 5 国' },
      { key: 'europe', label: `欧洲 ${GLOBAL_43_STATS.regionCounts.europe} 国` },
      { key: 'americas', label: `美洲 ${GLOBAL_43_STATS.regionCounts.americas} 国` },
      { key: 'apac', label: `亚太 ${GLOBAL_43_STATS.regionCounts.apac} 国` },
      { key: 'africa', label: `非洲 ${GLOBAL_43_STATS.regionCounts.africa} 国` }
    ];
    const list = pickerCountries(pickerRegion);
    return `<section class="drawReadyStage" aria-label="摇筒领命，从 43 国真实原典抽取或自选国签">
      <header class="drawHeader">
        <h2 class="drawHeaderTitle">摇筒领命</h2>
        <p class="drawHeaderSub">按住或轻击签筒随机抽取 1 国，或按五洲自选开局（共 ${COUNTRIES.length} 国）</p>
      </header>
      <div id="tubeZone" class="tubeZone" role="button" tabindex="0" data-a="draw" aria-label="长按或轻击青铜签筒，从 43 国中随机摇出本局国签">
        <div class="tubeRimGlow" aria-hidden="true"></div>
        <div class="tubeChargeRing" aria-hidden="true">
          <svg viewBox="0 0 86 86"><circle class="track" cx="43" cy="43" r="40"/><circle class="prog" cx="43" cy="43" r="40"/></svg>
        </div>
      </div>
      <div class="tubeActionDock ${pickerOpen ? 'isHiddenByPicker' : ''}">
        <div class="drawDockBtns">
          ${act('drawBtn', '<span>按住或轻击 · 随机摇一签（43 国）</span><span class="inkArrow" aria-hidden="true">→</span>', 'btnInkD drawCylinderBtn', false, 'id="drawBtn"')}
          ${act('togglePicker', pickerOpen ? '收起五洲自选 ✕' : '或按五洲自选开局（43 国）', 'drawPickerToggle ' + (pickerOpen ? 'active' : ''), false, `aria-expanded="${pickerOpen}"`)}
        </div>
      </div>
      ${pickerOpen ? `
        <aside class="countryPickerPanel" role="region" aria-label="43 国五洲自选面板">
          <div class="pickerHead">
            <div class="pickerTabs" role="tablist" aria-label="按五洲或单国原件筛选">
              ${tabs.map(tb => `<button type="button" class="pickerTab ${pickerRegion === tb.key ? 'active' : ''}" data-a="pickerTab-${tb.key}" role="tab" aria-selected="${pickerRegion === tb.key}">${tb.label}</button>`).join('')}
            </div>
            <button type="button" class="pickerCloseBtn" data-a="togglePicker" aria-label="关闭自选面板">×</button>
          </div>
          <div class="pickerGrid" role="list">
            ${list.map(item => `<button type="button" class="pickerChip ${item.hasSingleReports ? 'hasSingle' : ''}" data-a="pickCountry-${item.id}" role="listitem" title="${clean(item.en)} · 最新完整年 ${item.latestYear}">
              <b>${clean(item.name)}</b>
              <small>${item.latestYear} · ${item.hasSingleReports ? '单国+ITF' : 'ITF实证'}</small>
            </button>`).join('')}
          </div>
        </aside>
      ` : ''}
    </section>`;
  }

  const canRepick = !s.done && !quiet() && !proofComplete(c.id);
  return `<div class="slipStageBackdrop ${slipFresh ? 'fresh' : ''}" aria-hidden="true"></div>
  <section class="slipSpotlightStage" aria-live="polite" aria-label="天命国签已定：${c.name}">
    <div class="slipTopWhisper ${slipFresh ? 'fresh' : ''}">天 命 国 签　·　此 签 归 你</div>
    <div class="slipCenterHero">
      <div class="slipHalo ${slipFresh ? 'fresh' : ''}" aria-hidden="true"></div>
      <button type="button" class="bambooSlipBtn ${slipFresh ? 'fresh' : ''}" data-a="read" aria-label="携${c.name}签，点击竹签直接启程译云">
        <span class="bambooSlipWrap ${slipFresh ? 'fresh' : ''}">
          ${bambooSlipSvg(c)}
          <span class="slipSeal" aria-label="朱砂篆印：领命">领<br>命</span>
        </span>
      </button>
      <div class="slipDeskShadow" aria-hidden="true"></div>
    </div>
    <div class="slipGuideDock ${slipFresh ? 'fresh' : ''}">
      <div class="slipMetaLine">
        <strong class="slipCountryName">${clean(c.name)}</strong>
        <span class="slipCountryEn">${clean(c.en)}</span>
        <span class="slipDot" aria-hidden="true">·</span>
        <span>${c.regionLabel}</span>
        <span class="slipDot" aria-hidden="true">·</span>
        <span>最新完整年 ${c.latestYear}（${c.series.length} 年完整数据）</span>
      </div>
      <div class="slipCtaWrap">
        ${act('read', `<span>携此签 · 启程译云</span><span class="inkArrow" aria-hidden="true">→</span>`, 'btnInkD slipEnterBtn', false, 'id="enterProofBtn"')}
      </div>
      <div class="slipMicroHint">
        <span>点击竹签或按 Enter 键直入「一 · 译云」</span>
        ${canRepick ? `<span class="slipDot" aria-hidden="true">·</span>${act('rePickLot', '重摇 / 换选他国（43 国）', 'slipRepickBtn')}` : ''}
      </div>
    </div>
  </section>`;
}

/* ========== 03. 一·译云（左宽幅整份原版 PDF 阅览案台 + 右清爽近十年译证归纳卡） ========== */
function resetProof(id) {
  countryId = id || s.id;
  const c = C(countryId);
  const docs = getCountryDocuments(c);
  const defDoc = getActiveDocument(c, '');
  activeProofDocId = defDoc?.sourceId || docs[0]?.sourceId || '';
  s.exam = countryId;
}

const PROOF_NOTE_FIELDS = ['trendStart', 'trendEnd', 'trendDir', 'trendSource', 'scopeNote', 'featuresNote'];

function proofDraft(pw) {
  return Object.fromEntries(PROOF_NOTE_FIELDS.map(key => [key, pw[key] || '']));
}

function syncProofReadyState(message) {
  if (s.scene !== 'proof') return;
  const id = countryId || s.id;
  const pw = getProofWork(id);
  const stamped = proofComplete(id);
  const dirty = stamped && !s.done && PROOF_NOTE_FIELDS.some(key => (pw[key] || '') !== (pw.stampedNotes?.[key] || ''));
  const next = id === s.id ? '前往下一关 · 归一 →' : '返回五洲星图 →';
  const destination = id === s.id ? '归一' : '五洲星图';
  $('#proofPrimary').textContent = s.done || stamped && !dirty
    ? next
    : `${stamped ? '更新' : '保存'}译证并前往${destination} →`;
  $('#proofSaveOnly').hidden = !dirty;
  const status = $('#proofSaveStatus');
  const text = message ?? (dirty ? '译证有未落章的修改' : stamped ? '✓ 译证已落章' : '');
  if (status.textContent !== text) status.textContent = text;
  $('#proofFilledCount').textContent = `${proofNoteFilledCount(id)} / 3 项`;
  $('#proofNoteCard1').classList.toggle('isFilled', !!((pw.trendStart?.trim() || pw.trendEnd?.trim()) && pw.trendDir));
  $('#proofNoteCard2').classList.toggle('isFilled', !!pw.scopeNote?.trim());
  $('#proofNoteCard3').classList.toggle('isFilled', !!pw.featuresNote?.trim());
}

function syncProofDocumentControls(docs, index) {
  $('#proofPreviousDoc').disabled = index <= 0;
  $('#proofNextDoc').disabled = index < 0 || index === docs.length - 1;
}

function selectProofDocument(sourceId) {
  if (s.scene !== 'proof' || activeProofDocId === sourceId) return;
  const c = C(countryId || s.id);
  const docs = getCountryDocuments(c);
  const index = docs.findIndex(doc => doc.sourceId === sourceId);
  if (index < 0) return;
  const doc = docs[index];
  activeProofDocId = sourceId;
  const url = getDocumentViewerHref(doc);
  const frame = $('#fullPdfFrame');
  frame.dataset.docId = sourceId;
  frame.title = `${doc.filename}（完整原版 PDF）`;
  frame.src = url;
  $('#proofDocument').value = sourceId;
  $('#proofOpenDocument').href = url;
  syncProofDocumentControls(docs, index);
  logOpenedPdf(sourceId);
  syncMonkeyContextToHost();
  SFX.play('tap', { freq: 418 });
}

function proofView() {
  const id = countryId || s.id;
  const c = C(id);
  const docs = getCountryDocuments(c);
  const activeDoc = getActiveDocument(c, activeProofDocId);
  activeProofDocId = activeDoc?.sourceId || '';
  const activeIndex = docs.indexOf(activeDoc);
  const pw = getProofWork(id);
  // Older drafts recorded only the stamp. Preserve their passage and use their loaded notes as the baseline.
  if (proofComplete(id) && !pw.stampedNotes) pw.stampedNotes = proofDraft(pw);
  const filled = proofNoteFilledCount(id);
  const locked = !!s.done;
  const viewerHref = getDocumentViewerHref(activeDoc);
  const options = docs.map((doc, index) => {
    const shortTitle = doc.isSingleCountry
      ? `${getDocumentChipLabel(doc)} · 官方原件`
      : `${getDocumentChipLabel(doc)} ${doc.sourceId.startsWith('who-') ? '全球道路安全报告' : '道路安全年报'}`;
    return `<option value="${clean(doc.sourceId)}" ${index === activeIndex ? 'selected' : ''}>${index + 1}/${docs.length} · ${clean(shortTitle)}</option>`;
  }).join('');

  return `<div class="proofDesk proofDeskFullPdf">
    <!-- 左侧主区（桌面占 66% 宽、约 94% 高度还给原版 PDF）：满宽无侧栏 PDF 阅览案台 -->
    <section class="pdfWorkbench" aria-label="${clean(c.name)}完整原版 PDF 阅览案台">
      <header class="pdfWorkbenchHead proofSurfaceHead">
        <div class="pdfCountryName">${clean(c.name)} <small lang="en">${clean(c.en)}</small></div>
        ${activeDoc ? `<div class="proofDocumentControls">
          <select data-ui-size="compact" id="proofDocument" aria-label="选择${clean(c.name)}原版 PDF">${options}</select>
          <button type="button" id="proofPreviousDoc" data-a="previousProofDocument" aria-label="上一份原件" ${activeIndex <= 0 ? 'disabled' : ''}>‹</button>
          <button type="button" id="proofNextDoc" data-a="nextProofDocument" aria-label="下一份原件" ${activeIndex === docs.length - 1 ? 'disabled' : ''}>›</button>
          <a id="proofOpenDocument" href="${clean(viewerHref)}" target="_blank" rel="noopener">新窗口 ↗</a>
        </div>` : ''}
      </header>

      <div class="pdfReaderStage" id="pdfReaderStage">
        ${activeDoc
          ? `<iframe id="fullPdfFrame" class="fullPdfFrame" data-doc-id="${clean(activeDoc.sourceId)}" title="${clean(activeDoc.filename)}（完整原版 PDF）" src="${clean(viewerHref)}"></iframe>`
          : `<div class="pdfEmptyState">当前国家暂未挂载原件 PDF，请前往顶部行囊「材料 · 典籍库」查阅全部 46 份原件。</div>`}
      </div>
    </section>

    <!-- 右侧归纳区与单一保存入口 -->
    <section class="proofSide proofSideFullPdf" aria-label="右案近十年译证归纳台">
      <header class="proofHeadCompact proofSurfaceHead">
        <h2>近十年译证归纳</h2>
        <span class="proofCountChip" id="proofFilledCount">${filled} / 3 项</span>
      </header>

      <div class="proofNotebook" id="proofNotebook">
        <!-- 整理项 1：近十年现状与趋势摘录 -->
        <div id="proofNoteCard1" class="noteCard ${((pw.trendStart?.trim() || pw.trendEnd?.trim()) && pw.trendDir) ? 'isFilled' : ''}">
          <div class="noteCardHead">
            <b>壹 · 近十年现状与趋势</b>
          </div>
          <div class="notePairInputs">
            <label>
              <span>起点年 / 亡数</span>
              <input type="text" class="inkInput" data-pnote="trendStart" value="${clean(pw.trendStart || '')}" placeholder="填写起点年和死亡人数" ${locked ? 'readonly' : ''}>
            </label>
            <label>
              <span>近年 / 亡数</span>
              <input type="text" class="inkInput" data-pnote="trendEnd" value="${clean(pw.trendEnd || '')}" placeholder="填写近年年份和死亡人数" ${locked ? 'readonly' : ''}>
            </label>
          </div>
          <div class="trendDirRow" role="group" aria-label="近十年总体走势判断">
            ${TREND_DIRECTION_CHOICES.map(ch => `<button type="button" class="trendDirBtn daoan-choice-btn ${pw.trendDir === ch.key ? 'active' : ''}" data-a="trendDir-${ch.key}" ${locked ? 'disabled' : ''} aria-pressed="${pw.trendDir === ch.key}" title="${clean(ch.sub)}">${clean(ch.label)}</button>`).join('')}
          </div>
          <div class="noteSourceRow">
            <input type="text" class="inkInput" data-pnote="trendSource" value="${clean(pw.trendSource || '')}" placeholder="数据来源文件（可选）" ${locked ? 'readonly' : ''}>
            ${!locked && activeDoc ? `<button type="button" class="fillDocBtn" data-a="fillCurDoc" title="填入左侧当前阅览的原件文件名">填入当前原件</button>` : ''}
          </div>
        </div>

        <!-- 整理项 2：统计口径与定义笔记 -->
        <div id="proofNoteCard2" class="noteCard ${pw.scopeNote?.trim() ? 'isFilled' : ''}">
          <div class="noteCardHead">
            <b id="proofNoteTitle2">贰 · 统计口径与定义</b>
          </div>
          <textarea class="inkTextarea" rows="3" data-pnote="scopeNote" aria-labelledby="proofNoteTitle2" placeholder="记录原件采用的死亡定义（如 30 日口径）、地域范围或暂定值标注…" ${locked ? 'readonly' : ''}>${clean(pw.scopeNote || '')}</textarea>
        </div>

        <!-- 整理项 3：本国突出事故特点归纳 -->
        <div id="proofNoteCard3" class="noteCard ${pw.featuresNote?.trim() ? 'isFilled' : ''}">
          <div class="noteCardHead">
            <b id="proofNoteTitle3">叁 · 主要事故特点归纳</b>
          </div>
          <textarea class="inkTextarea" rows="3" data-pnote="featuresNote" aria-labelledby="proofNoteTitle3" placeholder="提炼 1～2 条突出事故特点（如高危人群、高发路段或主要致因）…" ${locked ? 'readonly' : ''}>${clean(pw.featuresNote || '')}</textarea>
        </div>
      </div>

      <footer class="proofActionDock">
        <p class="proofSaveStatus" id="proofSaveStatus" role="status"></p>
        <div class="proofActionRow">
          <button type="button" id="proofSaveOnly" data-a="saveProofOnly" hidden>仅保存修改</button>
          <button type="button" id="proofPrimary" data-a="finishProof"></button>
        </div>
        ${id === s.id ? '' : act('backAtlas', '暂收卷宗，返回星图', 'link proofBackAtlas')}
      </footer>
    </section>
  </div>`;
}

function syncProofWorkFromDom() {
  if (s.done || s.scene !== 'proof') return;
  const id = countryId || s.id;
  if (!id) return;
  const pw = getProofWork(id);
  let changed = false;
  $$('[data-pnote]').forEach(el => {
    const k = el.dataset.pnote;
    if (k && el.value !== (pw[k] ?? '')) {
      pw[k] = el.value;
      changed = true;
    }
  });
  if (changed) save();
}

function stampProofNotes(id) {
  const pw = getProofWork(id);
  const missing = [
    [!(pw.trendStart?.trim() || pw.trendEnd?.trim()), '请补充「近十年现状与趋势」的起点年或近年数据。', '[data-pnote="trendStart"]'],
    [!pw.trendDir, '请选择「近十年现状与趋势」的总体走势。', '.trendDirBtn'],
    [!pw.scopeNote?.trim(), '请填写「统计口径与定义」。', '[data-pnote="scopeNote"]'],
    [!pw.featuresNote?.trim(), '请填写「主要事故特点归纳」。', '[data-pnote="featuresNote"]']
  ].find(([incomplete]) => incomplete);
  if (missing) {
    syncProofReadyState(missing[1]);
    $(missing[2])?.focus();
    return false;
  }

  const previousStamp = pw.stampedAt;
  const previousNotes = pw.stampedNotes;
  pw.stampedAt = Date.now();
  pw.stampedNotes = proofDraft(pw);
  if (!save(`${C(id).name} · 近十年译证归纳落章留痕（趋势：${trendDirLabel(pw.trendDir)}）`)) {
    pw.stampedAt = previousStamp;
    pw.stampedNotes = previousNotes;
    s.log.pop();
    syncProofReadyState('译证暂未保存，请重试。');
    return false;
  }
  SFX.play('cinnabarSeal');
  syncProofReadyState();
  return true;
}

/* ========== 04. 二·归一（真实近十年年度走势微图 + 物理阻尼青铜天平 + 真实口径/尺度校准） ========== */
function trendChartSvg(c, opts = {}) {
  const series = c?.series || [];
  if (!series.length) return '';
  const compact = !!opts.compact;
  const interactive = !!opts.interactive;
  const W = compact ? 344 : 460;
  const H = compact ? 104 : 104;
  const padL = 52, padR = c.h1_2023 ? 58 : 22, padT = 22, padB = 20;
  const padInner = 26;
  const plotW = Math.max(40, W - padL - padR - padInner * 2);
  const plotH = H - padT - padB;
  const vals = series.map(p => p.value);
  if (c.h1_2023) vals.push(c.h1_2023.value);
  const maxV = Math.max(...vals, 1);
  const minV = Math.min(...vals, maxV);
  const yMin = Math.max(0, minV - (maxV - minV) * 0.25);
  const yMax = maxV + Math.max(1, (maxV - yMin) * 0.16);
  const spanY = Math.max(1, yMax - yMin);

  const count = series.length;
  const pxAt = i => count === 1 ? padL + padInner + plotW * 0.5 : padL + padInner + (i / (count - 1)) * plotW;
  const pyAt = v => padT + plotH - ((v - yMin) / spanY) * plotH;

  // 仅连接连续的完整自然年；若年份跳跃 > 1（如原表缺年），改用虚线提示缺年
  const segs = [];
  for (let i = 1; i < count; i++) {
    const gap = series[i].year - series[i - 1].year > 1;
    segs.push(`<line x1="${pxAt(i - 1).toFixed(1)}" y1="${pyAt(series[i - 1].value).toFixed(1)}" x2="${pxAt(i).toFixed(1)}" y2="${pyAt(series[i].value).toFixed(1)}" class="${gap ? 'trendGapLine' : 'trendLine'}"/>`);
  }

  const areaPts = count > 1
    ? `M${pxAt(0).toFixed(1)},${(padT + plotH).toFixed(1)} ` +
      series.map((p, i) => `L${pxAt(i).toFixed(1)},${pyAt(p.value).toFixed(1)}`).join(' ') +
      ` L${pxAt(count - 1).toFixed(1)},${(padT + plotH).toFixed(1)} Z`
    : '';

  const activeIdx = interactive
    ? (scaleTrendIdx >= 0 && scaleTrendIdx < count ? scaleTrendIdx : count - 1)
    : count - 1;

  const h1X = W - 26;
  const h1Y = c.h1_2023 ? pyAt(c.h1_2023.value) : 0;

  const activePt = (interactive && scaleTrendIdx === 999 && c.h1_2023)
    ? { ...c.h1_2023, isH1: true }
    : series[activeIdx];

  return `<div class="trendCard ${compact ? 'isCompact' : ''}">
    <div class="trendHead">
      <span class="trendTitle">${c.series[0].year}–${c.latestYear} 完整年死亡趋势（人）</span>
      ${c.change10y ? `<span class="trendDelta ${c.change10y.pct <= 0 ? 'down' : 'up'}">${c.change10y.fromYear}→${c.change10y.toYear} ${c.change10y.pct > 0 ? '+' : ''}${c.change10y.pct}%</span>` : ''}
    </div>
    <svg class="trendSvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${c.name} ${series[0].year} 至 ${c.latestYear} 年真实年度死亡人数趋势图">
      <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" class="trendGrid"/>
      <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" class="trendGrid"/>
      <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" class="trendAxis">${fmtCount(Math.round(maxV))}</text>
      <text x="${padL - 6}" y="${padT + plotH + 3}" text-anchor="end" class="trendAxis">${fmtCount(Math.round(yMin))}</text>
      ${areaPts ? `<path d="${areaPts}" class="trendArea"/>` : ''}
      ${segs.join('')}
      ${series.map((p, i) => {
        const cx = pxAt(i), cy = pyAt(p.value);
        const isAct = interactive && scaleTrendIdx !== 999 && i === activeIdx;
        const showLbl = i === 0 || i === count - 1 || (!compact && count <= 10 && i % 2 === 0);
        const showVal = i === 0 || i === count - 1 || isAct;
        return `<g class="trendNode ${isAct ? 'active' : ''}" ${interactive ? `data-a="trendPt-${i}" role="button" tabindex="0" aria-label="${p.year}年 ${num(p.value)}人 来源${p.evidence.filename}第${p.evidence.page}页"` : ''}>
          ${interactive ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="10" class="trendHit"/>` : ''}
          <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${isAct ? 4.2 : 2.8}" class="trendDot ${p.isProvisional ? 'isProv' : ''}"/>
          ${showVal ? `<text x="${cx.toFixed(1)}" y="${Math.max(13, cy - 8).toFixed(1)}" text-anchor="middle" class="trendVal">${num(p.value)}</text>` : ''}
          ${showLbl ? `<text x="${cx.toFixed(1)}" y="${H - 5}" text-anchor="middle" class="trendYr">${String(p.year).slice(-2)}</text>` : ''}
        </g>`;
      }).join('')}
      ${c.h1_2023 ? `
        <line x1="${W - padR + 8}" y1="${padT - 2}" x2="${W - padR + 8}" y2="${padT + plotH + 2}" class="trendH1Sep"/>
        <g class="trendNode trendH1Node ${interactive && scaleTrendIdx === 999 ? 'active' : ''}" ${interactive ? 'data-a="trendPt-999" role="button" tabindex="0" aria-label="2023上半年暂定值（非全年）"' : ''}>
          ${interactive ? `<circle cx="${h1X.toFixed(1)}" cy="${h1Y.toFixed(1)}" r="11" class="trendHit"/>` : ''}
          <path d="M${h1X.toFixed(1)} ${(h1Y - 4.5).toFixed(1)} L${(h1X + 4.5).toFixed(1)} ${h1Y.toFixed(1)} L${h1X.toFixed(1)} ${(h1Y + 4.5).toFixed(1)} L${(h1X - 4.5).toFixed(1)} ${h1Y.toFixed(1)} Z" class="trendH1Diamond"/>
          <text x="${h1X.toFixed(1)}" y="${Math.max(11, h1Y - 7).toFixed(1)}" text-anchor="middle" class="trendH1Val">${num(c.h1_2023.value)}</text>
          <text x="${h1X.toFixed(1)}" y="${H - 5}" text-anchor="middle" class="trendH1Yr">23H1</text>
        </g>
      ` : ''}
    </svg>
    ${interactive && activePt ? `
      <div class="trendCiteBar">
        <span class="trendCiteMain"><b>${activePt.isH1 ? '2023 上半年暂定（非全年）' : activePt.year + ' 年完整年'}</b>：<strong>${num(activePt.value)} 人</strong></span>
        ${pdfDirectLink(activePt.evidence, `${activePt.evidence.sourceType} · p.${activePt.evidence.page} ↗`)}
      </div>
    ` : (c.h1_2023 ? `<div class="trendH1Foot">◇ 23H1 为 2023 上半年暂定（${num(c.h1_2023.value)} 人 · 非全年，虚线隔开不混连）</div>` : '')}
  </div>`;
}

function evalAbacusExpr(expr) {
  const cleaned = String(expr || '').replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '').replace(/\s+/g, '');
  if (!cleaned || !/^[0-9+\-*/.()]+$/.test(cleaned)) return null;
  try {
    const val = Function('"use strict"; return (' + cleaned + ');')();
    if (typeof val === 'number' && Number.isFinite(val)) {
      return Number(val.toFixed(4));
    }
  } catch (_) {}
  return null;
}

const normalizedScaleInput = value => String(value ?? '').trim().replace(/,/g, '');

function scaleHasEdits() {
  const w = chosenWeigh();
  return !!w && !s.done && normalizedScaleInput(s.scaleWork.calcInput) !== normalizedScaleInput(w.calcInput);
}

function syncScaleCalcState(message) {
  if (s.scene !== 'scale') return;
  const weighed = !!chosenWeigh();
  const dirty = scaleHasEdits();
  $('#scalePrimary').textContent = !weighed
    ? '确认换算并称衡 →'
    : dirty ? '更新换算并前往下一关 →' : '前往下一关 · 打坐静思 →';
  $('#scaleUpdateOnly').hidden = !dirty;
  $('#scaleWeighState').textContent = weighed ? '✓ 已称衡' : '待称衡';
  const status = $('#scaleSaveStatus');
  const text = message ?? (dirty ? '换算结果有未称衡的修改' : weighed
    ? (s.done ? '✓ 已称衡留痕' : '✓ 已称衡留痕 · 可随时修改重称') : '');
  if (status.textContent !== text) status.textContent = text;
}

function performHandWeigh() {
  if (s.done) return false;
  const c = own();
  const sw = s.scaleWork;
  const rawStr = String(sw.calcInput ?? '').trim();
  const valNum = Number(normalizedScaleInput(rawStr));
  if (!rawStr || !Number.isFinite(valNum)) {
    syncScaleCalcState('请填写你亲手算出的数值。');
    $('#scaleCalcInput').focus();
    return false;
  }

  const conv = c.conversion;
  const unitTxt = conv?.targetUnit || '人 / 10 万人';
  const metricKey = conv?.mode === 'veh_div' ? 'veh10k' : 'pop100k';
  const indTitle = conv?.mode === 'rate_to_million' ? '每百万人口死亡数' : indicatorLabel(metricKey);
  const summary = `统一尺子（${indTitle}）· 亲手换算 ${rawStr} ${unitTxt}`;
  const previous = { metric: s.metric, den: s.den, selectedMetric: sw.selectedMetric, weighedAt: sw.weighedAt };
  const at = Date.now();
  sw.selectedMetric = metricKey;
  sw.weighedAt = at;
  s.metric = metricKey;
  s.den = sw.factorInput || 'hand_calc';
  s.weighings.push({
    mode: 'hand_conversion_v3',
    metric: metricKey,
    selectedMetricTitle: indTitle,
    numInput: sw.numInput || '',
    denInput: sw.denInput || '',
    factorInput: sw.factorInput || '',
    calcInput: rawStr,
    calcValue: valNum,
    unit: unitTxt,
    summary,
    at
  });
  if (!save('归一称衡 ' + summary)) {
    s.weighings.pop();
    s.log.pop();
    ({ metric: s.metric, den: s.den, selectedMetric: sw.selectedMetric, weighedAt: sw.weighedAt } = previous);
    syncScaleCalcState('称衡记录暂未保存，请重试。');
    return false;
  }

  clearTimeout(scaleDropTimer);
  lastScaleDrop = 'den';
  abacusOpen = false;
  scaleDropTimer = setTimeout(() => { lastScaleDrop = ''; }, 560);
  SFX.play('bronzeDrop');
  setTimeout(() => SFX.play('balanceLevel'), 120);
  redraw('scalePrimary');
  FX.bounceRightPan(8.8);
  FX.setScaleTarget(calcScaleTiltFromValue(valNum, conv?.mode), 6.8);
  return true;
}

const SCALE_FORMULAS = {
  pop_div: ['每 10 万人死亡率', '全年死亡人数', '人口基数', '年亡数 ÷ 人口 × 100,000'],
  veh_div: ['每万辆车死亡率', '全年死亡人数', '注册机动车总数', '年亡数 ÷ 注册机动车总数 × 10,000'],
  per_million: ['每 10 万人死亡率', '每百万人口死亡数', '换算倍数', '每百万人口死亡数 ÷ 10'],
  rate_to_million: ['每百万人口死亡数', '每 10 万人死亡率', '换算倍数', '每 10 万人死亡率 × 10']
};

function scaleView() {
  const c = own();
  const conv = c.conversion;
  const w = chosenWeigh();
  const hasWeighed = !!w;
  const locked = !!s.done;
  const sw = s.scaleWork;
  const mode = conv?.mode || 'pop_div';
  const [metricTitle, numeratorLabel, denominatorLabel, formula] = SCALE_FORMULAS[mode];
  const unit = conv?.targetUnit || '人 / 10 万人';
  const compactUnit = unit.replace(/\s+/g, '');
  const weighedNumTxt = w?.calcInput ?? w?.valueText ?? '';
  const numerator = conv?.numerator ?? { value: c.deaths, unit: '人' };
  const denominator = conv?.denominator;
  const operand = entry => entry ? `${num(entry.value)} ${entry.unit}` : '原卷未列';
  const showYear = conv?.year ?? c.latestYear;

  return `<div class="scaleDesk">
    <section class="scaleVisual" aria-label="青铜天平与称衡读数">
      <div class="scaleMechWrap" aria-hidden="true">
        <div class="scaleMech ${hasWeighed ? 'leveled' : ''}">
      <svg viewBox="0 0 1000 562" preserveAspectRatio="none">
        <defs>
          <linearGradient id="vBeam" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#3c2811"/>
            <stop offset="16%" stop-color="#9e7438"/>
            <stop offset="36%" stop-color="#d8b064"/>
            <stop offset="50%" stop-color="#f6dca0"/>
            <stop offset="64%" stop-color="#d4aa5d"/>
            <stop offset="84%" stop-color="#8b632c"/>
            <stop offset="100%" stop-color="#38230e"/>
          </linearGradient>
          <linearGradient id="goldStreamL" x1="1" y1="0" x2="0" y2="0">
            <stop offset="0%" stop-color="#fff8da"/>
            <stop offset="48%" stop-color="#f9cc6c"/>
            <stop offset="100%" stop-color="#e39d36" stop-opacity=".2"/>
          </linearGradient>
          <linearGradient id="goldStreamR" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#fff8da"/>
            <stop offset="48%" stop-color="#f9cc6c"/>
            <stop offset="100%" stop-color="#e39d36" stop-opacity=".2"/>
          </linearGradient>
          <radialGradient id="amberDial" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#fff0b6" stop-opacity=".72"/>
            <stop offset="46%" stop-color="#f0b84b" stop-opacity=".34"/>
            <stop offset="100%" stop-color="#d49b3c" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="jadeOrbGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#fff3be" stop-opacity=".86"/>
            <stop offset="52%" stop-color="#c6e59a" stop-opacity=".34"/>
            <stop offset="100%" stop-color="#69a578" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="bronzeBody" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#d9b168"/>
            <stop offset="18%" stop-color="#8c612a"/>
            <stop offset="52%" stop-color="#5a3c19"/>
            <stop offset="84%" stop-color="#3a250e"/>
            <stop offset="100%" stop-color="#241608"/>
          </linearGradient>
          <linearGradient id="bronzeTop" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#fae09f"/>
            <stop offset="45%" stop-color="#c99a4b"/>
            <stop offset="100%" stop-color="#6e4b1e"/>
          </linearGradient>
          <linearGradient id="bronzeFace" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#2b1c0d"/>
            <stop offset="55%" stop-color="#1d1208"/>
            <stop offset="100%" stop-color="#140c05"/>
          </linearGradient>
          <linearGradient id="jadeBody" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#82c4ae"/>
            <stop offset="22%" stop-color="#3f7c6b"/>
            <stop offset="56%" stop-color="#214d42"/>
            <stop offset="88%" stop-color="#12312a"/>
            <stop offset="100%" stop-color="#0b1f1b"/>
          </linearGradient>
          <linearGradient id="jadeCrown" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#c9f2e2"/>
            <stop offset="50%" stop-color="#69ac97"/>
            <stop offset="100%" stop-color="#2d5f52"/>
          </linearGradient>
          <linearGradient id="tabletBronze" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#f0cd82"/>
            <stop offset="24%" stop-color="#b4833b"/>
            <stop offset="62%" stop-color="#6b481b"/>
            <stop offset="100%" stop-color="#33200b"/>
          </linearGradient>
          <linearGradient id="tabletFace" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#342210"/>
            <stop offset="100%" stop-color="#1d1208"/>
          </linearGradient>
          <filter id="panObjShadow" x="-20%" y="-20%" width="140%" height="145%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.4" flood-color="#080502" flood-opacity=".68"/>
          </filter>
          <filter id="goldGlowBlur" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.4" result="b"/>
            <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>

        <circle class="calibGlow" cx="294" cy="74" r="28" fill="url(#jadeOrbGlow)"/>
        <circle class="calibGlow" cx="294" cy="140" r="66" fill="url(#amberDial)"/>
        <path class="calibArc" d="M248 106 A56 56 0 0 1 340 106" fill="none" stroke="#e4c27958" stroke-width="1.4" stroke-dasharray="2.5 5"/>
        <line x1="294" y1="84" x2="294" y2="93" stroke="${hasWeighed ? '#fff1b8' : '#e5c176'}" stroke-width="2" stroke-linecap="round"/>

        <g class="leftPanGroup">
          <line x1="126" y1="158" x2="126" y2="322" stroke="#d4aa58" stroke-width="1.4" stroke-dasharray="3.2 1.8" opacity=".78"/>
          <image href="${art.scalePanLB}" x="34" y="316" width="184" height="52" preserveAspectRatio="none"/>
          <ellipse cx="126" cy="333.5" rx="53" ry="6.2" fill="#1a0d03" opacity=".72"/>
          <g class="bronzeWeightObj" filter="url(#panObjShadow)">
            <ellipse cx="126" cy="268" rx="10.8" ry="6" fill="none" stroke="url(#bronzeTop)" stroke-width="3"/>
            <ellipse cx="126" cy="268" rx="6" ry="3" fill="#120c06"/>
            <path d="M111 275 L141 275 L145 280 L107 280 Z" fill="url(#bronzeTop)" stroke="#3e270f" stroke-width=".9"/>
            <polygon points="85,280 167,280 175,326 77,326" fill="url(#bronzeBody)" stroke="#3d270f" stroke-width="1.2"/>
            <polygon points="85,280 92,283 85,324 77,326" fill="#e9c478" opacity=".36"/>
            <polygon points="167,280 160,283 167,324 175,326" fill="#180e05" opacity=".48"/>
            <path d="M73 325 L179 325 L175 335 Q126 339 77 335 Z" fill="url(#bronzeTop)" stroke="#3a230c" stroke-width="1"/>
            <polygon points="93,285 159,285 165,321 87,321" fill="url(#bronzeFace)" stroke="#c79b50" stroke-width=".95" opacity=".96"/>
            <text x="126" y="299" text-anchor="middle" fill="#f5deb0" font-size="8.4" font-weight="600" font-family="var(--sans)">${clean(showYear)} 全年亡数</text>
            <text x="126" y="314.5" text-anchor="middle" fill="#fff7e2" font-size="11.5" font-weight="700" font-family="Georgia, var(--song)">${clean(num(numerator.value))} ${clean(numerator.unit || '人')}</text>
          </g>
          <image href="${art.scalePanLF}" x="34" y="316" width="184" height="52" preserveAspectRatio="none"/>
          <line x1="126" y1="158" x2="44" y2="327" stroke="#f0cc7c" stroke-width="1.65" stroke-dasharray="3.6 1.5"/>
          <line x1="126" y1="158" x2="208" y2="327" stroke="#f0cc7c" stroke-width="1.65" stroke-dasharray="3.6 1.5"/>
          <circle cx="126" cy="158" r="4.6" fill="none" stroke="#f6d588" stroke-width="1.8"/>
        </g>

        <g class="rightPanGroup">
          <line x1="463" y1="158" x2="463" y2="322" stroke="#d4aa58" stroke-width="1.4" stroke-dasharray="3.2 1.8" opacity=".78"/>
          <image href="${art.scalePanRB}" x="371" y="316" width="184" height="52" preserveAspectRatio="none"/>
          <g class="panTargetHalo ${!hasWeighed ? 'breathing' : ''} ${lastScaleDrop ? 'rippling' : ''}">
            <ellipse class="haloOuter" cx="463" cy="331" rx="64" ry="8.2" fill="none" stroke="#f8d278" stroke-width="1.6"/>
            <ellipse class="haloInner" cx="463" cy="331" rx="46" ry="5.6" fill="#f7cb6a" fill-opacity=".18" stroke="#ffe5a0" stroke-width="1" stroke-dasharray="4 3"/>
          </g>
          <g class="seatedJadeObj" filter="url(#panObjShadow)">
            <ellipse cx="435" cy="333.5" rx="31" ry="4.8" fill="#0c1a15" opacity=".72"/>
            <ellipse cx="435" cy="274" rx="7.6" ry="4.2" fill="none" stroke="url(#jadeCrown)" stroke-width="2.5"/>
            <path d="M423 280 L447 280 L451 284.5 L419 284.5 Z" fill="url(#jadeCrown)" stroke="#1b4338" stroke-width=".85"/>
            <polygon points="411,284.5 459,284.5 465,327 405,327" fill="url(#jadeBody)" stroke="${hasWeighed ? '#fce29a' : '#7ab8a3'}" stroke-width="1.15"/>
            <polygon points="415,289 455,289 459,321 411,321" fill="#102b25" fill-opacity=".86" stroke="#d8b56c" stroke-width=".85"/>
            <text x="435" y="302.5" text-anchor="middle" fill="#d9f5ea" font-size="7.6" font-weight="600" font-family="var(--sans)">${mode === 'veh_div' ? '万车亡率' : '每10万人率'}</text>
            <text x="435" y="315.5" text-anchor="middle" fill="#fff7df" font-size="${hasWeighed ? '10.2' : '9'}" font-weight="700" font-family="Georgia, var(--song)">${hasWeighed ? clean(weighedNumTxt) : '待称衡'}</text>
            <path d="M403 326 L467 326 L464 335 Q435 338 406 335 Z" fill="url(#jadeCrown)" opacity=".88" stroke="#183d33" stroke-width=".85"/>
          </g>
          ${hasWeighed ? `
            <g class="seatedBronzeObj ${lastScaleDrop === 'den' ? 'justDropped' : ''}" filter="url(#panObjShadow)">
              <ellipse cx="490" cy="334.5" rx="31" ry="4.6" fill="#180d04" opacity=".74"/>
              <polygon points="460,290 520,290 523,332 457,332" fill="url(#tabletBronze)" stroke="#f1cc7e" stroke-width="1.15"/>
              <polygon points="464,295 516,295 519,328 461,328" fill="url(#tabletFace)" stroke="#c79b4e" stroke-width=".8"/>
              <text x="490" y="308.5" text-anchor="middle" fill="#f5deb0" font-size="7.8" font-weight="600" font-family="var(--sans)">已称衡</text>
              <text x="490" y="321" text-anchor="middle" fill="#fff7e2" font-size="8" font-weight="700" font-family="var(--sans)">${clean(compactUnit.slice(0, 6))}</text>
            </g>
          ` : `
            <g class="panGhostSlot" opacity=".84">
              <ellipse cx="493" cy="331" rx="23" ry="4" fill="none" stroke="#f0c979" stroke-width="1" stroke-dasharray="3 2.5"/>
            </g>
          `}
          <image href="${art.scalePanRF}" x="371" y="316" width="184" height="52" preserveAspectRatio="none"/>
          <line x1="463" y1="158" x2="381" y2="327" stroke="#f0cc7c" stroke-width="1.65" stroke-dasharray="3.6 1.5"/>
          <line x1="463" y1="158" x2="545" y2="327" stroke="#f0cc7c" stroke-width="1.65" stroke-dasharray="3.6 1.5"/>
          <circle cx="463" cy="158" r="4.6" fill="none" stroke="#f6d588" stroke-width="1.8"/>
        </g>

        <g class="beamGroup">
          <image href="${art.scaleBeam}" x="82" y="116" width="426" height="52" preserveAspectRatio="none"/>
          <circle cx="126" cy="148.5" r="3.6" fill="#d9b162" stroke="#422a0f" stroke-width="1.1"/>
          <circle cx="463" cy="148.5" r="3.6" fill="#d9b162" stroke="#422a0f" stroke-width="1.1"/>
          <path class="beamFlowStream beamFlowL" d="M294 140 L118 140" fill="none" stroke="url(#goldStreamL)" stroke-width="3.4" stroke-linecap="round" filter="url(#goldGlowBlur)"/>
          <path class="beamFlowStream beamFlowR" d="M294 140 L470 140" fill="none" stroke="url(#goldStreamR)" stroke-width="3.4" stroke-linecap="round" filter="url(#goldGlowBlur)"/>
        </g>

        <g class="needleArm">
          <polygon points="294,85 290.5,140 297.5,140" fill="#ffe69f" stroke="#4f3311" stroke-width=".9"/>
          <circle cx="294" cy="140" r="8.5" fill="#1e3c34" stroke="#ecc778" stroke-width="1.8"/>
          <circle cx="294" cy="140" r="4.8" fill="${hasWeighed ? '#ffe9a8' : '#6cb39c'}" stroke="#2d5a4d" stroke-width=".9"/>
          <circle cx="294" cy="140" r="2.1" fill="#fff6d6"/>
        </g>
      </svg>
    </div>
  </div>

      <div class="scaleReading">
        <span>我的称衡读数</span>
        <strong class="tabular" id="scaleReading">${hasWeighed ? clean(weighedNumTxt) : '—'}</strong>
        <span>${clean(w?.unit || compactUnit)}</span>
      </div>
    </section>

    <section class="scaleFlow" aria-labelledby="scaleTitle">
      <header class="scaleFlowHead">
        <h2 id="scaleTitle">归一换算 · ${metricTitle}</h2>
        <div class="scaleContext"><span>${clean(c.name)} · ${showYear} 年</span><span id="scaleWeighState"></span></div>
      </header>

      <section class="scaleSection" aria-labelledby="scaleSourceTitle">
        <h3 id="scaleSourceTitle">原卷数据与公式</h3>
        <dl class="scaleSourceData">
          <div><dt>${numeratorLabel}</dt><dd class="tabular" title="${clean(numerator.label || '')}">${clean(operand(numerator))}</dd></div>
          <div><dt>${denominatorLabel}</dt><dd class="tabular" title="${clean(denominator?.label || '')}">${clean(operand(denominator))}</dd></div>
          <div><dt>换算公式</dt><dd>${formula}</dd></div>
        </dl>
        <div class="scaleSourceMeta">
          ${conv ? `<a href="${clean(conv.href)}" target="_blank" rel="noopener" title="第 ${conv.page} 页">${clean(conv.sourceType)} 原页 ↗</a>` : ''}
          <details class="scaleTrend" id="scaleTrend" name="scaleTools">
            <summary>查看年度趋势</summary>
            ${trendChartSvg(c, { compact: true })}
          </details>
        </div>
      </section>

      <section class="scaleSection scaleAnswer" aria-labelledby="scaleInputLabel">
        <h3 id="scaleInputLabel"><label for="scaleCalcInput">我的换算结果</label></h3>
        <div class="scaleInputLine">
          <input id="scaleCalcInput" type="text" inputmode="decimal" class="inkInput tabular" data-snote="calcInput" aria-describedby="scaleInputUnit" value="${clean(sw.calcInput || '')}" placeholder="输入你算出的数值" ${locked ? 'readonly' : ''}>
          <span id="scaleInputUnit">${clean(unit)}</span>
        </div>
        ${locked ? '' : `<button type="button" class="scaleTextAction scaleAbacusToggle" data-a="toggleAbacus" aria-expanded="${abacusOpen}" aria-controls="scaleAbacus">${abacusOpen ? '▾ 收起算盘辅助计算' : '▸ 打开算盘辅助计算'}</button>
        <div id="scaleAbacus" class="scaleAbacus" aria-label="算盘辅助计算" ${abacusOpen ? '' : 'hidden'}>
          <div class="abacusScreen">
            <span class="abacusExpr">${clean(abacusExpr || '0')}</span>
            <output class="abacusRes">${abacusResult !== '' ? '= ' + clean(abacusResult) : ''}</output>
            <button type="button" class="scaleTextAction" data-a="abApply" ${!abacusResult || !Number.isFinite(Number(abacusResult)) ? 'disabled' : ''}>填入结果</button>
          </div>
          <div class="abacusKeys">
            ${['7','8','9','÷','4','5','6','×','1','2','3','-','0','.','⌫','+','C','='].map(k => `<button type="button" class="abKey" data-a="abKey-${encodeURIComponent(k)}" aria-label="${k === '⌫' ? '退格' : k === 'C' ? '清空' : k}">${k}</button>`).join('')}
          </div>
        </div>`}
      </section>

      <footer class="scaleSection scaleFooter">
        <p id="scaleSaveStatus" role="status"></p>
        <div class="scaleActions">
          <button type="button" id="scaleUpdateOnly" class="scaleTextAction" data-a="scaleUpdateOnly" hidden>仅更新称衡</button>
          <button type="button" id="scalePrimary" data-a="scalePrimary"></button>
        </div>
      </footer>
    </section>
  </div>`;
}

/* ========== 05. 三·打坐 5 分钟（雪夜飘雪 + 燃香渐短 + 一印静封 + 无框墨线静思笺） ========== */
function area(key, label, placeholder, rows = 2, readonly = false) {
  return `<label>${label}<textarea maxlength="5000" rows="${rows}" data-note="${key}" placeholder="${placeholder}" ${readonly ? 'readonly' : ''}>${clean(s.notes[key])}</textarea></label>`;
}

function fmtTimer(sec) {
  const n = Math.max(0, Number(sec) || 0);
  return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
}

function sitArea(key, label, placeholder, rows = 2, readonly = false) {
  return `<label class="sitQ">
    <span class="sitQLabel">${label}</span>
    <textarea class="sitInkField" maxlength="5000" rows="${rows}" data-note="${key}" placeholder="${placeholder}" ${readonly ? 'readonly' : ''}>${clean(s.notes[key])}</textarea>
  </label>`;
}

function syncNotesFromDom(keys) {
  if (s.done) return;
  let changed = false;
  keys.forEach(k => {
    if (['what', 'why', 'reason'].includes(k) && s.sealed) return;
    const el = document.querySelector(`[data-note="${k}"]`);
    if (el && el.value !== (s.notes[k] ?? '')) {
      s.notes[k] = el.value;
      changed = true;
    }
  });
  if (changed) save();
}

function meditationDurationLabel(){ return s.elapsedSeconds != null ? '独立静思 '+fmtTimer(s.elapsedSeconds) : '独立静思已封签'; }

function sitMissingPrompt() {
  if(MEDITATION_PROFILE){
    const missing=MEDITATION_PROFILE.questions.find(q=>!notesComplete(q.key));
    return missing?{msg:'请完成：'+missing.label,focus:'[data-note="'+missing.key+'"]'}:null;
  }
  if (!notesComplete('what')) return { msg: '请先简述「一 · 本国近十年事故有何特点？」。', focus: '[data-note="what"]' };
  if (!notesComplete('why')) return { msg: '请先简述「二 · 你认为可能的成因是什么？」。', focus: '[data-note="why"]' };
  if (!s.prediction) return { msg: '请先在「三 · 预判 43 国真实格局」中择一洲域木牌。', focus: '.sitPickBtn' };
  if (!notesComplete('reason')) return { msg: '请简述「预判理由」后再火漆封签。', focus: '[data-note="reason"]' };
  return null;
}

function sitAnswersReady() {
  return MEDITATION_PROFILE ? MEDITATION_PROFILE.questions.every(q=>notesComplete(q.key)) : !!(s.prediction && notesComplete('what', 'why', 'reason'));
}

function sitSealBtnState(t) {
  return sitAnswersReady() ? 'armed' : 'pending';
}

function sitSealBtnHtml(t) {
  if (!sitAnswersReady()) return `<span>答完${MEDITATION_PROFILE?.questions.length===2?'两':'三'}问 · 可火漆封签</span>`;
  return '<span>火漆封签 · 出定</span><span class="inkArrow" aria-hidden="true">→</span>';
}

function syncSitSealBtn() {
  const btn = $('[data-a="sealSit"]');
  if (!btn) return;
  const t = waiting();
  const state = sitSealBtnState(t);
  btn.disabled = !sitAnswersReady();
  btn.classList.toggle('dormant', state === 'dormant');
  btn.classList.toggle('pending', state === 'pending');
  btn.classList.toggle('armed', state === 'armed');
  const nextHtml = sitSealBtnHtml(t);
  if (btn.dataset.sealHtml !== nextHtml) {
    btn.innerHTML = nextHtml;
    btn.dataset.sealHtml = nextHtml;
  }
}

function jinSealOverlayHtml() {
  return `<div id="jinSealFlash" aria-hidden="true">
    <svg class="jinSealSvg" viewBox="0 0 120 120" width="136" height="136">
      <defs>
        <radialGradient id="jinInkGlow" cx="50%" cy="50%" r="54%">
          <stop offset="0%" stop-color="#b83322" stop-opacity=".28"/>
          <stop offset="62%" stop-color="#8c2015" stop-opacity=".14"/>
          <stop offset="100%" stop-color="#60120b" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <circle cx="60" cy="60" r="58" fill="url(#jinInkGlow)"/>
      <rect x="13" y="13" width="94" height="94" rx="5" fill="rgba(134,30,20,.14)" stroke="rgba(196,62,44,.76)" stroke-width="3.2" stroke-dasharray="36 4 46 3 44 4 56 3"/>
      <rect x="20" y="20" width="80" height="80" rx="3" fill="none" stroke="rgba(222,94,68,.48)" stroke-width="1.2"/>
      <!-- 小篆「禁」（上林下示） -->
      <g fill="none" stroke="rgba(218,74,52,.88)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M44 29 V57"/>
        <path d="M31 39 Q44 45 55 39"/>
        <path d="M32 55 Q39 48 44 44 Q49 48 55 55"/>
        <path d="M76 29 V57"/>
        <path d="M65 39 Q76 45 89 39"/>
        <path d="M65 55 Q71 48 76 44 Q81 48 88 55"/>
        <path d="M40 66 H80"/>
        <path d="M30 75 H90"/>
        <path d="M60 75 V94"/>
        <path d="M47 80 Q44 88 37 93"/>
        <path d="M73 80 Q76 88 83 93"/>
      </g>
    </svg>
  </div>`;
}

function sitTimerMeta() {
  if (s.sealed || s.done) {
    return {
      phase: 'done',
      timeText: '00:00',
      seal: '解',
      badgeText: s.done ? '本卷已封存 · 只读回看' : '交答出定 · 禁字已解',
      tip: MEDITATION_PROFILE ? MEDITATION_PROFILE.sealedNote : '已火漆封签出定，老猴子法器与散云图鉴已解封'
    };
  }
  if (!s.started) {
    return {
      phase: 'idle',
      timeText: '05:00',
      seal: '禁',
      badgeText: '独立思考 · 严禁使用 AI',
      tip: '本环节为独立思考环节，严禁使用 AI 工具辅助思考（老猴子已自动封缄）'
    };
  }
  const t = waiting();
  if (t === 0) {
    return {
      phase: 'ready',
      timeText: '00:00',
      seal: '禁',
      badgeText: '独立思考 · 待封签解禁',
      tip: '本环节为独立思考环节，严禁使用 AI 工具辅助思考；写完必答并封签后恢复 AI'
    };
  }
  return {
    phase: 'active',
    timeText: fmtTimer(t),
    seal: '禁',
    badgeText: '独立思考 · 严禁使用 AI',
    tip: '本环节为独立思考环节，严禁使用 AI 工具辅助思考（老猴子已自动封缄）'
  };
}

function syncSitTimerBlock() {
  const wrap = $('.sit .time');
  const el = $('#timer');
  if (!wrap || !el) return;
  const meta = sitTimerMeta();
  if (el.textContent !== meta.timeText) el.textContent = meta.timeText;
  wrap.dataset.phase = meta.phase;
  const sealEl = wrap.querySelector('.jinMiniSeal');
  if (sealEl) {
    if (sealEl.textContent !== meta.seal) sealEl.textContent = meta.seal;
    sealEl.classList.toggle('isDone', meta.phase === 'done');
    sealEl.classList.toggle('isIdle', meta.phase === 'idle');
    sealEl.classList.toggle('isReady', meta.phase === 'ready');
  }
  const txtEl = wrap.querySelector('.jinQuietText');
  if (txtEl && txtEl.textContent !== meta.badgeText) txtEl.textContent = meta.badgeText;
  const tipEl = wrap.querySelector('.jinQuietTip');
  if (tipEl && tipEl.textContent !== meta.tip) tipEl.textContent = meta.tip;
}

function sitView() {
  const locked = !!(s.sealed || s.done);
  const active = !!(s.started || s.sealed || s.done);
  const t = waiting();
  const meta = sitTimerMeta();
  const sealCls = meta.phase === 'done' ? 'isDone' : meta.phase === 'idle' ? 'isIdle' : meta.phase === 'ready' ? 'isReady' : '';
  return `
  <div class="time" data-phase="${meta.phase}" aria-live="off">
    <strong id="timer">${meta.timeText}</strong>
    <span class="jinQuietBadge" tabindex="0" aria-describedby="jinQuietTip">
      <span class="jinMiniSeal ${sealCls}" aria-hidden="true">${meta.seal}</span>
      <span class="jinQuietText">${meta.badgeText}</span>
      <span class="jinQuietTip" id="jinQuietTip" role="tooltip">${meta.tip}</span>
    </span>
    ${locked ? '' : '<div class="sitNoAiNotice" role="note">独立思考环节，严禁使用 AI 工具辅助思考</div>'}
  </div>
  ${active && !locked && jinSealFresh && !s.low ? jinSealOverlayHtml() : ''}

  <section class="quiet" aria-label="听雪静思作答区">
    <header class="sitHeader">
      <div class="sitCountryTag">${MEDITATION_PROFILE ? clean(MEDITATION_PROFILE.tag) : `本人领国 · ${own().name}（${own().regionLabel} · ${own().latestYear}）`}</div>
      <h2 class="sitTitle">${locked ? '封签出定' : '听雪静思'}</h2>
      ${locked ? '' : '<div class="sitNoAiBanner" role="status"><span class="sitNoAiDot" aria-hidden="true">禁</span><span>本环节为独立思考环节，严禁使用 AI 工具辅助思考（老猴子已自动封缄）</span></div>'}
    </header>
    ${active ? `
      <div class="sitForm">
        ${MEDITATION_PROFILE ? MEDITATION_PROFILE.questions.map(q=>sitArea(q.key,q.label,q.placeholder,2,locked)).join('') : `
        ${sitArea('what', '一 · 结合真实原典与十年走势，本国近年事故有何特点？', '只据手中原件与年度走势判断，注意区分总量与风险率', 2, locked)}
        ${sitArea('why', '二 · 你认为形成该格局与走势的可能成因是什么？', '区分原件实证证据与个人分析推测', 2, locked)}
        <div class="sitQ sitQPred">
          <div class="sitQLabel">三 · 预判全球 43 国格局：每十万人口死亡率最低的标杆梯队主要集中在哪一洲？</div>
          <div class="picks sitPicks sitPicks4" role="group" aria-label="五洲格局预判木牌">
            ${PRED_CHOICES.map(p => act('predict-' + p.key, `<b>${p.label}</b><small>${p.sub}</small>`, 'sitPickBtn ' + (s.prediction === p.key ? 'chosen' : ''), locked, `aria-pressed="${s.prediction === p.key}"`)).join('')}
          </div>
          <label class="sitReasonWrap ${locked ? 'isReadonly' : ''}">
            <span class="sitReasonPrefix">预判理由</span>
            <input type="text" class="sitInkField sitInkSingle" maxlength="5000" data-note="reason"
              value="${clean(s.notes.reason)}" placeholder="简述你对总量最高国、人均最低梯队与近十年走势的判断依据，封签后对照 43 国星图" ${locked ? 'readonly' : ''}>
          </label>
        </div>
        `}
        <div class="sitActionRow">
          ${locked
            ? act('toAtlas', '<span>'+(MEDITATION_PROFILE?MEDITATION_PROFILE.nextLabel:'步入 43 国五洲星图')+'</span><span class="inkArrow" aria-hidden="true">→</span>', 'btnInkD sitSealBtn armed', false, 'id="toAtlasBtn"')
            : act('sealSit', sitSealBtnHtml(t), 'btnInkD sitSealBtn ' + sitSealBtnState(t), !sitAnswersReady(), 'id="sealSitBtn"')}
        </div>
      </div>
    ` : `
      <p class="sitPrelude">点炉入定，老猴子（DeepSeek）法器落「禁」暂退。五分钟为建议时长，可提前交答。<br>留给你三道问，与一场雪。</p>
      <div class="sitActionRow">
        ${act('light', '<span>开始打坐 · 点炉入定</span><span class="inkArrow" aria-hidden="true">→</span>', 'btnInkD sitSealBtn armed')}
      </div>
    `}
  </section>`;
}

function tick() {
  if (s.scene !== 'sit' || packPausedAt !== null) return;
  syncSitTimerBlock();
  if (s.started && !s.sealed) {
    syncSitSealBtn();
    const t = waiting();
    if (t === 0 && !chimePlayed) {
      chimePlayed = true;
      SFX.play('ancientChime');
    }
  }
}
setInterval(tick, 400);

/* ========== 06. 四·散云拼图（43 国五洲星图 + 欧洲防碰撞缩放聚焦 + ≥1 国即可揭榜） ========== */
const mx = c => (c.lon + 180) * 1000 / 360;
const my = c => (82 - c.lat) * 500 / 165;
const TARGET_ISOS = new Set(COUNTRIES.map(c => c.iso));
const countryShapeD = iso => world.filter(p => p.id === iso).map(p => p.d).join(' ');

function atlasGraticuleSvg() {
  const lons = [166.7, 333.3, 500, 666.7, 833.3];
  const lats = [66.7, 157.6, 248.5, 339.4];
  const lonLabels = [[166.7, '120°W'], [333.3, '60°W'], [500, '0°'], [666.7, '60°E'], [833.3, '120°E']];
  const latLabels = [[66.7, '60°N'], [157.6, '30°N'], [248.5, '0°'], [339.4, '30°S']];
  return `<g class="mapGraticule" aria-hidden="true">
    ${lons.map(x => `<line x1="${x}" y1="0" x2="${x}" y2="420" class="gratLine ${x === 500 ? 'prime' : ''}"/>`).join('')}
    ${lats.map(y => `<line x1="0" y1="${y}" x2="1000" y2="${y}" class="gratLine ${Math.abs(y - 248.5) < 1 ? 'equator' : ''}"/>`).join('')}
    ${lonLabels.map(([x, txt]) => `<text x="${x + 4}" y="13" class="gratTick">${txt}</text>`).join('')}
    ${latLabels.map(([y, txt]) => `<text x="7" y="${y - 4}" class="gratTick">${txt}</text>`).join('')}
  </g>
  <g class="compassRose" transform="translate(76,348)" aria-hidden="true">
    <circle r="30" fill="none" stroke="rgba(208,174,110,.22)" stroke-width=".75" stroke-dasharray="2.5 3.5"/>
    <circle r="19" fill="none" stroke="rgba(208,174,110,.26)" stroke-width=".7"/>
    <path d="M0 -34 L4.5 -7 L32 0 L4.5 7 L0 34 L-4.5 7 L-32 0 L-4.5 -7 Z" fill="rgba(218,182,112,.14)" stroke="rgba(226,190,120,.42)" stroke-width=".8"/>
    <path d="M0 -34 L4.5 -7 L0 0 Z" fill="rgba(232,194,116,.55)"/>
    <circle r="2.6" fill="#e6c37a"/>
    <text x="0" y="-38" text-anchor="middle" class="compassLbl">子 · N</text>
  </g>`;
}

function miniPieceSvg(cid, isDone, isOwn = false, isCn = false) {
  const iso = isCn ? 'CHN' : C(cid)?.iso;
  if (!iso) return '';
  const d = countryShapeD(iso);
  const vb = PIECE_VBOX[cid] || '0 0 1000 420';
  return `<svg class="pieceMiniSvg" viewBox="${vb}" aria-hidden="true">
    <path d="${d}" class="miniPath ${isDone ? 'filled' : 'hollow'} ${isOwn ? 'isOwn' : ''} ${isCn ? 'isCn' : ''}"/>
  </svg>`;
}

function atlasDrawerHtml() {
  if (!atlasDrawer) return '';
  const c = C(atlasDrawer);
  if (!c) return '';
  const isDone = s.cleared.includes(c.id);
  const isOwn = c.id === s.id;
  const rateValText = c.ratePop ? c.ratePop.raw : (c.rateMillion ? c.rateMillion.raw : '未单列');
  const rateUnitText = c.ratePop
    ? `人 / 十万人口（${c.ratePop.year}）`
    : c.rateMillion
      ? `人 / 百万人口（${c.rateMillion.year}）`
      : '原件未列人口率 · 零估算';

  return `<aside class="atlasDrawer ${isOwn ? 'isOwn' : ''}" role="dialog" aria-label="${c.name}真实原典卷宗">
    <div class="drawerHead">
      <div>
        <span class="drawerKicker">${isOwn ? '本人国签 · ' : ''}${c.regionLabel} · ${c.hasSingleReports ? '单国官方原件 + ITF' : 'ITF 国际年报归档'}</span>
        <h3>${clean(c.name)} <small>${clean(c.en)}</small></h3>
        <div class="drawerLinksRow">
          ${pdfDirectLink(c.deathsEvidence, `直达原 PDF p.${c.deathsEvidence.page} ↗`)}
          ${realReportLink(c.id, `典籍库查看${c.name}全卷 ↗`)}
        </div>
      </div>
      <button type="button" class="drawerClose" data-a="closeDrawer" aria-label="收起卷宗">×</button>
    </div>
    <div class="drawerPreview">
      ${miniPieceSvg(c.id, isDone, isOwn, false)}
      <div class="drawerRate">
        <span>${c.ratePop ? '实证每十万人口死亡率' : (c.rateMillion ? '实证每百万人口死亡率' : '相对风险率')}</span>
        <b>${clean(rateValText)}</b>
        <small>${clean(rateUnitText)}</small>
      </div>
    </div>
    <dl class="drawerLedger">
      <div><dt>最新完整年</dt><dd>${c.latestYear} 年${c.isLatestProvisional ? '（暂定）' : '（终值）'}</dd></div>
      <div><dt>全年死亡人数</dt><dd>${num(c.deaths)} 人</dd></div>
      <div><dt>近十年变化</dt><dd>${c.change10y ? `${c.change10y.fromYear}→${c.change10y.toYear} ${c.change10y.pct > 0 ? '+' : ''}${c.change10y.pct}%` : `${c.series.length} 个完整年`}</dd></div>
      <div><dt>主要原件来源</dt><dd>${clean(c.deathsEvidence.sourceType)} p.${c.deathsEvidence.page}</dd></div>
      ${c.rateVeh ? `<div><dt>车辆风险率（${c.rateVeh.year}）</dt><dd>${clean(c.rateVeh.raw)} ${clean(c.rateVeh.unit.split('（')[0])}</dd></div>` : ''}
      ${c.rateVkt ? `<div><dt>里程风险率（${c.rateVkt.year}）</dt><dd>${clean(c.rateVkt.raw)} ${clean(c.rateVkt.unit.split('（')[0])}</dd></div>` : ''}
      ${c.extraMetrics.slice(0, 2).map(em => `<div><dt>${clean(em.label)}（${em.year}）</dt><dd>${num(em.value)}</dd></div>`).join('')}
      ${c.h1_2023 ? `<div class="drawerH1Warn"><dt>2023 上半年暂定</dt><dd>${num(c.h1_2023.value)} 人（非全年）</dd></div>` : ''}
    </dl>
    ${trendChartSvg(c, { compact: true })}
    <p class="drawerNote">${clean(c.coverageNote || c.scopeMeta.label)}</p>
    <div class="drawerActions">
      ${isDone
        ? `<span class="drawerDoneTag">◆ 已点亮并嵌合锁入五洲星图</span>${act('closeDrawer', '收起卷宗', 'link')}`
        : s.done
          ? `<span class="drawerDoneTag">本卷已封存 · 仅供阅览</span>${act('closeDrawer', '收起卷宗', 'link')}`
          : act('embedCountry-' + c.id, '<span>◆ 点亮并嵌入五洲星图</span><span class="inkArrow" aria-hidden="true">→</span>', 'btnInkD drawerCta')}
    </div>
  </aside>`;
}

function clampAtlasCam(scale, tx, ty) {
  const sc = Math.max(1, Math.min(4.2, Number(scale) || 1));
  const marginX = 220;
  const marginY = 96;
  const minTx = 1000 - 1000 * sc - marginX;
  const maxTx = marginX;
  const minTy = 420 - 420 * sc - marginY;
  const maxTy = marginY;
  return {
    scale: sc,
    tx: Math.max(minTx, Math.min(maxTx, Number(tx) || 0)),
    ty: Math.max(minTy, Math.min(maxTy, Number(ty) || 0))
  };
}

function clientToAtlasSvg(clientX, clientY) {
  const svg = $('#atlasMapSvg');
  if (!svg) return { x: 500, y: 210 };
  const ctm = svg.getScreenCTM && svg.getScreenCTM();
  if (ctm) {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const inv = pt.matrixTransform(ctm.inverse());
    return { x: inv.x, y: inv.y };
  }
  const r = svg.getBoundingClientRect();
  return {
    x: (clientX - r.left) / Math.max(1, r.width) * 1000,
    y: (clientY - r.top) / Math.max(1, r.height) * 420
  };
}

function syncAtlasZoomDetail() {
  const svg = $('#atlasMapSvg');
  if (!svg) return;
  const isZoomed = atlasCam.scale >= 1.85;
  const inv = 1 / Math.pow(atlasCam.scale, 0.88);
  svg.classList.toggle('isZoomed', isZoomed);
  svg.style.setProperty('--atlas-inv', inv.toFixed(4));
  // 切换全览与放大态的防碰撞标注偏移，确保欧洲 24 国零重叠
  svg.querySelectorAll('.mapSlot[data-slot], .mapLabelNode[data-slot]').forEach(slotEl => {
    const ox = Number(isZoomed ? slotEl.dataset.zmx : slotEl.dataset.ovx) || 0;
    const oy = Number(isZoomed ? slotEl.dataset.zmy : slotEl.dataset.ovy) || 0;
    const leader = slotEl.querySelector('.slotLeader');
    const lblWrap = slotEl.querySelector('.slotLblWrap');
    if (leader) leader.setAttribute('d', `M0 0 L${ox} ${oy}`);
    if (lblWrap) lblWrap.setAttribute('transform', `translate(${ox},${oy}) scale(${inv.toFixed(4)})`);
    const dotWrap = slotEl.querySelector('.slotDotScale');
    if (dotWrap) dotWrap.setAttribute('transform', `scale(${inv.toFixed(4)})`);
  });
}

function applyAtlasCam() {
  atlasCam = clampAtlasCam(atlasCam.scale, atlasCam.tx, atlasCam.ty);
  const cam = $('#atlasCamera');
  const svg = $('#atlasMapSvg');
  if (cam) {
    cam.setAttribute('transform', `translate(${atlasCam.tx.toFixed(2)} ${atlasCam.ty.toFixed(2)}) scale(${atlasCam.scale.toFixed(4)})`);
  }
  if (svg) {
    svg.dataset.zoom = atlasCam.scale.toFixed(2);
    svg.dataset.pan = `${Math.round(atlasCam.tx)},${Math.round(atlasCam.ty)}`;
  }
  syncAtlasZoomDetail();
  const zi = $('#atlasZoomIn');
  const zo = $('#atlasZoomOut');
  const zr = $('#atlasZoomReset');
  const isMoved = atlasCam.scale > 1.01 || Math.abs(atlasCam.tx) > 2 || Math.abs(atlasCam.ty) > 2;
  if (zi) zi.disabled = atlasCam.scale >= 4.18;
  if (zo) zo.disabled = atlasCam.scale <= 1.01;
  if (zr) zr.classList.toggle('isChanged', isMoved);
}

function zoomAtlasAt(nextScale, pivotX = 500, pivotY = 210) {
  const clamped = Math.max(1, Math.min(4.2, nextScale));
  const mapX = (pivotX - atlasCam.tx) / atlasCam.scale;
  const mapY = (pivotY - atlasCam.ty) / atlasCam.scale;
  const nextTx = pivotX - mapX * clamped;
  const nextTy = pivotY - mapY * clamped;
  atlasCam = clampAtlasCam(clamped, nextTx, nextTy);
  applyAtlasCam();
}

function focusAtlasRegion(regionKey) {
  atlasRegion = REGION_CAM_PRESETS[regionKey] ? regionKey : 'all';
  const preset = REGION_CAM_PRESETS[atlasRegion];
  atlasCam = clampAtlasCam(preset.scale, preset.tx, preset.ty);
  redraw('atlasRegion-' + atlasRegion);
}

function resetAtlasCam() {
  atlasRegion = 'all';
  atlasCam = { scale: 1, tx: 0, ty: 0 };
  redraw('atlasRegion-all');
}

function atlasView() {
  const home = own();
  const baseLandPaths = world.filter(p => !TARGET_ISOS.has(p.id)).map(p => `<path d="${p.d}"/>`).join('');
  const allLandPaths = world.map(p => `<path d="${p.d}"/>`).join('');

  // 硬隔离态：打坐未封签前严禁透出他国数据与对比排名
  if (!s.sealed) {
    return `<section class="atlasStage atlasLocked">
      <div class="atlasTop">
        <h2 class="atlasMinimalTitle">请先完成打坐作答并封签</h2>
        <div class="atlasDualMini">本人原答：<b>${clean(originalText())}</b>${s.done ? `<span class="dualDot">·</span>本国实证：<b>${clean(ownRefText(home))}</b>` : ''}</div>
      </div>
      <div class="atlasCanvasWrap">
        <div class="atlasViewport isLocked">
          <svg class="atlasMapSvg" viewBox="0 0 1000 420" aria-label="暗漆经纬线框海图（打坐封签前其余 42 国数据严格封存）">
            ${atlasGraticuleSvg()}
            <g class="baseLand">${allLandPaths}</g>
            <g transform="translate(${mx(home)},${my(home)})" class="slotMarker isOwn">
              <circle class="slotPulseRing" r="14"/>
              <path class="slotDot" d="M0 -5.8 5.8 0 0 5.8 -5.8 0Z"/>
              <text x="0" y="-14" text-anchor="middle" class="slotLabel">${clean(home.name)} · 本国签</text>
            </g>
          </svg>
        </div>
      </div>
      <div class="atlasDock atlasLockedDock">
        <p class="atlasLockedNote">打坐交答封签前，其余 42 国真实原典与五洲星图严格封存。</p>
        ${act('sit', '<span>返回打坐静思</span><span class="inkArrow" aria-hidden="true">→</span>', 'btnInkD atlasProceedBtn armed')}
      </div>
    </section>`;
  }

  const done = s.cleared;
  const has = done.length;
  const canProceed = has >= 1;
  const anchorId = done.includes(s.id) ? s.id : done[0];
  const anchor = anchorId ? C(anchorId) : null;

  // 底部拼片托盘按当前大洲筛选，始终将本国置顶首位（仅展示附件资料涵盖的 43 国）
  const regionPool = atlasRegion === 'all'
    ? COUNTRIES
    : COUNTRIES.filter(c => c.region === atlasRegion);
  const orderedPieces = [
    ...(regionPool.some(c => c.id === s.id) ? [home] : [home]),
    ...regionPool.filter(c => c.id !== s.id)
  ];

  const isZoomed = atlasCam.scale >= 1.85;
  const inv = 1 / Math.pow(atlasCam.scale, 0.88);
  const camTransform = `translate(${atlasCam.tx.toFixed(2)} ${atlasCam.ty.toFixed(2)}) scale(${atlasCam.scale.toFixed(4)})`;
  const isCamChanged = atlasCam.scale > 1.01 || Math.abs(atlasCam.tx) > 2 || Math.abs(atlasCam.ty) > 2;

  return `<section class="atlasStage">
    <div class="atlasTop">
      <div class="atlasTopLeft">
        <h2 class="atlasMinimalTitle">五洲星图 <span class="atlasSlash">·</span> <b class="atlasCountNum">${has}</b><em> / ${COUNTRIES.length} 国</em></h2>
        <nav class="atlasRegionBar" role="tablist" aria-label="五洲快速聚焦">
          ${REGION_META.map(rg => `<button type="button" class="atlasRegionBtn ${atlasRegion === rg.key ? 'active' : ''}" data-a="atlasRegion-${rg.key}" role="tab" aria-selected="${atlasRegion === rg.key}">${rg.label} <small>${GLOBAL_43_STATS.regionCounts[rg.key]}</small></button>`).join('')}
        </nav>
      </div>
      <div class="atlasTopRight">
        ${realReportLink('', '46 份原件典籍库 ↗')}
      </div>
    </div>

    <div class="atlasCanvasWrap ${atlasDrawer ? 'hasDrawer' : ''}">
      <div id="atlasViewport" class="atlasViewport">
        <svg id="atlasMapSvg" class="atlasMapSvg ${isZoomed ? 'isZoomed' : ''}" style="--atlas-inv:${inv.toFixed(4)}" viewBox="0 0 1000 420" data-zoom="${atlasCam.scale.toFixed(2)}" data-pan="${Math.round(atlasCam.tx)},${Math.round(atlasCam.ty)}" role="img" aria-label="无框暗漆经纬 43 国五洲星图，已点亮 ${has} 国">
          <defs>
            <pattern id="slotHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
              <rect width="6" height="6" fill="rgba(7,16,20,.84)"/>
              <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(222,186,112,.22)" stroke-width="1.15"/>
            </pattern>
            <pattern id="ownSlotHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
              <rect width="6" height="6" fill="rgba(18,16,14,.9)"/>
              <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(242,188,104,.42)" stroke-width="1.4"/>
            </pattern>
            <pattern id="cnHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">
              <rect width="6" height="6" fill="rgba(20,10,12,.82)"/>
              <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(224,104,76,.26)" stroke-width="1.15"/>
            </pattern>
            <linearGradient id="jadeGoldFill" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#3c6e62"/>
              <stop offset="46%" stop-color="#7c9668"/>
              <stop offset="100%" stop-color="#d4ae62"/>
            </linearGradient>
            <linearGradient id="ownGoldFill" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#537d6b"/>
              <stop offset="42%" stop-color="#b79652"/>
              <stop offset="100%" stop-color="#f2cf84"/>
            </linearGradient>
            <linearGradient id="cnLitFill" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#58221c"/>
              <stop offset="52%" stop-color="#9c3c29"/>
              <stop offset="100%" stop-color="#d68c58"/>
            </linearGradient>
            <filter id="pieceRelief" x="-16%" y="-16%" width="132%" height="132%">
              <feDropShadow dx="0" dy="1.8" stdDeviation="2.4" flood-color="#000000" flood-opacity=".72"/>
              <feDropShadow dx="0" dy="0" stdDeviation="3.4" flood-color="#f0c975" flood-opacity=".28"/>
            </filter>
            <filter id="cnGlow" x="-16%" y="-16%" width="132%" height="132%">
              <feDropShadow dx="0" dy="1.6" stdDeviation="2.8" flood-color="#000000" flood-opacity=".72"/>
              <feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="#e86240" flood-opacity=".38"/>
            </filter>
          </defs>

          <g id="atlasCamera" transform="${camTransform}">
            ${atlasGraticuleSvg()}

            <g class="baseLand">${baseLandPaths}</g>

            <!-- 图层 1：全部 43 国领土多边形（始终在文字标之下，绝不遮字） -->
            <g class="slotPolysLayer">
              ${COUNTRIES.map(c => {
                const isClr = done.includes(c.id);
                const isOwn = c.id === s.id;
                const isInspect = atlasDrawer === c.id;
                const isDim = atlasRegion !== 'all' && c.region !== atlasRegion && !isOwn && !isClr;
                const px = mx(c).toFixed(1), py = my(c).toFixed(1);
                return `<g class="mapSlot ${isClr ? 'embedded' : 'hollow'} ${isOwn ? 'isOwn' : ''} ${isInspect ? 'isInspect' : ''} ${isDim ? 'isDimmed' : ''} ${atlasJustLocked === c.id ? 'justLocked' : ''}" data-slot="${c.id}" data-region="${c.region}" data-a="slot-${c.id}" role="button" tabindex="0" aria-label="${clean(c.name)}（${c.regionLabel}，${c.latestYear}年亡数${num(c.deaths)}人），${isClr ? '已点亮' : '点击查看真实数据并点亮'}">
                  <circle class="slotHitPad" cx="${px}" cy="${py}" r="${c.region === 'europe' ? 9.5 : 15}"/>
                  <path class="slotPoly" d="${countryShapeD(c.iso)}"/>
                </g>`;
              }).join('')}
            </g>

            <!-- 图层 2：五洲经纬金线弧脉 -->
            <g class="meridianLayer" aria-hidden="true">
              ${anchor ? COUNTRIES.filter(c => c.id !== anchor.id && done.includes(c.id)).map(c => {
                const x1 = mx(anchor), y1 = my(anchor), x2 = mx(c), y2 = my(c);
                const cx = (x1 + x2) / 2;
                const cy = Math.max(12, Math.min(y1, y2) - Math.min(92, Math.abs(x2 - x1) * 0.22 + 24));
                return `<path class="meridianArc" d="M${x1.toFixed(1)} ${y1.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}"/>
                  <path class="meridianFlow" d="M${x1.toFixed(1)} ${y1.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}"/>`;
              }).join('') : ''}
            </g>

            <!-- 图层 3：全部 43 国星位与防碰撞国名标（始终位于最顶层，100% 锐利无遮挡） -->
            <g class="slotMarkersLayer">
              ${COUNTRIES.map(c => {
                const isClr = done.includes(c.id);
                const isOwn = c.id === s.id;
                const isInspect = atlasDrawer === c.id;
                const isDim = atlasRegion !== 'all' && c.region !== atlasRegion && !isOwn && !isClr;
                const showAtOverview = c.ovShow || isOwn || isClr || isInspect;
                const [ox, oy] = isZoomed ? c.zmOff : c.ovOff;
                const px = mx(c).toFixed(1), py = my(c).toFixed(1);
                return `<g class="mapLabelNode ${isClr ? 'embedded' : 'hollow'} ${isOwn ? 'isOwn' : ''} ${isInspect ? 'isInspect' : ''} ${isDim ? 'isDimmed' : ''} ${showAtOverview ? 'lblOv' : 'lblZoomOnly'}" data-slot="${c.id}" data-ovx="${c.ovOff[0]}" data-ovy="${c.ovOff[1]}" data-zmx="${c.zmOff[0]}" data-zmy="${c.zmOff[1]}" data-a="slot-${c.id}" role="button" tabindex="-1">
                  <g class="slotMarker ${isOwn ? 'isOwn' : ''} ${isClr ? 'isDone' : ''}" transform="translate(${px},${py})">
                    <path class="slotLeader" d="M0 0 L${ox} ${oy}"/>
                    <g class="slotDotScale" transform="scale(${inv.toFixed(4)})">
                      ${!isClr && isOwn ? '<circle class="slotPulseRing ownRing" r="14"/>' : ''}
                      ${atlasJustLocked === c.id ? '<circle class="lockRipple" r="6"/>' : ''}
                      ${isOwn
                        ? '<path class="slotDot" d="M0 -5.2 5.2 0 0 5.2 -5.2 0Z"/>'
                        : `<circle class="slotDot" r="${isClr ? 4.1 : 3.1}"/>`}
                    </g>
                    <g class="slotLblWrap" transform="translate(${ox},${oy}) scale(${inv.toFixed(4)})">
                      <text x="0" y="3.5" text-anchor="middle" class="slotLabel">${isClr ? '◆ ' : ''}${clean(c.name)}${isOwn ? '·本国' : ''}</text>
                    </g>
                  </g>
                </g>`;
              }).join('')}
            </g>
          </g>
        </svg>
      </div>

      <div class="atlasZoomCtrl" role="group" aria-label="海图缩放控制">
        <button id="atlasZoomIn" type="button" class="atlasZoomBtn" data-a="mapZoomIn" ${atlasCam.scale >= 4.18 ? 'disabled' : ''} title="放大海图（可看清欧洲 24 国）" aria-label="放大海图">＋</button>
        <button id="atlasZoomOut" type="button" class="atlasZoomBtn" data-a="mapZoomOut" ${atlasCam.scale <= 1.01 ? 'disabled' : ''} title="缩小海图" aria-label="缩小海图">－</button>
        <button id="atlasZoomReset" type="button" class="atlasZoomBtn resetBtn ${isCamChanged ? 'isChanged' : ''}" data-a="mapReset" title="复位五洲全览视角" aria-label="复位五洲全览视角">全览</button>
      </div>

      <div class="atlasMobileLegend" aria-label="窄屏海图点位说明">
        <span class="amlKeys"><span><i class="amlDot own" aria-hidden="true"></i>${clean(home.name)} · 本国</span></span>
        <span class="amlHint">点大洲聚焦或滑选 43 国</span>
      </div>

      ${atlasDrawerHtml()}
    </div>

    <!-- 底部紧凑 43 国分区滚动托盘 + 右下方案 D 揭榜主钮 -->
    <div class="atlasDock">
      <div class="puzzleTray" role="group" aria-label="43 国五洲玉金拼片托盘">
        <div class="puzzleTrayMain">
          ${orderedPieces.map(c => {
            const isOwn = c.id === s.id;
            const isClr = done.includes(c.id);
            const subTxt = isClr
              ? (c.ratePop ? `${c.ratePop.raw}` : `${num(c.deaths)}人`)
              : `${c.latestYear}`;
            return `<button type="button" class="pieceCard ${isOwn ? 'isOwn' : ''} ${isClr ? 'embedded' : 'waiting'} ${atlasDrawer === c.id ? 'inspecting' : ''}" data-a="piece-${c.id}" data-piece-id="${c.id}" aria-pressed="${isClr}" title="${clean(c.name)}（${c.regionLabel} · ${c.latestYear}）">
              <div class="pieceVisual">${miniPieceSvg(c.id, isClr, isOwn, false)}</div>
              <div class="pieceInfo">
                <b>${clean(c.name)}</b>
                <small class="pieceRate">${clean(subTxt)}</small>
              </div>
            </button>`;
          }).join('')}
        </div>
      </div>

      <button id="atlasProceedBtn" type="button" class="btnInkD atlasProceedBtn ${canProceed ? 'armed' : 'dormant'}" data-a="reveal" ${!canProceed ? 'disabled' : ''}>
        <span>${canProceed ? '携图揭榜' : '先点亮 1 国'}</span>
        ${canProceed ? '<span class="inkArrow" aria-hidden="true">→</span>' : ''}
      </button>
    </div>
  </section>`;
}

function slotScreenRect(cid) {
  const slot = $(`#atlasMapSvg .mapSlot[data-slot="${cid}"] .slotPoly`) || $(`#atlasMapSvg .mapSlot[data-slot="${cid}"]`);
  if (!slot) return null;
  const r = slot.getBoundingClientRect();
  return { left: r.left, top: r.top, width: Math.max(24, r.width), height: Math.max(20, r.height), cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
}

function flyPieceToSlot(cid, originRect, onLand) {
  const dest = slotScreenRect(cid);
  if (s.low || !dest || !originRect) {
    onLand(dest);
    return;
  }
  const isOwn = cid === s.id;
  const iso = C(cid)?.iso;
  if (!iso) { onLand(dest); return; }
  const vb = PIECE_VBOX[cid] || '0 0 1000 420';
  const ghost = document.createElement('div');
  ghost.className = `flyingPiece ${isOwn ? 'isOwn' : ''}`;
  const startW = Math.max(46, Math.min(72, originRect.width || 56));
  const startH = Math.max(36, Math.min(58, originRect.height || 44));
  ghost.style.left = (originRect.left + originRect.width / 2 - startW / 2) + 'px';
  ghost.style.top = (originRect.top + originRect.height / 2 - startH / 2) + 'px';
  ghost.style.width = startW + 'px';
  ghost.style.height = startH + 'px';
  ghost.innerHTML = `<svg viewBox="${vb}" width="100%" height="100%"><path d="${countryShapeD(iso)}" class="flyPath ${isOwn ? 'isOwn' : ''}"/></svg>`;
  document.body.appendChild(ghost);

  const dx = dest.cx - (originRect.left + originRect.width / 2);
  const dy = dest.cy - (originRect.top + originRect.height / 2);
  const scaleX = Math.max(0.6, Math.min(2.0, dest.width / startW));
  const scaleY = Math.max(0.6, Math.min(2.0, dest.height / startH));
  const targetScale = Math.min(scaleX, scaleY);

  requestAnimationFrame(() => {
    ghost.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${targetScale.toFixed(2)})`;
    ghost.style.opacity = '0.96';
  });
  setTimeout(() => {
    ghost.remove();
    onLand(dest);
  }, 340);
}

function lockCountryPiece(cid, originRect) {
  if (s.done || !C(cid)) return;
  const already = s.cleared.includes(cid);
  atlasDrawer = '';
  const commit = dest => {
    if (!already) {
      s.cleared.push(cid);
      lastCleared = cid;
    }
    atlasJustLocked = cid;
    clearTimeout(atlasLockTimer);
    atlasLockTimer = setTimeout(() => {
      atlasJustLocked = '';
      $(`#atlasMapSvg .mapSlot[data-slot="${cid}"]`)?.classList.remove('justLocked');
    }, 950);
    SFX.play('puzzleLock');
    if (dest && !s.low) {
      FX.goldBurst(dest.cx, dest.cy, cid === s.id ? 28 : 22);
    }
    save(`${C(cid).name}星位点亮嵌合（${s.cleared.length}/${COUNTRIES.length}）`);
    redraw(s.cleared.length === 1 ? 'reveal' : 'piece-' + cid);
  };
  if (already) {
    commit(slotScreenRect(cid));
  } else {
    flyPieceToSlot(cid, originRect, commit);
  }
}

function openAtlasDrawer(cid) {
  atlasDrawer = cid;
  SFX.play('drawerOpen');
  redraw('closeDrawer');
}

function placeOwnCountry(originRect) {
  lockCountryPiece(s.id, originRect || $(`[data-piece-id="${s.id}"]`)?.getBoundingClientRect());
}

function openVerifiedCountry(cid) {
  openAtlasDrawer(cid);
}

/* ========== 06b. 破漆揭榜：43 国实证数据观察碑（每十万人口率 / 最新亡数 / 近十年降幅趋势） ========== */
function sortedRanks() {
  const pool = rankRegion === 'all' ? COUNTRIES : COUNTRIES.filter(c => c.region === rankRegion);
  if (rankMode === 'count') {
    return [...pool].sort((a, b) => b.deaths - a.deaths);
  }
  if (rankMode === 'trend10y') {
    return pool
      .filter(c => c.change10y && Number.isFinite(c.change10y.pct))
      .sort((a, b) => a.change10y.pct - b.change10y.pct);
  }
  return pool
    .filter(c => c.ratePop && Number.isFinite(c.ratePop.value))
    .sort((a, b) => b.ratePop.value - a.ratePop.value);
}

function boardHtml() {
  const list = sortedRanks();
  const maxVal = list.length
    ? Math.max(...list.map(c => rankMode === 'count' ? c.deaths : rankMode === 'trend10y' ? Math.abs(c.change10y.pct) : c.ratePop.value), 1)
    : 1;
  return `<div class="steleControls">
    <div class="steleSwitch steleSwitch3" role="tablist" aria-label="43 国实证对比维度切换">
      ${act('rankMode-rate', `按每十万人口率（${GLOBAL_43_STATS.withRatePopCount}国）`, 'steleTab ' + (rankMode === 'rate' ? 'active' : ''))}
      ${act('rankMode-count', `按最新完整年亡数（${COUNTRIES.length}国）`, 'steleTab ' + (rankMode === 'count' ? 'active' : ''))}
      ${act('rankMode-trend10y', `按近十年降幅趋势（${GLOBAL_43_STATS.withTrendCount}国）`, 'steleTab ' + (rankMode === 'trend10y' ? 'active' : ''))}
    </div>
    <div class="steleRegionPills" role="tablist" aria-label="按大洲筛选排行">
      ${REGION_META.map(rg => act('rankRegion-' + rg.key, rg.label, 'steleRegBtn ' + (rankRegion === rg.key ? 'active' : ''))).join('')}
    </div>
  </div>
  <div class="steleBars steleBarsScroll">
    ${list.map((c, i) => {
      const embedded = s.cleared.includes(c.id);
      const isOwn = c.id === s.id;
      const curVal = rankMode === 'count' ? c.deaths : rankMode === 'trend10y' ? Math.abs(c.change10y.pct) : c.ratePop.value;
      const pct = Math.max(5, (curVal / maxVal * 100)).toFixed(1);
      const yrTag = rankMode === 'count'
        ? String(c.latestYear)
        : rankMode === 'trend10y'
          ? `${String(c.change10y.fromYear).slice(-2)}→${String(c.change10y.toYear).slice(-2)}`
          : String(c.ratePop.year);
      const valText = rankMode === 'count'
        ? num(c.deaths)
        : rankMode === 'trend10y'
          ? `${c.change10y.pct > 0 ? '+' : ''}${c.change10y.pct}%`
          : clean(c.ratePop.raw);
      const trendCls = rankMode === 'trend10y' ? (c.change10y.pct <= 0 ? 'isTrendDown' : 'isTrendUp') : '';
      return `<div class="steleBar ${embedded ? 'isEmbedded' : 'isWireframe'} ${isOwn ? 'isOwn' : ''} ${trendCls}">
        <span class="steleRank">${String(i + 1).padStart(2, '0')}</span>
        <div class="steleName">
          <b>${clean(c.name)}</b>
          <em class="tagYr">${yrTag}</em>
          ${isOwn ? '<em class="tagOwn">本国</em>' : ''}
        </div>
        <div class="steleTrack" aria-hidden="true">
          <i class="steleFill" style="width:${pct}%"></i>
        </div>
        <strong class="steleVal">${valText}</strong>
      </div>`;
    }).join('')}
  </div>
  <small class="steleFootnote">
    ${rankMode === 'count'
      ? `数据来源：46 份真实国际原典（${COUNTRIES.length} 国最新完整年 · 不含 2023 上半年暂定值）· 单位：人`
      : rankMode === 'trend10y'
        ? `数据来源：各国真实完整年序列首尾累计变化（优先 2013→2022，玉青负值为降幅、朱砂正值为反弹，严格不含 2023 上半年暂定值）`
        : `数据来源：原件实证每十万人口死亡率（${GLOBAL_43_STATS.withRatePopCount} 国，括号为各自最新可用率值年份；${GLOBAL_43_STATS.withoutRatePop.join('、')}原件未单列人口率，零估算不并榜）· 单位：人 / 10万人`}
  </small>`;
}

function rankView() {
  if (!s.sealed || s.cleared.length < 1) {
    return `<section class="atlasStage atlasLocked">
      <div class="atlasTop"><div class="atlasTitleBox">${title('尚未揭榜', '请先在 43 国五洲星图点亮至少 1 国')}</div></div>
      <div class="row" style="justify-content:center">${act('toAtlas', '返回 43 国五洲星图 →', 'btnInkD armed')}</div>
    </section>`;
  }
  const predTxt = predictionLabel(s.prediction);
  const bgLand = world.map(p => `<path d="${p.d}"/>`).join('');

  return `<section class="rankSteleStage">
    <svg class="rankBackdropSvg" viewBox="0 0 1000 420" aria-hidden="true">
      ${atlasGraticuleSvg()}
      <g class="rankBgLand">${bgLand}</g>
    </svg>

    <div class="comparisonStele">
      <section class="stelePanel">
        <span class="bpCorner tl" aria-hidden="true"></span>
        <span class="bpCorner tr" aria-hidden="true"></span>
        <span class="bpCorner bl" aria-hidden="true"></span>
        <span class="bpCorner br" aria-hidden="true"></span>
        <div class="steleHead">
          <div>
            <div class="kicker">漆封已破 · 43 国真实原典观察碑</div>
            <h2>五洲 43 国实证对照</h2>
          </div>
          <span class="steleProgressBadge">已点亮 ${s.cleared.length} / ${COUNTRIES.length} 国</span>
        </div>
        <div id="board">${boardHtml()}</div>
        <div class="steleBackRow">
          ${act('toAtlas', '← 返回 43 国五洲星图继续探索', 'link')}
          ${realReportLink('', '查阅 46 份原件典籍库 ↗')}
        </div>
      </section>

      <section class="verdictPanel">
        <span class="bpCorner tl" aria-hidden="true"></span>
        <span class="bpCorner tr" aria-hidden="true"></span>
        <span class="bpCorner bl" aria-hidden="true"></span>
        <span class="bpCorner br" aria-hidden="true"></span>
        <div class="verdictPlaques isNeutral">
          <div class="woodPlaque neutralPlaque">
            <span class="plaqueTag">打坐预判木牌</span>
            <b>${clean(predTxt)}</b>
            <small>${s.done
              ? '本卷已正式呈卷封存，可在终幕长卷查看完整复盘。'
              : '已封存你的预判，切换左侧维度与大洲对照 43 国真实数据。'}</small>
          </div>
        </div>

        <div class="steleDualTrace">
          <div><span>本人领国签</span><b>${own() ? `${own().name}（${own().regionLabel} · ${own().latestYear}）` : '—'}</b></div>
          <div><span>本人归一原答</span><b>${clean(originalText())}</b></div>
        </div>

        <div class="steleProceedRow">
          <button id="rankProceedBtn" type="button" class="btnInkD steleProceedBtn armed" data-a="report">
            <span>步入验匣呈卷</span>
            <span class="inkArrow" aria-hidden="true">→</span>
          </button>
        </div>
      </section>
    </div>
  </section>`;
}

/* ========== 07. 五·个人呈卷 ========== */
function talismanList() {
  const cnt = s.cleared.length;
  const atlasOk = cnt >= 1;
  const filled = s.id ? proofNoteFilledCount(s.id) : 0;
  return [
    { key: 'lot', glyph: '签', name: '领国符', ok: !!s.id, fix: 'draw', sub: s.id ? own().name : '待领签', detail: s.id ? `个人领签：${own().name}（${own().en} · ${own().regionLabel}）` : '尚未领国开局' },
    { key: 'proof', glyph: '译', name: '译云印', ok: proofComplete(s.id), fix: 'proof', sub: proofComplete(s.id) ? '译证已落章' : `待填 ${filled}/3`, detail: proofComplete(s.id) ? `${own().name}近十年译证已落章 · ${aiSummaryText()}` : '尚未完成本国近十年三项译证归纳并落章' },
    { key: 'scale', glyph: '衡', name: '归一尺', ok: s.weighings.length > 0, fix: 'scale', sub: s.weighings.length ? '已换算称衡' : '待换算', detail: s.weighings.length ? `已称衡 ${s.weighings.length} 次 · 原答：${originalText()}` : '尚未完成指标定义与亲手换算称衡' },
    { key: 'sit', glyph: '香', name: '静思香', ok: !!s.sealed, fix: 'sit', sub: s.sealed ? (s.skip ? '试玩封签' : '交答封签') : '待静思', detail: s.sealed ? `${s.skip ? '快速试玩（已跳过等待）' : meditationDurationLabel()} · 预判：${predictionLabel(s.prediction)}` : '尚未完成打坐并封签' },
    {
      key: 'atlas',
      glyph: '图',
      name: '星图符',
      ok: atlasOk,
      fix: 'atlas',
      sub: cnt >= COUNTRIES.length ? `${COUNTRIES.length}/${COUNTRIES.length} 圆满` : atlasOk ? `${cnt}/${COUNTRIES.length} 达标` : '待点亮 1 国',
      detail: `43 国五洲星图已点亮 ${cnt} / ${COUNTRIES.length} 国${atlasOk ? '（已达 ≥1 国通行要求）' : '（至少点亮 1 国）'}`
    }
  ];
}

function syncScrollBox(vpSel, bodySel, hintSel, fillSel, trackSel) {
  const vp = $(vpSel);
  const sb = $(bodySel);
  const hint = $(hintSel);
  const prog = $(fillSel);
  const track = $(trackSel);
  if (!vp || !sb) return;
  if (window.innerWidth <= 760) {
    vp.classList.remove('hasOverflow', 'canScrollUp', 'canScrollDown');
    if (hint) {
      hint.classList.add('isHidden');
      hint.setAttribute('aria-hidden', 'true');
    }
    if (track) track.classList.remove('active');
    return;
  }
  const over = sb.scrollHeight > sb.clientHeight + 6;
  vp.classList.toggle('hasOverflow', over);
  const canUp = over && sb.scrollTop > 8;
  const canDown = over && (sb.scrollTop + sb.clientHeight < sb.scrollHeight - 10);
  vp.classList.toggle('canScrollUp', canUp);
  vp.classList.toggle('canScrollDown', canDown);
  if (hint) {
    hint.classList.toggle('isHidden', !canDown);
    hint.setAttribute('aria-hidden', String(!canDown));
  }
  if (prog && track) {
    track.classList.toggle('active', over);
    if (over) {
      const maxScroll = Math.max(1, sb.scrollHeight - sb.clientHeight);
      const minRatio = Math.min(0.92, Math.max(0.14, sb.clientHeight / Math.max(1, sb.scrollHeight)));
      const pct = (minRatio + (1 - minRatio) * Math.min(1, Math.max(0, sb.scrollTop / maxScroll))) * 100;
      prog.style.width = pct.toFixed(1) + '%';
    } else {
      prog.style.width = '100%';
    }
  }
}

function syncReportScrollViewport() {
  syncScrollBox('#reportScrollViewport', '#reportScrollBody', '#reportScrollMoreHint', '#reportProgressFill', '#reportProgressTrack');
}

function syncEndScrollViewport() {
  syncScrollBox('#endScrollViewport', '#endScrollBody', '#endScrollMoreHint', '#endProgressFill', '#endProgressTrack');
}

function formatFileSize(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function fileFormatBadge(name) {
  const m = String(name || '').match(/\.([a-zA-Z0-9]+)$/);
  return m ? m[1].toUpperCase() : 'FILE';
}

function buildMaterialMarkdown() {
  const c = own();
  const student = parent.DaoanCh1.owner();
  const pw = c ? (s.proofWork?.[c.id] || {}) : {};
  const sw = s.scaleWork || {};
  const conv = c?.conversion;
  const factorLabels = { x100000: '× 100,000', x10000: '× 10,000', div10: '÷ 10', x10: '× 10', none: '无系数' };
  const exploredIds = [...new Set([...(s.id ? [s.id] : []), ...(s.cleared || [])])].filter(id => !!C(id));

  const lines = [
    `# 道安天命人 · 卷一《五洲观澜》本关整理素材`,
    '',
    `- **学生**：${student.name}（${student.className}）`,
    `- **导出时间**：${new Date().toLocaleString('zh-CN', { hour12: false })}`,
    c ? `- **本局核心研读国**：${c.name}（${c.en} · ${c.regionLabel} · 最新完整年 ${c.latestYear}）` : '- **本局核心研读国**：尚未领签',
    c ? `- **原件来源清单**：${c.sourceListText}` : '',
    '',
    '---',
    '',
    `## 一、译云 · ${c ? c.name : '目标国'}近十年译证归纳笔记`,
    '',
    `- **近十年死亡人数走势摘录**：${pw.trendStart || '（待补）'} → ${pw.trendEnd || '（待补）'}（总体趋势：${trendDirLabel(pw.trendDir)}）`,
    `- **查证原件来源注记**：${pw.trendSource || '（待补）'}`,
    `- **统计口径与定义笔记**：${pw.scopeNote || '（待补）'}`,
    `- **突出事故特点归纳**：${pw.featuresNote || '（待补）'}`,
    ''
  ];

  if (c?.series?.length) {
    lines.push(`### ${c.name}完整自然年死亡人数原件序列（来源：真实国际原件）`);
    lines.push('');
    lines.push('| 年份 | 全年死亡人数（人） | 原件出处 |');
    lines.push('| --- | ---: | --- |');
    c.series.forEach(pt => {
      lines.push(`| ${pt.year}${pt.isProvisional ? '（暂定）' : ''} | ${num(pt.value)} | ${pt.evidence?.sourceType || ''} p.${pt.evidence?.page || ''} |`);
    });
    if (c.h1_2023) {
      lines.push(`| 2023 H1（仅上半年暂定，勿与全年混连） | ${num(c.h1_2023.value)} | ${c.h1_2023.evidence?.sourceType || ''} p.${c.h1_2023.evidence?.page || ''} |`);
    }
    lines.push('');
  }

  lines.push('## 二、归一 · 统一尺子换算记录（每 10 万人死亡率）');
  lines.push('');
  lines.push(`- **本人换算留痕**：${originalText()}`);
  lines.push(`- **本人列式**：分子 \`${sw.numInput || '—'}\` ${conv?.mode === 'rate_to_million' ? '×' : '÷'} 分母 \`${sw.denInput || '—'}\`（换算系数：${factorLabels[sw.factorInput] || sw.factorInput || '未选'}）`);
  if (conv) {
    lines.push(`- **原件原始数值出处**：${conv.sourceType} p.${conv.page}（${conv.disclosure}）`);
  }
  lines.push('');

  lines.push('## 三、打坐静思 · 无 AI 独立分析与预判');
  lines.push('');
  lines.push(`- **静思模式**：${s.sealed ? (s.skip ? '快速试玩（已跳过等待）' : '足时 300 秒无 AI 打坐') : '尚未封签'}`);
  lines.push(`- **近年事故特点**：${s.notes.what || '（待补）'}`);
  lines.push(`- **深层成因思考**：${s.notes.why || '（待补）'}`);
  lines.push(`- **跨国格局预判**：${predictionLabel(s.prediction)}`);
  lines.push(`- **预判依据**：${s.notes.reason || '（待补）'}`);
  lines.push('');

  lines.push(`## 四、43 国五洲星图 · 已点亮探索国家数据（${exploredIds.length} / ${COUNTRIES.length} 国）`);
  lines.push('');
  if (exploredIds.length) {
    lines.push('| 国家 | 所属洲 | 最新完整年 | 全年死亡人数（人） | 每 10 万人死亡率 | 近十年变化 | 统计口径摘要 |');
    lines.push('| --- | --- | :---: | ---: | ---: | ---: | --- |');
    exploredIds.forEach(cid => {
      const item = C(cid);
      if (!item) return;
      const chg = item.change10y ? `${item.change10y.pct > 0 ? '+' : ''}${item.change10y.pct}% (${item.change10y.fromYear}→${item.change10y.toYear})` : '—';
      const popRate = item.ratePop ? `${item.ratePop.raw} (${item.ratePop.year})` : (item.rateMillion ? `${item.rateMillion.raw}/百万` : '原件未单列');
      lines.push(`| ${item.name} (${item.en}) | ${item.regionLabel} | ${item.latestYear} | ${num(item.deaths)} | ${popRate} | ${chg} | ${item.scopeMeta?.label || '30日口径'} |`);
    });
  } else {
    lines.push('- 尚未在五洲星图点亮探索国家，返回「四 · 散云拼图」点亮更多国家后可重新导出。');
  }
  lines.push('');
  lines.push('> 注：中国（国内）的交通事故数据请自行检索权威资料补充完成国内外对比，本平台仅展示已提供附件资料中涵盖的国家数据。');
  lines.push('');

  lines.push('## 五、完整项目专题报告写作清单（Word / PDF · 图文并茂 · 不少于 5000 字）');
  lines.push('');
  lines.push('1. **近十年现状趋势**：结合原件年度序列绘制趋势图，交代 2013–2022 连续演变与关键拐点（注意区分 2023 H1 暂定值）。');
  lines.push('2. **国内外与多国事故率对比**：以「每 10 万人死亡率」「万车死亡率」等统一尺子展开横向比较，剖析绝对亡数与相对风险率的差异。');
  lines.push('3. **事故特点总结**：聚焦弱势道路使用者（行人/骑行者/两轮车）、城乡与高速路网结构、高龄/低龄群体及统计口径边界。');
  lines.push('4. **图文并茂与规范排版**：配清晰图表与原件数据引用页码，整理为 `.docx` 或 `.pdf` 完整项目专题报告后回到本页上传呈卷。');
  lines.push('');

  return lines.filter(l => l !== undefined).join('\n');
}

async function handleReportFile(f) {
  if (!f || s.done) return;
  const maxBytes = 200 * 1024 * 1024; // 200 MiB
  const inlineLimit = 1572864; // 1.5 MiB fallback only when offline
  if (!f.size || f.size > maxBytes) {
    reportInlineTip = '请选择非空且不超过 200 MB 的专题报告文件（.docx / .doc / .pdf）。';
    SFX.play('stoneDull');
    syncReportReadyState();
    return;
  }
  const ext = fileFormatBadge(f.name);
  if (!['DOCX', 'DOC', 'PDF', 'TXT', 'MD'].includes(ext)) {
    reportInlineTip = '请上传 Word（.docx / .doc）或 PDF（.pdf）格式的完整项目专题报告。';
    SFX.play('stoneDull');
    syncReportReadyState();
    return;
  }
  if (sessionFileBlobUrl) {
    try { URL.revokeObjectURL(sessionFileBlobUrl); } catch (_) {}
    sessionFileBlobUrl = '';
  }

  if (isStudentBackend()) {
    const game = s;
    uploading = true;
    reportInlineTip = `正在上传专题报告「${f.name}」至服务端……`;
    syncReportReadyState();
    const renderProg = (pct, loaded, total) => {
      const host = document.getElementById('ch1UploadProgressHost');
      if (host && parent.DaoanClarity?.renderUploadProgressHtml) {
        host.innerHTML = parent.DaoanClarity.renderUploadProgressHtml({
          active: true, percent: pct, loaded, total: total || f.size, fileName: f.name, index: 1, count: 1
        });
      }
    };
    renderProg(0, 0, f.size);
    try {
      const meta = await parent.DaoanApi.uploadFile(f, 1, 'report', {
        onProgress: (pct, loaded, total) => renderProg(pct, loaded, total)
      });
      if (game !== s || s.done) return;
      s.file = {
        serverId: meta.id,
        id: meta.id,
        name: meta.name || f.name,
        size: meta.size || f.size,
        ext,
        mimeType: meta.mimeType || f.type || '',
        downloadUrl: meta.downloadUrl,
        sha256: meta.sha256 || '',
        uploadedAt: Date.now()
      };
      reportInlineTip = '';
      SFX.play('tap');
      save('上传项目专题报告 ' + s.file.name);
      toast(`专题报告已上传至云端：${s.file.name}`);
      redraw('submit');
    } catch (err) {
      const host = document.getElementById('ch1UploadProgressHost');
      if (host) host.innerHTML = '';
      reportInlineTip = err?.message || '专题报告上传失败，请检查文件格式与网络后重试。';
      SFX.play('stoneDull');
      toast(reportInlineTip);
      syncReportReadyState();
    } finally {
      uploading = false;
      syncReportReadyState();
    }
    return;
  }

  if (f.size > inlineLimit) {
    sessionFileBlobUrl = URL.createObjectURL(f);
    s.file = { name: f.name, size: f.size, ext, localOnly: true, uploadedAt: Date.now() };
    reportInlineTip = '';
    SFX.play('tap');
    save('上传项目专题报告 ' + f.name);
    redraw('submit');
    return;
  }
  const game = s;
  uploading = true;
  const fr = new FileReader();
  fr.onload = () => {
    uploading = false;
    if (game !== s || s.done) return;
    s.file = { name: f.name, size: f.size, ext, data: fr.result, uploadedAt: Date.now() };
    reportInlineTip = '';
    SFX.play('tap');
    save('上传项目专题报告 ' + f.name);
    redraw('submit');
  };
  fr.onerror = () => {
    uploading = false;
    reportInlineTip = '文件读取失败，请重试。';
    syncReportReadyState();
  };
  fr.readAsDataURL(f);
}

function autoSizeReportTextarea() {
  const ta = $('#analysisEditor');
  if (!ta) return;
  ta.style.height = 'auto';
  ta.style.height = Math.max(82, Math.min(260, ta.scrollHeight + 4)) + 'px';
  const wc = $('#analysisWordCount');
  if (wc) wc.textContent = `已写 ${ta.value.trim().length} 字`;
  syncReportScrollViewport();
}

function reportCanSubmit() {
  return talismanList().every(x => x.ok) && !uploading && (!!s.file || notesComplete('analysis')) && notesComplete('reflection');
}

function reportMissingReason() {
  const missing = talismanList().filter(x => !x.ok);
  if (missing.length) return `五符未齐，请先补齐：${missing.map(x => x.name).join('、')}`;
  if (!s.file && !notesComplete('analysis')) return '请先在左侧上传完整项目专题报告（Word / PDF），或填写报告核心摘要。';
  if (!notesComplete('reflection')) return '请填写右侧自评反思笺后再钤印呈卷。';
  return '';
}

function reportAttachStripHtml(locked, noteText = '') {
  const knotSvg = `<svg class="attachKnotIcon" viewBox="0 0 18 18" width="13" height="13" aria-hidden="true"><path d="M2 9 C5 4 8 4 9 9 C10 14 13 14 16 9 M2 9 C5 14 8 14 9 9 C10 4 13 4 16 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
  if (s.file) {
    const ext = fileFormatBadge(s.file.name);
    const sz = formatFileSize(s.file.size);
    return `<div class="attachInfo">
        ${knotSvg}
        <span class="attachFmtMini">${clean(ext)}</span>
        <span id="attached" class="attachFileName" title="${clean(s.file.name)}">${clean(s.file.name)}${sz ? `（${sz}）` : ''}</span>
      </div>
      <div class="attachActions">
        <span class="attachSealedNote">${locked ? '已随卷封存' : '专题报告已就绪'}</span>
      </div>`;
  }
  return `<div class="attachInfo">
      ${knotSvg}
      <span id="attached" class="attachPlaceholder">${clean(noteText || (locked ? '已随摘要封存' : '请在左侧上传 Word / PDF 专题报告（或填摘要）'))}</span>
    </div>`;
}

function syncReportReadyState() {
  if (s.scene !== 'report') return;
  const locked = !!s.done;
  const allReady = talismanList().every(x => x.ok);
  const canGo = !locked && reportCanSubmit();
  const subBtn = $('#submitReportBtn');
  if (subBtn) {
    subBtn.disabled = !allReady;
    subBtn.classList.toggle('armed', canGo);
    subBtn.classList.toggle('dormant', !canGo);
  }
  const tip = $('#reportInlineTip');
  if (tip) {
    if (canGo) {
      reportInlineTip = '';
      tip.textContent = s.file
        ? '五符、专题附卷与自评俱备，可以钤印呈卷。'
        : '五符与正文自评俱备，可按需附交 Word/PDF 图文报告，或直接钤印呈卷。';
      tip.classList.remove('isWarn');
    } else if (reportInlineTip) {
      tip.textContent = reportInlineTip;
      tip.classList.add('isWarn');
    } else if (locked) {
      tip.textContent = '本卷已钤印封存，呈卷反思已封存；正式 15% 量表自评请前往「修养 → 四方评价与画像」提交锁定。';
      tip.classList.remove('isWarn');
    } else {
      tip.textContent = '';
      tip.classList.remove('isWarn');
    }
  }
}

function reportTraceHtml() {
  const c = own();
  const fields = c ? c.proofFields : [];
  const p = c ? (s.proof[c.id] || {}) : {};
  const clearedNames = s.cleared.map(id => C(id)?.name).filter(Boolean);
  return `<div class="reportTraceSheet">
    <div class="traceBlock">
      <div class="traceBlockHead"><span class="traceRoman">壹</span><b>领国签与人机协作留痕</b></div>
      <p>本人领签：<strong>${c ? `${c.name}（${c.en} · ${c.regionLabel} · ${c.latestYear}）` : '尚未领签'}</strong></p>
      <p>${clean(aiSummaryText())}</p>
    </div>
    <div class="traceBlock">
      <div class="traceBlockHead"><span class="traceRoman">贰</span><b>译云 · 近十年译证归纳留痕</b></div>
      ${c && s.proofWork?.[c.id]?.stampedAt ? (() => {
        const pw = s.proofWork[c.id];
        return `<dl class="traceMiniGrid">
          <div><dt>近十年走势摘录</dt><dd>${clean(pw.trendStart || '—')} → ${clean(pw.trendEnd || '—')}（${clean(trendDirLabel(pw.trendDir))}）</dd></div>
          <div><dt>查证来源文件</dt><dd>${clean(pw.trendSource || '未填')}</dd></div>
          <div><dt>统计口径与定义笔记</dt><dd>${clean(pw.scopeNote || '—')}</dd></div>
          <div><dt>突出事故特点归纳</dt><dd>${clean(pw.featuresNote || '—')}</dd></div>
        </dl>`;
      })() : `<dl class="traceMiniGrid">
        ${fields.map((f, i) => {
          const rec = p[i];
          return `<div><dt>${clean(f.name)}</dt><dd>${rec ? `${clean(rec.text)}<em>旧档已摘</em>` : '待整理'}</dd></div>`;
        }).join('')}
      </dl>`}
    </div>
    <div class="traceBlock">
      <div class="traceBlockHead"><span class="traceRoman">叁</span><b>${s.done ? '归一称衡与实证对照' : '归一称衡留痕'}</b></div>
      <p>本人原答（原样保留）：<strong>${clean(originalText())}</strong> · 共称衡 ${s.weighings.length} 次</p>
      ${s.done
        ? `<p>本国实证参考：<strong>${clean(ownRefText(c))}</strong></p>`
        : '<p>完整 43 国格局复盘将于正式呈卷后在终幕长卷揭晓。</p>'}
    </div>
    <div class="traceBlock">
      <div class="traceBlockHead"><span class="traceRoman">肆</span><b>打坐静思与预判留痕</b></div>
      <p>静思态：<strong>${s.sealed ? (s.skip ? '快速试玩（已跳过等待）' : meditationDurationLabel()) : '尚未封签'}</strong> · 预判：<strong>${clean(predictionLabel(s.prediction))}</strong></p>
      <p>特点：${clean(s.notes.what || '—')}</p>
      <p>成因：${clean(s.notes.why || '—')}</p>
      <p>预判理由：${clean(s.notes.reason || '—')}</p>
    </div>
    <div class="traceBlock">
      <div class="traceBlockHead"><span class="traceRoman">伍</span><b>43 国五洲星图</b></div>
      <p>已点亮星位：<strong>${s.cleared.length} / ${COUNTRIES.length} 国</strong>${clearedNames.length ? `（${clearedNames.slice(0, 12).join('、')}${clearedNames.length > 12 ? ` 等 ${clearedNames.length} 国` : ''}）` : ''}</p>
    </div>
    <div class="traceFootRow">
      ${act('review', '查阅完整原始档案 →', 'link reportRawLink')}
    </div>
  </div>`;
}

async function executeFinalSeal() {
  if (s.done || submittingSeal) return;
  syncNotesFromDom(['analysis', 'reflection']);
  if (!reportCanSubmit()) {
    reportInlineTip = reportMissingReason();
    SFX.play('stoneDull');
    syncReportReadyState();
    return;
  }
  if (dlg.open) dlg.close();

  const sealTs = Date.now();
  const ownerMeta = { account: parent.__DAOAN_AUTH__?.studentSession?.account, classId: parent.__DAOAN_AUTH__?.studentSession?.classId || 'c1' };

  if (isStudentBackend() && parent.DaoanSubmissions?.submitLegacyChapter) {
    submittingSeal = true;
    reportInlineTip = '正在向云端正式呈卷并封存附件，请稍候……';
    syncReportReadyState();
    try {
      const fileIds = [];
      const rawFiles = [];
      if (s.file?.serverId) {
        fileIds.push(s.file.serverId);
      } else if (s.file?.data) {
        const blob = dataUrlToBlob(s.file.data);
        if (blob) rawFiles.push({ name: s.file.name, kind: 'report', blob });
      }
      const candidate = JSON.parse(JSON.stringify(s));
      candidate.done = sealTs;
      candidate.owner = ownerMeta;
      candidate.aiDeclaration = s.aiDeclaration || { mode: 'independent', label: '本次独立完成（未使用 AI）' };
      const res = await parent.DaoanSubmissions.submitLegacyChapter(1, {
        chapterTitle: '卷一 · 五洲观澜',
        processSnapshot: candidate,
        fileIds,
        rawFiles
      });
      if (res?.submission?.id) {
        s.submissionId = res.submission.id;
      }
      if (res?.submission?.files?.length) {
        const sf = res.submission.files[0];
        s.file = Object.assign({}, s.file || {}, {
          serverId: sf.id,
          id: sf.id,
          name: sf.name,
          size: sf.size,
          ext: fileFormatBadge(sf.name),
          mimeType: sf.mimeType || '',
          downloadUrl: sf.downloadUrl,
          sha256: sf.sha256 || ''
        });
      }
    } catch (err) {
      submittingSeal = false;
      reportInlineTip = '云端呈卷失败（尚未封存，请重试）：' + (err?.message || '网络连接异常');
      SFX.play('stoneDull');
      toast(reportInlineTip);
      syncReportReadyState();
      return;
    } finally {
      submittingSeal = false;
    }
  }

  s.done = sealTs;
  s.owner = ownerMeta;
  reportInlineTip = '';
  SFX.play('cinnabarSeal');
  FX.shakeDesk();

  if (!s.low) {
    FX.cinnabarBurst(window.innerWidth * 0.52, window.innerHeight * 0.48, 28);
  }
  const refl = $('#reflectionEditor');
  if (refl) {
    refl.readOnly = true;
    refl.classList.add('isLocked');
  }
  save('正式钤印呈卷 · 呈卷反思已封存');
  setTimeout(() => {
    SFX.play('scrollUnroll');
    jump('end', null);
    try {
      window.parent.postMessage({ type: 'daoan:openSelfEvalModal', chapterId: 1, submissionId: s.submissionId || '', auto: true }, window.location.origin);
    } catch (_) {
      parent?.DaoanOpenSelfEvalModal?.(1, s.submissionId || '', { auto: true });
    }
  }, s.low ? 0 : 340);
}

function reportView() {
  const items = talismanList();
  const readyCount = items.filter(x => x.ok).length;
  const allReady = readyCount === 5;
  const locked = !!s.done;
  const canSubmit = !locked && reportCanSubmit();
  const c = own();
  const analysisText = s.notes.analysis || '';
  const reflText = s.notes.reflection || '';
  const hasFile = !!s.file;
  const fileExt = hasFile ? fileFormatBadge(s.file.name) : '';
  const fileSize = hasFile ? formatFileSize(s.file.size) : '';
  const uploadIconSvg = `<svg viewBox="0 0 28 28" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 18V5m0 0-4.5 4.5M14 5l4.5 4.5"/><path d="M5 18.5v2.5a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2.5"/></svg>`;
  const fileIconSvg = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z"/><path d="M14 2v5h5"/><path d="M9 13h6M9 17h4"/></svg>`;

  return `<div class="reportDesk isCenteredScroll">
    <section class="reportScrollWrap" aria-label="项目专题报告呈卷主交付区">
      <header class="scrollPaperHead">
        <div class="scrollHeadRow">
          <h3>项目专题报告呈卷<small>· ${c ? c.name : '未领签'}</small></h3>
          <nav class="scrollSectionTabs" role="tablist" aria-label="呈卷切换">
            <button type="button" class="scrollTab ${reportTab === 'body' ? 'active' : ''}" data-a="reportTab-body" role="tab" aria-selected="${reportTab === 'body'}">报告交付</button>
            <button type="button" class="scrollTab ${reportTab === 'trace' ? 'active' : ''}" data-a="reportTab-trace" role="tab" aria-selected="${reportTab === 'trace'}">本局留痕</button>
          </nav>
        </div>
        <div class="reportSubHeadRow">
          <div class="reportDualLine" title="${locked ? `换算：${clean(originalText())} ｜ 本国实证：${clean(ownRefText(c))}` : `换算：${clean(originalText())}`}">
            <span>换算：<b>${clean(originalText())}</b></span>
            ${locked ? `<span class="rdSep" aria-hidden="true">｜</span><span>实证：<b>${clean(ownRefText(c))}</b></span>` : ''}
          </div>
          <div class="reportQuietTools">
            ${realReportLink(c?.id || '', '典籍库 ↗')}
            <span class="rdSep" aria-hidden="true">·</span>
            <button type="button" id="exportMaterialBtn" class="reportQuietLink" data-a="exportMaterialMd" title="导出本局译云、归一、打坐与星图数据（.md）">导出素材</button>
          </div>
        </div>
        <div class="scrollProgressTrack" id="reportProgressTrack" aria-hidden="true">
          <span class="scrollProgressFill" id="reportProgressFill"></span>
        </div>
      </header>

      <div class="scrollViewport" id="reportScrollViewport">
        <div class="scrollFade top" aria-hidden="true"></div>
        <div class="scrollBody reportScrollBody" id="reportScrollBody" tabindex="0" aria-label="${reportTab === 'body' ? '项目专题报告上传区' : '本局留痕阅览窗'}">
          ${reportTab === 'body' ? `
            <div class="reportBriefStrip" role="note" aria-label="本卷作业要求">
              <p><strong>作业要求：</strong>撰写全球道路交通安全现状与趋势专题报告，总字数不少于 <strong>5000 字</strong>、图文并茂，可借助 AI 辅助。</p>
              <p><strong>数据说明：</strong>中国（国内）数据请自行检索权威资料补充，以完成国内外事故率与趋势对比。</p>
            </div>
            ${reportExportNotice ? `<div class="reportExportToast" role="status">${clean(reportExportNotice)}</div>` : ''}

            <div class="reportSectionFlat">
              <div class="reportUploadHero ${hasFile ? 'hasFile' : ''} ${locked ? 'isLocked' : ''}" id="reportDropzone" aria-label="上传项目专题报告">
                ${hasFile ? `
                  <div class="reportFileCard">
                    <div class="reportFileLead">
                      <span class="reportFileBadge is-${clean(fileExt.toLowerCase())}">${clean(fileExt)}</span>
                      <div class="reportFileMeta">
                        <div class="reportFileNameRow">
                          ${fileIconSvg}
                          <strong class="reportFileTitle" title="${clean(s.file.name)}">${clean(s.file.name)}</strong>
                        </div>
                        <span class="reportFileSub">${fileSize ? `${clean(fileSize)} · ` : ''}${locked ? '已随卷封存' : '已就绪'}</span>
                      </div>
                    </div>
                    <div class="reportFileOps">
                      ${(s.file.downloadUrl || s.file.data || sessionFileBlobUrl) ? act('file', '下载', 'reportHeroBtn') : ''}
                      ${!locked ? `<label class="reportHeroBtn isPrimary">更换文件<input type="file" id="file" accept=".docx,.doc,.pdf,.md,.txt"></label>` : ''}
                      ${!locked ? act('removeFile', '移除', 'reportHeroBtn isDanger') : ''}
                    </div>
                  </div>
                ` : `
                  <div class="reportDropEmpty">
                    <div class="reportDropIcon">${uploadIconSvg}</div>
                    <div class="reportDropText">
                      <h4>上传项目专题报告</h4>
                      <p>${locked ? '本卷已以核心摘要直封呈卷。' : '.docx / .doc / .pdf · 最大 200 MB，支持拖拽上传'}</p>
                    </div>
                    ${!locked ? `<label class="reportUploadCta" id="reportUploadLabel">选择文件<input type="file" id="file" accept=".docx,.doc,.pdf,.md,.txt"></label>` : ''}
                  </div>
                `}
              </div>
              <div id="ch1UploadProgressHost"></div>
            </div>

            <div class="reportSectionFlat">
              <div class="reportFieldHead">
                <label for="analysisEditor" class="reportFieldLabel">核心摘要（选填）</label>
                <em id="analysisWordCount" class="reportFieldMeta">${analysisText.trim().length} 字${locked ? ' · 已封存' : ''}</em>
              </div>
              <textarea id="analysisEditor" class="reportSummaryTextarea" data-note="analysis" rows="3" placeholder="提炼核心发现与国内外对比结论（已上传完整报告时选填）…" ${locked ? 'readonly' : ''}>${clean(analysisText)}</textarea>
            </div>

            <div class="reportSectionFlat">
              <div class="reportFieldHead">
                <label for="reflectionEditor" class="reportFieldLabel">呈卷反思（选填）${locked ? '<span class="miniLockedSeal isPaper" aria-label="已封存">已封存</span>' : ''}</label>
                <em class="reportFieldMeta">${reflText.trim().length} 字</em>
              </div>
              <textarea id="reflectionEditor" class="reflInkArea isPaperRefl ${locked ? 'isLocked' : ''}" data-note="reflection" rows="4" placeholder="记录本卷研读收获、换算思考或待核查的统计口径问题…" ${locked ? 'readonly' : ''}>${clean(reflText)}</textarea>
            </div>

            <div class="reportSectionFlat">
              <div class="reportAiDeclBar isFlat" role="radiogroup" aria-label="AI 使用情况">
                <div class="reportAiDeclTitle">AI 使用情况（选填）</div>
                <div class="reportAiDeclOptions">
                  <label class="reportAiDeclOpt"><input type="radio" name="ch1AiDecl" value="independent" data-a="setAiDecl-independent" ${(s.aiDeclaration?.mode || 'independent') !== 'ai_assisted' ? 'checked' : ''} ${locked ? 'disabled' : ''}><span>独立完成（未使用 AI）</span></label>
                  <label class="reportAiDeclOpt"><input type="radio" name="ch1AiDecl" value="ai_assisted" data-a="setAiDecl-ai_assisted" ${s.aiDeclaration?.mode === 'ai_assisted' ? 'checked' : ''} ${locked ? 'disabled' : ''}><span>借助老猴子 / 外部 AI 辅助并已核查</span></label>
                </div>
              </div>
            </div>

            ${!locked && gateIsStaleLocal() ? `<div role="alert" style="margin-top:16px;padding:12px 16px;border:1px solid rgba(168,50,38,.4);background:rgba(168,50,38,.08);color:#7c2017;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:13px;"><span>检测到旧版门槛记录尚未在服务端核验计分，请重新完成 5 题门槛以补全 AI 评分。</span><button type="button" class="reportHeroBtn isPrimary" data-a="goGateFix">补测门槛</button></div>` : ''}

            <div class="reportSubmitFooter">
              <p id="reportInlineTip" class="reportInlineTip isPaperTip ${reportInlineTip ? 'isWarn' : ''}" role="status" aria-live="polite">${clean(reportInlineTip || (locked ? '本卷已正式呈卷，可在下方完成 15% 自评或展开回顾长卷。' : (canSubmit ? '报告材料已就绪，点击右侧按钮正式呈卷。' : (!allReady ? `前置环节尚缺（${readyCount}/5），补齐后可呈卷。` : '请上传专题报告或填写核心摘要后呈卷。'))))}</p>
              <div class="reportActionRow">
                ${locked
                  ? act('toEnd', '<span>回顾长卷</span><span class="inkArrow" aria-hidden="true">→</span>', 'btnInkD reportSubmitBtn isCinnabar armed')
                  : act('submit', '<span>正式呈卷</span><span class="inkArrow" aria-hidden="true">→</span>', 'btnInkD reportSubmitBtn isCinnabar ' + (canSubmit ? 'armed' : 'dormant'), !allReady, 'id="submitReportBtn"')}
              </div>
              ${locked ? ch1SelfEvalReminderHtml() : `<aside class="daoan-self-eval-reminder is-paper is-presubmit" data-self-eval-chapter="1" role="region" aria-label="卷一本卷自评提示">
                <div class="dser-copy">
                  <span class="dser-tag">章末自评 · 占总评 15%</span>
                  <strong>正式呈卷后将自动弹出本卷自评窗口</strong>
                  <p>提交专题报告后可当场按官方 15% 量表完成自评，并与「修养 → 四方评价与画像」实时双向同步。</p>
                </div>
              </aside>`}
            </div>
          ` : reportTraceHtml()}
        </div>
        <div class="scrollFade bottom" aria-hidden="true"></div>
        <button type="button" class="scrollMoreHint isHidden" id="reportScrollMoreHint" data-a="reportScrollMore" aria-label="下滑阅览余卷">↓ 下滑阅览余卷</button>
      </div>
    </section>
  </div>`;
}

/* ========== 08. 终幕·互动回顾长卷（未呈卷半卷拦截 + 正式呈卷 43 国真实格局权威复盘） ========== */
function endStageDetailHtml(stageKey) {
  const c = own();
  switch (stageKey) {
    case 'lot':
      return `<span class="stageTraceTag">签 · 领国符</span><span class="stageTraceSep" aria-hidden="true">｜</span><span class="stageTraceText">本局研读 <strong>${clean(c.name)}（${clean(c.en)} · ${c.regionLabel}）</strong>，最新完整年 <strong>${c.latestYear}</strong>（${c.series.length} 个完整年卷），来源：${clean(c.sourceListText)}。</span>`;
    case 'proof': {
      const pw = s.proofWork?.[c.id];
      if (pw?.stampedAt) {
        return `<span class="stageTraceTag">译 · 译云印</span><span class="stageTraceSep" aria-hidden="true">｜</span><span class="stageTraceText">走势归纳：<strong>${clean(pw.trendStart || '—')} → ${clean(pw.trendEnd || '—')}（${clean(trendDirLabel(pw.trendDir))}）</strong>；查阅原件 ${getOpenedDocCount()} 份 · 老猴子对话 ${getMonkeyTurnCount()} 次。</span>`;
      }
      const fields = c.proofFields;
      const p = s.proof[c.id] || {};
      const lines = fields.map((f, i) => `${f.name}：${p[i] ? clean(p[i].text) : '待核'}`).join(' · ');
      return `<span class="stageTraceTag">译 · 译云印</span><span class="stageTraceSep" aria-hidden="true">｜</span><span class="stageTraceText">实证落印（${lines}）；老猴子对话 ${getMonkeyTurnCount()} 次。</span>`;
    }
    case 'scale':
      return `<span class="stageTraceTag">衡 · 归一尺</span><span class="stageTraceSep" aria-hidden="true">｜</span><span class="stageTraceText">原答 <strong>${clean(originalText())}</strong> ｜ 本国实证参考 <strong>${clean(ownRefText(c))}</strong>（称衡 ${s.weighings.length} 次）。</span>`;
    case 'sit': {
      const topLow = GLOBAL_43_STATS.lowestRates[0];
      return `<span class="stageTraceTag">香 · 静思香</span><span class="stageTraceSep" aria-hidden="true">｜</span><span class="stageTraceText">${s.skip ? '快速试玩' : meditationDurationLabel()}封签 · 预判 <strong>${clean(predictionLabel(s.prediction))}</strong>（实证最低梯队集中于欧洲，如 ${topLow ? `${topLow.name} ${topLow.ratePop.raw}` : '挪威 2.0'}）。</span>`;
    }
    case 'atlas':
    default: {
      const names = s.cleared.map(id => C(id)?.name).filter(Boolean);
      const listTxt = names.length ? (names.slice(0, 8).join('、') + (names.length > 8 ? ` 等 ${names.length} 国` : '')) : '—';
      return `<span class="stageTraceTag">图 · 星图符</span><span class="stageTraceSep" aria-hidden="true">｜</span><span class="stageTraceText">43 国五洲星图点亮 <strong>${s.cleared.length} / ${COUNTRIES.length} 国</strong>（${clean(listTxt)}）。</span>`;
    }
  }
}

function ch1SelfEvalReminderHtml() {
  const st = (typeof parent !== 'undefined' && parent?.DaoanAssessmentUI?.getSelfEvalStatus)
    ? parent.DaoanAssessmentUI.getSelfEvalStatus(1, s.submissionId || '')
    : { submitted: false, submissionId: s.submissionId || '', score: null };
  const done = !!st.submitted;
  const scoreTxt = done && st.score != null ? ` · ${Number(st.score).toFixed(1)} 分` : '';
  return `<aside class="daoan-self-eval-reminder is-paper ${done ? 'is-done' : 'is-pending'}" data-self-eval-chapter="1" role="region" aria-label="卷一本卷自评">
    <div class="dser-copy">
      <span class="dser-tag">${done ? `已完成本卷自评${scoreTxt}` : '待完成本卷自评 · 占总评 15%'}</span>
      <strong>${done ? `本卷 15% 自评已归档锁定${scoreTxt}` : '本卷已呈卷 · 请当场完成本卷自评（占总评 15%）'}</strong>
      <p>${done ? '已实时同步至「修养 → 四方评价与画像」，可点击查看明细或前往查看四方总评。' : '点击右侧按钮直接在本页弹出官方 15% 自评窗，提交后与「修养」四方总评同步。'}</p>
    </div>
    <div class="dser-ops">
      <button type="button" class="dser-btn ${done ? 'is-secondary' : 'is-primary'}" data-a="openSelfEval">${done ? '查看本卷自评' : '完成本卷自评'}</button>
      <button type="button" class="dser-link" data-a="gotoXiuyangEval">去修养看四方评价 →</button>
    </div>
  </aside>`;
}

function endSummaryTabHtml(c, items, activeKey) {
  const clearedNames = s.cleared.map(id => C(id)?.name).filter(Boolean);
  const clearedTxt = clearedNames.length
    ? (clearedNames.slice(0, 8).join('、') + (clearedNames.length > 8 ? ` 等 ${clearedNames.length} 国` : ''))
    : '—';
  const ownFilled = s.id ? proofNoteFilledCount(s.id) : 0;
  const low1 = GLOBAL_43_STATS.lowestRates[0];
  const selfSt = (typeof parent !== 'undefined' && parent?.DaoanAssessmentUI?.getSelfEvalStatus)
    ? parent.DaoanAssessmentUI.getSelfEvalStatus(1, s.submissionId || '')
    : { submitted: false };
  return `<div class="endSummaryPane" id="endSummaryPane">
    ${ch1SelfEvalReminderHtml()}
    <div class="inkAxisWrap">
      <div class="inkAxisTrack" role="tablist" aria-label="五境水墨印记轴">
        ${items.map((it, idx) => {
          const isAct = it.key === activeKey;
          return `${idx > 0 ? '<span class="inkAxisArrow" aria-hidden="true">→</span>' : ''}
            <button type="button" class="inkSealNode ${isAct ? 'active' : ''}" data-a="endStage-${it.key}" role="tab" aria-selected="${isAct}">
              <span class="inkSealGlyph">${it.glyph}</span>
              <span class="inkSealLabel">${it.name}</span>
            </button>`;
        }).join('')}
      </div>
      <div class="stageTracePanel" id="endStageTracePanel" role="tabpanel">
        ${endStageDetailHtml(activeKey)}
      </div>
    </div>

    <div class="endSummaryGrid" aria-label="本关结案四组铭文">
      <div class="endInscItem">
        <span class="endInscLabel">本人研读国与 43 国星图</span>
        <div class="endInscMain"><strong>${clean(c.name)}（${clean(c.en)}）</strong><em>星图 ${s.cleared.length} / ${COUNTRIES.length} 国</em></div>
        <p class="endInscSub">已点亮：${clean(clearedTxt)} · 近十年译证归纳 ${ownFilled} / 3 项</p>
      </div>
      <div class="endInscItem">
        <span class="endInscLabel">归一原答与本国实证参考</span>
        <div class="endInscMain"><strong class="isAccent">${clean(originalText())}</strong></div>
        <p class="endInscSub">原件实证参考：<b>${clean(ownRefText(c))}</b> ${pdfDirectLink(c.deathsEvidence, `p.${c.deathsEvidence.page} ↗`)}</p>
      </div>
      <div class="endInscItem">
        <span class="endInscLabel">打坐预判 vs 43 国实证格局</span>
        <div class="endInscMain"><strong>预判 ${clean(predictionLabel(s.prediction))}</strong><span class="inscVs">vs</span><b>低率标杆：欧洲（如${low1 ? `${low1.name} ${low1.ratePop.raw}` : '挪威 2.0'}）</b></div>
        <p class="endInscSub">完整 43 国榜单与近十年趋势对照请切至「43国实证复盘」查看</p>
      </div>
      <div class="endInscItem">
        <span class="endInscLabel">四方评价与正式自评</span>
        <div class="endInscMain"><strong>呈卷反思已封存</strong><em>${selfSt.submitted ? '15% 自评已完成并锁定' : '待完成 15% 量表自评'}</em></div>
        <p class="endInscSub">${selfSt.submitted ? '本卷 15% 自评已锁定，可随时点击上方按钮查看四方总评与画像。' : '请点击上方「完成本卷自评」当场提交 15% 官方量表自评，并与「修养」实时同步。'}</p>
      </div>
    </div>
  </div>`;
}

function endSealedReportTabHtml(c) {
  const analysisExcerpt = (s.notes.analysis || '').trim();
  const reflectionExcerpt = (s.notes.reflection || '').trim();
  const fileExt = s.file ? fileFormatBadge(s.file.name) : '';
  const fileSz = s.file ? formatFileSize(s.file.size) : '';
  return `<section class="endReportPane" id="endSealedReport" aria-label="封存项目专题报告与自评反思">
    <div class="endReportMeta">
      <span>封存档案 · <b>${clean(c.name)}（${clean(c.en)}）</b></span>
      <span>${s.file ? `专题报告：<b>[${clean(fileExt)}] ${clean(s.file.name)}${fileSz ? `（${fileSz}）` : ''}</b>` : `核心摘要直封 · 共 ${analysisExcerpt.length} 字`}</span>
    </div>
    ${s.file ? `
      <div class="endFileBanner">
        <span class="reportFileBadge is-${clean(fileExt.toLowerCase())}">${clean(fileExt)}</span>
        <div class="endFileBannerText">
          <b>${clean(s.file.name)}</b>
          <small>${fileSz ? `${fileSz} · ` : ''}完整项目专题报告已随本卷正式封存</small>
        </div>
        ${(s.file.downloadUrl || s.file.data || sessionFileBlobUrl) ? act('file', '下载专题报告', 'reportHeroBtn isPrimary') : ''}
      </div>
    ` : ''}
    <article class="endReportArticle">
      <h4>报告核心摘要</h4>
      <p class="endReportBodyText">${clean(analysisExcerpt || (s.file ? '（已提交完整项目专题报告原件，摘要栏选填留白）' : '（未填写分析结论）'))}</p>
    </article>
    <article class="endReportReflection">
      <div class="endReflHead">
        <h4>已封存呈卷反思</h4>
        <span class="endLockedBadge">呈卷反思已封存 · 正式 15% 自评见修养页</span>
      </div>
      <p class="endReportBodyText">${clean(reflectionExcerpt || '（未填写自评反思）')}</p>
    </article>
  </section>`;
}

function proofReviewReason(fieldIdx, rec, c) {
  const pf = c.proofFields[fieldIdx];
  if (!pf) return '';
  if (!rec) return `该项尚未摘取；真实原件参考值为「${pf.tokenText}」（${pf.evidence.filename} p.${pf.evidence.page}）。`;
  if (rec.i === fieldIdx) {
    return `准确核验了原件中的「${pf.name}」（来源：${pf.evidence.filename} p.${pf.evidence.page}）。`;
  }
  const pickedTok = c.proofTokens[rec.i];
  return `原摘为「${rec.text}」（${pickedTok?.explain || '原件其他字段'}）；本项「${pf.name}」对应真实原件「${pf.tokenText}」。`;
}

function answerReviewHtml(c) {
  if (!c) return '';
  const fields = c.proofFields;
  const p = s.proof[c.id] || {};
  const pw = s.proofWork?.[c.id] || null;
  const sw = s.scaleWork || {};
  const conv = c.conversion;
  const w = chosenWeigh();
  const predOk = s.prediction === GLOBAL_43_STATS.lowestRegionKey;

  // 判断学生亲手换算值与原件标准值的吻合度（仅呈卷后在此处揭晓！）
  const studentCalcVal = Number(String(w?.calcInput ?? sw.calcInput ?? '').trim().replace(/,/g, ''));
  const hasStudentCalc = String(w?.calcInput ?? sw.calcInput ?? '').trim() !== '' && Number.isFinite(studentCalcVal);
  const expVal = conv ? Number(conv.expectedValue) : null;
  const tol = expVal !== null ? Math.max(0.35, Math.abs(expVal) * 0.05) : 0.35;
  const calcFit = hasStudentCalc && expVal !== null && Math.abs(studentCalcVal - expVal) <= tol;
  const metricFit = sw.selectedMetric === 'pop100k';
  const expectedTrendKey = !c.change10y ? 'flat' : (c.change10y.pct <= -8 ? 'down' : c.change10y.pct >= 8 ? 'up' : 'flat');
  const trendDirFit = pw?.trendDir && (pw.trendDir === expectedTrendKey || (expectedTrendKey === 'down' && pw.trendDir === 'rebound'));

  const topDeathsHtml = GLOBAL_43_STATS.topDeaths.map(x =>
    `<li><b>${clean(x.name)}</b> <em>${num(x.deaths)} 人</em> <small>(${x.latestYear} · ${clean(x.deathsEvidence.sourceType)} p.${x.deathsEvidence.page})</small> ${pdfDirectLink(x.deathsEvidence, '原页 ↗')}</li>`
  ).join('');

  const lowRatesHtml = GLOBAL_43_STATS.lowestRates.map(x =>
    `<li><b>${clean(x.name)}</b>（${x.regionLabel}） <em>${clean(x.ratePop.raw)}</em> <small>人/10万人 (${x.ratePop.year} · ${clean(x.ratePop.evidence.sourceType)} p.${x.ratePop.evidence.page})</small> ${pdfDirectLink(x.ratePop.evidence, '原页 ↗')}</li>`
  ).join('');

  const highRatesHtml = GLOBAL_43_STATS.highestRates.map(x =>
    `<li><b>${clean(x.name)}</b>（${x.regionLabel}） <em>${clean(x.ratePop.raw)}</em> <small>人/10万人 (${x.ratePop.year} · ${clean(x.ratePop.evidence.sourceType)} p.${x.ratePop.evidence.page})</small> ${pdfDirectLink(x.ratePop.evidence, '原页 ↗')}</li>`
  ).join('');

  const dropsHtml = GLOBAL_43_STATS.topDrops.map(x =>
    `<li><b>${clean(x.name)}</b> <em>${x.change10y.pct}%</em> <small>(${x.change10y.fromYear}年 ${num(x.change10y.fromVal)} → ${x.change10y.toYear}年 ${num(x.change10y.toVal)} · ${clean(x.deathsEvidence.sourceType)} p.${x.deathsEvidence.page})</small></li>`
  ).join('');

  const reboundsHtml = (GLOBAL_43_STATS.topRebounds || []).slice(0, 4).map(x =>
    `<li><b>${clean(x.name)}</b> <em>+${x.change10y.pct}%</em> <small>(${x.change10y.fromYear}年 ${num(x.change10y.fromVal)} → ${x.change10y.toYear}年 ${num(x.change10y.toVal)})</small></li>`
  ).join('');

  const firstPt = c.series[0];
  const refTrendSummary = c.change10y
    ? `${c.change10y.fromYear} 年 ${num(c.change10y.fromVal)} 人 → ${c.change10y.toYear} 年 ${num(c.change10y.toVal)} 人（累计 ${c.change10y.pct > 0 ? '+' : ''}${c.change10y.pct}%）`
    : `${c.latestYear} 年 ${num(c.deaths)} 人`;
  const refFactsSummary = (c.facts || []).slice(0, 2).map(f => `${f.label}（${f.year}）：${f.summaryZh || f.evidence.quote.slice(0, 90)}`).join('；') || c.coverageNote;

  return `<section class="endAnswerReview" id="endAnswerReview" aria-label="43 国真实原典权威复盘">
    <div class="ansLeadBar">
      <span class="ansLeadDesc">正式呈卷后统一复盘：你的原答 vs 46 份真实国际原典与标准算式（零估算）</span>
      <span class="ansLeadLegend"><span class="ansTag isFit">契合</span><span class="ansTag isCheck">可复核</span></span>
    </div>

    <!-- ① 译云：本国近十年译证归纳对照 -->
    <div class="ansBlock">
      <div class="ansBlockHead">
        <span class="ansNum">①</span>
        <h4>一 · 译云：${clean(c.name)}近十年译证归纳对照（${firstPt?.year || c.latestYear}–${c.latestYear}）</h4>
      </div>
      ${pw?.stampedAt ? `
        <div class="ansProofTable" role="list">
          <div class="ansProofHead" aria-hidden="true">
            <span>整理维度</span>
            <span>你的归纳原答</span>
            <span>原件实证参考</span>
            <span>对照</span>
          </div>
          <div class="ansProofRow" role="listitem">
            <div class="ansProofMain">
              <span class="ansField">近十年现状与趋势</span>
              <span class="ansColVal ${trendDirFit ? 'valFit' : 'valCheck'}"><small class="ansMobLbl">你的原答：</small>${clean(pw.trendStart || '—')} → ${clean(pw.trendEnd || '—')}（${clean(trendDirLabel(pw.trendDir))}）${pw.trendSource ? `<br><small>来源注记：${clean(pw.trendSource)}</small>` : ''}</span>
              <span class="ansColRef valRef"><small class="ansMobLbl">原件实证：</small>${clean(refTrendSummary)} ${pdfDirectLink(c.deathsEvidence, `p.${c.deathsEvidence.page} ↗`)}</span>
              <span class="ansTag ${trendDirFit ? 'isFit' : 'isCheck'}">${trendDirFit ? '契合' : '可复核'}</span>
            </div>
            ${c.h1_2023 ? `<p class="ansNote">另须注意：ITF 2023 p.${c.h1_2023.evidence.page} 披露的 2023 上半年暂定数 ${num(c.h1_2023.value)} 人仅涵盖前 6 个月，不可当作全年终值连线。</p>` : ''}
          </div>
          <div class="ansProofRow" role="listitem">
            <div class="ansProofMain">
              <span class="ansField">统计口径与定义</span>
              <span class="ansColVal"><small class="ansMobLbl">你的笔记：</small>${clean(pw.scopeNote || '未填写')}</span>
              <span class="ansColRef valRef"><small class="ansMobLbl">原件口径：</small>${clean(c.scopeMeta.label)}</span>
              <span class="ansTag isFit">已留痕</span>
            </div>
            <p class="ansNote">${clean(c.scopeMeta.boundaryDesc)}</p>
          </div>
          <div class="ansProofRow" role="listitem">
            <div class="ansProofMain">
              <span class="ansField">突出事故特点</span>
              <span class="ansColVal"><small class="ansMobLbl">你的归纳：</small>${clean(pw.featuresNote || '未填写')}</span>
              <span class="ansColRef valRef"><small class="ansMobLbl">原件特征：</small>${clean(refFactsSummary)}</span>
              <span class="ansTag isFit">已留痕</span>
            </div>
          </div>
        </div>
      ` : `
        <div class="ansProofTable" role="list">
          <div class="ansProofHead" aria-hidden="true">
            <span>实有核验项（旧档兼容）</span>
            <span>你的原答</span>
            <span>原件实证值</span>
            <span>状态</span>
          </div>
          ${fields.map((pf, i) => {
            const rec = p[i];
            const isFit = !!(rec && rec.i === i);
            return `<div class="ansProofRow" role="listitem">
              <div class="ansProofMain">
                <span class="ansField">${clean(pf.name)}</span>
                <span class="ansColVal ${isFit ? 'valFit' : 'valCheck'}"><small class="ansMobLbl">你的原答：</small>${rec ? clean(rec.text) : '未摘取'}</span>
                <span class="ansColRef valRef"><small class="ansMobLbl">原件实证：</small>${clean(pf.tokenText)} ${pdfDirectLink(pf.evidence, `p.${pf.evidence.page} ↗`)}</span>
                <span class="ansTag ${isFit ? 'isFit' : 'isCheck'}">${isFit ? '契合' : '可复核'}</span>
              </div>
              <p class="ansNote">${clean(proofReviewReason(i, rec, c))}</p>
            </div>`;
          }).join('')}
        </div>
      `}
    </div>

    <!-- ② 归一：亲手换算公式真值核对 & 四大统计指标定义全解析 -->
    <div class="ansBlock">
      <div class="ansBlockHead">
        <span class="ansNum">②</span>
        <h4>二 · 归一：亲手换算公式核对与四大统计指标定义全解析</h4>
      </div>
      ${conv ? `
        <div class="ansRow">
          <div class="ansRowTop">
            <span class="ansField">亲手换算核对</span>
            <div class="ansPair">
              <div class="ansCell">
                <small>你的亲手换算原答（原样保留）</small>
                <b class="${calcFit ? 'valFit' : 'valCheck'}">${hasStudentCalc ? `${clean(w?.calcInput ?? sw.calcInput)} ${clean(conv.targetUnit)}` : clean(originalText())}</b>
                <span class="ansFormula">${sw.numInput || sw.denInput ? `你的列式：分子 ${clean(sw.numInput || '—')} / 分母 ${clean(sw.denInput || '—')}` : `共称衡 ${s.weighings.length} 次`}</span>
              </div>
              <span class="ansVs" aria-hidden="true">核对</span>
              <div class="ansCell">
                <small>原件标准换算算式与真值</small>
                <strong class="valRef">${conv.expectedValue.toFixed(2)} ${clean(conv.targetUnit)}</strong>
                <span class="ansFormula">${clean(conv.formulaText)}：${clean(conv.numerator.raw)} ${conv.mode === 'rate_to_million' ? '×' : '÷'} ${clean(conv.denominator.raw)}${conv.multiplier > 1 && conv.mode !== 'rate_to_million' ? ' × ' + num(conv.multiplier) : ''} = ${conv.expectedValue.toFixed(2)} ${pdfDirectLink({ href: conv.href, page: conv.page }, `原页 p.${conv.page} ↗`)}</span>
              </div>
            </div>
            <span class="ansTag ${calcFit ? 'isFit' : 'isCheck'}">${calcFit ? '契合' : '可复核'}</span>
          </div>
          <p class="ansNote">原件同表参考值：<b>${clean(String(conv.reportedRate))}</b>。${clean(conv.disclosure)}</p>
        </div>
      ` : ''}

      ${Object.keys(sw.defMatches || {}).length > 0 ? `
      <div class="ansRow">
        <div class="ansRowTop">
          <span class="ansField">跨国指标选取</span>
          <div class="ansPair">
            <div class="ansCell">
              <small>你的选择（旧档记录）</small>
              <b class="${metricFit ? 'valFit' : 'valCheck'}">${clean(indicatorLabel(sw.selectedMetric || w?.metric))}</b>
              <span class="ansFormula">三项定义匹配：${INDICATOR_MATCH_QS.map(q => `${q.title.slice(0, 4)}→${sw.defMatches?.[q.key] === q.expected ? '✓' : '可复核'}`).join(' · ')}</span>
            </div>
            <span class="ansVs" aria-hidden="true">解析</span>
            <div class="ansCell">
              <small>跨国横向对比通用首选</small>
              <strong class="valRef">每十万人口死亡率（人 / 10 万人）</strong>
              <span class="ansFormula">数据覆盖度最高（42/43 国可直接对比），消除人口体量干扰</span>
            </div>
          </div>
          <span class="ansTag ${metricFit ? 'isFit' : 'isCheck'}">${metricFit ? '契合' : '可复核'}</span>
        </div>
      </div>` : ''}

      <div class="ansIndDefGrid" aria-label="四大事故统计指标定义全解析">
        ${CORE_INDICATORS.map(ind => `<div class="ansIndDefCard ${ind.isCrossCountryStandard ? 'isStd' : ''}">
          <div class="ansIndDefTop"><b>${clean(ind.title)}</b><span>${clean(ind.badge)}</span></div>
          <div class="ansIndFormula">算式：${clean(ind.formula)}</div>
          <p>${clean(ind.focus)}</p>
        </div>`).join('')}
      </div>
    </div>

    <!-- ③ 全球 43 国真实格局与近十年趋势榜单复盘 -->
    <div class="ansBlock">
      <div class="ansBlockHead">
        <span class="ansNum">③</span>
        <h4>全球 43 国真实格局与近十年趋势榜单 · 打坐预判呼应</h4>
      </div>
      <div class="ansRow">
        <div class="ansRowTop">
          <span class="ansField">打坐预判呼应</span>
          <div class="ansPair">
            <div class="ansCell">
              <small>你的打坐预判</small>
              <b class="${predOk ? 'valFit' : 'valCheck'}">${clean(predictionLabel(s.prediction))}</b>
              <span class="ansFormula">预判理由：${clean((s.notes.reason || '—').slice(0, 48))}</span>
            </div>
            <span class="ansVs" aria-hidden="true">对照</span>
            <div class="ansCell">
              <small>43 国真实底库格局</small>
              <strong class="valRef">低率标杆集中于欧洲（2.0–2.9 人/十万人）</strong>
              <span class="ansFormula">高总量国与高人均风险国并非同一组国家；多国近十年降幅超 40%，亦有部分国家反弹</span>
            </div>
          </div>
          <span class="ansTag ${predOk ? 'isFit' : 'isCheck'}">${predOk ? '契合' : '可复核'}</span>
        </div>
      </div>

      <div class="globalReviewGrid">
        <div class="globalReviewCol">
          <h5>最新完整年死亡总量 Top 5（43 国）</h5>
          <ol>${topDeathsHtml}</ol>
        </div>
        <div class="globalReviewCol">
          <h5>每十万人口死亡率 · 低值标杆 Top 5</h5>
          <ol>${lowRatesHtml}</ol>
        </div>
        <div class="globalReviewCol">
          <h5>每十万人口死亡率 · 高值典型 Top 5</h5>
          <ol>${highRatesHtml}</ol>
        </div>
        <div class="globalReviewCol">
          <h5>近十年完整年降幅代表 Top 5（与反弹对照）</h5>
          <ol>${dropsHtml}</ol>
          ${reboundsHtml ? `<div class="reboundMiniList"><span>近十年反弹典型：</span><ul>${reboundsHtml}</ul></div>` : ''}
        </div>
      </div>

      <div class="ansChinaNote">
        <div class="ansChinaHead">
          <span class="ansChinaBadge">跨国口径与国内外对比提示</span>
        </div>
        <p>1. <b>跨国口径红线</b>：引用数据时务必注明年份、30 日死亡定义、地域口径（如英国 GB vs UK、法国本土 vs 含海外）及区分 2023 上半年暂定值与全年终值。<br>
        2. <b>国内数据提示</b>：中国（国内）的交通事故数据请自行检索权威资料补充完成国内外对比，本平台仅展示已提供附件资料中涵盖的国家数据。</p>
      </div>
    </div>
  </section>`;
}

function endView() {
  const items = talismanList();
  // 硬红线：未正式呈卷前，严禁出现通关祝词、通关大印、根器点亮态与卷二入口！
  if (!s.done) {
    return `<section class="endScrollStage">
      <div class="scrollFrame halfPreview">
        <div class="scrollRoller"></div>
        <div class="scrollPaper">
          <div class="scrollHead">
            <div>
              <div class="kicker">终幕预览 · 尚未钤印呈卷</div>
              <h2>画卷半卷 · 待补全并呈卷</h2>
            </div>
          </div>
          <p class="halfIntro">当前尚未完成正式个人呈卷，仅回放已有修习留痕。完成五符、附笺与自评并钤印呈卷后，方可展开 43 国真实格局复盘长卷。</p>
          <ul class="halfStageList">
            ${items.map(it => `<li class="${it.ok ? 'isOk' : 'isMissing'}">
              <span class="halfGlyph">${it.glyph}</span>
              <div><b>${it.name}</b><small>${clean(it.detail)}</small></div>
              <em>${it.ok ? '已入匣' : '待补齐'}</em>
            </li>`).join('')}
          </ul>
          <div class="scrollActions">
            ${act('backSubmit', '<span>返回补全并呈卷</span><span class="inkArrow" aria-hidden="true">→</span>', 'btnInkD armed')}
          </div>
        </div>
        <div class="scrollRoller"></div>
      </div>
    </section>`;
  }

  const c = own();
  const activeKey = items.some(x => x.key === endActiveStage) ? endActiveStage : 'lot';
  const curTab = ['summary', 'answers', 'report'].includes(endScrollTab) ? endScrollTab : 'summary';
  const tabDefs = [
    { key: 'summary', label: '本关结案' },
    { key: 'answers', label: '43国实证复盘' },
    { key: 'report', label: '封存报告' }
  ];
  const tabBodyHtml = curTab === 'summary'
    ? endSummaryTabHtml(c, items, activeKey)
    : curTab === 'answers'
      ? answerReviewHtml(c)
      : endSealedReportTabHtml(c);

  return `<section class="endScrollStage">
    <div class="scrollFrame unrolling endLockedScroll">
      <div class="scrollRoller"></div>
      <div class="scrollPaper endScrollPaper">
        <header class="endScrollHead">
          <div class="endTitleWrap">
            <div class="kicker">卷一结案 · 43 国实证个人封存档案${s.skip ? '（快速试玩）' : ''}</div>
            <h2>五洲散云，恭喜你完成本关挑战 · 成绩待评</h2>
          </div>
          <div class="victoryEmblems">
            <div class="rootOrgan" title="第一境根器已点亮">
              <svg viewBox="0 0 44 44" aria-hidden="true">
                <circle cx="22" cy="22" r="19" fill="#18322e" stroke="#f6d587" stroke-width="1.8"/>
                <path d="M6 22 Q22 9 38 22 Q22 35 6 22 Z" fill="none" stroke="#ffdf8e" stroke-width="1.8"/>
                <circle cx="22" cy="22" r="5.5" fill="#f7ca62"/>
                <circle cx="22" cy="22" r="2.2" fill="#23180c"/>
              </svg>
              <span><b>眼看喜 · 已点亮</b><small>第一境根器</small></span>
            </div>
            <div class="bigCinnabarSeal" aria-label="通关印信：五洲散云">五洲<br>散云</div>
          </div>
        </header>

        <nav class="endScrollTabs" role="tablist" aria-label="回顾长卷古籍折签">
          ${tabDefs.map(tb => `<button type="button" class="endScrollTab ${curTab === tb.key ? 'active' : ''}" data-a="endTab-${tb.key}" role="tab" aria-selected="${curTab === tb.key}">${tb.label}</button>`).join('')}
        </nav>

        <div class="scrollProgressTrack endProgTrack" id="endProgressTrack" aria-hidden="true">
          <span class="scrollProgressFill" id="endProgressFill"></span>
        </div>

        <div class="scrollViewport endScrollViewport" id="endScrollViewport">
          <div class="scrollFade top" aria-hidden="true"></div>
          <div class="scrollBody endScrollBody isTab-${curTab}" id="endScrollBody" tabindex="0" aria-label="通关回顾长卷正文">
            ${tabBodyHtml}
          </div>
          <div class="scrollFade bottom" aria-hidden="true"></div>
          <button type="button" class="scrollMoreHint isHidden" id="endScrollMoreHint" data-a="endScrollMore" aria-label="下滑阅览余卷">↓ 下滑阅览余卷</button>
        </div>

        <footer class="endScrollFoot">
          <div class="endFootLinks">
            ${act(s.file ? 'file' : 'exportTxt', '下载个人卷宗', 'link')}
            ${act('restart', '另开新卷', 'link')}
          </div>
          ${act('nextChapter', '<span>前往卷二 · 守望归途</span><span class="inkArrow" aria-hidden="true">→</span>', 'btnInkD endNextBtn armed')}
        </footer>
      </div>
      <div class="scrollRoller"></div>
    </div>
  </section>`;
}

/* ========== 卷宗文本与导出 ========== */
function proofText(id) {
  const c = C(id);
  if (!c) return '';
  const p = s.proof[id] || {};
  return `${c.name}（${c.en} · ${c.latestYear}）· 来源：${c.deathsEvidence.filename} p.${c.deathsEvidence.page}\n`
    + c.proofFields.map((f, i) => {
      const v = p[i];
      return v ? `${f.name}：${v.text}（已摘）` : `${f.name}：待摘`;
    }).join('\n');
}

function dossier() {
  const c = own();
  const student = STAGE_HOST.owner();
  const ansReviewLines = (s.done && c) ? [
    '',
    '【43 国真实原典权威复盘（呈卷后解锁）】',
    ...c.proofFields.map((f, i) => {
      const rec = s.proof[c.id]?.[i];
      const st = rec && rec.i === i ? '契合' : '可复核';
      return `${f.name}：原答「${rec ? rec.text : '未摘取'}」 vs 原件「${f.tokenText}」[${st}]（${f.evidence.filename} p.${f.evidence.page}）`;
    }),
    `最新完整年死亡总量 Top 5：${GLOBAL_43_STATS.topDeaths.map(x => `${x.name} ${num(x.deaths)} (${x.latestYear})`).join('、')}`,
    `每十万人口死亡率低值标杆 Top 5：${GLOBAL_43_STATS.lowestRates.map(x => `${x.name} ${x.ratePop.raw} (${x.ratePop.year})`).join('、')}`
  ] : [];
  return [
    '道安天命人 · 卷一 五洲观澜（43 国真实国际原典版）个人分析卷宗',
    `${student.className} · ${student.name}`,
    '数据来源：46 份真实国际官方与跨国年报（涵盖 43 国近十年实证数据）',
    c ? `本人研读国：${c.name}（${c.en} · ${c.regionLabel} · 最新完整年 ${c.latestYear}）` : '尚未领签',
    `本人归一原答（未覆盖）：${originalText()}`,
    ...(s.done && c ? [`本国实证参考：${ownRefText(c)}`] : []),
    `43 国五洲星图进度：${s.cleared.length} / ${COUNTRIES.length} 国（已点亮：${s.cleared.map(id => C(id)?.name).filter(Boolean).join('、') || '无'}）`,
    `人机留痕区分：${aiSummaryText()}`,
    '',
    '【个人专题分析结论】',
    s.notes.analysis || '（待填写）',
    '',
    `【打坐静思记录 · ${s.sealed ? (s.skip ? '快速试玩跳过等待' : meditationDurationLabel()) : '未完成'}】`,
    '特点：' + (s.notes.what || '—'),
    '成因：' + (s.notes.why || '—'),
    '预判：' + predictionLabel(s.prediction) + ' ｜ 理由：' + (s.notes.reason || '—'),
    ...ansReviewLines,
    '',
    '【近十年译证归纳留痕】',
    ...(c && s.proofWork?.[c.id]?.stampedAt ? [
      `近十年走势：${s.proofWork[c.id].trendStart || '—'} → ${s.proofWork[c.id].trendEnd || '—'}（${trendDirLabel(s.proofWork[c.id].trendDir)}）｜来源：${s.proofWork[c.id].trendSource || '未填'}`,
      `统计口径与定义笔记：${s.proofWork[c.id].scopeNote || '—'}`,
      `本国突出事故特点归纳：${s.proofWork[c.id].featuresNote || '—'}`
    ] : Object.keys(s.proof).map(proofText).filter(Boolean)),
    '',
    '【呈卷反思（交卷锁定 · AI40% / 教师30% / 行业15% / 自评15% · 新量表评价另行归档）】',
    s.notes.reflection || '（待填写）',
    '',
    '【过程事件日志】',
    ...s.log.map(e => e.join('  '))
  ].join('\n');
}

function download(name, url) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function exportJson() {
  const record = { ...s, owner: STAGE_HOST.owner() };
  download('五洲观澜-43国实证卷宗.json', 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(record, null, 2)));
}

function notesComplete(...keys) {
  return keys.every(k => s.notes[k]?.trim());
}

function openTools() {
  const canSwitch = !s.done && !quiet();
  const groupHtml = REGION_META.filter(r => r.key !== 'all').map(rg => {
    const items = COUNTRIES.filter(c => c.region === rg.key);
    return `<optgroup label="${rg.label}（${items.length} 国）">${items.map(c => `<option value="${c.id}" ${s.id === c.id ? 'selected' : ''}>${clean(c.name)} (${c.latestYear} · ${num(c.deaths)}人)</option>`).join('')}</optgroup>`;
  }).join('');
  modal(title('卷一 · 五洲观澜', '辅助与试玩工具') + `<div class="toolset">
    ${!gatePassed()
      ? act('demoPassGate', '教师/演示快捷 · 直接通过 5 题资质门槛（解锁老猴子）', 'gold') + '<small>仅用于课堂演示快速跳过入关 5 题门槛，不影响普通学生规则。</small>'
      : '<small>卷一 5 题资质门槛已通过 · 老猴子（DeepSeek）三端权限已启封。</small>'}
    <small>打坐建议五分钟；独立完成必答内容即可提前火漆封签。</small>
    ${act('low', '低动效模式：' + (s.low ? '开' : '关'), 'plain')}
    ${canSwitch ? `<div class="demoSwitchGroup">
      <small>快捷切换研读国（覆盖全部 43 国真实原典）：</small>
      <div class="toolCountryRow">
        <select id="toolCountrySelect" aria-label="选择 43 国之一切换">${groupHtml}</select>
        ${act('toolSwitchCountry', '切换此国', 'plain')}
      </div>
    </div>` : ''}
    ${act('export', '导出完整个人卷宗（JSON）', 'link')}
    ${quiet() ? '' : act('restart', '另开新卷（重新游玩）…', 'link')}
    <p class="dim">本关 43 国逐年数据与原文摘录均源自「材料 · 典籍库」46 份附件原件 PDF；中国（国内）数据请自行检索权威资料补充完成国内外对比。</p>
  </div>`);
}

/* ========== 事件绑定 ========== */
$('#close').onclick = () => dlg.close();

// 记录实时光标位置，方便拾起青铜透雾镜瞬间贴合指针
document.addEventListener('pointermove', e => {
  lastPointer.x = e.clientX;
  lastPointer.y = e.clientY;
}, { passive: true });

// 键盘快捷键：抽签定格 Enter 直通译云；Esc 收起老猴子抽屉或地图抽屉
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && s.scene === 'draw' && s.id && !dlg.open && !drawLock) {
    const active = document.activeElement;
    if (!active || !active.closest('#topbar, dialog, #monkeyFloatRoot')) {
      e.preventDefault();
      SFX.play('scrollUnroll');
      resetProof(s.id);
      jump('proof', s.done ? null : '展卷译云');
      return;
    }
  }
  if ((e.key === 'Enter' || e.key === ' ') && s.scene === 'draw' && !s.id && !drawLock && document.activeElement?.id === 'tubeZone') {
    e.preventDefault();
    executeDrawLot();
    return;
  }
  if (e.key === 'Escape') {
    if (floatMonkeyOpen || monkeyGatePopOpen) {
      floatMonkeyOpen = false;
      monkeyGatePopOpen = false;
      syncFloatingMonkey();
      return;
    }
    if (atlasDrawer && s.scene === 'atlas') {
      atlasDrawer = '';
      SFX.play('tap', { freq: 350 });
      redraw();
      return;
    }
  }
  if ((e.key === 'Enter' || e.key === ' ') && s.scene === 'atlas' && document.activeElement?.closest('.mapSlot')) {
    e.preventDefault();
    document.activeElement.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return;
  }
});

window.addEventListener('resize', () => {
  if (s.scene === 'report') {
    autoSizeReportTextarea();
    syncReportScrollViewport();
  }
  if (s.scene === 'end' && s.done) {
    syncEndScrollViewport();
  }
}, { passive: true });

// 文本输入同步存档（已呈卷严格锁定；同步兼容中文输入法 compositionend 与 change）
function handleNoteSyncEvent(e) {
  if (s.done) return;
  const pk = e.target?.dataset?.pnote;
  if (pk && s.scene === 'proof') {
    const id = countryId || s.id;
    const pw = getProofWork(id);
    pw[pk] = e.target.value;
    syncProofReadyState();
    save();
    return;
  }
  const sk = e.target?.dataset?.snote;
  if (sk && s.scene === 'scale') {
    s.scaleWork = s.scaleWork || { selectedMetric: '', defMatches: {}, numInput: '', denInput: '', factorInput: '', calcInput: '', weighedAt: null };
    s.scaleWork[sk] = e.target.value;
    syncScaleCalcState();
    save();
    return;
  }
  const k = e.target?.dataset?.note;
  if (!k) return;
  if (['what', 'why', 'reason'].includes(k) && s.sealed) return;
  s.notes[k] = e.target.value;
  if (['what', 'why', 'reason'].includes(k)) syncSitSealBtn();
  if (k === 'analysis') {
    autoSizeReportTextarea();
    if (s.file?.made) {
      s.file = null;
      const strip = $('#reportAttachStrip');
      if (strip) {
        strip.classList.remove('hasFile');
        strip.innerHTML = reportAttachStripHtml(false, '正文已改 · 可重结 TXT');
      }
    }
    syncReportReadyState();
  }
  if (k === 'reflection') {
    syncReportReadyState();
  }
  save();
}
document.addEventListener('input', handleNoteSyncEvent);
document.addEventListener('toggle', e => {
  if (s.scene === 'scale' && e.target.isConnected && e.target.id === 'scaleTrend' && e.target.open && abacusOpen) {
    abacusOpen = false;
    $('#scaleAbacus').hidden = true;
    const toggle = $('.scaleAbacusToggle');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.textContent = '▸ 打开算盘辅助计算';
  }
}, true);
document.addEventListener('change', e => {
  if (e.target.id === 'proofDocument') selectProofDocument(e.target.value);
  else handleNoteSyncEvent(e);
});
document.addEventListener('compositionend', handleNoteSyncEvent);

// 项目专题报告上传（点击选择 + 拖拽上传，支持 .docx / .doc / .pdf，最大 200 MB）
document.addEventListener('change', e => {
  if (e.target.id !== 'file' || s.done) return;
  const f = e.target.files?.[0];
  if (!f) return;
  handleReportFile(f);
  e.target.value = '';
});
document.addEventListener('dragover', e => {
  const dz = e.target.closest?.('#reportDropzone');
  if (!dz || s.done) return;
  e.preventDefault();
  dz.classList.add('isDragOver');
});
document.addEventListener('dragleave', e => {
  const dz = e.target.closest?.('#reportDropzone');
  if (!dz) return;
  if (!dz.contains(e.relatedTarget)) dz.classList.remove('isDragOver');
});
document.addEventListener('drop', e => {
  const dz = e.target.closest?.('#reportDropzone');
  if (!dz || s.done) return;
  e.preventDefault();
  dz.classList.remove('isDragOver');
  const f = e.dataTransfer?.files?.[0];
  if (f) handleReportFile(f);
});

// ===== 实体交互手势：1) 按住/摇晃青铜云纹签筒（支持签筒本体与左侧方案 D 钮）；2) 天平拖拽 =====
function tubeMouthPos() {
  const live = Draw25D.getMouthScreenPos();
  if (live) return live;
  const tz = $('#tubeZone');
  if (tz) {
    const r = tz.getBoundingClientRect();
    return {
      x: r.left + r.width * 0.5,
      y: r.top + r.height * (window.innerWidth <= 760 ? 0.34 : 0.286)
    };
  }
  return { x: window.innerWidth * 0.5, y: window.innerHeight * 0.39 };
}

function stopTubeSparks() {
  clearInterval(tubeSparkTimer);
  tubeSparkTimer = null;
  cancelAnimationFrame(tubeChargeRaf);
  tubeChargeRaf = null;
}

function startTubeSparks() {
  stopTubeSparks();
  const emit = () => {
    const pos = tubeMouthPos();
    FX.emitTubeSparks(pos.x, pos.y, 7);
  };
  emit();
  tubeSparkTimer = setInterval(emit, 125);
}

function tickTubeCharge() {
  if (!tubeHold || tubeHold.fired) return;
  const elapsed = performance.now() - tubeHold.startTime;
  const pct = Math.min(1, Math.max(tubeHold.shakeDist / 78, elapsed / 580));
  const ring = $('.tubeChargeRing');
  if (ring) ring.style.setProperty('--charge', String(Math.round(252 * (1 - pct))));
  const db = $('#drawBtn');
  if (db) db.style.setProperty('--charge-pct', Math.round(pct * 100) + '%');
  if (pct >= 1) {
    tubeHold.fired = true;
    const holdRef = tubeHold;
    tubeHold = null;
    executeDrawLot(true);
    return;
  }
  tubeChargeRaf = requestAnimationFrame(tickTubeCharge);
}

main.addEventListener('pointerdown', e => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  if (quiet()) return;

  // D. 五洲海图拖拽平移（即使呈卷后也可自由平移浏览）
  if (s.scene === 'atlas' && s.sealed && e.target.closest('#atlasViewport') && !e.target.closest('.atlasZoomCtrl, .atlasDrawer')) {
    atlasPan = {
      id: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startSvg: clientToAtlasSvg(e.clientX, e.clientY),
      origTx: atlasCam.tx,
      origTy: atlasCam.ty,
      moved: false
    };
    return;
  }

  if (s.done) return;

  // A. 按住/摇晃古铜竹节签筒 或 左侧方案 D 摇筒主钮
  const tube = e.target.closest('#tubeZone, #drawBtn');
  if (tube && s.scene === 'draw' && !s.id && !drawLock) {
    tubeHold = { startX: e.clientX, lastX: e.clientX, shakeDist: 0, startTime: performance.now(), fired: false, id: e.pointerId };
    try { tube.setPointerCapture(e.pointerId); } catch (_) {}
    $('#tubeZone')?.classList.add('charging');
    document.body.classList.add('shaking');
    Draw25D.setShaking(true);
    SFX.play('bambooShake');
    startTubeSparks();
    if (!s.low) tubeChargeRaf = requestAnimationFrame(tickTubeCharge);
    return;
  }

  // C. 拖拽待嵌玉金拼片落入暗漆经纬线框海图凹槽
  const pieceEl = e.target.closest('.pieceCard[data-piece-id]');
  if (pieceEl && s.scene === 'atlas' && s.sealed) {
    const pid = pieceEl.dataset.pieceId;
    if (C(pid) && !s.cleared.includes(pid)) {
      puzzleDrag = {
        el: pieceEl,
        pid,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
        over: false,
        ghost: null,
        id: e.pointerId
      };
    }
  }
});

document.addEventListener('pointermove', e => {
  if (s.scene === 'draw' && !s.id) {
    Draw25D.setParallax(e.clientX, e.clientY);
  }
  if (tubeHold && e.pointerId === tubeHold.id && !tubeHold.fired) {
    const rawDx = e.clientX - tubeHold.lastX;
    const dx = Math.abs(rawDx);
    tubeHold.shakeDist += dx;
    tubeHold.lastX = e.clientX;
    Draw25D.impulse(rawDx);
    if (dx > 12) {
      SFX.play('bambooShake');
      const pos = tubeMouthPos();
      FX.emitTubeSparks(pos.x, pos.y, 7);
    }
    return;
  }

  if (atlasPan && e.pointerId === atlasPan.id) {
    const dist = Math.hypot(e.clientX - atlasPan.startClientX, e.clientY - atlasPan.startClientY);
    if (!atlasPan.moved && dist > 5) {
      atlasPan.moved = true;
      $('#atlasViewport')?.classList.add('panning');
    }
    if (atlasPan.moved) {
      const curSvg = clientToAtlasSvg(e.clientX, e.clientY);
      const dx = curSvg.x - atlasPan.startSvg.x;
      const dy = curSvg.y - atlasPan.startSvg.y;
      atlasCam = clampAtlasCam(atlasCam.scale, atlasPan.origTx + dx, atlasPan.origTy + dy);
      applyAtlasCam();
    }
    return;
  }

  if (puzzleDrag && e.pointerId === puzzleDrag.id) {
    const dist = Math.hypot(e.clientX - puzzleDrag.startX, e.clientY - puzzleDrag.startY);
    if (!puzzleDrag.moved && dist > 8) {
      puzzleDrag.moved = true;
      const isOwn = puzzleDrag.pid === s.id;
      const country = C(puzzleDrag.pid);
      if (!country) return;
      const iso = country.iso;
      const vb = PIECE_VBOX[puzzleDrag.pid] || '0 0 1000 420';
      const g = document.createElement('div');
      g.className = `puzzleDragGhost ${isOwn ? 'isOwn' : ''}`;
      g.innerHTML = `<svg viewBox="${vb}" width="46" height="40"><path d="${countryShapeD(iso)}" class="flyPath ${isOwn ? 'isOwn' : ''}"/></svg><span>${country.name}</span>`;
      document.body.appendChild(g);
      puzzleDrag.ghost = g;
      $(`#atlasMapSvg .mapSlot[data-slot="${puzzleDrag.pid}"]`)?.classList.add('dragTarget');
    }
    if (puzzleDrag.moved && puzzleDrag.ghost) {
      puzzleDrag.ghost.style.left = e.clientX + 'px';
      puzzleDrag.ghost.style.top = e.clientY + 'px';
      const mapEl = $('#atlasMapSvg');
      if (mapEl) {
        const r = mapEl.getBoundingClientRect();
        const over = e.clientX >= r.left - 16 && e.clientX <= r.right + 16 && e.clientY >= r.top - 16 && e.clientY <= r.bottom + 16;
        puzzleDrag.over = over;
        $(`#atlasMapSvg .mapSlot[data-slot="${puzzleDrag.pid}"]`)?.classList.toggle('dragHover', over);
      }
    }
  }
});

function clearPuzzleDrag() {
  if (!puzzleDrag) return null;
  const st = puzzleDrag;
  puzzleDrag = null;
  st.ghost?.remove();
  $(`#atlasMapSvg .mapSlot[data-slot="${st.pid}"]`)?.classList.remove('dragTarget', 'dragHover');
  return st;
}

document.addEventListener('pointercancel', e => {
  if (atlasPan && e.pointerId === atlasPan.id) {
    atlasPan = null;
    $('#atlasViewport')?.classList.remove('panning');
  }
  if (puzzleDrag && e.pointerId === puzzleDrag.id) clearPuzzleDrag();
});

document.addEventListener('pointerup', e => {
  if (atlasPan && e.pointerId === atlasPan.id) {
    const wasMoved = atlasPan.moved;
    atlasPan = null;
    $('#atlasViewport')?.classList.remove('panning');
    if (wasMoved) {
      suppressAtlasClickUntil = performance.now() + 260;
    }
    return;
  }

  if (tubeHold && e.pointerId === tubeHold.id) {
    const wasFired = tubeHold.fired;
    const heldMs = performance.now() - tubeHold.startTime;
    tubeHold = null;
    cancelAnimationFrame(tubeChargeRaf);
    tubeChargeRaf = null;
    if (!wasFired) {
      executeDrawLot(heldMs > 460);
    }
    return;
  }

  if (atlasPan && e.pointerId === atlasPan.id) {
    const dist = Math.hypot(e.clientX - atlasPan.startClientX, e.clientY - atlasPan.startClientY);
    if (!atlasPan.moved && dist > 5) {
      atlasPan.moved = true;
      $('#atlasViewport')?.classList.add('panning');
    }
    if (atlasPan.moved) {
      const curSvg = clientToAtlasSvg(e.clientX, e.clientY);
      const dx = curSvg.x - atlasPan.startSvg.x;
      const dy = curSvg.y - atlasPan.startSvg.y;
      atlasCam = clampAtlasCam(atlasCam.scale, atlasPan.origTx + dx, atlasPan.origTy + dy);
      applyAtlasCam();
    }
    return;
  }

  if (puzzleDrag && e.pointerId === puzzleDrag.id) {
    const dropRect = { left: e.clientX - 24, top: e.clientY - 20, width: 48, height: 40 };
    const st = clearPuzzleDrag();
    if (st && st.moved) {
      suppressAtlasClickUntil = performance.now() + 260;
      if (st.over) {
        if (st.pid === s.id) {
          lockCountryPiece(s.id, dropRect);
        } else {
          openAtlasDrawer(st.pid);
        }
      }
    }
  }
});

function executeDrawLot(alreadyShaken = false, pickedId = null) {
  if (s.id || drawLock) return;
  drawLock = true;
  pickerOpen = false;
  document.body.classList.add('shaking');
  $('#tubeZone')?.classList.add('charging');
  Draw25D.setShaking(true);
  if (!alreadyShaken) {
    SFX.play('bambooShake');
    startTubeSparks();
  }
  const game = s;
  const shakeWait = s.low ? 0 : (pickedId ? 140 : (alreadyShaken ? 120 : 480));
  setTimeout(() => {
    stopTubeSparks();
    if (game !== s || s.id) { Draw25D.setShaking(false); drawLock = false; return; }
    const landX = window.innerWidth * 0.5;
    const landY = window.innerWidth <= 760 ? window.innerHeight * 0.44 : window.innerHeight * 0.4;
    Draw25D.startEmerge(
      () => {
        if (game !== s || s.id) return;
        const mouth = tubeMouthPos();
        SFX.play('slipLaunch');
        FX.emitTubeSparks(mouth.x, mouth.y, 20);
        FX.launchSlipTrail(mouth.x, mouth.y, landX, landY);
      },
      () => {
        if (game !== s || s.id) { drawLock = false; return; }
        s.id = (pickedId && C(pickedId))
          ? pickedId
          : COUNTRIES[crypto.getRandomValues(new Uint32Array(1))[0] % COUNTRIES.length].id;
        slipFresh = true;
        save((pickedId ? '五洲自选开局 ' : '随机摇签 ') + own().name);
        paint();
        setTimeout(() => {
          if (game !== s || s.scene !== 'draw') return;
          SFX.play('cinnabarSeal');
          const sealEl = $('.slipSeal');
          if (sealEl) {
            const r = sealEl.getBoundingClientRect();
            FX.cinnabarBurst(r.left + r.width / 2, r.top + r.height / 2, 26);
          } else {
            FX.cinnabarBurst(landX, landY + 110, 24);
          }
          FX.shakeDesk();
        }, s.low ? 0 : 560);
        setTimeout(() => {
          slipFresh = false;
          drawLock = false;
        }, s.low ? 20 : 1120);
      }
    );
  }, shakeWait);
}

function placeScaleItem(kind, val, fromDrag = false) {
  if (s.done) return;
  if (kind === 'metric') s.metric = val;
  else s.den = val;

  clearTimeout(scaleDropTimer);
  lastScaleDrop = kind;
  scaleDropTimer = setTimeout(() => { lastScaleDrop = ''; }, 560);

  SFX.play(kind === 'metric' ? 'jadeDrop' : 'bronzeDrop');
  FX.bounceRightPan(kind === 'metric' ? 7.6 : 8.8);
  if (!s.low) {
    FX.goldBurst(window.innerWidth * 0.463, window.innerHeight * 0.585, 10);
  }

  if (s.metric && s.den) {
    performWeigh(true);
  } else {
    save();
    redraw(fromDrag ? (kind === 'metric' ? 'den-scope30' : 'unit-pop') : (kind === 'metric' ? 'unit-' + val : 'den-' + val));
    FX.setScaleTarget(-4.2, 3.6);
  }
}

function performWeigh(dropSoundPlayed = false) {
  if (!s.metric || !s.den || s.done) return;
  const c = own();
  const tab = getScopeTablets(c).find(x => x.key === s.den);
  const rd = getScaleReading(c, s.metric, s.den);
  const mObj = SCALE_METRICS[s.metric];
  const summary = `${mObj.title}：${rd.valueText}（${tab ? tab.title : s.den}）`;
  s.weighings.push({
    metric: s.metric,
    den: s.den,
    denLabel: tab ? tab.title : s.den,
    valueText: rd.valueText,
    summary,
    at: Date.now()
  });
  save('称衡 ' + summary);
  if (!dropSoundPlayed) SFX.play('bronzeDrop');
  setTimeout(() => SFX.play('balanceLevel'), 115);
  redraw('sit');
  FX.setScaleTarget(0, 7.2);
  if (!s.low) {
    FX.goldBurst(window.innerWidth * 0.294, window.innerHeight * 0.249, 24);
  }
}

/* ========== 全局点击分派 ========== */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  if (b.disabled) return;
  const dashIdx = b.dataset.a.indexOf('-');
  const a = dashIdx >= 0 ? b.dataset.a.slice(0, dashIdx) : b.dataset.a;
  const key = dashIdx >= 0 ? b.dataset.a.slice(dashIdx + 1) : '';

  // 全局工具与只读操作
  if (a === 'low') {
    s.low = !s.low;
    document.body.classList.toggle('low', s.low);
    openTools();
    save();
    return;
  }
  if (a === 'demoPassGate') {
    if (quiet()) return;
    const g = ensureGateState();
    g.passed = true;
    g.passedAt = Date.now();
    g.bypassed = false;
    g.demoBypass = true;
    g.wrongIndices = [];
    monkeyGatePopOpen = false;
    if (dlg.open) dlg.close();
    save('教师/演示快捷通过卷一资质门槛 · 解锁老猴子');
    SFX.play('cinnabarSeal');
    paint();
    toast('演示快捷已开启：卷一资质门槛已过，老猴子法器（DeepSeek）已启封。');
    return;
  }
  if (a === 'toolSwitchCountry' || a === 'demoCountry') {
    const targetId = a === 'toolSwitchCountry' ? $('#toolCountrySelect')?.value : key;
    if (s.done || quiet() || !C(targetId)) return;
    stopTubeSparks();
    Draw25D.resetSticks();
    drawLock = false;
    pickerOpen = false;
    const keepMute = s.mute, keepLow = s.low;
    const baseNext = fresh();
    baseNext.gate.passed = true;
    baseNext.gate.passedAt = s.gate?.passedAt || Date.now();
    baseNext.gate.demoBypass = !s.gate?.passed;
    s = { ...baseNext, mute: keepMute, low: keepLow, id: targetId, scene: 'draw' };
    countryId = targetId; activeProofDocId = ''; abacusOpen = false; abacusExpr = ''; abacusResult = ''; lastCleared = ''; atlasDrawer = ''; atlasJustLocked = ''; rankMode = 'rate'; rankRegion = 'all'; atlasRegion = 'all'; scaleTrendIdx = -1; uploading = false; chimePlayed = false; slipFresh = true; monkeyGatePopOpen = false; gateIdx = 0; gateReviewOpen = false;
    atlasCam = { scale: 1, tx: 0, ty: 0 }; reportTab = 'body'; reportInlineTip = ''; endActiveStage = 'lot'; endScrollTab = 'summary';
    jinSealFresh = false; clearTimeout(jinSealTimer);
    if (dlg.open) dlg.close();
    save('切换研读国 · ' + own().name);
    SFX.play('cinnabarSeal');
    paint();
    setTimeout(() => { slipFresh = false; }, 1100);
    toast(`已切换研读国为：${own().name}（${own().regionLabel} · ${own().latestYear}）`);
    return;
  }
  if (a === 'togglePicker') {
    if (s.id || s.done || drawLock) return;
    pickerOpen = !pickerOpen;
    SFX.play('tap', { freq: pickerOpen ? 420 : 360 });
    redraw('togglePicker');
    return;
  }
  if (a === 'pickerTab') {
    pickerRegion = key || 'single';
    SFX.play('tap', { freq: 408 });
    redraw('pickerTab-' + pickerRegion);
    return;
  }
  if (a === 'pickCountry') {
    if (s.id || s.done || drawLock || !C(key)) return;
    executeDrawLot(true, key);
    return;
  }
  if (a === 'rePickLot') {
    if (s.done || quiet() || proofComplete(s.id)) return;
    stopTubeSparks();
    Draw25D.resetSticks();
    drawLock = false;
    s.id = null;
    countryId = '';
    pickerOpen = true;
    save('重选开局国签');
    SFX.play('tap', { freq: 380 });
    paint();
    return;
  }
  if (a === 'trendPt') {
    scaleTrendIdx = Number(key);
    SFX.play('tap', { freq: 416 });
    redraw('trendPt-' + key);
    return;
  }
  if (a === 'atlasRegion') {
    SFX.play('tap', { freq: 410 });
    focusAtlasRegion(key);
    return;
  }
  if (a === 'rankRegion') {
    rankRegion = REGION_CAM_PRESETS[key] ? key : 'all';
    SFX.play('tap', { freq: 404 });
    const bd = $('#board');
    if (bd) bd.innerHTML = boardHtml();
    return;
  }
  if (a === 'export') { exportJson(); return; }
  if (quiet() && (a === 'restart' || a === 'reset')) return;
  if (a === 'restart') {
    modal(title('另开新卷', '确认清除当前本机档案？')
      + '<p>当前领签、证据、打坐记录、附件与自评将被清除。建议先导出一份 JSON 留存。</p>'
      + `<div class="row">${act('export', '先导出卷宗', 'link')}${act('reset', '确认重玩', 'stamp')}</div>`);
    return;
  }
  if (a === 'reset') {
    stopTubeSparks();
    Draw25D.resetSticks();
    drawLock = false;
    const keepMute = s.mute, keepLow = s.low;
    s = { ...fresh(), mute: keepMute, low: keepLow };
    countryId = ''; activeProofDocId = ''; floatMonkeyOpen = false; monkeyGatePopOpen = false; gateIdx = 0; gateReviewOpen = false; gateLastSubmittedAnswers = null; abacusOpen = false; abacusExpr = ''; abacusResult = ''; lastCleared = ''; atlasDrawer = ''; atlasJustLocked = ''; rankMode = 'rate'; rankRegion = 'all'; atlasRegion = 'all'; pickerOpen = false; scaleTrendIdx = -1; uploading = false; chimePlayed = false; scrollFresh = true; slipFresh = false;
    atlasCam = { scale: 1, tx: 0, ty: 0 }; reportTab = 'body'; reportInlineTip = ''; endActiveStage = 'lot'; endScrollTab = 'summary';
    jinSealFresh = false; clearTimeout(jinSealTimer);
    jump('home', '另开新卷', false);
    return;
  }
  if (a === 'review') {
    modal(title('个人卷宗 · ' + (s.done ? '已封存锁定' : '过程草稿'), '全卷留痕')
      + `<pre>${clean(dossier())}</pre><div class="row">${act('export', '导出 JSON 卷宗', 'gold')}</div>`);
    return;
  }
  if (a === 'file' && s.file) {
    if (s.file.downloadUrl && parent.DaoanApi) {
      parent.DaoanApi.fetchBlob(s.file.downloadUrl, 'student').then(blob => {
        const url = URL.createObjectURL(blob);
        download(s.file.name, url);
        setTimeout(() => URL.revokeObjectURL(url), 15000);
      }).catch(err => toast(err?.message || '专题报告下载失败，请稍后重试。'));
      return;
    }
    const href = s.file.data || sessionFileBlobUrl;
    if (href) download(s.file.name, href);
    else toast('该文件暂无可下载链接，请重新上传。');
    return;
  }
  if (a === 'exportMaterialMd') {
    const c = own();
    const md = buildMaterialMarkdown();
    const fname = `五洲观澜-${c ? c.name : '本关'}-整理素材.md`;
    download(fname, 'data:text/markdown;charset=utf-8,' + encodeURIComponent(md));
    reportExportNotice = `已导出「${fname}」（含译云笔记、归一算式、打坐静思与星图数据），可直接用于撰写 Word 专题报告。`;
    SFX.play('tap', { freq: 448 });
    redraw('exportMaterialMd');
    return;
  }
  if (a === 'exportTxt') {
    download('五洲观澜-个人分析卷宗.txt', 'data:text/plain;charset=utf-8,' + encodeURIComponent(dossier()));
    return;
  }
  if (a === 'mapZoomIn') {
    SFX.play('tap', { freq: 430 });
    zoomAtlasAt(atlasCam.scale * 1.24, 500, 210);
    return;
  }
  if (a === 'mapZoomOut') {
    SFX.play('tap', { freq: 370 });
    zoomAtlasAt(atlasCam.scale / 1.24, 500, 210);
    return;
  }
  if (a === 'mapReset') {
    SFX.play('tap', { freq: 396 });
    resetAtlasCam();
    return;
  }
  if (a === 'reportTab' && (key === 'body' || key === 'trace')) {
    if (reportTab !== key) {
      reportTab = key;
      SFX.play('tap', { freq: key === 'body' ? 404 : 432 });
      redraw('reportTab-' + key);
      const rsb = $('#reportScrollBody');
      if (rsb) rsb.scrollTop = 0;
      syncReportScrollViewport();
    }
    return;
  }
  if (a === 'reportScrollMore') {
    const rsb = $('#reportScrollBody');
    if (rsb) {
      rsb.scrollBy({ top: Math.max(150, Math.round(rsb.clientHeight * 0.72)), behavior: s.low ? 'instant' : 'smooth' });
      SFX.play('tap', { freq: 380 });
    }
    return;
  }
  if (a === 'endTab' && ['summary', 'answers', 'report'].includes(key)) {
    if (endScrollTab !== key) {
      endScrollTab = key;
      SFX.play('tap', { freq: key === 'summary' ? 404 : key === 'answers' ? 430 : 452 });
      redraw('endTab-' + key);
      const esb = $('#endScrollBody');
      if (esb) esb.scrollTop = 0;
      syncEndScrollViewport();
    }
    return;
  }
  if (a === 'endStage' && ['lot', 'proof', 'scale', 'sit', 'atlas'].includes(key)) {
    endActiveStage = key;
    SFX.play('tap', { freq: 416 });
    $$('.inkSealNode').forEach(el => {
      const actNode = el.dataset.a === 'endStage-' + key;
      el.classList.toggle('active', actNode);
      el.setAttribute('aria-selected', String(actNode));
    });
    const panel = $('#endStageTracePanel');
    if (panel) {
      panel.innerHTML = endStageDetailHtml(key);
      panel.classList.remove('panelFade');
      void panel.offsetWidth;
      panel.classList.add('panelFade');
    }
    syncEndScrollViewport();
    return;
  }
  if (a === 'endScrollMore') {
    const esb = $('#endScrollBody');
    if (esb) {
      esb.scrollBy({ top: Math.max(150, Math.round(esb.clientHeight * 0.7)), behavior: s.low ? 'instant' : 'smooth' });
      SFX.play('tap', { freq: 380 });
    }
    return;
  }
  if (a === 'openSelfEval') {
    SFX.play('tap', { freq: 520 });
    const subId = s.submissionId || parent?.DaoanAssessmentUI?.getSelfEvalStatus?.(1)?.submissionId || '';
    try {
      window.parent.postMessage({ type: 'daoan:openSelfEvalModal', chapterId: 1, submissionId: subId, auto: false }, window.location.origin);
    } catch (_) {
      parent?.DaoanOpenSelfEvalModal?.(1, subId, { auto: false });
    }
    return;
  }
  if (a === 'gotoXiuyangEval') {
    SFX.play('tap', { freq: 520 });
    const subId = s.submissionId || parent?.DaoanAssessmentUI?.getSelfEvalStatus?.(1)?.submissionId || '';
    try {
      window.parent.postMessage({ type: 'daoan:gotoXiuyangEval', chapterId: 1, submissionId: subId }, window.location.origin);
    } catch (_) {
      parent?.DaoanOpenSelfEval?.(1, subId);
    }
    return;
  }
  if (a === 'nextChapter') {
    if (s.done) STAGE_HOST.nextChapter();
    return;
  }
  if (a === 'inspect') {
    const it = talismanList().find(x => x.key === key);
    if (it) modal(title('五符留痕 · ' + it.name, it.ok ? '已核归匣' : '待补齐') + `<p>${clean(it.detail)}</p>`);
    return;
  }
  if (a === 'fix') {
    if (key === 'proof') resetProof(s.id);
    SFX.play('tap');
    jump(key);
    return;
  }
  if (a === 'backSubmit') { SFX.play('tap'); jump('report'); return; }
  if (a === 'toEnd') { SFX.play('scrollUnroll'); jump('end'); return; }

  // 全 1–7 幕纯导航与只读阅览动作（呈卷封存后仍可自由回看各幕与点击推进钮，但绝不改写任何已封存数据）
  if (a === 'open') {
    b.classList.add('unfurling');
    SFX.play('scrollUnroll');
    const nextTarget = gateCanEnterChapter() ? (s.id ? 'proof' : 'draw') : 'gate';
    if (nextTarget === 'proof' && (!countryId || countryId !== s.id)) resetProof(s.id);
    const evLabel = s.done ? null : (nextTarget === 'gate' ? '启序 · 资质门槛' : '翻卷领签');
    setTimeout(() => jump(nextTarget, evLabel), s.low ? 0 : 120);
    return;
  }
  if (a === 'goGateFromMonkey') {
    SFX.play('scrollUnroll');
    openGateFromScene(s.scene);
    return;
  }
  if (a === 'gateJump') {
    const idx = Number(key);
    const qs = getCh1GateQuestions();
    if (Number.isInteger(idx) && idx >= 0 && idx < qs.length) {
      gateIdx = idx;
      SFX.play('tap', { freq: 412 });
      redraw('gateJump-' + idx);
    }
    return;
  }
  if (a === 'gatePrev') {
    if (gateIdx > 0) {
      gateIdx -= 1;
      SFX.play('tap', { freq: 386 });
      redraw('gateJump-' + gateIdx);
    }
    return;
  }
  if (a === 'gateNext') {
    const qs = getCh1GateQuestions();
    if (gateIdx < qs.length - 1) {
      gateIdx += 1;
      SFX.play('tap', { freq: 422 });
      redraw('gateJump-' + gateIdx);
    }
    return;
  }
  if (a === 'gatePick') {
    if (s.done || (gatePassed() && !gateRetaking)) return;
    const [qStr, optKey] = key.split('_');
    const qIndex = Number(qStr);
    if (Number.isInteger(qIndex) && ['A', 'B', 'C', 'D'].includes(optKey)) {
      s.gate = s.gate || { answers: {}, wrongIndices: [], attempts: 0, passed: false, passedAt: null, demoBypass: false };
      if (!Object.keys(s.gate.answers || {}).length && s.gate.lastSubmittedAnswers) {
        s.gate.answers = { ...s.gate.lastSubmittedAnswers };
      }
      s.gate.answers[qIndex] = optKey;
      SFX.play('tap', { freq: 432 });
      save();
      redraw('gatePick-' + key);
    }
    return;
  }
  if (a === 'gateRetakeForScore') {
    if (!gatePassed() || s.done) return;
    const g = ensureGateState();
    gateRetaking = true;
    gateReviewOpen = false;
    g.prevAnswersBackup = { ...g.answers };
    gateLastSubmittedAnswers = { ...(g.lastSubmittedAnswers || g.answers) };
    const qs = getCh1GateQuestions();
    if (!Array.isArray(g.wrongIndices) || !g.wrongIndices.length) {
      g.wrongIndices = qs.flatMap((q, i) => (g.answers[i] !== q.answer ? [i] : []));
    }
    gateIdx = g.wrongIndices[0] ?? 0;
    gateScrollFresh = false;
    SFX.play('tap', { freq: 420 });
    redraw('gateOpt-0');
    return;
  }
  if (a === 'gateCancelRetake') {
    if (!gateRetaking) return;
    const g = ensureGateState();
    gateRetaking = false;
    if (g.prevAnswersBackup) {
      g.answers = { ...g.prevAnswersBackup };
      delete g.prevAnswersBackup;
    }
    SFX.play('tap', { freq: 380 });
    redraw('gateToDraw');
    return;
  }
  if (a === 'gateSubmit') {
    submitGateQuiz();
    return;
  }
  if (a === 'gateRetryOrSubmit') {
    const g = ensureGateState();
    const qs = getCh1GateQuestions();
    const lastSub = g.lastSubmittedAnswers || gateLastSubmittedAnswers;
    const isDirty = !lastSub || qs.some((_, i) => (g.answers[i] || '') !== (lastSub[i] || ''));
    if (gateAttempted() && g.wrongIndices.length > 0 && !isDirty) {
      const firstWrong = g.wrongIndices[0];
      gateIdx = firstWrong;
      SFX.play('tap', { freq: 416 });
      redraw('gateOpt-0');
      toast(`已定位至第 ${firstWrong + 1} 题（✗），改选新答案后点击下方「重新提交验分」更新成绩。`);
      return;
    }
    submitGateQuiz();
    return;
  }
  if (a === 'gateBypassEnter') {
    const g = ensureGateState();
    if (gatePassed()) {
      const target = getGateReturnScene() || (s.id ? 'proof' : 'draw');
      g.returnScene = null;
      if (target === 'proof' && (!countryId || countryId !== s.id)) resetProof(s.id);
      jump(target, null);
      return;
    }
    if (!gateAttempted()) {
      SFX.play('stoneDull');
      toast('请先完成并提交全部 5 道门槛题，系统记录实分后方可选择暂不解锁 AI 直接入关。');
      return;
    }
    g.attempted = true;
    g.bypassed = true;
    g.bypassedAt = Date.now();
    const target = getGateReturnScene() || (s.id ? 'proof' : 'draw');
    g.returnScene = null;
    monkeyGatePopOpen = false;
    if (target === 'proof' && (!countryId || countryId !== s.id)) resetProof(s.id);
    SFX.play('scrollUnroll');
    save('暂不解锁 AI，直接入关（可随时补考资质门槛）');
    jump(target, null);
    toast('已暂不解锁 AI 直接入关 · 随时可点铜锁老猴子或顶部门槛节点补考解锁。');
    return;
  }
  if (a === 'gateReturnPrev') {
    if (s.done) {
      const target = getGateReturnScene() || 'end';
      monkeyGatePopOpen = false;
      if (target === 'proof' && (!countryId || countryId !== s.id)) resetProof(s.id);
      SFX.play('scrollUnroll');
      jump(target, null);
      return;
    }
    const g = ensureGateState();
    const target = getGateReturnScene() || (s.id ? 'proof' : 'draw');
    if (!gatePassed()) {
      g.bypassed = true;
      g.bypassedAt = g.bypassedAt || Date.now();
    }
    g.returnScene = null;
    monkeyGatePopOpen = false;
    if (target === 'proof' && (!countryId || countryId !== s.id)) resetProof(s.id);
    SFX.play('scrollUnroll');
    save(gatePassed() ? `资质已核 · 返回${getSceneLabel(target)}继续` : `暂返${getSceneLabel(target)}继续（AI 仍铜锁）`);
    jump(target, null);
    return;
  }
  if (a === 'gateToDraw') {
    if (!gatePassed()) return;
    const g = ensureGateState();
    const target = getGateReturnScene() || (s.id ? 'proof' : 'draw');
    g.returnScene = null;
    if (target === 'proof' && (!countryId || countryId !== s.id)) resetProof(s.id);
    SFX.play('scrollUnroll');
    jump(target, s.done ? null : '资质已核 · 启程摇签');
    return;
  }
  if (a === 'gateOpenMonkey') {
    if (!gatePassed()) return;
    syncFloatingMonkey();
    parent.DaoanMonkeyDialog.get($('#monkeyFloatRoot')).open();
    return;
  }
  if (a === 'toggleGateReview') {
    if (!gatePassed()) return;
    gateReviewOpen = !gateReviewOpen;
    SFX.play('tap', { freq: gateReviewOpen ? 428 : 372 });
    redraw('toggleGateReview');
    return;
  }
  if (a === 'read') {
    if (!s.id) {
      toast('请先摇筒领签，再启程译云。');
      return;
    }
    SFX.play('scrollUnroll');
    resetProof(s.id);
    jump('proof', s.done ? null : '展卷译云');
    return;
  }
  if (a === 'finishProof' || a === 'saveProofOnly') {
    syncProofWorkFromDom();
    const id = countryId || s.id;
    const pw = getProofWork(id);
    const needsStamp = !s.done && (!proofComplete(id) || PROOF_NOTE_FIELDS.some(field => (pw[field] || '') !== (pw.stampedNotes?.[field] || '')));
    if (needsStamp && !stampProofNotes(id)) return;
    if (a === 'saveProofOnly') {
      $('#proofPrimary').focus({ preventScroll: true });
      return;
    }
    if (proofComplete(id) || s.done) {
      if (id === s.id) {
        SFX.play('scrollUnroll');
        jump('scale', s.done ? null : '携译证赴归一');
      } else if (s.done) {
        SFX.play('tap');
        jump('atlas', null);
      } else {
        if (!s.cleared.includes(id)) s.cleared.push(id);
        lastCleared = id;
        SFX.play('cloudSweep');
        jump('atlas', `${C(id).name}核验散云`);
      }
    }
    return;
  }
  if (a === 'backAtlas') {
    SFX.play('tap');
    jump('atlas');
    return;
  }
  if (a === 'sit') {
    SFX.play('scrollUnroll');
    jump('sit');
    return;
  }
  if (a === 'toAtlas') {
    if (quiet()) {
      toast('打坐即禁字诀 · 请先完成独立作答并封签，请先独立完成三问并封签。');
      return;
    }
    atlasDrawer = '';
    SFX.play('scrollUnroll');
    jump('atlas');
    return;
  }
  if (a === 'toRank') {
    SFX.play('scrollUnroll');
    jump('rank');
    return;
  }
  if (a === 'previousProofDocument' || a === 'nextProofDocument') {
    const docs = getCountryDocuments(C(countryId || s.id));
    const index = docs.findIndex(doc => doc.sourceId === activeProofDocId);
    const target = docs[index + (a === 'previousProofDocument' ? -1 : 1)];
    if (target) selectProofDocument(target.sourceId);
    if (b.disabled) $('#proofDocument').focus({ preventScroll: true });
    return;
  }
  if (a === 'openFaqi') {
    if (quiet() || parent.state?.noAiActive) {
      toast('打坐即禁字诀 · 无 AI 静思期间不可唤起老猴子法器。');
      return;
    }
    if (!gatePassed()) {
      SFX.play('stoneDull');
      toast('请先通过入关 5 题资质门槛，方可唤醒老猴子法器。');
      jump('gate', null);
      return;
    }
    SFX.play('tap', { freq: 424 });
    parent.DaoanCh1?.openFaqi?.();
    return;
  }

  if (a === 'rankMode' && ['rate', 'count', 'trend10y'].includes(key)) {
    rankMode = key;
    SFX.play('tap', { freq: key === 'trend10y' ? 432 : key === 'count' ? 378 : 410 });
    const bd = $('#board');
    if (bd) bd.innerHTML = boardHtml();
    return;
  }
  if (a === 'rate' || a === 'count') {
    rankMode = a === 'count' ? 'count' : 'rate';
    SFX.play('tap', { freq: rankMode === 'count' ? 372 : 412 });
    const bd = $('#board');
    if (bd) bd.innerHTML = boardHtml();
    return;
  }
  if (a === 'report') {
    SFX.play('scrollUnroll');
    jump('report');
    return;
  }
  if (a === 'goGateFix') {
    if (s.done) {
      SFX.play('scrollUnroll');
      jump('gate', null);
      return;
    }
    const g = ensureGateState();
    g.returnScene = s.scene;
    SFX.play('scrollUnroll');
    jump('gate', null);
    return;
  }
  if (a === 'setAiDecl' && (key === 'independent' || key === 'ai_assisted')) {
    if (!s.done) {
      s.aiDeclaration = key === 'ai_assisted'
        ? { mode: 'ai_assisted', label: '借助平台老猴子 / 外部 AI 辅助并已核查' }
        : { mode: 'independent', label: '本次独立完成（未使用 AI）' };
      save('更新 AI 使用声明');
    }
    return;
  }
  if (a === 'closeDrawer') {
    atlasDrawer = '';
    SFX.play('tap', { freq: 350 });
    redraw();
    return;
  }
  if (a === 'reveal') {
    if (s.cleared.length < 1) {
      toast('请先在海图嵌入至少 1 块拼图，再携图揭榜。');
      return;
    }
    atlasDrawer = '';
    if (s.done) {
      SFX.play('scrollUnroll');
      jump('rank', null);
      return;
    }
    b.disabled = true;
    b.classList.add('fracture');
    SFX.play('cinnabarSeal');
    FX.goldBurst(window.innerWidth * 0.5, window.innerHeight * 0.55, 26);
    s.revealed = true;
    save(`携图揭榜（已点亮 ${s.cleared.length}/${COUNTRIES.length} 国）`);
    setTimeout(() => jump('rank', null), s.low ? 0 : 280);
    return;
  }
  if (s.done && (a === 'piece' || a === 'slot' || a === 'country')) {
    if (performance.now() < suppressAtlasClickUntil) return;
    if (C(key)) openAtlasDrawer(key);
    return;
  }

  // 呈卷封存后严禁修改任何游戏状态
  if (s.done) return;

  switch (a) {
    case 'draw':
    case 'drawBtn':
      executeDrawLot();
      break;
    case 'trendDir': {
      const id = countryId || s.id;
      const pw = getProofWork(id);
      pw.trendDir = key;
      SFX.play('tap', { freq: 416 });
      save();
      $$('.trendDirBtn').forEach(button => {
        const selected = button.dataset.a === 'trendDir-' + key;
        button.classList.toggle('active', selected);
        button.setAttribute('aria-pressed', String(selected));
      });
      syncProofReadyState();
      break;
    }
    case 'fillCurDoc': {
      const id = countryId || s.id;
      const c = C(id);
      const doc = getActiveDocument(c, activeProofDocId);
      if (doc) {
        const pw = getProofWork(id);
        pw.trendSource = doc.filename;
        SFX.play('tap', { freq: 422 });
        save();
        $('[data-pnote="trendSource"]').value = doc.filename;
        syncProofReadyState();
      }
      break;
    }
    case 'toggleAbacus': {
      abacusOpen = !abacusOpen;
      SFX.play('tap', { freq: abacusOpen ? 430 : 370 });
      redraw('toggleAbacus');
      break;
    }
    case 'abKey': {
      const ch = decodeURIComponent(key);
      if (ch === 'C') {
        abacusExpr = '';
        abacusResult = '';
      } else if (ch === '⌫') {
        abacusExpr = abacusExpr.slice(0, -1);
        abacusResult = '';
      } else if (ch === '=') {
        const res = evalAbacusExpr(abacusExpr);
        abacusResult = res !== null ? String(res) : '算式有误';
      } else {
        if (abacusResult && !['+','-','×','÷'].includes(ch)) {
          abacusExpr = '';
          abacusResult = '';
        }
        abacusExpr += ch;
      }
      SFX.play('tap', { freq: ch === '=' ? 448 : 392 });
      redraw('abKey-' + key);
      break;
    }
    case 'abApply': {
      const res = Number(abacusResult);
      if (Number.isFinite(res)) {
        s.scaleWork = s.scaleWork || { selectedMetric: '', defMatches: {}, numInput: '', denInput: '', factorInput: '', calcInput: '', weighedAt: null };
        s.scaleWork.calcInput = Number(res.toFixed(2)).toString();
        abacusOpen = false;
        SFX.play('tap', { freq: 440 });
        save();
        redraw();
        $('#scaleCalcInput')?.focus({ preventScroll: true });
      }
      break;
    }
    case 'scaleUpdateOnly':
      if (scaleHasEdits()) performHandWeigh();
      break;
    case 'scalePrimary': {
      const weighed = !!chosenWeigh();
      if ((!weighed || scaleHasEdits()) && !performHandWeigh()) break;
      if (weighed) {
        SFX.play('scrollUnroll');
        jump('sit');
      }
      break;
    }
    case 'light':
      if (!s.started && !s.sealed && !s.done) {
        if (b.dataset.starting === '1') break;
        b.dataset.starting = '1';
        b.disabled = true;
        (async () => {
          let startedAt = Date.now();
          if (typeof STAGE_HOST.startMeditation === 'function') {
            const res = await STAGE_HOST.startMeditation();
            if (!res || !res.ok) {
              delete b.dataset.starting;
              b.disabled = false;
              toast(res?.message || '无法连接服务端启动打坐，请检查网络后重试');
              return;
            }
            if (res.alreadySealed) {
              delete b.dataset.starting;
              s.started = res.startedAt || res.sealedAt || Date.now();
              s.sealed = res.sealedAt || Date.now();
              if (Number.isFinite(Number(res.elapsedSeconds))) s.elapsedSeconds = Number(res.elapsedSeconds);
              if (res.notes && typeof res.notes === 'object') {
                s.notes = structuredClone(res.notes);
              }
              toast('云端已检测到本卷静思封签，已同步服务端封存原答。');
              paint();
              return;
            }
            startedAt = res.startedAt || startedAt;
          } else if (isStudentBackend()) {
            try {
              const res = await parent.DaoanSubmissions.startMeditationSafe(1);
              if (res.alreadySealed) {
                delete b.dataset.starting;
                const srvMed = res.progress?.meditationData || {};
                const srvNotes = srvMed.sealedNotes || srvMed.notes;
                s.started = Date.parse(res.progress?.meditationStartedAt) || Date.parse(res.progress?.meditationSealedAt) || Date.now();
                s.sealed = Date.parse(res.progress?.meditationSealedAt) || Date.now();
                if (Number.isFinite(Number(srvMed.serverElapsedSeconds))) s.elapsedSeconds = Number(srvMed.serverElapsedSeconds);
                if (srvNotes && typeof srvNotes === 'object') s.notes = structuredClone(srvNotes);
                save('云端已同步既有打坐封签');
                toast('云端已检测到本卷静思封签，已同步服务端封存原答。');
                paint();
                return;
              }
              if (res.progress?.meditationStartedAt) {
                startedAt = Date.parse(res.progress.meditationStartedAt) || startedAt;
              }
            } catch (err) {
              delete b.dataset.starting;
              b.disabled = false;
              toast((err?.message || '无法连接服务端启动打坐') + '，请检查网络后重试。');
              return;
            }
          }
          delete b.dataset.starting;
          s.started = startedAt;
          chimePlayed = false;
          clearTimeout(jinSealTimer);
          jinSealFresh = !s.low;
          SFX.play('cinnabarSeal');
          jump('sit', '点炉入定 · 透雾镜落禁');
          if (jinSealFresh) {
            jinSealTimer = setTimeout(() => {
              jinSealFresh = false;
              $('#jinSealFlash')?.remove();
            }, 1480);
          }
          setTimeout(() => { if (quiet()) SFX.suspend(); }, 180);
        })();
      }
      break;
    case 'skip':
      if(MEDITATION_PROFILE)return;
      if (quiet()) {
        s.skip = true;
        jinSealFresh = false;
        clearTimeout(jinSealTimer);
        save('快速试玩 · 跳过 300 秒等待');
        dlg.close();
        paint();
      }
      break;
    case 'predict':
      if (s.sealed) return;
      s.prediction = key;
      $$('.picks button').forEach(el => {
        const chosen = el === b;
        el.classList.toggle('chosen', chosen);
        el.setAttribute('aria-pressed', String(chosen));
      });
      syncSitSealBtn();
      save();
      break;
    case 'sealSit': {
      if (s.sealed) {
        atlasDrawer = '';
        SFX.play('scrollUnroll');
        jump('atlas');
        return;
      }
      if (sealingSit) return;
      syncNotesFromDom(MEDITATION_PROFILE?MEDITATION_PROFILE.questions.map(q=>q.key):['what', 'why', 'reason']);
      syncSitSealBtn();
      const missing = sitMissingPrompt();
      if (missing) {
        toast(missing.msg);
        if (missing.focus) $(missing.focus)?.focus();
        return;
      }
      sealingSit = true;
      b.disabled = true;
      b.classList.add('waxSealing');
      // Persist user draft notes first while s.sealed is still null so answers are preserved even if network fails.
      save();
      const elapsedSeconds = Math.max(0, Math.floor(((packPausedAt ?? Date.now()) - s.started) / 1000));
      const sealedAt = Date.now();
      const restoreBtn = (msg, resetToStart = false) => {
        sealingSit = false;
        s.sealed = null;
        if (resetToStart) {
          s.started = null;
          save();
          paint();
          toast(msg || '服务端尚未启动打坐，已保留作答，请点击开始打坐后再封签');
          return;
        }
        b.disabled = false;
        b.classList.remove('waxSealing');
        syncSitSealBtn();
        toast(msg || '云端封签未完成，请稍后重试');
      };
      (async () => {
        if (typeof STAGE_HOST.completeSeal === 'function') {
          const res = await STAGE_HOST.completeSeal({
            started: s.started,
            sealed: sealedAt,
            elapsedSeconds,
            notes: structuredClone(s.notes)
          });
          if (!res || !res.ok) {
            restoreBtn(res?.message || '云端封签未完成，已保留你的作答，请稍后重试', !!res?.resetToStart);
            return;
          }
          if (res.notes && typeof res.notes === 'object') s.notes = structuredClone(res.notes);
          s.started = res.startedAt || s.started;
          s.elapsedSeconds = Number.isFinite(Number(res.elapsedSeconds)) ? Number(res.elapsedSeconds) : elapsedSeconds;
          s.sealed = res.sealedAt || sealedAt;
          sealingSit = false;
          SFX.play('cinnabarSeal');
          FX.cinnabarBurst(window.innerWidth * 0.7, window.innerHeight * 0.72, 26);
          if (!res.evicted) {
            setTimeout(() => jump('atlas', null), s.low ? 0 : 280);
          }
          return;
        }
        let finalElapsed = elapsedSeconds;
        let finalSealed = sealedAt;
        if (isStudentBackend()) {
          try {
            const sealRes = await parent.DaoanSubmissions.completeMeditationSafe(1, { notes: s.notes, elapsed_seconds: elapsedSeconds });
            const srvProg = sealRes?.progress || null;
            const srvMed = srvProg?.meditationData || {};
            if (srvProg?.meditationSealedAt) {
              finalSealed = Date.parse(srvProg.meditationSealedAt) || finalSealed;
            }
            if (srvProg?.meditationStartedAt) {
              s.started = Date.parse(srvProg.meditationStartedAt) || s.started;
            }
            if (Number.isFinite(Number(srvMed.serverElapsedSeconds))) {
              finalElapsed = Number(srvMed.serverElapsedSeconds);
            }
            const srvSealedNotes = srvMed.sealedNotes || srvMed.notes;
            if (sealRes?.alreadySealed && srvSealedNotes && typeof srvSealedNotes === 'object') {
              s.notes = structuredClone(srvSealedNotes);
            }
          } catch (err) {
            const needStart = !!(err?.status === 409 && err?.code === 'MEDITATION_NOT_ACTIVE' && err?.alreadySealed === false);
            parent.toast?.('云端封签未完成', (err?.message || '服务端暂时不可用') + '，已保留你的作答。');
            restoreBtn(err?.message || '云端封签未完成，已保留你的作答，请稍后重试', needStart);
            return;
          }
        }
        s.elapsedSeconds = finalElapsed;
        s.sealed = finalSealed;
        sealingSit = false;
        save('火漆封签出定 · 透雾镜解封');
        SFX.play('cinnabarSeal');
        FX.cinnabarBurst(window.innerWidth * 0.7, window.innerHeight * 0.72, 26);
        setTimeout(() => jump('atlas', null), s.low ? 0 : 280);
      })();
      break;
    }
    case 'place':
      placeOwnCountry(b.getBoundingClientRect());
      break;
    case 'piece':
    case 'slot': {
      if (performance.now() < suppressAtlasClickUntil) break;
      if (!C(key)) break;
      if (key === s.id && !s.cleared.includes(s.id)) {
        const origin = $(`[data-piece-id="${s.id}"]`)?.getBoundingClientRect() || b.getBoundingClientRect();
        lockCountryPiece(s.id, origin);
      } else {
        openAtlasDrawer(key);
      }
      break;
    }
    case 'embedCountry':
      if (C(key)) {
        lockCountryPiece(key, b.getBoundingClientRect());
      }
      break;
    case 'country':
      if (!C(key)) break;
      if (key === s.id && !s.cleared.includes(s.id)) {
        lockCountryPiece(s.id, b.getBoundingClientRect());
      } else {
        openAtlasDrawer(key);
      }
      break;
    case 'make':
      if (uploading) return;
      syncNotesFromDom(['analysis', 'reflection']);
      if (!notesComplete('analysis')) {
        reportInlineTip = '请先在左卷正文书写中外对比结论，再结成 TXT 卷宗。';
        SFX.play('stoneDull');
        syncReportReadyState();
        return;
      }
      s.file = {
        name: '五洲观澜-个人分析报告.txt',
        made: true,
        data: 'data:text/plain;charset=utf-8,' + encodeURIComponent(dossier())
      };
      reportInlineTip = '';
      SFX.play('tap');
      save('制成 TXT 个人分析报告附件');
      redraw('submit');
      break;
    case 'removeFile':
      if (sessionFileBlobUrl) {
        try { URL.revokeObjectURL(sessionFileBlobUrl); } catch (_) {}
        sessionFileBlobUrl = '';
      }
      s.file = null;
      reportInlineTip = '';
      SFX.play('tap', { freq: 330 });
      save('移除专题报告文件');
      redraw('exportMaterialMd');
      break;
    case 'submit': {
      syncNotesFromDom(['analysis', 'reflection']);
      if (!reportCanSubmit()) {
        reportInlineTip = reportMissingReason();
        SFX.play('stoneDull');
        syncReportReadyState();
        return;
      }
      const fileDesc = s.file ? `附件 <b>${clean(s.file.name)}</b>、` : '';
      modal(title('正式呈卷 · 锁定确认', '确认钤印呈卷？')
        + `<p>即将向云端封存${fileDesc}个人分析报告正文、全部原典核验原答与呈卷反思。呈卷后<b>呈卷反思已封存不可修改</b>，请前往「修养 → 四方评价与画像」完成正式 15% 量表自评；同时立即展开 43 国实证复盘长卷并解锁卷二。</p>`
        + `<p class="dim">数据来源：附件 46 份真实国际原典（43 国）· 四方评价权重：AI 40% · 教师 30% · 行业 15% · 自评 15%。</p>`
        + `<div class="row">${act('confirm', '确认 · 钤印呈卷', 'stamp')}</div>`);
      break;
    }
    case 'confirm':
      executeFinalSeal();
      break;
  }
});

/* ========== 卷一右下角常驻老猴子（DeepSeek）悬浮头像与非阻塞聊天抽屉 ========== */
function isFloatingMonkeyHiddenByMeditation() {
  if (parent.state?.noAiActive) return true;
  if (quiet()) return true;
  // 第三幕「三 · 打坐五分」未封签出定前彻底隐藏/封缄悬浮老猴子，出定解除禁字诀后恢复
  if (s.scene === 'sit' && !s.sealed) return true;
  return false;
}

function isFloatingMonkeyGateLocked() {
  return !gatePassed();
}

function isFloatingMonkeyLockedOrHidden() {
  return isFloatingMonkeyHiddenByMeditation() || isFloatingMonkeyGateLocked();
}

function syncFloatingMonkey() {
  const root=$('#monkeyFloatRoot');
  if(!root)return;
  parent.DaoanMonkeyDialog.mount(root,{chapterId:1,locked:isFloatingMonkeyGateLocked,hidden:isFloatingMonkeyHiddenByMeditation,retest:openGateFromScene,onSend:logAiMonkeyChat,context:()=>({chapterId:1,chapterVol:'卷一',chapterTitle:'五洲观澜',countryId:countryId||s.id,countryName:C(countryId||s.id)?.name||'',countryEn:C(countryId||s.id)?.en||'',sceneLabel:scenes[s.scene]?.[1]||''})});
}

window.GuanlanMonkey={isOpen:()=>!!parent.DaoanMonkeyDialog.get($('#monkeyFloatRoot'))?.isOpen(),close:()=>parent.DaoanMonkeyDialog.get($('#monkeyFloatRoot'))?.close(),open:()=>{syncFloatingMonkey();return parent.DaoanMonkeyDialog.get($('#monkeyFloatRoot'))?.open();}};

const _unsubMonkey = parent.DaoanMonkeyAgent?.subscribe?.((_snap, evt) => {
  if (evt === 'message' || evt === 'clear' || evt === 'lock' || evt === 'blocked' || evt === 'status') {
    syncFloatingMonkey();
    syncProofTraceText();
  }
});
window.addEventListener('message', e => {
  if (e.origin === window.location.origin && e.data?.type === 'daoan:selfEvalUpdated' && Number(e.data.chapterId) === 1) {
    if (s.scene === 'report' || s.scene === 'end') redraw();
  }
});
window.addEventListener('pagehide', () => { _unsubMonkey?.(); });

// 初始化启动
if (MEDITATION_PROFILE) {
  s.scene = 'sit';
  s.skip = false;
}
if (s.scene === 'proof') resetProof(s.exam || s.id);
FX.init();
paint();
