/* Backend-synced coursework storage with per-chapter field merge, persistent retry queue, real file upload, & full cloud recovery. */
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
  let serverSubmissions = [];
  let serverHydratedSuccessfully = false;
  let hydratedAccount = '';
  let hydratePromise = null;
  const syncTimers = new Map();
  // Per-chapter field-level merge queue: Map<chapterNum, { gate_data?, meditation_data?, snapshot? }>
  const pendingPayloads = new Map();
  // Per-chapter serialized write chain & monotonic sequence number (prevents out-of-order overwrites)
  const chapterWriteChains = new Map();
  const chapterWriteSeq = new Map();
  // Per-Blob identity cache of successfully uploaded draft files so multi-file retries skip already-uploaded
  // Blob instances without colliding when two distinct files happen to share identical metadata.
  const uploadedBlobCache = new WeakMap();
  const uploadedChapterBlobs = new Map();

  function getCachedUpload(ch, blob) {
    if (!(blob instanceof Blob)) return null;
    const entry = uploadedBlobCache.get(blob);
    return entry && entry.chapterId === Number(ch) ? entry : null;
  }

  function setCachedUpload(ch, blob, meta) {
    if (!(blob instanceof Blob) || !meta?.id) return;
    const cid = Number(ch);
    uploadedBlobCache.set(blob, { chapterId: cid, id: meta.id, meta });
    let list = uploadedChapterBlobs.get(cid);
    if (!list) { list = new Set(); uploadedChapterBlobs.set(cid, list); }
    list.add(blob);
  }

  function clearUploadedFileCache(ch) {
    const cid = Number(ch);
    const list = uploadedChapterBlobs.get(cid);
    if (list) {
      for (const b of list) uploadedBlobCache.delete(b);
      uploadedChapterBlobs.delete(cid);
    }
  }

  function submissionIdemStorageKey(ch) {
    const acc = global.__DAOAN_AUTH__?.studentSession?.account || 'guest';
    return 'daoan_submit_idem_v1:' + encodeURIComponent(acc) + ':' + Number(ch);
  }

  function getOrCreateSubmissionIdemKey(ch) {
    const k = submissionIdemStorageKey(ch);
    try {
      const existing = localStorage.getItem(k);
      if (existing) return existing;
    } catch (_) {}
    const fresh = 'idem-ch' + Number(ch) + '-' + (global.DaoanApi?.uuid ? global.DaoanApi.uuid() : (Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)));
    try { localStorage.setItem(k, fresh); } catch (_) {}
    return fresh;
  }

  function clearSubmissionIdemKey(ch) {
    try { localStorage.removeItem(submissionIdemStorageKey(ch)); } catch (_) {}
  }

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

  function pendingQueueKey() {
    const acc = global.__DAOAN_AUTH__?.studentSession?.account;
    return acc ? 'daoan_pending_sync_v2:' + encodeURIComponent(acc) : '';
  }

  function loadPersistedPendingQueue() {
    const k = pendingQueueKey();
    if (!k) return;
    try {
      const raw = localStorage.getItem(k);
      if (!raw) return;
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return;
      for (const [chKey, payload] of Object.entries(obj)) {
        const ch = Number(chKey);
        if ([1, 2, 3, 4, 5, 6].includes(ch) && payload && typeof payload === 'object') {
          const prev = pendingPayloads.get(ch) || {};
          pendingPayloads.set(ch, Object.assign({}, payload, prev));
        }
      }
      if (pendingPayloads.size > 0 && global.state) {
        global.state.draftUnsynced = true;
      }
    } catch (_) {}
  }

  function savePersistedPendingQueue() {
    const k = pendingQueueKey();
    if (!k) return;
    try {
      if (pendingPayloads.size === 0) {
        localStorage.removeItem(k);
      } else {
        const obj = {};
        for (const [ch, payload] of pendingPayloads.entries()) {
          obj[String(ch)] = payload;
        }
        localStorage.setItem(k, JSON.stringify(obj));
      }
    } catch (_) {}
  }

  /**
   * Clean non-JSON blobs while strictly preserving submission/file metadata (serverId, downloadUrl, name, size, ext, etc.).
   * Large inline data: URIs are stripped only when oversized so cloud snapshots stay lightweight and recoverable via serverId/downloadUrl.
   */
  function stripNonJson(value, depth = 0) {
    if (depth > 9) return undefined;
    if (value instanceof Blob) {
      return { name: value.name || 'file', size: value.size || 0, type: value.type || '', pendingUpload: true };
    }
    if (typeof value === 'string') {
      if (value.startsWith('data:') && value.length > 4096) return '';
      return value;
    }
    if (Array.isArray(value)) return value.slice(0, 120).map(v => stripNonJson(v, depth + 1));
    if (value && typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        if (k === 'blob' || k === 'saving') continue;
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

  function extFromName(name) {
    const m = String(name || '').match(/\.([a-zA-Z0-9]+)$/);
    return m ? m[1].toLowerCase() : '';
  }

  function isImageMimeOrExt(mime, ext) {
    return /^image\/(png|jpeg|jpg|webp|gif)/i.test(String(mime || '')) || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(String(ext || '').toLowerCase());
  }

  function hasServerAuthoritativeGate(chapterId) {
    const entry = serverChapters[String(chapterId)];
    return !!(entry && entry.gateAuthoritySource === 'server_gate_submit_v2' && entry.gateGradedAt);
  }

  function getServerChapterProgress(chapterId) {
    return serverChapters[String(chapterId)] || null;
  }

  function reconstructLegacySnapshot(chId, serverEntry, latestSub) {
    // P1-3: Archived chapters MUST source from the sealed submission snapshot first, never live draft!
    const hasSealedSub = !!(latestSub && latestSub.process && typeof latestSub.process === 'object');
    const base = hasSealedSub
      ? structuredClone(latestSub.process)
      : (serverEntry?.snapshot && typeof serverEntry.snapshot === 'object' && Object.keys(serverEntry.snapshot).length > 0
        ? structuredClone(serverEntry.snapshot)
        : {});

    // P1-3: Archived chapters MUST strictly isolate from live ChapterProgress gate & meditation state!
    // Never overwrite or backfill an archived submission's gate/meditation with live ChapterProgress data.
    if (hasSealedSub) {
      const archivedGate = base.gate && typeof base.gate === 'object' ? base.gate : null;
      const hasVerifiableScore = !!(
        archivedGate && (
          (archivedGate.lastScore !== null && archivedGate.lastScore !== undefined && Number.isFinite(Number(archivedGate.lastScore))) ||
          (archivedGate.correctCount !== null && archivedGate.correctCount !== undefined && Number.isFinite(Number(archivedGate.correctCount)))
        )
      );
      const hasVerifiableAnswers = !!(
        archivedGate && (
          (archivedGate.answers && typeof archivedGate.answers === 'object' && Object.keys(archivedGate.answers).length > 0) ||
          (archivedGate.lastSubmittedAnswers && typeof archivedGate.lastSubmittedAnswers === 'object' && Object.keys(archivedGate.lastSubmittedAnswers).length > 0) ||
          (archivedGate.lastAnswers && typeof archivedGate.lastAnswers === 'object' && Object.keys(archivedGate.lastAnswers).length > 0)
        )
      );
      const hasArchivedGateMeta = hasVerifiableScore || hasVerifiableAnswers;
      if (!hasArchivedGateMeta) {
        const frozenPassed = typeof archivedGate?.passed === 'boolean'
          ? archivedGate.passed
          : (typeof base.gatePassed === 'boolean' ? base.gatePassed : null);
        base.gate = frozenPassed === null ? {} : { passed: frozenPassed };
        base.gatePassed = frozenPassed === true;
        base.gateBypassed = false;
        base.gateArchiveMissing = true;
        base.gateArchivePassed = frozenPassed;
      } else {
        base.gatePassed = !!archivedGate.passed;
        base.gateBypassed = !base.gatePassed && !!archivedGate.bypassed;
        base.gateArchiveMissing = false;
        base.gateArchivePassed = !!archivedGate.passed;
      }
    } else {
      // Unsubmitted chapter: apply live server-authoritative gate state
      if (serverEntry?.gateAuthoritySource === 'server_gate_submit_v2') {
        const keepBypassed = !serverEntry.gatePassed && !!(base.gate?.bypassed || base.gateBypassed);
        base.gate = Object.assign({}, base.gate || {}, serverEntry.gateData || {}, {
          passed: !!serverEntry.gatePassed,
          bypassed: keepBypassed,
          serverVerified: true,
          gateAuthoritySource: serverEntry.gateAuthoritySource,
          gateGradedAt: serverEntry.gateGradedAt,
          staleLocalGate: false
        });
        base.gatePassed = !!serverEntry.gatePassed;
        base.gateBypassed = keepBypassed;
      }

      // Unsubmitted chapter: apply live authoritative server meditation state onto ch1 & ch5 drafts
      if (serverEntry && (chId === 1 || chId === 5)) {
        const srvMed = serverEntry.meditationData || {};
        const srvStartedMs = serverEntry.meditationStartedAt ? Date.parse(serverEntry.meditationStartedAt) : null;
        const srvSealedMs = serverEntry.meditationSealedAt ? Date.parse(serverEntry.meditationSealedAt) : null;
        const srvElapsed = Number.isFinite(Number(srvMed.serverElapsedSeconds)) ? Number(srvMed.serverElapsedSeconds) : null;
        const srvNotes = srvMed.sealedNotes || srvMed.notes || null;
        if (chId === 1) {
          if (srvSealedMs) {
            base.started = srvStartedMs || base.started || srvSealedMs;
            base.sealed = srvSealedMs;
            if (srvElapsed != null) base.elapsedSeconds = srvElapsed;
            if (srvNotes && typeof srvNotes === 'object') {
              base.notes = Object.assign({}, base.notes || {}, srvNotes);
            }
          } else if (serverEntry.meditationActive) {
            base.started = srvStartedMs || base.started || Date.now();
            base.sealed = null;
          } else if (base.started && !base.sealed) {
            base.started = null;
          }
        } else if (chId === 5) {
          if (srvSealedMs) {
            base.started = srvStartedMs || base.started || srvSealedMs;
            const pred = (srvNotes && typeof srvNotes === 'object') ? srvNotes : (base.initialSeal?.answers || base.prediction || {});
            base.initialSeal = {
              at: srvSealedMs,
              serverVerified: true,
              serverElapsedSeconds: srvElapsed,
              answers: {
                angle: pred.angle || '事故频数',
                causes: Array.isArray(pred.causes) ? pred.causes.slice() : [],
                text: String(pred.text || '')
              }
            };
            if (!base.step || base.step === 1) base.step = 2;
          } else if (serverEntry.meditationActive) {
            base.started = srvStartedMs || base.started || Date.now();
            base.initialSeal = null;
          } else if (!base.initialSeal && base.step === 1 && base.started) {
            base.started = null;
          }
        }
      }
    }

    if (Object.keys(base).length > 0 || latestSub) {
      if (chId === 1) base.v = 3;
      if (chId === 3) base.schemaVersion = 6;
      if (chId === 5) base.schemaVersion = 5;
    }

    if (!latestSub) {
      return Object.keys(base).length > 0 ? base : null;
    }

    const subFiles = Array.isArray(latestSub.files) ? latestSub.files : [];
    const subTs = latestSub.submittedAt ? new Date(latestSub.submittedAt).getTime() : Date.now();

    if (chId === 1) {
      base.v = 3;
      base.done = base.done || subTs;
      base.submissionId = latestSub.id;
      if (!base.scene || base.scene === 'home') base.scene = 'end';
      if (subFiles.length > 0) {
        const f = subFiles[0];
        base.file = {
          serverId: f.id,
          id: f.id,
          name: f.name,
          size: f.size,
          ext: extFromName(f.name).toUpperCase() || 'FILE',
          mimeType: f.mimeType || f.type || '',
          downloadUrl: f.downloadUrl,
          sha256: f.sha256 || '',
          uploadedAt: f.createdAt ? new Date(f.createdAt).getTime() : subTs
        };
      }
      return base;
    }

    if (chId === 3) {
      base.schemaVersion = 6;
      const existingById = new Map((Array.isArray(base.files) ? base.files : []).map(f => [f.serverId || f.id, f]));
      if (subFiles.length > 0) {
        base.files = subFiles.map(f => {
          const prev = existingById.get(f.id) || {};
          const ext = extFromName(f.name);
          return {
            id: f.id,
            serverId: f.id,
            name: f.name,
            size: f.size,
            ext,
            mime: f.mimeType || f.type || prev.mime || '',
            mimeType: f.mimeType || f.type || prev.mimeType || prev.mime || '',
            isImage: isImageMimeOrExt(f.mimeType || f.type, ext),
            dataUrl: prev.dataUrl || '',
            downloadUrl: f.downloadUrl,
            sha256: f.sha256 || '',
            uploadedAt: prev.uploadedAt || (f.createdAt ? new Date(f.createdAt).toLocaleString('zh-CN') : '')
          };
        });
      }
      base.submission = Object.assign({}, base.submission || {}, {
        id: latestSub.id,
        version: latestSub.version || 1,
        ts: base.submission?.ts || subTs,
        at: base.submission?.at || (latestSub.submittedAt ? new Date(latestSub.submittedAt).toLocaleString('zh-CN') : ''),
        fileCount: (base.files || subFiles).length,
        fileNames: (base.files || subFiles).map(f => f.name)
      });
      if (!base.scene || base.scene === 'intro') base.scene = 'end';
      return base;
    }

    if (chId === 5) {
      base.schemaVersion = base.schemaVersion || 5;
      base.charts = base.charts && typeof base.charts === 'object' ? base.charts : {};
      // Reattach server files into charts & submission.charts
      for (const f of subFiles) {
        const m = /^chart_(\d{2})$/.exec(String(f.kind || ''));
        let tableId = m ? m[1] : '';
        if (!tableId) {
          for (const [tid, chObj] of Object.entries(base.charts)) {
            if (chObj && (chObj.serverId === f.id || chObj.filename === f.name)) {
              tableId = tid;
              break;
            }
          }
        }
        if (tableId) {
          const prev = base.charts[tableId] || {};
          base.charts[tableId] = Object.assign({}, prev, {
            kind: 'excel',
            source: tableId,
            serverId: f.id,
            downloadUrl: f.downloadUrl,
            sha256: f.sha256 || '',
            filename: f.name,
            size: f.size,
            title: prev.title || f.name
          });
        }
      }
      const subObj = Object.assign({}, base.submission || {}, latestSub.process?.submission || {});
      subObj.id = latestSub.id;
      subObj.version = latestSub.version || 1;
      subObj.at = subObj.at || subTs;
      subObj.charts = Object.assign({}, subObj.charts || {}, base.charts);
      subObj.files = subFiles;
      base.submission = subObj;
      base.step = 5;
      return base;
    }

    return Object.keys(base).length > 0 ? base : null;
  }

  async function hydrateFromServer(force = false) {
    if (!isStudentAuthed()) return { chapters: {}, readingCh4: null, submissions: [] };
    const acc = global.__DAOAN_AUTH__.studentSession.account;
    loadPersistedPendingQueue();
    if (!force && hydratedAccount === acc && hydratePromise) return hydratePromise;
    hydratedAccount = acc;
    hydratePromise = (async () => {
      const [progRes, subRes] = await Promise.all([
        global.DaoanApi.get('/progress', { portal: 'student' }),
        global.DaoanApi.get('/submissions', { portal: 'student' })
      ]);
      serverChapters = progRes.chapters || {};
      serverReadingCh4 = progRes.readingCh4 || null;
      serverSubmissions = subRes.submissions || [];
      serverHydratedSuccessfully = true;

      // Group latest submission per chapter
      const latestSubByCh = {};
      for (const sub of serverSubmissions) {
        const cid = Number(sub.chapterId);
        if (!latestSubByCh[cid]) latestSubByCh[cid] = sub;
      }

      // Hydrate ch1 / ch3 / ch5 localStorage from server progress + formal submissions
      for (const chId of [1, 3, 5]) {
        const entry = serverChapters[String(chId)];
        const latestSub = latestSubByCh[chId] || null;
        const hydrated = reconstructLegacySnapshot(chId, entry, latestSub);
        const k = legacyStorageKey(chId, acc);
        if (k && hydrated && Object.keys(hydrated).length > 0) {
          try {
            const localRaw = localStorage.getItem(k);
            if (!localRaw) {
              localStorage.setItem(k, JSON.stringify(hydrated));
            } else {
              const localObj = JSON.parse(localRaw);
              const serverHasAuthGate = !!(entry && entry.gateAuthoritySource === 'server_gate_submit_v2');
              const localClaimsPassed = !!(localObj?.gate?.passed || localObj?.gatePassed);
              // Never allow stale unverified local gate.passed=true to masquerade as server-verified in backend mode
              if (!serverHasAuthGate && localClaimsPassed) {
                localObj.gate = Object.assign({}, localObj.gate || {}, {
                  passed: false,
                  serverVerified: false,
                  staleLocalGate: true
                });
                localObj.gatePassed = false;
                localStorage.setItem(k, JSON.stringify(localObj));
              } else if (serverHasAuthGate && (!localObj?.gate?.serverVerified || localObj?.gate?.gateGradedAt !== entry.gateGradedAt)) {
                const keepBypassed = !entry.gatePassed && !!(localObj?.gate?.bypassed || localObj?.gateBypassed);
                localObj.gate = Object.assign({}, localObj.gate || {}, entry.gateData || {}, {
                  passed: !!entry.gatePassed,
                  bypassed: keepBypassed,
                  serverVerified: true,
                  gateAuthoritySource: entry.gateAuthoritySource,
                  gateGradedAt: entry.gateGradedAt,
                  staleLocalGate: false
                });
                localObj.gatePassed = !!entry.gatePassed;
                localObj.gateBypassed = keepBypassed;
                localStorage.setItem(k, JSON.stringify(localObj));
              }
              // P1-3: Archived chapter ALWAYS hydrates from sealed submission snapshot (never live draft!)
              const serverHasSealed = (chId === 1 && !!hydrated.done) || ((chId === 3 || chId === 5) && !!hydrated.submission);
              if (serverHasSealed) {
                localStorage.setItem(k, JSON.stringify(hydrated));
                continue;
              }
              // Reconcile authoritative server meditation state for Ch1 & Ch5 on existing unsubmitted local drafts
              if (entry && (chId === 1 || chId === 5)) {
                let medChanged = false;
                const srvMed = entry.meditationData || {};
                const srvStartedMs = entry.meditationStartedAt ? Date.parse(entry.meditationStartedAt) : null;
                const srvSealedMs = entry.meditationSealedAt ? Date.parse(entry.meditationSealedAt) : null;
                const srvElapsed = Number.isFinite(Number(srvMed.serverElapsedSeconds)) ? Number(srvMed.serverElapsedSeconds) : null;
                const srvNotes = srvMed.sealedNotes || srvMed.notes || null;
                if (chId === 1) {
                  if (srvSealedMs) {
                    localObj.started = srvStartedMs || localObj.started || srvSealedMs;
                    localObj.sealed = srvSealedMs;
                    if (srvElapsed != null) localObj.elapsedSeconds = srvElapsed;
                    if (srvNotes && typeof srvNotes === 'object') {
                      localObj.notes = Object.assign({}, localObj.notes || {}, srvNotes);
                    }
                    medChanged = true;
                  } else if (!entry.meditationActive && !srvSealedMs && localObj.started && !localObj.sealed && !localObj.done) {
                    localObj.started = null;
                    medChanged = true;
                  }
                } else if (chId === 5) {
                  if (srvSealedMs) {
                    localObj.started = srvStartedMs || localObj.started || srvSealedMs;
                    const pred = (srvNotes && typeof srvNotes === 'object') ? srvNotes : (localObj.initialSeal?.answers || localObj.prediction || {});
                    localObj.initialSeal = {
                      at: srvSealedMs,
                      serverVerified: true,
                      serverElapsedSeconds: srvElapsed,
                      answers: {
                        angle: pred.angle || '事故频数',
                        causes: Array.isArray(pred.causes) ? pred.causes.slice() : [],
                        text: String(pred.text || '')
                      }
                    };
                    if (localObj.step === 1) localObj.step = 2;
                    medChanged = true;
                  } else if (!entry.meditationActive && !srvSealedMs && !localObj.initialSeal && !localObj.submission && localObj.step === 1) {
                    localObj.started = null;
                    localObj.step = (localObj.gatePassed || localObj.gate?.passed || localObj.gateBypassed || localObj.gate?.bypassed) ? -1 : 0;
                    medChanged = true;
                  }
                }
                if (medChanged) localStorage.setItem(k, JSON.stringify(localObj));
              }
            }
          } catch (_) {}
        }
      }
      return { chapters: serverChapters, readingCh4: serverReadingCh4, submissions: serverSubmissions };
    })();
    try {
      return await hydratePromise;
    } catch (err) {
      hydratePromise = null;
      throw err;
    }
  }

  async function pushChapterPayload(ch, payload) {
    const res = await global.DaoanApi.put('/progress/' + ch, payload, { portal: 'student' });
    if (res?.progress) {
      serverChapters[String(ch)] = res.progress;
    }
    return res;
  }

  async function startMeditationSafe(chapterId) {
    const ch = Number(chapterId);
    if (!isStudentAuthed() || !global.DaoanApi) {
      return { ok: true, offline: true, meditationActive: true, alreadySealed: false, progress: null };
    }
    const res = await global.DaoanApi.startMeditation(ch);
    if (res?.progress) {
      serverChapters[String(ch)] = res.progress;
    }
    const alreadySealed = !!(res?.alreadySealed || res?.progress?.meditationSealedAt);
    return {
      ok: true,
      alreadySealed,
      meditationActive: !!res?.meditationActive && !alreadySealed,
      progress: res?.progress || serverChapters[String(ch)] || null
    };
  }

  async function completeMeditationSafe(chapterId, payload) {
    const ch = Number(chapterId);
    if (!isStudentAuthed() || !global.DaoanApi) {
      return { ok: true, offline: true, alreadySealed: false, recovered: false, progress: null };
    }
    try {
      const res = await global.DaoanApi.completeMeditation(ch, payload || {});
      if (res?.progress) {
        serverChapters[String(ch)] = res.progress;
      }
      return { ok: true, alreadySealed: false, recovered: false, progress: res?.progress || null };
    } catch (err) {
      const isNotActive = err?.status === 409 && (err?.code === 'MEDITATION_NOT_ACTIVE' || String(err?.message || '').includes('打坐静思状态'));
      if (!isNotActive) throw err;

      // Inspect authoritative server state first (from 409 body or fresh GET /progress/{ch})
      let srvProg = err?.data?.progress || null;
      if (!srvProg) {
        try {
          const fresh = await global.DaoanApi.get('/progress/' + ch, { portal: 'student' });
          srvProg = fresh?.progress || null;
        } catch (_) {}
      }
      if (srvProg) {
        serverChapters[String(ch)] = srvProg;
      }
      if (err?.data?.alreadySealed || srvProg?.meditationSealedAt) {
        return { ok: true, alreadySealed: true, recovered: false, progress: srvProg };
      }

      // P1-1 Strict anti-cheat invariant: NEVER auto-backfill start+complete for an unstarted meditation session!
      // Preserve student draft text and instruct them to start a genuine server-tracked No-AI meditation session first.
      const unstartedErr = new Error('服务端尚未登记本次打坐静思会话，已完整保留你当前写下的文字；请先点击「开始打坐」正常进入禁 AI 静思状态后再火漆封签。');
      unstartedErr.status = 409;
      unstartedErr.code = 'MEDITATION_NOT_ACTIVE';
      unstartedErr.alreadySealed = false;
      unstartedErr.preserveDraft = true;
      unstartedErr.progress = srvProg;
      throw unstartedErr;
    }
  }

  function enqueueSerializedChapterPush(ch, snapshotToSend, seqVersion) {
    const prevChain = chapterWriteChains.get(ch) || Promise.resolve();
    const nextChain = prevChain.catch(() => {}).then(async () => {
      await pushChapterPayload(ch, snapshotToSend);
      // Only clear pending payload if this acknowledged seq matches the latest queued version
      if (chapterWriteSeq.get(ch) === seqVersion) {
        pendingPayloads.delete(ch);
        savePersistedPendingQueue();
      }
      if (global.state && pendingPayloads.size === 0) {
        global.state.draftUnsynced = false;
        global.updateChrome?.();
      }
    });
    chapterWriteChains.set(ch, nextChain);
    return nextChain;
  }

  function scheduleServerProgressSave(chapterId, partialPayload) {
    if (!isStudentAuthed() || ![1, 2, 3, 4, 5, 6].includes(Number(chapterId))) return;
    const ch = Number(chapterId);
    // Field-level merge so gate_data, meditation_data, and snapshot NEVER clobber each other!
    const merged = Object.assign({}, pendingPayloads.get(ch) || {});
    if (partialPayload.gate_data !== undefined) merged.gate_data = partialPayload.gate_data;
    if (partialPayload.meditation_data !== undefined) merged.meditation_data = partialPayload.meditation_data;
    if (partialPayload.snapshot !== undefined) merged.snapshot = partialPayload.snapshot;
    const seq = (chapterWriteSeq.get(ch) || 0) + 1;
    chapterWriteSeq.set(ch, seq);
    pendingPayloads.set(ch, merged);
    savePersistedPendingQueue();

    const prev = syncTimers.get(ch);
    if (prev) clearTimeout(prev);
    syncTimers.set(ch, setTimeout(() => {
      syncTimers.delete(ch);
      const toSend = pendingPayloads.get(ch);
      const curSeq = chapterWriteSeq.get(ch);
      if (!toSend) return;
      enqueueSerializedChapterPush(ch, structuredClone(toSend), curSeq).catch(() => {
        if (global.state) {
          global.state.draftUnsynced = true;
          global.updateChrome?.();
        }
      });
    }, 350));
  }

  async function flushPendingSyncs() {
    if (!isStudentAuthed()) return { flushed: 0 };
    loadPersistedPendingQueue();
    let flushed = 0;
    const failures = [];
    for (const [ch, timer] of [...syncTimers.entries()]) {
      clearTimeout(timer);
      syncTimers.delete(ch);
    }
    for (const [ch, payload] of [...pendingPayloads.entries()]) {
      const seq = (chapterWriteSeq.get(ch) || 0) + 1;
      chapterWriteSeq.set(ch, seq);
      try {
        await enqueueSerializedChapterPush(ch, structuredClone(payload), seq);
        flushed += 1;
      } catch (err) {
        failures.push({ chapterId: ch, error: err?.message || '同步失败' });
      }
    }
    savePersistedPendingQueue();
    if (failures.length > 0) {
      if (global.state) global.state.draftUnsynced = true;
      const err = new Error(`第 ${failures.map(f => f.chapterId).join('、')} 卷草稿推送失败：${failures[0].error}`);
      err.failures = failures;
      throw err;
    }
    if (global.state) global.state.draftUnsynced = false;
    return { flushed };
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
      try { await hydrateFromServer(); } catch (_) {}
      const qMatch = /^qualification-(\d)$/.exec(String(chapterKey));
      if (qMatch) {
        const ch = qMatch[1];
        const entry = serverChapters[ch];
        const gateData = entry?.gateData;
        const serverHasAuthGate = !!(entry && entry.gateAuthoritySource === 'server_gate_submit_v2' && gateData && Object.keys(gateData).length > 0);
        if (serverHasAuthGate) {
          const mergedGate = structuredClone(gateData);
          mergedGate.passed = !!entry.gatePassed;
          mergedGate.bypassed = !entry.gatePassed && !!localRow?.data?.bypassed;
          mergedGate.serverVerified = true;
          mergedGate.gateAuthoritySource = entry.gateAuthoritySource;
          mergedGate.gateGradedAt = entry.gateGradedAt;
          mergedGate.staleLocalGate = false;
          return { id: draftId(chapterKey), data: mergedGate };
        }
        if (localRow?.data) {
          const localClone = structuredClone(localRow.data);
          const localHadPass = !!(localClone.passed || (Array.isArray(localClone.attempts) && localClone.attempts.length > 0));
          if (localHadPass && localClone.gateAuthoritySource !== 'server_gate_submit_v2') {
            localClone.passed = false;
            localClone.serverVerified = false;
            localClone.staleLocalGate = true;
            return { id: draftId(chapterKey), data: localClone };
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
        if (data?.submittedId) return;
        const cleanSnap = stripNonJson(data);
        const existingMed = serverChapters[String(ch)]?.meditationData || {};
        const medPatch = ch === 2
          ? { noAiActive: !!(data?.thinking && !data?.thoughtDone), started: data?.meditationStartedAt || null, sealed: data?.meditationSealedAt || null }
          : ch === 6
            ? { noAiActive: !!(data?.accepted && data?.meditation?.started && !data?.meditation?.sealed), started: data?.meditation?.started || null, sealed: data?.meditation?.sealed || null }
            : {};
        const mergedMed = Object.assign({}, existingMed, medPatch);
        serverChapters[String(ch)] = Object.assign({}, serverChapters[String(ch)], { snapshot: cleanSnap, meditationData: mergedMed });
        scheduleServerProgressSave(ch, { snapshot: cleanSnap, meditation_data: medPatch });
      }
    }
  }

  function syncLegacyChapter(chapterId, saved) {
    if (!isStudentAuthed() || ![1, 3, 5].includes(Number(chapterId)) || !saved || typeof saved !== 'object') return;
    const ch = Number(chapterId);
    // P1-3: Archived chapters NEVER write back cloud progress PUT!
    if ((ch === 1 && saved.done) || ((ch === 3 || ch === 5) && saved.submission)) return;
    const cleanSnap = stripNonJson(saved);
    const gateData = saved.gate && typeof saved.gate === 'object' ? stripNonJson(saved.gate) : {};
    let medData = {};
    if (ch === 1) {
      medData = { noAiActive: !!(saved.started && !saved.sealed), started: saved.started || null, sealed: saved.sealed || null };
    } else if (ch === 5) {
      medData = { noAiActive: !!(saved.claimed && saved.step !== 0 && !saved.initialSeal), started: saved.started || null, sealed: saved.initialSeal || null };
    }
    const existingMed = serverChapters[String(ch)]?.meditationData || {};
    serverChapters[String(ch)] = Object.assign({}, serverChapters[String(ch)], { gateData, meditationData: Object.assign({}, existingMed, medData), snapshot: cleanSnap });
    scheduleServerProgressSave(ch, { gate_data: gateData, meditation_data: medData, snapshot: cleanSnap });
  }

  /**
   * Authoritative formal submission for Chapters 1, 3, 5:
   * - Uploads any raw Blob/File attachments via POST /api/files/upload
   * - Awaits POST /api/submissions with real file_ids
   * - Throws on failure (NEVER fakes sealed state!)
   */
  async function submitLegacyChapter(chapterId, options = {}) {
    const ch = Number(chapterId);
    if (global.DaoanReview?.active) return { ok: true, localOnly: true, submission: null };
    if (global.__DAOAN_AUTH__?.mode === 'teacher_preview') {
      throw new Error('教师备课预览不能提交学生成果');
    }
    if (!isStudentAuthed()) {
      return { ok: true, localOnly: true, submission: null };
    }

    const titles = { 1: '卷一 · 五洲观澜', 3: '卷三 · 智行合一', 5: '卷五 · 鉴往知来' };
    const fileIds = Array.isArray(options.fileIds) ? [...options.fileIds].filter(Boolean) : [];
    const rawFiles = Array.isArray(options.rawFiles) ? options.rawFiles : [];

    const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;
    const pendingRaw = rawFiles.filter(rf => !rf?.serverId && rf?.blob instanceof Blob && !getCachedUpload(ch, rf.blob));
    const totalUploadBytes = pendingRaw.reduce((sum, rf) => sum + (Number(rf.blob.size || rf.size) || 0), 0);
    let completedBytes = 0;
    let fileIdx = 0;

    for (const rf of rawFiles) {
      if (rf?.serverId) {
        if (!fileIds.includes(rf.serverId)) fileIds.push(rf.serverId);
      } else if (rf?.blob instanceof Blob) {
        const cached = getCachedUpload(ch, rf.blob);
        if (cached?.id) {
          rf.serverId = cached.id;
          if (!fileIds.includes(cached.id)) fileIds.push(cached.id);
          continue;
        }
        fileIdx += 1;
        const fileObj = rf.blob instanceof File
          ? rf.blob
          : new File([rf.blob], rf.name || 'attachment.bin', { type: rf.type || 'application/octet-stream' });
        const fSize = Number(fileObj.size) || 0;
        const meta = await global.DaoanApi.uploadFile(fileObj, ch, rf.kind || 'attachment', onProgress ? {
          onProgress: (_pct, loaded, total) => {
            const aggTotal = totalUploadBytes || total || fSize;
            const aggLoaded = Math.min(aggTotal, completedBytes + Math.min(fSize || total, loaded));
            const aggPct = aggTotal > 0 ? Math.min(99, Math.round((aggLoaded / aggTotal) * 100)) : _pct;
            onProgress(aggPct, aggLoaded, aggTotal, { fileName: fileObj.name, index: fileIdx, count: pendingRaw.length });
          }
        } : undefined);
        completedBytes += fSize;
        if (meta?.id) {
          rf.serverId = meta.id;
          setCachedUpload(ch, rf.blob, meta);
          if (!fileIds.includes(meta.id)) fileIds.push(meta.id);
        }
      }
    }
    if (onProgress && pendingRaw.length) {
      onProgress(100, totalUploadBytes, totalUploadBytes, { fileName: '正在封存提交…', index: pendingRaw.length, count: pendingRaw.length });
    }

    const cleanSnap = stripNonJson(options.processSnapshot || {});
    const idempotencyKey = options.idempotencyKey || getOrCreateSubmissionIdemKey(ch);
    const res = await global.DaoanApi.post('/submissions', {
      chapter_id: ch,
      chapter_title: options.chapterTitle || titles[ch] || `卷${ch}`,
      submission_kind: options.submissionKind || 'chapter-work',
      idempotency_key: idempotencyKey,
      process_snapshot: cleanSnap,
      file_ids: fileIds
    }, { portal: 'student' });

    clearSubmissionIdemKey(ch);
    clearUploadedFileCache(ch);
    const sub = res.submission;
    // Also immediately sync final chapter progress snapshot via serialized chain
    try {
      const seq = (chapterWriteSeq.get(ch) || 0) + 1;
      chapterWriteSeq.set(ch, seq);
      await enqueueSerializedChapterPush(ch, { snapshot: cleanSnap }, seq);
    } catch (_) {}

    serverSubmissions = [sub, ...serverSubmissions.filter(x => x.id !== sub.id)];
    if (channel) channel.postMessage('submitted');
    changed();
    return { ok: true, submission: sub };
  }

  async function submit(record, options = {}) {
    if (global.DaoanReview?.active) throw new Error('演示检阅不提交学生成果');
    if (global.__DAOAN_AUTH__?.mode === 'teacher_preview') throw new Error('教师备课预览不能提交学生成果');
    const processOnly = [4, 6].includes(record.chapterId) && record.submissionKind === 'chapter-process';
    const rawFiles = Array.isArray(record.files) ? record.files : [];
    if (!processOnly && !rawFiles.length) throw new Error('请选择实际成果文件');

    if (isStudentAuthed()) {
      const chId = Number(record.chapterId);
      const onProgress = typeof options?.onProgress === 'function' ? options.onProgress : (typeof record?.onProgress === 'function' ? record.onProgress : null);
      const uploadedFiles = [];
      const fileIds = [];
      const pendingFiles = rawFiles.filter(f => !f.serverId && f.blob instanceof Blob && !getCachedUpload(chId, f.blob));
      const totalUploadBytes = pendingFiles.reduce((sum, f) => sum + (Number(f.blob.size || f.size) || 0), 0);
      let completedBytes = 0;
      let fileIdx = 0;
      for (const f of rawFiles) {
        if (f.serverId) {
          fileIds.push(f.serverId);
          uploadedFiles.push(f);
        } else if (f.blob instanceof Blob) {
          const cached = getCachedUpload(chId, f.blob);
          if (cached?.id) {
            f.serverId = cached.id;
            fileIds.push(cached.id);
            uploadedFiles.push(cached.meta || f);
            continue;
          }
          fileIdx += 1;
          const fileObj = f.blob instanceof File ? f.blob : new File([f.blob], f.name || 'attachment.bin', { type: f.type || 'application/octet-stream' });
          const fSize = Number(fileObj.size) || 0;
          const meta = await global.DaoanApi.uploadFile(fileObj, record.chapterId, f.kind || 'attachment', onProgress ? {
            onProgress: (pct, loaded, total) => {
              const aggTotal = totalUploadBytes || total || fSize;
              const aggLoaded = Math.min(aggTotal, completedBytes + Math.min(fSize || total, loaded));
              const aggPct = aggTotal > 0 ? Math.min(99, Math.round((aggLoaded / aggTotal) * 100)) : pct;
              onProgress(aggPct, aggLoaded, aggTotal, { fileName: fileObj.name, index: fileIdx, count: pendingFiles.length });
            }
          } : undefined);
          completedBytes += fSize;
          if (meta?.id) {
            f.serverId = meta.id;
            setCachedUpload(chId, f.blob, meta);
            fileIds.push(meta.id);
            uploadedFiles.push(meta);
          }
        }
      }
      if (onProgress && pendingFiles.length) {
        onProgress(100, totalUploadBytes, totalUploadBytes, { fileName: '文件已上传完成，正在落印封存…', index: pendingFiles.length, count: pendingFiles.length });
      }
      const idempotencyKey = record.idempotencyKey || getOrCreateSubmissionIdemKey(record.chapterId);
      const res = await global.DaoanApi.post('/submissions', {
        chapter_id: record.chapterId,
        chapter_title: record.chapterTitle || '',
        submission_kind: record.submissionKind || 'chapter-work',
        idempotency_key: idempotencyKey,
        process_snapshot: stripNonJson(record.process || {}),
        file_ids: fileIds
      }, { portal: 'student' });

      clearSubmissionIdemKey(record.chapterId);
      clearUploadedFileCache(chId);
      const sub = res.submission;
      record.id = sub.id;
      record.version = sub.version;
      record.submittedAt = sub.submittedAt;
      record.files = sub.files || uploadedFiles;
      serverSubmissions = [sub, ...serverSubmissions.filter(x => x.id !== sub.id)];
      if (channel) channel.postMessage('submitted');
      changed();
      return sub;
    }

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
    hasServerHydrated: () => serverHydratedSuccessfully,
    hasServerAuthoritativeGate,
    getServerChapterProgress,
    getAllServerChapters: () => ({ ...serverChapters }),
    startMeditationSafe,
    completeMeditationSafe,
    flushPendingSyncs,
    hasPendingSyncs: () => pendingPayloads.size > 0,
    getServerReadingCh4: () => serverReadingCh4,
    setServerReadingCh4: r => { serverReadingCh4 = r; },
    syncLegacyChapter,
    submitLegacyChapter,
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
