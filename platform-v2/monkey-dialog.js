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
    function close(){opened=false;lockOpen=false;render();(focusReturn?.isConnected ? focusReturn : root.querySelector('#monkeyFloatBtn'))?.focus({preventScroll:true});focusReturn=null;}
    function render(){
      if(!root.isConnected)return;
      const st=agent.getState(),hidden=!!config.hidden?.()||global.state?.view!=='project'||global.state?.activeChapterId!==config.chapterId;
      root.hidden=hidden;root.inert=hidden;
      if(hidden){opened=false;lockOpen=false;root.replaceChildren();return;}
      const locked=!!config.locked(),image=new URL('ch1-guanlan/assets/old-monkey-avatar.jpg',global.location.href).href;
      if(locked && opened){opened=false;lockOpen=true;}
      if(!locked && lockOpen){lockOpen=false;opened=true;}
      const active=doc.activeElement,isInput=active===root.querySelector('#mfInput'),selection=isInput?[active.selectionStart,active.selectionEnd]:null;
      const input=root.querySelector('#mfInput');if(input)draft=input.value;
      const status = locked ? '铜锁未开' : agent.chatStatus(st.serviceStatus);
      const notice = locked ? { title: '当前卷未解锁', text: '通过本卷资质门槛后即可发问，补考会保留已有进度。', action: '前往补考解锁 →' } : null;
      const panel = opened || lockOpen ? agent.renderChat({
        key: 'mf', chapterId: config.chapterId, messages: st.messages, pending: st.isPending,
        draft, avatar: image, status, close: true, notice
      }) : '';
      root.innerHTML=`${panel ? `<div class="monkeyFloatBackdrop" data-monkey-backdrop aria-hidden="true"></div>
        <aside id="monkeyFloatDrawer" class="monkeyFloatDrawer" role="dialog" aria-labelledby="mfTitle">${panel}</aside>` : ''}
      <button type="button" id="monkeyFloatBtn" class="monkeyFloatBtn  ${opened||lockOpen?'isOpen':''}" data-monkey="toggle" title="${locked?'老猴子 AI 助手（铜锁中 · 答对 3 题解锁）':'老猴子 AI 助手（DeepSeek · 解答疑惑与翻译）'}" aria-label="${locked?'老猴子 AI 助手铜锁中':'问老猴子 AI 助手 · DeepSeek'}" aria-expanded="${opened||lockOpen}"><span class="mfHoverTip">${locked?'老猴子 AI 助手 · 过 5 题门槛解锁':'老猴子 AI 助手 · 解答疑惑与翻译'}</span><span class="mfRing ${locked?'isGateLocked':''}"><img src="${image}" alt="老猴子">${locked?'<span class="mfLockBadge" aria-hidden="true">锁</span>':''}</span></button>`;
      if (panel) {
        agent.bindChat(root, {
          key: 'mf', chapterId: config.chapterId, send, close,
          clear: () => { draft = ''; root.querySelector('#mfInput').value = ''; agent.clear(); },
          unlock: () => { close(); config.retest(); }
        });
      }
      if(isInput&&opened){const next=root.querySelector('#mfInput');next?.focus({preventScroll:true});if(selection)next?.setSelectionRange(...selection);}
    }
    function open(){if(config.hidden?.()||global.state?.view!=='project'||global.state?.activeChapterId!==config.chapterId)return false;focusReturn=doc.activeElement;if(config.locked()){lockOpen=true;render();root.querySelector('.monkey-chat-close')?.focus({preventScroll:true});return false;}opened=true;lockOpen=false;render();root.querySelector('#mfInput')?.focus({preventScroll:true});return true;}
    function send(text){if(config.locked()||config.hidden?.())return;const value=String(text||'').trim();if(!value)return;draft='';const input=root.querySelector('#mfInput');if(input)input.value='';config.onSend?.(value);const context={...agent.getState().context,...config.context?.(),chapterId:config.chapterId};agent.setContext(context);agent.send(value,{source:agent.profile(config.chapterId).title+'老猴子',context});}
    root.addEventListener('click', event => {
      if (event.target.closest('[data-monkey-backdrop]')) close();
      else if (event.target.closest('[data-monkey="toggle"]')) {
        if (opened || lockOpen) close();
        else open();
      }
    });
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
