/* 五洲观澜 · 散云图鉴（精修版）主交互状态机 · V2.1 个人项目定案 */
const CONFIG = {
  // 全六章统一教学反馈红线：做题过程中彻底取消即时纠错，仅忠实记录学生原答，
  // 全部参考答案对照与解析统一于正式呈卷后的终幕回顾长卷揭晓。
  instantErrorHint: false,
  // 长报告段落扩展挂点（供未来导入 1500+ 字真实官方报告直接注入左卷）
  extraReportSentences: []
};
window.GUANLAN_CONFIG = CONFIG;

const main = $('main');
const dlg = $('#modal');
const M = $('#modalBody');
const C = id => COUNTRIES.find(c => c.id === id);
const num = n => Number(n).toLocaleString('en-US');
const rate = c => (c.deaths / c.pop * 1e5).toFixed(2);
const clean = v => String(v ?? '').replace(/[&<>"']/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));

const fresh = () => ({
  v: 3,
  scene: 'home',
  id: null,
  proof: {},
  aiUsage: { mirror: [], monkey: [] },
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
  china: false,
  file: null,
  done: null,
  log: [],
  mute: false,
  low: matchMedia('(prefers-reduced-motion: reduce)').matches
});

let s = fresh();
try {
  const saved = parent.DaoanCh1.loadForStage();
  if (saved && saved.v === 3) {
    const legacyMonkey = saved.aiUsage?.monkey || saved.aiUsage?.firefly || [];
    s = { ...fresh(), ...saved, aiUsage: { mirror: saved.aiUsage?.mirror || [], monkey: legacyMonkey } };
  }
} catch (_) {}

// 瞬态 UI 状态（不污染存档）
let packPausedAt = null;
let toastTimer = null;
let focusField = 0;
let selection = -1;
let monkeyOpen = false;
let monkeyTopic = -1;
let monkeyWhisper = '';
let countryId = '';
let lastCleared = '';
let mirrorActive = false;
let snapSentence = -1;
let proofSection = 'all';
let scrollSpyLockUntil = 0;
let lastPointer = { x: 520, y: 380 };
let scrollFresh = true;
let slipFresh = false;
let drawLock = false;
let byCount = false;
let uploading = false;
let chimePlayed = false;
let jinSealFresh = false;
let jinSealTimer = null;
let dragState = null;
let lastScaleDrop = '';
let scaleDropTimer = null;
let tubeHold = null;
let tubeSparkTimer = null;
let tubeChargeRaf = null;
let atlasDrawer = '';
let atlasJustLocked = '';
let atlasLockTimer = null;
let puzzleDrag = null;
let suppressAtlasClickUntil = 0;
let atlasCam = { scale: 1, tx: 0, ty: 0 };
let atlasPan = null;
let reportTab = 'body';
let reportInlineTip = '';
let endActiveStage = 'lot';
let endScrollTab = 'summary';

const own = () => C(s.id);
const quiet = () => !!(s.started && !s.sealed);
const waiting = () => s.skip ? 0 : Math.max(0, 300 - Math.floor(((packPausedAt ?? Date.now()) - (s.started || Date.now())) / 1000));
const proofComplete = id => !!(id && [0, 1, 2, 3].every(i => s.proof[id]?.[i]));
const chosenWeigh = () => s.weighings.at(-1) || null;

const fieldNames = ['统计年份', '死亡人数', '死亡定义', '人口分母'];
const MONKEY_QA = [
  {
    q: '「30-day 口径是何意？」',
    a: '30 日口径，指道路交通事故发生后三十日内因伤亡故者皆计入亡数。各国追踪界限有当场、七日、三十日之别——尺子长短不一，跨国对比前必先明口径，万不可盲目并榜。'
  },
  {
    q: '「为何不可只看死亡总数？」',
    a: '大国人众车繁，小国地狭人稀。单看死亡总数往往只见人口体量，不见出行险易；须以常住人口、车队规模或行驶里程作暴露分母，方能称出真实风险轻重。'
  },
  {
    q: '「四证该如何自查？」',
    a: '年份定其时，亡数定其果，口径定其界，分母定其基。四者各司其职、互不混代。老朽只解惑、不代笔，真数须由天命人亲手自左卷摘取。'
  }
];
const QUEST_META = [
  { num: '壹', name: '译云', desc: '执青铜透雾镜照破外文摘录，亲手摘取四证并盖石兽印' },
  { num: '贰', name: '归一', desc: '以青铜天平校准死亡率口径与分母，识破绝对数错觉' },
  { num: '叁', name: '打坐五分', desc: '落禁字诀无 AI 独立静思 300 秒，写下洞见并预判最高国' },
  { num: '肆', name: '散云拼图', desc: '暗漆经纬线框海图嵌拼五洲，嵌入一国，即可揭榜，余块自由收集并对照神州' }
];

const STEP_LIST = [
  { key: 'intro', label: '序 · 入卷领签', scenes: ['home', 'draw'], target: () => s.id ? 'draw' : 'home' },
  { key: 'proof', label: '一 · 译云', scenes: ['proof'], target: () => { resetProof(s.id); return 'proof'; } },
  { key: 'scale', label: '二 · 归一', scenes: ['scale'], target: () => 'scale' },
  { key: 'sit', label: '三 · 打坐五分', scenes: ['sit'], target: () => 'sit' },
  { key: 'atlas', label: '四 · 散云拼图', scenes: ['atlas', 'rank'], target: () => s.revealed ? 'rank' : 'atlas' },
  { key: 'report', label: '五 · 个人提交', scenes: ['report'], target: () => 'report' },
  { key: 'end', label: '终 · 回顾长卷', scenes: ['end'], target: () => 'end' }
];

function getBits(c) {
  return [
    '2023',
    num(c.deaths) + ' deaths',
    'within 30 days',
    num(c.pop) + ' residents',
    num(c.vehicles) + ' vehicles',
    (c.vkm / 1e9).toFixed(c.vkm % 1e9 ? 1 : 0) + ' billion vehicle-km'
  ];
}

function shortRuneVal(txt) {
  if (!txt) return '';
  const sTxt = String(txt).trim();
  if (/^\d{4}$/.test(sTxt)) return sTxt;
  const dm = sTxt.match(/^([\d,]+)\s+deaths?$/i);
  if (dm) return dm[1];
  if (/within\s+30\s+days/i.test(sTxt)) return '30 days';
  const pm = sTxt.match(/^([\d,]+)\s+residents?$/i);
  if (pm) {
    const val = Number(pm[1].replace(/,/g, ''));
    if (val >= 1e9) return (val / 1e9).toFixed(2).replace(/\.00$/, '') + 'B';
    if (val >= 1e6) return (val / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    return pm[1];
  }
  const vm = sTxt.match(/^([\d,]+)\s+vehicles?$/i);
  if (vm) {
    const val = Number(vm[1].replace(/,/g, ''));
    if (val >= 1e6) return (val / 1e6).toFixed(1).replace(/\.0$/, '') + 'M车';
    return vm[1];
  }
  const km = sTxt.match(/^([\d.]+)\s+billion\s+vehicle-km$/i);
  if (km) return km[1] + 'B km';
  return sTxt.length > 10 ? sTxt.slice(0, 9) + '…' : sTxt;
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
        zh: item.zh || '补充段落译注：供长篇官方报告阅读与核验使用。',
        term: item.term || '长文背景段落：核对数据时请区分核心四证与背景说明。'
      });
    });
  }
  return base;
}

function save(event) {
  if (event) s.log.push([new Date().toISOString(), event]);
  const stored = parent.DaoanCh1.persist(s);
  $('#saved').textContent = stored
    ? (s.done ? '本机已封存 · 自评已锁' : '本机已存档')
    : '未能存档 · 请导出卷宗';
  if (window.GuanlanStage) publishChapter();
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
  if (!w) return '尚未落砝称衡';
  return `${w.value.toFixed(2)} ${UNITS[w.metric].label}（分母：${UNITS[w.den].den}）`;
}

function trackBar() {
  if (!own()) return '';
  return s.done
    ? `<div class="trace">我的归一原答：<b>${clean(originalText())}</b><br>统一参考（另列）：<b>${rate(own())} 人 / 10万人</b></div>`
    : `<div class="trace">我的归一原答：<b>${clean(originalText())}</b></div>`;
}

let scrollFreshTimer = null;

function aiSummaryText() {
  const m = s.aiUsage.mirror.length;
  const k = s.aiUsage.monkey.length;
  const ownSeals = s.id ? Object.keys(s.proof[s.id] || {}).length : 0;
  const clearedCount = new Set(s.cleared).size;
  return `透雾镜照雾 ${m} 次 · 请教老猴子 ${k} 次 · 本国四符落印 ${ownSeals} / 4 · 五洲嵌图 ${clearedCount} / 6`;
}

function syncProofTraceText() {
  const tr = $('.proofTrace');
  if (tr) tr.textContent = `透雾镜照雾 ${s.aiUsage.mirror.length} 次 · 请教老猴子 ${s.aiUsage.monkey.length} 次`;
}

function logAiMirror(id, lineIdx) {
  if (quiet() || s.done) return;
  const exists = s.aiUsage.mirror.some(v => v.id === id && v.line === lineIdx);
  if (!exists) {
    s.aiUsage.mirror.push({ id, line: lineIdx, at: Date.now() });
    save(`${C(id).name} 第${lineIdx + 1}句 · 青铜透雾镜照雾`);
    syncProofTraceText();
  }
}

function onMirrorHoverSentence(lineIdx) {
  if (!mirrorActive || s.scene !== 'proof') return;
  logAiMirror(countryId || s.id, lineIdx);
}

function logAiMonkey(id, topicIdx) {
  if (quiet() || s.done) return;
  s.aiUsage.monkey.push({ id, topic: topicIdx, q: MONKEY_QA[topicIdx]?.q || '', at: Date.now() });
  save(`${C(id).name} · 请教老猴子（${MONKEY_QA[topicIdx]?.q || '解惑'}）`);
  syncProofTraceText();
}

function deactivateMirror(withSound = false) {
  const was = mirrorActive;
  mirrorActive = false;
  snapSentence = -1;
  document.body.classList.remove('holdingMirror');
  FX.setMirror(false);
  if (was && withSound) SFX.play('mirrorReturn');
}

function stepDoneStatus(key) {
  switch (key) {
    case 'intro': return !!s.id;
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
  if (quiet()) return key === 'sit';
  if (key === 'intro') return true;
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
  home: ['opening', '卷一 · 散云图鉴', homeView],
  draw: ['draw', '序 · 摇签领命', drawView],
  proof: ['desk', '一 · 译云', proofView],
  scale: ['scale', '二 · 归一', scaleView],
  sit: ['snow', '三 · 打坐五分', sitView],
  atlas: ['opening', '四 · 散云拼图', atlasView],
  rank: ['opening', '四 · 破漆揭榜', rankView],
  report: ['desk', '五 · 个人提交', reportView],
  end: ['opening', '终 · 回顾长卷', endView]
};

function jump(nextScene, event, useInk = true) {
  if (quiet() && nextScene !== 'sit') {
    toast('打坐即禁字诀 · 香未尽不可离席，请先独立完成三问。');
    return;
  }
  const doJump = () => {
    deactivateMirror();
    FX.AtlasClouds.unmount();
    if (nextScene !== 'atlas') atlasDrawer = '';
    if (nextScene === 'report') {
      reportTab = 'body';
      reportInlineTip = '';
    }
    if (nextScene === 'end') {
      endScrollTab = 'summary';
    }
    scrollFresh = nextScene === 'home';
    if (nextScene !== 'draw') slipFresh = false;
    if (dlg.open) dlg.close();
    s.scene = nextScene;
    save(event);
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

function paint() {
  main.classList.remove('interacting');
  const [artKey, , fn] = scenes[s.scene] || scenes.home;
  document.body.className = `${s.scene}${s.scene === 'draw' && s.id ? ' hasSlip' : ''}${s.low ? ' low' : ''}${quiet() ? ' silent' : ''}${mirrorActive ? ' holdingMirror' : ''}`;
  $('#scene').style.backgroundImage = `url(${art[artKey]})`;
  $('#mode').textContent = s.skip ? '快速试玩 · 已跳过等待' : '';
  if (window.GuanlanStage) publishChapter();
  main.innerHTML = fn();
  afterMount();
  tick();
}

function redraw(focusAction) {
  main.classList.add('interacting');
  const pos = scrollY;
  const prevProofScroll = $('#scrollBody')?.scrollTop || 0;
  const prevReportScroll = $('#reportScrollBody')?.scrollTop || 0;
  const prevEndScroll = $('#endScrollBody')?.scrollTop || 0;
  const [, , fn] = scenes[s.scene];
  if (window.GuanlanStage) publishChapter();
  main.innerHTML = fn();
  afterMount();
  const sb = $('#scrollBody');
  if (sb && prevProofScroll > 0) {
    sb.scrollTop = prevProofScroll;
    syncProofScrollViewport();
    positionActiveProofGlosses();
  }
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
  if (focusAction) {
    const b = main.querySelector(`[data-a="${focusAction}"]`) || document.querySelector(`[data-a="${focusAction}"]`);
    b?.focus({ preventScroll: true });
    if (innerWidth <= 760 && b) {
      const r = b.getBoundingClientRect();
      if (r.top < 80 || r.bottom > innerHeight - 40) b.scrollIntoView({ block: 'center', behavior: s.low ? 'instant' : 'smooth' });
    }
  }
}

function syncProofSectionTabs(activeKey) {
  proofSection = activeKey;
  $$('.scrollTab').forEach(btn => {
    const key = btn.dataset.a?.split('-')[1];
    const isAct = key === activeKey;
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-selected', String(isAct));
  });
}

function syncProofScrollViewport() {
  const vp = $('#scrollViewport');
  const sb = $('#scrollBody');
  const hint = $('#scrollMoreHint');
  const prog = $('#scrollProgressFill');
  const progTrack = $('#scrollProgressTrack');
  if (!vp || !sb) return;
  if (window.innerWidth <= 760) {
    vp.classList.remove('hasOverflow', 'canScrollUp', 'canScrollDown');
    if (hint) {
      hint.classList.add('isHidden');
      hint.setAttribute('aria-hidden', 'true');
    }
    if (progTrack) progTrack.classList.remove('active');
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
  if (prog && progTrack) {
    progTrack.classList.toggle('active', over);
    if (over) {
      const maxScroll = Math.max(1, sb.scrollHeight - sb.clientHeight);
      const minRatio = Math.min(0.92, Math.max(0.14, sb.clientHeight / Math.max(1, sb.scrollHeight)));
      const pct = (minRatio + (1 - minRatio) * Math.min(1, Math.max(0, sb.scrollTop / maxScroll))) * 100;
      prog.style.width = pct.toFixed(1) + '%';
    } else {
      prog.style.width = '100%';
    }
  }
  if (over && Date.now() >= scrollSpyLockUntil) {
    let activeKey = 'all';
    if (sb.scrollTop > 16) {
      if (sb.scrollTop + sb.clientHeight >= sb.scrollHeight - 28) {
        activeKey = 'exposure';
      } else {
        const headers = [...sb.querySelectorAll('.scrollSecHeader[data-sec-head]')];
        activeKey = 'overview';
        for (const h of headers) {
          if (h.offsetTop - sb.scrollTop <= 72) {
            activeKey = h.dataset.secHead;
          }
        }
      }
    }
    if (activeKey !== proofSection) {
      syncProofSectionTabs(activeKey);
    }
  }
}

function positionActiveProofGlosses() {
  const sents = $$('.sentenceBlock');
  if (!sents.length) return;
  if (window.innerWidth <= 760) {
    sents.forEach(sb => {
      const g = sb.querySelector('.marginGloss');
      if (g) {
        g.style.left = '';
        g.style.top = '';
        g.style.width = '';
        g.classList.remove('anchored');
      }
    });
    return;
  }
  const vp = $('#scrollViewport');
  if (!vp) return;
  const vpRect = vp.getBoundingClientRect();
  sents.forEach(sb => {
    const g = sb.querySelector('.marginGloss');
    if (!g) return;
    const isActive = sb.classList.contains('mirrorLit') || sb.classList.contains('snapReveal');
    if (!isActive) {
      g.classList.remove('anchored');
      return;
    }
    const r = sb.getBoundingClientRect();
    if (r.bottom <= vpRect.top + 6 || r.top >= vpRect.bottom - 6) {
      g.classList.remove('anchored');
      return;
    }
    const left = Math.round(Math.max(vpRect.left + 20, r.left + 30));
    const width = Math.round(Math.max(220, Math.min(vpRect.right - left - 12, r.width - 34)));
    g.style.left = left + 'px';
    g.style.width = width + 'px';
    const gh = Math.ceil(g.getBoundingClientRect().height || g.offsetHeight || 88);
    const visTop = Math.max(vpRect.top, r.top);
    const visBot = Math.min(vpRect.bottom, r.bottom);
    const padTop = 6;
    const padBot = 8;
    const gap = 8;
    const spaceBelow = (vpRect.bottom - padBot) - (visBot + gap);
    const spaceAbove = (visTop - gap) - (vpRect.top + padTop);
    let top;
    if (spaceBelow >= gh) {
      top = visBot + gap;
      g.classList.remove('above');
    } else if (spaceAbove >= gh) {
      top = visTop - gh - gap;
      g.classList.add('above');
    } else if (spaceBelow >= spaceAbove) {
      top = vpRect.bottom - gh - padBot;
      g.classList.remove('above');
    } else {
      top = vpRect.top + padTop;
      g.classList.add('above');
    }
    top = Math.max(vpRect.top + padTop, Math.min(vpRect.bottom - gh - padBot, top));
    g.style.top = Math.round(top) + 'px';
    g.classList.add('anchored');
  });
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
    const sb = $('#scrollBody');
    if (sb) {
      sb.addEventListener('scroll', () => {
        syncProofScrollViewport();
        positionActiveProofGlosses();
      }, { passive: true });
    }
    syncProofScrollViewport();
    positionActiveProofGlosses();
  }
  if (s.scene === 'scale') {
    const w = chosenWeigh();
    const locked = !!(s.metric && s.den && w && w.metric === s.metric && w.den === s.den);
    const targetDeg = locked ? 0 : (s.metric || s.den ? -4.2 : -8.5);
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
        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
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

/* ========== 01. 第一幕·入卷：实体横幅古卷任务书（双雕刻木轴 + 仿古宣纸绢帛 + 四步修行路线图） ========== */
function homeView() {
  return `<section class="missionScrollStage" aria-label="卷一任务书：五洲观澜">
    <article class="missionScroll ${scrollFresh && !s.low ? 'unfurling' : ''}">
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
          <!-- 四角细回纹折角 -->
          <g fill="none" stroke="#8a5a24" stroke-width="1.2" opacity=".78" vector-effect="non-scaling-stroke">
            <path d="M14 40 H31 V26 H24 V33 H28 M40 14 V31"/>
            <path d="M986 40 H969 V26 H976 V33 H972 M960 14 V31"/>
            <path d="M14 500 H31 V514 H24 V507 H28 M40 526 V509"/>
            <path d="M986 500 H969 V514 H976 V507 H972 M960 526 V509"/>
          </g>
        </svg>
        <div class="msInner">
          <div class="msLeft">
            <div class="msEyebrowRow">
              <span class="msEyebrow">卷一 · 散云图鉴 · 眼看喜</span>
              <span class="msSealStamp" aria-label="朱砂方印：任务书">任务书</span>
            </div>
            <h1 class="msTitle">五洲观澜</h1>
            <blockquote class="msQuestion">「死亡人数更多的国家，道路一定更危险吗？」</blockquote>
            <p class="msBrief">本关为全程个人独立修行。你将随机领取一国原始交通报告，借案头器物核验真数、校准尺度、于无 AI 静思中立下预判，最终拨开五洲迷雾，呈交属于你的中外对比长卷。</p>
            <div class="msContract">
              <span class="msContractLine">通关产出：五符验匣齐全 · 个人分析报告与自评呈卷</span>
              <span class="msDemoStamp">演示数据 · 非真实官方统计</span>
            </div>
          </div>
          <div class="msDivider" aria-hidden="true"></div>
          <div class="msRight">
            <div class="msRightHead">
              <span class="msRightKicker">本关四境修习路线</span>
              <span class="msRightRule" aria-hidden="true"></span>
            </div>
            <ol class="msRoadmap">
              ${QUEST_META.map(q => `<li class="msStep">
                <span class="msStepNode" aria-hidden="true"><em>${q.num}</em></span>
                <div class="msStepBody">
                  <b>${q.num} · ${q.name}</b>
                  <p>${q.desc}</p>
                </div>
              </li>`).join('')}
            </ol>
            <div class="msFooterAction">
              ${act('open', '<span class="orderSeal" aria-hidden="true">令</span><span>领命 · 前往摇签</span><span class="orderArrow" aria-hidden="true">→</span>', 'btnInkD btnScrollOrder', false, 'id="acceptOrderBtn"')}
            </div>
          </div>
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

/* ========== 02. 序·实体红头雕刻竹签弹射仪式 ========== */
function bambooSlipSvg(c) {
  const chars = [...c.name];
  const stepY = chars.length <= 2 ? 66 : 48;
  const startY = chars.length <= 2 ? 186 : 168;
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

      <!-- 中央竖排阴刻浮雕国名（浅金受光边 + 深墨炭刻字） -->
      ${chars.map((ch, idx) => {
        const cy = startY + idx * stepY;
        return `<text x="47.1" y="${cy + 1.1}" text-anchor="middle" fill="#ffedc0" opacity=".52" font-family="Songti SC,STSong,Noto Serif SC,serif" font-size="38" font-weight="700">${ch}</text>
        <text x="46" y="${cy}" text-anchor="middle" fill="#281406" font-family="Songti SC,STSong,Noto Serif SC,serif" font-size="38" font-weight="700">${ch}</text>`;
      }).join('')}

      <!-- 国别编号微刻 -->
      <line x1="33" y1="286" x2="59" y2="286" stroke="#7c4e1f" stroke-width=".65" opacity=".5"/>
      <text x="46" y="303" text-anchor="middle" fill="#643c15" font-family="Georgia,serif" font-size="10" letter-spacing="2" opacity=".84">${c.id.toUpperCase()} · 01</text>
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

function drawView() {
  const c = own();
  if (!c) {
    return `<section class="drawReadyStage" aria-label="摇筒领命，随机抽取本局国签">
      <header class="drawHeader">
        <h2 class="drawHeaderTitle">摇筒领命</h2>
        <p class="drawHeaderSub">六国同源不同境 · 按住或轻击签筒，随机摇出本局专属国签</p>
      </header>
      <div id="tubeZone" class="tubeZone" role="button" tabindex="0" data-a="draw" aria-label="长按或轻击青铜签筒，随机摇出本局国签">
        <div class="tubeRimGlow" aria-hidden="true"></div>
        <div class="tubeChargeRing" aria-hidden="true">
          <svg viewBox="0 0 86 86"><circle class="track" cx="43" cy="43" r="40"/><circle class="prog" cx="43" cy="43" r="40"/></svg>
        </div>
      </div>
      <div class="tubeActionDock">
        ${act('drawBtn', '<span>按住或轻击 · 摇筒出签</span><span class="inkArrow" aria-hidden="true">→</span>', 'btnInkD drawCylinderBtn', false, 'id="drawBtn"')}
      </div>
    </section>`;
  }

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
        <strong class="slipCountryName">${c.name}</strong>
        <span class="slipCountryEn">${c.en}</span>
        <span class="slipDot" aria-hidden="true">·</span>
        <span>观澜教学包 ${c.id.toUpperCase()}-01</span>
        <span class="slipDot" aria-hidden="true">·</span>
        <span>2023 年演示摘录</span>
      </div>
      <p class="slipQuote">${c.zh}</p>
      <div class="slipCtaWrap">
        ${act('read', `<span>携此签 · 启程译云</span><span class="inkArrow" aria-hidden="true">→</span>`, 'btnInkD slipEnterBtn', false, 'id="enterProofBtn"')}
      </div>
      <div class="slipMicroHint">点击发光竹签或按 Enter 键亦可直接入卷　·　正式领签已锁定本国</div>
    </div>
  </section>`;
}

/* ========== 03. 一·译云（干净古卷 + 游戏化青铜透雾镜 + 老猴子启发微对话 + 实体石兽古印落章） ========== */
function resetProof(id) {
  countryId = id || s.id;
  focusField = FIELDS.findIndex((_, i) => !s.proof[countryId]?.[i]);
  if (focusField < 0) focusField = 0;
  selection = -1;
  proofSection = 'all';
  scrollSpyLockUntil = 0;
  monkeyOpen = false;
  monkeyTopic = -1;
  monkeyWhisper = '';
  snapSentence = -1;
  deactivateMirror(false);
  s.exam = countryId;
}

function mirrorIconSvg() {
  return `<svg viewBox="0 0 54 54" width="40" height="40" aria-hidden="true">
    <defs>
      <radialGradient id="miGlass" cx="42%" cy="38%" r="55%">
        <stop offset="0%" stop-color="#fff4cc" stop-opacity=".45"/>
        <stop offset="55%" stop-color="#c99546" stop-opacity=".28"/>
        <stop offset="100%" stop-color="#4e3214" stop-opacity=".75"/>
      </radialGradient>
      <linearGradient id="miRim" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#5a3c19"/>
        <stop offset="35%" stop-color="#f2d288"/>
        <stop offset="70%" stop-color="#8b622b"/>
        <stop offset="100%" stop-color="#3c260e"/>
      </linearGradient>
    </defs>
    <path d="M35 35 L49 49" stroke="url(#miRim)" stroke-width="5" stroke-linecap="round"/>
    <circle cx="24" cy="24" r="18" fill="url(#miGlass)" stroke="url(#miRim)" stroke-width="3.2"/>
    <circle cx="24" cy="24" r="13.5" fill="none" stroke="#f7dc9b" stroke-width=".9" stroke-dasharray="3 2.5" opacity=".78"/>
    <path d="M14 17 A12 12 0 0 1 28 13" fill="none" stroke="#fff7df" stroke-width="1.6" stroke-linecap="round" opacity=".68"/>
  </svg>`;
}

function bronzeMirrorPropSvg() {
  return `<svg class="mirrorPropSvg" viewBox="0 0 112 112" width="84" height="84" aria-hidden="true">
    <defs>
      <radialGradient id="mpGlass" cx="40%" cy="36%" r="58%">
        <stop offset="0%" stop-color="#fff5d4" stop-opacity=".44"/>
        <stop offset="42%" stop-color="#d5a04b" stop-opacity=".22"/>
        <stop offset="78%" stop-color="#5d3f19" stop-opacity=".42"/>
        <stop offset="100%" stop-color="#221409" stop-opacity=".72"/>
      </radialGradient>
      <linearGradient id="mpBronze" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#4e3315"/>
        <stop offset="26%" stop-color="#f4d68f"/>
        <stop offset="52%" stop-color="#87612a"/>
        <stop offset="78%" stop-color="#e3be70"/>
        <stop offset="100%" stop-color="#34200c"/>
      </linearGradient>
      <linearGradient id="mpHandle" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#d8b062"/>
        <stop offset="40%" stop-color="#563718"/>
        <stop offset="75%" stop-color="#291709"/>
        <stop offset="100%" stop-color="#9e7434"/>
      </linearGradient>
    </defs>
    <!-- 雕花青铜手柄 -->
    <path d="M72 68 L99 95 C103 99 102 104 98 107 C94 109 89 108 86 104 L65 75 Z" fill="url(#mpHandle)" stroke="#241307" stroke-width="1.2"/>
    <path d="M68 75 L75 68 M77 86 L85 78 M88 97 L95 90" stroke="#f0cd80" stroke-width="1.6" stroke-linecap="round" opacity=".82"/>
    <circle cx="95" cy="100" r="2.8" fill="#180e06" stroke="#e4be70" stroke-width="1.1"/>
    <!-- 暖琥珀琉璃镜面与云雷纹铜圈 -->
    <circle cx="48" cy="48" r="33" fill="url(#mpGlass)"/>
    <circle cx="48" cy="48" r="34.5" fill="none" stroke="url(#mpBronze)" stroke-width="5.5"/>
    <circle cx="48" cy="48" r="37.6" fill="none" stroke="#1f1207" stroke-width="1.2"/>
    <circle cx="48" cy="48" r="34.5" fill="none" stroke="#fae0a0" stroke-width=".95" stroke-dasharray="4 3 1.5 3" opacity=".82"/>
    <circle cx="48" cy="48" r="29.5" fill="none" stroke="#ffebb8" stroke-width=".75" opacity=".42"/>
    <!-- 琉璃高光月牙 -->
    <path d="M28 34 A23 23 0 0 1 56 26" fill="none" stroke="#fff8e0" stroke-width="2.4" stroke-linecap="round" opacity=".68"/>
    <path d="M25 41 A24 24 0 0 1 28 36" fill="none" stroke="#fff8e0" stroke-width="1.8" stroke-linecap="round" opacity=".48"/>
    <!-- 四方位云雷纹铆钉 -->
    <g stroke="#fae0a0" stroke-width="1.2" fill="none" opacity=".9">
      <path d="M46 11 L48 15 L50 11 M46 85 L48 81 L50 85 M11 46 L15 48 L11 50 M85 46 L81 48 L85 50"/>
    </g>
  </svg>`;
}

function proofView() {
  const id = countryId || s.id;
  const c = C(id);
  const bits = getBits(c);
  const p = s.proof[id] || {};
  const n = Object.keys(p).length;
  const allSents = getSentences(c).map((st, idx) => ({ ...st, idx }));
  const totalWords = allSents
    .map(st => st.en(i => bits[i]))
    .join(' ')
    .replace(/<[^>]+>/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  const token = i => {
    const isSel = i === selection;
    const isAnyStamped = Object.values(p).some(a => a.i === i);
    const wordBtn = act('frag-' + i, bits[i], 'word ' + (isSel ? 'selected' : isAnyStamped ? 'marked' : ''), !!s.done);
    if (isSel) {
      return `<span class="wordSelWrap">${wordBtn}<button type="button" class="quickStampPin" data-a="stamp" title="快捷落印（或按 Space / 轻按右下石兽印）" aria-label="快捷落印">印</button></span>`;
    }
    return wordBtn;
  };

  const drawerReply = monkeyTopic >= 0
    ? MONKEY_QA[monkeyTopic].a
    : '天命人且慢动手。老朽只讲概念口径、不评判对错，亦不替你点破真数——有哪处疑惑不妨发问。';

  const sectionTabs = [
    { key: 'all', label: '全文' },
    ...REPORT_SECTIONS.map(sec => ({ key: sec.key, label: sec.tab }))
  ];

  let renderedSec = '';
  const bodyHtml = allSents.map(st => {
    const idx = st.idx;
    const numLabel = String(idx + 1).padStart(2, '0');
    let secHeaderHtml = '';
    if (st.sec !== renderedSec) {
      renderedSec = st.sec;
      const meta = REPORT_SECTIONS.find(x => x.key === st.sec);
      if (meta) {
        secHeaderHtml = `
          <div class="scrollSecHeader" data-sec-head="${meta.key}">
            <span class="secRoman">${meta.roman}</span>
            <span class="secEn" lang="en">${meta.en}</span>
            <span class="secZh">${meta.zh}</span>
          </div>`;
      }
    }
    return `${secHeaderHtml}
      <div class="sentenceBlock ${snapSentence === idx ? 'snapReveal' : ''}" data-sent="${idx}" data-sec="${st.sec}">
        ${act('sent-' + idx, numLabel, 'sentIdx ' + (snapSentence === idx ? 'active' : ''), false, `title="点击展开或执青铜透雾镜照看第 ${idx + 1} 段眉批"`)}
        <div class="enLine" lang="en">${st.en(token)}</div>
        <aside class="marginGloss ${idx >= 3 ? 'above' : ''}" role="note" aria-label="第 ${idx + 1} 段古卷眉批译注">
          <div class="glossMeta">古卷眉批 · 第 ${numLabel} 段</div>
          <p><strong>译注：</strong>${clean(st.zh)}</p>
          <p class="glossTerm"><strong>术语：</strong>${clean(st.term)}</p>
        </aside>
      </div>`;
  }).join('');

  return `<div class="proofDesk">
    <section class="sheetRevealWrap" aria-label="${c.name}英文长篇演示报告">
      <header class="scrollPaperHead">
        <div class="scrollHeadRow">
          <div class="source">观澜教学包 ／ ${id.toUpperCase()}-01 · 演示长报</div>
          <nav class="scrollSectionTabs" role="tablist" aria-label="古籍折页小节签">
            ${sectionTabs.map(tb => `<button type="button" class="scrollTab ${proofSection === tb.key ? 'active' : ''}" data-a="scrollSec-${tb.key}" role="tab" aria-selected="${proofSection === tb.key}">${tb.label}</button>`).join('')}
          </nav>
        </div>
        <div class="scrollTitleRow">
          <h3>${c.en}<small>Road Safety Digest</small></h3>
          <span class="scrollWordMeta">共 ${allSents.length} 段 · 约 ${totalWords} 词 · 演示数据</span>
        </div>
        <div class="scrollProgressTrack" id="scrollProgressTrack" aria-hidden="true">
          <span class="scrollProgressFill" id="scrollProgressFill"></span>
        </div>
      </header>
      <div class="scrollViewport" id="scrollViewport">
        <div class="scrollFade top" aria-hidden="true"></div>
        <div class="scrollBody" id="scrollBody" tabindex="0" aria-label="羊皮古卷正文阅读窗">
          ${bodyHtml}
          <div class="scrollColophon">— 卷末注：本卷为观澜教学包演示报告（非真实官方统计），年度行驶里程为虚拟练习数值。 —</div>
        </div>
        <div class="scrollFade bottom" aria-hidden="true"></div>
        <button type="button" class="scrollMoreHint" id="scrollMoreHint" data-a="scrollMore" aria-label="下滑阅览余卷（共 ${allSents.length} 段）">↓ 下滑阅览余卷（共 ${allSents.length} 段）</button>
      </div>
    </section>

    <section class="proofSide" aria-label="右案摘证落印台">
      <div class="proofTierTop">
        ${title((id === s.id ? '本人国签' : '五洲来卷') + ' ／ ' + c.name, '摘证落印')}
        <div class="runes" role="group" aria-label="四枚验核玉符">
          ${FIELDS.map((f, i) => {
            const rec = p[i];
            const isPreview = focusField === i && selection >= 0;
            const echoText = isPreview
              ? shortRuneVal(bits[selection])
              : (rec ? shortRuneVal(rec.text) : '待摘');
            const echoCls = isPreview ? 'preview' : (rec ? 'filled' : 'pending');
            const runeCls = [
              'rune',
              focusField === i ? 'chosen' : '',
              rec ? 'ink' : ''
            ].filter(Boolean).join(' ');
            return act(
              'field-' + i,
              `<span class="runeTitle">${f.slice(0, -1)}</span><span class="runeEcho ${echoCls}" title="${clean(isPreview ? bits[selection] : (rec ? rec.text : '待摘'))}">${clean(echoText)}</span>${rec ? '<span class="runeStamp">已摘</span>' : ''}`,
              runeCls,
              false,
              `aria-pressed="${focusField === i}"`
            );
          }).join('')}
        </div>
      </div>

      <div class="proofTierMid">
        <div class="deskArtifacts">
          <button type="button" id="mirrorCradleBtn" class="artifactSlot mirrorCradleBtn ${mirrorActive ? 'empty' : 'resting'}" data-a="toggleMirror" aria-pressed="${mirrorActive}" title="${mirrorActive ? '点击空镜托归位青铜透雾镜（或右键 / Esc）' : '点击拾起青铜透雾镜照卷显译（快捷键 Q）'}">
            <span class="cradleTray">
              ${mirrorActive
                ? `<span class="cradleEmptyGhost" aria-hidden="true"><span>镜位已空</span></span>`
                : bronzeMirrorPropSvg()}
            </span>
            <span class="artifactLabel">
              <b>${mirrorActive ? '已执镜' : '青铜透雾镜'}</b>
              <small>${mirrorActive ? '右键 / Esc 归位' : '点击拾起 · 键 Q'}</small>
            </span>
          </button>

          <button type="button" id="monkeyAvatarBtn" class="artifactSlot monkeyAvatarBtn ${monkeyOpen ? 'active' : ''}" data-a="toggleMonkey" aria-expanded="${monkeyOpen}" title="点击向老猴子请教概念与自查方法">
            <span class="monkeyMedallion">
              <span class="monkeyHalo" aria-hidden="true"></span>
              <img src="${art.monkey}" alt="老猴子头像" class="monkeyAvatarImg">
            </span>
            <span class="artifactLabel">
              <b>${monkeyOpen ? '收起解惑' : '请教老猴子'}</b>
              <small>概念口径 · 启发解惑</small>
            </span>
          </button>
        </div>

        ${monkeyOpen ? `
          <div class="monkeyDrawer" role="region" aria-label="老猴子启发式微对话">
            <div class="monkeyDrawerHead">
              <span class="mdWho"><img src="${art.monkey}" alt="" aria-hidden="true"><b>老猴子 · 案前解惑</b></span>
              <button type="button" class="mdClose" data-a="toggleMonkey" aria-label="收起对话">×</button>
            </div>
            <p class="monkeyReply" aria-live="polite">${clean(drawerReply)}</p>
            <div class="monkeyChips" role="group" aria-label="概念与方法启发提问">
              ${MONKEY_QA.map((qa, idx) => act('askMonkey-' + idx, qa.q, 'monkeyChip ' + (monkeyTopic === idx ? 'asked' : ''))).join('')}
            </div>
          </div>
        ` : (monkeyWhisper ? `
          <div class="monkeyBubble" role="status" aria-live="polite">
            <span class="mbTag">老猴子</span>${clean(monkeyWhisper)}
          </div>
        ` : '')}
      </div>

      <div class="proofTierBot">
        <div class="evidenceStrip ${selection >= 0 ? 'hasSel' : ''}">
          <span class="evField">${fieldNames[focusField]}</span>
          <span class="evVal">
            ${selection >= 0
              ? `<strong>${clean(bits[selection])}</strong>`
              : (p[focusField]
                ? `<em class="evMarked">${clean(p[focusField].text)}</em>`
                : `<em class="evPrompt">在左卷点选「${fieldNames[focusField]}」对应英文</em>`)}
          </span>
          <span class="evCount">${n} / 4</span>
        </div>

        <div class="mobileStampRow">
          ${act('stamp', '轻按石兽印 · 落章', 'btnInkD mobileStampBtn', selection < 0)}
        </div>

        ${n === 4 && selection < 0 ? `
          <div class="proofFinishWrap">
            ${act('finishProof', `<span>${id === s.id ? '携四证 · 前往青铜天平' : '携四证 · 核验散云'}</span><span class="inkArrow" aria-hidden="true">→</span>`, 'btnInkD proofFinishBtn', false, 'id="finishProofBtn"')}
          </div>
        ` : ''}

        <div class="proofFooterMeta">
          <span class="proofTrace">透雾镜照雾 ${s.aiUsage.mirror.length} 次 · 请教老猴子 ${s.aiUsage.monkey.length} 次</span>
          ${id === s.id ? '' : act('backAtlas', '暂收卷宗，返回海图', 'link')}
        </div>
      </div>
    </section>
  </div>
  <button type="button" id="stoneSealBtn" class="stoneSealBtn ${selection >= 0 ? 'ready' : ''} ${n === 4 && selection < 0 ? 'settled' : ''}" data-a="stamp" ${selection < 0 ? 'disabled' : ''} aria-label="${selection >= 0 ? '轻按右下角石兽古印落章' : '请先在左卷点选对应英文证据，再按石兽古印落章'}">
    <span class="sealAura" aria-hidden="true"></span>
    <span class="sealLiftGhost" aria-hidden="true"></span>
    <span class="sealTag">${selection >= 0 ? '轻按石兽印 · 落章' : '石兽古印'}</span>
  </button>`;
}

function sealEvidence() {
  if (selection < 0 || s.done) return;
  const stamped = focusField;
  const id = countryId || s.id;
  const txt = getBits(C(id))[selection];

  s.proof[id] = s.proof[id] || {};
  s.proof[id][focusField] = { i: selection, text: txt, at: Date.now() };
  save(`${C(id).name} · ${FIELDS[focusField]} ← ${txt}（已摘）`);

  SFX.play('cinnabarSeal');
  FX.shakeDesk();

  const sealElPre = $('#stoneSealBtn');
  const sealRect = sealElPre?.getBoundingClientRect();
  const runeRect = $$('.rune')[stamped]?.getBoundingClientRect();

  selection = -1;
  const next = FIELDS.findIndex((_, i) => !s.proof[id][i]);
  if (next >= 0) focusField = next;
  monkeyWhisper = next < 0
    ? '四符皆已落印留痕。天命人可携此四证步入下一境，最终参考答案将于呈卷后终幕长卷揭晓。'
    : `「${FIELDS[stamped]}」朱砂已落，已忠实记录原答，请续摘「${FIELDS[focusField]}」。`;

  const allDone = Object.keys(s.proof[id]).length === 4;
  redraw(allDone ? 'finishProof' : 'field-' + focusField);
  $$('.rune')[stamped]?.classList.add('just');

  if (!s.low) {
    const sealBtn = $('#stoneSealBtn');
    if (sealBtn) {
      sealBtn.classList.remove('slamming');
      void sealBtn.offsetWidth;
      sealBtn.classList.add('slamming');
    }
    if (sealRect && sealRect.width > 0) {
      FX.cinnabarBurst(sealRect.left + sealRect.width / 2, sealRect.top + sealRect.height / 2, 30);
    }
    if (runeRect) {
      FX.cinnabarBurst(runeRect.left + runeRect.width / 2, runeRect.top + runeRect.height / 2, 18);
    }
  }
}

/* ========== 04. 二·归一（立体铜权玉砝落盘 + 物理阻尼青铜天平 + 极简无框鎏金算式） ========== */
function shortDenVal(k, val) {
  if (k === 'vkm') return (val / 1e9).toFixed(val % 1e9 ? 1 : 0) + 'B';
  if (val >= 1e9) return (val / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
  if (val >= 1e6) return (val / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  return num(val);
}

function scaleView() {
  const c = own();
  const u = UNITS[s.metric];
  const d = UNITS[s.den];
  const w = chosenWeigh();
  const ready = !!(u && d);
  const locked = !!(ready && w && w.metric === s.metric && w.den === s.den);
  const keys = Object.keys(UNITS);
  const liveVal = ready ? (c.deaths / c[s.den] * u.factor).toFixed(2) : '—';
  const deathsTxt = `${num(c.deaths)} 人`;
  const deathsFont = deathsTxt.length >= 9 ? 14.2 : deathsTxt.length >= 8 ? 15.4 : 16.6;
  const jadeTitle = u ? u.title : '';
  const jadeFont = jadeTitle.length >= 5 ? 10.2 : 11.6;
  const denTitle = d ? (d.den === '年度行驶里程' ? '行驶里程' : d.den) : '';
  const denFont = denTitle.length >= 5 ? 10.2 : 11.2;

  const monkeyNote = locked
    ? `称衡已记！已忠实保留「${liveVal} ${u.label}」（分母：${d.den}），可携此自选结果入定听雪打坐。`
    : (u && !d
      ? `「${u.title}」玉砝已入右盘，再择一枚分母铜牌即可完成称衡。`
      : (!u && d
        ? `「${d.den}」铜牌已入右盘，再择一枚口径玉砝即可完成称衡。`
        : '拖拽或点选右侧玉砝与铜牌入盘，自主搭配尺度与暴露分母并记录结果。'));

  return `
  <div class="scaleMechWrap" aria-hidden="true">
    <div class="scaleMech ${locked ? 'leveled' : ''}">
      <svg viewBox="0 0 1000 562" preserveAspectRatio="none">
        <defs>
          <!-- 古铜游标横梁渐变 -->
          <linearGradient id="vBeam" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#3c2811"/>
            <stop offset="16%" stop-color="#9e7438"/>
            <stop offset="36%" stop-color="#d8b064"/>
            <stop offset="50%" stop-color="#f6dca0"/>
            <stop offset="64%" stop-color="#d4aa5d"/>
            <stop offset="84%" stop-color="#8b632c"/>
            <stop offset="100%" stop-color="#38230e"/>
          </linearGradient>
          <linearGradient id="vBeamVert" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#f8df9c"/>
            <stop offset="38%" stop-color="#b58740"/>
            <stop offset="78%" stop-color="#5d411c"/>
            <stop offset="100%" stop-color="#2b1b0a"/>
          </linearGradient>
          <!-- 归平琥珀金流光 -->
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
          <!-- 左盘：亡数古铜权 3D 倒角金属渐变 -->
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
          <!-- 右盘：口径翡翠玉砝 3D 渐变 -->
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
          <!-- 右盘：分母古铜铭牌 3D 渐变 -->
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
          <!-- 鎏金秤盘碗内壁与前唇浮雕 -->
          <linearGradient id="bowlInside" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#6e4718"/>
            <stop offset="28%" stop-color="#d2a04b"/>
            <stop offset="55%" stop-color="#f8d888"/>
            <stop offset="82%" stop-color="#b88435"/>
            <stop offset="100%" stop-color="#583712"/>
          </linearGradient>
          <linearGradient id="bowlFrontLip" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#482c0d"/>
            <stop offset="22%" stop-color="#a8762c"/>
            <stop offset="48%" stop-color="#f0c872"/>
            <stop offset="76%" stop-color="#a8752b"/>
            <stop offset="100%" stop-color="#3d240b"/>
          </linearGradient>
          <radialGradient id="veilMist" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#07181d" stop-opacity=".86"/>
            <stop offset="64%" stop-color="#07181d" stop-opacity=".54"/>
            <stop offset="100%" stop-color="#07181d" stop-opacity="0"/>
          </radialGradient>
          <filter id="panObjShadow" x="-20%" y="-20%" width="140%" height="145%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.4" flood-color="#080502" flood-opacity=".68"/>
          </filter>
          <filter id="goldGlowBlur" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.4" result="b"/>
            <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>

        <!-- 顶部翡翠玉珠与中央玉枢平衡仪刻度弧 -->
        <circle class="calibGlow" cx="294" cy="74" r="28" fill="url(#jadeOrbGlow)"/>
        <circle class="calibGlow" cx="294" cy="140" r="66" fill="url(#amberDial)"/>
        <path class="calibArc" d="M248 106 A56 56 0 0 1 340 106" fill="none" stroke="#e4c27958" stroke-width="1.4" stroke-dasharray="2.5 5"/>
        <line x1="294" y1="84" x2="294" y2="93" stroke="${locked ? '#fff1b8' : '#e5c176'}" stroke-width="2" stroke-linecap="round"/>

        <!-- 左盘（2.5D 真实雕刻鎏金碗 + 严格重力垂直金链）：真实坐落于鎏金碗底的立体「亡数铜权」 -->
        <g class="leftPanGroup">
          <!-- 后方中链（穿行于铜权背后，绝不遮挡文字） -->
          <line x1="126" y1="158" x2="126" y2="322" stroke="#d4aa58" stroke-width="1.4" stroke-dasharray="3.2 1.8" opacity=".78"/>
          <!-- 真实写实鎏金碗后内壁 -->
          <image href="${art.scalePanLB}" x="34" y="316" width="184" height="52" preserveAspectRatio="none"/>
          <!-- 盘底柔影 -->
          <ellipse cx="126" cy="333.5" rx="53" ry="6.2" fill="#1a0d03" opacity=".72"/>

          <!-- 立体古铜倒角「亡数铜权」 -->
          <g class="bronzeWeightObj" filter="url(#panObjShadow)">
            <ellipse cx="126" cy="268" rx="10.8" ry="6" fill="none" stroke="url(#bronzeTop)" stroke-width="3"/>
            <ellipse cx="126" cy="268" rx="6" ry="3" fill="#120c06"/>
            <path d="M111 275 L141 275 L145 280 L107 280 Z" fill="url(#bronzeTop)" stroke="#3e270f" stroke-width=".9"/>
            <polygon points="85,280 167,280 175,326 77,326" fill="url(#bronzeBody)" stroke="#3d270f" stroke-width="1.2"/>
            <polygon points="85,280 92,283 85,324 77,326" fill="#e9c478" opacity=".36"/>
            <polygon points="167,280 160,283 167,324 175,326" fill="#180e05" opacity=".48"/>
            <path d="M73 325 L179 325 L175 335 Q126 339 77 335 Z" fill="url(#bronzeTop)" stroke="#3a230c" stroke-width="1"/>
            <polygon points="93,285 159,285 165,321 87,321" fill="url(#bronzeFace)" stroke="#c79b50" stroke-width=".95" opacity=".96"/>
            <text x="126" y="296.5" text-anchor="middle" fill="#cfa968" font-size="8.8" font-weight="600" letter-spacing="1.6" font-family="Songti SC,serif">已核亡数</text>
            <text x="126" y="314.5" text-anchor="middle" fill="#fff2cc" font-size="${deathsFont}" font-weight="700" font-family="Georgia,Songti SC,serif">${deathsTxt}</text>
          </g>

          <!-- 真实写实雕云鎏金碗前唇（包覆铜权底座前缘，营造真正坐落碗底的立体遮挡） -->
          <image href="${art.scalePanLF}" x="34" y="316" width="184" height="52" preserveAspectRatio="none"/>

          <!-- 前方左右双金链 + 顶部挂环（清晰完整，零遮挡） -->
          <line x1="126" y1="158" x2="44" y2="327" stroke="#f0cc7c" stroke-width="1.65" stroke-dasharray="3.6 1.5"/>
          <line x1="126" y1="158" x2="208" y2="327" stroke="#f0cc7c" stroke-width="1.65" stroke-dasharray="3.6 1.5"/>
          <circle cx="126" cy="158" r="4.6" fill="none" stroke="#f6d588" stroke-width="1.8"/>
        </g>

        <!-- 右盘（2.5D 真实雕刻鎏金碗 + 落盘下沉回弹）：暖金落砝光环 + 立体口径玉砝 + 古铜分母铭牌 -->
        <g class="rightPanGroup">
          <!-- 后方中链 -->
          <line x1="463" y1="158" x2="463" y2="322" stroke="#d4aa58" stroke-width="1.4" stroke-dasharray="3.2 1.8" opacity=".78"/>
          <!-- 真实写实鎏金碗后内壁 -->
          <image href="${art.scalePanRB}" x="371" y="316" width="184" height="52" preserveAspectRatio="none"/>

          <!-- 右盘暖金落砝接收光环（坐落碗底透视椭圆） -->
          <g class="panTargetHalo ${!ready ? 'breathing' : ''} ${lastScaleDrop ? 'rippling' : ''}">
            <ellipse class="haloOuter" cx="463" cy="331" rx="64" ry="8.2" fill="none" stroke="#f8d278" stroke-width="1.6"/>
            <ellipse class="haloInner" cx="463" cy="331" rx="46" ry="5.6" fill="#f7cb6a" fill-opacity=".18" stroke="#ffe5a0" stroke-width="1" stroke-dasharray="4 3"/>
          </g>

          ${!u && !d ? `
            <text class="panEmptyWhisper" x="463" y="312" text-anchor="middle" fill="#f5e0b0" font-size="10.8" letter-spacing="1.2" font-family="Songti SC,serif">拖入或点选玉砝</text>
          ` : ''}

          <!-- 1) 立体「口径玉砝」（坐落右盘左后方，留足与左侧金链的净空） -->
          ${u ? `
            <g class="seatedJadeObj ${lastScaleDrop === 'metric' ? 'justDropped' : ''}" filter="url(#panObjShadow)">
              <ellipse cx="435" cy="333.5" rx="31" ry="4.8" fill="#0c1a15" opacity=".72"/>
              <ellipse cx="435" cy="274" rx="7.6" ry="4.2" fill="none" stroke="url(#jadeCrown)" stroke-width="2.5"/>
              <path d="M423 280 L447 280 L451 284.5 L419 284.5 Z" fill="url(#jadeCrown)" stroke="#1b4338" stroke-width=".85"/>
              <polygon points="411,284.5 459,284.5 465,327 405,327" fill="url(#jadeBody)" stroke="${locked ? '#fce29a' : '#7ab8a3'}" stroke-width="1.15"/>
              <polygon points="411,284.5 416,287 411,325 405,327" fill="#b7f0dc" opacity=".28"/>
              <polygon points="459,284.5 454,287 459,325 465,327" fill="#081613" opacity=".46"/>
              <polygon points="415,289 455,289 459,321 411,321" fill="#102b25" fill-opacity=".68" stroke="#d8b56c" stroke-width=".85"/>
              <text x="435" y="300" text-anchor="middle" fill="#a8decb" font-size="7.6" letter-spacing="1.1" font-family="Songti SC,serif">口径玉砝</text>
              <text x="435" y="314.5" text-anchor="middle" fill="#fff2cc" font-size="${jadeFont}" font-weight="700" font-family="Songti SC,serif">${jadeTitle}</text>
              <path d="M403 326 L467 326 L464 335 Q435 338 406 335 Z" fill="url(#jadeCrown)" opacity=".88" stroke="#183d33" stroke-width=".85"/>
            </g>
          ` : (d ? `
            <g class="panGhostSlot" opacity=".76">
              <ellipse cx="432" cy="331" rx="23" ry="4" fill="none" stroke="#8fd2bc" stroke-width="1" stroke-dasharray="3 2.5"/>
              <text x="432" y="321" text-anchor="middle" fill="#bfe8d9" font-size="9.5" font-family="Songti SC,serif">待选玉砝</text>
            </g>
          ` : '')}

          <!-- 2) 立体「古铜分母铭牌」（坐落右盘右前方，留足与右侧金链的 8px 净空） -->
          ${d ? `
            <g class="seatedBronzeObj ${lastScaleDrop === 'den' ? 'justDropped' : ''}" filter="url(#panObjShadow)">
              <ellipse cx="490" cy="334.5" rx="31" ry="4.6" fill="#180d04" opacity=".74"/>
              <polygon points="462,294 518,294 521,332 459,332" fill="url(#tabletBronze)" stroke="#f1cc7e" stroke-width="1.15"/>
              <polygon points="462,294 518,294 515,298 465,298" fill="#ffebb6" opacity=".46"/>
              <polygon points="465.5,299 514.5,299 517,328 463,328" fill="url(#tabletFace)" stroke="#c79b4e" stroke-width=".8"/>
              <text x="490" y="311" text-anchor="middle" fill="#f7e2b2" font-size="${denFont}" font-weight="700" font-family="Songti SC,serif">${denTitle}</text>
              <text x="490" y="323.5" text-anchor="middle" fill="#e7c989" font-size="9.6" font-weight="700" font-family="Georgia,serif">${shortDenVal(s.den, c[s.den])}</text>
            </g>
          ` : (u ? `
            <g class="panGhostSlot" opacity=".8">
              <ellipse cx="493" cy="331" rx="23" ry="4" fill="none" stroke="#f0c979" stroke-width="1" stroke-dasharray="3 2.5"/>
              <text x="493" y="321" text-anchor="middle" fill="#f5dca5" font-size="9.5" font-family="Songti SC,serif">待配铜牌</text>
            </g>
          ` : '')}

          <!-- 真实写实雕云鎏金碗前唇（包覆玉砝与铜牌底座前缘） -->
          <image href="${art.scalePanRF}" x="371" y="316" width="184" height="52" preserveAspectRatio="none"/>

          <!-- 前方左右双金链 + 顶部挂环（清晰完整，零遮挡） -->
          <line x1="463" y1="158" x2="381" y2="327" stroke="#f0cc7c" stroke-width="1.65" stroke-dasharray="3.6 1.5"/>
          <line x1="463" y1="158" x2="545" y2="327" stroke="#f0cc7c" stroke-width="1.65" stroke-dasharray="3.6 1.5"/>
          <circle cx="463" cy="158" r="4.6" fill="none" stroke="#f6d588" stroke-width="1.8"/>
        </g>

        <!-- 2.5D 真实雕刻古铜绿锈横梁（原画云纹横梁随阻尼真摆动，零静态残影，归平触发琥珀金光向两侧流淌） -->
        <g class="beamGroup">
          <image href="${art.scaleBeam}" x="82" y="116" width="426" height="52" preserveAspectRatio="none"/>
          <!-- 左右挂钩扣耳 -->
          <circle cx="126" cy="148.5" r="3.6" fill="#d9b162" stroke="#422a0f" stroke-width="1.1"/>
          <circle cx="463" cy="148.5" r="3.6" fill="#d9b162" stroke="#422a0f" stroke-width="1.1"/>
          <!-- 归平琥珀金流光（沿真实青铜横梁由中央玉枢向两侧流淌） -->
          <path class="beamFlowStream beamFlowL" d="M294 140 L118 140" fill="none" stroke="url(#goldStreamL)" stroke-width="3.4" stroke-linecap="round" filter="url(#goldGlowBlur)"/>
          <path class="beamFlowStream beamFlowR" d="M294 140 L470 140" fill="none" stroke="url(#goldStreamR)" stroke-width="3.4" stroke-linecap="round" filter="url(#goldGlowBlur)"/>
        </g>

        <!-- 中央翡翠玉枢指针（细腻雕金矛针 + 翠玉枢心） -->
        <g class="needleArm">
          <polygon points="294,85 290.5,140 297.5,140" fill="#ffe69f" stroke="#4f3311" stroke-width=".9"/>
          <circle cx="294" cy="140" r="8.5" fill="#1e3c34" stroke="#ecc778" stroke-width="1.8"/>
          <circle cx="294" cy="140" r="4.8" fill="${locked ? '#ffe9a8' : '#6cb39c'}" stroke="#2d5a4d" stroke-width=".9"/>
          <circle cx="294" cy="140" r="2.1" fill="#fff6d6"/>
        </g>
      </svg>
    </div>
  </div>
  <div class="panDropZone" id="panDropZone" aria-hidden="true"><span>松手落入右秤盘</span></div>

  <section class="measures scalePanel" aria-label="青铜天平定尺度操作区">
    <header class="scaleHeader">
      ${title('二 · 归一　／　' + c.name, '青铜天平定尺度')}
      <p class="scaleQuestion">同一笔亡数（${num(c.deaths)} 人），换一把尺与分母，轻重截然不同。</p>
    </header>

    <div class="scaleSlotGroup">
      <div class="scaleSlotLabel">
        <span>壹 · 择口径玉砝</span>
        <small>拖拽入右盘，或直接点选</small>
      </div>
      <div class="options scaleOptions" role="group" aria-label="目标口径玉砝">
        ${keys.map(k => act(
          'unit-' + k,
          `<span class="slotCrest" aria-hidden="true"></span><span class="slotTitle">${UNITS[k].title}</span><small>${k === 'pop' ? '以人为尺' : k === 'vehicles' ? '以车为尺' : '以里程为尺'}</small>${s.metric === k ? '<i class="slotInPan">已入盘</i>' : ''}`,
          'weight ' + (s.metric === k ? 'chosen' : ''),
          !!s.done,
          `data-drag-kind="metric" data-drag-val="${k}" aria-pressed="${s.metric === k}"`
        )).join('')}
      </div>
    </div>

    <div class="scaleSlotGroup">
      <div class="scaleSlotLabel">
        <span>贰 · 配分母铜牌</span>
        <small>择一暴露分母落入右盘</small>
      </div>
      <div class="options scaleOptions" role="group" aria-label="暴露分母铜牌">
        ${keys.map(k => act(
          'den-' + k,
          `<span class="slotTitle">${UNITS[k].den}</span><small class="slotNum">${num(c[k])}</small>${s.den === k ? '<i class="slotInPan">已入盘</i>' : ''}`,
          'tablet ' + (s.den === k ? 'chosen' : ''),
          !!s.done,
          `data-drag-kind="den" data-drag-val="${k}" aria-pressed="${s.den === k}"`
        )).join('')}
      </div>
    </div>

    <!-- 无框鎏金算式主角：仅以极细上下古铜金线托出等宽算式、实时换算结果与忠实留痕篆印 -->
    <div class="scaleEquation ${locked ? 'isBalanced' : ''}" aria-live="polite">
      <div class="eqExpr">${num(c.deaths)} ÷ ${d ? num(c[s.den]) : '？'} × ${u ? num(u.factor) : '？'}</div>
      <div class="eqResultRow">
        <strong class="eqValue">= ${liveVal}</strong>
        <span class="eqUnit">${u ? u.label : '待定尺度'}</span>
        ${locked ? '<span class="scaleSeal ok">已称衡留痕</span>' : ''}
      </div>
      <p class="eqFootnote">忠实保留你的自选口径与算式结果；完整参考答案与对照解析将于呈卷后终幕长卷揭晓。</p>
    </div>

    <!-- 统一复用黑神话圆章头像的老猴子极轻无框陪护语录 -->
    <div class="scaleMonkeyLine" aria-live="polite">
      <span class="scaleMonkeyCoin" aria-hidden="true">
        <img src="${art.monkey}" alt="">
      </span>
      <p>${clean(monkeyNote)}</p>
    </div>

    <!-- 方案 D「松烟浓墨藏朱锋」主动作钮（未称衡静默弱态，称衡后亮起暖朱金锋）+ 轻置重选称衡 -->
    <div class="scaleActionRow">
      ${act(
        'sit',
        '<span>携尺入定 · 前往听雪打坐</span><span class="inkArrow" aria-hidden="true">→</span>',
        'btnInkD scaleMainBtn ' + (locked ? 'armed' : 'dormant'),
        !locked,
        'id="scaleSitBtn"'
      )}
      ${(u || d) ? act('again', '重选称衡', 'link scaleResetBtn', !!s.done) : ''}
    </div>
  </section>`;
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

function sitMissingPrompt() {
  if (waiting() > 0) return { msg: `长香尚余 ${fmtTimer(waiting())}，请待香尽后再火漆封签。`, focus: null };
  if (!notesComplete('what')) return { msg: '请先简述「一 · 本国近年事故有何特点？」。', focus: '[data-note="what"]' };
  if (!notesComplete('why')) return { msg: '请先简述「二 · 你认为可能的成因是什么？」。', focus: '[data-note="why"]' };
  if (!s.prediction) return { msg: '请先在「三 · 预判每十万人死亡率最高国」中择一国邦木牌。', focus: '.sitPickBtn' };
  if (!notesComplete('reason')) return { msg: '请简述「预判理由」后再火漆封签。', focus: '[data-note="reason"]' };
  return null;
}

function sitAnswersReady() {
  return !!(s.prediction && notesComplete('what', 'why', 'reason'));
}

function sitSealBtnState(t) {
  if (t > 0) return 'dormant';
  return sitAnswersReady() ? 'armed' : 'pending';
}

function sitSealBtnHtml(t) {
  if (t > 0) return `<span>香尽可封签 · ${fmtTimer(t)}</span>`;
  if (!sitAnswersReady()) return '<span>答完三问 · 可火漆封签</span>';
  return '<span>火漆封签 · 出定</span><span class="inkArrow" aria-hidden="true">→</span>';
}

function syncSitSealBtn() {
  const btn = $('[data-a="sealSit"]');
  if (!btn) return;
  const t = waiting();
  const state = sitSealBtnState(t);
  btn.disabled = t > 0;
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
  if (!s.started) {
    return {
      phase: 'idle',
      timeText: '05:00',
      seal: '禁',
      badgeText: '禁字诀 · 待入定',
      tip: '点炉入定后计五分钟，期间青铜透雾镜暂退'
    };
  }
  if (s.sealed) {
    return {
      phase: 'done',
      timeText: '00:00',
      seal: '解',
      badgeText: '香尽出定 · 禁字已解',
      tip: '已火漆封签出定，青铜透雾镜与散云图鉴已解封'
    };
  }
  const t = waiting();
  if (t === 0) {
    return {
      phase: 'ready',
      timeText: '00:00',
      seal: '禁',
      badgeText: '香尽待封签 · 禁字仍封',
      tip: '长香已尽，请完成三问并火漆封签后解封禁字诀'
    };
  }
  return {
    phase: 'active',
    timeText: fmtTimer(t),
    seal: '禁',
    badgeText: '禁字诀 · AI 暂退',
    tip: '香尽封签后青铜透雾镜自动解封'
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
  const locked = !!s.sealed;
  const active = !!s.started;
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
  </div>
  ${active && !locked && jinSealFresh && !s.low ? jinSealOverlayHtml() : ''}

  <section class="quiet" aria-label="听雪静思作答区">
    <header class="sitHeader">
      <div class="sitCountryTag">本人领国 · ${own().name}</div>
      <h2 class="sitTitle">${locked ? '封签出定' : '听雪静思'}</h2>
    </header>
    ${active ? `
      <div class="sitForm">
        ${sitArea('what', '一 · 本国近年事故有何特点？', '只据手中材料判断，慎推多年趋势', 2, locked)}
        ${sitArea('why', '二 · 你认为可能的成因是什么？', '区分材料证据与个人推测', 2, locked)}
        <div class="sitQ sitQPred">
          <div class="sitQLabel">三 · 预判每十万人死亡率最高国</div>
          <div class="picks sitPicks" role="group" aria-label="六国预判木牌">
            ${COUNTRIES.map(c => act('predict-' + c.id, c.name, 'sitPickBtn ' + (s.prediction === c.id ? 'chosen' : ''), locked, `aria-pressed="${s.prediction === c.id}"`)).join('')}
          </div>
          <label class="sitReasonWrap ${locked ? 'isReadonly' : ''}">
            <span class="sitReasonPrefix">预判理由</span>
            <input type="text" class="sitInkField sitInkSingle" maxlength="5000" data-note="reason"
              value="${clean(s.notes.reason)}" placeholder="简述你的判断依据，封签后对照五洲卷宗" ${locked ? 'readonly' : ''}>
          </label>
        </div>
        <div class="sitActionRow">
          ${locked
            ? act('toAtlas', '<span>步入散云拼图</span><span class="inkArrow" aria-hidden="true">→</span>', 'btnInkD sitSealBtn armed', false, 'id="toAtlasBtn"')
            : act('sealSit', sitSealBtnHtml(t), 'btnInkD sitSealBtn ' + sitSealBtnState(t), t > 0, 'id="sealSitBtn"')}
        </div>
      </div>
    ` : `
      <p class="sitPrelude">点炉入定五分钟，青铜透雾镜落「禁」暂退。<br>留给你三道问，与一场雪。</p>
      <div class="sitActionRow">
        ${act('light', '<span>开始打坐 · 点炉入定</span><span class="inkArrow" aria-hidden="true">→</span>', 'btnInkD sitSealBtn armed')}
      </div>
    `}
  </section>
  ${!active ? act('light', '<i></i><b>点炉入定</b>', 'beacon') : ''}`;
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

/* ========== 06. 四·散云拼图（暗漆古经纬线框海图 + 玉金嵌合拼块 + 最低 1 块自由通行 + 神州丹朱星位） ========== */
const mx = c => (c.lon + 180) * 1000 / 360;
const my = c => (82 - c.lat) * 500 / 165;
const CN_PT = { lon: 104, lat: 35 };
const pinOffsets = {
  se: [48, -10],
  de: [-54, 18],
  in: [-48, 42],
  jp: [48, -16],
  br: [68, 22],
  us: [-68, 26]
};
const CN_OFFSET = [64, 54];
const PIECE_VBOX = {
  se: '524 34 49 52',
  jp: '854 106 56 54',
  de: '512 78 35 32',
  us: '148 92 172 86',
  br: '288 226 122 130',
  in: '683 135 94 96',
  cn: '698 80 184 120'
};
const TARGET_ISOS = new Set([...COUNTRIES.map(c => c.iso), 'CHN']);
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
  const iso = isCn ? 'CHN' : C(cid).iso;
  const d = countryShapeD(iso);
  const vb = PIECE_VBOX[cid] || '0 0 1000 420';
  return `<svg class="pieceMiniSvg" viewBox="${vb}" aria-hidden="true">
    <path d="${d}" class="miniPath ${isDone ? 'filled' : 'hollow'} ${isOwn ? 'isOwn' : ''} ${isCn ? 'isCn' : ''}"/>
  </svg>`;
}

function atlasDrawerHtml() {
  if (!atlasDrawer) return '';
  if (atlasDrawer === 'cn') {
    const lit = !!s.china;
    return `<aside class="atlasDrawer isChina" role="dialog" aria-label="神州中国单列卷宗">
      <div class="drawerHead">
        <div>
          <span class="drawerKicker">神州丹朱单列 · 教学包 CN-01</span>
          <h3>中国参考数据 <small>China · 7日定义</small></h3>
        </div>
        <button type="button" class="drawerClose" data-a="closeDrawer" aria-label="收起卷宗">×</button>
      </div>
      <div class="drawerPreview">
        ${miniPieceSvg('cn', lit, false, true)}
        <div class="drawerRate cn">
          <span>参考估算（7日定义）</span>
          <b>4.29</b>
          <small>人 / 10万人</small>
        </div>
      </div>
      <dl class="drawerLedger">
        <div><dt>统计年份</dt><dd>2023 年（演示练习页）</dd></div>
        <div><dt>死亡人数</dt><dd>60,000 人</dd></div>
        <div><dt>死亡定义</dt><dd class="cnEm">事故后 7 日内死亡</dd></div>
        <div><dt>常住人口</dt><dd>1,400,000,000 人</dd></div>
      </dl>
      <p class="drawerNote">六国教学包均采用事故后 30 日口径。因观察期短于 30 日且无第 8–30 日实测，严禁直接并入六国排名，亦不虚构折算系数，须于东方丹朱星位单列对照。</p>
      <div class="drawerActions">
        ${lit
          ? `<span class="drawerDoneTag">✦ 神州丹朱星位已点亮（单列对照）</span>${act('closeDrawer', '收起卷宗', 'link')}`
          : s.done
            ? `<span class="drawerDoneTag">本卷已封存 · 仅供阅览</span>${act('closeDrawer', '收起卷宗', 'link')}`
            : act('embedChina', '<span>✦ 核验并点亮神州星位</span><span class="inkArrow" aria-hidden="true">→</span>', 'btnInkD drawerCta cnCta')}
      </div>
    </aside>`;
  }

  const c = C(atlasDrawer);
  if (!c) return '';
  const isDone = s.cleared.includes(c.id);
  const isOwn = c.id === s.id;
  return `<aside class="atlasDrawer ${isOwn ? 'isOwn' : ''}" role="dialog" aria-label="${c.name}教学包卷宗">
    <div class="drawerHead">
      <div>
        <span class="drawerKicker">${isOwn ? '本人国签 · 留痕回看' : `观澜教学包 · ${c.id.toUpperCase()}-01 · 演示卷宗`}</span>
        <h3>${c.name} <small>${c.en}</small></h3>
      </div>
      <button type="button" class="drawerClose" data-a="closeDrawer" aria-label="收起卷宗">×</button>
    </div>
    <div class="drawerPreview">
      ${miniPieceSvg(c.id, isDone, isOwn, false)}
      <div class="drawerRate">
        <span>每十万人死亡率（30日）</span>
        <b>${rate(c)}</b>
        <small>人 / 10万人</small>
      </div>
    </div>
    <dl class="drawerLedger">
      <div><dt>统计年份</dt><dd>2023 年</dd></div>
      <div><dt>死亡人数</dt><dd>${num(c.deaths)} 人</dd></div>
      <div><dt>死亡定义</dt><dd>事故后 30 日内死亡</dd></div>
      <div><dt>常住人口</dt><dd>${num(c.pop)} 人</dd></div>
      <div><dt>注册机动车</dt><dd>${num(c.vehicles)} 辆</dd></div>
    </dl>
    <p class="drawerNote">${clean(c.zh)}</p>
    <div class="drawerActions">
      ${isDone
        ? `<span class="drawerDoneTag">◆ 拼块已嵌合锁入海图</span>${act('closeDrawer', '收起卷宗', 'link')}`
        : s.done
          ? `<span class="drawerDoneTag">本卷已封存 · 仅供阅览</span>${act('closeDrawer', '收起卷宗', 'link')}`
          : act('embedCountry-' + c.id, '<span>核验并嵌入拼图</span><span class="inkArrow" aria-hidden="true">→</span>', 'btnInkD drawerCta')}
    </div>
  </aside>`;
}

function clampAtlasCam(scale, tx, ty) {
  const sc = Math.max(1, Math.min(2.2, Number(scale) || 1));
  const marginX = 180;
  const marginY = 76;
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
  const zi = $('#atlasZoomIn');
  const zo = $('#atlasZoomOut');
  const zr = $('#atlasZoomReset');
  const isMoved = atlasCam.scale > 1.01 || Math.abs(atlasCam.tx) > 2 || Math.abs(atlasCam.ty) > 2;
  if (zi) zi.disabled = atlasCam.scale >= 2.19;
  if (zo) zo.disabled = atlasCam.scale <= 1.01;
  if (zr) zr.classList.toggle('isChanged', isMoved);
}

function zoomAtlasAt(nextScale, pivotX = 500, pivotY = 210) {
  const clamped = Math.max(1, Math.min(2.2, nextScale));
  const mapX = (pivotX - atlasCam.tx) / atlasCam.scale;
  const mapY = (pivotY - atlasCam.ty) / atlasCam.scale;
  const nextTx = pivotX - mapX * clamped;
  const nextTy = pivotY - mapY * clamped;
  atlasCam = clampAtlasCam(clamped, nextTx, nextTy);
  applyAtlasCam();
}

function resetAtlasCam() {
  atlasCam = { scale: 1, tx: 0, ty: 0 };
  applyAtlasCam();
}

function atlasView() {
  const home = own();
  const baseLandPaths = world.filter(p => !TARGET_ISOS.has(p.id)).map(p => `<path d="${p.d}"/>`).join('');
  const allLandPaths = world.map(p => `<path d="${p.d}"/>`).join('');

  // 硬隔离态：打坐未封签前严禁透出他国数据与对比排名
  if (!s.sealed) {
    return `<section class="atlasStage atlasLocked">
      <div class="atlasTop">
        <h2 class="atlasMinimalTitle">请先完成 300 秒打坐</h2>
        <div class="atlasDualMini">本人原答：<b>${clean(originalText())}</b>${s.done ? `<span class="dualDot">·</span>统一参考：<b>${rate(home)} 人 / 10万人</b>` : ''}</div>
      </div>
      <div class="atlasCanvasWrap">
        <div class="atlasViewport isLocked">
          <svg class="atlasMapSvg" viewBox="0 0 1000 420" aria-label="暗漆经纬线框海图（打坐封签前他国数据严格封存）">
            ${atlasGraticuleSvg()}
            <g class="baseLand">${allLandPaths}</g>
            <g transform="translate(${mx(home)},${my(home)})" class="slotMarker isOwn">
              <circle class="slotPulseRing" r="14"/>
              <path class="slotDot" d="M0 -5.8 5.8 0 0 5.8 -5.8 0Z"/>
              <text x="0" y="-14" text-anchor="middle" class="slotLabel">${home.name} · 本国签</text>
            </g>
          </svg>
        </div>
      </div>
      <div class="atlasDock atlasLockedDock">
        <p class="atlasLockedNote">打坐交答封签前，其余五国教学包与对比排行严格封存。</p>
        ${act('sit', '<span>返回打坐静思</span><span class="inkArrow" aria-hidden="true">→</span>', 'btnInkD atlasProceedBtn armed')}
      </div>
    </section>`;
  }

  const done = s.cleared;
  const has = done.length;
  const canProceed = has >= 1;
  const anchorId = done.includes(s.id) ? s.id : done[0];
  const anchor = anchorId ? C(anchorId) : null;

  // 将本国排在拼片托盘首位，方便首块快速嵌拼
  const orderedPieces = [home, ...COUNTRIES.filter(c => c.id !== s.id)];
  const camTransform = `translate(${atlasCam.tx.toFixed(2)} ${atlasCam.ty.toFixed(2)}) scale(${atlasCam.scale.toFixed(4)})`;
  const isCamChanged = atlasCam.scale > 1.01 || Math.abs(atlasCam.tx) > 2 || Math.abs(atlasCam.ty) > 2;

  return `<section class="atlasStage">
    <div class="atlasTop">
      <h2 class="atlasMinimalTitle">五洲嵌图 <span class="atlasSlash">·</span> <b class="atlasCountNum">${has}</b><em> / 6</em></h2>
      <div class="atlasDualMini">本人原答：<b>${clean(originalText())}</b>${s.done ? `<span class="dualDot">·</span>统一参考：<b>${rate(home)} 人 / 10万人</b>` : ''}</div>
    </div>

    <div class="atlasCanvasWrap ${atlasDrawer ? 'hasDrawer' : ''}">
      <div id="atlasViewport" class="atlasViewport">
        <svg id="atlasMapSvg" class="atlasMapSvg" viewBox="0 0 1000 420" data-zoom="${atlasCam.scale.toFixed(2)}" data-pan="${Math.round(atlasCam.tx)},${Math.round(atlasCam.ty)}" role="img" aria-label="无框暗漆经纬线框五洲海图，已嵌入 ${has} 块">
          <defs>
            <pattern id="slotHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
              <rect width="6" height="6" fill="rgba(7,16,20,.88)"/>
              <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(222,186,112,.26)" stroke-width="1.25"/>
            </pattern>
            <pattern id="ownSlotHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
              <rect width="6" height="6" fill="rgba(18,16,14,.9)"/>
              <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(242,188,104,.38)" stroke-width="1.4"/>
            </pattern>
            <pattern id="cnHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">
              <rect width="6" height="6" fill="rgba(20,10,12,.85)"/>
              <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(224,104,76,.3)" stroke-width="1.25"/>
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
              <stop offset="0%" stop-color="#7d251b"/>
              <stop offset="52%" stop-color="#bf442c"/>
              <stop offset="100%" stop-color="#e59a5c"/>
            </linearGradient>
            <filter id="pieceRelief" x="-16%" y="-16%" width="132%" height="132%">
              <feDropShadow dx="0" dy="2.5" stdDeviation="3.2" flood-color="#000000" flood-opacity=".75"/>
              <feDropShadow dx="0" dy="0" stdDeviation="4.5" flood-color="#f0c975" flood-opacity=".32"/>
            </filter>
            <filter id="cnGlow" x="-16%" y="-16%" width="132%" height="132%">
              <feDropShadow dx="0" dy="2" stdDeviation="3.5" flood-color="#000000" flood-opacity=".75"/>
              <feDropShadow dx="0" dy="0" stdDeviation="5" flood-color="#e86240" flood-opacity=".46"/>
            </filter>
          </defs>

          <g id="atlasCamera" transform="${camTransform}">
            ${atlasGraticuleSvg()}

            <!-- 五洲白描暗漆线框基底大陆 -->
            <g class="baseLand">${baseLandPaths}</g>

            <!-- 神州中国：独立丹朱金线框星位（绝不混入六国排名） -->
            <g class="mapSlot chinaSlot ${s.china ? 'embedded' : 'hollow'} ${atlasJustLocked === 'cn' ? 'justLocked' : ''}" data-slot="cn" data-a="slotChina" role="button" tabindex="0" aria-label="神州中国 7日单列星位，${s.china ? '已点亮' : '点击核验点亮'}">
              <path class="slotPoly" d="${countryShapeD('CHN')}"/>
              <g class="slotMarker isCn" transform="translate(${mx(CN_PT)},${my(CN_PT)})">
                <path class="slotLeader" d="M0 0 L${CN_OFFSET[0]} ${CN_OFFSET[1]}"/>
                ${s.china
                  ? '<circle class="slotPulseRing cnRing" r="14"/><path class="cnStar" d="M0 -7 L2.1 -2.1 L7 0 L2.1 2.1 L0 7 L-2.1 2.1 L-7 0 L-2.1 -2.1 Z"/>'
                  : '<circle class="slotHitHalo cnHalo" r="13"/><path class="cnStar hollowStar" d="M0 -5.5 L1.6 -1.6 L5.5 0 L1.6 1.6 L0 5.5 L-1.6 1.6 L-5.5 0 L-1.6 -1.6 Z"/>'}
                <g transform="translate(${CN_OFFSET[0]},${CN_OFFSET[1]})">
                  <text x="0" y="4" text-anchor="middle" class="slotLabel cnLabel">${s.china ? '✦ 神州 · 7日单列' : '✧ 神州 · 单列'}</text>
                </g>
              </g>
            </g>

            <!-- 6 块可嵌合国别线框空槽 -> 玉金实色浮雕拼块 -->
            ${COUNTRIES.map(c => {
              const isClr = done.includes(c.id);
              const isOwn = c.id === s.id;
              const [ox, oy] = pinOffsets[c.id];
              const isSmall = c.id === 'de' || c.id === 'se' || c.id === 'jp';
              return `<g class="mapSlot ${isClr ? 'embedded' : 'hollow'} ${isOwn ? 'isOwn' : ''} ${atlasJustLocked === c.id ? 'justLocked' : ''}" data-slot="${c.id}" data-a="slot-${c.id}" role="button" tabindex="0" aria-label="${c.name}${isOwn ? '（本人国签）' : ''}，${isClr ? '已嵌入拼图' : '空心线框凹槽，点击嵌入'}">
                ${isSmall ? `<circle class="slotHitPad" cx="${mx(c)}" cy="${my(c)}" r="26"/>` : ''}
                <path class="slotPoly" d="${countryShapeD(c.iso)}"/>
                <g class="slotMarker ${isOwn ? 'isOwn' : ''} ${isClr ? 'isDone' : ''}" transform="translate(${mx(c)},${my(c)})">
                  <path class="slotLeader" d="M0 0 L${ox} ${oy}"/>
                  ${!isClr && isOwn ? '<circle class="slotPulseRing ownRing" r="15"/>' : ''}
                  ${atlasJustLocked === c.id ? '<circle class="lockRipple" r="6"/>' : ''}
                  ${isOwn ? '<path class="slotDot" d="M0 -5 5 0 0 5 -5 0Z"/>' : `<circle class="slotDot" r="${isClr ? 4.4 : 3.6}"/>`}
                  <g transform="translate(${ox},${oy})">
                    <text x="0" y="4" text-anchor="middle" class="slotLabel">${isClr ? '◆ ' : '◇ '}${c.name}${isOwn ? '·本国' : ''}</text>
                  </g>
                </g>
              </g>`;
            }).join('')}

            <!-- 五洲经纬金线弧脉：将已嵌合国家与锚点连结 -->
            <g class="meridianLayer" aria-hidden="true">
              ${anchor ? COUNTRIES.filter(c => c.id !== anchor.id && done.includes(c.id)).map(c => {
                const x1 = mx(anchor), y1 = my(anchor), x2 = mx(c), y2 = my(c);
                const cx = (x1 + x2) / 2;
                const cy = Math.max(12, Math.min(y1, y2) - Math.min(92, Math.abs(x2 - x1) * 0.22 + 24));
                return `<path class="meridianArc" d="M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}"/>
                  <path class="meridianFlow" d="M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}"/>`;
              }).join('') : ''}
              ${s.china && anchor ? `<path class="meridianArc chinaArc" d="M${mx(CN_PT)} ${my(CN_PT)} Q${(mx(CN_PT) + mx(anchor)) / 2} ${Math.max(10, Math.min(my(CN_PT), my(anchor)) - 62)} ${mx(anchor)} ${my(anchor)}"/>` : ''}
            </g>
          </g>
        </svg>
      </div>

      <div class="atlasZoomCtrl" role="group" aria-label="海图缩放控制">
        <button id="atlasZoomIn" type="button" class="atlasZoomBtn" data-a="mapZoomIn" ${atlasCam.scale >= 2.19 ? 'disabled' : ''} title="放大海图" aria-label="放大海图">＋</button>
        <button id="atlasZoomOut" type="button" class="atlasZoomBtn" data-a="mapZoomOut" ${atlasCam.scale <= 1.01 ? 'disabled' : ''} title="缩小海图" aria-label="缩小海图">－</button>
        <button id="atlasZoomReset" type="button" class="atlasZoomBtn resetBtn ${isCamChanged ? 'isChanged' : ''}" data-a="mapReset" title="复位海图视角" aria-label="复位海图视角">复位</button>
      </div>

      <div class="atlasMobileLegend" aria-label="窄屏海图点位说明">
        <span class="amlKeys"><span><i class="amlDot own" aria-hidden="true"></i>${home.name}·本国</span><span><i class="amlDot cn" aria-hidden="true"></i>神州单列</span></span>
        <span class="amlHint">点选下方拼块查阅与嵌入</span>
      </div>

      ${atlasDrawerHtml()}
    </div>

    <!-- 极简底部拼片条 + 右下方案 D 主钮 -->
    <div class="atlasDock">
      <div class="puzzleTray" role="group" aria-label="玉金拼片">
        <div class="puzzleTrayMain">
          ${orderedPieces.map(c => {
            const isOwn = c.id === s.id;
            const isClr = done.includes(c.id);
            return `<button type="button" class="pieceCard ${isOwn ? 'isOwn' : ''} ${isClr ? 'embedded' : 'waiting'} ${atlasDrawer === c.id ? 'inspecting' : ''}" data-a="piece-${c.id}" data-piece-id="${c.id}" aria-pressed="${isClr}" title="${c.name}${isOwn ? '（本国签）' : ''}">
              <div class="pieceVisual">${miniPieceSvg(c.id, isClr, isOwn, false)}</div>
              <div class="pieceInfo">
                <b>${c.name}</b>
                ${isClr ? `<small class="pieceRate">${rate(c)}</small>` : ''}
              </div>
            </button>`;
          }).join('')}
        </div>
        <div class="puzzleTraySep" aria-hidden="true"></div>
        <button type="button" class="pieceCard chinaTile ${s.china ? 'embedded' : 'waiting'} ${atlasDrawer === 'cn' ? 'inspecting' : ''}" data-a="pieceChina" data-piece-id="cn" aria-pressed="${!!s.china}" title="神州中国 · 7日单列">
          <div class="pieceVisual">${miniPieceSvg('cn', !!s.china, false, true)}</div>
          <div class="pieceInfo">
            <b>神州</b>
            ${s.china ? '<small class="pieceRate cnRate">4.29</small>' : ''}
          </div>
        </button>
      </div>

      <button id="atlasProceedBtn" type="button" class="btnInkD atlasProceedBtn ${canProceed ? 'armed' : 'dormant'}" data-a="reveal" ${!canProceed ? 'disabled' : ''}>
        <span>${canProceed ? '携图揭榜' : '先嵌首块'}</span>
        ${canProceed ? '<span class="inkArrow" aria-hidden="true">→</span>' : ''}
      </button>
    </div>
  </section>`;
}

function slotScreenRect(cid) {
  const slot = $(`#atlasMapSvg .mapSlot[data-slot="${cid}"] .slotPoly`) || $(`#atlasMapSvg .mapSlot[data-slot="${cid}"]`);
  if (!slot) return null;
  const r = slot.getBoundingClientRect();
  return { left: r.left, top: r.top, width: Math.max(28, r.width), height: Math.max(24, r.height), cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
}

function flyPieceToSlot(cid, originRect, onLand) {
  const dest = slotScreenRect(cid);
  if (s.low || !dest || !originRect) {
    onLand(dest);
    return;
  }
  const isCn = cid === 'cn';
  const isOwn = cid === s.id;
  const iso = isCn ? 'CHN' : C(cid).iso;
  const vb = PIECE_VBOX[cid] || '0 0 1000 420';
  const ghost = document.createElement('div');
  ghost.className = `flyingPiece ${isCn ? 'isCn' : isOwn ? 'isOwn' : ''}`;
  const startW = Math.max(46, Math.min(72, originRect.width || 56));
  const startH = Math.max(36, Math.min(58, originRect.height || 44));
  ghost.style.left = (originRect.left + originRect.width / 2 - startW / 2) + 'px';
  ghost.style.top = (originRect.top + originRect.height / 2 - startH / 2) + 'px';
  ghost.style.width = startW + 'px';
  ghost.style.height = startH + 'px';
  ghost.innerHTML = `<svg viewBox="${vb}" width="100%" height="100%"><path d="${countryShapeD(iso)}" class="flyPath ${isCn ? 'isCn' : isOwn ? 'isOwn' : ''}"/></svg>`;
  document.body.appendChild(ghost);

  const dx = dest.cx - (originRect.left + originRect.width / 2);
  const dy = dest.cy - (originRect.top + originRect.height / 2);
  const scaleX = Math.max(0.7, Math.min(2.2, dest.width / startW));
  const scaleY = Math.max(0.7, Math.min(2.2, dest.height / startH));
  const targetScale = Math.min(scaleX, scaleY);

  requestAnimationFrame(() => {
    ghost.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${targetScale.toFixed(2)})`;
    ghost.style.opacity = '0.96';
  });
  setTimeout(() => {
    ghost.remove();
    onLand(dest);
  }, 360);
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
    save(`${C(cid).name}拼块嵌合归位（${s.cleared.length}/6）`);
    redraw(s.cleared.length === 1 ? 'reveal' : 'piece-' + cid);
  };
  if (already) {
    commit(slotScreenRect(cid));
  } else {
    flyPieceToSlot(cid, originRect, commit);
  }
}

function lockChinaStar(originRect) {
  if (s.done) return;
  atlasDrawer = '';
  const commit = dest => {
    s.china = true;
    atlasJustLocked = 'cn';
    clearTimeout(atlasLockTimer);
    atlasLockTimer = setTimeout(() => {
      atlasJustLocked = '';
      $('#atlasMapSvg .mapSlot[data-slot="cn"]')?.classList.remove('justLocked');
    }, 950);
    SFX.play('puzzleLock');
    if (dest && !s.low) {
      FX.cinnabarBurst(dest.cx, dest.cy, 24);
    }
    save('点亮神州中国 CN-01 丹朱星位');
    redraw('pieceChina');
  };
  flyPieceToSlot('cn', originRect, commit);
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

/* ========== 06b. 破漆揭榜：暗漆金石经纬对比碑 + 神州单列（零阻塞，≥1 块通行） ========== */
const sortedRanks = () => [...COUNTRIES].sort((a, b) => byCount ? b.deaths - a.deaths : Number(rate(b)) - Number(rate(a)));

function boardHtml() {
  const list = sortedRanks();
  const val = c => byCount ? c.deaths : Number(rate(c));
  const maxVal = val(list[0]);
  return `<div class="steleControls">
    <div class="steleSwitch" role="tablist" aria-label="对比口径切换">
      ${act('rate', '按每十万人死亡率', 'steleTab ' + (!byCount ? 'active' : ''))}
      ${act('count', '按事故死亡总量', 'steleTab ' + (byCount ? 'active' : ''))}
    </div>
    <div class="steleLegend" aria-label="柱碑图例">
      <span><i class="legSolid"></i>已嵌拼块（${s.cleared.length}/6）</span>
      <span><i class="legWire"></i>未嵌对照</span>
    </div>
  </div>
  <div class="steleBars">
    ${list.map((c, i) => {
      const embedded = s.cleared.includes(c.id);
      const isPred = c.id === s.prediction;
      const isOwn = c.id === s.id;
      const pct = Math.max(8, (val(c) / maxVal * 100)).toFixed(1);
      return `<div class="steleBar ${embedded ? 'isEmbedded' : 'isWireframe'} ${isPred ? 'isPredicted' : ''} ${isOwn ? 'isOwn' : ''}">
        <span class="steleRank">0${i + 1}</span>
        <div class="steleName">
          <b>${c.name}</b>
          ${isOwn ? '<em class="tagOwn">本国</em>' : ''}
          ${isPred ? '<em class="tagPred">预判</em>' : ''}
        </div>
        <div class="steleTrack" aria-hidden="true">
          <i class="steleFill" style="width:${pct}%"></i>
        </div>
        <strong class="steleVal">${byCount ? num(c.deaths) : rate(c)}</strong>
      </div>`;
    }).join('')}
  </div>
  <small class="steleFootnote">样本范围：演示包 6 国 · 2023 年 · 事故后 30 日内死亡 · 单位：${byCount ? '人' : '人 / 10万人'}</small>`;
}

function rankView() {
  if (!s.sealed || s.cleared.length < 1) {
    return `<section class="atlasStage atlasLocked">
      <div class="atlasTop"><div class="atlasTitleBox">${title('尚未揭榜', '请先在海图嵌入至少 1 块拼图')}</div></div>
      <div class="row" style="justify-content:center">${act('toAtlas', '返回暗漆经纬海图 →', 'btnInkD armed')}</div>
    </section>`;
  }
  const predName = C(s.prediction)?.name || '未选';
  const predMatch = s.prediction === 'br';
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
            <div class="kicker">漆封已破 · 暗漆金石数据观察碑</div>
            <h2>六国公开数据对照</h2>
          </div>
          <span class="steleProgressBadge">已嵌 ${s.cleared.length} / 6 块</span>
        </div>
        <div id="board">${boardHtml()}</div>
        <div class="steleBackRow">
          ${act('toAtlas', '← 返回线框海图继续收集拼块', 'link')}
        </div>
      </section>

      <section class="verdictPanel">
        <span class="bpCorner tl" aria-hidden="true"></span>
        <span class="bpCorner tr" aria-hidden="true"></span>
        <span class="bpCorner bl" aria-hidden="true"></span>
        <span class="bpCorner br" aria-hidden="true"></span>
        ${s.done ? `
          <div class="verdictPlaques">
            <div class="woodPlaque">
              <span class="plaqueTag">打坐预判木牌 · 原判留痕</span>
              <b>${clean(predName)}</b>
              <small>${predMatch ? '与统一每十万人榜首一致' : '可与右侧统一参考榜首对照'}</small>
            </div>
            <div class="plaqueVs" aria-hidden="true">对<br>照</div>
            <div class="woodPlaque goldPlaque">
              <span class="plaqueTag">统一参考榜首 · 30日口径</span>
              <b>巴西 <em>15.66</em></b>
              <small>人 / 10万人（高于印度 11.79）</small>
            </div>
          </div>

          <div class="verdictMath">
            <div><span>印度</span><b>168,490 ÷ 14.286 亿 × 10 万 ＝ <em>11.79</em></b></div>
            <div><span>巴西</span><b>33,890 ÷ 2.164 亿 × 10 万 ＝ <em>15.66</em></b></div>
            <p>印度死亡总量约为巴西的 5 倍，但人口基数约为巴西的 6.6 倍；分母增幅更大，按人口归一化后反居巴西与美国之后。</p>
          </div>

          <div class="steleDualTrace">
            <div><span>本人归一原答（原样保留）</span><b>${clean(originalText())}</b></div>
            <div><span>本国统一参考（另列对照）</span><b>${own() ? `${own().name} ${rate(own())} 人 / 10万人` : '—'}</b></div>
          </div>
        ` : `
          <div class="verdictPlaques isNeutral">
            <div class="woodPlaque neutralPlaque">
              <span class="plaqueTag">打坐预判木牌 · 已封存原判</span>
              <b>${clean(predName)}</b>
              <small>已封存你的静思预判，请结合左侧各国公开数据自主观察与撰文；正式呈卷后在终幕长卷统一对照参考答案。</small>
            </div>
          </div>

          <div class="verdictNeutralNote">
            <span class="neutralHead">自主观察线索</span>
            <p>切换左侧「按每十万人死亡率」与「按事故死亡总量」，观察各国在总量与人均尺度下的量级差异，留意暴露分母与 30 日 / 7 日统计界限的不同，自主提炼你的中外对比观点。</p>
          </div>

          <div class="steleDualTrace">
            <div><span>本人领国签</span><b>${own() ? `${own().name}（${own().en}）` : '—'}</b></div>
            <div><span>本人归一原答（原样保留）</span><b>${clean(originalText())}</b></div>
          </div>
        `}

        <div class="chinaSteleBox ${s.china ? 'lit' : ''}">
          ${s.china ? `
            <div class="chinaSteleHead">
              <span class="kicker">✦ 神州丹朱单列 · 不混入六国榜</span>
              <strong>4.29 <small>人 / 10万人</small></strong>
            </div>
            <p>教学包 CN-01（2023 演示页）：60,000 ÷ 14 亿 × 10 万 ≈ 4.29。采用<b>事故后 7 日内</b>定义，短于六国 30 日口径，严格单列对照、不虚构折算系数。</p>
          ` : `
            <div class="chinaStelePrompt">
              <div>
                <span class="kicker">神州中国 · 7日定义单列参考</span>
                <p>${s.done ? '本卷正式呈卷时未点亮中国 CN-01 单列对照（已封存不可改动）。' : '可一键点亮中国 CN-01 单列对照（不混入六国预判排名，亦不阻塞前往提交）。'}</p>
              </div>
              ${s.done ? '' : act('chinaQuick', '✦ 点亮神州单列对照', 'chinaQuickBtn')}
            </div>
          `}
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

/* ========== 07. 五·个人提交（左卷双木轴长文滚动 + 右案压暗去冗三层 + 真实石兽古印） ========== */
function talismanList() {
  const cnt = s.cleared.length;
  const atlasOk = cnt >= 1;
  return [
    { key: 'lot', glyph: '签', name: '领国符', ok: !!s.id, fix: 'draw', sub: s.id ? own().name : '待摇签', detail: s.id ? `个人随机领签：${own().name}（${own().en}）` : '尚未摇签领国' },
    { key: 'proof', glyph: '译', name: '译云印', ok: proofComplete(s.id), fix: 'proof', sub: proofComplete(s.id) ? '四证已摘' : '待摘四证', detail: proofComplete(s.id) ? `${own().name}四符已摘 · ${aiSummaryText()}` : '尚有待摘证据符' },
    { key: 'scale', glyph: '衡', name: '归一尺', ok: s.weighings.length > 0, fix: 'scale', sub: s.weighings.length ? '已落砝' : '待称衡', detail: s.weighings.length ? `已称衡 ${s.weighings.length} 次 · 原答：${originalText()}` : '尚未落砝称衡' },
    { key: 'sit', glyph: '香', name: '静思香', ok: !!s.sealed, fix: 'sit', sub: s.sealed ? (s.skip ? '试玩封签' : '香尽封签') : '待静思', detail: s.sealed ? `${s.skip ? '快速试玩（已跳过等待）' : '足时 300 秒打坐'} · 预判 ${C(s.prediction)?.name}` : '尚未完成打坐并封签' },
    {
      key: 'atlas',
      glyph: '图',
      name: '拼图符',
      ok: atlasOk,
      fix: 'atlas',
      sub: cnt >= 6 ? '6/6 圆满' : atlasOk ? `${cnt}/6 达标` : '待嵌首块',
      detail: `五洲嵌图 ${cnt} / 6 块${atlasOk ? '（已达 ≥1 块通行要求）' : '（至少嵌入 1 块）'} · 神州单列${s.china ? '已点亮' : '未点亮（可选）'}`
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

function autoSizeReportTextarea() {
  const ta = $('#analysisEditor');
  if (!ta) return;
  ta.style.height = 'auto';
  const body = $('#reportScrollBody');
  const minH = body ? Math.max(180, body.clientHeight - 46) : 220;
  ta.style.height = Math.max(minH, ta.scrollHeight + 6) + 'px';
  const wc = $('#analysisWordCount');
  if (wc) wc.textContent = `已写 ${ta.value.trim().length} 字`;
  syncReportScrollViewport();
}

function reportCanSubmit() {
  return talismanList().every(x => x.ok) && !uploading && notesComplete('analysis', 'reflection');
}

function reportMissingReason() {
  const missing = talismanList().filter(x => !x.ok);
  if (missing.length) return `五符未齐，请先补齐：${missing.map(x => x.name).join('、')}`;
  if (!notesComplete('analysis')) return '请先在左卷正文书写中外对比结论。';
  if (!notesComplete('reflection')) return '请填写右侧自评反思笺后再钤印呈卷。';
  return '';
}

function reportAttachStripHtml(locked, noteText = '') {
  const knotSvg = `<svg class="attachKnotIcon" viewBox="0 0 18 18" width="13" height="13" aria-hidden="true"><path d="M2 9 C5 4 8 4 9 9 C10 14 13 14 16 9 M2 9 C5 14 8 14 9 9 C10 4 13 4 16 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
  if (locked) {
    return `<div class="attachInfo">
        ${knotSvg}
        <span id="attached" class="attachFileName" title="${s.file ? clean(s.file.name) : ''}">${s.file ? clean(s.file.name) : '已随正文封存'}</span>
      </div>
      <div class="attachActions">
        ${s.file ? act('file', '下载附卷', 'attachBtn isPrimary') : '<span class="attachSealedNote">已封存</span>'}
      </div>`;
  }
  if (s.file) {
    return `<div class="attachInfo">
        ${knotSvg}
        <span id="attached" class="attachFileName" title="${clean(s.file.name)}">${clean(s.file.name)}</span>
      </div>
      <div class="attachActions">
        <label class="attachBtn">更换<input type="file" id="file" accept=".doc,.docx,.pdf,.txt,.md,.png,.jpg,.jpeg"></label>
        ${act('removeFile', '移除', 'attachBtn isDanger')}
      </div>`;
  }
  return `<div class="attachInfo">
      ${knotSvg}
      <span id="attached" class="attachPlaceholder">${clean(noteText || '金绳附卷（选填/演示）')}</span>
    </div>
    <div class="attachActions">
      <label class="attachBtn">上传附件<input type="file" id="file" accept=".doc,.docx,.pdf,.txt,.md,.png,.jpg,.jpeg"></label>
      ${act('make', '一键结 TXT', 'attachBtn isPrimary')}
    </div>`;
}

function syncReportReadyState() {
  if (s.scene !== 'report') return;
  const locked = !!s.done;
  const allReady = talismanList().every(x => x.ok);
  const canGo = !locked && reportCanSubmit();
  const sealBtn = $('#stoneSealBtn');
  if (sealBtn) {
    sealBtn.classList.toggle('ready', canGo);
    sealBtn.classList.toggle('settled', locked);
    sealBtn.disabled = locked || !allReady;
    sealBtn.setAttribute('aria-label', locked ? '已钤印封存' : canGo ? '轻按右下角石兽古印钤印呈卷' : '请补齐正文与自评后按石兽古印呈卷');
    const tag = sealBtn.querySelector('.sealTag');
    if (tag) tag.textContent = locked ? '已钤封存' : canGo ? '轻按石兽印 · 呈卷' : '石兽古印';
  }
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
        ? '五符、附卷与自评俱备，轻按石兽古印或点击主钮呈卷。'
        : '五符与正文自评俱备，轻按石兽古印或点击主钮呈卷。';
      tip.classList.remove('isWarn');
    } else if (reportInlineTip) {
      tip.textContent = reportInlineTip;
      tip.classList.add('isWarn');
    } else if (locked) {
      tip.textContent = '本卷已钤印封存，自评 20% 同步锁定。';
      tip.classList.remove('isWarn');
    } else {
      tip.textContent = '';
      tip.classList.remove('isWarn');
    }
  }
}

function reportTraceHtml() {
  const c = own();
  const p = c ? (s.proof[c.id] || {}) : {};
  const clearedNames = s.cleared.map(id => C(id)?.name).filter(Boolean);
  return `<div class="reportTraceSheet">
    <div class="traceBlock">
      <div class="traceBlockHead"><span class="traceRoman">壹</span><b>领国签与人机协作留痕</b></div>
      <p>本人领签：<strong>${c ? `${c.name}（${c.en}）` : '尚未领签'}</strong></p>
      <p>${clean(aiSummaryText())}</p>
    </div>
    <div class="traceBlock">
      <div class="traceBlockHead"><span class="traceRoman">贰</span><b>译云四证摘录明细</b></div>
      <dl class="traceMiniGrid">
        ${FIELDS.map((f, i) => {
          const rec = p[i];
          return `<div><dt>${f}</dt><dd>${rec ? `${clean(rec.text)}<em>已摘</em>` : '待摘'}</dd></div>`;
        }).join('')}
      </dl>
    </div>
    <div class="traceBlock">
      <div class="traceBlockHead"><span class="traceRoman">叁</span><b>${s.done ? '归一称衡双口径' : '归一称衡留痕'}</b></div>
      <p>本人原答（原样保留）：<strong>${clean(originalText())}</strong>${s.done ? '' : ` · 共称衡 ${s.weighings.length} 次`}</p>
      ${s.done
        ? `<p>统一参考（另列）：<strong>${c ? `${rate(c)} 人 / 10万人` : '—'}</strong> · 共称衡 ${s.weighings.length} 次</p>`
        : '<p>完整标准口径对照将于正式呈卷后在终幕长卷揭晓。</p>'}
    </div>
    <div class="traceBlock">
      <div class="traceBlockHead"><span class="traceRoman">肆</span><b>打坐静思与预判留痕</b></div>
      <p>静思态：<strong>${s.sealed ? (s.skip ? '快速试玩（已跳过等待）' : '足时 300 秒打坐') : '尚未封签'}</strong> · 预判国：<strong>${C(s.prediction)?.name || '未选'}</strong></p>
      <p>特点：${clean(s.notes.what || '—')}</p>
      <p>成因：${clean(s.notes.why || '—')}</p>
      <p>预判理由：${clean(s.notes.reason || '—')}</p>
    </div>
    <div class="traceBlock">
      <div class="traceBlockHead"><span class="traceRoman">伍</span><b>五洲嵌图与神州单列</b></div>
      <p>已嵌拼块：<strong>${s.cleared.length} / 6 块</strong>${clearedNames.length ? `（${clearedNames.join('、')}）` : ''}</p>
      <p>神州中国（7 日定义单列）：<strong>4.29 人 / 10万人</strong>（${s.china ? '已点亮星位' : '单列参考 · 不并入六国榜'}）</p>
    </div>
    <div class="traceFootRow">
      ${act('review', '查阅完整原始档案 →', 'link reportRawLink')}
    </div>
  </div>`;
}

function executeFinalSeal() {
  if (s.done) return;
  syncNotesFromDom(['analysis', 'reflection']);
  if (!reportCanSubmit()) {
    reportInlineTip = reportMissingReason();
    SFX.play('stoneDull');
    syncReportReadyState();
    return;
  }
  s.done = Date.now();
  if (dlg.open) dlg.close();
  SFX.play('cinnabarSeal');
  FX.shakeDesk();

  const sealBtn = $('#stoneSealBtn');
  if (sealBtn && !s.low) {
    sealBtn.classList.remove('slamming');
    void sealBtn.offsetWidth;
    sealBtn.classList.add('slamming');
    const r = sealBtn.getBoundingClientRect();
    if (r.width > 0) {
      FX.cinnabarBurst(r.left + r.width / 2, r.top + r.height / 2, 34);
    }
  }
  if (!s.low) {
    FX.cinnabarBurst(window.innerWidth * 0.52, window.innerHeight * 0.48, 28);
  }
  // 立即锁定自评反思并盖迷你「已锁」印
  const refl = $('#reflectionEditor');
  if (refl) {
    refl.readOnly = true;
    refl.classList.add('isLocked');
  }
  save('正式钤印呈卷 · 自评锁定');
  setTimeout(() => {
    SFX.play('scrollUnroll');
    jump('end', null);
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

  return `<div class="reportDesk">
    <section class="reportScrollWrap" aria-label="个人呈卷长卷">
      <header class="scrollPaperHead">
        <div class="scrollHeadRow">
          <h3>个人分析报告<small>／ ${c ? c.name : '未领签'}</small></h3>
          <nav class="scrollSectionTabs" role="tablist" aria-label="呈卷古籍折签">
            <button type="button" class="scrollTab ${reportTab === 'body' ? 'active' : ''}" data-a="reportTab-body" role="tab" aria-selected="${reportTab === 'body'}">呈卷正文</button>
            <button type="button" class="scrollTab ${reportTab === 'trace' ? 'active' : ''}" data-a="reportTab-trace" role="tab" aria-selected="${reportTab === 'trace'}">本局留痕</button>
          </nav>
        </div>
        <div class="reportDualLine" title="${locked ? `本人原答：${clean(originalText())} ｜ 统一参考：${c ? rate(c) + ' 人 / 10万人' : '—'}` : `本人原答：${clean(originalText())}`}">
          <span>本人原答：<b>${clean(originalText())}</b></span>
          ${locked ? `<span class="rdSep" aria-hidden="true">｜</span><span>统一参考：<b>${c ? `${rate(c)} 人 / 10万人` : '—'}</b></span>` : ''}
        </div>
        <div class="scrollProgressTrack" id="reportProgressTrack" aria-hidden="true">
          <span class="scrollProgressFill" id="reportProgressFill"></span>
        </div>
      </header>

      <div class="scrollViewport" id="reportScrollViewport">
        <div class="scrollFade top" aria-hidden="true"></div>
        <div class="scrollBody reportScrollBody" id="reportScrollBody" tabindex="0" aria-label="${reportTab === 'body' ? '宣纸正文书写窗' : '本局留痕阅览窗'}">
          ${reportTab === 'body' ? `
            <label class="srOnly" for="analysisEditor">你的中外对比结论</label>
            <textarea id="analysisEditor" class="reportPaperTextarea" data-note="analysis" placeholder="结合各国死亡总量、每十万人死亡率、你的归一原答与中国 7 日单列口径差异，于宣纸卷面书写个人分析报告…" ${locked ? 'readonly' : ''}>${clean(analysisText)}</textarea>
            <div class="reportPaperEndMeta">
              <span id="analysisWordCount">已写 ${analysisText.trim().length} 字</span>
              ${locked ? '<span>· 已钤印封存</span>' : ''}
            </div>
          ` : reportTraceHtml()}
        </div>
        <div class="scrollFade bottom" aria-hidden="true"></div>
        <button type="button" class="scrollMoreHint isHidden" id="reportScrollMoreHint" data-a="reportScrollMore" aria-label="下滑阅览余卷">↓ 下滑阅览余卷</button>
      </div>
    </section>

    <section class="reportSide" aria-label="右案验匣呈卷台">
      <div class="reportTierTop">
        ${title(`五符验匣 ／ 齐备 ${readyCount} / 5`, locked ? '已钤印封存' : '验匣呈卷')}
        <div class="talismanRack" role="list" aria-label="五符验匣">
          ${items.map(it => it.ok
            ? `<button type="button" class="talisman done" data-a="inspect-${it.key}" role="listitem" title="${clean(it.detail)}"><b>${it.name}</b><small>${clean(it.sub || '已入匣')}</small></button>`
            : `<button type="button" class="talisman missing" data-a="fix-${it.fix}" role="listitem" title="${clean(it.detail)}"><b>${it.name}</b><small>${clean(it.sub || '待补齐')}</small><span class="goFix">补齐 →</span></button>`
          ).join('')}
        </div>
      </div>

      <div class="reportTierMid">
        <div class="reflHead">
          <label for="reflectionEditor" class="reflLabel">自评反思笺${locked ? '<span class="miniLockedSeal" aria-label="自评已锁定">已锁</span>' : ''}</label>
          <span class="reflHint">交卷锁定自评 20% · 成绩待评</span>
        </div>
        <textarea id="reflectionEditor" class="reflInkArea ${locked ? 'isLocked' : ''}" data-note="reflection" rows="4" placeholder="从直觉到证据，你的判断发生了什么变化？还有哪些局限待核查？" ${locked ? 'readonly' : ''}>${clean(s.notes.reflection || '')}</textarea>
        <div id="reportAttachStrip" class="reportAttachStrip ${s.file ? 'hasFile' : ''}" aria-label="金绳附卷操作栏">
          ${reportAttachStripHtml(locked)}
        </div>
      </div>

      <div class="reportTierBot">
        <p id="reportInlineTip" class="reportInlineTip ${reportInlineTip ? 'isWarn' : ''}" role="status" aria-live="polite">${clean(reportInlineTip || (locked ? '本卷已钤印封存，自评 20% 同步锁定。' : (canSubmit ? (s.file ? '五符、附卷与自评俱备，轻按石兽古印或点击主钮呈卷。' : '五符与正文自评俱备，轻按石兽古印或点击主钮呈卷。') : '')))}</p>
        <div class="reportActionRow">
          ${locked
            ? act('toEnd', '<span>展开终幕回顾长卷</span><span class="inkArrow" aria-hidden="true">→</span>', 'btnInkD reportSubmitBtn armed')
            : act('submit', '<span>钤印呈卷</span><span class="inkArrow" aria-hidden="true">→</span>', 'btnInkD reportSubmitBtn ' + (canSubmit ? 'armed' : 'dormant'), !allReady, 'id="submitReportBtn"')}
        </div>
      </div>
    </section>
  </div>
  <button type="button" id="stoneSealBtn" class="stoneSealBtn reportSealBtn ${canSubmit ? 'ready' : ''} ${locked ? 'settled' : ''}" data-a="sealSubmit" ${locked || !allReady ? 'disabled' : ''} aria-label="${locked ? '已钤印封存' : canSubmit ? '轻按右下角石兽古印钤印呈卷' : '请补齐正文与自评后按石兽古印呈卷'}">
    <span class="sealAura" aria-hidden="true"></span>
    <span class="sealLiftGhost" aria-hidden="true"></span>
    <span class="sealTag">${locked ? '已钤封存' : canSubmit ? '轻按石兽印 · 呈卷' : '石兽古印'}</span>
  </button>`;
}

/* ========== 08. 终幕·互动回顾长卷（严守未呈卷半卷拦截 + 正式呈卷三枚轻雅折签分流清爽排版） ========== */
function endStageDetailHtml(stageKey) {
  const c = own();
  switch (stageKey) {
    case 'lot':
      return `<span class="stageTraceTag">签 · 领国符</span><span class="stageTraceSep" aria-hidden="true">｜</span><span class="stageTraceText">个人随机领签 <strong>${c.name}（${c.en}）</strong>，对应观澜教学包 <strong>${c.id.toUpperCase()}-01</strong>（2023 演示样本），全程锁定本国研究脉络。</span>`;
    case 'proof': {
      const p = s.proof[c.id] || {};
      const lines = FIELDS.map((f, i) => `${f}：${p[i] ? clean(p[i].text) : '待核'}`).join(' · ');
      return `<span class="stageTraceTag">译 · 译云印</span><span class="stageTraceSep" aria-hidden="true">｜</span><span class="stageTraceText">四证落印（${lines}）；照雾 ${s.aiUsage.mirror.length} 次 · 老猴子 ${s.aiUsage.monkey.length} 次。</span>`;
    }
    case 'scale':
      return `<span class="stageTraceTag">衡 · 归一尺</span><span class="stageTraceSep" aria-hidden="true">｜</span><span class="stageTraceText">双口径分列：原答 <strong>${clean(originalText())}</strong> ｜ 统一参考 <strong>${rate(c)} 人 / 10万人</strong>（称衡 ${s.weighings.length} 次）。</span>`;
    case 'sit':
      return `<span class="stageTraceTag">香 · 静思香</span><span class="stageTraceSep" aria-hidden="true">｜</span><span class="stageTraceText">${s.skip ? '快速试玩' : '足时 300 秒'}封签 · 预判最高国 <strong>${C(s.prediction)?.name || '—'}</strong>（对照统一参考榜首：<strong>巴西 15.66</strong>）。</span>`;
    case 'atlas':
    default: {
      const names = s.cleared.map(id => C(id)?.name).filter(Boolean).join('、') || '—';
      return `<span class="stageTraceTag">图 · 拼图符</span><span class="stageTraceSep" aria-hidden="true">｜</span><span class="stageTraceText">五洲嵌图 <strong>${s.cleared.length} / 6 块</strong>（${names}）｜ 神州 7 日口径单列 <strong>4.29 人 / 10万人</strong>。</span>`;
    }
  }
}

function endSummaryTabHtml(c, items, activeKey) {
  const predC = C(s.prediction);
  const clearedNames = s.cleared.map(id => C(id)?.name).filter(Boolean).join('、') || '—';
  const ownSeals = s.id ? Object.keys(s.proof[s.id] || {}).length : 0;
  return `<div class="endSummaryPane" id="endSummaryPane">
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
        <span class="endInscLabel">本人领国与五洲嵌图</span>
        <div class="endInscMain"><strong>${c.name}（${c.en}）</strong><em>嵌图 ${s.cleared.length} / 6 块</em></div>
        <p class="endInscSub">已嵌拼块：${clean(clearedNames)} · 本国四符落印 ${ownSeals} / 4</p>
      </div>
      <div class="endInscItem">
        <span class="endInscLabel">原答与每十万人参考双口径</span>
        <div class="endInscMain"><strong class="isAccent">${clean(originalText())}</strong></div>
        <p class="endInscSub">统一每十万人参考（另列）：<b>${rate(c)} 人 / 10万人</b></p>
      </div>
      <div class="endInscItem">
        <span class="endInscLabel">打坐预判 vs 榜首与神州单列</span>
        <div class="endInscMain"><strong>预判 ${predC ? predC.name : '—'}</strong><span class="inscVs">vs</span><b>榜首 巴西 15.66</b></div>
        <p class="endInscSub">神州中国 7 日单列：<b>4.29 人 / 10万人</b>（${s.china ? '已点亮星位 · 不并入六国榜' : '不并入六国榜'}）</p>
      </div>
      <div class="endInscItem">
        <span class="endInscLabel">三主体评价待评态</span>
        <div class="endInscMain"><strong>自评 20% 已锁定</strong><em>成绩待评</em></div>
        <p class="endInscSub">双师 60% 待评 · AI 20% 待评（评分量表待客户配置）</p>
      </div>
    </div>
  </div>`;
}

function endSealedReportTabHtml(c) {
  const analysisExcerpt = (s.notes.analysis || '').trim();
  const reflectionExcerpt = (s.notes.reflection || '').trim();
  return `<section class="endReportPane" id="endSealedReport" aria-label="封存个人分析报告与自评反思">
    <div class="endReportMeta">
      <span>封存正文 · <b>${c.name}（${c.en}）</b> · 共 ${analysisExcerpt.length} 字</span>
      <span>${s.file ? `金绳附卷：<b>${clean(s.file.name)}</b>` : '正文已直封入卷'}</span>
    </div>
    <article class="endReportArticle">
      <h4>个人分析报告正文</h4>
      <p class="endReportBodyText">${clean(analysisExcerpt || '（未填写分析结论）')}</p>
    </article>
    <article class="endReportReflection">
      <div class="endReflHead">
        <h4>已锁定自评反思</h4>
        <span class="endLockedBadge">自评 20% · 已锁定</span>
      </div>
      <p class="endReportBodyText">${clean(reflectionExcerpt || '（未填写自评反思）')}</p>
    </article>
  </section>`;
}

function proofReviewReason(fieldIdx, rec, c) {
  const bits = getBits(c);
  if (!rec) return `该项尚未摘取；演示报告参考值为「${bits[fieldIdx]}」。`;
  if (rec.i === fieldIdx) {
    const okNotes = [
      '准确锁定了演示报告的统计纪年。',
      '准确摘取了当年道路交通事故死亡人数，未与伤人起数混淆。',
      '准确识别了跨国对比通用的事故后 30 日内追踪口径。',
      '准确锁定了计算每十万人死亡率所需的常住人口分母。'
    ];
    return okNotes[fieldIdx];
  }
  const pickedDesc = [
    '「2023」是报告的统计纪年',
    '「deaths」是当年道路交通死亡人数',
    '「within 30 days」是事故后死亡追踪时限口径',
    '「residents」是全国常住人口规模（人口暴露分母）',
    '「vehicles」是注册机动车保有量（车队暴露分母）',
    '「vehicle-km」是年度行驶总车公里（里程暴露分母）'
  ][rec.i] || '所摘片段对应报告中的其他统计字段';
  const needDesc = [
    `「统计年份」应对应报告纪年「${bits[0]}」`,
    `「死亡人数」应对应「${bits[1]}」`,
    `「统计口径（30 日）」应对应追踪界限「${bits[2]}」`,
    `「暴露分母」计算人均死亡率时应对应常住人口「${bits[3]}」`
  ][fieldIdx];
  return `原摘的${pickedDesc}；${needDesc}。`;
}

function answerReviewHtml(c) {
  if (!c) return '';
  const bits = getBits(c);
  const p = s.proof[c.id] || {};
  const proofLabels = ['统计年份', '死亡人数', '统计口径（30 日）', '暴露分母'];
  const w = chosenWeigh();
  const scaleOk = !!(w && w.metric === w.den);
  const scaleExpr = w
    ? `${num(c.deaths)} ÷ ${num(c[w.den])} × ${num(UNITS[w.metric].factor)} = ${w.value.toFixed(2)} ${UNITS[w.metric].label}`
    : '尚未称衡';
  const scaleStdForMetric = w
    ? (c.deaths / c[w.metric] * UNITS[w.metric].factor).toFixed(2)
    : null;
  const scaleReason = !w
    ? '尚未完成称衡；计算标准化死亡率时须保证目标口径与暴露分母量纲对应。'
    : scaleOk
      ? `原选口径「${UNITS[w.metric].title}」与暴露分母「${UNITS[w.den].den}」同尺相合，算式物理量纲一致。`
      : `原选「${UNITS[w.metric].title}」搭配了「${UNITS[w.den].den}」，尺度与分母量纲不同；「${UNITS[w.metric].title}」应配「${UNITS[w.metric].den}」（本国对应参考值：${scaleStdForMetric} ${UNITS[w.metric].label}）。`;

  const predC = C(s.prediction);
  const predOk = s.prediction === 'br';
  const predReason = predOk
    ? '你的预判与六国统一人口率榜首一致！印度死亡总量（168,490 人）约为巴西（33,890 人）的 5 倍，但人口基数约为巴西的 6.6 倍，经人口归一化后巴西（15.66）居于首位。'
    : '印度死亡总量（168,490 人）居六国之首，但常住人口达 14.286 亿（约为巴西的 6.6 倍），归一化后为 11.79 人 / 10万人；六国统一每十万人死亡率榜首实为巴西（15.66 人 / 10万人），可见跨国险易判断须结合分母而不可单看总数。';

  const ranked6 = [...COUNTRIES].sort((a, b) => Number(rate(b)) - Number(rate(a)));
  const ranked6Line = ranked6.map(x => `${x.name} ${rate(x)}`).join(' ＞ ');

  return `<section class="endAnswerReview" id="endAnswerReview" aria-label="本关参考答案对照与复盘">
    <div class="ansLeadBar">
      <span class="ansLeadDesc">你的原答 vs 演示报告参考答案与一句话解析</span>
      <span class="ansLeadLegend"><span class="ansTag isFit">契合</span><span class="ansTag isCheck">可复核</span></span>
    </div>

    <!-- ① 译云四证 -->
    <div class="ansBlock">
      <div class="ansBlockHead">
        <span class="ansNum">①</span>
        <h4>译云四证（${c.name}演示报告）</h4>
      </div>
      <div class="ansProofTable" role="list">
        <div class="ansProofHead" aria-hidden="true">
          <span>核验项</span>
          <span>你的原答</span>
          <span>参考答案</span>
          <span>状态</span>
        </div>
        ${proofLabels.map((lbl, i) => {
          const rec = p[i];
          const isFit = !!(rec && rec.i === i);
          return `<div class="ansProofRow" role="listitem">
            <div class="ansProofMain">
              <span class="ansField">${lbl}</span>
              <span class="ansColVal ${isFit ? 'valFit' : 'valCheck'}"><small class="ansMobLbl">你的原答：</small>${rec ? clean(rec.text) : '未摘取'}</span>
              <span class="ansColRef valRef"><small class="ansMobLbl">参考答案：</small>${clean(bits[i])}</span>
              <span class="ansTag ${isFit ? 'isFit' : 'isCheck'}">${isFit ? '契合' : '可复核'}</span>
            </div>
            <p class="ansNote">${clean(proofReviewReason(i, rec, c))}</p>
          </div>`;
        }).join('')}
      </div>
    </div>

    <!-- ② 归一口径与分母对应 -->
    <div class="ansBlock">
      <div class="ansBlockHead">
        <span class="ansNum">②</span>
        <h4>归一口径与分母对应</h4>
      </div>
      <div class="ansRow">
        <div class="ansRowTop">
          <span class="ansField">称衡算式对照</span>
          <div class="ansPair">
            <div class="ansCell">
              <small>你的原选口径与分母</small>
              <b class="${scaleOk ? 'valFit' : 'valCheck'}">${w ? `${UNITS[w.metric].title} ＋ ${UNITS[w.den].den}` : '未称衡'}</b>
              <span class="ansFormula">${clean(scaleExpr)}</span>
            </div>
            <span class="ansVs" aria-hidden="true">对照</span>
            <div class="ansCell">
              <small>本国每十万人统一参考值</small>
              <strong class="valRef">${c.name} · ${rate(c)} 人 / 10万人</strong>
              <span class="ansFormula">${num(c.deaths)} ÷ ${num(c.pop)} × 100,000 = ${rate(c)}</span>
            </div>
          </div>
          <span class="ansTag ${scaleOk ? 'isFit' : 'isCheck'}">${scaleOk ? '契合' : '可复核'}</span>
        </div>
        <p class="ansNote">${clean(scaleReason)}</p>
      </div>
      <div class="ansStdPairs" aria-label="三组标准口径与分母对应关系">
        <div class="ansStdItem">
          <span class="stdTitle">每十万人 ↔ 常住人口</span>
          <b>${rate(c)} 人 / 10万人</b>
          <small>衡量居民人均风险（统一参考尺）</small>
        </div>
        <div class="ansStdItem">
          <span class="stdTitle">每万辆车 ↔ 注册机动车</span>
          <b>${(c.deaths / c.vehicles * 1e4).toFixed(2)} 人 / 万辆车</b>
          <small>衡量机动化车队运行风险</small>
        </div>
        <div class="ansStdItem">
          <span class="stdTitle">每亿车公里 ↔ 年度行驶里程</span>
          <b>${(c.deaths / c.vkm * 1e8).toFixed(2)} 人 / 亿车公里</b>
          <small>衡量出行距离暴露风险（演示虚拟值）</small>
        </div>
      </div>
    </div>

    <!-- ③ 打坐预判与六国榜首 · 神州 7 日单列 -->
    <div class="ansBlock">
      <div class="ansBlockHead">
        <span class="ansNum">③</span>
        <h4>打坐预判与六国榜首 · 神州 7 日单列</h4>
      </div>
      <div class="ansRow">
        <div class="ansRowTop">
          <span class="ansField">每十万人榜首</span>
          <div class="ansPair">
            <div class="ansCell">
              <small>你的打坐预判国</small>
              <b class="${predOk ? 'valFit' : 'valCheck'}">${predC ? `${predC.name}（${rate(predC)} 人 / 10万人）` : '未选'}</b>
              ${predC ? `<span class="ansFormula">死亡总量 ${num(predC.deaths)} 人 · 常住人口 ${num(predC.pop)} 人</span>` : ''}
            </div>
            <span class="ansVs" aria-hidden="true">对照</span>
            <div class="ansCell">
              <small>参考答案（六国统一每十万人榜首）</small>
              <strong class="valRef">巴西 · 15.66 人 / 10万人</strong>
              <span class="ansFormula">六国 30 日排序：${ranked6Line}</span>
            </div>
          </div>
          <span class="ansTag ${predOk ? 'isFit' : 'isCheck'}">${predOk ? '契合' : '可复核'}</span>
        </div>
        <p class="ansNote">${clean(predReason)}</p>
      </div>
      <div class="ansChinaNote">
        <div class="ansChinaHead">
          <span class="ansChinaBadge">神州中国 · 7 日口径单列说明</span>
          <strong>4.29 人 / 10万人</strong>
        </div>
        <p>教学包 CN-01（60,000 ÷ 14 亿 × 100,000 ≈ <b>4.29 人 / 10万人</b>）采用<b>事故后 7 日内</b>定义，短于六国 <b>30 日</b>口径；缺乏第 8–30 日实测数据时不可直接并榜，须始终独立单列对照。</p>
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
          <p class="halfIntro">当前尚未完成正式个人呈卷，仅回放已有修习留痕。完成五符、附笺与自评并钤印呈卷后，方可展开通关长卷。</p>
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

  // 已正式呈卷通关态：双木轴锁高宣纸长卷 + 三枚轻雅古籍折签分流（本关结案 / 参考答案对照 / 封存报告）
  const c = own();
  const activeKey = items.some(x => x.key === endActiveStage) ? endActiveStage : 'lot';
  const curTab = ['summary', 'answers', 'report'].includes(endScrollTab) ? endScrollTab : 'summary';
  const tabDefs = [
    { key: 'summary', label: '本关结案' },
    { key: 'answers', label: '参考答案对照' },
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
            <div class="kicker">卷一结案 · 个人封存档案${s.skip ? '（快速试玩）' : ''}</div>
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
  const p = s.proof[id] || {};
  return `${c.name} · 观澜教学包 ${id.toUpperCase()}-01 第 1 页\n`
    + FIELDS.map((f, i) => {
      const v = p[i];
      return v ? `${f}：${v.text}（已摘）` : `${f}：待摘`;
    }).join('\n')
    + `\n${c.zh}`;
}

function dossier() {
  const c = own();
  const student = parent.DaoanCh1.owner();
  const ansReviewLines = (s.done && c) ? [
    '',
    '【本关参考答案对照与复盘（呈卷后解锁）】',
    ...FIELDS.map((f, i) => {
      const rec = s.proof[c.id]?.[i];
      const ref = getBits(c)[i];
      const st = rec && rec.i === i ? '契合' : '可复核';
      return `${f}：原答「${rec ? rec.text : '未摘取'}」 vs 参考「${ref}」[${st}]`;
    }),
    `归一口径对照：原答「${originalText()}」；标准对应：每十万人↔常住人口（${rate(c)}）、每万辆车↔注册机动车（${(c.deaths / c.vehicles * 1e4).toFixed(2)}）、每亿车公里↔年度行驶里程（${(c.deaths / c.vkm * 1e8).toFixed(2)}）`,
    `打坐预判对照：预判「${C(s.prediction)?.name || '未选'}」 vs 六国统一每十万人榜首「巴西 15.66」（神州中国 7 日口径单列 4.29，不并入六国榜）`
  ] : [];
  return [
    '道安天命人 · 卷一 五洲观澜（精修版）个人分析卷宗',
    `${student.className} · ${student.name}`,
    '演示数据 · 非真实官方统计',
    c ? `本人国签：${c.name}（${c.en}）` : '尚未领签',
    `本人归一原答（未覆盖）：${originalText()}`,
    ...(s.done && c ? [`统一每 10 万人参考（另列）：${rate(c)} 人 / 10万人`] : []),
    `五洲嵌图进度：${s.cleared.length} / 6 块（已嵌：${s.cleared.map(id => C(id)?.name).filter(Boolean).join('、') || '无'}） · 神州单列：${s.china ? '已点亮' : '未点亮'}`,
    `人机留痕区分：${aiSummaryText()}`,
    '',
    '【中外对比结论】',
    s.notes.analysis || '（待填写）',
    '',
    `【打坐静思记录 · ${s.sealed ? (s.skip ? '快速试玩跳过等待' : '足时 300 秒') : '未完成'}】`,
    '特点：' + (s.notes.what || '—'),
    '成因：' + (s.notes.why || '—'),
    '预判：' + (C(s.prediction)?.name || '—') + ' ｜ 理由：' + (s.notes.reason || '—'),
    ...(s.done ? [
      '',
      '【六国统一参考口径（2023 年 · 事故后 30 日内死亡 ÷ 常住人口 × 100,000）】',
      ...COUNTRIES.map(x => `${x.name}：${num(x.deaths)} ÷ ${num(x.pop)} × 100,000 = ${rate(x)}`),
      '【神州中国单列】教学包 CN-01，2023 年，事故后 7 日定义，60,000 ÷ 14 亿 × 100,000 = 4.29，不并入六国榜。'
    ] : []),
    ...ansReviewLines,
    '',
    '【人工摘证留痕】',
    ...Object.keys(s.proof).map(proofText),
    '',
    '【自评反思（交卷锁定 · 自评 20% / 双师 60% / AI 20% · 量表待配置 · 成绩待评）】',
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
  const record = { ...s, owner: parent.DaoanCh1.owner() };
  download('五洲观澜-精修版卷宗.json', 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(record, null, 2)));
}

function notesComplete(...keys) {
  return keys.every(k => s.notes[k]?.trim());
}

function openTools() {
  const canSwitch = !s.done && !quiet();
  modal(title('主平台 · 精修版', '演示工具') + `<div class="toolset">
    ${quiet() && waiting() > 0
      ? act('skip', '快速试玩 · 跳过本次 300 秒等待', 'gold') + '<small>启用后本卷永久标记为「快速试玩」，三问与预判仍须独立填写。</small>'
      : s.skip
        ? '<small>本局已标记为快速试玩。</small>'
        : '<small>点炉入定后可在此使用快速试玩跳过 300 秒等待。</small>'}
    ${act('low', '低动效模式：' + (s.low ? '开' : '关'), 'plain')}
    ${canSwitch ? `<div class="demoSwitchGroup">
      <small>切换体验国（仅演示用 · 正式抽定后主界面保持本国锁定）：</small>
      <div class="demoSwitchPills">${COUNTRIES.map(c => act('demoCountry-' + c.id, c.name, 'demoSwitchBtn ' + (s.id === c.id ? 'active' : ''))).join('')}</div>
    </div>` : ''}
    ${act('export', '导出完整个人卷宗（JSON）', 'link')}
    ${quiet() ? '' : act('restart', '另开新卷（重新游玩）…', 'link')}
    <p class="dim">青铜透雾镜与老猴子案前解惑为本机离线预置，零外网请求；演示包数字、里程及中国练习页均为演示数据，非真实官方统计。</p>
  </div>`);
}

/* ========== 事件绑定 ========== */
$('#close').onclick = () => dlg.close();

// 记录实时光标位置，方便拾起青铜透雾镜瞬间贴合指针
document.addEventListener('pointermove', e => {
  lastPointer.x = e.clientX;
  lastPointer.y = e.clientY;
}, { passive: true });

// 执镜态右键任意处：清脆一声「青铜归案」，镜子稳稳落回镜托
document.addEventListener('contextmenu', e => {
  if (mirrorActive && s.scene === 'proof') {
    e.preventDefault();
    deactivateMirror(true);
    redraw('toggleMirror');
  }
});

// 键盘快捷键：抽签定格 Enter 直通译云；译云内 Q 拾/放透雾镜、Esc 归位/收起对话、Space 石兽落印、↑↓ 移镜照句
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && s.scene === 'draw' && s.id && !dlg.open && !drawLock) {
    const active = document.activeElement;
    if (!active || !active.closest('#topbar, #footbar, dialog')) {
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
  const inField = document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
  if (s.scene === 'proof' && !dlg.open && !inField && !s.done) {
    if (e.key === 'q' || e.key === 'Q') {
      e.preventDefault();
      toggleBronzeMirror();
      return;
    }
    if (e.key === ' ' && selection >= 0) {
      e.preventDefault();
      sealEvidence();
      return;
    }
  }
  if (e.key === 'Escape') {
    if (mirrorActive) {
      deactivateMirror(true);
      redraw('toggleMirror');
      return;
    }
    if (monkeyOpen && s.scene === 'proof') {
      monkeyOpen = false;
      redraw('toggleMonkey');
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
  if (s.scene === 'proof' && mirrorActive && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault();
    const visibleIds = $$('.sentenceBlock').map(el => Number(el.dataset.sent));
    if (!visibleIds.length) return;
    const curPos = visibleIds.indexOf(snapSentence);
    const nextPos = curPos < 0 ? 0 : (curPos + (e.key === 'ArrowDown' ? 1 : visibleIds.length - 1)) % visibleIds.length;
    focusMirrorOnSentence(visibleIds[nextPos]);
  }
});

window.addEventListener('resize', () => {
  if (s.scene === 'proof') {
    syncProofScrollViewport();
    positionActiveProofGlosses();
  }
  if (s.scene === 'report') {
    autoSizeReportTextarea();
    syncReportScrollViewport();
  }
  if (s.scene === 'end' && s.done) {
    syncEndScrollViewport();
  }
}, { passive: true });

function toggleBronzeMirror() {
  mirrorActive = !mirrorActive;
  if (mirrorActive) {
    document.body.classList.add('holdingMirror');
    SFX.play('mirrorLight');
    FX.setMirror(true, lastPointer.x, lastPointer.y, false);
  } else {
    deactivateMirror(true);
  }
  redraw('toggleMirror');
}

function focusMirrorOnSentence(idx) {
  snapSentence = idx;
  logAiMirror(countryId || s.id, idx);
  redraw('sent-' + idx);
  const sent = $(`.sentenceBlock[data-sent="${idx}"]`);
  if (sent) {
    sent.scrollIntoView({ block: 'nearest', behavior: s.low ? 'instant' : 'smooth' });
    const updatePin = () => {
      const el = $(`.sentenceBlock[data-sent="${idx}"]`);
      if (!el) return;
      const r = el.getBoundingClientRect();
      FX.setMirror(true, r.left + Math.min(180, r.width * 0.42), r.top + r.height * 0.45, true);
      positionActiveProofGlosses();
    };
    updatePin();
    if (!s.low) setTimeout(updatePin, 260);
  }
}

// 文本输入同步存档（已呈卷严格锁定；同步兼容中文输入法 compositionend 与 change）
function handleNoteSyncEvent(e) {
  const k = e.target?.dataset?.note;
  if (!k || s.done) return;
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
document.addEventListener('change', handleNoteSyncEvent);
document.addEventListener('compositionend', handleNoteSyncEvent);

// 附件上传（非空且 ≤ 1.5 MiB，左卷金绳系卷零黑框 toast）
document.addEventListener('change', e => {
  if (e.target.id !== 'file' || s.done) return;
  const f = e.target.files[0];
  if (!f) return;
  if (!f.size || f.size > 1572864) {
    reportInlineTip = '请选择非空且不超过 1.5 MiB 的报告附件。';
    syncReportReadyState();
    e.target.value = '';
    return;
  }
  const game = s;
  uploading = true;
  const fr = new FileReader();
  fr.onload = () => {
    uploading = false;
    if (game !== s || s.done) return;
    s.file = { name: f.name, size: f.size, data: fr.result };
    reportInlineTip = '';
    SFX.play('tap');
    save('系附报告 ' + f.name);
    redraw('submit');
  };
  fr.onerror = () => {
    uploading = false;
    reportInlineTip = '文件读取失败，请重试。';
    syncReportReadyState();
  };
  fr.readAsDataURL(f);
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

  // B. 拖拽目标口径玉砝 / 暴露分母铜牌落入青铜天平右盘
  const dragEl = e.target.closest('[data-drag-kind]');
  if (dragEl && s.scene === 'scale' && !dragEl.disabled) {
    dragState = {
      el: dragEl,
      kind: dragEl.dataset.dragKind,
      val: dragEl.dataset.dragVal,
      label: dragEl.querySelector('.slotTitle')?.textContent?.trim() || dragEl.textContent.trim(),
      sub: dragEl.querySelector('small')?.textContent?.trim() || '',
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      ghost: null,
      id: e.pointerId
    };
    return;
  }

  // C. 拖拽待嵌玉金拼片落入暗漆经纬线框海图凹槽
  const pieceEl = e.target.closest('.pieceCard[data-piece-id]');
  if (pieceEl && s.scene === 'atlas' && s.sealed) {
    const pid = pieceEl.dataset.pieceId;
    const isDone = pid === 'cn' ? !!s.china : s.cleared.includes(pid);
    if (!isDone) {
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

let suppressScaleClickUntil = 0;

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

  if (dragState && e.pointerId === dragState.id) {
    const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
    if (!dragState.moved && dist > 8) {
      dragState.moved = true;
      const g = document.createElement('div');
      g.className = 'dragGhost ' + (dragState.kind === 'metric' ? 'isMetric' : 'isDen');
      g.innerHTML = `<b>${clean(dragState.label)}</b>${dragState.sub ? `<small>${clean(dragState.sub)}</small>` : ''}`;
      document.body.appendChild(g);
      dragState.ghost = g;
      $('#panDropZone')?.classList.add('dragReady');
      $('.scaleMech')?.classList.add('dragging');
    }
    if (dragState.moved && dragState.ghost) {
      dragState.ghost.style.left = e.clientX + 'px';
      dragState.ghost.style.top = e.clientY + 'px';
      const dz = $('#panDropZone');
      if (dz) {
        const r = dz.getBoundingClientRect();
        const over = e.clientX >= r.left - 42 && e.clientX <= r.right + 42 && e.clientY >= r.top - 42 && e.clientY <= r.bottom + 42;
        dragState.over = over;
        dz.classList.toggle('aim', over);
        $('.scaleMech')?.classList.toggle('dragAim', over);
      }
    }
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
      const isCn = puzzleDrag.pid === 'cn';
      const isOwn = puzzleDrag.pid === s.id;
      const iso = isCn ? 'CHN' : C(puzzleDrag.pid).iso;
      const vb = PIECE_VBOX[puzzleDrag.pid] || '0 0 1000 420';
      const g = document.createElement('div');
      g.className = `puzzleDragGhost ${isCn ? 'isCn' : isOwn ? 'isOwn' : ''}`;
      g.innerHTML = `<svg viewBox="${vb}" width="46" height="40"><path d="${countryShapeD(iso)}" class="flyPath ${isCn ? 'isCn' : isOwn ? 'isOwn' : ''}"/></svg><span>${isCn ? '神州中国' : C(puzzleDrag.pid).name}</span>`;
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

function clearScaleDrag() {
  if (!dragState) return null;
  const st = dragState;
  dragState = null;
  st.ghost?.remove();
  $('#panDropZone')?.classList.remove('dragReady', 'aim');
  $('.scaleMech')?.classList.remove('dragging', 'dragAim');
  return st;
}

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
  if (dragState && e.pointerId === dragState.id) clearScaleDrag();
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

  if (dragState && e.pointerId === dragState.id) {
    const st = clearScaleDrag();
    if (st && st.moved) {
      suppressScaleClickUntil = performance.now() + 260;
      if (st.over) {
        placeScaleItem(st.kind, st.val, true);
      }
    }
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

function executeDrawLot(alreadyShaken = false) {
  if (s.id || drawLock) return;
  drawLock = true;
  document.body.classList.add('shaking');
  $('#tubeZone')?.classList.add('charging');
  Draw25D.setShaking(true);
  if (!alreadyShaken) {
    SFX.play('bambooShake');
    startTubeSparks();
  }
  const game = s;
  const shakeWait = s.low ? 0 : (alreadyShaken ? 120 : 480);
  setTimeout(() => {
    stopTubeSparks();
    if (game !== s || s.id) { Draw25D.setShaking(false); drawLock = false; return; }
    const landX = window.innerWidth * 0.5;
    const landY = window.innerWidth <= 760 ? window.innerHeight * 0.44 : window.innerHeight * 0.4;
    // 阶段 1：抽中红头竹签真从 Layer 2 与 Layer 4 之间的筒腔内部加速向上滑出并跃过回纹铜口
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
        s.id = COUNTRIES[crypto.getRandomValues(new Uint32Array(1))[0] % 6].id;
        slipFresh = true;
        save('领签 ' + own().name);
        paint();
        // 阶段 2：空中 3D rotateY 翻转落定聚光舞台 → 朱砂「领命」印落下 + 飞白微粒 + 案面微震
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
  // 右盘落砝轻金星微光
  if (!s.low) {
    FX.goldBurst(window.innerWidth * 0.463, window.innerHeight * 0.585, 10);
  }

  if (s.metric && s.den) {
    performWeigh(true);
  } else {
    save();
    redraw(fromDrag ? (kind === 'metric' ? 'den-pop' : 'unit-pop') : (kind === 'metric' ? 'unit-' + val : 'den-' + val));
    FX.setScaleTarget(-4.2, 3.6);
  }
}

function performWeigh(dropSoundPlayed = false) {
  if (!s.metric || !s.den || s.done) return;
  const c = own();
  const val = c.deaths / c[s.den] * UNITS[s.metric].factor;
  s.weighings.push({ metric: s.metric, den: s.den, value: val, at: Date.now() });
  save('称衡 ' + originalText());
  if (!dropSoundPlayed) SFX.play('bronzeDrop');
  setTimeout(() => SFX.play('balanceLevel'), 115);
  redraw('sit');
  // 所有口径与分母组合均呈现流畅物理阻尼称衡动效，绝不以失衡倾翻判错或暗示重改
  FX.setScaleTarget(0, 7.2);
  if (!s.low) {
    FX.goldBurst(window.innerWidth * 0.294, window.innerHeight * 0.249, 24);
  }
}

/* ========== 全局点击分派 ========== */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b) {
    if (mirrorActive && s.scene === 'proof' && !s.done) {
      const sb = e.target.closest('.sentenceBlock');
      if (sb) {
        const idx = Number(sb.dataset.sent);
        snapSentence = snapSentence === idx ? -1 : idx;
        if (snapSentence >= 0) {
          SFX.play('mirrorLight');
          logAiMirror(countryId || s.id, idx);
        }
        redraw();
      }
    }
    return;
  }
  if (b.disabled) return;
  const [a, key] = b.dataset.a.split('-');

  // 全局工具与只读操作
  if (a === 'low') {
    s.low = !s.low;
    document.body.classList.toggle('low', s.low);
    openTools();
    save();
    return;
  }
  if (a === 'demoCountry') {
    if (s.done || quiet() || !C(key)) return;
    stopTubeSparks();
    Draw25D.resetSticks();
    drawLock = false;
    const keepMute = s.mute, keepLow = s.low;
    s = { ...fresh(), mute: keepMute, low: keepLow, id: key, scene: 'draw' };
    countryId = key; lastCleared = ''; atlasDrawer = ''; atlasJustLocked = ''; byCount = false; uploading = false; chimePlayed = false; slipFresh = true;
    atlasCam = { scale: 1, tx: 0, ty: 0 }; reportTab = 'body'; reportInlineTip = ''; endActiveStage = 'lot'; endScrollTab = 'summary';
    jinSealFresh = false; clearTimeout(jinSealTimer);
    dlg.close();
    save('演示切换体验国 · ' + own().name);
    SFX.play('cinnabarSeal');
    paint();
    setTimeout(() => { slipFresh = false; }, 1100);
    toast(`演示工具已切换体验国为：${own().name}（正式游玩保持首签锁定）`);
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
    countryId = ''; lastCleared = ''; atlasDrawer = ''; atlasJustLocked = ''; byCount = false; uploading = false; chimePlayed = false; scrollFresh = true; slipFresh = false;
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
  if (a === 'file' && s.file) { download(s.file.name, s.file.data); return; }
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
  if (a === 'nextChapter') {
    if (s.done) parent.DaoanCh1.nextChapter();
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
  if (a === 'sealedMirrorTap') {
    toast('打坐即禁字诀 · 青铜透雾镜已物理封缄，足时封签后方解封。');
    return;
  }

  // 全 1–7 幕纯导航与只读阅览动作（呈卷封存后仍可自由回看各幕与点击推进钮，但绝不改写任何已封存数据）
  if (a === 'open') {
    b.classList.add('unfurling');
    SFX.play('scrollUnroll');
    setTimeout(() => jump('draw', s.done ? null : '翻卷领签'), s.low ? 0 : 120);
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
  if (a === 'toggleMirror') {
    toggleBronzeMirror();
    return;
  }
  if (a === 'scrollSec') {
    if (['all', 'overview', 'definition', 'exposure'].includes(key)) {
      scrollSpyLockUntil = Date.now() + 560;
      syncProofSectionTabs(key);
      SFX.play('tap', { freq: key === 'all' ? 390 : 420 });
      const sb = $('#scrollBody');
      const behavior = s.low ? 'instant' : 'smooth';
      if (window.innerWidth <= 760) {
        const targetEl = key === 'all'
          ? $('.sheetRevealWrap')
          : $(`.scrollSecHeader[data-sec-head="${key}"]`);
        targetEl?.scrollIntoView({ behavior, block: 'start' });
      } else if (sb) {
        if (key === 'all') {
          sb.scrollTo({ top: 0, behavior });
        } else {
          const hdr = sb.querySelector(`.scrollSecHeader[data-sec-head="${key}"]`);
          if (hdr) {
            const padOffset = key === 'overview' ? 4 : 22;
            sb.scrollTo({ top: Math.max(0, hdr.offsetTop - padOffset), behavior });
            hdr.classList.remove('secPulse');
            void hdr.offsetWidth;
            hdr.classList.add('secPulse');
            setTimeout(() => hdr.classList.remove('secPulse'), 760);
          }
        }
        setTimeout(() => {
          syncProofScrollViewport();
          positionActiveProofGlosses();
        }, s.low ? 20 : 340);
      }
    }
    return;
  }
  if (a === 'scrollMore') {
    const sb = $('#scrollBody');
    if (sb) {
      sb.scrollBy({ top: Math.max(160, Math.round(sb.clientHeight * 0.72)), behavior: s.low ? 'instant' : 'smooth' });
      SFX.play('tap', { freq: 380 });
    }
    return;
  }
  if (a === 'sent') {
    const idx = Number(key);
    if (snapSentence === idx) {
      snapSentence = -1;
      if (window.innerWidth <= 760) deactivateMirror(true);
      redraw('sent-' + idx);
    } else {
      if (!mirrorActive) {
        mirrorActive = true;
        document.body.classList.add('holdingMirror');
      }
      SFX.play('mirrorLight');
      focusMirrorOnSentence(idx);
    }
    return;
  }
  if (a === 'toggleMonkey') {
    monkeyOpen = !monkeyOpen;
    if (monkeyOpen) SFX.play('monkeySpeak');
    else SFX.play('tap', { freq: 360 });
    redraw('toggleMonkey');
    return;
  }
  if (a === 'askMonkey') {
    const idx = Number(key);
    if (MONKEY_QA[idx]) {
      monkeyOpen = true;
      monkeyTopic = idx;
      logAiMonkey(countryId || s.id, idx);
      SFX.play('monkeySpeak');
      redraw('askMonkey-' + idx);
    }
    return;
  }
  if (a === 'field') {
    focusField = Number(key);
    selection = -1;
    SFX.play('tap', { freq: 382 + focusField * 10 });
    redraw('field-' + focusField);
    return;
  }
  if (a === 'finishProof') {
    const id = countryId || s.id;
    if (Object.keys(s.proof[id] || {}).length === 4) {
      if (id === s.id) {
        SFX.play('scrollUnroll');
        jump('scale', s.done ? null : '携证赴归一');
      } else if (s.done) {
        SFX.play('tap');
        jump('atlas', null);
      } else {
        if (!s.cleared.includes(id)) s.cleared.push(id);
        lastCleared = id;
        SFX.play('cloudSweep');
        jump('atlas', `${C(id).name}核验散云`);
        setTimeout(() => {
          FX.AtlasClouds.vortexClear(id);
          FX.goldBurst(window.innerWidth * 0.5, window.innerHeight * 0.42, 20);
        }, 260);
      }
    } else {
      toast('请先在左卷摘齐四证并落章，再前往下一境。');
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
      toast('打坐即禁字诀 · 香未尽不可离席，请先独立完成三问并封签。');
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
  if (a === 'rate' || a === 'count') {
    byCount = a === 'count';
    SFX.play('tap', { freq: byCount ? 372 : 412 });
    const bd = $('#board');
    if (bd) bd.innerHTML = boardHtml();
    return;
  }
  if (a === 'report') {
    SFX.play('scrollUnroll');
    jump('report');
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
    save(`携图揭榜（已嵌 ${s.cleared.length}/6 块）`);
    setTimeout(() => jump('rank', null), s.low ? 0 : 280);
    return;
  }
  if (s.done && (a === 'piece' || a === 'slot' || a === 'country')) {
    if (performance.now() < suppressAtlasClickUntil) return;
    if (C(key)) openAtlasDrawer(key);
    return;
  }
  if (s.done && (a === 'pieceChina' || a === 'slotChina')) {
    if (performance.now() < suppressAtlasClickUntil) return;
    openAtlasDrawer('cn');
    return;
  }

  // 呈卷封存后严禁修改任何游戏状态
  if (s.done) return;

  switch (a) {
    case 'draw':
    case 'drawBtn':
      executeDrawLot();
      break;
    case 'frag': {
      const idx = Number(key);
      const fromRect = b.getBoundingClientRect();
      selection = idx;
      SFX.play('goldFly');
      redraw('frag-' + idx);
      const toRect = $$('.rune')[focusField]?.getBoundingClientRect();
      if (toRect) FX.launchGoldArc(fromRect, toRect);
      break;
    }
    case 'stamp':
      sealEvidence();
      break;
    case 'unit':
      if (performance.now() < suppressScaleClickUntil) break;
      placeScaleItem('metric', key, false);
      break;
    case 'den':
      if (performance.now() < suppressScaleClickUntil) break;
      placeScaleItem('den', key, false);
      break;
    case 'weigh':
      performWeigh(false);
      break;
    case 'again':
      s.metric = null;
      s.den = null;
      lastScaleDrop = '';
      SFX.play('tap', { freq: 350 });
      save();
      redraw('unit-pop');
      FX.setScaleTarget(-8.5, -3.5);
      break;
    case 'light':
      if (!s.started) {
        s.started = Date.now();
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
      }
      break;
    case 'skip':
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
      syncNotesFromDom(['what', 'why', 'reason']);
      syncSitSealBtn();
      const missing = sitMissingPrompt();
      if (missing) {
        toast(missing.msg);
        if (missing.focus) $(missing.focus)?.focus();
        return;
      }
      b.disabled = true;
      b.classList.add('waxSealing');
      s.sealed = Date.now();
      save('火漆封签出定 · 透雾镜解封');
      SFX.play('cinnabarSeal');
      FX.cinnabarBurst(window.innerWidth * 0.7, window.innerHeight * 0.72, 26);
      setTimeout(() => jump('atlas', null), s.low ? 0 : 280);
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
    case 'pieceChina':
    case 'slotChina':
      if (performance.now() < suppressAtlasClickUntil) break;
      openAtlasDrawer('cn');
      break;
    case 'embedCountry':
      if (C(key)) {
        lockCountryPiece(key, b.getBoundingClientRect());
      }
      break;
    case 'embedChina':
      lockChinaStar(b.getBoundingClientRect());
      break;
    case 'country':
      if (!C(key)) break;
      if (key === s.id && !s.cleared.includes(s.id)) {
        lockCountryPiece(s.id, b.getBoundingClientRect());
      } else {
        openAtlasDrawer(key);
      }
      break;
    case 'chinaQuick':
      s.china = true;
      SFX.play('puzzleLock');
      FX.cinnabarBurst(window.innerWidth * 0.68, window.innerHeight * 0.62, 24);
      save('点亮神州中国 CN-01 单列');
      redraw('report');
      break;
    case 'china':
      SFX.play('tap');
      modal(title('神州单列 · 教学包 CN-01', '点亮中国参考数据')
        + '<p>2023 年中国演示页记录：事故后 <b>7 日内</b>道路交通事故死亡 <b>60,000 人</b>，常住人口 <b>14 亿人</b>。</p>'
        + '<div class="math">60,000 ÷ 1,400,000,000 × 100,000 ≈ 4.29 人 / 10万人</div>'
        + '<p class="dim">六国演示包均为事故后 30 日口径。缺少第 8 至 30 日数据时，严禁直接并榜，亦不虚构折算系数，须单列对照。</p>'
        + `<div class="row">${act('addCN', '点亮神州 · 单列对照', 'stamp')}</div>`);
      break;
    case 'addCN':
      s.china = true;
      dlg.close();
      SFX.play('cinnabarSeal');
      FX.goldBurst(window.innerWidth * 0.65, window.innerHeight * 0.5, 24);
      save('点亮神州中国 CN-01 单列');
      redraw('report');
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
      s.file = null;
      reportInlineTip = '';
      SFX.play('tap', { freq: 330 });
      save('移除附件');
      redraw('make');
      break;
    case 'sealSubmit':
      executeFinalSeal();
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
        + `<p>即将封存${fileDesc}个人分析报告正文、全部核验原答与自评反思。呈卷后<b>自评 20% 同步锁定不可修改</b>，并立即展开终幕回顾长卷与解锁卷二。</p>`
        + `<p class="dim">当前状态：演示数据 · 评分量表待客户配置 · 成绩待评。</p>`
        + `<div class="row">${act('confirm', '确认 · 钤印呈卷', 'stamp')}</div>`);
      break;
    }
    case 'confirm':
      executeFinalSeal();
      break;
  }
});

// 初始化启动
if (s.scene === 'proof') resetProof(s.exam || s.id);
FX.init();
paint();
$('#saved').textContent = s.done ? '本机已封存 · 自评已锁' : '本机自动存档';
