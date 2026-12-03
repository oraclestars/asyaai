/* ASYAAI — desktop shell (Electron) */
const { app, BrowserWindow, shell, Menu, session } = require('electron');
const path = require('node:path');

const APP_URL = process.env.ASYAAI_URL || '';
let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 920,
    minHeight: 620,
    backgroundColor: '#f2f3f9',
    title: 'ASYAAI — AI Assistant by BSD-SYBER',
    icon: path.join(__dirname, '..', 'web', 'icons', 'icon-512.png'),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true
    }
  });

  if (APP_URL) win.loadURL(APP_URL);
  else win.loadFile(path.join(__dirname, '..', 'web', 'index.html'));

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    const isLocal = url.startsWith('file://') || (APP_URL && url.startsWith(APP_URL));
    if (!isLocal) { event.preventDefault(); shell.openExternal(url); }
  });

  win.on('closed', () => { win = null; });
}

// Microphone permission for voice input
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
    callback(['media', 'microphone', 'clipboard-read', 'clipboard-write'].includes(permission));
  });

  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      label: 'ASYAAI',
      submenu: [
        { role: 'reload' }, { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'View', submenu: [{ role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    {
      label: 'Bantuan',
      submenu: [
        { label: 'Website', click: () => shell.openExternal('https://sy1ah.pages.dev') },
        { label: 'Tools', click: () => shell.openExternal('https://sy1ahtools.pages.dev') }
      ]
    }
  ]));

  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
else app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
