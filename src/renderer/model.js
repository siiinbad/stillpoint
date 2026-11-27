const SAMPLE_TITLE = 'Welcome script';
const SAMPLE_SCRIPT = `The best presentations feel like a conversation.

Take a breath. Look up. Speak to one person, as if you were telling them something worth hearing.

Let the words come to you. Keep your eyes on the reading guide and find a pace that feels natural.

When you’re ready, open Presenter to read full screen. If you’re using a teleprompter mirror, flip the text with the Mirror control.

Now replace this script with your own, and make it sound like you.`;

const DEFAULT_STATE = {
  title: SAMPLE_TITLE,
  script: SAMPLE_SCRIPT,
  duration: 35,
  fontSize: 58,
  width: 78,
  mirror: false,
  guide: true,
  guideColor: '#ffffff',
  overlayBackgroundColor: '#000000',
  overlayOpacity: 72,
  overlayTextColor: '#ffffff',
  overlayTextOpacity: 100,
};

const STORAGE_KEY = 'stillpoint.workspace';
const MAX_SCRIPT_LENGTH = 1024 * 1024;
const LIMITS = {
  duration: [1, 5999],
  fontSize: [24, 110],
  width: [45, 90],
  overlayOpacity: [0, 100],
  overlayTextOpacity: [0, 100],
};

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function restoreState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || typeof saved !== 'object') return { ...DEFAULT_STATE };

    const state = { ...DEFAULT_STATE };
    if (typeof saved.title === 'string') state.title = saved.title.slice(0, 120);
    if (typeof saved.script === 'string') state.script = saved.script.slice(0, MAX_SCRIPT_LENGTH);
    for (const [key, [min, max]] of Object.entries(LIMITS)) {
      if (Number.isFinite(saved[key])) state[key] = clamp(saved[key], min, max);
    }
    state.duration = Math.round(state.duration);
    if (!Number.isFinite(saved.duration) && Number.isFinite(saved.speed)) {
      state.legacySpeed = clamp(saved.speed, 12, 180);
    }
    for (const key of ['mirror', 'guide']) {
      if (typeof saved[key] === 'boolean') state[key] = saved[key];
    }
    for (const key of ['guideColor', 'overlayBackgroundColor', 'overlayTextColor']) {
      if (typeof saved[key] === 'string' && /^#[0-9a-f]{6}$/i.test(saved[key])) {
        state[key] = saved[key].toLowerCase();
      }
    }
    return state;
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function formatTime(seconds) {
  const total = Math.floor(Math.max(0, seconds));
  const minutes = Math.floor(total / 60);
  const remainder = String(total % 60).padStart(2, '0');
  return `${String(minutes).padStart(2, '0')}:${remainder}`;
}

function readingCommand(event) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return null;
  const key = event.key.toLowerCase();
  switch (key) {
    case ' ': return 'play';
    case 'home': return 'restart';
    case 'arrowup': return 'up';
    case 'arrowdown': return 'down';
    case 'arrowleft': return 'slower';
    case 'arrowright': return 'faster';
    case 'm': return 'mirror';
    case 'g': return 'guide';
    case 'f': return 'presenter';
    case 'escape': return 'escape';
    default: return null;
  }
}

function repeatableCommand(command) {
  return ['up', 'down', 'slower', 'faster'].includes(command);
}
