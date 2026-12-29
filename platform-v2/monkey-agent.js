/* 全局统一「法器 ＝ 老猴子 · DeepSeek 对话 Agent」共享核心
 * 顶栏「法器」（#view-faqi）、随身行囊「法器」与卷一右下角悬浮老猴子实时共享同一会话、留痕与打坐禁字诀封禁。
 * 所有真实 DeepSeek 调用统一经本地同源代理 POST /api/ai/invoke（严禁前端接触或存储任何 API Key）。
 */
(function (global) {
  'use strict';

  const QUICK_PROMPTS = [
    '帮我把这段英文/法文翻成中文',
    '30天死亡口径和每10万人死亡率怎么理解？',
    '如何在ITF年报里快速找到本国数据？',
    '绝对死亡数和相对死亡率的区别'
  ];

  const CH3_QUICK_PROMPTS = [
    '帮我梳理电动汽车 ADAS 感知-决策-执行三层组成',
    '如何对比国内主流车企智驾技术路线',
    '帮我检查思维导图需要补充哪些参考来源',
    '单选一个 ADAS 功能（如 AEB 或城市 NOA）该怎么拆解原理与算法？'
  ];

  const CHAPTER_QUICK_PROMPTS = {
    1: QUICK_PROMPTS,
    2: ['如何区分可核事实、待核线索与应排除材料？','五方叙述不一致时，如何交叉核对证据？','生理、心理、行为因素如何区分观察与假设？','如何从人、车、路、管提出有依据的改善方向？'],
    4: ['如何从交叉口位置和标准清单开始分析？','如何区分静态图像可见信息与必须现场调查的数据？','如何核对规范的名称、版本、条号与适用条件？','怎样让整改处方对应隐患、实施主体与复核指标？'],
    3: CH3_QUICK_PROMPTS,
    5: ['如何区分快报、全项与总量、子集？','Excel怎样选区并避开合计与小计重复？','同比反算的步骤和正负号如何核对？','跨表串联能支持哪些判断，不能证明什么？'],
    6: ['华村立交的已知事实与待核资料怎样区分？','怎样核对规范版本、条号和适用条件？','三方听证应怎样追问证据与风险边界？','四档裁决的依据和复核办法怎样组织？']
  };
  const PROFILES={
    1:{title:'卷一 · 五洲观澜',welcome:'道安天命人，原版 PDF 里看不懂的英文、法文或德文段落，可贴来一起译读；统计口径与查证方法也可随时发问。老朽只助译读与指路，绝不代写答案。',placeholder:'粘贴 PDF 外文原句，或提问统计口径与查证方法…（Enter 发送）'},
    2:{title:'卷二 · 守望归途 · 兼听取证',welcome:'道安天命人，事故真相须兼听并验。老朽可助你辨别四类线索来源、核对五方证据，梳理机动车驾驶员、骑乘者与行人的生理、心理、行为因素，再思考人、车、路、管的改善方向。不替你认定事故责任，不代写首判或成果；进入独立首判时，老朽暂退封缄。',placeholder:'请教线索验真、五方证据、人因分析或对策依据…（Enter 发送）'},
    3:{title:'卷三 · 智行合一 · ADAS 智驾调研',welcome:'道安天命人，老朽可助你梳理电动汽车 ADAS 感知—决策—执行架构、对比车企智驾路线、拆解单功能原理与核查参考资料。只助思路与查证，不替你代画导图或泄露门槛答案。',placeholder:'请教 ADAS 架构、车企智驾路线或参考资料核查…（Enter 发送）'},
    4:{title:'卷四 · 把脉通衢 · 交叉口安全分析',welcome:'道安天命人，老朽可助你核对交叉口位置和标准清单，梳理综合安全隐患与事故诱发机理，再让整改处方对应证据、实施主体与复核指标。图上看不到的尺寸、流量和规范原文须实查，不可编造。',placeholder:'请教交叉口隐患、规范核对或整改处方的依据…（Enter 发送）'},
    5:{title:'卷五 · 鉴往知来 · 数据探案',welcome:'道安天命人，老朽可助你核对二十一张报表的统计口径、四项指标和Excel制图方法，梳理跨表证据与同比反算步骤。图表、基数验算和最终结论由你独立完成。',placeholder:'请教统计口径、Excel操作或证据边界…（Enter 发送）'},
    6:{title:'卷六 · 审患护安 · 华村立交审计',welcome:'道安天命人，可就四色取证、规范查证、三方听证和四档裁决的方法发问。资料缺项须标待核；听证脚本不等于核实事实，最终裁决与独立结语由你亲笔完成。',placeholder:'请教取证、规范依据、听证追问或裁决方法…（Enter 发送）'}
  };
  const profile=id=>PROFILES[Number(id)]||PROFILES[1];

  const API_INVOKE_URL = () => global.DaoanApi ? global.DaoanApi.apiUrl('/ai/invoke') : '/api/ai/invoke';
  const API_STATUS_URL = () => global.DaoanApi ? global.DaoanApi.apiUrl('/ai/status') : '/api/ai/status';

  // 多语种道路交通安全原件专业术语词表（纯静态离线环境降级备用）
  const TERM_DICT = [
    // English
    { re: /\broad\s+fatalit(?:y|ies)\b/i, term: 'road fatalities', zh: '道路交通事故死亡人数', note: '国际统计通常以事故后 30 日内因伤死亡为界' },
    { re: /\bfatalit(?:y|ies)\b/i, term: 'fatalities', zh: '死亡人数', note: '须与伤亡总数（casualties）和受伤人数（injuries）严格区分' },
    { re: /\b30[- ]day\b|\bwithin\s+30\s+days\b/i, term: '30-day definition', zh: '30 天死亡统计口径', note: '维也纳公约与 ITF 协调标准：事故发生后 30 日内因伤死亡均计入' },
    { re: /\bper\s+100[\s,]*000\s+(?:inhabitants|population|pop)\b/i, term: 'per 100,000 inhabitants', zh: '每 10 万人口（死亡率）', note: '跨国横向比较最核心的人均风险指标，消除国家人口规模差异' },
    { re: /\bper\s+10[\s,]*000\s+(?:registered\s+)?vehicles\b/i, term: 'per 10,000 registered vehicles', zh: '每万辆注册机动车（死亡率）', note: '注意美国 NHTSA 常用每十万辆（100,000），与 ITF 每万辆相差 10 倍量纲' },
    { re: /\bper\s+100[\s,]*000\s+registered\s+vehicles\b/i, term: 'per 100,000 registered vehicles', zh: '每十万辆注册机动车', note: '美国 FARS 常用口径，与 ITF 的“每万辆车”存在 10 倍换算差' },
    { re: /\bvehicle[- ]?kilomet(?:re|er)s?\b|\bVKT\b/i, term: 'vehicle-kilometres (VKT)', zh: '车公里（行驶总里程）', note: '最精准反映行驶暴露风险，但部分国家缺乏全国里程调查' },
    { re: /\bvehicle\s+miles\s+traveled\b|\bVMT\b/i, term: 'vehicle miles traveled (VMT)', zh: '车英里（美国行驶总里程）', note: '1 英里 ≈ 1.609 公里，美国常用“每亿车英里死亡率”' },
    { re: /\bprovisional\b|\bpreliminary\b/i, term: 'provisional / preliminary', zh: '暂定值 / 初步数据', note: '后续正式版次可能修订，与终值（final）并列时须注明' },
    { re: /\bfirst\s+half\b|\bH1\b|\bJan(?:uary)?\s*[-–]\s*Jun(?:e)?\b/i, term: 'first half (H1)', zh: '上半年数据', note: '仅统计 1–6 月，严禁当作全年死亡总数与历年全年数据直接连线比较' },
    { re: /\bvulnerable\s+road\s+users?\b|\bVRUs?\b/i, term: 'vulnerable road users (VRU)', zh: '弱势道路使用者', note: '通常指行人、骑行者及两轮摩托车/电动自行车骑乘人' },
    { re: /\bpowered\s+two[- ]wheelers?\b|\bPTWs?\b/i, term: 'powered two-wheelers (PTW)', zh: '机动两轮车', note: '涵盖摩托车与轻便摩托车（mopeds），往往是高致死风险群体' },
    { re: /\bpedestrians?\b/i, term: 'pedestrians', zh: '行人', note: '城市与老龄化社会中常为重点高危群体' },
    { re: /\bcyclists?\b|\bbicyclists?\b/i, term: 'cyclists', zh: '骑行者 / 自行车骑手', note: '关注交叉口与非机动车道隔离状况' },
    { re: /\bmotorcyclists?\b/i, term: 'motorcyclists', zh: '摩托车骑乘人', note: '受头盔佩戴率与超速影响显著' },
    { re: /\bpassenger\s+car\s+occupants?\b|\bcar\s+occupants?\b/i, term: 'car occupants', zh: '小客车乘员（含驾驶人与乘客）', note: '通常占机动化程度较高国家死亡总数的最大份额' },
    { re: /\brural\s+roads?\b/i, term: 'rural roads', zh: '城外公路 / 乡村干道', note: '无中央隔离、车速较高，在多国是致死事故最集中路网' },
    { re: /\burban\s+roads?\b|\bbuilt[- ]up\s+areas?\b/i, term: 'urban roads / built-up areas', zh: '城市道路 / 建成区道路', note: '伤亡事故起数多，行人/骑行者占比通常较高' },
    { re: /\bmotorways?\b|\bhighways?\b|\bexpressways?\b/i, term: 'motorways / highways', zh: '高速公路 / 干线公路', note: '全封闭隔离使单位里程死亡率通常低于普通城外公路' },
    { re: /\bdrink[- ]driving\b|\balcohol[- ]impaired\b|\bdrunk\s+driving\b/i, term: 'drink-driving / alcohol-impaired', zh: '酒后驾驶 / 涉酒驾驶', note: '留意各国法定血液酒精浓度（BAC）限值差异' },
    { re: /\bspeeding\b|\binappropriate\s+speed\b|\bexcessive\s+speed\b/i, term: 'speeding / excessive speed', zh: '超速 / 不当车速', note: '既包括超限速，也包括雨雾夜间未降至安全车速' },
    { re: /\bserious(?:ly)?\s+injur(?:ed|ies)\b|\bMAIS\s*3\+?\b/i, term: 'serious injuries (MAIS3+)', zh: '重伤人数', note: '各国警察对“重伤”界定不一，国际正逐步推广住院 MAIS3+ 医学口径' },
    { re: /\bcasualties\b/i, term: 'casualties', zh: '伤亡总人数（含死亡与受伤）', note: '英国 STATS19 常用词，务必区分 killed（死亡）与 all casualties（全部伤亡）' },
    { re: /\bGreat\s+Britain\b|\bSTATS19\b/i, term: 'Great Britain / STATS19', zh: '大不列颠（不含北爱尔兰）警察事故库', note: '英国单国年报统计 GB，而 ITF 跨国表统计全英 UK，存在地域差额' },
    { re: /\bFARS\b|\bNHTSA\b/i, term: 'FARS / NHTSA', zh: '美国致死事故报告系统 / 国家公路交通安全管理局', note: '美国单国年报权威源，常用车英里（VMT）与每十万辆车分母' },
    { re: /\bIRTAD\b/i, term: 'IRTAD', zh: '国际交通论坛道路安全数据库', note: 'ITF 旗下跨国协调数据库，年度报告收录 40 余国近十年连续数据' },
    { re: /\belderly\b|\bsenior\s+citizens?\b|\baged\s+65\+?\b/i, term: 'elderly (65+)', zh: '高龄群体（65 岁及以上）', note: '在日、德、欧等老龄化国家中，高龄行人与骑行者致死占比尤为突出' },
    { re: /\bseat\s*belts?\b/i, term: 'seat belts', zh: '安全带', note: '区分前排与后排佩戴率，是降低乘员致死率的关键防护指标' },
    { re: /\bunderreporting\b/i, term: 'underreporting', zh: '漏报 / 统计低估', note: '警察记录往往低估非致命伤及骑行者单方事故，需结合医院数据校准' },
    { re: /\bmortality\s+rate\b|\bfatality\s+rate\b/i, term: 'mortality / fatality rate', zh: '死亡率（相对风险率）', note: '须看清紧跟其后的分母：人口、车辆还是行驶里程' },
    // French (ONISR)
    { re: /\btu[ée]s?\s*(?:[àa]\s*30\s*jours)?\b/i, term: 'tués (à 30 jours)', zh: '（事故后 30 日内）死亡人数', note: '法国 ONISR 官方核心死亡统计项' },
    { re: /\bmortalit[ée]\s+routi[èe]re\b/i, term: 'mortalité routière', zh: '道路交通死亡水平 / 死亡率', note: '法语年报标题及核心章节高频词' },
    { re: /\bFrance\s+m[ée]tropolitaine\b|\bm[ée]tropole\b/i, term: 'France métropolitaine', zh: '法国本土（不含海外省）', note: '须与 outre-mer（海外省）区分，避免口径混算' },
    { re: /\boutre[- ]mer\b|\bDOM\b|\bDROM\b/i, term: 'outre-mer (DROM)', zh: '法国海外省及属地', note: 'ONISR 报告常分列本土与含海外两组数字' },
    { re: /\bbless[ée]s\s+(?:graves|hospitalis[ée]s)\b/i, term: 'blessés graves / hospitalisés', zh: '重伤 / 住院伤者', note: '法国近年已采用估算校正后的重伤口径' },
    { re: /\busagers\s+vuln[ée]rables\b/i, term: 'usagers vulnérables', zh: '弱势道路使用者', note: '行人、骑行者、电动滑板车与两轮车群体' },
    { re: /\bpi[ée]tons?\b/i, term: 'piétons', zh: '行人', note: '法语道路使用者分类词' },
    { re: /\bdeux[- ]roues\s+motoris[ée]s\b|\b2RM\b/i, term: 'deux-roues motorisés (2RM)', zh: '机动两轮车（摩托车/轻摩）', note: '法国死亡占比显著高于出行占比的重点群体' },
    { re: /\bhors\s+agglom[ée]ration\b/i, term: 'hors agglomération', zh: '城外道路（非建成区）', note: '法国致死事故占比最高的道路环境' },
    { re: /\ben\s+agglom[ée]ration\b/i, term: 'en agglomération', zh: '城区道路（建成区）', note: '以行人、骑行者等低速冲突为主' },
    { re: /\baccidents?\s+corporels?\b/i, term: 'accidents corporels', zh: '人员伤亡事故（起数）', note: '指造成至少一人受伤或死亡的事故起数，非死亡人数' },
    { re: /\balcool\b|\bvitesse\b|\bstup[ée]fiants?\b/i, term: 'alcool / vitesse / stupéfiants', zh: '酒驾 / 超速 / 毒驾', note: '法国 ONISR 归因分析三大核心致死因素' },
    { re: /\bbilan\s+d[ée]finitif\b/i, term: 'bilan définitif', zh: '最终正式统计公报', note: '对应英文 final，与 provisoire（暂定）相对' },
    // German (BASt)
    { re: /\bGet[öo]tete\b|\bVerkehrstote\b/i, term: 'Getötete / Verkehrstote', zh: '交通事故死亡人数', note: '德国 BASt 统计表采用 30 日死亡口径' },
    { re: /\bVerungl[üu]ckte\b/i, term: 'Verunglückte', zh: '事故伤亡总人数（死亡+受伤）', note: '注意不要与 Getötete（仅死亡人数）混淆' },
    { re: /\bSchwerverletzte\b/i, term: 'Schwerverletzte', zh: '重伤人数（住院 ≥24 小时）', note: '德国警务统计重伤口径' },
    { re: /\bLeichtverletzte\b/i, term: 'Leichtverletzte', zh: '轻伤人数', note: '德国警务统计轻伤口径' },
    { re: /\bUnf[äa]lle\s+mit\s+Personenschaden\b/i, term: 'Unfälle mit Personenschaden', zh: '人员伤亡事故起数', note: '统计的是事故起数而非人数' },
    { re: /\bAu[ßs]erorts\b/i, term: 'Außerorts', zh: '城外普通公路（不含高速）', note: '德国致死人数占比最高的路网类型' },
    { re: /\bInnerorts\b/i, term: 'Innerorts', zh: '城区道路', note: '德国城镇建成区道路' },
    { re: /\bAutobahnen?\b/i, term: 'Autobahnen', zh: '高速公路', note: '德国高速里程占比高但死亡占比低于城外普通公路' },
    { re: /\bFu[ßs]g[äa]nger\b|\bRadfahrer\b|\bKraftr[äa]der\b|\bPkw\b/i, term: 'Fußgänger / Radfahrer / Krafträder / Pkw', zh: '行人 / 骑行者 / 摩托车 / 小客车', note: '德国 BASt 报告常见交通方式分列' },
    { re: /\bFahrleistung\b/i, term: 'Fahrleistung', zh: '机动车行驶总里程', note: '常以十亿车公里（Mrd. Fz-km）为单位' },
    // Danish
    { re: /\bdr[æa]bte\b/i, term: 'dræbte', zh: '死亡人数', note: '丹麦官方事故报告中的 30 日死亡人数' },
    { re: /\btilskadekomne\b/i, term: 'tilskadekomne', zh: '受伤人数 / 伤亡人数', note: '丹麦报告区分 alvorligt（重伤）与 lettere（轻伤）' },
    { re: /\bf[æa]rdselsuheld\b/i, term: 'færdselsuheld', zh: '道路交通事故', note: '丹麦道路局报告核心术语' }
  ];

  let listeners = [];
  let cachedMessages = null;
  let cachedStorageKey = '';
  let isPending = false;
  let sessionEpoch = 0;
  let serviceStatus = {
    checked: false,
    online: false,
    configured: false,
    provider: 'deepseek',
    model: 'deepseek-chat'
  };

  let activeContext = {
    chapterId: 1,
    chapterVol: '卷一',
    chapterTitle: '五洲观澜',
    countryId: '',
    countryName: '',
    countryEn: '',
    activeFile: '',
    sceneLabel: ''
  };

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function renderInlineMarkdown(escapedLine) {
    let out = escapedLine;
    // Inline code `...`
    out = out.replace(/`([^`\n]+)`/g, '<code class="mk-code">$1</code>');
    // Bold **...**
    out = out.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
    // Clean up any stray unmatched **
    out = out.replace(/\*\*/g, '');
    // Italic *...* (require non-whitespace inside bounds so math expressions like 3 * 4 stay untouched)
    out = out.replace(/\*([^\s*](?:[^*\n]*?[^\s*])?)\*/g, '<em>$1</em>');
    return out;
  }

  function renderMarkdown(rawText) {
    const text = String(rawText ?? '').replace(/\r\n?/g, '\n').trim();
    if (!text) return '';
    const lines = text.split('\n');
    const html = [];
    let listType = null; // 'ul' | 'ol'
    let paraBuf = [];

    function flushPara() {
      if (!paraBuf.length) return;
      html.push(`<p class="mk-p">${paraBuf.join('<br>')}</p>`);
      paraBuf = [];
    }
    function closeList() {
      if (!listType) return;
      html.push(listType === 'ol' ? '</ol>' : '</ul>');
      listType = null;
    }

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        flushPara();
        closeList();
        continue;
      }
      // Horizontal rule ---
      if (/^[-*_]{3,}$/.test(trimmed)) {
        flushPara();
        closeList();
        html.push('<hr class="mk-hr">');
        continue;
      }
      // Heading #, ##, ###
      const headMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
      if (headMatch) {
        flushPara();
        closeList();
        html.push(`<div class="mk-h">${renderInlineMarkdown(escapeHtml(headMatch[1].trim()))}</div>`);
        continue;
      }
      // Unordered list item (- / * / • / ·)
      const ulMatch = trimmed.match(/^(?:[-*•·])\s+(.+)$/);
      if (ulMatch) {
        flushPara();
        if (listType !== 'ul') {
          closeList();
          html.push('<ul class="mk-list">');
          listType = 'ul';
        }
        html.push(`<li>${renderInlineMarkdown(escapeHtml(ulMatch[1]))}</li>`);
        continue;
      }
      // Ordered list item (1. / 1、)
      const olMatch = trimmed.match(/^(\d+)[.、)]\s+(.+)$/);
      if (olMatch) {
        flushPara();
        if (listType !== 'ol') {
          closeList();
          html.push('<ol class="mk-olist">');
          listType = 'ol';
        }
        html.push(`<li>${renderInlineMarkdown(escapeHtml(olMatch[2]))}</li>`);
        continue;
      }
      // Plain text line
      closeList();
      paraBuf.push(renderInlineMarkdown(escapeHtml(trimmed)));
    }

    flushPara();
    closeList();
    return html.join('');
  }

  function getAccountKey() {
    const auth = global.__DAOAN_AUTH__;
    const identity = auth?.mode === 'teacher_preview'
      ? 'preview:' + (auth.teacherSession?.account || 'teacher')
      : (auth?.studentSession?.account || 'guest');
    return 'daoan.monkey.agent.v1:' + encodeURIComponent(identity);
  }

  function loadMessages() {
    const k = getAccountKey();
    if (cachedMessages && cachedStorageKey === k) return cachedMessages;
    cachedStorageKey = k;
    try {
      const raw = (global.DaoanReview?.active?global.DaoanReview.storage:localStorage).getItem(k);
      const parsed = raw ? JSON.parse(raw) : [];
      cachedMessages = Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      cachedMessages = [];
    }
    return cachedMessages;
  }

  function saveMessages(msgs) {
    cachedMessages = msgs;
    cachedStorageKey = getAccountKey();
    try {
      (global.DaoanReview?.active?global.DaoanReview.storage:localStorage).setItem(cachedStorageKey, JSON.stringify(msgs.slice(-60)));
    } catch (_) {}
  }

  function nowClock() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function isNoAiLocked() {
    return !!global.state?.noAiActive;
  }

  function getGateChapterId() {
    if (global.state?.view === 'project') return global.state?.activeChapterId || 1;
    const activeId = global.state?.activeChapterId;
    if ([1,2,3,4,5,6].includes(activeId)) return activeId;
    return 1;
  }

  function isGateLocked() {
    if (isNoAiLocked()) return false;
    const chId = getGateChapterId();
    if ([2,4,6].includes(chId) && !global.DaoanQualification?.passed(chId)) return true;
    if (chId === 1 && global.DaoanCh1?.isGateLocked?.()) return true;
    if (chId === 3 && global.DaoanCh3?.isGateLocked?.()) return true;
    if (chId === 5 && global.DaoanCh5?.isGateLocked?.()) return true;
    return false;
  }

  function isLocked() {
    return isNoAiLocked() || isGateLocked();
  }

  function getLockReason() {
    if (isNoAiLocked()) {
      if (global.state?.noAiMode === 'ch1_meditate') {
        return '卷一打坐（禁字诀）300 秒无 AI 静思进行中 · 老猴子法器已封缄，请先独立完成三问并火漆封签。';
      }
      if (global.state?.noAiMode === 'ch5_meditate') {
        return '卷五打坐（禁字诀）案前独立预判中 · 老猴子法器已封缄，请先独立完成初判并朱砂封存。';
      }
      return '打坐（禁字诀）无 AI 环节进行中 · 老猴子法器已由系统跨页封缄，切页不可解除。';
    }
    if (isGateLocked()) {
      const chId = getGateChapterId();
      if ([2,4,6].includes(chId)) return '本关门槛资质尚未解锁：完成 5 道单选题并答对 ≥ 3 题即启老猴子（每题 2 分，满分 10 分）；不靠 AI 亦可继续完成本关。';
      if (chId === 5) {
        return '资质未启 · 尚未通过卷五 5 题资质门槛，老猴子法器处于铜锁状态；不靠 AI 亦可继续探案，随时补考答对 ≥ 3 题即启老猴子（每题 2 分，满分 10 分）。';
      }
      if (chId === 3) {
        return '资质未启 · 尚未通过卷三 5 题 ADAS 资质门槛，老猴子法器（DeepSeek）处于铜锁状态；不靠 AI 亦可先上传思维导图与参考资料，随时补考答对 ≥ 3 题即启老猴子（每题 2 分，满分 10 分）。';
      }
      return '资质未启 · 尚未通过卷一 5 题资质门槛，老猴子法器（DeepSeek）处于铜锁状态；不靠 AI 亦可继续做题，随时补考答对 ≥ 3 题即启老猴子（每题 2 分，满分 10 分）。';
    }
    return '';
  }

  function getQuickPrompts(ctx = activeContext) {
    const chId = Number(ctx?.chapterId) || getGateChapterId();
    return (CHAPTER_QUICK_PROMPTS[chId] || QUICK_PROMPTS).slice();
  }

  function getToolMeta() {
    const t = global.D?.tools?.find(x => x.id === 'deepseek') || global.D?.tools?.[0];
    return t || { id: 'deepseek', name: '老猴子 · DeepSeek 思辨推演', quotaUsed: 0, quotaMax: 24, platformEnabled: true, restrictedInNoAi: true };
  }

  function getGatewayShortLabel() {
    if (serviceStatus.online && serviceStatus.configured) {
      return serviceStatus.verified ? 'DeepSeek 实时已连通' : 'DeepSeek 已配置 · 待首问验证';
    }
    if (!serviceStatus.checked) {
      return '检测连通中…';
    }
    return '离线规则引擎（未连通）';
  }

  function getGatewayNote() {
    if (serviceStatus.online && serviceStatus.configured) {
      return serviceStatus.verified ? 'DeepSeek 实时已连通 · 同源服务端代理 · 全程写入协同留痕' : 'DeepSeek 服务端已配置 · 首次发问后验证实际连通';
    }
    if (!serviceStatus.checked) {
      return '正在检测 DeepSeek 实时服务状态 · 全程写入协同留痕';
    }
    return serviceStatus.error || '当前为离线规则/术语翻译引擎（未检测到实时服务） · 全程写入协同留痕';
  }

  function detectForeign(text) {
    const latinWords = text.match(/[A-Za-zÀ-ÿßæøåÆØÅ]{3,}/g) || [];
    const zhChars = text.match(/[\u4e00-\u9fff]/g) || [];
    return latinWords.length >= 3 && (latinWords.length * 3 >= zhChars.length || /翻|译|translate|什么意思|怎么理解/i.test(text));
  }

  function detectLanguage(text) {
    if (/[àâçéèêëîïôûùüÿœ]|agglomération|mortalité|tués|blessés|routière|outre-mer/i.test(text)) return '法文';
    if (/[äöüß]|Getötete|Verunglückte|Unfälle|Außerorts|Innerorts|Fahrleistung|Verkehrstote/i.test(text)) return '德文';
    if (/[æøå]|dræbte|tilskadekomne|færdselsuheld/i.test(text)) return '丹麦文';
    return '英文';
  }

  function buildTranslationReply(text) {
    const lang = detectLanguage(text);
    const matched = [];
    for (const item of TERM_DICT) {
      if (item.re.test(text) && !matched.some(m => m.term === item.term)) {
        matched.push(item);
      }
    }
    const nums = text.match(/\b\d{1,3}(?:[.,\s]\d{3})+(?:[.,]\d+)?\b|\b\d+[.,]\d+\b|\b\d{4}\b/g) || [];
    const hasDeDot = /\b\d{1,3}\.\d{3}\b/.test(text);
    const hasCommaDec = /\b\d+,\d{1,2}\b/.test(text);
    const hasProvisional = /\bprovisional|preliminary|provisoire|first\s+half|H1\b/i.test(text);
    const hasPct = /[-+−]?\d+(?:[.,]\d+)?\s*%/.test(text);

    const lines = [];
    lines.push(`老朽已帮你细看这段${lang}原句，先替你拆解其中的交通专业术语与句意要点：`);

    if (matched.length) {
      lines.push('');
      lines.push('### 核心术语直译与口径提示');
      matched.slice(0, 6).forEach((m, i) => {
        lines.push(`${i + 1}. **${m.term}** →「${m.zh}」（${m.note}）`);
      });
    } else {
      lines.push('');
      lines.push('### 句意阅读抓手');
      lines.push('这段文字未出现高危缩写陷阱，建议按「主体对象（谁/哪类道路使用者）→ 统计口径（死亡/受伤/事故起数）→ 年份与变化幅度」三层切分来读。');
    }

    const alerts = [];
    if (hasDeDot || hasCommaDec) {
      alerts.push('留意欧洲/德法数字写法：小数点“.”在三位分段中常作千分位（如 2.788 = 2,788 人），逗号“,”作小数点（如 3,9 = 3.9）。');
    }
    if (hasProvisional) {
      alerts.push('句中出现暂定（provisional）或上半年（first half / H1）字样，切勿当作全年终值直接参与跨年连线！');
    }
    if (hasPct) {
      alerts.push('句中含百分比增减幅，请核对它的基准对比年份（同比上年 vs 十年累计降幅）。');
    }
    if (nums.length && alerts.length === 0) {
      alerts.push(`文中提及关键数值：${[...new Set(nums)].slice(0, 5).join('、')}，请对照表格表头确认其单位（人 / 起 / 每10万人 / 每万辆车）。`);
    }
    if (alerts.length) {
      lines.push('');
      lines.push('### 口径与数值避坑');
      alerts.forEach(a => lines.push('- ' + a));
    }

    lines.push('');
    lines.push('你可把译出的要点按自己的话整理到右侧「近十年译证归纳」三栏里；若还有整段难句，随时整段贴进来问我。');
    return lines.join('\n');
  }

  function generateOfflineReply(userText, ctx) {
    const raw = String(userText || '').trim();
    const chapterId=Number(ctx?.chapterId);
    if(chapterId===5)return '【离线方法提示】先核对原表的统计期、快报/全项、总量/子集和四项单位。Excel选区须避开合计与重复小计；构成比的小数需乘100。跨表只提出待验证关系，不能据边际汇总认定因果。实时服务暂不可用，请稍后重试。';
    if(chapterId===6)return '【离线方法提示】把已知事实、角色主张和待核资料分开记录，再核对规范版本及适用条件。裁决应对应风险、措施与复核指标；缺少设计说明或现场数据时明确待核，不能直接认定合规或安全。实时服务暂不可用，请稍后重试。';
    if([2,4].includes(chapterId)){
      if(/代写|直接给答案|做完|主责是谁|判定责任/.test(raw))return '道安天命人，老朽只助你梳理观察与核证步骤，不代写作业或判定事故责任。请先写下自己的判断，再指出支持它的资料和仍待核实之处。';
      if(chapterId===2)return '道安天命人，可按“来源—原话或观察—可支持的判断—待核问题”整理线索。比较五方叙述时，用可核事实交叉印证，不能把叙述直接当成责任结论。分析生理、心理与行为因素时，分别注明观察还是假设；对策再回指相应证据，并说明由谁实施、如何检验。';
      return '道安天命人，先核对交叉口位置与标准清单，再逐项分析综合安全隐患及事故诱发机理。静态图像只能支持可见观察；尺寸、时段流量和规范原文需要另行查证。整改处方写清对应隐患、实施主体和复核办法，缺项明确标待核。';
    }
    const isCh3 = Number(ctx?.chapterId) === 3 || ctx?.chapterVol === '卷三';
    if (isCh3) {
      if (/(直接帮我写|代写|帮我画好|帮我做完|直接给答案|告诉我答案)/i.test(raw)) {
        return [
          '慢着，道安天命人！老猴子守着「只指门道、不代作答」的铁契：',
          '- 我不能替你直接生成作业成品或泄露门槛题答案，但可以帮你拆解 ADAS 技术框架、理清车企对比维度与参考资料核验清单。',
          '- 把你正在整理的分支主题或文献观点贴给我，咱们一起把导图骨架搭得更扎实。'
        ].join('\n');
      }
      if (/感知|决策|执行|三层|组成|架构/.test(raw)) {
        return [
          '整理电动汽车 **ADAS 感知—决策—执行三层架构**，导图主干可按四支展开：',
          '',
          '1. **感知层**：前视/环视摄像头（视觉语义）、毫米波雷达（测距测速、抗雨雾）、激光雷达（三维点云）、超声波雷达（近距泊车）及 V2X / 惯导定位。',
          '2. **决策规划层**：由传统模块化（目标融合 → 预测 → 路径规划）向**一段式端到端、BEV+OCC 占用网络、VLA 与世界模型**演进。',
          '3. **执行控制层**：线控转向（SBW）、线控制动（EHB/EMB）与驱动扭矩协同控制，实现 AEB/ACC/LKA/NOA 等横纵向干预。',
          '4. **人机交互与安全冗余**：依据 **GB/T 40429—2021** 标明 L0–L2 辅助与 L3+ 自动驾驶责任边界及 DMS 监测。'
        ].join('\n');
      }
      if (/车企|对比|技术路线|华为|小鹏|理想|蔚来|比亚迪|小米/.test(raw)) {
        return [
          '对比国内主流车企 ADAS 智驾技术路线，建议在导图中嵌入一张**结构化对比表**，至少涵盖五个维度：',
          '',
          '- **传感器方案**：多传感器融合（激光雷达+视觉+毫米波） vs 纯视觉 / 去高精地图方案；',
          '- **算法架构**：两段式/一段式端到端、BEV+OCC、VLA（视觉-语言-动作）或世界模型；',
          '- **算力与芯片平台**：Orin-X / 征程 6 / 自研智驾芯片；',
          '- **量产落地进程**：高速 NOA、无图城市 NOA、车位到车位及 L3 试点进展；',
          '- **资料出处**：优先引用 2024–2026 年官方发布会技术白皮书、工信部试点公告、SAE/中汽研行业报告。'
        ].join('\n');
      }
      if (/参考|来源|文献|报告|网址/.test(raw)) {
        return [
          '项目 3 考核重点看**最新文献/报告提炼能力与课外深度调研**，建议参考资料按四类补齐：',
          '',
          '1. **国家与行业标准**：如 GB/T 40429—2021《汽车驾驶自动化分级》、GB/T 39901—2021《乘用车 AEBS》、ISO 26262 / ISO 21448（SOTIF）。',
          '2. **国内外权威行业报告**：中国电动汽车百人会、中汽研（CATARC）、SAE、Euro NCAP / C-NCAP 主动安全评测规程。',
          '3. **近三年学术文献**：IEEE T-ITS、CVPR / ECCV 端到端驾驶综述、《中国公路学报》《汽车工程》相关论文。',
          '4. **车企技术白皮书与官方网址**：注明机构/作者、标题、发布年份与可核验 URL。'
        ].join('\n');
      }
      return [
        `老朽已收到你在卷三的提问：「${raw.slice(0, 36)}${raw.length > 36 ? '…' : ''}」。`,
        '',
        '围绕「最新电动汽车 ADAS 智驾技术组成及原理」思维导图，建议先确定主干（整体组成 / 车企动态对比 / 单功能原理与算法拆解），在关键分支穿插架构图或对比表，并把每条核心观点的报告/文献/网址来源记入参考资料清单。'
      ].join('\n');
    }
    const countryHint = ctx?.countryName
      ? `「${ctx.countryName}（${ctx.countryEn || ctx.countryName}）」`
      : '你领到的目标国家';
    const searchName = ctx?.countryEn || 'Germany / Japan 等英文国名';

    if (/(直接帮我写|代写|帮我填好|帮我完成|直接给答案|告诉我答案|直接下结论|哪个国家最安全|哪个国家事故率最高|排名第一是谁|帮我算好直接填)/i.test(raw)) {
      return [
        '慢着，道安天命人！老猴子守着「只指门道、不代作结论」的铁契：',
        '- 我绝不能替你代写报告、填好译证归纳，或在呈卷前提前泄露 43 国排名与标准答案。',
        '- 但我可以立刻帮你：把 PDF 里看不懂的英文/法文/德文整段翻成中文并解释专业术语；拆解 30 天口径与每 10 万人死亡率公式；教你用 Ctrl/Cmd+F 快速在年报里定位表格。',
        '',
        '把你卡住的那段外文原句或统计概念发给我，咱们一步步理清楚。'
      ].join('\n');
    }

    if (raw === QUICK_PROMPTS[0] || (/^(帮我)?(把这段)?(英文|法文|德文|外文).*翻/.test(raw) && !detectForeign(raw))) {
      return [
        '没问题！请直接把左侧原版 PDF 里看不懂的英文、法文、德文或丹麦文句子复制粘贴发给我。',
        '',
        '- 原文示例："Road fatalities (killed within 30 days) per 100 000 inhabitants; 2023 H1 provisional."',
        '- 译义：每 10 万人口道路交通事故死亡率（事故后 30 日内死亡口径）；其中 2023 年上半年（H1）为暂定值，不可作全年终值。',
        '',
        '小提示：若是德国/法国原件，留意「2.788」其实是 2,788 人、「tués à 30 jours」指 30 日内死亡人数。把你需要译的段落贴进来吧！'
      ].join('\n');
    }

    if (detectForeign(raw)) {
      return buildTranslationReply(raw);
    }

    if (/30\s*天|30\s*日|死亡口径|每\s*10\s*万|每十万|口径.*理解|定义/.test(raw)) {
      return [
        '这两项正是跨国交通安全对比最核心的两把尺子，老朽给你拆明白：',
        '',
        '1. **30 天死亡口径（30-day definition）**：指道路交通事故发生后 30 日内因该事故受伤导致死亡的人员均计入死亡人数，这是国际交通论坛（ITF）与世卫组织（WHO）的统一协调标准。',
        '2. **每 10 万人口死亡率（Fatalities per 100,000 inhabitants）**：公式为 `全年死亡人数 ÷ 总人口数 × 100,000`，消除人口体量差异后方可公平比较各国居民人均道路致死风险。',
        '',
        '在右侧写「贰 · 统计口径与定义笔记」时，记得核查原件是否注明地域范围（如 GB vs UK、本土 vs 海外）或暂定值（provisional）。'
      ].join('\n');
    }

    if (/ITF|年报|怎么找|快速找到|定位|搜索|Ctrl|Cmd/i.test(raw)) {
      return [
        `想在百余页的 ITF 完整原版 PDF 里迅速找到${countryHint}，按这三步最省力：`,
        '',
        `1. 点一下左侧 PDF 阅读区，按 Ctrl+F（Mac 按 Cmd+F），直接输入本国英文名 **${searchName}** 回车检索。`,
        '2. 优先看**跨国汇总表**（如 Road fatalities / Mortality rates per 100 000 inhabitants）与 **ITF 2013–2017 国别专章**。',
        '3. 翻看 ITF 2023 时，若看到 `First half of 2023 / provisional`，那是上半年暂定数，切勿与前面各年的全年终值混着连线。'
      ].join('\n');
    }

    if (/绝对|相对|区别|死亡数.*死亡率|四大指标|分母|车公里|万辆/.test(raw)) {
      return [
        '绝对数看「规模总量」，相对率看「风险密度」，两者缺一不可但用途截然不同：',
        '',
        '- **绝对指标（年度死亡总数，单位：人）**：反映事故总体损失规模，受人口与车队体量左右，不能单凭它判别哪国更安全。',
        '- **每 10 万人口死亡率（分母：总人口）**：衡量全民人均出行风险，跨国横向对比最通用。',
        '- **每万辆注册机动车死亡率（分母：注册车数）**：衡量车均运行安全（留意美国常用“每十万辆”，差 10 倍）。',
        '- **每亿车公里死亡率（分母：行驶总里程 VKT/VMT）**：最贴近真实行驶暴露风险，但部分国家缺少全国里程调查。'
      ].join('\n');
    }

    return [
      `老朽听明白了你在问「${raw.slice(0, 36)}${raw.length > 36 ? '…' : ''}」。`,
      '',
      `结合当前${ctx?.chapterVol || '卷一'}${ctx?.countryName ? ` · ${ctx.countryName}` : ''}的探究任务，你可以直接把左侧 PDF 里的外文原句贴给我翻译，或提问统计口径、换算公式与检索方法（如用 Ctrl/Cmd+F 搜索 **${searchName}**）。`
    ].join('\n');
  }

  function recordPlatformLog(question, sourceLabel, provider) {
    const t = getToolMeta();
    if (typeof t.quotaUsed === 'number') {
      t.quotaUsed = Math.min(t.quotaMax || 30, t.quotaUsed + 1);
    }
    if (global.state && Array.isArray(global.state.aiLogs)) {
      const ch = global.getChapter ? global.getChapter(global.state.activeChapterId || 1) : { vol: '卷一' };
      const cleanQ = String(question || '').replace(/\s+/g, ' ').trim();
      const summary = cleanQ.length > 26 ? cleanQ.slice(0, 26) + '…' : cleanQ;
      global.state.aiLogs.unshift({
        time: nowClock(),
        tool: provider === 'deepseek' ? '老猴子 · DeepSeek' : '老猴子 · 离线引擎',
        chapter: activeContext.chapterVol || ch.vol || '卷一',
        status: '成功',
        note: `[${sourceLabel}] ${summary}`
      });
      if (global.state.aiLogs.length > 30) global.state.aiLogs.length = 30;
    }
  }

  function emit(eventType) {
    const snapshot = getState();
    for (const fn of listeners) {
      try { fn(snapshot, eventType); } catch (_) {}
    }
  }

  async function refreshStatus() {
    if (typeof global.fetch !== 'function') {
      serviceStatus = { checked: true, online: false, configured: false, provider: 'deepseek', model: 'deepseek-chat' };
      emit('status');
      return { ...serviceStatus };
    }
    try {
      const resp = await global.fetch(API_STATUS_URL(), { method: 'GET', cache: 'no-store', credentials: 'include', headers: global.DaoanApi ? global.DaoanApi.getAuthHeaders('student') : {} });
      if (resp.ok) {
        const data = await resp.json();
        serviceStatus = {
          checked: true,
          online: !!data.configured,
          configured: !!data.configured,
          provider: data.provider || 'deepseek',
          model: data.model || 'deepseek-chat',
          verified: false
        };
      } else {
        serviceStatus = { checked: true, online: false, configured: false, provider: 'deepseek', model: 'deepseek-chat' };
      }
    } catch (_) {
      serviceStatus = { checked: true, online: false, configured: false, provider: 'deepseek', model: 'deepseek-chat' };
    }
    emit('status');
    return { ...serviceStatus };
  }

  function getState() {
    const t = getToolMeta();
    const noAiLocked = isNoAiLocked();
    const gateLocked = isGateLocked();
    return {
      messages: loadMessages().slice(),
      isPending,
      locked: noAiLocked || gateLocked,
      noAiLocked,
      gateLocked,
      lockReason: getLockReason(),
      isCh1MedLock: !!(noAiLocked && global.state?.noAiMode === 'ch1_meditate'),
      quotaUsed: t.quotaUsed || 0,
      quotaMax: t.quotaMax || 24,
      context: { ...activeContext },
      quickPrompts: getQuickPrompts(activeContext),
      serviceStatus: { ...serviceStatus },
      gatewayShortLabel: getGatewayShortLabel(),
      gatewayNote: getGatewayNote()
    };
  }

  function attachSyncProps(promise, props) {
    return Object.assign(promise, props);
  }

  function send(text, opts = {}) {
    const cleanText = String(text || '').trim();
    if (!cleanText) {
      const res = { ok: false, blocked: false, reason: '请输入你要请教老猴子的问题或外文原句。' };
      return attachSyncProps(Promise.resolve(res), res);
    }
    if (isLocked()) {
      global.DaoanSFX?.playSeal?.();
      const gateOnly = isGateLocked();
      const reason = getLockReason();
      if (global.toast) {
        global.toast(
          gateOnly ? '资质未启 · 需先过本关 5 题门槛' : '打坐（禁字诀）无 AI 环节 · 封禁中',
          reason
        );
      }
      emit('blocked');
      const res = { ok: false, blocked: true, httpStatus: 403, error: gateOnly ? 'GATE_LOCKED' : 'NO_AI_LOCKED', reason };
      return attachSyncProps(Promise.resolve(res), res);
    }
    if (isPending) {
      const res = { ok: false, blocked: false, busy: true, reason: '老猴子正在推演上一问，请稍候片刻…' };
      return attachSyncProps(Promise.resolve(res), res);
    }

    const sourceLabel = opts.source || '法器工作台';
    const ctx = { ...activeContext, ...(opts.context || {}) };
    activeContext = ctx;
    const priorHistory = (Array.isArray(opts.history) ? opts.history : loadMessages()).slice(-10).map(m => ({ role: m.role === 'monkey' ? 'assistant' : m.role, content: m.text || m.content }));
    const msgs = loadMessages().slice();
    const tm = nowClock();
    const userMsg = {
      id: 'u-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      role: 'user',
      text: cleanText,
      time: tm,
      source: sourceLabel
    };
    const epoch = ++sessionEpoch;
    msgs.push(userMsg);
    saveMessages(msgs);
    isPending = true;
    emit('message');

    const t0 = Date.now();
    const promise = (async () => {
      let replyText = '';
      let provider = 'offline-fallback';
      let model = 'offline-rules';
      let httpStatus = 0;
      let fallback = false;

      try {
        const resp = await global.fetch(API_INVOKE_URL(), {
          method: 'POST',
          credentials: 'include',
          headers: Object.assign({ 'Content-Type': 'application/json' }, global.DaoanApi ? global.DaoanApi.getAuthHeaders('student') : {}),
          signal: AbortSignal.timeout(55000),
          body: JSON.stringify({
            message: cleanText,
            history: priorHistory,
            context: ctx,
            noAiActive: isNoAiLocked(),
            gateLocked: isGateLocked(),
            source: sourceLabel
          })
        });
        httpStatus = resp.status;
        const data = await resp.json().catch(() => ({}));

        if (resp.status === 403) {
          isPending = false;
          if (epoch === sessionEpoch) {
            const cur = loadMessages().filter(m => m.id !== userMsg.id);
            saveMessages(cur);
          }
          global.DaoanSFX?.playSeal?.();
          const isGateErr = data.error === 'GATE_LOCKED';
          const reason = data.message || (isGateErr ? '资质门槛未通过，老猴子法器尚未启封。' : '打坐禁字诀生效中，法器暂封。');
          if (global.toast) {
            global.toast(
              isGateErr ? '资质未启 · 需先过本关 5 题门槛' : '打坐（禁字诀）无 AI 环节 · 封禁中',
              reason
            );
          }
          emit('blocked');
          return { ok: false, blocked: true, httpStatus: 403, error: data.error || 'NO_AI_LOCKED', reason };
        }

        if (resp.ok && data && data.ok && data.reply) {
          replyText = String(data.reply).trim();
          provider = data.provider || 'deepseek';
          model = data.model || 'deepseek-chat';
          serviceStatus = {
            checked: true,
            online: true,
            configured: true,
            provider,
            model,
            verified: true
          };
        } else {
          if (!resp.ok || !data.ok) {
            serviceStatus = { checked: true, online: false, configured: false, provider: 'deepseek', model: 'deepseek-chat', error: data.message || 'DeepSeek 暂未连通，当前回复为离线方法提示。' };
          }
          fallback = true;
          replyText = generateOfflineReply(cleanText, ctx);
        }
      } catch (_) {
        serviceStatus = { checked: true, online: false, configured: false, provider: 'deepseek', model: 'deepseek-chat' };
        fallback = true;
        replyText = generateOfflineReply(cleanText, ctx);
      }

      const latencyMs = Date.now() - t0;
      isPending = false;

      // Discard cleanly if user cleared conversation or entered meditation mid-flight.
      if (epoch !== sessionEpoch || isLocked()) {
        emit(isLocked() ? 'blocked' : 'clear');
        return { ok: false, blocked: isLocked(), cancelled: !isLocked(), httpStatus, latencyMs };
      }

      const replyMsg = {
        id: 'a-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        role: 'assistant',
        text: replyText,
        time: nowClock(),
        source: provider === 'deepseek' ? '老猴子 · DeepSeek' : '老猴子 · 离线引擎',
        provider,
        model,
        latencyMs
      };
      const latestMsgs = loadMessages().slice();
      latestMsgs.push(replyMsg);
      saveMessages(latestMsgs);
      recordPlatformLog(cleanText, sourceLabel, provider);
      global.DaoanSFX?.playConfirm?.();
      emit('message');

      return {
        ok: true,
        blocked: false,
        provider,
        model,
        fallback,
        httpStatus,
        latencyMs,
        userMsg,
        replyMsg
      };
    })();

    return attachSyncProps(promise, {
      ok: true,
      blocked: false,
      pending: true,
      userMsg
    });
  }

  function chatStatus(service) {
    if (service?.online && service.configured) return service.verified ? 'DeepSeek 已连通' : 'DeepSeek 待验证';
    return service?.checked ? '离线规则引擎' : '正在检测连通';
  }

  function renderChat({ key, chapterId, messages = [], pending = false, draft = '', intro, avatar, status, close = false, notice, readOnly = false, maxLength }) {
    const text = intro ?? profile(chapterId).welcome;
    const welcome = `<div class="monkey-chat-welcome">
      <p>${escapeHtml(text)}</p>
      <div class="monkey-chat-prompts" role="group" aria-label="常用提问">
        ${getQuickPrompts({ chapterId }).map((q, i) => `<button type="button" data-monkey-prompt="${i}">${escapeHtml(q)}</button>`).join('')}
      </div>
    </div>`;
    const history = messages.map(message => {
      const user = message.role === 'user';
      const speaker = user ? '天命人' : message.provider === 'offline-fallback' || message.gateway === 'local-preset-question' ? '老猴子 · 离线引擎' : '老猴子';
      return `<div class="monkey-chat-message ${user ? 'is-user' : 'is-assistant'}">
        <div class="monkey-chat-byline"><span>${speaker}</span><span>${escapeHtml(message.time)}</span></div>
        <div class="${user ? 'is-plain' : 'mk-md'}">${user ? escapeHtml(message.text) : renderMarkdown(message.text)}</div>
      </div>`;
    }).join('');
    return `<header class="monkey-chat-bar">
      ${avatar ? `<img class="monkey-chat-avatar" src="${escapeHtml(avatar)}" alt="">` : ''}
      <h2 id="${key}Title">${avatar ? '老猴子' : '与老猴子对话'}</h2>
      ${status ? `<span class="monkey-chat-status">${escapeHtml(status)}</span>` : ''}
      <div class="monkey-chat-actions">
        ${notice ? '' : `<button type="button" class="monkey-chat-clear" data-monkey="clear" ${messages.length && !readOnly ? '' : 'disabled'}>清空${avatar ? '' : '会话'}</button>`}
        ${close ? '<button type="button" class="monkey-chat-close" data-monkey="close" aria-label="关闭老猴子对话">×</button>' : ''}
      </div>
    </header>
    ${notice ? `<div class="monkey-chat-notice">
      <strong>${escapeHtml(notice.title)}</strong><p>${escapeHtml(notice.text)}</p>
      ${notice.action ? `<button type="button" class="monkey-chat-action" data-monkey="unlock">${escapeHtml(notice.action)}</button>` : ''}
    </div>` : `
      <div class="monkey-chat-log" id="${key}Log" role="log" aria-live="polite">
        ${messages.length ? history : pending ? '' : welcome}
        ${pending ? '<p class="monkey-chat-thinking">老猴子正在推演，请稍候…</p>' : ''}
      </div>
      ${renderComposer({ id: key + 'Form', inputId: key + 'Input', draft, pending, maxLength })}
    `}`;
  }

  function bindChat(root, { key, chapterId, send, clear, close, unlock }) {
    const log = root.querySelector('#' + key + 'Log');
    if (log) log.scrollTop = log.scrollHeight;
    bindComposer(root.querySelector('#' + key + 'Form'), send);
    const prompts = getQuickPrompts({ chapterId });
    root.querySelectorAll('[data-monkey-prompt]').forEach(button => {
      button.addEventListener('click', () => send(prompts[Number(button.dataset.monkeyPrompt)]));
    });
    for (const [action, callback] of Object.entries({ clear, close, unlock })) {
      if (callback) root.querySelector('[data-monkey="' + action + '"]')?.addEventListener('click', callback);
    }
  }

  function renderComposer({ id, inputId, draft = '', pending = false, maxLength }) {
    return `<form class="monkey-composer" id="${escapeHtml(id)}">
      <textarea class="monkey-composer-input" id="${escapeHtml(inputId)}" rows="1" aria-label="向老猴子提问"
        placeholder="输入问题或粘贴原件片段…"${maxLength ? ` maxlength="${Number(maxLength)}"` : ''}>${escapeHtml(draft)}</textarea>
      <button class="monkey-composer-send" type="submit"${pending ? ' disabled' : ''}>${pending ? '推演中…' : '发问'}</button>
    </form>`;
  }

  function bindComposer(form, onSend) {
    if (!form) return;
    const input = form.querySelector('textarea');
    const submit = form.querySelector('[type="submit"]');
    const resize = () => {
      input.style.removeProperty('height');
      if (input.clientHeight && input.scrollHeight > input.clientHeight) {
        input.style.height = `${Math.min(120, input.scrollHeight + 2)}px`;
      }
    };
    resize();
    input.addEventListener('input', resize);
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
        event.preventDefault();
        form.requestSubmit();
      }
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const question = input.value.trim();
      if (!question || submit.disabled) return;
      input.value = '';
      resize();
      onSend(question);
    });
  }

  function clear() {
    sessionEpoch += 1;
    isPending = false;
    saveMessages([]);
    emit('clear');
  }

  function setContext(next = {}) {
    activeContext = { ...activeContext, ...next };
    emit('context');
  }

  function notifyLockChange() {
    if (isLocked()) {
      sessionEpoch += 1;
      isPending = false;
    }
    emit('lock');
  }

  function subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    listeners.push(fn);
    return () => { listeners = listeners.filter(x => x !== fn); };
  }

  global.DaoanMonkeyAgent = {
    profile,
    version: '2.2.0',
    QUICK_PROMPTS,
    CHAPTER_QUICK_PROMPTS,
    getQuickPrompts,
    getState,
    send,
    chatStatus,
    renderChat,
    bindChat,
    clear,
    setContext,
    isLocked,
    isNoAiLocked,
    isGateLocked,
    getGateChapterId,
    getLockReason,
    notifyLockChange,
    refreshStatus,
    renderMarkdown,
    subscribe
  };

  // Probe local DeepSeek proxy status on load.
  refreshStatus();
})(window);
