/**
 * 道安天命人 · M3 可插拔玩法引擎 (Stage Plugin Registry)
 * 所有关卡共享外骨骼壳子（任务书/工作单/老猴子/禁字诀），仅在此注册各自专属玩法。
 */
window.STAGE_REGISTRY = {
  // 卷一：黑云散尽见五洲 · 羊皮地图散云
  1: {
    themeBg: "radial-gradient(circle at 50% 35%, rgba(62,48,30,0.35), rgba(14,11,9,0.96))",
    accent: "#cfa968",
    nodes: [
      { key: "Sweden", title: "瑞典 · 零死亡愿景 (1997)", x: "14%", y: "18%", text: "确立“系统容错”原则：人会犯错，但道路设计必须兜底人类失误。" },
      { key: "Netherlands", title: "荷兰 · 可持续安全", x: "56%", y: "20%", text: "严格区分道路功能等级，使几何线形与期望速度同质化。" },
      { key: "China", title: "中国 · 生命防护工程", x: "64%", y: "60%", text: "针对山区弯坡与农村公路开展系统治理，长下坡避险车道成效显著。" },
      { key: "Japan", title: "日本 · 通学路窄路治理", x: "20%", y: "62%", text: "以物理降速与彩色醒目铺装精细守护儿童与慢行弱势群体。" }
    ],
    render(state) {
      const revealedCount = Object.values(state.fogRevealed).filter(Boolean).length;
      return `
        <div style="margin-bottom:14px; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <h3 class="display-font" style="font-size:21px; color:var(--gold-bright);">黑云散尽见五洲 · 羊皮地图图鉴收集</h3>
            <p style="font-size:12.5px; color:var(--ink-secondary);">点击黑云覆盖区域驱散迷雾，收集全球交通安全标杆范式（已点亮 <strong class="tabular" style="color:var(--gold-bright);">${revealedCount}/4</strong>）</p>
          </div>
          ${revealedCount === 4 ? `<span class="seal seal-sm">五洲皆明</span>` : ""}
        </div>
        <div class="world-fog-board" style="background: radial-gradient(circle at center, #332719 0%, #17120e 100%);">
          <svg viewBox="0 0 800 400" style="position:absolute; inset:0; width:100%; height:100%; opacity:0.28; pointer-events:none;">
            <path d="M80,120 Q200,45 350,120 T630,95 T720,240 Q580,330 420,275 T130,295 Z" fill="none" stroke="#cfa968" stroke-width="1.4" stroke-dasharray="5 5"/>
            <path d="M160,80 L660,310 M180,310 L620,85" fill="none" stroke="rgba(207,169,104,0.2)" stroke-width="1"/>
          </svg>
          ${this.nodes.map(n => {
            const rev = state.fogRevealed[n.key];
            return `<div class="fog-node ${rev ? "revealed" : "covered"}" style="left:${n.x}; top:${n.y};" onclick="stageAction(1, 'reveal', '${n.key}')">
              ${rev
                ? `<div style="font-size:11px; color:#a83226; font-weight:700;">已散云收录</div>
                   <div class="display-font" style="font-size:16px; margin:3px 0;">${n.title}</div>
                   <div style="font-size:12px; color:#4f4234; line-height:1.5;">${n.text}</div>`
                : `<div class="display-font" style="font-size:15px; color:var(--gold);">[ 黑云笼罩 ]</div>
                   <div style="font-size:11.5px; color:var(--ink-secondary); margin-top:4px;">点击吹散乌云</div>`
              }
            </div>`;
          }).join("")}
        </div>
      `;
    },
    action(state, type, payload, helpers) {
      if (type === "reveal" && !state.fogRevealed[payload]) {
        state.fogRevealed[payload] = true;
        state.study = Math.min(100, state.study + 4);
        helpers.logEvidence("卷一", `散云收录【${payload}】治理蓝图`);
        helpers.showToast(`已驱散【${payload}】迷雾，研学值 +4`);
      }
    }
  },

  // 卷二：风沙听声 · 多方陈述“兼听”拼图（一人一难）
  2: {
    themeBg: "radial-gradient(circle at 50% 35%, rgba(74,56,36,0.32), rgba(14,11,9,0.96))",
    voices: [
      { id: "truck", role: "夜班重卡驾驶员", tag: "速度预期落差", quote: "“进弯前根本没看见减速标志，对面远光灯一晃，路肩又窄，我只能猛打方向！”" },
      { id: "police", role: "一线值勤交警", tag: "诱导设施缺失", quote: "“23:40 降雨能见度不足 40 米，现场刹车印偏离车道中心线，且弯前反光道钉缺失。”" },
      { id: "designer", role: "原路段设计工程师", tag: "视距三角区遮蔽", quote: "“图纸按 60km/h 设计，但两侧林木后来长高未修剪，实际通视三角区已被遮蔽。”" },
      { id: "resident", role: "沿线村口居民", tag: "历史险情累积", quote: "“每逢雨夜大车就响喇叭冲出路肩，上个月村口那棵树已经被擦撞过两次。”" }
    ],
    render(state) {
      const myIdx = state.myRoleIdx || 0;
      return `
        <div style="margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div>
            <h3 class="display-font" style="font-size:21px; color:var(--gold-bright);">风沙听声 · 多方陈述“兼听”拼图（一人一难）</h3>
            <p style="font-size:12.5px; color:var(--ink-secondary);">同组每人分得不同专属证言碎片，互不可抄袭。点击采信至少 3 方证言，拼合完整事实链：</p>
          </div>
          <button class="btn-ink" style="font-size:11.5px;" onclick="stageAction(2, 'rotateRole')">切换一人一难视角（演示）</button>
        </div>
        <div class="audio-bubble-grid">
          ${this.voices.map((v, i) => {
            const sel = state.jigsawSelected.includes(v.id);
            const isMine = i === myIdx;
            return `<div class="audio-bubble ${sel ? "selected playing" : ""} ${isMine ? "mine" : ""}" onclick="stageAction(2, 'toggle', '${v.id}')">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                <span style="font-size:12px; color:${isMine ? "#ff9b8e" : "var(--gold)"};">
                  <span class="wave-bars"><span></span><span></span><span></span></span>
                  ${v.role}${isMine ? "（你的专属碎片）" : ""}
                </span>
                <span style="font-size:11px; color:var(--ink-secondary);">${sel ? "✓ 已纳入拼图" : "点击采信"}</span>
              </div>
              <div style="font-size:13px; color:var(--ink-text); line-height:1.6;">${v.quote}</div>
              <div style="margin-top:8px; font-size:11px; color:var(--gold-dim);">提取维度：${v.tag}</div>
            </div>`;
          }).join("")}
        </div>
        <div class="paper-panel">
          <div class="panel-heading"><span>Jigsaw 拼合全景诊断（已选中 ${state.jigsawSelected.length}/4 碎片）</span></div>
          <div style="font-size:13px; line-height:1.75;">
            ${state.jigsawSelected.length >= 3
              ? `<strong>全景事实拼合成功：</strong>表面归因常止步于“夜间雨天司机超速失控”，但兼听多方碎片后可见本质为 <strong>${state.jigsawSelected.map(id => this.voices.find(x => x.id === id)?.tag).join(" + ")}</strong> 的系统性耦合隐患。`
              : "尚缺关键他方证言。单一视角极易陷入“只怪驾驶员”的归因偏差，请继续点击采信他方音轨碎片。"}
          </div>
        </div>
      `;
    },
    action(state, type, payload, helpers) {
      if (type === "toggle") {
        const idx = state.jigsawSelected.indexOf(payload);
        if (idx >= 0) state.jigsawSelected.splice(idx, 1);
        else state.jigsawSelected.push(payload);
        helpers.logEvidence("卷二", `更新Jigsaw碎片池(${state.jigsawSelected.length}/4)`);
      } else if (type === "rotateRole") {
        state.myRoleIdx = ((state.myRoleIdx || 0) + 1) % 4;
        helpers.showToast("已切换“一人一难”个人专属身份碎片");
      }
    }
  },

  // 卷三：霜白科技 · 智驾宣传“照妖镜”真伪判别
  3: {
    themeBg: "radial-gradient(circle at 50% 35%, rgba(165,185,205,0.14), rgba(14,16,20,0.96))",
    claims: [
      {
        id: "aeb",
        claim: "“120 km/h 全天候 AEB 自动刹停，遇障必停零碰撞”",
        source: "某车企发布会宣发海报",
        truth: "现行 AEB 有效工作区间多为 10~85 km/h；面对夜间逆光、横向切入异形静止车辆或暴雨衰减，仍存在漏触发与制动力不足风险。",
        verdict: "夸大边界 · 存在致命盲区"
      },
      {
        id: "l2plus",
        claim: "“城市 NOA 等于 L4 自动驾驶，上车即可脱手小憩”",
        source: "社交媒体短视频种草",
        truth: "现行国标下城市 NOA 仍属 L2 级组合驾驶辅助，法律责任与突发接管义务 100% 归属于人类驾驶员，脱手属于高危违规行为。",
        verdict: "偷换分级 · 权责倒置"
      },
      {
        id: "vision",
        claim: "“纯视觉大模型算法，无需高精地图即可全场景 0 接管”",
        source: "直播间话术",
        truth: "无多传感器冗余（毫米波/激光雷达）时，纯视觉在隧道出入口明暗骤变、强雾及积雪标线被遮盖路段置信度显著跌落。",
        verdict: "掩盖退化 · 缺乏冗余"
      },
      {
        id: "dms",
        claim: "“配备电容方向盘+座舱 DMS 疲劳监测，可降低走神风险”",
        source: "主动安全配置白皮书",
        truth: "属于真实有效的人机共驾安全冗余：当监测到驾驶员视线偏离或未握稳方向盘时，分级发出声光触觉警告并触发最小风险策略。",
        verdict: "基本属实 · 合理辅助"
      }
    ],
    render(state) {
      const inspected = state.mirrorRevealed || [];
      return `
        <div style="margin-bottom:14px; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <h3 class="display-font" style="font-size:21px; color:#d9e5f0;">霜白科技 · 智驾宣传“照妖镜”真伪判别</h3>
            <p style="font-size:12.5px; color:var(--ink-secondary);">点击每块座舱宣发面板开启“照妖镜”，剥离营销滤镜、辨识技术边界（已照破 <strong class="tabular" style="color:#8fc7e8;">${inspected.length}/4</strong>）</p>
          </div>
          <span style="font-size:12px; padding:4px 10px; border:1px solid rgba(143,199,232,0.4); color:#b9d8eb; background:rgba(143,199,232,0.08);">座舱仪表监测模式</span>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">
          ${this.claims.map(item => {
            const done = inspected.includes(item.id);
            return `
              <div style="border:1px solid ${done ? "#cfa968" : "rgba(180,205,225,0.24)"}; background:${done ? "rgba(28,24,21,0.92)" : "linear-gradient(145deg, rgba(225,234,242,0.09), rgba(20,25,30,0.92))"}; padding:18px; position:relative; transition:all 0.3s;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                  <span style="font-size:11px; color:#9eb7cc;">${item.source}</span>
                  ${done
                    ? `<span class="seal seal-sm">${item.verdict}</span>`
                    : `<span style="font-size:11px; color:#8fc7e8;">待照妖镜核验</span>`}
                </div>
                <div class="display-font" style="font-size:17px; color:#f0f5fa; line-height:1.45; margin-bottom:12px;">${item.claim}</div>
                ${done
                  ? `<div style="padding:10px 12px; background:rgba(239,230,212,0.08); border-left:2px solid #cfa968; font-size:12.5px; color:#e6dccb; line-height:1.65;">
                      <strong style="color:#e5c384;">照妖镜显影（真实技术边界）：</strong>${item.truth}
                     </div>`
                  : `<button class="btn-ink" style="border-color:rgba(143,199,232,0.45); color:#cce5f5;" onclick="stageAction(3, 'expose', '${item.id}')">祭出照妖镜 · 剥开话术</button>`
                }
              </div>
            `;
          }).join("")}
        </div>
      `;
    },
    action(state, type, payload, helpers) {
      if (type === "expose") {
        state.mirrorRevealed = state.mirrorRevealed || [];
        if (!state.mirrorRevealed.includes(payload)) {
          state.mirrorRevealed.push(payload);
          state.think = Math.min(100, state.think + 4);
          helpers.logEvidence("卷三", `照妖镜核验【${payload}】智驾宣传边界`);
          helpers.showToast("照妖镜显影成功！思辨值 +4");
        }
      }
    }
  },

  // 卷四：蛛网路脉 · 路网线形“织网”优化 + SUMO 预计算轨迹回放
  4: {
    themeBg: "radial-gradient(circle at 50% 35%, rgba(72,56,30,0.28), rgba(14,11,9,0.96))",
    render(state) {
      return `
        <div style="margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div>
            <h3 class="display-font" style="font-size:21px; color:var(--gold-bright);">蛛网路脉 · 弯道线形“织网”与 SUMO 仿真回放</h3>
            <p style="font-size:12.5px; color:var(--ink-secondary);">个人专属设计基线（80 km/h）。实时调节几何参数并启动下方 SUMO 车流轨迹预演，检验冲突消解效果。</p>
          </div>
          <button class="btn-ink gold-cta" onclick="stageAction(4, 'toggleSumo')">${state.sumoPlaying ? "暂停 SUMO 轨迹" : "回放 SUMO 冲突轨迹"}</button>
        </div>
        <div class="alignment-studio">
          <div class="alignment-canvas-wrap">
            <canvas id="alignCanvas" width="520" height="356" style="width:100%; height:100%; display:block;"></canvas>
          </div>
          <div class="lacquer-panel">
            <div class="panel-heading"><span>线形参数控制台</span></div>
            <div class="slider-group">
              <label><span>平曲线半径 R</span><strong class="tabular" style="color:var(--gold-bright)" id="lblR">${state.alignR} m</strong></label>
              <input type="range" min="150" max="520" step="10" value="${state.alignR}" oninput="updateAlignment('R', this.value)" />
            </div>
            <div class="slider-group">
              <label><span>纵坡度 i（下坡）</span><strong class="tabular" style="color:var(--gold-bright)" id="lblSlope">${state.alignSlope} %</strong></label>
              <input type="range" min="1.0" max="7.0" step="0.5" value="${state.alignSlope}" oninput="updateAlignment('slope', this.value)" />
            </div>
            <div class="slider-group">
              <label><span>运行速度 V85</span><strong class="tabular" style="color:var(--gold-bright)" id="lblSpeed">${state.alignSpeed} km/h</strong></label>
              <input type="range" min="60" max="100" step="5" value="${state.alignSpeed}" oninput="updateAlignment('speed', this.value)" />
            </div>
            <div id="alignDiagnosisBox" style="padding:12px; border:1px solid var(--hairline); background:rgba(0,0,0,0.3); font-size:12.5px; line-height:1.65;"></div>
          </div>
        </div>
      `;
    },
    afterRender() {
      drawAlignmentCanvas();
    },
    action(state, type, payload, helpers) {
      if (type === "toggleSumo") {
        state.sumoPlaying = !state.sumoPlaying;
        helpers.logEvidence("卷四", state.sumoPlaying ? "启动SUMO预计算冲突轨迹回放" : "暂停SUMO轨迹");
      }
    }
  },

  // 卷五：红尘火焰 · 影神图式数据侦探
  5: {
    themeBg: "radial-gradient(circle at 50% 35%, rgba(132,34,24,0.28), rgba(14,10,9,0.97))",
    dataset: [
      { id: "A01", time: "夜间(23:10)", weather: "降雨", veh: "重型货车", geom: "弯坡组合", severity: "亡人", x: 76, y: 26 },
      { id: "A02", time: "夜间(01:25)", weather: "降雨", veh: "重型货车", geom: "弯坡组合", severity: "重伤", x: 80, y: 31 },
      { id: "A03", time: "夜间(02:40)", weather: "浓雾", veh: "重型货车", geom: "弯坡组合", severity: "亡人", x: 73, y: 22 },
      { id: "A04", time: "夜间(22:50)", weather: "降雨", veh: "重型货车", geom: "合流鼻端", severity: "重伤", x: 68, y: 38 },
      { id: "A05", time: "夜间(00:15)", weather: "降雨", veh: "重型货车", geom: "弯坡组合", severity: "亡人", x: 83, y: 28 },
      { id: "A06", time: "日间(10:20)", weather: "晴天", veh: "小型客车", geom: "直道", severity: "轻伤", x: 24, y: 74 },
      { id: "A07", time: "日间(15:40)", weather: "晴天", veh: "小型客车", geom: "交叉口", severity: "刮擦", x: 35, y: 66 },
      { id: "A08", time: "傍晚(18:10)", weather: "阴天", veh: "网约车", geom: "合流鼻端", severity: "轻伤", x: 52, y: 50 },
      { id: "A09", time: "夜间(23:55)", weather: "降雨", veh: "半挂牵引", geom: "弯坡组合", severity: "亡人", x: 78, y: 20 },
      { id: "A10", time: "日间(08:30)", weather: "晴天", veh: "电动自行车", geom: "交叉口", severity: "轻伤", x: 31, y: 71 }
    ],
    render(state) {
      const f = state.dataFilter || "all";
      const filtered = this.dataset.filter(r => {
        if (f === "night_rain") return r.time.startsWith("夜间") && (r.weather === "降雨" || r.weather === "浓雾");
        if (f === "truck_bend") return (r.veh.includes("货车") || r.veh.includes("半挂")) && r.geom === "弯坡组合";
        return true;
      });
      const fatalCount = filtered.filter(r => r.severity === "亡人" || r.severity === "重伤").length;
      const pct = filtered.length ? Math.round((fatalCount / filtered.length) * 100) : 0;

      return `
        <div style="margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div>
            <h3 class="display-font" style="font-size:21px; color:#f29b8e;">红尘火焰 · 影神图式事故数据侦探</h3>
            <p style="font-size:12.5px; color:var(--ink-secondary);">运用条件切片剖析暗红事故洪流，揪出高致死率时空黑点聚类：</p>
          </div>
          <div style="display:flex; gap:8px;">
            <button class="btn-ink ${f === "all" ? "primary" : ""}" onclick="stageAction(5, 'filter', 'all')">全部数据 (n=10)</button>
            <button class="btn-ink ${f === "night_rain" ? "primary" : ""}" onclick="stageAction(5, 'filter', 'night_rain')">切片：夜间 + 雨雾</button>
            <button class="btn-ink ${f === "truck_bend" ? "primary" : ""}" onclick="stageAction(5, 'filter', 'truck_bend')">切片：重卡 + 弯坡</button>
          </div>
        </div>
        <div style="display:grid; grid-template-columns:1.15fr 1fr; gap:18px;">
          <div style="background:#140c0b; border:1px solid rgba(207,68,54,0.35); padding:16px; position:relative; height:320px;">
            <div style="font-size:11.5px; color:#e58b7e; margin-bottom:8px;">时空黑点分布图（X: 纵坡/曲率危险度 · Y: 视距衰减度）</div>
            <svg viewBox="0 0 300 220" style="width:100%; height:245px; background:rgba(0,0,0,0.35); border:1px solid rgba(207,68,54,0.18);">
              <line x1="20" y1="200" x2="285" y2="200" stroke="rgba(255,255,255,0.2)" />
              <line x1="20" y1="15" x2="20" y2="200" stroke="rgba(255,255,255,0.2)" />
              <rect x="195" y="20" width="85" height="90" fill="rgba(207,68,54,0.12)" stroke="rgba(207,68,54,0.45)" stroke-dasharray="4 3"/>
              <text x="238" y="34" text-anchor="middle" fill="#ff9d8f" font-size="9">高危聚类黑点区</text>
              ${filtered.map(pt => {
                const cx = 20 + pt.x * 2.5;
                const cy = 200 - (100 - pt.y) * 1.7;
                const hot = pt.severity === "亡人" || pt.severity === "重伤";
                return `<circle cx="${cx}" cy="${cy}" r="${hot ? 6.5 : 4.5}" fill="${hot ? "#e04638" : "#cfa968"}" opacity="0.88">
                  <title>${pt.id} | ${pt.time} | ${pt.veh} | ${pt.geom} | ${pt.severity}</title>
                </circle>`;
              }).join("")}
            </svg>
          </div>
          <div class="lacquer-panel" style="border-color:rgba(207,68,54,0.32);">
            <div class="panel-heading" style="color:#f29b8e;"><span>Python 聚类表达式预览</span></div>
            <pre style="background:#0d0908; padding:10px; font-family:var(--font-mono); font-size:11.5px; color:#e7cbb0; border:1px solid var(--hairline); overflow-x:auto; margin-bottom:12px;">${
              f === "all"
                ? "df_hot = df.copy()\n# 尚未切片，重伤亡占比 60%"
                : (f === "night_rain"
                    ? "df_hot = df[(df.time.str.contains('夜间')) &\n            (df.weather.isin(['降雨','浓雾']))]"
                    : "df_hot = df[(df.veh.str.contains('货车|半挂')) &\n            (df.geom == '弯坡组合')]")
            }</pre>
            <div style="font-size:13px; line-height:1.75; margin-bottom:14px;">
              当前匹配记录 <strong class="tabular" style="color:var(--gold-bright);">${filtered.length}</strong> 起，其中亡人/重伤占比达
              <strong class="tabular" style="color:#ff8475; font-size:18px;"> ${pct}%</strong>。
              ${pct >= 90 ? "<br/><span style='color:#8fd1b0;'>✓ 已锁定致死核心黑点簇！可在右侧工作单填报本质层机理。</span>" : ""}
            </div>
            <div style="max-height:105px; overflow-y:auto; font-size:11.5px; color:var(--ink-secondary); border-top:1px solid var(--hairline); padding-top:8px;">
              ${filtered.slice(0, 5).map(r => `<div>${r.id} · ${r.time} · ${r.weather} · ${r.veh} · <span style="color:${r.severity==='亡人'?'#ff8475':'#cfa968'}">${r.severity}</span></div>`).join("")}
            </div>
          </div>
        </div>
      `;
    },
    action(state, type, payload, helpers) {
      if (type === "filter") {
        state.dataFilter = payload;
        helpers.logEvidence("卷五", `执行数据洪流切片【${payload}】`);
        if (payload !== "all") helpers.showToast("聚类过滤完成：高危黑点特征显著收拢");
      }
    }
  },

  // 卷六：晚霞听证 · 环形听证会对决（3轮质证）
  6: {
    themeBg: "radial-gradient(circle at 50% 35%, rgba(140,68,42,0.28), rgba(16,12,11,0.97))",
    rounds: [
      {
        challenger: "建设方代表",
        question: "“华村立交护栏按标准高度 1.1m 施工，何来视距隐患？难道不是司机自己未看清路况？”",
        options: [
          { ok: false, text: "凭主观经验猜测护栏太丑，建议全部拆除重做" },
          { ok: true, text: "呈递《纵断面图+视距包络校核》：4.8% 纵坡叠加弯道内侧 1.1m 护栏，导致小型车停车视距被截断 28 米，违背 JTG B05 强制条款！" }
        ]
      },
      {
        challenger: "原设计院总工",
        question: "“拆改防撞护栏预算超支，我们只需在入口加装两盏爆闪警示灯，岂不两全其美？”",
        options: [
          { ok: true, text: "引用《可持续安全》容错原则驳斥：警示灯无法消除物理视距盲区，夜间眩光反而加剧信息过载，必须通过导流岛重构+端头退让根治！" },
          { ok: false, text: "同意加装爆闪灯即可，先节省工程造价要紧" }
        ]
      },
      {
        challenger: "听证委员会主席",
        question: "“终局陈述：若本次改造需追加 180 万元工期延后两周，作为主审审计师你的价值立场是什么？”",
        options: [
          { ok: true, text: "“三年 7 起夜间侧翻重伤亡的生命代价远高于工程改造成本。交通审计师之责，就是在通车前替未来归人守住不可让渡的生门。”" },
          { ok: false, text: "听从甲方进度安排，在审计意见中弱化该条款表述" }
        ]
      }
    ],
    render(state) {
      const rIdx = Math.min(state.hearingRound || 0, this.rounds.length - 1);
      const wonAll = (state.hearingRound || 0) >= this.rounds.length;
      const cur = this.rounds[rIdx];

      return `
        <div style="margin-bottom:14px; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <h3 class="display-font" style="font-size:21px; color:#f0b889;">晚霞听证 · 华村立交终局对决（第 ${Math.min(rIdx + 1, 3)} / 3 轮）</h3>
            <p style="font-size:12.5px; color:var(--ink-secondary);">置身环形听证大厅，调用实证与规范条款回击各方质询。三轮全胜即可结案进入“肃穆时刻”。</p>
          </div>
          <span class="seal seal-sm">${wonAll ? "质证全胜" : `质证回合 ${rIdx + 1}`}</span>
        </div>

        <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin-bottom:18px;">
          ${["建设方代表", "原设计院总工", "交警与审计席（你）", "听证委员会 / 公众"].map((seat, i) => {
            const active = (!wonAll && ((rIdx === 0 && i === 0) || (rIdx === 1 && i === 1) || (rIdx === 2 && i === 3))) || i === 2;
            return `<div style="padding:10px; text-align:center; border:1px solid ${active ? "#e5c384" : "var(--hairline)"}; background:${i === 2 ? "rgba(168,50,38,0.18)" : "rgba(255,255,255,0.03)"}; font-size:12px;">
              <div style="color:${i === 2 ? "#ffbeb5" : "var(--gold-bright)"}; font-family:var(--font-display); font-size:14px;">${seat}</div>
            </div>`;
          }).join("")}
        </div>

        ${wonAll
          ? `<div class="paper-panel" style="text-align:center; padding:28px;">
               <div class="display-font" style="font-size:24px; color:#8b251c; margin-bottom:10px;">华村立交安全审计陈词获全票采纳</div>
               <p style="font-size:13.5px; color:#4f4234; margin-bottom:18px;">合流端护栏退让与导流标线重构方案已批复实施。请点击下方按钮完成终局结算并进入 30 秒肃穆静思。</p>
               <button class="btn-ink primary" onclick="completeCurrentChapter()">落槌结案 · 进入肃穆时刻</button>
             </div>`
          : `<div class="paper-panel">
               <div class="panel-heading"><span>质询方：${cur.challenger}</span></div>
               <p style="font-size:15px; font-weight:600; color:#241d17; margin-bottom:16px; line-height:1.65;">${cur.question}</p>
               <div style="display:flex; flex-direction:column; gap:10px;">
                 ${cur.options.map((opt, idx) => `
                   <button class="btn-ink" style="text-align:left; justify-content:flex-start; white-space:normal; padding:12px 14px; background:#231c17; color:#f2e9d8;" onclick="stageAction(6, 'answer', ${idx})">
                     ${opt.text}
                   </button>
                 `).join("")}
               </div>
             </div>`
        }
      `;
    },
    action(state, type, payload, helpers) {
      if (type === "answer") {
        const rIdx = state.hearingRound || 0;
        const cur = this.rounds[rIdx];
        if (!cur) return;
        const picked = cur.options[payload];
        if (picked && picked.ok) {
          state.hearingRound = rIdx + 1;
          state.heart = Math.min(100, state.heart + 5);
          helpers.logEvidence("卷六", `听证第${rIdx + 1}轮质证获胜`);
          helpers.showToast(`第 ${rIdx + 1} 轮质证立论有力！心力值 +5`);
        } else {
          helpers.showToast("此论据未能服众：请紧扣工程实证与 JTG B05 生命红线作答");
        }
      }
    }
  }
};
