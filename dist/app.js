'use strict';

const dex = rrDex;
const engine = rrEngine;
// Keep these labels stable because saved catches use them as keys.
const locations = [
  'STARTER', 'PALLET TOWN', 'ROUTE 1', 'VIRIDIAN CITY', 'ROUTE 22', 'ROUTE 21A',
  'ROUTE 2', 'VIRIDIAN FOREST', 'FOREST EXPANSION', 'DIGLETT CAVE', 'PEWTER CITY', 'PEWTER EGG',
  'ROUTE 3', 'MT MOON 1F', 'MT MOON B1F', 'MT MOON B2F', 'ROUTE 4',
  'CERULEAN CITY', 'CERULEAN EGG', 'ROUTE 24', 'ROUTE 25',
  'ROUTE 5', 'ROUTE 6', 'VERMILLION CITY', 'S.S. ANNE', 'ROUTE 11', 'DIGLETT CAVE B1F',
  'ROUTE 9', 'ROUTE 10', 'ROCK TUNNEL 1F', 'ROCK TUNNEL B1F', 'ROUTE 8', 'ROUTE 7',
  'CELADON CITY', 'ROUTE 16', 'PKMN TOWER 3/5F', 'PKMN TOWER 4F', 'PKMN TOWER 6F', 'PKMN TOWER 7F',
  'ROUTE 17', 'ROUTE 18', 'ROUTE 12', 'ROUTE 13', 'ROUTE 14', 'ROUTE 15',
  'FUCHSIA CITY', 'SAFARI ZONE', 'POWER PLANT',
  'ROUTE 19', 'ROUTE 20', 'SEAFOAM 1F', 'SEAFOAM B1F', 'SEAFOAM B2F', 'SEAFOAM B3F', 'SEAFOAM B4F',
  'CINNABAR ISLAND', 'FOSSIL REVIVAL', 'ROUTE 21B', 'MANSION 1F', 'MANSION 2F', 'MANSION 3F', 'MANSION B1F',
  'CERULEAN CAVE 1F', 'CERULEAN CAVE 2F', 'CERULEAN CAVE B1F', 'MANSION 4F',
  'ROUTE 23', 'VICTORY ROAD 1F', 'VICTORY ROAD 2F', 'VICTORY ROAD 3F'
];
const mons = Object.values(dex.species).filter(mon => mon.ID && mon.key)
  .sort((a, b) => a.key.localeCompare(b.key));
const $ = id => document.getElementById(id);
const storageKey = 'rr-soul-link-v1';
const backupFormat = 'radical-red-soul-link';
let state = { entries: {}, cap: 15, save: null, runLives: 10 };
try { Object.assign(state, JSON.parse(localStorage.getItem(storageKey))); } catch {}
if (!Number.isInteger(state.runLives) || state.runLives < 0 || state.runLives > 10) state.runLives = 10;
for (const entry of Object.values(state.entries)) {
  if (Number.isInteger(entry.lives)) entry.lives = Math.max(0, Math.min(3, entry.lives));
  else entry.lives = entry.dead ? 0 : 3;
  entry.dead = entry.lives === 0;
  if (entry.dead) entry.team = false;
}
let selected = locations.find(route => state.entries[route]) ?? locations[0];
let preview;
let editing;
let view = 'encounters';
let activeTab = 'Level up';
const tabs = ['Level up', 'Pre-evolution', 'TM / HM', 'Tutor', 'Egg', 'Event'];

function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    return true;
  } catch {
    showError('Browser storage is unavailable. Changes will last until you close or reload this page.');
    return false;
  }
}

function element(tag, cls, content) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (content !== undefined) node.textContent = content;
  return node;
}

function button(label, cls, action) {
  const node = element('button', cls, label);
  node.type = 'button';
  node.onclick = action;
  return node;
}

function sprite(mon) {
  const img = element('img', 'sprite');
  img.alt = '';
  img.src = dex.sprites[mon?.ID] ?? dex.sprites[0];
  return img;
}

function typeBadge(id) {
  const type = dex.types[id];
  const badge = element('span', 'type', type?.name ?? 'Unknown');
  if (type) badge.style.setProperty('--type', type.color);
  return badge;
}

const matchupTypes = Object.values(dex.types);
const multiplierText = value => `${value}×`;

function typeMultiplier(attack, defenders) {
  const chart = dex.types[attack]?.matchup;
  return [...new Set(defenders)].reduce((total, type) => {
    const factor = chart?.[type];
    return total * (factor === 1 ? 0 : factor === 5 ? 0.5 : factor === 20 ? 2 : 1);
  }, 1);
}

function moveMultiplier(move, target) {
  if (move.name === 'Freeze-Dry' && dex.types[target].name === 'Water') return 2;
  if (move.name === 'Flying Press') {
    const flying = matchupTypes.find(type => type.name === 'Flying').ID;
    return typeMultiplier(move.type, [target]) * typeMultiplier(flying, [target]);
  }
  return typeMultiplier(move.type, [target]);
}

function damagingMoves(entry) {
  return (entry?.moves ?? []).map(id => dex.moves[id])
    .filter(move => move && move.power > 0 && dex.splits[move.split] !== 'Status');
}

function matchupTable(headers, rows) {
  const frame = element('div', 'matchup-scroll');
  frame.tabIndex = 0;
  frame.setAttribute('aria-label', 'Scrollable type matchups');
  const table = element('table', 'matchup-table');
  const heading = table.createTHead().insertRow();
  headers.forEach(text => {
    const cell = element('th');
    cell.append(text);
    cell.scope = 'col';
    heading.append(cell);
  });
  const body = table.createTBody();
  rows.forEach(([type, ...values]) => {
    const row = body.insertRow();
    const label = element('th');
    label.scope = 'row';
    label.append(typeBadge(type));
    row.append(label);
    values.forEach(([text, cls = '', title = '']) => {
      const cell = element('td', cls, text);
      if (title) cell.title = title;
      row.append(cell);
    });
  });
  frame.append(table);
  return frame;
}

function pokemonMatchups(mon, entry) {
  const panel = element('details', 'matchup-panel');
  panel.append(element('summary', '', 'Type matchups'));
  for (const value of [4, 2, 0.5, 0.25, 0]) {
    const types = matchupTypes.filter(type => typeMultiplier(type.ID, mon.type) === value);
    if (!types.length) continue;
    const label = value === 0 ? 'Immune' : value > 1 ? 'Weak' : 'Resists';
    const group = element('div', 'matchup-group');
    group.append(element('strong', '', `${label} ${multiplierText(value)}`),
      ...types.map(type => typeBadge(type.ID)));
    panel.append(group);
  }
  const moves = damagingMoves(entry);
  if (moves.length) {
    const group = element('div', 'matchup-group');
    const targets = matchupTypes.filter(type => moves.some(move => moveMultiplier(move, type.ID) > 1));
    group.append(element('strong', '', 'Moves hit'),
      ...(targets.length ? targets.map(type => typeBadge(type.ID)) : [element('span', '', 'No super-effective coverage')]));
    panel.append(group);
  }
  panel.append(element('p', 'muted', 'Type chart only. Move coverage is against single types.'));
  return panel;
}

let coverageMode = 'defense';

function coverageSummary(label, rows, count, tone, detail) {
  const section = element('div', `coverage-summary ${tone}`);
  section.append(element('h3', '', label));
  const list = element('ul');
  rows.forEach(row => {
    const item = element('li');
    item.append(typeBadge(row.type.ID), element('span', '', detail(row, count)));
    list.append(item);
  });
  if (!rows.length) list.append(element('li', 'muted', 'None'));
  section.append(list);
  return section;
}

function renderTeamMatchups(team) {
  const target = $('matchup-content');
  const defense = coverageMode === 'defense';
  $('coverage-defense').setAttribute('aria-pressed', String(defense));
  $('coverage-offense').setAttribute('aria-pressed', String(!defense));
  if (!team.length) {
    target.replaceChildren(element('p', 'muted', 'Add a Pokémon to your team to see coverage.'));
    return;
  }
  const members = team.map(route => {
    const entry = state.entries[route];
    const mon = dex.species[entry.id];
    return { name: entry.nickname || mon.key, mon, moves: damagingMoves(entry) };
  });
  const rows = matchupTypes.map(type => {
    const cells = members.map(({ mon, moves }) => {
      if (defense) return { value: typeMultiplier(type.ID, mon.type), names: [] };
      if (!moves.length) return { value: null, names: [] };
      const factors = moves.map(move => moveMultiplier(move, type.ID));
      const value = Math.max(...factors);
      return { value, names: moves.filter((_, i) => factors[i] === value).map(move => move.name) };
    });
    return { type, cells,
      above: cells.filter(({ value }) => value > 1).length,
      below: cells.filter(({ value }) => value > 0 && value < 1).length,
      immune: cells.filter(({ value }) => value === 0).length };
  });
  const total = members.length;
  const threshold = Math.max(2, Math.ceil(total / 2));
  const answers = row => row.below + row.immune;
  const critical = rows.filter(row => row.above >= threshold && row.above > answers(row));
  const weak = rows.filter(row => row.above > answers(row) && !critical.includes(row));
  const strong = rows.filter(row => answers(row) > row.above).sort((a,b) => answers(b) - answers(a));
  const gaps = rows.filter(row => row.above === 0);
  const hits = rows.filter(row => row.above > 0).sort((a,b) => b.above - a.above);
  const weakText = (row, n) => `${row.above}/${n} weak · ${row.below} resist · ${row.immune} immune`;
  const summary = defense ? [
    coverageSummary('Shared weaknesses', critical, total, 'coverage-negative', weakText),
    coverageSummary('Other weak spots', weak, total, 'coverage-negative', weakText),
    coverageSummary('Defensive strengths', strong, total, 'coverage-positive', (row,n) => `${row.below}/${n} resist · ${row.immune} immune · ${row.above} weak`)
  ] : [
    coverageSummary('No super-effective move', gaps, total, 'coverage-negative', (row,n) => `0/${n} hit`),
    coverageSummary('Super-effective coverage', hits, total, 'coverage-positive', (row,n) => `${row.above}/${n} hit`)
  ];
  const headers = members.map(({ name, mon }) => {
    const heading = element('span', 'coverage-member');
    heading.append(sprite(mon), element('span', '', name));
    return heading;
  });
  const table = matchupTable([defense ? 'Attacking type' : 'Defending type', ...headers,
    ...(defense ? ['Weak', 'Resist', 'Immune'] : ['Super-effective', 'Resisted', 'No effect'])],
    rows.map(({ type, cells, above, below, immune }) => [type.ID, ...cells.map(({ value, names }) => {
      const tone = value === 0 ? 'matchup-immune' : value === null || value === 1 ? '' :
        (defense ? value > 1 : value < 1) ? 'matchup-weak' : 'matchup-safe';
      return [value === null ? '—' : multiplierText(value), tone, names.join(', ') ||
        (value === null ? 'No recorded damaging move' : '')];
    }), [above, above ? (defense ? 'matchup-weak' : 'matchup-safe') : ''],
    [below, below ? (defense ? 'matchup-safe' : 'matchup-weak') : ''],
    [immune, immune ? 'matchup-immune' : '']]));
  target.replaceChildren(element('p', 'muted', defense
    ? 'Damage taken by each team member based on typing.'
    : `Best multiplier for each member’s recorded damaging moves against single types. ${hits.length} of ${rows.length} types hit super effectively.`),
    ...summary, table,
    element('p', 'muted', 'Type matchups exclude abilities, held items, and field effects.'));
}

function renderTypeChart() {
  const headers = matchupTypes.map(type => type.name);
  $('type-chart').append(matchupTable(['Attacks ↓ / Defends →', ...headers], matchupTypes.map(attack =>
    [attack.ID, ...matchupTypes.map(defender => {
      const value = typeMultiplier(attack.ID, [defender.ID]);
      return [multiplierText(value), value > 1 ? 'matchup-weak' : value < 1 ? 'matchup-safe' : ''];
    })])));
}

function info(name, description) {
  const wrap = element('span', 'info');
  const nameNode = element('span', 'info-label', name);
  wrap.append(nameNode);
  if (description) {
    nameNode.tabIndex = 0;
    const tip = element('span', 'tip', description);
    tip.id = 'tip-' + (++tipCount);
    tip.role = 'tooltip';
    nameNode.setAttribute('aria-describedby', tip.id);
    wrap.append(tip);
  }
  return wrap;
}
let tipCount = 0;

function openPicker(route) {
  editing = route;
  $('picker-title').textContent = state.entries[route] ? 'Replace Pokémon' : 'Add Pokémon';
  $('picker-route').textContent = route;
  $('species-query').value = '';
  renderChoices();
  $('picker').showModal();
  $('species-query').focus();
}

const normalize = text => text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim();

function renderChoices() {
  const term = normalize($('species-query').value);
  const matches = mons.filter(mon => normalize(mon.key).includes(term)).slice(0, 50);
  $('choices').replaceChildren(...matches.map(mon => {
    const choice = button('', 'choice', () => {
      selected = editing;
      preview = undefined;
      activeTab = 'Level up';
      $('picker').close();
      editCatch(editing, mon);
    });
    choice.append(sprite(mon), element('strong', '', mon.key), ...[...new Set(mon.type)].map(typeBadge));
    return choice;
  }));
  if (!matches.length) $('choices').append(element('p', 'muted', 'No Pokémon match your search.'));
}

function renderRoutes() {
  const query = normalize($('query').value);
  const filter = $('filter').value;
  const caught = Object.values(state.entries);
  $('count').textContent = `${caught.length} / ${locations.length} caught · ${teamRoutes().length} / 6 on team`;
  const rows = locations.flatMap(route => {
    const entry = state.entries[route];
    const mon = dex.species[entry?.id];
    if (filter === 'caught' && !entry || filter === 'empty' && entry || filter === 'team' && (!entry?.team || entry.lives === 0)) return [];
    if (!normalize(route + ' ' + (mon?.key ?? '') + ' ' + (entry?.nickname ?? '')).includes(query)) return [];
    const row = button('', 'route' + (route === selected ? ' selected' : ''), () => {
      selected = route;
      preview = undefined;
      activeTab = 'Level up';
      render();
      if (!mon) openPicker(route);
      else if (matchMedia('(max-width: 760px)').matches) $('details').scrollIntoView({ block: 'start' });
    });
    row.setAttribute('aria-pressed', String(route === selected));
    const icon = mon ? sprite(mon) : element('span', 'empty-icon', '+');
    const text = element('span', 'route-text');
    text.append(element('span', 'route-name', route), element('strong', '', entry?.nickname || mon?.key || 'Add Pokémon'));
    row.append(icon, text, element('span', entry?.lives === 0 ? 'dead-status' : 'route-end', entry ? `${entry.lives} ♥` : entry?.team ? '◆ Team' : '›'));
    return [row];
  });
  $('routes').replaceChildren(...rows);
  if (!rows.length) $('routes').append(element('p', 'muted', 'No locations match this filter.'));
}

function related(mon) {
  const root = dex.species[mon.ancestor] ?? mon;
  const seen = new Set();
  const result = [];
  function visit(current, edge) {
    if (!current || seen.has(current.ID)) return;
    seen.add(current.ID);
    result.push({ mon: current, edge });
    for (const evo of current.evolutions ?? []) visit(dex.species[evo[2]], evo);
  }
  visit(root);
  visit(mon);
  return result;
}

function condition([method, n, , extra]) {
  const special = {
    1: 'Friendship', 2: 'Friendship · Day', 3: 'Friendship · Night',
    7: dex.items[n]?.name + (n === 101 ? (extra === 254 ? ' · Female' : ' · Male') : ''),
    14: 'Ninjask evolution · Empty party slot + Poké Ball',
    17: `Friendship + ${dex.types[n]?.name} move`,
    26: `Level up knowing ${dex.moves[n]?.name}`,
    27: `Level up with ${dex.species[n]?.name} in party`,
    254: extra === 2 ? dex.moves[n]?.name : dex.items[n]?.name
  };
  const suffix = {
    8: ' · Atk > Def', 9: ' · Atk = Def', 10: ' · Atk < Def', 11: ' · 50% chance',
    12: ' · 50% chance', 16: ' · Rain', 18: ` · ${dex.types[extra]?.name} in party`,
    20: ' · Male', 21: ' · Female', 22: ' · Night', 23: ' · Day',
    28: extra === 1041 ? ' · Day' : extra === 5144 ? ' · Night' : ' · Dusk',
    30: ' · Amped nature', 31: ' · Low Key nature'
  };
  return special[method] ?? `Lv. ${n}${suffix[method] ?? ''}`;
}

function moveRows(mon) {
  if (activeTab === 'Level up') return engine.levelMoves(mon, state.save, state.cap);
  if (activeTab === 'Pre-evolution') {
    const parents = related(mon).filter(({mon: candidate}) => candidate.evolutions?.some(evo => evo[2] === mon.ID));
    const levels = new Map();
    const seen = new Set();
    function collect(parent) {
      if (seen.has(parent.ID)) return;
      seen.add(parent.ID);
      for (const {move, level} of engine.levelMoves(parent, state.save, state.cap)) {
        if (move) levels.set(move.ID, Math.min(level, levels.get(move.ID) ?? Infinity));
      }
      for (const {mon: candidate} of related(parent)) {
        if (candidate.evolutions?.some(evo => evo[2] === parent.ID)) collect(candidate);
      }
    }
    for (const {mon: parent} of parents) collect(parent);
    const ownMoves = new Set(engine.levelMoves(mon, state.save, state.cap).map(row => row.move?.ID));
    return [...levels].filter(([id]) => !ownMoves.has(id)).sort((a, b) => a[1] - b[1])
      .map(([id, level]) => ({ move: dex.moves[id], level }));
  }
  return [...new Set(sourceMoveIds(mon, activeTab))].map(id => ({ move: dex.moves[id] }));
}

function sourceMoveIds(mon, source) {
  return {
    'TM / HM': mon.tmMoves?.map(id => dex.tmMoves[id]),
    'Tutor': mon.tutorMoves?.map(id => dex.tutorMoves[id]),
    'Egg': mon.eggMoves,
    'Event': mon.eventMoves
  }[source] ?? [];
}

function learnset(mon) {
  const section = element('section', 'learn');
  const tabBar = element('div', 'tabs');
  tabBar.setAttribute('aria-label', 'Move sources');
  for (const tab of tabs) {
    const control = button(tab, '', () => {
      activeTab = tab;
      renderDetails();
      [...$('details').querySelectorAll('.tabs button')].find(node => node.textContent === tab)?.focus();
    });
    control.setAttribute('aria-pressed', String(activeTab === tab));
    tabBar.append(control);
  }
  const rows = moveRows(mon).filter(row => row.move);
  section.append(element('h3', '', 'Learnset'), tabBar);
  if (!['Level up', 'Pre-evolution'].includes(activeTab)) {
    section.append(element('p', 'muted', 'Availability depends on the move source and your progress.'));
  }
  if (!rows.length) {
    section.append(element('p', 'muted', 'No moves available in this view.'));
    return section;
  }
  const table = element('table');
  const header = table.createTHead().insertRow();
  const showLevel = ['Level up', 'Pre-evolution'].includes(activeTab);
  for (const label of [...(showLevel ? ['Lv.'] : []), 'Move', 'Type', 'Category', 'Power', 'Acc.', 'PP']) {
    const th = element('th', '', label);
    th.scope = 'col';
    header.append(th);
  }
  const body = table.createTBody();
  for (const {move, level} of rows) {
    const row = body.insertRow();
    if (showLevel) row.insertCell().textContent = level || 'Evo.';
    row.insertCell().append(info(move.name, move.description));
    row.insertCell().append(typeBadge(move.type));
    for (const val of [dex.splits[move.split], move.power > 1 ? move.power : '—', move.accuracy ? move.accuracy + '%' : '—', move.pp]) row.insertCell().textContent = val;
  }
  const scroll = element('div', 'table-scroll');
  scroll.append(table);
  section.append(scroll);
  return section;
}

function renderDetails() {
  $('location').textContent = selected;
  const panel = $('details');
  panel.replaceChildren();
  const entry = state.entries[selected];
  const caught = dex.species[entry?.id];
  if (!caught) {
    const blank = element('div', 'blank');
    blank.append(element('div', 'ball'), element('h3', '', 'No encounter logged'),
      element('p', '', 'Add the Pokémon you caught at this location.'),
      button('+ Add Pokémon', 'primary', () => openPicker(selected)));
    panel.append(blank);
    return;
  }
  const mon = dex.species[preview] ?? caught;
  const hero = element('div', 'hero');
  const portrait = element('div', 'portrait');
  portrait.append(sprite(mon));
  const names = element('div');
  names.append(element('small', 'muted', mon.ID === caught.ID ? 'CAUGHT POKÉMON' : 'EVOLUTION PREVIEW'),
    element('h3', 'species-title', mon.key), ...[...new Set(mon.type)].map(typeBadge));
  if (entry.nickname) names.append(element('span', 'muted', entry.nickname));
  if (entry.lives === 0) names.append(element('span', 'dead-status', 'Dead'));
  const actions = element('div', 'actions');
  actions.append(button('Open in box', 'secondary', () => {
    setView('box');
    editCatch(selected);
  }), button('Replace', 'text', () => openPicker(selected)),
    button('Remove', 'text danger', () => {
      if (!confirm(`Remove ${caught.key} from ${selected}?`)) return;
      delete state.entries[selected];
      preview = undefined;
      persist();
      render();
    }));
  hero.append(portrait, names, actions);
  const facts = element('div', 'facts');
  const abilities = element('section');
  abilities.append(element('h3', '', state.save?.abilities ? 'Randomized abilities' : 'Abilities'));
  mon.abilities.forEach((pair, i) => {
    const [id, variant] = engine.ability(state.save, mon.ID, pair);
    const ability = dex.abilities[id];
    if (!id || !ability) return;
    const line = element('div', 'fact');
    line.append(element('small', '', ['Slot 1', 'Slot 2', 'Hidden'][i]), info(ability.names[variant] ?? ability.names[0], ability.description));
    abilities.append(line);
  });
  const items = element('section');
  const wild = element('div', 'wild');
  wild.append(element('h3', '', 'Wild held items'));
  mon.items.forEach((id, i) => {
    const item = dex.items[id];
    if (!id || !item) return;
    const line = element('div', 'fact');
    line.append(element('small', '', i ? 'Rare' : 'Common'), info(item.name, item.description));
    wild.append(line);
  });
  if (wild.children.length === 1) wild.append(element('p', 'muted', 'None listed'));
  items.append(wild);
  facts.append(abilities, items);
  const family = element('section', 'family');
  family.append(element('h3', '', 'Evolution family'));
  const stages = element('div', 'stages');
  for (const { mon: member, edge } of related(caught)) {
    const stage = button('', '', () => {
      preview = member.ID;
      activeTab = 'Level up';
      renderDetails();
      [...$('details').querySelectorAll('.stages button')].find(node => node.getAttribute('aria-pressed') === 'true')?.focus();
    });
    stage.setAttribute('aria-pressed', String(member.ID === mon.ID));
    const label = element('span');
    label.append(element('strong', '', member.key));
    if (edge) label.append(element('small', '', condition(edge)));
    stage.append(sprite(member), label);
    stages.append(stage);
  }
  family.append(stages);
  panel.append(hero, facts, pokemonMatchups(mon, mon.ID === caught.ID ? entry : null), family, learnset(mon));
}

function setView(next) {
  view = next;
  render();
}

function battleEntry(entry) {
  return {
    ...entry,
    level: state.cap,
    nature: entry.nature ?? 'Hardy',
    moves: entry.moves ?? []
  };
}

function possibleAbilities(mon) {
  return mon.abilities.flatMap((pair, slot) => {
    const [id, variant] = engine.ability(state.save, mon.ID, pair);
    return id && dex.abilities[id] ? [{id, variant, slot}] : [];
  });
}

const levelEvolutionMethods = new Set([4, 8, 9, 10, 11, 12, 13, 16, 18, 20, 21, 22, 23, 28, 30, 31]);

function nextEvolutions(mon) {
  return (mon.evolutions ?? []).filter(([method, , id]) => method !== 254 && dex.species[id]);
}

function abilityName({id, variant}) {
  const ability = dex.abilities[id];
  return ability?.names[variant] ?? ability?.names[0] ?? 'Ability';
}

function teamRoutes() {
  return locations.filter(route => state.entries[route]?.team && state.entries[route].lives > 0);
}

function statStrip(mon, entry) {
  const strip = element('dl', 'stat-strip');
  engine.battleStats(mon, entry).forEach((value, index) => {
    const stat = engine.stats[index];
    const effect = engine.natureEffect(entry.nature, stat);
    const group = element('div', effect > 0 ? 'boost' : effect < 0 ? 'drop' : '');
    group.append(element('dt', '', stat), element('dd', '', value));
    strip.append(group);
  });
  return strip;
}

function loseLife(route) {
  const entry = state.entries[route];
  if (!entry || entry.lives <= 0) return;
  entry.lives -= 1;
  entry.dead = entry.lives === 0;
  if (entry.dead) entry.team = false;
  persist();
  renderBox();
}

function loseLifeButton(route, entry) {
  const buttonNode = button('− Life', 'life-action', () => loseLife(route));
  buttonNode.disabled = entry.lives <= 0;
  buttonNode.setAttribute('aria-label', `Subtract one life from ${entry.nickname || dex.species[entry.id].key}`);
  buttonNode.title = entry.lives > 0 ? 'Subtract one life' : 'No lives remaining';
  return buttonNode;
}

function renderBox() {
  const team = teamRoutes();
  renderTeamMatchups(team);
  $('team-count').textContent = `${team.length} / 6`;
  $('team-grid').replaceChildren(...Array.from({ length: 6 }, (_, i) => {
    const route = team[i];
    if (!route) return element('div', 'team-empty', 'Empty team slot');
    const entry = battleEntry(state.entries[route]);
    const mon = dex.species[entry.id];
    const card = element('article', 'team-card');
    const identity = element('div', 'team-identity');
    const name = element('div');
    name.append(element('h3', '', entry.nickname || mon.key),
      element('span', 'muted', [entry.nickname && mon.key, `Lv. ${entry.level}`, entry.nature].filter(Boolean).join(' · ')));
    identity.append(sprite(mon), name, button('Edit', 'text', () => editCatch(route)));
    identity.lastChild.setAttribute('aria-label', `Edit ${mon.key}`);
    if (nextEvolutions(mon).length) {
      const evolve = button('Evolve', 'text', () => {
        editCatch(route);
        $('catch-fields').querySelector('.evolve-options').focus();
      });
      evolve.setAttribute('aria-label', `Evolve ${mon.key}`);
      identity.append(evolve);
    }
    const typing = element('div', 'team-types');
    typing.append(...[...new Set(mon.type)].map(typeBadge));
    const traits = element('div', 'team-traits');
    const ability = entry.ability && dex.abilities[entry.ability.id];
    const item = dex.items[entry.item];
    traits.append(ability ? info(abilityName(entry.ability), ability.description) : element('span', 'muted', 'Ability unset'),
      item ? info(item.name, item.description) : element('span', 'muted', 'No held item'));
    const moves = element('ul', 'team-moves');
    for (let slot = 0; slot < 4; slot++) {
      const move = dex.moves[entry.moves[slot]];
      const row = element('li');
      if (move) {
        const heading = element('div', 'team-move-heading');
        const category = dex.splits[move.split];
        const icon = element('img', 'team-move-category');
        icon.src = dex.sprites[category];
        icon.alt = category;
        icon.title = category;
        const power = element('span', 'team-move-power');
        if (move.power > 1) power.append(element('strong', '', move.power), ' BP');
        else if (move.power === 1) power.textContent = 'Var. BP';
        const pp = element('span', 'team-move-pp');
        pp.append(element('strong', '', move.pp), ' PP');
        heading.append(info(move.name, move.description), icon, typeBadge(move.type), power, pp);
        row.append(heading);
        const effect = engine.moveEffect(move);
        if (effect) row.append(element('span', 'team-move-effect', effect));
      }
      else row.append(element('span', 'muted', '—'));
      moves.append(row);
    }
    const lifeControls = element('div', 'life-controls');
    lifeControls.append(element('span', 'lives-badge', `${entry.lives} / 3 lives`), loseLifeButton(route, entry));
    card.append(identity, typing, traits, lifeControls, statStrip(mon, entry), moves, pokemonMatchups(mon, entry));
    return card;
  }));
  const caught = locations.filter(route => state.entries[route]);
  const query = normalize($('box-search').value);
  const type = $('box-type').value;
  const answer = $('box-answer').value;
  const status = $('box-status').value;
  const matches = caught.filter(route => {
    const entry = state.entries[route];
    const mon = dex.species[entry.id];
    return normalize([route, mon.key, entry.nickname].join(' ')).includes(query) &&
      (!type || mon.type.includes(Number(type))) &&
      (!answer || typeMultiplier(Number(answer), mon.type) < 1) &&
      (status === 'all' || (entry.lives === 0) === (status === 'dead'));
  });
  $('box-count').textContent = String(caught.length);
  $('box-list').replaceChildren(...matches.map(route => {
    const entry = state.entries[route];
    const mon = dex.species[entry.id];
    const row = element('div', 'catch-row');
    const open = button('', 'catch-open', () => editCatch(route));
    const label = element('span');
    label.append(element('strong', '', entry.nickname || mon.key),
      element('small', 'muted', entry.nickname ? `${mon.key} · ${route}` : route));
    open.append(sprite(mon), label);
    const types = element('div', 'catch-types');
    types.append(...[...new Set(mon.type)].map(typeBadge));
    const teamButton = button(entry.team ? 'Remove from team' : 'Add to team', 'secondary', () => {
      if (entry.lives === 0) return;
      entry.team = !entry.team;
      persist();
      renderBox();
    });
    teamButton.disabled = !entry.team && team.length >= 6;
    if (teamButton.disabled) teamButton.title = 'Team is full';
    const lifeControls = element('div', 'life-controls');
    lifeControls.append(element('span', entry.lives === 0 ? 'dead-status' : 'lives-badge', entry.lives === 0 ? 'Dead · 0 / 3' : `${entry.lives} / 3 lives`), loseLifeButton(route, entry));
    row.append(open, types, lifeControls, entry.lives === 0 ? element('span', 'dead-status', 'Dead') : teamButton);
    return row;
  }));
  if (!matches.length) {
    const empty = element('div', 'box-empty');
    empty.append(caught.length ? element('p', 'muted', 'No matches') : button('Add an encounter', 'secondary', () => setView('encounters')));
    $('box-list').append(empty);
  }
}

function selectField(label, options, value) {
  const wrapper = element('label', 'editor-field', label);
  const input = element('select');
  input.setAttribute('aria-label', label);
  for (const [name, id] of options) input.append(new Option(name, id));
  input.value = String(value);
  wrapper.append(input);
  return {wrapper, input};
}

function editCatch(route, species, evolutionDraft) {
  const stored = state.entries[route];
  const mon = species ?? dex.species[stored.id];
  const entry = battleEntry(evolutionDraft ?? (species && stored?.id !== mon.ID
    ? { id: mon.ID, team: stored?.team } : (stored ?? {id: mon.ID})));
  const slots = possibleAbilities(mon);
  const abilities = slots.map(ability => [`${abilityName(ability)} (${['Slot 1', 'Slot 2', 'Hidden'][ability.slot]})`, `${ability.id}:${ability.variant}:${ability.slot}`]);
  const abilityKey = ability => `${ability.id}:${ability.variant}:${ability.slot}`;
  if (entry.ability && !abilities.some(([, key]) => key === abilityKey(entry.ability))) {
    abilities.unshift([`${abilityName(entry.ability)} (recorded)`, abilityKey(entry.ability)]);
  }
  const selectedAbility = entry.ability ? abilityKey(entry.ability) : abilities.length === 1 ? abilities[0][1] : '';
  const ability = selectField('Ability', [['Select ability', ''], ...abilities], selectedAbility);
  const item = selectField('Held item', [['None', 0], ...editorItems], entry.item ?? 0);
  const nature = selectField('Nature', engine.natures.map(name => {
    const plus = engine.stats.find(stat => engine.natureEffect(name, stat) > 0);
    const minus = engine.stats.find(stat => engine.natureEffect(name, stat) < 0);
    return [plus ? `${name} (+${plus}, −${minus})` : name, name];
  }), entry.nature);
  const levelLabel = element('div', 'editor-field', 'Level cap');
  levelLabel.append(element('strong', 'catch-level', entry.level));
  const nicknameLabel = element('label', 'editor-field', 'Nickname');
  const nickname = element('input');
  nickname.type = 'text';
  nickname.maxLength = 24;
  nickname.value = entry.nickname ?? '';
  nicknameLabel.append(nickname);
  const lives = selectField('Lives', [['0 — Dead', 0], ['1 / 3', 1], ['2 / 3', 2], ['3 / 3', 3]], entry.lives ?? (entry.dead ? 0 : 3));
  const details = element('div', 'editor-grid');
  details.append(nicknameLabel, lives.wrapper, levelLabel, nature.wrapper, ability.wrapper, item.wrapper);
  const statTable = element('table', 'editor-stats');
  const header = statTable.createTHead().insertRow();
  for (const title of ['Stat', 'Base', 'IV', 'EV', 'Total']) {
    const cell = element('th', '', title);
    cell.scope = 'col';
    header.append(cell);
  }
  const totals = [];
  const body = statTable.createTBody();
  engine.stats.forEach((stat, i) => {
    const row = body.insertRow();
    row.insertCell().textContent = stat;
    row.insertCell().textContent = mon.stats[engine.order[i]];
    row.insertCell().textContent = '31';
    row.insertCell().textContent = '0';
    totals.push(row.insertCell());
  });
  const moveIds = new Set([
    ...engine.levelMoves(mon, state.save, state.cap).map(({move}) => move?.ID),
    ...sourceMoveIds(mon, 'TM / HM'),
    ...sourceMoveIds(mon, 'Tutor')
  ]);
  const moveOptions = [['Empty', 0], ...editorOptions([...moveIds].map(id => dex.moves[id]).filter(Boolean))];
  const moveFields = Array.from({length: 4}, (_, i) => {
    const recorded = entry.moves[i];
    const field = selectField(`Move ${i + 1}`, moveOptions, recorded ?? 0);
    if (dex.moves[recorded] && !moveIds.has(recorded)) {
      const option = new Option(`${dex.moves[recorded].name} (recorded · unavailable)`, recorded);
      option.disabled = true;
      field.input.append(option);
      field.input.value = String(recorded);
    }
    return field;
  });
  const moveGroup = element('div', 'editor-grid');
  moveGroup.append(...moveFields.map(field => field.wrapper));
  const mode = element('p', 'muted stat-mode', 'Min Grinding Mode');
  const read = () => {
    const draft = {
      ...entry,
      nickname: nickname.value.trim(),
      lives: Number(lives.input.value),
      dead: Number(lives.input.value) === 0,
      nature: nature.input.value,
      item: Number(item.input.value),
      moves: moveFields.map(field => Number(field.input.value))
    };
    if (ability.input.value) {
      const [id, variant, slot] = ability.input.value.split(':').map(Number);
      draft.ability = {id, variant, slot};
    } else delete draft.ability;
    return draft;
  };
  const update = () => {
    engine.battleStats(mon, read()).forEach((value, i) => {
      totals[i].textContent = Number.isFinite(value) ? value : '—';
    });
  };
  $('catch-title').textContent = mon.key;
  $('catch-route').textContent = route;
  $('catch-fields').replaceChildren(details, statTable, mode, moveGroup);
  const next = nextEvolutions(mon);
  if (stored?.id === mon.ID && next.length) {
    const evolutions = element('section', 'evolve-options');
    evolutions.tabIndex = -1;
    evolutions.append(element('h3', '', 'Evolve'));
    for (const edge of next) {
      const [method, level, id] = edge;
      const target = dex.species[id];
      const line = element('div', 'evolve-option');
      const evolve = button(target.key, 'secondary', () => {
        const draft = read();
        const targetAbilities = possibleAbilities(target);
        const oldSlot = draft.ability?.slot;
        draft.ability = targetAbilities.find(option => option.slot === oldSlot)
          ?? (oldSlot === 1 ? targetAbilities.find(option => option.slot === 0) : undefined);
        draft.id = id;
        editCatch(route, target, draft);
        $('catch-form').querySelector('[type=submit]').focus();
      });
      evolve.disabled = levelEvolutionMethods.has(method) && level > state.cap;
      line.append(evolve, element('span', 'muted', condition(edge)));
      evolutions.append(line);
    }
    $('catch-fields').append(evolutions);
  }
  const form = $('catch-form');
  form.querySelector('[type=submit]').textContent = evolutionDraft ? `Evolve to ${mon.key}` : 'Save Pokémon';
  form.oninput = update;
  form.onsubmit = event => {
    event.preventDefault();
    const draft = read();
    delete draft.level;
    draft.dead = draft.lives === 0;
    if (draft.dead) draft.team = false;
    state.entries[route] = draft;
    if (selected === route) {
      preview = undefined;
      activeTab = 'Level up';
    }
    $('catch-editor').close();
    persist();
    render();
  };
  update();
  if (!$('catch-editor').open) $('catch-editor').showModal();
}

function editorOptions(records) {
  return Object.values(records).filter(record => record.ID && record.name)
    .sort((a, b) => a.name.localeCompare(b.name)).map(record => [record.name, record.ID]);
}

const editorItems = editorOptions(dex.items);
$('cancel-catch').onclick = $('discard-catch').onclick = () => $('catch-editor').close();

function showError(message) {
  $('error').textContent = message;
  $('error').hidden = !message;
}

function readBackup(text) {
  let backup;
  try { backup = JSON.parse(text); }
  catch { throw Error('This file is not valid JSON.'); }
  if (backup?.format !== backupFormat || backup.version !== 1) {
    throw Error('Choose an encounter backup exported by Radical Red Soul Link.');
  }
  const { entries, cap, save } = backup;
  const runLives = backup.runLives ?? 10;
  const isRecord = value => value && typeof value === 'object' && !Array.isArray(value);
  const isInteger = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  const validId = (records, id) => Number.isInteger(id) && id > 0 && Object.hasOwn(records, id);
  if (!isRecord(entries) || !isInteger(cap, 1, 100) || !isInteger(runLives, 0, 10)) throw Error('The backup has invalid encounter data, level cap, or run lives.');
  if (save !== null && (!isRecord(save) || typeof save.name !== 'string' ||
      !isInteger(save.trainerId, 0, 0xffffffff) ||
      !['abilities', 'learnset', 'restricted', 'hardcore'].every(key => typeof save[key] === 'boolean'))) {
    throw Error('The backup has invalid save settings.');
  }

  const verified = {};
  for (const [route, entry] of Object.entries(entries)) {
    if (!locations.includes(route)) throw Error('The backup contains an unknown location.');
    if (!isRecord(entry) || !validId(dex.species, entry.id)) throw Error(`Invalid Pokémon at ${route}.`);
    const { id, nickname = '', nature = 'Hardy', dead = false, team = false,
      item = 0, moves = [], ability } = entry;
    const lives = entry.lives ?? (dead ? 0 : 3);
    if (typeof nickname !== 'string' || nickname.length > 24 || !engine.natures.includes(nature) ||
        typeof dead !== 'boolean' || !isInteger(lives, 0, 3) || (entry.lives !== undefined && dead !== (lives === 0)) || typeof team !== 'boolean' || (lives === 0 && team) ||
        (item !== 0 && !validId(dex.items, item)) || !Array.isArray(moves) || moves.length > 4 ||
        !moves.every(move => move === 0 || validId(dex.moves, move))) {
      throw Error(`Invalid catch details at ${route}.`);
    }
    const record = { id, nickname, nature, lives, dead: lives === 0, team, item, moves };
    if (ability !== undefined) {
      if (!isRecord(ability) || !validId(dex.abilities, ability.id) || !isInteger(ability.slot, 0, 2) ||
          !isInteger(ability.variant, 0, dex.abilities[ability.id].names.length - 1)) {
        throw Error(`Invalid ability at ${route}.`);
      }
      record.ability = { id: ability.id, slot: ability.slot, variant: ability.variant };
    }
    verified[route] = record;
  }
  if (Object.values(verified).filter(entry => entry.team).length > 6) throw Error('The backup team has more than six Pokémon.');
  return { entries: verified, cap, save, runLives };
}

$('export-encounters').onclick = () => {
  showError('');
  const data = JSON.stringify({ format: backupFormat, version: 1, ...state }, null, 2);
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const link = element('a');
  link.href = url;
  link.download = `radical-red-encounters-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $('backup-status').textContent = 'Encounter backup exported.';
};
$('import-encounters').onclick = () => $('encounters-file').click();
$('encounters-file').onchange = async () => {
  const [file] = $('encounters-file').files;
  $('encounters-file').value = '';
  if (!file) return;
  showError('');
  $('backup-status').textContent = '';
  try {
    const backup = readBackup(await file.text());
    if ((Object.keys(state.entries).length || state.save) &&
        !confirm('Replace your current encounters and run settings with this backup?')) return;
    state = backup;
    selected = locations.find(route => state.entries[route]) ?? locations[0];
    preview = undefined;
    activeTab = 'Level up';
    $('cap').value = state.cap;
    const saved = persist();
    render();
    if (saved) $('backup-status').textContent = 'Encounter backup restored.';
  } catch (error) { showError(error.message); }
};

function render() {
  const save = state.save;
  $('save-status').textContent = save ? [save.name || 'Imported save', save.restricted ? 'Restricted' : save.hardcore ? 'Hardcore' : '',
    save.abilities ? 'Random abilities' : '', save.learnset ? 'Random learnset' : '',
    !save.abilities && !save.learnset ? 'Standard abilities & moves' : ''].filter(Boolean).join(' · ')
    : 'Standard Dex data · No save imported';
  $('clear-save').hidden = !save;
  $('encounter-view').hidden = view !== 'encounters';
  $('box-view').hidden = view !== 'box';
  $('view-title').textContent = view === 'box' ? 'Box & Team' : 'Encounters';
  $('box-tab').setAttribute('aria-pressed', String(view === 'box'));
  $('encounter-tab').setAttribute('aria-pressed', String(view === 'encounters'));
  if (view === 'box') renderBox();
  else {
    renderRoutes();
    renderDetails();
  }
}

$('cap').value = state.cap;
$('run-lives').value = state.runLives;
$('run-lives').addEventListener('input', () => {
  const value = $('run-lives').valueAsNumber;
  if (!Number.isInteger(value) || value < 0 || value > 10) return;
  state.runLives = value;
  persist();
});
$('run-lives').addEventListener('change', () => { $('run-lives').value = state.runLives; });
$('cap').addEventListener('input', () => {
  const value = $('cap').valueAsNumber;
  if (!Number.isInteger(value) || value < 1 || value > 100) return;
  state.cap = value;
  persist();
  if (view === 'encounters') renderDetails();
  else renderBox();
});
$('cap').addEventListener('change', () => { $('cap').value = state.cap; });
$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  const [file] = $('file').files;
  $('file').value = '';
  if (!file) return;
  showError('');
  try {
    state.save = engine.readSave(await file.arrayBuffer());
    persist();
    render();
  } catch (error) { showError(error.message); }
};
$('clear-save').onclick = () => {
  state.save = null;
  showError('');
  persist();
  render();
};
$('query').oninput = renderRoutes;
$('filter').onchange = renderRoutes;
$('species-query').oninput = renderChoices;
$('encounter-tab').onclick = () => setView('encounters');
$('box-tab').onclick = () => setView('box');
$('box-search').oninput = renderBox;
for (const id of ['box-type', 'box-answer']) {
  const select = $(id);
  matchupTypes.forEach(type => select.add(new Option(type.name, type.ID)));
  select.onchange = renderBox;
}
$('box-status').onchange = renderBox;
for (const mode of ['defense', 'offense']) {
  $(`coverage-${mode}`).onclick = () => {
    coverageMode = mode;
    renderTeamMatchups(teamRoutes());
  };
}
renderTypeChart();
render();

