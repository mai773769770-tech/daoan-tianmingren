/* The platform atlas reads the same 21 source tables and learning rules as chapter five. */
(function (global) {
  'use strict';
  const groups = ['全部原表', '时序分布', '道路设施', '形态原因', '人车伤亡'];
  const metrics = ['accidents', 'deaths', 'injuries', 'loss'];
  const labels = ['事故次数（起）', '死亡人数（人）', '受伤人数（人）', '直接财产损失（元）'];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const fmt = value => Number.isFinite(value) ? value.toLocaleString('zh-CN') : '—';
  let loading, selected = '01', category = groups[0];

  function script(name) {
    return new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = `ch5-jianwang/${name}.js?v=20261218-atlas`;
      el.onload = resolve;
      el.onerror = () => { el.remove(); reject(new Error('原表载入失败')); };
      document.head.append(el);
    });
  }
  function load() {
    if (!loading) loading = (async () => {
      if (!global.JW5Real) await script('real-data');
      if (!global.JW5Data) await script('five-data');
      if (!global.JW5) await script('five-core');
    })().catch(error => { loading = null; throw error; });
    return loading;
  }
  function progress() {
    const saved = global.DaoanCh5.getState();
    return { ...saved, audits: saved.audits || {}, charts: saved.charts || {}, yoy: saved.yoy || {} };
  }
  function enterChapter() {
    global.DaoanChapterPack?.closeTool({ focus: false });
    global.openProject(5, global.DaoanReview?.active ? '2' : '1');
  }
  function ledger(t, full13) {
    const compare = t.id === '13';
    const full = full13 ? global.JW5Full13 : t;
    const ready = !compare || full13;
    const total = { name: '合计', excelRow: t.totalExcelRow,
      values: Object.fromEntries(metrics.map((k, i) => [k, t.total[i]])),
      percentages: Object.fromEntries(metrics.map(k => [k, 1])),
      rates: Object.fromEntries(global.JW5Data.yoy.map(y => [y.metric, y.rate])) };
    if (compare && ready) total.delta = Object.fromEntries(metrics.map((k, i) => [k, full.raw[t.totalExcelRow - 1][t.columns[i] + 1]]));
    const row = (r, sum = false) => `<tr class="${sum ? 'yst-total' : r.subtotal ? 'yst-subtotal' : ''}">
      <th scope="row">${esc(r.name)}<small>原表第 ${r.excelRow} 行</small></th>
      ${metrics.map(k => `<td>${fmt(r.values[k])}</td><td>${Number.isFinite(compare ? r.rates?.[k] : r.percentages?.[k])
        ? ((compare ? r.rates[k] : r.percentages[k] * 100).toFixed(2) + '%') : '—'}</td>${compare ? `<td>${ready ? fmt(r.delta?.[k]) : '待拨雾'}</td>` : ''}`).join('')}
    </tr>`;
    return `<div class="yst-table-scroll" tabindex="0" role="region" aria-label="表${t.id} ${esc(t.title)}，可横向滚动">
      <table class="yst-table"><caption>${esc(t.release)} · ${esc(t.period)}</caption>
        <thead><tr><th rowspan="2" scope="col">项目 / 原表行号</th>${labels.map(label => `<th colspan="${compare ? 3 : 2}" scope="colgroup">${label}</th>`).join('')}</tr>
        <tr>${metrics.map(() => `<th scope="col">数量</th><th scope="col">${compare ? '同比增减（%）' : '构成比（%）'}</th>${compare ? '<th scope="col">比上年同期增减</th>' : ''}`).join('')}</tr></thead>
        <tbody>${row(total, true)}${full.rows.map(r => row(r)).join('')}</tbody>
      </table></div>`;
  }
  async function render(host) {
    const token = {};
    host.atlasRender = token;
    host.innerHTML = '<p class="yst-loading" role="status">正在展读二十一幅影神原卷……</p>';
    try {
      await load();
      if (host.atlasRender !== token) return;
      const saved = progress();
      const inspection = !!global.DaoanReview?.active;
      const accessible = inspection || !!saved.initialSeal;
      const full13 = accessible && (inspection || global.JW5.yoyReady(saved));
      if (full13 && !global.JW5Full13) await script('table13-full');
      if (host.atlasRender !== token) return;
      const tables = global.JW5Data.tables;
      host.innerHTML = `<section class="yst-atlas" aria-label="卷五二十一幅影神图">
        <header class="sec-head"><div><p class="yst-kicker">卷五 · 鉴往知来 / 二十一幅影神图</p><h1 class="ink-h1">影神图</h1></div><button type="button" class="back-home-btn">← 返回主页</button></header>
        <p class="yst-intro">二十一图，皆藏案情。循原表辨口径，观四项指数，串联你的证据。</p>
        <nav class="yst-groups" aria-label="原表分类">${groups.map(group => `<button type="button" data-category="${group}" aria-pressed="false">${group}<span>${group === groups[0] ? tables.length : tables.filter(t => t.category === group).length}</span></button>`).join('')}</nav>
        <div class="yst-layout"><aside class="ink-list yst-list" aria-label="二十一张原表目录"></aside><article class="yst-detail"></article></div>
      </section>`;
      host.querySelector('.back-home-btn').onclick = () => global.openView('home');
      const list = host.querySelector('.yst-list'), detail = host.querySelector('.yst-detail');
      function update() {
        const filtered = tables.filter(t => category === groups[0] || t.category === category);
        if (!filtered.some(t => t.id === selected)) selected = filtered[0].id;
        const t = tables.find(t => t.id === selected), index = filtered.indexOf(t);
        host.querySelectorAll('[data-category]').forEach(button => {
          const active = button.dataset.category === category;
          button.classList.toggle('active', active);
          button.setAttribute('aria-pressed', String(active));
        });
        list.innerHTML = filtered.map(item => `<button type="button" class="ink-list-btn ${item.id === selected ? 'active' : ''}" data-table="${item.id}" ${item.id === selected ? 'aria-current="true"' : ''}>
          <span class="yst-number">${item.id}</span><span class="ink-list-text"><span class="ink-list-main">${esc(item.title)}</span><span class="ink-list-sub">${esc(item.category)}</span></span></button>`).join('');
        list.querySelectorAll('[data-table]').forEach(button => button.onclick = () => {
          selected = button.dataset.table; global.DaoanSFX?.playScrollTurn(); update();
          list.querySelector(`[data-table="${selected}"]`).focus({ preventScroll: true });
        });
        const audit = saved.audits[t.id];
        const isQual = !inspection && global.JW5.qualified(saved, t.id);
        const status = inspection ? '演示查阅' : isQual ? '已核验 · 入链' : audit?.checked ? '已验 · 待复核' : '待核验';
        detail.innerHTML = `<div class="yst-detail-head">
            <div class="yst-head-left">
              <h2><span class="yst-head-num">${t.id} / 21</span> · ${esc(t.title)}</h2>
              <span class="yst-head-meta">${esc(t.category)} · ${esc(t.filename)}</span>
            </div>
            <div class="yst-head-right">
              <span class="yst-status ${isQual ? 'is-done' : ''}">${status}</span>
              ${accessible && (t.id !== '13' || full13) ? `<a class="yst-download-inline" href="ch5-jianwang/assets/xls/${encodeURIComponent(t.filename)}" download="${esc(t.filename)}">下载原表 ↓</a>` : ''}
            </div>
          </div>
          ${accessible ? `${t.id === '13' && !full13 ? '<p class="yst-notice">跨年残卷：现期数量与同比已展读；完整明细、同比增减与原表下载在「表13拨雾」验算通过后开放。</p>' : ''}
            ${ledger(t, t.id === '13' && full13)}
            <p class="yst-footnote">${t.id === '13' ? '同比为原表增减百分比，正负号按原表保留。' : '构成比按原表小数 × 100 展示。'} ${esc(t.footnote)}</p>`
            : '<div class="yst-sealed"><span class="yst-seal-mark" aria-hidden="true">封</span><h3>案前静思 · 原卷待启</h3><p>先在卷五独立写下你预判的事故主因并封存，再来展读这二十一张表。</p><button type="button" class="yst-enter">前往卷五 · 案前预判 →</button></div>'}
          <nav class="yst-pager" aria-label="翻阅原表"><button type="button" data-direction="-1" ${index === 0 ? 'disabled' : ''}>← 上一表</button><span>${index + 1} / ${filtered.length}</span><button type="button" data-direction="1" ${index === filtered.length - 1 ? 'disabled' : ''}>下一表 →</button></nav>`;
        detail.querySelector('.yst-enter')?.addEventListener('click', enterChapter);
        detail.querySelectorAll('[data-direction]').forEach(button => button.onclick = () => {
          selected = filtered[index + Number(button.dataset.direction)].id;
          global.DaoanSFX?.playScrollTurn(); update();
          list.querySelector(`[data-table="${selected}"]`)?.scrollIntoView({ block: 'nearest' });
          detail.querySelector(`[data-direction="${button.dataset.direction}"]`).focus({ preventScroll: true });
        });
      }
      host.querySelectorAll('[data-category]').forEach(button => button.onclick = () => {
        category = button.dataset.category; global.DaoanSFX?.playNavClick(); update();
      });
      update();
    } catch (error) {
      if (host.atlasRender !== token) return;
      host.innerHTML = '<div class="yst-loading" role="alert"><p>原卷暂未载入，请重试。</p><button type="button">重新展卷</button></div>';
      host.querySelector('button').onclick = () => render(host);
    }
  }
  global.DaoanYingshentu = { render };
})(window);
