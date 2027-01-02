/* Shared five-question qualification (Scheme A unified across all 6 chapters). */
(function(global){
  'use strict';
  const data=global.DAOAN_QUALIFICATION_DATA,store=global.DaoanSubmissions,esc=store.escape;
  const ids=[2,4,6],records={},queues={},views={};
  const view=id=>views[id]??={index:0,unfurl:true,retaking:false,returnStep:''};
  let loaded=false;
  const fresh=()=>({version:data.version,answers:{},attempts:[],passed:false,bypassed:false,wrongIndices:[],lastScore:null});
  const inspecting=id=>id===6&&global.DaoanCh6?.isInspecting();
  const questions=id=>data.chapters[id].questions;
  const score=(id,answers)=>questions(id).filter(q=>answers[q.id]===q.answer).length;
  const complete=(id,answers)=>questions(id).every(q=>Number.isInteger(answers[q.id])&&answers[q.id]>=0&&answers[q.id]<q.options.length);
  const isStudentBackend=()=>!!(global.DaoanApi&&global.__DAOAN_AUTH__?.mode==='student'&&!global.DaoanReview?.active);
  const isStaleLocal=id=>!!(loaded&&isStudentBackend()&&records[id]?.staleLocalGate&&records[id]?.gateAuthoritySource!=='server_gate_submit_v2');
  const isChapterSubmitted=id=>id===2?!!global.DaoanCh2?.getState?.()?.submittedId:id===4?!!global.DaoanCh4?.getState?.()?.submittedId:id===6?!!global.DaoanCh6?.getState?.()?.submittedId:false;
  const stepLabel=(id,step)=>{
    const steps=id===2?global.DaoanCh2?.STEPS:id===4?global.DaoanCh4?.STEPS:id===6?global.DaoanCh6?.STEPS:[];
    return (steps||[]).find(s=>s[0]===step)?.[1]||'刚才环节';
  };
  const hasSubmitted=id=>{
    if(!loaded||records[id]?.version!==data.version)return false;
    if(isStudentBackend()){
      if(records[id]?.gateAuthoritySource==='server_gate_submit_v2')return true;
      if(store?.hasServerAuthoritativeGate?.(id))return true;
      return false;
    }
    return Array.isArray(records[id]?.attempts)&&records[id].attempts.some(a=>complete(id,a.answers));
  };
  const passed=id=>{
    if(!loaded||records[id]?.version!==data.version)return false;
    if(isStudentBackend()){
      if(records[id]?.gateAuthoritySource==='server_gate_submit_v2')return !!records[id]?.passed;
      if(store?.hasServerAuthoritativeGate?.(id))return !!(store.getServerChapterProgress?.(id)?.gatePassed);
      if(records[id]?.staleLocalGate)return false;
    }
    return records[id].attempts.some(a=>complete(id,a.answers)&&score(id,a.answers)>=3);
  };
  const bypassed=id=>!passed(id)&&hasSubmitted(id)&&!!records[id]?.bypassed;
  const canEnter=id=>!!(global.DaoanReview?.active||inspecting(id)||passed(id)||bypassed(id));
  const lastAttempt=id=>records[id]?.attempts?.at(-1)||null;
  const answersDirtySinceSubmit=id=>{
    const last=lastAttempt(id);
    if(!last||!last.answers)return true;
    const merged={...last.answers,...(records[id]?.answers||{})};
    return questions(id).some(q=>merged[q.id]!==last.answers[q.id]);
  };
  const computeWrongIndices=(id,ansObj)=>questions(id).flatMap((q,i)=>ansObj?.[q.id]!==q.answer?[i]:[]);
  const sync=id=>{if(!ids.includes(id))return;const ch=global.getChapter?.(id);if(ch){ch.noQualRequired=false;ch.qualPassed=!!passed(id);ch.gateBypassed=!!bypassed(id);}};
  const snapshot=id=>structuredClone({...records[id],source:data.source,sourceSha256:data.sha256,questions:questions(id),passed:!!passed(id),bypassed:!!bypassed(id)});
  async function init(){
    await Promise.all(ids.map(async id=>{
      records[id]=fresh();
      try{
        const saved=await store.getDraft('qualification-'+id);
        if(saved?.data?.version===data.version){
          records[id]={...fresh(),...saved.data,busy:false};
          const last=records[id].attempts?.at(-1);
          if(last?.answers&&(!records[id].answers||!Object.keys(records[id].answers).length)){
            records[id].answers=structuredClone(last.answers);
          }
          if(last&&!Number.isFinite(Number(records[id].lastScore)))records[id].lastScore=last.score;
          if(last&&!records[id].passed&&(!Array.isArray(records[id].wrongIndices)||!records[id].wrongIndices.length)){
            records[id].wrongIndices=computeWrongIndices(id,last.answers||{});
          }
        }
      }catch{records[id].error='测试记录暂时无法读取，请检查浏览器存储后刷新。';}
    }));
    loaded=true;ids.forEach(sync);
  }
  function refresh(id){
    sync(id);
    if(global.state?.view==='project'&&global.state.activeChapterId===id)global.renderProject();
    global.updateChrome?.();
    global.DaoanMonkeyAgent?.notifyLockChange?.();
  }
  function remember(id){
    if(inspecting(id))return Promise.resolve();
    const value=structuredClone(records[id]);
    const write=(queues[id]||Promise.resolve()).catch(()=>{}).then(()=>store.putDraft(value,'qualification-'+id));
    queues[id]=write;
    return write;
  }
  function enter(id,fromStep){
    const ui=view(id);
    const cur=fromStep||(global.state?.view==='project'&&global.state.activeChapterId===id?global.state.projTab:'');
    if(cur&&!['brief','qual','qualify'].includes(cur))ui.returnStep=cur;
    const r=records[id];
    if(r&&!passed(id)&&Array.isArray(r.wrongIndices)&&r.wrongIndices.length)ui.index=r.wrongIndices[0];
    global.openProject(id,id===4?'qualify':'qual');
  }
  function guard(id){
    if(!ids.includes(id)||passed(id))return true;
    global.toast('老猴子铜锁中 · 资质未启','完成本关 5 题门槛并答对 ≥ 3 题即启老猴子（每题 2 分，满分 10 分）。');
    enter(id);return false;
  }
  function enterChapter(id,targetStep){
    if(targetStep&&!['brief','qual','qualify'].includes(targetStep)){
      if(id===2)global.DaoanCh2.go(targetStep);
      else if(id===4)global.DaoanCh4.go(targetStep);
      else global.DaoanCh6.go(targetStep);
      return;
    }
    if(id===2)global.DaoanCh2.accept();
    else if(id===4)global.DaoanCh4.continueAfterQualification();
    else global.DaoanCh6.continueAfterQualification();
  }
  function sealedQualificationFor(id){
    if(!isChapterSubmitted(id))return null;
    const st=id===2?global.DaoanCh2?.getState?.():id===4?global.DaoanCh4?.getState?.():id===6?global.DaoanCh6?.getState?.():null;
    const q=st?.submission?.process?.qualification;
    return q&&typeof q==='object'?q:null;
  }
  function render(id){
    if(!loaded)return '<p class="ch2-note">正在读取门槛测试…</p>';
    const isSealed=isChapterSubmitted(id);
    const sealedQ=sealedQualificationFor(id);
    // P1-3: Archived chapter MUST 100% isolate from live ChapterProgress (records[id], passed(id), hasSubmitted(id), lastAttempt(id), bypassed(id))!
    const r=isSealed?(sealedQ?{...fresh(),...sealedQ}:fresh()):records[id];
    const ok=isSealed?!!(sealedQ&&r.passed):passed(id);
    const submitted=isSealed
      ? !!(sealedQ&&((Array.isArray(r.attempts)&&r.attempts.length>0)||r.lastScore!=null||(r.answers&&Object.keys(r.answers).length>0)))
      : hasSubmitted(id);
    const last=isSealed?(Array.isArray(r.attempts)?r.attempts.at(-1)||null:null):(r.attempts?.at(-1)||lastAttempt(id));
    const isBypassed=isSealed?!!(sealedQ&&!ok):bypassed(id);
    const ui=view(id);
    const rawAns=isSealed
      ? ((last?.answers&&Object.keys(last.answers).length)?last.answers:(r.answers||{}))
      : ((r.answers&&Object.keys(r.answers).length)?{...(last?.answers||{}),...r.answers}:(last?.answers||{}));
    const answers=Object.fromEntries(questions(id).flatMap((q,i)=>Number.isInteger(rawAns[q.id])?[[i,'ABCD'[rawAns[q.id]]]]:[]));
    const bankHints=global.DAOAN_GATE_QUIZ_BANK?.getChapter?.(id)?.questions||[];
    const bank=questions(id).map((q,i)=>({
      index:i+1,
      stem:q.title,
      options:q.options.map((text,j)=>({key:'ABCD'[j],text})),
      answer:'ABCD'[q.answer],
      explanation:q.why,
      hint:bankHints[i]?.hint||'请结合题干关键词与教材/规范要点再审视各选项差异。'
    }));
    const lastScore=Number.isFinite(Number(r.lastScore))?Number(r.lastScore):(last?last.score:null);
    const lastSubMap=last?.answers?Object.fromEntries(questions(id).flatMap((q,i)=>Number.isInteger(last.answers[q.id])?[[i,'ABCD'[last.answers[q.id]]]]:[])):null;
    const wrongIndices=submitted?(Array.isArray(r.wrongIndices)&&r.wrongIndices.length?r.wrongIndices:computeWrongIndices(id,last?.answers||rawAns)):[];
    const retStep=ui.returnStep&&!['brief','qual','qualify'].includes(ui.returnStep)?ui.returnStep:'';
    const resultNote=r.error||'';
    let html=global.DaoanGateScrollView.render({
      questions:bank,
      passed:ok,
      readonly:isSealed,
      missingArchiveGate:isSealed&&!sealedQ,
      retaking:!isSealed&&ok&&!!ui.retaking,
      allowRetakeForHigher:!isSealed,
      index:ui.index,
      returnScene:retStep,
      returnLabel:retStep?stepLabel(id,retStep):'',
      attempted:submitted,
      bypassed:isBypassed,
      gate:{answers,lastScore,wrongIndices,resultNote,attempts:(r.attempts||[]).length,lastSubmittedAnswers:lastSubMap,lastSubmittedAt:ui.lastSubmittedAt||0},
      threshold:3,
      vol:({2:'卷二',4:'卷四',6:'卷六'})[id],
      chapterTitle:data.chapters[id].title,
      continueLabel:isSealed?'返回已封存呈卷':(id===4?(global.DaoanCh4?.getState?.()?.readStandard?.completed?'进入四诊台':'进入规范研读'):'进入本关'),
      bypassLabel:'暂不用 AI，继续入关',
      passNote:id===4?'门槛资质已核验，老猴子可协助本关隐患分析、规范查证与整改方案梳理。':'门槛资质已核验。进入打坐禁字诀时，老猴子仍将暂退封缄；完成独立作答并封签后恢复。',
      unfurl:ui.unfurl,
      allowBypass:!isSealed,
      reviewAllowed:isSealed,
      decorate:html=>html.replace(/data-a="([^"]+)"/g,(_,action)=>`data-qualification-action="${action}" data-qualification-id="${id}"`)
    });
    ui.unfurl=false;
    if(r.busy||r.error)html=html.replace(/<button /g,'<button disabled ');
    if(isSealed){
      // Disable option picks & submit/retry controls in sealed read-only review while keeping navigation buttons clickable.
      html=html.replace(/<button([^>]*data-qualification-action="(?:gatePick-[^"]+|gateSubmit|gateRetryOrSubmit|gateBypassEnter|gateRetakeForScore|retry)"[^>]*)>/g,'<button$1 disabled>');
    }
    const staleBanner=!isSealed&&isStaleLocal(id)
      ? `<div class="qual-stale-banner" role="alert" style="margin:0 0 14px;padding:12px 16px;border:1px solid rgba(212,168,79,.55);background:rgba(142,108,58,.14);color:#f3e5c8;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;"><span>检测到本地旧版门槛记录尚未在服务端核验计分，请重新完成本卷 5 题门槛（占 10 分）以确保 AI 评分完整（已写的笔记与草稿均完整保留）。</span><button type="button" class="brush-gold-cta" data-qualification-action="retry" data-qualification-id="${id}">立即重新作答 5 题 →</button></div>`
      : '';
    return `<section class="qualification" data-qualification="${id}" aria-label="本关门槛资质测试">${staleBanner}${html}</section>`;
  }
  async function submit(id){
    const r=records[id],ui=view(id);
    const wasPassed=passed(id);
    if(!loaded||r.busy||r.error||isChapterSubmitted(id)||(wasPassed&&!ui.retaking))return;
    const prevAttemptAns=lastAttempt(id)?.answers;
    if(prevAttemptAns&&typeof prevAttemptAns==='object'){
      r.answers={...prevAttemptAns,...(r.answers||{})};
    }
    if(!complete(id,r.answers)){
      const missIdx=questions(id).findIndex(q=>!Number.isInteger(r.answers[q.id]));
      if(missIdx>=0){ui.index=missIdx;refresh(id);}
      global.toast('题目尚未答完',`尚有第 ${(missIdx>=0?missIdx:0)+1} 题未选，请完成全部 5 题后再提交。`);
      return;
    }
    let attemptScore=score(id,r.answers);
    let attemptPassed=attemptScore>=3;
    let wrongIndices=computeWrongIndices(id,r.answers);
    let serverMeta={};
    r.busy=true;refresh(id);
    try{
      if(!inspecting(id)&&isStudentBackend()){
        const res=await global.DaoanApi.submitGate(id,r.answers,data.version);
        if(res&&typeof res.correctCount==='number'){
          attemptScore=res.correctCount;
          attemptPassed=!!res.gatePassed||!!res.passed;
          wrongIndices=Array.isArray(res.wrongIndices)?res.wrongIndices:wrongIndices;
          serverMeta={
            serverVerified:true,
            gateAuthoritySource:res.progress?.gateAuthoritySource||'server_gate_submit_v2',
            gateGradedAt:res.progress?.gateGradedAt||new Date().toISOString(),
            staleLocalGate:false
          };
        }
      }
      const finalPassed=wasPassed||attemptPassed;
      const attempt={answers:structuredClone(r.answers),score:attemptScore,submittedAt:new Date().toISOString()};
      const next={
        ...structuredClone(r),
        ...serverMeta,
        busy:false,
        passed:finalPassed,
        bypassed:finalPassed?false:!!r.bypassed,
        lastScore:attemptScore,
        wrongIndices:wrongIndices,
        attempts:[...(r.attempts||[]),attempt],
        retrying:false
      };
      if(!inspecting(id))await (queues[id]||Promise.resolve()).catch(()=>{});
      if(!inspecting(id))await store.putDraft(next,'qualification-'+id);
      records[id]=next;
      const wasRetaking=!!ui.retaking;
      const attemptNum=next.attempts.length;
      ui.retaking=false;
      delete ui.prevAnswersBackup;
      ui.unfurl=false;
      ui.lastSubmittedAt=Date.now();
      if(!finalPassed&&wrongIndices.length)ui.index=wrongIndices[0];
      global.playSfx?.(finalPassed?'playConfirm':'playSeal');
      if(wasRetaking){
        global.toast(`✓ 资质卷已提交（第 ${attemptNum} 次）`,`答对 ${attemptScore}/5 题（计 ${attemptScore*2}/10 分），权威门槛分已更新。`);
      }else if(finalPassed){
        global.toast(`✓ 资质卷已提交（第 ${attemptNum} 次）`,`答对 ${attemptScore}/5 题（计 ${attemptScore*2}/10 分），已解锁老猴子 AI。`);
      }else{
        global.toast(`已提交（第 ${attemptNum} 次）`,`答对 ${attemptScore}/5 题（计 ${attemptScore*2}/10 分），可修改标 ✗ 错题后重新提交。`);
      }
    }catch(err){r.busy=false;global.toast('测试结果未保存',err?.message||'本次答案仍保留，请检查网络连接或浏览器存储后再次提交。');}
    refresh(id);
  }
  function review(value,chapterId){
    if(!value||typeof value!=='object')return '';
    const cid=Number(chapterId)||Number(value.chapterId)||0;
    const qs=Array.isArray(value.questions)&&value.questions.length
      ?value.questions
      :(cid&&data?.chapters?.[cid]?.questions)||[];
    if(!qs.length)return '';
    const attempt=Array.isArray(value.attempts)?value.attempts.at(-1):null;
    const ansMap=(attempt&&attempt.answers&&typeof attempt.answers==='object'&&Object.keys(attempt.answers).length)
      ?attempt.answers
      :(value.answers&&typeof value.answers==='object'?value.answers:{});
    const s=Number.isFinite(Number(value.serverScore))
      ?Number(value.serverScore)
      :(Number.isFinite(Number(attempt?.score))
        ?Number(attempt.score)
        :(Number.isFinite(Number(value.lastScore))?Number(value.lastScore):0));
    return `<h4>门槛资质测试 · ${s}/5 题（计 ${s*2}/10 分） · ${value.passed?'已通过（老猴子已启）':'未达 3 题解锁线'}</h4>${qs.map(q=>`<article><p>${esc(q.title)}</p><p>学生原答：${esc(q.options[ansMap?.[q.id]]||'未作答')}</p><p>参考答案：${'ABCD'[q.answer]}. ${esc(q.options[q.answer])}</p><p>解析：${esc(q.why)}</p></article>`).join('')}`;
  }
  global.DaoanQualification={init,passed,hasSubmitted,bypassed,canEnter,isStaleLocal,sync,snapshot,questions,render,review,guard,enter,
    choose(id,key,value){
      const r=records[id],ui=view(id);
      if(!loaded||r.error||r.busy||isChapterSubmitted(id)||(passed(id)&&!ui.retaking)||!questions(id).some(q=>q.id===key&&Number.isInteger(value)&&value>=0&&value<q.options.length))return;
      const prevAttemptAns=lastAttempt(id)?.answers;
      if(prevAttemptAns&&typeof prevAttemptAns==='object'&&(!r.answers||!Object.keys(r.answers).length)){
        r.answers=structuredClone(prevAttemptAns);
      }
      r.answers=r.answers&&typeof r.answers==='object'?r.answers:{};
      r.answers[key]=value;
      global.playSfx?.('playConfirm');
      remember(id).catch(()=>global.toast('答案草稿未保存','请检查浏览器存储后重试。'));
      refresh(id);
    },
    retry(id){
      const r=records[id],ui=view(id);
      if(!loaded||r.busy||r.error||isChapterSubmitted(id)||passed(id))return;
      r.answers={};r.wrongIndices=[];r.retrying=true;ui.index=0;ui.unfurl=true;
      remember(id).catch(()=>{});
      refresh(id);
    },
    retakeForHigherScore(id){
      const r=records[id],ui=view(id);
      if(!loaded||r.busy||r.error||!passed(id)||isChapterSubmitted(id))return;
      ui.retaking=true;
      ui.prevAnswersBackup=structuredClone(r.answers||{});
      const last=lastAttempt(id);
      if(last?.answers&&(!Array.isArray(r.wrongIndices)||!r.wrongIndices.length)){
        r.wrongIndices=computeWrongIndices(id,last.answers);
      }
      ui.index=Array.isArray(r.wrongIndices)&&r.wrongIndices.length?r.wrongIndices[0]:0;
      ui.unfurl=false;
      refresh(id);
    },
    cancelRetake(id){
      const r=records[id],ui=view(id);
      if(!ui.retaking)return;
      ui.retaking=false;
      if(ui.prevAnswersBackup){r.answers=structuredClone(ui.prevAnswersBackup);delete ui.prevAnswersBackup;}
      refresh(id);
    },
    bypassEnter(id){
      const r=records[id],ui=view(id);
      if(!loaded||r.busy||r.error)return;
      if(passed(id)){const target=ui.returnStep;ui.returnStep='';enterChapter(id,target);return;}
      if(!hasSubmitted(id)){global.toast('请先完成 5 题门槛','请先作答并提交至少 1 次完整 5 题，系统记录实分后方可选择直接入关。');return;}
      r.bypassed=true;
      const target=ui.returnStep;ui.returnStep='';
      remember(id).catch(()=>{});
      sync(id);
      global.updateChrome?.();
      global.DaoanMonkeyAgent?.notifyLockChange?.();
      global.toast('已暂不解锁 AI 直接入关','本次 5 题实分已记录；中途随时可点铜锁老猴子或回门槛重考解锁并刷新分数。');
      enterChapter(id,target);
    },
    submit,
    next(id){
      if(isChapterSubmitted(id)){
        if(id===2)global.DaoanCh2.go('submit');
        else if(id===4)global.DaoanCh4.go('prescription');
        else global.DaoanCh6.go('soul');
        return;
      }
      const ui=view(id);
      if(!canEnter(id)){global.toast('请先完成 5 题门槛','请完成并提交全部 5 道门槛题；答对 ≥ 3 题解锁老猴子，未达 3 题亦可选择暂不解锁 AI 直接入关。');enter(id);return;}
      const target=ui.returnStep;ui.returnStep='';
      enterChapter(id,target);
    }
  };
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-qualification-action]');
    if(!button||button.disabled)return;
    const id=Number(button.dataset.qualificationId),action=button.dataset.qualificationAction,ui=view(id),r=records[id];
    if(action.startsWith('gatePick-')){const [index,key]=action.slice(9).split('_');global.DaoanQualification.choose(id,questions(id)[Number(index)].id,'ABCD'.indexOf(key));}
    else if(action.startsWith('gateJump-')){ui.index=Number(action.slice(9));refresh(id);}
    else if(action==='gatePrev'||action==='gateNext'){ui.index=Math.max(0,Math.min(4,ui.index+(action==='gatePrev'?-1:1)));refresh(id);}
    else if(action==='gateSubmit')submit(id);
    else if(action==='gateRetryOrSubmit'){
      const wrongs=Array.isArray(r.wrongIndices)?r.wrongIndices:[];
      if(hasSubmitted(id)&&wrongs.length>0&&!answersDirtySinceSubmit(id)){
        const firstWrong=wrongs[0];
        ui.index=firstWrong;
        refresh(id);
        global.toast(`已定位至第 ${firstWrong+1} 题（✗）`,'改选新答案后，直接点击下方「重新提交验分」更新成绩。');
      }else{
        submit(id);
      }
    }
    else if(action==='gateBypassEnter')global.DaoanQualification.bypassEnter(id);
    else if(action==='gateReturnPrev'){
      if(!passed(id)&&hasSubmitted(id)){r.bypassed=true;remember(id).catch(()=>{});sync(id);}
      const target=ui.returnStep;ui.returnStep='';
      enterChapter(id,target);
    }
    else if(action==='gateRetakeForScore')global.DaoanQualification.retakeForHigherScore(id);
    else if(action==='gateCancelRetake')global.DaoanQualification.cancelRetake(id);
    else if(action==='retry')global.DaoanQualification.retry(id);
    else if(action==='gateToDraw')global.DaoanQualification.next(id);
    else if(action==='gateOpenMonkey'){if([2,4].includes(id))global.DaoanMonkeyDialog.openHost();else global.DaoanChapterPack.openTool('faqi');}
    const focus=document.querySelector(`[data-qualification="${id}"] [data-qualification-action="${action}"]`);
    focus?.focus({preventScroll:true});
  });
})(window);
