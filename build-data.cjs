const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const upstream = process.argv[2];
const read = name => fs.readFileSync(path.join(upstream, name), 'utf8').trim();
const source = vm.runInNewContext('(' + read('data.js') + ')', {}, {timeout: 5000});
const data = {};
for (const key of ['species','moves','types','abilities','items','splits','tmMoves','tutorMoves','sprites','evolutions']) data[key] = source[key];
const tables = ['ABILITIES_NORMAL','ABILITIES_RESTRICTED','MOVES_NORMAL','MOVES_RESTRICTED','CHARACTER_ENCODINGS'];
for (const name of tables) {
  const literal = read('src/abilityRandomizer.js').match(new RegExp('const ' + name + ' = (\\[[\\s\\S]*?\\])'));
  data[name] = vm.runInNewContext(literal[1], {}, {timeout: 1000});
}
fs.writeFileSync(path.join(__dirname, 'dist', 'dex-data.js'), 'globalThis.rrDex = ' + JSON.stringify(data) + ';\n');
