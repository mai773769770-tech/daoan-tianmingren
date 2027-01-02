/* Teacher & Industry Mentor submission viewer: compact table + inline downloads + centered xuan-paper modal. */
(function (global) {
  'use strict';

  const store = global.DaoanSubmissions;
  const esc = store.escape;
  const VOL_CHARS = '一二三四五六';

  let records = [];
  let selected = null;
  let loading = true;
  let error = '';
  let refreshToken = 0;
  let chapterFilter = 'all';
  let studentFilter = '';
  let searchQuery = '';
  let lastFetchedAt = 0;

  const active = () => global.teacherSubmissionContext?.();
  const workView = () => global.DaoanTeacherWorkView;

  async function refresh(opts = {}) {
    const token = ++refreshToken;
    try {
      const all = await store.list();
      if (token !== refreshToken) return;
      records = all || [];
      lastFetchedAt = Date.now();
      workView()?.registerSubmissions?.(records);
      if (selected && !records.some(r => r.id === selected)) selected = null;
      error = '';
    } catch (err) {
      error = err?.message || '无法从服务端读取学生成果，请稍后刷新。';
    }
    loading = false;
    if (active()?.sec === 'submissions' && !opts.silentOnly && !workView()?.isModalOpen?.()) {
      global.renderAll();
    }
  }

  function uniqueStudents() {
    const map = new Map();
    for (const r of records) {
      const acc = String(r.studentNo || r.studentAccount || '');
      if (!acc) continue;
      if (!map.has(acc)) {
        map.set(acc, { account: acc, name: r.studentName || acc, count: 0 });
      }
      map.get(acc).count += 1;
    }
    return [...map.values()].sort((a, b) => a.account.localeCompare(b.account));
  }

  function filtered() {
    const q = String(searchQuery || '').trim().toLowerCase();
    return records
      .filter(r => {
        if (chapterFilter !== 'all' && String(r.chapterId) !== String(chapterFilter)) return false;
        const acc = String(r.studentNo || r.studentAccount || '');
        if (studentFilter && acc !== studentFilter) return false;
        if (q) {
          const hay = `${acc} ${r.studentName || ''} ${r.chapterTitle || ''} ${(r.files || []).map(f => f.name).join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')));
  }

  function renderAttachmentCell(r) {
    const files = Array.isArray(r.files) ? r.files : [];
    if (!files.length) {
      return '<span class="muted">过程实作呈卷（无附件）</span>';
    }
    const visible = files.slice(0, 2);
    const extra = files.length - visible.length;
    const chips = visible.map((f, idx) => `
      <button type="button" class="tsub-file-chip" data-tsub-action="quick-download" data-tsub-id="${esc(r.id)}" data-tsub-idx="${idx}" title="点击直接下载 ${esc(f.name || '附件')}">
        <span class="tsub-chip-name">${esc(f.name || '附件')}</span>
        <span class="tsub-chip-dl" aria-hidden="true">↓</span>
      </button>
    `).join('');
    const moreBtn = extra > 0
      ? `<button type="button" class="tsub-file-more" data-tsub-action="select" data-tsub-id="${esc(r.id)}">+${extra} 份（查看全部）</button>`
      : '';
    return `<div class="tsub-file-chips">${chips}${moreBtn}</div>`;
  }

  function renderRowsHtml(rows) {
    if (!rows.length) {
      return '<tr><td colspan="5" class="tsub-empty-td">当前筛选条件下暂无符合条件的正式呈卷。</td></tr>';
    }
    return rows.map(r => {
      const files = Array.isArray(r.files) ? r.files : [];
      const acc = String(r.studentNo || r.studentAccount || '');
      const isSel = selected === r.id;
      const quickOp = files.length > 1
        ? `<button type="button" class="btn-outline" data-tsub-action="quick-zip" data-tsub-id="${esc(r.id)}">打包下载</button>`
        : files.length === 1
          ? `<button type="button" class="btn-outline" data-tsub-action="quick-download" data-tsub-id="${esc(r.id)}" data-tsub-idx="0">下载</button>`
          : `<button type="button" class="btn-outline" data-twv-action="export-report" data-twv-sub="${esc(r.id)}">成果单</button>`;
      return `<tr class="${isSel ? 'is-selected' : ''}" data-tsub-row="${esc(r.id)}">
        <td>
          <strong>${esc(r.studentName)}</strong>
          <div class="note tabular">${esc(acc)}</div>
        </td>
        <td>
          <div>${esc(r.chapterTitle || ('卷' + (VOL_CHARS[(Number(r.chapterId) || 1) - 1] || r.chapterId)))}</div>
          <div class="note tabular">${esc(new Date(r.submittedAt).toLocaleString('zh-CN'))}</div>
        </td>
        <td>${renderAttachmentCell(r)}</td>
        <td data-tsub-status-cell="${esc(r.id)}">
          <span class="pill ${r.viewedAt ? 'jade' : 'gold'}">${r.viewedAt ? '已查看' : '待查看'}</span>
        </td>
        <td>
          <div class="tsub-row-ops">
            <button type="button" class="btn-primary" data-tsub-action="select" data-tsub-id="${esc(r.id)}">查看成果</button>
            ${quickOp}
          </div>
        </td>
      </tr>`;
    }).join('');
  }

  function updateTableInPlace() {
    const tbody = document.getElementById('tsubTableBody');
    if (!tbody) return;
    const rows = filtered();
    tbody.innerHTML = renderRowsHtml(rows);
    const meta = document.getElementById('tsubCountMeta');
    if (meta) meta.textContent = `当前展示 ${rows.length} / ${records.length} 份正式呈卷`;
    const clearBtn = document.getElementById('tsubSearchClear');
    if (clearBtn) clearBtn.hidden = !searchQuery;
  }

  function render() {
    workView()?.registerSubmissions?.(records);
    const rows = filtered();
    const students = uniqueStudents();
    const totalFiles = rows.reduce((sum, r) => sum + ((r.files && r.files.length) || 0), 0);

    return `<div class="tsub-toolbar">
        <div class="tsub-filters">
          <div class="tsub-search-wrap">
            <input type="search" id="tsubSearchInput" class="tsub-search-input tabular" value="${esc(searchQuery)}" placeholder="搜索学生姓名、学号或附件名…" aria-label="按学生姓名、学号或附件名搜索成果" data-tsub-search="input" />
            <button type="button" id="tsubSearchClear" class="tsub-search-clear" aria-label="清空搜索" data-tsub-action="clear-search"${searchQuery ? '' : ' hidden'}>×</button>
          </div>
          <select class="tsub-select-student" aria-label="按学生筛选" data-tsub-filter="student">
            <option value="">全部学生（${students.length} 人）</option>
            ${students.map(s => `<option value="${esc(s.account)}" ${studentFilter === s.account ? 'selected' : ''}>${esc(s.name)} · ${esc(s.account)}（${s.count} 份）</option>`).join('')}
          </select>
          <select class="tsub-select-chapter" aria-label="按卷次筛选" data-tsub-filter="chapter">
            <option value="all" ${chapterFilter === 'all' ? 'selected' : ''}>全部六卷</option>
            ${[1, 2, 3, 4, 5, 6].map(n => `<option value="${n}" ${String(chapterFilter) === String(n) ? 'selected' : ''}>卷${VOL_CHARS[n - 1]}</option>`).join('')}
          </select>
        </div>
        <div class="tsub-actions">
          <button type="button" class="btn-outline" data-tsub-action="export-csv">导出全班成绩汇总（CSV）</button>
          <button type="button" class="btn-outline" data-tsub-action="refresh">刷新成果列表</button>
        </div>
      </div>

      <div class="tsub-meta-bar">
        <span id="tsubCountMeta" class="tabular">当前展示 ${rows.length} / ${records.length} 份正式呈卷 · 共 ${totalFiles} 份原文件附件</span>
        <span>点击附件芯片可直接流式下载，点击「查看成果」立即在当前视口弹出完整中文成果详情</span>
      </div>

      ${loading ? '<p class="note">正在从服务端读取成果匣…</p>'
        : error ? `<p role="alert" class="status-banner error">${esc(error)}</p>`
        : !records.length ? '<p class="note">尚未收到学生正式呈卷。学生完成关卡呈卷后，过程记录与附件会立即出现在这里。</p>'
        : `<div class="submission-table">
            <table class="tsub-table">
              <colgroup>
                <col style="width:15%" />
                <col style="width:19%" />
                <col style="width:36%" />
                <col style="width:10%" />
                <col style="width:20%" />
              </colgroup>
              <thead>
                <tr>
                  <th>学生 / 学号</th>
                  <th>卷次 / 提交时间</th>
                  <th>呈卷附件（点击直下）</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody id="tsubTableBody">${renderRowsHtml(rows)}</tbody>
            </table>
          </div>`}`;
  }

  function highlightSelectedRow(id) {
    document.querySelectorAll('tr[data-tsub-row]').forEach(tr => {
      tr.classList.toggle('is-selected', tr.getAttribute('data-tsub-row') === id);
    });
  }

  function markRowViewedInDom(id) {
    const cell = document.querySelector(`[data-tsub-status-cell="${CSS.escape(id)}"]`);
    if (cell) cell.innerHTML = '<span class="pill jade">已查看</span>';
  }

  global.DaoanTeacherSubmissions = {
    refresh,
    render,
    removeStudents(accounts) {
      const delSet = new Set((accounts || []).map(a => String(a ?? '')));
      if (!delSet.size) return;
      ++refreshToken;
      records = records.filter(r => !delSet.has(String(r.studentNo || r.studentAccount || '')));
      if (selected && !records.some(r => r.id === selected)) {
        selected = null;
        workView()?.closeSubmissionModal?.();
      }
      if (studentFilter && delSet.has(studentFilter)) studentFilter = '';
      if (active()?.sec === 'submissions') global.renderAll();
    },
    setFilter(val) { chapterFilter = val; global.renderAll(); },
    setStudentFilter(val) { studentFilter = val || ''; global.renderAll(); },
    async select(id) {
      const chosen = records.find(r => r.id === id);
      if (!chosen) {
        global.notify?.('未找到该呈卷记录，请刷新列表重试。');
        return;
      }
      selected = id;
      highlightSelectedRow(id);
      workView()?.registerSubmissions?.(records);
      workView()?.openSubmissionModal?.(chosen, { showGotoEval: true });
      if (!chosen.viewedAt) {
        try {
          await store.markViewed(id);
          chosen.viewedAt = new Date().toISOString();
          markRowViewedInDom(id);
        } catch (_) {
          global.notify?.('成果已打开，但「已查看」状态保存失败。');
        }
      }
    }
  };

  document.addEventListener('input', e => {
    const inp = e.target && e.target.closest ? e.target.closest('input[data-tsub-search="input"]') : null;
    if (!inp) return;
    searchQuery = inp.value || '';
    updateTableInPlace();
  });

  document.addEventListener('change', e => {
    const sel = e.target && e.target.closest ? e.target.closest('select[data-tsub-filter]') : null;
    if (!sel) return;
    const kind = sel.getAttribute('data-tsub-filter');
    if (kind === 'chapter') global.DaoanTeacherSubmissions.setFilter(sel.value);
    else if (kind === 'student') global.DaoanTeacherSubmissions.setStudentFilter(sel.value);
  });

  document.addEventListener('click', e => {
    const btn = e.target && e.target.closest ? e.target.closest('button[data-tsub-action]') : null;
    if (!btn) return;
    const act = btn.getAttribute('data-tsub-action');
    const subId = btn.getAttribute('data-tsub-id') || '';
    if (act === 'refresh') {
      workView()?.invalidateCache?.();
      global.DaoanTeacherSubmissions.refresh();
    } else if (act === 'select') {
      global.DaoanTeacherSubmissions.select(subId);
    } else if (act === 'quick-download') {
      const idx = Number(btn.getAttribute('data-tsub-idx'));
      workView()?.downloadSingleFile?.(subId, idx, btn);
    } else if (act === 'quick-zip') {
      workView()?.downloadFilesZip?.(subId, btn);
    } else if (act === 'export-csv') {
      workView()?.downloadAssessmentsCsv?.(chapterFilter, btn);
    } else if (act === 'clear-search') {
      searchQuery = '';
      const inp = document.getElementById('tsubSearchInput');
      if (inp) { inp.value = ''; inp.focus(); }
      updateTableInPlace();
    }
  });

  store.subscribe(() => refresh({ silentOnly: !!workView()?.isModalOpen?.() }));
  // Throttled focus refresh: never interrupt an open modal or Save-As dialog!
  global.addEventListener('focus', () => {
    if (active()?.sec !== 'submissions') return;
    if (workView()?.isModalOpen?.()) return;
    if (Date.now() - lastFetchedAt < 30000) return;
    refresh();
  });
  document.addEventListener('DOMContentLoaded', () => refresh({ silentOnly: true }));
})(window);
