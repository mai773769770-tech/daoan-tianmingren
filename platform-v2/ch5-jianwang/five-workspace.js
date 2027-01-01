/* V13 minimalist airy split detective workspace (permanent left clue chest + illuminated desk + direct drag-wiring) and shared step 3/4 bronze abacus. */
window.JW5Workspace = ({ state, data, C, esc, btn, field, header, chartSVG, save, render, toast, openTable }) => {
  let chosen = null, compare = null, gesture = null, suppress = 0, focusMetric = null, zIndex = 5;
  let wireMode = false, mobileChestOpen = false;
  const s = () => state();
  const D = () => data();
  const board = () => C.caseBoard(s());
  const valid = k => C.eligible(s(), k);
  const currentLinks = () => s().links.filter(l => (l.clue || 'collision') === s().clue);
  const tools = () => {
    s().counting ??= { text: '', result: '', history: [], mode: 'float', x: null, y: null };
    return s().counting;
  };
  let calcOpen = false;
  const nodeName = k => `${k.startsWith('chart:') ? '我的Excel图' : '原卷'} ${C.source(k)} · ${D().table(C.source(k)).title}`;
  const linesFor = id => s().links.filter(l => (l.clue || 'collision') === id);
  const sound = type => parent.DaoanSFX?.[type]?.();

  const filters = [
    { id: '全部', label: '全部' },
    { id: '本人Excel图', label: '我的图' },
    { id: '时序分布', label: '时序' },
    { id: '道路设施', label: '道路' },
    { id: '形态原因', label: '形态' },
    { id: '人车伤亡', label: '人车' }
  ];

  function highlightNums(text) {
    return esc(text).replace(/\d+(?:\/\d+)?(?:\.\d+)?(?:起|死|人|%|元)?/g, m => `<mark class="gold-num">${m}</mark>`);
  }

  function status(id) {
    const b = s().caseBoards?.[id], ls = linesFor(id);
    return ls.some(l => !C.linkValid(s(), l)) || b?.cards.some(c => !valid(c.key))
      ? '待复核'
      : ls.some(l => C.linkValid(s(), l)) ? '已成链' : '未探';
  }

  function normalize() {
    const b = board();
    if (b.coordinateVersion !== 1) {
      b.cards.forEach((c, i) => {
        c.x = (i % 2) * 0.72 + 0.04;
        c.y = Math.floor(i / 2) * 0.68 + 0.06;
      });
      b.coordinateVersion = 1;
    }
    return b;
  }

  const number = (v, label = '') => `${esc(v)}${btn('↗', 'wcNumber', 'number-ref', `data-value="${esc(v)}" aria-label="带入${esc(label || v)}到算盘"`)}`;

  function numbers(k, full = false) {
    const t = D().table(C.source(k));
    const metrics = D().clues.find(c => c.id === s().clue).metrics;
    return `<p class="evidence-meta">${t.year} · ${t.coverage} · ${t.scope}<br>${esc(t.population)}</p>
      ${t.rows.filter(r => Object.values(r.values).some(v => v !== 0))
        .sort((a, b) => b.values.accidents - a.values.accidents)
        .slice(0, full ? 8 : 2)
        .map(r => `<p class="raw-values"><span>${r.name}</span>${metrics.map(m => `<span>${D().metrics[m].label} ${number(r.values[m])}${D().metrics[m].unit}</span>`).join('')}</p>`)
        .join('')}
      <small>合计 ${metrics.map(m => t.total[Object.keys(D().metrics).indexOf(m)] + D().metrics[m].unit).join(' / ')}</small>`;
  }

  function handleTag(k, isOk) {
    const isChart = k.startsWith('chart:');
    const id = C.source(k);
    return `<i class="drag-grip" aria-hidden="true">⋮⋮</i>${isChart ? '★ 绘卷 ' + id : '原卷 ' + id}${isOk ? '' : ' · 待复核'}`;
  }

  function card(c) {
    const isOk = valid(c.key);
    const isChart = c.key.startsWith('chart:');
    const label = nodeName(c.key);
    return `<article class="canvas-card ${isOk ? '' : 'isolated-card'} ${chosen === c.key ? 'chosen' : ''} ${wireMode && isOk ? 'is-wire-mode' : ''}" data-card="${c.key}" style="--cx:${c.x};--cy:${c.y}" tabindex="0" aria-label="${label}，方向键移动，回车选中牵线">
      ${isOk && !s().submission ? `
        <button type="button" class="wire-pin pin-left" data-anchor="${c.key}" data-pin="left" data-key="${c.key}" aria-label="从${label}左侧拖出红线" title="按住拖线"></button>
        <button type="button" class="wire-pin pin-right" data-anchor="${c.key}" data-pin="right" data-key="${c.key}" aria-label="从${label}右侧拖出红线" title="按住拖线"></button>
        <button type="button" class="wire-pin pin-bottom" data-anchor="${c.key}" data-pin="bottom" data-key="${c.key}" aria-label="从${label}底部拖出红线" title="按住拖线"></button>
      ` : ''}
      <span class="wire-drop-badge" aria-hidden="true">松手吸附成线</span>
      <header class="card-handle" title="按住移位">
        <span class="handle-left">${handleTag(c.key, isOk)}</span>
        ${btn('×', 'wcWithdraw', 'withdraw', `data-key="${c.key}" aria-label="撤回${label}"`)}
      </header>
      <button type="button" class="card-select" data-act="wcSelect" data-key="${c.key}" aria-label="选中${label}牵线">
        <h3>${D().table(C.source(c.key)).title}</h3>
      </button>
      <div class="card-data">${isChart && isOk ? chartSVG(C.source(c.key), true) : numbers(c.key)}</div>
      <footer>
        ${btn('查原卷', 'review', 'card-open-btn', `data-id="${C.source(c.key)}"`)}
        ${isOk ? '' : '<span class="card-locked-tip">需复核</span>'}
      </footer>
    </article>`;
  }

  function view() {
    const b = normalize();
    const clue = D().clues.find(c => c.id === s().clue);
    const excelKeys = Object.keys(s().charts).filter(id => C.chartUsable(s(), id)).map(id => 'chart:' + id);
    const tableKeys = D().tables.map(t => t.id);
    const allKeys = [...excelKeys, ...tableKeys];
    const activeFilter = s().chestFilter || '全部';
    const keys = allKeys.filter(k =>
      activeFilter === '全部'
      || (activeFilter === '本人Excel图' && k.startsWith('chart:'))
      || D().table(C.source(k)).category === activeFilter
    );
    const onBoard = new Set(b.cards.map(c => c.key));

    return `<div class="stage-shell step3-shell">
      <nav class="case-tabs" aria-label="四案自由案板">
        ${D().clues.map(c => {
          const st = status(c.id);
          return btn(`<span class="case-tab-title">${c.title}</span>${st !== '未探' ? `<small class="case-tab-status ${st === '已成链' ? 'is-linked' : 'is-warn'}">${st}</small>` : ''}`, 'clue', c.id === s().clue ? 'active' : '', `data-clue="${c.id}"`);
        }).join('')}
      </nav>
      <article class="case-guide">
        <p class="case-facts">${highlightNums(clue.facts)}</p>
        ${btn('查原卷', 'review', 'case-source-btn', `data-id="${clue.source}"`)}
      </article>
      <div class="desk-split ${mobileChestOpen ? 'mobile-chest-open' : ''}">
        <aside class="clue-sidebar" aria-label="线索匣">
          <div class="sidebar-top">
            <div class="sidebar-title-row">
              <h3>线索匣</h3>
              <span class="sidebar-count">${allKeys.length}</span>
              ${btn(mobileChestOpen ? '收起 ▴' : '选材 ▾', 'wcToggleMobileChest', 'mobile-chest-toggle', `aria-expanded="${mobileChestOpen}"`)}
            </div>
            <nav class="chest-filters" aria-label="线索匣筛选">
              ${filters.map(f => btn(f.label, 'wcFilter', activeFilter === f.id ? 'active' : '', 'data-filter="' + f.id + '"')).join('')}
            </nav>
          </div>
          <div class="clue-list">
            ${keys.length ? keys.map(k => {
              const isExcel = k.startsWith('chart:');
              const isOk = valid(k);
              const isOn = onBoard.has(k);
              const ch = isExcel ? s().charts[C.source(k)] : null;
              if (isExcel) {
                return `<button type="button" class="chest-card excel-chest ${isOk ? '' : 'locked'} ${isOn ? 'on-board' : ''}" data-chest="${k}" data-act="wcAdd" data-key="${k}">
                  ${ch?.image ? `<div class="chest-thumb"><img src="${ch.image}" alt="Excel图缩略图"></div>` : ''}
                  <div class="chest-row">
                    <span class="chest-excel-dot">★</span>
                    <strong class="chest-title">${esc(ch?.title || D().table(C.source(k)).title)}</strong>
                    <span class="chest-plus" aria-hidden="true">${isOn ? '✓' : '＋'}</span>
                  </div>
                </button>`;
              }
              return `<button type="button" class="chest-card chest-item ${isOk ? '' : 'locked'} ${isOn ? 'on-board' : ''}" data-chest="${k}" data-act="wcAdd" data-key="${k}">
                <span class="chest-num">${C.source(k)}</span>
                <strong class="chest-title">${esc(D().table(C.source(k)).title)}</strong>
                <span class="chest-plus" aria-hidden="true">${isOk ? (isOn ? '✓' : '＋') : '·'}</span>
              </button>`;
            }).join('') : '<p class="chest-empty">暂无匹配线索</p>'}
          </div>
        </aside>
        <section class="canvas-pane" aria-label="右侧自由案板区">
          <div class="board-toolbar">
            ${btn(wireMode ? '✓ 直接拖线' : '直接拖线', 'wcWireMode', wireMode ? 'active wire-mode-btn' : 'wire-mode-btn', 'title="开启后按卡面任意处直接拉线"')}
            ${btn('整理', 'wcArrange')}
            ${btn('撤销', 'wcUndo')}
            ${chosen ? btn('取消选取', 'wcCancel', 'cancel-pick-btn') : ''}
            <span id="lineStatus" role="status">${chosen ? '点另一张卡即成线' : ''}</span>
          </div>
          <div id="board" class="free-canvas ${wireMode ? 'mode-wire' : ''}" aria-label="本案自由画布">
            <svg class="canvas-wires" aria-hidden="true"></svg>
            <div class="wire-seals"></div>
            ${b.cards.map(card).join('')}
            ${b.cards.length ? '' : '<p class="canvas-empty">从左侧点选或拖入证据，拖边缘铜钉成线</p>'}
          </div>
        </section>
      </div>
      ${b.cards.some(c => !valid(c.key)) ? '<p class="isolation-note" role="status">灰态材料与连线已隔离，复核入链后恢复。</p>' : ''}
      <section class="cross-compare" ${compare ? '' : 'hidden'}></section>
      <section class="board-writing" aria-label="本案独立推论区">
        <div class="writing-paper">
          <strong class="writing-paper-label">独立推论</strong>
          <label class="writing writing-inline">
            <span class="sr-only">本案独立推论</span>
            <textarea data-field="caseReasoning" aria-label="本案独立推论" maxlength="4000" placeholder="写下你的推论、口径核查与尚需查证的证据……">${esc(b.reasoning)}</textarea>
          </label>
        </div>
        <div class="case-next">
          ${btn('留存并下一案', 'wcNext', 'primary')}
          ${btn('前往残卷拨雾 →', 'wcMist', 'mist-go-btn')}
        </div>
      </section>
    </div>`;
  }

  function syncReason() {
    s().reasoning = D().clues.map(c => {
      const r = s().caseBoards?.[c.id]?.reasoning;
      return r ? `${c.title}：${r}` : '';
    }).filter(Boolean).join('\n\n');
  }

  function add(k, p) {
    if (!valid(k)) { openTable(C.source(k), true); return; }
    const b = normalize();
    if (b.cards.some(c => c.key === k)) { toast('这份材料已在画布上。'); return; }
    let x = p?.x, y = p?.y;
    if (x == null || y == null) {
      const slots = [[0.05, 0.16], [0.95, 0.16], [0.5, 0.16], [0.05, 0.88], [0.95, 0.88], [0.5, 0.88]];
      const open = slots.find(([sx, sy]) => !b.cards.some(c => Math.abs(c.x - sx) < 0.32 && Math.abs(c.y - sy) < 0.42));
      [x, y] = open || [((b.cards.length * 0.23) % 0.86) + 0.04, ((b.cards.length * 0.29) % 0.78) + 0.08];
    }
    b.cards.push({ key: k, x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) });
    mobileChestOpen = false;
    save();
    render();
  }

  function remove(k) {
    const b = board();
    b.cards = b.cards.filter(c => c.key !== k);
    s().links = s().links.filter(l => l.clue !== s().clue || (l.a !== k && l.b !== k));
    chosen = null;
    compare = null;
    save();
    render();
  }

  function connect(a, b) {
    if (a === b) { chosen = null; render(); return; }
    if (C.canvasConnect(s(), a, b)) {
      chosen = null;
      compare = null;
      sound('playSeal');
      save();
      render();
    } else {
      chosen = null;
      toast('牵线需两份不同来源的入链材料。');
      render();
    }
  }

  function layout() {
    const el = document.querySelector('#board');
    if (!el) return;
    el.querySelectorAll('[data-card]').forEach(n => {
      const c = board().cards.find(c => c.key === n.dataset.card);
      if (!c) return;
      const maxX = Math.max(0, el.clientWidth - n.offsetWidth);
      const maxY = Math.max(0, el.clientHeight - n.offsetHeight);
      n.style.left = maxX * c.x + 'px';
      n.style.top = maxY * c.y + 'px';
    });
    wires();
    showCompare();
  }

  function bezierPath(ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const bend = Math.min(120, Math.max(42, Math.hypot(dx, dy) * 0.34));
    let c1x, c1y, c2x, c2y;
    if (Math.abs(dx) >= Math.abs(dy) * 0.65) {
      const dir = dx >= 0 ? 1 : -1;
      c1x = ax + dir * bend;
      c1y = ay;
      c2x = bx - dir * bend;
      c2y = by;
    } else {
      const dir = dy >= 0 ? 1 : -1;
      c1x = ax;
      c1y = ay + dir * bend;
      c2x = bx;
      c2y = by - dir * bend;
    }
    const mx = 0.125 * ax + 0.375 * c1x + 0.375 * c2x + 0.125 * bx;
    const my = 0.125 * ay + 0.375 * c1y + 0.375 * c2y + 0.125 * by;
    return { d: `M${ax.toFixed(1)} ${ay.toFixed(1)} C${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${bx.toFixed(1)} ${by.toFixed(1)}`, mx, my };
  }

  function wires() {
    const el = document.querySelector('#board');
    if (!el) return;
    const r = el.getBoundingClientRect();
    const svg = el.querySelector('svg.canvas-wires');
    const seals = el.querySelector('.wire-seals');
    svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
    let paths = '', nodes = '';
    const boxOf = k => {
      const n = el.querySelector(`[data-card="${k}"]`);
      if (!n) return null;
      const b = n.getBoundingClientRect();
      return {
        left: b.left - r.left,
        right: b.right - r.left,
        top: b.top - r.top,
        bottom: b.bottom - r.top,
        cx: b.left + b.width / 2 - r.left,
        cy: b.top + b.height / 2 - r.top
      };
    };
    const anchorPair = (ba, bb) => {
      const dx = bb.cx - ba.cx, dy = bb.cy - ba.cy;
      if (Math.abs(dx) >= Math.abs(dy) * 0.7) {
        return dx >= 0
          ? [{ x: ba.right, y: ba.cy }, { x: bb.left, y: bb.cy }]
          : [{ x: ba.left, y: ba.cy }, { x: bb.right, y: bb.cy }];
      }
      return dy >= 0
        ? [{ x: ba.cx, y: ba.bottom }, { x: bb.cx, y: bb.top }]
        : [{ x: ba.cx, y: ba.top }, { x: bb.cx, y: bb.bottom }];
    };

    currentLinks().forEach(l => {
      const ba = boxOf(l.a), bb = boxOf(l.b);
      if (!ba || !bb) return;
      const [pa, pb] = anchorPair(ba, bb);
      const invalid = !C.linkValid(s(), l);
      const { d, mx, my } = bezierPath(pa.x, pa.y, pb.x, pb.y);
      paths += `<path class="wire-glow ${invalid ? 'isolated-wire' : ''}" d="${d}"/>`
        + `<path class="${invalid ? 'isolated-wire' : 'wire-main'}" d="${d}"/>`
        + `<path class="wire-hit" data-act="wcRemoveLine" data-key="${esc(l.key)}" d="${d}"/>`;
      nodes += btn(invalid ? '待复核' : '对勘印', 'wcCompare', 'comparison-seal ' + (invalid ? 'muted' : ''), `data-key="${esc(l.key)}" style="left:${mx}px;top:${my}px" aria-label="对勘${nodeName(l.a)}与${nodeName(l.b)}"`);
    });

    if (gesture?.type === 'line' && gesture.moved) {
      const ba = boxOf(gesture.key);
      if (ba) {
        let sx = gesture.originX - r.left, sy = gesture.originY - r.top;
        if (gesture.pin === 'left') { sx = ba.left; sy = ba.cy; }
        else if (gesture.pin === 'right') { sx = ba.right; sy = ba.cy; }
        else if (gesture.pin === 'bottom') { sx = ba.cx; sy = ba.bottom; }
        let tx = gesture.toX - r.left, ty = gesture.toY - r.top;
        if (gesture.hoverKey) {
          const bt = boxOf(gesture.hoverKey);
          if (bt) { tx = bt.cx; ty = bt.cy; }
        }
        const { d } = bezierPath(sx, sy, tx, ty);
        paths += `<path class="live-wire-glow" d="${d}"/>`
          + `<path class="live-wire" d="${d}"/>`
          + `<circle class="live-tip" cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="5"/>`;
      }
    }
    svg.innerHTML = paths;
    seals.innerHTML = nodes;
  }

  function showCompare() {
    const box = document.querySelector('.cross-compare');
    const l = currentLinks().find(l => l.key === compare);
    if (!box) return;
    if (!l) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = `<header><strong>对勘印 · 原数并置</strong>${btn('拆线', 'wcRemoveLine', '', `data-key="${esc(l.key)}"`)}${btn('收起', 'wcCloseCompare')}</header>
      ${C.linkValid(s(), l) ? '' : '<p class="isolation-note">材料待复核，本线已隔离。</p>'}
      <div class="compare-columns">${[l.a, l.b].map(k => `<article><h3>${nodeName(k)}</h3>${k.startsWith('chart:') ? chartSVG(C.source(k)) : numbers(k, true)}${btn('查原卷', 'review', '', `data-id="${C.source(k)}"`)}</article>`).join('')}</div>`;
  }

  function calculator() {
    const c = tools(), mobile = innerWidth < 700, drawer = mobile || c.mode === 'drawer';
    return `<button type="button" class="counting-trigger" data-act="wcToggleCalc" aria-expanded="${calcOpen}" aria-controls="countingPanel"><img src="assets/v11-abacus.svg" alt="" aria-hidden="true">勘数算盘</button>
      ${calcOpen ? `<aside id="countingPanel" class="counting-panel ${drawer ? 'drawer' : 'floating'}" aria-label="勘数算盘">
        <header class="counting-handle">
          <img src="assets/v11-abacus.svg" alt="" aria-hidden="true">
          <strong>勘数算盘</strong>
          ${btn(drawer ? '悬浮' : '贴靠', 'wcCalcMode', '', `aria-label="${drawer ? '切回悬浮算盘' : '切换右侧抽屉'}"`)}
          ${btn('×', 'wcCloseCalc', '', 'aria-label="收起勘数算盘"')}
        </header>
        <label>列式计算<input id="calculatorInput" aria-label="计算器算式" inputmode="decimal" maxlength="100" value="${esc(c.text)}" placeholder="输入算式"></label>
        <div class="calc-keys">${['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '－', '0', '.', '(', ')', '＋', '⌫', '清空', '＝'].map(k => btn(k, 'wcCalcKey', '', `data-value="${k}"`)).join('')}</div>
        <output id="calculatorResult" aria-live="polite">${esc(c.result)}</output>
        ${s().step === 4 ? btn('填入当前选中格', 'wcFill', 'calc-fill') : ''}
        <details class="calculation-history" ${c.history.length ? 'open' : ''}>
          <summary>历史（${c.history.length}）</summary>
          ${c.history.slice().reverse().map(h => `<p>${esc(h.text)} ＝ ${esc(h.result)}</p>`).join('')}
        </details>
      </aside>` : ''}`;
  }

  function placeCalc() {
    const c = tools(), p = document.querySelector('#countingPanel');
    document.body.classList.toggle('counting-drawer', !!p && p.classList.contains('drawer') && innerWidth >= 700);
    if (p?.classList.contains('floating')) {
      p.style.left = Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, c.x ?? innerWidth - p.offsetWidth - 20)) + 'px';
      p.style.top = Math.max(48, Math.min(innerHeight - p.offsetHeight - 8, c.y ?? 54)) + 'px';
    }
  }

  function refreshCalc() {
    document.querySelector('#countingTools')?.remove();
    document.querySelector('#countingSlot')?.replaceChildren();
    if ([3, 4].includes(s().step) && !s().submission) {
      const root = document.createElement('div');
      root.id = 'countingTools';
      root.innerHTML = calculator();
      document.body.append(root);
      const trigger = root.querySelector('.counting-trigger');
      if (trigger) document.querySelector('#countingSlot')?.append(trigger);
    }
    placeCalc();
    layout();
  }

  function calculate() {
    const c = tools();
    try {
      const x = c.text.replaceAll('×', '*').replaceAll('÷', '/').replaceAll('－', '-').replaceAll('＋', '+');
      if (x.length > 100 || !/^[\d.\s()+*/-]+$/.test(x)) throw Error();
      const v = Function('"use strict";return (' + x + ')')();
      if (!Number.isFinite(v)) throw Error();
      c.result = String(Number(v.toFixed(8)));
      c.history.push({ text: c.text, result: c.result });
      c.history = c.history.slice(-20);
    } catch {
      c.result = '算式有误，请检查。';
    }
    save();
    refreshCalc();
  }

  function nextCase(toMist = false) {
    if (s().submission) {
      if (toMist || D().clues.at(-1).id === s().clue) s().step = 4;
      else s().clue = D().clues[D().clues.findIndex(c => c.id === s().clue) + 1].id;
      chosen = null;
      compare = null;
      render();
      document.querySelector('main')?.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return;
    }
    const b = board();
    syncReason();
    save();
    if (toMist ? !C.canAdvance(s(), 3) : (!currentLinks().some(l => C.linkValid(s(), l)) || !b.reasoning.trim())) {
      toast('请先在画布连线，并在下方写下你的独立推论。');
      return;
    }
    if (toMist || D().clues.at(-1).id === s().clue) s().step = 4;
    else s().clue = D().clues[D().clues.findIndex(c => c.id === s().clue) + 1].id;
    chosen = null;
    compare = null;
    save();
    render();
    document.querySelector('main')?.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  function choose(k) {
    const el = document.querySelector('[data-card="' + k + '"]');
    if (el) el.style.zIndex = ++zIndex;
    if (!valid(k)) return openTable(C.source(k), true);
    if (chosen) connect(chosen, k);
    else {
      chosen = k;
      render();
    }
  }

  function clearWireVisuals() {
    document.querySelector('#board')?.classList.remove('is-wiring', 'drop-ready');
    document.querySelectorAll('.wire-target-hover').forEach(n => n.classList.remove('wire-target-hover'));
    document.querySelector('#dragGhost')?.remove();
  }

  function findDropTarget(x, y, fromKey) {
    let found = null;
    document.querySelectorAll('#board [data-card]').forEach(n => {
      const k = n.dataset.card;
      const b = n.getBoundingClientRect();
      const inside = x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
      const canConnect = inside && k !== fromKey && valid(k) && C.source(k) !== C.source(fromKey);
      n.classList.toggle('wire-target-hover', canConnect);
      if (canConnect) found = k;
    });
    return found;
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) {
      const n = e.target.closest('[data-card]');
      if (n && Date.now() >= suppress && !e.target.closest('.card-handle')) choose(n.dataset.card);
      return;
    }
    if (!b.dataset.act.startsWith('wc')) {
      if (b.dataset.act === 'verify') focusMetric = null;
      return;
    }
    if (Date.now() < suppress && e.detail !== 0) return;
    e.preventDefault();
    const a = b.dataset.act, k = b.dataset.key, c = tools();

    if (a === 'wcToggleMobileChest') { mobileChestOpen = !mobileChestOpen; render(); return; }
    if (a === 'wcWireMode') { wireMode = !wireMode; render(); return; }
    if (a === 'wcFilter') { s().chestFilter = b.dataset.filter; save(); render(); }
    if (a === 'wcAdd') add(k);
    if (a === 'wcWithdraw') remove(k);
    if (a === 'wcSelect') choose(k);
    if (a === 'wcArrange') {
      const cards = normalize().cards;
      const cols = innerWidth < 700 || cards.length <= 2 ? 2 : 3;
      cards.forEach((v, i) => {
        v.x = cols === 2 ? (i % 2 === 0 ? 0.05 : 0.95) : ((i % cols) / Math.max(1, cols - 1) * 0.9 + 0.05);
        v.y = cards.length <= 2 ? 0.16 : ((Math.floor(i / cols) % 2) * 0.74 + 0.06);
      });
      save();
      render();
    }
    if (a === 'wcCancel') { chosen = null; render(); }
    if (a === 'wcUndo') {
      const l = currentLinks().at(-1);
      if (l) s().links = s().links.filter(x => x !== l);
      compare = null;
      save();
      render();
    }
    if (a === 'wcRemoveLine') {
      s().links = s().links.filter(l => l.key !== k);
      compare = null;
      save();
      render();
    }
    if (a === 'wcCompare') {
      compare = k;
      showCompare();
      document.querySelector('.cross-compare')?.scrollIntoView({ block: 'nearest' });
    }
    if (a === 'wcCloseCompare') { compare = null; showCompare(); }
    if (a === 'wcNext') nextCase();
    if (a === 'wcMist') nextCase(true);
    if (a === 'wcToggleCalc') { calcOpen = !calcOpen; refreshCalc(); }
    if (a === 'wcCloseCalc') { calcOpen = false; refreshCalc(); }
    if (a === 'wcCalcMode') { c.mode = c.mode === 'drawer' ? 'float' : 'drawer'; save(); refreshCalc(); }
    if (a === 'wcNumber') { c.text = (c.text + String(b.dataset.value)).slice(0, 100); calcOpen = true; save(); refreshCalc(); }
    if (a === 'wcCalcKey') {
      const v = b.dataset.value;
      if (v === '＝') return calculate();
      if (v === '清空') { c.text = ''; c.result = ''; }
      else if (v === '⌫') c.text = c.text.slice(0, -1);
      else c.text = (c.text + v).slice(0, 100);
      save();
      refreshCalc();
    }
    if (a === 'wcFill') {
      if (!c.result || !Number.isFinite(Number(c.result))) return toast('先算出一个有限数值。');
      const nodes = [...document.querySelectorAll('[data-yoy]:not(:disabled)')];
      const input = nodes.find(n => n.dataset.yoy === focusMetric) || nodes.find(n => !s().yoy[n.dataset.yoy]?.ok);
      if (!input) return toast('四项均有记录，请选中需复核的格。');
      input.value = c.result;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus();
      input.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (innerWidth < 700) { calcOpen = false; refreshCalc(); }
      toast('已填入，请验算。');
    }
  });

  document.addEventListener('input', e => {
    if (s().submission) return;
    if (e.target.dataset.field === 'caseReasoning') { board().reasoning = e.target.value; syncReason(); save(); }
    if (e.target.id === 'calculatorInput') { tools().text = e.target.value; save(); }
  });
  document.addEventListener('focusin', e => { if (e.target.dataset.yoy) focusMetric = e.target.dataset.yoy; });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && calcOpen) { e.preventDefault(); calcOpen = false; refreshCalc(); return; }
    if (e.target.id === 'calculatorInput' && e.key === 'Enter') { e.preventDefault(); calculate(); return; }
    const n = e.target.closest('[data-card]');
    if (!n || e.target !== n) return;
    const c = board().cards.find(c => c.key === n.dataset.card);
    if (!c) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(c.key); }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      c.x = Math.max(0, Math.min(1, c.x + ({ ArrowLeft: -0.03, ArrowRight: 0.03 }[e.key] || 0)));
      c.y = Math.max(0, Math.min(1, c.y + ({ ArrowUp: -0.05, ArrowDown: 0.05 }[e.key] || 0)));
      save();
      layout();
    }
  });

  document.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const anchor = e.target.closest('[data-anchor]');
    const chest = e.target.closest('[data-chest]');
    const cardEl = e.target.closest('[data-card]');
    const cardHandle = e.target.closest('.card-handle');
    const calcHandle = e.target.closest('.counting-handle');
    const key = anchor?.dataset.anchor || chest?.dataset.chest || cardEl?.dataset.card;
    if (cardEl) cardEl.style.zIndex = ++zIndex;

    if (calcHandle && !e.target.closest('button') && document.querySelector('#countingPanel')?.classList.contains('floating')) {
      const r = document.querySelector('#countingPanel').getBoundingClientRect();
      gesture = { type: 'calculator', x: e.clientX, y: e.clientY, left: r.left, top: r.top };
    } else if (anchor && valid(key) && !s().submission) {
      const ar = anchor.getBoundingClientRect();
      gesture = { type: 'line', key, pin: anchor.dataset.pin || 'center', originX: ar.left + ar.width / 2, originY: ar.top + ar.height / 2, hoverKey: null };
    } else if (chest && valid(key) && !s().submission) {
      gesture = { type: 'chest', key, label: nodeName(key) };
    } else if (cardHandle && cardEl && !e.target.closest('button') && !s().submission) {
      const r = cardEl.getBoundingClientRect();
      gesture = { type: 'card', key, dx: e.clientX - r.left, dy: e.clientY - r.top };
    } else if (cardEl && !e.target.closest('button,input') && !s().submission) {
      if (wireMode && valid(key)) {
        gesture = { type: 'line', key, pin: 'pointer', originX: e.clientX, originY: e.clientY, hoverKey: null };
      } else {
        const r = cardEl.getBoundingClientRect();
        gesture = { type: 'card', key, dx: e.clientX - r.left, dy: e.clientY - r.top };
      }
    } else return;

    Object.assign(gesture, { startX: e.clientX, startY: e.clientY, toX: e.clientX, toY: e.clientY, moved: false, pointer: e.pointerId, target: e.target });
    e.target.setPointerCapture?.(e.pointerId);
  });

  document.addEventListener('pointermove', e => {
    if (!gesture) return;
    const g = gesture;
    g.toX = e.clientX;
    g.toY = e.clientY;
    const threshold = g.type === 'line' ? 3 : 6;
    g.moved ||= Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > threshold;
    if (!g.moved) return;
    e.preventDefault();
    if (g.type === 'calculator') {
      const p = document.querySelector('#countingPanel');
      p.style.left = Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, g.left + e.clientX - g.x)) + 'px';
      p.style.top = Math.max(46, Math.min(innerHeight - p.offsetHeight - 8, g.top + e.clientY - g.y)) + 'px';
    }
    if (g.type === 'card') {
      const el = document.querySelector('#board'), r = el.getBoundingClientRect(), n = el.querySelector(`[data-card="${g.key}"]`), c = board().cards.find(c => c.key === g.key);
      const maxX = Math.max(1, el.clientWidth - n.offsetWidth);
      const maxY = Math.max(1, el.clientHeight - n.offsetHeight);
      c.x = Math.max(0, Math.min(1, (e.clientX - r.left - g.dx) / maxX));
      c.y = Math.max(0, Math.min(1, (e.clientY - r.top - g.dy) / maxY));
      layout();
    }
    if (g.type === 'line') {
      document.querySelector('#board')?.classList.add('is-wiring');
      g.hoverKey = findDropTarget(e.clientX, e.clientY, g.key);
      wires();
    }
    if (g.type === 'chest') {
      document.querySelector('#board')?.classList.add('drop-ready');
      let ghost = document.querySelector('#dragGhost');
      if (!ghost) {
        ghost = document.createElement('div');
        ghost.id = 'dragGhost';
        ghost.textContent = g.label;
        document.body.append(ghost);
      }
      ghost.style.left = (e.clientX + 12) + 'px';
      ghost.style.top = (e.clientY - 14) + 'px';
    }
  }, { passive: false });

  document.addEventListener('pointerup', e => {
    if (!gesture) return;
    const g = gesture;
    gesture = null;
    clearWireVisuals();
    if (!g.moved) { wires(); return; }
    suppress = Date.now() + 250;
    g.target.releasePointerCapture?.(e.pointerId);
    if (g.type === 'calculator') {
      const r = document.querySelector('#countingPanel').getBoundingClientRect();
      tools().x = r.x;
      tools().y = r.y;
      save();
      return;
    }
    const el = document.querySelector('#board'), r = el?.getBoundingClientRect();
    const inside = r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (g.type === 'chest' && inside) add(g.key, { x: Math.max(0, Math.min(0.82, (e.clientX - r.left - 100) / Math.max(1, r.width))), y: Math.max(0, Math.min(0.76, (e.clientY - r.top - 40) / Math.max(1, r.height))) });
    if (g.type === 'card') { if (!inside) remove(g.key); else save(); }
    if (g.type === 'line') {
      const targetKey = g.hoverKey || findDropTarget(e.clientX, e.clientY, g.key);
      clearWireVisuals();
      if (targetKey) connect(g.key, targetKey);
      else { toast('拖至另一张卡片松手即可成线。'); wires(); }
    }
  });

  document.addEventListener('pointercancel', () => {
    gesture = null;
    clearWireVisuals();
    save();
    layout();
  });

  return {
    board: view,
    mounted() { chosen = null; compare = null; gesture = null; clearWireVisuals(); refreshCalc(); layout(); },
    resized() { refreshCalc(); },
    refreshIsolation() {
      document.querySelectorAll('[data-card]').forEach(n => {
        const k = n.dataset.card;
        n.classList.toggle('isolated-card', !valid(k));
        const sp = n.querySelector('.handle-left');
        if (sp) sp.innerHTML = handleTag(k, valid(k));
      });
      layout();
    }
  };
};
