/* Pure A: Excel instructions, bounded image ingestion, and scoped Old Monkey Excel floating coach; never generate student charts. */
window.JW5Excel = ({ state, data, C, esc, btn, save, openTable, onChartChanged, gatePassed, onOpenGateRetest }) => {
  const s = () => state();
  const D = () => data();
  const fmt = v => Number(v).toLocaleString('zh-CN');
  const unlocked = t => t.id !== '13' || C.yoyReady(s());
  const col = i => String.fromCharCode(65 + i);

  const shortHeaders = {
    accidents: '次数(起)',
    deaths: '死亡(人)',
    injuries: '受伤(人)',
    loss: '直接财损(元)'
  };

  let coachOpen = false;
  let coachTableId = null;
  let coachHost = null;
  const coachThreads = new Map();
  const pendingTables = new Set();
  const serverBlobCache = new Map();

  function isStudentBackend() {
    return !!(parent.DaoanApi && parent.__DAOAN_AUTH__?.mode === 'student' && !parent.DaoanReview?.active && !parent.DaoanCh5?.isDemo?.() && !parent.DaoanCh5?.isPreview?.());
  }

  function hydrateImages() {
    document.querySelectorAll('img[data-server-src]').forEach(img => {
      const url = img.getAttribute('data-server-src');
      if (!url || !parent.DaoanApi) return;
      if (serverBlobCache.has(url)) {
        img.src = serverBlobCache.get(url);
        return;
      }
      parent.DaoanApi.fetchBlob(url, 'student').then(blob => {
        const objUrl = URL.createObjectURL(blob);
        serverBlobCache.set(url, objUrl);
        if (img.isConnected) img.src = objUrl;
      }).catch(() => {});
    });
  }

  function fullTable(t) {
    return t.id === '13' && unlocked(t) && window.JW5Full13 ? window.JW5Full13 : t;
  }

  function tableSpec(t) {
    const f = fullTable(t);
    const first = f.totalExcelRow + 1;
    const last = f.rows?.length ? f.rows.at(-1).excelRow : first;
    const catCols = f.columns[0] > 1 ? `A–${col(f.columns[0] - 1)}` : 'A';
    const cAcc = col(f.columns[0]);
    const cDea = col(f.columns[1]);
    const cInj = col(f.columns[2]);
    const cLos = col(f.columns[3]);
    const hasSub = !!f.rows?.some(r => r.subtotal);
    const nonZeroCount = (f.rows || []).filter(r => Object.values(r.values || {}).some(v => v !== 0)).length;
    return { f, first, last, catCols, cAcc, cDea, cInj, cLos, hasSub, nonZeroCount };
  }

  function quickPrompts(t) {
    const prompts = [
      '怎么避开合计行选区？',
      '四项单位差太大怎么画？'
    ];
    if (['14', '15'].includes(t.id)) {
      prompts.push('64条长表怎么挑重点分类？');
    } else if (t.id === '18') {
      prompts.push('多级小计怎么避开重复？');
    } else if (t.id === '13') {
      prompts.push('跨年同比列怎么选不出错？');
    } else if (t.rows?.some(r => r.subtotal)) {
      prompts.push('小计和明细能一起选吗？');
    } else {
      prompts.push('这表适合画什么图？');
    }
    prompts.push('做好怎么导图上传？');
    return prompts;
  }

  function replyFor(t, rawQ) {
    const q = String(rawQ || '').trim();
    const { f, first, last, catCols, cAcc, cDea, cInj, cLos, hasSub, nonZeroCount } = tableSpec(t);
    const adjNote = t.id === '13'
      ? `相邻的 ${col(f.columns[0] + 1)}/${col(f.columns[0] + 2)} 等列是同比增减和百分比，莫与数量列混选`
      : '相邻列是构成比百分比，按住 Ctrl/⌘ 点选以免误框';

    if (/结论|答案|帮我画|代画|替我画|自动生成|哪个最多|哪项最高|规律是什么|为什么/.test(q)) {
      return `道安天命人，俺这老猴子只授你 Excel 选区与作图法门，绝不代画图、也不替你断结论！你先把「${f.filename}」里第 ${first}–${last} 行的 ${catCols} 列与 ${cAcc}/${cDea}/${cInj}/${cLos} 列单独拉出成图，亲眼瞧过高低长短，结论自然由你落笔。`;
    }

    if (/合计|选区|哪几行|哪几列|行号|列号|怎么选/.test(q)) {
      return `打开「${f.filename}」瞧准行号：第 1 行是标题、第 3 行是统计期、第 5–${f.totalExcelRow - 1} 行是表头，**千万避开第 ${f.totalExcelRow} 行合计**！\n`
        + `① 明细区在第 ${first}–${last} 行，类别在 ${catCols} 列；\n`
        + `② 数值列分别是：次数 ${cAcc} 列、死亡 ${cDea} 列、受伤 ${cInj} 列、直接财损 ${cLos} 列（${adjNote}）；\n`
        + `③ 先选 ${catCols}${first}:${catCols}${last}，再按住 Ctrl（Mac 按 ⌘）加选其中一个指标列，即可「插入」图表。`;
    }

    if (/单位|量级|双轴|次坐标|财损|四个指标|四项/.test(q)) {
      return `次数（${cAcc}列·起）、死亡（${cDea}列·人）、受伤（${cInj}列·人）与直接财损（${cLos}列·元）相差约 4 个数量级，硬塞进同一纵轴会把伤亡柱子压成一条细线！\n`
        + `① 稳妥法：拆图画，比如一幅专比次数/死亡，另一幅单画财损；\n`
        + `② 组合法：选「插入 → 组合图」，把财损（${cLos}列）勾到**次坐标轴**并改成折线，主次纵轴各自标清单位（起/人 vs 元）。`;
    }

    if (/长表|64|重点|top|排序|筛选|太多|密密麻麻/.test(q) || (['14', '15'].includes(t.id) && /挑|删|整理/.test(q))) {
      if (['14', '15'].includes(t.id)) {
        return `《${t.id}-${t.title}》原表一直排到第 ${last} 行，共有 ${f.rows.length} 条明细/小计记录，全画出来必然糊成一团：\n`
          + `① 先把第 ${first}–${last} 行复制到新工作表，留好原卷不动；\n`
          + `② 开启「数据 → 筛选」，把次数（${cAcc}列）为 0 的行筛掉（本表有数据项约 ${nonZeroCount} 条）；\n`
          + `③ 按 ${cAcc} 列降序排，挑出前 8–10 项（Top 10）并保留原始分类名作条形图，切记避开分层小计行防重复。`;
      }
      return `若觉得分类行偏多，先把第 ${first}–${last} 行复制到新表，用「数据 → 筛选」隐去全零行（本表非零项 ${nonZeroCount} 条），再按关注指标降序排后画横向条形图，既清爽又不丢原始名称。`;
    }

    if (/小计|层级|重复|多级|汇总/.test(q)) {
      if (t.id === '18') {
        return `《18-${t.title}》第 ${first}–${last} 行共有 31 条分层记录，暗藏“驾驶机动车小计”“驾驶汽车小计”等多级小计：\n`
          + `① 作图前只选**同一层级**（例如只选大类小计，或只选细分车型明细）；\n`
          + `② 绝不可把小计行与它下面的子项一起框进同一张图或分母，否则饼图/柱图会重复累加失真！`;
      }
      if (hasSub) {
        return `本卷第 ${first}–${last} 行含分层小计：作图务必只挑同一层级，小计行与其子项切莫同时框选，更不可重复计入分母。`;
      }
      return `本卷第 ${first}–${last} 行均为同级分类（非零项 ${nonZeroCount} 条），只需避开第 ${f.totalExcelRow} 行合计，就不会发生小计重复累加。`;
    }

    if (/同比|跨年|2024|基数|表13|增减/.test(q) || (t.id === '13' && /怎么选|怎么画|列/.test(q))) {
      return `《13-事故形态同期比较》表头占第 5–7 行、第 8 行是合计，14 种形态在第 9–22 行：\n`
        + `① 四项现期数量在 B（次数）、E（死亡）、H（受伤）、K（财损）列；各自右边紧挨两列分别是「比上年同期增减」与「增减百分比」；\n`
        + `② 莫把数量列与百分比列混在同一纵轴；要画跨年背离，可在新表按「2024＝100、2025＝100×(1＋同比%)」各自归一后插折线图，或分形态画 2025 数量柱图并另注同比%。`;
    }

    if (/导图|导出|保存|上传|图片|截图|格式|大小/.test(q)) {
      return `图画好后按这三步交卷最稳：\n`
        + `① 先核对图题、指标单位、统计期（${f.period}）与分母口径，确认没把第 ${f.totalExcelRow} 行合计框进去；\n`
        + `② 在 Excel 里右键图表边缘 →「另存为图片」存成 PNG，或清晰截图存为 JPG/WebP；\n`
        + `③ 回到一旁的「上传我的 Excel 图」点选或拖入即可（系统会自动压缩至最长 1200px、约 100KB 以内）。`;
    }

    if (/什么图|柱形|折线|饼图|条形|类型|适合/.test(q)) {
      const rec = ['01', '02', '03'].includes(t.id)
        ? '本卷属时序分布，推荐用**折线图**或**簇状柱形图**看起伏节奏'
        : ['14', '15', '18'].includes(t.id)
          ? '本卷分类较多，推荐先筛选非零同层级后用**横向条形图**（按数值降序），标签更易读'
          : '本卷属分类对比，单指标排高低宜用**柱形图/条形图**；若只看单一指标占总体的构成比，也可用**饼图**（避开第 ' + f.totalExcelRow + ' 行合计）';
      return `${rec}。\n选区口诀：类别取 ${catCols}${first}:${catCols}${last}，按住 Ctrl/⌘ 再选单个指标列（次数 ${cAcc} / 死亡 ${cDea} / 受伤 ${cInj} / 财损 ${cLos}），记得标清单位与统计期。`;
    }

    return `道安天命人，给《${t.id}-${t.title}》（${f.filename}）作图记住三桩要领：\n`
      + `① 避开第 ${f.totalExcelRow} 行合计，只选第 ${first}–${last} 行明细（类别 ${catCols} 列，次数 ${cAcc} / 死亡 ${cDea} / 受伤 ${cInj} / 财损 ${cLos} 列）；\n`
      + `② 伤亡与财损（元）量级悬殊，须拆图或设次坐标轴${hasSub ? '，且小计与子项不可混选' : ''}；\n`
      + `③ 标清图题、单位与分母后右键另存 PNG 上传。你还可直接问俺「选区」「双轴」「导图」或本表细节！`;
  }

  function ensureThread(t) {
    if (!coachThreads.has(t.id)) {
      coachThreads.set(t.id, [
        {
          role: 'monkey',
          text: `道安天命人，正在为《${t.id}-${t.title}》作图？问俺便是，俺只教 Excel 选区与作图法门，结论留你自己断。`
        }
      ]);
    }
    return coachThreads.get(t.id);
  }

  function renderCoach(t) {
    if (!coachHost) return;
    let dock = coachHost.querySelector('#excelMonkeyDock');
    if (!dock) {
      dock = document.createElement('div');
      dock.id = 'excelMonkeyDock';
      dock.className = 'excel-monkey-dock';
      coachHost.append(dock);
    }
    const isGateLocked = typeof gatePassed === 'function' ? !gatePassed() : false;
    dock.dataset.tableId = t.id;
    dock.classList.toggle('is-open', coachOpen);
    dock.classList.toggle('is-gate-locked', isGateLocked);

    if (isGateLocked) {
      const lockSvg = `<svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="9" width="12" height="8" rx="1.6"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/></svg>`;
      dock.innerHTML = `${coachOpen ? `
        <section id="excelMonkeyGatePop" class="monkey-gate-popover" role="dialog" aria-label="老猴子法器铜锁待唤醒提示">
          <div class="mgp-head">
            <span class="mgp-badge">资质未启 · 铜锁待开</span>
            <button type="button" class="mgp-close" data-act="excelCoachClose" aria-label="关闭提示">×</button>
          </div>
          <p class="mgp-text">尚未通过卷五 <strong>5 题资质门槛</strong>，老猴子 Excel 教官处于铜锁状态。不靠 AI 也可继续验卷与上传图表；答对 ≥ 3 题即启老猴子（每题 2 分，满分 10 分），已有预判、盖章、上传图、画布连线与表 13 进度完整保留。</p>
          <div class="mgp-actions">
            <button type="button" id="excelGateRetestBtn" class="mgp-go-btn" data-act="excelGateRetest">去补考资质门槛（解锁老猴子）</button>
          </div>
        </section>
      ` : ''}
      <button type="button" id="excelMonkeyFab" class="excel-monkey-fab is-gate-locked ${coachOpen ? 'is-active' : ''}" data-act="excelCoachToggle" aria-expanded="${coachOpen}" aria-label="老猴子法器铜锁中 · 点击去补考资质门槛">
        <span class="monkey-fab-tag" aria-hidden="true">老猴子铜锁中 · 点击去补考解锁</span>
        <span class="monkey-fab-ring is-gate-locked">
          <img src="../ch1-guanlan/assets/old-monkey-avatar.jpg" alt="老猴子（待唤醒）">
          <span class="monkey-fab-lock-badge" aria-hidden="true">${lockSvg}</span>
        </span>
      </button>`;
      return;
    }

    const thread = ensureThread(t);
    const prompts = quickPrompts(t);
    const fmtReply = txt => esc(txt).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');

    dock.innerHTML = `${coachOpen ? `
      <section id="excelMonkeyChat" class="monkey-chat-popover" role="dialog" aria-label="老猴子 Excel 制图对话">
        <header class="monkey-chat-head">
          <img src="../ch1-guanlan/assets/old-monkey-avatar.jpg" alt="老猴子">
          <div class="monkey-chat-title">
            <strong>老猴子 · Excel 教官</strong>
            <span>表${t.id} ${esc(t.title)}</span>
          </div>
          <button type="button" class="monkey-chat-close" data-act="excelCoachClose" aria-label="收起老猴子对话">×</button>
        </header>
        <div class="monkey-chat-log" id="monkeyChatLog">
          ${thread.map(m => `<div class="monkey-msg is-${m.role}">${m.provider ? `<small>${m.provider === 'deepseek' ? 'DeepSeek' : '离线方法提示'}</small>` : ''}<p>${fmtReply(m.text)}</p></div>`).join('')}${pendingTables.has(t.id) ? '<p role="status">老猴子正在推演，请稍候…</p>' : ''}
        </div>
        <div class="monkey-quick-pills" aria-label="快捷提问">
          ${prompts.map(q => `<button type="button" class="monkey-pill" data-act="excelCoachQuick" data-q="${esc(q)}">${esc(q)}</button>`).join('')}
        </div>
        <form class="monkey-chat-form" data-coach-form>
          <input type="text" id="excelCoachInput" maxlength="160" placeholder="问选区、坐标轴、长表或导图……" aria-label="向老猴子提问 Excel 制图问题" autocomplete="off">
          <button type="submit" class="monkey-chat-send" ${pendingTables.has(t.id) ? 'disabled' : ''}>${pendingTables.has(t.id) ? '推演中…' : '发问'}</button>
        </form>
        <p class="monkey-chat-foot">${esc(parent.DaoanMonkeyAgent?.getState().gatewayShortLabel || 'DeepSeek 方法答疑')} · 仅授 Excel 操作，不代画图、不替下结论</p>
      </section>
    ` : ''}
    <button type="button" id="excelMonkeyFab" class="excel-monkey-fab ${coachOpen ? 'is-active' : ''}" data-act="excelCoachToggle" aria-expanded="${coachOpen}" aria-label="问老猴子 Excel 制图">
      <span class="monkey-fab-tag" aria-hidden="true">问老猴子 Excel 制图</span>
      <span class="monkey-fab-ring"><img src="../ch1-guanlan/assets/old-monkey-avatar.jpg" alt="老猴子头像"></span>
    </button>`;

    if (coachOpen) {
      const log = dock.querySelector('#monkeyChatLog');
      if (log) log.scrollTop = log.scrollHeight;
    }
  }

  function unmountCoach() {
    document.querySelectorAll('#excelMonkeyDock').forEach(el => el.remove());
    coachOpen = false;
    coachTableId = null;
    coachHost = null;
  }

  function mountCoach(targetTable, hostEl) {
    if (!targetTable || !hostEl) {
      unmountCoach();
      return;
    }
    const tableChanged = coachTableId !== targetTable.id;
    const hostChanged = coachHost !== hostEl;
    if (hostChanged) {
      document.querySelectorAll('#excelMonkeyDock').forEach(el => el.remove());
    }
    if (tableChanged) {
      coachOpen = false;
      coachTableId = targetTable.id;
    }
    coachHost = hostEl;
    renderCoach(targetTable);
  }

  async function askCoach(question) {
    if (!coachTableId || !D()) return;
    const text = String(question || '').trim();
    if (!text) return;
    const t = D().table(coachTableId);
    if (!t || pendingTables.has(t.id)) return;
    const access = parent.DaoanCh5.ai.getState();
    if (!access.unlocked || access.isPending) return;
    const thread = ensureThread(t);
    thread.push({ role: 'user', text });
    pendingTables.add(t.id);
    coachOpen = true;
    renderCoach(t);
    try {
      const { f, first, last, catCols, cAcc, cDea, cInj, cLos, hasSub } = tableSpec(t);
      const result = await parent.DaoanCh5.ai.sendMessage(text, {
        source: '卷五 Excel 教官 · 表' + t.id,
        context: { sceneLabel: 'Excel 选区与制图方法', activeFile: JSON.stringify({
          filename: f.filename, period: f.period, coverage: f.coverage, scope: f.scope,
          totalExcelRow: f.totalExcelRow, detailRows: [first, last], categoryColumns: catCols,
          metricColumns: { accidents: cAcc, deaths: cDea, injuries: cInj, loss: cLos }, hasSubtotals: hasSub,
          units: { accidents: '起', deaths: '人', injuries: '人', loss: '元' },
          table13FullUnlocked: t.id === '13' && unlocked(t)
        }) }
      });
      thread.push({ role: 'monkey', text: result.ok ? result.reply : result.error || '本次请求未完成，请稍后重试。', provider: result.ok ? result.provider : 'offline-fallback' });
    } catch (_) {
      thread.push({ role: 'monkey', text: '本次请求未完成，请稍后重试。', provider: 'offline-fallback' });
    } finally {
      pendingTables.delete(t.id);
      if (thread.length > 24) thread.splice(1, thread.length - 24);
      if (coachTableId === t.id && coachHost?.isConnected) {
        renderCoach(t);
        coachHost.querySelector('#excelCoachInput')?.focus();
      }
    }
  }

  function closeCoach() {
    if (!coachOpen) return false;
    coachOpen = false;
    if (coachTableId && D()) renderCoach(D().table(coachTableId));
    return true;
  }

  function isCoachOpen() {
    return coachOpen && !!(document.querySelector('#excelMonkeyChat') || document.querySelector('#excelMonkeyGatePop'));
  }

  function image(id, small = false) {
    const c = s().charts[id];
    if (!c || !C.chartUsable(s(), id)) return '';
    const imgAttr = c.image
      ? `src="${c.image}"`
      : (c.downloadUrl ? `data-server-src="${esc(c.downloadUrl)}"` : '');
    const canDownload = !!(c.downloadUrl || c.image);
    return `<figure class="excel-figure ${small ? 'small-chart' : ''}">
      <button type="button" data-act="excelLarge" data-id="${id}" aria-label="看大图 原卷${id}">
        <img ${imgAttr} alt="${esc(c.title || '本人Excel绘卷')}">
      </button>
      <figcaption>${c.demo ? '教师样例图' : '我的 Excel 图'} · ${esc(c.title || D().table(id).title)}${canDownload ? ` <button type="button" class="excel-dl-btn mini-btn" data-act="excelDownload" data-id="${id}">↓ 下载原件</button>` : ''}</figcaption>
      ${c.note ? `<small>${esc(c.note)}</small>` : ''}
    </figure>`;
  }

  function table(t, zero = true) {
    const full = fullTable(t);
    const keys = Object.keys(D().metrics);
    const rows = full.rows.filter(r => !zero || [
      ...Object.values(r.values),
      ...Object.values(r.rates || {}),
      ...Object.values(r.delta || {}),
      ...Object.values(r.base || {})
    ].some(v => v !== 0));
    const mist = t.id === '13' && !unlocked(t);

    const line = (r, sum = false) => `<tr class="${sum ? 'sum' : r.subtotal ? 'subtotal' : ''}${t.id === '13' && !mist && r.name.includes('坠车') ? ' key-detail' : ''}">
      <th scope="row">${esc(r.name)}<small>行${r.excelRow}</small></th>
      ${keys.map(k => `<td>${fmt(r.values[k])}</td>${t.id === '13'
        ? `<td>${(r.rates?.[k] ?? D().yoy.find(y => y.metric === k).rate) > 0 ? '+' : ''}${r.rates?.[k] ?? D().yoy.find(y => y.metric === k).rate}%</td><td class="${mist ? 'sealed-cell' : ''}">${mist ? '浓墨封雾' : fmt(r.delta[k])}</td><td class="${mist ? 'sealed-cell' : ''}">${mist ? '待第四步' : fmt(r.base[k])}</td>`
        : `<td>${((r.percentages?.[k] ?? 1) * 100).toFixed(2)}%</td>`}`).join('')}
    </tr>`;

    const total = t.id === '13' && unlocked(t) && window.JW5Full13
      ? {
          name: '合计',
          excelRow: t.totalExcelRow,
          values: Object.fromEntries(keys.map((k, i) => [k, t.total[i]])),
          rates: Object.fromEntries(D().yoy.map(y => [y.metric, y.rate])),
          delta: Object.fromEntries(keys.map((k, i) => [k, full.raw[t.totalExcelRow - 1][t.columns[i] + 1]])),
          base: Object.fromEntries(keys.map((k, i) => [k, t.total[i] - full.raw[t.totalExcelRow - 1][t.columns[i] + 1]]))
        }
      : {
          name: '合计',
          excelRow: t.totalExcelRow,
          values: Object.fromEntries(keys.map((k, i) => [k, t.total[i]]))
        };

    return `${mist ? '<p class="sealed-notice">跨年同期残卷：先验明口径入链，完整明细与原表下载待第四步「残卷拨雾」解锁。</p>' : ''}
      <div class="ledger-controls">
        <label class="zero-filter"><input type="checkbox" data-zero ${zero ? 'checked' : ''}>仅看有数据项</label>
        <span class="ledger-count">${rows.length} / ${full.rows.length} 条${t.id === '13' ? ' · 可横向滑看跨年列' : ''}</span>
      </div>
      <div class="data-table-wrap real-table">
        <table class="${t.id === '13' ? 'is-table13' : ''}">
          <caption>${t.period} · ${esc(t.release)}</caption>
          <thead>
            <tr>
              <th>项目 / 行号</th>
              ${keys.map(k => `<th>${shortHeaders[k] || D().metrics[k].label}</th><th>${t.id === '13' ? '同比%' : '构成比'}</th>${t.id === '13' ? '<th>同比增减</th><th>2024基数</th>' : ''}`).join('')}
            </tr>
          </thead>
          <tbody>${line(total, true)}${rows.map(r => line(r)).join('')}</tbody>
        </table>
      </div>`;
  }

  function actions(t, opts = {}) {
    if (!C.qualified(s(), t.id)) {
      return '<p class="reserved-scroll">盖朱砂印入链后，即可下载原表 <code>.xls</code> 并在本地 Excel 制图上传。</p>';
    }
    if (!unlocked(t)) {
      return `<section class="excel-actions is-table13-sealed ${opts.justStamped ? 'just-unlocked' : ''}">
        <p class="reserved-scroll">跨年残卷已入链，完整明细与 <code>.xls</code> 下载待第四步「残卷拨雾」解锁。</p>
        ${opts.showNext ? `<div class="excel-next-row">${opts.hasNext ? btn('继续下一未验卷 →', 'following', 'primary post-stamp-next') : btn('合卷 · 返回图鉴', 'close', 'primary post-stamp-next')}</div>` : ''}
      </section>`;
    }
    const ch = s().charts[t.id];
    return `<section class="excel-actions ${opts.justStamped ? 'just-unlocked' : ''}">
      <a class="xls-download" href="assets/xls/${encodeURIComponent(t.filename)}" download="${esc(t.filename)}">↓ 下载原表（.xls） · ${esc(t.filename)}</a>
      ${s().submission ? '' : `<div class="excel-drop" data-drop="${t.id}">
        <label>上传我的 Excel 图<input type="file" data-excel="${t.id}" accept="image/png,image/jpeg,image/webp"></label>
        <small>PNG / JPG / WebP · 拖放或点击选择</small>
        <label>图题<input data-image-title="${t.id}" maxlength="100" value="${esc(ch?.title || '')}" placeholder="表${t.id} ${esc(t.title)}"></label>
        <label>备注<input data-image-note="${t.id}" maxlength="240" value="${esc(ch?.note || '')}" placeholder="指标、单位或观察要点（选填）"></label>
        <p class="upload-status" role="status"></p>
      </div>`}
      ${image(t.id)}
      ${ch && !s().submission ? btn('删除此图', 'excelDelete', 'excel-del-btn', `data-id="${t.id}"`) : ''}
      ${opts.showNext && !s().submission ? `<div class="excel-next-row">${opts.hasNext ? btn('继续下一未验卷 →', 'following', 'primary post-stamp-next') : btn('合卷 · 返回图鉴', 'close', 'primary post-stamp-next')}</div>` : ''}
    </section>`;
  }

  async function ingest(file, id) {
    if (s().submission || !C.qualified(s(), id) || !unlocked(D().table(id))) return;
    const status = document.querySelector('.upload-status');
    try {
      if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
        throw Error('请选择 PNG、JPG 或 WebP 图片。');
      }
      if (file.size > 25 * 1024 * 1024) {
        throw Error('图片超过25MB，请先在本地缩小后重试。');
      }
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();

      let quality = 0.82;
      let result;
      do {
        result = canvas.toDataURL('image/webp', quality);
        quality -= 0.12;
      } while (result.length > 100000 && quality > 0.2);

      while (result.length > 100000 && canvas.width > 300) {
        const tmp = document.createElement('canvas');
        tmp.width = Math.round(canvas.width * 0.75);
        tmp.height = Math.round(canvas.height * 0.75);
        tmp.getContext('2d').drawImage(canvas, 0, 0, tmp.width, tmp.height);
        canvas.width = tmp.width;
        canvas.height = tmp.height;
        canvas.getContext('2d').drawImage(tmp, 0, 0);
        result = canvas.toDataURL('image/webp', 0.65);
      }

      let serverMeta = null;
      if (isStudentBackend()) {
        if (status) status.textContent = '正在上传 Excel 图证至服务端……';
        serverMeta = await parent.DaoanApi.uploadFile(file, 5, 'chart_' + id);
      }

      const old = s().charts[id];
      s().charts[id] = {
        kind: 'excel',
        image: result,
        serverId: serverMeta?.id || old?.serverId || '',
        downloadUrl: serverMeta?.downloadUrl || old?.downloadUrl || '',
        sha256: serverMeta?.sha256 || old?.sha256 || '',
        size: serverMeta?.size || file.size,
        title: (document.querySelector('#chartDialog[open] [data-image-title="' + id + '"]') || document.querySelector('[data-image-title="' + id + '"]'))?.value || old?.title || D().table(id).title,
        note: (document.querySelector('#chartDialog[open] [data-image-note="' + id + '"]') || document.querySelector('[data-image-note="' + id + '"]'))?.value || old?.note || '',
        source: id,
        filename: serverMeta?.name || file.name,
        at: Date.now()
      };
      if (!save()) {
        if (old) s().charts[id] = old;
        else delete s().charts[id];
        return;
      }
      if (status) status.textContent = serverMeta ? '已上传至云端并关联原卷。' : '';
      if (document.querySelector('#chartDialog')?.open) openTable(id, null);
      else onChartChanged?.(id);
    } catch (e) {
      if (status) status.textContent = e.message;
    }
  }

  document.addEventListener('change', e => {
    if (e.target.dataset.excel) ingest(e.target.files[0], e.target.dataset.excel);
    if (e.target.hasAttribute('data-zero')) {
      s().showZero = !e.target.checked;
      setTimeout(() => {
        const scroll = document.querySelector('.data-scroll');
        if (scroll && document.querySelector('#chartDialog').open) {
          openTable(scroll.dataset.id, null);
        } else {
          const details = e.target.closest('details');
          if (details) {
            details.innerHTML = '<summary>完整明细与 Excel 制图</summary>' + table(D().table('13'), !s().showZero) + actions(D().table('13'));
          }
        }
      }, 0);
    }
  });

  document.addEventListener('input', e => {
    const id = e.target.dataset.imageTitle || e.target.dataset.imageNote;
    if (id && s().charts[id] && !s().submission) {
      s().charts[id][e.target.dataset.imageTitle ? 'title' : 'note'] = e.target.value;
      save();
    }
  });

  document.addEventListener('dragover', e => {
    const z = e.target.closest('[data-drop]');
    if (z) {
      e.preventDefault();
      z.classList.add('drag-over');
    }
  });

  document.addEventListener('dragleave', e => {
    const z = e.target.closest('[data-drop]');
    if (z) z.classList.remove('drag-over');
  });

  document.addEventListener('drop', e => {
    const z = e.target.closest('[data-drop]');
    if (z) {
      e.preventDefault();
      z.classList.remove('drag-over');
      ingest(e.dataTransfer.files[0], z.dataset.drop);
    }
  });

  document.addEventListener('submit', e => {
    const form = e.target.closest('[data-coach-form]');
    if (!form) return;
    e.preventDefault();
    const input = form.querySelector('#excelCoachInput');
    if (!input) return;
    const val = input.value;
    input.value = '';
    askCoach(val);
  });

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (b?.dataset.act === 'excelCoachToggle') {
      if (!coachTableId || !D()) return;
      coachOpen = !coachOpen;
      renderCoach(D().table(coachTableId));
      if (coachOpen) coachHost?.querySelector('#excelCoachInput')?.focus();
      return;
    }
    if (b?.dataset.act === 'excelCoachClose') {
      closeCoach();
      return;
    }
    if (b?.dataset.act === 'excelGateRetest') {
      coachOpen = false;
      const curTable = coachTableId;
      onOpenGateRetest?.(curTable);
      return;
    }
    if (b?.dataset.act === 'excelCoachQuick') {
      askCoach(b.dataset.q);
      return;
    }
    if (b?.dataset.act === 'excelDelete' && !s().submission) {
      delete s().charts[b.dataset.id];
      save();
      if (document.querySelector('#chartDialog')?.open) openTable(b.dataset.id, null);
      else onChartChanged?.(b.dataset.id);
    }
    if (b?.dataset.act === 'excelDownload') {
      const c = s().charts[b.dataset.id];
      if (!c) return;
      const dlName = c.filename || ((c.title || ('表' + b.dataset.id + '-Excel图')) + '.png');
      const saveBlob = blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = dlName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 15000);
      };
      const notifyDownloadError = err => {
        const msg = err?.message ? `下载原件失败：${err.message}` : '下载原件失败，请检查网络或重新登录后重试。';
        if (typeof parent?.toast === 'function') {
          parent.toast('下载失败', msg);
        }
        const notice = document.querySelector('#notice');
        if (notice) {
          notice.textContent = msg;
          notice.classList.add('visible');
          setTimeout(() => notice.classList.remove('visible'), 4200);
        }
      };
      if (c.downloadUrl && parent.DaoanApi) {
        parent.DaoanApi.fetchBlob(c.downloadUrl, 'student').then(saveBlob).catch(notifyDownloadError);
      } else if (c.image && c.image.startsWith('data:')) {
        fetch(c.image).then(r => r.blob()).then(saveBlob).catch(notifyDownloadError);
      } else {
        notifyDownloadError(new Error('未找到可下载的图片原件。'));
      }
      return;
    }
    if (b?.dataset.act === 'excelLarge') {
      const c = s().charts[b.dataset.id];
      if (!c) return;
      const dialog = document.querySelector('#excelLightbox') || document.body.appendChild(Object.assign(document.createElement('dialog'), { id: 'excelLightbox' }));
      const imgAttr = c.image ? `src="${c.image}"` : (c.downloadUrl ? `data-server-src="${esc(c.downloadUrl)}"` : '');
      const dlBtn = (c.downloadUrl || c.image) ? `<button type="button" class="excel-dl-btn" data-act="excelDownload" data-id="${esc(b.dataset.id)}">↓ 下载原件</button>` : '';
      dialog.innerHTML = `<div class="excel-lightbox-actions"><button type="button" data-close-image>合卷 · 返回</button>${dlBtn}</div><img ${imgAttr} alt="${esc(c.title)}"><p>${esc(c.title)}</p>`;
      dialog.showModal();
      hydrateImages();
    }
    if (e.target.closest('[data-close-image]')) {
      document.querySelector('#excelLightbox')?.close();
    }
  });

  return { image, table, actions, mountCoach, unmountCoach, closeCoach, isCoachOpen, quickPrompts, replyFor, hydrateImages };
};
