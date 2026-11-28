const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // File operations
  getFileIcon: (filePath) => ipcRenderer.invoke('get-file-icon', filePath),
  scanFolder: (folderPath) => ipcRenderer.invoke('scan-folder', folderPath),
  openFile: (filePath) => ipcRenderer.invoke('open-file', filePath),
  pickFolder: () => ipcRenderer.invoke('pick-folder'),
  pickFiles: () => ipcRenderer.invoke('pick-files'),
  
  // Config
  saveConfig: (config) => ipcRenderer.invoke('save-config', config),
  loadConfig: () => ipcRenderer.invoke('load-config'),
  
  // Desktop
  getDesktopPath: () => ipcRenderer.invoke('get-desktop-path'),
  scanDesktop: () => ipcRenderer.invoke('scan-desktop'),
  
  // Window
  openFolderPopup: (data) => ipcRenderer.invoke('open-folder-popup', data),
  closePopup: () => ipcRenderer.invoke('close-popup'),
  getScreenInfo: () => ipcRenderer.invoke('get-screen-info'),
  setIgnoreMouse: (ignore) => ipcRenderer.send('set-ignore-mouse', ignore),
  
  // Events from main
  onConfigLoaded: (callback) => ipcRenderer.on('config-loaded', (e, config) => callback(config)),
  onOpenSettings: (callback) => ipcRenderer.on('open-settings', () => callback()),
  onFolderData: (callback) => ipcRenderer.on('folder-data', (e, data) => callback(data))
});
