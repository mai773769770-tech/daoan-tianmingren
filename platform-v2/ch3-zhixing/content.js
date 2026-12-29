/* Chapter 3 · 智行合一 (Project 3 Official Spec: ADAS Mindmap & Reference Sources).
 * Note: The 5 qualification gate questions are NEVER hardcoded here; they are read dynamically
 * from the unified platform bank `parent.DAOAN_GATE_QUIZ_BANK.getChapter(3)`.
 */
window.ZHIXING_CONTENT = {
  version: '2026-12-16-mindmap-v7',
  chapterId: 3,
  vol: '卷三',
  volClassical: '第三回',
  title: '智行合一',
  root: '鼻嗅爱',
  projectCode: '项目三',
  projectTopic: '汽车安全保障技术发展趋势——最新汽车主动安全技术概述',
  modeNote: '个人独立完成',
  requirements:
    '总结最新电动汽车 ADAS 智驾技术组成及原理（例如：综合总结 ADAS 组成部分及功能、对比国内各个车企 ADAS 的最新动态和发展进程、集中选择 ADAS 智驾的一个功能介绍其原理、核心算法、技术路线等）。',
  formatSpec:
    '绘制一张思维导图（提交时除了整体思维导图外，可放每个部分的细节图），思维导图中可以包含图片和表格，必须附上参考资料（如国内外报告、国内外文献、网址等来源信息）。',
  rubricPoints: [
    '能够体现学生对最新文献或报告的阅读、提炼观点能力；',
    '采用思维导图进行结构化思维能力；',
    '紧密围绕课堂内容进行课外拓展深度调研的能力。'
  ],
  steps: [
    {
      id: 'intro',
      num: '序',
      name: '任务书',
      label: '序 · 任务书',
      desc: '明晰项目三电动汽车 ADAS 思维导图任务要求、作业形式与三条考核要点。'
    },
    {
      id: 'gate',
      num: '一',
      name: '资质门槛',
      label: '一 · 资质门槛',
      desc: '完成关卡三 5 道 ADAS 真题解锁老猴子（DeepSeek）；首试未过亦可暂不解锁直接进入呈卷页，随时补考。'
    },
    {
      id: 'upload',
      num: '二',
      name: '思维导图呈卷',
      label: '二 · 思维导图呈卷',
      desc: '在统一上传区提交思维导图、细节图与参考资料，填写自评后落印呈卷。'
    },
    {
      id: 'end',
      num: '终',
      name: '回顾长卷',
      label: '终 · 回顾长卷',
      desc: '封存已呈交文件与自评（20%），展开关卡三 5 道门槛真题权威解析复盘并解锁卷四。'
    }
  ],
  maxFileSizeBytes: 200 * 1024 * 1024,
  maxFiles: 20,
  uploadAccept: '.png,.jpg,.jpeg,.webp,.pdf,.xmind,.mm,.docx,.doc',
  uploadAllowedExts: ['png', 'jpg', 'jpeg', 'webp', 'pdf', 'xmind', 'mm', 'docx', 'doc'],
  imageExts: ['png', 'jpg', 'jpeg', 'webp'],
  quickPrompts: [
    '帮我梳理电动汽车 ADAS 感知-决策-执行三层组成',
    '如何对比国内主流车企智驾技术路线',
    '帮我检查思维导图需要补充哪些参考来源',
    '单选一个 ADAS 功能（如 AEB 或城市 NOA）该怎么拆解原理与算法？'
  ],
  monkeyAvatar: '../ch1-guanlan/assets/old-monkey-avatar.jpg'
};
