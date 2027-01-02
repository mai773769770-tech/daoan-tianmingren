/* Chapter four: static, clearly fictional street scene and a four-diagnosis field notebook. */
(function (global) {
  'use strict';
  const store=global.DaoanSubmissions,esc=store.escape,requirements=global.DAOAN_CH4_REQUIREMENTS;
  const STEPS=[['brief','序 · 任务书'],['standard','一 · 规范研读'],['qualify','二 · 资质门槛'],['diagnosis','三 · 四诊台'],['prescription','终 · 处方呈卷']];
  const modes=[['look','望','几何视距'],['hear','闻','流量配时'],['ask','问','标志渠化'],['cut','切','规范量化']];
  const variants=[
    {title:'两路口 · 城区干道样例',focus:'先巡看进口视距与行人过街空间。',note:'虚拟课堂变式 A · 非实际地名与路口数据'},
    {title:'观音桥型 · 弯道进口样例',focus:'先巡看弯道进口视线与渠化导向。',note:'虚拟课堂变式 B · 仅借用场景类型，不对应实际路口'},
    {title:'接送学口 · 信号交叉口样例',focus:'先巡看信号相位与行人过街衔接。',note:'虚拟课堂变式 C · 示意参数，待真实资料替换'}
  ];
  const questionData=global.DaoanQualification.questions(4);
  const STANDARD_MIN_MS=5*60*1000;
  const defaults=()=>({step:'brief',variant:0,readGuide:false,readStandard:{pdfVersion:'JTG-B05-2015',startedAt:null,activeSince:null,accumulatedMs:0,completed:false,confirmedAt:null},qualPane:'guide',quiz:{},quizSubmitted:false,qualPassed:false,mode:'look',selectedPin:null,findings:{},findingDrafts:{},history:[],meditationStartedAt:null,meditationAnswers:{hazard:'',evidence:'',limits:''},meditationSealed:false,prescription:{measures:''},site:{location:'',standards:'',survey:'',imageSource:''},aiDeclaration:{mode:'independent',label:'本次独立完成（未使用 AI）'},images:[],selectedImage:-1,files:[],requirementsVersion:requirements.version,submittedId:null,submittedAt:null,saving:false});
  let game=defaults(),loaded=false,error='',writeQueue=Promise.resolve(),writeFailed=false,readingTimer=null,lastSyncedReadingMs=0,missionScrollFresh=true;
  let uploadProgress={active:false,percent:0,loaded:0,total:0,fileName:'',index:0,count:0};
  const STEP_LEADS={
    brief:'',
    qualify:'',
    standard:'',
    diagnosis:'写明所选重庆主城区信号交叉口位置、参考国家标准与七方面安全隐患分析（可选附现场照片）。',
    prescription:'填写整改建议与依据，上传图文诊断报告（最大 200 MB）后正式呈卷。'
  };
  function isStepDone(id){
    if(game.submittedId)return true;
    if(id==='brief')return game.step!=='brief'||!!game.readStandard?.startedAt||!!global.DaoanQualification?.hasSubmitted?.(4);
    if(id==='standard')return !!game.readStandard?.completed;
    if(id==='qualify')return !!global.DaoanQualification?.hasSubmitted?.(4);
    if(id==='diagnosis')return !!(game.site.location?.trim()&&game.site.standards?.trim()&&game.site.survey?.trim());
    if(id==='prescription')return !!game.submittedId;
    return false;
  }
  function updateUploadProgressDom(){
    const host=document.getElementById('ch4UploadProgressHost');
    if(host&&global.DaoanClarity?.renderUploadProgressHtml){
      host.innerHTML=global.DaoanClarity.renderUploadProgressHtml(uploadProgress);
    }
  }
  const safeUuid=()=>global.DaoanApi?.uuid ? global.DaoanApi.uuid() : (Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10));
  function syncReadingHeartbeat(force=false){
    if(!global.DaoanApi||global.DaoanReview?.active||isPreview()||game.submittedId)return;
    const elapsedMs=readingElapsed();
    const deltaSec=Math.max(0,Math.floor((elapsedMs-lastSyncedReadingMs)/1000));
    if(!force&&deltaSec<15)return;
    if(deltaSec<=0&&!force)return;
    lastSyncedReadingMs=elapsedMs;
    global.DaoanApi.post('/reading/ch4/heartbeat',{delta_seconds:Math.min(30,deltaSec),client_total_seconds:Math.floor(elapsedMs/1000),heartbeat_id:safeUuid(),standard_code:'JTG-B05-2015'},{portal:'student'}).then(res=>{
      if(res?.reading){
        const serverMs=Number(res.reading.accumulatedMs)||0;
        game.readStandard.accumulatedMs=serverMs;
        if(game.readStandard.activeSince)game.readStandard.activeSince=Date.now();
        lastSyncedReadingMs=serverMs;
        if(res.reading.completed){game.readStandard.completed=true;game.readStandard.confirmedAt=res.reading.confirmedAt;}
        store.setServerReadingCh4?.(res.reading);
      }
    }).catch(()=>{});
  }
  const scenarioFor=identity=>{const text=String(identity||'student');let hash=0;for(let i=0;i<text.length;i++)hash=(hash*31+text.charCodeAt(i))>>>0;return hash%variants.length;};
  const isPreview=()=>global.__DAOAN_AUTH__?.mode==='teacher_preview';
  const escAttr=value=>esc(value).replace(/`/g,'&#96;');
  const note=text=>`<p class="ch4-note">${text}</p>`;
  const btn=(label,call,primary=false,disabled=false)=>`<button type="button" class="${primary?'brush-gold-cta chapter-action-primary':'brush-ink-btn chapter-action-secondary'}" onclick="DaoanCh4.${call}" ${disabled?'disabled':''}>${label}</button>`;
  const ch=()=>global.getChapter(4);
  function remember(){if(!loaded||game.submittedId)return;writeFailed=false;const snapshot=structuredClone(game);delete snapshot.saving;delete snapshot.submission;writeQueue=writeQueue.catch(()=>{}).then(()=>store.putDraft(snapshot,4));writeQueue.catch(()=>{writeFailed=true;global.toast('草稿未写入','请检查浏览器存储空间；提交前请确认仍在本页。');});}
  const editable=()=>loaded&&!error&&!game.saving&&!game.submittedId&&!isPreview();
  function syncProgress(){
    if(!loaded)return;
    game.qualPassed=global.DaoanQualification.passed(4);global.DaoanQualification.sync(4);
    const done=!!game.submittedId;
    const hasProgress=!!(done||game.readGuide||game.readStandard?.startedAt||game.readStandard?.completed||(game.findings&&Object.keys(game.findings).length)||(game.site?.location||'').trim()||(game.site?.survey||'').trim()||(game.files&&game.files.length)||(game.step&&game.step!=='brief'));
    ch().gameStatus='重庆主城区信号交叉口 · 七方面诊断与图文报告';
    ch().completed=done;
    ch().started=hasProgress;
    ch().status=done?'completed':(hasProgress?'in_progress':'unlocked');
    ch().statusLabel=done?'已提交':(hasProgress?'四诊进行中':'已解锁 · 四诊待启');
    ch().access='已解锁';ch().shrineBlossom=done;
    ch().requiredMeditations=0;ch().noAiPassed=false;ch().doneMeditations=0;
    if(global.state.noAiMode==='ch4_meditate'){global.state.noAiActive=false;global.state.noAiMode='jinzifa';}
    if(done)ch().score={self:null,ai:null,total:null,state:'量表待配置',rubricPending:true,submitted:true};
    global.DaoanChapterAccess?.sync?.();
  }
  function init(){
    const identity=store.identity(4);
    return store.getDraft(4).then(saved=>{
      if(saved?.data){
        const restoredRead={...defaults().readStandard,...saved.data.readStandard};
        // A previous tab may have closed without a final heartbeat; never count that offline gap.
        restoredRead.activeSince=null;
        game={...defaults(),...saved.data,site:{...defaults().site,...saved.data.site},readStandard:restoredRead,images:saved.data.images||[],files:saved.data.files||[],saving:false};
      }
      const srvRead=store.getServerReadingCh4?.();
      if(srvRead){
        const srvMs=Number(srvRead.accumulatedMs)||0;
        if(srvMs>(Number(game.readStandard.accumulatedMs)||0))game.readStandard.accumulatedMs=srvMs;
        if(srvRead.completed){game.readStandard.completed=true;game.readStandard.confirmedAt=srvRead.confirmedAt||game.readStandard.confirmedAt;}
        if(srvRead.startedAt&&!game.readStandard.startedAt)game.readStandard.startedAt=srvRead.startedAt;
      }
      lastSyncedReadingMs=Number(game.readStandard.accumulatedMs)||0;
      if(game.step==='submit')game.step='prescription';
      if(game.step==='meditate')game.step='diagnosis';
      return store.list();
    }).then(records=>{
      const record=records.filter(r=>r.courseId===identity.courseId&&r.classId===identity.classId&&r.studentId===identity.studentId&&r.chapterId===4).sort((a,b)=>b.submittedAt.localeCompare(a.submittedAt))[0];
      if(record){
        const proc=record.process&&typeof record.process==='object'?structuredClone(record.process):{};
        game={...defaults(),...proc,site:{...defaults().site,...(proc.site||{})},readStandard:{...defaults().readStandard,...(proc.readStandard||{}),activeSince:null},submittedId:record.id,submittedAt:record.submittedAt,submission:record,saving:false,step:'prescription'};
      }
    }).catch(()=>{error='无法读取四诊卷宗；请检查本地浏览器存储后刷新。';}).then(()=>{
      game.variant=scenarioFor(identity.studentId);loaded=true;syncProgress();global.updateChrome();
      if(global.state.view==='project'&&global.state.activeChapterId===4)renderProject();else if(global.state.view==='home')global.renderHome();
    });
  }
  function go(step){
    if(step==='meditate')step='diagnosis';
    if(step==='qual')step='qualify';
    if(step==='reading')step='standard';
    if(step==='submit')step='prescription';
    if(!loaded||game.saving||!STEPS.some(s=>s[0]===step))return;
    if(game.step==='standard'&&step!=='standard')pauseReadingClock();
    if(global.DaoanReview?.active){game.step=step;global.state.projTab=step;renderProject();return;}
    // A sealed submission may be revisited across all steps in read-only mode without reopening answers for editing.
    if(game.submittedId){
      if(step==='brief'&&game.step!=='brief')missionScrollFresh=true;
      game.step=step;global.state.projTab=step;global.playSfx('playScrollTurn');renderProject();return;
    }
    if(!['brief','standard','qualify'].includes(step)&&!global.DaoanQualification.canEnter(4))step='qualify';
    if(step==='brief'&&game.step!=='brief')missionScrollFresh=true;
    game.step=step;global.state.projTab=step;remember();global.playSfx('playScrollTurn');renderProject();
  }
  function brief(){
    const unfurl=missionScrollFresh;
    missionScrollFresh=false;
    const ctaLabel = game.submittedId
      ? '查看已封存诊单'
      : global.DaoanQualification.canEnter(4)
        ? (game.readStandard?.completed ? '继续四诊台' : '继续规范研读')
        : (game.readStandard?.completed ? '前往资质门槛（5 题）' : (game.readStandard?.startedAt ? '继续规范研读' : '启卷入关 · 先读行业规范'));
    return global.DaoanRitual.missionScroll({
      unfurl,
      label: '卷四任务书：把脉通衢',
      eyebrow: '第四回 · 任务书',
      seal: '任务书',
      title: '卷四 · 把脉通衢',
      lead: '选取重庆市主城区某一真实信号交叉口，先精读《公路项目安全性评价规范》（JTG B05—2015），再通过资质门槛，对照国家标准从七个维度开展道路安全诊断与事故机理分析。',
      deliverableTitle: '最终交付要求',
      deliverableTag: '道路安全把脉诊断报告 · ≤ 200 MB',
      deliverableText: '提交路口选点与国标清单、七方面隐患与诱发机理分析、整改处方及图文诊断报告（DOC/DOCX/PDF，最大 200 MB，不限字数）。',
      deliverableNote: '正式呈卷后将自动弹出官方 15% 自评窗口，也可随时在「修养 → 四方评价与画像」查看与同步。',
      stepsTitle: '本卷你要做什么',
      steps: [
        { num: '一', title: '规范研读（5 分钟 · 2 分）', desc: '先全屏研读《公路项目安全性评价规范》（JTG B05—2015），累计有效阅读满 5 分钟并确认计 2 分过程项。' },
        { num: '二', title: '资质门槛（5 题）', desc: '读完规范后完成 5 题门槛测试（答对 ≥ 3 题解锁老猴子 AI），再步入四诊台开展现场诊断。' },
        { num: '三', title: '选点建档与七面诊断', desc: '写明所选重庆主城区信号交叉口位置与国标依据，系统分析安全隐患与事故诱发机理。' },
        { num: '四', title: '整改处方与当场自评', desc: '拟定整改处方、上传图文诊断报告正式呈卷，并当场完成本卷 15% 自评。' }
      ],
      ctaLabel,
      ctaId: 'acceptOrderBtn',
      ctaAttr: 'onclick="DaoanCh4.startFromMission()"',
      extraHtml: `<span>附件：项目作业四官方要求</span><a href="${requirements.source.url}" download>下载要求 ↓</a>`
    });
  }

  function isReadingContextActive(){
    const packState=global.DaoanChapterPack?.getState?.();
    const packCovered=!!(packState&&(packState.curtainOpen||packState.activeTool));
    return (
      global.state?.view==='project' &&
      Number(global.state?.activeChapterId)===4 &&
      game.step==='standard' &&
      document.visibilityState==='visible' &&
      !packCovered &&
      !game.submittedId
    );
  }
  function readingElapsed(){
    const r=game.readStandard||{};
    let elapsed=Number(r.accumulatedMs)||0;
    if(r.activeSince&&isReadingContextActive())elapsed+=Math.max(0,Date.now()-Number(r.activeSince));
    return elapsed;
  }
  function formatReadingClock(ms){
    const safe=Math.max(0,Number(ms)||0);
    const minutes=Math.floor(safe/60000);
    const seconds=Math.floor(safe/1000)%60;
    return `${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')} / 05:00`;
  }
  function readingClockText(){return formatReadingClock(readingElapsed());}
  function readingPct(ms){return Math.min(100,Math.max(0,(Math.max(0,Number(ms)||0)/STANDARD_MIN_MS)*100));}
  function readingStatusTag(elapsed,complete,active,started){
    const pctInt=Math.min(100,Math.floor(readingPct(elapsed)));
    if(complete)return '✓ 已达标';
    if(elapsed>=STANDARD_MIN_MS)return '已满 5 分钟 · 可确认读完';
    if(active)return `阅读中 · ${pctInt}%`;
    if(started||elapsed>0)return `已暂停 · ${pctInt}%`;
    return '未开始 · 0%';
  }
  function syncReadingButton(){
    const button=document.querySelector('[data-ch4-reading-toggle]');
    if(!button)return;
    const elapsed=readingElapsed();
    const ok=elapsed>=STANDARD_MIN_MS;
    const active=!!game.readStandard?.activeSince;
    button.classList.toggle('is-reading',active);
    button.classList.toggle('brush-gold-cta',!ok);
    button.classList.toggle('brush-ink-btn',ok);
    button.setAttribute('aria-pressed',String(active));
    button.textContent=active?'暂停阅读':game.readStandard?.startedAt?'继续阅读':'开始阅读';
  }
  function refreshReadingClock(){
    if(game.readStandard?.activeSince&&!isReadingContextActive()){
      pauseReadingClock();
      return;
    }
    const elapsed=readingElapsed();
    const complete=!!game.readStandard?.completed;
    const ok=elapsed>=STANDARD_MIN_MS;
    const active=!!game.readStandard?.activeSince;
    const pct=readingPct(elapsed);
    const pctInt=Math.min(100,Math.floor(pct));
    const el=document.querySelector('[data-ch4-reading-clock]');
    if(el)el.textContent=formatReadingClock(elapsed);
    const pctEl=document.querySelector('[data-ch4-reading-pct]');
    if(pctEl)pctEl.textContent=readingStatusTag(elapsed,complete,active,!!game.readStandard?.startedAt);
    const bar=document.querySelector('[data-ch4-reading-bar]');
    if(bar)bar.style.width=`${pct.toFixed(2)}%`;
    const track=document.querySelector('[data-ch4-reading-track]');
    if(track)track.setAttribute('aria-valuenow',String(pctInt));
    const box=document.querySelector('[data-ch4-reading-progress]');
    if(box){
      box.classList.toggle('is-active',active&&!ok&&!complete);
      box.classList.toggle('is-ready',ok&&!complete);
      box.classList.toggle('is-done',complete);
    }
    const confirm=document.querySelector('[data-ch4-reading-confirm]');
    if(confirm){
      confirm.disabled=!ok||complete;
      confirm.classList.toggle('brush-gold-cta',ok&&!complete);
      confirm.classList.toggle('brush-ink-btn',!(ok&&!complete));
    }
    syncReadingButton();
    if(active)syncReadingHeartbeat(false);
  }
  function startReadingClock(){
    if(game.submittedId||game.readStandard.completed||!isReadingContextActive())return;
    const r=game.readStandard;r.startedAt??=new Date().toISOString();r.activeSince??=Date.now();remember();
    // Anchor reading session timestamp on server immediately
    syncReadingHeartbeat(true);
    if(!readingTimer)readingTimer=setInterval(refreshReadingClock,1000);refreshReadingClock();
  }
  function pauseReadingClock(){
    if(readingTimer){clearInterval(readingTimer);readingTimer=null;}
    const r=game.readStandard;if(!r?.activeSince)return;
    const added=Math.max(0,Date.now()-Number(r.activeSince));
    r.accumulatedMs=(Number(r.accumulatedMs)||0)+added;
    r.activeSince=null;
    remember();
    syncReadingHeartbeat(true);
    refreshReadingClock();
  }
  function pause(value){
    if(value)pauseReadingClock();
  }
  function toggleReadingClock(){if(game.readStandard?.activeSince)pauseReadingClock();else startReadingClock();}
  async function confirmStandardReading(){
    const r=game.readStandard;if(readingElapsed()<STANDARD_MIN_MS){global.toast('阅读时长不足','请继续阅读规范，累计有效阅读达到5分钟后再确认。');return;}
    r.accumulatedMs=readingElapsed();r.activeSince=null;
    if(global.DaoanApi&&!global.DaoanReview?.active&&!isPreview()){
      try{
        await global.DaoanApi.post('/reading/ch4/heartbeat',{delta_seconds:Math.min(30,Math.max(0,Math.floor((r.accumulatedMs-lastSyncedReadingMs)/1000))),client_total_seconds:Math.floor(r.accumulatedMs/1000),heartbeat_id:safeUuid(),standard_code:'JTG-B05-2015'},{portal:'student'});
        const conf=await global.DaoanApi.post('/reading/ch4/confirm',{standard_code:'JTG-B05-2015'},{portal:'student'});
        if(conf?.reading){r.accumulatedMs=Number(conf.reading.accumulatedMs)||r.accumulatedMs;r.completed=true;r.confirmedAt=conf.reading.confirmedAt||new Date().toISOString();store.setServerReadingCh4?.(conf.reading);}
      }catch(err){global.toast('确认未通过',err.message||'服务端有效阅读时长不足5分钟，请继续阅读。');return;}
    }else{
      r.completed=true;r.confirmedAt=new Date().toISOString();
    }
    remember();refreshReadingClock();global.toast('规范研读已达标','已累计有效阅读满 5 分钟，本项 2 分过程项已记录。');renderProject();
  }
  function readingPanel(){
    const hasSubRead=game.submittedId&&Object.prototype.hasOwnProperty.call(game.submission?.process||{},'readStandard');
    const r=hasSubRead?game.submission.process.readStandard:(game.submittedId?null:game.readStandard);
    const elapsed=game.submittedId?(r?(Number(r.accumulatedMs)||(Number(r.accumulatedSeconds??r.effective_seconds)||0)*1000):0):readingElapsed();
    const isConfirmed=!!(r&&(r.completed===true||r.confirmedAt||r.confirmed_at));
    const complete=!!(r&&isConfirmed&&elapsed>=STANDARD_MIN_MS);
    const active=!game.submittedId&&!!(r&&r.activeSince);
    const readyToConfirm=!game.submittedId&&!complete&&elapsed>=STANDARD_MIN_MS;
    const pct=readingPct(elapsed);
    const pctInt=Math.min(100,Math.floor(pct));
    const clockText=formatReadingClock(elapsed);
    const statusTag=game.submittedId
      ?(complete?'✓ 已达标 · 2 分':(elapsed>0?'未满 5 分钟 · 0 分':'无记录 · 待评'))
      :readingStatusTag(elapsed,complete,active,!!r?.startedAt);
    const progressCls=['ch4-reading-progress',active&&!readyToConfirm&&!complete?'is-active':'',readyToConfirm?'is-ready':'',complete?'is-done':''].filter(Boolean).join(' ');
    const canSkipToDiag = !!global.DaoanQualification.canEnter(4);
    const nextTarget = canSkipToDiag ? 'diagnosis' : 'qualify';
    const nextDoneLabel = canSkipToDiag ? '前往四诊台 →' : '前往资质门槛（5 题）→';
    const skipLabel = canSkipToDiag ? '先做四诊' : '先做资质门槛';
    const actionsHtml=game.submittedId
      ? `<a class="ch4-reading-link" href="assets/jtg-b05-2015.pdf" target="_blank" rel="noopener" download>下载原件 ↓</a><button type="button" class="brush-gold-cta ch4-reading-btn" onclick="DaoanCh4.go('qualify')">查看资质门槛 →</button>`
      : complete
        ? `<span class="ch4-reading-done-pill">✓ 已达标</span><button type="button" class="brush-gold-cta ch4-reading-btn" onclick="DaoanCh4.go('${nextTarget}')">${nextDoneLabel}</button><a class="ch4-reading-link" href="assets/jtg-b05-2015.pdf" target="_blank" rel="noopener" download>下载原件 ↓</a>`
        : `<button type="button" class="${readyToConfirm?'brush-ink-btn':'brush-gold-cta'} ch4-reading-btn ${active?'is-reading':''}" data-ch4-reading-toggle aria-pressed="${active}" onclick="DaoanCh4.toggleStandardReading()">${active?'暂停阅读':r?.startedAt?'继续阅读':'开始阅读'}</button><button type="button" class="${readyToConfirm?'brush-gold-cta':'brush-ink-btn'} ch4-reading-btn" data-ch4-reading-confirm onclick="DaoanCh4.confirmStandardReading()" ${!readyToConfirm?'disabled':''}>确认读完</button><a class="ch4-reading-link" href="assets/jtg-b05-2015.pdf" target="_blank" rel="noopener" download>下载原件 ↓</a><button type="button" class="ch4-reading-skip" onclick="DaoanCh4.go('${nextTarget}')">${skipLabel}</button>`;
    return `<section class="ch4-standard-workspace" aria-label="规范研读：《公路项目安全性评价规范》JTG B05—2015"><div class="ch4-reading-bar"><div class="ch4-reading-title-group"><h2 class="ch4-reading-title" title="《公路项目安全性评价规范》JTG B05—2015">《公路项目安全性评价规范》JTG B05—2015</h2><span class="ch4-reading-pts ${complete?'is-done':''}">${complete?'✓ 已得 2 分':'2 分'}</span></div><div class="${progressCls}" data-ch4-reading-progress><div class="ch4-reading-progress-head"><strong class="ch4-reading-clock" data-ch4-reading-clock>${clockText}</strong><span class="ch4-reading-pct" data-ch4-reading-pct>${statusTag}</span></div><div class="ch4-reading-track" role="progressbar" aria-label="规范有效阅读进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pctInt}" data-ch4-reading-track><div class="ch4-reading-fill" data-ch4-reading-bar style="width:${pct.toFixed(2)}%"></div></div></div><div class="ch4-reading-controls">${actionsHtml}</div></div><div class="ch4-standard-pdf-wrap"><iframe class="ch4-standard-pdf" title="公路项目安全性评价规范（JTG B05—2015）" src="assets/jtg-b05-2015.pdf#page=1"></iframe></div></section>`;
  }
  function qualify(){return global.DaoanQualification.render(4);}
  const recordedFindings=()=>game.submittedId?(game.submission?.process?.findings??game.findings):game.findings;
  const topics=()=>requirements.topics;
  const topicName=id=>topics().find(t=>t.id===id)?.label||'历史诊单（未分类）';
  const archivedSite=()=>game.submittedId?(game.submission?.process?.site||{}):game.site;
  const archivedImages=()=>game.submittedId?(game.submission?.process?.images||[]):game.images;
  const imageUrls=new WeakMap(),urls=new Set();
  function imageUrl(file){if(!file?.blob)return '';if(!imageUrls.has(file.blob)){const url=URL.createObjectURL(file.blob);imageUrls.set(file.blob,url);urls.add(url);}return imageUrls.get(file.blob);}
  function sitePanel(){const site=archivedSite(),images=archivedImages(),readonly=!!game.submittedId;return `<section class="ch4-site-record"><div class="ch4-kicker">选点建档 · 重庆市主城区</div><h3>先写清楚，你在诊断哪一个信号交叉口</h3><div class="ch4-site-fields">${[['location','信号交叉口具体位置','区、道路交汇名称、进口方向或定位描述；尚未选点时可先留空。'],['standards','参考国家标准清单','逐项填写正式名称、标准编号、版本、条款与适用对象，核对原文。'],['survey',requirements.analysisPrompt,'在此综合记录安全隐患、课程知识点、规范条款、现状与基准对比、事故诱发机理；缺少资料请注明待核内容。']].map(([key,label,placeholder])=>`<label class="ch2-field ${key==='survey'?'ch4-analysis-field':''}">${label}<textarea id="ch4Site-${key}" class="ink-textarea" maxlength="6000" ${readonly?'readonly':''} placeholder="${esc(placeholder)}" oninput="DaoanCh4.setSite('${key}',this.value)">${esc(site[key])}</textarea></label>`).join('')}</div><p class="ch4-note">可添入现场照片或平面图，供分析与报告引用（支持 PNG / JPG / WebP，最多 6 张，每张 ≤ 20 MB）。</p>${readonly?'':`<label class="ch4-image-pick">上传现场图<input id="ch4Images" type="file" accept=".png,.jpg,.jpeg,.webp" multiple onchange="DaoanCh4.addImages(this.files)"></label>`}${images.length?`<div class="ch4-image-tabs">${images.map((f,i)=>`<figure class="ch4-source-image"><img src="${esc(imageUrl(f))}" alt="调查资料图${i+1}"><figcaption>${esc(f.name)}</figcaption>${readonly?'':btn('移除',`removeImage(${i})`)}</figure>`).join('')}</div>`:''}</section>`;}
  function reportUpload(){return `<section class="ch4-report-upload"><div class="chapter-upload" ondragover="event.preventDefault();this.classList.add('is-over')" ondragleave="this.classList.remove('is-over')" ondrop="event.preventDefault();this.classList.remove('is-over');DaoanCh4.addReports(event.dataTransfer.files)"><div class="chapter-upload-icon" aria-hidden="true">卷</div><div class="chapter-upload-copy"><h3>上传图文诊断报告</h3><p>${esc(requirements.report)}</p><small>.doc / .docx / .pdf · 最多 3 份 · 单份 ≤ 200 MB · 不限字数</small></div><label class="chapter-upload-cta">选择文件<input id="ch4Reports" type="file" accept=".doc,.docx,.pdf" multiple onchange="DaoanCh4.addReports(this.files)"></label></div><div id="ch4UploadProgressHost">${global.DaoanClarity?.renderUploadProgressHtml?.(uploadProgress)||''}</div>${game.files.map((f,i)=>`<div class="chapter-file-card"><span class="chapter-file-badge">文档</span><div class="chapter-file-copy">${esc(f.name)}<small>${store.size(f.size)} · 原文件</small></div><button type="button" class="chapter-file-remove" onclick="DaoanCh4.removeReport(${i})">移除</button></div>`).join('')}</section>`;}
  function modePanel(){return `<div class="ch4-kicker">信号交叉口 · 安全诊断</div><h2>梳理安全隐患，说明诱发机理</h2>${sitePanel()}<div class="ch4-actions">${game.submittedId?'':btn('保存草稿','saveDraft()')}${btn(game.submittedId?'查看已封存处方':'前往处方',"go('prescription')",true)}</div>`;}

  function aiDeclHtml(){
    const mode=game.aiDeclaration?.mode||'independent';
    return `<div class="ch4-ai-decl" role="radiogroup" aria-label="AI使用情况说明" style="margin:12px 0;padding:10px 12px;border:1px solid rgba(201,162,94,.28);background:rgba(20,16,12,.35);display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;font-size:13px;">
      <span style="color:#d8c49a;font-weight:600;">AI 使用情况（选填·默认已选）：</span>
      <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;"><input type="radio" name="ch4AiDecl" value="independent" ${mode!=='ai_assisted'?'checked':''} onchange="DaoanCh4.setAiDeclaration('independent')">本次独立完成（未使用 AI）</label>
      <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;"><input type="radio" name="ch4AiDecl" value="ai_assisted" ${mode==='ai_assisted'?'checked':''} onchange="DaoanCh4.setAiDeclaration('ai_assisted')">借助平台老猴子 / 外部 AI 辅助并已核查</label>
    </div>`;
  }
  function prescription(){
    if(game.submittedId)return receipt();
    const staleWarn=global.DaoanQualification?.isStaleLocal?.(4)
      ? `<div role="alert" style="margin:0 0 12px;padding:10px 14px;border:1px solid rgba(212,168,79,.55);background:rgba(142,108,58,.18);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;"><span>检测到本地旧版门槛记录尚未在服务端核验计分，请重新完成本卷 5 题门槛（占 10 分）以确保 AI 评分完整。</span>${btn('前往补测 5 题门槛 →',"go('qualify')",true)}</div>`
      : '';
    const gapItems=missingItems();
    const missingPanel=gapItems.length&&global.DaoanClarity?.renderMissingPanelHtml
      ? global.DaoanClarity.renderMissingPanelHtml(gapItems,{heading:`尚缺 ${gapItems.length} 项未填`})
      : '';
    const preSelfReminder = global.DaoanAssessmentUI?.renderSelfEvalReminder?.(4, { theme: 'dark', submitted: false }) || '';
    return `<div class="ch4-prescription"><div class="ch4-kicker">四诊合参 · 整改处方</div><h2>隐患找齐，开出有据之方</h2><div class="ch4-prescription-surface">${staleWarn}<p class="ch4-note">根据安全隐患分析提出整改建议，说明解决什么问题、由谁实施、如何复核。</p>${field('prescription','整改建议与依据','measures','关联已填写的隐患分析、课程知识点与规范条款，说明措施、实施主体、优先次序与复核方式。')}${aiDeclHtml()}${reportUpload()}<div class="ch4-status-strip"><span>诊断路口</span><strong>${esc(game.site.location||'路口位置待填写')}</strong></div><div class="ch4-actions chapter-submit-actions">${btn(game.saving?'正在呈卷…':'正式呈卷','submit()',true,!!gapItems.length||game.saving||isPreview())}<div id="ch4MissingHost">${missingPanel}</div></div>${preSelfReminder}<p class="ch4-note" id="ch4CompletionHint">${isPreview()?'教师备课预览 · 不能代学生完成关卡。':gapItems.length?'':'处方已就绪，可正式呈卷。'}</p></div></div>`;
  }
  function missingItems(){
    const items=[];
    if(error)items.push({label:'本地记录读取失败，请刷新重试',step:'prescription',selector:'.ch4-prescription-card'});
    if(!global.DaoanQualification.hasSubmitted(4))items.push({label:'完成本关 5 题门槛资质作答（至少提交 1 次完整 5 题）',step:'qualify',selector:'.gsStage'});
    if(!game.site.location?.trim())items.push({label:'填写重庆主城区信号交叉口的具体位置',step:'diagnosis',selector:'#ch4Site-location'});
    if(!game.site.standards?.trim())items.push({label:'列出参考国家标准',step:'diagnosis',selector:'#ch4Site-standards'});
    if(!game.site.survey?.trim())items.push({label:'填写安全隐患、知识点、规范条款与事故诱发机理分析',step:'diagnosis',selector:'#ch4Site-survey'});
    if(!game.files.some(f=>f.kind==='report'&&(f.blob instanceof Blob||f.serverId||f.id)))items.push({label:'上传图文诊断报告（Word/PDF，最大 200 MB）',step:'prescription',selector:'.ch4-report-upload .chapter-upload'});
    if(!game.prescription.measures?.trim())items.push({label:'填写整改建议与依据',step:'prescription',selector:'.ch4-prescription-card textarea'});
    return items;
  }
  function missing(){return missingItems().map(it=>it.label);}
  function locateMissing(step,selector){
    if(step&&step!==game.step)go(step);
    else renderProject();
    setTimeout(()=>{if(selector)global.DaoanClarity?.flashTarget?.(selector);},80);
  }
  function updateCompletion(){
    const gapItems=missingItems();
    const button=document.querySelector('.ch4-stage--prescription button[onclick="DaoanCh4.submit()"]');
    if(button)button.disabled=!!gapItems.length||game.saving||isPreview();
    const host=document.getElementById('ch4MissingHost');
    if(host&&global.DaoanClarity?.renderMissingPanelHtml){
      host.innerHTML=gapItems.length?global.DaoanClarity.renderMissingPanelHtml(gapItems,{heading:`尚缺 ${gapItems.length} 项未填`}):'';
      host.querySelectorAll('[data-ux-locate-step]').forEach(el=>{
        el.addEventListener('click',()=>locateMissing(el.getAttribute('data-ux-locate-step'),el.getAttribute('data-ux-locate-sel')));
      });
    }
    const hint=document.getElementById('ch4CompletionHint');
    if(hint&&!isPreview())hint.textContent=gapItems.length?'':'处方已就绪，可保存并完成本关。';
  }
  function field(group,label,key,placeholder){const value=(group==='root'?game[key]:game[group]?.[key])||'';return `<label class="ch2-field">${label}<textarea class="ink-textarea" placeholder="${esc(placeholder)}" ${game.submittedId?'readonly':''} oninput="DaoanCh4.setText('${group}','${key}',this.value)">${esc(value)}</textarea></label>`;}

  function receipt(){const record=game.submission?.process;const selfReminder=global.DaoanAssessmentUI?.renderSelfEvalReminder?.(4,{theme:'dark',submissionId:game.submittedId})||'';return `<div class="ch4-prescription ch4-receipt"><span class="ch2-stamp">诊单封存</span><h2>处方已开，通路无恙</h2><p class="ch4-status">四诊与整改处方已完成 · 下一关已解锁</p><p class="ch4-note">${esc(game.submittedAt?new Date(game.submittedAt).toLocaleString('zh-CN'):'')}</p>${selfReminder}<div class="ch4-report-review">${note('路口位置：'+esc(record?.site?.location||'历史提交未记录'))}${note('参考国家标准：'+esc(record?.site?.standards||'历史提交未记录'))}${record?.diagnosisMode==='integrated-analysis'?note('安全隐患与事故诱发机理分析：'+esc(record?.site?.survey)):''}${(game.submission?.files||[]).map((f,i)=>`<p><button type="button" class="ch4-source-link" onclick="DaoanCh4.downloadFile(${i})">下载${f.kind==='image'?'调查图片':'报告原件'}：${esc(f.name)}</button></p>`).join('')}</div><div class="ch4-actions">${btn('启程卷五',"nextChapter()",true)}</div><details class="ch4-submission-review"><summary>卷终回看 · 门槛前测原答与参考解析</summary>${global.DaoanQualification.review(record?.qualification, 4)}${(record?.qualification?[]:questionData).map(q=>`<article class="ch4-question"><h3>${esc(q.title)}</h3>${note('我的原答：'+esc(q.options[record?.quiz?.[q.id]]||'未记录'))}${note('参考答案与解析：'+esc(q.options[q.answer])+'。'+esc(q.why))}</article>`).join('')}${modes.map(([id,name])=>`<h3>${name} · 诊断原答</h3>${Object.entries(record?.findings||{}).filter(([,f])=>f.mode===id).map(([pin,f])=>`<article class="ch4-review-finding"><h4>${esc(pin)} · ${esc(f.label)}</h4>${note('原答 · 隐患：'+esc(f.hazard))}${note('知识点：'+esc(f.knowledge))}${note('规范依据：'+esc(f.clause))}${note('测量 / 调查：'+esc(f.measurement))}${note('诊断方面：'+esc(topicName(f.topic)))}${note('规范基准：'+esc(f.reference))}${note('量化差距：'+esc(f.comparison))}${note('事故诱发机理：'+esc(f.mechanism))}</article>`).join('')||note('本类尚无已封存诊单。')}`).join('')}</details></div>`;}

  function getHeader() {
    return {
      currentStep: game.step,
      steps: STEPS.map(([id, label]) => ({ id, label, done: isStepDone(id), disabled:
        game.submittedId ? false : !['brief', 'standard', 'qualify'].includes(id) && !global.DaoanQualification.canEnter(4)
      }))
    };
  }

  function renderProject() {
    syncProgress();
    document.getElementById('projMuralBg').style.backgroundImage = `url('assets/ch4-scene-bg.jpg')`;
    document.getElementById('projVolSeal').textContent = '卷四';
    document.getElementById('projTitle').textContent = '把脉通衢 · 四诊台';
    const progressLabel = game.submittedId ? '诊单已提交' : game.qualPassed ? '四诊处方进行中' :
      global.DaoanQualification.bypassed(4) ? '四诊进行中（AI 待重考解锁）' : '规范前测待核验';
    document.getElementById('projMeta').textContent = `${global.D.course.className} · ${global.D.student.name} · ${archivedSite().location || '重庆主城区信号交叉口待选点'} · ${progressLabel}`;
    const requested = { submit: 'prescription', meditate: 'diagnosis', reading: 'standard' }[global.state.projTab] || global.state.projTab;
    if (game.submittedId) {
      game.step = STEPS.some(([id]) => id === requested) ? requested : 'prescription';
    } else if (STEPS.some(([id]) => id === requested)) {
      game.step = requested;
    }
    if (!global.DaoanReview?.active && !game.submittedId && !['brief', 'standard', 'qualify'].includes(game.step) &&
        !global.DaoanQualification.canEnter(4)) game.step = 'qualify';
    global.state.projTab = game.step;
    const renderer = { brief, qualify, standard: readingPanel, diagnosis: modePanel, prescription };
    const body = document.getElementById('projBody');
    const isBrief = game.step === 'brief';
    const isStandard = game.step === 'standard';
    if (loaded && !error && isBrief && global.DaoanRitual?.isMissionUnfurling?.(body)) {
      const ctaLabel = game.submittedId ? '查看已封存诊单' : global.DaoanQualification.canEnter(4) ? (game.readStandard?.completed ? '继续四诊台' : '继续规范研读') : (game.readStandard?.completed ? '前往资质门槛（5 题）' : (game.readStandard?.startedAt ? '继续规范研读' : '启卷入关 · 先读行业规范'));
      global.DaoanRitual.patchMissionCta(body, ctaLabel);
      global.updateChrome();
      return;
    }
    const showReadonlyBar = !!(loaded && !error && game.submittedId && game.step !== 'prescription');
    global.DaoanChapterPack?.setReadonlyBar?.(showReadonlyBar, { onReturn: () => global.DaoanCh4.go('prescription') });
    const lead = loaded && !error && !isBrief && !isStandard && game.step !== 'qualify'
      ? global.DaoanClarity?.renderStepLeadHtml(STEP_LEADS[game.step]) || '' : '';
    const contentHtml = !loaded ? note('正在展开卷四图纸…') : error ? note(esc(error)) : renderer[game.step]();
    body.innerHTML = `<div class="ch4-stage ch4-stage--${game.step}">${(isBrief || isStandard) ? contentHtml : `<div class="ch-stage-inner">${lead}${contentHtml}</div>`}</div>`;
    body.querySelectorAll('[data-ux-locate-step]').forEach(el => el.addEventListener('click', () => {
      locateMissing(el.dataset.uxLocateStep, el.dataset.uxLocateSel);
    }));
    global.updateChrome();
  }

  async function submit(){if(!editable())return;if(missing().length){global.DaoanClarity?.revealMissingPanel?.();global.toast('处方尚未保存',missing().join('；'));return;}const allFindings=structuredClone(game.findings);const submittedAt=new Date().toISOString();const allFiles=[...game.files,...game.images];const totalBytes=allFiles.reduce((sum,f)=>sum+(Number(f.size)||0),0);game.saving=true;uploadProgress={active:allFiles.length>0,percent:0,loaded:0,total:totalBytes,fileName:allFiles[0]?.name||'',index:1,count:allFiles.length};renderProject();try{const identity=store.identity(4),record={id:'ch4-'+safeUuid(),...identity,studentName:global.D.student.name,studentNo:global.D.student.studentNo,chapterTitle:'卷四 · 把脉通衢',submittedAt,files:structuredClone(allFiles),submissionKind:'chapter-process',process:{diagnosisMode:'integrated-analysis',requirementsVersion:requirements.version,requirementsSource:requirements.source,site:structuredClone(game.site),aiDeclaration:structuredClone(game.aiDeclaration||{mode:'independent',label:'本次独立完成（未使用 AI）'}),images:structuredClone(game.images),qualification:global.DaoanQualification.snapshot(4),variant:{title:game.site.location,focus:'本人选点 · 信号交叉口七方面安全诊断'},readGuide:game.readGuide,readStandard:structuredClone(game.readStandard),qualPassed:game.qualPassed,quiz:game.quiz,quizSubmitted:game.quizSubmitted,findings:allFindings,history:game.history,prescription:{measures:game.prescription.measures}},assessmentMode:'teacher-review',viewedAt:null};await writeQueue;await store.submit(record,{onProgress:(percent,loadedBytes,total,meta)=>{uploadProgress={active:true,percent,loaded:loadedBytes,total,fileName:meta?.fileName||'',index:meta?.index||1,count:meta?.count||allFiles.length};updateUploadProgressDom();}});game.submittedId=record.id;game.submittedAt=submittedAt;game.submission=record;game.saving=false;uploadProgress.active=false;syncProgress();remember();global.state.submittedSnapshots.unshift({ver:'卷四整改处方',time:submittedAt,chapter:'卷四',status:'已提交 · 教师可查看'});global.toast('处方已开，通路无恙','诊单与处方已保存，请顺手完成本卷 15% 自评。');renderProject();global.DaoanOpenSelfEvalModal?.(4,record.id,{auto:true});return;}catch(err){game.saving=false;uploadProgress.active=false;global.toast('卷宗尚未封存',err?.message||'上传失败；诊单和处方保留在当前页面，请检查后重试。');}renderProject();}

  async function addAssets(list,kind){
    if(!editable())return;
    const image=kind==='image',target=image?game.images:game.files,max=image?6:3,limit=(image?20:200)*1048576,allowed=image?['png','jpg','jpeg','webp']:['doc','docx','pdf'];
    const rejected=[];
    for(const blob of Array.from(list)){
      const ext=blob.name.split('.').pop().toLowerCase();
      if(!allowed.includes(ext)||!blob.size||blob.size>limit||target.length>=max){rejected.push(blob.name);continue;}
      if(!target.some(f=>f.name===blob.name&&f.size===blob.size))target.push({name:blob.name,size:blob.size,type:blob.type,kind,blob});
    }
    if(image&&target.length)game.selectedImage=target.length-1;
    remember();renderProject();
    if(rejected.length)global.toast('部分文件未加入',`请检查格式、文件大小与数量：${rejected.join('、')}`);
  }
  function setSite(key,value){if(!editable()||!['location','standards','survey','imageSource'].includes(key))return;game.site[key]=value;remember();}
  function selectImage(i){if(!loaded||game.saving||!Number.isInteger(i)||i< -1||i>=archivedImages().length)return;game.selectedImage=i;renderProject();}
  function removeAsset(i,image){if(!editable())return;const files=image?game.images:game.files;if(!files[i])return;files.splice(i,1);if(image)game.selectedImage=-1;remember();renderProject();}
  async function downloadFile(i){const f=game.submission?.files?.[i];if(!f)return;try{const blob=f.blob instanceof Blob?f.blob:(f.downloadUrl&&global.DaoanApi?await global.DaoanApi.fetchBlob(f.downloadUrl,'student'):null);if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){global.toast('下载失败',e.message||'请稍后重试');}}
  global.addEventListener('pagehide',()=>urls.forEach(url=>URL.revokeObjectURL(url)));
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')pauseReadingClock();});
  global.DaoanCh4={STEPS,getHeader,startFromMission(){if(game.submittedId){go('prescription');return;}if(!game.readStandard?.completed){go('standard');return;}if(!global.DaoanQualification.canEnter(4)){go('qualify');return;}go('diagnosis');},continueAfterQualification(){go(game.readStandard?.completed?'diagnosis':'standard');},setSite,setAiDeclaration(mode){if(!editable())return;game.aiDeclaration=mode==='ai_assisted'?{mode:'ai_assisted',label:'借助平台老猴子 / 外部 AI 辅助并已核查'}:{mode:'independent',label:'本次独立完成（未使用 AI）'};remember();},selectImage,downloadFile,addImages:list=>addAssets(list,'image'),addReports:list=>addAssets(list,'report'),removeImage:i=>removeAsset(i,true),removeReport:i=>removeAsset(i,false),pause,syncSound:()=>{},init,renderProject,getState:()=>game,missing,go,beginStandardReading:startReadingClock,toggleStandardReading:toggleReadingClock,confirmStandardReading,readingElapsed,markGuide(value){if(!editable())return;game.readGuide=!!value;remember();renderProject();},openQuiz(){if(editable()&&game.readGuide){game.qualPane='quiz';remember();renderProject();}},setAnswer(id,value){global.DaoanQualification.choose(4,id,value);},submitQuiz(){return global.DaoanQualification.submit(4);},setText(group,key,value){if(!editable()||group!=='prescription'||key!=='measures')return;game.prescription.measures=value;remember();updateCompletion();},saveDraft(){if(!editable())return;remember();global.toast('四诊草稿已保存','选点、隐患分析、资料与整改处方已按当前账号留档。');},submit,nextChapter(){global.openProject(5,'brief');}};
  global.addEventListener('pagehide',()=>{pauseReadingClock();remember();});
})(window);
