/* Native fieldcraft presentation. No world ownership, recipe mutation, patches,
   timers per receipt or GPU allocations. Embedded by sync-player-experience.cjs. */
const CraftingGuide = {
  entries: [], selected: null,
  node(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  },
  rebuild() {
    this.entries = [
      ...Recipes.shaped.map(r => ({ ...r, kind: 'shaped', specs: r.cells.filter(Boolean), station: r.w <= 2 && r.h <= 2 ? 'Hand crafting' : 'Crafting table' })),
      ...Recipes.shapeless.map(r => ({ ...r, kind: 'shapeless', specs: r.ingredients, station: r.ingredients.length <= 4 ? 'Hand crafting' : 'Crafting table' })),
      ...Object.entries(Recipes.smelting).map(([input, result]) => ({ result, count: 1, kind: 'smelting', specs: [input], station: 'Furnace' }))
    ].filter(r => Items.get(r.result));
  },
  names(spec) {
    if (Array.isArray(spec)) return spec;
    return typeof spec === 'string' && spec.startsWith('tag:') ? Tags[spec.slice(4)] || [] : [spec];
  },
  label(spec) {
    if (typeof spec === 'string' && spec.startsWith('tag:')) return 'Any ' + prettify(spec.slice(4));
    return this.names(spec).map(n => Items.get(n)?.displayName || prettify(n)).join(' / ');
  },
  stacks() {
    return [...player.inventory, ...Screens.craft2, ...Screens.craft9, Screens.cursor].filter(Boolean);
  },
  // Maximum bipartite matching, not a greedy count: overlapping tags must not
  // spend the same log/plank twice. At most nine ingredients per native recipe.
  availability(recipe) {
    const units = [];
    for (const s of this.stacks()) for (let i = 0; i < Math.min(s.count, recipe.specs.length); i++) units.push(s);
    const owner = new Array(units.length).fill(-1);
    const assign = (ingredient, seen) => {
      for (let j = 0; j < units.length; j++) {
        if (seen.has(j) || !Recipes.ingredientMatches(recipe.specs[ingredient], units[j])) continue;
        seen.add(j);
        if (owner[j] < 0 || assign(owner[j], seen)) { owner[j] = ingredient; return true; }
      }
      return false;
    };
    for (let i = 0; i < recipe.specs.length; i++) assign(i, new Set());
    const matched = new Set(owner.filter(i => i >= 0));
    return { ready: matched.size === recipe.specs.length, matched };
  },
  signature() {
    return ($('recipe-search')?.value || '') + '|' + !!$('recipe-available')?.checked + '|' +
      this.stacks().map(s => s.name + ':' + s.count).join(',');
  },
  refresh() {
    if ($('field-guide')?.open && this.lastSignature !== this.signature()) this.render();
  },
  mount(panel) {
    if (!['inventory', 'crafting', 'furnace', 'creative'].includes(Screens.current)) return;
    this.rebuild(); this.lastSignature = null;
    const guide = this.node('details', 'field-guide'); guide.id = 'field-guide';
    const summary = this.node('summary', '', 'Field guide · recipes'); guide.append(summary);
    const intro = this.node('p', 'field-note', 'Find a recipe. Arrange its ingredients in your crafting grid to make it.');
    const toolbar = this.node('div', 'field-toolbar');
    const search = this.node('input'); search.type = 'search'; search.id = 'recipe-search'; search.placeholder = 'Find an item or ingredient…'; search.maxLength = 80;
    search.setAttribute('aria-label', 'Search recipes');
    const label = this.node('label'), available = this.node('input'); available.type = 'checkbox'; available.id = 'recipe-available'; label.append(available, ' Ingredients owned');
    toolbar.append(search, label);
    const body = this.node('div', 'field-body'), list = this.node('div', 'recipe-list'); list.id = 'recipe-list'; list.setAttribute('aria-label', 'Recipes');
    const detail = this.node('section', 'recipe-detail'); detail.id = 'recipe-detail'; detail.setAttribute('aria-label', 'Recipe instructions');
    const count = this.node('p', 'field-note'); count.id = 'recipe-count'; count.setAttribute('role', 'status');
    body.append(list, detail); guide.append(intro, toolbar, count, body);
    panel.querySelector('#screen-tools').after(guide);
    search.addEventListener('input', () => this.render()); available.addEventListener('change', () => this.render());
    guide.addEventListener('toggle', () => { if (guide.open) this.render(); Viewport.fitPanels(); });
    // Build icon rows only when opened; closed guidance adds no icon work.
  },
  render() {
    const list = $('recipe-list'); if (!list) return;
    this.lastSignature = this.signature();
    const query = $('recipe-search').value.trim().toLowerCase(), owned = $('recipe-available').checked;
    const rows = this.entries.map((recipe, id) => ({ recipe, id, availability: this.availability(recipe) })).filter(({ recipe, availability }) => {
      const text = [Items.get(recipe.result).displayName, recipe.station, ...recipe.specs.map(s => this.label(s))].join(' ').toLowerCase();
      return (!query || text.includes(query)) && (!owned || availability.ready);
    });
    list.replaceChildren();
    $('recipe-count').textContent = rows.length + (rows.length === 1 ? ' recipe' : ' recipes') + ' · crafting & smelting reference';
    if (!rows.some(r => r.id === this.selected)) this.selected = rows[0]?.id ?? null;
    for (const {recipe, id, availability} of rows) {
      const button = this.node('button', 'recipe-choice'); button.type = 'button'; button.dataset.recipe = id;
      button.setAttribute('aria-pressed', String(this.selected === id));
      const img = this.node('img'); img.alt = ''; img.src = Atlas.getIcon(recipe.result);
      const text = this.node('span', '', Items.get(recipe.result).displayName);
      text.append(this.node('small', '', recipe.station + (availability.ready ? ' · Ingredients ready' : ' · Gather ingredients')));
      button.append(img, text); button.addEventListener('click', () => {
        this.selected = id;
        for (const b of list.children) b.setAttribute('aria-pressed', String(+b.dataset.recipe === id));
        this.details(recipe, availability);
      }); list.append(button);
    }
    if (!rows.length) list.append(this.node('p', 'field-note', 'No matching recipes. Try another name or clear the ingredients filter.'));
    const selected = rows.find(r => r.id === this.selected);
    if (selected) this.details(selected.recipe, selected.availability); else $('recipe-detail').replaceChildren();
  },
  details(recipe, availability) {
    const detail = $('recipe-detail'); detail.replaceChildren();
    detail.append(this.node('h3', '', (recipe.count > 1 ? recipe.count + ' × ' : '') + Items.get(recipe.result).displayName));
    detail.append(this.node('p', 'field-note', recipe.station + (recipe.kind === 'shapeless' ? ' · Any arrangement' : recipe.kind === 'shaped' ? ' · Shown arrangement (mirroring works)' : ' · Input plus suitable fuel')));
    const cells = recipe.kind === 'shaped' ? recipe.cells : recipe.specs;
    const grid = this.node('div', 'recipe-pattern'); grid.style.gridTemplateColumns = 'repeat(' + (recipe.w || Math.min(3, cells.length)) + ', 32px)';
    grid.setAttribute('aria-label', 'Ingredient layout');
    for (const spec of cells) {
      const cell = this.node('span', 'recipe-cell');
      if (spec) { const img = this.node('img'); img.src = Atlas.getIcon(this.names(spec).find(n => Items.get(n))); img.alt = this.label(spec); cell.title = this.label(spec); cell.append(img); }
      grid.append(cell);
    }
    detail.append(grid);
    const groups = new Map();
    recipe.specs.forEach((spec, i) => { const label = this.label(spec), row = groups.get(label) || { count: 0, have: 0 }; row.count++; if (availability.matched.has(i)) row.have++; groups.set(label, row); });
    const ingredients = this.node('ul', 'recipe-ingredients');
    for (const [name, row] of groups) { const li = this.node('li', row.have === row.count ? 'ready' : 'missing', name + ' · ' + row.have + '/' + row.count); ingredients.append(li); }
    detail.append(ingredients);
    const fits = (recipe.station === 'Hand crafting' && ['inventory','crafting'].includes(Screens.current)) || (recipe.station === 'Crafting table' && Screens.current === 'crafting') || (recipe.station === 'Furnace' && Screens.current === 'furnace');
    detail.append(this.node('p', 'field-note', !fits ? (recipe.station === 'Hand crafting' ? 'Open your survival inventory for hand crafting.' : 'Use a ' + recipe.station.toLowerCase() + ' for this recipe.') : availability.ready ? 'Ingredients ready. Place them in your grid above or below this guide.' : 'Missing ingredients are listed above. The guide never consumes or moves items.'));
    if (recipe.kind === 'smelting') detail.append(this.node('p', 'field-note', 'Place the input in the upper slot and fuel below it. Ingredient readiness does not include fuel.'));
  }
};

const PlayerExperience = {
  receipts: new Map(), elapsed: 0, saveToken: 0, saveState: 'idle',
  init() {
    const node = CraftingGuide.node;
    const prompt = node('div', 'field-context'); prompt.id = 'action-context'; prompt.hidden = true;
    const title = node('strong'), hint = node('span'); prompt.append(title, hint); $('hud').append(prompt);
    this.context = prompt; this.contextTitle = title; this.contextHint = hint;
    const receipts = node('div', 'field-receipts'); receipts.id = 'action-receipts'; receipts.setAttribute('role', 'status'); receipts.setAttribute('aria-live', 'polite'); receipts.setAttribute('aria-atomic', 'true'); $('hud').append(receipts); this.receiptRoot = receipts;
    const save = node('div', 'field-save'); save.id = 'save-status'; save.hidden = true; save.setAttribute('role', 'status'); save.setAttribute('aria-live', 'polite'); $('app').append(save); this.saveRoot = save;
    Events.on('playerItemsAdded', (name, count) => this.receipt('Collected', name, count));
    Events.on('itemsCrafted', (name, count) => this.receipt('Crafted', name, count));
    Events.on('worldReset', () => this.reset());
    Events.on('atlasRebuilt', () => { if (Screens.isOpen() && $('field-guide')?.open) CraftingGuide.render(); });
    $('screen-panel').addEventListener('keydown', e => this.inventoryKey(e));
  },
  attachScreen(panel) {
    const status = CraftingGuide.node('p', 'inventory-feedback'); status.id = 'inventory-feedback';
    status.hidden = true; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    panel.querySelector('#screen-tools').after(status);
    const help = CraftingGuide.node('p', 'inventory-input-note', 'Keyboard: arrows move within a grid · Enter picks up / places · Shift+Enter quick-moves · Split / place one changes Enter to split');
    panel.append(help);
  },
  inventoryKey(e) {
    if (!Screens.isOpen()) return;
    const guide = $('field-guide');
    if (e.code === 'Escape' && guide?.open) { e.preventDefault(); e.stopPropagation(); guide.open = false; guide.querySelector('summary').focus(); return; }
    const slot = e.target.closest('.slot');
    if (slot && ['Enter', 'Space'].includes(e.code)) {
      e.preventDefault(); e.stopPropagation(); if (e.repeat) return;
      Screens.onSlot(slot.dataset.c, +slot.dataset.i, TouchControls.split ? 2 : 0, e.shiftKey); Screens.showTooltip(slot); return;
    }
    if (slot && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
      e.preventDefault(); e.stopPropagation();
      const slots = [...slot.parentElement.querySelectorAll('.slot')], at = slots.indexOf(slot);
      const columns = slot.parentElement.classList.contains('grid') ? getComputedStyle(slot.parentElement).gridTemplateColumns.split(' ').length : 1;
      const offset = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns}[e.code];
      slots[Math.max(0, Math.min(slots.length - 1, at + offset))]?.focus(); return;
    }
    if (e.code === 'Tab') {
      const controls = [...$('screen-panel').querySelectorAll('button,input,summary,[tabindex="0"]')].filter(el => !el.disabled && el.getClientRects().length && (!el.closest('details') || el.closest('details').open || el.tagName === 'SUMMARY'));
      const first = controls[0], last = controls.at(-1);
      if (e.shiftKey && e.target === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && e.target === last) { e.preventDefault(); first?.focus(); }
    }
  },
  receipt(kind, name, count) {
    if (!Number.isInteger(count) || count <= 0 || !Items.get(name) || !Settings.value.actionReceipts) return;
    const key = kind + ':' + name, old = this.receipts.get(key);
    if (!old && this.receipts.size >= 4) this.receipts.delete(this.receipts.keys().next().value);
    this.receipts.set(key, {kind, name, count: Math.min(9999, (old?.count || 0) + count), remaining: 3});
    this.renderReceipts(); AudioSystem.play(kind === 'Crafted' ? 'craft' : 'pickup');
  },
  renderReceipts() {
    if (!this.receiptRoot) return;
    const fragment = document.createDocumentFragment();
    for (const r of this.receipts.values()) {
      const row = CraftingGuide.node('div', 'field-receipt'), img = CraftingGuide.node('img'); img.alt = ''; img.src = Atlas.getIcon(r.name);
      row.append(img, CraftingGuide.node('span', '', r.kind + ' · ' + Items.get(r.name).displayName), CraftingGuide.node('b', '', '+' + r.count)); fragment.append(row);
    }
    this.receiptRoot.replaceChildren(fragment);
    const status = $('inventory-feedback');
    if (status) {
      const crafted = [...this.receipts.values()].filter(r => r.kind === 'Crafted').at(-1);
      status.hidden = !crafted;
      if (crafted) status.textContent = 'Crafted · ' + Items.get(crafted.name).displayName + ' × ' + crafted.count;
    }
  },
  beginSave() {
    const token = ++this.saveToken; this.saveState = 'saving';
    if (this.saveRoot) { this.saveRoot.hidden = false; this.saveRoot.dataset.state = 'saving'; this.saveRoot.textContent = 'Saving world…'; }
    return token;
  },
  finishSave(token, state) {
    if (token !== this.saveToken) return;
    this.saveState = state;
    if (!this.saveRoot) return;
    this.saveRoot.dataset.state = state; this.saveRoot.hidden = state === 'idle'; this.saveAge = 0;
    this.saveRoot.textContent = state === 'error' ? 'Not saved · open Menu → Export map ZIP to keep a backup' : state === 'saved' ? 'World saved on this device' : '';
  },
  target() {
    if (!Settings.value.contextHints || !Input.active() || !['engine:overworld','engine:nether'].includes(VoxelRuntime.dimensions.active)) return null;
    const actor=Interaction.targetRuntime?.instance,useKey=TouchControls.enabled?'Use':'Right click';
    if(actor instanceof NativeAquatic)return {title:prettify(actor.species),hint:actor.species==='crab'?'Seabed scavenger · crawls on the floor':'Free-swimming wildlife · explores water depth'};
    if(actor instanceof NativeLifeActor){
      const title=actor.kind==='golem'?'Rocky Golem':prettify(actor.kind),trait=actor.personality.label;
      const hint=actor.kind==='rager'?(actor.tamed?(RagerMount.owns(actor)?useKey+' · Ride | Sneak + Use · Follow / Stay':'Bonded to another owner'):actor.naturalFriendly?'Sneak + apple · trust '+actor.trust+'/4':trait+' · cannot be tamed'):['trader','merchant'].includes(actor.kind)?useKey+' + emeralds · Trade | Sneak · Iron':actor.kind==='civilian'?useKey+' + bread · Help town':['bandit','threat'].includes(actor.kind)?trait+' · Hostile':trait+' · '+(LifeTowns.hostile(actor.town)?'Hostile':'Town protector');
      return {title,hint};
    }
    if(actor)return null;
    const t = Interaction.target; if (!t) return null;
    const def = world.getDef(t.x,t.y,t.z), held = Player.held(), use = TouchControls.enabled ? 'Use' : 'Right click', mine = TouchControls.enabled ? 'Mine' : 'Left click';
    let hint;
    if (def.hardness < 0) hint = 'Unbreakable';
    else if (!Player.isCreative() && !canHarvest(def, held)) {
      const minimum = Object.entries(TOOL_TIERS).filter(([,v]) => v.level >= def.tier).sort((a,b) => a[1].level - b[1].level)[0]?.[0];
      hint = 'Needs ' + (minimum ? prettify(minimum) + ' ' : '') + prettify(def.tool || 'tool') + ' · no drops with held item';
    } else if (def.interactive || def.model === 'door' || def.id === B.lever) {
      const action = {crafting:'Craft',furnace:'Smelt',chest:'Open chest',bed:'Rest',tnt:'Ignite with flint & steel'}[def.interactive] || (def.model === 'door' ? 'Open / close' : 'Interact');
      hint = use + ' · ' + action;
    } else hint = mine + ' · Mine' + (def.tool && !Player.isCreative() ? ' · ' + prettify(def.tool) + ' is faster' : '');
    return {title:def.displayName, hint};
  },
  update(dt) {
    if (!this.context) return;
    if (!Game.running) { this.context.hidden = true; this.receiptRoot.hidden = true; this.saveRoot.hidden = true; return; }
    this.receiptRoot.hidden = !Settings.value.actionReceipts || Screens.isOpen() || Game.paused || player.dead;
    if (!Settings.value.actionReceipts && this.receipts.size) { this.receipts.clear(); this.renderReceipts(); }
    if (!Game.paused) {
      let dirty = false; for (const [key, r] of this.receipts) { r.remaining -= dt; if (r.remaining <= 0) { this.receipts.delete(key); dirty = true; } }
      if (dirty) this.renderReceipts();
    }
    if (this.saveState === 'saved') { this.saveAge += dt; if (this.saveAge > 4) this.saveRoot.hidden = true; }
    this.elapsed += dt; if (this.elapsed < .12) return; this.elapsed = 0;
    const target = this.target(); this.context.hidden = !target;
    if (target) {
      if (this.contextTitle.textContent !== target.title) this.contextTitle.textContent = target.title;
      if (this.contextHint.textContent !== target.hint) this.contextHint.textContent = target.hint;
    }
  },
  reset() {
    this.saveToken++; this.saveState = 'idle'; this.receipts.clear(); this.elapsed = 0;
    if (this.context) this.context.hidden = true;
    if (this.receiptRoot) this.receiptRoot.replaceChildren();
    if (this.saveRoot) this.saveRoot.hidden = true;
  }
};
