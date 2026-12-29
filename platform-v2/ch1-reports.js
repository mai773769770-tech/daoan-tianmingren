/* 卷一真实原典 PDF 藏卷。Only transient reading filters; never writes course progress. */
(function (global) {
  'use strict';
  const data = global.DAOAN_CH1_REPORTS;
  const filters = { group: 'all', year: '', order: 'desc', search: '' };
  let context = '';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const size = bytes => bytes < 1048576 ? `${(bytes / 1024).toFixed(0)} KiB` : `${(bytes / 1048576).toFixed(2)} MiB`;

  function selectCountry(country = '') {
    filters.group = ['de', 'us', 'dk', 'uk', 'fr'].includes(country) ? country : country ? 'intl' : 'all';
    filters.year = '';
    filters.search = '';
    context = country && !['de', 'us', 'dk', 'uk', 'fr'].includes(country)
      ? '本批未含该国单国 PDF，可在 ITF / WHO 跨国报告中查阅对应章节。'
      : '';
  }

  function render(host) {
    if (!host || !data) return;
    const coreIds = ['de', 'dk', 'uk', 'us', 'fr'];
    const coreGroups = coreIds.map(id => data.groups.find(g => g.id === id)).filter(Boolean);
    const intlGroup = data.groups.find(g => g.id === 'intl');
    const navBtn = (id, label, count) => `<button type="button" class="ch1r-nav-btn" data-group="${id}" aria-pressed="false"><span class="ch1r-nav-label">${esc(label)}</span><span class="ch1r-nav-count">${count} 卷</span></button>`;
    const groupOptions = [
      `<option value="all">全部国家与机构（${data.count} 卷）</option>`,
      ...coreGroups.map(g => `<option value="${g.id}">${esc(g.label)}（${g.count} 卷）</option>`),
      ...(intlGroup ? [`<option value="intl">ITF · WHO 跨国报告（${intlGroup.count} 卷）</option>`] : [])
    ].join('');
    const years = [...new Set(data.reports.map(r => r.year))].sort((a, b) => b - a);

    host.innerHTML = `<section class="ch1r" aria-label="五洲原典原件 PDF 藏卷">
      <header class="sec-head ch1r-head">
        <div><h1 class="ink-h1">材料 · 典籍库</h1></div>
        <button class="back-home-btn ch1r-back" type="button">← 返回主页</button>
      </header>
      <div class="ch1r-layout">
        <aside class="ch1r-groups" aria-label="国家与机构分组">
          <div class="ch1r-nav-group">${navBtn('all', '全部典籍', data.count)}</div>
          <div class="ch1r-nav-group">${coreGroups.map(g => navBtn(g.id, g.label, g.count)).join('')}</div>
          ${intlGroup ? `<div class="ch1r-nav-group">${navBtn('intl', 'ITF · WHO 跨国报告', intlGroup.count)}</div>` : ''}
        </aside>
        <div class="ch1r-content">
          <div class="ch1r-heading">
            <h2>五洲原典 · 原件 PDF 藏卷</h2>
            <span>${data.count} 份原件 PDF · ${size(data.totalBytes)}</span>
          </div>
          <p class="ch1r-context" ${context ? '' : 'hidden'}>${esc(context)}</p>
          <form class="ch1r-filters" role="search">
            <select name="group" aria-label="筛选国家或机构">${groupOptions}</select>
            <select name="year" aria-label="筛选年份"><option value="">全部年份</option>${years.map(y => `<option value="${y}">${y} 年</option>`).join('')}</select>
            <input class="ch1r-search" type="search" placeholder="搜索国家、机构、年份或报告名" aria-label="搜索原典" value="${esc(filters.search)}">
            <select name="order" aria-label="年份排序"><option value="desc">由新至旧</option><option value="asc">由旧至新</option></select>
            <button class="ch1r-reset" type="button">重置</button>
          </form>
          <div class="ch1r-results"></div>
        </div>
      </div>
    </section>`;

    host.querySelector('form').onsubmit = e => e.preventDefault();
    host.querySelector('.ch1r-back').onclick = () => global.openView?.('home');
    const groupSelect = host.querySelector('[name=group]');
    const year = host.querySelector('[name=year]');
    const order = host.querySelector('[name=order]');
    groupSelect.value = filters.group;
    year.value = filters.year;
    order.value = filters.order;

    function update() {
      const query = filters.search.trim().toLocaleLowerCase();
      const rows = data.reports.filter(r =>
        (filters.group === 'all' || r.group === filters.group) &&
        (!filters.year || (r.yearStart <= Number(filters.year) && r.year >= Number(filters.year))) &&
        (!query || `${r.title} ${r.originalFilename} ${r.period} ${r.institution || ''}`.toLocaleLowerCase().includes(query))
      ).sort((a, b) => (filters.order === 'asc' ? a.year - b.year : b.year - a.year) || a.id.localeCompare(b.id));

      groupSelect.value = filters.group;
      host.querySelectorAll('[data-group]').forEach(b => {
        const active = b.dataset.group === filters.group;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      host.querySelector('.ch1r-results').innerHTML = rows.length ? rows.map(r => `<article class="ch1r-row">
        <div class="ch1r-year">${esc(r.period)}<small>${esc(r.institution || r.category)}</small></div>
        <div class="ch1r-detail">
          <h3>${esc(r.title)}</h3>
          <div class="ch1r-row-sub">
            <span class="ch1r-meta">PDF · ${size(r.sizeBytes)}${r.sizeBytes >= 20 * 1048576 ? ' · 较大原卷' : ''}</span>
            <details class="ch1r-checksum"><summary>校验</summary><div class="ch1r-checksum-body"><code>SHA-256 ${r.sha256}</code><span>${r.sizeBytes.toLocaleString()} 字节</span>${r.pdfHeaderOffset ? '<span>含原始上传封装前缀。</span>' : ''}</div></details>
          </div>
        </div>
        <div class="ch1r-actions">
          <a class="ch1r-act-primary" href="${r.url}" target="_blank" rel="noopener" aria-label="在线查阅 PDF：${esc(r.title)}">查阅 PDF ↗</a>
          <a class="ch1r-act-secondary" href="${r.url}" download="${esc(r.originalFilename)}" aria-label="下载原件：${esc(r.title)}">下载 ↓</a>
        </div>
      </article>`).join('') : '<div class="ch1r-empty">未找到相符藏卷，可更换年份或清空检索。</div>';
    }

    host.querySelectorAll('[data-group]').forEach(b => {
      b.onclick = () => {
        filters.group = b.dataset.group;
        context = '';
        host.querySelector('.ch1r-context').hidden = true;
        update();
        global.DaoanSFX?.playNavClick();
      };
    });
    groupSelect.onchange = () => {
      filters.group = groupSelect.value;
      context = '';
      host.querySelector('.ch1r-context').hidden = true;
      update();
    };
    host.querySelector('input').oninput = e => { filters.search = e.target.value; update(); };
    year.onchange = () => { filters.year = year.value; update(); };
    order.onchange = () => { filters.order = order.value; update(); };
    host.querySelector('.ch1r-reset').onclick = () => {
      selectCountry();
      render(host);
      host.querySelector('input')?.focus();
    };
    update();
  }

  global.DaoanCh1Reports = { render, selectCountry, data };
})(window);
