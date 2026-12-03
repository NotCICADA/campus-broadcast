const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../../素材/背景音乐');
const files = new Map();

function register(relative) {
  const file = path.join(root, relative);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile() || !/\.(mp3|wav|ogg)$/i.test(file)) return null;
  const url = '/music-media/' + relative.split(path.sep).map(encodeURIComponent).join('/');
  files.set(url, file);
  return url;
}

function filesIn(directory) {
  const folder = path.join(root, directory);
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const relative = path.join(directory, entry.name);
    return entry.isDirectory() ? filesIn(relative) : [register(relative)].filter(Boolean);
  });
}

function named(name) { return register(path.join('赛后', name)); }
function namedPregame(name) { return register(path.join('赛前', name)); }

const music = {
  format: register(path.join('赛制介绍', '赛制介绍.mp3')),
  bp: filesIn('bp'),
  showdown: register(path.join('巅峰对决', '巅峰对决.mp3')),
  matchups: named('赛后数据.mp3'),
  mvp: named('MVP.mp3'),
  intermission: named('局间.mp3'),
  winner: named('胜方.mp3'),
  intro: namedPregame('阵容展示.mp3')
};

function serveMusicMedia(req, res, pathname) {
  const file = files.get(pathname);
  if (!file) { res.writeHead(404); res.end(); return; }
  const size = fs.statSync(file).size;
  const type = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg' }[path.extname(file).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, { 'content-type': type, 'content-length': size, 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=3600' });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
}

module.exports = { music, serveMusicMedia };
