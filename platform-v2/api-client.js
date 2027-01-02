/* Unified lightweight API client for Daoan Tianmingren (auto-adapts /daoan/api and /api). */
(function (global) {
  'use strict';

  const STUDENT_SESSION_KEY = 'daoan_student_session';
  const STUDENT_TOKEN_KEY = 'daoan_student_token';
  const TEACHER_SESSION_KEY = 'daoan_teacher_session';
  const TEACHER_TOKEN_KEY = 'daoan_teacher_token';

  /**
   * Standard RFC 4122 UUID v4 generator safe in non-secure HTTP contexts
   * (where crypto.randomUUID is undefined on public IP HTTP).
   */
  function uuid() {
    try {
      if (global.crypto && typeof global.crypto.randomUUID === 'function') {
        return global.crypto.randomUUID();
      }
    } catch (_) {}
    try {
      if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
        const bytes = new Uint8Array(16);
        global.crypto.getRandomValues(bytes);
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
      }
    } catch (_) {}
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function detectApiBase() {
    try {
      const p = String(global.location?.pathname || '/');
      if (p === '/daoan' || p.startsWith('/daoan/')) {
        return '/daoan/api';
      }
    } catch (_) {}
    return '/api';
  }

  function apiUrl(path) {
    const clean = String(path || '').startsWith('/') ? String(path) : '/' + String(path || '');
    if (clean.startsWith('/api/') || clean.startsWith('/daoan/api/')) {
      return clean;
    }
    return detectApiBase() + clean;
  }

  function detectPortal() {
    try {
      const p = String(global.location?.pathname || '');
      if (/teacher(?:-login)?\.html$/i.test(p)) return 'teacher';
      if (global.__DAOAN_TEACHER_SESSION__ && !global.__DAOAN_AUTH__?.studentSession) return 'teacher';
    } catch (_) {}
    return 'student';
  }

  function readStorage(key) {
    try {
      const s = sessionStorage.getItem(key);
      if (s) return s;
    } catch (_) {}
    try {
      return localStorage.getItem(key) || '';
    } catch (_) {
      return '';
    }
  }

  function isSessionOnlyStorage(key) {
    try {
      return !!sessionStorage.getItem(key) && !localStorage.getItem(key);
    } catch (_) {
      return false;
    }
  }

  function writeStorage(key, value, remember) {
    const useSession = remember === false;
    if (useSession) {
      try { sessionStorage.setItem(key, value); } catch (_) {}
      try { localStorage.removeItem(key); } catch (_) {}
      return;
    }
    let wroteLocal = false;
    try {
      localStorage.setItem(key, value);
      wroteLocal = true;
    } catch (_) {}
    try {
      if (!wroteLocal) sessionStorage.setItem(key, value);
      else sessionStorage.removeItem(key);
    } catch (_) {}
  }

  function removeStorage(key) {
    try { localStorage.removeItem(key); } catch (_) {}
    try { sessionStorage.removeItem(key); } catch (_) {}
  }

  function getToken(portal) {
    const which = portal || detectPortal();
    return readStorage(which === 'teacher' ? TEACHER_TOKEN_KEY : STUDENT_TOKEN_KEY);
  }

  function setSession(portal, user, token, remember) {
    const isTeacher = portal === 'teacher';
    const sessionKey = isTeacher ? TEACHER_SESSION_KEY : STUDENT_SESSION_KEY;
    const tokenKey = isTeacher ? TEACHER_TOKEN_KEY : STUDENT_TOKEN_KEY;
    const effectiveRemember = remember === undefined
      ? !isSessionOnlyStorage(sessionKey)
      : !!remember;
    try {
      if (token) {
        writeStorage(tokenKey, token, effectiveRemember);
      }
      if (user) {
        if (isTeacher) {
          const portalRole = user.role === 'industry' ? 'mentor' : user.role;
          const session = {
            account: user.account,
            name: user.name,
            role: portalRole,
            backendRole: user.role,
            roleLabel: user.roleLabel || (user.role === 'industry' ? '行业导师' : '任课教师'),
            mustChangePassword: !!user.mustChangePassword,
            defaultHash: user.role === 'industry' ? '#eval' : '#classes',
            loggedInAt: new Date().toISOString(),
            remember: effectiveRemember
          };
          writeStorage(sessionKey, JSON.stringify(session), effectiveRemember);
          return session;
        } else {
          const session = {
            account: user.account,
            accountId: user.accountId || ('stu_' + user.account),
            name: user.name,
            role: 'student',
            mustChangePassword: !!user.mustChangePassword,
            unlockAllChapters: !!user.unlockAllChapters,
            motto: user.motto || '以零死亡为尺，以真本事为杖',
            classId: 'all',
            className: '道路交通安全工程 · 全体选课学生',
            rank: '猴子猴孙（审计师）',
            loggedInAt: new Date().toISOString(),
            remember: effectiveRemember
          };
          writeStorage(sessionKey, JSON.stringify(session), effectiveRemember);
          return session;
        }
      }
    } catch (_) {}
    return null;
  }

  function clearSession(portal) {
    const isTeacher = (portal || detectPortal()) === 'teacher';
    removeStorage(isTeacher ? TEACHER_SESSION_KEY : STUDENT_SESSION_KEY);
    removeStorage(isTeacher ? TEACHER_TOKEN_KEY : STUDENT_TOKEN_KEY);
  }

  function getAuthHeaders(portal) {
    const which = portal || detectPortal();
    const headers = { 'X-Daoan-Portal': which };
    const token = getToken(which);
    if (token) headers.Authorization = 'Bearer ' + token;
    return headers;
  }

  let pwdRedirecting = false;
  function maybeRedirectPasswordChange(portal) {
    if (pwdRedirecting) return;
    try {
      const p = String(global.location?.pathname || '');
      if (/login\.html$/i.test(p)) return;
      pwdRedirecting = true;
      if (portal === 'teacher') {
        global.location.replace('teacher-login.html?pwd_required=1');
      } else {
        global.location.replace('student-login.html?pwd_required=1');
      }
    } catch (_) {}
  }

  function humanizeHttpError(status, data, fallbackLabel, isUpload) {
    const rawMsg = data && (data.message || data.detail);
    const str = typeof rawMsg === 'string' ? rawMsg.trim() : '';
    const looksHtml = /^<(?:!doctype|html|head|body|title|h[1-6]|center|p|div)\b/i.test(str) || /<\/(?:html|body|title|h1|center)>/i.test(str);
    if (str && !looksHtml) return str;
    if (status === 413) {
      return isUpload
        ? '文件超过 200 MB 上传上限，请压缩或拆分后再试。'
        : '请求数据体积超过 16 MB 限制，请精简内容后再试。';
    }
    if (status === 502 || status === 503 || status === 504) return '服务暂时繁忙或正在维护，请稍后重试（HTTP ' + status + '）。';
    if (status === 401) return '登录状态已失效，请重新登录。';
    if (status === 403) return '当前账号无权执行该操作（HTTP 403）。';
    return (fallbackLabel || '请求失败') + '（HTTP ' + status + '）';
  }

  async function request(path, options) {
    const opts = options || {};
    const portal = opts.portal || detectPortal();
    const headers = Object.assign({}, getAuthHeaders(portal), opts.headers || {});
    let body = opts.body;
    if (body !== undefined && body !== null && !(body instanceof FormData) && typeof body !== 'string') {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }
    const fetchOpts = {
      method: opts.method || 'GET',
      credentials: 'include',
      headers,
      body,
      cache: 'no-store'
    };
    if (opts.signal) fetchOpts.signal = opts.signal;

    const resp = await global.fetch(apiUrl(path), fetchOpts);
    let data = null;
    const ct = resp.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      data = await resp.json().catch(() => null);
    } else {
      const text = await resp.text().catch(() => '');
      data = text ? { message: text } : {};
    }
    if (!resp.ok || (data && data.ok === false)) {
      const code = data && (data.code || data.error) ? (data.code || data.error) : 'HTTP_' + resp.status;
      if (resp.status === 403 && code === 'PASSWORD_CHANGE_REQUIRED') {
        maybeRedirectPasswordChange(portal);
      }
      const isUploadReq = String(path || '').includes('/files/upload');
      const err = new Error(humanizeHttpError(resp.status, data, '请求失败', isUploadReq));
      err.status = resp.status;
      err.code = code;
      err.data = data;
      const retryHeader = resp.headers.get('retry-after');
      const retryVal = (data && data.retryAfter) || (retryHeader ? Number(retryHeader) : null);
      if (retryVal && Number.isFinite(Number(retryVal))) {
        err.retryAfter = Number(retryVal);
      }
      throw err;
    }
    return data;
  }

  async function uploadFile(file, chapterId, kind, options) {
    const opts = typeof options === 'function' ? { onProgress: options } : (options || {});
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
    const fd = new FormData();
    fd.append('file', file, file.name || 'upload.bin');
    fd.append('chapter_id', String(chapterId));
    fd.append('kind', String(kind || 'attachment'));

    if (!onProgress || typeof global.XMLHttpRequest !== 'function') {
      const data = await request('/files/upload', {
        method: 'POST',
        portal: 'student',
        body: fd
      });
      return data.file;
    }

    return new Promise((resolve, reject) => {
      const xhr = new global.XMLHttpRequest();
      const portal = 'student';
      const totalFallback = Number(file?.size) || 0;
      xhr.open('POST', apiUrl('/files/upload'), true);
      xhr.withCredentials = true;
      const headers = getAuthHeaders(portal);
      for (const [k, v] of Object.entries(headers)) {
        try { xhr.setRequestHeader(k, v); } catch (_) {}
      }
      if (xhr.upload) {
        xhr.upload.onprogress = evt => {
          const total = evt.lengthComputable && evt.total > 0 ? evt.total : totalFallback;
          const loaded = Number(evt.loaded) || 0;
          const pct = total > 0 ? Math.min(99, Math.round((loaded / total) * 100)) : 0;
          try { onProgress(pct, loaded, total); } catch (_) {}
        };
      }
      xhr.onload = () => {
        let data = null;
        const ct = xhr.getResponseHeader('content-type') || '';
        const text = xhr.responseText || '';
        if (ct.includes('application/json') || text.trim().startsWith('{')) {
          try { data = JSON.parse(text); } catch (_) { data = text ? { message: text } : {}; }
        } else {
          data = text ? { message: text } : {};
        }
        const ok = xhr.status >= 200 && xhr.status < 300;
        if (!ok || (data && data.ok === false)) {
          const code = data && (data.code || data.error) ? (data.code || data.error) : 'HTTP_' + xhr.status;
          if (xhr.status === 403 && code === 'PASSWORD_CHANGE_REQUIRED') {
            maybeRedirectPasswordChange(portal);
          }
          const err = new Error(humanizeHttpError(xhr.status, data, '上传失败', true));
          err.status = xhr.status;
          err.code = code;
          err.data = data;
          const retryHeader = xhr.getResponseHeader('retry-after');
          const retryVal = (data && data.retryAfter) || (retryHeader ? Number(retryHeader) : null);
          if (retryVal && Number.isFinite(Number(retryVal))) err.retryAfter = Number(retryVal);
          reject(err);
          return;
        }
        try { onProgress(100, totalFallback, totalFallback); } catch (_) {}
        resolve(data && data.file);
      };
      xhr.onerror = () => {
        const err = new Error('网络中断，文件上传失败，请检查网络后重试。');
        err.status = 0;
        err.code = 'NETWORK_ERROR';
        reject(err);
      };
      xhr.onabort = () => {
        const err = new Error('上传已取消。');
        err.status = 0;
        err.code = 'UPLOAD_ABORTED';
        reject(err);
      };
      xhr.send(fd);
    });
  }

  const BEARER_BLOB_MAX_BYTES = 100 * 1024 * 1024; // 104,857,600 bytes hard JS memory cap for Bearer-only fallback
  const BEARER_BYOB_CHUNK_CAP = 65536; // 64 KiB BYOB read window
  const BEARER_DEFAULT_READER_MARGIN = 1024 * 1024; // 1 MiB safety margin for non-BYOB fallback on chunked responses

  function parseExactContentLength(headers) {
    if (!headers || typeof headers.get !== 'function') return 0;
    const raw = headers.get('content-length');
    if (raw === null || raw === undefined) return 0;
    const s = String(raw).trim();
    if (!/^\d+$/.test(s)) return 0;
    const n = Number(s);
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
  }

  function parseGuardMaxBytes(headers) {
    if (!headers || typeof headers.get !== 'function') return 0;
    const candidates = [
      parseExactContentLength(headers),
      Number(headers.get('x-zip-estimated-bytes')) || 0,
      Number(headers.get('x-zip-total-bytes')) || 0
    ];
    return Math.max(0, ...candidates);
  }

  function makeBearerLimitError(maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    const err = new Error(`文件体积超过 ${maxMb} MB，当前令牌模式暂不支持浏览器内存缓冲下载，请使用正常登录态直接流式下载。`);
    err.status = 413;
    return err;
  }

  async function readResponseBoundedBlob(resp, maxBytes, exactContentLength) {
    const mime = resp.headers.get('content-type') || 'application/octet-stream';
    const hasExactContentLength = exactContentLength > 0 && exactContentLength <= maxBytes;

    // 1. Prefer BYOB byte-stream reader with zero-copy same-buffer continuation:
    //    NEVER calls value.slice(); sum of all live ArrayBuffers is ALWAYS === totalAllocated <= maxBytes!
    let byobReader = null;
    try {
      byobReader = resp.body.getReader({ mode: 'byob' });
    } catch (_) {
      byobReader = null;
    }

    if (byobReader) {
      const chunks = [];
      let totalAllocated = 0;
      let received = 0;
      let buf = null;
      let bufOffset = 0;
      try {
        while (true) {
          if (buf === null) {
            if (hasExactContentLength && received >= exactContentLength) {
              try { await byobReader.cancel(); } catch (_) {}
              break;
            }
            const allocBudget = maxBytes - totalAllocated;
            if (allocBudget <= 0) {
              // Filled maxBytes (104,857,600) bytes without seeing EOF and without matching exact Content-Length:
              // NEVER construct a truncated/corrupted Blob, NEVER allocate or read past maxBytes!
              chunks.length = 0;
              buf = null;
              bufOffset = 0;
              try { await byobReader.cancel(); } catch (_) {}
              throw makeBearerLimitError(maxBytes);
            }
            const targetRemaining = hasExactContentLength
              ? Math.min(allocBudget, Math.max(1, exactContentLength - totalAllocated))
              : allocBudget;
            const blockSize = Math.min(BEARER_BYOB_CHUNK_CAP, targetRemaining);
            buf = new ArrayBuffer(blockSize);
            bufOffset = 0;
            totalAllocated += blockSize;
          }

          const view = new Uint8Array(buf, bufOffset, buf.byteLength - bufOffset);
          buf = null; // buffer ownership transfers to BYOB read() until resolved
          const { done, value } = await byobReader.read(view);
          if (done) {
            if (bufOffset > 0 && value && value.buffer && value.buffer.byteLength >= bufOffset) {
              chunks.push(new Uint8Array(value.buffer, 0, bufOffset));
            }
            bufOffset = 0;
            break;
          }
          if (value && value.buffer) {
            const retBuf = value.buffer;
            const n = value.byteLength || 0;
            bufOffset += n;
            received += n;
            if (bufOffset >= retBuf.byteLength) {
              chunks.push(new Uint8Array(retBuf, 0, bufOffset));
              buf = null;
              bufOffset = 0;
            } else {
              // Same-buffer continuation: ZERO slice(), ZERO extra allocation!
              buf = retBuf;
            }
          }
        }
        return new Blob(chunks, { type: mime });
      } catch (readErr) {
        chunks.length = 0;
        buf = null;
        bufOffset = 0;
        try { await byobReader.cancel(); } catch (_) {}
        throw readErr;
      } finally {
        buf = null;
        bufOffset = 0;
        try { byobReader.releaseLock(); } catch (_) {}
      }
    }

    // 2. Fallback for legacy environments without BYOB streams: reserve 1 MiB margin on undeclared streams
    const reader = resp.body.getReader();
    const chunks = [];
    let received = 0;
    const preReadLimit = hasExactContentLength ? exactContentLength : Math.max(0, maxBytes - BEARER_DEFAULT_READER_MARGIN);
    try {
      while (true) {
        if (hasExactContentLength && received >= exactContentLength) {
          try { await reader.cancel(); } catch (_) {}
          break;
        }
        if (received >= preReadLimit) {
          chunks.length = 0;
          try { await reader.cancel(); } catch (_) {}
          throw makeBearerLimitError(maxBytes);
        }
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          if (received + value.byteLength > maxBytes) {
            chunks.length = 0;
            try { await reader.cancel(); } catch (_) {}
            throw makeBearerLimitError(maxBytes);
          }
          received += value.byteLength;
          chunks.push(value);
        }
      }
      return new Blob(chunks, { type: mime });
    } catch (readErr) {
      chunks.length = 0;
      try { await reader.cancel(); } catch (_) {}
      throw readErr;
    } finally {
      try { reader.releaseLock(); } catch (_) {}
    }
  }

  async function fetchBlob(url, portal, options) {
    const opts = options || {};
    const maxBytes = Number(opts.maxBytes) > 0 ? Number(opts.maxBytes) : 0;
    const resp = await global.fetch(apiUrl(url), {
      method: 'GET',
      credentials: 'include',
      headers: getAuthHeaders(portal),
      cache: 'no-store'
    });
    if (!resp.ok) {
      let msg = '附件下载失败（HTTP ' + resp.status + '）';
      try {
        const ct = resp.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const data = await resp.json();
          msg = humanizeHttpError(resp.status, data, '附件下载失败', false);
        }
      } catch (_) {}
      const err = new Error(msg);
      err.status = resp.status;
      throw err;
    }
    if (maxBytes > 0) {
      const guardMax = parseGuardMaxBytes(resp.headers);
      if (guardMax > maxBytes) {
        try { await resp.body?.cancel?.(); } catch (_) {}
        throw makeBearerLimitError(maxBytes);
      }
      if (resp.body && typeof resp.body.getReader === 'function') {
        const exactContentLength = parseExactContentLength(resp.headers);
        return readResponseBoundedBlob(resp, maxBytes, exactContentLength);
      }
    }
    return resp.blob();
  }

  function appendQueryParam(url, key, val) {
    const str = String(url || '');
    const sep = str.includes('?') ? '&' : '?';
    return str + sep + encodeURIComponent(key) + '=' + encodeURIComponent(val);
  }

  function triggerAnchorDownload(href, filename) {
    const a = document.createElement('a');
    a.href = href;
    if (filename) a.download = String(filename);
    a.rel = 'noopener';
    a.style.display = 'none';
    (document.body || document.documentElement).appendChild(a);
    a.click();
    setTimeout(() => { try { a.remove(); } catch (_) {} }, 150);
  }

  /**
   * Native browser streaming download via hidden same-origin <iframe>:
   * - 0 Response.blob() calls / 0 JS heap buffering for attachment streams (ZIP / CSV / single files)
   * - If the actual GET encounters a TOCTOU error (e.g. 409 MISSING_FILES / 503 / 507 JSON after HEAD 200),
   *   the browser loads the JSON response into the hidden same-origin iframe, triggering onload so we surface
   *   the exact error message via portal Toast instead of failing silently.
   */
  function triggerIframeDownload(href, portal, fallbackLabel) {
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.tabIndex = -1;
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      try { iframe.onload = null; iframe.onerror = null; } catch (_) {}
      try { iframe.remove(); } catch (_) {}
    };
    iframe.onload = () => {
      try {
        const doc = iframe.contentDocument;
        const rawText = (doc && doc.body ? doc.body.textContent : '') || '';
        const trimmed = rawText.trim();
        if (trimmed) {
          let parsed = null;
          if (trimmed.startsWith('{')) {
            try { parsed = JSON.parse(trimmed); } catch (_) {}
          }
          if (parsed && (parsed.ok === false || parsed.error || parsed.message || parsed.detail)) {
            const msg = humanizeHttpError(parsed.status || 409, parsed, fallbackLabel || '下载失败', false);
            notifyDownloadError(portal, msg);
          } else if (/MISSING_FILES|NO_FILES|ZIP_BUSY|INSUFFICIENT_STORAGE|ZIP_TOO_LARGE|NOT_FOUND|FORBIDDEN/i.test(trimmed)) {
            notifyDownloadError(portal, (fallbackLabel || '下载失败') + '，请稍后重试。');
          }
        }
      } catch (_) {
        // Ignore cross-origin / empty attachment navigation
      } finally {
        setTimeout(cleanup, 300);
      }
    };
    iframe.onerror = () => {
      notifyDownloadError(portal, (fallbackLabel || '下载失败') + '，请检查网络后重试。');
      cleanup();
    };
    (document.body || document.documentElement).appendChild(iframe);
    iframe.src = href;
    setTimeout(cleanup, 120000);
  }

  function notifyDownloadError(portal, message) {
    const text = String(message || '下载失败，请稍后重试。');
    try {
      if (typeof global.notify === 'function') { global.notify(text); return; }
      if (typeof global.showToast === 'function') { global.showToast(text); return; }
      if (typeof global.toast === 'function') { global.toast('下载失败', text); return; }
    } catch (_) {}
  }

  async function resolveHeadErrorMessage(targetUrl, probe, fallbackLabel, headers) {
    const errCode = (probe.headers.get('x-daoan-error') || '').trim();
    const missingCnt = Number(probe.headers.get('x-daoan-missing-count')) || 0;
    let errData = null;
    if ([400, 403, 404, 409, 413, 503, 507].includes(probe.status)) {
      let errCtrl = null;
      try {
        errCtrl = typeof AbortController === 'function' ? new AbortController() : null;
        const detailResp = await global.fetch(targetUrl, {
          method: 'GET',
          credentials: 'include',
          headers: headers || undefined,
          cache: 'no-store',
          signal: errCtrl ? errCtrl.signal : undefined
        });
        const ct = (detailResp.headers.get('content-type') || '').toLowerCase();
        if (!detailResp.ok && ct.includes('application/json')) {
          errData = await detailResp.json().catch(() => null);
        } else {
          try { errCtrl?.abort(); } catch (_) {}
          try { await detailResp.body?.cancel?.(); } catch (_) {}
        }
      } catch (_) {}
    }
    if (errData && (errData.message || errData.detail)) {
      return humanizeHttpError(probe.status, errData, fallbackLabel, false);
    }
    if (probe.status === 409 || errCode === 'MISSING_FILES') {
      return missingCnt > 0
        ? `有 ${missingCnt} 份原文件在服务端缺失或不可读，无法打包完整压缩包。`
        : '部分原文件在服务端缺失，暂无法打包完整压缩包。';
    }
    if (probe.status === 400 || errCode === 'NO_FILES') {
      return '该呈卷暂无可打包下载的有效附件。';
    }
    if (probe.status === 413 || errCode === 'ZIP_TOO_LARGE') {
      return '附件总大小超过单次打包上限，请逐个下载原文件。';
    }
    if (probe.status === 503 || errCode === 'ZIP_BUSY') {
      return '打包队列繁忙，请稍候重试。';
    }
    if (probe.status === 507 || errCode === 'INSUFFICIENT_STORAGE') {
      return '服务器临时空间不足，暂无法打包完整压缩包，请逐个下载原文件。';
    }
    return humanizeHttpError(probe.status, errData, fallbackLabel, false);
  }

  /**
   * Unified safe streaming download helper:
   * - Shows immediate disabled/loading feedback on triggerBtn and restores in finally
   * - For single-file endpoints (/files/{id}/download), probes 1 byte via Cookie (Range: bytes=0-0)
   *   then triggers native browser streaming <a download> mounted to document.body (zero JS Blob!)
   * - For ZIP (/submissions/{id}/files.zip) and CSV (/assessments/export.csv), preflights via Cookie HEAD
   *   then triggers native browser streaming <a download> mounted to document.body (zero JS Blob!)
   * - Only falls back to authenticated fetch + Blob when running Bearer-only (Cookie 401),
   *   with a 100 MiB JS memory safety cap
   * - Surfaces any errors via portal Toast instead of failing silently
   */
  async function downloadFile(url, filename, portal, triggerBtn, options) {
    const which = portal || detectPortal();
    const opts = options || {};
    const btn = triggerBtn && triggerBtn.nodeType === 1 ? triggerBtn : null;
    if (btn && btn.dataset.daoanDownloading === '1') return false;

    const origText = btn ? btn.textContent : '';
    const origDisabled = btn ? btn.disabled : false;
    if (btn) {
      btn.dataset.daoanDownloading = '1';
      btn.disabled = true;
      btn.textContent = opts.loadingText || '下载中…';
    }

    try {
      let targetUrl = apiUrl(url);
      const isSingleFileDownload = /\/files\/[^/?#]+\/download(?:\?|$)/.test(targetUrl);
      const isZipDownload = /\/submissions\/[^/?#]+\/files\.zip(?:\?|$)/.test(targetUrl);
      const isCsvDownload = /\/assessments\/export\.csv(?:\?|$)/.test(targetUrl);
      const isHeadPreflightDownload = isZipDownload || isCsvDownload;

      if (isSingleFileDownload && !/[?&]download=/.test(targetUrl)) {
        targetUrl = appendQueryParam(targetUrl, 'download', '1');
      }
      const safeName = String(filename || '').trim() || 'download';

      if (opts.forceBlob !== true) {
        if (isSingleFileDownload) {
          let controller = null;
          try {
            controller = typeof AbortController === 'function' ? new AbortController() : null;
            const probe = await global.fetch(targetUrl, {
              method: 'GET',
              credentials: 'include',
              headers: { Range: 'bytes=0-0' },
              cache: 'no-store',
              signal: controller ? controller.signal : undefined
            });
            if (probe.status === 206 || probe.ok) {
              try { controller?.abort(); } catch (_) {}
              try { await probe.body?.cancel?.(); } catch (_) {}
              triggerIframeDownload(targetUrl, which, '文件下载失败');
              return true;
            }
            if (probe.status !== 401) {
              let errData = null;
              try {
                if ((probe.headers.get('content-type') || '').includes('application/json')) {
                  errData = await probe.json();
                }
              } catch (_) {}
              const err = new Error(humanizeHttpError(probe.status, errData, '文件下载失败', false));
              err.status = probe.status;
              throw err;
            }
          } catch (probeErr) {
            if (probeErr && probeErr.status && probeErr.status !== 401) throw probeErr;
          }
        } else if (isHeadPreflightDownload) {
          const fallbackLabel = isZipDownload ? '打包下载失败' : '成绩导出失败';
          try {
            const probe = await global.fetch(targetUrl, {
              method: 'HEAD',
              credentials: 'include',
              cache: 'no-store'
            });
            if (probe.ok) {
              triggerIframeDownload(targetUrl, which, fallbackLabel);
              return true;
            }
            if (probe.status !== 401) {
              const msg = await resolveHeadErrorMessage(targetUrl, probe, fallbackLabel, null);
              const err = new Error(msg);
              err.status = probe.status;
              throw err;
            }
            // 401 on Cookie-only HEAD -> fall through to Bearer-only Blob fallback
          } catch (probeErr) {
            if (probeErr && probeErr.status && probeErr.status !== 401) throw probeErr;
          }
        }
      }

      // Bearer-only (no Cookie) or explicit forceBlob fallback: pre-check size cap before buffering in JS memory
      if (isHeadPreflightDownload) {
        const fallbackLabel = isZipDownload ? '打包下载失败' : '成绩导出失败';
        const authHdrs = getAuthHeaders(which);
        const headResp = await global.fetch(targetUrl, {
          method: 'HEAD',
          credentials: 'include',
          headers: authHdrs,
          cache: 'no-store'
        });
        if (!headResp.ok) {
          const msg = await resolveHeadErrorMessage(targetUrl, headResp, fallbackLabel, authHdrs);
          const err = new Error(msg);
          err.status = headResp.status;
          throw err;
        }
        const guardMax = parseGuardMaxBytes(headResp.headers);
        if (guardMax > BEARER_BLOB_MAX_BYTES) {
          throw makeBearerLimitError(BEARER_BLOB_MAX_BYTES);
        }
      }

      const blob = await fetchBlob(targetUrl, which, { maxBytes: BEARER_BLOB_MAX_BYTES });
      const blobUrl = URL.createObjectURL(blob);
      triggerAnchorDownload(blobUrl, safeName);
      setTimeout(() => { try { URL.revokeObjectURL(blobUrl); } catch (_) {} }, 60000);
      return true;
    } catch (err) {
      const msg = err?.message || '文件下载失败，请稍后重试。';
      if (opts.silent !== true) notifyDownloadError(which, msg);
      if (opts.rethrow) throw err;
      return false;
    } finally {
      if (btn) {
        delete btn.dataset.daoanDownloading;
        btn.disabled = origDisabled;
        btn.textContent = origText;
      }
    }
  }

  async function fetchReadableSubmission(submissionId, portal) {
    return request('/submissions/' + encodeURIComponent(String(submissionId || '')) + '/readable', {
      method: 'GET',
      portal: portal || detectPortal()
    });
  }

  async function submitGate(chapterId, answers, bankVersion) {
    const body = { answers: answers || {} };
    if (bankVersion) body.bankVersion = String(bankVersion);
    return request('/progress/chapters/' + Number(chapterId) + '/gate-submit', {
      method: 'POST',
      portal: 'student',
      body
    });
  }

  async function startMeditation(chapterId) {
    return request('/progress/chapters/' + Number(chapterId) + '/meditation/start', {
      method: 'POST',
      portal: 'student',
      body: {}
    });
  }

  async function completeMeditation(chapterId, payload) {
    return request('/progress/chapters/' + Number(chapterId) + '/meditation/complete', {
      method: 'POST',
      portal: 'student',
      body: payload || {}
    });
  }

  async function setCh6SolemnState(action, clientSeq) {
    const body = { action: String(action || '') };
    if (clientSeq !== undefined && clientSeq !== null && Number.isFinite(Number(clientSeq))) {
      body.clientSeq = Math.max(0, Math.floor(Number(clientSeq)));
    }
    return request('/progress/chapters/6/solemn', {
      method: 'POST',
      portal: 'student',
      body
    });
  }

  async function fetchAuthConfig() {
    try {
      const res = await request('/auth/config', { method: 'GET' });
      return res || { ok: true, demoMode: false, appEnv: 'production', selfRegistrationEnabled: true };
    } catch (_) {
      return { ok: false, demoMode: false, appEnv: 'unknown', selfRegistrationEnabled: true };
    }
  }

  async function registerStudent(payload) {
    return request('/auth/register', {
      method: 'POST',
      portal: 'student',
      body: payload || {}
    });
  }

  async function setStudentChapterAccess(account, unlockAllChapters, expectedUserId) {
    const body = { unlockAllChapters: !!unlockAllChapters };
    if (expectedUserId !== undefined && expectedUserId !== null) {
      const uid = Number(expectedUserId);
      if (Number.isInteger(uid) && uid > 0) {
        body.expectedUserId = uid;
      }
    }
    return request('/admin/students/' + encodeURIComponent(String(account || '')) + '/chapter-access', {
      method: 'PATCH',
      portal: 'teacher',
      body
    });
  }

  global.DaoanApi = {
    uuid,
    detectApiBase,
    apiUrl,
    detectPortal,
    getToken,
    setSession,
    clearSession,
    getAuthHeaders,
    request,
    uploadFile,
    fetchBlob,
    downloadFile,
    fetchReadableSubmission,
    submitGate,
    startMeditation,
    completeMeditation,
    setCh6SolemnState,
    fetchAuthConfig,
    registerStudent,
    setStudentChapterAccess,
    get: (path, opts) => request(path, Object.assign({}, opts, { method: 'GET' })),
    post: (path, body, opts) => request(path, Object.assign({}, opts, { method: 'POST', body })),
    put: (path, body, opts) => request(path, Object.assign({}, opts, { method: 'PUT', body })),
    patch: (path, body, opts) => request(path, Object.assign({}, opts, { method: 'PATCH', body })),
    del: (path, opts) => request(path, Object.assign({}, opts, { method: 'DELETE' }))
  };
})(window);
