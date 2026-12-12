/* All chapter cues use the host's shared sound pack A and preference. */
const SFX = {
  play(cue) {
    const sound = parent.DaoanSFX;
    if (!sound || !sound.isEnabled() || (quiet() && cue !== 'ancientChime')) return;
    const method = /seal|stamp|stoneDull/i.test(cue) ? 'playSeal'
      : /scroll|paper|unroll/i.test(cue) ? 'playScrollTurn'
      : /hover/i.test(cue) ? 'playHover'
      : /chime|reveal/i.test(cue) ? 'playReveal' : 'playNavClick';
    sound.unlock?.();
    sound[method]?.();
  },
  suspend() {}
};
