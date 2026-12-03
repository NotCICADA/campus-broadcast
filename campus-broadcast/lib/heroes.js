const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../素材/选人');
const files = new Map();
const heroes = [];
if (fs.existsSync(root)) {
  for (const group of fs.readdirSync(root, { withFileTypes: true })) {
    if (!group.isDirectory() || /^[._]/.test(group.name)) continue;
    for (const dir of fs.readdirSync(path.join(root, group.name), { withFileTypes: true })) {
      if (!dir.isDirectory()) continue;
      const folder = path.join(root, group.name, dir.name);
      const names = fs.readdirSync(folder).filter(n => fs.statSync(path.join(folder, n)).isFile()).sort((a,b)=>a.localeCompare(b,'zh-CN',{numeric:true}));
      const url = name => {
        if (!name) return null;
        const key = [group.name, dir.name, name].map(encodeURIComponent).join('/');
        const file = path.join(folder, name), stat = fs.statSync(file);
        files.set('/hero-media/' + key, file);
        // Replacing a file under the same name must invalidate OBS/browser caches.
        const revision = `${Math.trunc(stat.mtimeMs).toString(36)}-${stat.size.toString(36)}`;
        return '/hero-media/' + key + '?v=' + revision;
      };
      const portrait = names.find(n => /半身/.test(n) && /\.(png|jpe?g|webp)$/i.test(n));
      const poster = names.find(n => /海报/.test(n) && /\.(png|jpe?g|webp)$/i.test(n));
      if (!portrait && !poster) continue;
      heroes.push({ name: dir.name, category: group.name, portrait: url(portrait), poster: url(poster), voice: url(names.find(n=>/\.(mp3|wav|ogg)$/i.test(n))) });
    }
  }
}
function serveMedia(req, res, pathname) {
  const file = files.get(pathname);
  if (!file) { res.writeHead(404); res.end(); return; }
  const size = fs.statSync(file).size;
  const type = { '.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg' }[path.extname(file).toLowerCase()];
  const headers = { 'content-type':type, 'accept-ranges':'bytes', 'cache-control':'public, max-age=3600' };
  let start = 0, end = size - 1, status = 200;
  if (req.headers.range) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
    if (!match || Number(match[1]) >= size || (match[2] && Number(match[2]) < Number(match[1]))) { res.writeHead(416, { 'content-range':`bytes */${size}` }); res.end(); return; }
    start = Number(match[1]); end = match[2] ? Math.min(Number(match[2]), end) : end; status = 206;
    headers['content-range'] = `bytes ${start}-${end}/${size}`;
  }
  headers['content-length'] = end - start + 1;
  res.writeHead(status, headers);
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file, { start, end }).on('error',()=>res.destroy()).pipe(res);
}
module.exports = { heroes, serveMedia };
