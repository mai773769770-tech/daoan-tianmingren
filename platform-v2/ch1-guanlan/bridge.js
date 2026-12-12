/* Same-origin stage contract. Student state is owned by the host account. */
let published;
function publishChapter() {
  const info = {
    started: !!s.started, sealed: s.sealed, skip: s.skip, done: s.done,
    steps: STEP_LIST.map(st => ({ id: st.key, label: st.label,
      disabled: !stepCanOpen(st.key), done: stepDoneStatus(st.key) })),
    currentStep: STEP_LIST.find(st => st.scenes.includes(s.scene))?.key,
    label: scenes[s.scene]?.[1]
  };
  const next = JSON.stringify(info);
  if (next === published) return;
  published = next;
  parent.DaoanCh1.receive(info);
}
window.GuanlanStage = {
  go(key) {
    const st = STEP_LIST.find(item => item.key === key);
    if (st && stepCanOpen(key)) jump(st.target());
  },
  tools: openTools,
  pause(value) {
    if (value && packPausedAt === null) packPausedAt = Date.now();
    if (!value && packPausedAt !== null) {
      const frozen = Date.now() - packPausedAt;
      packPausedAt = null;
      if (quiet() && !s.skip) {
        s.started += frozen;
        save();
      }
    }
    document.documentElement.classList.toggle('pack-paused', value);
  },
  sound() { s.mute = !parent.DaoanSFX.isEnabled(); },
  snapshot: () => structuredClone(s)
};
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && parent.DaoanChapterPack.getState()?.curtainOpen) {
    event.preventDefault(); event.stopImmediatePropagation();
    parent.DaoanChapterPack.setCurtain(false);
    return;
  }
  if (event.key === 'Tab' && !event.isComposing && !event.ctrlKey && !event.altKey && !event.metaKey &&
      !event.target.closest('input,textarea,select,[contenteditable]')) {
    event.preventDefault(); event.stopImmediatePropagation();
    parent.DaoanChapterPack.setCurtain(!parent.DaoanChapterPack.getState()?.curtainOpen);
  }
}, true);
addEventListener('pagehide', () => {
  if (packPausedAt === null || !quiet() || s.skip) return;
  s.started += Date.now() - packPausedAt;
  parent.DaoanCh1.persist(s, true);
});
GuanlanStage.sound();
publishChapter();
