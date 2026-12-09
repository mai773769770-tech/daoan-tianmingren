// 道安天命人 v0.2 共享演示数据层（严格依据《功能清单、用户流程与技术架构》v0.2）
window.DAOAN_DATA = {
  course: {
    id: "CRS-2026-AUT-01",
    name: "道路交通安全工程 · 交通安全审计师成长计划",
    term: "2026 秋季学期",
    className: "交通工程 2023 级 01 班",
    version: "教学发布版 v1.2",
    teacher: "陈明远 教授",
    coTeacher: "林致远（市交研院总工 · 双师专家）",
    studentCount: 42,
    groupCount: 7
  },
  student: {
    name: "陆青川",
    studentNo: "2023080412",
    group: "第 3 组 · 靖安审计小组",
    roleInGroup: "线形与视距主审",
    rank: "猴子猴孙（审计师）",
    ranks: [
      { id: "malou", name: "吗喽", title: "见习审计员", min: 0 },
      { id: "houzi", name: "猴子猴孙", title: "审计师", min: 300 },
      { id: "tianming", name: "天命人", title: "资深审计师", min: 650 },
      { id: "dasheng", name: "大圣", title: "首席审计师", min: 900 }
    ],
    growthPoints: 486,
    sparks: 6,
    resources: {
      yanxue: { label: "研学值", meaning: "知识积累与规范掌握（具体增长公式待定）", value: 82 },
      sibian: { label: "思辨值", meaning: "批判性思维与真伪判别（具体增长公式待定）", value: 71 },
      xinli: { label: "心力值", meaning: "工程伦理与零死亡职业使命（具体增长公式待定）", value: 78 }
    },
    safetyContribution: 96.42, // 展示概念，无限接近100%、永不封顶，不作为当前通关条件
    radar: [
      { dim: "专业知识", score: 86, mappedFrom: "规范核查、问题链方法层" },
      { dim: "创新思维", score: 78, mappedFrom: "改善方案设计、照妖镜辨伪" },
      { dim: "职业素养", score: 91, mappedFrom: "零死亡伦理、禁字诀独立考核" },
      { dim: "团队协作", score: 82, mappedFrom: "Jigsaw碎片交换、同伴互评" }
    ]
  },
  chapters: [
    {
      id: 1, vol: "卷一", volClassical: "第一回", title: "五洲观澜", titleArt: "assets/title_ch1_wuzhou.png", root: "眼", rootIcon: "assets/root_01_eye.png", rootFull: "眼看喜",
      topic: "全球道路交通安全蓝图概览",
      gameIdea: "世界地图「散云」图鉴收集（原文创意参考）",
      gameStatus: "玩法待定",
      status: "completed", statusLabel: "已完成",
      access: "已解锁", deadline: "2026-10-12",
      shrineBlossom: true,
      mapPos: { x: 14, y: 74 },
      scrollImg: "../wukong-ui-refs/06_six_chapters_scrolls/scroll_ch1_火照黑云.jpg",
      cutsceneImg: "../wukong-ui-refs/06_six_chapters_scrolls/cutscene_ch1_看见.png",
      score: { self: 88, peer: 85, dualTeacher: 87, ai: 84, total: 86.7, state: "已发布", pass: true },
      personalTask: "负责「北欧瑞典 Vision Zero」政策演进与十年死亡率拐点对比分析",
      meditationPrompt: "为何“安全系统方法”不再将事故责任单一归咎于驾驶人失误？",
      qualPassed: true,
      noAiPassed: true
    },
    {
      id: 2, vol: "卷二", volClassical: "第二回", title: "守望归途", titleArt: "assets/title_ch2_shouwang.png", root: "耳", rootIcon: "assets/root_02_ear.png", rootFull: "耳听怒",
      topic: "交通安全出行守护者行为",
      gameIdea: "多方陈述「兼听」拼图（原文创意参考）",
      gameStatus: "玩法待定",
      status: "completed", statusLabel: "已完成",
      access: "已解锁", deadline: "2026-10-28",
      shrineBlossom: true,
      mapPos: { x: 29, y: 58 },
      scrollImg: "../wukong-ui-refs/06_six_chapters_scrolls/scroll_ch2_风起黄昏.jpg",
      cutsceneImg: "../wukong-ui-refs/06_six_chapters_scrolls/cutscene_ch2_聋.png",
      score: { self: 90, peer: 84, dualTeacher: 86, ai: 88, total: 86.8, state: "已发布", pass: true },
      personalTask: "身份碎片 #B3：外卖骑手与夜间过街老人双视角冲突记录（组内不可互换）",
      meditationPrompt: "当各方证词都站在自身立场言之凿凿时，审计师应依据何种客观证据校准事实？",
      qualPassed: true,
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
      score: { self: 86, peer: null, dualTeacher: null, ai: 83, total: null, state: "待评价", pass: false },
      personalTask: "一人一难样本 #C07：核查某车企暴雨夜 AEB 对静止施工锥桶的 ODD 边界与宣传话术偏差",
      meditationPrompt: "技术宣传将 L2 辅助驾驶包装为“全场景接管”时，认知错位会如何演变为致命事故？",
      qualPassed: false,
      noAiPassed: false
    },
    {
      id: 4, vol: "卷四", volClassical: "第四回", title: "把脉通衢", titleArt: "assets/title_ch4_bamai.png", root: "舌", rootIcon: "assets/root_04_tongue.png", rootFull: "舌尝思",
      topic: "信号交叉口设计隐患诊断",
      gameIdea: "路网线形「织网」优化（原文创意参考；教学对象待统一）",
      gameStatus: "玩法待定",
      status: "unlocked", statusLabel: "已解锁 · 未开始",
      access: "已解锁", deadline: "2026-12-28",
      shrineBlossom: false,
      mapPos: { x: 63, y: 54 },
      scrollImg: "../wukong-ui-refs/06_six_chapters_scrolls/scroll_ch4_曲度紫鸳.jpg",
      cutsceneImg: "../wukong-ui-refs/06_six_chapters_scrolls/cutscene_ch4_勿听.png",
      score: null,
      personalTask: "一人一难参数 #D14：弯道半径 R=185m、纵坡 i=-4.2%、左转保护相位绿灯间隔核验",
      meditationPrompt: "通行效率（延误降低）与行人过街安全发生冲突时，交叉口配时应如何取舍？",
      qualPassed: false,
      noAiPassed: false
    },
    {
      id: 5, vol: "卷五", volClassical: "第五回", title: "鉴往知来", titleArt: "assets/title_ch5_jianwang.png", root: "身", rootIcon: "assets/root_05_body.png", rootFull: "身本忧",
      topic: "道路交通事故数据深度分析实验",
      gameIdea: "影神图式数据侦探（原文创意参考）",
      gameStatus: "玩法待定",
      status: "locked", statusLabel: "未解锁",
      access: "未解锁", lockReason: "需先完成「卷四 · 把脉通衢」并通过达标评价",
      deadline: "2027-01-06",
      shrineBlossom: false,
      mapPos: { x: 77, y: 37 },
      scrollImg: "../wukong-ui-refs/06_six_chapters_scrolls/scroll_ch5_日落红尘.jpg",
      cutsceneImg: "../wukong-ui-refs/06_six_chapters_scrolls/cutscene_ch5_不由己.png",
      score: null,
      personalTask: "待解锁后由系统按学号分配三年事故时空数据集切片",
      meditationPrompt: "统计相关性与事故致因机理之间存在哪些容易误导决策的陷阱？",
      qualPassed: false,
      noAiPassed: false
    },
    {
      id: 6, vol: "卷六", volClassical: "第六回", title: "审患护安", titleArt: "assets/title_ch6_shenhuan.png", root: "意", rootIcon: "assets/root_06_mind.png", rootFull: "意见欲",
      topic: "道路交通安全审计 · 华村立交审计",
      gameIdea: "终局听证会对决（原文创意参考）",
      gameStatus: "玩法待定",
      status: "locked", statusLabel: "未解锁",
      access: "未解锁", lockReason: "需完成前五卷并通过独立考核，开启终局审计与30秒肃穆静思",
      deadline: "2027-01-15",
      shrineBlossom: false,
      mapPos: { x: 89, y: 24 },
      scrollImg: "../wukong-ui-refs/06_six_chapters_scrolls/scroll_ch6_未竟.jpg",
      cutsceneImg: "../wukong-ui-refs/06_six_chapters_scrolls/cutscene_ch6_未竟.png",
      score: null,
      personalTask: "华村立交完整安全审计报告与听证会质证陈述",
      meditationPrompt: "在最终签发审计结论前，请静默 30 秒，直面每一个数字背后真实的人命。",
      qualPassed: false,
      noAiPassed: false
    }
  ],
  tools: [
    {
      id: "deepseek", name: "DeepSeek 思辨推演", category: "AI 助手",
      mode: "平台代理调用（完整留痕）", platformEnabled: true, restrictedInNoAi: true,
      requiresQual: true, quotaUsed: 5, quotaMax: 12,
      desc: "受「老猴子契约」约束：仅可梳理背景、指引规范检索方向、提供思路支架，严禁生成最终审计结论或替代质证。"
    },
    {
      id: "gb_agent", name: "国标查询智能体", category: "规范检索",
      mode: "平台授权规范库检索（带条文出处）", platformEnabled: true, restrictedInNoAi: true,
      requiresQual: true, quotaUsed: 8, quotaMax: 20,
      desc: "按关键词检索《公路项目安全性评价规范》JTG B05-2015 等有效版本条文，返回可定位出处。"
    },
    {
      id: "mita", name: "秘塔 AI 文献检索", category: "AI 助手",
      mode: "外部跳转（仅记录启动，不宣称全过程留痕）", platformEnabled: true, restrictedInNoAi: true,
      requiresQual: true, quotaUsed: 2, quotaMax: 8,
      desc: "用于检索国内外交通安全学术文献与全球零死亡政策报告，外部阅读成果需手动回填材料袋。"
    },
    {
      id: "ima", name: "腾讯 IMA 知识库", category: "协作知识库",
      mode: "外部跳转 / 文件交换", platformEnabled: true, restrictedInNoAi: true,
      requiresQual: false, quotaUsed: 1, quotaMax: 10,
      desc: "整理小组共享阅读摘录，平台仅记录跳转启动与学生回传文件版本。"
    },
    {
      id: "sumo", name: "SUMO 交通仿真", category: "专业工具",
      mode: "文件交换（上传 .sumocfg / 回传轨迹报告）", platformEnabled: true, restrictedInNoAi: false,
      requiresQual: false, quotaUsed: 3, quotaMax: 99,
      desc: "用于微观交通流与交叉口冲突仿真，当前采用离线文件交换方式接入，结果纳入材料证据袋。"
    },
    {
      id: "python", name: "Python 数据分析环境", category: "专业工具",
      mode: "本地运行 / 独立受限沙箱（待定）", platformEnabled: true, restrictedInNoAi: false,
      requiresQual: false, quotaUsed: 4, quotaMax: 99,
      desc: "用于交通事故统计建模与时空热力图分析，按架构规范不在业务 API 进程中直接执行学生代码。"
    },
    {
      id: "cursor", name: "Cursor 辅助编程", category: "专业工具",
      mode: "外部桌面工具启动说明", platformEnabled: false, restrictedInNoAi: true,
      requiresQual: true, quotaUsed: 0, quotaMax: 10,
      desc: "当前管理员暂未开启平台统一授权，学生如需本地使用须遵循课程人机边界规范。"
    }
  ],
  standards: [
    { code: "JTG B05-2015", name: "公路项目安全性评价规范", version: "2015 现行有效版", type: "国家行业标准", chapter: "卷三 / 卷四 / 卷六", recommended: true, excerpt: "第 5.3.2 条：互通式立体交叉分流鼻端前识别视距不应小于设计速度对应的决策视距，交织区长度应结合设计小时交通量与运行速度差综合核验。" },
    { code: "GB/T 39901-2021", name: "乘用车自动紧急制动系统（AEBS）性能要求及试验方法", version: "2021 现行有效版", type: "推荐性国家标准", chapter: "卷三", recommended: true, excerpt: "第 4.2 条：试验须在干燥平整沥青路面、良好能见度条件下进行；企业面向消费者说明时应明示系统运行边界（ODD）与局限工况。" },
    { code: "GB 5768.2-2022", name: "道路交通标志和标线 第2部分：道路交通标志", version: "2022 现行有效版", type: "强制性国家标准", chapter: "卷四 / 卷六", recommended: false, excerpt: "第 6.1 条：指路标志信息量单块版面不宜超过 6 组地名，确保驾驶人在设计车速下 2.5 秒内完成识读。" },
    { code: "TPL-RSA-04", name: "四层问题链道路安全审计工作单模板", version: "v2.1 教学模板", type: "分析模板", chapter: "全六卷通用", recommended: true, excerpt: "包含「现象层—本质层—方法层—价值层」结构化栏位、规范条文引用格与证据附件编号索引。" },
    { code: "TPL-AEB-03", name: "智驾宣传话术“照妖镜”核查表", version: "v1.4 教学模板", type: "分析模板", chapter: "卷三", recommended: true, excerpt: "对照「宣传宣称—实测工况—免责小字—国标阈值」四栏拆解主动安全系统认知风险。" }
  ],
  materials: [
    { id: "M-301", name: "卷三项目任务书：智驾主动安全边界核查.pdf", type: "任务书", chapter: "卷三", scope: "全班可见", version: "v1.2", size: "1.8 MB", artifactImg: "assets/artifact_blueprint_tube.png", artifactCap: "古铜乌木卷筒 · 课程任务书与玉印" },
    { id: "M-302", name: "【一人一难】样本 #C07 暴雨夜高速锥桶碰撞行车记录与参数包.zip", type: "个人专属碎片", chapter: "卷三", scope: "仅陆青川可见（受权限隔离）", version: "v1.0", size: "14.2 MB", exclusive: true, artifactImg: "assets/artifact_bronze_mirror.jpg", artifactCap: "道安照妖鉴 · 个人隔离样本包" },
    { id: "M-303", name: "华村立交互通区平面线形与纵断面 CAD 图纸（节选）.dwg", type: "工程图纸", chapter: "卷六 / 预习", scope: "小组授权", version: "v2.0", size: "22.6 MB", artifactImg: "assets/artifact_blueprint_tube.png", artifactCap: "乌木图纸筒 · 华村立交线形图卷" },
    { id: "M-304", name: "大连湾海底隧道入口段照度实测与运营审计报告.pdf", type: "案例报告", chapter: "卷一 / 卷二", scope: "全班可见", version: "v1.1", size: "6.4 MB", artifactImg: "assets/artifact_blueprint_tube.png", artifactCap: "审计案卷 · 超级工程实测报告" }
  ],
  cases: [
    {
      id: "huacun", name: "华村立交 · 匝道交织段审计", category: "重大工程", chapter: "卷六", unlocked: true,
      scrollArt: "assets/huacun_baimiao_scroll.jpg",
      poem: "飞桥百尺入云端，错道交织车马喧。\n莫道线形微末事，毫厘视距系平安。",
      scrollPoem: "交织险处\n视距为先\n护栏虽固\n亦须明辨",
      story: "重庆华村立交承担主城高密度复合车流，早期主线与下匝道合流区交织长度紧凑，叠加坡度与护栏视线遮挡，高峰期连续变道擦挂高发。审计团队并未止步于“驾驶人加塞”的表层归因，而是沿桩号逐米复核识别视距与标线提前诱导距离，最终以极小工程改动显著压降冲突率。",
      related: ["JTG B05-2015 第5.3.2条", "华村立交平面线形图纸"],
      diagramTag: "交织段视距盲区",
      volNo: "道安影神图 · 第玖拾肆号卷"
    },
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
      id: "locked_4", name: "？？？ · 通关卷四点亮", category: "真实事故", chapter: "卷四", unlocked: false,
      lockHint: "完成「卷四 · 把脉通衢」项目并达成评价标准后点亮此图鉴。"
    },
    {
      id: "locked_5", name: "？？？ · 通关卷五点亮", category: "思政教育", chapter: "卷五", unlocked: false,
      lockHint: "完成「卷五 · 鉴往知来」事故数据分析实验后点亮此图鉴。"
    }
  ],
  // 教师端 & 管理端数据
  teacher: {
    blindSpots: [
      { title: "识别视距与停车视距概念混淆", affected: 18, rate: "42.9%", chapter: "卷三 / 卷四预习", evidence: "门槛资质小测第 2 题与工作单方法层高频错项", advice: "下节课前 10 分钟用华村立交实景分流鼻端图做正反例对照，强化 JTG B05-2015 第 5.3.2 条。" },
      { title: "直接照搬 AI 结论、缺少规范条文出处", affected: 11, rate: "26.2%", chapter: "卷三", evidence: "AI 调用留痕高但工作单方法层引用为空，禁字诀独立小测得分偏低", advice: "对相关 11 名学生开启卷三「禁字诀」复测，并在双师点评中重点核查一手依据。" },
      { title: "多方陈述证据权重划分失衡", affected: 9, rate: "21.4%", chapter: "卷二复盘", evidence: "Jigsaw 碎片拼合中过度偏信单一当事人口述", advice: "展示第 3 组优秀互评样本，复盘“客观物理痕迹优先于主观陈述”的审计铁律。" }
    ],
    students: [
      { id: "S01", name: "陆青川", no: "2023080412", group: "第3组", rank: "猴子猴孙", progress: "3/6 卷", qual: "待补测", noAi: "2/2 通过", aiCalls: 16, aiRisk: "正常", evalStatus: "待双师评价", totalScore: 86.8, cert: "修习中" },
      { id: "S02", name: "沈知微", no: "2023080403", group: "第1组", rank: "天命人", progress: "6/6 卷", qual: "全部通过", noAi: "6/6 通过", aiCalls: 22, aiRisk: "正常", evalStatus: "已发布", totalScore: 93.4, cert: "待摘箍审核" },
      { id: "S03", name: "周牧野", no: "2023080419", group: "第2组", rank: "吗喽", progress: "2/6 卷", qual: "未通过", noAi: "0/2 未达标", aiCalls: 41, aiRisk: "高依赖预警", evalStatus: "待补做", totalScore: 68.5, cert: "建议重训" },
      { id: "S04", name: "许清晏", no: "2023080425", group: "第3组", rank: "猴子猴孙", progress: "3/6 卷", qual: "已通过", noAi: "2/2 通过", aiCalls: 14, aiRisk: "正常", evalStatus: "待双师评价", totalScore: 88.2, cert: "修习中" },
      { id: "S05", name: "顾长风", no: "2023080431", group: "第4组", rank: "天命人", progress: "6/6 卷", qual: "全部通过", noAi: "6/6 通过", aiCalls: 19, aiRisk: "正常", evalStatus: "已发布", totalScore: 91.0, cert: "已获首席认证" },
      { id: "S06", name: "温书瑶", no: "2023080408", group: "第1组", rank: "猴子猴孙", progress: "3/6 卷", qual: "已通过", noAi: "2/2 通过", aiCalls: 12, aiRisk: "正常", evalStatus: "AI评分超时(待复核)", totalScore: null, cert: "修习中" }
    ],
    evalQueue: [
      {
        id: "EV-301", student: "陆青川", group: "第3组", chapter: "卷三 · 智行合一",
        submittedAt: "2026-12-09 16:40", version: "提交快照 v2",
        selfScore: 86, peerScore: 84, aiScore: 83, dualTeacherA: 88, dualTeacherB: null,
        status: "待双师评价（行业专家未评）",
        summary: "已完整拆解样本 #C07 暴雨夜静止锥桶工况，准确引用 GB/T 39901-2021 第 4.2 条，补充了视觉雨雾衰减机理分析。",
        aiNote: "AI 评分（模型 v4，量表 v1.2）：条文匹配度 85，逻辑完整度 81，需教师复核价值层深度。"
      },
      {
        id: "EV-302", student: "温书瑶", group: "第1组", chapter: "卷三 · 智行合一",
        submittedAt: "2026-12-09 15:18", version: "提交快照 v1",
        selfScore: 89, peerScore: 87, aiScore: null, dualTeacherA: 90, dualTeacherB: 88,
        status: "AI评分超时（保持待评价，不按零分结算）",
        summary: "对比了三款车型智驾用户手册免责条款，证据链扎实，表格清晰。",
        aiNote: "异步 AI 评分任务超时失败，系统已保留“待评价”，待教师点击重试或按替代规则人工复核。"
      },
      {
        id: "EV-303", student: "周牧野", group: "第2组", chapter: "卷三 · 智行合一",
        submittedAt: "2026-12-09 14:05", version: "提交快照 v1",
        selfScore: 92, peerScore: 71, aiScore: 66, dualTeacherA: 68, dualTeacherB: 65,
        status: "待退回重做（独立考核未达标）",
        summary: "工作单方法层出现大段泛化套话，缺少样本 #C04 专属参数核算，且禁字诀独立测试仅 54 分。",
        aiNote: "系统提示：自评与同伴/双师分差超过 20 分，建议退回补做并开启禁字诀补训。"
      }
    ],
    asyncJobs: [
      { id: "JOB-8921", type: "AI 评分任务", target: "温书瑶 · 卷三快照 v1", time: "15:19:02", status: "失败（上游超时）", retryable: true },
      { id: "JOB-8920", type: "班级共性盲区聚合", target: "交通工程 01 班", time: "15:00:00", status: "已完成", retryable: false },
      { id: "JOB-8918", type: "SUMO 仿真报告解析", target: "第 3 组 · 华村预演", time: "14:22:14", status: "已完成", retryable: false },
      { id: "JOB-8915", type: "国标规范库索引重建", target: "JTG B05-2015 v2", time: "11:05:33", status: "已完成", retryable: false }
    ],
    auditLogs: [
      { time: "16:45", actor: "陈明远（教师）", action: "发布教学配置版本 v1.2", detail: "开放卷三与卷四（常规任务闭环，未绑定待定游戏）" },
      { time: "16:12", actor: "系统规则引擎", action: "拦截无 AI 阶段调用", detail: "周牧野在卷三禁字诀期间请求 DeepSeek，后端已拒绝" },
      { time: "15:30", actor: "林致远（双师专家）", action: "提交双师评分", detail: "温书瑶卷三双师评 88 分，评语已落盘" },
      { time: "13:10", actor: "平台管理员", action: "更新工具接入状态", detail: "Cursor 保持未接入状态，DeepSeek 代理健康" }
    ]
  }
};
