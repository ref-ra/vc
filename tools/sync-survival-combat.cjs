const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), target = path.join(root, 'index.html');
const begin = '/* SURVIVAL_COMBAT_BEGIN */', end = '/* SURVIVAL_COMBAT_END */';
const html = fs.readFileSync(target, 'utf8'), i = html.indexOf(begin), j = html.indexOf(end);
if(i < 0 || j < i) throw Error('Missing survival combat markers');
const source = fs.readFileSync(path.join(root, 'runtime/survival-combat.js'), 'utf8');
const next = html.slice(0, i) + begin + '\n' + source + '\n' + end + html.slice(j + end.length);
if(process.argv.includes('--check')) { if(next !== html) throw Error('Survival combats embedding out of sync'); console.log('Survival combat source/HTML parity OK'); }
else fs.writeFileSync(target, next);
