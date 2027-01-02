/* 卷二独立插件。通报取自需求书，额外卡片均明确作为教学模拟而非案情事实。 */
(function (global) {
  'use strict';
  const localStore=global.DaoanReview?.active?global.DaoanReview.storage:localStorage;
  const store = global.DaoanSubmissions;
  const esc = store.escape;
  const STEPS = [['brief','序 · 任务书'],['qual','一 · 资质门槛'],['evidence','二 · 四类取证'],['puzzle','三 · 五方线索拼图'],['meditate','四 · 独立首判'],['matrix','五 · 三维析因'],['submit','终 · 对策呈卷']];
  const sources = ['警方通报','目击者','当事人陈述','环境资料'];
  const roles = ['机动车驾驶员','电动车骑乘者','行人','道路环境','调查者'];
  const dimensions = ['生理','心理','行为'];
  const cards = [
    { id:'P1', source:0, title:'事故经过', text:'2026 年 11 月 25 日 8 时许，扬州市南通西路。李某某（男，60 岁）驾小车送孙子上学，因操作不当先撞电动车，随后碰到行人。', answer:'fact', explanation:'需求书转述的事故通报支持这些事实，但年龄不等于已经证明的事故原因。', roles:[0,1,2] },
    { id:'P2', source:0, title:'伤亡与调查边界', text:'事故造成 3 人受伤，其中 1 人重伤抢救无效死亡，另 2 人生命体征平稳。已排除酒驾毒驾，驾驶员被依法控制，责任仍在调查。', answer:'fact', explanation:'“被控制”不等于最终责任认定；不可把“仍在调查”改写为已定责。', roles:[4] },
    { id:'W1', source:1, title:'一眼所见，是否全貌', text:'【教学模拟陈述，非真实证词】“当时车流很密，我只看到小车与电动车接触，没有看清碰撞前两者的轨迹。”', answer:'verify', explanation:'目击范围有限，需与监控、现场痕迹和时序交叉核验，不可据此推断完整经过。', roles:[0,1,4] },
    { id:'W2', source:1, title:'网传图片', text:'【信息辨伪练习】图片图注明确写着“资料画面与新闻事件无关”，有人用它断言本次事故中行人闯红灯。', answer:'exclude', explanation:'无关资料画面不能进入本案证据链，更不能证明行人闯红灯。', roles:[] },
    { id:'A1', source:2, title:'赶时间的猜测', text:'【教学模拟待核假设，非当事人原话】“送学时赶时间、分心或紧张是否可能影响操作？”现有材料没有回答。', answer:'verify', explanation:'心理状态需要访谈或其他证据支持。可能的机制不能写成已发生的事实。', roles:[0] },
    { id:'A2', source:2, title:'弱势参与者的空白', text:'【教学模拟取证问题，非当事人原话】骑乘者是否佩戴头盔？行人碰撞前在何处、注意到什么？现有材料未提供答案。', answer:'verify', explanation:'防护、感知与行为均待核验。伤亡后果也不能直接证明某方存在过错。', roles:[1,2] },
    { id:'E1', source:3, title:'早高峰道路', text:'需求书描述：城区日常通勤道路，早高峰接送学时段，人车混行，非机动车与步行人员交汇频繁。', answer:'fact', explanation:'环境描述可用于提出排查方向，但没有路宽、车速、信号或几何测量，不能虚构现场参数。', roles:[3] }
  ];
  const defaults = () => ({ step:'brief', accepted:false, source:0, inspected:{}, decisions:{}, attempts:[], assignments:{}, focusRole:0, chain:{}, thinking:false, thoughtDone:false, judgment:'', rationale:'', boundary:'', meditationStartedAt:null, meditationSealedAt:null, meditationElapsedSeconds:null, person:0, matrix:{}, personAnalysis:{}, files:[], submittedId:null, submittedAt:null, saving:false });
  let game = defaults(), loaded = false, loadError = '', saveQueue = Promise.resolve(), storageFailed = false, missionScrollFresh = true;
  let lockMirrorFailed = false;
  let uploadProgress = { active:false, percent:0, loaded:0, total:0, fileName:'', index:0, count:0 };
  const STEP_LEADS = {
    brief: '',
    qual: '完成 5 题门槛资质小测（答对 ≥ 3 题解锁老猴子 AI），再进入取证环节。',
    evidence: '',
    puzzle: '',
    meditate: '无 AI 独立写出你的初步判断与依据并火漆封签。',
    matrix: '',
    submit: '上传 PPT 与配套音频（单份最大 200 MB），齐备后正式呈卷。'
  };
  function isStepDone(id) {
    if (game.submittedId) return true;
    if (id === 'brief') return !!game.accepted;
    if (id === 'qual') return !!global.DaoanQualification?.hasSubmitted?.(2);
    if (id === 'evidence') return cards.every(c => !!game.decisions[c.id]);
    if (id === 'puzzle') return roles.every((_, i) => (game.assignments[i] || []).length > 0) && !!game.chain.event?.trim() && !!game.chain.gap?.trim();
    if (id === 'meditate') return !!game.thoughtDone;
    if (id === 'matrix') return [0, 1, 2].every(i => !!analysisForPerson(i).trim());
    if (id === 'submit') return !!game.submittedId;
    return false;
  }
  function getHeader() {
    const thinking = !game.submittedId && game.thinking && !game.thoughtDone;
    return {
      currentStep: game.step,
      steps: STEPS.map(([id, label]) => ({ id, label, done: isStepDone(id), disabled:
        game.submittedId ? false :
          thinking ? id !== 'meditate' : !['brief', 'qual'].includes(id) && !global.DaoanQualification.canEnter(2)
      }))
    };
  }
  function updateUploadProgressDom() {
    const host = document.getElementById('ch2UploadProgressHost');
    if (host && global.DaoanClarity?.renderUploadProgressHtml) {
      host.innerHTML = global.DaoanClarity.renderUploadProgressHtml(uploadProgress);
    }
  }
  const lockKey = () => 'daoan:ch2:thinking:' + store.draftId();
  const btn = (text, action, primary=false, disabled=false) => `<button type="button" class="${primary?'brush-gold-cta chapter-action-primary':'brush-ink-btn chapter-action-secondary'}" onclick="DaoanCh2.${action}" ${disabled?'disabled':''}>${text}</button>`;
  const note = text => `<p class="ch2-note">${text}</p>`;
  const chapter = () => global.getChapter(2);
  const isPreview = () => global.__DAOAN_AUTH__?.mode === 'teacher_preview';
  const say = (title, message) => global.toast(title, message);
  function remember() {
    if (game.submittedId) return;
    storageFailed = false;
    const snapshot = structuredClone(game); delete snapshot.saving;
    saveQueue = saveQueue.catch(() => {}).then(() => store.putDraft(snapshot));
    saveQueue.catch(() => { storageFailed = true; say('草稿未保存', '浏览器存储不可用，请勿刷新。上传失败时可保留文件重试。'); });
  }
  function syncLock() {
    if (!global.state) return;
    if (game.submittedId) {
      if (global.state.noAiMode === 'ch2_meditate') { global.state.noAiActive=false; global.state.noAiMode='jinzifa'; }
      return;
    }
    if (game.thinking && !game.thoughtDone) { global.state.noAiActive=true; global.state.noAiMode='ch2_meditate'; }
    else if (global.state.noAiMode === 'ch2_meditate') { global.state.noAiActive=false; global.state.noAiMode='jinzifa'; }
  }
  function progress() {
    const ch=chapter(); global.DaoanQualification.sync(2);
    const done=!!game.submittedId;
    const hasProgress=!!(done||game.accepted||game.thinking||game.thoughtDone||Object.keys(game.decisions||{}).length>0);
    ch.completed=done;
    ch.started=hasProgress;
    ch.shrineBlossom=done;
    ch.score={state:'待上传',ai:null,total:null,uploadOnly:true};
    if(game.thoughtDone) { ch.noAiPassed=true; ch.doneMeditations=1; }
    if(done) { ch.status='completed'; ch.access='已解锁'; ch.statusLabel='已上传'; ch.shrineBlossom=true; ch.score={state:'已上传 · 教师可查看',ai:null,total:null,uploadOnly:true}; }
    else if(hasProgress) { ch.status='in_progress'; ch.access='已解锁'; ch.statusLabel='取证进行中'; }
    else { ch.status='unlocked'; ch.statusLabel='待取证'; }
    global.DaoanChapterAccess?.sync?.();
  }
  async function init() {
    try {
      const saved=await store.getDraft();
      if(saved?.data) game={...defaults(),...saved.data,saving:false};
      if(game.step==='workshop') game.step='submit';
      if(game.thinking&&!game.thoughtDone&&!game.meditationStartedAt)game.meditationStartedAt=Date.now();
      if(game.thoughtDone&&!game.meditationSealedAt)game.meditationSealedAt=Date.now();
      const who=store.identity();
      const records=(await store.list()).filter(s=>s.studentId===who.studentId&&s.classId===who.classId&&s.courseId===who.courseId&&s.chapterId===2).sort((a,b)=>b.submittedAt.localeCompare(a.submittedAt));
      if(records[0]) {
        const proc=records[0].process||{};
        // P1-1: ONLY trust serverMeditation answers & elapsedSeconds when serverVerified === true!
        const verifiedSrvMed=(proc.serverMeditation&&proc.serverMeditation.serverVerified===true)?proc.serverMeditation:null;
        const srvNotes=verifiedSrvMed?(verifiedSrvMed.answers||verifiedSrvMed.notes||null):null;
        game={...defaults(),...structuredClone(proc),submittedId:records[0].id,submittedAt:records[0].submittedAt,submission:records[0],saving:false,thinking:false,thoughtDone:!!verifiedSrvMed||!!proc.thoughtDone,step:'submit'};
        if(srvNotes&&typeof srvNotes==='object'){
          if(srvNotes.what!=null)game.judgment=String(srvNotes.what);
          if(srvNotes.why!=null)game.rationale=String(srvNotes.why);
        }
        if(verifiedSrvMed&&Number.isFinite(Number(verifiedSrvMed.serverElapsedSeconds))){
          game.meditationElapsedSeconds=Number(verifiedSrvMed.serverElapsedSeconds);
          game.meditationSealedAt=Date.parse(verifiedSrvMed.sealedAt)||verifiedSrvMed.sealed||game.meditationSealedAt;
        }
        try { localStore.removeItem(lockKey()); } catch {}
      } else {
        try { if(localStore.getItem(lockKey())==='locked') { game.thinking=true; game.thoughtDone=false; } } catch { lockMirrorFailed=true; }
        // Authoritative server reconciliation for Ch2 meditation state
        if(global.__DAOAN_AUTH__?.mode==='student'&&!global.DaoanReview?.active){
          const srvCh2=store.getServerChapterProgress?.(2);
          if(srvCh2){
            const srvMed=srvCh2.meditationData||{};
            const srvNotes=srvMed.sealedNotes||srvMed.notes||null;
            if(srvCh2.meditationSealedAt){
              game.thoughtDone=true; game.thinking=false;
              game.meditationSealedAt=Date.parse(srvCh2.meditationSealedAt)||game.meditationSealedAt||Date.now();
              if(srvCh2.meditationStartedAt) game.meditationStartedAt=Date.parse(srvCh2.meditationStartedAt)||game.meditationStartedAt;
              if(Number.isFinite(Number(srvMed.serverElapsedSeconds))) game.meditationElapsedSeconds=Number(srvMed.serverElapsedSeconds);
              // P1-1: Server sealedNotes strictly win on refresh!
              if(srvNotes&&typeof srvNotes==='object'){
                if(srvNotes.what!=null)game.judgment=String(srvNotes.what);
                if(srvNotes.why!=null)game.rationale=String(srvNotes.why);
              }
              try { localStore.removeItem(lockKey()); } catch {}
            } else if(srvCh2.meditationActive){
              game.thinking=true; game.thoughtDone=false;
              game.meditationStartedAt=Date.parse(srvCh2.meditationStartedAt)||game.meditationStartedAt||Date.now();
              try { localStore.setItem(lockKey(),'locked'); } catch {}
            } else if(game.thinking&&!game.thoughtDone){
              game.thinking=false;
              try { localStore.removeItem(lockKey()); } catch {}
            }
          }
        }
      }
    } catch { loadError='无法读取本地记录，请检查浏览器存储权限后刷新；当前不能可靠提交。'; }
    loaded=true; syncLock(); progress();
    global.updateChrome();
    if(global.state.view==='project'&&global.state.activeChapterId===2) renderProject();
    else if(global.state.view==='home') global.renderHome();
  }
  function go(step) {
    if(step==='workshop') step='submit';
    if(!loaded || game.saving) return;
    if(global.DaoanReview?.active){if(!STEPS.some(s=>s[0]===step))return;game.step=step;global.state.projTab=step;renderProject();return;}
    if(game.submittedId) {
      if(!STEPS.some(s=>s[0]===step)) return;
      if(step==='brief'&&game.step!=='brief') missionScrollFresh = true;
      game.step=step; global.state.projTab=step; global.playSfx('playScrollTurn'); renderProject(); return;
    }
    if(!STEPS.some(s=>s[0]===step)) return;
    if(game.thinking&&!game.thoughtDone&&step!=='meditate'){say('独立首判尚未封签','请先完成首判与依据，再离开静思。');step='meditate';}
    if(!['brief','qual'].includes(step)&&!global.DaoanQualification.canEnter(2)&&!(game.thinking&&!game.thoughtDone&&step==='meditate'))step='qual';
    if(step==='brief'&&game.step!=='brief') missionScrollFresh = true;
    game.step=step; global.state.projTab=step; remember(); global.playSfx('playScrollTurn'); renderProject();
  }
  const choices = [['fact','可核事实'],['verify','待核线索'],['exclude','排除材料']];
  let atlasCamera = { scale:1, x:0, y:0 }, atlasDrag = null;
  function atlasTransform() {
    const camera=document.getElementById('ch2AtlasCamera');
    if(camera) camera.setAttribute('transform',`translate(${atlasCamera.x} ${atlasCamera.y}) scale(${atlasCamera.scale})`);
    const level=document.getElementById('ch2ZoomLevel');
    if(level)level.textContent=Math.round(atlasCamera.scale*100)+'%';
  }
  function zoomAtlas(change) {
    const next=Math.max(1,Math.min(2.4,atlasCamera.scale+change));
    const ratio=next/atlasCamera.scale;
    atlasCamera.x=340-(340-atlasCamera.x)*ratio;atlasCamera.y=224-(224-atlasCamera.y)*ratio;atlasCamera.scale=next;
    if(next===1)atlasCamera={scale:1,x:0,y:0};
    atlasTransform();
  }
  function bindAtlas() {
    const board=document.getElementById('ch2AtlasBoard');
    if(!board)return;
    atlasTransform();
    board.addEventListener('wheel',event=>{if(!event.ctrlKey)return;event.preventDefault();zoomAtlas(event.deltaY<0?.12:-.12);},{passive:false});
    board.addEventListener('pointerdown',event=>{
      if(atlasCamera.scale===1||event.target.closest('.ch2-piece'))return;
      atlasDrag={id:event.pointerId,x:event.clientX,y:event.clientY,tx:atlasCamera.x,ty:atlasCamera.y};board.setPointerCapture(event.pointerId);board.classList.add('is-panning');
    });
    board.addEventListener('pointermove',event=>{if(!atlasDrag||event.pointerId!==atlasDrag.id)return;const ratio=680/board.getBoundingClientRect().width;atlasCamera.x=atlasDrag.tx+(event.clientX-atlasDrag.x)*ratio;atlasCamera.y=atlasDrag.ty+(event.clientY-atlasDrag.y)*ratio;atlasTransform();});
    const stop=()=>{atlasDrag=null;board.classList.remove('is-panning');};board.addEventListener('pointerup',stop);board.addEventListener('pointercancel',stop);
    board.addEventListener('dragover',event=>{const piece=event.target.closest('.ch2-piece');if(piece){event.preventDefault();board.querySelectorAll('.is-drop-target').forEach(el=>el.classList.remove('is-drop-target'));piece.classList.add('is-drop-target');}});
    board.addEventListener('dragleave',event=>event.target.closest('.ch2-piece')?.classList.remove('is-drop-target'));
    board.addEventListener('drop',event=>{event.preventDefault();const piece=event.target.closest('.ch2-piece');const id=event.dataTransfer.getData('text/daoan-clue');if(piece&&cards.some(c=>c.id===id&&id!=='W2'&&game.decisions[id])){game.focusRole=Number(piece.dataset.role);global.DaoanCh2.bindEvidence(game.focusRole,id,true);}});
    document.querySelectorAll('.ch2-clue-chip[draggable="true"]').forEach(chip=>chip.addEventListener('dragstart',event=>{
      const id=chip.dataset.clue;
      if(id&&event.dataTransfer){event.dataTransfer.setData('text/daoan-clue',id);event.dataTransfer.effectAllowed='copy';}
    }));
    document.querySelectorAll('.ch2-clue-handle').forEach(handle=>handle.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      event.preventDefault();event.stopPropagation();
      const id=handle.dataset.clue;
      const ghost=document.createElement('div');ghost.className='ch2-drag-ghost';ghost.textContent=id+' · 系入证据';document.body.append(ghost);
      const controller=new AbortController();let target=null;
      const move=e=>{
        ghost.style.left=e.clientX+14+'px';ghost.style.top=e.clientY+14+'px';
        target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.ch2-piece');
        board.querySelectorAll('.is-drop-target').forEach(el=>el.classList.remove('is-drop-target'));target?.classList.add('is-drop-target');
      };
      const stop=e=>{
        const chosen=target;controller.abort();ghost.remove();board.querySelectorAll('.is-drop-target').forEach(el=>el.classList.remove('is-drop-target'));
        if(e.type==='pointerup'&&chosen){game.focusRole=Number(chosen.dataset.role);global.DaoanCh2.bindEvidence(game.focusRole,id,true);}
      };
      move(event);document.addEventListener('pointermove',move,{signal:controller.signal});document.addEventListener('pointerup',stop,{signal:controller.signal});document.addEventListener('pointercancel',stop,{signal:controller.signal});
    }));
  }
  // Five interlocking pieces share the exact same curved seams, including opposing tabs.
  function puzzleEdge(from,to,tab=0) {
    const dx=to[0]-from[0],dy=to[1]-from[1],len=Math.hypot(dx,dy),u=[dx/len,dy/len],n=[u[1],-u[0]];
    const at=(offset,depth=0)=>[from[0]+u[0]*(len/2+offset)+n[0]*depth*tab,from[1]+u[1]*(len/2+offset)+n[1]*depth*tab].join(' ');
    if(!tab)return `L ${to.join(' ')}`;
    return `L ${at(-12)} C ${at(-12,6)} ${at(-23,6)} ${at(-23,18)} C ${at(-23,36)} ${at(23,36)} ${at(23,18)} C ${at(23,6)} ${at(12,6)} ${at(12)} L ${to.join(' ')}`;
  }
  function piecePath(x,y,width,height,tabs) {
    const a=[x,y],b=[x+width,y],c=[x+width,y+height],d=[x,y+height];
    return `M ${a.join(' ')} ${puzzleEdge(a,b,tabs[0])} ${puzzleEdge(b,c,tabs[1])} ${puzzleEdge(c,d,tabs[2])} ${puzzleEdge(d,a,tabs[3])} Z`;
  }
  function lowerPiece(left) {
    // The upper row has three pieces; the lower row has two. Only outer upper
    // pieces have a horizontal tab, keeping the central T junction continuous.
    if(left) return `M 40 220 ${puzzleEdge([40,220],[240,220],-1)} L 340 220 ${puzzleEdge([340,220],[340,400],1)} L 40 400 Z`;
    return `M 340 220 L 440 220 ${puzzleEdge([440,220],[640,220],-1)} L 640 400 L 340 400 ${puzzleEdge([340,400],[340,220],-1)} Z`;
  }
  function puzzleBoard() {
    const paths=[piecePath(40,40,200,180,[0,1,1,0]),piecePath(240,40,200,180,[0,1,0,-1]),piecePath(440,40,200,180,[0,0,1,-1]),lowerPiece(true),lowerPiece(false)];
    const centers=[[140,130],[340,130],[540,130],[190,310],[490,310]];
    const labels=[['机动车','驾驶员'],['电动车','骑乘者'],['行人'],['道路环境'],['调查者']];
    const joined=roles.filter((_,i)=>(game.assignments[i]||[]).length).length;
    return `<div class="ch2-puzzle"><div class="ch2-atlas-head"><div class="ch2-atlas-head-left"><span>兼听舆图</span><b>${joined}</b><small> / 5 方已拼亮</small></div><div class="ch2-atlas-controls"><button type="button" onclick="DaoanCh2.zoomAtlas(.2)" aria-label="放大兼听舆图">＋</button><span id="ch2ZoomLevel">100%</span><button type="button" onclick="DaoanCh2.zoomAtlas(-.2)" aria-label="缩小兼听舆图">－</button><button type="button" onclick="DaoanCh2.resetAtlas()">复位</button></div></div><div class="ch2-atlas-viewport"><svg id="ch2AtlasBoard" class="ch2-puzzle-board" viewBox="0 0 680 436" role="group" aria-label="五方兼听拼图，点击或拖入右侧线索关联证据">
      <defs><filter id="ch2-piece-shadow" x="-20%" y="-25%" width="150%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000" flood-opacity=".65"/><feDropShadow dx="0" dy="0" stdDeviation="3" flood-color="#c7b477" flood-opacity=".2"/></filter><radialGradient id="ch2-map-haze"><stop stop-color="#b4bd8f" stop-opacity=".06"/><stop offset="1" stop-color="#061416" stop-opacity=".62"/></radialGradient><pattern id="ch2-road-art" x="40" y="40" width="600" height="360" patternUnits="userSpaceOnUse"><image href="assets/ch2-road-atlas.svg" width="600" height="360"/></pattern><pattern id="ch2-chart-grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#b6b18b" stroke-opacity=".1"/></pattern></defs>
      <g id="ch2AtlasCamera"><rect x="6" y="6" width="668" height="422" fill="url(#ch2-chart-grid)"/><ellipse cx="340" cy="218" rx="325" ry="200" fill="url(#ch2-map-haze)"/>
      <g class="ch2-map-calibration" aria-hidden="true"><path d="M16 40h10m-10 90h10m-10 90h10m-10 90h10m-10 90h10M654 40h10m-10 90h10m-10 90h10m-10 90h10m-10 90h10"/><text x="32" y="26">SHOU WANG · FIELD ATLAS</text><text x="509" y="422">拖拽或点选右侧线索拼入</text></g>
      ${paths.map((path,i)=>{const ids=game.assignments[i]||[],lit=ids.length>0,[x,y]=centers[i];const titles=ids.map(id=>cards.find(c=>c.id===id)?.title).filter(Boolean);const slotText=lit?`✓ 已拼 ${ids.length} 条 (${ids.slice(0,2).join('·')}${ids.length>2?'…':''})`:'＋ 拖入/点选右侧线索';return `<g class="ch2-piece ${lit?'is-lit':''}" data-role="${i}" role="button" tabindex="0" aria-pressed="${game.focusRole===i}" aria-label="${roles[i]}，${lit?'已系 '+titles.join('、'):'待关联证据'}" onclick="DaoanCh2.selectRole(${i})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();DaoanCh2.selectRole(${i})}"><path class="ch2-piece-shape" d="${path}"/><path class="ch2-piece-scenery" d="${path}" fill="url(#ch2-road-art)"/><path class="ch2-map-veil" d="${path}"/><path class="ch2-piece-edge" d="${path}"/><path class="ch2-piece-ripple" d="${path}"/><g class="ch2-piece-label" text-anchor="middle"><rect class="ch2-label-scrim" x="${x-84}" y="${y-68}" width="168" height="142" rx="6"/><text class="ch2-piece-number" x="${x}" y="${y-44}">${['壹','贰','叁','肆','伍'][i]} · ${lit?'已拼亮':'待拼入'}</text>${labels[i].map((label,j)=>`<text class="ch2-piece-name" x="${x}" y="${y+(labels[i].length===1?-6:-16)+j*26}">${label}</text>`).join('')}<rect class="ch2-piece-slot ${lit?'is-lit':''}" x="${x-74}" y="${y+32}" width="148" height="28" rx="6"/><text class="ch2-piece-state ${lit?'is-lit':''}" x="${x}" y="${y+50}">${slotText}</text><path class="ch2-piece-marker" transform="translate(${x},${y-76})" d="M0-5 5 0 0 5-5 0Z"/></g></g>`;}).join('')}
      </g></svg></div><div class="ch2-atlas-role-list" aria-label="切换当前拼片">${roles.map((r,i)=>{const cnt=(game.assignments[i]||[]).length;return `<button type="button" class="ch2-role-pill ${cnt?'is-lit':''}" aria-pressed="${game.focusRole===i}" onclick="DaoanCh2.selectRole(${i})"><span>${['壹','贰','叁','肆','伍'][i]} · ${r}</span><small>${cnt?`✓ ${cnt}条`:'待拼'}</small></button>`;}).join('')}</div></div>`;
  }
  function evidence() {
    const read=Object.keys(game.decisions).length;
    return `<div class="ui-stage-bar ch2-stage-bar">
        <div class="ui-stage-bar-left">
          <h2 class="ui-stage-bar-title">四类线索取证</h2>
          <span class="ui-badge ${read===cards.length?'ui-badge-jade':'ui-badge-gold'}">已辨 ${read} / ${cards.length} 张</span>
        </div>
        <div class="ui-stage-bar-right ch2-sources" role="tablist" aria-label="四类线索来源切换">${sources.map((s,i)=>`<button type="button" class="ch2-token" role="tab" aria-pressed="${game.source===i}" onclick="DaoanCh2.selectSource(${i})">${s} · ${cards.filter(c=>c.source===i&&game.decisions[c.id]).length}/${cards.filter(c=>c.source===i).length}</button>`).join('')}</div>
      </div>
      <div class="ch2-meter"><i style="width:${read/cards.length*100}%"></i></div>
      ${cards.filter(c=>c.source===game.source).map(c=>`<article class="ch2-clue"><div class="ch2-kicker">${esc(c.title)}</div><p>${esc(c.text)}</p><div class="daoan-choice-bar"><span class="daoan-choice-label">归类判定：</span><div class="ch2-options daoan-choice-group" role="group" aria-label="${esc(c.title)}归类判定">${choices.map(([v,label])=>{const tone=v==='fact'?'jade':v==='verify'?'amber':'vermilion';return `<button type="button" class="daoan-choice-btn" data-tone="${tone}" aria-pressed="${game.decisions[c.id]===v}" onclick="DaoanCh2.classify('${c.id}','${v}')">${label}</button>`;}).join('')}</div></div>${game.decisions[c.id]?'<div class="ch2-feedback" role="status">✓ 归类已记录 · 呈卷后可回顾原答与参考解析</div>':''}</article>`).join('')}
      <div class="ch2-actions">${btn('五方拼图 →',"go('puzzle')",true)}<span class="ch2-status">可随时修正，不因答错锁关</span></div>`;
  }
  function puzzle() {
    const idx=game.focusRole, ids=game.assignments[idx]||[];
    const joined=roles.filter((_,i)=>(game.assignments[i]||[]).length).length;
    const availableCards=cards.filter(c=>c.id!=='W2'&&game.decisions[c.id]);
    const choiceLabel=v=>(choices.find(([k])=>k===v)?.[1]||'已辨认');
    const deckHtml=availableCards.length
      ? `<div class="ch2-clue-deck" role="group" aria-label="可拼入线索">${availableCards.map(c=>{
          const linked=ids.includes(c.id);
          return `<div class="ch2-clue-chip ${linked?'is-linked':''}" data-clue="${c.id}" draggable="true" role="button" tabindex="0" aria-pressed="${linked}" onclick="DaoanCh2.bindEvidence(${idx},'${c.id}',${!linked})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();DaoanCh2.bindEvidence(${idx},'${c.id}',${!linked})}"><span class="ch2-clue-handle" data-clue="${c.id}" title="拖入左侧任意拼片" onclick="event.stopPropagation()">⠿</span><span class="ch2-clue-chip-body"><strong>${c.id} · ${esc(c.title)}</strong><small>${esc(choiceLabel(game.decisions[c.id]))}</small></span><span class="ch2-clue-chip-action">${linked?'✓ 已关联':'＋ 关联'}</span></div>`;
        }).join('')}</div>`
      : `<div class="ch2-clue-empty"><p>请先在「二 · 四类取证」辨认线索卡，再回来拼入五方舆图。</p>${btn('前往四类取证 →',"go('evidence')",false)}</div>`;
    return `<div class="ch2-puzzle-header">
        <div class="ch2-puzzle-header-left">
          <div class="ch2-puzzle-title-row">
            <span class="ch2-kicker">五方线索拼图 · 还原同一事故</span>
            <h2>拼齐五方描述，还原经过并初判主责主因</h2>
          </div>
          <p class="ch2-puzzle-goal">同一场扬州南通西路早高峰交通事故，从 5 类交通参与者视角收集还原各方描述，拼齐后完整还原事故经过，并初步判定主要责任方与主要原因。</p>
        </div>
        <span class="ch2-puzzle-progress-pill ${joined===5?'is-done':''}">已拼亮 ${joined} / 5 方</span>
      </div>
      <div class="ch2-puzzle-workbench">
        <section class="ch2-panel ch2-puzzle-board-col">${puzzleBoard()}</section>
        <section class="ch2-panel ch2-puzzle-side-col">
          <div class="ch2-puzzle-steps-bar" aria-label="本步三步操作指引">
            <span><strong>①</strong> 点选左侧拼片</span>
            <i aria-hidden="true">→</i>
            <span><strong>②</strong> 拖入或点击下方线索关联（5 方拼齐）</span>
            <i aria-hidden="true">→</i>
            <span><strong>③</strong> 写清完整经过、主责方与主因</span>
          </div>
          <div class="ch2-puzzle-focus-head">
            <div class="ch2-puzzle-focus-row">
              <h3>当前拼片：${['壹','贰','叁','肆','伍'][idx]} · ${roles[idx]}</h3>
              <span class="ch2-puzzle-focus-badge ${ids.length?'is-lit':''}">${ids.length?`已拼 ${ids.length} 条`:'待拼入'}</span>
            </div>
            <p class="ch2-puzzle-focus-tip">把下方属于「${roles[idx]}」视角的线索拖入左侧拼片，或直接点选线索卡片完成关联。</p>
          </div>
          <div class="ch2-evidence-row">${deckHtml}</div>
          <div class="ch2-puzzle-chains">${field('chain','event','事故完整经过还原（含主要责任方与主要原因初判）','按碰撞时序写清完整经过（注明线索编号，勿补写未见事实），并写出你初步判定的主要责任方及主要诱发原因。')}${field('chain','gap','待核查疑点与缺失证据（待核链）','列出还需核实的监控轨迹、车速与操作记录、视野遮挡、头盔佩戴等缺失证据。')}</div>
          <div class="ch2-actions ch2-puzzle-actions">${btn('下一步 · 独立首判 →',"go('meditate')",true)}</div>
        </section>
      </div>`;
  }
  function analysisForPerson(i) {
    if(Object.prototype.hasOwnProperty.call(game.personAnalysis||{},i)) return game.personAnalysis[i];
    return dimensions.map((d,j)=>game.matrix?.[i+'-'+j]?.trim()?d+'：'+game.matrix[i+'-'+j]:'').filter(Boolean).join('\n\n');
  }
  function field(group,key,label,placeholder='') {
    const value=group==='root'?game[key]:group==='personAnalysis'?analysisForPerson(key):(game[group]?.[key]||'');
    return `<label class="ch2-field">${label}<textarea class="ink-textarea" placeholder="${esc(placeholder)}" ${game.submittedId||(group==='root'&&game.thoughtDone)?'readonly':''} oninput="DaoanCh2.setField('${group}','${key}',this.value)">${esc(value)}</textarea></label>`;
  }
  function matrix() {
    const who=roles[game.person];
    const donePersons=[0,1,2].filter(i=>!!analysisForPerson(i).trim()).length;
    return `<div class="ui-stage-bar ch2-stage-bar">
        <div class="ui-stage-bar-left">
          <h2 class="ui-stage-bar-title">三维人因析因</h2>
          <span class="ui-badge ${donePersons===3?'ui-badge-jade':'ui-badge-gold'}">已填 ${donePersons} / 3 类</span>
        </div>
        <div class="ui-stage-bar-right ch2-persons" role="tablist" aria-label="三类参与者切换">${roles.slice(0,3).map((r,i)=>`<button type="button" class="ch2-token" role="tab" aria-pressed="${game.person===i}" onclick="DaoanCh2.selectPerson(${i})">${r}<small data-analysis-person="${i}"> · ${analysisForPerson(i).trim()?'已填':'待填'}</small></button>`).join('')}</div>
      </div>
      <section class="ch2-panel">
        ${note('每类参与者综合分析生理、心理与行为因素，写明观察或假设、依据与待核问题。年龄、受伤或未戴头盔均不能独立替代责任认定。')}
        ${field('personAnalysis',game.person,`${who} · 生理、心理与行为综合分析`,'综合分析感知与反应、注意分配与风险感知、操作与防护行为；区分已知事实与待核假设，并注明依据。')}
        <div class="ch2-actions">${btn('前往呈卷 →',"go('submit')",true)}</div>
      </section>`;
  }
  function missingItems() {
    const items = [];
    if (!global.DaoanQualification.hasSubmitted(2)) items.push({ label: '完成本关 5 题门槛资质作答（至少提交 1 次完整 5 题）', step: 'qual', selector: '.gsStage, .ch2-stage' });
    if (!game.accepted) items.push({ label: '领取事故任务（点击“领取守护令”）', step: 'brief', selector: '.ch2-actions .chapter-action-primary' });
    const firstUnclassified = cards.find(c => !game.decisions[c.id]);
    if (firstUnclassified) items.push({ label: '辨认全部七张线索卡（尚缺：' + firstUnclassified.title + '）', step: 'evidence', selector: '.ch2-clue', extra: 'source:' + firstUnclassified.source });
    const firstMissingRole = roles.findIndex((_, i) => !(game.assignments[i] || []).length);
    if (firstMissingRole >= 0) items.push({ label: '为五方视角分别关联线索（尚缺：' + roles[firstMissingRole] + '）', step: 'puzzle', selector: '.ch2-evidence-row', extra: 'role:' + firstMissingRole });
    if (!game.chain.event?.trim() || !game.chain.gap?.trim()) items.push({ label: '填写事故完整经过（含主责主因初判）与待核查疑点', step: 'puzzle', selector: '.ch2-puzzle-chains textarea' });
    if (!game.thoughtDone) items.push({ label: '完成无 AI 独立首判并封签', step: 'meditate', selector: '#ch2MeditationStage' });
    const firstMissingPerson = [0, 1, 2].find(i => !analysisForPerson(i).trim());
    if (firstMissingPerson !== undefined) items.push({ label: '完成三类参与者综合分析（尚缺：' + roles[firstMissingPerson] + '）', step: 'matrix', selector: '.ch2-field textarea', extra: 'person:' + firstMissingPerson });
    if (!game.files.some(f => f.kind === 'slides')) items.push({ label: '上传 PPT / PPTX 方案文件（支持最大 200 MB）', step: 'submit', selector: '.ch2-upload' });
    if (!game.files.some(f => f.kind === 'audio')) items.push({ label: '上传配套音频讲解（支持最大 200 MB）', step: 'submit', selector: '.ch2-upload' });
    return items;
  }
  function missing() {
    return missingItems().map(it => it.label);
  }
  function locateMissing(step, selector, extra) {
    if (extra) {
      const [k, v] = String(extra).split(':');
      if (k === 'source' && Number.isInteger(Number(v))) game.source = Number(v);
      if (k === 'role' && Number.isInteger(Number(v))) game.focusRole = Number(v);
      if (k === 'person' && Number.isInteger(Number(v))) game.person = Number(v);
    }
    if (step && step !== game.step) {
      go(step);
    } else {
      renderProject();
    }
    setTimeout(() => {
      if (selector) global.DaoanClarity?.flashTarget?.(selector);
    }, 80);
  }
  function submitView() {
    if(game.submittedId) return receipt();
    const gapItems = missingItems();
    const gaps = gapItems.map(g => g.label);
    const missingPanel = gapItems.length && global.DaoanClarity?.renderMissingPanelHtml
      ? global.DaoanClarity.renderMissingPanelHtml(gapItems, { heading: `尚缺 ${gapItems.length} 项未完成` })
      : '';
    const preSelfReminder = global.DaoanAssessmentUI?.renderSelfEvalReminder?.(2, { theme: 'dark', submitted: false }) || '';
    return `<div class="ch2-kicker">对策工坊 · 个人呈卷匣</div><h2>把守护写进方案，呈卷归档</h2>
      <section class="ch2-panel">
        <details class="ux-step-guide"><summary>查看本步作业要求与考核要点（PPT + 音频讲解）</summary>
          <div class="ch2-deliverable-guide"><span class="ch2-stamp">护安策</span><div><h3>一份方案，四方守护</h3><p class="ch2-note">内容要求：由本人独立完成，以扬州南通西路真实案例为例，综合分析机动车驾驶员、电动车骑乘者与行人的生理、心理和行为影响因素，并围绕人、车、路、管提出针对性改善与管理对策。</p><p class="ch2-note">作业形式：制作专题 PPT（.ppt / .pptx，建议结构完整、图文并茂，15 页作质量参考，不设页数硬锁）并录制配套音频讲解（支持 MP3 / WAV / M4A / OGG / WEBM / AAC / FLAC）。</p><p class="ch2-note">考核要点：<br>（1）兼听五方证据、审慎界定待核边界，提出针对性改善与管理对策；<br>（2）PPT 结构清晰、图文并茂，音频讲解表达清楚。</p></div></div>
        </details>
        <div class="ch2-upload chapter-upload" ondragover="event.preventDefault();this.classList.add('is-over')" ondragleave="this.classList.remove('is-over')" ondrop="event.preventDefault();this.classList.remove('is-over');DaoanCh2.addFiles(event.dataTransfer.files)"><div class="chapter-upload-icon" aria-hidden="true"><svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V5m0 0-4.5 4.5M14 5l4.5 4.5"/><path d="M5 18.5v2.5a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2.5"/></svg></div><div class="chapter-upload-copy"><h3>上传专题 PPT 与音频讲解</h3><p>人、车、路、管四维改善对策直接写入 PPT 即可，拖拽或点击右侧选择文件。</p><small>.ppt / .pptx、.mp3 / .wav / .m4a / .ogg / .webm / .aac / .flac · 单份 ≤ 200 MB · 最多 6 份</small></div><div class="chapter-upload-action"><label class="chapter-upload-cta"><span>选择文件</span><span aria-hidden="true">↑</span><input id="ch2Files" type="file" multiple aria-label="选择PPT与音频成果文件" accept=".ppt,.pptx,.mp3,.wav,.m4a,.ogg,.webm,.aac,.flac" onchange="DaoanCh2.addFiles(this.files);this.value=''" ${game.saving?'disabled':''}></label><span class="chapter-upload-count" role="status">${game.files.length?'已选 '+game.files.length+' 份':'未选择文件'}</span></div></div>
        <div id="ch2UploadProgressHost">${global.DaoanClarity?.renderUploadProgressHtml?.(uploadProgress) || ''}</div>
        ${game.files.map((f,i)=>`<div class="ch2-file chapter-file-card"><span class="chapter-file-badge">${f.kind==='slides'?'PPT':'音'}</span><span class="chapter-file-copy">${esc(f.name)}<small>${f.kind==='slides'?'改善对策':'音频讲解'} · ${store.size(f.size)}</small></span><button type="button" class="chapter-file-remove" aria-label="移除${esc(f.name)}" onclick="DaoanCh2.removeFile(${i})" ${game.saving?'disabled':''}>移除</button></div>`).join('')}
        <div class="ch2-actions chapter-submit-actions">
          ${btn(game.saving?'正在呈卷…':'正式呈卷','submit()',true,!!gaps.length||game.saving||!!loadError||isPreview())}
          ${missingPanel || '<p class="ch2-status">过程与附件已收齐，可以正式呈卷。</p>'}
        </div>
        ${preSelfReminder}
        ${isPreview()?note('教师备课预览 · 可体验取证流程，不能代学生提交成果。'):''}${scopeNote()}
      </section>`;
  }
  function scopeNote() { return note('本地预览：文件保存在当前浏览器。请用同一浏览器、同一地址打开教师端查阅；尚未发送到服务器或其他设备。'); }
  function receipt() {
    const review=game.submittedId?`<details class="ch2-review"><summary>呈卷回顾 · 我的原答与参考解析</summary>${cards.map(c=>`<article class="ch2-clue"><h3>${esc(c.title)}</h3>${note('我的原答：'+esc(choices.find(([id])=>id===game.decisions[c.id])?.[1]||'未记录'))}${note('参考分类：'+esc(choices.find(([id])=>id===c.answer)[1])+'。'+esc(c.explanation))}</article>`).join('')}</details>`:'';
    const selfReminder=global.DaoanAssessmentUI?.renderSelfEvalReminder?.(2,{theme:'dark',submissionId:game.submittedId})||'';
    return `<div class="ch2-receipt ch2-complete"><span class="ch2-stamp" style="color:#c8765b;border-color:#c8765b">已呈卷</span><h2>兼听则明，守望归途</h2><p class="ch2-status">成果已上传 · 教师与 AI 循证评价同步启用</p>${note(esc(game.submittedAt?new Date(game.submittedAt).toLocaleString('zh-CN'):''))}${note('你的线索辨析、五方拼图、独立判断、三维分析和改善对策已随附件封存，系统将自动进行 AI 过程循证评价。')}${selfReminder}<div class="ch2-actions">${btn('启程卷三',"nextChapter()",true)}</div>${review}<details class="ch2-review"><summary>门槛测试回顾</summary>${global.DaoanQualification.review(global.DaoanQualification.snapshot(2), 2)}</details>${scopeNote()}</div>`;
  }
  function brief() {
    const unfurl = missionScrollFresh;
    missionScrollFresh = false;
    const ctaLabel = game.submittedId
      ? '查看已封存呈卷'
      : (global.DaoanQualification?.canEnter?.(2) ? '继续取证案台' : '启卷入关 · 进入资质门槛');
    return global.DaoanRitual.missionScroll({
      unfurl,
      label: '卷二任务书：守望归途',
      eyebrow: '第二回 · 任务书',
      seal: '任务书',
      title: '卷二 · 守望归途',
      lead: '扬州南通西路早高峰事故溯源：李某某驾小车送学先撞电动车后碰行人（1 亡 2 伤，已排除酒驾毒驾，责任调查中）。请兼听五方线索、审慎界定待核边界。',
      deliverableTitle: '最终交付要求',
      deliverableTag: 'PPT + 音频讲解 · 单份 ≤ 200 MB',
      deliverableText: '提交人、车、路、管四维改善方案专题 PPT（.ppt/.pptx）及配套音频讲解（单份 ≤ 200 MB）。',
      deliverableNote: '正式呈卷后将自动弹出官方 15% 自评窗口，也可随时在「修养 → 四方评价与画像」查看与同步。',
      stepsTitle: '本卷你要做什么',
      steps: [
        { num: '一', title: '资质门槛', desc: '完成 5 题门槛测试（答对 ≥ 3 题解锁老猴子 AI），未过也可暂不解锁继续入关。' },
        { num: '二', title: '四类取证与五方线索拼图', desc: '先辨认 7 张线索真伪，再针对同一事故从五类参与者视角拼齐各方描述，完整还原经过并初判主责方与主因。' },
        { num: '三', title: '无 AI 独立首判与三维析因', desc: '在静思室独立写下初步判断并封签，再分三类参与者完成生理、心理与行为综合分析。' },
        { num: '四', title: '上传 PPT 与音频并自评', desc: '上传改善方案 PPT 与配套音频正式呈卷，并当场完成本卷 15% 自评。' }
      ],
      ctaLabel,
      ctaId: 'acceptOrderBtn',
      ctaAttr: 'onclick="DaoanCh2.startFromMission()"'
    });
  }
  function readonlyMeditationView() {
    const proc = game.submission?.process || game;
    const verifiedSrvMed = (proc.serverMeditation && proc.serverMeditation.serverVerified === true) ? proc.serverMeditation : null;
    const sealedTs = verifiedSrvMed ? (Date.parse(verifiedSrvMed.sealedAt) || verifiedSrvMed.sealed || null) : null;
    const sealedTime = sealedTs ? new Date(sealedTs).toLocaleString('zh-CN') : '';
    const srvNotes = verifiedSrvMed ? (verifiedSrvMed.answers || verifiedSrvMed.notes || {}) : null;
    const shownJudgment = srvNotes ? (srvNotes.what ?? '') : (proc.judgment || '');
    const shownRationale = srvNotes ? (srvNotes.why ?? '') : (proc.rationale || '');
    const badgeText = verifiedSrvMed
      ? (sealedTime ? '已于 ' + esc(sealedTime) + ' 火漆封签（服务端核验）' : '已封签（服务端核验）')
      : '历史归档 · 服务端打坐记录待核验';
    return `<section class="ui-readonly-meditation-card" aria-label="卷二 · 独立首判只读回看">
      <div class="ui-readonly-meditation-head">
        <h2>四 · 无 AI 独立首判（只读回看）</h2>
        <span class="ui-badge ${verifiedSrvMed ? 'ui-badge-jade' : 'ui-badge-gold'}">${badgeText}</span>
      </div>
      <div class="ui-readonly-meditation-q">
        <label>一 · 我的初步判断</label>
        <textarea readonly>${esc(shownJudgment || '（原提交未记录）')}</textarea>
      </div>
      <div class="ui-readonly-meditation-q">
        <label>二 · 判断依据</label>
        <textarea readonly>${esc(shownRationale || '（原提交未记录）')}</textarea>
      </div>
      <div class="ch2-actions">
        ${btn('← 返回兼听拼图',"go('puzzle')",false)}
        ${btn('查看三维析因 →',"go('matrix')",false)}
        ${btn('返回呈卷页 →',"go('submit')",true)}
      </div>
    </section>`;
  }
  function applyCh2Readonly(body) {
    if (!game.submittedId || game.step === 'submit') return;
    body.querySelectorAll('textarea').forEach(el => { el.readOnly = true; });
    body.querySelectorAll('input, select').forEach(el => { el.disabled = true; });
    body.querySelectorAll('[draggable]').forEach(el => { el.draggable = false; });
    body.querySelectorAll('.daoan-choice-btn').forEach(el => { el.disabled = true; });
    body.querySelectorAll('.ch2-clue-chip').forEach(el => { el.removeAttribute('onclick'); el.removeAttribute('onkeydown'); el.style.cursor = 'default'; });
  }
  function renderProject() {
    syncLock();
    document.getElementById('projMuralBg').style.backgroundImage=`url('assets/ch2-scene-bg.jpg')`;
    document.getElementById('projVolSeal').textContent='卷二';
    document.getElementById('projTitle').textContent='守望归途 · 兼听拼图';
    document.getElementById('projMeta').textContent=`${global.D.course.className} · ${global.D.student.name} · 个人独立取证 · ${game.submittedId?'成果已上传':game.thinking&&!game.thoughtDone?'无 AI 独立首判中':'五方取证进行中'}`;
    if(global.state.projTab==='workshop') global.state.projTab='submit';
    if(STEPS.some(s=>s[0]===global.state.projTab)) game.step=global.state.projTab;
    if(!global.DaoanReview?.active&&!game.submittedId&&!['brief','qual'].includes(game.step)&&!global.DaoanQualification.canEnter(2)&&!(game.thinking&&!game.thoughtDone&&game.step==='meditate'))game.step='qual';
    const body=document.getElementById('projBody');
    if(loaded&&!loadError&&game.step==='meditate'&&!game.submittedId)global.DaoanMeditationStage.mount(2,body);
    else {
      global.DaoanMeditationStage.unmount(2);
      if (loaded && !loadError && game.step === 'brief' && global.DaoanRitual?.isMissionUnfurling?.(body)) {
        const ctaLabel = game.submittedId
          ? '查看已封存呈卷'
          : (global.DaoanQualification?.canEnter?.(2) ? '继续取证案台' : '启卷入关 · 进入资质门槛');
        global.DaoanRitual.patchMissionCta(body, ctaLabel);
        global.updateChrome();
        return;
      }
      const showReadonlyBar = !!(loaded && !loadError && game.submittedId && game.step !== 'submit');
      global.DaoanChapterPack?.setReadonlyBar?.(showReadonlyBar, { onReturn: () => global.DaoanCh2.go('submit') });
      const isScrollStep = game.step === 'brief' || game.step === 'qual';
      const stepStrip = loaded && !loadError && !isScrollStep && !game.submittedId
        ? global.DaoanClarity?.renderStepLeadHtml(STEP_LEADS[game.step]) || '' : '';
      const contentHtml = !loaded ? note('正在展开守护案卷…') : loadError ? note(esc(loadError)) : ({brief,qual:()=>global.DaoanQualification.render(2),evidence,puzzle,meditate:readonlyMeditationView,matrix,submit:submitView})[game.step]();
      body.innerHTML=`<div class="ch2-stage ch2-stage--${game.step}">${isScrollStep ? contentHtml : `<div class="ch-stage-inner">${stepStrip}${contentHtml}</div>`}</div>`;
      applyCh2Readonly(body);
      body.querySelectorAll('[data-ux-locate-step]').forEach(el => {
        el.addEventListener('click', () => locateMissing(el.getAttribute('data-ux-locate-step'), el.getAttribute('data-ux-locate-sel'), el.getAttribute('data-ux-locate-extra')));
      });
    }
    if(game.step==='puzzle')bindAtlas();
    if(storageFailed||lockMirrorFailed) body.insertAdjacentHTML('beforeend',note('浏览器存储受限，请勿刷新，检查权限后重试。'));
    global.updateChrome();
  }
  async function addFiles(list) {
    if(game.saving||game.submittedId) return;
    const errors=[];
    for(const f of Array.from(list)) {
      const ext=f.name.split('.').pop().toLowerCase();
      const kind=['ppt','pptx'].includes(ext)?'slides':['mp3','wav','m4a','ogg','webm','aac','flac'].includes(ext)?'audio':null;
      if(!kind||!f.size||f.size>200*1048576) { errors.push(f.name); continue; }
      if(game.files.length>=6) { errors.push(f.name); continue; }
      if(!game.files.some(x=>x.name===f.name&&x.size===f.size)) game.files.push({name:f.name,size:f.size,type:f.type,kind,blob:f});
    }
    remember(); renderProject();
    if(errors.length) say('部分文件未加入', '请使用支持的格式、非空且不超过 200 MB，最多六份附件：'+errors.join('、'));
  }
  async function submit() {
    if(game.saving||game.submittedId) return;
    if(isPreview()) { say('教师备课预览','预览中不能提交学生成果。'); return; }
    const gaps=missing(); if(gaps.length) { global.DaoanClarity?.revealMissingPanel?.(); say('卷宗尚未收齐',gaps.join('；')); return; }
    if(game.thinking&&!game.thoughtDone) { say('请先封存首判','独立判断完成后才能提交。'); return; }
    game.saving=true;
    const totalBytes = game.files.reduce((acc, f) => acc + (Number(f.size) || 0), 0);
    uploadProgress = { active:true, percent:0, loaded:0, total:totalBytes, fileName: game.files[0]?.name || '', index:1, count:game.files.length };
    renderProject();
    const submittedAt=new Date().toISOString();
    const id='ch2-'+(global.DaoanApi?.uuid ? global.DaoanApi.uuid() : (Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10)));
    const process=structuredClone({ qualification:global.DaoanQualification.snapshot(2), decisions:game.decisions, attempts:game.attempts, assignments:game.assignments, chain:game.chain, judgment:game.judgment, rationale:game.rationale, boundary:game.boundary, meditationStartedAt:game.meditationStartedAt, meditationSealedAt:game.meditationSealedAt, meditationElapsedSeconds:game.meditationElapsedSeconds, matrix:game.matrix, personAnalysis:Object.fromEntries([0,1,2].map(i=>[i,analysisForPerson(i)])), strategyInAttachments:true, thoughtDone:game.thoughtDone });
    try {
      await store.submit({id,...store.identity(),studentName:global.D.student.name,studentNo:global.D.student.studentNo,chapterTitle:'卷二 · 守望归途',submittedAt,files:game.files,process,assessmentMode:'teacher-view-only',viewedAt:null}, {
        onProgress: (percent, loadedBytes, total, meta) => {
          uploadProgress = { active:true, percent, loaded:loadedBytes, total, fileName:meta?.fileName || '', index:meta?.index || 1, count:meta?.count || game.files.length };
          updateUploadProgressDom();
        }
      });
      game.submittedId=id; game.submittedAt=submittedAt; game.saving=false; uploadProgress.active=false; progress(); remember();
      global.state.submittedSnapshots.unshift({ver:'卷二上传回执',time:submittedAt,chapter:'卷二',status:'已上传 · 教师可查看'});
      say('兼听则明，守望归途','成果与过程已保存至云端，系统将自动触发 AI 过程循证评价，请顺手完成本卷 15% 自评。');
      renderProject();
      global.DaoanOpenSelfEvalModal?.(2, id, { auto: true });
      return;
    } catch (err) { game.saving=false; uploadProgress.active=false; say('上传未完成', err?.message || '上传失败，文件与草稿仍保留在当前页面，请检查网络或文件后重试。'); }
    renderProject();
  }
  let sealingMeditation=false;
  async function commitMeditationSeal(started, sealedAt, elapsedSeconds, notes){
    if(game.thoughtDone||game.submittedId)return {ok:true,evicted:false};
    if(sealingMeditation)return {ok:false,message:'正在封签提交中，请稍候…'};
    const j=String(notes?.what??game.judgment??'');
    const r=String(notes?.why??game.rationale??'');
    game.meditationStartedAt=started||game.meditationStartedAt||Date.now();
    game.judgment=j;game.rationale=r;
    if(!j.trim()||!r.trim()){
      say('请留下完整的独立判断','填写初步判断与判断依据；不要求特定责任答案。');
      return {ok:false,message:'请完整填写初步判断与判断依据后再封签。'};
    }
    let finalJudgment=j,finalRationale=r;
    let finalStartedAt=game.meditationStartedAt||Date.now();
    let finalElapsed=Number.isFinite(Number(elapsedSeconds))
      ? Math.max(0,Math.floor(Number(elapsedSeconds)))
      : Math.max(0,Math.floor((Date.now()-finalStartedAt)/1000));
    const useCloud=!!(global.DaoanApi&&global.__DAOAN_AUTH__?.mode==='student'&&!global.DaoanReview?.active);
    // Persist user draft before calling server so answers are never lost on network/503 error.
    game.thinking=true;game.thoughtDone=false;
    try{localStore.setItem(lockKey(),'locked');}catch{lockMirrorFailed=true;}
    remember();
    if(useCloud){
      sealingMeditation=true;
      try{
        const sealRes = await store.completeMeditationSafe(2,{notes:{what:j,why:r},elapsed_seconds:finalElapsed});
        const srvProg=sealRes?.progress||null;
        const srvMed=srvProg?.meditationData||{};
        if(srvProg?.meditationSealedAt){
          sealedAt = Date.parse(srvProg.meditationSealedAt) || sealedAt;
        }
        if(srvProg?.meditationStartedAt){
          finalStartedAt = Date.parse(srvProg.meditationStartedAt) || finalStartedAt;
        }
        if(Number.isFinite(Number(srvMed.serverElapsedSeconds))){
          finalElapsed = Number(srvMed.serverElapsedSeconds);
        }
        // P1-1: On alreadySealed, server sealedNotes ALWAYS win!
        const srvSealedNotes=srvMed.sealedNotes||srvMed.notes;
        if(sealRes?.alreadySealed&&srvSealedNotes&&typeof srvSealedNotes==='object'){
          if(srvSealedNotes.what!=null)finalJudgment=String(srvSealedNotes.what);
          if(srvSealedNotes.why!=null)finalRationale=String(srvSealedNotes.why);
        }
      }catch(err){
        sealingMeditation=false;
        const needStart=!!(err?.status===409&&err?.code==='MEDITATION_NOT_ACTIVE'&&err?.alreadySealed===false);
        if(needStart){
          game.thinking=false;game.meditationStartedAt=null;
          try{localStore.removeItem(lockKey());}catch{}
          remember();
        }
        syncLock();progress();global.updateChrome();
        say('云端封签未完成',(err?.message||'服务端暂时不可用')+'，已保留你的作答。');
        return {ok:false,resetToStart:needStart,message:err?.message||'云端封签未完成，已保留你的作答，请稍后重试。'};
      }
      sealingMeditation=false;
    }
    game.judgment=finalJudgment;game.rationale=finalRationale;
    game.meditationStartedAt=finalStartedAt;
    game.thoughtDone=true;game.thinking=false;
    game.meditationSealedAt=sealedAt||Date.now();
    game.meditationElapsedSeconds=finalElapsed;
    try{localStore.removeItem(lockKey());}catch{lockMirrorFailed=true;}
    syncLock();progress();remember();global.updateChrome();
    const evicted=!!global.DaoanChapterAccess?.enforceMounted?.({reason:'recovery_done'});
    return {ok:true,evicted,startedAt:finalStartedAt,sealedAt:game.meditationSealedAt,elapsedSeconds:finalElapsed,notes:{what:finalJudgment,why:finalRationale}};
  }
  const meditationHost={
    loadForStage:()=>({v:3,scene:'sit',started:game.meditationStartedAt||(game.thoughtDone?game.meditationSealedAt:null),sealed:game.thoughtDone?game.meditationSealedAt:null,elapsedSeconds:game.meditationElapsedSeconds,notes:{what:game.judgment,why:game.rationale},skip:false}),
    owner:()=>({name:global.D.student.name,className:global.D.course.className}),
    async startMeditation(){
      if(game.thoughtDone||game.submittedId)return {ok:true,alreadySealed:true,sealedAt:game.meditationSealedAt||Date.now(),startedAt:game.meditationStartedAt||game.meditationSealedAt||Date.now(),elapsedSeconds:game.meditationElapsedSeconds??0,notes:{what:game.judgment,why:game.rationale}};
      const useCloud=!!(global.DaoanApi&&global.__DAOAN_AUTH__?.mode==='student'&&!global.DaoanReview?.active);
      if(useCloud){
        try{
          const res=await store.startMeditationSafe(2);
          if(res.alreadySealed){
            const srvMed=res.progress?.meditationData||{};
            const srvNotes=srvMed.sealedNotes||srvMed.notes;
            game.thoughtDone=true;game.thinking=false;
            game.meditationSealedAt=Date.parse(res.progress?.meditationSealedAt)||Date.now();
            game.meditationStartedAt=Date.parse(res.progress?.meditationStartedAt)||game.meditationSealedAt;
            game.meditationElapsedSeconds=Number.isFinite(Number(srvMed.serverElapsedSeconds))?Number(srvMed.serverElapsedSeconds):0;
            // P1-1: Server sealedNotes strictly win on alreadySealed!
            if(srvNotes&&typeof srvNotes==='object'){
              if(srvNotes.what!=null)game.judgment=String(srvNotes.what);
              if(srvNotes.why!=null)game.rationale=String(srvNotes.why);
            }
            try{localStore.removeItem(lockKey());}catch{}
            syncLock();progress();remember();global.updateChrome();
            return {ok:true,alreadySealed:true,sealedAt:game.meditationSealedAt,startedAt:game.meditationStartedAt,elapsedSeconds:game.meditationElapsedSeconds,notes:{what:game.judgment,why:game.rationale}};
          }
          game.meditationStartedAt=Date.parse(res.progress?.meditationStartedAt)||Date.now();
        }catch(err){
          say('云端启动打坐失败',(err?.message||'服务端暂时不可用')+'，请检查网络后重试。');
          return {ok:false,message:err?.message||'无法连接服务端启动打坐，请检查网络后重试。'};
        }
      }else{
        game.meditationStartedAt=game.meditationStartedAt||Date.now();
      }
      game.thinking=true;game.thoughtDone=false;
      try{localStore.setItem(lockKey(),'locked');}catch{lockMirrorFailed=true;}
      syncLock();progress();remember();global.updateChrome();
      return {ok:true,alreadySealed:false,startedAt:game.meditationStartedAt};
    },
    completeSeal(candidate){
      return commitMeditationSeal(candidate?.started,candidate?.sealed,candidate?.elapsedSeconds,candidate?.notes);
    },
    persist(saved){
      if(game.thoughtDone||game.submittedId)return true;
      game.meditationStartedAt=saved.started;game.judgment=saved.notes.what||'';game.rationale=saved.notes.why||'';
      const wantsSeal=!!(saved.sealed&&saved.started&&game.judgment.trim()&&game.rationale.trim());
      if(wantsSeal){
        const useCloud=!!(global.DaoanApi&&global.__DAOAN_AUTH__?.mode==='student'&&!global.DaoanReview?.active);
        if(useCloud){
          commitMeditationSeal(saved.started,saved.sealed,saved.elapsedSeconds,saved.notes);
          return true;
        }
        game.thoughtDone=true;game.thinking=false;game.meditationSealedAt=saved.sealed;game.meditationElapsedSeconds=saved.elapsedSeconds;
      }else{
        game.thinking=!!saved.started;
      }
      try{if(game.thinking)localStore.setItem(lockKey(),'locked');else localStore.removeItem(lockKey());}catch{lockMirrorFailed=true;}
      syncLock();progress();remember();global.updateChrome();
      if(wantsSeal) global.DaoanChapterAccess?.enforceMounted?.({reason:'recovery_done'});
      return true;
    },
    receive(){syncLock();global.updateChrome();},next(){if(global.DaoanChapterAccess?.enforceMounted?.({reason:'recovery_done'}))return;if(game.thoughtDone)go('matrix');}
  };
  const getMeditationProfile=()=>({tag:'卷二 · 独立首判',nextLabel:'展开三维分析',sealedNote:'独立首判已封签，可继续三维分析',questions:[
    {key:'what',label:'一 · 我的初步判断',placeholder:'你认为主责在谁？可以提出有依据的初步判断，也可以说明证据不足、暂不能判断。'},
    {key:'why',label:'二 · 判断依据',placeholder:'引用具体线索，区分风险分析与最终责任认定，同时说明其证明限度。'}
  ]});
  global.DaoanCh2={
    getHeader,
    STEPS,meditationHost,getMeditationProfile,pause:value=>global.DaoanMeditationStage.pause(2,value),syncSound:()=>global.DaoanMeditationStage.syncSound(2),getState:()=>game,init,renderProject,go,addFiles,submit,syncProgress:progress,zoomAtlas,
    resetAtlas(){atlasCamera={scale:1,x:0,y:0};atlasTransform();},
    startFromMission(){game.accepted=true;remember();if(game.submittedId){go('submit');return;}go(global.DaoanQualification.canEnter(2)?'evidence':'qual');},
    accept(){game.accepted=true;remember();go(global.DaoanQualification.canEnter(2)?'evidence':'qual');},
    selectSource(i){game.source=i;remember();renderProject();},
    classify(id,value){if(game.submittedId)return;const c=cards.find(c=>c.id===id);if(!c||!choices.some(x=>x[0]===value))return;game.decisions[id]=value;game.attempts.push({id,value,correct:value===c.answer,time:new Date().toISOString()});remember();global.playSfx('playSeal');renderProject();},
    selectRole(i){game.focusRole=i;renderProject();},
    bindEvidence(i,id,on){if(game.submittedId)return;const ids=new Set(game.assignments[i]||[]);on?ids.add(id):ids.delete(id);game.assignments[i]=[...ids];remember();renderProject();if(on){const piece=document.querySelector(`.ch2-piece[data-role="${i}"]`);piece?.classList.add('just-linked');global.playSfx('playSeal');}},
    setField(group,key,value){if(game.submittedId||(group==='root'&&game.thoughtDone))return;if(group==='root')game[key]=value;else {game[group]??={};game[group][key]=value;}if(group==='personAnalysis'){const badge=document.querySelector(`[data-analysis-person="${key}"]`);if(badge)badge.textContent=' · '+(value.trim()?'已填写':'待填写');}remember();},
    selectPerson(i){game.person=i;remember();renderProject();},
    startThinking(){if(global.state.noAiActive&&global.state.noAiMode!=='ch2_meditate'){say('另一静思尚未完成','请先完成当前无 AI 环节。');return;}game.thinking=true;game.meditationStartedAt??=Date.now();if(global.DaoanApi&&global.__DAOAN_AUTH__?.mode==='student'&&!global.DaoanReview?.active){global.DaoanApi.startMeditation(2).catch(()=>{});}try{localStore.setItem(lockKey(),'locked');}catch{lockMirrorFailed=true;}syncLock();remember();renderProject();},
    async finishThinking(){
      const res=await commitMeditationSeal(game.meditationStartedAt,Date.now(),Math.max(0,Math.floor((Date.now()-(game.meditationStartedAt||Date.now()))/1000)),{what:game.judgment,why:game.rationale});
      if(!res.ok||res.evicted)return res;
      renderProject();
      return res;
    },
    removeFile(i){if(game.saving||game.submittedId)return;game.files.splice(i,1);remember();renderProject();},
    nextChapter(){global.openProject(3,'brief');},
    renderReceipt:receipt
  };
  global.addEventListener('pagehide',()=>{if(loaded)remember();});
})(window);
