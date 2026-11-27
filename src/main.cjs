const { app, BrowserWindow, Menu, dialog, globalShortcut, ipcMain, screen } = require('electron');
const { open, writeFile } = require('node:fs/promises');
const path = require('node:path');

app.setName('Stillpoint');
if (process.platform === 'win32') app.setAppUserModelId('app.stillpoint.teleprompter');

const renderer = path.join(__dirname, 'renderer');
const icon = path.join(__dirname, 'assets', 'icon.png');
const maxScriptBytes = 1024 * 1024;
const commands = new Set(['play', 'restart', 'up', 'down', 'slower', 'faster', 'mirror', 'guide']);
const overlayPlayShortcut = 'CommandOrControl+Alt+Shift+P';
let controller = null;
let presenter = null;
let overlay = null;
let overlayClickThrough = false;
let overlayShortcutRegistered = false;
let lastView = null;

function makeWindow(options) {
  const window = new BrowserWindow({
    ...options,
    icon,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  return window;
}

function isFrom(event, window) {
  return window !== null && !window.isDestroyed() &&
    event.sender === window.webContents &&
    event.senderFrame === window.webContents.mainFrame;
}

function createController() {
  controller = makeWindow({
    title: 'Stillpoint',
    width: 1376,
    height: 916,
    minWidth: 670,
    minHeight: 560,
    backgroundColor: '#f5f5f5',
  });

  controller.once('ready-to-show', () => controller?.show());
  controller.on('closed', () => {
    controller = null;
    lastView = null;
    presenter?.close();
    overlay?.close();
  });
  void controller.loadFile(path.join(renderer, 'index.html'));
}

function notifyPresenterStatus() {
  if (controller && !controller.isDestroyed()) {
    controller.webContents.send('presenter:status', presenter !== null);
  }
}

function createPresenter() {
  const currentDisplay = screen.getDisplayMatching(controller.getBounds());
  const display = screen.getAllDisplays().find(({ id }) => id !== currentDisplay.id) ?? currentDisplay;
  const window = makeWindow({
    ...display.bounds,
    title: 'Stillpoint Presenter',
    backgroundColor: '#000000',
    frame: false,
    autoHideMenuBar: true,
    fullscreen: true,
  });

  presenter = window;
  notifyPresenterStatus();
  window.once('ready-to-show', () => window.show());
  window.on('closed', () => {
    presenter = null;
    notifyPresenterStatus();
  });
  void window.loadFile(path.join(renderer, 'presenter.html'));
}

function overlayStatus() {
  return {
    open: overlay !== null,
    clickThrough: overlayClickThrough,
    pinned: overlay?.isAlwaysOnTop() ?? false,
    shortcutRegistered: overlayShortcutRegistered,
  };
}

function notifyOverlayStatus() {
  const status = overlayStatus();
  controller?.webContents.send('overlay:status', status);
  overlay?.webContents.send('overlay:status', status);
}

function unregisterOverlayShortcut() {
  if (overlayShortcutRegistered) globalShortcut.unregister(overlayPlayShortcut);
  overlayShortcutRegistered = false;
}

function sendCommand(command) {
  controller?.webContents.send('display:command', command);
}

function createOverlay() {
  const { workArea } = screen.getDisplayMatching(controller.getBounds());
  const width = workArea.width > 24 ? Math.min(760, workArea.width - 24) : 760;
  const height = workArea.height > 24 ? Math.min(280, workArea.height - 24) : 280;
  const window = makeWindow({
    title: 'Stillpoint Overlay',
    x: workArea.x + Math.max(0, Math.round((workArea.width - width) / 2)),
    y: workArea.y + 12,
    width,
    height,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    resizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
  });

  overlay = window;
  window.once('ready-to-show', () => {
    if (window.isAlwaysOnTop()) {
      window.showInactive();
      overlayShortcutRegistered = globalShortcut.register(overlayPlayShortcut, () => sendCommand('play'));
    } else {
      window.show();
    }
    notifyOverlayStatus();
  });
  window.on('always-on-top-changed', notifyOverlayStatus);
  window.on('closed', () => {
    overlay = null;
    overlayClickThrough = false;
    unregisterOverlayShortcut();
    notifyOverlayStatus();
  });
  void window.loadFile(path.join(renderer, 'overlay.html'));
}

ipcMain.handle('script:open', async (event) => {
  if (!isFrom(event, controller)) return null;
  const { canceled, filePaths } = await dialog.showOpenDialog(controller, {
    title: 'Open script',
    properties: ['openFile'],
    filters: [{ name: 'Text scripts', extensions: ['txt', 'md', 'markdown'] }],
  });

  if (canceled) return null;
  const file = await open(filePaths[0], 'r');
  try {
    const { size } = await file.stat();
    if (size > maxScriptBytes) throw new Error('Script is too large.');
    const buffer = Buffer.alloc(size);
    let filled = 0;
    while (filled < size) {
      const { bytesRead } = await file.read(buffer, filled, size - filled, filled);
      if (bytesRead === 0) break;
      filled += bytesRead;
    }
    return {
      text: buffer.subarray(0, filled).toString('utf8').replace(/^\uFEFF/, ''),
      name: path.basename(filePaths[0], path.extname(filePaths[0])),
    };
  } finally {
    await file.close();
  }
});

ipcMain.handle('script:save', async (event, script) => {
  if (!isFrom(event, controller) || typeof script?.text !== 'string' ||
      typeof script?.name !== 'string' || Buffer.byteLength(script.text) > maxScriptBytes * 4) return false;

  const filename = script.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').trim().slice(0, 120);
  const { canceled, filePath } = await dialog.showSaveDialog(controller, {
    title: 'Save script',
    defaultPath: (filename || 'Untitled script') + '.txt',
    filters: [{ name: 'Text script', extensions: ['txt'] }],
  });

  if (canceled || !filePath) return false;
  await writeFile(filePath, script.text, 'utf8');
  return true;
});

ipcMain.handle('presenter:toggle', (event) => {
  if (!isFrom(event, controller)) return;
  if (presenter) presenter.close();
  else createPresenter();
});

ipcMain.handle('overlay:toggle', (event) => {
  if (!isFrom(event, controller)) return;
  if (overlay) overlay.close();
  else createOverlay();
});

ipcMain.on('overlay:click-through', (event, enabled) => {
  if (!isFrom(event, controller) || !overlay || typeof enabled !== 'boolean') return;
  overlay.setIgnoreMouseEvents(enabled);
  if (enabled && overlay.isFocused()) overlay.blur();
  overlayClickThrough = enabled;
  notifyOverlayStatus();
});

ipcMain.on('display:close', (event) => {
  if (isFrom(event, overlay)) overlay.close();
  else if (isFrom(event, presenter) || isFrom(event, controller)) presenter?.close();
});

ipcMain.on('display:ready', (event) => {
  if (!isFrom(event, presenter) && !isFrom(event, overlay)) return;
  if (lastView) event.reply('display:state', lastView);
  if (isFrom(event, overlay)) event.reply('overlay:status', overlayStatus());
});

ipcMain.on('display:state', (event, view) => {
  if (!isFrom(event, controller) || !view || typeof view !== 'object') return;
  // Playback updates carry just the offset. Keep the complete view for a newly opened display.
  lastView = { ...lastView, ...view };
  presenter?.webContents.send('display:state', view);
  overlay?.webContents.send('display:state', view);
});

ipcMain.on('display:command', (event, command) => {
  if ((isFrom(event, presenter) || isFrom(event, overlay)) && commands.has(command)) sendCommand(command);
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(process.platform === 'darwin'
    ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }])
    : null);
  createController();

  app.on('activate', () => {
    if (!controller) createController();
  });
});

app.on('will-quit', unregisterOverlayShortcut);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
