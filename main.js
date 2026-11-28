const { app, BrowserWindow, ipcMain, Tray, Menu, screen, shell, dialog, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');

let mainWindow = null;
let popupWindow = null;
let tray = null;
let configPath = '';

// ── Config ───────────────────────────────────────────────────────────────
function getConfigPath() {
  const userDataPath = app.getPath('userData');
  return path.join(userDataPath, 'folders-config.json');
}

function loadConfig() {
  try {
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    }
  } catch (e) {
    console.error('Failed to load config:', e);
  }
  return {
    folders: [],
    gridColumns: 6,
    gridRows: 4,
    folderGridSize: 3,  // icons shown in folder preview (3 = 3x3 grid)
    theme: 'dark',
    opacity: 0.85,
    iconSize: 48,
    showOnStartup: true
  };
}

function saveConfig(config) {
  try {
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8');
  } catch (e) {
    console.error('Failed to save config:', e);
  }
}

// ── Icon Extraction ──────────────────────────────────────────────────────
function getFileIcon(filePath) {
  return new Promise((resolve) => {
    app.getFileIcon(filePath, { size: 'large' })
      .then(icon => {
        resolve(icon.toDataURL());
      })
      .catch(() => {
        resolve(null);
      });
  });
}

// ── Scan folder contents ────────────────────────────────────────────────
async function scanFolder(folderPath) {
  const items = [];
  try {
    const entries = fs.readdirSync(folderPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(folderPath, entry.name);
      const icon = await getFileIcon(fullPath);
      items.push({
        name: entry.name,
        path: fullPath,
        isDirectory: entry.isDirectory(),
        icon: icon,
        ext: path.extname(entry.name).toLowerCase()
      });
    }
  } catch (e) {
    console.error('Failed to scan folder:', e);
  }
  return items;
}

// ── Windows ─────────────────────────────────────────────────────────────
function createMainWindow() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;

  mainWindow = new BrowserWindow({
    width: width,
    height: height,
    x: 0,
    y: 0,
    transparent: true,
    frame: false,
    alwaysOnTop: false,
    skipTaskbar: false,
    resizable: false,
    hasShadow: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    icon: path.join(__dirname, 'assets', 'icon.png')
  });

  mainWindow.loadFile('renderer/index.html');
  mainWindow.setIgnoreMouseEvents(false);
  
  // Allow click-through on transparent areas
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Send config once loaded
  mainWindow.webContents.on('did-finish-load', () => {
    const config = loadConfig();
    mainWindow.webContents.send('config-loaded', config);
  });
}

function createPopupWindow(parentBounds, folderData) {
  if (popupWindow) {
    popupWindow.close();
    popupWindow = null;
  }

  const popupWidth = 420;
  const popupHeight = 480;

  // Position near the clicked folder
  let x = Math.round(parentBounds.x + parentBounds.width / 2 - popupWidth / 2);
  let y = Math.round(parentBounds.y - popupHeight - 10);

  // If too high, show below
  if (y < 0) {
    y = parentBounds.y + parentBounds.height + 10;
  }

  // Keep on screen
  const display = screen.getPrimaryDisplay();
  if (x + popupWidth > display.workAreaSize.width) {
    x = display.workAreaSize.width - popupWidth - 10;
  }
  if (x < 0) x = 10;

  popupWindow = new BrowserWindow({
    width: popupWidth,
    height: popupHeight,
    x,
    y,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  popupWindow.loadFile('renderer/popup.html');

  popupWindow.webContents.on('did-finish-load', () => {
    popupWindow.webContents.send('folder-data', folderData);
  });

  // Close popup when it loses focus
  popupWindow.on('blur', () => {
    if (popupWindow && !popupWindow.isDestroyed()) {
      popupWindow.close();
      popupWindow = null;
    }
  });

  popupWindow.on('closed', () => {
    popupWindow = null;
  });
}

function createTray() {
  const iconPath = path.join(__dirname, 'assets', 'tray-icon.png');
  let trayIcon;
  
  if (fs.existsSync(iconPath)) {
    trayIcon = nativeImage.createFromPath(iconPath);
  } else {
    // Create a simple 16x16 icon programmatically
    trayIcon = nativeImage.createEmpty();
  }

  tray = new Tray(trayIcon);
  
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show Desktop Folders',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        } else {
          createMainWindow();
        }
      }
    },
    {
      label: 'Settings',
      click: () => {
        if (mainWindow) {
          mainWindow.webContents.send('open-settings');
          mainWindow.show();
          mainWindow.focus();
        }
      }
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        app.quit();
      }
    }
  ]);

  tray.setToolTip('Desktop Folders');
  tray.setContextMenu(contextMenu);
  
  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

// ── IPC Handlers ────────────────────────────────────────────────────────
function setupIPC() {
  // Get file icon
  ipcMain.handle('get-file-icon', async (event, filePath) => {
    return await getFileIcon(filePath);
  });

  // Scan folder
  ipcMain.handle('scan-folder', async (event, folderPath) => {
    return await scanFolder(folderPath);
  });

  // Open file/app
  ipcMain.handle('open-file', async (event, filePath) => {
    try {
      await shell.openPath(filePath);
      return true;
    } catch (e) {
      console.error('Failed to open:', e);
      return false;
    }
  });

  // Open folder picker
  ipcMain.handle('pick-folder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
      title: 'Select a folder to add'
    });
    if (!result.canceled && result.filePaths.length > 0) {
      return result.filePaths[0];
    }
    return null;
  });

  // Pick files to add to a virtual folder
  ipcMain.handle('pick-files', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile', 'multiSelections'],
      title: 'Select files/apps to add'
    });
    if (!result.canceled && result.filePaths.length > 0) {
      return result.filePaths;
    }
    return null;
  });

  // Save config
  ipcMain.handle('save-config', async (event, config) => {
    saveConfig(config);
    return true;
  });

  // Load config
  ipcMain.handle('load-config', async () => {
    return loadConfig();
  });

  // Open popup for folder
  ipcMain.handle('open-folder-popup', async (event, { bounds, folderData }) => {
    createPopupWindow(bounds, folderData);
    return true;
  });

  // Close popup
  ipcMain.handle('close-popup', async () => {
    if (popupWindow && !popupWindow.isDestroyed()) {
      popupWindow.close();
      popupWindow = null;
    }
    return true;
  });

  // Get desktop path
  ipcMain.handle('get-desktop-path', async () => {
    return app.getPath('desktop');
  });

  // Scan desktop for items
  ipcMain.handle('scan-desktop', async () => {
    const desktopPath = app.getPath('desktop');
    return await scanFolder(desktopPath);
  });

  // Get screen info
  ipcMain.handle('get-screen-info', async () => {
    const display = screen.getPrimaryDisplay();
    return {
      width: display.workAreaSize.width,
      height: display.workAreaSize.height,
      scaleFactor: display.scaleFactor
    };
  });

  // Window drag - set click-through
  ipcMain.on('set-ignore-mouse', (event, ignore) => {
    if (mainWindow) {
      mainWindow.setIgnoreMouseEvents(ignore, { forward: true });
    }
  });
}

// ── App Lifecycle ───────────────────────────────────────────────────────
app.whenReady().then(() => {
  configPath = getConfigPath();
  createMainWindow();
  createTray();
  setupIPC();
});

app.on('window-all-closed', () => {
  // Don't quit, stay in tray
});

app.on('activate', () => {
  if (mainWindow === null) {
    createMainWindow();
  }
});
