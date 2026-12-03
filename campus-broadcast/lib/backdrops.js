const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../../素材/空镜');
const files = new Map();
const imagePattern = /\.(png|jpe?g|webp)$/i;

function walk(directory) {
  if (!fs.existsSync(directory)) return [];
  const found = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...walk(fullPath));
    else if (entry.isFile() && imagePattern.test(entry.name)) found.push(fullPath);
  }
  return found;
}

const backdrops = walk(root).sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true })).map(file => {
  const relative = path.relative(root, file).split(path.sep);
  const url = '/backdrop-media/' + relative.map(encodeURIComponent).join('/');
  files.set(url, file);
  return url;
});

function randomBackdrop() {
  return backdrops.length ? backdrops[Math.floor(Math.random() * backdrops.length)] : null;
}

function serveBackdrop(req, res, pathname) {
  const file = files.get(pathname);
  if (!file) { res.writeHead(404); res.end(); return; }
  const type = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }[path.extname(file).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, { 'content-type': type, 'cache-control': 'public, max-age=3600' });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
}

module.exports = { backdrops, randomBackdrop, serveBackdrop };
