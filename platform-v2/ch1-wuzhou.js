/**
 * 道安天命人 · 卷一「五洲观澜 · 散云图鉴」全可视化器物交互游戏模块（V2.1 个人独立项目版）
 *
 * 七幕全可视化器物游戏舞台（告别表单堆砌，每幕均为可把玩的东方暗漆金墨器物）：
 * 1. 入章 · 任务书（brief）：摊开在暗漆案几上的真实古籍线装书（四针金线装订、翻页折角与动效、
 *    第1摊卷首序言+可视化四境只读预览图解、第2摊古铜竹节抽签筒+6枚国邦木牌+折纸报告封笺）
 * 2. 一 · 译云（translate）：松烟云雾覆盖的泛黄古报告残卷（唤老猴子拨云散雾露出译文与鎏金关键数）
 *    + 右案 4 枚可视化「验核符片」朱砂落印台（「已核」盖印微震动效）
 * 3. 二 · 归一（normalize）：精雕暗漆鎏金可交互 SVG「青铜双盘古天平」（绝对人数失衡倾斜 →
 *    放置玉砝/分母落砝校准 → 天平横梁动态摆动归零；原单位与每10万人参考口径双列防误导；严守不卡关红线）
 * 4. 三 · 打坐 5 分钟（meditate）：浮屠暗雪飘雪舞台 +「三花聚顶 · 燃香圆环」+ 实时燃灰飘烟长香
 *    + 6 枚可视化国邦预判木牌 + 300 秒打坐（禁字诀）无 AI 跨页封禁（切去法器页不解除）
 * 5. 四 · 个人拼图（puzzle）：高精度水墨古海图五洲世界地图 + 教学包国别资料逐一核验散云动画
 *    + 神州中国朱金点亮连线弧脉 + 暗漆鎏金水平对比碑图与打坐预判朱砂对照印
 * 6. 五 · 个人提交（submit）：雕花暗漆「五符验匣」（领国符/译云印/归一尺/静思香/散云图入槽发亮）
 *    + 宣纸暗墨呈卷书匣 +「系附报告卷轴」金绳卷轴槽 + 自评 20% 交卷即锁定 +「钤印呈卷」朱砂大印
 * 7. 终幕 · 回顾画卷（scroll）：正式钤印呈卷后方可启封的实体深木雕花双卷轴柄横向展开长卷
 *    + 朱砂圆印「五洲散云」+ 可点击五境回溯印记轴（双口径准确回显）+ 直通卷二
 *
 * 严格遵循 V2.1 权威定案与数据诚实红线：
 * - 全程个人独立项目（独立领题、个人核验教学包各国资料、独立提交）
 * - 自评 20%（交卷锁定）+ 双师 60%（双席取均值）+ AI 20%（自动计入不可手改），无互评、无退回锁关
 * - 打坐即禁字诀，只要涉及打坐环节均属无 AI 环节；未配量表试跑班不补算正式总分
 * - 所有演示数据显式标注「演示数据 · 非真实官方统计（待配置真实教学报告）」
 */
(function (global) {
  'use strict';

  const STEPS = [
    { id: 'brief',     label: '入章 · 任务书' },
    { id: 'translate', label: '一 · 译云' },
    { id: 'normalize', label: '二 · 归一' },
    { id: 'meditate',  label: '三 · 打坐 5 分钟' },
    { id: 'puzzle',    label: '四 · 个人拼图' },
    { id: 'submit',    label: '五 · 个人提交' },
    { id: 'scroll',    label: '终幕 · 回顾画卷' }
  ];

  // 内置六国演示数据包（精确锚定高精度古海图 1120x480 坐标，严守演示标注红线）
  const DEMO_COUNTRIES = [
    {
      id: 'se',
      name: '瑞典',
      enName: 'Sweden',
      continent: '欧洲 · 北欧',
      seal: '北欧',
      mapX: 590,
      mapY: 94,
      labelPos: 'top-right',
      reportTitle: 'Swedish Transport Administration — Annual Road Traffic Safety Digest（演示摘录）',
      agency: '瑞典交通管理局（演示示例机构）',
      year: 2023,
      rawDeaths: 229,
      rawPeriod: '30 日内死亡',
      populationWan: 1054,
      vehiclesWan: 582,
      demoRatePer100k: 2.17,
      demoRatePer10kVeh: 0.39,
      defSummary: '30 日内道路交通事故死亡人数（30-day fatality definition）；暴露分母取全国常住人口 1,054 万人。',
      highlights: ['229', '10.54 million', '1,054 万', '30 days', '30 日', '2023', '5.82 million', '582 万'],
      excerpts: [
        {
          id: 'P1',
          tag: '统计口径',
          en: 'Scope & Definition (Demo Excerpt): Road traffic fatalities include any road user dying within 30 days as a direct consequence of a road crash (30-day fatality definition), excluding suicides and acute medical events.',
          zh: '统计范围与定义（演示摘录）：道路交通死亡人数指因道路交通事故直接导致、在事故发生后 30 日内死亡的所有道路使用者（30 日死亡口径），不含自杀及突发疾病致死。'
        },
        {
          id: 'P2',
          tag: '原始伤亡',
          en: '2023 Headline Figures (Demo Excerpt): A total of 229 fatalities were recorded across an exposure denominator of 10.54 million resident inhabitants. National vehicle fleet reached 5.82 million (motorization rate: 552 vehicles per 1,000 residents).',
          zh: '2023 年核心数据（演示摘录）：全年共记录道路交通死亡 229 人，对应的暴露分母为 1,054 万常住人口；全国机动车保有量 582 万辆（机动化率：每千人 552 辆）。'
        },
        {
          id: 'P3',
          tag: '事故特征',
          en: 'Crash Characteristics (Demo Excerpt): Despite widespread median cable barriers under Vision Zero, run-off-road crashes on undivided rural highways and vulnerable road users (cyclists and e-scooters) remain key risk clusters.',
          zh: '事故特征（演示摘录）：尽管「零死亡愿景」推动中央缆索护栏普及，未设隔离设施的郊区公路冲出路外事故，以及骑行者与电动滑板车等弱势交通参与者仍是主要风险聚点。'
        }
      ],
      terms: [
        { term: '30-day fatality definition', explain: '国际通用「30 日死亡口径」：伤者在事故后 30 天内因伤死亡均计入统计，便于跨国横向可比。' },
        { term: 'Exposure denominator', explain: '暴露分母：用于消除人口或车流规模差异的基准量（如每 10 万人口、每万辆车或每亿车公里）。' },
        { term: 'Motorization rate', explain: '机动化率：通常以每千人拥有的机动车数量表示，用于衡量道路机动交通承载强度。' }
      ],
      shortFeature: '零死亡愿景长期控降，死亡绝对数与每 10 万人死亡率均处演示池低位，但郊区无隔离路段与骑行弱势群体仍需关注。'
    },
    {
      id: 'jp',
      name: '日本',
      enName: 'Japan',
      continent: '亚洲 · 东亚',
      seal: '东亚',
      mapX: 948,
      mapY: 168,
      labelPos: 'bottom-right',
      reportTitle: 'National Police Agency — Road Traffic Accident Statistics Brief（演示摘录）',
      agency: '日本警察厅交通局（演示示例机构）',
      year: 2023,
      rawDeaths: 3160,
      rawDeaths24h: 2678,
      rawPeriod: '30 日内死亡（由 24 小时口径折算）',
      populationWan: 12450,
      vehiclesWan: 8240,
      demoRatePer100k: 2.54,
      demoRatePer10kVeh: 0.38,
      defSummary: '原表主列 24 小时内死亡 2,678 人，附注 30 日口径约 3,160 人；常住人口分母 12,450 万人。',
      highlights: ['3,160', '2,678', '124.50 million', '1.245 亿', '30-day', '30 日', '24-hour', '24 小时', '2023'],
      excerpts: [
        {
          id: 'P1',
          tag: '统计口径',
          en: 'Scope & Definition (Demo Excerpt): Headline police bulletins report 24-hour fatalities (2,678), while international reporting applies the 30-day fatality definition (3,160 deaths in demo calibration).',
          zh: '统计口径说明（演示摘录）：警方日常快报采用 24 小时内死亡口径（2,678 人），参与国际横向对比时须统一采用 30 日死亡口径（演示折算为 3,160 人）。'
        },
        {
          id: 'P2',
          tag: '原始伤亡',
          en: '2023 Headline Figures (Demo Excerpt): Against an exposure denominator of 124.50 million residents and 82.40 million registered motor vehicles (motorization rate: 662 per 1,000 residents), the 30-day fatality figure stands at 3,160.',
          zh: '2023 年核心数据（演示摘录）：在 1.245 亿常住人口与 8,240 万辆注册机动车（机动化率每千人 662 辆）的暴露分母下，30 日口径死亡人数为 3,160 人。'
        },
        {
          id: 'P3',
          tag: '事故特征',
          en: 'Crash Characteristics (Demo Excerpt): Elderly pedestrians aged 65+ account for over half of pedestrian fatalities, concentrated during twilight crossings on urban neighborhood streets.',
          zh: '事故特征（演示摘录）：65 岁及以上高龄行人占行人死亡半数以上，高发于黄昏时段城市社区支路过街场景。'
        }
      ],
      terms: [
        { term: '24-hour vs 30-day definition', explain: '日本警方快报常用 24 小时口径，直接拿来与 30 日口径国家比较会系统性低估约 15%–20%，必须先统一口径。' },
        { term: 'Exposure denominator', explain: '暴露分母：人口规模达 1.245 亿，因而三千余人绝对值折算到每 10 万人后反而处于低位。' },
        { term: 'Vulnerable elderly users', explain: '老龄化社会特有的高龄行人风险集群，凸显人因与慢行设施宽容设计的重要性。' }
      ],
      shortFeature: '24 小时与 30 日统计口径差异典型；高龄行人黄昏过街事故占比突出。'
    },
    {
      id: 'de',
      name: '德国',
      enName: 'Germany',
      continent: '欧洲 · 中欧',
      seal: '中欧',
      mapX: 572,
      mapY: 132,
      labelPos: 'left',
      reportTitle: 'Destatis — Road Traffic Accidents Annual Summary（演示摘录）',
      agency: '德国联邦统计局（演示示例机构）',
      year: 2023,
      rawDeaths: 2839,
      rawPeriod: '30 日内死亡',
      populationWan: 8440,
      vehiclesWan: 6080,
      demoRatePer100k: 3.36,
      demoRatePer10kVeh: 0.47,
      defSummary: '30 日内死亡 2,839 人；常住人口分母 8,440 万人，机动车 6,080 万辆。',
      highlights: ['2,839', '84.40 million', '8,440 万', '30-day', '30 日', '2023', '55%'],
      excerpts: [
        {
          id: 'P1',
          tag: '统计口径',
          en: 'Scope & Definition (Demo Excerpt): Fatalities follow the standard 30-day fatality definition across federal motorways (Autobahn), rural roads (Landstraßen), and urban streets.',
          zh: '统计口径（演示摘录）：统一遵循国际 30 日死亡定义，覆盖联邦高速公路、乡村公路与城市道路三类路网。'
        },
        {
          id: 'P2',
          tag: '原始伤亡',
          en: '2023 Headline Figures (Demo Excerpt): 2,839 road deaths were logged in 2023 for an exposure denominator of 84.40 million inhabitants and 60.80 million vehicles (motorization rate: 720 per 1,000 residents).',
          zh: '2023 年核心数据（演示摘录）：2023 年记录道路死亡 2,839 人，暴露分母为 8,440 万常住人口与 6,080 万辆机动车（机动化率每千人 720 辆）。'
        },
        {
          id: 'P3',
          tag: '事故特征',
          en: 'Crash Characteristics (Demo Excerpt): Over 55% of fatal crashes occur on undivided rural roads rather than high-speed motorways; pedelec (e-bike) rider fatalities show an upward trend.',
          zh: '事故特征（演示摘录）：超过 55% 的致死事故发生在无中央隔离的乡村公路而非不限速高速；电助力自行车（Pedelec）骑行者伤亡呈上升趋势。'
        }
      ],
      terms: [
        { term: '30-day fatality definition', explain: '德国官方统计与欧盟标准一致，采用 30 日内死亡定义。' },
        { term: 'Rural undivided roads', explain: '双向无中央隔离乡村公路，因对向碰撞与路侧树木碰撞致死率极高，是欧洲公路审计重点。' },
        { term: 'Motorization rate', explain: '每千人 720 辆的高机动化水平，凸显高车流密度下分母归一的必要性。' }
      ],
      shortFeature: '致死事故主要集中在无隔离乡村公路，而非公众直觉中的高速公路；电助力骑行风险上升。'
    },
    {
      id: 'us',
      name: '美国',
      enName: 'United States',
      continent: '北美洲',
      seal: '北美',
      mapX: 254,
      mapY: 164,
      labelPos: 'top',
      reportTitle: 'NHTSA FARS — Traffic Safety Facts Overview（演示摘录）',
      agency: '美国国家公路交通安全管理局（演示示例机构）',
      year: 2023,
      rawDeaths: 40990,
      rawPeriod: '30 日内死亡',
      populationWan: 33490,
      vehiclesWan: 28600,
      demoRatePer100k: 12.24,
      demoRatePer10kVeh: 1.43,
      defSummary: '30 日内死亡 40,990 人；常住人口分母 33,490 万人，机动车 28,600 万辆。',
      highlights: ['40,990', '334.90 million', '3.349 亿', '30-day', '30 日', '2023', '286.00 million'],
      excerpts: [
        {
          id: 'P1',
          tag: '统计口径',
          en: 'Scope & Definition (Demo Excerpt): The Fatality Analysis Reporting System (FARS) records all fatal motor vehicle crashes on public roadways under the 30-day fatality definition.',
          zh: '统计口径（演示摘录）：致死事故报告系统（FARS）按 30 日死亡定义记录公共道路上全部涉及机动车的致死事故。'
        },
        {
          id: 'P2',
          tag: '原始伤亡',
          en: '2023 Headline Figures (Demo Excerpt): Preliminary demo tally reports 40,990 fatalities across an exposure denominator of 334.90 million population and 286.00 million registered vehicles (motorization rate: 854 per 1,000 residents).',
          zh: '2023 年核心数据（演示摘录）：演示摘录统计死亡 40,990 人，暴露分母为 3.349 亿人口与 2.86 亿辆机动车（机动化率每千人 854 辆）。'
        },
        {
          id: 'P3',
          tag: '事故特征',
          en: 'Crash Characteristics (Demo Excerpt): Large SUV/pickup front-end geometry increases nighttime pedestrian lethality; speeding and alcohol impairment remain persistent contributing factors.',
          zh: '事故特征（演示摘录）：大型 SUV 与皮卡车头高度加剧夜间行人致死率，超速与酒驾仍是持续性致因。'
        }
      ],
      terms: [
        { term: '30-day fatality definition', explain: 'FARS 采用公共道路 30 日内死亡口径。' },
        { term: 'Exposure denominator', explain: '美国高里程、高车重与宽车道设计，使其在每 10 万人死亡率上显著高于欧洲和东亚高收入国家。' },
        { term: 'Motorization rate', explain: '每千人 854 辆机动车，汽车依赖度极高。' }
      ],
      shortFeature: '高机动化叠加大型车趋势与超速/夜间行人风险，每 10 万人死亡率在高收入经济体中偏高。'
    },
    {
      id: 'br',
      name: '巴西',
      enName: 'Brazil',
      continent: '南美洲',
      seal: '南美',
      mapX: 392,
      mapY: 312,
      labelPos: 'bottom',
      reportTitle: 'SENATRAN / DATASUS — Road Traffic Mortality Review（演示摘录）',
      agency: '巴西国家交通秘书处（演示示例机构）',
      year: 2023,
      rawDeaths: 33890,
      rawPeriod: '30 日内死亡',
      populationWan: 21640,
      vehiclesWan: 11900,
      demoRatePer100k: 15.66,
      demoRatePer10kVeh: 2.85,
      defSummary: '30 日内死亡 33,890 人；常住人口分母 21,640 万人，机动车 11,900 万辆。',
      highlights: ['33,890', '216.40 million', '2.164 亿', '30-day', '30 日', '2023', '36%'],
      excerpts: [
        {
          id: 'P1',
          tag: '统计口径',
          en: 'Scope & Definition (Demo Excerpt): Health-registry linked mortality estimates align with the 30-day fatality definition to capture post-crash hospital fatalities across federal and municipal corridors.',
          zh: '统计口径（演示摘录）：结合卫生死亡登记的校准数据采用 30 日死亡口径，以覆盖联邦与城市廊道的院后死亡案例。'
        },
        {
          id: 'P2',
          tag: '原始伤亡',
          en: '2023 Headline Figures (Demo Excerpt): Demo registry records 33,890 traffic fatalities with an exposure denominator of 216.40 million inhabitants and 119.00 million motor vehicles (motorization rate: 550 per 1,000 residents).',
          zh: '2023 年核心数据（演示摘录）：演示登记记录死亡 33,890 人，暴露分母为 2.164 亿人口与 1.19 亿辆机动车（机动化率每千人 550 辆）。'
        },
        {
          id: 'P3',
          tag: '事故特征',
          en: 'Crash Characteristics (Demo Excerpt): Motorcycles account for over 36% of all traffic deaths, especially among young riders on high-speed mixed urban arterials lacking physical lane separation.',
          zh: '事故特征（演示摘录）：摩托车骑手占全部交通死亡比例逾 36%，高发于缺乏物理隔离的高速混行城市主干道年轻骑手群体。'
        }
      ],
      terms: [
        { term: 'Health-registry linkage', explain: '交警记录与医院死因登记联动校核，减少仅靠现场快报导致的漏报偏差。' },
        { term: 'Exposure denominator', explain: '尽管巴西死亡绝对数低于美国与印度，但折算到 2.164 亿人口后，其每 10 万人死亡率（15.66）居演示池首位。' },
        { term: 'Mixed arterial conflict', explain: '摩托与重型车高差速混行，是中高速主干道核心隐患。' }
      ],
      shortFeature: '摩托车死亡占比突出；绝对人数并非最高，但归一化后每 10 万人死亡率居演示池之首。'
    },
    {
      id: 'in',
      name: '印度',
      enName: 'India',
      continent: '亚洲 · 南亚',
      seal: '南亚',
      mapX: 774,
      mapY: 224,
      labelPos: 'bottom',
      reportTitle: 'MoRTH — Road Accidents in India Annual Digest（演示摘录）',
      agency: '印度公路运输与高速公路部（演示示例机构）',
      year: 2023,
      rawDeaths: 168490,
      rawPeriod: '30 日内死亡（含口径低报注记）',
      populationWan: 142860,
      vehiclesWan: 34200,
      demoRatePer100k: 11.79,
      demoRatePer10kVeh: 4.93,
      defSummary: '警方汇总死亡 168,490 人（附注农村漏报风险）；总人口分母 142,860 万人，两轮车占机动车主体。',
      highlights: ['168,490', '1,428.60 million', '14.286 亿', '30-day', '30 日', '2023', '342.00 million'],
      excerpts: [
        {
          id: 'P1',
          tag: '统计口径',
          en: 'Scope & Definition (Demo Excerpt): Police-compiled fatalities nominally follow the 30-day fatality definition, though international reviews note potential underreporting in rural districts.',
          zh: '统计口径（演示摘录）：警方汇总名义上采用 30 日死亡口径，但国际评审提示偏远农村地区可能存在一定程度的统计漏报。'
        },
        {
          id: 'P2',
          tag: '原始伤亡',
          en: '2023 Headline Figures (Demo Excerpt): Demo digest lists 168,490 fatalities against an exposure denominator of 1,428.60 million residents and 342.00 million registered vehicles (motorization rate: 239 per 1,000 residents, dominated by two-wheelers).',
          zh: '2023 年核心数据（演示摘录）：演示摘录死亡 168,490 人，暴露分母为 14.286 亿人口与 3.42 亿辆注册机动车（机动化率每千人 239 辆，以两轮车为主）。'
        },
        {
          id: 'P3',
          tag: '事故特征',
          en: 'Crash Characteristics (Demo Excerpt): Motorized two-wheelers and pedestrians account for the majority of fatalities on national highways passing through dense roadside settlements.',
          zh: '事故特征（演示摘录）：穿村过镇国省干线上的两轮车与行人碰撞构成主要死亡来源，速度差与过街设施不足问题突出。'
        }
      ],
      terms: [
        { term: 'Underreporting caveat', explain: '统计体系完备度差异会导致官方报告值与模型估计值产生偏差，审计师须审视数据来源质量。' },
        { term: 'Exposure denominator', explain: '印度绝对死亡人数居演示池最高，但因人口基数逾 14 亿，按每 10 万人折算后反而低于巴西与美国——直观印证“归一”的意义！' },
        { term: 'Two-wheeler dominance', explain: '两轮车占比高导致每万辆车死亡率显著高于小客车主导国家。' }
      ],
      shortFeature: '绝对死亡人数在演示池最高，但人口基数庞大，归一化后每 10 万人死亡率低于巴西与美国，亦须关注口径漏报因素。'
    }
  ];

  // 中国演示对比参考数据（严守演示标注红线）
  const DEMO_CHINA_REF = {
    name: '中国',
    mapX: 856,
    mapY: 174,
    year: 2023,
    demoRatePer100k: 4.32,
    source: '演示占位参考：道路交通安全统计年报示例（含 7 日口径与 30 日口径差异注记，非真实官方统计）',
    note: '演示数据提示：对比国际 30 日死亡口径时，应关注中国传统公安快报（7 日口径）与国际折算口径差异，以及近十年高速路网扩张下的下降趋势。'
  };

  // 卷一专属状态
  const ch1 = {
    step: 'brief',
    // 入章线装书状态
    bookSpread: 1,            // 1: 卷首序言 & 四境只读图解 | 2: 抽签竹筒 & 领国符牌
    bookFlipDir: '',          // 'next' | 'prev' | ''
    briefPreviewRealm: 'translate', // 第一摊四境只读预览（绝不代领国）
    drawnCountryId: null,
    tubeShaking: false,
    // Step 1: 译云
    activeExcerptId: 'P1',
    cloudsCleared: false,
    numbersHighlighted: false,
    aiTranslateReplies: [],
    aiCallCount: 0,
    verify: {
      year: '',
      rawDeaths: '',
      period: '30 日内死亡',
      defNote: '',
      manualRemark: ''
    },
    stampedSlips: {
      year: false,
      rawDeaths: false,
      period: false,
      defNote: false
    },
    freshStampKey: '',
    verifyLogs: [],
    translateSaved: false,
    // Step 2: 归一
    norm: {
      metric: 'per100k',
      denominator: 'population',
      value: '',
      rationale: ''
    },
    scaleTiltDeg: -13,        // -13 初始失衡；校准通过 0；偏差 ±6
    normScaffoldShown: false,
    normDiagnostic: null,
    normAttempts: [],
    normalizeSaved: false,
    // Step 3: 打坐 300 秒无 AI（打坐即禁字诀）
    meditate: {
      status: 'idle',
      totalSec: 300,
      leftSec: 300,
      startedAt: null,
      completedAt: null,
      usedDemoSkip: false,
      featuresText: '',
      predictedCountryId: '',
      predictReason: ''
    },
    meditateTimerId: null,
    // Step 4: 个人拼图（个人领国 + 教学包内其余国家逐一核验散云 + 中国对照）
    puzzle: {
      verifiedCountryIds: [],
      selectedMapId: null,
      justDispersedId: null,
      chinaHelperShown: false,
      chinaAdded: false,
      chinaYear: '2023',
      chinaRate: '',
      chinaSource: '',
      chinaNote: ''
    },
    // Step 5: 个人成果提交（正式提交后自评同步锁定）
    submission: {
      summary: '',
      chinaInsight: '',
      attachment: null,
      selfReflection: '',
      selfBand: '稳健扎实',
      selfLocked: false,
      submitted: false,
      submittedAt: null,
      snapshotVer: null
    },
    // Step 7: 终幕回顾画卷
    scrollFocusIdx: 0,
    scrollFreshUnroll: false
  };

  function getCountry(id) {
    return DEMO_COUNTRIES.find(c => c.id === id) || DEMO_COUNTRIES[0];
  }

  function getDrawnCountry() {
    return ch1.drawnCountryId ? getCountry(ch1.drawnCountryId) : null;
  }

  function getNormUnitMeta(metric) {
    if (metric === 'per10kveh') {
      return { name: '每万辆车死亡率', shortUnit: '人 / 万辆车', compactUnit: '/ 万辆车' };
    }
    if (metric === 'per100mvkm') {
      return { name: '每亿车公里死亡率', shortUnit: '人 / 亿车公里', compactUnit: '/ 亿车公里' };
    }
    return { name: '每 10 万人死亡率', shortUnit: '人 / 10 万人', compactUnit: '/ 10 万人' };
  }

  function getNormDualDisplay(c) {
    const unitMeta = getNormUnitMeta(ch1.norm.metric);
    const rawStr = String(ch1.norm.value || '').trim();
    const parsed = parseFloat(rawStr);
    const hasUserVal = Number.isFinite(parsed) && parsed > 0;
    const userText = hasUserVal ? `${parsed} ${unitMeta.shortUnit}` : `待填（${unitMeta.name}）`;
    const userCompact = hasUserVal ? `${parsed} ${unitMeta.compactUnit}` : '待落砝校准';
    const isPer100k = ch1.norm.metric === 'per100k';
    const refPer100k = (isPer100k && hasUserVal)
      ? Number(parsed.toFixed(2))
      : c.demoRatePer100k;
    const refText = (isPer100k && hasUserVal)
      ? `${refPer100k.toFixed(2)} 人 / 10 万人（与自选同口径）`
      : `${refPer100k.toFixed(2)} 人 / 10 万人（统一参考口径）`;
    return {
      metric: ch1.norm.metric,
      isPer100k,
      unitName: unitMeta.name,
      shortUnit: unitMeta.shortUnit,
      compactUnit: unitMeta.compactUnit,
      hasUserVal,
      userVal: hasUserVal ? parsed : null,
      userText,
      userCompact,
      refPer100k,
      refText
    };
  }

  function seedDefaultVerifyForCountry(c) {
    ch1.activeExcerptId = 'P1';
    ch1.cloudsCleared = false;
    ch1.numbersHighlighted = false;
    ch1.aiTranslateReplies = [];
    ch1.verify = {
      year: '',
      rawDeaths: '',
      period: c.id === 'jp' ? '30 日内死亡（由 24 小时口径折算）' : '30 日内死亡',
      defNote: '',
      manualRemark: ''
    };
    ch1.stampedSlips = { year: false, rawDeaths: false, period: false, defNote: false };
    ch1.freshStampKey = '';
    ch1.verifyLogs = [];
    ch1.translateSaved = false;
    ch1.norm = { metric: 'per100k', denominator: 'population', value: '', rationale: '' };
    ch1.scaleTiltDeg = -13;
    ch1.normDiagnostic = null;
    ch1.normAttempts = [];
    ch1.normalizeSaved = false;
    ch1.puzzle.verifiedCountryIds = [];
    ch1.puzzle.selectedMapId = c.id;
    ch1.puzzle.justDispersedId = null;
  }

  function nowHM() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function formatMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')} : ${String(s % 60).padStart(2, '0')}`;
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function highlightKeyNums(text, tokens, active) {
    let html = esc(text);
    if (!active || !Array.isArray(tokens)) return html;
    tokens.forEach(tok => {
      const safe = esc(tok).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      html = html.replace(new RegExp(safe, 'g'), `<mark class="ch1-gold-mark">${esc(tok)}</mark>`);
    });
    return html;
  }

  function sfx(method, ...args) {
    if (typeof global.playSfx === 'function') global.playSfx(method, ...args);
  }

  function isMeditationNoAiLocked() {
    return !!(global.state && global.state.noAiActive && global.state.noAiMode === 'ch1_meditate');
  }

  function getPersonalPuzzleNodes() {
    const myC = getDrawnCountry();
    if (!myC) return [];
    const dual = getNormDualDisplay(myC);
    const medDone = ch1.meditate.status === 'completed';
    return DEMO_COUNTRIES.map(country => {
      const isMine = country.id === myC.id;
      const verified = ch1.puzzle.verifiedCountryIds.includes(country.id);
      const unlocked = isMine || medDone;
      return {
        country,
        isMine,
        verified,
        unlocked,
        status: verified ? 'verified' : (isMine ? 'pending_mine' : (medDone ? 'ready_pkg' : 'locked_pkg')),
        rate: isMine ? dual.refPer100k : country.demoRatePer100k
      };
    });
  }

  /* ==================== 全可视化器物游戏舞台样式 ==================== */
  function injectStyles() {
    if (document.getElementById('ch1-wuzhou-styles')) return;
    const style = document.createElement('style');
    style.id = 'ch1-wuzhou-styles';
    style.textContent = `
      /* === 顶部克制书签条（演示数据 & 评价待配置诚实标注） === */
      .ch1-bookmark-strip {
        display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
        padding: 6px 14px; margin-bottom: 18px;
        background: linear-gradient(90deg, rgba(201,162,94,0.10), rgba(18,14,11,0.58) 55%, transparent);
        border-left: 2px solid var(--gold);
        border-bottom: 1px solid rgba(201,162,94,0.14);
        font-family: var(--sans); font-size: 11.5px; color: var(--ink-3);
      }
      .ch1-tag {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 2px 8px; font-family: var(--sans); font-size: 11px; letter-spacing: 0.04em;
        color: var(--gold-bright); border: 1px solid rgba(201,162,94,0.34);
        background: rgba(22,16,11,0.78); white-space: nowrap;
      }
      .ch1-tag.is-jade { color: #9ad2b8; border-color: rgba(99,150,127,0.46); background: rgba(18,34,27,0.64); }
      .ch1-tag.is-vermilion { color: #f4b2aa; border-color: rgba(168,50,38,0.52); background: rgba(88,22,16,0.52); }

      /* === 暗漆案几聚光舞台底座 === */
      .ch1-desk {
        position: relative;
        padding: 12px 18px 18px;
        background:
          radial-gradient(ellipse 76% 64% at 50% 44%, rgba(44,32,21,0.34) 0%, rgba(13,10,8,0.72) 72%, rgba(9,7,6,0.92) 100%);
        border-top: 1px solid rgba(201,162,94,0.18);
        border-bottom: 1px solid rgba(201,162,94,0.14);
      }

      /* ================= 幕一：真实古籍线装书任务书 + 签筒 ================= */
      .ch1-book-toolbar {
        display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
        max-width: 1180px; margin: 0 auto 10px;
      }
      .ch1-book-tabs { display: flex; gap: 8px; }
      .ch1-book-tab {
        background: rgba(18,14,11,0.84); border: 1px solid rgba(201,162,94,0.26);
        color: var(--ink-3); padding: 6px 18px; font-family: var(--kaiti); font-size: 15.5px;
        letter-spacing: 0.1em; cursor: pointer; transition: all 0.2s;
      }
      .ch1-book-tab:hover { color: var(--ink); border-color: rgba(230,198,132,0.54); }
      .ch1-book-tab.active {
        color: #f6e1b2; border-color: var(--gold-bright);
        background: linear-gradient(180deg, rgba(64,46,26,0.68), rgba(24,18,12,0.92));
        box-shadow: 0 4px 18px rgba(0,0,0,0.65);
      }

      .ch1-book-outer {
        position: relative; max-width: 1180px; margin: 0 auto;
        padding: 10px 16px 16px;
        /* 深靛蓝古籍函套书皮露边 */
        background: linear-gradient(180deg, #1b222c 0%, #141922 50%, #0f131a 100%);
        border: 1px solid rgba(201,162,94,0.34);
        border-radius: 3px;
        box-shadow:
          0 28px 66px rgba(0,0,0,0.90),
          0 8px 20px rgba(0,0,0,0.72),
          inset 0 1px 0 rgba(230,198,132,0.22);
      }
      /* 书页厚度叠层纹理 */
      .ch1-book-spread {
        position: relative;
        display: grid; grid-template-columns: 1fr 1fr;
        min-height: 492px;
        background: #dfd0b2;
        box-shadow:
          -6px 0 0 -1px #cbb896, -11px 0 0 -2px #b69f7a,
          6px 0 0 -1px #cbb896, 11px 0 0 -2px #b69f7a,
          0 8px 24px rgba(0,0,0,0.65);
        perspective: 1600px;
        overflow: hidden;
      }
      .ch1-book-spread.flip-next { animation: ch1FlipNext 0.52s cubic-bezier(0.22, 1, 0.36, 1); }
      .ch1-book-spread.flip-prev { animation: ch1FlipPrev 0.52s cubic-bezier(0.22, 1, 0.36, 1); }
      @keyframes ch1FlipNext {
        0% { opacity: 0.72; transform: perspective(1600px) rotateY(-7deg) scale(0.992); }
        100% { opacity: 1; transform: perspective(1600px) rotateY(0deg) scale(1); }
      }
      @keyframes ch1FlipPrev {
        0% { opacity: 0.72; transform: perspective(1600px) rotateY(7deg) scale(0.992); }
        100% { opacity: 1; transform: perspective(1600px) rotateY(0deg) scale(1); }
      }

      /* 宣纸左右单页 */
      .ch1-book-page {
        position: relative;
        padding: 36px 40px 24px 40px;
        color: #241b13;
        display: flex; flex-direction: column; justify-content: space-between;
        z-index: 1;
      }
      .ch1-book-page.is-left {
        background:
          linear-gradient(90deg, rgba(164,136,96,0.28) 0%, rgba(235,223,198,0.12) 10%, rgba(238,227,204,0) 76%, rgba(88,66,42,0.24) 95%, rgba(42,30,18,0.44) 100%),
          radial-gradient(ellipse at 32% 28%, #efe4cc 0%, #e1d0b0 66%, #d2bc95 100%);
        padding-right: 46px;
      }
      .ch1-book-page.is-right {
        background:
          linear-gradient(270deg, rgba(164,136,96,0.26) 0%, rgba(235,223,198,0.10) 10%, rgba(238,227,204,0) 76%, rgba(88,66,42,0.22) 95%, rgba(42,30,18,0.42) 100%),
          radial-gradient(ellipse at 68% 30%, #efe4cc 0%, #e1d0b0 66%, #d1bb93 100%);
        padding-left: 46px;
      }
      /* 原版黑神话古籍手绘毛边书框（multiply 融入宣纸，四边留白绝不压字） */
      .ch1-book-page::before {
        content: ""; position: absolute; inset: 8px 12px; pointer-events: none; z-index: 0;
        background: url("../wukong-ui-refs/08_ui_ornaments_icons/ui_ancient_text_frame.png") center / 100% 100% no-repeat;
        mix-blend-mode: multiply; opacity: 0.46;
      }
      .ch1-book-page > * { position: relative; z-index: 2; }

      /* 中央立体书脊 + 版心鱼尾 + 四针金线线装缝 */
      .ch1-book-spine {
        position: absolute; top: 0; bottom: 0; left: 50%; transform: translateX(-50%);
        width: 34px; z-index: 5; pointer-events: none;
        background: linear-gradient(90deg, transparent 0%, rgba(36,24,14,0.22) 28%, rgba(22,14,8,0.54) 50%, rgba(36,24,14,0.22) 72%, transparent 100%);
        display: flex; flex-direction: column; align-items: center; justify-content: space-between;
        padding: 34px 0;
      }
      .ch1-spine-title {
        writing-mode: vertical-rl; font-family: var(--kaiti); font-size: 12px;
        letter-spacing: 4px; color: rgba(68,46,26,0.72);
        text-shadow: 0 1px 0 rgba(255,246,228,0.35);
      }
      .ch1-stitch-edge {
        position: absolute; top: 22px; bottom: 22px; right: 7px; width: 16px;
        z-index: 6; pointer-events: none;
        display: flex; flex-direction: column; justify-content: space-between; align-items: center;
      }
      .ch1-stitch-hole {
        width: 7px; height: 7px; border-radius: 50%;
        background: #2b1d12; border: 1.5px solid #c9a25e;
        box-shadow: 0 0 0 1px rgba(42,28,16,0.45);
        position: relative;
      }
      .ch1-stitch-hole::after {
        content: ""; position: absolute; left: 5px; top: 2px; width: 12px; height: 1.5px;
        background: linear-gradient(90deg, #e5c686, #96723a);
      }

      /* 古籍书页排版元素 */
      .ch1-book-head-row {
        display: flex; justify-content: space-between; align-items: flex-start; gap: 14px;
        border-bottom: 1px solid rgba(72,50,30,0.26); padding-bottom: 10px; margin-bottom: 12px;
      }
      .ch1-book-title {
        font-family: var(--display-zh); font-weight: 700; font-synthesis: none;
        font-size: 28px; line-height: 1.24; letter-spacing: 0.1em; color: #1b120b;
      }
      .ch1-book-kicker {
        font-family: var(--kaiti); font-size: 13.5px; letter-spacing: 0.14em; color: #7a4b25; margin-bottom: 3px;
      }
      .ch1-book-poem {
        font-family: var(--kaiti); font-size: 16px; line-height: 1.66; color: #362517;
        padding: 9px 13px; margin-bottom: 12px;
        background: rgba(132,96,52,0.08); border-left: 2.5px solid #9e3124;
      }
      .ch1-book-contracts {
        display: flex; flex-direction: column; gap: 8px;
        font-family: var(--sans); font-size: 12.2px; line-height: 1.56; color: #3a2c1e;
      }
      .ch1-contract-item {
        display: flex; align-items: flex-start; gap: 9px;
      }
      .ch1-contract-seal {
        flex-shrink: 0; font-family: var(--kaiti); font-size: 12px;
        padding: 1px 6px; border: 1px solid #9e3124; color: #9e3124;
        background: rgba(158,49,36,0.06); margin-top: 2px;
      }

      /* 右页：可视化四境图解路径 */
      .ch1-realm-map {
        display: grid; grid-template-columns: 1fr 1fr; gap: 11px 14px; margin: 6px 0 10px;
      }
      .ch1-realm-card {
        position: relative; padding: 11px 12px 10px;
        background: rgba(255,248,234,0.44);
        border: 1px solid rgba(98,70,40,0.28);
        display: flex; flex-direction: column; gap: 5px;
        transition: transform 0.18s, border-color 0.18s, background 0.18s;
        cursor: pointer;
      }
      .ch1-realm-card.is-previewing {
        border-color: #9e3124; background: rgba(255,250,240,0.86);
        box-shadow: 0 4px 12px rgba(48,28,14,0.14);
      }
      .ch1-realm-preview-note {
        margin-top: 8px; padding: 8px 11px;
        background: rgba(158,49,36,0.07); border-left: 2.5px solid #9e3124;
        font-family: var(--sans); font-size: 11.8px; line-height: 1.54; color: #473221;
      }
      .ch1-realm-top { display: flex; align-items: center; gap: 10px; }
      .ch1-realm-emblem {
        width: 44px; height: 44px; flex-shrink: 0;
        border-radius: 50%; background: rgba(34,24,16,0.92);
        border: 1.5px solid #b58d4e; display: flex; align-items: center; justify-content: center;
        box-shadow: 0 4px 10px rgba(0,0,0,0.28);
      }
      .ch1-realm-name { font-family: var(--kaiti); font-size: 19px; color: #1b120b; line-height: 1.2; }
      .ch1-realm-step { font-family: var(--sans); font-size: 11px; color: #8c5c2e; letter-spacing: 0.08em; }
      .ch1-realm-desc { font-family: var(--sans); font-size: 12px; color: #473626; line-height: 1.5; }

      /* 书页折角翻页按钮 */
      .ch1-page-foot {
        display: flex; justify-content: space-between; align-items: center; gap: 10px;
        padding-top: 12px; border-top: 1px dashed rgba(94,68,40,0.3);
        font-family: var(--kaiti); font-size: 13.5px; color: #6c5033;
      }
      .ch1-corner-flip {
        position: relative; background: #261b12; color: #f5dfb0;
        border: 1px solid #b98f4d; padding: 7px 20px;
        font-family: var(--kaiti); font-size: 16px; letter-spacing: 0.12em;
        cursor: pointer; transition: all 0.18s;
        box-shadow: 0 6px 16px rgba(24,16,10,0.34);
      }
      .ch1-corner-flip:hover { background: #3b2919; color: #fff4d8; transform: translateY(-1px); }
      .ch1-corner-flip.is-cinnabar {
        background: #8f291f; border-color: #d79c5b; color: #fff2df;
      }
      .ch1-corner-flip.is-cinnabar:hover { background: #a83226; }

      /* 第2摊：竹节抽签筒 + 扇形/签架木牌 */
      .ch1-tube-stage {
        display: flex; align-items: center; gap: 18px;
        padding: 12px 14px; margin-bottom: 14px;
        background: radial-gradient(ellipse at 24% 55%, rgba(44,30,18,0.14), transparent 72%);
        border: 1px solid rgba(102,74,42,0.26);
      }
      .ch1-tube-svg { width: 124px; height: 144px; flex-shrink: 0; overflow: visible; }
      .ch1-tube-svg.is-shaking { animation: ch1TubeShake 0.56s ease-in-out; }
      @keyframes ch1TubeShake {
        0%, 100% { transform: rotate(0deg); }
        18% { transform: rotate(-11deg) translateY(-4px); }
        38% { transform: rotate(10deg) translateY(-7px); }
        58% { transform: rotate(-8deg) translateY(-4px); }
        78% { transform: rotate(5deg) translateY(-2px); }
      }
      .ch1-wood-slips {
        display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px;
        margin: 18px 0 10px;
      }
      .ch1-wood-slip {
        position: relative; height: 122px; padding: 10px 4px 8px;
        background: linear-gradient(180deg, #4b3522 0%, #342316 55%, #26180f 100%);
        border: 1px solid #8c6a3d; border-top: 3px solid #c9a25e;
        border-radius: 3px 3px 2px 2px;
        color: #dfc8a0; cursor: pointer;
        display: flex; flex-direction: column; align-items: center; justify-content: space-between;
        box-shadow: 0 6px 12px rgba(24,15,9,0.34), inset 0 1px 0 rgba(255,232,188,0.22);
        transition: transform 0.22s cubic-bezier(0.22,1,0.36,1), box-shadow 0.22s, border-color 0.22s;
      }
      .ch1-wood-slip:hover { transform: translateY(-6px); border-color: #f0d290; color: #fff3d6; }
      .ch1-wood-slip.is-drawn {
        transform: translateY(-10px) scale(1.03);
        background: linear-gradient(180deg, #745126 0%, #4e3317 60%, #35210e 100%);
        border-color: #f7dc9e; border-top-color: #fff0c4; color: #fff5dc;
        box-shadow: 0 12px 24px rgba(26,14,6,0.52), 0 0 16px rgba(230,198,132,0.45);
      }
      .ch1-wood-slip-name {
        writing-mode: vertical-rl; font-family: var(--kaiti); font-size: 18px; letter-spacing: 0.2em;
      }
      .ch1-wood-slip-seal {
        font-family: var(--sans); font-size: 10px; padding: 1px 5px;
        border: 1px solid rgba(230,198,132,0.34); color: #d8ba82;
      }
      .ch1-wood-stamp {
        position: absolute; top: -8px; right: -6px;
        background: #a83226; color: #fff2e0; font-family: var(--kaiti); font-size: 10px;
        padding: 1px 5px; transform: rotate(9deg);
        border: 1px solid rgba(255,228,196,0.5);
        box-shadow: 0 3px 8px rgba(120,24,16,0.55);
      }

      /* 右页折纸便笺：原始演示报告封面 */
      .ch1-folded-note {
        position: relative; padding: 20px 22px;
        background: linear-gradient(145deg, #f5ecd9 0%, #e7d8ba 70%, #d8c39b 100%);
        border: 1px solid rgba(112,82,46,0.42);
        box-shadow: 6px 10px 24px rgba(34,22,12,0.22);
        margin-bottom: 14px;
      }
      .ch1-folded-note::after {
        content: ""; position: absolute; top: 0; right: 0;
        border-width: 0 26px 26px 0; border-style: solid;
        border-color: transparent #d5be95 #b69868 transparent;
        box-shadow: -2px 2px 4px rgba(34,22,12,0.18);
      }

      /* ================= 幕二：译云拨云见字羊皮卷 + 盖印核对 ================= */
      .ch1-work-grid { display: grid; grid-template-columns: 1.06fr 0.94fr; gap: 26px; align-items: start; }

      .ch1-parchment-scroll {
        position: relative;
        background:
          radial-gradient(ellipse at 45% 24%, #efe3ca 0%, #e1cfa9 68%, #cfb88c 100%);
        color: #241a11;
        padding: 22px 26px 24px;
        border-top: 10px solid #4c3420;
        border-bottom: 10px solid #4c3420;
        box-shadow:
          0 20px 44px rgba(0,0,0,0.78),
          inset 0 10px 20px rgba(58,38,18,0.18),
          inset 0 -10px 20px rgba(58,38,18,0.18);
      }
      .ch1-parchment-tabs { display: flex; gap: 8px; flex-wrap: wrap; margin: 10px 0 12px; }
      .ch1-parchment-tab {
        background: rgba(42,29,18,0.08); border: 1px solid rgba(92,66,38,0.34);
        color: #513b25; padding: 4px 12px; font-family: var(--kaiti); font-size: 14px;
        cursor: pointer; transition: all 0.16s;
      }
      .ch1-parchment-tab.active {
        background: #2b1d12; color: #f6e0b0; border-color: #b78d4a;
      }

      .ch1-cloud-excerpt {
        position: relative; overflow: hidden;
        padding: 12px 14px; margin-bottom: 10px;
        background: rgba(255,250,238,0.52);
        border: 1px solid rgba(102,74,44,0.24);
        border-left: 3px solid #9b743d;
        cursor: pointer; transition: border-color 0.2s, background 0.2s;
      }
      .ch1-cloud-excerpt.is-active {
        border-left-color: #a83226; background: rgba(255,252,244,0.82);
        box-shadow: 0 4px 14px rgba(48,30,14,0.12);
      }
      .ch1-excerpt-en-dark { font-family: Georgia, serif; font-size: 12.8px; color: #3d2e20; line-height: 1.62; }
      .ch1-excerpt-zh-wrap {
        position: relative; margin-top: 8px; padding: 9px 11px;
        border-top: 1px dashed rgba(102,74,44,0.26);
        min-height: 50px; overflow: hidden;
      }
      .ch1-excerpt-zh-ink {
        font-family: var(--sans); font-size: 12.5px; color: #1c130c; line-height: 1.62;
        transition: opacity 0.65s ease, filter 0.65s ease;
      }
      .ch1-excerpt-zh-wrap.is-veiled .ch1-excerpt-zh-ink { opacity: 0.12; filter: blur(3.5px); user-select: none; }

      /* 松烟墨云遮罩：拨云时向左右动态散开 */
      .ch1-veil-cloud-l, .ch1-veil-cloud-r {
        position: absolute; top: -4px; bottom: -4px; width: 58%; pointer-events: none;
        transition: transform 0.9s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.85s ease;
        z-index: 2;
      }
      .ch1-veil-cloud-l {
        left: -4%;
        background: radial-gradient(ellipse at 42% 50%, rgba(28,23,19,0.88) 0%, rgba(44,36,28,0.74) 58%, transparent 100%);
      }
      .ch1-veil-cloud-r {
        right: -4%;
        background: radial-gradient(ellipse at 58% 50%, rgba(34,27,21,0.86) 0%, rgba(50,41,32,0.72) 58%, transparent 100%);
      }
      .ch1-veil-hint {
        position: absolute; inset: 0; z-index: 3; display: flex; align-items: center; justify-content: center;
        font-family: var(--kaiti); font-size: 14px; letter-spacing: 0.14em; color: #f1dbb0;
        text-shadow: 0 2px 8px rgba(0,0,0,0.95); pointer-events: none;
        transition: opacity 0.5s ease;
      }
      .ch1-excerpt-zh-wrap:not(.is-veiled) .ch1-veil-cloud-l { transform: translateX(-115%); opacity: 0; }
      .ch1-excerpt-zh-wrap:not(.is-veiled) .ch1-veil-cloud-r { transform: translateX(115%); opacity: 0; }
      .ch1-excerpt-zh-wrap:not(.is-veiled) .ch1-veil-hint { opacity: 0; }

      .ch1-gold-mark {
        background: linear-gradient(180deg, rgba(236,192,102,0.34), rgba(214,154,54,0.46));
        color: #1a1008; padding: 0 4px; border-bottom: 1.5px solid #a83226; font-weight: 700;
      }

      .ch1-parchment-table {
        width: 100%; border-collapse: collapse; margin-top: 10px;
        font-family: var(--sans); font-size: 12px; color: #2b1f14;
      }
      .ch1-parchment-table th, .ch1-parchment-table td {
        padding: 6px 8px; text-align: left; border-bottom: 1px solid rgba(94,68,40,0.22);
      }
      .ch1-parchment-table th { color: #7a4b25; font-size: 11px; }

      /* 右案：老猴子融墨卷轴 + 四枚验核符片印鉴台 */
      .ch1-monkey-scroll {
        position: relative; padding: 16px 20px; margin-bottom: 18px;
        background: linear-gradient(135deg, rgba(28,21,15,0.92), rgba(14,11,8,0.88));
        border: 1px solid rgba(201,162,94,0.32);
        border-left: 3px solid var(--gold);
        box-shadow: 0 14px 32px rgba(0,0,0,0.65);
      }
      .ch1-monkey-portrait {
        width: 56px; height: 56px; border-radius: 50%; object-fit: cover; object-position: center top;
        border: 1.5px solid rgba(230,198,132,0.68);
        box-shadow: 0 0 18px rgba(201,162,94,0.26), 0 4px 14px rgba(0,0,0,0.85);
        flex-shrink: 0;
      }
      .ch1-action-pill {
        background: linear-gradient(180deg, rgba(44,33,21,0.92), rgba(20,15,11,0.95));
        border: 1px solid rgba(201,162,94,0.42); color: #f6e3ba;
        padding: 6px 14px; font-family: var(--kaiti); font-size: 14.5px; letter-spacing: 0.08em;
        cursor: pointer; transition: all 0.16s;
      }
      .ch1-action-pill:hover:not(:disabled) { border-color: #fff0c6; background: rgba(88,64,34,0.72); transform: translateY(-1px); }
      .ch1-action-pill:disabled { opacity: 0.42; cursor: not-allowed; }
      .ch1-monkey-bubble {
        margin-top: 10px; padding: 10px 13px;
        background: rgba(10,8,6,0.66); border-left: 2px solid var(--gold-dim);
        font-family: var(--sans); font-size: 12.2px; color: var(--ink-2); line-height: 1.62;
      }

      /* 四枚可视化验核符片 */
      .ch1-stamp-tray {
        background: linear-gradient(180deg, rgba(24,18,13,0.88), rgba(12,10,8,0.84));
        border: 1px solid rgba(201,162,94,0.28);
        padding: 18px 20px;
      }
      .ch1-slip-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 12px 0; }
      .ch1-verify-slip {
        position: relative; padding: 12px 13px 11px;
        background: linear-gradient(180deg, rgba(36,27,19,0.82), rgba(18,14,10,0.92));
        border: 1px solid rgba(201,162,94,0.28);
        transition: border-color 0.2s, box-shadow 0.2s;
      }
      .ch1-verify-slip.is-stamped {
        border-color: rgba(201,162,94,0.62);
        box-shadow: inset 0 0 18px rgba(168,50,38,0.12);
      }
      .ch1-slip-head {
        display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 6px;
      }
      .ch1-slip-name { font-family: var(--kaiti); font-size: 15.5px; color: var(--gold-bright); letter-spacing: 0.08em; }
      .ch1-stamp-btn {
        background: rgba(110,28,20,0.42); border: 1px solid rgba(196,74,60,0.62);
        color: #f8cfc8; padding: 2px 9px; font-family: var(--kaiti); font-size: 12.5px;
        cursor: pointer; transition: all 0.16s;
      }
      .ch1-stamp-btn:hover { background: #a83226; color: #fff4e4; }
      .ch1-cinnabar-chop {
        position: absolute; top: 8px; right: 10px;
        width: 44px; height: 44px; border: 2px solid #c63b2d; color: #e25142;
        background: rgba(168,50,38,0.16);
        font-family: var(--kaiti); font-size: 16px; font-weight: 700;
        display: flex; align-items: center; justify-content: center;
        transform: rotate(-14deg); pointer-events: none;
        box-shadow: inset 0 0 0 1px rgba(226,81,66,0.36);
      }
      .ch1-cinnabar-chop.is-fresh { animation: ch1StampSlam 0.42s cubic-bezier(0.22, 1.4, 0.36, 1); }
      @keyframes ch1StampSlam {
        0% { transform: scale(2.1) rotate(-26deg); opacity: 0; }
        65% { transform: scale(0.92) rotate(-12deg); opacity: 1; }
        100% { transform: scale(1) rotate(-14deg); opacity: 1; }
      }

      /* ================= 幕三：青铜双盘古天平口径校准仪 ================= */
      .ch1-scale-stage {
        position: relative; padding: 18px 20px 16px;
        background: radial-gradient(ellipse at 50% 38%, rgba(48,36,20,0.52) 0%, rgba(14,11,8,0.92) 76%);
        border: 1px solid rgba(201,162,94,0.30);
        margin-bottom: 16px;
      }
      .ch1-scale-svg { width: 100%; height: auto; max-height: 310px; display: block; }
      .ch1-scale-beam-g {
        transform-origin: 290px 112px;
        transition: transform 0.85s cubic-bezier(0.34, 1.38, 0.64, 1);
      }
      .ch1-scale-pan-counter {
        transition: transform 0.85s cubic-bezier(0.34, 1.38, 0.64, 1);
      }

      /* 玉砝与分母铜牌按钮 */
      .ch1-weight-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; margin: 8px 0 14px; }
      .ch1-weight-token {
        position: relative; padding: 11px 10px 10px; text-align: left; cursor: pointer;
        background: linear-gradient(180deg, rgba(30,24,18,0.88), rgba(15,12,9,0.95));
        border: 1px solid rgba(201,162,94,0.26); color: var(--ink-2);
        transition: all 0.18s;
      }
      .ch1-weight-token:hover { border-color: rgba(230,198,132,0.58); transform: translateY(-2px); }
      .ch1-weight-token.is-picked {
        border-color: var(--gold-bright);
        background: linear-gradient(180deg, rgba(68,50,26,0.74), rgba(22,16,11,0.94));
        box-shadow: 0 8px 20px rgba(0,0,0,0.58), inset 0 0 14px rgba(230,198,132,0.14);
        color: #fff4d8;
      }
      .ch1-denom-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 6px 0 12px; }
      .ch1-denom-chip {
        padding: 7px 9px; text-align: center; cursor: pointer;
        background: rgba(16,13,10,0.85); border: 1px solid rgba(201,162,94,0.24);
        font-family: var(--sans); font-size: 12px; color: var(--ink-2); transition: all 0.16s;
      }
      .ch1-denom-chip.is-picked {
        border-color: #9ad2b8; color: #cef0de; background: rgba(22,42,34,0.68);
      }

      .ch1-diag-box {
        padding: 12px 15px; margin-top: 12px; font-family: var(--sans); font-size: 12.8px; line-height: 1.62;
        border-left: 2.5px solid var(--gold); background: rgba(24,18,12,0.78); color: var(--ink-2);
      }
      .ch1-diag-box.is-jade { border-left-color: var(--jade); background: rgba(18,34,27,0.72); color: #cde8da; }
      .ch1-diag-box.is-amber { border-left-color: #d69848; background: rgba(44,29,14,0.72); color: #f2dfc2; }

      /* ================= 幕四：浮屠雪景焚香燃环静思台 ================= */
      .ch1-meditate-stage {
        position: relative; overflow: hidden;
        min-height: 560px; margin: 0 -22px; padding: 18px 34px 28px;
        background:
          radial-gradient(ellipse 68% 58% at 50% 38%, rgba(12,14,18,0.34) 0%, rgba(10,9,11,0.88) 76%, rgba(10,8,7,0.97) 100%),
          url("../wukong-ui-refs/07_meditation_spellbinder/meditation_snow_futujie.png") center 28% / cover no-repeat;
        border-top: 1px solid rgba(201,162,94,0.26);
        border-bottom: 1px solid rgba(201,162,94,0.18);
        display: flex; flex-direction: column; align-items: center; text-align: center;
      }
      /* 轻柔飘雪粒子 */
      .ch1-snow-layer { position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 1; }
      .ch1-flake {
        position: absolute; top: -10px; width: 4px; height: 4px; border-radius: 50%;
        background: rgba(240,236,226,0.52); filter: blur(0.4px);
        animation: ch1SnowFall linear infinite;
      }
      @keyframes ch1SnowFall {
        0% { transform: translateY(-10px) translateX(0); opacity: 0; }
        12% { opacity: 0.7; }
        88% { opacity: 0.55; }
        100% { transform: translateY(620px) translateX(28px); opacity: 0; }
      }
      .ch1-meditate-inner { position: relative; z-index: 2; width: 100%; display: flex; flex-direction: column; align-items: center; }

      .ch1-incense-altar {
        position: relative; width: 220px; height: 196px; margin: 6px 0 4px;
        display: flex; flex-direction: column; align-items: center; justify-content: flex-start;
      }
      .ch1-incense-smoke {
        animation: ch1SmokeDrift 4.8s ease-in-out infinite;
        transform-origin: 110px 146px;
      }
      @keyframes ch1SmokeDrift {
        0%, 100% { transform: translateX(0) scaleY(1); opacity: 0.36; }
        50% { transform: translateX(4px) scaleY(1.06); opacity: 0.72; }
      }
      .ch1-med-ring-rot { transform-origin: 110px 84px; animation: ch1SlowSpin 38s linear infinite; }
      @keyframes ch1SlowSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

      .ch1-meditate-card {
        width: 100%; max-width: 900px;
        padding: 18px 26px 20px; text-align: left;
        background: linear-gradient(180deg, rgba(14,12,10,0.78), rgba(10,8,7,0.94));
        border: 1px solid rgba(207,169,104,0.28);
        border-top: 2px solid rgba(230,198,132,0.54);
        box-shadow: 0 22px 48px rgba(0,0,0,0.82);
      }
      .ch1-meditate-prompt {
        font-family: var(--kaiti); font-size: 20px; line-height: 1.5;
        color: #f8f0e2; text-align: center; margin-bottom: 14px;
        text-shadow: 0 2px 10px rgba(0,0,0,0.9);
      }
      /* 6 枚可视化国邦预判木牌 */
      .ch1-predict-slips {
        display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin-top: 6px;
      }
      .ch1-predict-slip {
        position: relative; padding: 9px 6px 8px; text-align: center; cursor: pointer;
        background: linear-gradient(180deg, rgba(44,32,21,0.86), rgba(22,16,11,0.94));
        border: 1px solid rgba(201,162,94,0.32); color: #dfd0b4;
        transition: all 0.18s;
      }
      .ch1-predict-slip:hover { border-color: #f0d290; transform: translateY(-2px); color: #fff6e0; }
      .ch1-predict-slip.is-picked {
        border-color: #f7dc9e; background: linear-gradient(180deg, rgba(124,42,30,0.76), rgba(48,22,16,0.95));
        color: #fff4dd; transform: translateY(-3px);
        box-shadow: 0 8px 18px rgba(0,0,0,0.68), 0 0 14px rgba(214,82,62,0.34);
      }
      .ch1-predict-tag {
        position: absolute; top: -7px; right: -4px;
        background: #a83226; color: #fff2df; font-family: var(--kaiti); font-size: 9.5px;
        padding: 0 4px; border: 1px solid rgba(255,228,196,0.5);
      }

      /* ================= 幕五：高精度古海图水墨五洲全图 + 散云 + 对比碑 ================= */
      .ch1-chart-frame {
        position: relative;
        background: radial-gradient(ellipse at 50% 48%, #211a12 0%, #120e0a 72%, #0a0806 100%);
        border: 1px solid rgba(201,162,94,0.38);
        padding: 14px 18px 16px; margin-bottom: 22px;
        box-shadow: 0 22px 48px rgba(0,0,0,0.82), inset 0 0 40px rgba(0,0,0,0.62);
      }
      .ch1-map-svg { width: 100%; height: auto; display: block; max-height: 455px; }
      .ch1-cloud-drift { animation: ch1CloudFloat 6.2s ease-in-out infinite alternate; }
      @keyframes ch1CloudFloat {
        0% { transform: translate(0, 0); }
        100% { transform: translate(6px, -3px); }
      }
      .ch1-dual-strip {
        display: grid; grid-template-columns: 1fr 1fr; gap: 10px;
        margin-top: 12px; padding: 10px 12px;
        background: rgba(10,8,6,0.68);
        border: 1px solid rgba(201,162,94,0.24);
      }
      .ch1-dual-col {
        display: flex; flex-direction: column; gap: 2px;
        font-family: var(--sans); font-size: 11.5px; color: var(--ink-3);
      }
      .ch1-dual-col strong { color: var(--gold-bright); font-size: 13px; }
      .ch1-pkg-digest {
        margin-top: 12px; padding: 12px 16px;
        background: linear-gradient(90deg, rgba(28,21,15,0.88), rgba(14,11,8,0.92));
        border: 1px solid rgba(201,162,94,0.28);
        border-left: 3px solid var(--gold);
        display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap;
      }
      .ch1-disperse-burst { animation: ch1CloudDisperse 1.1s ease-out forwards; pointer-events: none; }
      @keyframes ch1CloudDisperse {
        0% { opacity: 0.92; transform: scale(0.8); }
        100% { opacity: 0; transform: scale(2.1); }
      }
      .ch1-map-node { cursor: pointer; }
      .ch1-map-node:hover .ch1-node-halo { stroke-opacity: 1; stroke-width: 2; }

      .ch1-country-roster {
        display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px;
        margin-top: 12px; padding-top: 12px;
        border-top: 1px solid rgba(201,162,94,0.18);
      }
      .ch1-roster-item {
        padding: 7px 10px; background: rgba(14,11,9,0.78);
        border-left: 2.5px solid rgba(201,162,94,0.26);
        font-family: var(--sans); font-size: 11.5px; cursor: pointer; transition: background 0.16s, border-color 0.16s;
      }
      .ch1-roster-item:hover { background: rgba(34,26,18,0.88); }
      .ch1-roster-item.is-selected { outline: 1px solid rgba(230,198,132,0.52); background: rgba(42,31,19,0.72); }
      .ch1-roster-item.is-mine { border-left-color: var(--gold-bright); background: rgba(48,35,20,0.58); }
      .ch1-roster-item.is-verified { border-left-color: var(--jade); background: rgba(18,38,29,0.44); }
      .ch1-roster-item.is-locked-pkg { border-left-color: rgba(162,149,130,0.28); opacity: 0.72; }
      .ch1-ruler-btn:disabled { opacity: 0.62; cursor: not-allowed; }
      .ch1-lock-banner {
        margin-top: 8px; padding: 9px 12px;
        background: rgba(18,34,27,0.62); border-left: 2.5px solid #63967f;
        font-family: var(--sans); font-size: 12px; line-height: 1.58; color: #cce8da;
      }
      .sub-btn.is-scroll-locked { opacity: 0.54; }

      /* 暗漆鎏金水平对比碑 */
      .ch1-stele-panel {
        position: relative; padding: 20px 24px;
        background: linear-gradient(180deg, rgba(24,19,14,0.92), rgba(11,9,7,0.96));
        border: 1px solid rgba(201,162,94,0.30);
        border-top: 3px solid var(--gold);
        box-shadow: 0 18px 36px rgba(0,0,0,0.72);
      }
      .ch1-bar-list { display: flex; flex-direction: column; gap: 11px; margin: 14px 0 16px; }
      .ch1-bar-row { display: grid; grid-template-columns: 98px 1fr 64px; gap: 10px; align-items: center; font-family: var(--sans); font-size: 12.5px; }
      .ch1-bar-track {
        position: relative; height: 13px; background: rgba(255,255,255,0.06);
        border: 1px solid rgba(201,162,94,0.20); overflow: visible;
      }
      .ch1-bar-fill {
        height: 100%;
        background: linear-gradient(90deg, #7c6036, #c9a25e 75%, #e6c684);
        transition: width 0.45s cubic-bezier(0.22,1,0.36,1);
      }
      .ch1-bar-fill.is-china {
        background: linear-gradient(90deg, #8e2a20, #c84b3c 65%, #e6a868);
        box-shadow: 0 0 14px rgba(188,64,48,0.48);
      }
      .ch1-bar-fill.is-mine {
        background: linear-gradient(90deg, #9c7a40, #e6c684 70%, #fff0c8);
        box-shadow: 0 0 14px rgba(230,198,132,0.42);
      }
      .ch1-avg-tick {
        position: absolute; top: -4px; bottom: -4px; width: 1.5px; background: rgba(244,236,224,0.72);
      }
      .ch1-verdict-seal {
        display: inline-flex; align-items: center; justify-content: center;
        padding: 3px 10px; border: 1.5px solid #c63b2d; color: #f5b4ac;
        background: rgba(168,50,38,0.22); font-family: var(--kaiti); font-size: 13.5px;
        transform: rotate(-3deg);
      }

      /* ================= 幕六：五符入匣 + 钤印呈卷书匣 ================= */
      .ch1-casket-grid { display: grid; grid-template-columns: 0.92fr 1.08fr; gap: 28px; align-items: start; }

      .ch1-wood-casket {
        position: relative; padding: 22px 24px;
        background: linear-gradient(180deg, #211710 0%, #140e0a 56%, #0d0907 100%);
        border: 2px solid #6b502f;
        box-shadow:
          0 22px 46px rgba(0,0,0,0.86),
          inset 0 0 0 1px rgba(230,198,132,0.18),
          inset 0 12px 28px rgba(0,0,0,0.65);
      }
      .ch1-talisman-grid {
        display: grid; grid-template-columns: repeat(5, 1fr); gap: 9px; margin: 16px 0 18px;
      }
      .ch1-talisman-slot {
        position: relative; padding: 14px 6px 11px; text-align: center; cursor: pointer;
        border-radius: 3px;
        background: rgba(9,7,5,0.88);
        border: 1px dashed rgba(201,162,94,0.26);
        box-shadow: inset 0 4px 12px rgba(0,0,0,0.82);
        display: flex; flex-direction: column; align-items: center; gap: 7px;
        transition: all 0.22s;
      }
      .ch1-talisman-slot:hover { border-color: rgba(230,198,132,0.6); transform: translateY(-2px); }
      .ch1-talisman-slot.is-seated {
        border-style: solid; border-color: #e6c684;
        background: linear-gradient(180deg, rgba(84,60,30,0.72), rgba(32,23,13,0.95));
        box-shadow: 0 8px 20px rgba(0,0,0,0.65), 0 0 16px rgba(230,198,132,0.24), inset 0 1px 0 rgba(255,240,196,0.34);
      }
      .ch1-talisman-title { font-family: var(--kaiti); font-size: 15px; letter-spacing: 0.08em; color: var(--ink-3); }
      .ch1-talisman-slot.is-seated .ch1-talisman-title { color: #fff2cf; }
      .ch1-talisman-state { font-family: var(--sans); font-size: 10.5px; color: var(--muted); }
      .ch1-talisman-slot.is-seated .ch1-talisman-state { color: #9ad2b8; }

      .ch1-weight-bar {
        display: flex; height: 10px; border: 1px solid rgba(201,162,94,0.34); overflow: hidden; margin: 10px 0 6px;
      }
      .ch1-wb-self { width: 20%; background: linear-gradient(90deg, #9c793d, #e6c684); }
      .ch1-wb-dual { width: 60%; background: repeating-linear-gradient(-45deg, rgba(99,150,127,0.32), rgba(99,150,127,0.32) 6px, rgba(20,28,24,0.7) 6px, rgba(20,28,24,0.7) 12px); }
      .ch1-wb-ai   { width: 20%; background: repeating-linear-gradient(-45deg, rgba(201,162,94,0.24), rgba(201,162,94,0.24) 6px, rgba(22,18,14,0.75) 6px, rgba(22,18,14,0.75) 12px); }

      /* 右案：呈卷书匣 + 系附卷轴槽 + 星阶标尺 + 朱砂大印 */
      .ch1-submit-casket {
        position: relative; padding: 22px 26px;
        background: linear-gradient(180deg, rgba(28,22,16,0.92), rgba(14,11,8,0.94));
        border: 1px solid rgba(201,162,94,0.34);
        border-top: 3px solid var(--gold);
        box-shadow: 0 22px 46px rgba(0,0,0,0.82);
      }
      .ch1-scroll-cradle {
        padding: 13px 16px;
        background: rgba(12,10,8,0.76);
        border: 1px dashed rgba(201,162,94,0.42);
        display: flex; flex-direction: column; gap: 10px;
      }
      .ch1-tied-scroll {
        display: flex; align-items: center; justify-content: space-between; gap: 12px;
        padding: 9px 14px;
        background: linear-gradient(90deg, rgba(44,32,20,0.82), rgba(20,34,27,0.68));
        border: 1px solid rgba(230,198,132,0.46);
      }
      .ch1-ruler-tiers { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 6px; }
      .ch1-ruler-btn {
        padding: 8px 10px; text-align: center; cursor: pointer;
        background: rgba(15,12,9,0.86); border: 1px solid rgba(201,162,94,0.26);
        color: var(--ink-3); font-family: var(--kaiti); font-size: 15px; transition: all 0.16s;
      }
      .ch1-ruler-btn.active {
        border-color: var(--gold-bright); color: #fff2cf;
        background: linear-gradient(180deg, rgba(72,52,28,0.74), rgba(26,18,12,0.92));
      }
      .ch1-great-seal-btn {
        position: relative; display: inline-flex; align-items: center; gap: 10px;
        padding: 11px 30px; cursor: pointer;
        background: linear-gradient(180deg, #b6392c 0%, #8e271d 100%);
        border: 1.5px solid #e6c684; color: #fff3dc;
        font-family: var(--kaiti); font-size: 21px; font-weight: 700; letter-spacing: 0.2em;
        box-shadow: 0 12px 28px rgba(130,26,18,0.58), inset 0 1px 0 rgba(255,232,204,0.34);
        transition: transform 0.16s, filter 0.16s, box-shadow 0.16s;
      }
      .ch1-great-seal-btn:hover { transform: translateY(-2px); filter: brightness(1.08); box-shadow: 0 16px 34px rgba(158,36,26,0.72); }

      /* ================= 幕七：双木轴横向展开互动长卷 ================= */
      .ch1-handscroll-wrap {
        position: relative; display: flex; align-items: stretch;
        margin: 0 auto 24px; max-width: 1260px;
        filter: drop-shadow(0 26px 48px rgba(0,0,0,0.88));
      }
      .ch1-handscroll-wrap.is-unrolling .ch1-handscroll-body {
        animation: ch1ScrollUnroll 0.9s cubic-bezier(0.22, 1, 0.36, 1);
      }
      @keyframes ch1ScrollUnroll {
        0% { transform: scaleX(0.18); opacity: 0.3; }
        100% { transform: scaleX(1); opacity: 1; }
      }
      .ch1-roller {
        width: 30px; flex-shrink: 0; position: relative; z-index: 3;
        background: linear-gradient(90deg, #21130b 0%, #5e3b22 36%, #7d5333 54%, #3c2414 84%, #180d07 100%);
        border-top: 10px solid #d5b26e;
        border-bottom: 10px solid #d5b26e;
        border-radius: 5px;
        box-shadow: inset 0 0 10px rgba(0,0,0,0.65);
      }
      .ch1-roller::before, .ch1-roller::after {
        content: ""; position: absolute; left: 3px; right: 3px; height: 14px;
        background: linear-gradient(90deg, #6f5129, #f2d594 50%, #6f5129);
        border-radius: 3px;
      }
      .ch1-roller::before { top: -18px; }
      .ch1-roller::after  { bottom: -18px; }

      .ch1-handscroll-body {
        flex: 1; position: relative; overflow: hidden;
        border-top: 8px solid #3c2d1e; border-bottom: 8px solid #3c2d1e;
        box-shadow: inset 0 0 0 1px rgba(230,198,132,0.44);
        transform-origin: center center;
      }
      .ch1-scroll-img {
        width: 100%; height: 320px; object-fit: cover; display: block;
        filter: brightness(0.84) contrast(1.06);
      }
      .ch1-scroll-overlay {
        position: absolute; inset: 0;
        background: linear-gradient(180deg, rgba(10,8,6,0.18) 0%, rgba(10,8,6,0.52) 48%, rgba(10,8,6,0.95) 100%);
        display: flex; flex-direction: column; justify-content: flex-end; padding: 26px 36px;
      }
      .ch1-big-cinnabar-seal {
        width: 82px; height: 82px; border-radius: 50%; flex-shrink: 0;
        border: 2.5px solid #d44234; color: #f6c2ba;
        background: radial-gradient(circle, rgba(168,50,38,0.42), rgba(112,24,18,0.72));
        box-shadow: inset 0 0 0 3px rgba(246,194,186,0.22), 0 8px 24px rgba(142,28,20,0.62);
        font-family: var(--kaiti); font-size: 21px; line-height: 1.1; font-weight: 700;
        display: flex; align-items: center; justify-content: center; text-align: center;
        transform: rotate(-10deg);
      }

      /* 五境回溯印记轴 */
      .ch1-seal-axis {
        position: relative; display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px;
        margin: 14px 0 18px;
      }
      .ch1-seal-axis::before {
        content: ""; position: absolute; left: 8%; right: 8%; top: 27px; height: 1.5px;
        background: linear-gradient(90deg, rgba(201,162,94,0.2), rgba(230,198,132,0.55), rgba(201,162,94,0.2));
        z-index: 0;
      }
      .ch1-axis-btn {
        position: relative; z-index: 1; background: none; border: none; cursor: pointer;
        display: flex; flex-direction: column; align-items: center; gap: 7px; padding: 4px;
        color: var(--ink-3); transition: color 0.18s, transform 0.18s;
      }
      .ch1-axis-btn:hover { color: var(--ink); transform: translateY(-2px); }
      .ch1-axis-medallion {
        width: 48px; height: 48px; border-radius: 50%;
        background: radial-gradient(circle, #281e15, #120d09);
        border: 1.5px solid rgba(201,162,94,0.44);
        font-family: var(--kaiti); font-size: 16px; color: var(--gold-soft);
        display: flex; align-items: center; justify-content: center;
        transition: all 0.2s;
      }
      .ch1-axis-btn.active .ch1-axis-medallion {
        border-color: #f7dc9e; color: #fff4d8;
        background: radial-gradient(circle, #9a2f24, #4e1711);
        box-shadow: 0 0 20px rgba(212,68,52,0.52), 0 0 0 3px rgba(230,198,132,0.22);
      }
      .ch1-axis-btn.active { color: var(--gold-bright); }

      /* 通用精简辅助 */
      .ch1-field label {
        display: block; font-family: var(--sans); font-size: 11.8px;
        color: var(--gold-soft); margin-bottom: 4px; letter-spacing: 0.04em;
      }
      .ch1-select {
        width: 100%; background: rgba(12,10,8,0.86); color: var(--ink);
        border: none; border-bottom: 1px solid rgba(207,169,104,0.34);
        padding: 7px 9px; font-size: 12.8px; font-family: var(--sans);
      }
      .ch1-select:focus { outline: none; border-color: var(--gold-bright); }

      body.reduced-ink-motion .ch1-book-spread,
      body.reduced-ink-motion .ch1-tube-svg,
      body.reduced-ink-motion .ch1-cinnabar-chop,
      body.reduced-ink-motion .ch1-flake,
      body.reduced-ink-motion .ch1-incense-smoke,
      body.reduced-ink-motion .ch1-med-ring-rot,
      body.reduced-ink-motion .ch1-cloud-drift,
      body.reduced-ink-motion .ch1-handscroll-body { animation: none !important; transition: none !important; }

      @media (max-width: 1180px) {
        .ch1-book-spread { grid-template-columns: 1fr; }
        .ch1-book-spine { display: none; }
        .ch1-work-grid, .ch1-casket-grid, .ch1-dual-strip { grid-template-columns: 1fr; }
        .ch1-country-roster { grid-template-columns: repeat(3, 1fr); }
        .ch1-predict-slips { grid-template-columns: repeat(3, 1fr); }
        .ch1-talisman-grid { grid-template-columns: repeat(3, 1fr); }
        .ch1-meditate-stage { margin: 0; padding: 18px 18px 24px; }
      }
    `;
    document.head.appendChild(style);
  }

  /* ==================== 核心交互动作 ==================== */

  function previewBriefRealm(realmKey) {
    sfx('playNavClick');
    ch1.briefPreviewRealm = realmKey;
    renderProject();
  }

  function goStep(stepId) {
    if (!STEPS.some(s => s.id === stepId)) stepId = 'brief';

    // 修复 1：未正式钤印呈卷前，严禁进入终幕通关画卷或触发通关祝词/卷二跳转
    if (stepId === 'scroll' && !ch1.submission.submitted) {
      sfx('playSeal');
      if (typeof global.toast === 'function') {
        global.toast('终幕画卷尚未启封', '请先完成前面环节并在「五 · 个人提交」完成钤印呈卷后，方可启封通关长卷与前往卷二。');
      }
      return;
    }

    // 修复 3：除入章任务书外，必须由学生在古籍第二摊主动抽签/选牌领国，绝不自动替学生领签
    if (stepId !== 'brief' && !ch1.drawnCountryId) {
      sfx('playSeal');
      ch1.step = 'brief';
      ch1.bookSpread = 2;
      ch1.bookFlipDir = 'next';
      if (global.state) global.state.projTab = 'brief';
      if (typeof global.toast === 'function') {
        global.toast('请先抽签领取个人国牌', '已为你翻至古籍第二摊，请点击「摇筒抽签」或轻点国邦木牌正式领国后再进入后续环节。');
      }
      renderProject();
      return;
    }

    sfx('playScrollTurn');
    ch1.step = stepId;
    ch1.scrollFreshUnroll = (stepId === 'scroll');
    if (global.state) global.state.projTab = stepId;
    window.scrollTo({ top: 0, behavior: 'instant' });
    renderProject();
  }

  function flipBook(spreadNo) {
    const next = spreadNo === 2 ? 2 : 1;
    if (next === ch1.bookSpread) return;
    sfx('playScrollTurn');
    ch1.bookFlipDir = next > ch1.bookSpread ? 'next' : 'prev';
    ch1.bookSpread = next;
    renderProject();
  }

  function drawCountry(explicitId) {
    sfx('playConfirm');
    let nextId = explicitId;
    if (!nextId) {
      const pool = DEMO_COUNTRIES.filter(c => c.id !== ch1.drawnCountryId);
      const pick = pool[Math.floor(Math.random() * pool.length)] || DEMO_COUNTRIES[0];
      nextId = pick.id;
    }
    ch1.bookSpread = 2;
    ch1.bookFlipDir = '';
    ch1.tubeShaking = true;
    ch1.drawnCountryId = nextId;
    const c = getCountry(nextId);
    seedDefaultVerifyForCountry(c);
    if (typeof global.toast === 'function') {
      global.toast(`签筒落签 · 个人领国：${c.name}`, `已启封「${c.name}」原始演示报告摘录，全程个人独立推进。`);
    }
    renderProject();
    setTimeout(() => { ch1.tubeShaking = false; }, 600);
  }

  /* ---- Step 1: 译云 ---- */
  function selectExcerpt(pid) {
    sfx('playNavClick');
    ch1.activeExcerptId = pid;
    renderProject();
  }

  function invokeOldMonkeyTranslate(kind) {
    if (isMeditationNoAiLocked()) {
      sfx('playSeal');
      if (typeof global.toast === 'function') {
        global.toast('打坐（禁字诀）无 AI 环节 · 封禁中', '300 秒无 AI 独立思考尚未结束，切页或返回前步不可解除封禁。');
      }
      return;
    }
    const c = getDrawnCountry();
    if (!c) { goStep('brief'); return; }
    sfx('playScrollTurn');
    ch1.aiCallCount += 1;

    let title = '';
    let content = '';
    let focusPid = ch1.activeExcerptId;
    let logNote = '';

    if (kind === 'translate') {
      ch1.cloudsCleared = true;
      title = '老猴子 · 拨云译文（松烟已散，不代写结论）';
      focusPid = 'P1';
      content = `左侧古卷云雾已向两侧散开，展开 ${c.name}（演示摘录）P1–P3 中文译注。请亲自核对年份（${c.year}）与原始亡数，并在下方四枚验核符片上落印确认。`;
      logNote = `卷一译云：拨云翻译 ${c.name} 演示报告关键段落（留痕）`;
    } else if (kind === 'terms') {
      ch1.cloudsCleared = true;
      title = '老猴子 · 释义统计口径与专业术语';
      focusPid = 'P1';
      content = c.terms.map(t => `· <strong>${esc(t.term)}</strong>：${esc(t.explain)}`).join('<br/>');
      logNote = `卷一译云：解释 ${c.name} 报告统计口径与专业术语（留痕）`;
    } else {
      ch1.cloudsCleared = true;
      ch1.numbersHighlighted = true;
      title = '老猴子 · 鎏金定位目标年份关键数字';
      focusPid = 'P2';
      content = `已在左卷 <strong>[P2 · 原始伤亡]</strong> 鎏金高亮：演示年份 <strong>${c.year}</strong>、死亡人数 <strong>${c.rawDeaths.toLocaleString()}</strong>${c.rawDeaths24h ? `（24h 表注 ${c.rawDeaths24h.toLocaleString()}）` : ''}、常住人口分母 <strong>${c.populationWan.toLocaleString()} 万人</strong>。为守人机边界，老猴子不代填符片。`;
      logNote = `卷一译云：定位 ${c.name} 目标年份原始统计数字（留痕）`;
    }

    ch1.activeExcerptId = focusPid;
    ch1.aiTranslateReplies.unshift({ time: nowHM(), kind, title, content });

    if (global.state && Array.isArray(global.state.aiLogs)) {
      global.state.aiLogs.unshift({
        time: nowHM(), tool: 'DeepSeek 思辨推演', chapter: '卷一', status: '成功', note: logNote
      });
    }
    const ds = global.D && global.D.tools && global.D.tools.find(x => x.id === 'deepseek');
    if (ds) ds.quotaUsed += 1;

    renderProject();
  }

  function recordVerifyEdit(field, value) {
    ch1.verify[field] = value;
    const labels = {
      year: '年份符', rawDeaths: '亡数符', period: '口径符', defNote: '分母符', manualRemark: '人工核对札记'
    };
    const trimmed = String(value || '').trim();
    if (!trimmed) return;
    const label = labels[field] || field;
    const existing = ch1.verifyLogs[0];
    if (existing && existing.field === field) {
      existing.value = trimmed.slice(0, 32);
      existing.time = nowHM();
    } else {
      ch1.verifyLogs.unshift({ field, label, value: trimmed.slice(0, 32), time: nowHM() });
    }
    const counter = document.getElementById('ch1VerifyTraceCounter');
    if (counter) {
      const stampedCnt = Object.values(ch1.stampedSlips).filter(Boolean).length;
      counter.textContent = `已落印 ${stampedCnt}/4 符 · 人工核对 ${ch1.verifyLogs.length} 条 · AI 译云 ${ch1.aiCallCount} 次`;
    }
  }

  function stampSlip(key) {
    const c = getDrawnCountry();
    if (!c) return;
    // 若该符尚未填写，落印时自动提示或以原文值补齐并提示核对
    if (key === 'year' && !ch1.verify.year.trim()) ch1.verify.year = String(c.year);
    if (key === 'rawDeaths' && !ch1.verify.rawDeaths.trim()) ch1.verify.rawDeaths = String(c.rawDeaths);
    if (key === 'period' && !ch1.verify.period.trim()) ch1.verify.period = c.rawPeriod;
    if (key === 'defNote' && !ch1.verify.defNote.trim()) ch1.verify.defNote = `${c.populationWan.toLocaleString()} 万常住人口（${c.rawPeriod}）`;

    sfx('playConfirm');
    ch1.stampedSlips[key] = true;
    ch1.freshStampKey = key;
    const names = { year: '年份符', rawDeaths: '亡数符', period: '口径符', defNote: '分母符' };
    ch1.verifyLogs.unshift({
      field: `stamp_${key}`,
      label: `朱砂落印 · ${names[key] || key}`,
      value: String(ch1.verify[key] || '').slice(0, 28),
      time: nowHM()
    });
    if (!ch1.verify.manualRemark.trim() && Object.values(ch1.stampedSlips).every(Boolean)) {
      ch1.verify.manualRemark = `已逐段核对 ${c.name} 演示报告 [P1/P2]，四符俱核（${ch1.verify.year} 年 / ${ch1.verify.rawDeaths} 人 / ${ch1.verify.period}）。`;
    }
    renderProject();
  }

  function quickFillExcerptToVerify() {
    const c = getDrawnCountry();
    if (!c) return;
    sfx('playConfirm');
    ch1.cloudsCleared = true;
    ch1.numbersHighlighted = true;
    ch1.verify.year = String(c.year);
    ch1.verify.rawDeaths = String(c.rawDeaths);
    ch1.verify.period = c.rawPeriod;
    ch1.verify.defNote = c.defSummary;
    if (!ch1.verify.manualRemark) {
      ch1.verify.manualRemark = `已逐段核对 ${c.name} 演示报告 [P1/P2] 原文，确认年份 ${c.year}、原始死亡人数 ${c.rawDeaths} 及人口暴露分母来源。`;
    }
    ch1.stampedSlips = { year: true, rawDeaths: true, period: true, defNote: true };
    ch1.freshStampKey = 'all';
    ch1.verifyLogs.unshift({
      field: 'batch',
      label: '四符齐核落印',
      value: `${c.year} 年 / ${c.rawDeaths} 人 / ${c.rawPeriod}`,
      time: nowHM()
    });
    renderProject();
  }

  function saveTranslateAndNext() {
    const y = (ch1.verify.year || '').trim();
    const d = (ch1.verify.rawDeaths || '').trim();
    const def = (ch1.verify.defNote || '').trim();
    const rm = (ch1.verify.manualRemark || '').trim();
    const stampedCnt = Object.values(ch1.stampedSlips).filter(Boolean).length;
    if (!y || !d || !def || !rm || stampedCnt < 4) {
      sfx('playSeal');
      if (typeof global.toast === 'function') {
        global.toast('尚有验核符片未落印', '请核对年份、亡数、口径、分母四枚符片并盖下「已核」朱砂印，补写核对札记后入下一境。');
      }
      return;
    }
    ch1.translateSaved = true;
    sfx('playConfirm');
    if (typeof global.toast === 'function') {
      global.toast('四符已核 · 译云留痕归档', '进入第二步「归一」，以青铜古天平校准跨国可比口径。');
    }
    ch1.step = 'normalize';
    if (global.state) global.state.projTab = 'normalize';
    window.scrollTo({ top: 0, behavior: 'instant' });
    renderProject();
  }

  /* ---- Step 2: 归一（青铜古天平） ---- */
  function setNormMetric(metric) {
    sfx('playNavClick');
    ch1.norm.metric = metric;
    if (metric === 'per100k') ch1.norm.denominator = 'population';
    else if (metric === 'per10kveh') ch1.norm.denominator = 'vehicles';
    else ch1.norm.denominator = 'vkm';
    renderProject();
  }

  function setNormField(field, val) {
    ch1.norm[field] = val;
    if (field === 'denominator') {
      sfx('playNavClick');
      renderProject();
    }
  }

  function toggleNormScaffold() {
    if (isMeditationNoAiLocked()) {
      sfx('playSeal');
      if (typeof global.toast === 'function') global.toast('打坐（禁字诀）无 AI 环节 · 封禁中', '无 AI 独立思考期间无法向老猴子请教。');
      return;
    }
    sfx('playScrollTurn');
    ch1.normScaffoldShown = !ch1.normScaffoldShown;
    if (ch1.normScaffoldShown && global.state && Array.isArray(global.state.aiLogs)) {
      const c = getDrawnCountry();
      if (c) {
        global.state.aiLogs.unshift({
          time: nowHM(), tool: 'DeepSeek 思辨推演', chapter: '卷一', status: '成功',
          note: `卷一归一：请教 ${c.name} 人口/车量/里程三类暴露分母定义与公式脚手架`
        });
      }
    }
    renderProject();
  }

  function checkNormalization() {
    const c = getDrawnCountry();
    if (!c) return;
    const num = parseFloat(ch1.norm.value);
    if (!Number.isFinite(num) || num <= 0) {
      sfx('playSeal');
      ch1.scaleTiltDeg = -13;
      ch1.normDiagnostic = {
        tone: 'amber',
        title: '右盘尚空 · 请先输入换算数值再落砝',
        detail: '请依据原始死亡人数与所选暴露分母手算后填入（答错仅作过程记录，绝不锁死推进）。'
      };
      renderProject();
      return;
    }

    let expected = c.demoRatePer100k;
    let unit = '人 / 10 万人';
    let tone = 'jade';
    let title = '';
    let detail = '';
    let nextTilt = 0;

    if (ch1.norm.metric === 'per100mvkm' || ch1.norm.denominator === 'vkm') {
      tone = 'amber';
      nextTilt = -8;
      title = '分母缺项 · 天平偏斜提示（已保留原单位，不阻塞推进）';
      detail = `当前 ${c.name} 演示报告未提供行驶车公里分母，系统将保留你填入的「${num} 人 / 亿车公里」，并在跨国拼图另列「每 10 万人统一参考口径（${c.demoRatePer100k}）」供横向对照。`;
    } else if (ch1.norm.metric === 'per10kveh' || ch1.norm.denominator === 'vehicles') {
      expected = c.demoRatePer10kVeh;
      unit = '人 / 万辆车';
      const relErr = Math.abs(num - expected) / Math.max(0.01, expected);
      nextTilt = relErr <= 0.12 ? -4 : (num > expected ? 7 : -7);
      if (relErr <= 0.12) {
        tone = 'amber';
        title = `每万辆车换算接近（约 ${expected} ${unit}）· 已保留原单位并另列每 10 万人参考口径`;
        detail = `计算无误！系统将忠实保留你的原单位「${num} ${unit}」（不误标为每 10 万人）；跨国拼图另列每 10 万人统一参考口径（${c.demoRatePer100k}）用于横向对照。`;
      } else {
        tone = 'amber';
        title = '天平偏斜 · 换算量级偏差提示（绝不卡关）';
        detail = `演示估算 ${c.rawDeaths} ÷ ${c.vehiclesWan}（万辆）≈ ${expected} ${unit}，与填入值 ${num} ${unit} 有偏差。答错仅记入过程轨迹，不影响步入下一境。`;
      }
    } else {
      const relErr = Math.abs(num - expected) / Math.max(0.01, expected);
      if (relErr <= 0.08) {
        tone = 'jade';
        nextTilt = 0;
        title = `天平归零 · 口径校准通过（约 ${expected} ${unit}）`;
        detail = `玉砝落定！你以常住人口（${c.populationWan.toLocaleString()} 万人）为分母消除了百倍体量差：${c.rawDeaths} ÷ ${(c.populationWan / 10).toFixed(1)} ≈ ${expected} ${unit}。`;
      } else {
        tone = 'amber';
        nextTilt = num > expected ? 6.5 : -6.5;
        title = '天平微斜 · 换算偏差温和诊断（已留痕，绝不卡关）';
        detail = `填入 ${num} ${unit} 与演示参考值（${c.rawDeaths} ÷ ${(c.populationWan / 10).toFixed(1)} 十万人 ≈ ${expected} ${unit}）偏差超 8%，常见原因为「万人/十万人」小数点错位。可修正后再校，亦可带此记录直接前往打坐。`;
      }
    }

    sfx(tone === 'jade' ? 'playConfirm' : 'playScrollTurn');
    ch1.scaleTiltDeg = nextTilt;
    ch1.normDiagnostic = { tone, title, detail };
    const uMeta = getNormUnitMeta(ch1.norm.metric);
    ch1.normAttempts.unshift({
      time: nowHM(),
      metric: uMeta.name,
      unit: uMeta.shortUnit,
      value: num,
      outcome: tone === 'jade' ? '天平归零' : '微斜留痕（允许继续）'
    });
    renderProject();
  }

  function saveNormalizeAndNext() {
    const val = (ch1.norm.value || '').trim();
    const rat = (ch1.norm.rationale || '').trim();
    if (!val || !rat) {
      sfx('playSeal');
      if (typeof global.toast === 'function') {
        global.toast('请补全换算值与转换依据', '填写可比数值与依据后即可步入「打坐 5 分钟」（绝不要求答对才放行）。');
      }
      return;
    }
    ch1.normalizeSaved = true;
    sfx('playConfirm');
    if (typeof global.toast === 'function') {
      global.toast('归一尺标已留档', '步入第三境「打坐 5 分钟」，准备焚香入定、屏退 AI 独立思辨。');
    }
    ch1.step = 'meditate';
    if (global.state) global.state.projTab = 'meditate';
    window.scrollTo({ top: 0, behavior: 'instant' });
    renderProject();
  }

  /* ---- Step 3: 打坐 5 分钟（300 秒无 AI 封禁联动） ---- */
  function startMeditation() {
    if (ch1.meditate.status === 'running') return;
    sfx('playSeal');
    ch1.meditate.status = 'running';
    ch1.meditate.leftSec = ch1.meditate.totalSec;
    ch1.meditate.startedAt = nowHM();
    ch1.meditate.usedDemoSkip = false;

    if (global.state) {
      global.state.noAiActive = true;
      global.state.noAiMode = 'ch1_meditate';
    }
    syncNoAiRibbon();
    if (typeof global.updateChrome === 'function') global.updateChrome();

    clearInterval(ch1.meditateTimerId);
    ch1.meditateTimerId = setInterval(() => {
      if (ch1.meditate.status !== 'running') {
        clearInterval(ch1.meditateTimerId);
        return;
      }
      ch1.meditate.leftSec = Math.max(0, ch1.meditate.leftSec - 1);
      syncMeditationDomTick();
      syncNoAiRibbon();
      if (ch1.meditate.leftSec === 0) {
        clearInterval(ch1.meditateTimerId);
        ch1.meditate.status = 'ready';
        sfx('playConfirm');
        if (typeof global.toast === 'function') {
          global.toast('一炷心香已尽（300 秒满）', '请完善独立作答与木牌预判后点击「落笔出定」。');
        }
        if (global.state && global.state.view === 'project' && global.state.activeChapterId === 1 && ch1.step === 'meditate') {
          renderProject();
        }
      }
    }, 1000);

    if (typeof global.toast === 'function') {
      global.toast('打坐（禁字诀）无 AI 环节已开启（05:00）', '打坐即禁字诀，300 秒内 DeepSeek 与老猴子严格封禁，切去「法器」页亦不解除。');
    }
    renderProject();
  }

  function simulateMeditationDone() {
    if (ch1.meditate.status !== 'running') return;
    sfx('playConfirm');
    clearInterval(ch1.meditateTimerId);
    ch1.meditate.leftSec = 0;
    ch1.meditate.status = 'ready';
    ch1.meditate.usedDemoSkip = true;
    syncNoAiRibbon();
    if (typeof global.toast === 'function') {
      global.toast('演示快捷：已模拟 300 秒静思已满', '真实课堂版由服务端计时校验，不可跳过；现在请落笔出定。');
    }
    renderProject();
  }

  function syncMeditationDomTick() {
    const clock = document.getElementById('ch1MedClock');
    if (clock) clock.textContent = formatMMSS(ch1.meditate.leftSec);
    const pct = 1 - ch1.meditate.leftSec / ch1.meditate.totalSec;
    const arc = document.getElementById('ch1MedArc');
    if (arc) {
      const C = 2 * Math.PI * 66;
      arc.setAttribute('stroke-dashoffset', String((C * (1 - pct)).toFixed(1)));
    }
    // 实时同步线香燃灰位置
    const stick = document.getElementById('ch1IncenseLive');
    const ember = document.getElementById('ch1IncenseEmber');
    const tipY = 132 + pct * 30; // 从 132 燃降至 162
    if (stick) stick.setAttribute('y1', tipY.toFixed(1));
    if (ember) ember.setAttribute('cy', tipY.toFixed(1));
    const btn = document.getElementById('ch1MedFinishBtn');
    if (btn && ch1.meditate.leftSec > 0) {
      btn.textContent = `落笔出定（尚余 ${formatMMSS(ch1.meditate.leftSec)}）`;
    }
  }

  function syncNoAiRibbon() {
    const ribbon = document.getElementById('noaiRibbon');
    if (!ribbon || !global.state) return;
    if (global.state.noAiActive && global.state.noAiMode === 'ch1_meditate') {
      const labelTime = ch1.meditate.leftSec > 0 ? formatMMSS(ch1.meditate.leftSec) : '00 : 00 · 待出定';
      ribbon.innerHTML = `
        <span class="seal-h">打坐 · 禁字诀</span>
        <span>打坐（禁字诀）无 AI 环节进行中 · DeepSeek 已跨页封禁</span>
        <span class="tabular" style="color:var(--gold-bright);font-weight:700;">${labelTime}</span>
        <button class="brush-ink-btn" style="padding:2px 14px;font-size:13px;" onclick="openProject(1,'meditate')">回到打坐</button>
      `;
    }
  }

  function setMeditateField(field, val) {
    ch1.meditate[field] = val;
    if (field === 'predictedCountryId') {
      sfx('playNavClick');
      renderProject();
    }
  }

  function completeMeditation() {
    if (ch1.meditate.status === 'idle') {
      sfx('playSeal');
      if (typeof global.toast === 'function') global.toast('请先点击「焚香入定（05:00）」', '打坐环节为本卷预设必做无 AI 节点。');
      return;
    }
    if (ch1.meditate.leftSec > 0) {
      sfx('playSeal');
      if (typeof global.toast === 'function') global.toast('静思时长尚未满 300 秒', '请静心完成 5 分钟思考（或使用原型演示快捷按钮）。');
      return;
    }
    const f = (ch1.meditate.featuresText || '').trim();
    const pId = (ch1.meditate.predictedCountryId || '').trim();
    const pReason = (ch1.meditate.predictReason || '').trim();
    if (!f || !pId || !pReason) {
      sfx('playSeal');
      if (typeof global.toast === 'function') {
        global.toast('请完整写下三问独立思考', '需填写本国事故特点与成因、点选预判最高国木牌及理由。');
      }
      return;
    }

    clearInterval(ch1.meditateTimerId);
    ch1.meditate.status = 'completed';
    ch1.meditate.completedAt = nowHM();

    if (global.state) {
      global.state.noAiActive = false;
      global.state.noAiMode = 'jinzifa';
      global.state.meditationSubmitted = true;
    }
    const chData = global.D && global.D.chapters && global.D.chapters.find(x => x.id === 1);
    if (chData) {
      chData.noAiPassed = true;
      chData.doneMeditations = chData.requiredMeditations || 1;
    }

    if (typeof global.updateChrome === 'function') global.updateChrome();
    sfx('playConfirm');
    if (typeof global.toast === 'function') {
      global.toast('落笔出定 · 打坐（禁字诀）凭证已归档', 'AI 封禁已解除，教学包内其余 5 国对照资料已开放个人核验。');
    }
    ch1.step = 'puzzle';
    if (global.state) global.state.projTab = 'puzzle';
    window.scrollTo({ top: 0, behavior: 'instant' });
    renderProject();
  }

  /* ---- Step 4: 个人拼图（个人领国 + 教学包他国资料逐一核验散云 + 中国对照） ---- */
  function verifyCountryCloud(countryId) {
    const myC = getDrawnCountry();
    if (!myC) { goStep('brief'); return; }
    const targetC = getCountry(countryId);
    const isMine = targetC.id === myC.id;

    if (!isMine && ch1.meditate.status !== 'completed') {
      sfx('playSeal');
      if (typeof global.toast === 'function') {
        global.toast('教学包他国资料尚未解锁', '请先完成「三 · 打坐 5 分钟（禁字诀）」并提交独立判断，方可核验其余国家资料。');
      }
      return;
    }

    ch1.puzzle.selectedMapId = targetC.id;
    if (ch1.puzzle.verifiedCountryIds.includes(targetC.id)) {
      sfx('playNavClick');
      renderProject();
      return;
    }

    sfx('playConfirm');
    ch1.puzzle.verifiedCountryIds.push(targetC.id);
    ch1.puzzle.justDispersedId = targetC.id;
    const doneCnt = ch1.puzzle.verifiedCountryIds.length;
    if (typeof global.toast === 'function') {
      global.toast(
        isMine ? `云散星现 · 个人领国「${targetC.name}」已归位` : `核验散云 · 教学包「${targetC.name}」已入图`,
        doneCnt < DEMO_COUNTRIES.length
          ? `已完成 ${doneCnt} / ${DEMO_COUNTRIES.length} 国个人散云，请继续核验其余教学包国家或点亮东方神州。`
          : '六国已全部个人核验散云！请点亮东方「神州 · 中国」补充国内对照数据。'
      );
    }
    renderProject();
    setTimeout(() => { ch1.puzzle.justDispersedId = null; }, 1150);
  }

  function selectMapNode(id) {
    sfx('playNavClick');
    if (id === 'cn') {
      ch1.puzzle.selectedMapId = 'cn';
      if (!ch1.puzzle.chinaAdded) {
        const el = document.getElementById('ch1CnRate');
        if (el) el.focus();
        if (typeof global.toast === 'function') {
          global.toast('点亮「神州 · 中国」印位', '请在左下方神州云匣填入演示对比值或一键载入演示示例。');
        }
        return;
      }
      renderProject();
      return;
    }
    const myC = getDrawnCountry();
    if (!myC) { goStep('brief'); return; }
    ch1.puzzle.selectedMapId = id;
    if (id === myC.id && !ch1.puzzle.verifiedCountryIds.includes(id)) {
      verifyCountryCloud(id);
      return;
    }
    renderProject();
  }

  function toggleChinaHelper() {
    if (isMeditationNoAiLocked()) {
      sfx('playSeal');
      if (typeof global.toast === 'function') global.toast('打坐（禁字诀）无 AI 环节 · 封禁中', '请先完成打坐出定后再调用老猴子检索辅助。');
      return;
    }
    sfx('playScrollTurn');
    ch1.puzzle.chinaHelperShown = !ch1.puzzle.chinaHelperShown;
    if (ch1.puzzle.chinaHelperShown && global.state && Array.isArray(global.state.aiLogs)) {
      global.state.aiLogs.unshift({
        time: nowHM(), tool: 'DeepSeek 思辨推演', chapter: '卷一', status: '成功',
        note: '卷一拼图：检索中国道路交通安全对比数据演示参考与口径差异提示'
      });
    }
    renderProject();
  }

  function applyChinaDemoDraft() {
    sfx('playNavClick');
    ch1.puzzle.chinaYear = String(DEMO_CHINA_REF.year);
    ch1.puzzle.chinaRate = String(DEMO_CHINA_REF.demoRatePer100k);
    ch1.puzzle.chinaSource = DEMO_CHINA_REF.source;
    ch1.puzzle.chinaNote = '按演示占位数值对比，中国每 10 万人死亡率（4.32）显著低于演示池中的巴西（15.66）与美国（12.24），相较瑞典（2.17）、日本（2.54）仍有持续压降空间；且需注意 7 日与 30 日口径差异。';
    renderProject();
  }

  function setChinaField(field, val) {
    ch1.puzzle[field] = val;
  }

  function saveChinaComparison() {
    const rate = parseFloat(ch1.puzzle.chinaRate);
    const src = (ch1.puzzle.chinaSource || '').trim();
    const note = (ch1.puzzle.chinaNote || '').trim();
    if (!Number.isFinite(rate) || rate <= 0 || !src || !note) {
      sfx('playSeal');
      if (typeof global.toast === 'function') {
        global.toast('请补全中国对比云匣', '需填写统一口径死亡率演示值、数据来源与对比说明。');
      }
      return;
    }
    sfx('playConfirm');
    ch1.puzzle.chinaAdded = true;
    ch1.puzzle.selectedMapId = 'cn';
    if (typeof global.toast === 'function') {
      global.toast('神州点亮 · 五洲金线弧脉已连', '对比金石碑与打坐预判朱砂印已实时刷新。');
    }
    renderProject();
  }

  /* ---- Step 5: 个人成果提交（正式呈卷后自评同步锁定不可修改） ---- */
  function setSubField(field, val) {
    if (ch1.submission.submitted || (ch1.submission.selfLocked && field === 'selfReflection')) {
      sfx('playSeal');
      if (typeof global.toast === 'function') {
        global.toast('已正式呈卷 · 自评锁定不可修改', '正式提交后自评 20% 与归档内容已锁定为只读。');
      }
      renderProject();
      return;
    }
    ch1.submission[field] = val;
  }

  function setSelfBand(band) {
    if (ch1.submission.selfLocked || ch1.submission.submitted) {
      sfx('playSeal');
      if (typeof global.toast === 'function') {
        global.toast('自评已随交卷锁定', '正式呈卷后自评 20% 同步锁定，不可再修改。');
      }
      return;
    }
    sfx('playNavClick');
    ch1.submission.selfBand = band;
    renderProject();
  }

  function handleFileSelected(inputEl) {
    if (ch1.submission.submitted) return;
    const f = inputEl && inputEl.files && inputEl.files[0];
    if (!f) return;
    sfx('playConfirm');
    const kb = Math.max(1, Math.round(f.size / 1024));
    const sizeText = kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${kb} KB`;
    ch1.submission.attachment = { name: f.name, sizeText, isDemoFile: false };
    renderProject();
  }

  function attachDemoFile() {
    if (ch1.submission.submitted) return;
    sfx('playConfirm');
    const c = getDrawnCountry();
    if (!c) return;
    ch1.submission.attachment = {
      name: `卷一_五洲观澜_${c.name}与中国对比分析报告_演示附件.pdf`,
      sizeText: '1.42 MB · 演示卷轴',
      isDemoFile: true
    };
    renderProject();
  }

  function removeAttachment() {
    if (ch1.submission.submitted) return;
    sfx('playNavClick');
    ch1.submission.attachment = null;
    renderProject();
  }

  function submitPersonalWork() {
    if (ch1.submission.submitted) {
      goStep('scroll');
      return;
    }
    const checks = getProcessChecklist();
    const missingProc = checks.filter(x => !x.done);
    if (missingProc.length > 0) {
      sfx('playSeal');
      if (typeof global.toast === 'function') {
        global.toast('五符尚未齐匣', `尚缺：${missingProc.map(m => m.talisman).join('、')}，请点击空槽前往补齐。`);
      }
      return;
    }
    const sum = (ch1.submission.summary || '').trim();
    const ins = (ch1.submission.chinaInsight || '').trim();
    const ref = (ch1.submission.selfReflection || '').trim();
    if (!sum || !ins || !ref || !ch1.submission.attachment) {
      sfx('playSeal');
      if (typeof global.toast === 'function') {
        global.toast('呈卷书匣尚缺内容', '请补全核心结论、中外对比启示、自评反思并系附项目报告卷轴。');
      }
      return;
    }

    sfx('playConfirm');
    ch1.submission.submitted = true;
    ch1.submission.selfLocked = true;
    ch1.submission.submittedAt = nowHM();
    const verNo = (global.state && Array.isArray(global.state.submittedSnapshots))
      ? global.state.submittedSnapshots.length + 1
      : 1;
    ch1.submission.snapshotVer = `卷一成果快照 v${verNo}`;

    if (global.state && Array.isArray(global.state.submittedSnapshots)) {
      global.state.submittedSnapshots.unshift({
        ver: ch1.submission.snapshotVer,
        time: `今日 ${ch1.submission.submittedAt}`,
        chapter: '卷一',
        status: '已提交（自评已锁定 · 试跑班待配正式量表，不补算总分）'
      });
    }
    const chData = global.D && global.D.chapters && global.D.chapters.find(x => x.id === 1);
    if (chData) {
      chData.status = 'completed';
      chData.statusLabel = '已完成 · 成绩待评';
      chData.shrineBlossom = true;
      chData.score = {
        self: null,
        selfLocked: true,
        selfSubmitted: true,
        dualTeacherLead: null,
        dualTeacherIndustry: null,
        dualTeacher: null,
        ai: null,
        total: null,
        state: '待评价',
        pass: true,
        rubricPending: true
      };
    }

    if (typeof global.toast === 'function') {
      global.toast('钤印呈卷 · 自评 20% 已同步锁定', '五洲散云长卷已启封；正式量表待配置，试跑班不补算正式总分，不阻塞前往卷二。');
    }
    ch1.step = 'scroll';
    ch1.scrollFreshUnroll = true;
    if (global.state) global.state.projTab = 'scroll';
    window.scrollTo({ top: 0, behavior: 'instant' });
    renderProject();
  }

  function selectScrollNode(idx) {
    sfx('playNavClick', idx);
    ch1.scrollFocusIdx = idx;
    ch1.scrollFreshUnroll = false;
    renderProject();
  }

  function getProcessChecklist() {
    const c = getDrawnCountry();
    const dual = c ? getNormDualDisplay(c) : null;
    const verifiedCnt = ch1.puzzle.verifiedCountryIds.length;
    const allCountriesCleared = !!c && verifiedCnt >= DEMO_COUNTRIES.length;
    return [
      { id: 'brief', talisman: '领国符', short: '抽签领国', label: c ? `个人领国 · ${c.name}` : '待摇筒抽签', done: !!c },
      { id: 'translate', talisman: '译云印', short: '一·译云', label: `核对 ${ch1.verifyLogs.length} 条 · AI ${ch1.aiCallCount} 次`, done: ch1.translateSaved },
      { id: 'normalize', talisman: '归一尺', short: '二·归一', label: dual ? dual.userCompact : '待落砝校准', done: ch1.normalizeSaved },
      { id: 'meditate', talisman: '静思香', short: '三·打坐', label: ch1.meditate.status === 'completed' ? '300秒凭证落盘' : '待焚香入定', done: ch1.meditate.status === 'completed' },
      { id: 'puzzle', talisman: '散云图', short: '四·拼图', label: allCountriesCleared && ch1.puzzle.chinaAdded ? '六国散云+神州' : `已散云 ${verifiedCnt}/6 · ${ch1.puzzle.chinaAdded ? '神州已亮' : '待补中国'}`, done: allCountriesCleared && ch1.puzzle.chinaAdded }
    ];
  }

  /* ==================== 精致器物内联 SVG 工厂 ==================== */

  function svgRealmTotem(kind) {
    if (kind === 'translate') {
      return `<svg width="26" height="26" viewBox="0 0 32 32" fill="none" stroke="#e6c684" stroke-width="1.5" stroke-linecap="round">
        <path d="M5 19c0-3 2.5-5 5.5-5 .7-3 3.4-5 6.5-5 3.8 0 6.8 2.8 7 6.5 1.9.5 3 2 3 3.8 0 2.2-1.8 3.7-4 3.7H9c-2.2 0-4-1.6-4-4z" fill="rgba(230,198,132,0.12)"/>
        <path d="M12 16h8M12 20h5" stroke="#fff0c8" stroke-width="1.3"/>
      </svg>`;
    }
    if (kind === 'normalize') {
      return `<svg width="26" height="26" viewBox="0 0 32 32" fill="none" stroke="#e6c684" stroke-width="1.5" stroke-linecap="round">
        <line x1="16" y1="6" x2="16" y2="26"/>
        <line x1="7" y1="11" x2="25" y2="11"/>
        <path d="M7 11l-3 8h6l-3-8zM25 11l-3 8h6l-3-8z" fill="rgba(230,198,132,0.14)"/>
        <line x1="11" y1="26" x2="21" y2="26"/>
      </svg>`;
    }
    if (kind === 'meditate') {
      return `<svg width="26" height="26" viewBox="0 0 32 32" fill="none" stroke="#e6c684" stroke-width="1.5" stroke-linecap="round">
        <path d="M9 21h14l-2 5H11l-2-5z" fill="rgba(230,198,132,0.16)"/>
        <line x1="16" y1="11" x2="16" y2="21"/>
        <circle cx="16" cy="10" r="1.4" fill="#e85c4a" stroke="none"/>
        <path d="M16 8c0-2 2.5-2.5 2-4.5M14 9c-1.5-1.5-1-3 0-4.2" stroke="rgba(246,226,184,0.75)" stroke-width="1.2"/>
      </svg>`;
    }
    return `<svg width="26" height="26" viewBox="0 0 32 32" fill="none" stroke="#e6c684" stroke-width="1.5">
      <circle cx="16" cy="16" r="10" fill="rgba(230,198,132,0.10)"/>
      <polygon points="16,7 18.5,14 25,16 18.5,18 16,25 13.5,18 7,16 13.5,14" fill="rgba(230,198,132,0.28)" stroke="#f6dfa8" stroke-width="1.1"/>
      <circle cx="16" cy="16" r="2" fill="#c63b2d" stroke="none"/>
    </svg>`;
  }

  function svgDivinationTube(drawn) {
    return `
      <svg class="ch1-tube-svg ${ch1.tubeShaking ? 'is-shaking' : ''}" viewBox="0 0 130 150" aria-hidden="true">
        <defs>
          <linearGradient id="ch1BambooGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#352212"/>
            <stop offset="28%" stop-color="#6e4b28"/>
            <stop offset="52%" stop-color="#8b6236"/>
            <stop offset="82%" stop-color="#4e3319"/>
            <stop offset="100%" stop-color="#28180c"/>
          </linearGradient>
          <linearGradient id="ch1BronzeBand" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#6b4e24"/>
            <stop offset="45%" stop-color="#ebd091"/>
            <stop offset="100%" stop-color="#5d421d"/>
          </linearGradient>
        </defs>
        <!-- 签筒内探出的 6 支竹签 -->
        <g>
          <rect x="40" y="18" width="6" height="44" rx="2" fill="#c9a567" stroke="#4a3118" stroke-width="0.8" transform="rotate(-14 43 56)"/>
          <rect x="50" y="14" width="6" height="48" rx="2" fill="#d8b77a" stroke="#4a3118" stroke-width="0.8" transform="rotate(-7 53 56)"/>
          <rect x="61" y="${drawn ? 4 : 13}" width="8" height="${drawn ? 58 : 48}" rx="2" fill="${drawn ? '#f7dc98' : '#d2ad6d'}" stroke="${drawn ? '#a83226' : '#4a3118'}" stroke-width="1.1"/>
          ${drawn ? `<text x="65" y="25" text-anchor="middle" fill="#8f2419" font-family="STKaiti,serif" font-size="9.5" font-weight="700">${drawn.name.slice(0,1)}</text>` : ''}
          <rect x="74" y="15" width="6" height="46" rx="2" fill="#cfa96b" stroke="#4a3118" stroke-width="0.8" transform="rotate(8 77 56)"/>
          <rect x="84" y="20" width="6" height="42" rx="2" fill="#b99254" stroke="#4a3118" stroke-width="0.8" transform="rotate(15 87 56)"/>
        </g>
        <!-- 筒口暗椭圆 -->
        <ellipse cx="65" cy="56" rx="30" ry="8" fill="#1e130b" stroke="#b9904c" stroke-width="1.2"/>
        <!-- 竹节筒身 -->
        <path d="M35,56 L38,134 C38,141 92,141 92,134 L95,56 C95,62 35,62 35,56 Z" fill="url(#ch1BambooGrad)" stroke="#3c2614" stroke-width="1.2"/>
        <!-- 古铜箍环与竹节线 -->
        <path d="M36,74 Q65,80 94,74" fill="none" stroke="url(#ch1BronzeBand)" stroke-width="3.2"/>
        <path d="M37,118 Q65,124 93,118" fill="none" stroke="url(#ch1BronzeBand)" stroke-width="3.2"/>
        <!-- 筒身雕牌：五洲签 -->
        <rect x="52" y="83" width="26" height="30" rx="2" fill="#23160d" stroke="#d8b46e" stroke-width="1"/>
        <text x="65" y="96" text-anchor="middle" fill="#f3d696" font-family="STKaiti,serif" font-size="10.5">五洲</text>
        <text x="65" y="109" text-anchor="middle" fill="#d45242" font-family="STKaiti,serif" font-size="10.5">灵签</text>
        <!-- 案几投影 -->
        <ellipse cx="65" cy="142" rx="34" ry="5" fill="rgba(28,18,10,0.34)"/>
      </svg>`;
  }

  function svgBronzeScale(c, tiltDeg) {
    const compareC = c.id === 'in' ? getCountry('se') : getCountry('in');
    const metricLabel = ch1.norm.metric === 'per100k' ? '每10万人' : (ch1.norm.metric === 'per10kveh' ? '每万辆车' : '每亿车公里');
    const denomLabel = ch1.norm.denominator === 'population' ? '常住人口' : (ch1.norm.denominator === 'vehicles' ? '机动车量' : '里程(缺)');
    const rightVal = (ch1.norm.value || '').trim() ? `${ch1.norm.value}` : '待落砝';
    const isBalanced = ch1.normDiagnostic && ch1.normDiagnostic.tone === 'jade';
    const pointerAngle = Math.max(-24, Math.min(24, tiltDeg * 1.6));

    return `
      <svg class="ch1-scale-svg" viewBox="0 0 580 300" role="img" aria-label="青铜双盘口径校准天平">
        <defs>
          <linearGradient id="ch1BronzeMetal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#f2d594"/>
            <stop offset="45%" stop-color="#b68a46"/>
            <stop offset="100%" stop-color="#5e431e"/>
          </linearGradient>
          <linearGradient id="ch1PanGold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#d8b36c"/>
            <stop offset="100%" stop-color="#694c24"/>
          </linearGradient>
          <radialGradient id="ch1ScaleGlow" cx="50%" cy="38%" r="50%">
            <stop offset="0%" stop-color="${isBalanced ? '#63967f' : '#c9a25e'}" stop-opacity="0.26"/>
            <stop offset="100%" stop-color="#0c0a08" stop-opacity="0"/>
          </radialGradient>
        </defs>

        <!-- 中心气场晕光 -->
        <ellipse cx="290" cy="145" rx="220" ry="120" fill="url(#ch1ScaleGlow)"/>

        <!-- 顶部刻度平衡弧 -->
        <g transform="translate(290, 96)">
          <path d="M-66,-16 A70,70 0 0,1 66,-16" fill="none" stroke="rgba(201,162,94,0.34)" stroke-width="1.5"/>
          <line x1="0" y1="-54" x2="0" y2="-42" stroke="${isBalanced ? '#9ad2b8' : '#e6c684'}" stroke-width="2.2"/>
          <line x1="-34" y1="-44" x2="-30" y2="-35" stroke="rgba(201,162,94,0.45)" stroke-width="1.2"/>
          <line x1="34" y1="-44" x2="30" y2="-35" stroke="rgba(201,162,94,0.45)" stroke-width="1.2"/>
          <text x="0" y="-70" text-anchor="middle" fill="${isBalanced ? '#9ad2b8' : '#e6c684'}" font-family="STKaiti,serif" font-size="13.5">
            ${isBalanced ? '◆ 口径归零平衡 ◆' : (ch1.normDiagnostic ? '◇ 轻微偏斜 · 已留痕' : '◇ 绝对人数失衡')}
          </text>
          <text x="-74" y="-22" text-anchor="end" fill="rgba(214,180,118,0.52)" font-family="PingFang SC,sans-serif" font-size="10">体量失真</text>
          <text x="74" y="-22" text-anchor="start" fill="rgba(214,180,118,0.52)" font-family="PingFang SC,sans-serif" font-size="10">量级偏高</text>
        </g>

        <!-- 中央青铜雕花立柱与底座 -->
        <path d="M282,114 L298,114 L305,258 L275,258 Z" fill="url(#ch1BronzeMetal)" stroke="#3e2a12" stroke-width="1"/>
        <path d="M222,258 L358,258 L374,274 L206,274 Z" fill="url(#ch1BronzeMetal)" stroke="#3e2a12" stroke-width="1.2"/>
        <rect x="234" y="274" width="112" height="9" rx="2" fill="#2e2012" stroke="#8c6834" stroke-width="0.9"/>
        <text x="290" y="269" text-anchor="middle" fill="#1c1208" font-family="STKaiti,serif" font-size="11.5" font-weight="700" letter-spacing="4">归一衡尺</text>

        <!-- 动态摆动横梁与双盘 -->
        <g class="ch1-scale-beam-g" style="transform:rotate(${tiltDeg}deg);">
          <!-- 平衡指针 -->
          <polygon points="290,54 295,108 285,108" fill="${isBalanced ? '#9ad2b8' : '#e8c47a'}" style="transform-origin:290px 112px;"/>
          <!-- 雕花横梁 -->
          <path d="M110,112 C168,104 235,102 290,104 C345,102 412,104 470,112 C412,118 345,119 290,118 C235,119 168,118 110,112 Z" fill="url(#ch1BronzeMetal)" stroke="#3f2b14" stroke-width="1"/>
          <circle cx="290" cy="112" r="11" fill="#24180d" stroke="#f0d18d" stroke-width="2"/>
          <circle cx="290" cy="112" r="4" fill="${isBalanced ? '#9ad2b8' : '#c63b2d'}"/>
          <circle cx="118" cy="112" r="5" fill="#f0d18d"/>
          <circle cx="462" cy="112" r="5" fill="#f0d18d"/>

          <!-- 左盘：绝对死亡人数（保持水平垂挂） -->
          <g class="ch1-scale-pan-counter" style="transform-origin:118px 112px; transform:rotate(${-tiltDeg}deg);">
            <line x1="118" y1="115" x2="62" y2="196" stroke="rgba(226,192,126,0.72)" stroke-width="1.3"/>
            <line x1="118" y1="115" x2="174" y2="196" stroke="rgba(226,192,126,0.72)" stroke-width="1.3"/>
            <line x1="118" y1="115" x2="118" y2="196" stroke="rgba(226,192,126,0.42)" stroke-width="1" stroke-dasharray="3 3"/>
            <!-- 左盘重块：直观展示绝对人数反差 -->
            <rect x="74" y="152" width="88" height="44" rx="2" fill="rgba(28,19,14,0.92)" stroke="#b38849" stroke-width="1.1"/>
            <text x="118" y="168" text-anchor="middle" fill="#e6c684" font-family="PingFang SC,sans-serif" font-size="10.5">绝对亡数直比</text>
            <text x="118" y="182" text-anchor="middle" fill="#f5e7cf" font-family="PingFang SC,sans-serif" font-size="11.5" font-weight="600">${c.name} ${c.rawDeaths.toLocaleString()}</text>
            <text x="118" y="193" text-anchor="middle" fill="#e29a8f" font-family="PingFang SC,sans-serif" font-size="9.5">vs ${compareC.name} ${compareC.rawDeaths.toLocaleString()}</text>
            <!-- 青铜左托盘 -->
            <path d="M54,196 Q118,220 182,196 Z" fill="url(#ch1PanGold)" stroke="#442f16" stroke-width="1.2"/>
          </g>

          <!-- 右盘：学生校准的统一口径玉砝 -->
          <g class="ch1-scale-pan-counter" style="transform-origin:462px 112px; transform:rotate(${-tiltDeg}deg);">
            <line x1="462" y1="115" x2="406" y2="196" stroke="rgba(226,192,126,0.72)" stroke-width="1.3"/>
            <line x1="462" y1="115" x2="518" y2="196" stroke="rgba(226,192,126,0.72)" stroke-width="1.3"/>
            <line x1="462" y1="115" x2="462" y2="196" stroke="rgba(226,192,126,0.42)" stroke-width="1" stroke-dasharray="3 3"/>
            <!-- 右盘玉砝堆叠 -->
            <rect x="406" y="148" width="112" height="48" rx="2" fill="${isBalanced ? 'rgba(20,46,35,0.94)' : 'rgba(34,26,18,0.94)'}" stroke="${isBalanced ? '#9ad2b8' : '#e6c684'}" stroke-width="1.3"/>
            <text x="462" y="164" text-anchor="middle" fill="${isBalanced ? '#9ad2b8' : '#e6c684'}" font-family="PingFang SC,sans-serif" font-size="10">${metricLabel} · ${denomLabel}</text>
            <text x="462" y="185" text-anchor="middle" fill="#fff4d8" font-family="PingFang SC,sans-serif" font-size="15.5" font-weight="700">${esc(rightVal)}</text>
            <!-- 青铜右托盘 -->
            <path d="M398,196 Q462,220 526,196 Z" fill="url(#ch1PanGold)" stroke="#442f16" stroke-width="1.2"/>
          </g>
        </g>
      </svg>`;
  }

  function svgTalismanGlyph(id, seated) {
    const stroke = seated ? '#f7dfa6' : 'rgba(182,162,130,0.34)';
    if (id === 'brief') {
      return `<svg width="28" height="28" viewBox="0 0 32 32" fill="none" stroke="${stroke}" stroke-width="1.5">
        <rect x="9" y="5" width="14" height="22" rx="2"/><line x1="13" y1="11" x2="19" y2="11"/><line x1="13" y1="16" x2="19" y2="16"/><circle cx="16" cy="22" r="1.8"/>
      </svg>`;
    }
    if (id === 'translate') {
      return `<svg width="28" height="28" viewBox="0 0 32 32" fill="none" stroke="${stroke}" stroke-width="1.5">
        <rect x="7" y="7" width="18" height="18" rx="2"/><path d="M12 13h8M16 11v10M12 19h8"/>
      </svg>`;
    }
    if (id === 'normalize') {
      return `<svg width="28" height="28" viewBox="0 0 32 32" fill="none" stroke="${stroke}" stroke-width="1.5">
        <line x1="16" y1="6" x2="16" y2="26"/><line x1="7" y1="12" x2="25" y2="12"/><path d="M7 12l-2.5 7h5zM25 12l-2.5 7h5z"/>
      </svg>`;
    }
    if (id === 'meditate') {
      return `<svg width="28" height="28" viewBox="0 0 32 32" fill="none" stroke="${stroke}" stroke-width="1.5">
        <path d="M9 21h14l-2 5H11z"/><line x1="16" y1="11" x2="16" y2="21"/><path d="M16 9c0-2 2-2.5 1.8-4.2"/>
      </svg>`;
    }
    return `<svg width="28" height="28" viewBox="0 0 32 32" fill="none" stroke="${stroke}" stroke-width="1.5">
      <circle cx="16" cy="16" r="10"/><polygon points="16,8 18.5,14 24,16 18.5,18 16,24 13.5,18 8,16 13.5,14"/>
    </svg>`;
  }

  /* ==================== 七幕可视化场景渲染 ==================== */

  function renderBookmarkStrip(extraRight) {
    return `
      <div class="ch1-bookmark-strip">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="ch1-tag">演示数据 · 非真实官方统计（待配置真实教学报告）</span>
          <span>评分量表待配置 · 自评 20% + 双师 60% + AI 20%</span>
        </div>
        ${extraRight ? `<div style="color:var(--gold-soft);">${extraRight}</div>` : ''}
      </div>`;
  }

  /* ---- 1. 入章：真实摊开古籍线装书 + 签筒 ---- */
  function renderBrief() {
    const drawn = getDrawnCountry();
    const flipCls = ch1.bookFlipDir ? `flip-${ch1.bookFlipDir}` : '';
    const stitchHoles = `<div class="ch1-stitch-edge" aria-hidden="true">
      <span class="ch1-stitch-hole"></span><span class="ch1-stitch-hole"></span>
      <span class="ch1-stitch-hole"></span><span class="ch1-stitch-hole"></span>
    </div>`;

    const realmPreviews = {
      translate: {
        title: '第一境 · 一·译云',
        detail: '以个人所领国原始报告残卷展开学习：唤老猴子（DeepSeek）拨散松烟译文、释义术语、鎏金高亮核心数字，并在年份/亡数/口径/分母四枚验核符片亲手盖下「已核」朱砂印。'
      },
      normalize: {
        title: '第二境 · 二·归一',
        detail: '于青铜双盘古天平自选目标口径与暴露分母落砝校准；同时保留你的自选原单位数值并另列「每 10 万人统一参考口径」，容错温和诊断、绝不卡关。'
      },
      meditate: {
        title: '第三境 · 三·打坐五分（禁字诀）',
        detail: '开启 300 秒打坐（禁字诀）无 AI 环节，全站 DeepSeek 同步封禁（切去法器页不解除）；独立写下本国事故特点、成因并举牌预判最高国后出定。'
      },
      puzzle: {
        title: '第四境 · 四·个人拼图',
        detail: '出定后在水墨古海图归位本人领国，逐一核验教学包内其余 5 国资料并散云入图，点亮东方神州中国对照数据，立对比金石碑检视预判。'
      }
    };
    const activePreview = realmPreviews[ch1.briefPreviewRealm] || realmPreviews.translate;

    const spread1Html = `
      <div class="ch1-book-page is-left">
        <div>
          <div class="ch1-book-head-row">
            <div>
              <div class="ch1-book-kicker">第一回 · 根器「眼看喜」 · 个人独立古籍任务书</div>
              <h2 class="ch1-book-title">全球道路交通安全蓝图</h2>
            </div>
            <span class="seal-v" style="font-size:12px;padding:5px 4px;">第一回</span>
          </div>

          <div class="ch1-book-poem">
            「观五洲之局，方知己身之位。」<br/>
            以个人领一国交通统计卷宗，借老猴子拨云译文而不代判，立青铜衡尺归一口径，焚香打坐五分以明己见，终在古海图独立核验教学包各国、散云拼合五洲并对照神州。
          </div>

          <div class="ch1-book-contracts">
            <div class="ch1-contract-item">
              <span class="ch1-contract-seal">全程个人</span>
              <span>从抽签领国、译云归一、300 秒无 AI 打坐、个人核验拼图到报告呈卷，<strong>全程个人独立推进</strong>，个人账号与过程留痕独立隔离。</span>
            </div>
            <div class="ch1-contract-item">
              <span class="ch1-contract-seal">打坐禁字</span>
              <span>本卷无前置小测，直接开放 DeepSeek 译云协作；打坐即禁字诀，进入 300 秒打坐后全站 AI 封禁且切页不解除。</span>
            </div>
            <div class="ch1-contract-item">
              <span class="ch1-contract-seal">三主异步</span>
              <span>自评 20%（交卷锁定）+ 双师 60%（双席取均值）+ AI 20%（自动计入不可手改）；无互评不退回，呈卷即通卷二。</span>
            </div>
          </div>
        </div>

        <div class="ch1-page-foot">
          <span>卷一 · 眼看喜 · 第一叶</span>
          <span style="color:${drawn ? '#2c644d' : '#9b3426'};font-family:var(--sans);font-size:12px;">
            ${drawn ? `◆ 个人已领国牌：${drawn.name}（${drawn.continent}）` : '◇ 尚未摇筒领国（请翻次页领签）'}
          </span>
        </div>
      </div>

      <div class="ch1-book-page is-right">
        <div>
          <div class="ch1-book-head-row">
            <div>
              <div class="ch1-book-kicker">四境通关图解 · 只读预览（点击不代领国）</div>
              <h3 class="ch1-book-title" style="font-size:24px;">散云成图四重境</h3>
            </div>
            <span class="seal-round" style="width:42px;height:42px;font-size:11px;">四境<br/>预览</span>
          </div>

          <div class="ch1-realm-map">
            <div class="ch1-realm-card ${ch1.briefPreviewRealm === 'translate' ? 'is-previewing' : ''}" onclick="DaoanCh1.previewBriefRealm('translate')">
              <div class="ch1-realm-top">
                <div class="ch1-realm-emblem">${svgRealmTotem('translate')}</div>
                <div>
                  <div class="ch1-realm-step">第一境 · 羊皮残卷</div>
                  <div class="ch1-realm-name">一 · 译云</div>
                </div>
              </div>
              <div class="ch1-realm-desc">唤老猴子拨散松烟译文与定位数字，亲手在四枚验核符片盖下朱砂「已核」印。</div>
            </div>

            <div class="ch1-realm-card ${ch1.briefPreviewRealm === 'normalize' ? 'is-previewing' : ''}" onclick="DaoanCh1.previewBriefRealm('normalize')">
              <div class="ch1-realm-top">
                <div class="ch1-realm-emblem">${svgRealmTotem('normalize')}</div>
                <div>
                  <div class="ch1-realm-step">第二境 · 青铜古天平</div>
                  <div class="ch1-realm-name">二 · 归一</div>
                </div>
              </div>
              <div class="ch1-realm-desc">自选暴露分母与玉砝落盘校准，双口径对照展示；容错温和诊断、绝不卡关。</div>
            </div>

            <div class="ch1-realm-card ${ch1.briefPreviewRealm === 'meditate' ? 'is-previewing' : ''}" onclick="DaoanCh1.previewBriefRealm('meditate')">
              <div class="ch1-realm-top">
                <div class="ch1-realm-emblem">${svgRealmTotem('meditate')}</div>
                <div>
                  <div class="ch1-realm-step">第三境 · 浮屠焚香环</div>
                  <div class="ch1-realm-name">三 · 打坐五分</div>
                </div>
              </div>
              <div class="ch1-realm-desc">打坐（禁字诀）300 秒无 AI 静思，切去法器不解除；独立作答并举牌预判最高国。</div>
            </div>

            <div class="ch1-realm-card ${ch1.briefPreviewRealm === 'puzzle' ? 'is-previewing' : ''}" onclick="DaoanCh1.previewBriefRealm('puzzle')">
              <div class="ch1-realm-top">
                <div class="ch1-realm-emblem">${svgRealmTotem('puzzle')}</div>
                <div>
                  <div class="ch1-realm-step">第四境 · 水墨古海图</div>
                  <div class="ch1-realm-name">四 · 个人拼图</div>
                </div>
              </div>
              <div class="ch1-realm-desc">归位本人领国，逐一核验教学包其余 5 国散云入图，点亮神州中国立碑对照。</div>
            </div>
          </div>

          <div class="ch1-realm-preview-note">
            <strong>只读预览 · ${activePreview.title}：</strong>${activePreview.detail}
          </div>
        </div>

        <div class="ch1-page-foot">
          <span>预览不代领国 · 翻次页正式抽签</span>
          <button type="button" class="ch1-corner-flip is-cinnabar" onclick="DaoanCh1.flipBook(2)">
            翻页 · 摇筒抽签领国 →
          </button>
        </div>
      </div>`;

    const spread2Html = `
      <div class="ch1-book-page is-left">
        <div>
          <div class="ch1-book-head-row" style="margin-bottom:12px;">
            <div>
              <div class="ch1-book-kicker">个人独立领题 · 教学包国家池</div>
              <h2 class="ch1-book-title" style="font-size:25px;">古铜签筒 · 摇签领国</h2>
            </div>
            <span class="seal-h" style="font-size:11.5px;">个人领题</span>
          </div>

          <div class="ch1-tube-stage">
            ${svgDivinationTube(drawn)}
            <div style="flex:1;">
              <div class="kaiti" style="font-size:19px;color:#22150c;margin-bottom:5px;">
                ${drawn ? `已掣金签：${drawn.name}（${drawn.continent}）` : '摇动签筒，抽取你的个人国邦木牌'}
              </div>
              <p class="sans" style="font-size:12px;color:#4f3c29;line-height:1.58;margin-bottom:12px;">
                点击下方「摇筒抽签」随机领国，亦可轻点下方任意一枚国邦木牌切换体验教学包内各洲演示报告。
              </p>
              <button type="button" class="ch1-corner-flip is-cinnabar" style="padding:7px 22px;font-size:15.5px;" onclick="DaoanCh1.drawCountry()">
                ${drawn ? '重摇签筒 · 另掣一国' : '摇筒抽签 · 领取国牌'}
              </button>
            </div>
          </div>

          <div class="ch1-wood-slips" role="list" aria-label="六国演示木牌">
            ${DEMO_COUNTRIES.map(c => {
              const isD = drawn && drawn.id === c.id;
              return `
                <button type="button" class="ch1-wood-slip ${isD ? 'is-drawn' : ''}" onclick="DaoanCh1.drawCountry('${c.id}')" title="点击领命：${c.name}">
                  ${isD ? `<span class="ch1-wood-stamp">个人领国</span>` : ''}
                  <span class="ch1-wood-slip-name">${c.name}</span>
                  <span class="ch1-wood-slip-seal">${c.seal}</span>
                </button>`;
            }).join('')}
          </div>
        </div>

        <div class="ch1-page-foot">
          <button type="button" class="ch1-corner-flip" style="padding:5px 14px;font-size:14px;" onclick="DaoanCh1.flipBook(1)">
            ← 翻回卷首序言
          </button>
          <span>卷一 · 领命签架 · 第二叶</span>
        </div>
      </div>

      <div class="ch1-book-page is-right">
        <div>
          <div class="ch1-book-head-row" style="margin-bottom:14px;">
            <div>
              <div class="ch1-book-kicker">个人所领国邦 · 原始演示报告封笺</div>
              <h3 class="ch1-book-title" style="font-size:24px;">${drawn ? `${drawn.name} · ${drawn.enName}` : '待掣签启封'}</h3>
            </div>
            ${drawn ? `<span class="seal-round" style="width:44px;height:44px;font-size:12px;">${drawn.seal}<br/>卷宗</span>` : ''}
          </div>

          ${drawn ? `
            <div class="ch1-folded-note">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;padding-bottom:8px;border-bottom:1px dashed rgba(102,74,44,0.34);">
                <span class="kaiti" style="font-size:18px;color:#8f291f;">原始统计卷宗封面（演示摘录）</span>
                <span class="tabular" style="font-family:var(--sans);font-size:11.5px;color:#6c5033;">演示年份 ${drawn.year}</span>
              </div>
              <div class="sans" style="font-size:12.5px;color:#2c2015;line-height:1.72;display:flex;flex-direction:column;gap:6px;">
                <div><strong>报告题名：</strong>${esc(drawn.reportTitle)}</div>
                <div><strong>发布机构：</strong>${esc(drawn.agency)}</div>
                <div><strong>所属大洲：</strong>${esc(drawn.continent)}</div>
                <div style="margin-top:4px;padding-top:8px;border-top:1px solid rgba(102,74,44,0.2);color:#5a432d;font-size:12px;">
                  按个人课程账号绑定领题与教学包版本；完成 300 秒无 AI 打坐并提交独立判断后，教学包内其余 5 国资料将开放个人核验拼图。
                </div>
              </div>
            </div>

            <div class="sans" style="font-size:12px;color:#5a432d;padding:10px 12px;background:rgba(158,49,36,0.07);border-left:2.5px solid #9e3124;">
              <strong>诚实标注：</strong>当前内置报告摘录为演示数据（非真实官方统计），待客户配置真实教学报告与年份范围。
            </div>
          ` : `
            <div class="ch1-folded-note" style="min-height:210px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px;">
              <div class="kaiti" style="font-size:21px;color:#7a5634;">签筒未启 · 卷宗尚缄</div>
              <p class="sans" style="font-size:12.5px;color:#5e4730;max-width:300px;">
                请先在左页点击「摇筒抽签 · 领取国牌」或直接点选 6 枚国邦木牌之一，即可启封你的专属原始统计报告摘录。
              </p>
            </div>
          `}
        </div>

        <div class="ch1-page-foot">
          <span>${drawn ? `个人已领国 · ${drawn.name}` : '待摇筒领国'}</span>
          <button type="button" class="ch1-corner-flip is-cinnabar" style="${!drawn ? 'opacity:0.56;' : ''}" onclick="DaoanCh1.goStep('translate')">
            展卷译云 · 进入第一境 →
          </button>
        </div>
      </div>`;

    return `
      ${renderBookmarkStrip('个人古籍任务书 · 第一摊只读预览，第二摊摇筒抽签领国')}
      <div class="ch1-desk">
        <div class="ch1-book-toolbar">
          <div class="ch1-book-tabs" role="tablist" aria-label="古籍摊页切换">
            <button type="button" class="ch1-book-tab ${ch1.bookSpread === 1 ? 'active' : ''}" onclick="DaoanCh1.flipBook(1)">
              第一摊 · 卷首序言与四境预览
            </button>
            <button type="button" class="ch1-book-tab ${ch1.bookSpread === 2 ? 'active' : ''}" onclick="DaoanCh1.flipBook(2)">
              第二摊 · 签筒抽签与国邦木牌
            </button>
          </div>
          <div class="sans" style="font-size:12px;color:var(--gold-soft);">
            ${drawn ? `个人当前领国：<strong style="color:var(--gold-bright);">${drawn.name}</strong>` : '个人待摇筒抽签领国'}
          </div>
        </div>

        <div class="ch1-book-outer">
          <div class="ch1-book-spread ${flipCls}">
            <div class="ch1-book-spine" aria-hidden="true">
              <span class="ch1-spine-title">道安天命人</span>
              <span class="ch1-spine-title">卷一 · 五洲观澜</span>
            </div>
            ${ch1.bookSpread === 1 ? spread1Html : spread2Html}
            ${stitchHoles}
          </div>
        </div>
      </div>`;
  }

  /* ---- 2. 一 · 译云：拨云见字羊皮卷案台 + 盖印核对 ---- */
  function renderTranslate() {
    const c = getDrawnCountry();
    if (!c) return renderBrief();
    const locked = isMeditationNoAiLocked();
    const stampedCnt = Object.values(ch1.stampedSlips).filter(Boolean).length;

    const slipDefs = [
      { key: 'year', name: '年份符', placeholder: `如 ${c.year}`, type: 'input', val: ch1.verify.year },
      { key: 'rawDeaths', name: '亡数符（人）', placeholder: `如 ${c.rawDeaths}`, type: 'input', val: ch1.verify.rawDeaths },
      { key: 'period', name: '口径符', type: 'select', val: ch1.verify.period },
      { key: 'defNote', name: '分母符', placeholder: `如 ${c.populationWan} 万常住人口`, type: 'input', val: ch1.verify.defNote }
    ];

    return `
      ${renderBookmarkStrip(`个人领国卷宗：${c.name}（${c.continent}） · 拨开松烟核对四符`)}
      <div class="ch1-work-grid">
        <!-- 左案：云雾覆盖的泛黄古报告残卷 -->
        <div class="ch1-parchment-scroll">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;border-bottom:1px solid rgba(94,68,40,0.28);padding-bottom:10px;">
            <div>
              <div class="kaiti" style="font-size:13.5px;color:#824f24;letter-spacing:0.12em;">羊皮残卷 · 演示数据（非真实官方统计）</div>
              <h2 class="ch1-book-title" style="font-size:23px;">${esc(c.name)} · ${esc(c.agency)}</h2>
            </div>
            <span class="seal-h">${c.year} 演示卷</span>
          </div>

          <div class="ch1-parchment-tabs" role="tablist" aria-label="残卷段落定位">
            ${c.excerpts.map(ex => `
              <button type="button" class="ch1-parchment-tab ${ch1.activeExcerptId === ex.id ? 'active' : ''}" onclick="DaoanCh1.selectExcerpt('${ex.id}')">
                [${ex.id}] ${ex.tag}
              </button>
            `).join('')}
            <span class="sans" style="margin-left:auto;font-size:11.5px;color:${ch1.cloudsCleared ? '#2d634d' : '#8e3628'};align-self:center;">
              ${ch1.cloudsCleared ? '◆ 松烟已散 · 译注显现' : '◇ 松烟蔽字 · 请唤老猴子拨云'}
            </span>
          </div>

          ${c.excerpts.map(ex => `
            <div class="ch1-cloud-excerpt ${ch1.activeExcerptId === ex.id ? 'is-active' : ''}" onclick="DaoanCh1.selectExcerpt('${ex.id}')">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                <span class="kaiti" style="font-size:13.5px;color:#8f291f;">[${ex.id}] ${ex.tag}</span>
                ${ch1.activeExcerptId === ex.id ? `<span class="sans" style="font-size:11px;color:#2d634d;">◆ 当前定位</span>` : ''}
              </div>
              <div class="ch1-excerpt-en-dark">${highlightKeyNums(ex.en, c.highlights, ch1.numbersHighlighted)}</div>
              <div class="ch1-excerpt-zh-wrap ${ch1.cloudsCleared ? '' : 'is-veiled'}">
                <div class="ch1-excerpt-zh-ink">${highlightKeyNums(ex.zh, c.highlights, ch1.numbersHighlighted)}</div>
                <div class="ch1-veil-cloud-l" aria-hidden="true"></div>
                <div class="ch1-veil-cloud-r" aria-hidden="true"></div>
                <div class="ch1-veil-hint">☁ 松烟蔽字 · 唤右侧老猴子「拨云译文」</div>
              </div>
            </div>
          `).join('')}

          <table class="ch1-parchment-table" aria-label="残卷核心数字摘要（演示）">
            <thead>
              <tr><th>原始指标（演示）</th><th>数值</th><th>口径注记</th></tr>
            </thead>
            <tbody>
              <tr>
                <td>统计年份 / 亡数</td>
                <td class="tabular" style="font-weight:700;color:#8f291f;">${c.year} 年 · ${c.rawDeaths.toLocaleString()} 人</td>
                <td>${esc(c.rawPeriod)}</td>
              </tr>
              <tr>
                <td>暴露分母（人口 / 车辆）</td>
                <td class="tabular">${c.populationWan.toLocaleString()} 万人 / ${c.vehiclesWan.toLocaleString()} 万辆</td>
                <td>Exposure denominator</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- 右案：老猴子融墨对话卷轴 + 四枚验核符片印鉴台 -->
        <div>
          <div class="ch1-monkey-scroll">
            <div style="display:flex;align-items:center;gap:14px;margin-bottom:12px;">
              <img class="ch1-monkey-portrait" src="../wukong-ui-refs/05_yingshentu_portraits/portrait_old_monkey.png" alt="老猴子" />
              <div style="flex:1;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                  <span class="kaiti" style="font-size:19.5px;color:var(--gold-bright);">老猴子 · 拨云译文协理</span>
                  <span class="ch1-tag ${locked ? 'is-vermilion' : 'is-jade'}">${locked ? '打坐中 · AI 暂退' : `留痕 ${ch1.aiCallCount} 次`}</span>
                </div>
                <div class="sans" style="font-size:11.5px;color:var(--ink-3);margin-top:2px;">单法器契约：助你拨云译文、释义术语、鎏金定位数字，绝不代盖核对印。</div>
              </div>
            </div>

            ${locked ? `
              <div class="ch1-diag-box" style="border-left-color:var(--vermilion);background:rgba(82,22,16,0.52);margin-top:0;">
                <strong style="color:#f6b4ac;">打坐（禁字诀）无 AI 环节进行中</strong>：300 秒无 AI 独立思考期间，返回前步不可解除封禁。
                <button type="button" class="brush-ink-btn" style="margin-left:8px;padding:2px 10px;font-size:12.5px;" onclick="DaoanCh1.goStep('meditate')">回到打坐 →</button>
              </div>
            ` : `
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="ch1-action-pill" onclick="DaoanCh1.invokeOldMonkeyTranslate('translate')">拨云译文</button>
                <button type="button" class="ch1-action-pill" onclick="DaoanCh1.invokeOldMonkeyTranslate('terms')">释义术语</button>
                <button type="button" class="ch1-action-pill" onclick="DaoanCh1.invokeOldMonkeyTranslate('locate')">定位数字</button>
              </div>
            `}

            ${ch1.aiTranslateReplies.length > 0 ? `
              <div class="ch1-monkey-bubble">
                <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
                  <strong style="color:var(--gold-bright);">${ch1.aiTranslateReplies[0].title}</strong>
                  <span class="tabular" style="font-size:11px;color:var(--muted);">${ch1.aiTranslateReplies[0].time}</span>
                </div>
                <div>${ch1.aiTranslateReplies[0].content}</div>
              </div>
            ` : `<div class="sans" style="font-size:12px;color:var(--muted);margin-top:9px;">点击「拨云译文」或「定位数字」，左侧残卷上的松烟将向两侧动态散开。</div>`}
          </div>

          <!-- 验核印鉴台：4 枚可视化验核符片 -->
          <div class="ch1-stamp-tray">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <div>
                <div class="kaiti" style="font-size:20px;color:var(--gold-bright);">验核印鉴台 · 四符落印</div>
                <div id="ch1VerifyTraceCounter" class="sans" style="font-size:11.5px;color:#9ad2b8;">
                  已落印 ${stampedCnt}/4 符 · 人工核对 ${ch1.verifyLogs.length} 条 · AI 译云 ${ch1.aiCallCount} 次
                </div>
              </div>
              <button type="button" class="brush-ink-btn" style="padding:4px 12px;font-size:13px;" onclick="DaoanCh1.quickFillExcerptToVerify()">核对原文并四符齐印</button>
            </div>

            <div class="ch1-slip-grid">
              ${slipDefs.map(s => {
                const isS = ch1.stampedSlips[s.key];
                const isFresh = ch1.freshStampKey === s.key || ch1.freshStampKey === 'all';
                return `
                  <div class="ch1-verify-slip ${isS ? 'is-stamped' : ''}">
                    <div class="ch1-slip-head">
                      <span class="ch1-slip-name">${s.name}</span>
                      ${!isS ? `<button type="button" class="ch1-stamp-btn" onclick="DaoanCh1.stampSlip('${s.key}')">验核落印</button>` : ''}
                    </div>
                    ${s.type === 'select' ? `
                      <select class="ch1-select" onchange="DaoanCh1.recordVerifyEdit('${s.key}', this.value)">
                        ${['30 日内死亡', '30 日内死亡（由 24 小时口径折算）', '30 日内死亡（含口径低报注记）', '24 小时内死亡', '7 日内死亡'].map(opt =>
                          `<option value="${opt}" ${s.val === opt ? 'selected' : ''}>${opt}</option>`
                        ).join('')}
                      </select>
                    ` : `
                      <input class="ink-input tabular" style="padding:6px 8px;font-size:13px;" value="${esc(s.val)}" placeholder="${esc(s.placeholder)}" oninput="DaoanCh1.recordVerifyEdit('${s.key}', this.value)" />
                    `}
                    ${isS ? `<div class="ch1-cinnabar-chop ${isFresh ? 'is-fresh' : ''}">已核</div>` : ''}
                  </div>`;
              }).join('')}
            </div>

            <div class="ch1-field" style="margin-bottom:14px;">
              <label for="ch1VerRemark">核对札记（记录原文年份、数字与口径核查结论）</label>
              <textarea id="ch1VerRemark" class="ink-textarea" style="min-height:58px;font-size:13px;" placeholder="写下你核对 [P1/P2] 原文后的确认或口径发现……" oninput="DaoanCh1.recordVerifyEdit('manualRemark', this.value)">${esc(ch1.verify.manualRemark)}</textarea>
            </div>

            <div style="display:flex;justify-content:flex-end;">
              <button type="button" class="brush-gold-cta" style="padding:9px 30px;font-size:18px;" onclick="DaoanCh1.saveTranslateAndNext()">
                四符核毕 · 进入归一 →
              </button>
            </div>
          </div>
        </div>
      </div>`;
  }

  /* ---- 3. 二 · 归一：动态可视化「青铜双盘古天平」口径校准仪（原单位 + 每10万人双口径对照） ---- */
  function renderNormalize() {
    const c = getDrawnCountry();
    if (!c) return renderBrief();
    const locked = isMeditationNoAiLocked();
    const dual = getNormDualDisplay(c);
    const unitLabel = dual.shortUnit;

    return `
      ${renderBookmarkStrip(`个人领国：${c.name} · 青铜天平落砝校准（原单位与每 10 万人双口径对照、绝不卡关）`)}
      <div class="ch1-work-grid">
        <!-- 左舞台：可交互青铜双盘天平 + 双口径对照栏 + 尝试轨迹 -->
        <div>
          <div class="ch1-scale-stage">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:6px;">
              <div>
                <div class="kaiti" style="font-size:21px;color:var(--gold-bright);">青铜双盘天平 · 口径校准仪</div>
                <div class="sans" style="font-size:11.5px;color:var(--ink-3);">左盘绝对人数因百倍人口差剧烈失衡；右盘落定自选玉砝并同步对照每 10 万人基准。</div>
              </div>
              <span class="ch1-tag ${ch1.normDiagnostic && ch1.normDiagnostic.tone === 'jade' ? 'is-jade' : ''}">
                ${ch1.normDiagnostic && ch1.normDiagnostic.tone === 'jade' ? '◆ 天平已归零' : '◇ 待落砝校准'}
              </span>
            </div>

            ${svgBronzeScale(c, ch1.scaleTiltDeg)}

            <div class="sans" style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-top:10px;border-top:1px solid rgba(201,162,94,0.16);font-size:12px;color:var(--ink-2);">
              <span>本国 <strong style="color:var(--gold-bright);">${c.name}</strong></span>
              <span>原始亡数 <strong class="tabular">${esc(ch1.verify.rawDeaths || c.rawDeaths)} 人</strong></span>
              <span>常住人口 <strong class="tabular">${c.populationWan.toLocaleString()} 万人</strong></span>
              <span>机动车 <strong class="tabular">${c.vehiclesWan.toLocaleString()} 万辆</strong></span>
            </div>

            <!-- 双口径对照栏（修复单位标签错位，保留原单位并另列每10万人统一参考口径） -->
            <div class="ch1-dual-strip" aria-label="双口径对照">
              <div class="ch1-dual-col">
                <span>自选口径（保留原单位与原始数值）</span>
                <strong class="tabular">${esc(dual.unitName)} · ${esc(dual.userText)}</strong>
              </div>
              <div class="ch1-dual-col" style="border-left:1px solid rgba(201,162,94,0.18);padding-left:12px;">
                <span>每 10 万人统一参考口径（跨国拼图基准）</span>
                <strong class="tabular" style="color:#9ad2b8;">${esc(dual.refText)}</strong>
              </div>
            </div>
          </div>

          <!-- 老猴子口径脚手架 + 校准记录 -->
          <div class="ch1-monkey-scroll" style="margin-bottom:0;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
              <div style="display:flex;align-items:center;gap:11px;">
                <img class="ch1-monkey-portrait" style="width:44px;height:44px;" src="../wukong-ui-refs/05_yingshentu_portraits/portrait_old_monkey.png" alt="老猴子" />
                <div>
                  <div class="kaiti" style="font-size:17.5px;color:var(--gold-bright);">老猴子 · 衡尺口径点拨</div>
                  <div class="sans" style="font-size:11.5px;color:var(--ink-3);">已留存 ${ch1.normAttempts.length} 次落砝记录 · 偏斜不卡关</div>
                </div>
              </div>
              <button type="button" class="ch1-action-pill" style="padding:5px 12px;font-size:13.5px;" ${locked ? 'disabled' : ''} onclick="DaoanCh1.toggleNormScaffold()">
                ${ch1.normScaffoldShown ? '收起口径公式' : '请教口径公式'}
              </button>
            </div>
            ${ch1.normScaffoldShown ? `
              <div class="ch1-monkey-bubble">
                · <strong>每 10 万人死亡率</strong> = 30 日亡数 ÷（总人口万人 ÷ 10）——消除人口体量差，跨国横向可比首选。<br/>
                · <strong>每万辆车死亡率</strong> = 亡数 ÷ 机动车万辆——受两轮车比例影响较大，系统将保留你的原单位并另列每 10 万人参考口径。
              </div>
            ` : ''}
            ${ch1.normAttempts.length > 0 ? `
              <div style="display:flex;flex-direction:column;gap:6px;margin-top:10px;">
                ${ch1.normAttempts.slice(0, 3).map(a => `
                  <div style="display:flex;justify-content:space-between;padding:6px 10px;background:rgba(10,8,6,0.58);border-left:2px solid rgba(201,162,94,0.34);font-family:var(--sans);font-size:11.8px;">
                    <span>${esc(a.metric)} · <strong class="tabular" style="color:var(--gold-bright);">${a.value} ${esc(a.unit || '')}</strong></span>
                    <span style="color:var(--ink-3);">${esc(a.outcome)} · <span class="tabular">${a.time}</span></span>
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </div>
        </div>

        <!-- 右案：玉砝与分母选槽 + 换算标尺 -->
        <div class="ch1-stamp-tray">
          <div class="kaiti" style="font-size:21px;color:var(--gold-bright);margin-bottom:4px;">一 · 择标准玉砝（目标统一口径）</div>
          <div class="ch1-weight-grid" role="radiogroup" aria-label="选择目标口径玉砝">
            <button type="button" class="ch1-weight-token ${ch1.norm.metric === 'per100k' ? 'is-picked' : ''}" onclick="DaoanCh1.setNormMetric('per100k')">
              <div class="kaiti" style="font-size:16px;color:var(--gold-bright);">每 10 万人</div>
              <div class="sans" style="font-size:11px;color:var(--ink-3);margin-top:3px;">公共安全首选玉砝</div>
            </button>
            <button type="button" class="ch1-weight-token ${ch1.norm.metric === 'per10kveh' ? 'is-picked' : ''}" onclick="DaoanCh1.setNormMetric('per10kveh')">
              <div class="kaiti" style="font-size:16px;">每万辆车</div>
              <div class="sans" style="font-size:11px;color:var(--ink-3);margin-top:3px;">车队暴露辅助玉砝</div>
            </button>
            <button type="button" class="ch1-weight-token ${ch1.norm.metric === 'per100mvkm' ? 'is-picked' : ''}" onclick="DaoanCh1.setNormMetric('per100mvkm')">
              <div class="kaiti" style="font-size:16px;">每亿车公里</div>
              <div class="sans" style="font-size:11px;color:var(--ink-3);margin-top:3px;">当前演示报告缺项</div>
            </button>
          </div>

          <div class="kaiti" style="font-size:17.5px;color:var(--gold-soft);margin-bottom:4px;">二 · 择暴露分母铜牌</div>
          <div class="ch1-denom-row" role="radiogroup" aria-label="选择暴露分母">
            <button type="button" class="ch1-denom-chip ${ch1.norm.denominator === 'population' ? 'is-picked' : ''}" onclick="DaoanCh1.setNormField('denominator','population')">
              常住人口<br/><strong class="tabular">${c.populationWan.toLocaleString()}万</strong>
            </button>
            <button type="button" class="ch1-denom-chip ${ch1.norm.denominator === 'vehicles' ? 'is-picked' : ''}" onclick="DaoanCh1.setNormField('denominator','vehicles')">
              机动车保有量<br/><strong class="tabular">${c.vehiclesWan.toLocaleString()}万</strong>
            </button>
            <button type="button" class="ch1-denom-chip ${ch1.norm.denominator === 'vkm' ? 'is-picked' : ''}" onclick="DaoanCh1.setNormField('denominator','vkm')">
              行驶车公里<br/><span>（报告缺失）</span>
            </button>
          </div>

          <div class="ch1-field" style="margin-bottom:12px;">
            <label for="ch1NormValue">三 · 刻录换算数值（${unitLabel}）</label>
            <input id="ch1NormValue" type="number" step="0.01" class="ink-input tabular" style="font-size:18px;color:var(--gold-bright);" value="${esc(ch1.norm.value)}" placeholder="请自行换算填入（如 ${ch1.norm.metric === 'per100k' ? c.demoRatePer100k : c.demoRatePer10kVeh}）" oninput="DaoanCh1.setNormField('value', this.value)" />
          </div>

          <div class="ch1-field">
            <label for="ch1NormRationale">四 · 写一句口径转换依据（为何不可直比绝对人数？）</label>
            <textarea id="ch1NormRationale" class="ink-textarea" style="min-height:68px;font-size:13px;" placeholder="例：各国人口规模差数十倍，直接比死亡人数会混淆体量效应与真实风险，故以每 10 万人死亡率统一尺度……" oninput="DaoanCh1.setNormField('rationale', this.value)">${esc(ch1.norm.rationale)}</textarea>
          </div>

          ${ch1.normDiagnostic ? `
            <div class="ch1-diag-box is-${ch1.normDiagnostic.tone}">
              <div style="font-weight:600;margin-bottom:3px;">${esc(ch1.normDiagnostic.title)}</div>
              <div>${esc(ch1.normDiagnostic.detail)}</div>
            </div>
          ` : ''}

          <div style="display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-top:16px;">
            <button type="button" class="ch1-action-pill" style="padding:9px 22px;font-size:16px;" onclick="DaoanCh1.checkNormalization()">
              落砝校准天平
            </button>
            <button type="button" class="brush-gold-cta" style="padding:9px 28px;font-size:18px;" onclick="DaoanCh1.saveNormalizeAndNext()">
              收尺定标 · 前往打坐 →
            </button>
          </div>
        </div>
      </div>`;
  }

  /* ---- 4. 三 · 打坐 5 分钟：浮屠雪景焚香燃环静思台（打坐即禁字诀） ---- */
  function renderMeditate() {
    const c = getDrawnCountry();
    if (!c) return renderBrief();
    const m = ch1.meditate;
    const C = 2 * Math.PI * 66;
    const pct = m.status === 'idle' ? 0 : (1 - m.leftSec / m.totalSec);
    const dashOffset = (C * (1 - pct)).toFixed(1);
    const tipY = (132 + pct * 30).toFixed(1);
    const statusLabel = m.status === 'idle'
      ? '待焚香入定 · 点击下方开启 300 秒打坐（禁字诀）无 AI 环节'
      : (m.status === 'running'
        ? '打坐（禁字诀）无 AI 环节进行中 · 切去「法器」页不解除'
        : (m.status === 'ready' ? '一炷心香已尽（300 秒满）· 请落笔出定' : `打坐（禁字诀）已完成 · 凭证归档（${m.completedAt}）`));

    const flakes = [8, 17, 26, 38, 49, 61, 73, 84, 92].map((left, idx) =>
      `<span class="ch1-flake" style="left:${left}%;animation-duration:${7 + (idx % 4) * 2.2}s;animation-delay:${(idx * 0.9).toFixed(1)}s;width:${3 + (idx % 2)}px;height:${3 + (idx % 2)}px;"></span>`
    ).join('');

    return `
      <div class="ch1-meditate-stage">
        <div class="ch1-snow-layer" aria-hidden="true">${flakes}</div>
        <div class="ch1-meditate-inner">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center;">
            <span class="seal-h">打坐（禁字诀）· 300 秒无 AI 环节</span>
            <span class="ch1-tag">打坐即禁字诀 · 真实课堂版由服务端计时与跨页硬拦截</span>
          </div>

          <!-- 三花聚顶 · 燃香圆环 + 博山焚香长香 -->
          <div class="ch1-incense-altar">
            <svg width="220" height="196" viewBox="0 0 220 196" aria-hidden="true">
              <!-- 古铜星盘底环 -->
              <circle cx="110" cy="84" r="74" fill="rgba(10,9,10,0.44)" stroke="rgba(201,162,94,0.20)" stroke-width="1"/>
              <circle cx="110" cy="84" r="66" fill="none" stroke="rgba(201,162,94,0.22)" stroke-width="2.2"/>
              <g class="${m.status === 'running' ? 'ch1-med-ring-rot' : ''}">
                <circle cx="110" cy="84" r="57" fill="none" stroke="rgba(230,198,132,0.26)" stroke-width="1" stroke-dasharray="2 7"/>
                <!-- 三花聚顶微焰 -->
                <path d="M110,16 C113,22 113,27 110,30 C107,27 107,22 110,16 Z" fill="rgba(230,198,132,0.75)"/>
                <path d="M96,21 C99,25 99,29 97,31 C94,29 94,25 96,21 Z" fill="rgba(201,162,94,0.48)"/>
                <path d="M124,21 C126,25 126,29 123,31 C121,29 121,25 124,21 Z" fill="rgba(201,162,94,0.48)"/>
              </g>
              <!-- 实时倒计时鎏金进度弧 -->
              <circle id="ch1MedArc" cx="110" cy="84" r="66" fill="none"
                      stroke="${m.status === 'completed' ? '#7ec4a4' : '#e6c684'}" stroke-width="3"
                      stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${dashOffset}" stroke-linecap="round"
                      transform="rotate(-90 110 84)"/>
              <!-- 中央倒计时读数 -->
              <text id="ch1MedClock" x="110" y="92" text-anchor="middle" fill="#f6e0ae" font-family="PingFang SC,sans-serif" font-size="27" font-weight="700" letter-spacing="2">
                ${formatMMSS(m.leftSec)}
              </text>
              <text x="110" y="106" text-anchor="middle" fill="rgba(214,180,118,0.68)" font-family="STKaiti,serif" font-size="11.5" letter-spacing="3">
                三花聚顶 · 静思
              </text>

              <!-- 底部博山炉与缓缓燃灰飘烟长香 -->
              <g class="${m.status === 'running' ? 'ch1-incense-smoke' : ''}" opacity="${m.status === 'running' ? '0.82' : '0.28'}">
                <path d="M110,${tipY} C106,124 115,119 111,112" fill="none" stroke="rgba(236,228,214,0.44)" stroke-width="1.3" stroke-linecap="round"/>
              </g>
              <!-- 已燃灰段 -->
              <line x1="110" y1="132" x2="110" y2="${tipY}" stroke="rgba(140,132,122,0.34)" stroke-width="2" stroke-dasharray="2 2"/>
              <!-- 未燃长香 -->
              <line id="ch1IncenseLive" x1="110" y1="${tipY}" x2="110" y2="168" stroke="#c9a25e" stroke-width="2.4" stroke-linecap="round"/>
              <!-- 燃烧朱砂火星 -->
              <circle id="ch1IncenseEmber" cx="110" cy="${tipY}" r="${m.status === 'running' ? 3 : 2}" fill="${m.status === 'running' ? '#f05c3e' : '#8b6a3b'}"/>
              <!-- 暗铜香炉 -->
              <path d="M88,168 L132,168 L126,184 L94,184 Z" fill="#2c2015" stroke="#b98f4d" stroke-width="1.2"/>
              <line x1="84" y1="168" x2="136" y2="168" stroke="#e6c684" stroke-width="1.6"/>
              <line x1="90" y1="186" x2="130" y2="186" stroke="rgba(201,162,94,0.42)" stroke-width="1.2"/>
            </svg>
          </div>

          <div class="sans" style="font-size:12.5px;color:${m.status === 'completed' ? '#9ad2b8' : (m.status === 'running' ? '#f4b2aa' : 'var(--gold-soft)')};margin-bottom:12px;">
            ${statusLabel}
          </div>

          <div class="ch1-meditate-card">
            <div class="ch1-meditate-prompt">
              「现在 AI 暂退。请写下：你负责的国家近年事故有什么特点？为什么？请问你预判事故率最高的国家是哪个？」
            </div>

            ${m.status === 'idle' ? `
              <div style="text-align:center;padding:8px 0 6px;">
                <p class="sans" style="font-size:13px;color:var(--ink-2);max-width:640px;margin:0 auto 18px;">
                  打坐即禁字诀，只要涉及打坐环节均属无 AI 环节。开启 <strong>300 秒（05:00）</strong> 静思计时后，顶栏亮起「打坐（禁字诀）无 AI 环节」提示，切去顶栏「法器」页 DeepSeek 同样保持封禁，直至香尽落笔出定；出定后解锁教学包其余 5 国核验拼图。
                </p>
                <button type="button" class="brush-gold-cta" style="padding:10px 42px;font-size:20px;" onclick="DaoanCh1.startMeditation()">
                  焚香入定（05:00）
                </button>
              </div>
            ` : `
              <div style="display:flex;flex-direction:column;gap:12px;">
                <div class="ch1-field">
                  <label for="ch1MedFeatures">一、你负责的国家（${c.name}）近年事故有什么特点？为什么？（无 AI 独立思辨）</label>
                  <textarea id="ch1MedFeatures" class="ink-textarea" style="min-height:66px;" placeholder="结合译云与归一观察，写下你的独立归纳与深层原因判断……" oninput="DaoanCh1.setMeditateField('featuresText', this.value)">${esc(m.featuresText)}</textarea>
                </div>

                <div class="ch1-field">
                  <label>二、举牌预判：教学包六国中每 10 万人死亡率最高的国家（点击国邦木牌）</label>
                  <div class="ch1-predict-slips" role="radiogroup" aria-label="预判最高事故率国家木牌">
                    ${DEMO_COUNTRIES.map(x => {
                      const picked = m.predictedCountryId === x.id;
                      return `
                        <button type="button" class="ch1-predict-slip ${picked ? 'is-picked' : ''}" onclick="DaoanCh1.setMeditateField('predictedCountryId', '${x.id}')">
                          ${picked ? `<span class="ch1-predict-tag">预判最高</span>` : ''}
                          <div class="kaiti" style="font-size:17px;">${x.name}</div>
                          <div class="sans" style="font-size:10.5px;color:${picked ? '#f7d6c6' : 'var(--muted)'};margin-top:2px;">${x.seal}</div>
                        </button>`;
                    }).join('')}
                  </div>
                </div>

                <div class="ch1-field">
                  <label for="ch1MedReason">三、预判理由（为何认为该国事故率最高？）</label>
                  <input id="ch1MedReason" class="ink-input" value="${esc(m.predictReason)}" placeholder="如：高机动化或两轮车混行、路侧防护薄弱、城乡路网结构……" oninput="DaoanCh1.setMeditateField('predictReason', this.value)" />
                </div>

                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:4px;">
                  <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
                    ${m.status === 'running' ? `
                      <button type="button" class="brush-ink-btn" onclick="openView('faqi')">切去「法器」验看 AI 封禁 →</button>
                      <button type="button" class="brush-ink-btn" style="color:var(--ink-3);font-size:13px;" onclick="DaoanCh1.simulateMeditationDone()">演示快捷：模拟 300 秒已满</button>
                    ` : ''}
                    ${m.status === 'completed' ? `<span class="ch1-tag is-jade">✓ 独立打坐凭证已归档（${m.usedDemoSkip ? '原型演示快捷完成' : '300 秒完整静思'}）</span>` : ''}
                  </div>

                  ${m.status === 'completed' ? `
                    <button type="button" class="brush-gold-cta" style="padding:9px 28px;font-size:18px;" onclick="DaoanCh1.goStep('puzzle')">
                      步入五洲散云海图 →
                    </button>
                  ` : `
                    <button id="ch1MedFinishBtn" type="button" class="brush-gold-cta" style="padding:9px 28px;font-size:18px;${m.leftSec > 0 ? 'opacity:0.46;cursor:not-allowed;' : ''}" onclick="DaoanCh1.completeMeditation()">
                      ${m.leftSec > 0 ? `落笔出定（尚余 ${formatMMSS(m.leftSec)}）` : '落笔出定 · 步入散云海图 →'}
                    </button>
                  `}
                </div>
                ${m.status === 'running' ? `<div class="sans" style="font-size:11px;color:var(--muted);text-align:right;">注：「演示快捷」仅供原型审阅体验，真实课堂版由服务端计时校验，不可跳过。</div>` : ''}
              </div>
            `}
          </div>
        </div>
      </div>`;
  }

  /* ---- 5. 四 · 个人拼图：高精度水墨古海图五洲全图 + 教学包逐国核验散云 + 对比金石碑 ---- */
  function renderPuzzleSVG(nodes) {
    const chinaRateVal = parseFloat(ch1.puzzle.chinaRate) || DEMO_CHINA_REF.demoRatePer100k;
    const cnLit = ch1.puzzle.chinaAdded;

    function computeLabelBox(x, y, pos) {
      if (pos === 'top-right') return { rx: x - 14, ry: y - 34, tx: x + 32, ty: y - 20 };
      if (pos === 'left') return { rx: x - 102, ry: y - 10, tx: x - 56, ty: y + 4 };
      if (pos === 'bottom-right') return { rx: x - 20, ry: y + 14, tx: x + 26, ty: y + 28 };
      if (pos === 'bottom') return { rx: x - 46, ry: y + 14, tx: x, ty: y + 28 };
      return { rx: x - 46, ry: y - 34, tx: x, ty: y - 20 };
    }

    return `
      <svg class="ch1-map-svg" viewBox="0 0 1120 480" role="img" aria-label="高精度水墨古海图 · 五洲个人散云世界地图">
        <defs>
          <radialGradient id="ch1Ocean" cx="50%" cy="46%" r="60%">
            <stop offset="0%" stop-color="#261e15"/>
            <stop offset="62%" stop-color="#140f0b"/>
            <stop offset="100%" stop-color="#090705"/>
          </radialGradient>
          <linearGradient id="ch1LandFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#2e2419"/>
            <stop offset="100%" stop-color="#1b150f"/>
          </linearGradient>
          <radialGradient id="ch1StarGold" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#f6d88e" stop-opacity="0.62"/>
            <stop offset="55%" stop-color="#c9a25e" stop-opacity="0.18"/>
            <stop offset="100%" stop-color="#c9a25e" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="ch1StarChina" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#e85844" stop-opacity="0.72"/>
            <stop offset="55%" stop-color="#c94b38" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#c94b38" stop-opacity="0"/>
          </radialGradient>
          <filter id="ch1InkBlur" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4.5"/>
          </filter>
          <!-- 海浪细纹底样 -->
          <pattern id="ch1WavePat" width="48" height="24" patternUnits="userSpaceOnUse">
            <path d="M0,18 Q12,12 24,18 T48,18" fill="none" stroke="rgba(201,162,94,0.045)" stroke-width="0.9"/>
          </pattern>
        </defs>

        <!-- 古海图底幕与海浪暗纹 -->
        <rect x="0" y="0" width="1120" height="480" fill="url(#ch1Ocean)"/>
        <rect x="16" y="16" width="1088" height="448" fill="url(#ch1WavePat)"/>

        <!-- 古海图双线金边画框与四角回纹 -->
        <rect x="12" y="12" width="1096" height="456" fill="none" stroke="rgba(201,162,94,0.34)" stroke-width="1.2"/>
        <rect x="18" y="18" width="1084" height="444" fill="none" stroke="rgba(201,162,94,0.16)" stroke-width="0.8"/>

        <!-- 经纬线与赤道/回归线 -->
        <g stroke="rgba(201,162,94,0.10)" stroke-width="0.7" fill="none">
          <line x1="22" y1="96" x2="1098" y2="96" stroke-dasharray="3 6"/>
          <line x1="22" y1="196" x2="1098" y2="196" stroke-dasharray="4 5"/>
          <line x1="22" y1="272" x2="1098" y2="272" stroke="rgba(201,162,94,0.20)" stroke-dasharray="8 4"/>
          <line x1="22" y1="348" x2="1098" y2="348" stroke-dasharray="4 5"/>
          <line x1="22" y1="416" x2="1098" y2="416" stroke-dasharray="3 6"/>
          <line x1="184" y1="20" x2="184" y2="460" stroke-dasharray="2 7"/>
          <line x1="364" y1="20" x2="364" y2="460" stroke-dasharray="2 7"/>
          <line x1="544" y1="20" x2="544" y2="460" stroke="rgba(201,162,94,0.16)"/>
          <line x1="724" y1="20" x2="724" y2="460" stroke-dasharray="2 7"/>
          <line x1="904" y1="20" x2="904" y2="460" stroke-dasharray="2 7"/>
        </g>

        <!-- 高精度多段平滑水墨五洲大陆轮廓 -->
        <g fill="url(#ch1LandFill)" stroke="rgba(214,178,112,0.44)" stroke-width="1.15" stroke-linejoin="round">
          <!-- 北美洲（含阿拉斯加、哈得逊湾、佛罗里达、墨西哥与中美洲） -->
          <path d="M56,96 C72,78 96,74 118,80 L144,68 C178,56 226,52 268,58 C294,62 318,74 334,88 L314,104 L298,94 L288,112 L316,120 L348,116 C356,128 346,144 328,154 L308,164 L296,184 L298,198 L286,202 L276,188 L260,192 L248,208 L262,226 L282,238 L296,248 L284,254 L264,244 L244,228 L224,208 L206,192 L192,168 L178,176 L172,158 L158,136 L142,116 L112,112 L84,118 L64,110 Z"/>
          <!-- 格陵兰与冰岛 -->
          <path d="M368,36 C398,28 438,32 462,48 C468,64 452,88 430,96 C410,100 390,88 380,72 Z"/>
          <path d="M476,82 C486,78 498,82 496,90 C488,94 476,90 476,82 Z"/>
          <!-- 加勒比群岛 -->
          <path d="M294,212 C308,208 322,212 328,218 C316,222 302,220 294,212 Z"/>

          <!-- 南美洲（含安第斯西岸、巴西东突、巴塔哥尼亚尖端） -->
          <path d="M300,250 C324,244 352,250 376,266 L412,284 C434,296 444,314 438,334 C428,358 408,382 384,404 L362,434 C350,444 338,440 334,424 L330,390 C324,364 314,336 302,312 L292,284 C288,268 292,256 300,250 Z"/>

          <!-- 欧洲（含不列颠、伊比利亚、亚平宁靴、希腊与斯堪的纳维亚半岛） -->
          <path d="M518,162 L512,146 L526,136 L544,132 L554,122 L564,124 L568,108 C570,92 582,76 600,72 C614,70 624,78 622,92 L610,112 L598,118 L594,104 L584,112 L584,126 L608,124 L628,114 L640,126 L636,154 L618,168 L602,164 L592,178 L582,174 L580,158 L566,156 L574,172 L564,176 L550,158 L536,162 L528,174 L516,172 Z"/>
          <!-- 不列颠群岛 -->
          <path d="M522,118 C528,112 536,116 538,128 C532,134 522,132 522,118 Z"/>

          <!-- 非洲（含马格里布、几内亚湾、非洲之角、好望角与马达加斯加） -->
          <path d="M510,192 C534,182 566,184 596,192 L626,198 L644,226 L666,246 L678,248 C680,264 666,286 650,304 L636,342 C626,368 610,392 590,400 C574,398 564,378 558,354 L548,312 L540,282 C522,276 502,268 494,250 C486,232 492,206 510,192 Z"/>
          <path d="M656,338 C664,332 672,340 668,362 C660,368 652,356 656,338 Z"/>

          <!-- 亚洲主体（含阿拉伯半岛、印度次大陆、中南半岛、中国东岸辽东/山东/东南与西伯利亚） -->
          <path d="M636,120 L656,88 C696,68 754,58 820,62 C886,66 952,74 1004,90 C1022,98 1020,114 996,124 L966,122 L950,142 L928,136 L918,158 L902,154 L908,172 C906,190 894,206 876,216 L860,218 L852,238 L860,256 L844,268 L832,254 L824,234 L812,240 L798,218 L786,238 L774,258 C766,264 758,258 752,242 L742,216 L726,214 L710,202 L696,212 L680,226 L658,232 L642,212 L636,194 L658,184 L654,172 L624,170 L628,154 Z"/>
          <!-- 斯里兰卡、台湾、海南 -->
          <path d="M778,266 C782,264 785,270 781,274 C776,274 775,268 778,266 Z"/>
          <path d="M896,208 C901,206 902,216 898,221 C894,220 894,211 896,208 Z"/>
          <!-- 日本列岛（北海道 / 本州 / 九州） -->
          <path d="M956,134 C964,130 974,136 970,144 C962,148 954,142 956,134 Z"/>
          <path d="M954,150 C962,152 962,166 950,176 C940,182 930,180 932,172 C942,168 948,158 954,150 Z"/>
          <path d="M926,184 C932,182 934,190 928,194 C923,192 923,186 926,184 Z"/>
          <!-- 东南亚群岛（苏门答腊、爪哇、婆罗洲、菲律宾） -->
          <path d="M826,274 L848,292 L842,298 L820,280 Z"/>
          <path d="M852,298 L882,302 L880,308 L850,304 Z"/>
          <path d="M866,268 C878,262 888,272 884,288 C872,292 862,282 866,268 Z"/>
          <path d="M902,232 C908,230 914,244 908,256 C902,254 898,240 902,232 Z"/>

          <!-- 大洋洲（澳大利亚大陆 + 塔斯马尼亚 + 新西兰） -->
          <path d="M880,334 C904,322 938,320 966,332 C984,344 992,368 982,392 C968,408 944,412 922,404 C900,398 880,388 874,368 C870,352 872,340 880,334 Z"/>
          <path d="M956,416 C962,416 964,422 958,424 C953,424 952,418 956,416 Z"/>
          <path d="M1018,400 C1024,394 1030,404 1022,422 C1016,426 1012,412 1018,400 Z"/>
        </g>

        <!-- 五洲古籍地名水印 -->
        <g fill="rgba(214,180,118,0.22)" font-family="STKaiti, Kaiti SC, serif" font-size="14" letter-spacing="4">
          <text x="176" y="128">北美洲</text>
          <text x="342" y="366">南美洲</text>
          <text x="530" y="156">欧洲</text>
          <text x="564" y="294">非洲</text>
          <text x="720" y="128">亚洲</text>
          <text x="904" y="374">大洋洲</text>
        </g>

        <!-- 精致八方位古风罗盘玫瑰 -->
        <g transform="translate(88, 392)">
          <circle cx="0" cy="0" r="34" fill="rgba(12,9,7,0.52)" stroke="rgba(201,162,94,0.42)" stroke-width="1"/>
          <circle cx="0" cy="0" r="26" fill="none" stroke="rgba(201,162,94,0.24)" stroke-dasharray="2 3" stroke-width="0.8"/>
          <polygon points="0,-30 5,-6 0,0 -5,-6" fill="#e6c684"/>
          <polygon points="0,30 5,6 0,0 -5,6" fill="rgba(201,162,94,0.34)"/>
          <polygon points="-30,0 -6,-5 0,0 -6,5" fill="rgba(201,162,94,0.34)"/>
          <polygon points="30,0 6,-5 0,0 6,5" fill="rgba(201,162,94,0.48)"/>
          <circle cx="0" cy="0" r="3" fill="#a83226" stroke="#f6dfa8" stroke-width="0.9"/>
          <text x="0" y="-38" text-anchor="middle" fill="#e6c684" font-family="STKaiti,serif" font-size="11">北</text>
          <text x="0" y="46" text-anchor="middle" fill="rgba(201,162,94,0.5)" font-family="STKaiti,serif" font-size="9.5">南</text>
          <text x="-41" y="4" text-anchor="middle" fill="rgba(201,162,94,0.5)" font-family="STKaiti,serif" font-size="9.5">西</text>
          <text x="41" y="4" text-anchor="middle" fill="rgba(201,162,94,0.5)" font-family="STKaiti,serif" font-size="9.5">东</text>
        </g>

        <text x="1088" y="454" text-anchor="end" fill="rgba(214,180,118,0.40)" font-size="11" font-family="PingFang SC, sans-serif">
          五洲散云古海图 · 演示数据（每 10 万人死亡率）
        </text>

        <!-- 若中国点亮，绘制东方神州连向已散云国家的金线弧脉 -->
        ${cnLit ? `
          <g stroke="rgba(226,112,88,0.42)" stroke-width="1.2" stroke-dasharray="5 4" fill="none">
            ${nodes.filter(s => s.verified).map(s =>
              `<path d="M ${DEMO_CHINA_REF.mapX},${DEMO_CHINA_REF.mapY} Q ${(DEMO_CHINA_REF.mapX + s.country.mapX)/2},${Math.min(DEMO_CHINA_REF.mapY, s.country.mapY) - 52} ${s.country.mapX},${s.country.mapY}"/>`
            ).join('')}
          </g>
        ` : ''}

        <!-- 六国云块与个人核验散云星芒 -->
        ${nodes.map(s => {
          const x = s.country.mapX;
          const y = s.country.mapY;
          const isLit = s.verified;
          const isSelected = ch1.puzzle.selectedMapId === s.country.id;
          const justCleared = ch1.puzzle.justDispersedId === s.country.id;

          if (!isLit) {
            const isMinePending = s.isMine;
            const isReadyPkg = s.status === 'ready_pkg';
            const labelTxt = isMinePending
              ? `领国·${s.country.name}（点击散云）`
              : (isReadyPkg ? `${s.country.name}（点击核验）` : `${s.country.name}（打坐后解锁）`);
            const cloudLabelAbove = s.country.labelPos === 'top' || s.country.labelPos === 'top-right';
            const cRectY = cloudLabelAbove ? (y - 42) : (y + 15);
            const cTextY = cloudLabelAbove ? (y - 28) : (y + 29);
            const strokeCol = isMinePending ? '#f2d590' : (isReadyPkg ? '#9ad2b8' : 'rgba(180,168,158,0.52)');
            return `
              <g class="ch1-map-node" onclick="DaoanCh1.selectMapNode('${s.country.id}')">
                <!-- 多层半透明流动水墨云团遮罩 -->
                <g class="ch1-cloud-drift">
                  <g filter="url(#ch1InkBlur)">
                    <ellipse cx="${x}" cy="${y}" rx="42" ry="22" fill="${isMinePending ? 'rgba(206,168,98,0.34)' : (isReadyPkg ? 'rgba(99,150,127,0.26)' : 'rgba(130,118,108,0.30)')}"/>
                    <ellipse cx="${x - 20}" cy="${y + 6}" rx="28" ry="15" fill="rgba(26,21,17,0.88)"/>
                    <ellipse cx="${x + 22}" cy="${y + 4}" rx="26" ry="14" fill="rgba(34,27,21,0.84)"/>
                    <ellipse cx="${x + 2}" cy="${y - 8}" rx="24" ry="12" fill="rgba(44,35,26,0.72)"/>
                  </g>
                  <path d="M${x - 28},${y + 4} Q${x - 14},${y - 14} ${x + 4},${y - 6} Q${x + 22},${y - 14} ${x + 30},${y + 4} Z"
                        fill="${isMinePending ? 'rgba(230,198,132,0.18)' : 'rgba(180,168,158,0.14)'}"
                        stroke="${strokeCol}" stroke-width="0.9"/>
                </g>
                <polygon points="${x},${y - 7} ${x + 7},${y} ${x},${y + 7} ${x - 7},${y}"
                         fill="rgba(16,12,9,0.94)" stroke="${strokeCol}" stroke-width="${isSelected ? 2 : 1.4}" stroke-dasharray="2 2"/>
                <rect x="${x - 68}" y="${cRectY}" width="136" height="20" rx="2" fill="rgba(12,9,7,0.88)" stroke="${strokeCol}" stroke-width="0.8"/>
                <text x="${x}" y="${cTextY}" text-anchor="middle" fill="${isMinePending ? '#f5dfa8' : (isReadyPkg ? '#cde8da' : 'rgba(200,188,172,0.76)')}" font-size="11" font-family="PingFang SC, sans-serif">
                  ${labelTxt}
                </text>
              </g>`;
          }

          const lb = computeLabelBox(x, y, s.country.labelPos);
          return `
            <g class="ch1-map-node" onclick="DaoanCh1.selectMapNode('${s.country.id}')">
              ${justCleared ? `<circle class="ch1-disperse-burst" cx="${x}" cy="${y}" r="36" fill="none" stroke="#f6dfa8" stroke-width="3" style="transform-origin:${x}px ${y}px;"/>` : ''}
              <circle cx="${x}" cy="${y}" r="${s.isMine ? 34 : 24}" fill="url(#ch1StarGold)"/>
              <circle class="ch1-node-halo" cx="${x}" cy="${y}" r="${s.isMine || isSelected ? 15 : 10}" fill="none"
                      stroke="${s.isMine ? '#fff0c2' : '#8ed4b6'}"
                      stroke-width="${s.isMine || isSelected ? 1.6 : 1}" stroke-opacity="0.82"/>
              <!-- 四芒鎏金星标 -->
              <polygon points="${x},${y - 8} ${x + 3},${y - 3} ${x + 8},${y} ${x + 3},${y + 3} ${x},${y + 8} ${x - 3},${y + 3} ${x - 8},${y} ${x - 3},${y - 3}"
                       fill="${s.isMine ? '#fff2c8' : '#e6c684'}"/>
              <rect x="${lb.rx}" y="${lb.ry}" width="92" height="20" rx="2" fill="rgba(14,11,8,0.90)" stroke="${s.isMine ? '#f2d590' : '#7cc4a5'}" stroke-width="0.9"/>
              <text x="${lb.tx}" y="${lb.ty}" text-anchor="middle" fill="${s.isMine ? '#fff2c8' : '#f0e2ca'}" font-size="11" font-family="PingFang SC, sans-serif">
                ${s.country.name} · ${s.rate}
              </text>
            </g>`;
        }).join('')}

        <!-- 神州 · 中国节点（东方朱砂鎏金印芒） -->
        ${cnLit ? `
          <g class="ch1-map-node" onclick="DaoanCh1.selectMapNode('cn')">
            <circle cx="${DEMO_CHINA_REF.mapX}" cy="${DEMO_CHINA_REF.mapY}" r="38" fill="url(#ch1StarChina)"/>
            <circle cx="${DEMO_CHINA_REF.mapX}" cy="${DEMO_CHINA_REF.mapY}" r="15" fill="none" stroke="#f09278" stroke-width="1.5"/>
            <polygon points="${DEMO_CHINA_REF.mapX},${DEMO_CHINA_REF.mapY - 9} ${DEMO_CHINA_REF.mapX + 3.5},${DEMO_CHINA_REF.mapY - 3.5} ${DEMO_CHINA_REF.mapX + 9},${DEMO_CHINA_REF.mapY} ${DEMO_CHINA_REF.mapX + 3.5},${DEMO_CHINA_REF.mapY + 3.5} ${DEMO_CHINA_REF.mapX},${DEMO_CHINA_REF.mapY + 9} ${DEMO_CHINA_REF.mapX - 3.5},${DEMO_CHINA_REF.mapY + 3.5} ${DEMO_CHINA_REF.mapX - 9},${DEMO_CHINA_REF.mapY} ${DEMO_CHINA_REF.mapX - 3.5},${DEMO_CHINA_REF.mapY - 3.5}"
                     fill="#eb5c48" stroke="#fff2d2" stroke-width="1"/>
            <rect x="${DEMO_CHINA_REF.mapX - 58}" y="${DEMO_CHINA_REF.mapY - 36}" width="102" height="21" rx="2" fill="rgba(128,30,22,0.92)" stroke="#f0c87c" stroke-width="0.95"/>
            <text x="${DEMO_CHINA_REF.mapX - 7}" y="${DEMO_CHINA_REF.mapY - 21}" text-anchor="middle" fill="#fff4df" font-size="11.5" font-weight="600" font-family="PingFang SC, sans-serif">
              神州中国 · ${Number(chinaRateVal).toFixed(2)}
            </text>
          </g>
        ` : `
          <g class="ch1-map-node" onclick="DaoanCh1.selectMapNode('cn')">
            <circle cx="${DEMO_CHINA_REF.mapX}" cy="${DEMO_CHINA_REF.mapY}" r="14" fill="rgba(168,50,38,0.16)" stroke="rgba(226,96,78,0.72)" stroke-width="1.2" stroke-dasharray="3 3"/>
            <polygon points="${DEMO_CHINA_REF.mapX},${DEMO_CHINA_REF.mapY - 6} ${DEMO_CHINA_REF.mapX + 6},${DEMO_CHINA_REF.mapY} ${DEMO_CHINA_REF.mapX},${DEMO_CHINA_REF.mapY + 6} ${DEMO_CHINA_REF.mapX - 6},${DEMO_CHINA_REF.mapY}"
                     fill="rgba(168,50,38,0.45)" stroke="#f09278" stroke-width="1.2"/>
            <rect x="${DEMO_CHINA_REF.mapX - 62}" y="${DEMO_CHINA_REF.mapY - 36}" width="114" height="20" rx="2" fill="rgba(54,18,14,0.88)" stroke="rgba(226,104,88,0.62)" stroke-width="0.8"/>
            <text x="${DEMO_CHINA_REF.mapX - 5}" y="${DEMO_CHINA_REF.mapY - 22}" text-anchor="middle" fill="#f7c4bc" font-size="11" font-family="PingFang SC, sans-serif">
              神州中国（点击点亮）
            </text>
          </g>
        `}
      </svg>`;
  }

  function renderPuzzle() {
    const myC = getDrawnCountry();
    if (!myC) return renderBrief();
    const dual = getNormDualDisplay(myC);
    const nodes = getPersonalPuzzleNodes();
    const myNode = nodes.find(s => s.isMine);
    const medDone = ch1.meditate.status === 'completed';
    const verifiedCount = nodes.filter(s => s.verified).length;
    const allCleared = verifiedCount >= nodes.length;

    const focusNode = nodes.find(n => n.country.id === ch1.puzzle.selectedMapId)
      || nodes.find(n => !n.verified && n.unlocked)
      || myNode;

    const litEntries = nodes
      .filter(s => s.verified)
      .map(s => ({ id: s.country.id, name: `${s.country.name}${s.isMine ? '（领国）' : ''}`, rate: s.rate, isMine: s.isMine, isChina: false }));

    const cnRate = parseFloat(ch1.puzzle.chinaRate);
    if (ch1.puzzle.chinaAdded && Number.isFinite(cnRate) && cnRate > 0) {
      litEntries.push({ id: 'cn', name: '神州 · 中国', rate: Number(cnRate.toFixed(2)), isMine: false, isChina: true });
    }
    litEntries.sort((a, b) => b.rate - a.rate);
    const maxRate = Math.max(16, ...litEntries.map(e => e.rate));
    const avgRate = litEntries.length ? (litEntries.reduce((a, b) => a + b.rate, 0) / litEntries.length) : 0;

    const highest = litEntries[0];
    const predC = ch1.meditate.predictedCountryId ? getCountry(ch1.meditate.predictedCountryId) : null;
    const locked = isMeditationNoAiLocked();

    return `
      ${renderBookmarkStrip('高精度古海图五洲个人拼图 · 独立核验教学包各国资料并逐一散云（全程个人独立推进）')}

      <div class="ch1-chart-frame">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px;">
          <div>
            <span class="kaiti" style="font-size:22px;color:var(--gold-bright);">五洲散云 · 个人独立古海图拼合</span>
            <span class="sans" style="font-size:12px;color:var(--ink-3);margin-left:10px;">个人核验教学包各国并逐一散云 · 已散云 <strong class="tabular" style="color:var(--gold-bright);">${verifiedCount} / ${nodes.length}</strong> 国</span>
          </div>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
            ${!myNode.verified ? `
              <button type="button" class="brush-gold-cta" style="padding:7px 22px;font-size:16px;" onclick="DaoanCh1.verifyCountryCloud('${myC.id}')">
                归位本人领国（${myC.name}）
              </button>
            ` : `<span class="ch1-tag is-jade">✓ 本人领国（${myC.name}）云散星现</span>`}
            ${!medDone ? `
              <button type="button" class="brush-ink-btn" style="font-size:13px;padding:5px 14px;" onclick="DaoanCh1.goStep('meditate')">
                完成 300 秒打坐以解锁其余 5 国 →
              </button>
            ` : (allCleared
              ? `<span class="ch1-tag is-jade">✓ 教学包六国已全部个人核验散云</span>`
              : `<span class="ch1-tag">教学包其余国家已开放 · 点击下方逐一核验散云</span>`)}
          </div>
        </div>

        ${!dual.isPer100k && dual.hasUserVal ? `
          <div class="sans" style="margin-bottom:10px;padding:7px 12px;background:rgba(24,18,12,0.72);border-left:2px solid var(--gold);font-size:11.8px;color:var(--ink-2);">
            口径对照说明：你在「归一」保留的自选口径为 <strong class="tabular" style="color:var(--gold-bright);">${esc(dual.userText)}</strong>；本海图与下方对比碑另列「每 10 万人统一参考口径（<strong class="tabular" style="color:#9ad2b8;">${dual.refPer100k.toFixed(2)}</strong>）」用于六国横向对照。
          </div>
        ` : ''}

        ${renderPuzzleSVG(nodes)}

        <div class="ch1-country-roster">
          ${nodes.map(s => {
            const isSel = focusNode && focusNode.country.id === s.country.id;
            const cls = `${s.isMine ? 'is-mine' : ''} ${s.verified ? 'is-verified' : ''} ${!s.unlocked ? 'is-locked-pkg' : ''} ${isSel ? 'is-selected' : ''}`;
            const st = s.verified
              ? `已核验散云 · ${s.rate}`
              : (s.isMine ? '本人领国 · 待散云' : (s.unlocked ? '教学包 · 点击核验' : '打坐出定后解锁'));
            return `
              <div class="ch1-roster-item ${cls}" onclick="DaoanCh1.selectMapNode('${s.country.id}')">
                <div style="color:${s.isMine ? 'var(--gold-bright)' : 'var(--ink)'};font-weight:500;">${s.country.name}${s.isMine ? '（领国）' : ''} · ${s.country.seal}</div>
                <div class="tabular" style="color:${s.verified ? '#9ad2b8' : (s.isMine ? 'var(--gold-bright)' : (s.unlocked ? 'var(--ink-2)' : 'var(--muted)'))};margin-top:2px;">${st}</div>
              </div>`;
          }).join('')}
        </div>

        <!-- 教学包国别资料个人核验笺 -->
        ${focusNode ? `
          <div class="ch1-pkg-digest">
            <div style="flex:1;min-width:260px;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                <span class="kaiti" style="font-size:18px;color:var(--gold-bright);">教学包资料核验 · ${focusNode.country.name}（${focusNode.country.continent}）</span>
                <span class="ch1-tag ${focusNode.verified ? 'is-jade' : ''}">${focusNode.isMine ? '本人领国' : '教学包对照国'} · ${focusNode.verified ? '已核验散云' : (focusNode.unlocked ? '待核验散云' : '待打坐解锁')}</span>
              </div>
              ${focusNode.unlocked ? `
                <div class="sans" style="font-size:12px;color:var(--ink-2);line-height:1.65;">
                  演示年 ${focusNode.country.year} · 原始亡数 <strong class="tabular">${focusNode.country.rawDeaths.toLocaleString()} 人</strong>（${esc(focusNode.country.rawPeriod)}）· 常住人口 <strong class="tabular">${focusNode.country.populationWan.toLocaleString()} 万人</strong> · 每 10 万人参考口径 <strong class="tabular" style="color:#9ad2b8;">${focusNode.rate.toFixed(2)}</strong>。<br/>
                  <span style="color:var(--ink-3);">特征摘录：${esc(focusNode.country.shortFeature)}</span>
                </div>
              ` : `
                <div class="sans" style="font-size:12px;color:var(--ink-3);line-height:1.65;">
                  请先完成「三 · 打坐 5 分钟（禁字诀）」并提交独立判断，系统将开放教学包内其余 5 国原始摘录供你逐一核验并散云入图。
                </div>
              `}
            </div>
            <div>
              ${focusNode.verified ? `
                <span class="ch1-tag is-jade">✓ 已完成个人核验并散云</span>
              ` : (focusNode.unlocked ? `
                <button type="button" class="brush-gold-cta" style="padding:7px 22px;font-size:16px;" onclick="DaoanCh1.verifyCountryCloud('${focusNode.country.id}')">
                  核验无误 · 散云入图（${focusNode.country.name}）
                </button>
              ` : `
                <button type="button" class="brush-ink-btn" onclick="DaoanCh1.goStep('meditate')">前往打坐静思 →</button>
              `)}
            </div>
          </div>
        ` : ''}
      </div>

      <div class="ch1-work-grid">
        <!-- 左：东方神州中国云匣 -->
        <div class="ch1-stamp-tray">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
            <div>
              <div class="kaiti" style="font-size:21px;color:var(--gold-bright);">神州云匣 · 补充中国对比数据</div>
              <div class="sans" style="font-size:11.5px;color:var(--ink-3);">填妥后海图东方以朱砂鎏金印芒点亮并连出五洲金线弧脉</div>
            </div>
            <button type="button" class="ch1-action-pill" style="padding:5px 12px;font-size:13px;" ${locked ? 'disabled' : ''} onclick="DaoanCh1.toggleChinaHelper()">
              ${ch1.puzzle.chinaHelperShown ? '收起参考' : '老猴子查中国口径'}
            </button>
          </div>

          ${ch1.puzzle.chinaHelperShown ? `
            <div class="ch1-monkey-bubble" style="margin-bottom:10px;">
              <div><strong style="color:var(--gold-bright);">演示占位参考（非真实官方统计）：</strong>${DEMO_CHINA_REF.year} 年参考值约 <strong class="tabular">${DEMO_CHINA_REF.demoRatePer100k}</strong> 人 / 10 万人。</div>
              <div style="margin-top:3px;">${DEMO_CHINA_REF.note}</div>
              <button type="button" class="brush-ink-btn" style="margin-top:6px;padding:2px 10px;font-size:12.5px;" onclick="DaoanCh1.applyChinaDemoDraft()">填入演示参考草稿</button>
            </div>
          ` : ''}

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin-bottom:10px;">
            <div class="ch1-field">
              <label for="ch1CnYear">中国对比年份（演示）</label>
              <input id="ch1CnYear" class="ink-input tabular" value="${esc(ch1.puzzle.chinaYear)}" oninput="DaoanCh1.setChinaField('chinaYear', this.value)" />
            </div>
            <div class="ch1-field">
              <label for="ch1CnRate">每 10 万人死亡率演示值</label>
              <input id="ch1CnRate" type="number" step="0.01" class="ink-input tabular" value="${esc(ch1.puzzle.chinaRate)}" placeholder="如 ${DEMO_CHINA_REF.demoRatePer100k}" oninput="DaoanCh1.setChinaField('chinaRate', this.value)" />
            </div>
            <div class="ch1-field" style="grid-column:span 2;">
              <label for="ch1CnSource">数据来源与口径注记（7日/30日差异）</label>
              <input id="ch1CnSource" class="ink-input" value="${esc(ch1.puzzle.chinaSource)}" placeholder="注明数据来源与口径差异说明" oninput="DaoanCh1.setChinaField('chinaSource', this.value)" />
            </div>
            <div class="ch1-field" style="grid-column:span 2;">
              <label for="ch1CnNote">国内外对比简析</label>
              <textarea id="ch1CnNote" class="ink-textarea" style="min-height:60px;font-size:13px;" placeholder="写下神州中国与五洲各国横向对照的核心洞察……" oninput="DaoanCh1.setChinaField('chinaNote', this.value)">${esc(ch1.puzzle.chinaNote)}</textarea>
            </div>
          </div>

          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
            <button type="button" class="brush-gold-cta" style="padding:8px 24px;font-size:17px;" onclick="DaoanCh1.saveChinaComparison()">
              ${ch1.puzzle.chinaAdded ? '刷新神州对比印芒' : '点亮神州 · 刷新对比碑'}
            </button>
            ${!ch1.puzzle.chinaAdded ? `<button type="button" class="brush-ink-btn" style="font-size:13px;" onclick="DaoanCh1.applyChinaDemoDraft()">一键填演示示例</button>` : ''}
          </div>
        </div>

        <!-- 右：暗漆鎏金水平对比碑图 + 打坐预判朱砂印 -->
        <div class="ch1-stele-panel">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;">
              <img src="../wukong-ui-refs/08_ui_ornaments_icons/ui_divider_left.png" alt="" style="height:22px;opacity:0.75;" />
              <span class="kaiti" style="font-size:21px;color:var(--gold-bright);">五洲水平对比金石碑</span>
              <img src="../wukong-ui-refs/08_ui_ornaments_icons/ui_divider_right.png" alt="" style="height:22px;opacity:0.75;" />
            </div>
            <span class="sans tabular" style="font-size:12px;color:var(--gold-soft);">每 10 万人均线 ${litEntries.length ? avgRate.toFixed(2) : '—'}</span>
          </div>

          <div class="ch1-bar-list">
            ${litEntries.length ? litEntries.map(e => {
              const pct = Math.min(100, (e.rate / maxRate) * 100);
              const avgPct = Math.min(100, (avgRate / maxRate) * 100);
              const fillCls = e.isChina ? 'is-china' : (e.isMine ? 'is-mine' : '');
              return `
                <div class="ch1-bar-row">
                  <span style="color:${e.isChina ? '#f6a89c' : (e.isMine ? 'var(--gold-bright)' : 'var(--ink-2)')};font-weight:${e.isChina || e.isMine ? 600 : 400};">${esc(e.name)}</span>
                  <div class="ch1-bar-track">
                    <div class="ch1-bar-fill ${fillCls}" style="width:${pct.toFixed(1)}%;"></div>
                    <span class="ch1-avg-tick" style="left:${avgPct.toFixed(1)}%;" title="当前入图均值 ${avgRate.toFixed(2)}"></span>
                  </div>
                  <span class="tabular" style="text-align:right;color:${e.isChina ? '#f6a89c' : 'var(--gold-bright)'};">${e.rate.toFixed(2)}</span>
                </div>`;
            }).join('') : `<div class="sans" style="font-size:12.5px;color:var(--muted);padding:14px 0;">尚无已散云国家，请先归位本人领国并逐一核验教学包其余国家。</div>`}
          </div>

          <!-- 打坐预判 vs 演示实测最高国对照朱砂印 -->
          <div class="ch1-diag-box ${predC && highest && predC.id === highest.id ? 'is-jade' : 'is-amber'}" style="margin-top:6px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;flex-wrap:wrap;">
              <strong style="color:var(--gold-bright);">◆ 打坐预判 vs 演示实测对照</strong>
              ${predC && highest ? `<span class="ch1-verdict-seal">${predC.id === highest.id ? '预判吻合' : '直觉反差 · 归一破迷'}</span>` : ''}
            </div>
            ${predC ? `
              <div>你打坐时举牌预判最高国为 <strong>「${predC.name}」</strong>；当前已入图最高值为 <strong>「${highest ? highest.name : '—'}」（${highest ? highest.rate.toFixed(2) : '—'} / 10 万人）</strong>。</div>
              <div style="font-size:11.8px;opacity:0.88;margin-top:4px;">${highest && predC.id === highest.id ? '直觉与归一化结果高度吻合，可在呈卷时结合暴露分母与车型结构深化论证。' : '绝对死亡人数与每 10 万人死亡率排名出现反差——正是「归一」剔除人口错觉的核心收获！'}</div>
            ` : `
              <div>尚未在「三 · 打坐 5 分钟」举牌预判最高国，完成后此处将自动盖下预判对照朱砂印。</div>
            `}
          </div>

          <div style="margin-top:16px;display:flex;justify-content:flex-end;">
            <button type="button" class="brush-gold-cta" style="padding:9px 28px;font-size:18px;${!(allCleared && ch1.puzzle.chinaAdded) ? 'opacity:0.54;' : ''}" onclick="DaoanCh1.goStep('submit')">
              收图入匣 · 前往呈卷 →
            </button>
          </div>
        </div>
      </div>`;
  }

  /* ---- 6. 五 · 个人提交：五符入匣 + 钤印呈卷书匣（交卷即锁定自评 20%） ---- */
  function renderSubmit() {
    const c = getDrawnCountry();
    if (!c) return renderBrief();
    const checks = getProcessChecklist();
    const doneCount = checks.filter(x => x.done).length;
    const sub = ch1.submission;
    const isLocked = !!(sub.submitted || sub.selfLocked);

    const starTiers = [
      { band: '基础达成', stars: '★☆☆', desc: '流程齐全' },
      { band: '稳健扎实', stars: '★★☆', desc: '口径清晰' },
      { band: '深入独到', stars: '★★★', desc: '思辨透彻' }
    ];

    return `
      ${renderBookmarkStrip('五符入匣验真 · 自评 20%（交卷锁定）+ 双师 60%（双席均值）+ AI 20%（自动计入）')}
      <div class="ch1-casket-grid">
        <!-- 左案：雕花暗漆「五符验匣」 -->
        <div class="ch1-wood-casket">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div>
              <div class="kaiti" style="font-size:23px;color:var(--gold-bright);">雕花暗漆 · 五符验匣</div>
              <div class="sans" style="font-size:12px;color:var(--ink-3);">已入匣发亮 <strong class="tabular" style="color:var(--gold-bright);">${doneCount} / ${checks.length}</strong> 枚金石玉符（点击空槽可直达补齐）</div>
            </div>
            <span class="seal-h">${doneCount === 5 ? '五符俱全' : '尚缺玉符'}</span>
          </div>

          <div class="ch1-talisman-grid">
            ${checks.map(item => `
              <button type="button" class="ch1-talisman-slot ${item.done ? 'is-seated' : ''}" onclick="DaoanCh1.goStep('${item.id}')" title="${item.done ? '已入匣' : '点击补齐：' + item.short}">
                ${svgTalismanGlyph(item.id, item.done)}
                <div class="ch1-talisman-title">${item.talisman}</div>
                <div class="ch1-talisman-state">${item.done ? '◆ 已入匣' : '◇ 去补齐'}</div>
              </button>
            `).join('')}
          </div>

          <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:14px;">
            ${checks.map(item => `
              <div class="sans" style="display:flex;justify-content:space-between;font-size:12px;padding:5px 10px;background:rgba(10,8,6,0.56);border-left:2px solid ${item.done ? '#63967f' : 'rgba(201,162,94,0.22)'};">
                <span style="color:${item.done ? 'var(--ink)' : 'var(--ink-3)'};">${item.talisman} · ${esc(item.label)}</span>
                <span style="color:${item.done ? '#9ad2b8' : 'var(--muted)'};">${item.done ? '✓' : '待补'}</span>
              </div>
            `).join('')}
          </div>

          <div class="ink-line" style="margin:12px 0;"></div>
          <div class="sans" style="font-size:12px;color:var(--ink-2);">
            <div style="display:flex;justify-content:space-between;color:var(--gold-bright);font-weight:600;">
              <span>三主体异步结算比例（无生生互评）</span>
              <span class="tabular">20% : 60% : 20%</span>
            </div>
            <div class="ch1-weight-bar" aria-hidden="true">
              <div class="ch1-wb-self"></div><div class="ch1-wb-dual"></div><div class="ch1-wb-ai"></div>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--ink-3);margin-bottom:8px;">
              <span>自评 20%（交卷锁定）</span><span>双师 60%（双席取均值）</span><span>AI 20%（自动计入）</span>
            </div>
            <div style="color:var(--ink-3);line-height:1.58;">
              <strong>正式评分量表待客户配置，当前试跑班不补算正式总分</strong>；缺项保持「待评价」绝不计 0 分，钤印呈卷后立即启封终幕长卷并解锁卷二。
            </div>
          </div>
        </div>

        <!-- 右案：宣纸暗墨呈卷书匣 -->
        <div class="ch1-submit-casket">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap;">
            <div>
              <div class="kaiti" style="font-size:23px;color:var(--gold-bright);">宣纸呈卷书匣 · 个人独立交付</div>
              <div class="sans" style="font-size:11.8px;color:var(--ink-3);">个人领国：${c.name} · 平台内记录 + 项目报告卷轴 + 自评 20%</div>
            </div>
            ${isLocked ? `<span class="ch1-tag is-jade">✓ 已呈卷 · 自评锁定</span>` : ''}
          </div>

          <div style="display:flex;flex-direction:column;gap:12px;">
            <div class="ch1-field">
              <label for="ch1SubSummary">一、个人核心结论卷笺（${c.name}口径核对与成因剖析）</label>
              <textarea id="ch1SubSummary" class="ink-textarea" style="min-height:66px;font-size:13px;" ${isLocked ? 'readonly disabled' : ''} placeholder="概括你所领国家（${c.name}）的统计口径核对发现、归一化定位与事故成因核心结论……" oninput="DaoanCh1.setSubField('summary', this.value)">${esc(sub.summary)}</textarea>
            </div>

            <div class="ch1-field">
              <label for="ch1SubChina">二、五洲与神州对比启示卷笺</label>
              <textarea id="ch1SubChina" class="ink-textarea" style="min-height:66px;font-size:13px;" ${isLocked ? 'readonly disabled' : ''} placeholder="结合古海图五洲散云、中国对比碑与打坐预判反差，写出你的治理与工程启示……" oninput="DaoanCh1.setSubField('chinaInsight', this.value)">${esc(sub.chinaInsight)}</textarea>
            </div>

            <!-- 可视化「系附报告卷轴」槽位 -->
            <div class="ch1-field">
              <label>三、系附报告卷轴槽（支持 PDF / Word / PPT / Markdown）</label>
              <div class="ch1-scroll-cradle">
                ${!isLocked ? `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                    <label for="ch1FileInput" class="ch1-action-pill" style="margin:0;display:inline-flex;align-items:center;gap:6px;padding:5px 14px;font-size:13.5px;">
                      <span>选择本地报告文件</span>
                      <input id="ch1FileInput" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.md,.txt,.xlsx" onchange="DaoanCh1.handleFileSelected(this)" style="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;" />
                    </label>
                    <button type="button" class="brush-ink-btn" style="padding:3px 12px;font-size:12.5px;" onclick="DaoanCh1.attachDemoFile()">演示快捷：系附示例卷轴</button>
                  </div>
                ` : ''}

                ${sub.attachment ? `
                  <div class="ch1-tied-scroll">
                    <div style="display:flex;align-items:center;gap:12px;">
                      <!-- 金绳系卷 SVG -->
                      <svg width="46" height="30" viewBox="0 0 48 30" aria-hidden="true">
                        <rect x="4" y="6" width="40" height="18" rx="6" fill="#dfd0b0" stroke="#9e7a40" stroke-width="1.2"/>
                        <ellipse cx="7" cy="15" rx="3" ry="8" fill="#634525" stroke="#c9a25e" stroke-width="1"/>
                        <ellipse cx="41" cy="15" rx="3" ry="8" fill="#634525" stroke="#c9a25e" stroke-width="1"/>
                        <rect x="21" y="5" width="6" height="20" fill="#a83226" stroke="#f0d18d" stroke-width="0.9"/>
                        <path d="M24,25 L19,29 M24,25 L29,29" stroke="#f0d18d" stroke-width="1.3"/>
                      </svg>
                      <div class="sans">
                        <div style="font-size:12.5px;color:#fff2d6;font-weight:500;">${esc(sub.attachment.name)}</div>
                        <div class="tabular" style="font-size:11px;color:#9ad2b8;">${isLocked ? '已随呈卷封存 · ' : '金绳已系 · '}${esc(sub.attachment.sizeText)}</div>
                      </div>
                    </div>
                    ${!isLocked ? `<button type="button" class="top-link" style="color:#f4a299;" onclick="DaoanCh1.removeAttachment()">解绳移除</button>` : `<span class="ch1-tag is-jade">已封存</span>`}
                  </div>
                ` : `<div class="sans" style="font-size:11.5px;color:var(--muted);">卷轴槽尚空，可选择本地报告文件或点击右侧演示快捷系附一卷金绳报告。</div>`}
              </div>
            </div>

            <!-- 自评 20% 交互星阶标尺（交卷同步锁定不可修改） -->
            <div class="ch1-field" style="padding-top:8px;border-top:1px solid rgba(201,162,94,0.18);">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <label style="margin:0;">四、自评 20% 星阶标尺（随正式交卷同步锁定不可修改）</label>
                <span class="ch1-tag ${isLocked ? 'is-jade' : ''}">${isLocked ? '自评已锁定 · 只读' : '正式量表待配置 · 不伪造分值'}</span>
              </div>
              <div class="ch1-ruler-tiers" role="radiogroup" aria-label="自评档位标尺">
                ${starTiers.map(t => `
                  <button type="button" class="ch1-ruler-btn ${sub.selfBand === t.band ? 'active' : ''}" ${isLocked ? 'disabled' : ''} onclick="DaoanCh1.setSelfBand('${t.band}')">
                    <div style="color:var(--gold-bright);font-size:12px;letter-spacing:2px;">${t.stars}</div>
                    <div>${t.band}</div>
                    <div class="sans" style="font-size:10.5px;color:var(--muted);">${t.desc}</div>
                  </button>
                `).join('')}
              </div>
              <textarea id="ch1SubSelf" class="ink-textarea" style="min-height:56px;margin-top:8px;font-size:13px;" ${isLocked ? 'readonly disabled' : ''} placeholder="写下你的自评反思（AI 协作是否守界、口径理解与打坐独立思辨的收获与不足）……" oninput="DaoanCh1.setSubField('selfReflection', this.value)">${esc(sub.selfReflection)}</textarea>
              ${isLocked ? `
                <div class="ch1-lock-banner" role="status">
                  <strong>自评已随交卷锁定；</strong>正式评分量表待客户配置，当前试跑班不补算正式总分（双师 60% 双席取均值与 AI 20% 自动评分将异步结算，不阻塞后续关卡）。
                </div>
              ` : ''}
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-top:4px;">
              <span class="sans" style="font-size:11.8px;color:var(--ink-3);">
                ${sub.submitted ? `已正式钤印呈卷（${sub.snapshotVer} · ${sub.submittedAt}）` : '五符俱全、卷笺与报告卷轴备妥后即可钤印呈卷（呈卷后自评同步锁定）'}
              </span>
              ${sub.submitted ? `
                <button type="button" class="brush-gold-cta" style="padding:9px 28px;font-size:18px;" onclick="DaoanCh1.goStep('scroll')">
                  展开终幕 · 五洲散云长卷 →
                </button>
              ` : `
                <button type="button" class="ch1-great-seal-btn" onclick="DaoanCh1.submitPersonalWork()">
                  <span>钤印呈卷</span>
                </button>
              `}
            </div>
          </div>
        </div>
      </div>`;
  }

  /* ---- 7. 终幕 · 双木轴展开「五洲散云」互动长卷（仅正式呈卷后启封） ---- */
  function renderScroll() {
    const submitted = ch1.submission.submitted;
    // 防御性二次守卫：未正式呈卷绝不渲染通关祝词与「前往卷二」入口
    if (!submitted) {
      return `
        <div class="ch1-stele-panel" style="max-width:760px;margin:24px auto;text-align:center;padding:48px 34px;">
          <span class="seal-h" style="margin-bottom:14px;">长卷尚缄</span>
          <h2 class="ink-h1 stage-title" style="font-size:28px;margin-bottom:10px;">终幕长卷需正式钤印呈卷后方可启封</h2>
          <p class="sans" style="font-size:13.5px;color:var(--ink-2);max-width:520px;margin:0 auto 24px;line-height:1.78;">
            请先完成前面环节并在「五 · 个人提交」补齐五符验匣、系附报告卷轴并点击「钤印呈卷」，届时将同步锁定自评 20%、展开终幕长卷并开放前往卷二入口。
          </p>
          <button type="button" class="brush-gold-cta" style="padding:9px 32px;font-size:18px;" onclick="DaoanCh1.goStep('submit')">
            前往「五 · 个人提交」→
          </button>
        </div>`;
    }

    const c = getDrawnCountry();
    if (!c) return renderBrief();
    const dual = getNormDualDisplay(c);
    const nodesData = getPersonalPuzzleNodes();
    const predC = ch1.meditate.predictedCountryId ? getCountry(ch1.meditate.predictedCountryId) : null;
    const allRates = nodesData.map(s => ({ name: s.country.name, rate: s.rate }));
    allRates.sort((a, b) => b.rate - a.rate);
    const topDemo = allRates[0];

    const nodes = [
      {
        glyph: '签',
        title: '一 · 摇签领国',
        meta: `${c.name}（${c.seal}）`,
        detail: `你在古籍任务书签筒掣得个人领国「${c.name}」道路交通统计报告摘录（演示数据），全程个人独立推进与交付。`
      },
      {
        glyph: '译',
        title: '二 · 拨云四符',
        meta: `${ch1.verifyLogs.length} 痕 · ${ch1.aiCallCount} AI`,
        detail: `唤老猴子（DeepSeek）拨散羊皮残卷松烟（${ch1.aiCallCount} 次合规留痕），亲手核对并在年份/亡数/口径/分母四符盖下朱砂「已核」印（${ch1.verify.year || c.year} 年 / ${ch1.verify.rawDeaths || c.rawDeaths} 人）。`
      },
      {
        glyph: '衡',
        title: '三 · 天平归一',
        meta: dual.userCompact,
        detail: `于青铜双盘古天平择定口径并保留原单位：自选「${dual.unitName}」换算值为 ${dual.userText}；另列每 10 万人统一参考口径：${dual.refText}（共留存 ${ch1.normAttempts.length} 次校准轨迹）。`
      },
      {
        glyph: '香',
        title: '四 · 焚香散云',
        meta: predC ? `预判 ${predC.name} vs ${topDemo.name}` : '已完成打坐',
        detail: `浮屠雪景完成 300 秒打坐（禁字诀）无 AI 环节（${ch1.meditate.completedAt || '已完成'}），举牌预判最高国「${predC ? predC.name : '—'}」；出定后个人逐一核验教学包六国并散云，对照最高值「${topDemo.name}（${topDemo.rate.toFixed(2)} / 10 万人）」及神州中国（${ch1.puzzle.chinaRate || DEMO_CHINA_REF.demoRatePer100k} / 10 万人）。`
      },
      {
        glyph: '印',
        title: '五 · 钤印归档',
        meta: '已呈卷 · 自评锁定',
        detail: `五符俱全并已正式钤印呈卷（${ch1.submission.snapshotVer} · ${ch1.submission.submittedAt}），系附卷轴「${ch1.submission.attachment ? ch1.submission.attachment.name : '无'}」，自评标尺「${ch1.submission.selfBand}」已随交卷锁定不可修改；正式评分量表待客户配置，当前试跑班不补算正式总分。`
      }
    ];

    const focus = nodes[ch1.scrollFocusIdx] || nodes[0];

    return `
      <!-- 双木轴横向展开互动长卷 -->
      <div class="ch1-handscroll-wrap ${ch1.scrollFreshUnroll ? 'is-unrolling' : ''}">
        <div class="ch1-roller" aria-hidden="true"></div>
        <div class="ch1-handscroll-body">
          <img class="ch1-scroll-img" src="../wukong-ui-refs/06_six_chapters_scrolls/scroll_ch1_火照黑云.jpg" alt="卷一终幕双轴长卷 · 火照黑云" />
          <div class="ch1-scroll-overlay">
            <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:22px;flex-wrap:wrap;">
              <div style="max-width:780px;">
                <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;flex-wrap:wrap;">
                  <span class="seal-h">第一回 · 眼看喜</span>
                  <span class="ch1-tag is-jade">已正式呈卷 · 自评 20% 已锁定</span>
                  <span class="ch1-tag">演示数据 · 试跑班待配正式量表</span>
                </div>
                <h2 style="font-family:var(--display-zh);font-weight:700;font-synthesis:none;font-size:31px;letter-spacing:0.08em;color:var(--gold-bright);text-shadow:0 3px 18px rgba(0,0,0,0.94);">
                  五洲散云，恭喜你完成本关挑战 · 成绩待评
                </h2>
                <p class="sans" style="font-size:13px;color:var(--ink-2);margin-top:8px;line-height:1.65;">
                  评价口径：<strong>自评 20%（交卷已锁定）+ 双师 60%（双席取均值）+ AI 20%（自动计入不可手改）</strong>，无生生互评、不退回锁关；试跑班未配置正式量表前不补算正式总分，<strong>不阻塞步入下一卷</strong>。
                </p>
              </div>
              <div class="ch1-big-cinnabar-seal">五洲<br/>散云</div>
            </div>
          </div>
        </div>
        <div class="ch1-roller" aria-hidden="true"></div>
      </div>

      <!-- 五境回溯印记轴 -->
      <div class="ch1-stele-panel" style="max-width:1260px;margin:0 auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:6px;">
          <div class="kaiti" style="font-size:21px;color:var(--gold-bright);">五境回溯印记轴 · 点击印信复盘此程留痕</div>
          <span class="sans" style="font-size:11.5px;color:var(--muted);">已点亮「眼看喜」第一境根器 · 归一双口径准确存档</span>
        </div>

        <div class="ch1-seal-axis" role="tablist" aria-label="五境回溯印记">
          ${nodes.map((n, idx) => `
            <button type="button" class="ch1-axis-btn ${ch1.scrollFocusIdx === idx ? 'active' : ''}" onclick="DaoanCh1.selectScrollNode(${idx})">
              <span class="ch1-axis-medallion">${n.glyph}</span>
              <span class="kaiti" style="font-size:15px;">${n.title}</span>
              <span class="sans tabular" style="font-size:11px;color:var(--muted);">${esc(n.meta)}</span>
            </button>
          `).join('')}
        </div>

        <div style="padding:14px 18px;background:rgba(12,10,8,0.72);border-left:2.5px solid var(--gold);font-family:var(--sans);font-size:13px;color:var(--ink-2);line-height:1.72;">
          <strong style="color:var(--gold-bright);">${focus.title}：</strong>${esc(focus.detail)}
        </div>

        <!-- 归一双口径摘要条：终幕回顾始终如实保留自选原单位并另列每 10 万人参考口径 -->
        <div class="ch1-dual-strip" style="margin-top:12px;">
          <div class="ch1-dual-col">
            <span>个人归一保留原单位（${c.name}）</span>
            <strong class="tabular">${esc(dual.unitName)} · ${esc(dual.userText)}</strong>
          </div>
          <div class="ch1-dual-col" style="border-left:1px solid rgba(201,162,94,0.18);padding-left:12px;">
            <span>每 10 万人统一参考口径（跨国拼图对照）</span>
            <strong class="tabular" style="color:#9ad2b8;">${esc(dual.refText)}</strong>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;margin-top:20px;">
          <button type="button" class="brush-ink-btn" onclick="openView('home')">← 返回六境地图</button>
          <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
            <button type="button" class="brush-gold-cta" style="padding:10px 36px;font-size:19px;" onclick="openProject(2,'brief')">
              前往卷二 · 守望归途 →
            </button>
          </div>
        </div>
      </div>`;
  }

  /* ==================== 主挂载入口 ==================== */
  function renderProject() {
    injectStyles();
    const ch = global.getChapter ? global.getChapter(1) : null;
    if (!ch) return;

    if (global.state && STEPS.some(s => s.id === global.state.projTab)) {
      if (global.state.projTab === 'scroll' && !ch1.submission.submitted) {
        ch1.step = ch1.drawnCountryId ? 'submit' : 'brief';
        global.state.projTab = ch1.step;
      } else if (global.state.projTab !== 'brief' && !ch1.drawnCountryId) {
        ch1.step = 'brief';
        ch1.bookSpread = 2;
        global.state.projTab = 'brief';
      } else {
        ch1.step = global.state.projTab;
      }
    } else if (global.state) {
      global.state.projTab = ch1.step;
    }

    const bgEl = document.getElementById('projMuralBg');
    if (bgEl) bgEl.style.backgroundImage = `url('${ch.scrollImg}')`;
    const sealEl = document.getElementById('projVolSeal');
    if (sealEl) sealEl.textContent = ch.vol;
    const titleEl = document.getElementById('projTitle');
    if (titleEl) titleEl.textContent = `${ch.title} · 散云图鉴`;

    const drawn = getDrawnCountry();
    const metaEl = document.getElementById('projMeta');
    if (metaEl) {
      const clsName = global.D && global.D.course ? global.D.course.className : '';
      const stuName = global.D && global.D.student ? global.D.student.name : '';
      metaEl.textContent = `${clsName} · ${stuName}（个人项目） · ${drawn ? `领国：${drawn.name}（演示）` : '待摇筒领国'} · 打坐（禁字诀）${ch1.meditate.status === 'completed' ? '已出定' : (ch1.meditate.status === 'running' ? '无 AI 封禁中' : '300 秒待入定')} · 20/60/20 待评`;
    }

    // 卷一专属 7 步流程条（严格复用 .sub-btn / 方案 D 松烟浓墨藏朱锋，零圆红点）
    const subtabs = document.getElementById('projSubtabs');
    if (subtabs) {
      subtabs.innerHTML = STEPS.map(s => {
        const isScrollLocked = s.id === 'scroll' && !ch1.submission.submitted;
        const labelText = isScrollLocked ? `${s.label}（待呈卷）` : s.label;
        return `<button type="button" class="sub-btn ${ch1.step === s.id ? 'active' : ''} ${isScrollLocked ? 'is-scroll-locked' : ''}" data-sub="${s.id}" title="${isScrollLocked ? '完成第五幕正式钤印呈卷后启封' : s.label}" onclick="DaoanCh1.goStep('${s.id}')">${labelText}</button>`;
      }).join('');
    }

    const body = document.getElementById('projBody');
    if (!body) return;
    if (ch1.step === 'brief') body.innerHTML = renderBrief();
    else if (ch1.step === 'translate') body.innerHTML = renderTranslate();
    else if (ch1.step === 'normalize') body.innerHTML = renderNormalize();
    else if (ch1.step === 'meditate') body.innerHTML = renderMeditate();
    else if (ch1.step === 'puzzle') body.innerHTML = renderPuzzle();
    else if (ch1.step === 'submit') body.innerHTML = renderSubmit();
    else body.innerHTML = renderScroll();

    ch1.freshStampKey = '';
    ch1.bookFlipDir = '';
    syncNoAiRibbon();
  }

  global.DaoanCh1 = {
    STEPS,
    getState: () => ch1,
    renderProject,
    previewBriefRealm,
    goStep,
    flipBook,
    drawCountry,
    selectExcerpt,
    invokeOldMonkeyTranslate,
    recordVerifyEdit,
    stampSlip,
    quickFillExcerptToVerify,
    saveTranslateAndNext,
    setNormMetric,
    setNormField,
    toggleNormScaffold,
    checkNormalization,
    saveNormalizeAndNext,
    startMeditation,
    simulateMeditationDone,
    setMeditateField,
    completeMeditation,
    verifyCountryCloud,
    selectMapNode,
    toggleChinaHelper,
    applyChinaDemoDraft,
    setChinaField,
    saveChinaComparison,
    setSubField,
    setSelfBand,
    handleFileSelected,
    attachDemoFile,
    removeAttachment,
    submitPersonalWork,
    selectScrollNode,
    syncNoAiRibbon,
    formatMMSS
  };
})(window);
