# Stillpoint Teleprompter

Stillpoint is an offline Electron teleprompter for Windows, macOS, and Linux.

## Run from source

Install Node.js 22.12 or newer and run these commands from the extracted project folder.

```sh
npm install
npm start
```

## Read a script

1. Paste text into **Script**, or choose **Open** to import a UTF-8 text or Markdown file up to 1 MB. Markdown is displayed as plain text.
2. Set **Scroll time** to the time the full script should take. For 35 seconds, enter **0 min 35 sec**. Use **Text size** and **Text width** to adjust how it reads. Use **Mirror text** for a beam-splitter and **Reading guide** to mark your eye line. Set **Guide color** to change it across the preview, presenter, and overlay.
3. Choose **Play** to scroll. Use the position bar, mouse wheel over the preview, or Up and Down arrows to move through the script.
4. Choose **Open presenter** for a synchronized fullscreen display. Stillpoint selects a second display when available. Some Linux compositors decide where fullscreen windows appear.
5. Press **Esc** to close the presenter. Your current script and settings are saved locally as you edit. Choose **Save** to export a separate text file.

| Action | Shortcut |
| --- | --- |
| Play or pause | Space |
| Move one line | Up / Down |
| Slower or faster by 5 seconds | Left / Right |
| Restart from the top | Home |
| Toggle mirroring | M |
| Toggle reading guide | G |
| Open or close presenter | F |
| Close presenter | Esc |
| Open a script | Ctrl/Cmd+O |
| Export a script | Ctrl/Cmd+S |

## Read over another app

1. Click **Open overlay**. Drag the bar labeled **Stillpoint** to position the script.
2. Start scrolling with **Play** in the overlay or main window. Choose a color and opacity for the overlay background and text in Stillpoint. Set background opacity to **0%** for text over the app underneath.
3. Enable **Click-through** in the main window to pass pointer input to the app underneath. To move the overlay again, turn off **Click-through** in Stillpoint.
4. If the shortcut shown in the overlay settings is available, use **Ctrl+Alt+Shift+P** on Windows or Linux, or **Cmd+Option+Shift+P** on macOS, to play or pause while another app has focus. Use **Close overlay** in Stillpoint to dismiss it at any time.

### Fedora KDE and other Wayland desktops

`npm start` selects XWayland when available in a Wayland session so the overlay can stay on top. To select XWayland explicitly, run `npm run start:x11`. To use native Wayland, run `npm start -- --ozone-platform=wayland`.

For a packaged Linux build, pass `--ozone-platform=x11` to the AppImage. Use the overlay over regular desktop windows, including maximized windows. Exclusive fullscreen apps can cover an overlay, depending on the OS.

## Build installers

Run the command for your operating system. The installer will be written to `dist/` for your machine architecture. Build on the target platform, especially macOS. These commands produce local builds. Code signing and macOS notarization need separate signing credentials for distribution.

| Platform | Command | Package |
| --- | --- | --- |
| Windows | `npm run dist:win` | NSIS installer |
| macOS | `npm run dist:mac` | DMG |
| Linux | `npm run dist:linux` | AppImage |
