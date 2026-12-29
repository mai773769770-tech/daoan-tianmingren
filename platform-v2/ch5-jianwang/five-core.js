/* Chapter-five rules (v14: unified gate quiz + ch1-aligned meditation). Raw drafts survive; only currently eligible evidence is submitted. */
((g)=>{
  const D=new Proxy({}, {get:(_,k)=>g.JW5Data?.[k]}),clone=v=>JSON.parse(JSON.stringify(v));
  const fresh=(seed=crypto.getRandomValues(new Uint32Array(1))[0])=>({
    schemaVersion:5,version:'real-data-v14',claimed:true,seed,step:-1,started:null,
    gate:{passed:false,attempted:false,bypassed:false,attempts:0,answers:{},wrongIndices:[],returnStep:null,returnTableId:null,passedAt:null,bypassedAt:null},
    gatePassed:false,gateAttempted:false,gateBypassed:false,
    prediction:{angle:'事故频数',causes:[],text:''},audits:{},charts:{},links:[],reasoning:'',yoy:{},mistakes:{},interpretation:'',reflection:'',suggestion:'',torn:false,aiChat:[],clue:'collision'
  });
  function ensureGate(s){
    if(!s.gate||typeof s.gate!=='object'){
      const legacyOk=!!(s.gatePassed===true||s.submission||s.initialSeal||Number(s.step)>=2||(s.audits&&Object.keys(s.audits).length>0));
      s.gate={passed:legacyOk,attempted:legacyOk||!!s.gateAttempted,bypassed:!legacyOk&&!!s.gateBypassed,attempts:legacyOk?1:0,answers:{},wrongIndices:[],returnStep:null,returnTableId:null,passedAt:legacyOk?Date.now():null,bypassedAt:null,legacyCompat:legacyOk&&s.gatePassed!==true};
    }
    s.gate.answers=s.gate.answers&&typeof s.gate.answers==='object'?s.gate.answers:{};
    s.gate.wrongIndices=Array.isArray(s.gate.wrongIndices)?s.gate.wrongIndices:[];
    if(s.gate.passed)s.gate.bypassed=false;
    if((s.gate.attempts||0)>0)s.gate.attempted=true;
    s.gatePassed=!!s.gate.passed;
    s.gateAttempted=!!s.gate.attempted;
    s.gateBypassed=!!(s.gate.bypassed&&!s.gate.passed);
    return s.gate;
  }
  const isGatePassed=s=>!!ensureGate(s).passed;
  const isGateBypassed=s=>{const gt=ensureGate(s);return !!(gt.bypassed&&!gt.passed);};
  const canEnterChapter=s=>isGatePassed(s)||isGateBypassed(s);
  function evaluateGate(s,questions=[]){
    const gt=ensureGate(s);
    const prevPassed=!!gt.passed;
    const wrong=[];
    questions.forEach((q,i)=>{if((gt.answers[i]||'')!==q.answer)wrong.push(i);});
    gt.attempts=(gt.attempts||0)+1;
    gt.attempted=true;
    gt.wrongIndices=wrong;
    gt.lastScore=questions.length-wrong.length;
    if(questions.length===5&&questions.every((q,i)=>q.options.some(o=>o.key===gt.answers[i]))){gt.lastSubmittedAnswers=clone(gt.answers);gt.questionVersion='2026-12-16-gate-quiz-v1';}
    if(questions.length>0&&questions.every((q,i)=>q.options.some(o=>o.key===gt.answers[i]))&&gt.lastScore>=3){
      gt.passed=true;gt.bypassed=false;gt.passedAt=gt.passedAt||Date.now();
    }else{
      gt.passed=prevPassed;
    }
    ensureGate(s);
    return {passed:gt.passed,wrongIndices:wrong,total:questions.length,correctCount:questions.length-wrong.length};
  }
  const complete=pick=>!!pick&&['全项','快报'].includes(pick.coverage)&&['总量','子集'].includes(pick.scope);
  const missing=pick=>[['coverage','统计口径'],['scope','总体关系']].filter(([k])=>!pick?.[k]).map(([,label])=>label);
  const qualified=(s,id)=>{const a=s.audits[id],t=D.table(id);return !!(a?.checked&&a.status==='入链'&&t&&complete(a.pick)&&a.pick.coverage===t.coverage&&a.pick.scope===t.scope)};
  const counts=s=>({qualified:Object.keys(s.audits).filter(id=>qualified(s,id)).length,checked:Object.values(s.audits).filter(a=>a.checked&&complete(a.pick)).length,doubt:Object.values(s.audits).filter(a=>a.checked&&complete(a.pick)&&a.status==='存疑').length,pending:Object.values(s.audits).filter(a=>!a.checked||!complete(a.pick)).length,excel:Object.keys(s.charts||{}).filter(id=>chartUsable(s,id)).length});
  const unchecked=s=>D.tables.filter(t=>!s.audits[t.id]?.checked||!complete(s.audits[t.id].pick)).map(t=>t.id);
  function inspectHint(id,pick={}){
    const t=D.table(id);if(!t)return {ok:false,message:'未找到对应原卷。'};
    if(!complete(pick)){const miss=missing(pick);return {ok:false,incomplete:true,missing:miss,highlightHeader:false,highlightSum:false,message:'尚缺「'+miss.join('」与「')+'」，请先完成两项判断后再确认验卷。'};}
    const wrongCoverage=pick.coverage!==t.coverage,wrongScope=pick.scope!==t.scope;
    if(!wrongCoverage&&!wrongScope)return {ok:true,wrongCoverage:false,wrongScope:false,highlightHeader:false,highlightSum:false,message:'口径与总体关系均已核对准确，朱砂印已落！'};
    const covMsg=t.coverage==='快报'
      ?`且看左侧表头首行「${t.release}」与合计行：全区快报合计为 149 起（全项为 144 起），本卷合计为 ${t.total[0]} 起，再核对一眼统计口径？`
      :`且看左侧表头首行「${t.release}」与合计行：表首标明「全项」（全区全项为 144 起，快报为 149 起），再核对一眼统计口径？`;
    const scopeMsg=t.scope==='子集'
      ?(t.id==='06'?'全区全项合计为 144 起，而本卷「国省道路」合计只有 32 起，仅统计了部分道路，再想想它属于总量还是局部子集？'
        :t.id==='16'?'全区全项合计为 144 起，而本卷「驾驶证种类」合计为 143 起（排除了 1 起非机动车），再想想它统计的是全区总量还是局部子集？'
        :t.id==='17'?'全区全项合计为 144 起，而本卷「驾龄」合计只有 107 起（排除了无证驾驶与非机动车），再想想它统计的是全区还是局部子集？'
        :t.id==='19'?'全区全项合计为 144 起，而本卷「车辆使用性质」合计为 143 起（排除了 1 起非机动车），再想想它属于总量还是局部子集？'
        :`全区全项合计为 144 起，而本卷合计只有 ${t.total[0]} 起，再想想它统计的是全区还是局部子集？`)
      :`且看左侧合计行：本卷合计为 ${t.total[0]} 起，与全区${t.coverage}总计（${t.coverage==='快报'?149:144} 起）完全一致，覆盖全区全部样本，再想想它统计的是总量还是子集？`;
    const message=wrongCoverage&&wrongScope?`${covMsg} 同时留意总体关系：${scopeMsg}`:wrongCoverage?covMsg:scopeMsg;
    return {ok:false,wrongCoverage,wrongScope,highlightHeader:wrongCoverage,highlightSum:wrongScope||wrongCoverage,message};
  }
  function seal(s){if(s.initialSeal||s.submission||!s.prediction.causes.length||!s.prediction.text.trim())return false;s.initialSeal={answers:clone(s.prediction),at:Date.now()};s.step=2;return true;}
  function stamp(s,id,pick={},doubt=false){
    if(!s.initialSeal||s.submission||!D.table(id))return false;
    const checked=complete(pick);if(!checked&&!doubt)return false;
    const t=D.table(id),ok=checked&&!doubt&&pick.coverage===t.coverage&&pick.scope===t.scope;
    if(s.audits[id]){s.auditHistory??=[];s.auditHistory.push({id,...clone(s.audits[id])});}
    s.audits[id]={status:ok?'入链':checked?'存疑':'待核验',checked,pick:clone(pick),attempts:(s.audits[id]?.attempts||0)+1,at:Date.now()};return ok;
  }
  const source=node=>String(node).replace(/^chart:/,'');
  function chart(){return {ok:false,error:'请在本地Excel完成绘图后上传。'};}
  function chartUsable(s,id){const c=s.charts[id];return !!(qualified(s,id)&&c&&c.kind==='excel'&&(c.image||c.serverId||c.downloadUrl));}
  function relation(s,a,b,clue=s.clue||'collision'){
    const x=source(a),y=source(b),question=D.clues.find(c=>c.id===clue);
    if(!question)return {ok:false,error:'请先选一条案情。'};
    if(x===y)return {ok:false,error:'两端出自同一原表，尚不是跨维度比较。'};
    const missingIds=[x,y].filter(id=>!qualified(s,id));if(missingIds.length)return {ok:false,error:'所选材料仍被隔离，请先回原卷完成判读与复核。',missingIds};
    if([a,b].some(n=>n.startsWith('chart:')&&!chartUsable(s,source(n))))return {ok:false,error:'所选绘卷当前无有效来源资格，请复核原卷。'};
    return {ok:true,text:'学生自主对勘，见本人推论；不同口径需单独说明。',clue};
  }
  const eligible=(s,key)=>qualified(s,source(key))&&(!key.startsWith('chart:')||chartUsable(s,source(key)));
  const linkValid=(s,l)=>l.freeform?[l.a,l.b].every(k=>eligible(s,k)):relation(s,l.a,l.b,l.clue||'collision').ok;
  const activeLinks=s=>s.links.filter(l=>linkValid(s,l)).map(l=>({...l,text:l.freeform?`原卷${source(l.a)}与原卷${source(l.b)} · 学生自主串联，见本人推论。`:relation(s,l.a,l.b,l.clue||'collision').text}));
  const isolatedLinks=s=>s.links.filter(l=>!linkValid(s,l));
  // Additive migration: v8 drafts and their coordinates/links remain in the same v5 archive.
  function caseBoard(s,id=s.clue||'collision'){
    s.caseBoards??={};if(!s.caseBoards[id]){const keys=[...new Set(s.links.filter(l=>(l.clue||'collision')===id).flatMap(l=>[l.a,l.b]))];if(!s.canvasMigrated&&id===s.clue&&s.boardSlots)keys.push(...s.boardSlots.filter(k=>k&&!keys.includes(k)));s.caseBoards[id]={cards:keys.map((key,i)=>({key,x:24+(i%2)*390,y:24+Math.floor(i/2)*210})),reasoning:!s.canvasMigrated&&id===s.clue?s.reasoning||'':''};s.canvasMigrated=true;}
    return s.caseBoards[id];
  }
  function canvasConnect(s,a,b){if(s.submission||a===b||source(a)===source(b)||![a,b].every(k=>eligible(s,k)))return false;const board=caseBoard(s);if(![a,b].every(k=>board.cards.some(c=>c.key===k)))return false;const key=[a,b].sort().join('~')+':'+s.clue;if(s.links.some(l=>l.key===key))return false;s.links.push({a,b,key,clue:s.clue,freeform:true});return true;}
  function connect(s,a,b){if(s.submission)return {ok:false,error:'案卷已封存。'};const r=relation(s,a,b);if(r.ok){const key=[source(a),source(b)].sort().join('-')+':'+r.clue;s.links=s.links.filter(l=>l.key!==key);s.links.push({a,b,key,clue:r.clue,text:r.text});}return r;}
  const correctYoy=(m,v)=>{const y=D.yoy.find(y=>y.metric===m);if(!y||String(v??'').trim()==='')return false;const expected=y.current/(1+y.rate/100);return Number.isFinite(Number(v))&&Math.abs(Number(v)-expected)/expected<=.005+1e-12;};
  const yoyReady=s=>qualified(s,'13')&&D.yoy.every(y=>s.yoy[y.metric]?.ok&&correctYoy(y.metric,s.yoy[y.metric].value));
  function calc(s,m,value){if(s.submission||!qualified(s,'13'))return {ok:false,error:'表13目前被隔离，请回原卷复核。'};const ok=correctYoy(m,value);s.yoy[m]={value:String(value).trim(),ok};if(!ok)s.mistakes[m]=(s.mistakes[m]||0)+1;return {ok,hint:ok?'墨雾已散':s.mistakes[m]>=2?'基期＝现期 ÷ (1＋同比增减幅÷100)':'先查同比的正负号，增长和下降莫颠倒。'};}
  function canAdvance(s,step=s.step){if(step===-1)return true;if(step===0)return canEnterChapter(s);if(step===1)return !!s.initialSeal;if(step===2)return unchecked(s).length===0&&Object.keys(s.charts).some(id=>chartUsable(s,id));if(step===3)return D.clues.some(c=>activeLinks(s).some(l=>l.clue===c.id)&&!!s.caseBoards?.[c.id]?.reasoning?.trim());if(step===4)return yoyReady(s)&&!!s.interpretation.trim();if(step===5)return s.torn&&!!s.reflection.trim()&&!!s.suggestion.trim();return false;}
  function blockers(s){const out=[];if(!canAdvance(s,2))out.push({step:2,text:`尚有${unchecked(s).length}幅未验；需至少上传1张本人Excel图`,ids:unchecked(s)});if(!canAdvance(s,3))out.push({step:3,text:activeLinks(s).length?'尚缺本人独立推理':'当前没有有效证据链；旧线仍保留在隔离区',ids:[...new Set(isolatedLinks(s).flatMap(l=>[source(l.a),source(l.b)]).filter(id=>!qualified(s,id)))]});if(!canAdvance(s,4))out.push({step:4,text:!qualified(s,'13')?'表13资格已撤回，须复核后再定案':!yoyReady(s)?'残卷尚有未通过的验算':'尚缺本人趋势解读',ids:qualified(s,'13')?[]:['13']});if(!canAdvance(s,5))out.push({step:5,text:!s.torn?'开局预判卡尚未拆封':'尚缺本人复盘或具体建议',ids:[]});return out;}
  function submit(s){if(s.submission||!s.initialSeal||blockers(s).length)return false;const charts=Object.fromEntries(Object.entries(s.charts).filter(([id])=>chartUsable(s,id)));s.submission={at:Date.now(),prediction:clone(s.initialSeal),audits:clone(s.audits),charts:clone(charts),links:clone(activeLinks(s)),isolated:{charts:Object.keys(s.charts).filter(id=>!chartUsable(s,id)),links:isolatedLinks(s).map(l=>({key:l.key,a:l.a,b:l.b,reason:relation(s,l.a,l.b,l.clue).error}))},caseBoards:clone(Object.fromEntries(Object.entries(s.caseBoards||{}).map(([id,b])=>[id,{...b,cards:b.cards.filter(c=>eligible(s,c.key))}]))),reasoning:s.reasoning,yoy:clone(s.yoy),interpretation:s.interpretation,reflection:s.reflection,suggestion:s.suggestion};s.step=5;return true;}
  g.JW5={fresh,clone,ensureGate,isGatePassed,isGateBypassed,canEnterChapter,evaluateGate,complete,missing,qualified,counts,unchecked,inspectHint,seal,stamp,chart,chartUsable,source,relation,activeLinks,isolatedLinks,correctYoy,yoyReady,connect,calc,canAdvance,blockers,submit,eligible,linkValid,caseBoard,canvasConnect};
})(typeof window==='undefined'?globalThis:window);
