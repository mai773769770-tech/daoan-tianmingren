/* Teacher & Industry Mentor submission viewer: reads ALL 6 chapters from real backend API. */
(function (global) {
  'use strict';
  const store = global.DaoanSubmissions, esc = store.escape;
  let records = [], selected = null, loading = true, error = '', refreshToken = 0, chapterFilter = 'all';
  const roles = ['机动车驾驶员', '电动车骑乘者', '行人', '道路环境', '调查者'];
  const dimensions = ['生理', '心理', '行为'];
  const senses = ['望', '闻', '问', '切'];
  const active = () => global.teacherSubmissionContext?.();

  async function refresh() {
    const token = ++refreshToken;
    try {
      const all = await store.list();
      if (token !== refreshToken) return;
      records = all || [];
      if (selected && !records.some(r => r.id === selected)) selected = null;
      error = '';
    } catch (err) {
      error = err?.message || '无法从服务端读取学生成果，请稍后刷新。';
    }
    loading = false;
    if (active()?.sec === 'submissions') global.renderAll();
  }

  const filtered = () => records
    .filter(r => chapterFilter === 'all' || String(r.chapterId) === String(chapterFilter))
    .sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')));

  function ch6Process(p = {}) {
    const material = p.materialSnapshot;
    return `<details class="submission-process"><summary>展开个人审计与听证裁决过程</summary>${global.DaoanQualification.review(p.qualification)}<h4>独立首判 · 卷一打坐引擎</h4><p>优先排查对象：${esc(p.meditation?.notes?.what)}</p><p>判断依据：${esc(p.meditation?.notes?.why)}</p><p>待核证据：${esc(p.meditation?.notes?.reason)}</p><h4>30秒肃穆</h4><p>${p.solemn?.completed ? '已完成；不计入打坐次数' : '未完成'}</p><h4>四档裁决</h4>${Object.entries(p.verdicts || {}).map(([id, v]) => `<p>${esc(id)} · ${esc(v.band)}：${esc(v.reason)}</p>`).join('')}<h4>个人生命判决书</h4><p>${esc(p.soul)}</p></details>`;
  }

  function ch4Process(p = {}) {
    const rs = p.readStandard || {};
    const readSec = rs.accumulatedSeconds != null ? Number(rs.accumulatedSeconds) : Math.floor((Number(rs.accumulatedMs) || 0) / 1000);
    return `<details class="submission-process" open><summary>展开卷四把脉通衢过程与规范阅读记录</summary>${global.DaoanQualification.review(p.qualification)}
      <h4>JTG B05—2015 规范阅读记录</h4><p>累计有效阅读：${Math.floor(readSec / 60)}分${String(readSec % 60).padStart(2, '0')}秒 · ${rs.completed && readSec >= 300 ? '已完成确认（计2分）' : '未达5分钟或未确认（扣2分）'}</p>
      <h4>选点与规范</h4><p>具体位置：${esc(p.site?.location || '未填写')}</p><p>参考国家标准：${esc(p.site?.standards || '未填写')}</p><p>隐患、知识点、规范与机理分析：${esc(p.site?.survey || '未填写')}</p>
      <h4>整改处方</h4><p>${esc(p.prescription?.measures || '未填写')}</p></details>`;
  }

  function processView(p = {}) {
    return `<details class="submission-process"><summary>展开取证与分析过程</summary>${global.DaoanQualification.review(p.qualification)}
      <h4>四类线索辨析</h4><p>${Object.entries(p.decisions || {}).map(([id, value]) => esc(id) + '：' + esc(({ fact: '可核事实', verify: '待核线索', exclude: '排除材料' })[value] || value)).join(' · ')}</p>
      <h4>五方证据关联</h4>${roles.map((role, i) => `<p>${role}：${esc((p.assignments?.[i] || []).join(' / ')) || '未记录'}</p>`).join('')}
      <h4>经过链与待核链</h4><p>${esc(p.chain?.event)}</p><p>${esc(p.chain?.gap)}</p>
      <h4>独立首判</h4><p>${esc(p.judgment)}</p><p>依据：${esc(p.rationale)}</p>
      <h4>三维人因综合分析</h4>${roles.slice(0, 3).map((role, i) => `<strong>${role}</strong>${Object.prototype.hasOwnProperty.call(p.personAnalysis || {}, i) ? `<p style="white-space:pre-wrap">${esc(p.personAnalysis[i])}</p>` : dimensions.map((dim, j) => `<p>${dim}：${esc(p.matrix?.[i + '-' + j])}</p>`).join('')}`).join('')}</details>`;
  }

  function genericProcess(p = {}) {
    return `<details class="submission-process"><summary>展开过程与原答快照</summary><pre style="white-space:pre-wrap;font-size:12px;color:var(--ink-2);max-height:360px;overflow:auto;">${esc(JSON.stringify(p, null, 2).slice(0, 40000))}</pre></details>`;
  }

  function render() {
    const rows = filtered();
    const chosen = rows.find(r => r.id === selected);
    const kindLabel = k => (String(k || '').startsWith('chart_') ? 'Excel 图证（表' + String(k).slice(6) + '）' : ({ slides: '改善对策 PPT', audio: '音频讲解', image: '现场调查图片', report: '专题 / 诊断报告', mindmap: '思维导图', chart: 'Excel 图证' })[k] || '呈卷附件');
    return `<div class="submission-toolbar">
        <p class="note">实时汇集全部选课学生的六关正式呈卷与原文件（不按班级切割）。附件受角色鉴权保护，教师与行业导师均可下载查看。</p>
        <div class="actions" style="margin:0;">
          <select class="input-box" style="width:140px;" aria-label="按卷次筛选" data-tsub-filter="chapter">
            <option value="all" ${chapterFilter === 'all' ? 'selected' : ''}>全部六卷</option>
            ${[1, 2, 3, 4, 5, 6].map(n => `<option value="${n}" ${String(chapterFilter) === String(n) ? 'selected' : ''}>卷${'一二三四五六'[n - 1]}</option>`).join('')}
          </select>
          <button type="button" class="btn-outline" data-tsub-action="refresh">刷新成果列表</button>
        </div>
      </div>
      ${loading ? '<p class="note">正在从服务端读取成果匣…</p>' : error ? `<p role="alert">${esc(error)}</p>` : !rows.length ? '<p class="note">当前筛选条件下尚未收到正式呈卷。学生完成关卡呈卷后，过程记录与附件会立即出现在这里。</p>' : `<div class="submission-table"><table><thead><tr><th>学生 / 学号</th><th>卷次 / 版本 / 提交时间</th><th>附件</th><th>查看状态</th><th>操作</th></tr></thead><tbody>${rows.map(r => `<tr><td><strong>${esc(r.studentName)}</strong><div class="note tabular">${esc(r.studentNo || r.studentAccount)}</div></td><td>${esc(r.chapterTitle)} · v${r.version || 1}<div class="note tabular">${esc(new Date(r.submittedAt).toLocaleString('zh-CN'))}</div></td><td>${(r.files || []).map(f => esc(f.name)).join('<br>') || '过程与原答记录'}</td><td><span class="pill ${r.viewedAt ? 'jade' : 'gold'}">${r.viewedAt ? '已查看' : '待查看'}</span></td><td><button type="button" class="btn-outline" data-tsub-action="select" data-tsub-id="${esc(r.id)}">查看成果</button></td></tr>`).join('')}</tbody></table></div>`}
      ${chosen ? `<article class="submission-detail"><div class="card-title"><span>${esc(chosen.studentName)}（${esc(chosen.studentNo || chosen.studentAccount)}）· ${esc(chosen.chapterTitle || '个人成果')} · v${chosen.version || 1}</span><span class="pill jade">${chosen.viewedAt ? '已查看' : '待查看'}</span></div><p class="note">保留学生原始附件与服务端过程快照；点击下方可下载原文件或直接跳转四方评价工作台评分。</p><div class="actions"><button type="button" class="btn-primary" data-tsub-action="goto-eval" data-tsub-account="${esc(chosen.studentNo || chosen.studentAccount)}">去四方评价工作台评分</button></div>${(chosen.files || []).map((f, i) => `<div class="submission-file"><div><strong>${esc(f.name)}</strong><p class="note">${kindLabel(f.kind)} · ${store.size(f.size || 0)}${f.sha256 ? ' · SHA256 ' + esc(f.sha256.slice(0, 10)) : ''}</p></div><button type="button" class="btn-outline" data-tsub-action="download" data-tsub-idx="${i}">下载原文件</button>${f.kind === 'audio' ? `<button type="button" class="btn-outline" data-tsub-action="listen" data-tsub-idx="${i}">播放讲解</button>` : ''}</div>`).join('')}<div id="submissionAudio"></div>${chosen.chapterId === 6 ? ch6Process(chosen.process) : chosen.chapterId === 4 ? ch4Process(chosen.process) : chosen.chapterId === 2 ? processView(chosen.process) : genericProcess(chosen.process)}</article>` : ''}`;
  }

  const urls = new Set();
  function getFile(i) { return filtered().find(r => r.id === selected)?.files?.[i]; }
  function urlFor(blob) { const url = URL.createObjectURL(blob); urls.add(url); return url; }

  async function resolveFileBlob(f) {
    if (f?.blob instanceof Blob) return f.blob;
    if (f?.downloadUrl && global.DaoanApi) {
      return global.DaoanApi.fetchBlob(f.downloadUrl, 'teacher');
    }
    throw new Error('该附件缺少有效下载地址。');
  }

  global.DaoanTeacherSubmissions = {
    refresh,
    render,
    removeStudents(accounts) {
      const delSet = new Set((accounts || []).map(a => String(a ?? '')));
      if (!delSet.size) return;
      ++refreshToken; // Invalidate any in-flight older list response
      records = records.filter(r => !delSet.has(String(r.studentNo || r.studentAccount || '')));
      if (selected && !records.some(r => r.id === selected)) selected = null;
      if (active()?.sec === 'submissions') global.renderAll();
    },
    setFilter(val) { chapterFilter = val; global.renderAll(); },
    async select(id) {
      selected = id;
      try { await store.markViewed(id); } catch { global.notify?.('成果可查看，但查看状态保存失败。'); }
      await refresh();
    },
    async download(i) {
      const f = getFile(i);
      if (!f) return;
      try {
        const blob = await resolveFileBlob(f);
        const url = urlFor(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = f.name || 'attachment';
        a.click();
        setTimeout(() => { URL.revokeObjectURL(url); urls.delete(url); }, 60000);
      } catch (err) {
        global.notify?.(err.message || '附件下载失败。');
      }
    },
    async listen(i) {
      const f = getFile(i);
      const target = document.getElementById('submissionAudio');
      if (!f || !target) return;
      try {
        const blob = await resolveFileBlob(f);
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.src = urlFor(blob);
        audio.setAttribute('aria-label', f.name);
        target.replaceChildren(audio);
        audio.play().catch(() => global.notify?.('请点击播放器播放；若浏览器不支持此格式，可下载后收听。'));
      } catch (err) {
        global.notify?.(err.message || '音频加载失败。');
      }
    }
  };
  document.addEventListener('change', e => {
    const sel = e.target && e.target.closest ? e.target.closest('select[data-tsub-filter="chapter"]') : null;
    if (sel) global.DaoanTeacherSubmissions.setFilter(sel.value);
  });
  document.addEventListener('click', e => {
    const btn = e.target && e.target.closest ? e.target.closest('button[data-tsub-action]') : null;
    if (!btn) return;
    const act = btn.getAttribute('data-tsub-action');
    if (act === 'refresh') global.DaoanTeacherSubmissions.refresh();
    else if (act === 'select') global.DaoanTeacherSubmissions.select(btn.getAttribute('data-tsub-id') || '');
    else if (act === 'goto-eval') global.openSec?.('eval', btn.getAttribute('data-tsub-account') || '');
    else if (act === 'download') global.DaoanTeacherSubmissions.download(Number(btn.getAttribute('data-tsub-idx')));
    else if (act === 'listen') global.DaoanTeacherSubmissions.listen(Number(btn.getAttribute('data-tsub-idx')));
  });
  store.subscribe(refresh);
  global.addEventListener('focus', refresh);
  global.addEventListener('pagehide', () => urls.forEach(url => URL.revokeObjectURL(url)));
  document.addEventListener('DOMContentLoaded', refresh);
})(window);
