const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), target = path.join(root, 'index.html');
const begin = '/* GAME_FEATURES_BEGIN */', end = '/* GAME_FEATURES_END */';
const html = fs.readFileSync(target, 'utf8'), i = html.indexOf(begin), j = html.indexOf(end);
if(i < 0 || j < i) throw Error('Missing game feature markers');
const source = fs.readFileSync(path.join(root, 'runtime/game-features.js'), 'utf8');
const next = html.slice(0, i) + begin + '\n' + source + '\n' + end + html.slice(j + end.length);
if(process.argv.includes('--check')) { if(next !== html) throw Error('Game features embedding out of sync'); console.log('Game feature source/HTML parity OK'); }
else fs.writeFileSync(target, next);
