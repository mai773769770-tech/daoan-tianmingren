/* Chapter one owns the snow, incense, countdown and sealing UI; adapters own their questions and records. */
(function(global){
  'use strict';
  const frames=new Map();
  const label={2:'卷二 · 独立首判',4:'卷四 · 独立诊断',6:'卷六 · 个人独立审计首判'};
  function create(id){
    const frame=document.createElement('iframe');
    frame.id=`ch${id}MeditationStage`;
    frame.title=`${label[id]} · 雪夜打坐`;
    frame.className='chapter-meditation-frame';
    frame.src='ch1-guanlan/index.html?v=20261229-ux1';
    return frame;
  }
  function pause(id,value){const frame=frames.get(id);if(!frame?.isConnected)return;frame.inert=!!value;frame.contentWindow.GuanlanStage?.pause(!!value);}
  function mount(id,host){
    let frame=frames.get(id);
    if(!frame){
      frame=create(id);frames.set(id,frame);
      frame.addEventListener('load',()=>{global.DaoanTheme?.syncFrame?.(frame);const shell=global.DaoanChapterPack.getState();pause(id,!!shell.curtainOpen||!!shell.activeTool);});
    }
    if(frame.parentElement!==host)host.replaceChildren(frame);
  }
  function unmount(id){const frame=frames.get(id);if(!frame)return;frame.remove();frames.delete(id);}
  global.DaoanMeditationStage={create,mount,unmount,pause,syncSound:id=>frames.get(id)?.contentWindow.GuanlanStage?.sound()};
})(window);
