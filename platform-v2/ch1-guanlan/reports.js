/* 五洲观澜 · 六国长篇英文演示报告数据包（演示数据 · 非真实官方统计）
 * 每国固定 3 章 11 段（约 500–560 英文词），核心 4 项演示数与 COUNTRIES 100% 严格一致，
 * 每段均配完整中文译注与专业术语批注，供青铜透雾镜长卷扫读全段显影。
 */
const REPORT_SECTIONS = [
  { key: 'overview', tab: '一·概况', roman: 'Section I', en: 'Crash & Fatality Overview', zh: '事故概况' },
  { key: 'definition', tab: '二·口径', roman: 'Section II', en: 'Statistical Definitions & Reporting Scope', zh: '口径定义' },
  { key: 'exposure', tab: '三·分母', roman: 'Section III', en: 'Population, Fleet & Mobility Exposure', zh: '人口与车队分母' }
];

function buildLongReport(c) {
  const reports = {
    jp: [
      {
        sec: 'overview',
        en: tk => `In this ${tk(0)} teaching demonstration digest for Japan, national police files compiled 307,930 injury-producing road collisions involving 365,020 non-fatal injuries and ${tk(1)} across all forty-seven prefectures. Although total crash counts declined 1.8 percent compared with the prior demonstration baseline, fatal collisions remained heavily clustered along mixed urban arterials and suburban ring corridors.`,
        zh: `在本份 2023 年日本教学演示摘录中，全国四十七个都道府县共汇编伤人交通事故 307,930 起，非致命伤者 365,020 人，道路交通事故死亡 ${num(c.deaths)} 人。尽管事故总起数较前演示基线下降 1.8%，致命事故仍高度集中在城市混行主干道与近郊环线走廊。`,
        term: 'injury-producing collisions（伤人事故起数）与 non-fatal injuries（受伤人数）均为背景干扰数，deaths 才是道路死亡人数。'
      },
      {
        sec: 'overview',
        en: () => `Temporal analysis of the demonstration extract shows that 41.6 percent of fatal incidents occurred during dusk and early evening hours between 17:00 and 20:00, peaking in November and December as daylight hours shortened. Urban municipal streets accounted for nearly 63 percent of fatal crash sites, whereas high-speed national expressways represented under 8 percent of total fatalities.`,
        zh: '分时段分析显示，41.6% 的致命事故发生在 17:00 至 20:00 的黄昏及初夜时段，并在日照缩短的十一月至十二月达到高峰。城市市政道路约占致命事故点位的 63%，而封闭式高速公路上的死亡人数占比不足 8%。',
        term: 'dusk and early evening（黄昏与初夜）光线突变期常导致行人辨识度骤降，是日本道路风险的典型时空特征。'
      },
      {
        sec: 'overview',
        en: () => `Road-user disaggregation highlights an acute concentration of fatalities among older pedestrians aged 65 and above, who represented more than half of all pedestrian deaths in the sample. Crossing away from signalized crosswalks, sudden mid-block entries, and turning conflicts with light vans or compact passenger cars at residential intersections formed the leading fatal crash mechanisms.`,
        zh: '按交通参与者拆解可见，65 岁及以上老年行人死亡高度集中，占样本中全部行人死亡人数的一半以上。未走信号灯斑马线横穿、路段中途突然步入车行道，以及居民区路口与轻型厢式车或小型乘用车的转弯冲突，是最主要的致命机理。',
        term: 'disaggregation（分层拆解）指将总体死亡数按年龄、出行方式细分，从而识别高脆弱人群。'
      },
      {
        sec: 'overview',
        en: () => `Regional prefectural safety boards expanded automated braking promotion, tactile intersection markings, and community reflection-vest campaigns throughout the reporting year. Nevertheless, because this teaching digest covers only a single demonstration year and does not represent official government statistics, readers must avoid inferring multi-year causal effectiveness from one cross-sectional snapshot alone.`,
        zh: '报告期内各都道府县交通安全机构推广了自动紧急制动普及、路口触觉标线及社区反光衣行动。但需说明，本教学摘录仅覆盖单一演示年份且并非官方统计，读者切忌仅凭单年截面快照直接推论多年因果成效。',
        term: 'cross-sectional snapshot（单年截面快照）能呈现当年结构特征，但不足以单独证明长期趋势或干预因果。'
      },
      {
        sec: 'definition',
        en: () => `Crash records in the Japan demonstration framework originate from standardized on-scene reports filed by prefectural police traffic divisions. Officers document crash coordinates, roadway class, lighting conditions, vehicle categories, and initial injury severity before transmitting structured case files to the central statistical bureau for quarterly validation and deduplication.`,
        zh: '日本演示框架中的事故记录源于各地警方交通部门的标准化现场勘查表。警员逐项登记事故坐标、道路等级、照明条件、车型类别及初始伤情，随后汇总至中央统计机构进行季度校验与去重。',
        term: 'deduplication（去重校验）确保同一事故在多部门报送中不被重复计入死亡人数。'
      },
      {
        sec: 'definition',
        en: tk => `To maintain international comparability across the teaching collection, a road traffic fatality is defined as any person killed immediately or dying ${tk(2)} as a direct result of a public-road collision. By contrast, serious injuries denote patients requiring thirty days or more of medical treatment, while off-road private-lot incidents and verified pre-crash medical events are excluded.`,
        zh: '为保持教学包内跨国可比性，道路交通死亡界定为在公共道路碰撞中当场身亡或事故后 30 日内因伤直接死亡者。与之相对，重伤指需接受 30 日以上医疗救治的伤者；私人场地非公共道路事件及经核实的撞前突发疾病不计入。',
        term: 'within 30 days 为国际通用的 30 日死亡追踪口径；注意区分重伤治疗天数与死亡追踪时限。'
      },
      {
        sec: 'definition',
        en: () => `Historical domestic bulletins in Japan also publish a narrower twenty-four-hour police count alongside the thirty-day standard, typically producing a 15 to 18 percent gap between the two definitions. Hospital follow-up linkage in this sample yields high reporting completeness for fatal outcomes, though minor single-bicycle falls without motor-vehicle involvement remain underrecorded.`,
        zh: '日本国内历史公报通常同时发布更窄的 24 小时警方统计口径与 30 日标准口径，两者之间往往存在 15% 至 18% 的差异。本样本经医院随访联动后死亡统计完整度较高，但未涉及机动车的轻微单方自行车摔伤仍易漏报。',
        term: '24-hour count 与 30-day standard 并存时，跨国对比必须确认采用同一追踪界限，不可混用。'
      },
      {
        sec: 'exposure',
        en: tk => `For population-based risk normalization, the national demographic register recorded ${tk(3)} at mid-year in the demonstration dataset. Roughly 91.9 percent lived in urbanized municipalities and nearly 29.1 percent were aged 65 or older, creating a uniquely aged pedestrian environment where total fatalities must be evaluated relative to resident population size.`,
        zh: '用于人口标准化风险测算的演示人口登记显示，年中常住人口为 124,500,000 人。约 91.9% 居住在城镇地区，近 29.1% 年龄在 65 岁及以上，形成了高度老龄化的步行环境，因此必须结合常住人口规模评估死亡总数。',
        term: 'residents（常住人口）是计算「每十万人死亡率」的标准暴露分母，反映举国生民的总体风险基数。'
      },
      {
        sec: 'exposure',
        en: tk => `Active motorization records for the same demonstration year listed ${tk(4)} registered for public-road use, spanning standard passenger automobiles, narrow-body kei microcars, commercial delivery vans, heavy freight trucks, and motorized two-wheelers. High ownership of compact kei vehicles in regional towns sustains short-distance daily mobility among older licensed drivers.`,
        zh: '同演示年份的机动车保有登记列出可上路注册机动车 82,400,000 辆，涵盖标准乘用车、轻自动车（K-car）、商用配送厢车、重型货车及两轮机动车。地方城镇轻自动车的高保有率支撑着高龄驾驶人的日常短途出行。',
        term: 'registered vehicles（注册机动车保有量）是「每万辆车死亡率」的分母，与人口分母回答不同维度的问题。'
      },
      {
        sec: 'exposure',
        en: tk => `Roadway travel exposure across Japan's 1.28 million kilometres of paved public roads is represented in this practice digest by a synthetic annual mobility volume of ${tk(5)}. This mileage figure is a constructed exercise parameter rather than an official transport census value, enabling students to test distance-normalized risk alongside population and fleet rates.`,
        zh: '日本全国约 128 万公里硬化公共道路上的行驶暴露量，在本练习摘录中以虚拟年度行驶里程 720 十亿车公里表征。该里程数值系教学练习参数而非官方普查值，旨在帮助学习者将里程死亡率与人口率、车辆率并置检验。',
        term: 'vehicle-km（车公里）衡量车队年度行驶总距离，是距离维度的暴露分母（本包中为虚拟练习数值）。'
      },
      {
        sec: 'exposure',
        en: () => `Taken together, the Japan demonstration report pairs a large, aging population and dense urban fleet with relatively low per-capita fatality risk, while preserving acute vulnerability among older pedestrians. Readers extracting evidence for cross-national comparison should verify year, fatality count, thirty-day scope, and resident denominator before drawing conclusions on relative danger.`,
        zh: '综上，日本演示报告呈现了庞大且老龄化的人口基数、高密度车队与相对较低的人均死亡风险并存的格局，但老年行人脆弱性依旧突出。跨国比较前须逐项核实年份、亡数、30 日口径与常住人口分母，再作风险轻重判断。',
        term: 'per-capita fatality risk（人均死亡风险）须由亡数除以人口分母得出，不能单凭死亡绝对数妄断高下。'
      }
    ],

    se: [
      {
        sec: 'overview',
        en: tk => `In this ${tk(0)} teaching demonstration digest for Sweden, national road safety archives logged 13,420 police-reported injury crashes resulting in 15,890 non-fatal injuries and ${tk(1)} across all twenty-one counties. While overall casualty volume remained low by international standards, severe single-vehicle departures on high-speed rural highways continued to dominate fatal outcomes.`,
        zh: `在本份 2023 年瑞典教学演示摘录中，全国二十一个省共记录警方受理的伤人交通事故 13,420 起，非致命伤者 15,890 人，道路交通事故死亡 ${num(c.deaths)} 人。尽管总体伤亡体量在国际上处于低位，但乡村高速干线上的单方冲出路外事故仍是致死主因。`,
        term: 'injury crashes（伤人事故起数）与 non-fatal injuries（非致命伤者）为背景干扰数字，摘证须精准区分 deaths。'
      },
      {
        sec: 'overview',
        en: () => `Seasonal patterns in the Swedish demonstration sample reveal elevated crash severity during late summer holiday travel in July and August, followed by slippery-surface incidents during dark sub-arctic winter months between November and February. Rural state highways accounted for 67 percent of fatal crashes despite carrying less than half of daily trips.`,
        zh: '瑞典演示样本的季节分布显示，七至八月盛夏假期出行期间事故严重度抬升，随后十一月至次年二月高纬暗冬冰雪路面事故频发。尽管乡村国道承载的日常出行不足一半，却贡献了 67% 的致命事故。',
        term: 'crash severity（事故严重度）受车速与路侧防护条件支配，乡村干线车速高往往致死率更高。'
      },
      {
        sec: 'overview',
        en: () => `By road-user group, passenger-car occupants comprised roughly 54 percent of deaths, driven largely by persistent run-off-road crashes on undivided rural corridors and occasional head-on collisions where cable median barriers have not yet been installed. Cyclists and electric-assisted bicycle riders represented another notable risk segment, especially at urban-fringe intersections and shared crossings.`,
        zh: '按出行群体看，乘用车驾乘人员约占死亡人数的 54%，主要由无中央隔离乡村公路的冲出路外事故及未设钢索中分带路段的迎面相撞所致。骑行者及电助力自行车骑手构成另一显著风险群体，尤以城乡结合部路口与混行过街处为甚。',
        term: 'run-off-road crashes（冲出路外事故）与 cable median barriers（钢索中央隔离带）是北欧道路安全治理的核心术语。'
      },
      {
        sec: 'overview',
        en: () => `Municipalities and national road authorities continued expanding 2+1 barrier-separated rural corridors, forgiving roadside clear zones, and winter-maintained bicycle lanes under long-standing Vision Zero principles. Readers should note that this digest is a single-year teaching demonstration extract rather than an official government statistical bulletin, so single-year figures cannot prove multi-year causality.`,
        zh: '在「零死亡愿景」原则下，地方与国家道路部门持续推进 2+1 中分带隔离乡村公路、宽容式路侧净区与冬季除雪骑行道。读者须注意，本摘录仅系单年教学演示材料而非官方统计公报，单年数据无法单独证明多年因果。',
        term: 'Vision Zero（零死亡愿景）强调系统宽容度与路侧安全设计，不将责任全部归咎于个体失误。'
      },
      {
        sec: 'definition',
        en: () => `Sweden's demonstration reporting architecture integrates field crash reports submitted by national police patrols with emergency-department injury records from regional hospitals through a unified traffic accident registry. Combining police location metadata with hospital clinical diagnoses allows analysts to verify crash circumstances, injury severity, and exact survival outcomes.`,
        zh: '瑞典演示报告体系通过统一交通事故登记库，将国家警察巡逻队的现场报告与各地区医院急诊创伤记录加以整合。警方点位元数据与医院临床诊断的交叉比对，使研究者得以核验事故情景、伤情等级与确切生存结局。',
        term: 'unified registry（警医联动统一登记库）能显著减少仅靠警方单源统计带来的伤情漏判。'
      },
      {
        sec: 'definition',
        en: tk => `Consistent with international harmonized guidelines used across this teaching pack, a road traffic fatality encompasses any road user who dies at the scene or ${tk(2)} due to injuries sustained in a public-road crash. Serious injuries are tracked separately via medical impairment scales (MAIS 3+), whereas confirmed suicides and off-road forestry machinery incidents are excluded.`,
        zh: '与本教学包统一的国际协调准则一致，道路交通死亡涵盖在公共道路事故中当场身亡或事故后 30 日内因伤死亡的任何交通参与者。重伤则通过医学损伤分级（MAIS 3+）另行追踪，经核实的自杀与非公共道路林业机械事故予以剔除。',
        term: 'within 30 days 是死亡追踪时限口径；MAIS 3+ 是医学重伤分级标准，注意二者分工不同。'
      },
      {
        sec: 'definition',
        en: () => `Because fatal collisions trigger mandatory forensic review and dual police-hospital reconciliation, fatality underreporting in the Swedish demonstration dataset is estimated to be minimal. Even so, single-cyclist falls on icy footpaths and minor pedestrian slips without motor-vehicle contact remain sensitive to hospital coding boundaries and are tracked outside standard motor-crash totals.`,
        zh: '由于致死事故均须经过法定法医复核及警医双源对账，瑞典演示数据集中的死亡漏报率极低。即便如此，结冰步道上的单方骑行摔伤或未涉机动车的行人滑倒仍受医院编码边界影响，通常在标准机动车事故总数之外单列追踪。',
        term: 'underreporting（漏报）在死亡端与轻伤端差异很大，阅读报告时应同时核查覆盖边界。'
      },
      {
        sec: 'exposure',
        en: tk => `Population exposure in the Swedish demonstration dataset stands at ${tk(3)} at mid-year. Roughly 88.5 percent reside in urban settlements clustered in southern and coastal regions, while sparse northern counties span vast forested road networks with long emergency-response distances and high inter-town driving speeds.`,
        zh: '瑞典演示数据集中的年中常住人口暴露基数为 10,540,000 人。约 88.5% 的居民集中在南部及沿海城镇，而北部省份地广人稀、林区公路漫长，急救响应距离较远且城际行驶车速较高。',
        term: 'residents（常住人口）是人口维度分母；小国人口基数较小，绝不能仅凭死亡总数低便跳过标准化验算。'
      },
      {
        sec: 'exposure',
        en: tk => `The active national motor-vehicle registry for the demonstration year included ${tk(4)} in traffic, dominated by modern passenger cars with high electronic stability control penetration, alongside light commercial vans, timber haulage trucks, and seasonal motorcycles. Rapid uptake of rechargeable electric cars has modernized fleet crashworthiness while adding heavier kerb weights.`,
        zh: '本演示年份全国在用机动车登记量为 5,820,000 辆，以电子稳定系统普及率高的现代乘用车为主，并涵盖轻型商用车、原木运输重卡与季节性摩托车。插电及纯电车型快速普及提升了车队耐撞性，但也带来更高的整备质量。',
        term: 'registered fleet（注册车队保有量）是车辆率分母，其车型构成与安全配置直接影响碰撞后果。'
      },
      {
        sec: 'exposure',
        en: tk => `Total travel exposure across Sweden's 216,000 kilometres of public highways and municipal streets is modeled in this teaching pack using a synthetic practice volume of ${tk(5)}. As with all countries in this offline digest, the mileage figure is a virtual exercise input rather than an official road-traffic census measurement.`,
        zh: '瑞典全国约 21.6 万公里公共公路与市政街道的出行暴露量，在本教学包中采用虚拟练习值 84 十亿车公里进行建模。与本离线摘录中其余五国相同，该里程数为教学练习输入值而非官方交通普查实测。',
        term: 'vehicle-km（年度行驶车公里）用于计算每亿车公里死亡率，体现单位行驶距离的事故风险。'
      },
      {
        sec: 'exposure',
        en: () => `In summary, Sweden's demonstration profile combines a modest resident population and highly modernized vehicle fleet with low per-capita fatality rates, yet persistent rural run-off-road crashes and cyclist conflicts remain focal concerns. Accurate cross-country judgment requires extracting all four standardized evidence fields rather than relying on raw death counts alone.`,
        zh: '综上所述，瑞典演示画像呈现适中人口体量、高度现代化车队与较低人均死亡率的组合，但乡村冲出路外事故与骑行冲突仍是核心关切。准确的跨国比较必须完整摘取四项标准证据，不可仅凭原始死亡数下结论。',
        term: 'standardized evidence fields（标准四证）包含年份、亡数、30 日口径与暴露分母，缺一不可。'
      }
    ],

    de: [
      {
        sec: 'overview',
        en: tk => `In this ${tk(0)} teaching demonstration digest for Germany, federal and state traffic registries recorded 291,850 police-reported injury crashes involving 366,400 injured road users and ${tk(1)} across all sixteen federal states. While injury crash totals edged up 1.1 percent over the previous demonstration baseline, fatal crashes stayed concentrated on secondary interurban highways outside built-up areas.`,
        zh: `在本份 2023 年德国教学演示摘录中，十六个联邦州交通登记库共记录警方受理的伤人事故 291,850 起，伤者 366,400 人，道路交通事故死亡 ${num(c.deaths)} 人。尽管伤人事故总数较前演示基线微升 1.1%，致命事故仍集中分布在建成区以外的城际次级公路。`,
        term: 'injury crashes（伤人事故起数）与 injured road users（受伤人数）易与 deaths（死亡人数）混淆，摘证须细辨。'
      },
      {
        sec: 'overview',
        en: () => `Road-class analysis in the German demonstration sample shows that 57.4 percent of all fatalities occurred on undivided rural country roads (Landstraßen) lined with trees and intersections, whereas the high-volume Autobahn motorway network accounted for roughly 11.2 percent of deaths and urban streets for 31.4 percent. Summer weekends between May and September exhibited pronounced recreational riding peaks.`,
        zh: '德国演示样本的分道路等级分析显示，57.4% 的死亡发生在路侧多树且路口密集的无隔离乡村公路（Landstraßen），而高流量的高速公路网（Autobahn）约占死亡总数的 11.2%，城市街道占 31.4%。五月至九月的夏季周末呈现明显的休闲骑行事故高峰。',
        term: 'undivided rural roads（无中央隔离乡村公路）缺少对向分隔且路侧障碍物多，常是欧洲致死率最高的路网类型。'
      },
      {
        sec: 'overview',
        en: () => `Disaggregation by mode underscores two structural risks: high-speed loss-of-control and overtaking crashes on undivided rural roads, and rapidly rising fatalities among electric-assisted bicycle (pedelec) riders—many aged 65 and older. Conflicts between turning heavy goods vehicles and cyclists at urban junctions also remained a recurrent fatal pattern in the sample.`,
        zh: '按出行方式拆解凸显两大结构性风险：无隔离乡村公路上的高速失控与超车碰撞，以及电助力自行车（Pedelec）骑手死亡人数的快速攀升——其中相当比例为 65 岁及以上长者。城市路口重型货车转弯与骑行者的冲突亦为样本中的反复致死模式。',
        term: 'pedelec（电助力自行车）显著提升了中老年骑行速度与出行半径，带来新的碰撞动能风险。'
      },
      {
        sec: 'overview',
        en: () => `State highway agencies continued retrofitting rural roadside guardrails, deploying blind-spot turn-assist requirements for commercial trucks, and expanding separated suburban cycling tracks. Because this teaching extract represents a single demonstration year rather than official Destatis publications, readers should treat it as a cross-sectional analytical case without extrapolating multi-year trends.`,
        zh: '各州公路机构持续推进乡村路侧护栏改造、商用货车盲区转弯辅助配置及近郊独立骑行道建设。鉴于本教学摘录仅为单年演示样本而非德国联邦统计局官方公报，读者应将其视为单年截面案例，切勿据此直接外推多年趋势。',
        term: 'blind-spot turn-assist（盲区转弯辅助）针对大型货车右转内轮差风险；单年样本不可外推多年变化。'
      },
      {
        sec: 'definition',
        en: () => `In the German demonstration reporting system, local police departments complete harmonized electronic collision protocols for every public-road crash involving personal injury or substantial property damage. State statistical offices audit spatial coding, contributing behavioral factors, and vehicle classes before consolidating the sixteen state files into a single national demonstration ledger.`,
        zh: '在德国演示报告体系中，地方警局针对每起涉及人员伤亡或重大财产损失的公共道路事故填报统一电子勘查表。各州统计局审核空间编码、诱因行为与车型类别后，将十六个州的数据汇总为全国演示总账。',
        term: 'harmonized electronic protocols（统一电子勘查规程）保障联邦制下各州统计口径与字段结构一致。'
      },
      {
        sec: 'definition',
        en: tk => `Following international road-safety reporting conventions adopted in this teaching pack, a fatality is defined as any person killed outright or dying ${tk(2)} as a direct consequence of a road traffic collision. Seriously injured persons are classified as casualties admitted to inpatient hospital care for at least twenty-four hours, while non-traffic off-road incidents are excluded.`,
        zh: '遵循本教学包采用的国际道路安全统计惯例，死亡界定为在道路交通事故中当场遇难或事故后 30 日内因伤直接身故者。重伤则指须入院接受至少 24 小时住院治疗的伤者，非公共道路场内事件不纳入统计。',
        term: 'within 30 days 为死亡界限；24-hour inpatient care（住院满 24 小时）是德国重伤定义，勿与死亡口径混淆。'
      },
      {
        sec: 'definition',
        en: () => `Police-hospital cross-checks indicate near-complete capture of motor-vehicle fatalities under the thirty-day definition, thanks to mandatory civil-registry follow-up. However, demonstration notes caution that solo bicycle and e-bike falls without another vehicle involved still experience notable police underreporting, meaning non-fatal cycling risk may exceed police tallies.`,
        zh: '警医交叉核查表明，依托法定户籍随访，30 日口径下的机动车事故死亡覆盖近乎完整。但演示说明提醒，未涉及他车的单方自行车与电助力车摔倒在警方统计中仍存在明显漏报，意味着非致命骑行风险可能高于警方计数。',
        term: 'civil-registry follow-up（户籍随访核对）能追踪伤者在事故后 30 日内的最终结局，提升死亡口径准确度。'
      },
      {
        sec: 'exposure',
        en: tk => `The national demographic denominator for the German demonstration digest is ${tk(3)} at mid-year. With high population density across polycentric metropolitan regions such as Rhine-Ruhr, Munich, and Berlin alongside extensive rural commuter corridors, population normalization is essential for comparing Germany fairly with smaller European nations and larger continental economies.`,
        zh: '德国演示摘录的年中常住人口分母为 84,400,000 人。鉴于莱茵-鲁尔、慕尼黑、柏林等多中心都市圈人口稠密且乡村通勤走廊发达，唯有经人口标准化，方能将德国与北欧小国及洲际大国置于公平标尺下对照。',
        term: 'polycentric metropolitan regions（多中心都市圈）产生密集的城际通勤暴露，须用常住人口分母校准死亡总数。'
      },
      {
        sec: 'exposure',
        en: tk => `Motor-vehicle registry tables for the demonstration year enumerate ${tk(4)} licensed for road circulation, encompassing passenger sedans, station wagons, light commercial vans, heavy cross-border transit trucks, and motorcycles. Germany's central position in European freight logistics generates heavy commercial transit traffic across both motorways and regional feeder routes.`,
        zh: '本演示年份机动车登记表列出准予上路的注册机动车 60,800,000 辆，涵盖轿车、旅行车、轻型商用厢车、跨境重型货运卡车及摩托车。德国地处欧洲货运物流枢纽，高速公路与区域支线均承载密集的商用过境车流。',
        term: 'transit freight traffic（过境货运车流）增加了道路实际负荷，也是理解车辆率与人口率差异的背景之一。'
      },
      {
        sec: 'exposure',
        en: tk => `Mobility exposure across roughly 830,000 kilometres of federal motorways, rural highways, and municipal streets is entered in this teaching pack as a synthetic practice value of ${tk(5)}. As noted throughout the collection, this distance figure is an instructional exercise denominator rather than an official federal transport survey measurement.`,
        zh: '全国约 83 万公里联邦高速、乡村公路与市政街道的出行暴露量，在本教学包中记为虚拟练习值 690 十亿车公里。如本套材料一贯声明，该里程数为教学演练分母，并非联邦交通调查官方实测值。',
        term: 'vehicle-km（车公里）将庞大路网上的行驶距离纳入分母，用于衡量每亿车公里的事故致死率。'
      },
      {
        sec: 'exposure',
        en: () => `Overall, the German demonstration report illustrates how a heavily motorized transit economy can maintain moderate per-capita fatality rates while still facing acute hazards on undivided rural roads and among e-bike riders. Students should carefully confirm all four core evidence tokens—year, fatalities, thirty-day scope, and resident denominator—before proceeding to rate calculation.`,
        zh: '总体而言，德国演示报告展示了高度机动化的货运枢纽经济体如何在保持中等偏低人均死亡率的同时，仍面临无隔离乡村道路与电助力骑行的突出隐患。学习者在进入称衡计算前，须逐一确认年份、亡数、30 日口径与常住人口分母四证。',
        term: 'rate calculation（比率换算）依赖精确摘取的四证，若混入伤人数或车队数将直接导致口径错配。'
      }
    ],

    us: [
      {
        sec: 'overview',
        en: tk => `In this ${tk(0)} teaching demonstration digest for the United States, national crash surveillance summarized 1.94 million police-reported injury collisions, 2.44 million non-fatal injuries, and ${tk(1)} across fifty states and federal districts. Although total fatalities edged down 3.6 percent from the preceding demonstration baseline, annual death counts remained dramatically higher than in European or East Asian peer samples.`,
        zh: `在本份 2023 年美国教学演示摘录中，全国事故监测共汇总警方受理伤人碰撞 194 万起，非致命伤者 244 万人，道路交通事故死亡 ${num(c.deaths)} 人。尽管死亡总数较前演示基线回落 3.6%，年度亡数仍远高于欧洲与东亚同组样本。`,
        term: '1.94 million collisions（事故起数）与 2.44 million injuries（伤者数）均为干扰数字，deaths 才是死亡人数。'
      },
      {
        sec: 'overview',
        en: () => `Temporal and spatial patterns in the US demonstration sample highlight severe nighttime vulnerability: roughly 74 percent of pedestrian fatalities and more than half of all fatal passenger-vehicle crashes occurred after dark, with sharp spikes on Friday and Saturday nights. Multi-lane suburban arterial corridors designed for high vehicle throughput registered disproportionately high pedestrian death clusters.`,
        zh: '美国演示样本的时空分布凸显严峻的夜间风险：约 74% 的行人死亡及逾半数致命乘用车事故发生在入夜之后，周五与周六夜间尤为突出。专为高车流通行设计的多车道近郊主干道走廊集中了极高比例的行人致死点位。',
        term: 'multi-lane suburban arterials（多车道近郊主干道）车速快、过街间距长且夜间照明不足，是美国行人高发黑点。'
      },
      {
        sec: 'overview',
        en: () => `Behavioral and vehicle-factor reviews point to three converging hazards: excessive speeding was cited in approximately 29 percent of fatal crashes, alcohol impairment (BAC 0.08 g/dL or above) in roughly 30 percent, and unrestrained occupant ejections in nearly half of passenger-vehicle deaths. Larger front-end pickup trucks and SUVs also increased impact severity during nighttime pedestrian collisions.`,
        zh: '行为与车型因素复盘指向三大叠加隐患：超速约见于 29% 的致命事故，酒精致损驾驶（血醇浓度 ≥ 0.08 g/dL）约占 30%，未系安全带导致的乘员甩出占乘用车死亡近半数。高车头皮卡与 SUV 亦加剧了夜间撞击行人的致死严重度。',
        term: 'alcohol impairment（酒驾致损）与 speeding（超速）常与夜间低能见度叠加，大幅推高碰撞致死率。'
      },
      {
        sec: 'overview',
        en: () => `Federal and state safety initiatives prioritized Safe System roadway redesigns, automated speed enforcement pilots, high-visibility pedestrian crossings, and impaired-driving countermeasures. As with every digest in this offline teaching collection, the figures represent a single-year demonstration sample rather than official federal statistical releases, and cannot by themselves establish multi-year causal trends.`,
        zh: '联邦与州级安全举措重点推进「安全系统」道路改造、自动测速执法试点、高可视度行人过街与酒驾治理。与本离线教学包中其余各国一样，本材料仅为单年演示样本而非联邦官方统计公报，无法单独确立多年因果趋势。',
        term: 'Safe System（安全系统理念）通过降速设计与物理缓冲容纳人为失误；单年样本不可直接推论多年因果。'
      },
      {
        sec: 'definition',
        en: () => `Fatal crash documentation in the US demonstration model mirrors a census-style national fatality reporting architecture where state highway analysts transcribe police crash reports, driver licensing histories, vehicle registration records, emergency medical logs, and coroner toxicology findings into a uniform coding manual for nationwide aggregation.`,
        zh: '美国演示模型中的致命事故记录仿照全国普查式致命事故报告架构：各州公路分析员将警方事故报告、驾驶证档案、车辆登记、院前急救日志及法医毒理结果按统一编码手册转录，最终汇总成全国数据库。',
        term: 'coroner toxicology（法医毒理检测）为酒驾与药驾占比提供客观证据，是美式致命事故统计的重要一环。'
      },
      {
        sec: 'definition',
        en: tk => `Under the harmonized standard applied throughout this teaching collection, a road traffic fatality requires that a crash involve at least one motor vehicle travelling on a public trafficway and result in the death of a participant ${tk(2)} of the crash date. Non-fatal injuries are estimated separately from probabilistic hospital and police samples, while private-driveway incidents are excluded.`,
        zh: '按照本教学包统一的协调标准，道路交通死亡须满足公共道路上至少涉及一辆行驶中机动车，且参与者在事故发生后 30 日内身亡。非致命伤情则基于医院与警方概率抽样另行估算，私人车道事件不纳入此口径。',
        term: 'within 30 days 是 30 日死亡界定口径；public trafficway（公共通行道路）限定了统计空间边界。'
      },
      {
        sec: 'definition',
        en: () => `Because fatal crashes undergo multi-source state verification with death certificates, completeness for fatalities meeting the thirty-day threshold is high in this demonstration profile. Analysts nonetheless note that delayed toxicology results and inconsistent state definitions of distracted driving or non-fatal injury severity still require caution when comparing specific contributing factors across jurisdictions.`,
        zh: '由于致死事故均与死亡证明进行多源州级核验，本演示画像中 30 日口径死亡数据的完整度较高。但分析者仍提示，毒理报告滞后以及各州对分心驾驶或非致命伤情等级的定义差异，在跨州比较具体诱因时仍须审慎。',
        term: 'death certificate verification（死亡证明核验）保障死亡计数完整，但诱因标签仍可能存在跨区口径差异。'
      },
      {
        sec: 'exposure',
        en: tk => `Mid-year population exposure in the United States demonstration dataset stands at ${tk(3)}. Spanning vast suburban metropolitan areas, interstate freight corridors, and low-density rural counties, this large resident base explains why absolute fatality counts appear massive even before controlling for population size or per-capita travel demand.`,
        zh: '美国演示数据集中的年中常住人口暴露基数为 334,900,000 人。广袤的近郊都市带、州际货运走廊与低密度乡村县域构成了庞大的人口与出行规模，这也是未做人口标准化前其死亡绝对数显得极其庞大的首要背景。',
        term: 'residents（常住人口）是人口死亡率的分母；人口超三亿的大国必须除以分母才能与其他国家比较个人风险。'
      },
      {
        sec: 'exposure',
        en: tk => `Active motor-vehicle registrations in the demonstration year totaled ${tk(4)}, representing one of the highest per-capita vehicle ownership levels among the six demonstration countries. Light trucks, sport utility vehicles, and full-size pickups now account for a majority of household fleets alongside passenger cars, commercial semi-trailers, and recreational motorcycles.`,
        zh: '本演示年份全国注册机动车保有量高达 286,000,000 辆，人均拥车水平居六国演示样本前列。轻型卡车、运动型多用途车（SUV）与全尺寸皮卡在家庭车队中已占主导，并与轿车、商用半挂卡车及休闲摩托车共存。',
        term: 'registered vehicles（注册机动车保有量）反映车队规模，高人均拥车率会使人口率与车辆率呈现显著分化。'
      },
      {
        sec: 'exposure',
        en: tk => `Across roughly 6.7 million kilometres of paved and unpaved public roads, annual driving exposure in this teaching pack is represented by a synthetic practice volume of ${tk(5)}. As stated across all six national files, this distance figure is an instructional exercise input rather than an official federal highway travel census.`,
        zh: '在全国约 670 万公里硬化及非硬化公共道路上，本教学包采用虚拟练习值 5,100 十亿车公里表征年度行驶暴露量。如六国卷宗统一说明，该行驶里程仅为教学练习参数，并非联邦公路局官方交通普查数据。',
        term: 'vehicle-km（年度行驶车公里）体现超长距自驾暴露，在美国这类车轮大国中对里程率影响尤为显著。'
      },
      {
        sec: 'exposure',
        en: () => `Taken together, the US demonstration report pairs enormous car-dependent travel volume with high nighttime pedestrian, speeding, and alcohol-impairment risks. Before comparing the United States against smaller or larger countries, learners must accurately extract year, fatality count, thirty-day definition, and resident denominator to test how denominators reshape national rankings.`,
        zh: '综上，美国演示报告呈现高度依赖汽车的超大规模出行与夜间行人、超速、酒驾高发并存的格局。将美国与其他体量国家对比前，学习者须精准摘取年份、亡数、30 日口径与常住人口分母，亲手检验分母如何重塑次序。',
        term: 'car-dependent travel（汽车依赖型出行）意味着人口率、车辆率与里程率三种标尺会揭示截然不同的侧面。'
      }
    ],

    br: [
      {
        sec: 'overview',
        en: tk => `In this ${tk(0)} teaching demonstration digest for Brazil, consolidated health and traffic bulletins recorded an estimated 542,000 injury-producing road collisions, 618,000 hospitalized or treated non-fatal casualties, and ${tk(1)} across all twenty-six states and the Federal District. Rapid urban motorcycle expansion kept severe collision pressure elevated across both metropolitan rings and intercity federal highways.`,
        zh: `在本份 2023 年巴西教学演示摘录中，全国二十六个州与联邦特区汇总卫生及交通通报，估计发生伤人交通事故 542,000 起，入院或救治非致命伤者 618,000 人，道路交通事故死亡 ${num(c.deaths)} 人。城市摩托车快速扩张使大都市环线与城际联邦公路均承受严峻安全压力。`,
        term: 'hospitalized casualties（入院伤者数）与 collisions（事故起数）均属背景干扰项，摘证须锁准 deaths。'
      },
      {
        sec: 'overview',
        en: () => `Spatial-temporal findings in the Brazilian demonstration sample show intense crash clustering along congested urban arterials during weekday commuting rushes and elevated fatal severity on federal and state highways over weekend nights. North and Northeast regional corridors exhibited higher fatality growth per resident than mature southern metropolitan cores.`,
        zh: '巴西演示样本的时空特征显示，工作日通勤高峰期拥堵的城市主干道事故高度聚集，而周末夜间联邦与州级公路致死严重度显著攀升。北部与东北部区域走廊的人均死亡增幅高于较为成熟的南部都市核心区。',
        term: 'urban arterials（城市主干道）与 federal highways（联邦公路）在混行与车速结构上差异显著。'
      },
      {
        sec: 'overview',
        en: () => `Road-user disaggregation reveals that motorcycle riders and pillion passengers accounted for roughly 38 percent of all fatalities in the demonstration sample, followed by pedestrians at 21 percent and passenger-car occupants at 26 percent. Mixed traffic conflicts on multi-lane urban arterials—where fast motorcycles weave between buses, delivery trucks, and crossing pedestrians—represent the defining hazard pattern.`,
        zh: '按交通参与者拆解可见，摩托车骑手及后座乘客约占演示样本全部死亡人数的 38%，其后为行人（21%）与乘用车乘员（26%）。多车道城市主干道上高速穿梭的摩托车与公交车、货车及过街行人之间的混行冲突，构成最具代表性的致死模式。',
        term: 'motorcycle exposure（摩托车暴露）与 mixed traffic conflicts（混行冲突）是拉美新兴机动化城市的典型痛点。'
      },
      {
        sec: 'overview',
        en: () => `Municipal transit authorities have piloted dedicated motorcycle lanes, speed-calming corridors, and dry-law roadside sobriety checkpoints alongside national helmet-compliance drives. Nonetheless, readers should keep in mind that this teaching digest covers only one demonstration year and is not official government statistics, so it cannot alone establish multi-year policy causality.`,
        zh: '多地市政交通部门已试点摩托车专用道、主干道降速改造、路侧「禁酒法」酒驾临检及全国头盔佩戴治理。但读者须牢记，本教学摘录仅含单一演示年份且非官方统计，不能仅凭此单年材料断定多年政策因果。',
        term: 'helmet-compliance（头盔佩戴率）与 sobriety checkpoints（酒驾临检）是重要治理变量，但单年样本无法验证长期效应。'
      },
      {
        sec: 'definition',
        en: () => `Traffic mortality accounting in the Brazilian demonstration framework draws on dual institutional pipelines: federal and municipal traffic police incident logs capture roadway geometry and vehicle involvement, while the national health mortality information system verifies underlying causes of death using standardized ICD-10 external-cause transport codes.`,
        zh: '巴西演示框架中的交通死亡统计依托双轨机构通道：联邦及市政交警事故日志记录道路几何条件与涉事车型，而国家卫生死亡信息系统则依据国际疾病分类 ICD-10 外部交通致死编码核验根本死因。',
        term: 'ICD-10 transport codes（国际疾病分类交通死因编码）通过卫生系统补足警方现场追踪的盲区。'
      },
      {
        sec: 'definition',
        en: tk => `To align with the international standard across this six-country teaching pack, a road traffic death is counted when a person dies immediately or ${tk(2)} as a direct result of injuries sustained in a public-road collision. Serious injuries correspond to emergency hospital admissions exceeding twenty-four hours, whereas non-traffic farm or off-road machinery deaths are excluded.`,
        zh: '为与本六国教学包的国际标准对齐，道路交通死亡统计涵盖在公共道路碰撞中当场身亡或事故后 30 日内因伤直接致死者。重伤对应住院超 24 小时的急诊入院伤者，非公共道路农机或场外机械事故死亡不计入内。',
        term: 'within 30 days 为死亡追踪时限口径；24 小时急诊入院为重伤门槛，切勿与 30 日死亡定义混为一谈。'
      },
      {
        sec: 'definition',
        en: () => `Cross-referencing health mortality registries with police collision files substantially improves completeness compared with police-only counts, particularly for victims who succumb days after trauma admission. Even so, the demonstration note highlights lingering delays in municipal coding of unspecified transport deaths across remote interior municipalities.`,
        zh: '与单纯依赖警方统计相比，将卫生死亡登记库与警方事故卷宗交叉比对显著提升了覆盖完整度，对入院数日后离世的伤者尤为关键。尽管如此，演示说明仍指出偏远内陆市镇在未明确分类交通死因编码上尚存滞后。',
        term: 'unspecified transport deaths（未细分交通死因）会削弱按车型拆解的精度，跨国对比须关注数据质量注记。'
      },
      {
        sec: 'exposure',
        en: tk => `For population-normalized comparison, Brazil's mid-year demographic base in this demonstration digest is ${tk(3)}. Because Brazil combines a large but smaller-than-India resident population with high urban motorcycle exposure, dividing fatalities by population dramatically shifts its relative risk position compared with raw death totals.`,
        zh: '在人口标准化对比中，本演示摘录所采巴西年中常住人口基数为 216,400,000 人。由于巴西人口规模虽大但显著小于印度，且城市摩托车暴露度高，将亡数除以常住人口后，其相对风险排位较原始死亡总数将发生剧烈跃升。',
        term: 'residents（常住人口）是人口率分母；巴西正是揭示「总数并非最高、但人口率可能跃居首位」的关键案例。'
      },
      {
        sec: 'exposure',
        en: tk => `Active vehicle registration records in the demonstration year totaled ${tk(4)}, with motorized two-wheelers representing nearly 28 percent of the national fleet and exceeding 45 percent in several northern and northeastern states. Affordable financing and app-based urban courier demand have accelerated motorcycle ownership faster than road-separation infrastructure.`,
        zh: '本演示年份全国注册机动车保有量达 119,000,000 辆，其中两轮机动车占全国车队近 28%，在北部和东北部多个州更是超过 45%。低门槛购车金融与即时配送需求推动摩托车保有量增速远超道路隔离设施建设。',
        term: 'motorized two-wheelers（两轮机动车）缺乏车体防护，其车队占比骤增会显著放大单位人口与单位车辆致死风险。'
      },
      {
        sec: 'exposure',
        en: tk => `Mobility exposure across roughly 1.72 million kilometres of federal, state, and municipal roadways—of which only a modest share is multi-lane divided highway—is entered in this teaching pack as a synthetic practice volume of ${tk(5)}. This mileage figure is a constructed exercise parameter rather than an official national traffic census.`,
        zh: '全国约 172 万公里联邦、州级及市政公路（其中多车道中央隔离公路占比有限）上的行驶暴露量，在本教学包中记为虚拟练习值 1,100 十亿车公里。该里程数为教学演练参数，并非巴西官方全国交通普查值。',
        term: 'divided highway（中央隔离公路）占比偏低会加大对向碰撞与超车风险；车公里为本包虚拟练习分母。'
      },
      {
        sec: 'exposure',
        en: () => `In sum, the Brazil demonstration report underscores how intense motorcycle exposure and mixed urban arterial conflicts can produce high per-capita risk even when absolute fatalities rank below more populous countries. Careful extraction of year, deaths, thirty-day scope, and resident denominator is vital before evaluating Brazil on the global map.`,
        zh: '总之，巴西演示报告表明，即使绝对死亡人数低于人口更庞大的国家，高强度摩托车暴露与城市主干道混行冲突仍可推高每十万人死亡风险。在展开五洲海图比对前，精准核验年份、亡数、30 日口径与人口分母至关重要。',
        term: 'per-capita risk（人均风险）与绝对死亡次序往往背离，亲手摘证并归一是识破绝对数错觉的起点。'
      }
    ],

    in: [
      {
        sec: 'overview',
        en: tk => `In this ${tk(0)} teaching demonstration digest for India, state police traffic compilations logged 461,310 reported road accidents, 443,360 recorded non-fatal injuries, and ${tk(1)} across twenty-eight states and eight union territories. Representing the largest raw fatality total among the six demonstration countries, India's figures reflect both continental demographic scale and rapid mixed-mode motorization.`,
        zh: `在本份 2023 年印度教学演示摘录中，二十八个邦及八个中央直辖区警方交通汇总共记录道路事故 461,310 起，非致命伤者 443,360 人，道路交通事故死亡 ${num(c.deaths)} 人。印度拥有六国演示样本中最高的原始死亡总数，既折射出次大陆级人口体量，也反映出高速混行机动化进程。`,
        term: '461,310 accidents（事故起数）与 443,360 injuries（受伤人数）均为干扰数字，deaths 才是死亡人数。'
      },
      {
        sec: 'overview',
        en: () => `Corridor breakdowns in the Indian demonstration extract indicate that national and state highways—representing under 6 percent of total road network length—accounted for nearly 60 percent of all fatal crashes. High-speed freight trucks, intercity buses, powered two-wheelers, auto-rickshaws, and roadside pedestrians frequently share unseparated shoulders across peri-urban market stretches.`,
        zh: '印度演示摘录的走廊拆解显示，占全国路网总长度不足 6% 的国道与邦道，却集中了近 60% 的致命事故。在城乡结合部集镇路段，高速货运卡车、城际客车、两轮机动车、三轮摩的与路侧行人常在缺乏隔离的路肩上混行。',
        term: 'peri-urban market stretches（城乡结合部集镇路段）兼具过境高速车流与密集步行活动，冲突极为集中。'
      },
      {
        sec: 'overview',
        en: () => `Disaggregation by road user confirms acute vulnerability among powered two-wheeler riders and pedestrians, who together represented over 65 percent of fatalities in the demonstration sample. Head-on collisions, rear-end impacts with parked heavy trucks along unlit highways, wrong-way riding, and inconsistent helmet use on secondary routes were leading contributing factors.`,
        zh: '按交通参与者拆解证实，两轮机动车骑乘人员与行人高度脆弱，两者合计占演示样本死亡总数的 65% 以上。迎面相撞、无照明公路上追尾违停重卡、逆向行驶以及次级道路头盔佩戴不足，是主要致死诱因。',
        term: 'powered two-wheelers（机动两轮车）与 pedestrians（行人）属弱势道路使用者（VRU），在混行高速路网上风险极高。'
      },
      {
        sec: 'overview',
        en: () => `Transport ministries and state authorities expanded expressway access-control fencing, black-spot junction engineering, Good Samaritan trauma-response protections, and electronic helmet-enforcement cameras. Readers are reminded that this teaching digest is a single-year demonstration sample rather than official national statistics, and single-year data alone cannot establish multi-year causal trends.`,
        zh: '交通部与各邦机构正推进封闭高速隔离网建设、事故黑点路口改造、「好心人」院前急救免责保障及头盔电子抓拍执法。敬请读者留意，本教学摘录仅为单年演示样本而非官方统计，单年数据无法单独证明多年因果趋势。',
        term: 'black-spot engineering（黑点工程治理）针对高发路段实施物理改造；单年截面样本不可推论长期因果。'
      },
      {
        sec: 'definition',
        en: () => `Crash records in the Indian demonstration model are compiled from First Information Reports registered at local police stations and aggregated quarterly through state transport departments into a central electronic accident database. Ongoing rollout of mobile geo-tagged crash apps aims to harmonize location accuracy, hospital trauma linkage, and road-engineering feedback.`,
        zh: '印度演示模型中的事故数据源自基层警局立案的「首报记录（FIR）」，经各邦交通部门按季度汇总至中央电子事故库。移动定位报案系统的持续铺开，旨在统一事故坐标精度、院前创伤衔接与道路工程反馈。',
        term: 'First Information Report（警方首报记录 FIR）是基层立案起点，其上报率直接影响统计完整性。'
      },
      {
        sec: 'definition',
        en: tk => `In keeping with the harmonized criteria of this six-country teaching collection, a road traffic fatality is defined as any person killed on the spot or dying ${tk(2)} from injuries caused by a public-road collision. Grievous injuries denote trauma requiring inpatient hospitalization or causing permanent impairment, while railway level-crossing and off-road agricultural incidents are recorded separately.`,
        zh: '依照本六国教学包的统一标准，道路交通死亡界定为公共道路碰撞中当场遇难或事故后 30 日内因伤死亡者。重伤（grievous injury）指须住院治疗或致永久性功能损伤的创伤，铁路平交道口及非公共道路农用机械事故则另行登记。',
        term: 'within 30 days 是 30 日死亡统计口径；grievous injuries（重伤定义）与死亡口径须清晰区隔。'
      },
      {
        sec: 'definition',
        en: () => `Crucially, the demonstration digest notes possible underreporting—particularly for non-fatal crashes, rural incidents far from police posts, and delayed post-hospital deaths where police files are not updated after discharge. When comparing India with countries maintaining automated civil-registry linkage, analysts must therefore account for both exposure denominators and potential reporting gaps.`,
        zh: '尤为关键的是，本演示摘录明确提示可能存在漏报——尤其是远离警署的乡村事故、非致命碰撞以及伤者转院离世后警方卷宗未同步更新的情形。因此将印度与具备自动户籍联动的国家对比时，须同时考量暴露分母与潜在漏报差异。',
        term: 'possible underreporting（可能存在漏报）提醒我们：官方或演示计数反映的是「已记录数」，跨国对比须审视数据质量。'
      },
      {
        sec: 'exposure',
        en: tk => `At mid-year, the Indian demonstration dataset lists a resident demographic base of ${tk(3)}, the largest population in the six-country teaching pack. Dividing 168,490 fatalities by more than 1.4 billion inhabitants illustrates why an overwhelming raw death count does not automatically yield the highest per-capita fatality rate.`,
        zh: '本印度演示数据集所载年中常住人口基数为 1,428,600,000 人，系六国教学包中人口规模之最。将 168,490 例死亡除以逾十四亿常住人口即可看到，为何断层领先的死亡总数未必自动对应最高的人均死亡率。',
        term: 'residents（常住人口）是破除「绝对数错觉」的关键分母：超十四亿人口会大幅摊薄每十万人比率。'
      },
      {
        sec: 'exposure',
        en: tk => `Active motor-vehicle registrations in the demonstration digest reached ${tk(4)}, with motorized two-wheelers comprising more than 72 percent of the entire national fleet alongside passenger cars, three-wheelers, buses, and goods carriers. This overwhelmingly two-wheeler-dominated fleet structure makes rider protection and speed separation decisive for national safety.`,
        zh: '本演示摘录中的全国注册机动车保有量达 342,000,000 辆，其中两轮机动车占全国车队逾 72%，并与乘用车、三轮车、客车及货车同路行驶。这种高度以两轮车为主体的车队结构，决定了骑乘防护与车速隔离对全国安全的决定性意义。',
        term: 'registered vehicles（注册机动车保有量）虽逾三亿，但其中超七成为缺乏车壳防护的两轮车。'
      },
      {
        sec: 'exposure',
        en: tk => `Travel exposure across India's 6.3 million kilometres of national highways, state corridors, urban streets, and rural connector roads is modeled in this teaching pack with a synthetic practice volume of ${tk(5)}. As noted across all six files, this mileage value is a virtual instructional denominator rather than an official national traffic census.`,
        zh: '全国约 630 万公里国道、邦道、城市道路与乡村联络线上的出行暴露量，在本教学包中采用虚拟练习值 3,100 十亿车公里加以表征。如六国卷宗统一声明，该行驶里程仅为虚拟教学分母，非官方全国交通普查数值。',
        term: 'vehicle-km（车公里）提供距离维度的标准化视角，与人口率、车辆率互为补充。'
      },
      {
        sec: 'exposure',
        en: () => `In conclusion, the India demonstration report combines the highest absolute death count in the teaching pack with an immense population base, predominant two-wheeler exposure, and explicit cautions regarding possible underreporting. Students must extract all four core evidence tokens accurately before weighing totals against normalized rates in the next chapter.`,
        zh: '总而言之，印度演示报告兼具教学包中最高的绝对死亡总数、超大规模人口基数、以两轮车为主的暴露结构以及明确的潜在漏报警示。学习者须先精准摘齐四证，再赴下一境青铜天平亲手称量总数与标准化比率之轻重。',
        term: 'normalized rates（标准化比率）让我们穿透体量迷雾，同时牢记比率受口径与漏报质量制约。'
      }
    ]
  };

  return reports[c.id] || reports.jp;
}
