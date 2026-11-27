const desktopBridge = window.desktop;
const isOverlay = document.body.classList.contains('overlay-window');
const play = isOverlay ? document.querySelector('.overlay-play') : null;
const surface = new PromptSurface(document.querySelector('.prompt-surface'), () => {
  surface.setOffset(view.offset);
  updatePlayButton();
});
const view = { ...DEFAULT_STATE, script: '', offset: 0, playing: false };
const exit = document.querySelector('.display-close');

function updatePlayButton() {
  if (!play) return;
  play.disabled = surface.maxOffset === 0;
  play.textContent = view.playing ? 'Pause' : 'Play';
}

desktopBridge.onView((incoming) => {
  Object.assign(view, incoming);
  if (['script', 'width', 'fontSize', 'mirror', 'guide', 'guideColor'].some((key) => key in incoming)) {
    surface.update(view);
    updatePlayButton();
  }
  if (play && 'playing' in incoming) updatePlayButton();
  if (isOverlay && ['overlayBackgroundColor', 'overlayOpacity', 'overlayTextColor', 'overlayTextOpacity'].some((key) => key in incoming)) {
    surface.root.style.setProperty('--overlay-background', view.overlayBackgroundColor);
    surface.root.style.setProperty('--overlay-tint', view.overlayOpacity + '%');
    surface.root.style.setProperty('--overlay-text-color', view.overlayTextColor);
    surface.root.style.setProperty('--overlay-text-opacity', view.overlayTextOpacity / 100);
  }
  surface.setOffset(view.offset);
});

document.addEventListener('keydown', (event) => {
  if (event.isComposing) return;
  const command = readingCommand(event);
  if (!command || (isOverlay && command === 'presenter')) return;
  if (command === 'play' && event.target.matches('button:focus-visible')) return;

  event.preventDefault();
  if (event.repeat && !repeatableCommand(command)) return;
  if (command === 'escape' || command === 'presenter') desktopBridge.closeDisplay();
  else desktopBridge.sendCommand(command);
});

if (isOverlay) {
  desktopBridge.onOverlayStatus(({ clickThrough }) => {
    document.body.classList.toggle('click-through', clickThrough);
  });
  play.addEventListener('click', () => desktopBridge.sendCommand('play'));
} else {
  let exitTimer;
  window.addEventListener('pointermove', () => {
    document.body.classList.add('show-exit');
    clearTimeout(exitTimer);
    exitTimer = setTimeout(() => document.body.classList.remove('show-exit'), 1400);
  });
}
exit.addEventListener('click', desktopBridge.closeDisplay);
desktopBridge.requestView();
