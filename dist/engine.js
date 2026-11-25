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

  const natures = ['Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty',
    'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax',
    'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive',
    'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash',
    'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky'];
  const stats = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe'];
  const order = [0, 1, 2, 4, 5, 3];
  const natureOrder = ['Atk', 'Def', 'Spe', 'SpA', 'SpD'];

  function natureEffect(nature, stat) {
    const index = natures.indexOf(nature);
    if (index < 0) return 0;
    return Number(natureOrder[Math.floor(index / 5)] === stat) - Number(natureOrder[index % 5] === stat);
  }

  function battleStats(mon, entry) {
    return order.map((index, i) => {
      if (i === 0 && mon.dexID === 292) return 1;
      const base = Math.floor((2 * mon.stats[index] + 31) * entry.level / 100);
      if (i === 0) return base + entry.level + 10;
      return Math.floor((base + 5) * (10 + natureEffect(entry.nature, stats[i])) / 10);
    });
  }

  const statusEffects = [
    [/\bflinch\w*/i, 'flinch'], [/\bburn\w*/i, 'burn'],
    [/\bfrostbit\w*/i, 'frostbite'], [/\bfreez\w*|\bfrozen\b/i, 'freeze'],
    [/\bparaly\w*/i, 'paralysis'], [/\bconfus\w*/i, 'confusion'],
    [/\b(?:badly|severely) poison/i, 'bad poison'], [/\bpoison\w*/i, 'poison'],
    [/\bsleep\b/i, 'sleep']
  ];
  const statNames = [
    [/\bsp\.?\s*(?:def\.?|defense)\b/i, 'Sp. Def'],
    [/\bsp\.?\s*(?:atk\.?|attack)\b/i, 'Sp. Atk'],
    [/\b(?:defense|def)\b/i, 'Def'], [/\b(?:attack|atk)\b/i, 'Atk'],
    [/\bspeed\b/i, 'Speed'], [/\baccuracy\b/i, 'accuracy'],
    [/\ball (?:the user's )?stats\b/i, 'all stats']
  ];

  function moveEffect(move) {
    const description = move.description?.trim().replace(/\s+/g, ' ') ?? '';
    const chance = move.secondaryEffectChance;
    const effects = [];
    if (chance > 0 && chance < 100) {
      const normalized = description.replace(/\bSp\./gi, 'Sp');
      const clauses = normalized.match(/\b(?:may|can)\b[^!?]*?(?=\.\s+\w|\.$|[!?]|$)/gi) ?? [];
      const clause = clauses.find(text => statusEffects.some(([pattern]) => pattern.test(text))
        || /\b(?:lower|cut|raise)\w*\b/i.test(text)) ?? clauses[0] ?? description;
      const kinds = statusEffects.filter(([pattern]) => pattern.test(clause)).map(([, label]) => label);
      if (kinds.includes('bad poison')) kinds.splice(kinds.indexOf('poison'), 1);
      const stat = statNames.find(([pattern]) => pattern.test(clause))?.[1];
      const change = clause.match(/\b(lower|cut|raise)\w*/i)?.[1].toLowerCase();
      if (stat && change) kinds.push(`${stat} ${change === 'raise' ? 'up' : 'down'}`);
      if (/deal double damage/i.test(clause) && move.name === 'Fickle Beam') kinds.push('double damage');
      if (move.name === 'Tri Attack' || move.name === 'Dire Claw') {
        return `${chance}% ${kinds.slice(0, -1).join(', ')} or ${kinds.at(-1)}`;
      }
      if (kinds.length === 1) effects.push(`${chance}% ${kinds[0]}`);
      if (kinds.length > 1 || !kinds.length) return description;
    }
    if (/absorbs? half (?:the )?damage/i.test(description)) effects.push('Heals ½ damage dealt');
    if (/hurts the user|damages the user|recoil/i.test(description)) effects.push('Recoil');
    if (/recharges unless it KOs/i.test(description)) effects.push('Recharge unless it KOs');
    if (/high critical-hit ratio|high chance of a critical hit/i.test(description)) effects.push('High crit rate');
    if (effects.length) return effects.join(' · ');
    return description;
  }

  return { readSave, ability, move, levelMoves, natures, stats, order, natureEffect, battleStats, moveEffect };
})();

