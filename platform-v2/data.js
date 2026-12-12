// 道安天命人 V2.1 共享演示数据层（严格依据《道安天命人》真实课堂版架构总纲 V2.1）
window.DAOAN_DATA = {
  course: {
    id: "CRS-2026-AUT-01",
    name: "道路交通安全工程 · 交通安全审计师成长计划",
    term: "2026 秋季学期",
    className: "交通工程 2023 级 01 班",
    version: "教学发布版 v2.1",
    teacher: "陈明远 教授",
    coTeacher: "林致远（市交研院总工 · 行业双师）",
    studentCount: 42
  },
  student: {
    name: "陆青川",
    accountId: "stu_2023080412",
    accountMode: "独立课程账号（后台配置发放）",
    studentNo: "2023080412",
    rank: "猴子猴孙（审计师）",
    ranks: [
      {
        id: "malou",
        idx: 1,
        tierLabel: "一阶",
        name: "吗喽",
        title: "见习审计员",
        min: 0,
        portrait: "assets/rank_01_malou.jpg",
        watermark: "初",
        motto: "初识通途规矩，执尺记卷，不敢轻忽毫厘。",
        relicNote: "竹简卷轴 · 木尺短杖",
        unlocked: true
      },
      {
        id: "houzi",
        idx: 2,
        tierLabel: "二阶",
        name: "猴子猴孙",
        title: "审计师",
        min: 300,
        portrait: "assets/rank_02_houzi.jpg",
        watermark: "巡",
        motto: "披挂巡行路网，佩鉴辨伪，渐明零亡之责。",
        relicNote: "玄铁披挂 · 青铜罗盘照妖鉴",
        unlocked: true
      },
      {
        id: "tianming",
        idx: 3,
        tierLabel: "三阶",
        name: "天命人",
        title: "资深审计师",
        min: 650,
        portrait: "assets/rank_03_tianming.jpg?v=2",
        watermark: "命",
        motto: "执杖明察秋毫，打坐独断，独当一程重任。",
        relicNote: "暗金软甲 · 玄铁金箍丈量杖",
        unlocked: false
      },
      {
        id: "dasheng",
        idx: 4,
        tierLabel: "四阶",
        name: "大圣",
        title: "首席审计师",
        min: 900,
        portrait: "assets/rank_04_dasheng.jpg?v=2",
        watermark: "圣",
        motto: "摘箍自在无碍，守望苍生，以身化尺护安。",
        relicNote: "锁子黄金甲 · 摘箍如意金箍棒",
        unlocked: false
      }
    ],
    growthPoints: 486,
    sparks: 6,
    resources: {
      yanxue: { label: "研学值", meaning: "知识积累与规范掌握（具体增长公式待定）", value: 82 },
      sibian: { label: "思辨值", meaning: "批判性思维与真伪判别（具体增长公式待定）", value: 71 },
      xinli: { label: "心力值", meaning: "工程伦理与零死亡职业使命（具体增长公式待定）", value: 78 }
    },
    safetyContribution: 96.42, // 展示概念，无限接近100%、永不封顶，不作为当前通关条件
    // 四维能力星盘（与游戏化「三项修为」明确区分）：保留专业知识/创新思维/职业素养，仅替换旧项为工程决策；
    // 客户正式量表映射未配置前全部诚实保持待配置/待评状态（score: null，严禁计 0 分或平移旧分）
    radar: [
      { dim: "专业知识", score: null, status: "pending_rubric", stateLabel: "待配置", mappedFrom: "理解并正确使用概念、指标口径与适用规范条文" },
      { dim: "创新思维", score: null, status: "pending_rubric", stateLabel: "待配置", mappedFrom: "独立辨析风险、多角度推演并提出改进思路" },
      { dim: "职业素养", score: null, status: "pending_rubric", stateLabel: "待配置", mappedFrom: "关注生命安全、工程伦理与 AI 使用诚信" },
      { dim: "工程决策", score: null, status: "pending_rubric", stateLabel: "待配置", mappedFrom: "将分析转化为可行方案，说明取舍与审计裁决理由" }
    ]
  },
  chapters: [
    {
      id: 1, vol: "卷一", volClassical: "第一回", title: "五洲观澜", titleArt: "assets/title_ch1_wuzhou.png", root: "眼", rootIcon: "assets/root_01_eye.png", rootFull: "眼看喜",
      topic: "全球道路交通安全蓝图概览",
      gameIdea: "世界地图「散云」图鉴收集（译云 → 归一 → 打坐 5 分钟 → 个人拼图）",
      gameStatus: "可玩原型（演示数据）",
      status: "in_progress", statusLabel: "散云可玩",
      access: "已解锁", deadline: "2026-10-12",
      shrineBlossom: true,
      mapPos: { x: 14, y: 74 },
      scrollImg: "../wukong-ui-refs/06_six_chapters_scrolls/scroll_ch1_火照黑云.jpg",
      cutsceneImg: "../wukong-ui-refs/06_six_chapters_scrolls/cutscene_ch1_看见.png",
      score: { self: null, selfLocked: false, dualTeacherLead: null, dualTeacherIndustry: null, dualTeacher: null, ai: null, total: null, state: "待评价", pass: false, rubricPending: true },
      personalTask: "个人抽签领取 1 国交通统计报告（演示数据），依次完成译云、归一、300 秒打坐（禁字诀）无 AI 静思、个人散云拼图与中国数据对比，最终提交个人完整分析成果。",
      meditationPrompt: "现在 AI 暂退。请写下：你负责的国家近年事故有什么特点？为什么？请问你预判事故率最高的国家是哪个？",
      qualPassed: true,
      noQualRequired: true,
      requiredMeditations: 1,
      doneMeditations: 0,
      noAiPassed: false
    },
    {
      id: 2, vol: "卷二", volClassical: "第二回", title: "守望归途", titleArt: "assets/title_ch2_shouwang.png", root: "耳", rootIcon: "assets/root_02_ear.png", rootFull: "耳听怒",
      topic: "交通安全出行守护者行为",
      gameIdea: "多方陈述「兼听」个人拼图（原文创意参考）",
      gameStatus: "玩法待定",
      status: "completed", statusLabel: "已完成",
      access: "已解锁", deadline: "2026-10-28",
      shrineBlossom: true,
      mapPos: { x: 29, y: 58 },
      scrollImg: "../wukong-ui-refs/06_six_chapters_scrolls/scroll_ch2_风起黄昏.jpg",
      cutsceneImg: "../wukong-ui-refs/06_six_chapters_scrolls/cutscene_ch2_聋.png",
      score: { self: 90, selfLocked: true, dualTeacherLead: 88, dualTeacherIndustry: 84, dualTeacher: 86, ai: 88, total: 87.2, state: "已发布", pass: true, isDemo: true, rubricPending: false },
      personalTask: "个人线索包 #B3：独立查阅四类线索，辨析外卖骑手与夜间过街老人等多方视角冲突并标注客观依据。",
      meditationPrompt: "当各方证词都站在自身立场言之凿凿时，审计师应依据何种客观证据校准事实？",
      qualPassed: true,
      requiredMeditations: 1,
      doneMeditations: 1,
      noAiPassed: true
    },
    {
      id: 3, vol: "卷三", volClassical: "第三回", title: "智行合一", titleArt: "assets/title_ch3_zhixing.png", root: "鼻", rootIcon: "assets/root_03_nose.png", rootFull: "鼻嗅爱",
      topic: "汽车主动安全技术前沿",
      gameIdea: "智驾宣传「照妖镜」真伪判别（原文创意参考）",
      gameStatus: "玩法待定",
      status: "in_progress", statusLabel: "进行中",
      access: "已解锁", deadline: "2026-12-18",
      shrineBlossom: false,
      mapPos: { x: 46, y: 45 },
      scrollImg: "../wukong-ui-refs/06_six_chapters_scrolls/scroll_ch3_夜生白露.jpg",
      cutsceneImg: "../wukong-ui-refs/06_six_chapters_scrolls/cutscene_ch3_屁.png",
      score: { self: 86, selfLocked: true, dualTeacherLead: 88, dualTeacherIndustry: null, dualTeacher: null, ai: 83, total: null, state: "待评价", pass: false, isDemo: true, rubricPending: false },
      personalTask: "个人样本 #C07：核查某车企暴雨夜 AEB 对静止施工锥桶的 ODD 边界与宣传话术偏差。",
      meditationPrompt: "技术宣传将 L2 辅助驾驶包装为“全场景接管”时，认知错位会如何演变为致命事故？",
      qualPassed: false,
      requiredMeditations: 1,
      doneMeditations: 0,
      noAiPassed: false
    },
    {
      id: 4, vol: "卷四", volClassical: "第四回", title: "把脉通衢", titleArt: "assets/title_ch4_bamai.png", root: "舌", rootIcon: "assets/root_04_tongue.png", rootFull: "舌尝思",
      topic: "信号交叉口设计隐患诊断",
      gameIdea: "信号交叉口四诊台与整改方案（原文创意参考）",
      gameStatus: "玩法待定",
      status: "unlocked", statusLabel: "已解锁 · 未开始",
      access: "已解锁", deadline: "2026-12-28",
      shrineBlossom: false,
      mapPos: { x: 63, y: 54 },
      scrollImg: "../wukong-ui-refs/06_six_chapters_scrolls/scroll_ch4_曲度紫鸳.jpg",
      cutsceneImg: "../wukong-ui-refs/06_six_chapters_scrolls/cutscene_ch4_勿听.png",
      score: null,
      personalTask: "个人图纸参数 #D14：弯道半径 R=185m、纵坡 i=-4.2%、左转保护相位绿灯间隔核验与四诊整改。",
      meditationPrompt: "通行效率（延误降低）与行人过街安全发生冲突时，交叉口配时应如何取舍？",
      qualPassed: false,
      requiredMeditations: 0,
      doneMeditations: 0,
      noAiPassed: false
    },
    {
      id: 5, vol: "卷五", volClassical: "第五回", title: "鉴往知来", titleArt: "assets/title_ch5_jianwang.png", root: "身", rootIcon: "assets/root_05_body.png", rootFull: "身本忧",
      topic: "道路交通事故数据深度分析实验",
      gameIdea: "影神图式数据侦探（原文创意参考）",
      gameStatus: "玩法待定",
      status: "locked", statusLabel: "未解锁",
      access: "未解锁", lockReason: "完成「卷四 · 把脉通衢」必做环节并提交个人成果后即可解锁（不等评分）",
      deadline: "2027-01-06",
      shrineBlossom: false,
      mapPos: { x: 77, y: 37 },
      scrollImg: "../wukong-ui-refs/06_six_chapters_scrolls/scroll_ch5_日落红尘.jpg",
      cutsceneImg: "../wukong-ui-refs/06_six_chapters_scrolls/cutscene_ch5_不由己.png",
      score: null,
      personalTask: "待解锁后由系统按个人课程账号分配三年事故时空数据集切片，先独立预判再核验原表。",
      meditationPrompt: "统计相关性与事故致因机理之间存在哪些容易误导决策的陷阱？",
      qualPassed: false,
      requiredMeditations: 1,
      doneMeditations: 0,
      noAiPassed: false
    },
    {
      id: 6, vol: "卷六", volClassical: "第六回", title: "审患护安", titleArt: "assets/title_ch6_shenhuan.png", root: "意", rootIcon: "assets/root_06_mind.png", rootFull: "意见欲",
      topic: "道路交通安全审计 · 华村立交审计",
      gameIdea: "终局听证会对决与四档裁决（原文创意参考）",
      gameStatus: "玩法待定",
      status: "locked", statusLabel: "未解锁",
      access: "未解锁", lockReason: "完成前五卷必做环节并提交个人成果后即可解锁，开启终局审计与 30 秒肃穆时刻",
      deadline: "2027-01-15",
      shrineBlossom: false,
      mapPos: { x: 89, y: 24 },
      scrollImg: "../wukong-ui-refs/06_six_chapters_scrolls/scroll_ch6_未竟.jpg",
      cutsceneImg: "../wukong-ui-refs/06_six_chapters_scrolls/cutscene_ch6_未竟.png",
      score: null,
      personalTask: "华村立交个人独立安全审计报告、四色取证、听证会质证陈述与 30 秒肃穆后四档裁决。",
      meditationPrompt: "在最终签发审计结论前，请静默 30 秒，直面每一个数字背后真实的人命。",
      qualPassed: false,
      requiredMeditations: 1,
      doneMeditations: 0,
      noAiPassed: false
    }
  ],
  // V2.1 统一收口为单一 DeepSeek（老猴子）思辨推演网关
  tools: [
    {
      id: "deepseek",
      name: "DeepSeek 思辨推演",
      category: "唯一 AI 网关",
      mode: "平台代理调用（老猴子边界网关 · 完整留痕）",
      platformEnabled: true,
      restrictedInNoAi: true,
      requiresQual: true,
      quotaUsed: 5,
      quotaMax: 12,
      desc: "学生端唯一 AI 入口，受「老猴子契约」约束：仅可梳理背景、指引规范检索方向、提供思路支架，严禁生成最终审计结论或替代质证；凡涉及打坐（禁字诀）无 AI 环节均由服务端跨页硬拦截。"
    }
  ],
  standards: [
    { code: "JTG B05-2015", name: "公路项目安全性评价规范", version: "2015 现行有效版", type: "国家行业标准", chapter: "卷三 / 卷四 / 卷六", recommended: true, excerpt: "第 5.3.2 条：互通式立体交叉分流鼻端前识别视距不应小于设计速度对应的决策视距，交织区长度应结合设计小时交通量与运行速度差综合核验。" },
    { code: "GB/T 39901-2021", name: "乘用车自动紧急制动系统（AEBS）性能要求及试验方法", version: "2021 现行有效版", type: "推荐性国家标准", chapter: "卷三", recommended: true, excerpt: "第 4.2 条：试验须在干燥平整沥青路面、良好能见度条件下进行；企业面向消费者说明时应明示系统运行边界（ODD）与局限工况。" },
    { code: "GB 5768.2-2022", name: "道路交通标志和标线 第2部分：道路交通标志", version: "2022 现行有效版", type: "强制性国家标准", chapter: "卷四 / 卷六", recommended: false, excerpt: "第 6.1 条：指路标志信息量单块版面不宜超过 6 组地名，确保驾驶人在设计车速下 2.5 秒内完成识读。" },
    { code: "TPL-RSA-04", name: "道路交通安全审计报告与证据索引模板", version: "v2.2 教学模板", type: "分析模板", chapter: "全六卷通用", recommended: true, excerpt: "包含「问题陈述—规范条款引用—数据与现场证据索引—改善建议」结构化栏位与附件清单，按各关流程配合平台内操作记录提交。" },
    { code: "TPL-AEB-03", name: "智驾宣传话术“照妖镜”核查表", version: "v1.4 教学模板", type: "分析模板", chapter: "卷三", recommended: true, excerpt: "对照「宣传宣称—实测工况—免责小字—国标阈值」四栏拆解主动安全系统认知风险。" }
  ],
  materials: [
    { id: "M-301", name: "卷三项目任务书：智驾主动安全边界核查.pdf", type: "任务书", chapter: "卷三", scope: "全班教学包可见", version: "v2.1", size: "1.8 MB", artifactImg: "assets/artifact_blueprint_tube.png", artifactCap: "古铜乌木卷筒 · 课程任务书与玉印" },
    { id: "M-302", name: "个人样本 #C07 暴雨夜高速锥桶碰撞行车记录与参数包.zip", type: "个人专属样本", chapter: "卷三", scope: "仅陆青川本人可见（个人账号隔离）", version: "v2.1", size: "14.2 MB", exclusive: true, artifactImg: "assets/artifact_bronze_mirror.jpg", artifactCap: "道安照妖鉴 · 个人隔离样本包" },
    { id: "M-303", name: "华村立交互通区平面线形与纵断面 CAD 图纸（节选）.dwg", type: "工程图纸", chapter: "卷六 / 预习", scope: "教学包个人授权（随节点开放）", version: "v2.1", size: "22.6 MB", artifactImg: "assets/artifact_blueprint_tube.png", artifactCap: "乌木图纸筒 · 华村立交线形图卷" },
    { id: "M-304", name: "大连湾海底隧道入口段照度实测与运营审计报告.pdf", type: "案例报告", chapter: "卷一 / 卷二", scope: "全班教学包可见", version: "v2.1", size: "6.4 MB", artifactImg: "assets/artifact_blueprint_tube.png", artifactCap: "审计案卷 · 超级工程实测报告" }
  ],
  cases: [
    {
      id: "dalian", name: "大连湾海底隧道 · 明暗过渡护航", category: "重大工程", chapter: "卷一", unlocked: true,
      scrollArt: "assets/dalian_baimiao_scroll.png",
      poem: "长龙卧海通南北，洞口光影一瞬殊。\n莫轻黑洞三秒暗，须护行车万里途。",
      scrollPoem: "入海长隧\n明暗交替\n诱导得宜\n方保无虞",
      story: "作为北方严寒海域首座大型沉管隧道，工程团队将“零死亡”人因安全前置到设计阶段：在洞口科学布置阶梯式减光棚与高显色诱导光带，消解正午强光入洞的“黑洞效应”，用工程细节守住人眼暗适应的黄金三秒。",
      related: ["大连湾隧道运营审计报告", "公路隧道照明设计细则"],
      diagramTag: "洞口明暗过渡区",
      volNo: "道安影神图 · 第零柒号卷"
    },
    {
      id: "yaxi", name: "雅西高速 · 干海子云端避险道", category: "思政教育", chapter: "卷二", unlocked: true,
      scrollArt: "assets/yaxi_baimiao_scroll.png",
      poem: "云端天路绕群峰，长坡百里试锋芒。\n若无避险安澜处，重车何以保平安？",
      scrollPoem: "长坡云路\n热衰可畏\n避险一隅\n护佑千钧",
      story: "连续 51 公里高山长下坡，重型货车制动热衰退曾是致命顽疾。建设者以“宽容路侧”理念，在峭壁间硬生生劈出多处松散集料避险车道，彰显“不放弃任何一条生命”的中国工程伦理担当。",
      related: ["安全系统宽容路侧设计", "长下坡制动热衰研究"],
      diagramTag: "失控货车避险道",
      volNo: "道安影神图 · 第拾捌号卷"
    },
    {
      id: "aeb_fog", name: "雨雾盲区 · 智驾宣传照妖镜", category: "真实事故", chapter: "卷三", unlocked: true,
      scrollArt: "assets/aeb_baimiao_scroll.png",
      poem: "莫信神通万事灵，浓雾雨夜眼亦昏。\n人机共驾须守界，莫把广告作真经。",
      scrollPoem: "算法虽巧\n雨雾迷蒙\n照妖一镜\n辨清虚实",
      story: "多起高速追尾静止施工车辆事故的背后，并非单一传感器失效，而是夸大宣传诱导驾驶人将 L2 级组合驾驶辅助误当作“全自动接管”。本案以国标 ODD 边界为照妖镜，揭示人机共驾责任链断裂的深层机理。",
      related: ["GB/T 39901-2021 AEBS", "智驾宣传照妖镜核查表"],
      diagramTag: "ODD 感知失效区",
      volNo: "道安影神图 · 第叁拾贰号卷"
    },
    {
      id: "locked_4", name: "？？？ · 通关卷四点亮", category: "真实事故", chapter: "卷四", unlocked: false,
      lockHint: "完成「卷四 · 把脉通衢」必做环节并提交个人成果后点亮此图鉴。"
    },
    {
      id: "locked_5", name: "？？？ · 通关卷五点亮", category: "思政教育", chapter: "卷五", unlocked: false,
      lockHint: "完成「卷五 · 鉴往知来」事故数据分析实验后点亮此图鉴。"
    },
    {
      id: "huacun", name: "华村立交 · 匝道交织段审计", category: "重大工程", chapter: "卷六", unlocked: true,
      scrollArt: "assets/huacun_baimiao_scroll.jpg",
      poem: "飞桥百尺入云端，错道交织车马喧。\n莫道线形微末事，毫厘视距系平安。",
      scrollPoem: "交织险处\n视距为先\n护栏虽固\n亦须明辨",
      story: "重庆华村立交承担主城高密度复合车流，早期主线与下匝道合流区交织长度紧凑，叠加坡度与护栏视线遮挡，高峰期连续变道擦挂高发。审计团队并未止步于“驾驶人加塞”的表层归因，而是沿桩号逐米复核识别视距与标线提前诱导距离，最终以极小工程改动显著压降冲突率。",
      related: ["JTG B05-2015 第5.3.2条", "华村立交平面线形图纸"],
      diagramTag: "交织段视距盲区",
      volNo: "道安影神图 · 第玖拾肆号卷"
    }
  ],
  // 教师端 & 管理端共享数据（V2.1 个人项目与 20/60/20 三主体口径）
  teacher: {
    blindSpots: [
      { title: "识别视距与停车视距概念混淆", affected: 18, rate: "42.9%", chapter: "卷三 / 卷四预习", evidence: "门槛资质前测第 2 题与个人规范核查高频错项", advice: "下节课前 10 分钟用华村立交实景分流鼻端图做正反例对照，强化 JTG B05-2015 第 5.3.2 条。" },
      { title: "直接照搬 AI 结论、缺少规范条文出处", affected: 11, rate: "26.2%", chapter: "卷三", evidence: "DeepSeek 留痕频次高但条文依据缺失，打坐（禁字诀）无 AI 辨析环节表现薄弱", advice: "在双师点评中重点核查一手条款出处，强化独立取证与人机边界意识。" },
      { title: "多方陈述证据权重划分失衡", affected: 9, rate: "21.4%", chapter: "卷二复盘", evidence: "个人兼听线索拼图中过度偏信单一当事人口述", advice: "展示匿名优秀个人循证范例，复盘“客观物理痕迹优先于主观陈述”的审计铁律。" }
    ],
    students: [
      { id: "S01", name: "陆青川", no: "2023080412", rank: "猴子猴孙", progress: "2/6 卷", qual: "待补测", noAi: "1/5 打坐完成", aiCalls: 16, aiRisk: "正常", evalStatus: "待双师评价", totalScore: null, cert: "修习中" },
      { id: "S02", name: "沈知微", no: "2023080403", rank: "天命人", progress: "6/6 卷", qual: "全部通过", noAi: "5/5 打坐完成", aiCalls: 22, aiRisk: "正常", evalStatus: "已发布", totalScore: 93.4, cert: "已自动达标摘箍" },
      { id: "S03", name: "周牧野", no: "2023080419", rank: "吗喽", progress: "2/6 卷", qual: "未通过", noAi: "1/5 打坐完成", aiCalls: 41, aiRisk: "高依赖预警", evalStatus: "已提交（待双师评阅）", totalScore: null, cert: "修习中" },
      { id: "S04", name: "许清晏", no: "2023080425", rank: "猴子猴孙", progress: "3/6 卷", qual: "已通过", noAi: "2/5 打坐完成", aiCalls: 14, aiRisk: "正常", evalStatus: "待双师评价", totalScore: null, cert: "修习中" },
      { id: "S05", name: "顾长风", no: "2023080431", rank: "天命人", progress: "6/6 卷", qual: "全部通过", noAi: "5/5 打坐完成", aiCalls: 19, aiRisk: "正常", evalStatus: "已发布", totalScore: 91.0, cert: "已自动达标摘箍" },
      { id: "S06", name: "温书瑶", no: "2023080408", rank: "猴子猴孙", progress: "3/6 卷", qual: "已通过", noAi: "2/5 打坐完成", aiCalls: 12, aiRisk: "正常", evalStatus: "AI评分重试中（待评价）", totalScore: null, cert: "修习中" }
    ],
    evalQueue: [
      {
        id: "EV-301", student: "陆青川", chapter: "卷三 · 智行合一",
        submittedAt: "2026-12-09 16:40", version: "提交快照 v2",
        selfScore: 86, selfLocked: true, aiScore: 83, dualTeacherA: 88, dualTeacherB: null,
        status: "待双师评价（行业双师待评，缺一方不合成总分）",
        summary: "已完整拆解样本 #C07 暴雨夜静止锥桶工况，准确引用 GB/T 39901-2021 第 4.2 条，补充了视觉雨雾衰减机理分析。",
        aiNote: "AI 评分（20% 自动计入 · 不可手改）：条文匹配度 85，逻辑完整度 81。"
      },
      {
        id: "EV-302", student: "温书瑶", chapter: "卷三 · 智行合一",
        submittedAt: "2026-12-09 15:18", version: "提交快照 v1",
        selfScore: 89, selfLocked: true, aiScore: null, dualTeacherA: 90, dualTeacherB: 88,
        status: "AI评分超时重试中（保持待评价，绝不按零分结算）",
        summary: "对比了三款车型智驾用户手册免责条款，证据链扎实，表格清晰。",
        aiNote: "异步 AI 评分任务超时，系统已按指数退避队列重试并保持待评价，绝不写入 0 分。"
      },
      {
        id: "EV-303", student: "周牧野", chapter: "卷三 · 智行合一",
        submittedAt: "2026-12-09 14:05", version: "提交快照 v1",
        selfScore: 92, selfLocked: true, aiScore: 66, dualTeacherA: 68, dualTeacherB: 65,
        status: "已发布（记录问题，不退回锁关）",
        summary: "分析依据偏泛化，缺少样本 #C04 专属参数核算；教师已记录薄弱问题，不阻塞后续进度。",
        aiNote: "AI 评分（20% 自动计入 · 不可手改）：缺乏一手参数核算与条文定位。"
      }
    ],
    asyncJobs: [
      { id: "JOB-8921", type: "AI 评分异步重试", target: "温书瑶 · 卷三快照 v1", time: "15:19:02", status: "失败（上游超时，重试队列中）", retryable: true },
      { id: "JOB-8920", type: "班级共性盲区聚合", target: "交通工程 01 班", time: "15:00:00", status: "已完成", retryable: false },
      { id: "JOB-8918", type: "教学包版本完整性校验", target: "交通工程 01 班 · 卷一 v2.1", time: "14:22:14", status: "已完成", retryable: false },
      { id: "JOB-8915", type: "国标规范库索引重建", target: "JTG B05-2015 v2", time: "11:05:33", status: "已完成", retryable: false }
    ],
    auditLogs: [
      { time: "16:45", actor: "陈明远（任课教师）", action: "发布教学配置版本 v2.1", detail: "按章节配置必做打坐点与个人教学包版本，提交即解锁下一章" },
      { time: "16:12", actor: "DeepSeek 边界网关", action: "拦截打坐（禁字诀）无 AI 调用", detail: "周牧野在打坐（禁字诀）无 AI 环节请求 DeepSeek，服务端已 403 硬拦截" },
      { time: "15:30", actor: "林致远（行业双师）", action: "提交行业双师席评分", detail: "温书瑶卷三行业双师席评 88 分，已与任课教师席自动取均值合成双师 60%" },
      { time: "13:10", actor: "平台管理员", action: "巡检单一 DeepSeek 网关", detail: "DeepSeek 老猴子网关代理健康，配额与无 AI 封禁裁决正常" }
    ]
  }
};
