/* Chapter 3 · 智行合一 (v7: Clean 3-Block Unified Mindmap Upload + 5-Question Gate Quiz + Global Old Monkey DeepSeek). */
(() => {
  'use strict';

  const C = window.ZHIXING_CONTENT;
  const host = parent.DaoanCh3;
  const reviewing=()=>!!parent.DaoanReview?.active;
  const main = document.getElementById('stageMain');
  const monkeyRoot = document.getElementById('monkeyFloatRoot');
  const lightboxRoot = document.getElementById('lightboxRoot');
  const toolsModalRoot = document.getElementById('toolsModalRoot');
  const noticeEl = document.getElementById('notice');
  const saveStatusEl = document.getElementById('saveStatus');

  const VALID_SCENES = ['intro', 'gate', 'upload', 'end'];
  const ZH_NUMS = ['一', '二', '三', '四', '五'];

  const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));

  function sound(method = 'playNavClick') {
    parent.DaoanSFX?.[method]?.();
  }

  function formatSize(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function formatTime(ts) {
    const d = new Date(ts || Date.now());
    const p = x => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function extOf(name) {
    const parts = String(name || '').toLowerCase().split('.');
    return parts.length > 1 ? parts.pop() : '';
  }

  function getGateQuestions() {
    const ch = parent.DAOAN_GATE_QUIZ_BANK?.getChapter?.(3);
    return Array.isArray(ch?.questions) ? ch.questions : [];
  }

  function fresh() {
    return {
      schemaVersion: 6,
      version: C.version,
      scene: 'intro',
      gatePassed: false,
      gateBypassed: false,
      gate: {
        passed: false,
        bypassed: false,
        attempted: false,
        attempts: 0,
        answers: {},
        wrongIndices: [],
        returnScene: '',
        passedAt: null,
        demoBypass: false
      },
      files: [],
      reflection: '',
      submission: null,
      log: []
    };
  }

  function normalizeFileRecord(f, fallbackIdx = 0) {
    if (!f || typeof f !== 'object' || !f.name) return null;
    const ext = String(f.ext || extOf(f.name) || '').toLowerCase();
    const serverId = String(
      f.serverId || (typeof f.id === 'string' && f.id.startsWith('file_') ? f.id : '') || ''
    ).trim();
    const mimeType = String(f.mimeType || f.mime || f.type || '').trim();
    const downloadUrl = String(
      f.downloadUrl || (serverId && parent.DaoanApi ? parent.DaoanApi.apiUrl(`/files/${encodeURIComponent(serverId)}/download`) : '') || ''
    ).trim();
    const sha256 = String(f.sha256 || '').trim();
    const isImage = typeof f.isImage === 'boolean'
      ? f.isImage
      : (C.imageExts.includes(ext) || /^image\/(png|jpeg|jpg|webp|gif)/i.test(mimeType));
    return {
      id: f.id || serverId || `file-${fallbackIdx}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      serverId,
      downloadUrl,
      sha256,
      name: String(f.name),
      size: Number(f.size) || 0,
      ext,
      mime: mimeType,
      mimeType,
      isImage,
      dataUrl: typeof f.dataUrl === 'string' ? f.dataUrl : '',
      uploadedAt: f.uploadedAt || formatTime(Date.now())
    };
  }

  function hydrate(raw) {
    const base = fresh();
    if (!raw || typeof raw !== 'object' || Object.keys(raw).length === 0) return base;
    if (raw.schemaVersion !== 6) {
      // Smooth legacy compatibility for older Chapter 3 saves (v1-v5)
      if (typeof raw.reflection === 'string' && raw.reflection.trim()) {
        base.reflection = raw.reflection.trim();
      }
      base.log.push({ event: '旧版卷三存档已平滑升级至思维导图呈卷结构', at: Date.now() });
      return base;
    }
    const merged = {
      ...base,
      schemaVersion: 6,
      version: C.version,
      scene: raw.scene || base.scene
    };
    const rawGate = raw.gate && typeof raw.gate === 'object' ? raw.gate : {};
    merged.gate = {
      ...base.gate,
      ...rawGate,
      answers: rawGate.answers && typeof rawGate.answers === 'object' ? { ...rawGate.answers } : {},
      wrongIndices: Array.isArray(rawGate.wrongIndices)
        ? rawGate.wrongIndices.filter(i => Number.isInteger(i) && i >= 0)
        : []
    };
    if (raw.gatePassed === true) merged.gate.passed = true;
    if (merged.gate.passed) {
      merged.gate.bypassed = false;
      merged.gate.wrongIndices = [];
    } else if (raw.gateBypassed === true) {
      merged.gate.bypassed = true;
    }
    merged.gatePassed = !!merged.gate.passed;
    merged.gateBypassed = !!(merged.gate.bypassed && !merged.gate.passed);
    merged.gateArchiveMissing = !!raw.gateArchiveMissing;
    merged.gateArchivePassed = typeof raw.gateArchivePassed === 'boolean'
      ? raw.gateArchivePassed
      : (typeof rawGate.passed === 'boolean' ? rawGate.passed : null);

    // Smoothly merge unified files + legacy schemaVersion 6 fields (mainMap / overallMap / detailMaps / referenceFiles)
    const collected = [];
    const seen = new Set();
    const pushUnique = item => {
      const rec = normalizeFileRecord(item, collected.length);
      if (!rec) return;
      const key = rec.serverId || rec.id || `${rec.name}:${rec.size}`;
      if (seen.has(key)) return;
      seen.add(key);
      collected.push(rec);
    };
    if (Array.isArray(raw.files)) raw.files.forEach(pushUnique);
    if (raw.mainMap) pushUnique(raw.mainMap);
    if (raw.overallMap) pushUnique(raw.overallMap);
    if (Array.isArray(raw.detailMaps)) raw.detailMaps.forEach(pushUnique);
    if (Array.isArray(raw.referenceFiles)) raw.referenceFiles.forEach(pushUnique);

    merged.files = collected;
    merged.reflection = typeof raw.reflection === 'string' ? raw.reflection : '';
    merged.submission = raw.submission && typeof raw.submission === 'object' ? { ...raw.submission } : null;
    merged.log = Array.isArray(raw.log) ? raw.log.slice(-40) : [];

    if (!VALID_SCENES.includes(merged.scene)) {
      merged.scene = merged.submission ? 'end' : (merged.gatePassed || merged.gateBypassed ? 'upload' : 'intro');
    }
    if (merged.scene === 'end' && !merged.submission) {
      merged.scene = 'upload';
    }
    return merged;
  }

  let s = hydrate(host.loadForStage());
  let gateIdx = 0;
  let gateRetaking = false;
  let gateLastSubmittedAnswers = null;
  let floatMonkeyOpen = false;
  let monkeyGatePopOpen = false;
  let lightboxItem = null;
  let toolsModalOpen = false;
  let noticeTimer = null;
  let introUnfurl = true;
  let gateUnfurl = false;
  let paused = false;

  // Initialize gateIdx to first wrong or first unanswered
  (() => {
    const qs = getGateQuestions();
    if (s.gate.wrongIndices.length) {
      gateIdx = s.gate.wrongIndices[0];
    } else {
      const idx = qs.findIndex((_, i) => !s.gate.answers[i]);
      gateIdx = idx >= 0 ? idx : 0;
    }
  })();

  function gateIsStaleLocal() {
    if (!isStudentBackend()) return false;
    if (s.gate?.gateAuthoritySource === 'server_gate_submit_v2') return false;
    if (parent.DaoanSubmissions?.hasServerAuthoritativeGate?.(3)) return false;
    return !!(s.gate?.staleLocalGate || (s.gate?.passed && !s.gate?.serverVerified));
  }

  function gatePassed() {
    if (isStudentBackend() && s.gate?.staleLocalGate && s.gate?.gateAuthoritySource !== 'server_gate_submit_v2') {
      return false;
    }
    return !!s.gate.passed;
  }

  function gateBypassed() {
    return !gatePassed() && !!s.gate.bypassed;
  }

  function gateLocked() {
    return !gatePassed();
  }

  function canEnterUpload() {
    return gatePassed() || gateBypassed() || !!s.submission;
  }

  function getSceneLabel(scene = s.scene) {
    return C.steps.find(step => step.id === scene)?.label || '序 · 任务书';
  }

  function ch3Context() {
    return {
      chapterId: 3,
      chapterVol: '卷三',
      chapterTitle: '智行合一',
      countryId: '',
      countryName: '',
      countryEn: '',
      sceneLabel: `${getSceneLabel()}｜电动汽车 ADAS 智驾技术组成及原理与思维导图调研`,
      activeFile: '项目3：汽车安全保障技术发展趋势——最新汽车主动安全技术概述（思维导图与参考资料）'
    };
  }

  function toast(msg) {
    if (!noticeEl) return;
    noticeEl.textContent = msg;
    noticeEl.classList.add('visible');
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => noticeEl.classList.remove('visible'), 3400);
  }

  function buildStepsMeta() {
    if (s.submission) {
      return [
        { id: 'intro', label: '序 · 任务书', done: true, disabled: false },
        { id: 'gate', label: '一 · 资质门槛', done: true, disabled: false },
        { id: 'upload', label: '二 · 思维导图呈卷', done: true, disabled: false },
        { id: 'end', label: '终 · 回顾长卷', done: true, disabled: false }
      ];
    }
    return [
      { id: 'intro', label: '序 · 任务书', done: s.scene !== 'intro' },
      { id: 'gate', label: '一 · 资质门槛', done: gatePassed() },
      { id: 'upload', label: '二 · 思维导图呈卷', done: !!s.submission, disabled: !canEnterUpload() && s.scene !== 'upload' },
      { id: 'end', label: '终 · 回顾长卷', done: !!s.submission, disabled: !s.submission }
    ];
  }

  function notifyHost() {
    s.gatePassed = gatePassed();
    s.gateBypassed = gateBypassed();
    host.receive({
      ...s,
      label: getSceneLabel(),
      currentStep: s.scene,
      steps: buildStepsMeta()
    });
  }

  function save(note) {
    // P1-3: Archived Ch3 read-only review NEVER persists drafts or triggers cloud PUT /progress/3!
    if (s.submission) {
      if (saveStatusEl) saveStatusEl.textContent = '已落印封存 · 自评15% 已锁';
      notifyHost();
      return true;
    }
    s.gatePassed = gatePassed();
    s.gateBypassed = gateBypassed();
    if (note) {
      s.log.push({ event: note, at: Date.now() });
      if (s.log.length > 40) s.log = s.log.slice(-40);
    }
    const ok = host.persist(s);
    if (saveStatusEl) {
      saveStatusEl.textContent = s.submission
        ? '已落印封存 · 自评15% 已锁'
        : ok ? '本机已自动存档' : '内存暂存（请清理大附件或导出）';
    }
    notifyHost();
    return ok;
  }

  function go(nextScene, opts = {}) {
    if (!VALID_SCENES.includes(nextScene)) return;
    if (!reviewing() && nextScene === 'upload' && !canEnterUpload()) {
      toast('请先进入「一 · 资质门槛」完成 5 题核验，或首试未过时选择暂不解锁 AI 直接进入上传页。');
      nextScene = 'gate';
    }
    if (!reviewing() && nextScene === 'end' && !s.submission) {
      toast('请先在「二 · 思维导图呈卷」上传文件并填写自评后落印呈卷。');
      return;
    }
    if (nextScene === 'gate' && (s.scene === 'upload' || s.scene === 'end') && !gatePassed()) {
      s.gate.returnScene = s.scene;
    }
    if (nextScene === 'gate') {
      gateUnfurl = s.scene !== 'gate';
      monkeyGatePopOpen = false;
      const qs = getGateQuestions();
      if (s.gate.wrongIndices.length) {
        gateIdx = s.gate.wrongIndices[0];
      } else {
        const firstEmpty = qs.findIndex((_, i) => !s.gate.answers[i]);
        gateIdx = firstEmpty >= 0 ? firstEmpty : 0;
      }
    }
    if (nextScene === 'intro' && s.scene !== 'intro') introUnfurl = true;
    else if (nextScene !== 'intro') introUnfurl = false;
    if (nextScene !== 'gate') gateUnfurl = false;
    s.scene = nextScene;
    if (!opts.silent) sound('playScrollTurn');
    if (s.submission) {
      notifyHost();
    } else {
      save();
    }
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function openGateForRetest() {
    floatMonkeyOpen = false;
    monkeyGatePopOpen = false;
    if (s.submission) {
      // P1-3: Archived chapter opens gate purely read-only with zero writes!
      s.scene = 'gate';
      sound('playScrollTurn');
      notifyHost();
      render();
      window.scrollTo({ top: 0, behavior: 'instant' });
      return true;
    }
    if (s.scene === 'upload' || s.scene === 'end') {
      s.gate.returnScene = s.scene;
    }
    const qs = getGateQuestions();
    if (s.gate.wrongIndices.length) {
      gateIdx = s.gate.wrongIndices[0];
    } else {
      const firstEmpty = qs.findIndex((_, i) => !s.gate.answers[i]);
      gateIdx = firstEmpty >= 0 ? firstEmpty : 0;
    }
    s.scene = 'gate';
    sound('playScrollTurn');
    save('打开卷三资质门槛补考');
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
    return true;
  }

  /* ======== Image / File Upload Processing ======== */
  function readFileAsPreview(file, isImage) {
    return new Promise((resolve, reject) => {
      if (!isImage) {
        resolve({
          id: 'f-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          name: file.name,
          size: file.size,
          ext: extOf(file.name),
          mime: file.type || '',
          isImage: false,
          dataUrl: '',
          uploadedAt: formatTime(Date.now())
        });
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('文件读取失败'));
      reader.onload = () => {
        const rawUrl = String(reader.result || '');
        const finalize = url => resolve({
          id: 'img-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          name: file.name,
          size: file.size,
          ext: extOf(file.name),
          mime: file.type || 'image/png',
          isImage: true,
          dataUrl: url,
          uploadedAt: formatTime(Date.now())
        });
        // Keep sharp original dataURL when compact; downscale very large images to fit localStorage safely.
        if (rawUrl.length <= 420000) {
          finalize(rawUrl);
          return;
        }
        const img = new Image();
        img.onload = () => {
          const maxSide = 1400;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxSide || h > maxSide) {
            const ratio = Math.min(maxSide / w, maxSide / h);
            w = Math.max(1, Math.round(w * ratio));
            h = Math.max(1, Math.round(h * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          try {
            finalize(canvas.toDataURL('image/jpeg', 0.84));
          } catch (_) {
            finalize(rawUrl);
          }
        };
        img.onerror = () => finalize(rawUrl);
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  const serverBlobCache = new Map();
  let submittingSeal = false;
  function isStudentBackend() {
    return !!(parent.DaoanApi && parent.__DAOAN_AUTH__?.mode === 'student' && !reviewing() && !host.isPreview?.());
  }
  function dataUrlToBlob(dataUrl) {
    const parts = String(dataUrl || '').split(',');
    if (parts.length < 2) return null;
    const mimeMatch = parts[0].match(/data:([^;]+)/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bin = atob(parts[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }
  async function resolvePreviewUrl(item) {
    if (item?.dataUrl) return item.dataUrl;
    if (!item?.downloadUrl || !parent.DaoanApi) return '';
    if (serverBlobCache.has(item.downloadUrl)) return serverBlobCache.get(item.downloadUrl);
    const blob = await parent.DaoanApi.fetchBlob(item.downloadUrl, 'student');
    const url = URL.createObjectURL(blob);
    serverBlobCache.set(item.downloadUrl, url);
    return url;
  }
  function hydrateServerPreviews() {
    document.querySelectorAll('img[data-server-src]').forEach(img => {
      const url = img.getAttribute('data-server-src');
      if (!url || !parent.DaoanApi) return;
      if (serverBlobCache.has(url)) {
        img.src = serverBlobCache.get(url);
        return;
      }
      parent.DaoanApi.fetchBlob(url, 'student').then(blob => {
        const objUrl = URL.createObjectURL(blob);
        serverBlobCache.set(url, objUrl);
        if (img.isConnected) img.src = objUrl;
      }).catch(() => {});
    });
  }

  async function handleUploadFiles(fileList) {
    if (s.submission) {
      toast('本卷已落印封存，不可再增删文件。');
      return;
    }
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    let added = 0;
    let lastAddedName = '';
    for (const file of incoming) {
      if (s.files.length >= C.maxFiles) {
        toast(`最多支持上传 ${C.maxFiles} 份文件。`);
        break;
      }
      const ext = extOf(file.name);
      if (!C.uploadAllowedExts.includes(ext)) {
        sound('playSeal');
        toast(`暂不支持 .${ext || '未知'} 格式（${file.name}），支持 png/jpg/webp/pdf/xmind/mm/doc/docx。`);
        continue;
      }
      if (file.size > C.maxFileSizeBytes) {
        sound('playSeal');
        toast(`文件超过 200 MB 上限，已跳过：${file.name}`);
        continue;
      }
      try {
        let serverMeta = null;
        if (isStudentBackend()) {
          const progHost = document.getElementById('ch3UploadProgressHost');
          const showProg = (pct, loaded, total) => {
            if (progHost && parent.DaoanClarity?.renderUploadProgressHtml) {
              progHost.innerHTML = parent.DaoanClarity.renderUploadProgressHtml({
                active: true, percent: pct, loaded, total: total || file.size, fileName: file.name, index: 1, count: 1
              });
            }
          };
          showProg(0, 0, file.size);
          toast(`正在上传「${file.name}」至服务端……`);
          serverMeta = await parent.DaoanApi.uploadFile(file, 3, 'mindmap', {
            onProgress: (pct, loaded, total) => showProg(pct, loaded, total)
          });
          if (progHost) progHost.innerHTML = '';
        }
        const record = await readFileAsPreview(file, C.imageExts.includes(ext));
        if (serverMeta) {
          record.id = serverMeta.id;
          record.serverId = serverMeta.id;
          record.downloadUrl = serverMeta.downloadUrl;
          record.sha256 = serverMeta.sha256 || '';
          record.mime = serverMeta.mimeType || record.mime || '';
          record.mimeType = serverMeta.mimeType || record.mime || '';
          record.size = serverMeta.size || record.size;
        }
        s.files.push(record);
        added += 1;
        lastAddedName = record.name;
      } catch (err) {
        sound('playSeal');
        toast(err?.message || `文件上传失败：${file.name}`);
      }
    }
    if (added > 0) {
      sound('playConfirm');
      save(added === 1 ? `上传文件：${lastAddedName}` : `批量上传 ${added} 份文件`);
      render();
      toast(added === 1 ? `已上传至云端：${lastAddedName}` : `已上传 ${added} 份文件至云端`);
    }
  }

  /* ======== Readiness Helpers ======== */
  function hasFiles() {
    return s.files.length > 0;
  }

  function hasReflection() {
    return s.reflection.trim().length >= 10;
  }

  function isReadyToSubmit() {
    return hasFiles() && hasReflection();
  }

  function getSubmitHintText() {
    const fOk = hasFiles();
    const rLen = s.reflection.trim().length;
    const rOk = rLen >= 10;
    if (fOk && rOk) {
      return `已备齐 ${s.files.length} 份文件与自评 · 落印呈卷将锁定自评（15%）并解锁卷四`;
    }
    if (!fOk && !rOk) {
      return '上传至少 1 份文件并填写自评（≥10 字）后即可呈卷';
    }
    if (!fOk) {
      return '还需在左侧上传至少 1 份文件即可呈卷';
    }
    return `自评还差 ${Math.max(1, 10 - rLen)} 字即可呈卷`;
  }

  /* ======== Gate Quiz Logic (Zero Spoiler + Dual Path + Seamless Return) ======== */
  function answersChangedSinceLastSubmit() {
    if (!gateLastSubmittedAnswers) return true;
    const qs = getGateQuestions();
    return qs.some((_, i) => (s.gate.answers[i] || '') !== (gateLastSubmittedAnswers[i] || ''));
  }

  async function submitGateQuiz() {
    const qs = getGateQuestions();
    if (!qs.length) return;
    const unanswered = qs.findIndex((_, i) => !s.gate.answers[i]);
    if (unanswered >= 0) {
      gateIdx = unanswered;
      sound('playSeal');
      toast(`尚有第 ${unanswered + 1} 题未选，请完成全部 ${qs.length} 题再核验。`);
      render();
      return;
    }
    let wrongIndices = [];
    let lastScore = 0;
    let passed = false;
    const bankVersion = parent.DAOAN_GATE_QUIZ_BANK?.schemaVersion || window.DAOAN_GATE_QUIZ_BANK?.schemaVersion || '2026-12-16-gate-quiz-v1';
    if (isStudentBackend()) {
      try {
        const res = await parent.DaoanApi.submitGate(3, s.gate.answers, bankVersion);
        wrongIndices = Array.isArray(res.wrongIndices) ? res.wrongIndices : [];
        lastScore = typeof res.correctCount === 'number' ? res.correctCount : (qs.length - wrongIndices.length);
        passed = !!(res.gatePassed || res.passed);
        s.gate.serverVerified = true;
        s.gate.gateAuthoritySource = res.progress?.gateAuthoritySource || 'server_gate_submit_v2';
        s.gate.gateGradedAt = res.progress?.gateGradedAt || new Date().toISOString();
        s.gate.staleLocalGate = false;
      } catch (err) {
        sound('playSeal');
        toast(err?.message || '资质门槛核验失败，请检查网络后重试。');
        return;
      }
    } else {
      qs.forEach((q, i) => {
        if (s.gate.answers[i] !== q.answer) wrongIndices.push(i);
      });
      lastScore = qs.length - wrongIndices.length;
      passed = lastScore >= 3;
    }
    const wasPassed = gatePassed();
    const wasRetaking = gateRetaking;
    s.gate.attempts = (s.gate.attempts || 0) + 1;
    s.gate.attempted = true;
    s.gate.wrongIndices = wrongIndices;
    gateLastSubmittedAnswers = { ...s.gate.answers };

    s.gate.lastScore = lastScore;
    s.gate.lastSubmittedAnswers = { ...s.gate.answers };
    s.gate.lastSubmittedAt = Date.now();
    s.gate.questionVersion = bankVersion;
    const finalPassed = wasPassed || passed;
    const attemptNum = s.gate.attempts;
    if (wasRetaking) {
      gateRetaking = false;
      delete s.gate.prevAnswersBackup;
      s.gate.passed = true;
      s.gate.bypassed = false;
      s.gate.wrongIndices = wrongIndices;
      sound('playConfirm');
      save(`卷三门槛重考刷分（第 ${attemptNum} 次 · 答对 ${lastScore}/5 题 · 计 ${lastScore * 2}/10 分）`);
      parent.DaoanMonkeyAgent?.notifyLockChange?.();
      render();
      toast(`✓ 资质卷已提交（第 ${attemptNum} 次）：答对 ${lastScore}/5 题（计 ${lastScore * 2}/10 分），权威门槛分已更新。`);
    } else if (finalPassed) {
      s.gate.passed = true;
      s.gate.passedAt = s.gate.passedAt || Date.now();
      s.gate.bypassed = false;
      s.gate.wrongIndices = wrongIndices;
      monkeyGatePopOpen = false;
      sound('playConfirm');
      save(`通过卷三 5 题 ADAS 资质门槛（第 ${attemptNum} 次 · 答对 ${lastScore}/5 题 · 计 ${lastScore * 2}/10 分）`);
      parent.DaoanMonkeyAgent?.notifyLockChange?.();
      render();
      toast(`✓ 资质卷已提交（第 ${attemptNum} 次）：答对 ${lastScore}/5 题（计 ${lastScore * 2}/10 分），已解锁老猴子 AI。`);
    } else {
      gateIdx = wrongIndices[0] ?? 0;
      sound('playSeal');
      save(`卷三资质门槛已记录实分（第 ${attemptNum} 次 · 答对 ${lastScore}/5 题 · 计 ${lastScore * 2}/10 分）`);
      render();
      toast(`已提交（第 ${attemptNum} 次）：答对 ${lastScore}/5 题（计 ${lastScore * 2}/10 分），可修改标 ✗ 错题后重新提交。`);
    }
  }

  /* ======== Demo Canvas Mindmap Generator (for Teacher Presentation) ======== */
  function createDemoMindmapDataUrl(title, subtitle, branches) {
    const canvas = document.createElement('canvas');
    canvas.width = 1120;
    canvas.height = 660;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#faf5ea';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle border frame
    ctx.strokeStyle = '#bfa065';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);

    // Header
    ctx.fillStyle = '#1f160d';
    ctx.font = 'bold 28px "Songti SC", "PingFang SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, canvas.width / 2, 72);
    ctx.fillStyle = '#5c462b';
    ctx.font = '16px "PingFang SC", sans-serif';
    ctx.fillText(subtitle, canvas.width / 2, 104);

    // Center node
    const cx = canvas.width / 2;
    const cy = 355;
    const branchCoords = [
      [215, 225, '#8f2c1f'],
      [905, 225, '#2b5e4f'],
      [215, 485, '#7c561f'],
      [905, 485, '#354b6e']
    ];

    // Connectors
    branches.forEach((b, i) => {
      const [bx, by, col] = branchCoords[i % branchCoords.length];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.bezierCurveTo((cx + bx) / 2, cy, (cx + bx) / 2, by, bx, by);
      ctx.strokeStyle = col;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Branch box
      const bw = 320;
      const bh = 160;
      const x = bx - bw / 2;
      const y = by - bh / 2;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y, bw, bh);
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, bw, bh);
      ctx.fillStyle = col;
      ctx.fillRect(x, y, bw, 34);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(b.head, x + 14, y + 23);

      ctx.fillStyle = '#241a10';
      ctx.font = '14px "PingFang SC", sans-serif';
      b.items.forEach((line, li) => {
        ctx.fillText('• ' + line, x + 14, y + 62 + li * 28);
      });
    });

    // Center node badge
    ctx.fillStyle = '#1f160d';
    ctx.fillRect(cx - 116, cy - 42, 232, 84);
    ctx.strokeStyle = '#c9a25e';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cx - 116, cy - 42, 232, 84);
    ctx.fillStyle = '#f5dfb2';
    ctx.font = 'bold 19px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('电动汽车 ADAS', cx, cy - 6);
    ctx.font = '14px "PingFang SC", sans-serif';
    ctx.fillStyle = '#e7d7b8';
    ctx.fillText('感知 · 决策 · 执行 · 路线', cx, cy + 20);

    return canvas.toDataURL('image/png');
  }

  function introCtaText() {
    return s.submission
      ? '查看回顾长卷'
      : gatePassed()
        ? '前往思维导图呈卷'
        : gateBypassed()
          ? '继续进入上传页（AI 待补考）'
          : '启卷入关 · 进入资质门槛';
  }

  /* ======== Scene Views ======== */
  function renderIntro() {
    const shouldUnfurl = introUnfurl;
    introUnfurl = false;
    return window.DaoanRitual.missionScroll({
      unfurl: shouldUnfurl,
      label: '卷三任务书：智行合一',
      eyebrow: '第三回 · 任务书',
      seal: '任务书',
      title: '卷三 · 智行合一',
      lead: C.projectTopic + '：梳理最新电动汽车 ADAS 智驾组成、车企路线与核心功能原理。',
      deliverableTitle: '最终交付要求',
      deliverableTag: 'ADAS 思维导图 + 参考资料 · ≤ 200 MB',
      deliverableText: '绘制电动汽车 ADAS 整体思维导图（可附细节图、图片与表格，必须附上国内外报告/文献/网址等参考资料）。',
      deliverableNote: '正式呈卷后将自动弹出官方 15% 自评窗口，也可随时在「修养 → 四方评价与画像」查看与同步。',
      stepsTitle: '本卷你要做什么',
      steps: [
        { num: '一', title: '资质门槛', desc: '完成 5 道 ADAS 真题解锁老猴子 AI；未过也可暂不解锁直接进入呈卷页，随时补考。' },
        { num: '二', title: '调研与结构化构图', desc: '提炼电动汽车 ADAS 感知-决策-执行组成或主流车企技术路线，整理文献来源。' },
        { num: '三', title: '上传导图与呈卷', desc: '上传思维导图、细节图与参考资料，填写调研心得后正式呈卷。' },
        { num: '四', title: '当场自评与解析复盘', desc: '完成官方 15% 自评量表，展开 5 道门槛真题解析并解锁卷四。' }
      ],
      ctaLabel: introCtaText(),
      ctaId: 'acceptOrderBtn',
      ctaAttr: 'data-action="enterFromIntro"'
    });
  }

  function formatGateStatus(score, total, submitCount, readonly = false, frozenPassed = null) {
    const pts = score * 2;
    const prefix = submitCount > 0 ? `第 ${submitCount} 次已提交 · ` : '';
    if (readonly && frozenPassed === false) {
      return `${prefix}答对 <strong>${score}/${total}</strong> 题（${pts}/10 分）· 本次归档未达到解锁门槛（需答对 ≥3 题），未解锁老猴子 AI`;
    }
    if (score >= total && total > 0) return `✓ ${prefix}答对 <strong>${score}/${total}</strong> 题（${pts}/10 分）· 满分通关，老猴子 AI 已解锁`;
    if (score >= 3) return `✓ ${prefix}答对 <strong>${score}/${total}</strong> 题（${pts}/10 分）· 已解锁老猴子 AI`;
    if (readonly) return `${prefix}答对 <strong>${score}/${total}</strong> 题（${pts}/10 分）· 本次归档未达到解锁门槛（需答对 ≥3 题），未解锁老猴子 AI`;
    return `${prefix}答对 <strong>${score}/${total}</strong> 题（${pts}/10 分），需答对 ≥3 题解锁 AI（标 ✗ 题可修改后重新提交）`;
  }

  function renderGate() {
    const hasCh3ArchiveDetails = (s.gate?.lastScore !== null && s.gate?.lastScore !== undefined && Number.isFinite(Number(s.gate.lastScore)))
      || Object.keys(s.gate?.answers || {}).length > 0;
    if (s.submission && (s.gateArchiveMissing || !hasCh3ArchiveDetails)) {
      const frozenState = typeof s.gateArchivePassed === 'boolean'
        ? s.gateArchivePassed
        : (typeof s.gate?.passed === 'boolean' ? s.gate.passed : null);
      const statusSuffix = frozenState === true
        ? '（归档状态：已通过，具体得分未记录；不会混用后续实时补考结果。）'
        : frozenState === false
          ? '（归档状态：未通过 · 未解锁老猴子 AI；不会混用后续实时补考结果。）'
          : '（不会混用后续实时补考结果。）';
      return window.DaoanRitual.gateScroll({
        content: `<header class="gsHead gate-card-head"><h2 class="gsHeading gate-heading">卷三 · 资质门槛</h2><span class="gsStepCount">归档未记录</span></header><div class="gsAnnotation" role="status"><div class="gsAnnotationText">该历史归档未记录门槛明细${statusSuffix}</div></div>`,
        passed: false,
        unfurl: gateUnfurl,
        stageClass: 'gate-stage',
        cardClass: 'gate-card',
        ariaLabel: '卷三 · 资质门槛（历史归档未记录）',
        role: 'status'
      });
    }
    const qs = getGateQuestions();
    const returnScene = s.gate.returnScene || '';
    const returnLabel = returnScene === 'end' ? '终 · 回顾长卷' : (returnScene ? '二 · 思维导图呈卷' : '');
    const shouldUnfurl = gateUnfurl;
    gateUnfurl = false;
    const submitCount = Number(s.gate.attempts) || (s.gate.attempted ? 1 : 0);
    const justSubmitted = !!(s.gate.lastSubmittedAt && (Date.now() - Number(s.gate.lastSubmittedAt)) < 1800);

    if (gatePassed() && !gateRetaking) {
      const passScore = Number.isFinite(Number(s.gate.lastScore)) ? Number(s.gate.lastScore) : qs.length;
      const canRetakeScore = !s.submission && !s.gate.demoBypass && qs.length > 0 && passScore < qs.length;
      const passStatus = s.gate.demoBypass
        ? '演示通道已启用 · 已解锁老猴子 AI'
        : formatGateStatus(passScore, qs.length, submitCount);
      const passInner = `
        <header class="gsHead gate-head">
          <h2 class="gsHeading gate-heading">卷三 · 资质门槛</h2>
          <span class="gsPassBadge" aria-label="已解锁老猴子 AI">已解锁 AI</span>
        </header>

        <div class="gsAnnotation isPass ${justSubmitted ? 'isJustSubmitted' : ''}" role="status" aria-live="polite">
          <div class="gsAnnotationText">${passStatus}</div>
        </div>

        <div class="gsUnlockHero gate-unlock-hero">
          <div class="gsMonkeyMirror gate-monkey-glow">
            <img src="${esc(C.monkeyAvatar)}" alt="老猴子已唤醒">
          </div>
          <div class="gsUnlockCopy gate-unlock-copy">
            <p class="gsUnlockLead gate-unlock-lead">老猴子 AI 已解锁</p>
            <p class="gsUnlockSub gate-unlock-sub">${returnScene
              ? '已上传文件与自评均已保留，点击下方按钮即可继续。'
              : '顶栏与行囊的「老猴子 AI」现已可用；5 题原解析将在正式呈卷后查看。'}</p>
          </div>
        </div>

        <div class="gsPassActions gate-pass-actions">
          ${returnScene
            ? `<button type="button" id="gateReturnAfterPassBtn" class="gsPrimaryBtn" data-action="gateReturnPrev"><span>返回上传页继续</span><span class="gsBtnArrow" aria-hidden="true">→</span></button>`
            : `<button type="button" id="gateToUploadBtn" class="gsPrimaryBtn" data-action="goUpload"><span>进入思维导图呈卷</span><span class="gsBtnArrow" aria-hidden="true">→</span></button>`}
          <button type="button" id="gateOpenMonkeyBtn" class="gsSecondaryBtn" data-action="openMonkeyFromGate">问老猴子 AI</button>
          ${canRetakeScore ? `<button type="button" id="gateRetakeScoreBtn" class="gsSecondaryBtn gateRetakeBtn" data-action="gateRetakeForScore">重考刷高分</button>` : ''}
        </div>
      `;
      const staleWarn = gateIsStaleLocal()
      ? `<div role="alert" style="margin:0 auto 12px;max-width:980px;padding:11px 16px;border:1px solid rgba(212,168,79,.6);background:rgba(142,108,58,.18);color:#f5e7cb;font-size:13px;line-height:1.65;">检测到本地旧版门槛记录尚未在服务端核验计分，请重新完成本卷 5 题门槛（占 10 分）以确保 AI 评分完整（已上传文件与反思草稿均保留）。</div>`
      : '';
    return staleWarn + window.DaoanRitual.gateScroll({
        content: passInner,
        passed: true,
        unfurl: shouldUnfurl,
        stageClass: 'gate-stage',
        cardClass: 'gate-card',
        ariaLabel: '卷三 · 资质门槛已通过',
        role: 'status'
      });
    }

    if (!qs.length) {
      const staleWarn = gateIsStaleLocal()
      ? `<div role="alert" style="margin:0 auto 12px;max-width:980px;padding:11px 16px;border:1px solid rgba(212,168,79,.6);background:rgba(142,108,58,.18);color:#f5e7cb;font-size:13px;line-height:1.65;">检测到本地旧版门槛记录尚未在服务端核验计分，请重新完成本卷 5 题门槛（占 10 分）以确保 AI 评分完整（已上传文件与反思草稿均保留）。</div>`
      : '';
    return staleWarn + window.DaoanRitual.gateScroll({
        content: '<h2 class="gsHeading gate-heading">题库加载失败</h2><p class="gsUnlockSub">未读取到关卡三题库，请刷新页面重试。</p>',
        stageClass: 'gate-stage',
        cardClass: 'gate-card',
        ariaLabel: '卷三 · 资质门槛'
      });
    }

    const NUMS = ['壹', '贰', '叁', '肆', '伍'];
    if (gateIdx < 0 || gateIdx >= qs.length) gateIdx = 0;
    const q = qs[gateIdx];
    const picked = s.gate.answers[gateIdx] || '';
    const answeredCount = qs.filter((_, i) => !!s.gate.answers[i]).length;
    const allAnswered = answeredCount === qs.length;
    const isRetaking = gatePassed() && gateRetaking;
    const lastSub = s.gate.lastSubmittedAnswers || gateLastSubmittedAnswers || null;
    const hasAttempted = !!(s.gate.attempted || submitCount > 0);
    const showGradedMarks = hasAttempted && submitCount > 0;
    const isDirtyIndex = i => !!(showGradedMarks && lastSub && String(s.gate.answers[i] || '') !== String(lastSub[i] || ''));
    const isDirtyAny = !!(showGradedMarks && lastSub && qs.some((_, i) => isDirtyIndex(i)));
    const wrongSet = showGradedMarks ? new Set(s.gate.wrongIndices || []) : new Set();
    const wrongList = showGradedMarks ? (s.gate.wrongIndices || []).slice().sort((a, b) => a - b) : [];
    const isWrongHere = showGradedMarks && wrongSet.has(gateIdx) && !isDirtyIndex(gateIdx);
    const isRetestReturn = !isRetaking && !!returnScene;
    const showDualActions = !isRetaking && (hasAttempted || isRetestReturn || gateBypassed());
    const recordedScore = (s.gate.lastScore !== null && s.gate.lastScore !== undefined && Number.isFinite(Number(s.gate.lastScore)))
      ? Number(s.gate.lastScore)
      : Math.max(0, qs.length - wrongList.length);
    const showFailBanner = !isRetaking && (wrongList.length > 0 || (hasAttempted && !gatePassed()));

    const quizInner = `
      <header class="gsHead gate-head">
        <h2 class="gsHeading gate-heading">卷三 · ${isRetaking ? '修改错题刷高分' : '资质门槛'}</h2>
        <div class="gsHeadRight">
          <nav class="gsSteps gate-step-bar" role="tablist" aria-label="五道资质门槛题进度">
            ${qs.map((_, i) => {
              const isCur = i === gateIdx;
              const isAns = !!s.gate.answers[i];
              const isMod = showGradedMarks && isDirtyIndex(i);
              const isWrong = showGradedMarks && !isMod && wrongSet.has(i);
              const isRight = showGradedMarks && !isMod && !isWrong && isAns;
              const mark = isMod ? '•' : isWrong ? '✗' : isRight ? '✓' : '';
              const stateDesc = isMod ? '已修改待重交' : isWrong ? '答错待修改' : isRight ? '答对' : isAns ? '已答' : '未答';
              const cls = [
                'gsStepNode', 'gate-step-node',
                isCur ? 'is-current' : '',
                isMod ? 'isModified' : isWrong ? 'is-wrong' : isRight ? 'isCorrect' : isAns ? 'is-answered' : ''
              ].filter(Boolean).join(' ');
              return `<button type="button" class="${cls}" data-action="gateJump" data-idx="${i}" role="tab" aria-selected="${isCur}" aria-label="第 ${i + 1} 题（${stateDesc}）"><span>${NUMS[i] || (i + 1)}</span>${mark ? `<span class="gsMark" aria-hidden="true">${mark}</span>` : ''}</button>`;
            }).join('')}
          </nav>
          <span class="gsStepCount" aria-hidden="true">${gateIdx + 1} / ${qs.length}</span>
        </div>
      </header>

      ${isDirtyAny ? `
        <div class="gsAnnotation isDirty gate-dirty-banner" role="status" aria-live="polite">
          <div class="gsAnnotationText">已修改答案，请点击下方「<strong>重新提交验分</strong>」更新成绩（上次：第 ${submitCount} 次 · 答对 ${recordedScore}/${qs.length} 题）</div>
          ${isRetaking ? `<div class="gsRetryChips gate-retry-chips"><button type="button" id="gateCancelRetakeBtn" class="gsRetryChip gate-retry-chip" data-action="gateCancelRetake">返回通关页</button></div>` : ''}
        </div>
      ` : isRetaking ? `
        <div class="gsAnnotation isRetest gate-retest-banner" role="status" aria-live="polite">
          <div class="gsAnnotationText">${formatGateStatus(recordedScore, qs.length, submitCount)}</div>
          <div class="gsRetryChips gate-retry-chips">
            ${wrongList.map(idx => `<button type="button" class="gsRetryChip gate-retry-chip ${idx === gateIdx ? 'is-active' : ''}" data-action="gateJump" data-idx="${idx}">改第 ${idx + 1} 题</button>`).join('')}
            <button type="button" id="gateCancelRetakeBtn" class="gsRetryChip gate-retry-chip" data-action="gateCancelRetake">返回通关页</button>
          </div>
        </div>
      ` : showFailBanner ? `
        <div class="gsAnnotation gateRetryBanner gate-retry-banner ${justSubmitted ? 'isJustSubmitted' : ''}" role="status" aria-live="polite">
          <div class="gsAnnotationText gate-retry-title">${formatGateStatus(recordedScore, qs.length, submitCount, !!s.submission, s.submission ? false : null)}</div>
          ${!s.submission && wrongList.length > 0 ? `<div class="gsRetryChips gate-retry-chips">
            ${wrongList.map(idx => `<button type="button" class="gsRetryChip gate-retry-chip ${idx === gateIdx ? 'is-active' : ''}" data-action="gateJump" data-idx="${idx}">改第 ${idx + 1} 题</button>`).join('')}
          </div>` : ''}
        </div>
      ` : (isRetestReturn ? `
        <div class="gsAnnotation isRetest gate-retest-banner" role="status" aria-live="polite">
          <div class="gsAnnotationText">补考解锁 AI（返回：${esc(returnLabel)}）· 满 3 题解锁 AI</div>
        </div>
      ` : '')}

      <div class="gsQuestionBody gate-question-box">
        <h3 class="gsStem gate-stem" id="gateStem"><span class="gsStemNum gate-stem-num">${q.index}.</span>${esc(q.stem)}</h3>
        ${isWrongHere ? `
          <div class="gsHint gate-hint-box" role="note">
            <span class="gsHintTag gate-hint-tag">本题答错</span>
            <span>${esc(q.hint)}</span>
          </div>
        ` : ''}
        <div class="gsOptions gate-options" role="radiogroup" aria-labelledby="gateStem">
          ${q.options.map((opt, optIdx) => {
            const isPicked = picked === opt.key;
            return `<button type="button" class="gsOption gate-option ${isPicked ? 'is-picked isPicked' : ''}" data-action="gatePick" data-idx="${gateIdx}" data-key="${esc(opt.key)}" id="gateOpt-${optIdx}" role="radio" aria-checked="${isPicked}" ${s.submission ? 'disabled' : ''}>
              <span class="gsOptKey gate-opt-key">${esc(opt.key)}</span>
              <span class="gsOptText gate-opt-text">${esc(opt.text)}</span>
            </button>`;
          }).join('')}
        </div>
      </div>

      <footer class="gsFoot gate-foot">
        <button type="button" class="gsSecondaryBtn" data-action="gatePrev" ${gateIdx === 0 ? 'disabled' : ''}>← 上一题</button>
        <span class="gsProgressNote gate-progress-note">已答 ${answeredCount} / ${qs.length}</span>
        <div class="gsFootRight gate-foot-right">
          ${gateIdx < qs.length - 1 ? `<button type="button" class="${(allAnswered || showDualActions || isDirtyAny) ? 'gsSecondaryBtn' : 'gsPrimaryBtn'}" data-action="gateNext" ${!picked && !allAnswered ? 'disabled' : ''}><span>下一题</span><span class="gsBtnArrow" aria-hidden="true">→</span></button>` : ''}
          ${(!showDualActions && (gateIdx === qs.length - 1 || allAnswered || isDirtyAny)) ? `<button type="button" id="gateSubmitBtn" class="gsPrimaryBtn ${allAnswered ? '' : 'is-dormant'}" data-action="gateSubmit" ${allAnswered ? '' : 'disabled'}><span>${isDirtyAny || isRetaking ? '重新提交验分' : '提交核验'}</span><span class="gsBtnArrow" aria-hidden="true">→</span></button>` : ''}
        </div>
      </footer>

      ${showDualActions ? `
        <div class="gsDualBar gate-dual-bar" role="group" aria-label="资质未过双路径操作">
          <div class="gsDualButtons gate-dual-buttons">
            <button type="button" id="gateSubmitBtn" class="gsPrimaryBtn" data-action="gateRetryOrSubmit" ${isDirtyAny && !allAnswered ? 'disabled' : ''}>
              <span>${isDirtyAny ? '重新提交验分' : '修改错题'}</span>
              <span class="gsBtnArrow" aria-hidden="true">→</span>
            </button>
            ${isRetestReturn
              ? `<button type="button" id="gateReturnPrevBtn" class="gsSecondaryBtn gsBypassBtn gate-bypass-btn" data-action="gateReturnPrev">返回上传页继续</button>`
              : `<button type="button" id="gateBypassBtn" class="gsSecondaryBtn gsBypassBtn gate-bypass-btn" data-action="gateBypassEnter">暂不用 AI，继续入关</button>`}
          </div>
        </div>
      ` : ''}
    `;

    const staleWarn = gateIsStaleLocal()
      ? `<div role="alert" style="margin:0 auto 12px;max-width:980px;padding:11px 16px;border:1px solid rgba(212,168,79,.6);background:rgba(142,108,58,.18);color:#f5e7cb;font-size:13px;line-height:1.65;">检测到本地旧版门槛记录尚未在服务端核验计分，请重新完成本卷 5 题门槛（占 10 分）以确保 AI 评分完整（已上传文件与反思草稿均保留）。</div>`
      : '';
    return staleWarn + window.DaoanRitual.gateScroll({
      content: quizInner,
      passed: false,
      unfurl: shouldUnfurl,
      stageClass: 'gate-stage',
      cardClass: 'gate-card',
      ariaLabel: '卷三 · 资质门槛',
      role: 'group',
      labelledBy: 'gateStem'
    });
  }

  function renderUpload() {
    const locked = !!s.submission;
    const ready = isReadyToSubmit();
    const hasUploaded = s.files.length > 0;

    const uploadBodyHtml = hasUploaded
      ? `<div id="unifiedDropZone" class="unified-dropzone has-files ${locked ? 'is-disabled' : ''}" data-drop="unified">
          <div class="file-grid" id="uploadedFileGrid">
            ${s.files.map((item, i) => `
              <article class="file-card">
                ${item.isImage && (item.dataUrl || item.downloadUrl)
                  ? `<button type="button" class="file-thumb-btn" data-action="previewFile" data-idx="${i}" aria-label="放大审看 ${esc(item.name)}">
                      <img ${item.dataUrl ? `src="${item.dataUrl}"` : `data-server-src="${esc(item.downloadUrl)}"`} alt="${esc(item.name)}">
                      <span class="file-zoom-tag">放大</span>
                    </button>`
                  : `<div class="file-doc-stub" aria-label="${esc(item.name)}">
                      <span class="file-doc-ext">.${esc(item.ext || 'FILE').toUpperCase()}</span>
                      <span class="file-doc-sub">文档附件</span>
                    </div>`}
                <div class="file-card-foot">
                  <div class="file-card-meta">
                    <strong title="${esc(item.name)}">${esc(item.name)}</strong>
                    <span>${formatSize(item.size)}</span>
                  </div>
                  ${(item.downloadUrl || item.dataUrl) ? `<button type="button" class="mini-btn" data-action="downloadFile" data-idx="${i}">下载原件</button>` : ''}
                  ${!locked ? `<button type="button" class="mini-btn is-danger" data-action="removeFile" data-idx="${i}">移除</button>` : ''}
                </div>
              </article>`).join('')}
          </div>
          ${!locked ? `
            <button type="button" id="dropMoreFilesBtn" class="drop-more-bar" data-action="triggerUploadPick">
              <span>+ 拖拽更多文件至此，或点击继续上传（已传 ${s.files.length} 份）</span>
            </button>
          ` : ''}
        </div>`
      : `<div id="unifiedDropZone" class="unified-dropzone is-empty ${locked ? 'is-disabled' : ''}" data-drop="unified" ${locked ? '' : 'data-action="triggerUploadPick"'}>
          <div class="dropzone-glyph" aria-hidden="true">卷</div>
          <div class="dropzone-copy">
            <strong>拖拽文件至此，或点击选择上传</strong>
            <p>支持一次或分批上传整体思维导图、细节图及参考资料（至少 1 份）</p>
            <p class="dropzone-formats">.png / .jpg / .jpeg / .webp / .pdf / .xmind / .mm / .doc / .docx · 单文件 ≤ 200 MB</p>
          </div>
          <button type="button" id="pickFilesBtn" class="btn-ink-secondary" data-action="triggerUploadPick" ${locked ? 'disabled' : ''}>选择文件上传</button>
        </div>`;

    return `<section class="upload-stage" aria-label="二 · 思维导图呈卷">
      <!-- ① 顶部通栏：作业要求区 -->
      ${!locked && gateIsStaleLocal() ? `<div role="alert" style="margin:0 0 14px;padding:11px 16px;border:1px solid rgba(168,50,38,.45);background:rgba(168,50,38,.1);color:#f6e9d5;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:13px;"><span>检测到本地旧版门槛记录尚未在服务端核验计分，请重新完成本卷 5 题门槛（占 10 分）以确保 AI 评分完整（已上传文件与反思草稿均完整保留）。</span><button type="button" class="mini-btn is-gold" data-action="goGate">去补测 5 题门槛 →</button></div>` : ''}
      <header class="task-banner" aria-label="项目三作业">
        <div class="task-banner-top">
          <div class="task-banner-title-group">
            <span class="task-banner-tag">${esc(C.projectCode)} · ${esc(C.modeNote)}</span>
            <h1 class="task-banner-h1">${esc(C.projectTopic)}</h1>
          </div>
          ${locked ? `<span class="task-sealed-pill">已落印呈卷 · 卷四已解锁</span>` : ''}
        </div>
        <details class="ux-step-guide">
          <summary>查看本步作业要求与考核要点</summary>
          <div class="task-banner-grid">
            <div class="task-banner-col">
              <div class="tb-item">
                <span class="tb-label">具体要求</span>
                <p>${esc(C.requirements)}</p>
              </div>
              <div class="tb-item">
                <span class="tb-label">作业形式</span>
                <p>${esc(C.formatSpec)}</p>
              </div>
            </div>
            <div class="task-banner-col is-rubric">
              <span class="tb-label">考核要点</span>
              <ol class="tb-rubric-ol">
                ${C.rubricPoints.map((pt, i) => `<li><strong>（${i + 1}）</strong>${esc(pt)}</li>`).join('')}
              </ol>
            </div>
          </div>
        </details>
      </header>

      <!-- 下半主区：左上传区（58%）+ 右自评区（42%） -->
      <div class="upload-workbench">
        <!-- ② 统一上传区 -->
        <section id="uploadZoneCard" class="work-panel upload-card" aria-labelledby="uploadZoneTitle">
          <header class="work-panel-head">
            <div>
              <h2 id="uploadZoneTitle">上传区</h2>
              <p class="panel-sub">整体思维导图、局部细节图与参考资料统一上传，图片支持缩略预览与点击放大。</p>
            </div>
            ${hasUploaded && !locked ? `<button type="button" id="addMoreFilesBtn" class="mini-btn is-gold" data-action="triggerUploadPick">+ 添加文件</button>` : ''}
          </header>
          <input type="file" id="unifiedFilesInput" accept="${esc(C.uploadAccept)}" multiple hidden>
          <div id="ch3UploadProgressHost"></div>
          ${uploadBodyHtml}
        </section>

        <!-- ③ 呈卷反思区（正式 15% 官方自评量表在呈卷后自动弹出，与修养同步） -->
        <aside id="reflectionCard" class="work-panel reflection-card" aria-labelledby="reflTitle">
          <header class="work-panel-head">
            <h2 id="reflTitle">呈卷反思与调研心得</h2>
            ${locked ? `<span class="refl-locked-note">已随卷封存</span>` : ''}
          </header>
          <textarea id="reflectionInput" class="refl-textarea" placeholder="简要记录你的文献/报告提炼体会、思维导图组织逻辑与课外调研收获（不少于 10 字；正式呈卷后将自动弹出官方 15% 自评窗口）…" ${locked ? 'readonly' : ''}>${esc(s.reflection)}</textarea>
          ${!locked && !ready ? `<details class="ux-missing-inline">
            <summary class="ux-missing-summary"><span>呈卷前尚缺 ${(!hasFiles() ? 1 : 0) + (!hasReflection() ? 1 : 0)} 项</span><span class="ux-missing-toggle">查看定位</span></summary>
            <div class="ux-missing-list">
              ${!hasFiles() ? '<button type="button" class="ux-missing-item" data-action="locateUpload"><span>① 上传至少 1 份思维导图/资料</span><span class="ux-missing-item-go">定位 →</span></button>' : ''}
              ${!hasReflection() ? `<button type="button" class="ux-missing-item" data-action="locateReflection"><span>${!hasFiles() ? '②' : '①'} 填写呈卷反思（还差 ${Math.max(1, 10 - s.reflection.trim().length)} 字）</span><span class="ux-missing-item-go">定位 →</span></button>` : ''}
            </div>
          </details>` : ''}
          <div class="submit-dock">
            ${locked
              ? `<button type="button" id="goReviewBtn" class="btn-seal-submit is-ready" data-action="goEnd">
                  <span class="seal-glyph" aria-hidden="true">卷</span>
                  <span>回顾长卷 →</span>
                </button>`
              : `<p id="submitHintText" class="submit-hint ${ready ? 'is-ready' : ''}">${esc(getSubmitHintText())}</p>
                <button type="button" id="submitSealBtn" class="btn-seal-submit ${ready ? 'is-ready' : ''}" data-action="submitSeal">
                  <span class="seal-glyph" aria-hidden="true">印</span>
                  <span>正式呈卷 →</span>
                </button>`}
          </div>
          ${(() => {
            const selfStUp = locked && typeof parent !== 'undefined' && parent?.DaoanAssessmentUI?.getSelfEvalStatus
              ? parent.DaoanAssessmentUI.getSelfEvalStatus(3, s.submission?.id || '')
              : { submitted: false, submissionId: s.submission?.id || '', score: null };
            const selfDoneUp = !!selfStUp.submitted;
            const selfScoreUp = selfDoneUp && selfStUp.score != null ? ` · ${Number(selfStUp.score).toFixed(1)} 分` : '';
            return locked
              ? `<aside class="daoan-self-eval-reminder is-dark ${selfDoneUp ? 'is-done' : 'is-pending'}" data-self-eval-chapter="3" role="region" aria-label="卷三本卷自评">
                  <div class="dser-copy">
                    <span class="dser-tag">${selfDoneUp ? `已完成本卷自评${selfScoreUp}` : '待完成本卷自评 · 占总评 15%'}</span>
                    <strong>${selfDoneUp ? `本卷 15% 自评已归档锁定${selfScoreUp}` : '本卷已呈卷 · 请当场完成本卷自评（占总评 15%）'}</strong>
                    <p>${selfDoneUp ? '已同步至「修养 → 四方评价与画像」，可随时查看明细。' : '点击下方按钮弹出官方 15% 自评窗，提交后与「修养」实时同步。'}</p>
                  </div>
                  <div class="dser-ops">
                    <button type="button" class="dser-btn ${selfDoneUp ? 'is-secondary' : 'is-primary'}" data-action="openSelfEval">${selfDoneUp ? '查看本卷自评' : '完成本卷自评'}</button>
                    <button type="button" class="dser-link" data-action="gotoXiuyangEval">去修养看四方评价 →</button>
                  </div>
                </aside>`
              : `<aside class="daoan-self-eval-reminder is-dark is-presubmit" data-self-eval-chapter="3" role="region" aria-label="卷三本卷自评提示">
                  <div class="dser-copy">
                    <span class="dser-tag">章末自评 · 占总评 15%</span>
                    <strong>正式呈卷后将自动弹出本卷自评窗口</strong>
                    <p>呈卷后可当场按官方 15% 量表完成本卷自评，并与「修养 → 四方评价与画像」实时双向同步。</p>
                  </div>
                </aside>`;
          })()}
        </aside>
      </div>
    </section>`;
  }

  function renderEnd() {
    const qs = getGateQuestions();
    const owner = host.owner();
    const sub = s.submission || {};
    const selfSt = (typeof parent !== 'undefined' && parent?.DaoanAssessmentUI?.getSelfEvalStatus)
      ? parent.DaoanAssessmentUI.getSelfEvalStatus(3, sub.id || '')
      : { submitted: false, submissionId: sub.id || '', score: null };
    const selfDone = !!selfSt.submitted;
    const selfScoreTxt = selfDone && selfSt.score != null ? ` · ${Number(selfSt.score).toFixed(1)} 分` : '';

    return `<section class="review-stage" aria-label="终 · 回顾长卷">
      <article class="review-scroll">
        <header class="review-head">
          <div>
            <div class="review-kicker">${esc(C.vol)} · ${esc(C.title)} · ${esc(C.projectCode)}呈卷档案</div>
            <h1 class="review-h1">${esc(C.projectTopic)}</h1>
            <div class="review-meta-row">
              <span>提交人：<strong>${esc(owner.name)}</strong>（${esc(C.modeNote)}）</span>
              <span>呈卷时间：<strong>${esc(sub.at || formatTime(Date.now()))}</strong></span>
              <span>后续解锁：<strong>卷四 · 把脉通衢 已解锁</strong></span>
            </div>
          </div>
          <div class="review-seal-stamp" aria-label="已呈卷封存">已呈卷<br>封存</div>
        </header>

        <aside class="daoan-self-eval-reminder is-paper ${selfDone ? 'is-done' : 'is-pending'}" data-self-eval-chapter="3" role="region" aria-label="卷三本卷自评">
          <div class="dser-copy">
            <span class="dser-tag">${selfDone ? `已完成本卷自评${selfScoreTxt}` : '待完成本卷自评 · 占总评 15%'}</span>
            <strong>${selfDone ? `本卷 15% 自评已归档锁定${selfScoreTxt}` : '本卷已呈卷 · 请当场完成本卷自评（占总评 15%）'}</strong>
            <p>${selfDone ? '已同步至「修养 → 四方评价与画像」，可点击查看明细或前往查看四方总评。' : '点击右侧按钮直接弹出官方 15% 自评窗，提交后与「修养」四方总评实时同步。'}</p>
          </div>
          <div class="dser-ops">
            <button type="button" class="dser-btn ${selfDone ? 'is-secondary' : 'is-primary'}" data-action="openSelfEval">${selfDone ? '查看本卷自评' : '完成本卷自评'}</button>
            <button type="button" class="dser-link" data-action="gotoXiuyangEval">去修养看四方评价 →</button>
          </div>
        </aside>

        <!-- 四方评价口径条 -->
        <div class="eval-strip" aria-label="四方评价状态">
          <div class="eval-cell is-locked">
            <span>自评（15%）</span>
            <strong>${selfDone ? '已完成并锁定' : '待完成 15% 量表自评'}</strong>
          </div>
          <div class="eval-cell">
            <span>教师30% · 行业15%</span>
            <strong>成绩待评</strong>
          </div>
          <div class="eval-cell">
            <span>AI评价（40%）</span>
            <strong>成绩待评</strong>
          </div>
          <div class="eval-cell">
            <span>综合总评</span>
            <strong>缺项待补 · 不阻塞通关</strong>
          </div>
        </div>

        <!-- 1. 已呈交文件 -->
        <section class="review-section" aria-labelledby="rvFilesHead">
          <h2 id="rvFilesHead">壹 · 已呈交文件（共 ${s.files.length} 份）</h2>
          ${s.files.length ? `
            <div class="rv-files-grid ${s.files.length === 1 ? 'is-single' : ''}">
              ${s.files.map((item, i) => `
                <article class="rv-file-tile">
                  ${item.isImage && (item.dataUrl || item.downloadUrl)
                    ? `<button type="button" class="rv-tile-img-btn" data-action="previewFile" data-idx="${i}" aria-label="点击放大审看 ${esc(item.name)}">
                        <img ${item.dataUrl ? `src="${item.dataUrl}"` : `data-server-src="${esc(item.downloadUrl)}"`} alt="${esc(item.name)}">
                        <span class="rv-tile-zoom">点击放大审看</span>
                      </button>`
                    : `<div class="rv-tile-doc">
                        <span class="rv-ext">.${esc(item.ext || 'FILE').toUpperCase()}</span>
                        <span class="rv-tile-doc-note">已封存文档</span>
                      </div>`}
                  <div class="rv-tile-foot">
                    <strong title="${esc(item.name)}">${esc(item.name)}</strong>
                    <span>${formatSize(item.size)} · ${esc((item.ext || 'FILE').toUpperCase())}${(item.downloadUrl || item.dataUrl) ? ` · <button type="button" class="mini-btn" data-action="downloadFile" data-idx="${i}">下载原件</button>` : ''}</span>
                  </div>
                </article>`).join('')}
            </div>
          ` : `<p class="rv-empty">暂无已呈交文件记录。</p>`}
        </section>

        <!-- 2. 自评（15%，待双师/AI 评阅） -->
        <section class="review-section" aria-labelledby="rvReflHead">
          <h2 id="rvReflHead">贰 · 自评（15% · 待双师 / AI 评阅）</h2>
          <blockquote class="rv-reflection-box">${esc(s.reflection || '未填写自评。')}</blockquote>
        </section>

        <!-- 3. 关卡三 5 道门槛真题权威解析复盘 -->
        <section class="review-section" aria-labelledby="rvQuizHead">
          <div class="rv-quiz-head">
            <h2 id="rvQuizHead">叁 · 关卡三 5 道门槛真题权威解析复盘</h2>
            <span class="rv-quiz-badge">${gatePassed() ? '已通过 5 题资质门槛' : '呈卷后统一开放解析复盘'}</span>
          </div>
          <div class="rv-quiz-list">
            ${qs.map((q, i) => {
              const myKey = s.gate.answers[i] || '';
              const myOpt = q.options.find(o => o.key === myKey);
              const ansOpt = q.options.find(o => o.key === q.answer);
              const isCorrect = myKey === q.answer;
              return `<article class="rv-quiz-item">
                <div class="rv-quiz-top">
                  <h3>第 ${q.index} 题 · ${esc(q.stem)}</h3>
                  <span class="rv-ans-tag ${myKey ? (isCorrect ? 'is-right' : 'is-diff') : ''}">
                    ${myKey ? (isCorrect ? `你的作答：${esc(myKey)}（正确）` : `你的作答：${esc(myKey)}`) : '门槛未作答'}
                  </span>
                </div>
                <div class="rv-quiz-compare">
                  ${myOpt ? `<p class="rv-my-ans"><strong>你的原答：</strong>${esc(myOpt.key)}. ${esc(myOpt.text)}</p>` : ''}
                  <p class="rv-std-ans"><strong>标准答案：</strong>${esc(q.answer)}. ${esc(ansOpt ? ansOpt.text : '')}</p>
                  <p class="rv-exp"><strong>权威解析：</strong>${esc(q.explanation)}</p>
                </div>
              </article>`;
            }).join('')}
          </div>
        </section>

        <!-- 底部操作栏 -->
        <footer class="review-foot">
          <div class="review-foot-left">
            <button type="button" class="btn-paper-secondary" data-action="goUpload">查看呈卷页</button>
            <button type="button" class="btn-paper-secondary" data-action="exportDraft">导出卷宗 JSON</button>
          </div>
          <button type="button" id="nextChapterBtn" class="btnScrollOrder" data-action="nextChapter">
            <span class="orderSeal" aria-hidden="true">启</span>
            <span>前往卷四 · 把脉通衢</span>
            <span class="orderArrow" aria-hidden="true">→</span>
          </button>
        </footer>
      </article>
    </section>`;
  }

  /* ======== Global Floating Old Monkey (Shared with DaoanMonkeyAgent) ======== */
  function syncFloatingMonkey() {
    if(!monkeyRoot)return;
    parent.DaoanMonkeyDialog.mount(monkeyRoot,{chapterId:3,locked:gateLocked,hidden:()=>false,retest:openGateForRetest,context:ch3Context});
  }

  /* ======== Lightbox & Teacher Demo Tools Modals ======== */
  function renderLightbox() {
    if (!lightboxRoot) return;
    if (!lightboxItem) {
      lightboxRoot.hidden = true;
      lightboxRoot.innerHTML = '';
      return;
    }
    lightboxRoot.hidden = false;
    lightboxRoot.innerHTML = `
      <div class="modal-backdrop" data-action="closeLightbox"></div>
      <div id="imgPreviewModal" class="lightbox-dialog" role="dialog" aria-modal="true" aria-label="思维导图放大审看">
        <header class="lightbox-head">
          <div>
            <strong>${esc(lightboxItem.name)}</strong>
            <span>${formatSize(lightboxItem.size)} · ${esc(lightboxItem.uploadedAt || '')}</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            ${(lightboxItem.downloadUrl || lightboxItem.dataUrl) ? `<button type="button" class="mini-btn" data-action="downloadLightbox">下载原件</button>` : ''}
            <button type="button" class="lightbox-close" data-action="closeLightbox" aria-label="关闭大图预览">× 关闭</button>
          </div>
        </header>
        <div class="lightbox-body">
          <img src="${lightboxItem.dataUrl}" alt="${esc(lightboxItem.name)}">
        </div>
      </div>
    `;
  }

  function renderToolsModal() {
    if (!toolsModalRoot) return;
    if (!toolsModalOpen) {
      toolsModalRoot.hidden = true;
      toolsModalRoot.innerHTML = '';
      return;
    }
    toolsModalRoot.hidden = false;
    toolsModalRoot.innerHTML = `
      <div class="modal-backdrop" data-action="closeTools"></div>
      <div class="tools-dialog" role="dialog" aria-modal="true" aria-label="卷三教师演示工具">
        <header class="tools-head">
          <div>
            <div class="tools-kicker">卷三 · 智行合一 · 课堂演示辅助</div>
            <h3>教师演示与体验工具</h3>
          </div>
          <button type="button" class="lightbox-close" data-action="closeTools" aria-label="关闭演示工具">×</button>
        </header>
        <div class="tools-body">
          <button type="button" class="tool-action-row" data-action="demoPassGate">
            <strong>一键通过 5 题资质门槛</strong>
            <span>即时解锁顶栏、行囊与右下角老猴子（DeepSeek），方便课堂演示 AI 调研助手。</span>
          </button>
          <button type="button" class="tool-action-row" data-action="demoFillSample">
            <strong>填入演示思维导图与自评</strong>
            <span>自动生成整体 ADAS 思维导图、AEB 细节图与自评示例，快速体验统一上传与呈卷。</span>
          </button>
          <button type="button" class="tool-action-row is-danger" data-action="demoReset">
            <strong>重置本关全部进度</strong>
            <span>清空卷三本机答题、已传文件与呈卷记录，回到「序 · 任务书」。</span>
          </button>
        </div>
      </div>
    `;
  }

  /* ======== Live Submit Hint Update (without disrupting textarea focus) ======== */
  function updateLiveUploadMeta() {
    if (s.scene !== 'upload') return;
    const ready = isReadyToSubmit();
    const hint = document.getElementById('submitHintText');
    if (hint) {
      hint.textContent = getSubmitHintText();
      hint.classList.toggle('is-ready', ready);
    }
    const btn = document.getElementById('submitSealBtn');
    if (btn) btn.classList.toggle('is-ready', ready);
  }

  /* ======== Main Render ======== */
  function bindUploadInputs() {
    const fileInput = document.getElementById('unifiedFilesInput');
    fileInput?.addEventListener('change', e => {
      handleUploadFiles(e.target.files);
      e.target.value = '';
    });

    // Drag-and-drop handler on the single unified dropzone
    const zone = document.getElementById('unifiedDropZone');
    if (zone) {
      zone.addEventListener('dragover', e => {
        if (s.submission) return;
        e.preventDefault();
        zone.classList.add('is-dragover');
      });
      zone.addEventListener('dragleave', e => {
        if (!zone.contains(e.relatedTarget)) zone.classList.remove('is-dragover');
      });
      zone.addEventListener('drop', e => {
        zone.classList.remove('is-dragover');
        if (s.submission) return;
        e.preventDefault();
        const files = e.dataTransfer?.files;
        if (files && files.length) handleUploadFiles(files);
      });
    }

    const reflInput = document.getElementById('reflectionInput');
    reflInput?.addEventListener('input', e => {
      s.reflection = e.target.value;
      save();
      updateLiveUploadMeta();
    });
  }

  function exportDraftJson() {
    const payload = {
      exportedAt: formatTime(Date.now()),
      chapter: `${C.vol} · ${C.title}`,
      owner: host.owner(),
      projectTopic: C.projectTopic,
      gatePassed: gatePassed(),
      files: s.files.map(f => ({ name: f.name, size: f.size, ext: f.ext, uploadedAt: f.uploadedAt })),
      reflection: s.reflection,
      submission: s.submission
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `daoan-ch3-adas-mindmap-${Date.now()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    sound('playConfirm');
    toast('已导出卷三思维导图卷宗 JSON');
  }

  function syncHostReadonlyBar() {
    const show = !!(s.submission && s.scene !== 'end');
    parent?.DaoanChapterPack?.setReadonlyBar?.(show, {
      sub: '原答与呈卷记录已封存锁定，不会修改或覆盖提交。',
      onReturn: () => {
        sound('playScrollTurn');
        go('end');
      }
    });
  }

  function render() {
    document.body.className = `scene-${s.scene}${paused ? ' is-paused' : ''}${s.submission ? ' is-readonly-review' : ''}`;
    syncHostReadonlyBar();
    if (s.scene === 'intro') {
      if (window.DaoanRitual?.isMissionUnfurling?.(main)) {
        window.DaoanRitual.patchMissionCta(main, introCtaText());
      } else {
        main.innerHTML = renderIntro();
      }
    }
    else if (s.scene === 'gate') {
      main.innerHTML = renderGate();
      if (s.submission) {
        main.querySelectorAll('[data-action="gatePick"], [data-action="gateSubmit"], [data-action="gateRetryOrSubmit"], [data-action="gateBypassEnter"], [data-action="gateRetakeForScore"]').forEach(el => { el.disabled = true; });
      }
    }
    else if (s.scene === 'upload') main.innerHTML = renderUpload();
    else main.innerHTML = renderEnd();

    if (s.scene === 'upload') bindUploadInputs();
    hydrateServerPreviews();
    if (saveStatusEl) {
      saveStatusEl.textContent = s.submission ? '云端与本机已封存 · 呈卷反思已锁' : '本机自动存档';
    }
    parent.DaoanMonkeyAgent?.setContext?.(ch3Context());
    syncFloatingMonkey();
    renderLightbox();
    renderToolsModal();
    notifyHost();
  }

  /* ======== Delegated Click Actions ======== */
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;

    if (action === 'enterFromIntro') {
      introUnfurl = false;
      if (s.submission) go('end');
      else if (gatePassed() || gateBypassed()) go('upload');
      else go('gate');
      return;
    }

    if (action === 'gateJump') {
      gateIdx = Number(btn.dataset.idx) || 0;
      sound('playNavClick');
      render();
      return;
    }

    if (action === 'gatePick') {
      if (s.submission || (gatePassed() && !gateRetaking)) return;
      const idx = Number(btn.dataset.idx);
      const key = btn.dataset.key;
      if (!Number.isNaN(idx) && key) {
        if (!Object.keys(s.gate.answers || {}).length && s.gate.lastSubmittedAnswers) {
          s.gate.answers = { ...s.gate.lastSubmittedAnswers };
        }
        s.gate.answers[idx] = key;
        sound('playNavClick');
        save();
        render();
      }
      return;
    }

    if (action === 'gateRetakeForScore') {
      if (!gatePassed() || s.submission) return;
      gateRetaking = true;
      s.gate.prevAnswersBackup = { ...s.gate.answers };
      gateLastSubmittedAnswers = { ...(s.gate.lastSubmittedAnswers || s.gate.answers) };
      const qs = getGateQuestions();
      if (!Array.isArray(s.gate.wrongIndices) || !s.gate.wrongIndices.length) {
        s.gate.wrongIndices = qs.flatMap((q, i) => (s.gate.answers[i] !== q.answer ? [i] : []));
      }
      gateIdx = s.gate.wrongIndices[0] ?? 0;
      sound('playNavClick');
      render();
      return;
    }

    if (action === 'gateCancelRetake') {
      if (!gateRetaking) return;
      gateRetaking = false;
      if (s.gate.prevAnswersBackup) {
        s.gate.answers = { ...s.gate.prevAnswersBackup };
        delete s.gate.prevAnswersBackup;
      }
      sound('playNavClick');
      render();
      return;
    }

    if (action === 'gatePrev') {
      if (gateIdx > 0) {
        gateIdx -= 1;
        sound('playNavClick');
        render();
      }
      return;
    }

    if (action === 'gateNext') {
      const qs = getGateQuestions();
      if (gateIdx < qs.length - 1) {
        gateIdx += 1;
        sound('playNavClick');
        render();
      }
      return;
    }

    if (action === 'gateSubmit') {
      if (s.submission) return;
      submitGateQuiz();
      return;
    }

    if (action === 'gateRetryOrSubmit') {
      if (s.submission) return;
      const qs = getGateQuestions();
      const unanswered = qs.findIndex((_, i) => !s.gate.answers[i]);
      if (unanswered >= 0) {
        gateIdx = unanswered;
        sound('playSeal');
        toast(`请先完成第 ${unanswered + 1} 题再核验。`);
        render();
        return;
      }
      const lastSub = s.gate.lastSubmittedAnswers || gateLastSubmittedAnswers;
      const isDirty = !lastSub || qs.some((_, i) => (s.gate.answers[i] || '') !== (lastSub[i] || ''));
      if (s.gate.wrongIndices.length > 0 && !isDirty) {
        gateIdx = s.gate.wrongIndices[0];
        sound('playNavClick');
        toast(`已定位至第 ${gateIdx + 1} 题（✗），改选新答案后点击下方「重新提交验分」更新成绩。`);
        render();
        return;
      }
      submitGateQuiz();
      return;
    }

    if (action === 'gateBypassEnter') {
      if (!gatePassed() && !s.gate.attempted) {
        sound('playSeal');
        toast('请先完成并提交全部 5 道门槛题，系统记录实分后方可选择暂不解锁 AI 直接入关。');
        return;
      }
      s.gate.bypassed = true;
      s.gateBypassed = true;
      s.gate.returnScene = '';
      sound('playScrollTurn');
      save('暂不解锁 AI，直接进入思维导图上传页');
      go('upload', { silent: true });
      toast('已进入上传页（本次 5 题实分已记录，老猴子暂保持铜锁，随时可点铜锁头像或门槛节点补考解锁）。');
      return;
    }

    if (action === 'gateReturnPrev') {
      if (s.submission) {
        go(s.gate.returnScene || 'end');
        return;
      }
      const target = s.gate.returnScene || 'upload';
      s.gate.returnScene = '';
      if (!gatePassed()) {
        s.gate.bypassed = true;
        s.gateBypassed = true;
      }
      save('从资质门槛返回上传页');
      go(target);
      return;
    }

    if (action === 'locateUpload') {
      parent.DaoanClarity?.flashTarget?.('#uploadZoneCard', document);
      return;
    }
    if (action === 'locateReflection') {
      parent.DaoanClarity?.flashTarget?.('#reflectionInput', document);
      return;
    }

    if (action === 'goUpload') {
      go('upload');
      return;
    }

    if (action === 'goEnd') {
      go('end');
      return;
    }

    if (action === 'goGateRetest') {
      openGateForRetest();
      return;
    }

    if (action === 'openMonkeyFromGate') {
      if (!gateLocked()) {
        syncFloatingMonkey();
        parent.DaoanMonkeyDialog.get(monkeyRoot).open();
      }
      return;
    }

    if (action === 'triggerUploadPick') {
      if (s.submission) return;
      document.getElementById('unifiedFilesInput')?.click();
      return;
    }

    if (action === 'removeFile') {
      if (s.submission) return;
      const idx = Number(btn.dataset.idx);
      if (!Number.isNaN(idx) && s.files[idx]) {
        const removed = s.files.splice(idx, 1)[0];
        sound('playNavClick');
        save(`移除文件：${removed.name}`);
        render();
        toast(`已移除：${removed.name}`);
      }
      return;
    }

    if (action === 'downloadFile' || action === 'downloadLightbox') {
      const item = action === 'downloadLightbox' ? lightboxItem : s.files[Number(btn.dataset.idx)];
      if (!item) return;
      const triggerDownload = blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = item.name || 'attachment';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 15000);
      };
      if (item.downloadUrl && parent.DaoanApi) {
        parent.DaoanApi.fetchBlob(item.downloadUrl, 'student')
          .then(triggerDownload)
          .catch(err => toast(err?.message || '附件下载失败。'));
      } else if (item.dataUrl) {
        const blob = dataUrlToBlob(item.dataUrl);
        if (blob) triggerDownload(blob);
      }
      return;
    }

    if (action === 'previewFile') {
      const idx = Number(btn.dataset.idx);
      const item = s.files[idx];
      if (item?.isImage && (item.dataUrl || item.downloadUrl)) {
        resolvePreviewUrl(item).then(url => {
          if (!url) return;
          lightboxItem = { ...item, dataUrl: url };
          sound('playScrollTurn');
          renderLightbox();
        }).catch(() => toast('图片加载失败，请重试。'));
      }
      return;
    }

    if (action === 'closeLightbox') {
      lightboxItem = null;
      sound('playNavClick');
      renderLightbox();
      return;
    }

    if (action === 'submitSeal') {
      if (submittingSeal || s.submission) return;
      if (!hasFiles()) {
        sound('playSeal');
        toast('请先在左侧上传区上传至少 1 份文件（思维导图、细节图或参考资料）。');
        document.getElementById('uploadZoneCard')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (!hasReflection()) {
        sound('playSeal');
        toast('请在右侧填写不少于 10 字的反思再落印呈卷。');
        document.getElementById('reflectionInput')?.focus();
        return;
      }
      const now = Date.now();
      const ownerMeta = { account: parent.__DAOAN_AUTH__?.studentSession?.account, classId: parent.__DAOAN_AUTH__?.studentSession?.classId || 'c1' };
      const draftSub = {
        at: formatTime(now),
        ts: now,
        fileCount: s.files.length,
        fileNames: s.files.map(f => f.name),
        reflectionLen: s.reflection.trim().length,
        gatePassedAtSubmit: gatePassed()
      };

      (async () => {
        if (isStudentBackend() && parent.DaoanSubmissions?.submitLegacyChapter) {
          submittingSeal = true;
          const sealBtn = document.getElementById('submitSealBtn');
          if (sealBtn) sealBtn.disabled = true;
          toast('正在向云端正式呈卷并封存附件……');
          try {
            const fileIds = [];
            for (const f of s.files) {
              if (f.serverId) {
                fileIds.push(f.serverId);
              } else if (f.dataUrl) {
                const blob = dataUrlToBlob(f.dataUrl);
                if (blob) {
                  const meta = await parent.DaoanApi.uploadFile(new File([blob], f.name, { type: f.mime || 'image/png' }), 3, 'mindmap');
                  f.id = meta.id;
                  f.serverId = meta.id;
                  f.downloadUrl = meta.downloadUrl;
                  f.sha256 = meta.sha256 || '';
                  f.mime = meta.mimeType || f.mime || '';
                  f.mimeType = meta.mimeType || f.mime || '';
                  fileIds.push(meta.id);
                }
              }
            }
            if (fileIds.length === 0) {
              throw new Error('缺少已上传到服务端的有效附件，请重新选择文件上传后再呈卷。');
            }
            const candidate = JSON.parse(JSON.stringify(s));
            candidate.owner = ownerMeta;
            candidate.submission = draftSub;
            candidate.scene = 'end';
            const res = await parent.DaoanSubmissions.submitLegacyChapter(3, {
              chapterTitle: '卷三 · 智行合一',
              processSnapshot: candidate,
              fileIds
            });
            if (res?.submission?.id) {
              draftSub.id = res.submission.id;
              draftSub.version = res.submission.version || 1;
            }
          } catch (err) {
            submittingSeal = false;
            const sealBtn2 = document.getElementById('submitSealBtn');
            if (sealBtn2) sealBtn2.disabled = false;
            sound('playSeal');
            toast('云端呈卷失败（尚未封存，文件与草稿已保留，请重试）：' + (err?.message || '网络异常'));
            return;
          } finally {
            submittingSeal = false;
          }
        }
        s.owner = ownerMeta;
        s.submission = draftSub;
        s.scene = 'end';
        sound('playSeal');
        save('正式落印呈卷 · 解锁卷四');
        render();
        window.scrollTo({ top: 0, behavior: 'instant' });
        toast('已正式呈卷并解锁卷四，请顺手完成本卷 15% 自评。');
        try {
          window.parent.postMessage({ type: 'daoan:openSelfEvalModal', chapterId: 3, submissionId: draftSub.id || '', auto: true }, window.location.origin);
        } catch (_) {
          parent?.DaoanOpenSelfEvalModal?.(3, draftSub.id || '', { auto: true });
        }
      })();
      return;
    }

    if (action === 'openSelfEval') {
      sound('playConfirm');
      const subId = s.submission?.id || parent?.DaoanAssessmentUI?.getSelfEvalStatus?.(3)?.submissionId || '';
      try {
        window.parent.postMessage({ type: 'daoan:openSelfEvalModal', chapterId: 3, submissionId: subId, auto: false }, window.location.origin);
      } catch (_) {
        parent?.DaoanOpenSelfEvalModal?.(3, subId, { auto: false });
      }
      return;
    }

    if (action === 'gotoXiuyangEval') {
      sound('playConfirm');
      const subId = s.submission?.id || parent?.DaoanAssessmentUI?.getSelfEvalStatus?.(3)?.submissionId || '';
      try {
        window.parent.postMessage({ type: 'daoan:gotoXiuyangEval', chapterId: 3, submissionId: subId }, window.location.origin);
      } catch (_) {
        parent?.DaoanOpenSelfEval?.(3, subId);
      }
      return;
    }

    if (action === 'nextChapter') {
      sound('playConfirm');
      host.nextChapter();
      return;
    }

    if (action === 'exportDraft') {
      exportDraftJson();
      return;
    }

    if (action === 'closeTools') {
      toolsModalOpen = false;
      renderToolsModal();
      return;
    }

    if (action === 'demoPassGate') {
      const qs = getGateQuestions();
      qs.forEach((q, i) => { s.gate.answers[i] = q.answer; });
      s.gate.passed = true;
      s.gate.bypassed = false;
      s.gate.attempted = true;
      s.gate.wrongIndices = [];
      s.gate.passedAt = Date.now();
      s.gate.demoBypass = true;
      toolsModalOpen = false;
      sound('playConfirm');
      save('教师演示一键通过卷三资质门槛');
      parent.DaoanMonkeyAgent?.notifyLockChange?.();
      if (s.scene === 'intro' || s.scene === 'gate') s.scene = 'upload';
      render();
      toast('已开启演示资质：三端老猴子（DeepSeek）已同步解锁！');
      return;
    }

    if (action === 'demoFillSample') {
      if (s.submission) {
        toast('当前已封存呈卷，如需重新体验请先点击「重置本关全部进度」。');
        return;
      }
      const mainUrl = createDemoMindmapDataUrl(
        '最新电动汽车 ADAS 智驾技术组成与路线总览',
        '感知层 · 决策规划（端到端 / VLA / 世界模型）· 执行控制 · 国内车企动态对比',
        [
          { head: '一、感知层传感器融合', items: ['毫米波雷达：测距测速抗雨雾', '前视/环视摄像头：语义识别', '激光雷达：高精度三维点云', '超声波雷达：低速近距泊车'] },
          { head: '二、决策与算法演进', items: ['BEV + OCC 占用网络构建空间', '传统模块化 → 一段式端到端', 'VLA 视觉-语言-动作统一建模', '世界模型推演长尾风险工况'] },
          { head: '三、主动安全与控制执行', items: ['主动干预：AEB / ACC / LKA / NOA', '线控底盘：EHB/EMB + SBW 协同', 'GB/T 40429—2021 L2 责任边界', 'ODD 边界与 DMS 接管冗余'] },
          { head: '四、国内主流车企动态对比', items: ['华为乾崑 ADS：多传感器 + WEWA', '小鹏 / 理想：端到端 + VLA 架构', '比亚迪天神之眼：全系智驾普及', 'L3 有条件自动驾驶试点推进'] }
        ]
      );
      const detailUrl = createDemoMindmapDataUrl(
        '细节图：AEB 自动紧急制动原理与边界拆解',
        '基于 GB/T 39901—2021 与多传感器融合触发策略',
        [
          { head: '目标检测与融合', items: ['摄像头识别行人/两轮/尾车', '毫米波雷达测相对速度与距离'] },
          { head: '碰撞时间 TTC 评估', items: ['TTC 分级预警与制动力分配', '静态异形目标与低附着路面挑战'] },
          { head: '执行与法规标准', items: ['线控制动建压响应 <150ms', 'GB/T 39901 试验工况与 ODD'] },
          { head: '前沿演进方向', items: ['端到端通用障碍物识别（GOD）', '雨雾夜间多源冗余提升置信度'] }
        ]
      );
      s.files = [
        {
          id: 'demo-main-' + Date.now(),
          name: '电动汽车ADAS智驾技术架构思维导图_演示.png',
          size: 186420,
          ext: 'png',
          mime: 'image/png',
          isImage: true,
          dataUrl: mainUrl,
          uploadedAt: formatTime(Date.now())
        },
        {
          id: 'demo-detail-' + Date.now(),
          name: '细节图_AEB原理与边界拆解_演示.png',
          size: 142800,
          ext: 'png',
          mime: 'image/png',
          isImage: true,
          dataUrl: detailUrl,
          uploadedAt: formatTime(Date.now())
        }
      ];
      s.reflection = '本次个人独立调研系统阅读了国标 GB/T 40429—2021、GB/T 39901—2021 及国内主流车企 2025—2026 智驾技术公开报告，将 ADAS 按“感知—决策—执行—车企路线”四维结构化绘入思维导图，并重点补充了 AEB 原理与 ODD 边界细节图。';
      if (!canEnterUpload()) {
        s.gate.bypassed = true;
        s.gateBypassed = true;
      }
      s.scene = 'upload';
      toolsModalOpen = false;
      sound('playConfirm');
      save('填入演示思维导图与自评');
      render();
      toast('已填入演示思维导图与自评！');
      return;
    }

    if (action === 'demoReset') {
      s = fresh();
      gateIdx = 0;
      gateLastSubmittedAnswers = null;
      floatMonkeyOpen = false;
      monkeyGatePopOpen = false;
      lightboxItem = null;
      toolsModalOpen = false;
      introUnfurl = true;
      sound('playScrollTurn');
      save('重置卷三本关进度');
      parent.DaoanMonkeyAgent?.notifyLockChange?.();
      render();
      toast('已重置卷三进度，回到「序 · 任务书」。');
      return;
    }
  });

  // Footer controls
  document.getElementById('openToolsBtn')?.addEventListener('click', () => {
    toolsModalOpen = true;
    sound('playNavClick');
    renderToolsModal();
  });
  document.getElementById('exportDraft')?.addEventListener('click', () => exportDraftJson());

  // Escape closes modals / drawers cleanly
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (lightboxItem) {
      lightboxItem = null;
      renderLightbox();
    } else if (toolsModalOpen) {
      toolsModalOpen = false;
      renderToolsModal();
    } else if (floatMonkeyOpen || monkeyGatePopOpen) {
      floatMonkeyOpen = false;
      monkeyGatePopOpen = false;
      syncFloatingMonkey();
    }
  });

  // Subscribe to global Old Monkey Agent for real-time 3-end sync
  const unsubMonkey = parent.DaoanMonkeyAgent?.subscribe?.((_snap, evt) => {
    if (evt === 'message' || evt === 'clear' || evt === 'lock' || evt === 'blocked' || evt === 'status') {
      syncFloatingMonkey();
    }
  });
  window.addEventListener('pagehide', () => { unsubMonkey?.(); });

  // Expose stage API to host adapter and verification harness
  window.ZhixingStage = {
    go,
    openGateForRetest,
    openTools: () => {
      toolsModalOpen = true;
      sound('playNavClick');
      renderToolsModal();
    },
    pause: value => {
      paused = !!value;
      document.body.classList.toggle('is-paused', paused);
    },
    snapshot: () => JSON.parse(JSON.stringify({
      ...s,
      gatePassed: gatePassed(),
      gateBypassed: gateBypassed(),
      gateLocked: gateLocked(),
      questionCount: getGateQuestions().length
    })),
    monkey: {
      isOpen:()=>!!parent.DaoanMonkeyDialog.get(monkeyRoot)?.isOpen(),
      isGateLocked:gateLocked,
      open:()=>{syncFloatingMonkey();return parent.DaoanMonkeyDialog.get(monkeyRoot)?.open();},
      close:()=>parent.DaoanMonkeyDialog.get(monkeyRoot)?.close(),
      sync:syncFloatingMonkey
    }
  };

  window.addEventListener('message', e => {
    if (e.origin === window.location.origin && e.data?.type === 'daoan:selfEvalUpdated' && Number(e.data.chapterId) === 3) {
      if (s.scene === 'end' || s.scene === 'upload') render();
    }
  });

  render();
})();
