/* Shared five-question qualification. Records use their own student/course/class draft keys. */
(function(global){
  'use strict';
  const data=global.DAOAN_QUALIFICATION_DATA,store=global.DaoanSubmissions,esc=store.escape;
  const ids=[2,4,6],records={},queues={},views={};
  const view=id=>views[id]??={index:0,unfurl:true};
  let loaded=false;
  const fresh=()=>({version:data.version,answers:{},attempts:[],passed:false});
  const inspecting=id=>id===6&&global.DaoanCh6?.isInspecting();
  const questions=id=>data.chapters[id].questions;
  const score=(id,answers)=>questions(id).filter(q=>answers[q.id]===q.answer).length;
  const complete=(id,answers)=>questions(id).every(q=>Number.isInteger(answers[q.id])&&answers[q.id]>=0&&answers[q.id]<q.options.length);
  const isStudentBackend=()=>!!(global.DaoanApi&&global.__DAOAN_AUTH__?.mode==='student'&&!global.DaoanReview?.active);
  const isStaleLocal=id=>!!(loaded&&isStudentBackend()&&records[id]?.staleLocalGate&&records[id]?.gateAuthoritySource!=='server_gate_submit_v2');
  const passed=id=>{
    if(!loaded||records[id]?.version!==data.version)return false;
    if(isStudentBackend()){
      if(records[id]?.gateAuthoritySource==='server_gate_submit_v2')return !!records[id]?.passed;
      if(store?.hasServerAuthoritativeGate?.(id))return !!(store.getServerChapterProgress?.(id)?.gatePassed);
      if(records[id]?.staleLocalGate)return false;
    }
    return records[id].attempts.some(a=>complete(id,a.answers)&&score(id,a.answers)>=3);
  };
  const sync=id=>{if(!ids.includes(id))return;const ch=global.getChapter?.(id);if(ch){ch.noQualRequired=false;ch.qualPassed=!!passed(id);}};
  const snapshot=id=>structuredClone({...records[id],source:data.source,sourceSha256:data.sha256,questions:questions(id),passed:!!passed(id)});
  async function init(){
    await Promise.all(ids.map(async id=>{
      records[id]=fresh();
      try{const saved=await store.getDraft('qualification-'+id);if(saved?.data?.version===data.version)records[id]={...fresh(),...saved.data,busy:false};}
      catch{records[id].error='测试记录暂时无法读取，请检查浏览器存储后刷新。';}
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
  function enter(id){global.openProject(id,id===4?'qualify':'qual');}
  function guard(id){
    if(!ids.includes(id)||passed(id))return true;
    global.toast('门槛资质尚未通过','请完成本关5道题，答对至少3题后开放AI协同。');
    enter(id);return false;
  }
  function render(id){
    if(!loaded)return '<p class="ch2-note">正在读取门槛测试…</p>';
    const r=records[id],ok=passed(id),last=r.retrying?null:r.attempts.at(-1),ui=view(id);
    const answers=Object.fromEntries(questions(id).flatMap((q,i)=>Number.isInteger(r.answers[q.id])?[[i,'ABCD'[r.answers[q.id]]]]:[]));
    const bank=questions(id).map((q,i)=>({index:i+1,stem:q.title,options:q.options.map((text,j)=>({key:'ABCD'[j],text})),answer:'ABCD'[q.answer],explanation:q.why}));
    const resultNote=r.error|| (last&&!ok?`朱批笺注 · 本次答对 ${last.score} / 5 题，未达到3题。可重新作答。`:'');
    let html=global.DaoanGateScrollView.render({questions:bank,passed:ok,index:ui.index,
      gate:{answers,lastScore:last?.score,resultNote}, threshold:3,
      vol:({2:'卷二',4:'卷四',6:'卷六'})[id],chapterTitle:data.chapters[id].title,
      continueLabel:'资质已通 · 继续本关',passNote:id===4?'门槛资质已核验，老猴子可协助本关隐患分析、规范查证与整改方案梳理。':'门槛资质已核验。进入打坐禁字诀时，老猴子仍将暂退封缄；完成独立作答并封签后恢复。',
      unfurl:ui.unfurl,allowBypass:false,reviewAllowed:false,
      decorate:html=>html.replace(/data-a="([^"]+)"/g,(_,action)=>{
        if(action==='gateSubmit'&&last&&!ok)action='retry';
        return `data-qualification-action="${action}" data-qualification-id="${id}"`;
      })
    });
    ui.unfurl=false;
    if(last&&!ok)html=html.replace('重新呈验 · 核验资质','重新作答');
    if(r.busy||r.error)html=html.replace(/<button /g,'<button disabled ');
    else if(last&&!ok)html=html.replace(/(<button [^>]*data-qualification-action="gatePick-[^"]+"[^>]*)(>)/g,'$1 disabled$2');
    const staleBanner=isStaleLocal(id)
      ? `<div class="qual-stale-banner" role="alert" style="margin:0 0 14px;padding:12px 16px;border:1px solid rgba(212,168,79,.55);background:rgba(142,108,58,.14);color:#f3e5c8;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;"><span>检测到本地旧版门槛记录尚未在服务端核验计分，请重新完成本卷 5 题门槛（占 10 分）以确保 AI 评分完整（已写的笔记与草稿均完整保留）。</span><button type="button" class="brush-gold-cta" data-qualification-action="retry" data-qualification-id="${id}">立即重新作答 5 题 →</button></div>`
      : '';
    return `<section class="qualification" data-qualification="${id}" aria-label="本关门槛资质测试">${staleBanner}${html}</section>`;
  }
  async function submit(id){
    const r=records[id];
    if(!loaded||r.busy||r.error||passed(id)||r.attempts.at(-1)&&!r.retrying||!complete(id,r.answers))return;
    let attemptScore=score(id,r.answers);
    let attemptPassed=attemptScore>=3;
    let serverMeta={};
    r.busy=true;refresh(id);
    try{
      if(!inspecting(id)&&isStudentBackend()){
        const res=await global.DaoanApi.submitGate(id,r.answers,data.version);
        if(res&&typeof res.correctCount==='number'){
          attemptScore=res.correctCount;
          attemptPassed=!!res.gatePassed||!!res.passed;
          serverMeta={
            serverVerified:true,
            gateAuthoritySource:res.progress?.gateAuthoritySource||'server_gate_submit_v2',
            gateGradedAt:res.progress?.gateGradedAt||new Date().toISOString(),
            staleLocalGate:false
          };
        }
      }
      const attempt={answers:structuredClone(r.answers),score:attemptScore,submittedAt:new Date().toISOString()};
      const next={...structuredClone(r),...serverMeta,busy:false,passed:attemptPassed,attempts:[...r.attempts,attempt],retrying:false};
      if(!inspecting(id))await (queues[id]||Promise.resolve()).catch(()=>{});
      if(!inspecting(id))await store.putDraft(next,'qualification-'+id);
      records[id]=next;view(id).unfurl=true;global.playSfx?.('playSeal');
    }catch(err){r.busy=false;global.toast('测试结果未保存',err?.message||'本次答案仍保留，请检查网络连接或浏览器存储后再次提交。');}
    refresh(id);
  }
  function review(value){
    if(!value?.questions)return '';
    const attempt=value.attempts?.at(-1);
    return `<h4>门槛资质测试 · ${attempt?.score??0}/5 · ${value.passed?'已通过':'未通过'}</h4>${value.questions.map(q=>`<article><p>${esc(q.title)}</p><p>学生原答：${esc(q.options[attempt?.answers?.[q.id]]||'未作答')}</p><p>参考答案：${'ABCD'[q.answer]}. ${esc(q.options[q.answer])}</p><p>解析：${esc(q.why)}</p></article>`).join('')}`;
  }
  global.DaoanQualification={init,passed,isStaleLocal,sync,snapshot,questions,render,review,guard,enter,
    choose(id,key,value){const r=records[id];if(!loaded||r.error||r.busy||passed(id)||r.attempts.length&&!r.retrying||!questions(id).some(q=>q.id===key&&Number.isInteger(value)&&value>=0&&value<q.options.length))return;r.answers[key]=value;remember(id).catch(()=>global.toast('答案草稿未保存','请检查浏览器存储后重试。'));refresh(id);},
    retry(id){const r=records[id];if(!loaded||r.busy||r.error||passed(id))return;r.answers={};r.retrying=true;view(id).index=0;view(id).unfurl=true;remember(id).catch(()=>{});refresh(id);},
    submit,
    next(id){if(!guard(id))return;if(id===2)global.DaoanCh2.accept();else if(id===4)global.DaoanCh4.go('diagnosis');else global.DaoanCh6.continueAfterQualification();}
  };
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-qualification-action]');
    if(!button||button.disabled)return;
    const id=Number(button.dataset.qualificationId),action=button.dataset.qualificationAction,ui=view(id);
    if(action.startsWith('gatePick-')){const [index,key]=action.slice(9).split('_');global.DaoanQualification.choose(id,questions(id)[Number(index)].id,'ABCD'.indexOf(key));}
    else if(action.startsWith('gateJump-')){ui.index=Number(action.slice(9));refresh(id);}
    else if(action==='gatePrev'||action==='gateNext'){ui.index=Math.max(0,Math.min(4,ui.index+(action==='gatePrev'?-1:1)));refresh(id);}
    else if(action==='gateSubmit')submit(id);
    else if(action==='retry')global.DaoanQualification.retry(id);
    else if(action==='gateToDraw')global.DaoanQualification.next(id);
    else if(action==='gateOpenMonkey'){if([2,4].includes(id))global.DaoanMonkeyDialog.openHost();else global.DaoanChapterPack.openTool('faqi');}
    const focus=document.querySelector(`[data-qualification="${id}"] [data-qualification-action="${action}"]`);
    focus?.focus({preventScroll:true});
  });
})(window);
