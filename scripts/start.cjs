const { spawn } = require('node:child_process');
const { resolve } = require('node:path');

const args = process.argv.slice(2);
const explicitDisplay = args.some((arg) => /^--ozone-platform(?:=|$)/.test(arg));
const waylandWithXwayland = process.platform === 'linux' && process.env.DISPLAY &&
  (process.env.XDG_SESSION_TYPE === 'wayland' || process.env.WAYLAND_DISPLAY);

if (waylandWithXwayland && !explicitDisplay) args.unshift('--ozone-platform=x11');

const project = resolve(__dirname, '..');
const child = spawn(process.execPath, [require.resolve('electron/cli.js'), ...args, project], {
  cwd: project,
  stdio: 'inherit',
});
child.on('error', (error) => {
  console.error('Could not start Stillpoint:', error.message);
  process.exitCode = 1;
});
child.on('exit', (code, signal) => {
  if (signal) console.error('Stillpoint exited with signal', signal);
  process.exitCode = code ?? 1;
});
