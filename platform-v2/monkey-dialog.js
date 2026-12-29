/* Shared avatar, copper lock and dialogue drawer for all six chapters. */
(function(global){
  'use strict';
  const instances=new WeakMap(),controllers=new Set();
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function mount(root,options){
    let controller=instances.get(root);
    if(controller){controller.configure(options);return controller;}
    let config=options,opened=false,lockOpen=false,draft='',focusReturn=null;
    const doc=root.ownerDocument,agent=global.DaoanMonkeyAgent;
    function close(){opened=false;lockOpen=false;render();focusReturn?.isConnected&&focusReturn.focus({preventScroll:true});}
    function render(){
      if(!root.isConnected)return;
      const st=agent.getState(),profile=agent.profile(config.chapterId),hidden=!!config.hidden?.()||global.state?.view!=='project'||global.state?.activeChapterId!==config.chapterId;
      root.hidden=hidden;root.inert=hidden;
      if(hidden){opened=false;lockOpen=false;root.replaceChildren();return;}
      const locked=!!config.locked(),image=new URL('ch1-guanlan/assets/old-monkey-avatar.jpg',global.location.href).href;
      if(locked)opened=false;
      const active=doc.activeElement,isInput=active===root.querySelector('#mfInput'),selection=isInput?[active.selectionStart,active.selectionEnd]:null;
      const input=root.querySelector('#mfInput');if(input)draft=input.value;
      const messages=st.messages||[],online=!!(st.serviceStatus?.online&&st.serviceStatus?.configured),prompts=agent.getQuickPrompts({chapterId:config.chapterId});
      const welcome=`<div class="mfMsg isAssistant"><div class="mfMsgWho"><span>老猴子 · DeepSeek</span><span>契约已启</span></div><div class="mfMsgBody mk-md"><p class="mk-p">${esc(profile.welcome)}</p></div></div><div class="mfWelcomeQuick" role="group" aria-label="${esc(profile.title)}快捷开场提问"><div class="mfWelcomeQuickTitle">常用开场提问（点选或发问后自动收起）</div><div class="mfWelcomeQuickGrid">${prompts.map((q,i)=>`<button type="button" class="mfQuickChip" data-mf-quick="${i}">${esc(q)}</button>`).join('')}</div></div>`;
      root.innerHTML=`${locked&&lockOpen?`<div class="monkeyGatePopover" role="dialog" aria-label="老猴子法器待唤醒提示"><div class="mgpHead"><span class="mgpBadge">资质未启 · 老猴子铜锁中</span><button class="mgpCloseBtn" data-monkey="close" aria-label="收起提示">×</button></div><p class="mgpText">${esc(profile.title)}：答对 ≥ 3 题即启老猴子（每题 2 分，满分 10 分）；已有任务记录保留。</p><button class="mgpGoBtn" data-monkey="gate">前往本关资质测试 →</button></div>`:''}
      ${opened?`<div class="monkeyFloatBackdrop" data-monkey="close" aria-hidden="true"></div><aside id="monkeyFloatDrawer" class="monkeyFloatDrawer" role="dialog" aria-label="老猴子 DeepSeek 对话抽屉"><header class="mfHead"><img class="mfHeadAvatar" src="${image}" alt="老猴子"><div class="mfHeadText"><div class="mfHeadTitleRow"><span class="mfHeadTitle">老猴子 · DeepSeek</span><span class="mfConnDot ${online?'isOnline':'isOffline'}">${esc(st.gatewayShortLabel)}</span></div><div class="mfHeadSub">${esc(profile.title)} · 与顶栏及行囊「法器」实时互通</div></div><div class="mfHeadActions">${messages.length?'<button class="mfClearBtn" data-monkey="clear">新开对话</button>':''}<button class="mfCloseBtn" data-monkey="close" aria-label="收起老猴子对话">×</button></div></header><div class="mfLog" id="mfLog" role="log" aria-live="polite">${!messages.length?welcome:messages.map(m=>`<div class="mfMsg ${m.role==='user'?'isUser':'isAssistant'}"><div class="mfMsgWho"><span>${m.role==='user'?'天命人':'老猴子 · '+(m.provider==='offline-fallback'?'离线引擎':'DeepSeek')}</span><span>${esc(m.time)}</span></div><div class="mfMsgBody ${m.role==='user'?'isPlain':'mk-md'}">${m.role==='user'?esc(m.text):agent.renderMarkdown(m.text)}</div></div>`).join('')}${st.isPending?'<div class="mfMsg isAssistant"><span class="mfThinkingBody">老猴子正在推演，请稍候…</span></div>':''}</div><form class="mfForm" id="mfForm"><textarea id="mfInput" class="mfInput" rows="2" aria-label="向老猴子提问" placeholder="${esc(profile.placeholder)}">${esc(draft)}</textarea><button class="mfSendBtn" type="submit" ${st.isPending?'disabled':''}>${st.isPending?'推演中…':'发问'}</button></form><div class="mfFoot"><span>${esc(st.gatewayShortLabel)}</span><span>按 Esc 或点抽屉外收起</span></div></aside>`:''}
      <button type="button" id="monkeyFloatBtn" class="monkeyFloatBtn ${opened?'isOpen':''}" data-monkey="toggle" title="${locked?'老猴子 AI 助手（铜锁中 · 答对 3 题解锁）':'老猴子 AI 助手（DeepSeek · 解答疑惑与翻译）'}" aria-label="${locked?'老猴子 AI 助手铜锁中':'问老猴子 AI 助手 · DeepSeek'}" aria-expanded="${opened||lockOpen}"><span class="mfHoverTip">${locked?'老猴子 AI 助手 · 过 5 题门槛解锁':'老猴子 AI 助手 · 解答疑惑与翻译'}</span><span class="mfRing ${locked?'isGateLocked':''}"><img src="${image}" alt="老猴子">${locked?'<span class="mfLockBadge" aria-hidden="true">锁</span>':''}</span></button>`;
      const log=root.querySelector('#mfLog');if(log)log.scrollTop=log.scrollHeight;
      if(isInput&&opened){const next=root.querySelector('#mfInput');next.focus({preventScroll:true});if(selection)next.setSelectionRange(...selection);}
    }
    function open(){if(config.hidden?.()||global.state?.view!=='project'||global.state?.activeChapterId!==config.chapterId)return false;focusReturn=doc.activeElement;if(config.locked()){lockOpen=true;render();return false;}opened=true;lockOpen=false;render();root.querySelector('#mfInput')?.focus({preventScroll:true});return true;}
    function send(text){if(config.locked()||config.hidden?.())return;const value=String(text||'').trim();if(!value)return;draft='';const input=root.querySelector('#mfInput');if(input)input.value='';config.onSend?.(value);const context={...agent.getState().context,...config.context?.(),chapterId:config.chapterId};agent.setContext(context);agent.send(value,{source:agent.profile(config.chapterId).title+'老猴子',context});}
    root.addEventListener('click',e=>{const b=e.target.closest('[data-monkey],[data-mf-quick]');if(!b||b.disabled)return;if(b.hasAttribute('data-mf-quick')){send(agent.getQuickPrompts({chapterId:config.chapterId})[Number(b.dataset.mfQuick)]);return;}switch(b.dataset.monkey){case 'close':close();break;case 'gate':close();config.retest();break;case 'clear':draft='';agent.clear();break;case 'toggle':if(opened||lockOpen)close();else open();break;}});
    root.addEventListener('submit',e=>{if(e.target.id!=='mfForm')return;e.preventDefault();send(root.querySelector('#mfInput').value);});
    root.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.target.id==='mfInput'){e.preventDefault();e.target.form.requestSubmit();}});
    function keydown(e){if(e.key==='Escape'&&(opened||lockOpen)){e.preventDefault();close();}}
    doc.addEventListener('keydown',keydown,true);
    const unsubscribe=agent.subscribe(()=>render());
    controller={open,close,render,isOpen:()=>opened||lockOpen,configure(next){if(config.chapterId!==next.chapterId){opened=false;lockOpen=false;draft='';root.replaceChildren();}config=next;render();},destroy(){unsubscribe();doc.removeEventListener('keydown',keydown,true);controllers.delete(controller);instances.delete(root);}};
    controllers.add(controller);instances.set(root,controller);doc.defaultView.addEventListener('pagehide',()=>controller.destroy(),{once:true});render();return controller;
  }
  let hostRoot,hostController;
  function syncHost(){
    const id=global.state?.activeChapterId,active=global.state?.view==='project'&&[2,4,6].includes(id)&&!global.DaoanChapterPack?.getState()?.activeTool;
    if(!hostRoot){hostRoot=document.createElement('div');hostRoot.id='chapterMonkeyRoot';hostRoot.className='monkeyFloatRoot host-monkey-dialog';document.body.append(hostRoot);}
    hostRoot.hidden=!active;if(!active){hostController?.close();hostRoot.hidden=true;return;}
    hostController=mount(hostRoot,{chapterId:id,locked:()=>!global.DaoanQualification.passed(id),hidden:()=>!active||global.state.noAiActive||!!global.DaoanChapterPack?.getState()?.activeTool,retest:()=>global.DaoanQualification.enter(id),context:()=>({chapterId:id,chapterVol:global.getChapter(id).vol,chapterTitle:global.getChapter(id).title,sceneLabel:global.state.projTab,countryId:'',countryName:'',countryEn:'',activeFile:id===2?'卷二事故材料与五方证据拼图':id===4?'卷四交叉口位置、标准清单与综合安全隐患分析':'卷六华村立交教学材料；缺项需查证，听证角色为教学脚本'})});
  }
  global.DaoanMonkeyDialog={mount,get:root=>instances.get(root),syncHost,openHost(){syncHost();return hostController?.open();}};
})(window);
