/* Unified lightweight API client for Daoan Tianmingren (auto-adapts /daoan/api and /api). */
(function (global) {
  'use strict';

  const STUDENT_SESSION_KEY = 'daoan_student_session';
  const STUDENT_TOKEN_KEY = 'daoan_student_token';
  const TEACHER_SESSION_KEY = 'daoan_teacher_session';
  const TEACHER_TOKEN_KEY = 'daoan_teacher_token';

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
      const v = localStorage.getItem(key);
      if (v) return v;
    } catch (_) {}
    try {
      return sessionStorage.getItem(key) || '';
    } catch (_) {
      return '';
    }
  }

  function writeStorage(key, value) {
    let wrote = false;
    try {
      localStorage.setItem(key, value);
      wrote = true;
    } catch (_) {}
    try {
      if (!wrote) sessionStorage.setItem(key, value);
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

  function setSession(portal, user, token) {
    const isTeacher = portal === 'teacher';
    try {
      if (token) {
        writeStorage(isTeacher ? TEACHER_TOKEN_KEY : STUDENT_TOKEN_KEY, token);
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
            defaultHash: user.role === 'industry' ? '#eval' : '#classes',
            loggedInAt: new Date().toISOString(),
            remember: true
          };
          writeStorage(TEACHER_SESSION_KEY, JSON.stringify(session));
          return session;
        } else {
          const session = {
            account: user.account,
            accountId: user.accountId || ('stu_' + user.account),
            name: user.name,
            role: 'student',
            mustChangePassword: !!user.mustChangePassword,
            motto: user.motto || '以零死亡为尺，以真本事为杖',
            classId: 'all',
            className: '道路交通安全工程 · 全体选课学生',
            rank: '猴子猴孙（审计师）',
            loggedInAt: new Date().toISOString(),
            remember: true
          };
          writeStorage(STUDENT_SESSION_KEY, JSON.stringify(session));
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
      const err = new Error((data && (data.message || data.detail)) || ('请求失败（HTTP ' + resp.status + '）'));
      err.status = resp.status;
      err.code = data && data.error ? data.error : 'HTTP_' + resp.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  async function uploadFile(file, chapterId, kind) {
    const fd = new FormData();
    fd.append('file', file, file.name || 'upload.bin');
    fd.append('chapter_id', String(chapterId));
    fd.append('kind', String(kind || 'attachment'));
    const data = await request('/files/upload', {
      method: 'POST',
      portal: 'student',
      body: fd
    });
    return data.file;
  }

  async function fetchBlob(url, portal) {
    const resp = await global.fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: getAuthHeaders(portal),
      cache: 'no-store'
    });
    if (!resp.ok) {
      throw new Error('附件下载失败（HTTP ' + resp.status + '）');
    }
    return resp.blob();
  }

  global.DaoanApi = {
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
    get: (path, opts) => request(path, Object.assign({}, opts, { method: 'GET' })),
    post: (path, body, opts) => request(path, Object.assign({}, opts, { method: 'POST', body })),
    put: (path, body, opts) => request(path, Object.assign({}, opts, { method: 'PUT', body })),
    patch: (path, body, opts) => request(path, Object.assign({}, opts, { method: 'PATCH', body })),
    del: (path, opts) => request(path, Object.assign({}, opts, { method: 'DELETE' }))
  };
})(window);
