/* ═══════════════════════════════════════════════════════════════════════
   Desktop Folders – Main Renderer
   ═══════════════════════════════════════════════════════════════════════ */

let config = {
  folders: [],
  gridColumns: 6,
  gridRows: 4,
  folderGridSize: 3,
  theme: 'dark',
  opacity: 85,
  iconSize: 48,
  showOnStartup: true
};

let isEditing = false;
let draggedItem = null;
let draggedIndex = -1;

// ── Initialize ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  loadSavedConfig();
});

async function loadSavedConfig() {
  try {
    const saved = await window.api.loadConfig();
    if (saved) {
      config = { ...config, ...saved };
      applyConfig();
      renderGrid();
    } else {
      renderGrid();
    }
  } catch (e) {
    console.error('Failed to load config:', e);
    renderGrid();
  }
}

// ── Event Listeners ──────────────────────────────────────────────────
function setupEventListeners() {
  // Toolbar buttons
  document.getElementById('btn-add-folder').addEventListener('click', addRealFolder);
  document.getElementById('btn-create-folder').addEventListener('click', showCreateFolderModal);
  document.getElementById('btn-scan-desktop').addEventListener('click', scanDesktop);
  document.getElementById('btn-settings').addEventListener('click', showSettings);
  document.getElementById('btn-lock').addEventListener('click', toggleEditing);
  document.getElementById('btn-minimize').addEventListener('click', () => {
    // Just hide the toolbar area effect for now
    const toolbar = document.getElementById('toolbar');
    toolbar.style.display = toolbar.style.display === 'none' ? 'flex' : 'none';
  });

  // Grid layout dropdown
  document.getElementById('grid-layout').addEventListener('change', (e) => {
    config.gridColumns = parseInt(e.target.value);
    applyConfig();
    saveCurrentConfig();
  });

  // Settings modal
  document.getElementById('close-settings').addEventListener('click', hideSettings);
  document.getElementById('save-settings').addEventListener('click', saveSettings);

  // Settings sliders live update
  document.getElementById('setting-columns').addEventListener('input', (e) => {
    document.getElementById('columns-value').textContent = e.target.value;
  });
  document.getElementById('setting-rows').addEventListener('input', (e) => {
    document.getElementById('rows-value').textContent = e.target.value;
  });
  document.getElementById('setting-opacity').addEventListener('input', (e) => {
    document.getElementById('opacity-value').textContent = e.target.value + '%';
  });
  document.getElementById('setting-icon-size').addEventListener('input', (e) => {
    document.getElementById('icon-size-value').textContent = e.target.value + 'px';
  });

  // Create folder modal
  document.getElementById('close-create').addEventListener('click', hideCreateFolderModal);
  document.getElementById('create-folder-confirm').addEventListener('click', createVirtualFolder);

  // Color swatches
  document.querySelectorAll('.color-swatch').forEach(swatch => {
    swatch.addEventListener('click', () => {
      document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
      swatch.classList.add('active');
    });
  });

  // Global click to close context menu
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.context-menu')) {
      document.getElementById('context-menu').classList.add('hidden');
    }
  });

  // Listen for config from main process
  window.api.onConfigLoaded((cfg) => {
    config = { ...config, ...cfg };
    applyConfig();
    renderGrid();
  });

  window.api.onOpenSettings(() => {
    showSettings();
  });

  // Drag and drop from file explorer
  document.getElementById('folder-grid').addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });

  document.getElementById('folder-grid').addEventListener('drop', async (e) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      for (const file of files) {
        await addFileToGrid(file.path);
      }
    }
  });
}

// ── Config ───────────────────────────────────────────────────────────
function applyConfig() {
  const grid = document.getElementById('folder-grid');
  grid.style.gridTemplateColumns = `repeat(${config.gridColumns}, 1fr)`;
  
  document.getElementById('grid-layout').value = config.gridColumns;

  if (config.theme === 'light') {
    document.body.classList.add('light');
  } else {
    document.body.classList.remove('light');
  }
}

async function saveCurrentConfig() {
  await window.api.saveConfig(config);
}

// ── Render Grid ──────────────────────────────────────────────────────
async function renderGrid() {
  const grid = document.getElementById('folder-grid');
  grid.innerHTML = '';

  if (config.folders.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📱</div>
        <h3>Welcome to Desktop Folders!</h3>
        <p>Transform your desktop into a mobile-style launcher.<br>
        Click <strong>"Add Folder"</strong> to add a real folder, 
        <strong>"Create Group"</strong> to make a virtual folder,
        or <strong>"Scan Desktop"</strong> to auto-import your desktop items.</p>
      </div>
    `;
    return;
  }

  for (let i = 0; i < config.folders.length; i++) {
    const folder = config.folders[i];
    
    if (folder.type === 'folder' || folder.type === 'virtual') {
      const card = createFolderCard(folder, i);
      grid.appendChild(card);
    } else if (folder.type === 'file') {
      const card = createFileCard(folder, i);
      grid.appendChild(card);
    }
  }
}

// ── Create Folder Card ──────────────────────────────────────────────
function createFolderCard(folder, index) {
  const card = document.createElement('div');
  card.className = `folder-card ${isEditing ? 'editing' : ''}`;
  card.dataset.index = index;
  card.draggable = isEditing;

  // Icon grid
  const iconGrid = document.createElement('div');
  const gridSize = config.folderGridSize || 3;
  iconGrid.className = `folder-icon-grid grid-${gridSize}`;
  
  if (folder.color) {
    iconGrid.style.background = folder.color;
  }

  // Show preview icons
  const maxIcons = gridSize * gridSize;
  const items = folder.items || [];
  
  for (let i = 0; i < maxIcons; i++) {
    if (i < items.length && items[i].icon) {
      const img = document.createElement('img');
      img.className = 'folder-mini-icon';
      img.src = items[i].icon;
      img.alt = items[i].name;
      img.draggable = false;
      iconGrid.appendChild(img);
    } else {
      const placeholder = document.createElement('div');
      placeholder.className = 'folder-mini-icon placeholder';
      iconGrid.appendChild(placeholder);
    }
  }

  // Name
  const name = document.createElement('div');
  name.className = 'folder-name';
  name.textContent = folder.name;

  // Delete badge
  const deleteBadge = document.createElement('div');
  deleteBadge.className = 'delete-badge';
  deleteBadge.textContent = '×';
  deleteBadge.addEventListener('click', (e) => {
    e.stopPropagation();
    removeFolder(index);
  });

  card.appendChild(deleteBadge);
  card.appendChild(iconGrid);
  card.appendChild(name);

  // Click to open popup
  card.addEventListener('click', (e) => {
    if (isEditing) return;
    openFolderPopup(folder, card);
  });

  // Right-click context menu
  card.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    showContextMenu(e, folder, index);
  });

  // Drag events
  card.addEventListener('dragstart', (e) => {
    draggedItem = folder;
    draggedIndex = index;
    card.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
  });

  card.addEventListener('dragend', () => {
    card.classList.remove('dragging');
    draggedItem = null;
    draggedIndex = -1;
  });

  card.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (draggedIndex !== index) {
      card.classList.add('drag-over');
    }
  });

  card.addEventListener('dragleave', () => {
    card.classList.remove('drag-over');
  });

  card.addEventListener('drop', (e) => {
    e.preventDefault();
    card.classList.remove('drag-over');
    if (draggedIndex !== -1 && draggedIndex !== index) {
      // Swap positions
      const temp = config.folders[draggedIndex];
      config.folders[draggedIndex] = config.folders[index];
      config.folders[index] = temp;
      renderGrid();
      saveCurrentConfig();
    }
  });

  return card;
}

// ── Create File Card ────────────────────────────────────────────────
function createFileCard(file, index) {
  const card = document.createElement('div');
  card.className = `file-card ${isEditing ? 'editing' : ''}`;
  card.dataset.index = index;

  const icon = document.createElement('img');
  icon.className = 'file-icon';
  icon.src = file.icon || '';
  icon.alt = file.name;
  icon.draggable = false;

  const name = document.createElement('div');
  name.className = 'file-name';
  name.textContent = file.name;

  // Delete badge
  const deleteBadge = document.createElement('div');
  deleteBadge.className = 'delete-badge';
  deleteBadge.textContent = '×';
  deleteBadge.style.position = 'relative';
  deleteBadge.style.alignSelf = 'flex-end';
  deleteBadge.addEventListener('click', (e) => {
    e.stopPropagation();
    removeFolder(index);
  });

  if (isEditing) {
    card.appendChild(deleteBadge);
  }
  card.appendChild(icon);
  card.appendChild(name);

  card.addEventListener('dblclick', () => {
    window.api.openFile(file.path);
  });

  return card;
}

// ── Open Folder Popup ───────────────────────────────────────────────
async function openFolderPopup(folder, cardElement) {
  let items = folder.items || [];

  // If it's a real folder, rescan it
  if (folder.type === 'folder' && folder.path) {
    items = await window.api.scanFolder(folder.path);
    // Update cached items
    const idx = config.folders.indexOf(folder);
    if (idx !== -1) {
      config.folders[idx].items = items;
      saveCurrentConfig();
    }
  }

  const rect = cardElement.getBoundingClientRect();
  
  await window.api.openFolderPopup({
    bounds: {
      x: Math.round(rect.left + window.screenX),
      y: Math.round(rect.top + window.screenY),
      width: Math.round(rect.width),
      height: Math.round(rect.height)
    },
    folderData: {
      name: folder.name,
      items: items,
      color: folder.color,
      path: folder.path
    }
  });
}

// ── Add Real Folder ─────────────────────────────────────────────────
async function addRealFolder() {
  const folderPath = await window.api.pickFolder();
  if (!folderPath) return;

  const items = await window.api.scanFolder(folderPath);
  const folderName = folderPath.split('\\').pop() || folderPath.split('/').pop();

  config.folders.push({
    type: 'folder',
    name: folderName,
    path: folderPath,
    items: items,
    color: 'rgba(40, 40, 60, 0.75)'
  });

  renderGrid();
  saveCurrentConfig();
}

// ── Create Virtual Folder ───────────────────────────────────────────
function showCreateFolderModal() {
  document.getElementById('create-folder-modal').classList.remove('hidden');
  document.getElementById('new-folder-name').focus();
}

function hideCreateFolderModal() {
  document.getElementById('create-folder-modal').classList.add('hidden');
  document.getElementById('new-folder-name').value = '';
}

async function createVirtualFolder() {
  const name = document.getElementById('new-folder-name').value.trim() || 'New Folder';
  const activeColor = document.querySelector('.color-swatch.active');
  const color = activeColor ? activeColor.dataset.color : '#1e1e2e';

  config.folders.push({
    type: 'virtual',
    name: name,
    items: [],
    color: color
  });

  hideCreateFolderModal();
  renderGrid();
  saveCurrentConfig();
}

// ── Scan Desktop ────────────────────────────────────────────────────
async function scanDesktop() {
  const desktopItems = await window.api.scanDesktop();
  
  // Group folders and files
  const folders = desktopItems.filter(item => item.isDirectory);
  const files = desktopItems.filter(item => !item.isDirectory);

  // Add each desktop folder
  for (const folder of folders) {
    // Check if already added
    if (config.folders.some(f => f.path === folder.path)) continue;
    
    const items = await window.api.scanFolder(folder.path);
    config.folders.push({
      type: 'folder',
      name: folder.name,
      path: folder.path,
      items: items,
      color: 'rgba(40, 40, 60, 0.75)'
    });
  }

  // Group remaining files into a "Desktop Files" virtual folder
  if (files.length > 0) {
    const existingDesktopGroup = config.folders.find(f => f.name === 'Desktop Files');
    if (existingDesktopGroup) {
      // Update existing
      existingDesktopGroup.items = files;
    } else {
      config.folders.push({
        type: 'virtual',
        name: 'Desktop Files',
        items: files,
        color: '#1a2a3a'
      });
    }
  }

  renderGrid();
  saveCurrentConfig();
}

// ── Add File to Grid ────────────────────────────────────────────────
async function addFileToGrid(filePath) {
  const icon = await window.api.getFileIcon(filePath);
  const name = filePath.split('\\').pop() || filePath.split('/').pop();

  config.folders.push({
    type: 'file',
    name: name,
    path: filePath,
    icon: icon
  });

  renderGrid();
  saveCurrentConfig();
}

// ── Remove Folder ───────────────────────────────────────────────────
function removeFolder(index) {
  config.folders.splice(index, 1);
  renderGrid();
  saveCurrentConfig();
}

// ── Toggle Editing ──────────────────────────────────────────────────
function toggleEditing() {
  isEditing = !isEditing;
  const lockIcon = document.getElementById('lock-icon');
  
  if (isEditing) {
    lockIcon.innerHTML = `
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
      <path d="M7 11V7a5 5 0 0 1 9.9-1"/>
    `;
  } else {
    lockIcon.innerHTML = `
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
      <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
    `;
  }
  
  renderGrid();
}

// ── Context Menu ────────────────────────────────────────────────────
function showContextMenu(event, folder, index) {
  const menu = document.getElementById('context-menu');
  menu.classList.remove('hidden');
  menu.style.left = event.clientX + 'px';
  menu.style.top = event.clientY + 'px';

  // Setup actions
  const items = menu.querySelectorAll('.context-item');
  items.forEach(item => {
    const newItem = item.cloneNode(true);
    item.parentNode.replaceChild(newItem, item);
    
    newItem.addEventListener('click', () => {
      const action = newItem.dataset.action;
      handleContextAction(action, folder, index);
      menu.classList.add('hidden');
    });
  });
}

async function handleContextAction(action, folder, index) {
  switch (action) {
    case 'open':
      if (folder.path) {
        window.api.openFile(folder.path);
      }
      break;
    case 'add-files':
      const files = await window.api.pickFiles();
      if (files) {
        for (const filePath of files) {
          const icon = await window.api.getFileIcon(filePath);
          const name = filePath.split('\\').pop();
          config.folders[index].items = config.folders[index].items || [];
          config.folders[index].items.push({
            name,
            path: filePath,
            icon,
            isDirectory: false
          });
        }
        renderGrid();
        saveCurrentConfig();
      }
      break;
    case 'rename':
      const newName = prompt('Enter new name:', folder.name);
      if (newName) {
        config.folders[index].name = newName;
        renderGrid();
        saveCurrentConfig();
      }
      break;
    case 'change-color':
      // Simple color picker
      const colors = ['#1e1e2e', '#2d2b55', '#1a3a2a', '#3a1a1a', '#1a2a3a', '#3a2a1a'];
      const currentIdx = colors.indexOf(folder.color);
      const nextColor = colors[(currentIdx + 1) % colors.length];
      config.folders[index].color = nextColor;
      renderGrid();
      saveCurrentConfig();
      break;
    case 'remove':
      removeFolder(index);
      break;
  }
}

// ── Settings ────────────────────────────────────────────────────────
function showSettings() {
  const modal = document.getElementById('settings-modal');
  modal.classList.remove('hidden');

  document.getElementById('setting-columns').value = config.gridColumns;
  document.getElementById('columns-value').textContent = config.gridColumns;
  document.getElementById('setting-rows').value = config.gridRows;
  document.getElementById('rows-value').textContent = config.gridRows;
  document.getElementById('setting-folder-grid').value = config.folderGridSize;
  document.getElementById('setting-opacity').value = config.opacity;
  document.getElementById('opacity-value').textContent = config.opacity + '%';
  document.getElementById('setting-icon-size').value = config.iconSize;
  document.getElementById('icon-size-value').textContent = config.iconSize + 'px';
  document.getElementById('setting-theme').value = config.theme;
}

function hideSettings() {
  document.getElementById('settings-modal').classList.add('hidden');
}

function saveSettings() {
  config.gridColumns = parseInt(document.getElementById('setting-columns').value);
  config.gridRows = parseInt(document.getElementById('setting-rows').value);
  config.folderGridSize = parseInt(document.getElementById('setting-folder-grid').value);
  config.opacity = parseInt(document.getElementById('setting-opacity').value);
  config.iconSize = parseInt(document.getElementById('setting-icon-size').value);
  config.theme = document.getElementById('setting-theme').value;

  applyConfig();
  renderGrid();
  saveCurrentConfig();
  hideSettings();
}
