// Generate a simple PNG icon for the tray
// This creates a 16x16 icon with a grid pattern
const fs = require('fs');
const path = require('path');

// Minimal valid 16x16 PNG with a grid pattern (purple theme)
// We'll use a base64-encoded pre-made icon
const iconBase64 = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAhElEQVQ4T2NkoBAwUqifgWoG/P//n+Hv378Mf/78YWBiYmJgZGQEmcBATQNAmkFe+P//PwOIBhmAzQBGRkYGZmZmBhYWFogisgxA1wzyEsgAqjkfxQsEDUC2hSALBrYXyPICLl+Q7QV8YYAvHHAaQCgeyCLSDCAmLZDtBVJTI2EDAAB/Tz22hl5tNgAAAABJRU5ErkJggg==';

fs.writeFileSync(
  path.join(__dirname, 'assets', 'tray-icon.png'),
  Buffer.from(iconBase64, 'base64')
);

console.log('Tray icon created!');
