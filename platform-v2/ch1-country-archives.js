/* Country/year reading interface for Chapter 1 real PDF archives.
 * Read-only view: never writes course progress, saves, or AI lock state.
 */
(function (g) {
  'use strict';
  const db = g.DAOAN_CH1_ARCHIVES;
  const api = g.DaoanCh1Reports;
  if (!db || !api) return;

  const originalRender = api.render;
  const originalSelect = api.selectCountry;
  const f = { country: 'all', year: '', query: '', order: 'desc' };

  const PRIMARY_IDS = ['de', 'dk', 'uk', 'us', 'fr'];
  const FOCUS_IDS = ['jp', 'se', 'au', 'kr', 'nz', 'no', 'nl', 'es', 'it', 'ca', 'br', 'in', 'cn'];

  const LABELS = {
    fatalities: '全年死亡人数',
    injuries: '受伤人数',
    seriousInjuries: '重伤人数',
    hospitalisedInjuries: '住院伤者',
    allCasualties: '伤亡总人数',
    injuryCrashes: '伤亡事故',
    fatalCrashes: '致死事故',
    fatalityRate: '相对风险率',
    estimatedFatalities: 'WHO 估计死亡',
    firstHalfFatalities: '上半年死亡（暂定）',
  };

  const STANDARD_KEYS = [
    'fatalities',
    'injuries',
    'seriousInjuries',
    'hospitalisedInjuries',
    'allCasualties',
    'injuryCrashes',
    'fatalCrashes',
    'fatalityRate',
    'estimatedFatalities',
    'firstHalfFatalities',
  ];

  const CORE_CHECK_KEYS = ['fatalities', 'injuries', 'seriousInjuries', 'injuryCrashes', 'fatalityRate'];

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const countryById = new Map(db.countries.map(c => [c.id, c]));
  const srcById = new Map(db.sources.map(s => [s.id, s]));
  const country = id => countryById.get(id);
  const src = id => srcById.get(id);

  function refs(ev) {
    const s = src(ev.sourceId);
    if (!s) return '';
    return `<div class="ch1a-citations"><span>${esc(s.sourceType)} · ${esc(ev.filename)} · p.${ev.page}</span><a href="${esc(ev.url)}" target="_blank" rel="noopener">原 PDF p.${ev.page} ↗</a><a href="${esc(s.url)}" download="${esc(ev.filename)}">下载 ↓</a></div>`;
  }

  function proof(ev) {
    return `<blockquote lang="en">${esc(ev.quote)}</blockquote>${ev.header ? `<p class="ch1r-filename">原表表头（p.${ev.headerPage || ev.page}）：${esc(ev.header)}</p>` : ''}${refs(ev)}`;
  }

  function renderCountryOptions() {
    const primary = db.countries.filter(c => PRIMARY_IDS.includes(c.id));
    const focus = db.countries.filter(c => FOCUS_IDS.includes(c.id));
    const others = db.countries.filter(c => !PRIMARY_IDS.includes(c.id) && !FOCUS_IDS.includes(c.id));
    const opt = c => `<option value="${c.id}">${esc(c.label)}${c.entryCount ? `（${c.entryCount} 年）` : ''}</option>`;
    return `<option value="all">全部国家（${db.stats.countries} 国）</option>` +
      `<optgroup label="重点单国原件">${primary.map(opt).join('')}</optgroup>` +
      `<optgroup label="重点关注国家">${focus.map(opt).join('')}</optgroup>` +
      `<optgroup label="其余 ITF 成员国">${others.map(opt).join('')}</optgroup>` +
      `<option value="intl">ITF · WHO 跨国报告（12 份）</option>`;
  }

  api.selectCountry = function (id = '') {
    originalSelect(id);
    f.country = country(id) ? id : 'all';
    f.year = '';
    f.query = '';
  };

  api.render = function (host, options = {}) {
    const primaryItems = PRIMARY_IDS.map(id => country(id)).filter(Boolean);
    const navBtn = (id, label, countText) => `<button type="button" class="ch1r-nav-btn" data-group="${id}" aria-pressed="false"><span class="ch1r-nav-label">${esc(label)}</span><span class="ch1r-nav-count">${esc(countText)}</span></button>`;

    host.innerHTML = `<section class="ch1r" aria-label="卷一逐年真实数据归档">
      <header class="sec-head ch1r-head">
        <div><h1 class="ink-h1">材料 · 典籍库</h1></div>
        <button type="button" class="back-home-btn ch1r-back">${options.onBack ? '其他材料 →' : '← 返回主页'}</button>
      </header>
      <div class="ch1r-layout">
        <aside class="ch1r-groups" aria-label="国家与机构归档导航">
          <div class="ch1r-nav-group">
            ${navBtn('all', '全部典籍', `${db.stats.countryYears} 条`)}
          </div>
          <div class="ch1r-nav-group">
            ${primaryItems.map(c => navBtn(c.id, c.label, `${c.entryCount} 年`)).join('')}
          </div>
          <div class="ch1r-nav-group">
            ${navBtn('intl', 'ITF · WHO 跨国报告', '12 份')}
          </div>
        </aside>
        <div class="ch1r-content">
          <div class="ch1r-heading">
            <h2>五洲原典</h2>
            <span>${db.stats.reports} 份 PDF · ${db.stats.countryYears} 条年卷</span>
          </div>
          <div class="ch1a-tabs" role="tablist" aria-label="查阅模式">
            <button type="button" class="ch1a-tab active" aria-pressed="true">逐年数据归档</button>
            <button type="button" class="ch1a-tab" data-originals aria-pressed="false">原件 PDF 藏卷</button>
          </div>
          <form class="ch1r-filters" role="search">
            <select name="country" aria-label="筛选国家">${renderCountryOptions()}</select>
            <select name="year" aria-label="筛选年份"></select>
            <input class="ch1r-search" type="search" aria-label="搜索原典" placeholder="搜索国家、数值、口径或报告名" value="${esc(f.query)}">
            <select name="order" aria-label="年份排序"><option value="desc">由新至旧</option><option value="asc">由旧至新</option></select>
            <button type="button" class="ch1r-reset">重置</button>
          </form>
          <p class="ch1r-context ch1a-cov" hidden></p>
          <div class="ch1r-results"></div>
        </div>
      </div>
    </section>`;

    host.querySelector('form').onsubmit = e => e.preventDefault();
    host.querySelector('.ch1r-back').onclick = options.onBack || (() => g.openView('home'));
    host.querySelector('[data-originals]').onclick = () => {
      originalSelect(f.country === 'all' ? '' : f.country);
      originalRender(host, options);
      const bar = document.createElement('div');
      bar.className = 'ch1a-tabs';
      bar.setAttribute('role', 'tablist');
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'ch1a-tab';
      backBtn.textContent = '逐年数据归档';
      backBtn.setAttribute('aria-pressed', 'false');
      backBtn.onclick = () => api.render(host, options);
      const origBtn = document.createElement('button');
      origBtn.type = 'button';
      origBtn.className = 'ch1a-tab active';
      origBtn.textContent = '原件 PDF 藏卷';
      origBtn.setAttribute('aria-pressed', 'true');
      bar.append(backBtn, origBtn);
      const heading = host.querySelector('.ch1r-heading');
      if (heading) heading.after(bar);
      else host.querySelector('.ch1r-content').prepend(bar);
    };

    const cs = host.querySelector('[name=country]');
    const ys = host.querySelector('[name=year]');
    const os = host.querySelector('[name=order]');
    const covEl = host.querySelector('.ch1a-cov');
    cs.value = f.country;
    os.value = f.order;

    function refreshYears() {
      const vals = f.country === 'intl'
        ? db.internationalSummaries.map(s => s.reportYear)
        : db.entries.filter(e => f.country === 'all' || e.countryId === f.country).map(e => e.year);
      ys.innerHTML = '<option value="">全部年份</option>' +
        [...new Set(vals)].sort((a, b) => b - a).map(y => `<option value="${y}">${y} 年</option>`).join('');
      ys.value = f.year;
    }

    function renderEntry(e, openByDefault) {
      const cLabel = country(e.countryId)?.label || e.countryId;
      const presentCards = [];
      for (const k of STANDARD_KEYS) {
        const m = e.metrics.find(item => item.key === k);
        if (m) presentCards.push(m);
      }
      const missingCore = CORE_CHECK_KEYS
        .filter(k => !e.metrics.some(m => m.key === k))
        .map(k => LABELS[k]);
      const isH1Only = !e.metrics.some(m => m.key === 'fatalities') && e.metrics.some(m => m.key === 'firstHalfFatalities');
      const primaryBadge = isH1Only
        ? '2023 上半年暂定'
        : `${e.metrics.length} 项指标 · ${e.sourceIds.length} 份来源`;

      const metricsHtml = presentCards.length
        ? `<div class="ch1a-metrics">${presentCards.map(m => {
            const s = src(m.evidence.sourceId);
            return `<div>
              <span>${esc(LABELS[m.key] || m.key)}</span>
              <div class="ch1a-val-row">
                <strong>${esc(m.value)}</strong>
                ${m.yoy ? `<em class="ch1a-yoy">${esc(m.yoy)}</em>` : ''}
              </div>
              <small>${esc(m.unit)}</small>
              <a href="${esc(m.evidence.url)}" target="_blank" rel="noopener">${esc(s ? s.sourceType : m.evidence.sourceId)} · p.${m.evidence.page} ↗</a>
            </div>`;
          }).join('')}</div>`
        : '<p class="ch1r-note">该年份原件未直接提取文本数值，请查阅下方来源 PDF。</p>';

      const missingHtml = missingCore.length
        ? `<p class="ch1a-missing">原报告未列项：${esc(missingCore.join('、'))}</p>`
        : '';

      const factsHtml = e.facts.length
        ? e.facts.slice(0, 5).map(v => `<div class="ch1a-fact">
            <b>${esc(v.label)}</b>
            ${v.summaryZh ? `<p class="ch1a-summary-zh">${esc(v.summaryZh)}</p>` : ''}
            ${proof(v.evidence)}
          </div>`).join('')
        : '<p class="ch1r-note">该年份未直接检出文本结构段落，可查阅下方跨国原页索引。</p>';

      const notesHtml = e.notes.length
        ? e.notes.slice(0, 4).map(v => `<div class="ch1a-fact">
            <b>${esc(v.label)}</b>
            ${v.summaryZh ? `<p class="ch1a-summary-zh">${esc(v.summaryZh)}</p>` : ''}
            ${proof(v.evidence)}
          </div>`).join('')
        : '';

      const allMetricsHtml = e.metrics.length
        ? e.metrics.map(m => `<div class="ch1a-fact">
            <b>${esc(LABELS[m.key] || m.key)}：${esc(m.value)} ${esc(m.unit)}${m.yoy ? `（${esc(m.yoy)}）` : ''}</b>
            ${proof(m.evidence)}
          </div>`).join('')
        : '';

      const sourcesLine = e.sourceIds
        .map(id => src(id))
        .filter(Boolean)
        .map(s => `${esc(s.sourceType)} · ${esc(s.originalFilename)}`)
        .join('；');

      return `<details class="ch1a-year" ${openByDefault ? 'open' : ''} data-archive-country="${esc(e.countryId)}" data-archive-year="${e.year}">
        <summary>
          <span class="ch1a-col-year">${e.year}</span>
          <strong class="ch1a-col-country">${esc(cLabel)}</strong>
          <small class="ch1a-col-tag">${esc(primaryBadge)}</small>
          <span class="ch1a-col-toggle" aria-hidden="true"></span>
        </summary>
        <div class="ch1a-body">
          ${metricsHtml}
          ${missingHtml}
          <h4>结构分布要点</h4>
          ${factsHtml}
          ${notesHtml ? `<h4>趋势与口径注记</h4>${notesHtml}` : ''}
          ${allMetricsHtml ? `<details class="ch1a-all"><summary>全部 ${e.metrics.length} 条可溯源指标</summary>${allMetricsHtml}</details>` : ''}
          <p class="ch1r-filename">来源：${sourcesLine}</p>
        </div>
      </details>`;
    }

    function update() {
      host.querySelectorAll('[data-group]').forEach(b => {
        const active = b.dataset.group === f.country;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });

      const result = host.querySelector('.ch1r-results');
      const q = f.query.trim().toLowerCase();
      const match = v => !q || JSON.stringify(v).toLowerCase().includes(q);

      if (f.country === 'intl') {
        covEl.hidden = true;
        const list = db.internationalSummaries.filter(s => (!f.year || s.reportYear === +f.year) && match(s));
        result.innerHTML = list.map(s => {
          const sr = src(s.sourceId);
          return `<article class="ch1a-intl-card">
            <h3>${esc(sr ? sr.sourceType : s.sourceId)} · ${esc(sr ? sr.title : '')}</h3>
            <p class="ch1r-note">${esc(s.scope)}</p>
            ${s.excerpts.map(proof).join('')}
          </article>`;
        }).join('') || '<p class="ch1r-empty">未找到相符的跨国报告摘要。</p>';
        return;
      }

      const cObj = country(f.country);
      if (cObj && cObj.coverageNote) {
        covEl.textContent = cObj.coverageNote;
        covEl.hidden = false;
      } else {
        covEl.hidden = true;
      }

      const rows = db.entries
        .filter(e => (f.country === 'all' || e.countryId === f.country) && (!f.year || e.year === +f.year) && match({ ...e, country: country(e.countryId)?.label }))
        .sort((a, b) => (f.order === 'desc' ? b.year - a.year : a.year - b.year) || a.countryId.localeCompare(b.countryId));

      const slice = rows.slice(0, f.country === 'all' ? 60 : 1000);
      const openIdx = f.country !== 'all' ? Math.max(0, slice.findIndex(e => e.metrics.some(m => m.key === 'fatalities'))) : -1;

      result.innerHTML = slice.length
        ? slice.map((e, i) => renderEntry(e, i === openIdx)).join('')
        : '<p class="ch1r-empty">未找到匹配年卷，可调整筛选条件。</p>';

      if (f.country === 'all' && rows.length > 60) {
        result.insertAdjacentHTML('beforeend', `<p class="ch1r-more-hint">当前显示前 60 条（共 ${rows.length} 条），可通过上方筛选栏定位特定国家或年份。</p>`);
      }

      if (f.country !== 'all') {
        const ix = db.countryPageIndex.filter(x => x.countryId === f.country && match(x));
        if (ix.length) {
          result.insertAdjacentHTML('beforeend', `<details class="ch1a-index">
            <summary>跨国报告国别原页索引（${ix.length} 页）</summary>
            ${ix.slice(0, 120).map(x => {
              const s = src(x.sourceId);
              const lines = x.excerpts ? x.excerpts.slice(0, 2) : (x.excerpt ? [x.excerpt] : []);
              return `<article class="ch1a-fact">
                <b>${esc(s ? s.sourceType : x.sourceId)} · p.${x.page}</b>
                ${lines.map(t => `<blockquote lang="en">${esc(t)}</blockquote>`).join('')}
                ${refs({ sourceId: x.sourceId, filename: s ? s.originalFilename : '', page: x.page, url: (s ? s.url : '') + '#page=' + x.page })}
              </article>`;
            }).join('')}
          </details>`);
        }
      }
    }

    host.querySelectorAll('[data-group]').forEach(b => {
      b.onclick = () => {
        f.country = b.dataset.group;
        f.year = '';
        cs.value = f.country;
        refreshYears();
        update();
        g.DaoanSFX?.playNavClick();
      };
    });
    cs.onchange = () => { f.country = cs.value; f.year = ''; refreshYears(); update(); };
    ys.onchange = () => { f.year = ys.value; update(); };
    os.onchange = () => { f.order = os.value; update(); };
    host.querySelector('input').oninput = e => { f.query = e.target.value; update(); };
    host.querySelector('.ch1r-reset').onclick = () => { api.selectCountry(); api.render(host, options); };

    refreshYears();
    update();
  };

  api.archive = db;
})(window);
