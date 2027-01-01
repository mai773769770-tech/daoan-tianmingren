/* Individual highway audit. Role dialogue is an explicitly offline teaching script. */
(function(global){
  'use strict';
  const localStore=global.DaoanReview?.active?global.DaoanReview.storage:localStorage;
  const store=global.DaoanSubmissions,esc=store.escape,latestPack=global.DAOAN_CH6_DATA;
  let pack=latestPack;
  const STEPS=[['brief','序 · 任务书'],['qual','一 · 资质门槛'],['meditate','二 · 打坐首判'],['evidence','三 · 四色取证'],['standards','四 · 查规核验'],['hearing','五 · 三方听证'],['verdict','六 · 四档裁决'],['soul','终 · 铸安魂呈卷']];
  const STEP_LEADS={
    brief:'',
    qual:'完成 5 题门槛资质小测（答对 ≥ 3 题解锁老猴子 AI），再步入独立首判。',
    meditate:'本环节为独立思考环节，严禁使用 AI 工具辅助思考（老猴子已自动封缄）。',
    evidence:'',
    standards:'',
    hearing:'本步任务：分别听取设计方与公众代表观点，结合已查证据与规范写下你的质证意见；两轮均提交后进入「六 · 四档裁决」。',
    verdict:'本步任务：对 M1 / M2 / M3 三项改善方案分别选择问题类别、给出 A/B/C/D 推荐等级与理由，完成后进入「终 · 铸安魂呈卷」。',
    soul:''
  };
  function isStepDone(id){
    if(game.submittedId)return true;
    if(id==='brief')return !!game.accepted;
    if(id==='qual')return !!global.DaoanQualification?.hasSubmitted?.(6);
    if(id==='meditate')return !!game.meditation?.sealed;
    if(id==='evidence')return packetsReady()&&phenomenonReady();
    if(id==='standards')return !!game.citations.length&&answersReady(['e1','e3']);
    if(id==='hearing')return hearingsReady()&&answersReady(['e2','m4']);
    if(id==='verdict')return verdictsReady()&&answersReady(['m1','m2','m3']);
    if(id==='soul')return !!game.submittedId;
    return false;
  }
  function stepMissingItems(curStep){
    const items=[];
    if(curStep==='evidence'){
      const qMap={red:'p1',blue:'p2',green:'p3',yellow:'p4'};
      for(const p of pack.packets){
        if(!game.evidence[p.id]?.savedAt||!game.evidence[p.id]?.cards?.length){
          items.push({label:`核对并封存「${p.name}（${p.label}）」`,step:'evidence',selector:'.ch6-case-file .chapter-action-primary',extra:'packet:'+p.id});
        }
        const qid=qMap[p.id];
        if(qid&&!answerReady(qid)){
          items.push({label:`填写「${p.label}」对应的随关问题`,step:'evidence',selector:`[data-question="${qid}"] textarea`,extra:'packet:'+p.id});
        }
      }
    }else if(curStep==='standards'){
      if(!answerReady('e1'))items.push({label:'填写问题 1（速度差与设计阶段原因分析）',step:'standards',selector:'[data-question="e1"] textarea'});
      if(!answerReady('e3'))items.push({label:'填写问题 2（现有护栏防护能力与 HA 级建议）',step:'standards',selector:'[data-question="e3"] textarea'});
    }else if(curStep==='hearing'){
      pack.rounds.forEach((r,idx)=>{
        const qid=({design:'e2',public:'m4'})[r.id];
        if(!answerReady(qid))items.push({label:`填写「${r.role}」听证质证问题`,step:'hearing',selector:`[data-question="${qid}"] textarea`,extra:'round:'+idx});
        else if(!game.hearings.some(h=>h.id===r.id))items.push({label:`提交「${r.role}」本轮质证留痕`,step:'hearing',selector:'.ch6-hearing-floor .chapter-action-primary',extra:'round:'+idx});
      });
    }else if(curStep==='verdict'){
      const qMap={M1:'m1',M2:'m2',M3:'m3'};
      for(const m of pack.measures){
        const v=game.verdicts[m.id]||{};
        if(pack.auditElements&&!v.category)items.push({label:`为 ${m.id}（${m.title}）选择典型问题类别`,step:'verdict',selector:'.ch6-field select',extra:'measure:'+m.id});
        if(!v.band)items.push({label:`为 ${m.id}（${m.title}）选择裁决档位（A/B/C/D）`,step:'verdict',selector:'.ch6-band-choices',extra:'measure:'+m.id});
        if(!v.reason?.trim())items.push({label:`填写 ${m.id}（${m.title}）的整改方案与裁决依据`,step:'verdict',selector:'.ch6-case-file > .ch6-field textarea',extra:'measure:'+m.id});
        if(qMap[m.id]&&!answerReady(qMap[m.id]))items.push({label:`填写 ${m.id} 对应的随关问题`,step:'verdict',selector:`[data-question="${qMap[m.id]}"] textarea`,extra:'measure:'+m.id});
      }
      if(pack.auditElements&&pack.measures.every(m=>game.verdicts[m.id]?.category)&&new Set(pack.measures.map(m=>game.verdicts[m.id]?.category)).size<pack.measures.length){
        items.push({label:'三项措施的“典型问题类别”须选择不同类别（目前有重复）',step:'verdict',selector:'.ch6-field select'});
      }
    }else if(curStep==='soul'&&game.solemn.completed){
      if(!packetsReady()||!phenomenonReady())items.push({label:'补齐「三 · 四色取证」全部四卷材料封存与随关问题',step:'evidence',selector:'.ch6-ev-tabs'});
      if(!game.citations.length||!answersReady(['e1','e3']))items.push({label:'补齐「四 · 查规核验」两道随关问题与进度记录',step:'standards',selector:'.ch6-std-actions .chapter-action-primary'});
      if(!hearingsReady()||!answersReady(['e2','m4']))items.push({label:'补齐「五 · 三方听证」两轮质证留痕',step:'hearing',selector:'.ch6-hearing-floor .chapter-action-primary'});
      if(!verdictsReady()||!answersReady(['m1','m2','m3']))items.push({label:'补齐「六 · 四档裁决」三项方案档位、依据与随关问题',step:'verdict',selector:'.ch6-band-choices'});
      ['v1','v2','v3'].forEach((qid,i)=>{
        if(!answerReady(qid))items.push({label:`填写铸安魂随关问题 ${i+1}`,step:'soul',selector:`[data-question="${qid}"] textarea`});
      });
      if(!game.soul?.trim())items.push({label:'亲笔写下“我的生命判决书”',step:'soul',selector:'.ch6-soul > .ch6-field textarea'});
    }
    return items;
  }
  function locateMissing(step,selector,extra){
    if(extra){
      const [k,v]=String(extra).split(':');
      if(k==='packet')game.packet=v;
      if(k==='round')game.hearingIndex=Number(v)||0;
      if(k==='measure')game.selectedMeasure=v;
    }
    if(step&&step!==game.step)go(step);
    else renderProject();
    setTimeout(()=>{if(selector)global.DaoanClarity?.flashTarget?.(selector);},80);
  }
  const fresh=()=>({version:3,materialVersion:pack.version,previousDrafts:[],step:'brief',visitedSteps:['brief'],accepted:false,meditation:{v:3,scene:'sit',started:null,sealed:null,notes:{},skip:false},packet:'red',evidence:{},chainAnswers:{},citations:[],hearingIndex:0,hearingDraft:{claim:'',evidence:'',clause:''},hearingDrafts:{},hearings:[],solemn:{started:null,pausedAt:null,completed:false},selectedMeasure:'M1',verdicts:{},soul:'',submittedId:null,submittedAt:null,history:[]});
  let game=fresh(),loaded=false,loadError='',saving=false,queue=Promise.resolve(),frame=null,frameReady=false,timer=null,paused=false,missionScrollFresh=true,evidencePlateIdx=0;
  const chapter=()=>global.getChapter(6),preview=()=>global.__DAOAN_AUTH__?.mode==='teacher_preview';
  // Local design review uses a separate, in-memory scene; it never changes student records.
  const inspecting=global.DaoanReview?.active||new URLSearchParams(location.search).get('inspect')==='1'&&(['localhost','127.0.0.1','[::1]'].includes(location.hostname)||preview());
  let inspectReceipt=false;
  const writable=()=>loaded&&!loadError&&!saving&&!game.submittedId;
  const clockKey=()=> 'daoan.ch6.lock:'+store.draftId(6);
  const packetsReady=()=>pack.packets.every(p=>game.evidence[p.id]?.savedAt&&game.evidence[p.id]?.cards?.length);
  const answerReady=id=>!!game.chainAnswers?.[id]?.trim();
  const answersReady=ids=>ids.every(answerReady);
  const phenomenonReady=()=>answersReady(['p1','p2','p3','p4']);
  const essenceReady=()=>answersReady(['e1','e2','e3']);
  const methodsReady=()=>answersReady(['m1','m2','m3','m4']);
  const valueReady=()=>answersReady(['v1','v2','v3']);
  const allQuestionsReady=()=>phenomenonReady()&&essenceReady()&&methodsReady()&&valueReady();
  const questionById=id=>(pack.questionChains||[]).flatMap(c=>c.questions).find(q=>q.id===id);
  const questionAllowed=id=>{
    if(inspecting)return !!questionById(id);
    if(['p1','p2','p3','p4'].includes(id))return canOpen('evidence');
    if(['e1','e3'].includes(id))return canOpen('standards');
    if(['e2','m4'].includes(id))return canOpen('hearing');
    if(['m1','m2','m3'].includes(id))return canOpen('verdict');
    if(['v1','v2','v3'].includes(id))return canOpen('soul')&&game.solemn.completed;
    return false;
  };
  const hearingsReady=()=>pack.rounds.every(r=>game.hearings.some(h=>h.id===r.id));
  const verdictsReady=()=>pack.measures.every(m=>game.verdicts[m.id]?.band&&game.verdicts[m.id]?.reason?.trim())&&(!pack.auditElements||pack.measures.every(m=>pack.auditElements.some(a=>a.id===game.verdicts[m.id]?.category))&&new Set(pack.measures.map(m=>game.verdicts[m.id]?.category)).size===pack.measures.length);
  const soulReady=()=>!!game.soul?.trim()&&valueReady();
  const canFinalSubmit=()=>packetsReady()&&phenomenonReady()&&game.citations.length>0&&answersReady(['e1','e3'])&&hearingsReady()&&answersReady(['e2','m4'])&&verdictsReady()&&answersReady(['m1','m2','m3'])&&!!game.solemn.completed&&soulReady();
  const isSoulWriteSealed=()=>!inspecting&&!game.submittedId&&game.step==='soul'&&!!game.solemn.completed;
  const isAiSealed=()=>!!lockedStep()||isSoulWriteSealed();
  let closeActiveLightbox=null;
  let lastSyncedSolemnAction='';
  let solemnSeqCounter=0;
  let solemnSyncChain=Promise.resolve();
  let legacySolemnResetNotified=false;
  let legacySolemnPendingNotice=false;
  const solemnSeqKey=()=>'daoan.ch6.solemnSeq:'+store.draftId(6);
  function nextSolemnSeq(){
    let stored=0;
    try{stored=Number(localStore.getItem(solemnSeqKey()))||0;}catch{}
    const next=Math.max(solemnSeqCounter,stored,Date.now()-1)+1;
    solemnSeqCounter=next;
    try{localStore.setItem(solemnSeqKey(),String(next));}catch{}
    return next;
  }
  function notifyLegacySolemnReset(){
    if(legacySolemnResetNotified)return;
    legacySolemnResetNotified=true;
    legacySolemnPendingNotice=false;
    global.toast('请补做三十秒肃穆','本系统已升级服务端守安计时，请补做 30 秒肃穆后即可正式落印呈卷（你已写的全部内容已完好保留）。');
  }
  function resetLegacyUnverifiedSolemn(showNotice=true){
    if(inspecting||preview()||game.submittedId||!game.solemn?.completed)return false;
    // Preserve 100% of existing answers, verdicts, hearings, citations, evidence, and game.soul text.
    game.solemn={started:null,pausedAt:null,completed:false};
    lastSyncedSolemnAction='';
    if(global.state.noAiMode==='ch6_soul_write'){
      global.state.noAiActive=false;
      global.state.noAiMode='jinzifa';
    }
    if(!showNotice)legacySolemnPendingNotice=true;
    remember();
    syncProgress();
    if(global.state.view==='project'&&global.state.activeChapterId===6){
      renderProject();
    }
    if(showNotice)notifyLegacySolemnReset();
    return true;
  }
  function syncServerSolemnLock(action){
    if(inspecting||preview()||game.submittedId||!action)return Promise.resolve();
    if(!global.DaoanApi?.setCh6SolemnState||global.__DAOAN_AUTH__?.mode!=='student'||global.DaoanReview?.active)return Promise.resolve();
    if(lastSyncedSolemnAction===action)return solemnSyncChain;
    lastSyncedSolemnAction=action;
    const seq=nextSolemnSeq();
    const attemptCompleteRetry=(err,retriesLeft)=>{
      const rawRemain=Number(err?.data?.remainingMs);
      const waitMs=Math.min(5000,Math.max(200,(Number.isFinite(rawRemain)&&rawRemain>0?rawRemain:1000)+150));
      return new Promise(r=>setTimeout(r,waitMs)).then(()=>
        global.DaoanApi.setCh6SolemnState('complete',nextSolemnSeq()).catch(retryErr=>{
          if(retryErr?.status===409&&retryErr?.code==='SOLEMN_TOO_EARLY'&&retriesLeft>0){
            return attemptCompleteRetry(retryErr,retriesLeft-1);
          }
          if(retryErr?.status===409&&(retryErr?.code==='SOLEMN_NOT_COMPLETED'||retryErr?.code==='SOLEMN_NOT_STARTED')){
            resetLegacyUnverifiedSolemn(true);
            return null;
          }
          if(lastSyncedSolemnAction===action)lastSyncedSolemnAction='';
          return null;
        })
      );
    };
    const run=()=>global.DaoanApi.setCh6SolemnState(action,seq).catch(err=>{
      // Ignore stale out-of-order 409 responses cleanly (newer transition already won on server).
      if(err?.status===409&&err?.code==='STALE_SOLEMN_TRANSITION')return null;
      // Handle minor client/server clock skew on strict 30.0s completion using server remainingMs + 150ms.
      if(action==='complete'&&err?.status===409&&err?.code==='SOLEMN_TOO_EARLY'){
        return attemptCompleteRetry(err,1);
      }
      // Recover legacy pre-upgrade drafts that have local solemn.completed=true without server confirmation
      // while preserving 100% of existing answers and game.soul text.
      if((action==='enter_write'||action==='complete')&&err?.status===409&&(err?.code==='SOLEMN_NOT_COMPLETED'||err?.code==='SOLEMN_NOT_STARTED')){
        resetLegacyUnverifiedSolemn(true);
        return null;
      }
      if(lastSyncedSolemnAction===action)lastSyncedSolemnAction='';
      return null;
    });
    solemnSyncChain=solemnSyncChain.catch(()=>{}).then(run);
    return solemnSyncChain;
  }
  const button=(label,action,primary=false,disabled=false)=>`<button type="button" class="${primary?'brush-gold-cta chapter-action-primary':'brush-ink-btn chapter-action-secondary'}" onclick="DaoanCh6.${action}" ${disabled?'disabled':''}>${label}</button>`;
  const note=text=>`<p class="ch6-note">${text}</p>`;
  const actions=html=>`<div class="ch6-actions">${html}</div>`;
  function questionPrompt(id){const q=questionById(id);if(!q)return '';return `<section class="ch6-integrated-question" data-question="${esc(id)}"><div class="ch6-question-kicker">随关问题 · ${esc(q.source)}</div><h4>${esc(q.text)}</h4>${field('我的个人分析',game.chainAnswers?.[id]||'',`DaoanCh6.setChainAnswer('${id}',this.value)`,'结合本关材料回答；证据不足时明确写出待补项。')}</section>`;}
  function field(label,value,oninput,placeholder='写下你的判断与依据。',readonly=false){return `<label class="ch6-field"><span>${label}</span><textarea class="ink-textarea" maxlength="6000" oninput="${oninput}" placeholder="${esc(placeholder)}" ${readonly||game.submittedId?'readonly':''}>${esc(value)}</textarea></label>`;}
  function event(kind,detail){game.history.push({kind,detail,time:new Date().toISOString()});}
  function remember(){
    if(!loaded||inspecting||game.submittedId)return Promise.resolve();
    const snapshot=structuredClone(game);delete snapshot.submission;
    try{localStore.setItem(clockKey(),JSON.stringify({materialVersion:game.materialVersion,accepted:game.accepted,meditation:game.meditation,solemn:game.solemn,step:game.step}));}catch{global.toast('封缄标记未写入','本页仍保留记录，请确认浏览器存储空间后再刷新。');}
    const write=queue.catch(()=>{}).then(()=>store.putDraft(snapshot,6));queue=write;
    write.catch(()=>global.toast('草稿尚未保存','记录保留在当前页面，请检查浏览器存储后重试。'));
    return write;
  }
  function lockedStep(){
    if(inspecting)return null;
    if(game.submittedId)return null;
    if(game.accepted&&game.meditation?.started&&!game.meditation?.sealed)return 'meditate';
    if(game.solemn.started&&!game.solemn.completed)return 'soul';
    return null;
  }
  function syncProgress(){
    if(!loaded)return;
    if(inspecting){chapter().status='unlocked';chapter().access='已解锁';chapter().statusLabel='界面检阅';return;}
    const ch=chapter(),done=!!game.submittedId;
    const hasProgress=!!(done||game.accepted||game.meditation?.started||game.meditation?.sealed||Object.keys(game.evidence||{}).length>0||(game.step&&game.step!=='brief'));
    ch.completed=done;
    ch.started=hasProgress;
    ch.status=done?'completed':(hasProgress?'in_progress':'unlocked');
    ch.access='已解锁';
    ch.statusLabel=done?'裁决已封存':(hasProgress?'个人审计进行中':'已解锁 · 未受命');
    ch.gameStatus=pack.source?'华村立交PPT与四层工作单已载入 · 报告/设计说明待补':'历史演示资料包 · 离线角色脚本';
    ch.requiredMeditations=1;ch.doneMeditations=game.meditation.sealed?1:0;ch.noAiPassed=!!game.meditation.sealed;
    global.DaoanQualification.sync(6);ch.shrineBlossom=done;ch.rootLit=done;ch.submittedAt=game.submittedAt;
    ch.score={self:null,ai:null,total:null,state:done?'成绩待评':'未完成',rubricPending:true,submitted:done};
    const lock=lockedStep();
    if(lock){
      global.state.noAiActive=true;global.state.noAiMode='ch6_'+lock;
      if(lock==='soul')syncServerSolemnLock('start');
    }
    else if(isSoulWriteSealed()){
      global.state.noAiActive=true;global.state.noAiMode='ch6_soul_write';
      if(lastSyncedSolemnAction!=='complete')syncServerSolemnLock('enter_write');
    }
    else if(global.state.noAiMode.startsWith('ch6_')){
      // P1-2: NEVER passively fire pause_write inside syncProgress()/renderProject()!
      // pause_write is ONLY emitted when the student explicitly navigates out of 'soul' in go(step).
      global.state.noAiActive=false;global.state.noAiMode='jinzifa';
    }
    global.DaoanChapterAccess?.sync?.();
  }
  function canOpen(step){
    if(inspecting)return STEPS.some(s=>s[0]===step);
    if(step==='qual')return true;
    if(game.submittedId)return STEPS.some(s=>s[0]===step);
    if(step==='brief')return true;
    if(!game.accepted)return false;
    if(step==='meditate')return true;
    if(!game.meditation.sealed)return false;
    if(!global.DaoanQualification.canEnter(6))return false;
    const visited=Array.isArray(game.visitedSteps)?game.visitedSteps:[];
    if(step==='evidence'||step==='standards')return true;
    const stdReady=!!game.citations.length&&answersReady(['e1','e3']);
    const hearReady=hearingsReady()&&answersReady(['e2','m4']);
    const verdReady=verdictsReady()&&answersReady(['m1','m2','m3']);
    if(step==='hearing')return stdReady||visited.includes('hearing')||game.step==='hearing';
    if(step==='verdict')return hearReady||visited.includes('verdict')||game.step==='verdict';
    if(step==='soul')return verdReady||visited.includes('soul')||game.step==='soul'||!!game.solemn?.completed;
    return false;
  }
  function getHeader() {
    const locked = lockedStep();
    return {
      currentStep: game.step,
      steps: STEPS.map(([id, label]) => ({ id, label, done: isStepDone(id), disabled: !canOpen(id) || !!locked && locked !== id }))
    };
  }
  async function init(){
    pack=latestPack;game=fresh();
    if(inspecting){game=fresh();loaded=true;syncProgress();global.updateChrome();if(global.state.view==='home')global.renderHome();return;}
    const who=store.identity(6);let migrated=false;
    try{
      const saved=await store.getDraft(6);if(saved?.data)game={...fresh(),...saved.data};
      const records=(await store.list()).filter(r=>r.chapterId===6&&r.courseId===who.courseId&&r.classId===who.classId&&r.studentId===who.studentId).sort((a,b)=>b.submittedAt.localeCompare(a.submittedAt));
      // P1-2 XSS hardening: NEVER source archived material HTML from client-stored materialSnapshot; always use trusted versioned local pack!
      if(records[0]){pack=(records[0].packageVersion===latestPack.version?latestPack:(global.DAOAN_CH6_LEGACY_DATA||latestPack));game={...game,...structuredClone(records[0].process),submittedId:records[0].id,submittedAt:records[0].submittedAt,submission:records[0],step:'soul'};}
      else{
        if(saved?.data&&saved.data.materialVersion!==latestPack.version){
          const old=structuredClone(saved.data),previous=old.previousDrafts||[];delete old.previousDrafts;
          game={...fresh(),previousDrafts:[...previous,{savedAt:new Date().toISOString(),materialVersion:old.materialVersion||'huacun-demo-1',data:old,materials:global.DAOAN_CH6_LEGACY_DATA}]};
          migrated=true;
        }
        const mirror=JSON.parse(localStore.getItem(clockKey())||'null');
        if(!saved?.data&&mirror&&mirror.materialVersion!==latestPack.version){game.previousDrafts.push({savedAt:new Date().toISOString(),materialVersion:mirror.materialVersion||'huacun-demo-1',data:mirror,materials:global.DAOAN_CH6_LEGACY_DATA});migrated=true;}
        if(!migrated&&mirror?.materialVersion===latestPack.version){if(mirror.accepted)game.accepted=true;if(mirror.meditation?.started&&!game.meditation.sealed)game.meditation=mirror.meditation;if(mirror.solemn?.started&&!game.solemn.completed)game.solemn=mirror.solemn;if(mirror.step==='soul'||mirror.step==='solemn')game.step=mirror.step;}
      }
      // Migrate drafts from the separate, pre-verdict solemn step. Completed moments stay valid.
      if(!game.submittedId&&(game.step==='solemn'||game.solemn.started&&!game.solemn.completed&&!verdictsReady())){
        game.step=verdictsReady()?'soul':'verdict';
        if(!verdictsReady()&&!game.solemn.completed){game.solemn={started:null,pausedAt:null,completed:false};event('solemn-migrated','肃穆移入铸安魂，未完成计时将在裁决后重新开始');}
      }
      // Authoritative server reconciliation for Ch6 meditation & solemn states
      if(!game.submittedId&&global.__DAOAN_AUTH__?.mode==='student'&&!global.DaoanReview?.active){
        const srvCh6=store.getServerChapterProgress?.(6);
        if(srvCh6){
          const srvMedData=srvCh6.meditationData||{};
          const srvNotes=srvMedData.sealedNotes||srvMedData.notes||null;
          const srvElapsed=Number.isFinite(Number(srvMedData.serverElapsedSeconds))?Number(srvMedData.serverElapsedSeconds):null;
          const srvSeq=Number(srvCh6.ch6SolemnClientSeq??srvMedData.ch6SolemnClientSeq??0)||0;
          if(srvSeq>solemnSeqCounter){
            solemnSeqCounter=srvSeq;
            try{localStore.setItem(solemnSeqKey(),String(srvSeq));}catch{}
          }
          if(srvCh6.meditationSealedAt){
            game.accepted=true;
            game.meditation.sealed=Date.parse(srvCh6.meditationSealedAt)||game.meditation.sealed||Date.now();
            game.meditation.started=Date.parse(srvCh6.meditationStartedAt)||game.meditation.started||game.meditation.sealed;
            if(srvElapsed!=null)game.meditation.elapsedSeconds=srvElapsed;
            // P1-1: Server sealed notes ALWAYS win over local notes!
            if(srvNotes&&typeof srvNotes==='object'){
              game.meditation.notes=structuredClone(srvNotes);
            }
            if(game.step==='meditate')game.step='evidence';
            migrated=true;
          }else if(srvCh6.meditationActive){
            game.accepted=true;
            game.meditation.started=Date.parse(srvCh6.meditationStartedAt)||game.meditation.started||Date.now();
            game.meditation.sealed=null;
          }else if(game.meditation?.started&&!game.meditation?.sealed){
            // Server is NOT in meditation and NOT sealed -> clear phantom local meditation lock!
            game.meditation.started=null;
            try{
              const cm=JSON.parse(localStore.getItem(clockKey())||'null');
              if(cm&&cm.meditation){cm.meditation.started=null;localStore.setItem(clockKey(),JSON.stringify(cm));}
            }catch{}
            migrated=true;
          }
          // P1-2: Hydrate authoritative server solemn/soul-write stage & clock so refresh NEVER drops back to brief or auto-unlocks!
          const srvSolemnStartedMs=srvCh6.ch6SolemnStartedAt?Date.parse(srvCh6.ch6SolemnStartedAt):(srvMedData.ch6SolemnStartedAt?Date.parse(srvMedData.ch6SolemnStartedAt):null);
          if(srvCh6.ch6NoAiMode==='ch6_solemn'){
            game.accepted=true;
            game.solemn={started:srvSolemnStartedMs||Date.now(),pausedAt:null,completed:false};
            lastSyncedSolemnAction='start';
            game.step='soul';
            migrated=true;
          }else if(srvCh6.ch6NoAiMode==='ch6_soul_write'){
            game.accepted=true;
            game.solemn={started:srvSolemnStartedMs||game.solemn?.started||Date.now(),pausedAt:null,completed:true};
            lastSyncedSolemnAction='enter_write';
            game.step='soul';
            migrated=true;
          }else if(srvCh6.ch6SolemnCompleted){
            game.solemn.completed=true;
            if(srvSolemnStartedMs&&!game.solemn.started)game.solemn.started=srvSolemnStartedMs;
          }else if(game.solemn?.completed&&!srvCh6.ch6SolemnCompleted){
            game.solemn={started:null,pausedAt:null,completed:false};
            lastSyncedSolemnAction='';
            legacySolemnPendingNotice=true;
            migrated=true;
          }
        }
      }
      if(game.solemn.pausedAt){game.solemn.started+=Date.now()-game.solemn.pausedAt;game.solemn.pausedAt=null;}
      if(game.step==='chains')game.step='evidence';
      if(!pack.rounds[game.hearingIndex])game.hearingIndex=0;
      if(!STEPS.some(s=>s[0]===game.step))game.step='brief';
    }catch{loadError='无法读取卷六个人案卷，请检查浏览器存储权限后刷新。';}
    loaded=true;
    if(migrated)await remember().catch(()=>{loadError='旧资料草稿尚未归档，请确认浏览器存储后刷新。';});
    syncProgress();global.updateChrome();
    if(global.state.view==='home')global.renderHome();
  }
  function closePlateZoom(){
    if(closeActiveLightbox){closeActiveLightbox();closeActiveLightbox=null;}
    document.getElementById('ch6PlateLightbox')?.remove();
  }
  function go(step){
    if(step==='solemn')step='soul';
    if(step==='chains')step='evidence';
    if(!loaded||saving||!STEPS.some(s=>s[0]===step))return;
    closePlateZoom();
    inspectReceipt=false;
    const prevStep=game.step;
    const lock=lockedStep();if(lock&&lock!==step){global.toast('独立环节尚未封存','请先完成当前无 AI 环节。');step=lock;}
    if(!canOpen(step)&&!global.DaoanQualification.canEnter(6)&&!lock)step='qual';
    if(!canOpen(step)){global.toast('前置记录尚未完成','请按进度完成取证、条款查证和独立判断。');return;}
    // P1-2: Explicit user navigation away from independent life verdict ('soul') is the ONLY place pause_write fires!
    if(!game.submittedId&&!inspecting&&prevStep==='soul'&&step!=='soul'&&game.solemn.completed){
      syncServerSolemnLock('pause_write');
    }
    if(step==='brief'&&game.step!=='brief')missionScrollFresh=true;
    game.step=step;
    if(!Array.isArray(game.visitedSteps))game.visitedSteps=[];
    if(!game.submittedId&&!game.visitedSteps.includes(step))game.visitedSteps.push(step);
    global.state.projTab=step;syncProgress();if(!game.submittedId)remember();global.playSfx('playScrollTurn');renderProject();
  }
  function sourceDetails(){
    if(!pack.source)return note('历史演示资料包：此记录使用旧任务内容，未用本次作业要求覆盖原答。');
    if(!pack.source.worksheetUrl)return `<details class="ch6-dossier ch6-materials"><summary>历史资料来源与缺项</summary><p>${esc(pack.source.name)}</p><a href="${esc(pack.source.url)}" download>下载原资料</a>${(pack.gaps||[]).map(g=>`<p>${esc(g.title)}：${esc(g.detail)}</p>`).join('')}</details>`;
    return `<details class="ch6-dossier ch6-materials"><summary>原始材料与缺项 · ${pack.gaps.length}项</summary><h3>项目背景PPT</h3><a class="ch6-source-link" href="${esc(pack.source.url)}" download>下载华村立交安全审计PPT</a><p>引用页：${esc(pack.source.section)}</p><h3>四层问题链工作单</h3><a class="ch6-source-link" href="${esc(pack.source.worksheetUrl)}" download>下载Word工作单</a><h3>通用项目作业要求</h3><a class="ch6-source-link" href="${esc(pack.source.requirementsUrl)}" download>下载作业要求</a><p>项目背景与工作单按各卡片标注来源。缺失原始审计报告及设计说明，因此相关问题只提供检索与分析任务，不预置答案。</p>${pack.gaps.map(g=>`<article><h3>${esc(g.title)} · 待补充 / 待核对</h3><p>${esc(g.detail)}</p></article>`).join('')}</details>`;
  }
  function siteVisual(includeProfile=false){return pack.source?`<figure class="ch6-source-figure"><img src="${esc(pack.siteImage)}" alt="PPT所示重庆华村立交卫星底图和匝道标注"></figure>${includeProfile&&pack.profileImage?`<figure class="ch6-source-figure"><img src="${esc(pack.profileImage)}" alt="PPT所示G匝道部分平纵线形图"></figure>`:''}`:'<img src="assets/ch6-huacun-atlas.svg" alt="历史虚构路网教学示意">';}
  function categoryTitle(v){return pack.auditElements?.find(a=>a.id===v?.category)?.title||'';}
  function brief(){
    const unfurl=missionScrollFresh;
    missionScrollFresh=false;
    const ctaLabel = game.submittedId
      ? '查看已封存裁决'
      : !global.DaoanQualification.canEnter(6) && !inspecting
        ? '启卷入关 · 进入资质门槛'
        : game.accepted ? '继续独立审计' : '启卷入关 · 步入独立首判';
    const extraLinks = [];
    if (pack.source?.url) extraLinks.push(`<a href="${esc(pack.source.url)}" download>项目背景 PPT ↓</a>`);
    if (pack.source?.worksheetUrl) extraLinks.push(`<a href="${esc(pack.source.worksheetUrl)}" download>四层工作单 ↓</a>`);
    if (game.previousDrafts?.length) extraLinks.push(`<button type="button" onclick="DaoanCh6.downloadPreviousDrafts()">下载旧草稿存档（${game.previousDrafts.length}）</button>`);
    return global.DaoanRitual.missionScroll({
      unfurl,
      label: '卷六任务书：审患护安',
      eyebrow: '第六回 · 终局任务书 · 重庆华村立交运营期安全审计',
      seal: '审计令',
      title: '卷六 · 审患护安',
      lead: '【项目背景】重庆华村立交（运营期互通立交）自 2009 年至今记录 3 起坠车、3 起翻车、2 死 4 伤，被判定为三类事故多发段；重大货车事故集中于 I 匝道，核心隐患聚焦主线 60 km/h 与匝道 30 km/h 大速度差、平纵线形组合及现有护栏对超载重载货车防护不足。',
      deliverableTitle: '审计范围与最终交付物',
      deliverableTag: '四色取证 + 查规 + 听证 + 四档裁决 + 生命判决书',
      deliverableText: '审计对象为华村立交全部匝道（重点 K/F/G/L/I 匝道，侧重交通工程设施，不含桥梁主体结构）。你将以独立道路安全审计师身份全程独立完成 4 项核心任务，最终落印提交四层问题链、M1–M3 方案裁决与《生命判决书》。',
      deliverableNote: '正式呈卷后将自动弹出官方 15% 自评窗口，也可随时在「修养 → 四方评价与画像」查看与同步。',
      stepsTitle: '本卷 4 项核心任务（怎么玩）',
      steps: [
        { num: '一', title: '资质门槛 + 无 AI 独立首判', desc: '先过 5 题门槛解锁老猴子 AI，再进入独立静思写下你的初步排查优先级并封签（独立思考环节严禁 AI）。' },
        { num: '二', title: '四色取证 + 国标查规核验', desc: '依次翻阅红/蓝/绿/黄四份工程与事故卷宗、勾选关键依据并答随关题，再对照国标核明条款适用边界。' },
        { num: '三', title: '三方听证 + M1–M3 四档裁决', desc: '分别听取设计方与公众代表观点并写下质证意见，再对 M1/M2/M3 三项改善方案落判 A/B/C/D 等级与理由。' },
        { num: '四', title: '三十秒肃穆 + 生命判决书与自评', desc: '独立静默 30 秒后亲笔写下《生命判决书》正式呈卷，并当场完成本卷 15% 自评。' }
      ],
      ctaLabel,
      ctaId: 'acceptOrderBtn',
      ctaAttr: 'onclick="DaoanCh6.startFromMission()"',
      extraHtml: extraLinks.length ? `<span>附件：重庆华村立交审计材料</span><span>${extraLinks.join(' · ')}</span>` : ''
    });
  }
  function evidencePlates(){
    if(!pack.source)return [{label:'图 1 · 路网示意',shortLabel:'图 1',src:'assets/ch6-huacun-atlas.svg',caption:'历史虚构路网教学示意'}];
    const list=[{label:'图 1 · 卫星与匝道',shortLabel:'图 1',src:pack.siteImage,caption:'PPT 所示重庆华村立交卫星底图和匝道标注（非现场实时核验）'}];
    if(pack.profileImage)list.push({label:'图 2 · G 匝道平纵线形',shortLabel:'图 2',src:pack.profileImage,caption:'PPT 所示 G 匝道部分平纵线形图（非现场实时核验）'});
    return list;
  }
  function evidence(){
    const packet=pack.packets.find(p=>p.id===game.packet)||pack.packets[0];
    const draft=game.evidence[packet.id]||{cards:[],note:''};
    const qid={red:'p1',blue:'p2',green:'p3',yellow:'p4'}[packet.id];
    const plates=evidencePlates();
    const safePlateIdx=Math.max(0,Math.min(plates.length-1,evidencePlateIdx));
    const curPlate=plates[safePlateIdx];
    const sealedCount=pack.packets.filter(p=>game.evidence[p.id]?.savedAt&&game.evidence[p.id]?.cards?.length).length;
    const unsealedCount=pack.packets.length-sealedCount;
    const isPacketSealed=!!(draft.savedAt&&draft.cards?.length);
    const nextUnsealed=pack.packets.find(p=>p.id!==packet.id&&!(game.evidence[p.id]?.savedAt&&game.evidence[p.id]?.cards?.length));
    const qMap={red:'p1',blue:'p2',green:'p3',yellow:'p4'};
    const missingQPacket=pack.packets.find(p=>!answerReady(qMap[p.id]));
    const allEvReady=packetsReady()&&phenomenonReady();
    const peekStdBtn=allEvReady?'':`<button type="button" class="ch6-ev-peek-btn" onclick="DaoanCh6.go('standards')">先去查规（${unsealedCount>0?`尚余 ${unsealedCount} 卷未封`:'尚有随关问题待补'}）</button>`;
    return `<div class="ch6-ev-topbar">
        <div class="ch6-ev-topbar-left">
          <h2 class="ch6-ev-title">四色取证</h2>
          <span class="ch6-ev-overall ${sealedCount===pack.packets.length?'is-done':''}">已封存 ${sealedCount} / ${pack.packets.length}</span>
          <span class="ch6-ev-guide">依次核对红/蓝/绿/黄四份工程与事故卷宗，勾选关键依据并回答每卷问题，封齐后前往查规</span>
        </div>
        <div class="ch6-ev-tabs" role="tablist" aria-label="四色卷宗切换">
          ${pack.packets.map(p=>{
            const ev=game.evidence[p.id]||{cards:[]};
            const sealed=!!(ev.savedAt&&ev.cards?.length);
            const cnt=(ev.cards||[]).length;
            const tot=p.cards.length;
            return `<button type="button" class="ch6-ev-tab ${sealed?'is-sealed':''}" data-color="${esc(p.id)}" data-ch6-tab="${esc(p.id)}" role="tab" aria-selected="${p.id===packet.id}" aria-pressed="${p.id===packet.id}" onclick="DaoanCh6.selectPacket('${esc(p.id)}')"><i class="ch6-ev-dot" aria-hidden="true"></i><span class="ch6-ev-tab-name">${esc(p.name)}</span><small class="ch6-ev-tab-badge" data-ch6-tab-badge="${esc(p.id)}">${sealed?'✓ 已封存':`${cnt}/${tot}`}</small></button>`;
          }).join('')}
        </div>
      </div>
      <div class="ch6-evidence-layout">
        <aside class="ch6-ev-viewer">
          <div class="ch6-ev-viewer-head">
            <div class="ch6-ev-plate-tabs" role="tablist" aria-label="图证切换">
              ${plates.map((pl,i)=>`<button type="button" class="ch6-ev-plate-btn" aria-pressed="${i===safePlateIdx}" onclick="DaoanCh6.selectEvidencePlate(${i})">${esc(pl.label)}</button>`).join('')}
            </div>
            <button type="button" class="ch6-ev-zoom-btn" onclick="DaoanCh6.openPlateZoom()">放大查看 ⤢</button>
          </div>
          <figure class="ch6-ev-plate-frame">
            <img src="${esc(curPlate.src)}" alt="${esc(curPlate.caption)}" onclick="DaoanCh6.openPlateZoom()">
            <figcaption>${esc(curPlate.caption)}</figcaption>
          </figure>
          ${sourceDetails()}
        </aside>
        <article class="ch6-case-file ch6-ev-work">
          <div class="ch6-ev-work-head">
            <div>
              <div class="ch6-kicker">${esc(packet.name)} · ${esc(packet.label)}</div>
              <h3>勾选关键材料并记录分析</h3>
            </div>
            <span class="ch6-ev-work-badge ${isPacketSealed?'is-sealed':''}" data-ch6-work-badge>${isPacketSealed?'✓ 本卷已封存':`已勾选 ${draft.cards.length} / ${packet.cards.length}`}</span>
          </div>
          <div class="ch6-ev-cards" role="group" aria-label="${esc(packet.name)}证据材料勾选">
            ${packet.cards.map(c=>{
              const checked=draft.cards.includes(c.id);
              return `<label class="ch6-evidence-card ${checked?'is-checked':''}" data-ch6-card="${c.id}"><input type="checkbox" aria-label="核对${esc(c.title)}要求" ${checked?'checked':''} onchange="DaoanCh6.toggleCard('${packet.id}','${c.id}',this.checked)"><span class="ch6-ev-check" aria-hidden="true">${checked?'✓':''}</span><span class="ch6-ev-card-body"><span class="ch6-ev-card-top"><b>${c.id} · ${esc(c.title)}</b><span class="ch6-ev-card-pill" data-ch6-card-pill="${c.id}">${checked?'已勾选 ✓':'点击勾选'}</span></span><small class="ch6-ev-card-meta">${esc(c.ramp)}${c.source?` · 出处：${esc(c.source)}`:''}</small><p>${esc(c.text)}</p>${c.missing?`<p class="ch6-material-gap">待补充：${esc(c.missing)}</p>`:''}</span></label>`;
            }).join('')}
          </div>
          ${questionPrompt(qid)}
          <div class="ch6-actions ch6-ev-actions">
            ${allEvReady
              ? button('四卷齐备 · 前往查规核验 →',"go('standards')",true) + button('重新封存本卷',`saveEvidence('${packet.id}')`,false)
              : isPacketSealed && nextUnsealed
                ? button(`前往下一卷（${nextUnsealed.name}）→`,`selectPacket('${nextUnsealed.id}')`,true) + button('重新封存本卷',`saveEvidence('${packet.id}')`,false) + peekStdBtn
                : isPacketSealed && missingQPacket
                  ? button(`补齐「${missingQPacket.name}」随关问题 →`,`selectPacket('${missingQPacket.id}')`,true) + button('重新封存本卷',`saveEvidence('${packet.id}')`,false) + peekStdBtn
                  : button('封存本卷',`saveEvidence('${packet.id}')`,true) + peekStdBtn}
          </div>
        </article>
      </div>`;
  }
  const STANDARDS_PROMPT='华村立交运营期安全审计中，平纵组合、速度差和护栏防护应参考哪些规范？请说明版本、条号、适用条件及原文出处。';
  function standardQuestionCard(id,num){
    const q=questionById(id);
    if(!q)return '';
    const filled=answerReady(id);
    return `<section class="ch6-std-q" data-question="${esc(id)}">
      <div class="ch6-std-qhead"><span class="ch6-std-qnum">问题 ${num}</span><span class="ch6-std-qstate ${filled?'is-done':''}" data-std-qstate="${esc(id)}">${filled?'✓ 已填写':'待填写'}</span></div>
      <h4>${esc(q.text)}</h4>
      <p class="ch6-std-qhint">结合学习通规范原文与本关材料分析；缺失数据请注明待核。</p>
      <textarea class="ink-textarea ch6-std-textarea" maxlength="6000" aria-label="问题 ${num} 我的个人分析" oninput="DaoanCh6.setChainAnswer('${id}',this.value)" placeholder="写出规范条款依据、技术分析及待核边界…" ${game.submittedId?'readonly':''}>${esc(game.chainAnswers?.[id]||'')}</textarea>
    </section>`;
  }
  function standards(){
    const qReady=answersReady(['e1','e3']);
    const recorded=game.citations.length>0;
    const sealedCount=pack.packets.filter(p=>game.evidence[p.id]?.savedAt&&game.evidence[p.id]?.cards?.length).length;
    const evComplete=packetsReady()&&phenomenonReady();
    const statusText=recorded?'✓ 查规进度已记录':(qReady?'已就绪，点击按钮保存并进入听证':'待填写上方 2 道问题');
    const backBtnLabel=evComplete?'← 上一步（四色取证）':`← 返回补查其余卷宗（${sealedCount}/${pack.packets.length}）`;
    return `<div class="ch6-std-topbar">
        <div class="ch6-ev-topbar-left">
          <h2 class="ch6-ev-title">国标查规核验</h2>
          <span class="ch6-ev-overall ${recorded?'is-done':''}">${recorded?'✓ 已记录':'待记录'}</span>
          <span class="ch6-ev-guide">查证国标条款与适用边界，填完 2 道问题并保存后进入三方听证</span>
          ${!evComplete?`<button type="button" class="ch6-back-chip is-warn" onclick="DaoanCh6.go('evidence')">四色卷宗 ${sealedCount}/${pack.packets.length} · 返回补查 ↩</button>`:`<button type="button" class="ch6-back-chip" onclick="DaoanCh6.go('evidence')">← 四色取证</button>`}
        </div>
        <div class="ch6-std-flow" aria-label="本步三步操作流程">
          <span class="ch6-std-step"><b>①</b>去学习通查证规范</span>
          <i class="ch6-std-arrow" aria-hidden="true">→</i>
          <span class="ch6-std-step ${qReady?'is-done':''}" data-std-flow-step="2"><b>②</b>填写左侧 2 道随关问题</span>
          <i class="ch6-std-arrow" aria-hidden="true">→</i>
          <span class="ch6-std-step ${recorded?'is-done':''}" data-std-flow-step="3"><b>③</b>保存并进入三方听证</span>
        </div>
      </div>
      <div class="ch6-std-layout">
        <section class="ch6-case-file ch6-std-main">
          ${standardQuestionCard('e1',1)}
          ${standardQuestionCard('e3',2)}
          <div class="ch6-actions ch6-std-actions">
            ${button(backBtnLabel,"go('evidence')",false)}
            ${recorded
              ? button('进入三方听证 →',"go('hearing')",true,!canOpen('hearing'))
              : button('完成查规并进入听证 →','completeStandardsAndProceed()',true,!qReady)}
            <span class="ch6-std-status ${recorded?'is-done':''}" id="ch6StdStatusText">${statusText}</span>
            ${!recorded && !game.submittedId ? `<button type="button" class="ch6-std-save-link" onclick="DaoanCh6.saveCitation()" ${!qReady?'disabled':''}>仅记录暂不跳页</button>` : ''}
          </div>
        </section>
        <aside class="ch6-std-aside">
          <div class="ch6-std-ref-block">
            <div class="ch6-std-ref-head">
              <h3>学习通查规提问示例</h3>
              <button type="button" class="ch6-std-copy-btn" onclick="DaoanCh6.copyStandardsPrompt()">复制提问</button>
            </div>
            <blockquote class="ch6-std-prompt-box">${esc(STANDARDS_PROMPT)}</blockquote>
            <p class="ch6-std-ref-note">在外部学习通打开「国标查询智能体」粘贴提问，答复须与正式规范原文核对。</p>
          </div>
          <div class="ch6-std-ref-block ch6-std-clauses">
            <h3>本关参考规范线索</h3>
            ${pack.clauses.map(c=>`<article class="ch6-std-clause-item"><strong>${esc(c.title)}</strong><p>${esc(c.source)}</p><small>${esc(c.version)} · ${esc(c.number)}</small></article>`).join('')}
          </div>
        </aside>
      </div>`;
  }
  function hearing(){const round=pack.rounds[game.hearingIndex]||pack.rounds[0],done=game.hearings.find(h=>h.id===round.id),sealedCount=pack.packets.filter(p=>game.evidence[p.id]?.savedAt&&game.evidence[p.id]?.cards?.length).length,evComplete=packetsReady()&&phenomenonReady();return `<div class="ch6-kicker">三方听证 · 你是唯一裁决者</div><h2>合规，真的等于安全吗？</h2><div class="ch6-role-strip"><span>审计方 · ${esc(global.D.student.name)}</span><span>设计方 · 老猴子</span><span>公众方 · 老猴子</span>${!evComplete?`<button type="button" class="ch6-back-chip is-warn" onclick="DaoanCh6.go('evidence')">四色卷宗 ${sealedCount}/${pack.packets.length} · 返回补查 ↩</button>`:''}</div>${note('离线角色脚本演示：下列发言代表论辩立场，不是核实结论，不接入真实 AI 服务。')}<div class="ch6-hearing-layout"><aside class="ch6-rounds">${pack.rounds.map((r,i)=>`<button type="button" aria-pressed="${i===game.hearingIndex}" onclick="DaoanCh6.selectRound(${i})"><b>0${i+1}</b>${esc(r.role)}<small>${game.hearings.some(h=>h.id===r.id)?'已留痕':'待质证'}</small></button>`).join('')}<div class="ch6-reference"><h3>我的查证卷</h3>${game.citations.map(c=>`<p>${esc(c.id)} · ${esc(c.title)}</p>`).join('')}<p>证据编号：${Object.values(game.evidence).flatMap(e=>e.cards).map(esc).join(' / ')}</p></div></aside><article class="ch6-hearing-floor"><div class="ch6-role-quote"><img src="ch1-guanlan/assets/old-monkey-avatar.jpg" alt="老猴子"><div><span>${esc(round.role)} · 老猴子</span><blockquote>${esc(round.opening)}</blockquote></div></div>${questionPrompt(({design:'e2',public:'m4'})[round.id])}${done?`<div class="ch6-answer"><h3>听证回应</h3><p>学生质证：${esc(done.claim)}</p><p>可引用证据：${esc(done.evidence)}</p><p>可查规范：${esc(done.clause)}</p><p class="ch6-script">${esc(done.reply)}</p></div>`:actions(button('提交质证','saveHearing()',true,!answerReady(({design:'e2',public:'m4'})[round.id])))}</article></div>${actions(button('← 上一步（查规核验）',"go('standards')",false)+button('前往裁决 →',"go('verdict')",true,!hearingsReady()||!answersReady(['e2','m4'])))}`;}
  const SOLEMN_CIRC=2*Math.PI*58;
  const solemnRawElapsedSec=()=>game.solemn.started?Math.max(0,((game.solemn.pausedAt||Date.now())-game.solemn.started)/1000):0;
  const solemnElapsedSec=()=>Math.min(30,solemnRawElapsedSec());
  const solemnRemaining=()=>Math.max(0,Math.ceil(30-solemnElapsedSec()));
  function solemnTicksSvg(){
    let out='';
    for(let i=0;i<24;i++){
      const ang=(i*15-90)*Math.PI/180,major=i%6===0,r1=major?64:65,r2=68;
      const x1=(72+r1*Math.cos(ang)).toFixed(1),y1=(72+r1*Math.sin(ang)).toFixed(1);
      const x2=(72+r2*Math.cos(ang)).toFixed(1),y2=(72+r2*Math.sin(ang)).toFixed(1);
      out+=`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${major?'rgba(236,200,125,0.68)':'rgba(218,188,134,0.28)'}" stroke-width="${major?1.5:1}" stroke-linecap="round"/>`;
    }
    return out;
  }
  function solemn(){
    const elapsed=solemnElapsedSec();
    const left=solemnRemaining();
    const dashOffset=(SOLEMN_CIRC*(1-elapsed/30)).toFixed(2);
    const active=!!game.solemn.started&&!game.solemn.completed;
    return `<div class="ch6-solemn ${active?'is-running':''}">
      <div class="ch6-solemn-eyebrow">第六回终局 · 铸安魂</div>
      <h2 class="ch6-solemn-title">请留三十秒，给数字背后的人。</h2>
      <p class="ch6-solemn-sub">设计图纸上的每一条线，都关乎道路使用者的生命安全。</p>
      <div class="ch6-noai-notice" role="status"><span class="ch6-noai-seal" aria-hidden="true">禁</span><span>本环节为独立思考环节，严禁使用 AI 工具辅助思考（老猴子已自动封缄）</span></div>
      <div class="ch6-solemn-dial ${active?'is-active':''}" aria-label="三十秒青铜肃穆倒计时仪">
        <svg class="ch6-solemn-svg" viewBox="0 0 144 144" aria-hidden="true">
          <defs>
            <linearGradient id="ch6BronzeArc" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#f6de9e"/>
              <stop offset="55%" stop-color="#d8a852"/>
              <stop offset="100%" stop-color="#b97b32"/>
            </linearGradient>
          </defs>
          <circle cx="72" cy="72" r="68" fill="rgba(16,14,12,0.42)" stroke="rgba(218,188,134,0.24)" stroke-width="1"/>
          ${solemnTicksSvg()}
          <circle cx="72" cy="72" r="58" fill="none" stroke="rgba(246,236,214,0.12)" stroke-width="3"/>
          <circle class="ch6-solemn-arc" cx="72" cy="72" r="58" fill="none" stroke="url(#ch6BronzeArc)" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="${SOLEMN_CIRC.toFixed(2)}" stroke-dashoffset="${dashOffset}" transform="rotate(-90 72 72)"/>
        </svg>
        <div class="ch6-solemn-dial-core">
          <strong class="ch6-solemn-time" role="timer" aria-live="off">${String(left).padStart(2,'0')}</strong>
          <span class="ch6-solemn-unit">秒</span>
        </div>
      </div>
      <div class="ch6-actions ch6-solemn-actions">
        ${!game.solemn.started
          ? button('← 上一步',"go('verdict')",false)+button('开始三十秒肃穆','startSolemn()',true)
          : '<span class="ch6-solemn-live-pill">独立静默守安中 · 严禁使用 AI</span>'}
      </div>
      <p class="ch6-solemn-foot" id="ch6SolemnStatus">${game.solemn.started?'静默结束后将自动步入《生命判决书》呈卷。':'点击开始后静默三十秒，随后亲笔写下《生命判决书》 · 本段不计入打坐次数。'}</p>
    </div>`;
  }
  function verdict(){const selected=pack.measures.find(m=>m.id===game.selectedMeasure)||pack.measures[0],value=game.verdicts[selected.id]||{};return `<div class="ch6-kicker">终局裁决 · 四档落判</div><h2>驭界有尺，落判有据</h2>${note('为每份方案选择实施档位，并写明依据。将方案卡拖入四档区域，或在下方点击档位按钮进行选择。')}<div class="ch6-verdict-board">${pack.bands.map(([id,label,sub])=>`<div class="ch6-band" data-band="${id}" ondragover="event.preventDefault()" ondrop="event.preventDefault();DaoanCh6.dropVerdict(event,'${id}')"><header><b>${id}</b><h3>${esc(label)}</h3><small>${esc(sub)}</small></header>${pack.measures.filter(m=>game.verdicts[m.id]?.band===id).map(m=>`<button type="button" draggable="true" ondragstart="event.dataTransfer.setData('text/plain','${m.id}')" onclick="DaoanCh6.selectMeasure('${m.id}')">${esc(m.title)}<small>${game.verdicts[m.id]?.reason?.trim()?'依据已写':'待写依据'}</small></button>`).join('')}</div>`).join('')}</div><div class="ch6-measure-tray">${pack.measures.map(m=>`<button type="button" draggable="true" aria-pressed="${m.id===selected.id}" ondragstart="event.dataTransfer.setData('text/plain','${m.id}')" onclick="DaoanCh6.selectMeasure('${m.id}')">${m.id} · ${esc(m.title)}<small>${esc(categoryTitle(game.verdicts[m.id]))} ${esc(game.verdicts[m.id]?.band||'待落判')}</small></button>`).join('')}</div><article class="ch6-case-file"><div class="ch6-kicker">${selected.id} · ${esc(selected.evidence)}</div><h3>${esc(selected.title)}</h3>${note(esc(selected.text))}${pack.auditElements?`<label class="ch6-field"><span>典型问题类别（三项须选择不同类别）</span><select aria-label="典型问题类别" onchange="DaoanCh6.setCategory('${selected.id}',this.value)"><option value="">请选择审计要素</option>${pack.auditElements.map(a=>`<option value="${a.id}" ${value.category===a.id?'selected':''}>${esc(a.title)}</option>`).join('')}</select></label>`:''}<div class="daoan-choice-bar"><span class="daoan-choice-label">裁决档位：</span><div class="ch6-band-choices daoan-choice-group" role="group" aria-label="本项措施裁决档位">${pack.bands.map(([id,label])=>{const tone=id==='A'?'jade':id==='D'?'vermilion':'amber';return `<button type="button" class="daoan-choice-btn" data-tone="${tone}" aria-pressed="${value.band===id}" onclick="DaoanCh6.setBand('${selected.id}','${id}')">${id} · ${esc(label)}</button>`;}).join('')}</div></div>${field('详细整改方案与裁决依据',value.reason,`DaoanCh6.setVerdictReason('${selected.id}',this.value)`,'位置与问题、风险等级及依据；工程/管理措施、规范适用条件、责任与复核；待补资料；档位理由。D档同样说明。')}${questionPrompt(({M1:'m1',M2:'m2',M3:'m3'})[selected.id])}</article>${actions(button('← 上一步（三方听证）',"go('hearing')",false)+button('进入铸安魂 →',"go('soul')",true,!verdictsReady()||!answersReady(['m1','m2','m3'])))}`;}
  function soul(){
    if(!game.solemn.completed)return solemn();
    const preSelf=global.DaoanAssessmentUI?.renderSelfEvalReminder?.(6,{theme:'dark',submitted:false})||'';
    const prereqGaps=[];
    if(!packetsReady()||!phenomenonReady())prereqGaps.push({label:'四色取证未齐备',step:'evidence'});
    if(!game.citations.length||!answersReady(['e1','e3']))prereqGaps.push({label:'查规核验未完成',step:'standards'});
    if(!hearingsReady()||!answersReady(['e2','m4']))prereqGaps.push({label:'三方听证未留痕',step:'hearing'});
    if(!verdictsReady()||!answersReady(['m1','m2','m3']))prereqGaps.push({label:'四档裁决未落判',step:'verdict'});
    const canSubmit=canFinalSubmit()&&!saving&&!preview()&&!inspecting;
    const prereqHtml=prereqGaps.length
      ? `<div class="ui-empty-card ch6-soul-prereq"><div class="ch6-soul-prereq-copy"><strong>尚有 ${prereqGaps.length} 项前置环节待补齐</strong><span>完成全部前置取证、查规、听证与裁决后即可正式落印呈卷。</span></div><div class="ch6-soul-prereq-links">${prereqGaps.map(g=>`<button type="button" class="ui-btn-secondary ui-btn-sm" onclick="DaoanCh6.go('${g.step}')">${g.label} · 去补齐 →</button>`).join('')}</div></div>`
      : '';
    return `<div class="ch6-soul">
      <div class="ui-stage-bar ch6-soul-topbar">
        <div class="ui-stage-bar-left">
          <h2 class="ui-stage-bar-title">生命判决书 · 终局呈卷</h2>
          <span class="ui-badge ${prereqGaps.length?'ui-badge-gold':'ui-badge-jade'}">${prereqGaps.length?`前置待补 ${prereqGaps.length} 项`:'✓ 前置全部齐备'}</span>
        </div>
        <div class="ui-stage-bar-right">
          ${button('← 上一步',"go('verdict')",false)}
        </div>
      </div>
      ${prereqHtml}
      <section class="ch6-case-file ch6-soul-scroll">
        <header class="ch6-soul-lead">
          <div class="ch6-kicker">铸安魂 · 最后一句，由你亲笔</div>
          <h3>安全审计，是对生命的守护</h3>
          <div class="ch6-noai-notice is-inline" role="status"><span class="ch6-noai-seal" aria-hidden="true">禁</span><span>本环节为独立思考环节，严禁使用 AI 工具辅助思考（老猴子已自动封缄）</span></div>
          <p class="ch6-note">请结合安全空间、零死亡愿景与道路安全审计目标，独立完成终局反思并亲笔写下《生命判决书》。</p>
        </header>
        <div class="ch6-soul-qs">${['v1','v2','v3'].map((qid,i)=>{
          const q=questionById(qid);if(!q)return '';const ok=answerReady(qid);
          return `<section class="ch6-std-q" data-question="${esc(qid)}"><div class="ch6-std-qhead"><span class="ch6-std-qnum">终局反思 ${i+1}</span><span class="ch6-std-qstate ${ok?'is-done':''}" data-soul-qstate="${esc(qid)}">${ok?'✓ 已填写':'待填写'}</span></div><h4>${esc(q.text)}</h4><textarea class="ink-textarea ch6-std-textarea" maxlength="6000" aria-label="终局反思 ${i+1}" oninput="DaoanCh6.setChainAnswer('${qid}',this.value)" placeholder="结合本关审计全过程写下你的独立思考…" ${game.submittedId?'readonly':''}>${esc(game.chainAnswers?.[qid]||'')}</textarea></section>`;
        }).join('')}</div>
        <section class="ch6-soul-verdict-box">
          <div class="ch6-std-qhead"><span class="ch6-std-qnum">亲笔陈词 · 我的生命判决书</span><span class="ch6-std-qstate ${game.soul.trim()?'is-done':''}" id="ch6SoulTextState">${game.soul.trim()?'✓ 已书写':'待书写'}</span></div>
          <textarea class="ink-textarea ch6-soul-textarea" maxlength="6000" aria-label="我的生命判决书" oninput="DaoanCh6.setSoul(this.value)" placeholder="用你自己的语言写下作为交通安全审计师的责任与承诺…" ${game.submittedId?'readonly':''}>${esc(game.soul)}</textarea>
        </section>
        <details class="ch6-dossier ch6-soul-dossier"><summary>核对我的个人裁决书（M1 / M2 / M3）</summary>${pack.measures.map(m=>`<article><h3>${esc(m.title)} ${esc(categoryTitle(game.verdicts[m.id]))} · ${esc(game.verdicts[m.id]?.band||'待落判')}</h3><p>${esc(game.verdicts[m.id]?.reason||'待填写依据')}</p></article>`).join('')}</details>
        <div class="ch6-actions ch6-soul-actions">${button(saving?'正在呈卷…':'落印呈卷','complete()',true,!canSubmit)}</div>
        ${preSelf}
        <p class="ch6-note" id="ch6CompleteHint">${preview()?'教师备课预览不能代学生完成关卡。':'落印呈卷后将封存全部审计与裁决记录，并自动弹出官方 15% 本卷自评窗口。'}</p>
      </section>
    </div>`;
  }
  function certReady(){return global.D.chapters.every(c=>c.status==='completed'&&(Number(c.doneMeditations)||0)>=(Number(c.requiredMeditations)||0));}
  function receipt(){const original=game.submission?.process||game;const selfReminder=global.DaoanAssessmentUI?.renderSelfEvalReminder?.(6,{theme:'dark',submissionId:game.submittedId})||'';return `<div class="ch6-receipt"><span class="ch6-seal">个人裁决已封存</span><div class="ch6-kicker">终局卷 · 审患护安</div><h2>听证落槌，守护仍在继续。</h2><p class="ch6-final-words">${esc(original.soul||'')}</p>${note('本关个人记录已保存，四方评价与四维数字画像已同步。')}${note(certReady()?'六卷与规定打坐均已完成，可进入摘箍仪式。':'卷六已完成；全部六卷与规定打坐齐备后，才可摘箍。')}${selfReminder}${actions(button('查看摘箍进度','openCertification()',true)+button('返回六境地图',"home()"))}<details class="ch6-dossier"><summary>回顾画卷 · 我的原答与参考思路</summary>${global.DaoanQualification.review(original.qualification)}<h3>独立首判原答</h3>${Object.values(original.meditation?.notes||{}).map(v=>`<p>${esc(v)}</p>`).join('')}<h3>随关问题原答</h3>${(pack.questionChains||[]).map(chain=>`<article><h3>${esc(chain.title)}</h3>${chain.questions.map(q=>`<p>${esc(q.text)}</p><p>${esc(original.chainAnswers?.[q.id]||'')}</p>`).join('')}</article>`).join('')}<h3>听证原答</h3>${(original.hearings||[]).map(h=>`<p>${esc(h.role)}：${esc(h.claim)}；证据：${esc(h.evidence)}；条款：${esc(h.clause)}</p>`).join('')}<h3>个人裁决</h3>${pack.measures.map(m=>`<p>${esc(m.title)} ${esc(categoryTitle(original.verdicts?.[m.id]))} · ${esc(original.verdicts?.[m.id]?.band||'')}：${esc(original.verdicts?.[m.id]?.reason||'')}</p>`).join('')}<h3>本次资料来源与缺项</h3>${sourceDetails()}<h3>参考思路与资料边界</h3>${pack.review.map(([title,text])=>`<article><h3>${esc(title)}</h3><p>${esc(text)}</p></article>`).join('')}</details></div>`;}
  function readonlyMeditationView(){
    const original=game.submission?.process||game;
    const notes=original.meditation?.notes||{};
    const sealedTime=original.meditation?.sealed?new Date(original.meditation.sealed).toLocaleString('zh-CN'):'';
    const profile=getMeditationProfile();
    return `<section class="ui-readonly-meditation-card" aria-label="卷六 · 独立首判只读回看">
      <div class="ui-readonly-meditation-head">
        <h2>二 · 无 AI 独立首判（只读回看）</h2>
        <span class="ui-badge ui-badge-jade">${sealedTime?'已于 '+esc(sealedTime)+' 火漆封签':'已封签 · 禁字已解'}</span>
      </div>
      ${profile.questions.map(q=>`<div class="ui-readonly-meditation-q"><label>${esc(q.label)}</label><textarea readonly>${esc(notes[q.key]||'（原提交未记录）')}</textarea></div>`).join('')}
      <div class="ch6-actions">
        ${button('查看四色取证 →',"go('evidence')",false)}
        ${button('返回呈卷页 →',"go('soul')",true)}
      </div>
    </section>`;
  }
  function renderProject(){
    if(!loaded)return;
    const requested=global.state.projTab;
    const keepActiveSoulWrite=!inspectReceipt&&!game.submittedId&&game.step==='soul'&&!!game.solemn?.completed&&global.state.noAiMode==='ch6_soul_write'&&(!requested||requested==='brief');
    const step=inspectReceipt?'soul':game.submittedId?(canOpen(requested)?requested:'soul'):lockedStep()||(keepActiveSoulWrite?'soul':(canOpen(requested)?requested:!global.DaoanQualification.canEnter(6)&&requested!=='brief'?'qual':canOpen(game.step)?game.step:'brief'));
    game.step=step;global.state.projTab=step;syncProgress();
    if(legacySolemnPendingNotice&&step==='soul'&&!game.submittedId&&!game.solemn.completed&&!game.solemn.started)notifyLegacySolemnReset();
    document.getElementById('projMuralBg').style.backgroundImage=`url('assets/ch6-scene-bg.jpg')`;
    document.getElementById('projVolSeal').textContent='卷六';document.getElementById('projTitle').textContent='审患护安 · 华村立交审计';
    document.getElementById('projMeta').textContent=`${global.D.course.className} · ${global.D.student.name} · 个人独立审计 · ${pack.source?'华村立交案例材料已载入':'历史演示资料'}`;
    const body=document.getElementById('projBody');
    if(step==='meditate'&&!inspectReceipt&&!game.submittedId){
      if(!frame){frame=global.DaoanMeditationStage.create(6);frame.addEventListener('load',()=>{frameReady=true;const p=global.DaoanChapterPack.getState();pause(!!p.curtainOpen||!!p.activeTool);});}
      if(frame.parentElement!==body)body.replaceChildren(frame);
    }else{if(frame?.isConnected){frame.remove();frame=null;frameReady=false;}
      if(!loadError && step === 'brief' && global.DaoanRitual?.isMissionUnfurling?.(body)){
        const ctaLabel = game.submittedId ? '查看已封存裁决' : !global.DaoanQualification.canEnter(6) && !inspecting ? '启卷入关 · 进入资质门槛' : game.accepted ? '继续独立审计' : '启卷入关 · 步入独立首判';
        global.DaoanRitual.patchMissionCta(body, ctaLabel);
        global.updateChrome();
        return;
      }
      const isScrollStep = step === 'brief' || step === 'qual' || (step === 'soul' && !game.solemn.completed && !game.submittedId && !inspectReceipt);
      const showReadonlyBar = !!(loaded && !loadError && game.submittedId && step !== 'soul');
      global.DaoanChapterPack?.setReadonlyBar?.(showReadonlyBar, { onReturn: () => global.DaoanCh6.go('soul') });
      const stepStrip=loaded&&!loadError&&!isScrollStep&&!game.submittedId&&!(step==='soul'&&!game.solemn.completed)
        ? global.DaoanClarity?.renderStepLeadHtml(STEP_LEADS[step]) || '' : '';
      const curGaps=!game.submittedId&&!inspectReceipt?stepMissingItems(step):[];
      const gapPanel=curGaps.length&&global.DaoanClarity?.renderMissingPanelHtml
        ? global.DaoanClarity.renderMissingPanelHtml(curGaps,{heading:`本步尚缺 ${curGaps.length} 项未完成`})
        : '';
      const contentHtml = loadError?note(esc(loadError)):(game.submittedId||inspectReceipt)&&step==='soul'?receipt():({brief,qual:()=>global.DaoanQualification.render(6),meditate:readonlyMeditationView,evidence,standards,hearing,verdict,soul})[step]();
      stopVigilFx();
      const showVigilFx = !loadError && step === 'soul' && !game.submittedId && !inspectReceipt;
      const vigilCanvasHtml = showVigilFx ? '<canvas class="ch6-vigil-fx" aria-hidden="true"></canvas>' : '';
      body.innerHTML=`<div class="ch6-stage ch6-stage--${step}${(game.submittedId||inspectReceipt)&&step==='soul'?' ch6-stage--completed':step==='soul'&&!game.solemn.completed?' ch6-stage--solemn':''}">${vigilCanvasHtml}${isScrollStep ? contentHtml : `<div class="ch-stage-inner">${stepStrip}${contentHtml}</div>`}</div>`;
      if (gapPanel) {
        const actionRow = Array.from(body.querySelectorAll('.ch6-actions')).at(-1);
        actionRow?.classList.add('chapter-submit-actions');
        (actionRow || body.firstElementChild).insertAdjacentHTML('beforeend', gapPanel);
      }
      body.querySelectorAll('[data-ux-locate-step]').forEach(el=>el.addEventListener('click',()=>locateMissing(el.getAttribute('data-ux-locate-step'),el.getAttribute('data-ux-locate-sel'),el.getAttribute('data-ux-locate-extra'))));
      if (showVigilFx) {
        const fxCanvas = body.querySelector('.ch6-vigil-fx');
        if (fxCanvas) startVigilFx(fxCanvas, !game.solemn.completed ? (game.solemn.started ? 'running' : 'idle') : 'scroll');
      }
    }
    if(game.submittedId&&step!=='qual'&&step!=='soul')applyReadonlyReview(body);
    if(inspecting){
      body.querySelector('button[onclick="DaoanCh6.complete()"]')?.setAttribute('disabled','');
    }
    global.updateChrome();
    const shell=global.DaoanChapterPack.getState();
    pause(!shell.active||!!shell.curtainOpen||!!shell.activeTool);
    startTicker();
  }
  function applyReadonlyReview(body){
    body.querySelectorAll('textarea').forEach(el=>{el.readOnly=true;});
    body.querySelectorAll('input,select').forEach(el=>{el.disabled=true;});
    body.querySelectorAll('[draggable]').forEach(el=>{el.draggable=false;});
    body.querySelectorAll('button[onclick]').forEach(el=>{
      const action=el.getAttribute('onclick');
      if(/^DaoanCh6\.(go|selectPacket|selectEvidencePlate|openPlateZoom|copyStandardsPrompt|selectRound|selectMeasure|openCertification|home|downloadPreviousDrafts|startFromMission)\(/.test(action)){
        const target=action.match(/^DaoanCh6\.go\('([^']+)'/);
        if(target)el.disabled=!canOpen(target[1]);
      }else el.disabled=true;
    });
  }
  function continueAfterQualification(){
    if(!loaded||saving||loadError){global.toast('卷六案卷暂不可用',loadError||'请稍候再继续。');return;}
    if(!global.DaoanQualification.canEnter(6)&&!inspecting){go('qual');return;}
    if(game.submittedId){go('meditate');return;}
    if(!game.accepted){global.DaoanCh6.accept();return;}
    const lock=lockedStep();
    go(lock||(game.meditation.sealed?'evidence':'meditate'));
  }
  /* ==================== ux20 60fps 活态香烟 / 摇曳烛火 / 暖金余烬 / 远山微岚 Canvas 氛围系统 ==================== */
  const VIGIL_IMG_W = 1344, VIGIL_IMG_H = 756;
  // 与 platform-v2/assets/ch6-solemn-bg.jpg 精确对齐的 24 支守安素烛、2 座石灯笼与 3 炷清香坐标
  const VIGIL_CANDLES = [
    { nx: 0.305, ny: 0.619, w: 9.2,  h: 27, tilt: -0.02,  floor: false },
    { nx: 0.318, ny: 0.620, w: 7.8,  h: 18, tilt:  0.03,  floor: false },
    { nx: 0.681, ny: 0.620, w: 8.2,  h: 20, tilt: -0.025, floor: false },
    { nx: 0.693, ny: 0.619, w: 9.4,  h: 31, tilt:  0.02,  floor: false },
    { nx: 0.136, ny: 0.647, w: 10.2, h: 33, tilt: -0.02,  floor: false },
    { nx: 0.147, ny: 0.648, w: 8.2,  h: 19, tilt:  0.03,  floor: false },
    { nx: 0.852, ny: 0.648, w: 8.0,  h: 16, tilt: -0.03,  floor: false },
    { nx: 0.863, ny: 0.647, w: 10.0, h: 29, tilt:  0.02,  floor: false },
    { nx: 0.056, ny: 0.710, w: 13.0, h: 38, tilt: -0.018, floor: false },
    { nx: 0.070, ny: 0.712, w: 10.5, h: 24, tilt:  0.022, floor: false },
    { nx: 0.930, ny: 0.712, w: 10.8, h: 27, tilt: -0.022, floor: false },
    { nx: 0.944, ny: 0.710, w: 13.2, h: 42, tilt:  0.018, floor: false },
    { nx: 0.449, ny: 0.766, w: 9.0,  h: 24, tilt: -0.015, floor: false },
    { nx: 0.553, ny: 0.766, w: 9.0,  h: 21, tilt:  0.015, floor: false },
    { nx: 0.366, ny: 0.878, w: 13.0, h: 41, tilt: -0.015, floor: true  },
    { nx: 0.384, ny: 0.889, w: 11.0, h: 26, tilt:  0.022, floor: true  },
    { nx: 0.398, ny: 0.871, w: 9.5,  h: 19, tilt: -0.012, floor: true  },
    { nx: 0.602, ny: 0.874, w: 9.6,  h: 21, tilt:  0.015, floor: true  },
    { nx: 0.616, ny: 0.890, w: 11.8, h: 31, tilt: -0.020, floor: true  },
    { nx: 0.634, ny: 0.876, w: 13.0, h: 44, tilt:  0.014, floor: true  },
    { nx: 0.256, ny: 0.829, w: 11.2, h: 32, tilt: -0.018, floor: true  },
    { nx: 0.271, ny: 0.836, w: 9.2,  h: 20, tilt:  0.024, floor: true  },
    { nx: 0.728, ny: 0.834, w: 9.4,  h: 22, tilt: -0.022, floor: true  },
    { nx: 0.744, ny: 0.826, w: 11.4, h: 35, tilt:  0.018, floor: true  }
  ];
  const VIGIL_LANTERNS = [
    { nx: 0.194, ny: 0.593 },
    { nx: 0.805, ny: 0.593 }
  ];
  const VIGIL_INCENSE = [
    { nx: 0.4922, ny: 0.598 },
    { nx: 0.5000, ny: 0.591 },
    { nx: 0.5074, ny: 0.599 }
  ];

  let vigilFx = {
    rafId: 0, ro: null, active: false, frames: 0, mode: 'idle',
    intensity: 0.85, targetIntensity: 0.85, reducedMotion: false,
    canvas: null, smokeCount: 0, emberCount: 0
  };

  function stopVigilFx(){
    if(vigilFx.rafId){ cancelAnimationFrame(vigilFx.rafId); vigilFx.rafId = 0; }
    if(vigilFx.ro){ try{ vigilFx.ro.disconnect(); }catch{} vigilFx.ro = null; }
    if(vigilFx.canvas){ vigilFx.canvas.dataset.fxActive = '0'; }
    vigilFx.active = false;
    vigilFx.canvas = null;
  }

  function startVigilFx(canvas, mode){
    stopVigilFx();
    const ctx = canvas.getContext('2d');
    if(!ctx) return;
    const reduced = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const baseTarget = mode === 'running' ? 1.28 : mode === 'scroll' ? 0.55 : 0.90;
    vigilFx = {
      rafId: 0, ro: null, active: !reduced, frames: 0, mode,
      intensity: baseTarget, targetIntensity: baseTarget, reducedMotion: reduced,
      canvas, smokeCount: 38, emberCount: 26
    };
    canvas.dataset.fxMode = mode;
    canvas.dataset.fxActive = reduced ? 'static' : '1';
    canvas.dataset.fxFrames = '0';

    let vw = 0, vh = 0, dpr = 1;
    function resize(){
      const rect = canvas.parentElement?.getBoundingClientRect();
      vw = Math.max(320, Math.round(rect?.width || global.innerWidth));
      vh = Math.max(320, Math.round(rect?.height || global.innerHeight));
      dpr = Math.min(global.devicePixelRatio || 1, 2);
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    if(typeof ResizeObserver === 'function' && canvas.parentElement){
      vigilFx.ro = new ResizeObserver(resize);
      vigilFx.ro.observe(canvas.parentElement);
    }

    // 预生成 38 团柔和水墨青烟粒子 + 26 粒细腻暖金余烬星火 + 3 道远山微岚
    const smokes = Array.from({ length: 38 }, (_, i) => {
      const stick = VIGIL_INCENSE[i % VIGIL_INCENSE.length];
      return {
        ox: stick.nx + (Math.random() - 0.5) * 0.010,
        oy: stick.ny + Math.random() * 0.010,
        age: Math.random(),
        speed: 0.075 + Math.random() * 0.065,
        r0: 10 + Math.random() * 9,
        r1: 62 + Math.random() * 52,
        drift: (Math.random() - 0.42) * 0.085,
        swayAmp: 14 + Math.random() * 24,
        swayFreq: 0.65 + Math.random() * 0.85,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.10 + Math.random() * 0.10
      };
    });

    const embers = Array.from({ length: 26 }, (_, i) => {
      const fromCauldron = i < 11;
      const srcCandle = VIGIL_CANDLES[i % VIGIL_CANDLES.length];
      return {
        nx: fromCauldron ? (0.475 + Math.random() * 0.05) : (srcCandle.nx + (Math.random() - 0.5) * 0.045),
        ny: fromCauldron ? (0.62 - Math.random() * 0.48) : (srcCandle.ny - 0.03 - Math.random() * 0.44),
        vy: 0.018 + Math.random() * 0.032,
        vx: (Math.random() - 0.45) * 0.008,
        sway: 0.006 + Math.random() * 0.014,
        freq: 0.8 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
        size: 0.85 + Math.random() * 1.15,
        warmth: Math.random()
      };
    });

    const mists = [
      { x: 0.18, y: 0.44, rx: 0.34, ry: 0.085, vx:  0.0045, a: 0.058 },
      { x: 0.72, y: 0.49, rx: 0.38, ry: 0.095, vx: -0.0038, a: 0.062 },
      { x: 0.46, y: 0.39, rx: 0.42, ry: 0.075, vx:  0.0028, a: 0.045 }
    ];

    const candlePhases = VIGIL_CANDLES.map((_, i) => ({
      p1: i * 1.37 + 0.4,
      p2: i * 2.91 + 1.1,
      f1: 3.2 + (i % 5) * 0.55,
      f2: 7.4 + (i % 4) * 1.15
    }));

    function drawFrame(tSec, dt){
      ctx.clearRect(0, 0, vw, vh);
      // 与 CSS `center bottom / cover` 严丝合缝的坐标映射
      const scale = Math.max(vw / VIGIL_IMG_W, vh / VIGIL_IMG_H);
      const drawW = VIGIL_IMG_W * scale;
      const drawH = VIGIL_IMG_H * scale;
      const offX = (vw - drawW) * 0.5;
      const offY = vh - drawH;
      const mx = nx => offX + nx * drawW;
      const my = ny => offY + ny * drawH;

      const desired = (!game.solemn.completed && game.solemn.started) ? 1.28 : (mode === 'scroll' ? 0.55 : 0.92);
      vigilFx.targetIntensity = desired;
      vigilFx.intensity += (desired - vigilFx.intensity) * Math.min(1, dt * 2.2);
      const K = vigilFx.intensity;
      const isScroll = mode === 'scroll';

      // 1) 远山微岚（柔和横向流云薄雾）
      ctx.save();
      mists.forEach(m => {
        m.x += m.vx * dt;
        if(m.x > 1.35) m.x = -0.35;
        if(m.x < -0.35) m.x = 1.35;
        const cx = m.x * vw, cy = my(m.y);
        const rx = m.rx * vw, ry = m.ry * drawH;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / Math.max(1, rx));
        const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
        g.addColorStop(0, `rgba(176, 198, 220, ${(m.a * (isScroll ? 0.65 : 1)).toFixed(3)})`);
        g.addColorStop(0.55, `rgba(154, 178, 204, ${(m.a * 0.42 * (isScroll ? 0.65 : 1)).toFixed(3)})`);
        g.addColorStop(1, 'rgba(130, 156, 186, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      });
      ctx.restore();

      // 2) 袅袅升腾的水墨青烟（3 道自然分岔丝绸感香缕 + 38 团柔和扩散烟岚）
      ctx.save();
      const ribbonBaseH = Math.min(vh * 0.54, drawH * 0.46) * (0.86 + K * 0.22);
      VIGIL_INCENSE.forEach((st, si) => {
        const bx = mx(st.nx), by = my(st.ny);
        const pts = [];
        const steps = 28;
        const spreadDir = si === 0 ? -1 : si === 2 ? 1 : 0.35;
        for(let s = 0; s <= steps; s++){
          const u = s / steps;
          const rise = u * ribbonBaseH;
          const curl = Math.sin(u * 6.4 - tSec * (1.18 + si * 0.16) + si * 2.2) * (6 + Math.pow(u, 1.15) * 44)
                     + Math.cos(u * 3.1 - tSec * 0.58 + si * 1.1) * (4 + u * 26)
                     + Math.pow(u, 1.35) * spreadDir * 38;
          pts.push([bx + curl * scale, by - rise]);
        }
        // 三层柔边叠画形成轻盈丝绸感水墨青烟（克制半透明、绝不生硬发白）
        const passes = [
          { w: 26 * scale, a: 0.042 * K },
          { w: 12 * scale, a: 0.072 * K },
          { w: 3.4 * scale, a: 0.105 * K }
        ];
        passes.forEach(p => {
          const grad = ctx.createLinearGradient(bx, by, bx, by - ribbonBaseH);
          grad.addColorStop(0,   `rgba(218, 228, 238, ${(p.a * 0.28).toFixed(3)})`);
          grad.addColorStop(0.14,`rgba(214, 226, 238, ${(p.a * 0.96).toFixed(3)})`);
          grad.addColorStop(0.46,`rgba(198, 214, 230, ${(p.a * 0.60).toFixed(3)})`);
          grad.addColorStop(0.80,`rgba(180, 200, 220, ${(p.a * 0.20).toFixed(3)})`);
          grad.addColorStop(1,   'rgba(168, 190, 214, 0)');
          ctx.strokeStyle = grad;
          ctx.lineWidth = p.w;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pts[0][1]);
          for(let j = 1; j < pts.length - 1; j++){
            const xc = (pts[j][0] + pts[j + 1][0]) * 0.5;
            const yc = (pts[j][1] + pts[j + 1][1]) * 0.5;
            ctx.quadraticCurveTo(pts[j][0], pts[j][1], xc, yc);
          }
          const last = pts[pts.length - 1];
          ctx.lineTo(last[0], last[1]);
          ctx.stroke();
        });
      });

      // 34 团柔和上升扩散烟岚
      smokes.forEach(p => {
        p.age += p.speed * dt * (0.85 + K * 0.25);
        if(p.age >= 1){
          p.age -= 1;
          const stick = VIGIL_INCENSE[Math.floor(Math.random() * VIGIL_INCENSE.length)];
          p.ox = stick.nx + (Math.random() - 0.5) * 0.008;
          p.oy = stick.ny + Math.random() * 0.010;
        }
        const u = p.age;
        const fade = Math.sin(u * Math.PI) * (1 - u * 0.25);
        const r = (p.r0 + (p.r1 - p.r0) * Math.pow(u, 0.82)) * scale;
        const sx = mx(p.ox + p.drift * u * u) + Math.sin(tSec * p.swayFreq + p.phase + u * 4.5) * p.swayAmp * u * scale;
        const sy = my(p.oy) - u * (ribbonBaseH * 1.08);
        const a = p.alpha * fade * K * (isScroll ? 0.55 : 1);
        if(a <= 0.003) return;
        const sg = ctx.createRadialGradient(sx, sy, r * 0.08, sx, sy, r);
        sg.addColorStop(0,   `rgba(218, 229, 240, ${(a * 0.95).toFixed(3)})`);
        sg.addColorStop(0.45,`rgba(196, 212, 228, ${(a * 0.48).toFixed(3)})`);
        sg.addColorStop(1,   'rgba(174, 194, 216, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
      });
      ctx.restore();

      // 3) 摇曳烛火、石灯暖光呼吸与青石湿面微澜反光（screen 混合，自然融入夜色）
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // 青铜香鼎炉心暖金呼吸光晕
      const cPulse = 0.88 + 0.12 * Math.sin(tSec * 2.4) + 0.06 * Math.sin(tSec * 5.7);
      const cauldronX = mx(0.500), cauldronY = my(0.625);
      const cR = 115 * scale * (0.9 + K * 0.22) * cPulse;
      const cHalo = ctx.createRadialGradient(cauldronX, cauldronY, 3, cauldronX, cauldronY, cR);
      cHalo.addColorStop(0,   `rgba(255, 222, 148, ${(0.34 * K * cPulse).toFixed(3)})`);
      cHalo.addColorStop(0.35,`rgba(244, 152, 62, ${(0.16 * K * cPulse).toFixed(3)})`);
      cHalo.addColorStop(1,   'rgba(210, 102, 24, 0)');
      ctx.fillStyle = cHalo;
      ctx.beginPath(); ctx.arc(cauldronX, cauldronY, cR, 0, Math.PI * 2); ctx.fill();

      // 石灯笼呼吸暖晕
      VIGIL_LANTERNS.forEach((l, li) => {
        const lx = mx(l.nx), ly = my(l.ny);
        const lp = 0.88 + 0.12 * Math.sin(tSec * 2.1 + li * 2.3) + 0.05 * Math.sin(tSec * 5.3 + li);
        const lr = 76 * scale * lp * (0.92 + K * 0.16);
        const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, lr);
        lg.addColorStop(0,   `rgba(255, 218, 138, ${(0.28 * K * lp).toFixed(3)})`);
        lg.addColorStop(0.42,`rgba(242, 148, 56, ${(0.12 * K * lp).toFixed(3)})`);
        lg.addColorStop(1,   'rgba(200, 96, 22, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(lx, ly, lr, 0, Math.PI * 2); ctx.fill();
      });

      // 24 支守安素烛的独立微颤火苗、呼吸暖晕与湿青石反光微澜
      VIGIL_CANDLES.forEach((c, ci) => {
        const ph = candlePhases[ci];
        const wave = Math.sin(tSec * ph.f1 + ph.p1) + 0.42 * Math.sin(tSec * ph.f2 + ph.p2);
        const flick = 0.86 + 0.14 * wave;
        const swayX = Math.sin(tSec * (ph.f1 * 0.65) + ph.p2) * 1.45 * scale;
        const baseX = mx(c.nx), baseY = my(c.ny);
        const tipX = baseX + Math.sin(c.tilt) * c.h * scale;
        const tipY = baseY - Math.cos(c.tilt) * c.h * scale;
        const fx = tipX + swayX * 0.5;
        const fy = tipY - 5.8 * scale;

        // 暖琥珀呼吸光晕
        const hr = (c.w * 3.4 + 20) * scale * (0.92 + K * 0.18) * flick;
        const hg = ctx.createRadialGradient(fx, fy, 1, fx, fy, hr);
        hg.addColorStop(0,   `rgba(255, 226, 156, ${(0.30 * K * flick).toFixed(3)})`);
        hg.addColorStop(0.36,`rgba(245, 156, 62, ${(0.13 * K * flick).toFixed(3)})`);
        hg.addColorStop(1,   'rgba(208, 98, 22, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.arc(fx, fy, hr, 0, Math.PI * 2); ctx.fill();

        // 精致摇曳泪滴火苗（克制写实、绝不卡通）
        const fH = (7.8 + c.w * 0.28) * scale * (0.92 + 0.10 * wave);
        const fW = (2.1 + c.w * 0.09) * scale;
        const fg = ctx.createRadialGradient(tipX, tipY - 3.6 * scale, 0.3, fx, tipY - 3.6 * scale - fH * 0.32, fH);
        fg.addColorStop(0,   `rgba(255, 253, 240, ${(0.82 * flick).toFixed(3)})`);
        fg.addColorStop(0.45,`rgba(255, 214, 124, ${(0.62 * flick).toFixed(3)})`);
        fg.addColorStop(1,   'rgba(242, 126, 36, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(tipX, tipY - 1.8 * scale);
        ctx.bezierCurveTo(tipX - fW, tipY - 3.0 * scale, fx - fW * 0.78, tipY - 2.6 * scale - fH * 0.65, fx + swayX * 0.55, tipY - 1.8 * scale - fH);
        ctx.bezierCurveTo(fx + fW * 0.78, tipY - 2.6 * scale - fH * 0.65, tipX + fW, tipY - 3.0 * scale, tipX, tipY - 1.8 * scale);
        ctx.fill();

        // 地面湿青石微澜暖光反射
        if(c.floor){
          const ry = baseY + 14 * scale;
          const rg = ctx.createRadialGradient(baseX, ry, 1, baseX, ry, 28 * scale);
          rg.addColorStop(0, `rgba(248, 174, 78, ${(0.14 * K * flick).toFixed(3)})`);
          rg.addColorStop(1, 'rgba(220, 124, 38, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath(); ctx.ellipse(baseX, ry, 24 * scale, 10 * scale, 0, 0, Math.PI * 2); ctx.fill();
        }
      });

      // 4) 缓缓漂浮的 26 粒暖金余烬星火 / 守安萤火
      embers.forEach(e => {
        e.ny -= e.vy * dt * (0.85 + K * 0.25);
        e.nx += (e.vx + Math.sin(tSec * e.freq + e.phase) * e.sway) * dt;
        if(e.ny < 0.06 || e.nx < 0.02 || e.nx > 0.98){
          const fromCauldron = Math.random() < 0.48;
          const src = VIGIL_CANDLES[Math.floor(Math.random() * VIGIL_CANDLES.length)];
          e.nx = fromCauldron ? (0.475 + Math.random() * 0.05) : (src.nx + (Math.random() - 0.5) * 0.03);
          e.ny = fromCauldron ? (0.615 + Math.random() * 0.02) : (src.ny - 0.035);
          e.phase = Math.random() * Math.PI * 2;
        }
        const ex = mx(e.nx), ey = my(e.ny);
        if(ex < -20 || ex > vw + 20 || ey < -20 || ey > vh + 20) return;
        const heightFade = Math.min(1, Math.max(0, (e.ny - 0.06) / 0.18)) * Math.min(1, Math.max(0, (0.88 - e.ny) / 0.12));
        const twinkle = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(tSec * (e.freq * 2.1) + e.phase));
        const alpha = Math.min(0.92, heightFade * twinkle * (0.68 + K * 0.24) * (isScroll ? 0.55 : 1));
        if(alpha <= 0.02) return;
        const r = e.size * scale * (0.85 + 0.25 * twinkle);
        const haloR = r * 3.1;
        const eg = ctx.createRadialGradient(ex, ey, 0.15, ex, ey, haloR);
        eg.addColorStop(0,    `rgba(255, 250, 232, ${alpha.toFixed(3)})`);
        eg.addColorStop(0.24, e.warmth > 0.45
          ? `rgba(255, 206, 118, ${(alpha * 0.68).toFixed(3)})`
          : `rgba(246, 152, 68, ${(alpha * 0.64).toFixed(3)})`);
        eg.addColorStop(0.62, `rgba(232, 128, 42, ${(alpha * 0.18).toFixed(3)})`);
        eg.addColorStop(1,    'rgba(232, 120, 36, 0)');
        ctx.fillStyle = eg;
        ctx.beginPath(); ctx.arc(ex, ey, haloR, 0, Math.PI * 2); ctx.fill();
      });

      ctx.restore();
    }

    if(reduced){
      drawFrame(4.2, 0.016);
      return;
    }

    let prevMs = performance.now();
    function tick(nowMs){
      if(!vigilFx.active || !canvas.isConnected || global.state.view !== 'project' || global.state.activeChapterId !== 6 || game.step !== 'soul'){
        stopVigilFx();
        return;
      }
      const dt = Math.min(0.05, Math.max(0.004, (nowMs - prevMs) / 1000));
      prevMs = nowMs;
      vigilFx.frames += 1;
      if(vigilFx.frames % 15 === 0) canvas.dataset.fxFrames = String(vigilFx.frames);
      drawFrame(nowMs / 1000, dt);
      vigilFx.rafId = requestAnimationFrame(tick);
    }
    vigilFx.rafId = requestAnimationFrame(tick);
  }

  function startTicker(){
    clearInterval(timer);
    timer=null;
    if(game.submittedId||paused||game.step!=='soul'||!game.solemn.started||game.solemn.completed)return;
    timer=setInterval(()=>{
      if(game.submittedId||global.state.view!=='project'||global.state.activeChapterId!==6||paused)return;
      const clock=document.querySelector('.ch6-solemn-time');if(!clock)return;
      const rawElapsed=solemnRawElapsedSec();
      const elapsed=Math.min(30,rawElapsed);
      const left=Math.max(0,Math.ceil(30-elapsed));
      clock.textContent=String(left).padStart(2,'0');
      const arc=document.querySelector('.ch6-solemn-arc');
      if(arc)arc.style.strokeDashoffset=(SOLEMN_CIRC*(1-elapsed/30)).toFixed(2);
      if(rawElapsed>=30.15){clearInterval(timer);timer=null;game.solemn.completed=true;event('solemn-completed','30秒已完成');syncServerSolemnLock('complete');remember();syncProgress();renderProject();}
    },120);
  }
  function pause(value){
    if(paused===!!value)return;
    paused=!!value;
    if(paused){
      closePlateZoom();
      stopVigilFx();
      clearInterval(timer);
      timer=null;
    }else{
      if(loaded&&game.step==='soul'&&!game.submittedId&&!inspectReceipt){
        const fxCanvas=document.querySelector('.ch6-vigil-fx');
        if(fxCanvas&&!vigilFx.active)startVigilFx(fxCanvas,!game.solemn.completed?(game.solemn.started?'running':'idle'):'scroll');
      }
    }
    if(frameReady&&frame?.isConnected){frame.inert=paused;frame.contentWindow.GuanlanStage?.pause(paused);}
    if(!game.submittedId&&game.solemn.started&&!game.solemn.completed){if(paused&&!game.solemn.pausedAt)game.solemn.pausedAt=Date.now();if(!paused&&game.solemn.pausedAt){game.solemn.started+=Date.now()-game.solemn.pausedAt;game.solemn.pausedAt=null;}remember();}
    if(!paused&&!game.submittedId)startTicker();
  }
  let sealingMeditation=false;
  async function commitMeditationSeal(saved){
    if(!writable()||game.meditation.sealed)return {ok:true,evicted:false};
    if(sealingMeditation)return {ok:false,message:'正在封签提交中，请稍候…'};
    let notes=structuredClone(saved?.notes||game.meditation.notes||{});
    let started=saved?.started||game.meditation.started||Date.now();
    let elapsed=Number.isFinite(Number(saved?.elapsedSeconds))
      ? Math.max(0,Math.floor(Number(saved.elapsedSeconds)))
      : Math.max(0,Math.floor((Date.now()-started)/1000));
    if(['what','why','reason'].some(k=>!String(notes[k]||'').trim())){
      global.toast('请完成独立首判三问','填写完整判断、依据与待查证据后再封签。');
      return {ok:false,message:'请完整填写三问后再封签。'};
    }
    const useCloud=!!(global.DaoanApi&&global.__DAOAN_AUTH__?.mode==='student'&&!global.DaoanReview?.active);
    // Keep sealed=null and save draft first so answers survive any server failure.
    game.meditation={v:3,scene:'sit',started,sealed:null,elapsedSeconds:elapsed,notes,skip:false};
    remember();
    let finalSealedAt=saved?.sealed||Date.now();
    if(useCloud){
      sealingMeditation=true;
      try{
        const sealRes=await store.completeMeditationSafe(6,{notes,elapsed_seconds:elapsed});
        const srvProg=sealRes?.progress||null;
        const srvMed=srvProg?.meditationData||{};
        if(srvProg?.meditationSealedAt){
          finalSealedAt=Date.parse(srvProg.meditationSealedAt)||finalSealedAt;
        }
        if(srvProg?.meditationStartedAt){
          started=Date.parse(srvProg.meditationStartedAt)||started;
        }
        if(Number.isFinite(Number(srvMed.serverElapsedSeconds))){
          elapsed=Number(srvMed.serverElapsedSeconds);
        }
        // P1-1: On alreadySealed (or authoritative server seal), server sealedNotes ALWAYS win!
        const srvSealedNotes=srvMed.sealedNotes||srvMed.notes;
        if(sealRes?.alreadySealed&&srvSealedNotes&&typeof srvSealedNotes==='object'){
          notes=structuredClone(srvSealedNotes);
        }
      }catch(err){
        sealingMeditation=false;
        // If server never started meditation, preserve notes, clear stale started flag so user can legitimately start No-AI session!
        if(err?.status===409&&err?.code==='MEDITATION_NOT_ACTIVE'&&err?.alreadySealed===false){
          game.meditation={v:3,scene:'sit',started:null,sealed:null,elapsedSeconds:0,notes,skip:false};
          remember();
        }
        syncProgress();global.updateChrome();
        global.toast('云端封签未完成',(err?.message||'服务端暂时不可用')+'，已保留你的作答，请先确认开始打坐后再重试。');
        return {ok:false,resetToStart:!!(err?.status===409&&err?.code==='MEDITATION_NOT_ACTIVE'&&err?.alreadySealed===false),message:err?.message||'云端封签未完成，已保留你的作答，请稍后重试。'};
      }
      sealingMeditation=false;
    }
    game.meditation={v:3,scene:'sit',started,sealed:finalSealedAt,elapsedSeconds:elapsed,notes,skip:false};
    syncProgress();remember();global.updateChrome();
    const evicted=!lockedStep()&&!!global.DaoanChapterAccess?.enforceMounted?.({reason:'recovery_done'});
    return {ok:true,evicted,startedAt:started,sealedAt:finalSealedAt,elapsedSeconds:elapsed,notes:structuredClone(notes)};
  }
  const meditationHost={
    loadForStage:()=>({...structuredClone(game.meditation),started:game.meditation.started||(game.meditation.sealed?game.meditation.sealed:null),v:3,scene:'sit',skip:false}),
    owner:()=>({name:global.D.student.name,className:global.D.course.className}),
    async startMeditation(){
      if(game.meditation.sealed||game.submittedId)return {ok:true,alreadySealed:true,sealedAt:game.meditation.sealed||Date.now(),startedAt:game.meditation.started||game.meditation.sealed||Date.now(),elapsedSeconds:game.meditation.elapsedSeconds??0,notes:structuredClone(game.meditation.notes||{})};
      const useCloud=!!(global.DaoanApi&&global.__DAOAN_AUTH__?.mode==='student'&&!global.DaoanReview?.active);
      let startedAt=game.meditation.started||Date.now();
      if(useCloud){
        try{
          const res=await store.startMeditationSafe(6);
          if(res.alreadySealed){
            const srvMed=res.progress?.meditationData||{};
            const srvNotes=srvMed.sealedNotes||srvMed.notes;
            const sealedMs=Date.parse(res.progress?.meditationSealedAt)||Date.now();
            const srvStarted=Date.parse(res.progress?.meditationStartedAt)||sealedMs;
            const srvElapsed=Number.isFinite(Number(srvMed.serverElapsedSeconds))?Number(srvMed.serverElapsedSeconds):0;
            game.accepted=true;
            game.meditation={
              v:3,scene:'sit',
              started:srvStarted,
              sealed:sealedMs,
              elapsedSeconds:srvElapsed,
              // P1-1: Server sealedNotes strictly win on alreadySealed!
              notes:srvNotes&&typeof srvNotes==='object'?structuredClone(srvNotes):structuredClone(game.meditation.notes||{}),
              skip:false
            };
            syncProgress();remember();global.updateChrome();
            return {ok:true,alreadySealed:true,sealedAt:sealedMs,startedAt:srvStarted,elapsedSeconds:srvElapsed,notes:structuredClone(game.meditation.notes)};
          }
          startedAt=Date.parse(res.progress?.meditationStartedAt)||startedAt;
        }catch(err){
          global.toast('云端启动打坐失败',(err?.message||'服务端暂时不可用')+'，请检查网络后重试。');
          return {ok:false,message:err?.message||'无法连接服务端启动打坐，请检查网络后重试。'};
        }
      }
      game.accepted=true;
      game.meditation={...game.meditation,v:3,scene:'sit',started:startedAt,sealed:null,skip:false};
      syncProgress();remember();global.updateChrome();
      return {ok:true,alreadySealed:false,startedAt};
    },
    completeSeal(candidate){
      return commitMeditationSeal(candidate);
    },
    persist(saved){
      if(!writable()||game.meditation.sealed)return true;
      const candidate={v:3,scene:'sit',started:saved.started,sealed:saved.sealed,elapsedSeconds:saved.elapsedSeconds,notes:structuredClone(saved.notes),skip:false};
      if(candidate.sealed&&(!candidate.started||['what','why','reason'].some(k=>!candidate.notes[k]?.trim())))candidate.sealed=null;
      if(candidate.sealed){
        const useCloud=!!(global.DaoanApi&&global.__DAOAN_AUTH__?.mode==='student'&&!global.DaoanReview?.active);
        if(useCloud){
          commitMeditationSeal(candidate);
          return true;
        }
      }
      game.meditation=candidate;
      syncProgress();remember();global.updateChrome();
      if(candidate.sealed&&!lockedStep()) global.DaoanChapterAccess?.enforceMounted?.({reason:'recovery_done'});
      return true;
    },
    receive(){syncProgress();global.updateChrome();},
    next(){if(global.DaoanChapterAccess?.enforceMounted?.({reason:'recovery_done'}))return;if(game.meditation.sealed)go('evidence');}
  };
  function getMeditationProfile(){return {tag:'卷六 · 个人独立审计首判',nextLabel:'步入个人四色取证',sealedNote:'独立首判已封签，可前往四色取证',questions:[{key:'what',label:'一 · 哪类路段或设施应优先排查？',placeholder:'结合华村立交事故背景，对K、F、G、L、I匝道提出个人排查优先级，并标明证据局限。'},{key:'why',label:'二 · 你的判断依据是什么？',placeholder:'区分作业背景、个人推断与尚待调查的现场资料。'},{key:'reason',label:'三 · 还缺哪些证据？',placeholder:'写下具体路段、预置街景、图纸、交通组成、事故台账与规范等待查内容。'}]};}
  function updateButtons(){
    const stdQReady=answersReady(['e1','e3']);
    document.querySelectorAll('.ch6-stage button[onclick]').forEach(b=>{
      const fn=b.getAttribute('onclick');
      const target=fn.match(/^DaoanCh6\.go\('([^']+)'\)/)?.[1];
      if(target)b.disabled=!canOpen(target);
      if(fn==='DaoanCh6.saveCitation()'||fn==='DaoanCh6.completeStandardsAndProceed()')b.disabled=!stdQReady;
      if(fn==='DaoanCh6.saveHearing()')b.disabled=!answerReady(({design:'e2',public:'m4'})[pack.rounds[game.hearingIndex].id]);
    });
    ['e1','e3'].forEach(qid=>{
      const badge=document.querySelector(`[data-std-qstate="${qid}"]`);
      if(badge){const ok=answerReady(qid);badge.classList.toggle('is-done',ok);badge.textContent=ok?'✓ 已填写':'待填写';}
    });
    const flow2=document.querySelector('[data-std-flow-step="2"]');
    if(flow2)flow2.classList.toggle('is-done',stdQReady);
    const stdStatus=document.getElementById('ch6StdStatusText');
    if(stdStatus&&!game.citations.length){
      stdStatus.textContent=stdQReady?'已就绪，点击按钮保存并进入听证':'待填写上方 2 道问题';
    }
    const missingPanel=document.querySelector('.ch6-stage [data-ux-missing-bar], .ch6-stage .ux-missing-inline');
    if(missingPanel&&!game.submittedId&&!inspectReceipt&&global.DaoanClarity?.renderMissingPanelHtml){
      const curGaps=stepMissingItems(game.step);
      if(!curGaps.length){missingPanel.remove();}
      else{
        const wrap=document.createElement('div');
        wrap.innerHTML=global.DaoanClarity.renderMissingPanelHtml(curGaps,{heading:`本步尚缺 ${curGaps.length} 项未完成`});
        const next=wrap.firstElementChild;
        if(next){
          next.querySelectorAll('[data-ux-locate-step]').forEach(el=>el.addEventListener('click',()=>locateMissing(el.getAttribute('data-ux-locate-step'),el.getAttribute('data-ux-locate-sel'),el.getAttribute('data-ux-locate-extra'))));
          missingPanel.replaceWith(next);
        }
      }
    }
    ['v1','v2','v3'].forEach(qid=>{
      const badge=document.querySelector(`[data-soul-qstate="${qid}"]`);
      if(badge){const ok=answerReady(qid);badge.classList.toggle('is-done',ok);badge.textContent=ok?'✓ 已填写':'待填写';}
    });
    const soulState=document.getElementById('ch6SoulTextState');
    if(soulState){const ok=!!game.soul.trim();soulState.classList.toggle('is-done',ok);soulState.textContent=ok?'✓ 已书写':'待书写';}
    const complete=document.querySelector('button[onclick="DaoanCh6.complete()"]');if(complete)complete.disabled=!canFinalSubmit()||saving||preview()||inspecting;
    global.DaoanChapterPack.update(getHeader());
  }
  async function complete(){
    if(!writable()||preview()||inspecting||!canOpen('soul')||!canFinalSubmit())return;
    saving=true;updateButtons();
    const process=structuredClone(game);delete process.submission;delete process.submittedId;delete process.submittedAt;delete process.previousDrafts;process.materialSnapshot=structuredClone(pack);process.qualification=global.DaoanQualification.snapshot(6);
    const record={id:'ch6-'+(global.DaoanApi?.uuid?global.DaoanApi.uuid():(Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10))),...store.identity(6),studentName:global.D.student.name,studentNo:global.D.student.studentNo,chapterTitle:'卷六 · 审患护安',submittedAt:new Date().toISOString(),files:[],submissionKind:'chapter-process',process,packageVersion:pack.version,assessmentMode:'teacher-review',viewedAt:null};
    try{await solemnSyncChain.catch(()=>{});await queue.catch(()=>{});await store.submit(record);game.submittedId=record.id;game.submittedAt=record.submittedAt;game.submission=record;saving=false;lastSyncedSolemnAction='';syncProgress();remember();renderProject();global.toast('个人裁决已封存','本关已完成，请顺手完成本卷 15% 自评。');global.DaoanOpenSelfEvalModal?.(6,record.id,{auto:true});}
    catch(err){
      saving=false;
      const missingList=Array.isArray(err?.data?.missing)?err.data.missing:[];
      if(err?.status===400&&err?.code==='CH6_INCOMPLETE_SUBMISSION'&&missingList.some(m=>String(m).includes('服务端尚未确认三十秒肃穆完成'))&&resetLegacyUnverifiedSolemn(true)){
        return;
      }
      updateButtons();
      global.toast('裁决尚未封存',err?.message||'记录仍保留在本页，请检查所有前置环节与浏览器存储后重试。');
    }
  }
  global.DaoanCh6={STEPS,init,go,startFromMission(){if(game.submittedId){go('soul');return;}if(!global.DaoanQualification.canEnter(6)&&!inspecting){go('qual');return;}if(!game.accepted){this.accept();return;}continueAfterQualification();},continueAfterQualification,renderProject,getHeader,meditationHost,getMeditationProfile,pause,getState:()=>structuredClone(game),
    isInspecting:()=>inspecting,
    inspectCompletion(){if(!inspecting)return;inspectReceipt=true;global.state.projTab='soul';renderProject();},
    clearPhantomMeditationLock(){
      if(game.submittedId||game.meditation.sealed)return;
      if(game.meditation.started){
        game.meditation.started=null;
        try{
          const cm=JSON.parse(localStore.getItem(clockKey())||'null');
          if(cm&&cm.meditation){cm.meditation.started=null;localStore.setItem(clockKey(),JSON.stringify(cm));}
        }catch{}
        remember();
      }
      if(global.state.noAiMode==='ch6_meditate'){
        global.state.noAiActive=false;
        global.state.noAiMode='jinzifa';
      }
      syncProgress();
    },
    accept(){if(!writable())return;if(!global.DaoanQualification.canEnter(6)&&!inspecting){go('qual');return;}if(global.state.noAiActive&&!global.state.noAiMode.startsWith('ch6_')){global.toast('另一独立环节尚未完成','请先完成当前打坐封签。');return;}game.accepted=true;event('accepted','个人审计令');remember();go(game.meditation.sealed?'evidence':'meditate');},
    selectPacket(id){if((!writable()&&!game.submittedId)||!canOpen('evidence')||!pack.packets.some(p=>p.id===id))return;game.packet=id;if(!game.submittedId)remember();renderProject();},
    selectEvidencePlate(idx){const plates=evidencePlates();if(!plates[idx])return;evidencePlateIdx=idx;renderProject();},
    openPlateZoom(){
      const plates=evidencePlates(),pl=plates[Math.max(0,Math.min(plates.length-1,evidencePlateIdx))];
      if(!pl)return;
      if(closeActiveLightbox){closeActiveLightbox();closeActiveLightbox=null;}
      document.getElementById('ch6PlateLightbox')?.remove();
      const overlay=document.createElement('div');
      overlay.id='ch6PlateLightbox';
      overlay.className='ch6-plate-lightbox';
      overlay.setAttribute('role','dialog');
      overlay.setAttribute('aria-modal','true');
      overlay.setAttribute('aria-label',pl.caption);
      overlay.innerHTML=`<div class="ch6-plate-lightbox-inner"><div class="ch6-plate-lightbox-head"><span>${esc(pl.caption)}</span><button type="button" class="ch6-plate-lightbox-close" aria-label="关闭放大图">关闭 ✕</button></div><img src="${esc(pl.src)}" alt="${esc(pl.caption)}"></div>`;
      const onKey=e=>{if(e.key==='Escape')close();};
      const close=()=>{overlay.remove();document.removeEventListener('keydown',onKey);if(closeActiveLightbox===close)closeActiveLightbox=null;};
      closeActiveLightbox=close;
      overlay.addEventListener('click',e=>{if(e.target===overlay||e.target.closest('.ch6-plate-lightbox-close'))close();});
      document.addEventListener('keydown',onKey);
      document.body.appendChild(overlay);
    },
    toggleCard(id,card,on){
      if(!writable()||!canOpen('evidence')||!pack.packets.find(p=>p.id===id)?.cards.some(c=>c.id===card))return;
      const value=game.evidence[id]??={cards:[],note:''};
      value.cards=on?[...new Set([...value.cards,card])]:value.cards.filter(c=>c!==card);
      delete value.savedAt;
      remember();
      const cardEl=document.querySelector(`[data-ch6-card="${card}"]`);
      if(cardEl){
        cardEl.classList.toggle('is-checked',!!on);
        const chk=cardEl.querySelector('.ch6-ev-check');if(chk)chk.textContent=on?'✓':'';
        const pill=cardEl.querySelector(`[data-ch6-card-pill="${card}"]`);if(pill)pill.textContent=on?'已勾选 ✓':'点击勾选';
      }
      const pkt=pack.packets.find(p=>p.id===id);
      const tot=pkt?pkt.cards.length:0;
      const badge=document.querySelector('[data-ch6-work-badge]');
      if(badge){badge.classList.remove('is-sealed');badge.textContent=`已勾选 ${value.cards.length} / ${tot}`;}
      const tabBadge=document.querySelector(`[data-ch6-tab-badge="${id}"]`);
      if(tabBadge)tabBadge.textContent=`${value.cards.length}/${tot}`;
      document.querySelector(`[data-ch6-tab="${id}"]`)?.classList.remove('is-sealed');
      updateButtons();
    },
    setEvidence(id,value){if(!writable()||!canOpen('evidence'))return;game.evidence[id]??={cards:[],note:''};game.evidence[id].note=value;delete game.evidence[id].savedAt;remember();},
    setChainAnswer(id,value){if(!writable()||!questionAllowed(id))return;game.chainAnswers??={};game.chainAnswers[id]=value;remember();updateButtons();},
    saveEvidence(id){if(!writable()||!canOpen('evidence'))return;const value=game.evidence[id];if(!value?.cards.length){global.toast('取证记录待补','选择至少一份材料后再封存本卷。');return;}value.savedAt=new Date().toISOString();event('evidence-saved',{packet:id,...structuredClone(value)});remember();renderProject();global.playSfx('playSeal');},
    saveCitation(){if(!writable()||!canOpen('standards')||!answersReady(['e1','e3']))return;game.citations.push({id:'external-'+(global.DaoanApi?.uuid?global.DaoanApi.uuid():(Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10))),title:'学习通国标查询 · 本人确认',source:'外部学习通国标查询智能体',version:'规范版本由学生在外部核对',number:'条号与原文由学生在外部核对',text:'学生确认已在外部学习通完成查询，本平台仅记录学习进度，不读取或核实外部操作与答复。',query:'',studyMode:'external-xuexitong',selfReported:true,isPlaceholder:true,savedAt:new Date().toISOString()});event('external-study-confirmed','本人确认在外部学习通使用国标查询智能体');syncProgress();remember();renderProject();global.toast('查规进度已记录','已保存两道随关问题与查规进度。');},
    completeStandardsAndProceed(){
      if(!writable()||!canOpen('standards')||!answersReady(['e1','e3']))return;
      if(!game.citations.length){
        game.citations.push({id:'external-'+(global.DaoanApi?.uuid?global.DaoanApi.uuid():(Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10))),title:'学习通国标查询 · 本人确认',source:'外部学习通国标查询智能体',version:'规范版本由学生在外部核对',number:'条号与原文由学生在外部核对',text:'学生确认已在外部学习通完成查询，本平台仅记录学习进度，不读取或核实外部操作与答复。',query:'',studyMode:'external-xuexitong',selfReported:true,isPlaceholder:true,savedAt:new Date().toISOString()});
        event('external-study-confirmed','本人确认在外部学习通使用国标查询智能体');
        syncProgress();remember();
      }
      global.toast('查规核验已完成','已保存作答并记录学习进度，进入三方听证。');
      go('hearing');
    },
    copyStandardsPrompt(){
      const done=()=>global.toast('已复制提问语','可直接粘贴到外部学习通「国标查询智能体」。');
      if(navigator.clipboard?.writeText){navigator.clipboard.writeText(STANDARDS_PROMPT).then(done).catch(()=>{const ta=document.createElement('textarea');ta.value=STANDARDS_PROMPT;ta.style.cssText='position:fixed;opacity:0';document.body.appendChild(ta);ta.select();try{document.execCommand('copy');}catch{}ta.remove();done();});}
      else{const ta=document.createElement('textarea');ta.value=STANDARDS_PROMPT;ta.style.cssText='position:fixed;opacity:0';document.body.appendChild(ta);ta.select();try{document.execCommand('copy');}catch{}ta.remove();done();}
    },
    selectRound(i){if((!writable()&&!game.submittedId)||!canOpen('hearing')||!pack.rounds[i])return;if(!game.submittedId)game.hearingDrafts[game.hearingIndex]=structuredClone(game.hearingDraft);game.hearingIndex=i;game.hearingDraft=structuredClone(game.hearingDrafts[i]||{claim:'',evidence:'',clause:''});if(!game.submittedId)remember();renderProject();},
    setHearing(key,v){if(!writable()||!canOpen('hearing')||!['claim','evidence','clause'].includes(key))return;game.hearingDraft[key]=v;remember();},
    saveHearing(){if(!writable()||!canOpen('hearing'))return;const r=pack.rounds[game.hearingIndex],qid={design:'e2',public:'m4'}[r.id],answer=game.chainAnswers?.[qid]?.trim();if(!answer)return;if(game.hearings.some(h=>h.id===r.id))return;game.hearings.push({...r,claim:answer,evidence:Object.values(game.evidence).flatMap(e=>e.cards||[]).join(' / '),clause:game.citations.map(c=>c.id).join(' / '),savedAt:new Date().toISOString()});event('hearing-saved',r.id);remember();renderProject();},
    startSolemn(){if(game.submittedId||!writable()||game.step!=='soul'||!canOpen('soul')||game.solemn.started||game.solemn.completed)return;global.playSfx?.('playSeal');game.solemn.started=Date.now();event('solemn-started','铸安魂 · 30秒');syncServerSolemnLock('start');syncProgress();remember();renderProject();},
    selectMeasure(id){if((!writable()&&!game.submittedId)||!canOpen('verdict')||!pack.measures.some(m=>m.id===id))return;game.selectedMeasure=id;if(!game.submittedId)remember();renderProject();},
    setBand(id,band){if(!writable()||!canOpen('verdict')||!pack.measures.some(m=>m.id===id)||!pack.bands.some(b=>b[0]===band))return;game.verdicts[id]??={band:'',reason:''};game.verdicts[id].band=band;event('band-selected',{measure:id,band});remember();renderProject();},
    dropVerdict(e,band){const id=e.dataTransfer.getData('text/plain');this.setBand(id,band);},
    setVerdictReason(id,v){if(!writable()||!canOpen('verdict')||!pack.measures.some(m=>m.id===id))return;game.verdicts[id]??={band:'',reason:''};game.verdicts[id].reason=v;remember();updateButtons();},
    setCategory(id,v){if(!writable()||!canOpen('verdict')||!pack.measures.some(m=>m.id===id)||!pack.auditElements?.some(a=>a.id===v))return;game.verdicts[id]??={band:'',reason:''};game.verdicts[id].category=v;remember();renderProject();},
    downloadPreviousDrafts(){if(inspecting||!game.previousDrafts?.length)return;const url=URL.createObjectURL(new Blob([JSON.stringify(game.previousDrafts,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='卷六旧资料草稿存档.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},
    setSoul(v){if(!writable()||!canOpen('soul')||!game.solemn.completed)return;game.soul=v;remember();updateButtons();},complete,
    routeAi(){if(!global.DaoanQualification.guard(6))return;if(isAiSealed())return global.toast('独立环节进行中','当前独立首判、肃穆或《生命判决书》书写期间 AI 法器已封缄。');const step=canOpen('hearing')?'hearing':'standards';if(canOpen(step))global.openProject(6,step);else global.toast('个人取证尚未完成','先封存独立首判与四色取证，再查规入席。');},
    renderTool(id,host){if(id==='faqi'&&!global.DaoanQualification.passed(6)){host.innerHTML=global.DaoanQualification.render(6);return;}const title={faqi:'老猴子契约 · 卷六',cailiao:'个人四色材料匣',zhuangbei:'条款查证卷'}[id];const body=document.createElement('div');body.className='ch6-tool';body.innerHTML=`<h2>${title}</h2><p>${pack.source?'已载入华村立交教学PPT和四层Word工作单；审计报告、设计说明及现场原始数据尚缺。':'当前查看历史演示资料。'}听证角色使用离线教学脚本，个人结论由你作出。</p>${id==='cailiao'?pack.packets.map(p=>`<article><h3>${esc(p.symbol)} · ${esc(p.label)}</h3>${p.cards.map(c=>`<p><strong>${esc(c.id)} · ${esc(c.title)}</strong>：${esc(c.text)}</p>${c.missing?`<p class="ch6-material-gap">待补充：${esc(c.missing)}</p>`:''}`).join('')}</article>`).join(''):id==='zhuangbei'?pack.clauses.map(c=>`<p>${esc(c.source)} · ${esc(c.version)} · ${esc(c.number)}</p><p>${esc(c.text)}</p>`).join(''):'<p>由本人依次完成多专业审查，不分组。打坐首判与铸安魂（30秒肃穆及独立结语）期间封禁AI。</p>'}${sourceDetails()}<button class="brush-ink-btn" onclick="openProject(6,'${id==='cailiao'?'evidence':id==='zhuangbei'?'standards':canOpen('hearing')?'hearing':'standards'}')">返回关内${id==='cailiao'?'取证':'查证与听证'}</button>`;host.append(body);},
    openCertification(){closePlateZoom();global.state.xiuyangTab='cert';global.openView('xiuyang');},home(){closePlateZoom();global.openView('home');},
    pauseSoulWriteAndOpen(targetStep='verdict'){
      if(!loaded)return;
      if(!game.submittedId&&!inspecting&&game.solemn?.completed){
        syncServerSolemnLock('pause_write');
      }
      const next=canOpen(targetStep)?targetStep:(canOpen('evidence')?'evidence':'brief');
      game.step=next;
      global.openProject(6,next);
    },
    syncSound(){frame?.contentWindow.GuanlanStage?.sound();},resumeStep:()=>lockedStep()||game.step,canFinalSubmit,
    getVigilFxState:()=>({active:vigilFx.active,frames:vigilFx.frames,mode:vigilFx.mode,intensity:Number(vigilFx.intensity.toFixed(2)),reducedMotion:vigilFx.reducedMotion,smokeCount:vigilFx.smokeCount,emberCount:vigilFx.emberCount,candleCount:VIGIL_CANDLES.length})
  };
  global.addEventListener('pagehide',()=>{stopVigilFx();if(closeActiveLightbox){closeActiveLightbox();closeActiveLightbox=null;}if(loaded)remember();});
})(window);
