'use strict';

globalThis.rrEngine = (() => {
  const dex = globalThis.rrDex;
  function readSave(buffer) {
    if (buffer.byteLength < 0x1c000) throw Error('Choose an in-game battery save (.sav), usually 128 KB.');
    const view = new DataView(buffer);
    const banks = new Map();
    for (let offset = 0; offset < 0x1c000; offset += 0x1000) {
      const id = view.getUint16(offset + 0xff4, true);
      if (id >= 14 || view.getUint32(offset + 0xff8, true) !== 0x08012025) continue;
      const index = view.getUint32(offset + 0xffc, true);
      if (!banks.has(index)) banks.set(index, new Map());
      banks.get(index).set(id, offset);
    }
    const complete = [...banks].filter(([, sectors]) => sectors.size === 14);
    if (!complete.length) throw Error('No complete in-game save found. Save in Radical Red and export the battery save again.');
    const [, sectors] = complete.reduce((current, next) =>
      ((next[0] - current[0]) | 0) > 0 ? next : current);
    const trainer = sectors.get(0);
    const settings = sectors.get(4);
    const flags = view.getUint8(trainer + 0xf2c);
    let name = '';
    for (let i = 0; i < 8; i++) {
      const code = view.getUint8(trainer + i);
      if (code === 255) break;
      name += dex.CHARACTER_ENCODINGS[code] ?? '';
    }
    return {
      name: name.trim(),
      trainerId: view.getUint32(trainer + 0x0a, true),
      abilities: Boolean(flags & 4),
      learnset: Boolean(flags & 2),
      restricted: Boolean(view.getUint8(settings + 0xdc3) & 0x40),
      hardcore: Boolean(view.getUint8(settings + 0xdb2) & 0x10)
    };
  }

  // Match the Radical Red Dex's species-specific randomizer mapping.
  function ability(save, species, [id, variant]) {
    if (!save?.abilities || !id) return [id, variant];
    const table = save.restricted ? dex.ABILITIES_RESTRICTED : dex.ABILITIES_NORMAL;
    const trainer = Math.max(1, save.trainerId);
    let index = (((trainer & 0xffff) % table.length) + species + id) & 0xffff;
    if (index > table.length) index = (index - table.length + 2) & 0xffff;
    return [table[(index ^ ((trainer >>> 16) % 255)) % table.length], 0];
  }

  function move(save, species, id) {
    if (!save?.learnset || id === 0 || id === 165) return id;
    const table = save.restricted ? dex.MOVES_RESTRICTED : dex.MOVES_NORMAL;
    return table[((Math.max(1, save.trainerId) * species * id) % 0x100000000) % table.length];
  }

  function levelMoves(mon, save, cap) {
    return (mon.levelupMoves ?? []).filter(([, level]) => level <= cap)
      .map(([id, level]) => ({ move: dex.moves[move(save, mon.ID, id)], level }));
  }

  return { readSave, ability, move, levelMoves };
})();

