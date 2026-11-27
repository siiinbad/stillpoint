const get = (id) => document.getElementById(id);
const desktopBridge = window.desktop;
const isMac = /mac/i.test(navigator.platform);
const state = restoreState();
const controls = {
  title: get('script-title'),
  script: get('script'),
  durationMinutes: get('duration-minutes'),
  durationSeconds: get('duration-seconds'),
  fontSize: get('font-size'),
  width: get('text-width'),
  mirror: get('mirror'),
  guide: get('reading-guide'),
  guideColor: get('guide-color'),
  progress: get('progress'),
  play: get('play'),
  restart: get('restart'),
  present: get('present'),
  overlay: get('overlay'),
  overlaySettings: get('overlay-settings'),
  overlayBackgroundColor: get('overlay-background-color'),
  overlayOpacity: get('overlay-opacity'),
  overlayTextColor: get('overlay-text-color'),
  overlayTextOpacity: get('overlay-text-opacity'),
  overlayClickThrough: get('overlay-click-through'),
  shortcuts: get('shortcuts-dialog'),
};
const preview = new PromptSurface(get('preview'), () => {
  drawPosition();
  publish();
});

let playing = false;
let offset = 0;
let frame = 0;
let lastFrame = 0;
let saveTimeout;
let presenterOpen = false;
let fileDialogOpen = false;

function setStatus(message, error = false) {
  const status = get('save-status');
  status.dataset.error = String(error);
  status.textContent = message;
}

function savePreferences() {
  clearTimeout(saveTimeout);
  saveTimeout = null;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    setStatus('Saved locally');
  } catch {
    setStatus('Local autosave unavailable', true);
  }
}

function queueSave() {
  clearTimeout(saveTimeout);
  setStatus('Saving…');
  saveTimeout = setTimeout(savePreferences, 220);
}

function setRangeFill(input) {
  const percent = (input.valueAsNumber - Number(input.min)) /
    (Number(input.max) - Number(input.min)) * 100;
  input.style.setProperty('--fill', percent + '%');
}

function updateReadingControls() {
  controls.guide.checked = state.guide;
  controls.guideColor.value = state.guideColor;
  controls.mirror.checked = state.mirror;
  for (const key of ['fontSize', 'width']) {
    controls[key].value = state[key];
    setRangeFill(controls[key]);
  }
  get('font-size-value').value = state.fontSize + ' px';
  get('text-width-value').value = state.width + '%';
}

function showOpacity(input, value) {
  setRangeFill(input);
  get(input.id + '-value').value = value + '%';
}

function updateDurationControls() {
  controls.durationMinutes.value = Math.floor(state.duration / 60);
  controls.durationSeconds.value = String(state.duration % 60).padStart(2, '0');
}

function setDuration(seconds) {
  const duration = clamp(Math.round(seconds), ...LIMITS.duration);
  if (duration === state.duration) return;
  state.duration = duration;
  drawPosition();
  queueSave();
}

function readDurationControls() {
  const { durationMinutes, durationSeconds } = controls;
  if (durationMinutes.validity.badInput || durationSeconds.validity.badInput) return;
  const minutes = Math.max(0, durationMinutes.valueAsNumber || 0);
  const seconds = Math.max(0, durationSeconds.valueAsNumber || 0);
  setDuration(minutes * 60 + seconds);
}

function updateEditor() {
  controls.title.value = state.title;
  controls.script.value = state.script;
  updateWordCount();
}

function updateWordCount() {
  const count = state.script.match(/\S+/g)?.length ?? 0;
  get('word-count').textContent = count.toLocaleString() + (count === 1 ? ' word' : ' words');
}

function positionFraction() {
  return preview.maxOffset > 0 ? offset / preview.maxOffset : 0;
}

function drawPosition() {
  offset = preview.setOffset(offset);
  const finished = preview.maxOffset > 0 && offset >= preview.maxOffset;
  const mode = playing ? 'playing' : finished ? 'end' : offset > 0 ? 'paused' : 'ready';
  const status = get('playback-status');

  if (status.dataset.state !== mode) {
    status.dataset.state = mode;
    get('status-text').textContent = { playing: 'Playing', end: 'Finished', paused: 'Paused', ready: 'Ready' }[mode];
    get('play-text').textContent = playing ? 'Pause' : 'Play';
    get('play-icon-use').setAttribute('href', playing ? '#pause-icon' : '#play-icon');
  }

  controls.play.disabled = preview.maxOffset === 0;
  controls.restart.disabled = offset === 0 && !playing;
  controls.progress.disabled = preview.maxOffset === 0;
  const progress = positionFraction();
  controls.progress.value = Math.round(progress * 1000);
  setRangeFill(controls.progress);
  const total = preview.maxOffset > 0 ? state.duration : 0;
  get('timeline-time').textContent =
    formatTime(progress * total) + ' / ' + formatTime(total);
  controls.progress.setAttribute('aria-valuetext', Math.round(progress * 100) + '%');
}

function publish(changes = {}) {
  desktopBridge.publishView({ offset, ...changes });
}

function setPlaying(next) {
  if (next === playing) return;
  playing = next;
  if (playing) {
    lastFrame = performance.now();
    frame = requestAnimationFrame(tick);
  } else {
    cancelAnimationFrame(frame);
  }
  drawPosition();
  publish({ playing });
}

function tick(now) {
  const elapsed = Math.max(0, (now - lastFrame) / 1000);
  lastFrame = Math.max(now, lastFrame);
  offset += elapsed * preview.maxOffset / state.duration;
  if (offset >= preview.maxOffset) {
    setPlaying(false);
    return;
  }
  drawPosition();
  publish();
  frame = requestAnimationFrame(tick);
}

function seek(value) {
  offset = value;
  if (playing && value >= preview.maxOffset) setPlaying(false);
  else {
    drawPosition();
    publish();
  }
}

function togglePlayback() {
  if (!preview.maxOffset) return;
  if (!playing && offset >= preview.maxOffset) offset = 0;
  setPlaying(!playing);
}

function updateAppearance(key, value) {
  const progress = positionFraction();
  state[key] = value;
  preview.update(state);
  offset = preview.maxOffset * progress;
  if (!preview.maxOffset) setPlaying(false);
  updateReadingControls();
  drawPosition();
  publish({ [key]: value });
  queueSave();
}

function updateScript(value) {
  setPlaying(false);
  state.script = value;
  offset = 0;
  preview.update(state);
  updateWordCount();
  drawPosition();
  publish({ script: state.script });
  queueSave();
}

async function openScript() {
  if (fileDialogOpen) return;
  fileDialogOpen = true;
  try {
    const imported = await desktopBridge.openScript();
    if (!imported) return;
    state.title = imported.name.slice(0, 120);
    controls.title.value = state.title;
    controls.script.value = imported.text.slice(0, MAX_SCRIPT_LENGTH);
    updateScript(controls.script.value);
  } catch {
    setStatus('Could not open script. Choose a UTF-8 text file up to 1 MB.', true);
  } finally {
    fileDialogOpen = false;
  }
}

async function saveScript() {
  if (fileDialogOpen) return;
  fileDialogOpen = true;
  try {
    if (await desktopBridge.saveScript({ name: state.title, text: state.script })) {
      if (saveTimeout) savePreferences();
      setStatus('Text file saved');
    }
  } catch {
    setStatus('Could not save the text file', true);
  } finally {
    fileDialogOpen = false;
  }
}

function handleCommand(command) {
  switch (command) {
    case 'play': togglePlayback(); break;
    case 'restart': setPlaying(false); seek(0); break;
    case 'up': seek(offset - preview.lineHeight); break;
    case 'down': seek(offset + preview.lineHeight); break;
    case 'slower': setDuration(state.duration + 5); updateDurationControls(); break;
    case 'faster': setDuration(state.duration - 5); updateDurationControls(); break;
    case 'mirror': updateAppearance('mirror', !state.mirror); break;
    case 'guide': updateAppearance('guide', !state.guide); break;
    case 'presenter': void desktopBridge.togglePresenter(); break;
    case 'escape':
      if (presenterOpen) desktopBridge.closeDisplay();
      break;
  }
}

controls.title.addEventListener('input', () => {
  state.title = controls.title.value;
  queueSave();
});
controls.script.maxLength = MAX_SCRIPT_LENGTH;
controls.script.addEventListener('input', () => updateScript(controls.script.value));

for (const input of [controls.durationMinutes, controls.durationSeconds]) {
  input.addEventListener('input', readDurationControls);
  input.addEventListener('blur', updateDurationControls);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') input.blur();
  });
}
for (const key of ['fontSize', 'width']) {
  controls[key].addEventListener('input', () => updateAppearance(key, controls[key].valueAsNumber));
}
for (const key of ['mirror', 'guide']) {
  controls[key].addEventListener('change', () => updateAppearance(key, controls[key].checked));
}
controls.guideColor.addEventListener('input', () => updateAppearance('guideColor', controls.guideColor.value));

controls.progress.addEventListener('input', () => seek(controls.progress.valueAsNumber / 1000 * preview.maxOffset));
controls.play.addEventListener('click', togglePlayback);
controls.restart.addEventListener('click', () => handleCommand('restart'));
controls.present.addEventListener('click', () => handleCommand('presenter'));
controls.overlay.addEventListener('click', () => void desktopBridge.toggleOverlay());
controls.overlayClickThrough.addEventListener('change', () => desktopBridge.setClickThrough(controls.overlayClickThrough.checked));
for (const key of ['overlayBackgroundColor', 'overlayOpacity', 'overlayTextColor', 'overlayTextOpacity']) {
  const input = controls[key];
  const isOpacity = input.type === 'range';
  input.value = state[key];
  if (isOpacity) showOpacity(input, state[key]);
  input.addEventListener('input', () => {
    const value = isOpacity ? input.valueAsNumber : input.value;
    state[key] = value;
    if (isOpacity) showOpacity(input, value);
    publish({ [key]: value });
    queueSave();
  });
}
get('open').addEventListener('click', openScript);
get('save').addEventListener('click', saveScript);
get('shortcuts').addEventListener('click', () => controls.shortcuts.showModal());
get('preview').addEventListener('wheel', (event) => {
  if (!preview.maxOffset || !event.deltaY || event.ctrlKey) return;
  event.preventDefault();
  const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? preview.root.clientHeight : 1;
  seek(offset + event.deltaY * units / preview.scale);
}, { passive: false });

document.addEventListener('keydown', (event) => {
  if (event.isComposing || controls.shortcuts.open) return;
  const key = event.key.toLowerCase();
  if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && ['o', 's'].includes(key)) {
    event.preventDefault();
    if (!event.repeat) void (key === 'o' ? openScript() : saveScript());
    return;
  }
  if (event.target.matches('textarea, input[type="text"], input[type="number"], input[type="color"]')) return;
  const command = readingCommand(event);
  if (!command) return;
  if (event.target.matches('input[type="range"]') && ['up', 'down', 'slower', 'faster', 'restart'].includes(command)) return;
  if (command === 'play' && event.target.matches('button:focus-visible, input[type="checkbox"]:focus-visible')) return;
  event.preventDefault();
  if (!event.repeat || repeatableCommand(command)) handleCommand(command);
});

desktopBridge.onCommand(handleCommand);
desktopBridge.onPresenterStatus((open) => {
  presenterOpen = open;
  controls.present.setAttribute('aria-pressed', String(open));
  controls.present.querySelector('span').textContent = open ? 'Close presenter' : 'Open presenter';
});
desktopBridge.onOverlayStatus(({ open, clickThrough, pinned, shortcutRegistered }) => {
  controls.overlay.setAttribute('aria-expanded', String(open));
  controls.overlay.querySelector('span').textContent = open ? 'Close overlay' : 'Open overlay';
  controls.overlaySettings.hidden = !open;
  controls.overlayClickThrough.checked = clickThrough;
  const shortcut = isMac ? '⌘⌥⇧P' : 'Ctrl+Alt+Shift+P';
  const help = get('overlay-help');
  if (!pinned) help.textContent = 'Always-on-top unavailable. On Linux, relaunch with npm run start:x11.';
  else if (shortcutRegistered) help.textContent = shortcut + ' to play or pause while using another app';
  else help.textContent = 'Global shortcut unavailable. Use Play in Stillpoint.';
});
window.addEventListener('pagehide', () => {
  if (saveTimeout) savePreferences();
});
if (isMac) {
  document.querySelectorAll('.modifier').forEach((key) => { key.textContent = '⌘'; });
}

updateEditor();
updateReadingControls();
preview.update(state);
if (state.legacySpeed && preview.maxOffset) {
  state.duration = clamp(Math.round(preview.maxOffset / state.legacySpeed), ...LIMITS.duration);
}
delete state.legacySpeed;
updateDurationControls();
drawPosition();
const {
  script, width, fontSize, mirror, guide, guideColor,
  overlayBackgroundColor, overlayOpacity, overlayTextColor, overlayTextOpacity,
} = state;
publish({
  script, width, fontSize, mirror, guide, guideColor,
  overlayBackgroundColor, overlayOpacity, overlayTextColor, overlayTextOpacity, playing,
});
savePreferences();
