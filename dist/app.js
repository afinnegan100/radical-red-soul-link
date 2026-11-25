'use strict';

const dex = rrDex;
const engine = rrEngine;
const locations = `STARTER|ROUTE 1|VIRIDIAN CITY|ROUTE 22|ROUTE 21A|ROUTE 2|VIRIDIAN FOREST|FOREST EXPANSION|DIGLETT CAVE|PEWTER EGG|PEWTER CITY|ROUTE 3|MT MOON 1F|MT MOON B1F|MT MOON B2F|ROUTE 4|CERULEAN EGG|ROUTE 24|ROUTE 25|ROUTE 5|ROUTE 6|ROUTE 11|DIGLETT CAVE B1F|ROUTE 9|ROUTE 10|ROCK TUNNEL 1F|ROCK TUNNEL B1F|ROUTE 7|ROUTE 8|PKMN TOWER 3/5F|PKMN TOWER 4F|PKMN TOWER 6F|PKMN TOWER 7F|ROUTE 16|ROUTE 17|ROUTE 18|ROUTE 12|ROUTE 13|ROUTE 14|ROUTE 15|ROUTE 23|SEAFOAM 1F|SEAFOAM B1F|SEAFOAM B2F|SEAFOAM B3F|SEAFOAM B4F|MANSION 1F|MANSION 2F|MANSION 3F|MANSION B1F|POWER PLANT|CERULEAN CAVE 1F|CERULEAN CAVE 2F|CERULEAN CAVE B1F|MANSION 4F|VICTORY ROAD 1F|VICTORY ROAD 2F|VICTORY ROAD 3F|PALLET TOWN|CERULEAN CITY|VERMILLION CITY|S.S. ANNE|CELADON CITY|FUCHSIA CITY|ROUTE 19|ROUTE 20|ROUTE 21B|CINNABAR ISLAND|FOSSIL REVIVAL|SAFARI ZONE`.split('|');
const mons = Object.values(dex.species).filter(mon => mon.ID && mon.key)
  .sort((a, b) => a.key.localeCompare(b.key));
const $ = id => document.getElementById(id);
const storageKey = 'rr-soul-link-v1';
let state = { entries: {}, cap: 15, save: null };
try { Object.assign(state, JSON.parse(localStorage.getItem(storageKey))); } catch {}
let selected = locations.find(route => state.entries[route]) ?? locations[0];
let preview;
let editing;
let activeTab = 'Level up';
const tabs = ['Level up', 'Pre-evolution', 'TM / HM', 'Tutor', 'Egg', 'Event'];

function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); }
  catch { showError('Browser storage is unavailable. Changes will last until you close or reload this page.'); }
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
      state.entries[editing] = { id: mon.ID, team: Boolean(state.entries[editing]?.team) };
      selected = editing;
      preview = undefined;
      activeTab = 'Level up';
      $('picker').close();
      persist();
      render();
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
  $('count').textContent = `${caught.length} / ${locations.length} caught · ${caught.filter(entry => entry.team).length} / 6 on team`;
  const rows = locations.flatMap(route => {
    const entry = state.entries[route];
    const mon = dex.species[entry?.id];
    if (filter === 'caught' && !entry || filter === 'empty' && entry || filter === 'team' && !entry?.team) return [];
    if (!normalize(route + ' ' + (mon?.key ?? '')).includes(query)) return [];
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
    text.append(element('span', 'route-name', route), element('strong', '', mon?.key ?? 'Add Pokémon'));
    row.append(icon, text, element('span', 'route-end', entry?.team ? '◆ Team' : '›'));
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
  const ids = {
    'TM / HM': mon.tmMoves?.map(id => dex.tmMoves[id]),
    'Tutor': mon.tutorMoves?.map(id => dex.tutorMoves[id]),
    'Egg': mon.eggMoves,
    'Event': mon.eventMoves
  }[activeTab];
  return [...new Set(ids ?? [])].map(id => ({ move: dex.moves[id] }));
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
  const actions = element('div', 'actions');
  const count = Object.values(state.entries).filter(item => item.team).length;
  const team = button(entry.team ? '◆ On team' : '+ Add to team', 'secondary', () => {
    entry.team = !entry.team;
    persist();
    render();
  });
  team.disabled = !entry.team && count >= 6;
  if (team.disabled) team.title = 'Your team already has six Pokémon';
  actions.append(team, button('Replace', 'text', () => openPicker(selected)),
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
  if (mon.ID === caught.ID) {
    const held = element('label', 'held', 'Held item');
    const select = element('select');
    select.append(new Option('None recorded', '0'));
    for (const item of Object.values(dex.items).filter(item => item.ID && item.name)
      .sort((a, b) => a.name.localeCompare(b.name))) select.append(new Option(item.name, item.ID));
    select.value = entry.item ?? '0';
    select.onchange = () => {
      entry.item = Number(select.value);
      persist();
      renderDetails();
      $('details').querySelector('.held select')?.focus();
    };
    held.append(select);
    const item = dex.items[entry.item];
    items.append(held);
    if (entry.item && item?.description) items.append(element('p', 'muted', item.description));
  }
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
  panel.append(hero, facts, family, learnset(mon));
}

function showError(message) {
  $('error').textContent = message;
  $('error').hidden = !message;
}

function render() {
  const save = state.save;
  $('save-status').textContent = save ? [save.name || 'Imported save', save.restricted ? 'Restricted' : save.hardcore ? 'Hardcore' : '',
    save.abilities ? 'Random abilities' : '', save.learnset ? 'Random learnset' : '',
    !save.abilities && !save.learnset ? 'Standard abilities & moves' : ''].filter(Boolean).join(' · ')
    : 'Standard Dex data · No save imported';
  $('clear-save').hidden = !save;
  renderRoutes();
  renderDetails();
}

$('cap').value = state.cap;
$('cap').addEventListener('input', () => {
  const value = $('cap').valueAsNumber;
  if (!Number.isInteger(value) || value < 1 || value > 100) return;
  state.cap = value;
  persist();
  renderDetails();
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
render();

