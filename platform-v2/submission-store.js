/* Backend-synced coursework storage with IndexedDB local cache & Review-mode isolation. */
(function (global) {
  'use strict';
  const DB_NAME = 'daoan-coursework-v1';
  let connection;
  const reviewDrafts = new Map();
  const listeners = new Set();
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('daoan-coursework') : null;
  const changed = () => listeners.forEach(fn => { try { fn(); } catch (_) {} });
  if (channel) channel.onmessage = changed;

  // Server hydrated caches (in-memory for active session)
  let serverChapters = {};
  let serverReadingCh4 = null;
  let hydratedAccount = '';
  let hydratePromise = null;
  const syncTimers = new Map();
  const submittedMarkers = new Set();

  function useBackend() {
    if (!global.DaoanApi) return false;
    if (global.DaoanReview?.active) return false;
    if (global.__DAOAN_AUTH__?.mode === 'teacher_preview') return false;
    return true;
  }

  function isStudentAuthed() {
    return useBackend() && global.__DAOAN_AUTH__?.mode === 'student' && !!global.__DAOAN_AUTH__?.studentSession?.account;
  }

  function isTeacherAuthed() {
    return useBackend() && !!global.__DAOAN_TEACHER_SESSION__?.account;
  }

  function stripNonJson(value, depth = 0) {
    if (depth > 8) return undefined;
    if (value instanceof Blob) return { name: value.name || 'file', size: value.size || 0, type: value.type || '', pendingUpload: true };
    if (typeof value === 'string') return value.startsWith('data:') && value.length > 4096 ? '[inline-data-omitted]' : value;
    if (Array.isArray(value)) return value.slice(0, 120).map(v => stripNonJson(v, depth + 1));
    if (value && typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        if (k === 'blob' || k === 'submission' || k === 'saving') continue;
        const cleaned = stripNonJson(v, depth + 1);
        if (cleaned !== undefined) out[k] = cleaned;
      }
      return out;
    }
    return value;
  }

  function open() {
    return connection ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('drafts', { keyPath: 'id' });
        req.result.createObjectStore('submissions', { keyPath: 'id' });
      };
      req.onsuccess = () => { req.result.onversionchange = () => { req.result.close(); connection = null; }; resolve(req.result); };
      req.onerror = () => { connection = null; reject(req.error); };
      req.onblocked = () => { connection = null; reject(new Error('请关闭旧版本页面后重试')); };
    });
  }

  async function transaction(storeName, mode, action) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      let result;
      const req = action(tx.objectStore(storeName));
      req.onsuccess = () => { result = req.result; };
      tx.oncomplete = () => resolve(result);
      tx.onabort = tx.onerror = () => reject(tx.error || new Error('浏览器存储失败'));
    });
  }

  const identity = (chapterId = 2) => {
    const auth = global.__DAOAN_AUTH__;
    const session = auth?.studentSession;
    return {
      courseId: global.DAOAN_DATA?.course?.id || 'CRS-2026-AUT-01',
      classId: 'all',
      studentId: auth?.mode === 'teacher_preview'
        ? 'preview:' + auth.teacherSession.account
        : (global.DAOAN_DATA?.student?.accountId || ('stu_' + (session?.account || 'guest'))),
      chapterId
    };
  };

  const draftId = (chapterId = 2) => Object.values(identity(chapterId)).join(':');

  function legacyStorageKey(chapterId, account) {
    const enc = encodeURIComponent(account);
    if (chapterId === 1) return 'daoan.guanlan.platform.v3:' + enc;
    if (chapterId === 3) return 'daoan.zhixing.platform.v1:' + enc;
    if (chapterId === 5) return 'daoan.jianwang.platform.v5:' + enc;
    return '';
  }

  async function hydrateFromServer(force = false) {
    if (!isStudentAuthed()) return { chapters: {}, readingCh4: null };
    const acc = global.__DAOAN_AUTH__.studentSession.account;
    if (!force && hydratedAccount === acc && hydratePromise) return hydratePromise;
    hydratedAccount = acc;
    hydratePromise = (async () => {
      try {
        const res = await global.DaoanApi.get('/progress', { portal: 'student' });
        serverChapters = res.chapters || {};
        serverReadingCh4 = res.readingCh4 || null;
        // Hydrate ch1 / ch3 / ch5 localStorage if server has data and local is empty
        for (const chId of [1, 3, 5]) {
          const entry = serverChapters[String(chId)];
          const snap = entry?.snapshot;
          const k = legacyStorageKey(chId, acc);
          if (k && snap && typeof snap === 'object' && Object.keys(snap).length > 0) {
            try {
              const localRaw = localStorage.getItem(k);
              if (!localRaw) {
                localStorage.setItem(k, JSON.stringify(snap));
              } else {
                const localObj = JSON.parse(localRaw);
                // If server has submission/done and local doesn't, server wins
                if ((snap.done && !localObj.done) || (snap.submission && !localObj.submission)) {
                  localStorage.setItem(k, JSON.stringify(snap));
                }
              }
            } catch (_) {}
          }
        }
        return { chapters: serverChapters, readingCh4: serverReadingCh4 };
      } catch (_) {
        return { chapters: serverChapters, readingCh4: serverReadingCh4 };
      }
    })();
    return hydratePromise;
  }

  function scheduleServerProgressSave(chapterId, payload) {
    if (!isStudentAuthed() || ![1, 2, 3, 4, 5, 6].includes(Number(chapterId))) return;
    const ch = Number(chapterId);
    const prev = syncTimers.get(ch);
    if (prev) clearTimeout(prev);
    syncTimers.set(ch, setTimeout(async () => {
      syncTimers.delete(ch);
      try {
        if (global.state) global.state.draftUnsynced = false;
        await global.DaoanApi.put('/progress/' + ch, payload, { portal: 'student' });
      } catch (_) {
        if (global.state) global.state.draftUnsynced = true;
      }
    }, 450));
  }

  async function getDraft(chapterKey = 2) {
    if (global.DaoanReview?.active) {
      return structuredClone(reviewDrafts.get(chapterKey));
    }
    let localRow = null;
    try {
      localRow = await transaction('drafts', 'readonly', s => s.get(draftId(chapterKey)));
    } catch (_) {}

    if (isStudentAuthed()) {
      await hydrateFromServer();
      const qMatch = /^qualification-(\d)$/.exec(String(chapterKey));
      if (qMatch) {
        const ch = qMatch[1];
        const gateData = serverChapters[ch]?.gateData;
        if (gateData && Object.keys(gateData).length > 0) {
          const localAttempts = localRow?.data?.attempts?.length || 0;
          const serverAttempts = gateData.attempts?.length || 0;
          if (!localRow || serverAttempts >= localAttempts) {
            return { id: draftId(chapterKey), data: structuredClone(gateData) };
          }
        }
      } else if ([2, 4, 6].includes(Number(chapterKey))) {
        const snap = serverChapters[String(chapterKey)]?.snapshot;
        if (snap && Object.keys(snap).length > 0) {
          if (!localRow || !localRow.data) {
            return { id: draftId(chapterKey), data: structuredClone(snap) };
          }
        }
      }
    }
    return localRow;
  }

  async function putDraft(data, chapterKey = 2) {
    if (global.DaoanReview?.active) {
      reviewDrafts.set(chapterKey, { id: draftId(chapterKey), data: structuredClone(data) });
      return;
    }
    try {
      await transaction('drafts', 'readwrite', s => s.put({ id: draftId(chapterKey), data }));
    } catch (_) {}

    if (isStudentAuthed()) {
      const qMatch = /^qualification-(\d)$/.exec(String(chapterKey));
      if (qMatch) {
        const ch = Number(qMatch[1]);
        const cleanGate = stripNonJson(data);
        serverChapters[String(ch)] = Object.assign({}, serverChapters[String(ch)], { gateData: cleanGate });
        scheduleServerProgressSave(ch, { gate_data: cleanGate });
      } else if ([2, 4, 6].includes(Number(chapterKey))) {
        const ch = Number(chapterKey);
        const cleanSnap = stripNonJson(data);
        const medData = ch === 2
          ? { noAiActive: !!(data?.thinking && !data?.thoughtDone), started: data?.meditationStartedAt || null, sealed: data?.meditationSealedAt || null }
          : ch === 6
            ? { noAiActive: !!(data?.accepted && !data?.meditation?.sealed), started: data?.meditation?.started || null, sealed: data?.meditation?.sealed || null }
            : {};
        serverChapters[String(ch)] = Object.assign({}, serverChapters[String(ch)], { snapshot: cleanSnap, meditationData: medData });
        scheduleServerProgressSave(ch, { snapshot: cleanSnap, meditation_data: medData });
      }
    }
  }

  function syncLegacyChapter(chapterId, saved) {
    if (!isStudentAuthed() || ![1, 3, 5].includes(Number(chapterId)) || !saved || typeof saved !== 'object') return;
    const ch = Number(chapterId);
    const cleanSnap = stripNonJson(saved);
    const gateData = saved.gate && typeof saved.gate === 'object' ? stripNonJson(saved.gate) : {};
    let medData = {};
    if (ch === 1) {
      medData = { noAiActive: !!(saved.started && !saved.sealed), started: saved.started || null, sealed: saved.sealed || null };
    } else if (ch === 5) {
      medData = { noAiActive: !!(saved.claimed && saved.step !== 0 && !saved.initialSeal), started: saved.started || null, sealed: saved.initialSeal || null };
    }
    serverChapters[String(ch)] = Object.assign({}, serverChapters[String(ch)], { gateData, meditationData: medData, snapshot: cleanSnap });
    scheduleServerProgressSave(ch, { gate_data: gateData, meditation_data: medData, snapshot: cleanSnap });

    // Auto-submit to backend submissions table when formal completion timestamp appears
    const stamp = ch === 1 ? saved.done : (saved.submission?.ts || saved.submission?.at);
    const marker = `${ch}:${stamp}`;
    if (stamp && !submittedMarkers.has(marker)) {
      submittedMarkers.add(marker);
      const titles = { 1: '卷一 · 五洲观澜', 3: '卷三 · 智行合一', 5: '卷五 · 鉴往知来' };
      global.DaoanApi.post('/submissions', {
        chapter_id: ch,
        chapter_title: titles[ch],
        submission_kind: 'chapter-work',
        process_snapshot: cleanSnap,
        file_ids: []
      }, { portal: 'student' }).then(() => {
        if (channel) channel.postMessage('submitted');
        changed();
      }).catch(() => {
        submittedMarkers.delete(marker);
      });
    }
  }

  async function submit(record) {
    if (global.DaoanReview?.active) throw new Error('演示检阅不提交学生成果');
    if (global.__DAOAN_AUTH__?.mode === 'teacher_preview') throw new Error('教师备课预览不能提交学生成果');
    const processOnly = [4, 6].includes(record.chapterId) && record.submissionKind === 'chapter-process';
    const rawFiles = Array.isArray(record.files) ? record.files : [];
    if (!processOnly && !rawFiles.length) throw new Error('请选择实际成果文件');

    if (isStudentAuthed()) {
      const uploadedFiles = [];
      const fileIds = [];
      for (const f of rawFiles) {
        if (f.serverId) {
          fileIds.push(f.serverId);
          uploadedFiles.push(f);
        } else if (f.blob instanceof Blob) {
          const fileObj = f.blob instanceof File ? f.blob : new File([f.blob], f.name || 'attachment.bin', { type: f.type || 'application/octet-stream' });
          const meta = await global.DaoanApi.uploadFile(fileObj, record.chapterId, f.kind || 'attachment');
          fileIds.push(meta.id);
          uploadedFiles.push(meta);
        }
      }
      const res = await global.DaoanApi.post('/submissions', {
        chapter_id: record.chapterId,
        chapter_title: record.chapterTitle || '',
        submission_kind: record.submissionKind || 'chapter-work',
        process_snapshot: stripNonJson(record.process || {}),
        file_ids: fileIds
      }, { portal: 'student' });

      const sub = res.submission;
      record.id = sub.id;
      record.version = sub.version;
      record.submittedAt = sub.submittedAt;
      record.files = sub.files || uploadedFiles;
      if (channel) channel.postMessage('submitted');
      changed();
      return sub;
    }

    // Pure offline fallback (only if no API client)
    if (!processOnly && !rawFiles.every(f => f.blob instanceof Blob)) throw new Error('请选择实际成果文件');
    await transaction('submissions', 'readwrite', store => store.add(record));
    if (channel) channel.postMessage('submitted');
    changed();
    return record;
  }

  async function list(params = {}) {
    if (global.DaoanReview?.active) return [];
    if (isStudentAuthed() || isTeacherAuthed()) {
      const portal = isTeacherAuthed() ? 'teacher' : 'student';
      const qs = new URLSearchParams();
      if (params.chapterId) qs.set('chapter_id', String(params.chapterId));
      if (params.studentAccount) qs.set('student_account', String(params.studentAccount));
      const suffix = qs.toString() ? '?' + qs.toString() : '';
      const res = await global.DaoanApi.get('/submissions' + suffix, { portal });
      return (res.submissions || []).map(s => ({
        ...s,
        courseId: global.DAOAN_DATA?.course?.id || 'CRS-2026-AUT-01',
        classId: 'all'
      }));
    }
    return transaction('submissions', 'readonly', s => s.getAll());
  }

  async function markViewed(id) {
    if (isTeacherAuthed()) {
      await global.DaoanApi.post('/submissions/' + encodeURIComponent(id) + '/view', {}, { portal: 'teacher' });
      return;
    }
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('submissions', 'readwrite');
      const store = tx.objectStore('submissions');
      const req = store.get(id);
      req.onsuccess = () => { if (req.result && !req.result.viewedAt) store.put({ ...req.result, viewedAt: new Date().toISOString() }); };
      tx.oncomplete = resolve;
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  }

  global.DaoanSubmissions = {
    identity,
    draftId,
    hydrateFromServer,
    getServerReadingCh4: () => serverReadingCh4,
    setServerReadingCh4: r => { serverReadingCh4 = r; },
    syncLegacyChapter,
    submit,
    markViewed,
    getDraft,
    putDraft,
    list,
    subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    size: n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB',
    escape: v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  };
})(window);
