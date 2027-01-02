/* Shared structured Chinese deliverable & attachment viewer for Teacher/Industry portal
 * Reused by BOTH #submissions centered xuan-paper modal and #eval upfront deliverable card. */
(function (global) {
  'use strict';

  const VOL_CHARS = '一二三四五六';
  const readableCache = new Map();
  const readableInflight = new Map();
  const subRegistry = new Map(); // submissionId -> latest normalized submission object
  const scopedObjectUrls = {
    modal: new Set(),
    lightbox: new Set(),
    eval: new Set(),
    audio: new Map() // `${scope}:${hostKey}` -> objectURL
  };
  const scopeTokens = {
    modal: 0,
    lightbox: 0,
    eval: 0
  };

  let activeModalSubId = '';
  let modalReturnFocus = null;
  let activeLightbox = null;

  function revokeScopeUrls(scope) {
    if (scope === 'all') {
      revokeScopeUrls('modal');
      revokeScopeUrls('lightbox');
      revokeScopeUrls('eval');
      revokeScopeUrls('audio');
      return;
    }
    if (scope === 'audio') {
      for (const u of scopedObjectUrls.audio.values()) {
        try { URL.revokeObjectURL(u); } catch (_) {}
      }
      scopedObjectUrls.audio.clear();
      return;
    }
    if (Object.hasOwn(scopeTokens, scope)) {
      scopeTokens[scope] += 1;
    }
    const bag = scopedObjectUrls[scope];
    if (bag) {
      for (const u of bag) {
        try { URL.revokeObjectURL(u); } catch (_) {}
      }
      bag.clear();
    }
    const prefix = scope + ':';
    for (const [k, u] of Array.from(scopedObjectUrls.audio.entries())) {
      if (k.startsWith(prefix)) {
        try { URL.revokeObjectURL(u); } catch (_) {}
        scopedObjectUrls.audio.delete(k);
      }
    }
  }

  function trackScopeUrl(scope, objUrl) {
    if (!objUrl) return;
    const bag = scopedObjectUrls[scope];
    if (bag) bag.add(objUrl);
  }

  function resolveFileUrl(f, opts = {}) {
    const base = global.DaoanApi?.detectApiBase ? global.DaoanApi.detectApiBase() : '/api';
    let url = String(f?.downloadUrl || '').trim();
    const fid = String(f?.id || f?.serverId || '').trim();
    if (!url && fid) {
      url = base + '/files/' + encodeURIComponent(fid) + '/download';
    } else if (url.startsWith('/api/') && base === '/daoan/api') {
      url = '/daoan' + url;
    } else if (url && !url.startsWith('/') && !/^https?:\/\//i.test(url)) {
      url = global.DaoanApi?.apiUrl ? global.DaoanApi.apiUrl(url) : (base + '/' + url);
    }
    if (url && opts.inline && !/[?&]inline=/.test(url)) {
      url += (url.includes('?') ? '&' : '?') + 'inline=1';
    }
    return url;
  }

  function bindImageWithAuthFallback(img, url, portal, scope, renderToken) {
    if (!img || !url) return;
    if (img.dataset.twvBound === url) return;
    img.dataset.twvBound = url;
    const myToken = renderToken ?? scopeTokens[scope];
    let triedFallback = false;
    img.onerror = () => {
      if (triedFallback) return;
      triedFallback = true;
      if (!global.DaoanApi?.fetchBlob) return;
      global.DaoanApi.fetchBlob(url, portal).then(blob => {
        if (!img.isConnected || scopeTokens[scope] !== myToken) return;
        const objUrl = URL.createObjectURL(blob);
        trackScopeUrl(scope, objUrl);
        img.src = objUrl;
      }).catch(() => {});
    };
    img.src = url;
  }

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  }

  function formatSize(n) {
    const bytes = Number(n) || 0;
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + ' MB';
    return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }

  function formatTime(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return String(iso);
      return d.toLocaleString('zh-CN');
    } catch (_) {
      return String(iso);
    }
  }

  function extOf(name) {
    const m = String(name || '').match(/\.([a-zA-Z0-9]+)$/);
    return m ? m[1].toLowerCase() : '';
  }

  function isImageFile(f) {
    const mime = String(f?.mimeType || f?.type || '').toLowerCase();
    const ext = extOf(f?.name || f?.originalName);
    return /^image\/(png|jpeg|jpg|webp|gif)/.test(mime) || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext);
  }

  function isAudioFile(f) {
    const mime = String(f?.mimeType || f?.type || '').toLowerCase();
    const ext = extOf(f?.name || f?.originalName);
    return mime.startsWith('audio/') || ['mp3', 'm4a', 'wav', 'ogg', 'aac', 'flac', 'webm'].includes(ext);
  }

  function kindLabel(k) {
    const s = String(k || '');
    if (s.startsWith('chart_')) return 'Excel 图证（表' + s.slice(6) + '）';
    return ({
      slides: '改善对策 PPT',
      audio: '音频讲解',
      image: '现场调查图片',
      photo: '现场图片',
      report: '专题 / 诊断报告',
      mindmap: '思维导图',
      chart: 'Excel 图证'
    })[s] || '呈卷附件';
  }

  function normalizeSub(sub) {
    if (!sub || typeof sub !== 'object') return null;
    const id = String(sub.id || sub.submissionId || '');
    if (!id) return null;
    const normalized = {
      id,
      submissionId: id,
      chapterId: Number(sub.chapterId) || 1,
      chapterTitle: sub.chapterTitle || ('卷' + (VOL_CHARS[(Number(sub.chapterId) || 1) - 1] || sub.chapterId)),
      version: Number(sub.version) || 1,
      studentAccount: String(sub.studentNo || sub.studentAccount || String(sub.studentId || '').replace(/^stu_/, '')),
      studentName: String(sub.studentName || sub.studentAccount || '学生'),
      submittedAt: sub.submittedAt || '',
      viewedAt: sub.viewedAt || '',
      process: sub.process && typeof sub.process === 'object' ? sub.process : {},
      files: Array.isArray(sub.files) ? sub.files : []
    };
    subRegistry.set(id, normalized);
    return normalized;
  }

  function registerSubmissions(list) {
    for (const item of (list || [])) normalizeSub(item);
  }

  function invalidateCache(submissionId) {
    if (submissionId) readableCache.delete(String(submissionId));
    else readableCache.clear();
  }

  async function fetchReadable(submissionId, portal = 'teacher', force = false) {
    const sid = String(submissionId || '');
    if (!sid) return null;
    if (!force && readableCache.has(sid)) return readableCache.get(sid);
    if (!force && readableInflight.has(sid)) return readableInflight.get(sid);
    if (!global.DaoanApi?.fetchReadableSubmission) return null;
    const p = global.DaoanApi.fetchReadableSubmission(sid, portal)
      .then(data => {
        if (data && data.ok) readableCache.set(sid, data);
        readableInflight.delete(sid);
        return data;
      })
      .catch(err => {
        readableInflight.delete(sid);
        throw err;
      });
    readableInflight.set(sid, p);
    return p;
  }

  function renderCollapsibleLongBody(tag, className, val) {
    const charCount = val.length;
    const lineCount = val.split('\n').length;
    const isLong = charCount > 420 || lineCount > 8;
    const inner = `<${tag}${className ? ` class="${className}"` : ''}>${esc(val)}</${tag}>`;
    if (!isLong) return inner;
    return `<div class="twv-collapsible is-collapsed" data-twv-char-count="${charCount}">
      ${inner}
      <button type="button" class="twv-expand-btn" data-twv-action="toggle-expand" aria-expanded="false">展开全文（共 ${charCount} 字）</button>
    </div>`;
  }

  function renderReadableSectionsHtml(readable, fallbackSub) {
    if (!readable || !Array.isArray(readable.sections) || !readable.sections.length) {
      return renderFallbackProcessHtml(fallbackSub);
    }
    return `<div class="twv-sections">
      ${readable.sections.map(sec => `
        <section class="twv-section" data-twv-sec="${esc(sec.id || '')}">
          <header class="twv-sec-head">
            <h4>${esc(sec.title || '过程记录')}</h4>
            ${sec.badge ? `<span class="twv-sec-badge tabular">${esc(sec.badge)}</span>` : ''}
          </header>
          <div class="twv-sec-body">
            ${(sec.items || []).map(item => {
              const kind = item.kind || 'text';
              const val = String(item.value ?? '');
              if (kind === 'kv') {
                return `<div class="twv-kv"><span class="twv-kv-label">${esc(item.label || '')}</span><span class="twv-kv-val">${esc(val)}</span></div>`;
              }
              if (kind === 'quote') {
                return `<div class="twv-block twv-quote"><div class="twv-block-label">${esc(item.label || '')}</div>${renderCollapsibleLongBody('blockquote', '', val)}</div>`;
              }
              if (kind === 'list') {
                const lines = val.split('\n').filter(Boolean);
                return `<div class="twv-block"><div class="twv-block-label">${esc(item.label || '')}</div><ul class="twv-list">${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul></div>`;
              }
              return `<div class="twv-block"><div class="twv-block-label">${esc(item.label || '')}</div>${renderCollapsibleLongBody('p', 'twv-text', val)}</div>`;
            }).join('')}
          </div>
        </section>
      `).join('')}
    </div>`;
  }

  function renderFallbackProcessHtml(sub) {
    const p = sub?.process || {};
    const cid = Number(sub?.chapterId) || 0;
    const qualHtml = [2, 4, 6].includes(cid) && global.DaoanQualification?.review
      ? global.DaoanQualification.review(p.qualification, cid)
      : '';
    const pieces = [];
    if (qualHtml) pieces.push(`<div class="twv-fallback-qual">${qualHtml}</div>`);
    if (cid === 4) {
      const rs = p.readStandard || {};
      const sec = rs.accumulatedSeconds != null ? Number(rs.accumulatedSeconds) : Math.floor((Number(rs.accumulatedMs) || 0) / 1000);
      pieces.push(`<div class="twv-block"><div class="twv-block-label">JTG B05—2015 规范阅读</div><p class="twv-text">累计 ${Math.floor(sec / 60)}分${String(sec % 60).padStart(2, '0')}秒 · ${rs.completed && sec >= 300 ? '已达标' : '未达标'}</p></div>`);
      pieces.push(`<div class="twv-block"><div class="twv-block-label">选点与诊断</div><p class="twv-text">${esc(p.site?.location || '未填写')}\n${esc(p.site?.survey || '')}</p></div>`);
      pieces.push(`<div class="twv-block"><div class="twv-block-label">整改处方</div><p class="twv-text">${esc(p.prescription?.measures || '未填写')}</p></div>`);
    } else if (cid === 6) {
      pieces.push(`<div class="twv-block"><div class="twv-block-label">独立首判</div><p class="twv-text">优先排查：${esc(p.meditation?.notes?.what || '未填写')}\n依据：${esc(p.meditation?.notes?.why || '未填写')}</p></div>`);
      pieces.push(`<div class="twv-block"><div class="twv-block-label">个人生命判决书</div><p class="twv-text">${esc(p.soul || '未填写')}</p></div>`);
    }
    if (!pieces.length) {
      pieces.push('<p class="twv-note">正在等待服务端中文结构化梳理，可展开下方原始快照对照。</p>');
    }
    return `<div class="twv-sections">${pieces.join('')}</div>`;
  }

  function renderAttachmentsHtml(sub, opts = {}) {
    const files = Array.isArray(sub.files) ? sub.files : [];
    const compact = opts.variant === 'eval';
    const zipBtn = files.length > 1
      ? `<button type="button" class="twv-btn-outline" data-twv-action="zip" data-twv-sub="${esc(sub.id)}">一键打包下载 ZIP（${files.length} 份）</button>`
      : '';
    if (!files.length) {
      return `<div class="twv-files-box is-empty">
        <div class="twv-files-head">
          <h5>呈卷原文件附件（0 份）</h5>
        </div>
        <p class="twv-note">本卷为过程实作呈卷（无单独上传附件），学生的完整过程作答已按中文分节整理在下方，可点击「导出成果单」保存或打印。</p>
      </div>`;
    }

    const images = [];
    const audios = [];
    const docs = [];
    files.forEach((f, idx) => {
      const entry = { f, idx };
      if (isImageFile(f)) images.push(entry);
      else if (isAudioFile(f)) audios.push(entry);
      else docs.push(entry);
    });

    const imageGridHtml = images.length ? `<div class="twv-img-grid">
      ${images.map(({ f, idx }) => {
        const fid = String(f.id || f.serverId || idx);
        const directUrl = resolveFileUrl(f);
        return `<figure class="twv-img-card">
          <button type="button" class="twv-img-thumb" data-twv-action="preview-image" data-twv-sub="${esc(sub.id)}" data-twv-idx="${idx}" aria-label="放大预览 ${esc(f.name || '图片')}">
            <img data-twv-img-src="${esc(directUrl)}" data-twv-file-id="${esc(fid)}" alt="${esc(f.name || '图片附件')}" loading="lazy" />
            <span class="twv-img-zoom-hint">点击放大</span>
          </button>
          <figcaption class="twv-img-meta">
            <strong title="${esc(f.name || '图片')}">${esc(f.name || '图片')}</strong>
            <span class="twv-file-sub tabular">${esc(kindLabel(f.kind))} · ${formatSize(f.size || f.sizeBytes)}</span>
            <button type="button" class="twv-btn-chip" data-twv-action="download" data-twv-sub="${esc(sub.id)}" data-twv-idx="${idx}">下载原图</button>
          </figcaption>
        </figure>`;
      }).join('')}
    </div>` : '';

    const audioListHtml = audios.length ? `<div class="twv-audio-list">
      ${audios.map(({ f, idx }) => `
        <div class="twv-audio-row">
          <div class="twv-file-info">
            <strong>${esc(f.name || '音频讲解')}</strong>
            <span class="twv-file-sub tabular">${esc(kindLabel(f.kind))} · ${formatSize(f.size || f.sizeBytes)}${f.sha256 ? ' · SHA256 ' + esc(String(f.sha256).slice(0, 8)) : ''}</span>
          </div>
          <div class="twv-audio-ops">
            <button type="button" class="twv-btn-outline" data-twv-action="play-audio" data-twv-sub="${esc(sub.id)}" data-twv-idx="${idx}">在线试听</button>
            <button type="button" class="twv-btn-primary" data-twv-action="download" data-twv-sub="${esc(sub.id)}" data-twv-idx="${idx}">下载原文件</button>
          </div>
          <div class="twv-audio-host" data-twv-audio-host="${esc(sub.id)}:${idx}"></div>
        </div>
      `).join('')}
    </div>` : '';

    const docListHtml = docs.length ? `<div class="twv-doc-list">
      ${docs.map(({ f, idx }) => `
        <div class="twv-doc-row">
          <div class="twv-file-info">
            <strong>${esc(f.name || '呈卷附件')}</strong>
            <span class="twv-file-sub tabular">${esc(kindLabel(f.kind))} · ${formatSize(f.size || f.sizeBytes)}${f.sha256 ? ' · SHA256 ' + esc(String(f.sha256).slice(0, 8)) : ''}</span>
          </div>
          <button type="button" class="twv-btn-primary" data-twv-action="download" data-twv-sub="${esc(sub.id)}" data-twv-idx="${idx}">下载原文件</button>
        </div>
      `).join('')}
    </div>` : '';

    return `<div class="twv-files-box ${compact ? 'is-compact' : ''}">
      <div class="twv-files-head">
        <h5>呈卷原文件附件（共 ${files.length} 份）</h5>
        <div class="twv-files-ops">${zipBtn}</div>
      </div>
      ${docListHtml}
      ${audioListHtml}
      ${imageGridHtml}
    </div>`;
  }

  function renderWorkCard(rawSub, opts = {}) {
    const sub = normalizeSub(rawSub);
    if (!sub) return '';
    const variant = opts.variant === 'eval' ? 'eval' : 'modal';
    const cached = readableCache.get(sub.id) || null;
    const rawJson = (() => {
      try {
        const plain = global.DaoanAssessmentStore?.plain ? global.DaoanAssessmentStore.plain(sub.process) : sub.process;
        return JSON.stringify(plain, null, 2).slice(0, 50000);
      } catch (_) {
        return '{}';
      }
    })();

    const headerHtml = variant === 'eval'
      ? `<header class="twv-card-head">
          <div class="twv-card-head-copy">
            <span class="twv-kicker">学生本卷成果与原文件 · 卷${VOL_CHARS[sub.chapterId - 1] || sub.chapterId}</span>
            <h4>${esc(sub.studentName)}（${esc(sub.studentAccount)}）· ${esc(sub.chapterTitle)}</h4>
            <p class="twv-meta tabular">提交于 ${esc(formatTime(sub.submittedAt))} · <span data-twv-summary="${esc(sub.id)}">${cached?.summary ? esc(cached.summary) : '正在载入中文摘要…'}</span></p>
          </div>
          <div class="twv-card-head-ops">
            <button type="button" class="twv-btn-outline" data-twv-action="open-modal" data-twv-sub="${esc(sub.id)}">弹窗精读</button>
            <button type="button" class="twv-btn-outline" data-twv-action="export-report" data-twv-sub="${esc(sub.id)}">导出成果单</button>
          </div>
        </header>`
      : `<div class="twv-modal-meta-strip">
          <span class="tabular">提交时间：${esc(formatTime(sub.submittedAt))}</span>
          <span class="twv-summary-text" data-twv-summary="${esc(sub.id)}">${cached?.summary ? esc(cached.summary) : '正在载入中文结构化梳理…'}</span>
        </div>`;

    const bodyHtml = cached
      ? renderReadableSectionsHtml(cached, sub)
      : `<div class="twv-loading-box" role="status">正在从服务端载入全卷中文结构化成果…</div>`;

    return `<div class="twv-root twv-variant-${variant}" data-twv-root="${esc(sub.id)}">
      ${headerHtml}
      ${renderAttachmentsHtml(sub, { variant })}
      <div class="twv-readable-wrap ${variant === 'eval' ? 'is-eval-scroll' : ''}" data-twv-readable="${esc(sub.id)}">
        ${bodyHtml}
      </div>
      <details class="twv-raw-details">
        <summary>查看原始数据快照（排障参考）</summary>
        <pre>${esc(rawJson)}</pre>
      </details>
    </div>`;
  }

  async function hydrateMediaAndReadable(container, rawSub, opts = {}) {
    const sub = normalizeSub(rawSub);
    if (!container || !sub) return;
    const portal = opts.portal || 'teacher';
    const scope = opts.scope || (container.id === 'daoanWorkModalDialog' ? 'modal' : 'eval');
    revokeScopeUrls(scope);
    const myToken = scopeTokens[scope];

    // 1. Hydrate image thumbnails: direct same-origin Cookie streaming first, automatic Bearer fetchBlob fallback
    const imgs = container.querySelectorAll('img[data-twv-img-src]');
    imgs.forEach(img => {
      const url = img.getAttribute('data-twv-img-src') || '';
      if (!url) return;
      bindImageWithAuthFallback(img, url, portal, scope, myToken);
    });

    // 2. Fetch and render structured Chinese sections from /api/submissions/{id}/readable
    const host = container.querySelector(`[data-twv-readable="${CSS.escape(sub.id)}"]`);
    if (!host) return;
    if (readableCache.has(sub.id)) {
      const data = readableCache.get(sub.id);
      if (scopeTokens[scope] !== myToken || !host.isConnected) return;
      host.innerHTML = renderReadableSectionsHtml(data, sub);
      const sumEl = container.querySelector(`[data-twv-summary="${CSS.escape(sub.id)}"]`);
      if (sumEl && data?.summary) sumEl.textContent = data.summary;
      return;
    }
    try {
      const data = await fetchReadable(sub.id, portal);
      if (!host.isConnected || scopeTokens[scope] !== myToken) return;
      host.innerHTML = renderReadableSectionsHtml(data, sub);
      const sumEl = container.querySelector(`[data-twv-summary="${CSS.escape(sub.id)}"]`);
      if (sumEl && data?.summary) sumEl.textContent = data.summary;
    } catch (_) {
      if (!host.isConnected || scopeTokens[scope] !== myToken) return;
      host.innerHTML = renderFallbackProcessHtml(sub);
    }
  }

  function buildExportReportHtml(sub, readable) {
    const sections = readable?.sections || [];
    const files = sub.files || [];
    const sectionsHtml = sections.length
      ? sections.map(sec => `
        <section class="sec">
          <div class="sec-head"><h2>${esc(sec.title || '')}</h2>${sec.badge ? `<span class="badge">${esc(sec.badge)}</span>` : ''}</div>
          ${(sec.items || []).map(item => `
            <div class="item">
              <div class="lbl">${esc(item.label || '')}</div>
              <div class="val">${esc(String(item.value ?? ''))}</div>
            </div>
          `).join('')}
        </section>
      `).join('')
      : `<section class="sec"><div class="sec-head"><h2>原始过程快照</h2></div><pre>${esc(JSON.stringify(sub.process || {}, null, 2))}</pre></section>`;

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(sub.studentName)} · ${esc(sub.chapterTitle)} · 成果存档单</title>
<style>
  body { margin: 0; padding: 28px 20px; background: #f4efe3; color: #1f1a16; font: 14px/1.75 "PingFang SC", "Microsoft YaHei", sans-serif; }
  .sheet { max-width: 860px; margin: 0 auto; background: #fbf8f1; border: 1px solid rgba(31,26,22,.16); border-top: 3px solid #2f5246; padding: 28px 32px; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 1px solid rgba(31,26,22,.14); padding-bottom: 16px; margin-bottom: 20px; }
  h1 { margin: 0 0 6px; font: 700 24px/1.35 "Songti SC", "STSong", serif; color: #1f1a16; }
  .meta { color: #5c5246; font-size: 13px; }
  .print-btn { padding: 7px 14px; background: #2f5246; color: #fffdf8; border: 1px solid #2f5246; border-radius: 2px; cursor: pointer; font-size: 13px; }
  .sec { margin-bottom: 20px; padding-bottom: 16px; border-bottom: 1px solid rgba(31,26,22,.1); }
  .sec:last-child { border-bottom: 0; }
  .sec-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 10px; }
  .sec h2 { margin: 0; font: 700 17px/1.4 "Songti SC", serif; color: #2f5246; }
  .badge { font-size: 12px; padding: 2px 8px; background: rgba(47,82,70,.1); color: #2f5246; border: 1px solid rgba(47,82,70,.28); }
  .item { margin-bottom: 10px; }
  .lbl { font-size: 12.5px; font-weight: 600; color: #5c5246; margin-bottom: 3px; }
  .val { white-space: pre-wrap; overflow-wrap: anywhere; background: #fffdf8; border: 1px solid rgba(31,26,22,.1); padding: 9px 12px; }
  ul.files { margin: 0; padding-left: 18px; }
  @media print { body { background: #fff; padding: 0; } .sheet { border: 0; padding: 0; } .print-btn { display: none; } }
</style>
</head>
<body>
<article class="sheet">
  <header class="head">
    <div>
      <h1>${esc(sub.studentName)}（${esc(sub.studentAccount)}）· ${esc(sub.chapterTitle)}</h1>
      <div class="meta">呈卷编号：${esc(sub.id)} · 提交时间：${esc(formatTime(sub.submittedAt))} · 附件数：${files.length} 份</div>
      ${readable?.summary ? `<div class="meta">摘要：${esc(readable.summary)}</div>` : ''}
    </div>
    <button type="button" class="print-btn" onclick="window.print()">打印 / 另存 PDF</button>
  </header>
  ${files.length ? `<section class="sec"><div class="sec-head"><h2>附件清单</h2><span class="badge">${files.length} 份</span></div><ul class="files">${files.map(f => `<li>${esc(f.name || '附件')}（${esc(kindLabel(f.kind))} · ${formatSize(f.size || f.sizeBytes)}）</li>`).join('')}</ul></section>` : ''}
  ${sectionsHtml}
</article>
</body>
</html>`;
  }

  async function exportReport(subId, triggerBtn) {
    const sub = subRegistry.get(String(subId || ''));
    if (!sub) return;
    const orig = triggerBtn ? triggerBtn.textContent : '';
    if (triggerBtn) { triggerBtn.disabled = true; triggerBtn.textContent = '生成中…'; }
    try {
      let readable = readableCache.get(sub.id) || null;
      if (!readable) {
        try { readable = await fetchReadable(sub.id, 'teacher'); } catch (_) {}
      }
      const html = buildExportReportHtml(sub, readable);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const vol = VOL_CHARS[sub.chapterId - 1] || sub.chapterId;
      a.download = `${sub.studentName}_卷${vol}_成果存档单.html`;
      a.style.display = 'none';
      (document.body || document.documentElement).appendChild(a);
      a.click();
      setTimeout(() => { try { a.remove(); URL.revokeObjectURL(url); } catch (_) {} }, 30000);
      global.notify?.('已导出成果单（打开即可浏览、打印或另存为 PDF）。');
    } catch (err) {
      global.notify?.(err?.message || '导出成果单失败。');
    } finally {
      if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = orig; }
    }
  }

  function ensureModalHost() {
    let backdrop = document.getElementById('daoanWorkModalBackdrop');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'daoanWorkModalBackdrop';
      backdrop.className = 'twv-modal-backdrop';
      backdrop.setAttribute('aria-hidden', 'true');
      backdrop.innerHTML = '<div class="twv-modal-dialog" id="daoanWorkModalDialog" role="dialog" aria-modal="true" aria-labelledby="twvModalTitle"></div>';
      document.body.appendChild(backdrop);
    }
    return {
      backdrop,
      dialog: document.getElementById('daoanWorkModalDialog')
    };
  }

  function openSubmissionModal(rawSub, opts = {}) {
    const sub = normalizeSub(rawSub);
    if (!sub) return;
    if (!activeModalSubId && document.activeElement instanceof HTMLElement) {
      modalReturnFocus = document.activeElement;
    }
    activeModalSubId = sub.id;
    const { backdrop, dialog } = ensureModalHost();
    const showGotoEval = opts.showGotoEval !== false;

    dialog.innerHTML = `
      <header class="twv-modal-head">
        <div class="twv-modal-head-title">
          <h3 id="twvModalTitle">${esc(sub.studentName)}（${esc(sub.studentAccount)}）· ${esc(sub.chapterTitle)}</h3>
          <span class="pill ${sub.viewedAt ? 'jade' : 'gold'}">${sub.viewedAt ? '已查看' : '已打开'}</span>
        </div>
        <div class="twv-modal-head-actions">
          ${showGotoEval ? `<button type="button" class="btn-primary" data-twv-action="goto-eval" data-twv-sub="${esc(sub.id)}">去四方评价评分 →</button>` : ''}
          <button type="button" class="btn-outline" data-twv-action="export-report" data-twv-sub="${esc(sub.id)}">导出成果单</button>
          <button type="button" class="twv-modal-close" data-twv-action="close-modal" aria-label="关闭成果详情弹窗">×</button>
        </div>
      </header>
      <div class="twv-modal-body" id="twvModalBody">
        ${renderWorkCard(sub, { variant: 'modal' })}
      </div>
    `;
    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
    document.body.classList.add('twv-modal-open');
    const closeBtn = dialog.querySelector('.twv-modal-close');
    if (closeBtn) { try { closeBtn.focus({ preventScroll: true }); } catch (_) {} }
    revokeScopeUrls('modal');
    hydrateMediaAndReadable(dialog, sub, { portal: opts.portal || 'teacher', scope: 'modal' });
  }

  function closeSubmissionModal() {
    if (!activeModalSubId) return;
    activeModalSubId = '';
    revokeScopeUrls('modal');
    const backdrop = document.getElementById('daoanWorkModalBackdrop');
    const dialog = document.getElementById('daoanWorkModalDialog');
    if (backdrop) {
      backdrop.classList.remove('is-open');
      backdrop.setAttribute('aria-hidden', 'true');
    }
    if (dialog) dialog.innerHTML = '';
    document.body.classList.remove('twv-modal-open');
    if (modalReturnFocus && modalReturnFocus.isConnected) {
      try { modalReturnFocus.focus({ preventScroll: true }); } catch (_) {}
    }
    modalReturnFocus = null;
  }

  function isModalOpen() {
    return !!activeModalSubId;
  }

  async function openImageLightbox(subId, idx) {
    const sub = subRegistry.get(String(subId || ''));
    const f = sub?.files?.[idx];
    if (!sub || !f) return;
    let lb = document.getElementById('daoanImgLightbox');
    if (!lb) {
      lb = document.createElement('div');
      lb.id = 'daoanImgLightbox';
      lb.className = 'twv-lightbox-backdrop';
      lb.setAttribute('aria-hidden', 'true');
      document.body.appendChild(lb);
    }
    revokeScopeUrls('lightbox');
    const lbToken = scopeTokens.lightbox;
    activeLightbox = { subId: sub.id, idx };
    const directUrl = resolveFileUrl(f);
    lb.innerHTML = `<div class="twv-lightbox-sheet" role="dialog" aria-modal="true" aria-label="图片附件预览">
      <header class="twv-lightbox-head">
        <strong>${esc(f.name || '图片附件')}</strong>
        <div class="twv-lightbox-ops">
          <button type="button" class="btn-outline" data-twv-action="download" data-twv-sub="${esc(sub.id)}" data-twv-idx="${idx}">下载原图</button>
          <button type="button" class="twv-modal-close" data-twv-action="close-lightbox" aria-label="关闭大图预览">×</button>
        </div>
      </header>
      <div class="twv-lightbox-stage">
        <img id="daoanLightboxImg" alt="${esc(f.name || '图片附件')}" />
      </div>
    </div>`;
    lb.classList.add('is-open');
    lb.setAttribute('aria-hidden', 'false');
    const lbImg = document.getElementById('daoanLightboxImg');
    if (lbImg && directUrl) {
      bindImageWithAuthFallback(lbImg, directUrl, 'teacher', 'lightbox', lbToken);
    }
  }

  function closeImageLightbox() {
    activeLightbox = null;
    revokeScopeUrls('lightbox');
    const lb = document.getElementById('daoanImgLightbox');
    if (lb) {
      lb.classList.remove('is-open');
      lb.setAttribute('aria-hidden', 'true');
      lb.innerHTML = '';
    }
  }

  async function playAudioInline(subId, idx, btn) {
    const sub = subRegistry.get(String(subId || ''));
    const f = sub?.files?.[idx];
    if (!sub || !f) return;
    const hostKey = sub.id + ':' + idx;
    const hosts = document.querySelectorAll(`[data-twv-audio-host="${CSS.escape(hostKey)}"]`);
    if (!hosts.length) return;
    const orig = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = '加载音频…'; }
    try {
      const mountAudio = (srcFactory, fallbackUrl) => {
        hosts.forEach(host => {
          const scopeName = host.closest('#daoanWorkModalDialog') ? 'modal' : 'eval';
          const scopedKey = scopeName + ':' + hostKey;
          const myToken = scopeTokens[scopeName];
          const prevUrl = scopedObjectUrls.audio.get(scopedKey);
          if (prevUrl) {
            try { URL.revokeObjectURL(prevUrl); } catch (_) {}
            scopedObjectUrls.audio.delete(scopedKey);
            scopedObjectUrls[scopeName]?.delete(prevUrl);
          }

          const audio = document.createElement('audio');
          audio.controls = true;
          audio.preload = 'metadata';
          audio.className = 'twv-audio-player';
          audio.setAttribute('aria-label', f.name || '音频讲解');
          if (fallbackUrl && global.DaoanApi?.fetchBlob) {
            let triedFallback = false;
            audio.onerror = () => {
              if (triedFallback) return;
              triedFallback = true;
              global.DaoanApi.fetchBlob(fallbackUrl, 'teacher').then(blob => {
                if (!audio.isConnected || scopeTokens[scopeName] !== myToken) return;
                const oldUrl = scopedObjectUrls.audio.get(scopedKey);
                if (oldUrl) {
                  try { URL.revokeObjectURL(oldUrl); } catch (_) {}
                  scopedObjectUrls[scopeName]?.delete(oldUrl);
                }
                const objUrl = URL.createObjectURL(blob);
                scopedObjectUrls.audio.set(scopedKey, objUrl);
                trackScopeUrl(scopeName, objUrl);
                audio.src = objUrl;
                audio.play?.().catch(() => {});
              }).catch(err => {
                global.notify?.(err?.message || '音频加载失败。');
              });
            };
          }
          audio.src = srcFactory(scopeName, scopedKey);
          host.replaceChildren(audio);
        });
        hosts[0].querySelector('audio')?.play?.().catch(() => {});
      };

      if (f.blob instanceof Blob) {
        mountAudio((scopeName, scopedKey) => {
          const objUrl = URL.createObjectURL(f.blob);
          scopedObjectUrls.audio.set(scopedKey, objUrl);
          trackScopeUrl(scopeName, objUrl);
          return objUrl;
        }, null);
      } else {
        const inlineUrl = resolveFileUrl(f, { inline: true });
        if (!inlineUrl) throw new Error('该音频缺少有效地址。');
        mountAudio(() => inlineUrl, inlineUrl);
      }
    } catch (err) {
      global.notify?.(err?.message || '音频加载失败。');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = orig; }
    }
  }

  async function downloadSingleFile(subId, idx, btn) {
    const sub = subRegistry.get(String(subId || ''));
    const f = sub?.files?.[idx];
    if (!f) return;
    if (f.blob instanceof Blob) {
      const url = URL.createObjectURL(f.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = f.name || 'attachment';
      a.style.display = 'none';
      (document.body || document.documentElement).appendChild(a);
      a.click();
      setTimeout(() => { try { a.remove(); URL.revokeObjectURL(url); } catch (_) {} }, 30000);
      return;
    }
    const dlUrl = resolveFileUrl(f);
    if (!dlUrl || !global.DaoanApi?.downloadFile) {
      global.notify?.('该附件缺少有效下载地址。');
      return;
    }
    await global.DaoanApi.downloadFile(dlUrl, f.name || 'attachment', 'teacher', btn);
  }

  async function downloadFilesZip(subId, btn) {
    const sub = subRegistry.get(String(subId || ''));
    if (!sub || !global.DaoanApi?.downloadFile) return;
    const vol = VOL_CHARS[sub.chapterId - 1] || sub.chapterId;
    const zipName = `${sub.studentName}_卷${vol}_附件合集.zip`;
    await global.DaoanApi.downloadFile(
      `/submissions/${encodeURIComponent(sub.id)}/files.zip`,
      zipName,
      'teacher',
      btn,
      { loadingText: '打包中…' }
    );
  }

  async function downloadAssessmentsCsv(chapterId, btn) {
    if (!global.DaoanApi?.downloadFile) return;
    const hasCh = chapterId && chapterId !== 'all' && Number(chapterId) >= 1 && Number(chapterId) <= 6;
    const qs = hasCh ? `?chapterId=${Number(chapterId)}` : '';
    const fname = hasCh
      ? `道安书院_卷${VOL_CHARS[Number(chapterId) - 1]}成绩与呈卷汇总.csv`
      : '道安书院_全班成绩与呈卷汇总.csv';
    await global.DaoanApi.downloadFile(
      '/assessments/export.csv' + qs,
      fname,
      'teacher',
      btn,
      { loadingText: '导出中…' }
    );
  }

  document.addEventListener('click', e => {
    if (e.target && e.target.id === 'daoanImgLightbox') {
      closeImageLightbox();
      return;
    }
    if (e.target && e.target.id === 'daoanWorkModalBackdrop') {
      closeSubmissionModal();
      return;
    }
    const btn = e.target && e.target.closest ? e.target.closest('[data-twv-action]') : null;
    if (!btn) return;
    const act = btn.getAttribute('data-twv-action');
    const subId = btn.getAttribute('data-twv-sub') || '';
    const idx = Number(btn.getAttribute('data-twv-idx'));
    if (act === 'close-modal') closeSubmissionModal();
    else if (act === 'close-lightbox') closeImageLightbox();
    else if (act === 'download') downloadSingleFile(subId, idx, btn);
    else if (act === 'zip') downloadFilesZip(subId, btn);
    else if (act === 'export-report') exportReport(subId, btn);
    else if (act === 'preview-image') openImageLightbox(subId, idx);
    else if (act === 'play-audio') playAudioInline(subId, idx, btn);
    else if (act === 'toggle-expand') {
      const wrap = btn.closest('.twv-collapsible');
      if (wrap) {
        const collapsed = wrap.classList.toggle('is-collapsed');
        const cnt = wrap.getAttribute('data-twv-char-count') || '';
        btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        btn.textContent = collapsed ? `展开全文（共 ${cnt} 字）` : '收起';
      }
    } else if (act === 'open-modal') {
      const sub = subRegistry.get(subId);
      if (sub) openSubmissionModal(sub, { showGotoEval: false });
    } else if (act === 'goto-eval') {
      const sub = subRegistry.get(subId);
      closeSubmissionModal();
      if (sub && typeof global.openSec === 'function') {
        global.openSec('eval', {
          account: sub.studentAccount,
          chapterId: sub.chapterId,
          submissionId: sub.id
        });
      }
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (activeLightbox) {
        e.preventDefault();
        closeImageLightbox();
      } else if (activeModalSubId) {
        e.preventDefault();
        closeSubmissionModal();
      }
    }
  });

  global.addEventListener('pagehide', () => {
    revokeScopeUrls('all');
  });

  global.DaoanTeacherWorkView = {
    registerSubmissions,
    normalizeSub,
    invalidateCache,
    fetchReadable,
    renderWorkCard,
    hydrateMediaAndReadable,
    revokeScopeUrls,
    openSubmissionModal,
    closeSubmissionModal,
    isModalOpen,
    downloadSingleFile,
    downloadFilesZip,
    downloadAssessmentsCsv,
    kindLabel,
    formatSize,
    isImageFile,
    isAudioFile
  };
})(window);
