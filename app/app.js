import { CATEGORIES, categorize, isPantry } from './categories.js';

const PROTEINS = {
  kylling: 'Kylling',
  kalkun: 'Kalkun',
  and: 'And',
  storfe: 'Storfe',
  svin: 'Svin',
  lam: 'Lam',
  vilt: 'Vilt',
  fisk: 'Fisk',
  skalldyr: 'Skalldyr',
  egg: 'Egg',
  vegetar: 'Vegetar',
  vegansk: 'Vegansk',
};

const EFFORTS = {
  enkel: { label: 'Enkel', level: 1 },
  middels: { label: 'Middels', level: 2 },
  krevende: { label: 'Krevende', level: 3 },
};

const SOURCES = {
  notat: 'Notat',
  bok: 'Bok',
  nettside: 'Nettside',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  annet: 'Annet',
};

const TIME_FILTERS = [
  { max: 30, label: 'Under 30 min' },
  { max: 60, label: 'Under 1 time' },
];

// Units shown as decimals rounded to whole numbers; everything else gets fractions.
const METRIC_UNITS = new Set(['g', 'gram', 'ml', 'mg']);



const SHOP_KEY = 'handleliste-v1';

const app = document.getElementById('app');
const filters = { q: '', course: 'hovedrett', protein: null, effort: null, maxTime: null };
const courseOf = (r) => r.course ?? 'hovedrett';

// The three recipe categories. Each has its own tab and URL: #/, #/tilbehor, #/bakst.
const COURSES = [
  { key: 'hovedrett', slug: '', label: 'Hovedretter', rest: 'Andre retter' },
  { key: 'tilbehør', slug: 'tilbehor', label: 'Tilbehør', rest: 'Annet tilbehør' },
  { key: 'bakst', slug: 'bakst', label: 'Bakst', rest: 'Annen bakst' },
];
const courseInfo = (key) => COURSES.find((c) => c.key === key) ?? COURSES[0];
const courseHash = (key) => `#/${courseInfo(key).slug}`;

const ICONS = {
  hovedrett:
    '<circle cx="12" cy="13" r="6"/><circle cx="12" cy="13" r="2.5"/><path d="M2.5 4v5M4.5 4v5M2.5 9h2M3.5 9v11M21.5 4c-1.5 1-2 3.5-2 6h2v10"/>',
  tilbehør: '<path d="M3 11h18a9 9 0 0 1-18 0Z"/><path d="M8 7.5c0-1.5 1-2 1-3.5M12 7.5c0-1.5 1-2 1-3.5M16 7.5c0-1.5 1-2 1-3.5"/>',
  bakst: '<path d="M4 10.5a4.5 4.5 0 0 1 4-6h8a4.5 4.5 0 0 1 4 6V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z"/><path d="M9 8.5c-.5 1.5-.5 3 0 4.5M15 8.5c.5 1.5.5 3 0 4.5"/>',
  handleliste: '<path d="M3 4h2.2l2.3 11h10.3L20 8H6.3"/><circle cx="9" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/>',
};
const icon = (name) =>
  `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
let recipes = [];
const listScroll = {};
let wakeLock = null;
let shopMode = false;
let activeTab; // the highlighted tab, set by renderTabbar()
let shop = loadShop();

// ---------- Shopping list state (saved on this device) ----------

function loadShop() {
  try {
    const saved = JSON.parse(localStorage.getItem(SHOP_KEY));
    return { recipes: saved?.recipes ?? {}, checked: saved?.checked ?? [] };
  } catch {
    return { recipes: {}, checked: [] };
  }
}

function saveShop() {
  localStorage.setItem(SHOP_KEY, JSON.stringify(shop));
  // Keep the count badge on the shopping list tab up to date.
  if (activeTab !== undefined) renderTabbar(activeTab);
}

const shopCount = () => Object.keys(shop.recipes).length;
const inShop = (id) => id in shop.recipes;

// Baked goods have a yield ("1 brød", "8 pizzabunner") instead of servings.
// The stepper then changes whole batches: 1 brød, 2 brød, 3 brød.
const baseOf = (r) => r.yield?.amount ?? r.servings;
const stepOf = (r) => (r.yield ? r.yield.amount : 1);
const maxOf = (r) => (r.yield ? r.yield.amount * 6 : 24);
const amountLabel = (r, n) => (r.yield ? `${n} ${r.yield.unit}` : `${n} porsjoner`);
const shortLabel = (r, n) => (r.yield ? `${n} ${r.yield.unit}` : `${n} pors.`);

function toggleShop(r, servings = baseOf(r)) {
  if (inShop(r.id)) delete shop.recipes[r.id];
  else shop.recipes[r.id] = servings;
  saveShop();
}

// ---------- Helpers ----------

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const fold = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function formatMinutes(min) {
  if (!min) return '';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} t ${m} min` : `${h} t`;
}

function effortDots(effort) {
  const level = EFFORTS[effort]?.level ?? 0;
  return `<span class="effort" aria-hidden="true">${[1, 2, 3].map((i) => `<i class="${i <= level ? 'on' : ''}"></i>`).join('')}</span>`;
}

const FRACTIONS = { 0.25: '¼', 0.5: '½', 0.75: '¾' };

// Spoon measures are rounded to quarters, since nobody measures 1,9 ts.
const SPOON_UNITS = new Set(['ts', 'ss', 'klype']);

function formatAmount(amount, unit) {
  if (amount == null) return '';
  if (METRIC_UNITS.has(unit)) {
    // Small amounts (yeast, spices) need whole grams; larger ones read better rounded.
    const step = amount < 20 ? 1 : amount < 100 ? 5 : 10;
    return String(Math.max(step, Math.round(amount / step) * step));
  }
  if (amount >= 10) return String(Math.round(amount));
  const whole = Math.floor(amount);
  const rest = amount - whole;
  const withWhole = (glyph) => (whole && glyph ? `${whole} ${glyph}` : whole ? String(whole) : glyph);
  for (const [value, glyph] of [[1 / 3, '⅓'], [2 / 3, '⅔']]) {
    if (Math.abs(rest - value) < 0.04) return withWhole(glyph);
  }
  // Use a fraction when the amount is a quarter, a half or three quarters,
  // or when it is a spoon measure. Otherwise show one decimal (0,8 pk).
  const q = Math.round(amount * 4) / 4;
  if (SPOON_UNITS.has(unit) || Math.abs(amount - q) < 0.03) {
    const qq = q || 0.25;
    const qWhole = Math.floor(qq);
    const glyph = FRACTIONS[qq - qWhole] ?? '';
    return qWhole && glyph ? `${qWhole} ${glyph}` : qWhole ? String(qWhole) : glyph;
  }
  return amount.toLocaleString('nb-NO', { maximumFractionDigits: 1 });
}

function searchText(r) {
  const parts = [
    r.title,
    r.description,
    ...(r.tags ?? []),
    ...r.protein.map((p) => PROTEINS[p] ?? p),
    ...r.ingredients.flatMap((g) => g.items.map((i) => i.name)),
  ];
  return fold(parts.join(' '));
}

function matches(r) {
  if (courseOf(r) !== filters.course) return false;
  if (filters.protein && !r.protein.includes(filters.protein)) return false;
  if (filters.effort && r.effort !== filters.effort) return false;
  if (filters.maxTime && r.time.total > filters.maxTime) return false;
  if (filters.q) {
    const words = fold(filters.q).split(/\s+/).filter(Boolean);
    return words.every((w) => r._search.includes(w));
  }
  return true;
}

// ---------- List view ----------

function chip(label, pressed, data) {
  const attrs = Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ');
  return `<button type="button" class="chip" aria-pressed="${pressed}" ${attrs}>${esc(label)}</button>`;
}

// On the cards the staple badge is left out, since staples have their own section.
function tagList(r, limit, { staple = true } = {}) {
  const tags = limit ? (r.tags ?? []).slice(0, limit) : r.tags ?? [];
  return `
    ${staple && r.staple ? '<span class="tag staple">Fast rett</span>' : ''}
    ${r.protein.map((p) => `<span class="tag protein">${esc(PROTEINS[p] ?? p)}</span>`).join('')}
    ${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}`;
}

// ---------- Tab bar ----------

function renderTabbar(active) {
  activeTab = active;
  const bar = document.getElementById('tabbar');
  const n = shopCount();
  bar.innerHTML = `
    ${COURSES.map(
      (c) => `
      <a class="tabbar-item" href="${courseHash(c.key)}" ${active === c.key ? 'aria-current="page"' : ''}>
        ${icon(c.key)}<span>${c.label}</span>
      </a>`,
    ).join('')}
    <a class="tabbar-item" href="#/handleliste" ${active === 'handleliste' ? 'aria-current="page"' : ''}>
      ${icon('handleliste')}<span>Handleliste</span>
      ${n ? `<b class="tabbar-badge" aria-label="${n} oppskrifter">${n}</b>` : ''}
    </a>`;
}

// ---------- List view ----------

const activeFilterCount = () => Number(!!filters.maxTime) + Number(!!filters.effort);

function resetFilters() {
  filters.q = '';
  filters.protein = null;
  filters.maxTime = null;
  filters.effort = null;
}

function filterSheetHtml() {
  const opt = (label, pressed, data) => chip(label, pressed, data);
  return `
    <dialog class="sheet" id="filtersheet" aria-labelledby="filtersheet-title">
      <div class="sheet-head">
        <h2 id="filtersheet-title" tabindex="-1" autofocus>Filter</h2>
        <button type="button" class="icon-btn" data-close>Lukk</button>
      </div>
      <h3 class="group-title">Tid</h3>
      <div class="options" role="group" aria-label="Tid">
        ${opt('Alle', !filters.maxTime, { time: '' })}
        ${TIME_FILTERS.map((t) => opt(t.label, filters.maxTime === t.max, { time: t.max })).join('')}
      </div>
      <h3 class="group-title">Innsats</h3>
      <div class="options" role="group" aria-label="Innsats">
        ${opt('Alle', !filters.effort, { effort: '' })}
        ${Object.entries(EFFORTS).map(([k, e]) => opt(e.label, filters.effort === k, { effort: k })).join('')}
      </div>
      <div class="sheet-actions">
        <button type="button" class="btn" id="sheet-reset">Nullstill</button>
        <button type="button" class="btn primary" id="sheet-show" data-close></button>
      </div>
    </dialog>`;
}

function activeFiltersHtml() {
  const items = [];
  if (filters.maxTime) items.push([TIME_FILTERS.find((t) => t.max === filters.maxTime)?.label, 'time']);
  if (filters.effort) items.push([EFFORTS[filters.effort]?.label, 'effort']);
  if (!items.length) return '';
  return `<div class="active-filters">${items
    .map(([label, key]) => `<button type="button" class="chip removable" data-clear="${key}" aria-label="Fjern filteret ${esc(label)}">${esc(label)} <span aria-hidden="true">✕</span></button>`)
    .join('')}</div>`;
}

function renderList() {
  const info = courseInfo(filters.course);
  const inCourse = recipes.filter((r) => courseOf(r) === filters.course);
  const usedProteins = Object.keys(PROTEINS).filter((p) => inCourse.some((r) => r.protein.includes(p)));
  // A protein filter that does not exist in this tab would hide everything.
  if (filters.protein && !usedProteins.includes(filters.protein)) filters.protein = null;
  const nFilters = activeFilterCount();

  app.innerHTML = `
    <header class="list-head">
      <h1>${esc(info.label)}</h1>
      ${shopMode ? '' : '<button type="button" class="icon-btn" id="shopmode">Velg til handleliste</button>'}
    </header>
    ${shopMode ? '<p class="mode-hint">Trykk på rettene du vil handle til.</p>' : ''}
    <div class="top">
      <div class="search-row">
        <label class="visually-hidden" for="q">Søk i ${esc(info.label.toLowerCase())}</label>
        <input id="q" class="search" type="search" placeholder="Søk i retter og ingredienser"
          autocomplete="off" enterkeyhint="search" value="${esc(filters.q)}">
        <button type="button" class="filter-btn${nFilters ? ' active' : ''}" id="openfilters" aria-haspopup="dialog">
          Filter${nFilters ? ` <b class="badge">${nFilters}</b>` : ''}
        </button>
      </div>
    </div>
    ${
      usedProteins.length > 1
        ? `<div class="chips" role="group" aria-label="Filtrer på protein">
             ${chip('Alle', !filters.protein, { protein: '' })}
             ${usedProteins.map((p) => chip(PROTEINS[p], filters.protein === p, { protein: p })).join('')}
           </div>`
        : ''
    }
    ${activeFiltersHtml()}
    <p class="count" id="count"></p>
    <div class="card-sections${shopMode ? ' selecting' : ''}" id="cards"></div>
    ${
      shopMode
        ? `<div class="bottom-bar">
             <button type="button" class="btn" id="done">Ferdig</button>
             <a class="btn primary" href="#/handleliste">Vis handleliste (${shopCount()})</a>
           </div>`
        : ''
    }
    ${filterSheetHtml()}
  `;

  const rerender = () => {
    const y = window.scrollY;
    renderList();
    window.scrollTo(0, y);
  };

  const q = app.querySelector('#q');
  q.addEventListener('input', () => {
    filters.q = q.value;
    renderCards();
  });

  app.querySelector('#shopmode')?.addEventListener('click', () => {
    shopMode = true;
    rerender();
  });
  app.querySelector('#done')?.addEventListener('click', () => {
    shopMode = false;
    rerender();
  });

  // In shopping mode a tap selects the recipe instead of opening it.
  app.querySelector('#cards').addEventListener('click', (e) => {
    const card = e.target.closest('.card');
    if (!shopMode || !card) return;
    e.preventDefault();
    const r = recipes.find((x) => x.id === card.dataset.id);
    if (r) toggleShop(r);
    rerender();
  });

  app.querySelectorAll('.chips .chip').forEach((btn) =>
    btn.addEventListener('click', () => {
      filters.protein = btn.dataset.protein || null;
      rerender();
    }),
  );

  app.querySelectorAll('[data-clear]').forEach((btn) =>
    btn.addEventListener('click', () => {
      if (btn.dataset.clear === 'time') filters.maxTime = null;
      if (btn.dataset.clear === 'effort') filters.effort = null;
      rerender();
    }),
  );

  // Filter panel. Choices apply at once, so the count on the button is live.
  const sheet = app.querySelector('#filtersheet');
  const showBtn = sheet.querySelector('#sheet-show');
  const syncSheet = () => {
    sheet.querySelectorAll('[data-time]').forEach((b) => b.setAttribute('aria-pressed', String((Number(b.dataset.time) || null) === filters.maxTime)));
    sheet.querySelectorAll('[data-effort]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.effort || null) === filters.effort)));
    const n = recipes.filter(matches).length;
    showBtn.textContent = n === 1 ? 'Vis 1 oppskrift' : `Vis ${n} oppskrifter`;
  };
  app.querySelector('#openfilters').addEventListener('click', () => {
    syncSheet();
    sheet.showModal();
  });
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet || e.target.closest('[data-close]')) sheet.close();
    const t = e.target.closest('[data-time]');
    const f = e.target.closest('[data-effort]');
    if (t) filters.maxTime = Number(t.dataset.time) || null;
    if (f) filters.effort = f.dataset.effort || null;
    if (t || f) syncSheet();
  });
  sheet.querySelector('#sheet-reset').addEventListener('click', () => {
    filters.maxTime = null;
    filters.effort = null;
    syncSheet();
  });
  sheet.addEventListener('close', rerender);

  renderCards();
}

function cardHtml(r) {
  return `
      <li>
        <a class="card${inShop(r.id) ? ' selected' : ''}" href="#/${encodeURIComponent(r.id)}" data-id="${esc(r.id)}"
          ${shopMode ? `role="checkbox" aria-checked="${inShop(r.id)}"` : ''}>
          ${shopMode ? `<span class="check" aria-hidden="true">${inShop(r.id) ? '✓' : ''}</span>` : ''}
          ${
            r.image
              ? `<img class="thumb" src="images/${encodeURI(r.image)}" alt="" loading="lazy">`
              : `<div class="thumb placeholder" aria-hidden="true">${esc(r.title.charAt(0))}</div>`
          }
          <div class="card-body">
            <h2>${esc(r.title)}</h2>
            <div class="meta">
              <span>${formatMinutes(r.time.total)}</span>
              <span>${effortDots(r.effort)} ${esc(EFFORTS[r.effort]?.label)}</span>
            </div>
            <div class="tags">${tagList(r, 3, { staple: false })}</div>
          </div>
        </a>
      </li>`;
}

function renderCards() {
  // While picking recipes for the shopping list, chosen recipes stay visible
  // even when a search or filter would hide them, so they can be unselected.
  const list = recipes.filter((r) => matches(r) || (shopMode && inShop(r.id)));
  const hiddenChosen = shopMode ? list.filter((r) => !matches(r)).length : 0;
  const count = app.querySelector('#count');
  const cards = app.querySelector('#cards');

  const shown = list.length - hiddenChosen;
  count.textContent =
    (shown === 1 ? '1 oppskrift' : `${shown} oppskrifter`) +
    (hiddenChosen ? ` + ${hiddenChosen} valgt${hiddenChosen === 1 ? '' : 'e'} utenfor filteret` : '');

  if (!list.length) {
    const filtered = filters.q || filters.protein || activeFilterCount();
    cards.innerHTML = `
      <div class="empty">
        <p>${filtered ? 'Ingen oppskrifter passer søket og filtrene.' : 'Ingen oppskrifter her ennå.'}</p>
        ${filtered ? '<button type="button" class="btn" id="resetall">Nullstill søk og filtre</button>' : ''}
      </div>`;
    cards.querySelector('#resetall')?.addEventListener('click', () => {
      resetFilters();
      renderList();
    });
    return;
  }

  const ul = (items) => `<ul class="cards">${items.map(cardHtml).join('')}</ul>`;
  const staples = list.filter((r) => r.staple);
  const rest = list.filter((r) => !r.staple);

  // With only one group there is nothing to separate, so no headings.
  if (!staples.length || !rest.length) {
    cards.innerHTML = `<section class="card-section${staples.length ? ' staples' : ''}">${ul(list)}</section>`;
    return;
  }

  const restTitle = courseInfo(filters.course).rest;
  cards.innerHTML = `
    <section class="card-section staples" aria-labelledby="sec-staples">
      <h2 class="section-title" id="sec-staples">Faste retter <span>${staples.length}</span></h2>
      ${ul(staples)}
    </section>
    <section class="card-section" aria-labelledby="sec-rest">
      <h2 class="section-title" id="sec-rest">${restTitle} <span>${rest.length}</span></h2>
      ${ul(rest)}
    </section>`;
}

// ---------- Detail view ----------

function renderIngredients(r, servings) {
  const factor = servings / baseOf(r);
  return r.ingredients
    .map(
      (g, gi) => `
      ${g.group ? `<h3 class="group-title">${esc(g.group)}</h3>` : ''}
      <ul class="ingredients">
        ${g.items
          .map((item, ii) => {
            const amount = formatAmount(item.amount == null ? null : item.amount * factor, item.unit);
            const qty = [amount, amount ? item.unit : ''].filter(Boolean).join(' ');
            return `
            <li>
              <label>
                <input type="checkbox" data-key="${gi}-${ii}">
                <span class="amount">${esc(qty)}</span>
                <span>${esc(item.name)}${item.note ? `<span class="note">, ${esc(item.note)}</span>` : ''}</span>
              </label>
            </li>`;
          })
          .join('')}
      </ul>`,
    )
    .join('');
}

function sourceLine(s) {
  if (!s) return '';
  const type = SOURCES[s.type] ?? s.type;
  const name = s.name ? esc(s.name) : '';
  const label = name ? `${type}: ${name}` : type;
  return s.url
    ? `<p class="source">Kilde: <a href="${esc(s.url)}" target="_blank" rel="noopener">${label}</a></p>`
    : `<p class="source">Kilde: ${label}</p>`;
}

async function toggleWakeLock(btn) {
  if (wakeLock) {
    await wakeLock.release();
    return;
  }
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    btn.setAttribute('aria-pressed', 'true');
    wakeLock.addEventListener('release', () => {
      wakeLock = null;
      btn.setAttribute('aria-pressed', 'false');
    });
  } catch {
    btn.textContent = 'Ikke støttet';
  }
}

function renderDetail(r) {
  let servings = baseOf(r);
  const effort = EFFORTS[r.effort];
  const canWake = 'wakeLock' in navigator;

  app.innerHTML = `
    <nav class="bar">
      <a class="icon-btn" href="${courseHash(courseOf(r))}">‹ ${esc(courseInfo(courseOf(r)).label)}</a>
      ${canWake ? '<button type="button" class="icon-btn" id="wake" aria-pressed="false">Hold skjermen på</button>' : ''}
    </nav>
    <article class="detail">
      <div class="detail-top">
        ${r.image ? `<img class="hero" src="images/${encodeURI(r.image)}" alt="">` : ''}
        <div class="detail-intro">
          <h1>${esc(r.title)}</h1>
          ${r.description ? `<p class="lead">${esc(r.description)}</p>` : ''}
          <div class="tags">${tagList(r)}</div>

          <div class="facts">
            <div class="fact"><b>${formatMinutes(r.time.total)}</b><small>Totalt</small></div>
            <div class="fact"><b>${r.time.active ? formatMinutes(r.time.active) : '–'}</b><small>Aktiv tid</small></div>
            <div class="fact"><b>${effortDots(r.effort)}</b><small>${esc(effort?.label)}</small></div>
          </div>
        </div>
      </div>

      <div class="detail-body">
        <section class="ing-col">
          <div class="section-head">
            <h2>Ingredienser</h2>
            <div class="stepper">
              <button type="button" id="less" aria-label="Færre porsjoner">−</button>
              <output id="servings" aria-live="polite"></output>
              <button type="button" id="more" aria-label="Flere porsjoner">+</button>
            </div>
          </div>
          <div id="ingredients"></div>
          <button type="button" class="btn wide" id="addshop"></button>
        </section>

        <section class="steps-col">
          <div class="section-head"><h2>Slik gjør du</h2></div>
          <ol class="steps">
            ${r.steps.map((s) => `<li>${esc(s)}</li>`).join('')}
          </ol>
          <p class="hint">Trykk på et steg for å krysse det av.</p>

          ${
            r.tips?.length
              ? `<div class="section-head"><h2>Tips</h2></div>
                 <ul class="tips">${r.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`
              : ''
          }

          ${sourceLine(r.source)}
        </section>
      </div>
    </article>
  `;

  const out = app.querySelector('#servings');
  const less = app.querySelector('#less');
  const box = app.querySelector('#ingredients');
  const addShop = app.querySelector('#addshop');

  const updateShopButton = () => {
    addShop.textContent = inShop(r.id) ? `✓ I handlelisten (${amountLabel(r, shop.recipes[r.id])}) – fjern` : 'Legg i handlelisten';
    addShop.classList.toggle('primary', !inShop(r.id));
  };

  const update = () => {
    const checked = new Set([...box.querySelectorAll('input:checked')].map((i) => i.dataset.key));
    out.textContent = amountLabel(r, servings);
    less.disabled = servings <= stepOf(r);
    box.innerHTML = renderIngredients(r, servings);
    box.querySelectorAll('input').forEach((i) => (i.checked = checked.has(i.dataset.key)));
    updateShopButton();
  };

  addShop.addEventListener('click', () => {
    toggleShop(r, servings);
    updateShopButton();
  });

  less.addEventListener('click', () => {
    servings = Math.max(stepOf(r), servings - stepOf(r));
    update();
  });
  app.querySelector('#more').addEventListener('click', () => {
    servings = Math.min(maxOf(r), servings + stepOf(r));
    update();
  });
  app.querySelectorAll('.steps li').forEach((li) => li.addEventListener('click', () => li.classList.toggle('done')));
  app.querySelector('#wake')?.addEventListener('click', (e) => toggleWakeLock(e.currentTarget));

  update();
  document.title = `${r.title} · Oppskrifter`;
  window.scrollTo(0, 0);
}

// ---------- Shopping list view ----------

// Units that can be added together, as a factor of a base unit (ml or g).
const UNIT_BASE = {
  ts: ['ml', 5], ss: ['ml', 15], dl: ['ml', 100], l: ['ml', 1000], ml: ['ml', 1],
  g: ['g', 1], gram: ['g', 1], kg: ['g', 1000],
};

// Things bought whole. The shopping list rounds these up (½ agurk → 1 agurk).
const WHOLE_UNITS = new Set(['stk', 'pose', 'boks', 'pk', 'terning', 'fedd', 'plante', 'glass']);

// Picks a readable unit for a summed amount in ml or g.
function displayUnit(base, total) {
  if (base === 'g') return total >= 1000 ? [total / 1000, 'kg'] : [total, 'g'];
  if (total >= 1000) return [total / 1000, 'l'];
  if (total >= 100) return [total / 100, 'dl'];
  if (total >= 15) return [total / 15, 'ss'];
  return [total / 5, 'ts'];
}

// Merges amounts like "1 ss" and "2 ts" into one amount. Units that cannot be
// converted (stk, fedd, pose) stay separate.
function mergeUnits(units) {
  const out = [];
  const bases = new Map();
  for (const [unit, amount] of units) {
    const conv = UNIT_BASE[unit];
    if (!conv) out.push([amount, unit]);
    else bases.set(conv[0], [...(bases.get(conv[0]) ?? []), [unit, amount * conv[1]]]);
  }
  for (const [base, parts] of bases) {
    const total = parts.reduce((sum, [, v]) => sum + v, 0);
    if (parts.length === 1 && !(base === 'g' && total >= 1000)) {
      const [unit, value] = parts[0];
      out.push([value / UNIT_BASE[unit][1], unit]);
    } else {
      out.push(displayUnit(base, total));
    }
  }
  return out;
}

// Adds up the ingredients of the chosen recipes, scaled to the chosen servings.
// Items with the same name are merged. Ingredients marked "buy": false (for
// example the marinade set aside for a sauce) are left out.
function buildShoppingList() {
  const map = new Map();
  for (const [id, servings] of Object.entries(shop.recipes)) {
    const r = recipes.find((x) => x.id === id);
    if (!r) continue;
    const factor = servings / baseOf(r);
    for (const g of r.ingredients) {
      for (const it of g.items) {
        if (it.buy === false) continue;
        const key = it.name.trim().toLowerCase();
        let e = map.get(key);
        if (!e) {
          e = { key, name: it.name.trim(), units: new Map(), recipes: new Set() };
          map.set(key, e);
        }
        e.recipes.add(r.title);
        if (it.amount != null) {
          const unit = it.unit ?? '';
          e.units.set(unit, (e.units.get(unit) ?? 0) + it.amount * factor);
        }
      }
    }
  }
  return [...map.values()]
    .map((e) => ({
      key: e.key,
      name: e.name,
      qty: mergeUnits(e.units)
        .map(([a, u]) => [formatAmount(WHOLE_UNITS.has(u) ? Math.ceil(a - 0.01) : a, u), u].filter(Boolean).join(' '))
        .join(' + '),
      recipes: [...e.recipes],
      basic: isPantry(e.name),
      category: categorize(e.name),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'nb'));
}

function shopItemsHtml(items, checked) {
  // Items keep their place when checked, so the order you walk through the
  // store does not change while you shop.
  return items
    .map(
      (it) => `
      <li>
        <label>
          <input type="checkbox" data-key="${esc(it.key)}" ${checked.has(it.key) ? 'checked' : ''}>
          <span class="amount">${esc(it.qty)}</span>
          <span>${esc(it.name)}${shopCount() > 1 ? `<span class="note"> · ${esc(it.recipes.join(', '))}</span>` : ''}</span>
        </label>
      </li>`,
    )
    .join('');
}

// Groups items by shopping category, in store order. Empty categories are left out.
function byCategory(items) {
  return CATEGORIES.map((category) => [category, items.filter((it) => it.category === category)]).filter(([, list]) => list.length);
}

// Plain lines for iOS Reminders: pasting several lines into a list makes one
// reminder per line, so no headings and no bullets. Pantry items are left out.
function remindersText(items, checked) {
  const toBuy = items.filter((it) => !it.basic && !checked.has(it.key));
  return byCategory(toBuy)
    .flatMap(([, list]) => list.map((it) => [it.qty.replace(/ stk\b/g, ''), it.name].filter(Boolean).join(' ')))
    .join('\n');
}

// The iOS shortcut the "Påminnelser" button starts. It splits the text into
// lines and adds one reminder per line. The user creates it once, see the
// instructions in renderShop().
const REMINDERS_SHORTCUT = 'Handleliste til Påminnelser';

function remindersShortcutUrl(text) {
  const q = new URLSearchParams({ name: REMINDERS_SHORTCUT, input: 'text', text });
  return `shortcuts://run-shortcut?${q.toString().replace(/\+/g, '%20')}`;
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Fallback for browsers without the Clipboard API.
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.append(area);
  area.select();
  document.execCommand('copy');
  area.remove();
}

function shoppingText(items, checked) {
  const line = (it) => `- ${[it.qty, it.name].filter(Boolean).join(' ')}`;
  const toBuy = items.filter((it) => !it.basic && !checked.has(it.key));
  const basics = items.filter((it) => it.basic && !checked.has(it.key));
  const titles = Object.keys(shop.recipes)
    .map((id) => recipes.find((x) => x.id === id)?.title)
    .filter(Boolean);
  return [
    `Handleliste (${titles.join(', ')})`,
    '',
    ...byCategory(toBuy).flatMap(([category, list], i) => [...(i ? [''] : []), `${category}:`, ...list.map(line)]),
    ...(basics.length ? ['', 'Sjekk at du har:', ...basics.map(line)] : []),
  ].join('\n');
}

function renderShop() {
  const chosen = Object.entries(shop.recipes)
    .map(([id, servings]) => ({ r: recipes.find((x) => x.id === id), servings }))
    .filter((x) => x.r);
  const items = buildShoppingList();
  const checked = new Set(shop.checked);
  const toBuy = items.filter((it) => !it.basic);
  const basics = items.filter((it) => it.basic);
  const done = toBuy.filter((it) => checked.has(it.key)).length;

  app.innerHTML = `
    <article class="detail narrow shop-page">
      <h1>Handleliste</h1>
      ${
        chosen.length
          ? `<div class="shop-actions">
               <button type="button" class="btn primary" id="reminders">Til Påminnelser</button>
               <button type="button" class="btn" id="copy">Kopier</button>
               <button type="button" class="btn" id="share">Del</button>
             </div>`
          : ''
      }
      <p class="status" id="share-status" role="status"></p>
      ${
        chosen.length
          ? `
        <div class="section-head"><h2>Oppskrifter</h2></div>
        <ul class="shop-recipes">
          ${chosen
            .map(
              ({ r, servings }) => `
            <li data-id="${esc(r.id)}">
              <a href="#/${encodeURIComponent(r.id)}">${esc(r.title)}</a>
              <div class="stepper small">
                <button type="button" data-step="-1" aria-label="Mindre av ${esc(r.title)}" ${servings <= stepOf(r) ? 'disabled' : ''}>−</button>
                <output>${esc(shortLabel(r, servings))}</output>
                <button type="button" data-step="1" aria-label="Mer av ${esc(r.title)}">+</button>
              </div>
              <button type="button" class="remove" data-remove aria-label="Fjern ${esc(r.title)} fra handlelisten">✕</button>
            </li>`,
            )
            .join('')}
        </ul>
        <button type="button" class="btn wide" id="more-recipes">Legg til flere oppskrifter</button>

        <div class="section-head"><h2>Å kjøpe</h2><span class="hint">${done} av ${toBuy.length} i kurven</span></div>
        ${byCategory(toBuy)
          .map(
            ([category, list]) => `
          <h3 class="group-title">${esc(category)}</h3>
          <ul class="ingredients">${shopItemsHtml(list, checked)}</ul>`,
          )
          .join('')}

        ${
          basics.length
            ? `<details class="basics">
                 <summary>Har du dette hjemme? (${basics.length})</summary>
                 <ul class="ingredients">${shopItemsHtml(basics, checked)}</ul>
               </details>`
            : ''
        }

        <details class="basics help">
          <summary>Slik får du handlelisten inn i Påminnelser</summary>
          <p>Knappen «Påminnelser» starter en snarvei som legger hver vare inn som en egen påminnelse. Snarveien lager du én gang i Snarveier-appen på iPhone:</p>
          <ol>
            <li>Åpne Snarveier, trykk +, og gi snarveien navnet <b>${esc(REMINDERS_SHORTCUT)}</b>. Navnet må være helt likt.</li>
            <li>Legg til handlingen <b>Del opp tekst</b> (Split Text). Den skal dele <i>Snarveiinndata</i> ved <i>Ny linje</i>.</li>
            <li>Legg til <b>Gjenta med hvert element</b> (Repeat with Each) for den delte teksten.</li>
            <li>Inne i gjentakelsen: legg til <b>Legg til ny påminnelse</b> (Add New Reminder). Bruk <i>Gjentakelseselement</i> som tittel, og velg listen du handler fra.</li>
          </ol>
          <p>Navnene på handlingene kan være litt annerledes på din telefon. Uten snarveien kan du bruke «Kopier» og lime inn i en liste i Påminnelser.</p>
        </details>

        <button type="button" class="btn wide danger" id="clear">Tøm handlelisten</button>
        `
          : `
        <p class="lead">Handlelisten er tom.</p>
        <button type="button" class="btn wide primary" id="more-recipes">Velg oppskrifter</button>`
      }
    </article>
  `;

  app.querySelector('#more-recipes').addEventListener('click', () => {
    shopMode = true;
    location.hash = courseHash(filters.course);
  });

  app.querySelectorAll('.shop-recipes li').forEach((li) => {
    const id = li.dataset.id;
    li.querySelectorAll('[data-step]').forEach((btn) =>
      btn.addEventListener('click', () => {
        const r = recipes.find((x) => x.id === id);
        shop.recipes[id] = Math.min(maxOf(r), Math.max(stepOf(r), shop.recipes[id] + Number(btn.dataset.step) * stepOf(r)));
        saveShop();
        renderShop();
      }),
    );
    li.querySelector('[data-remove]').addEventListener('click', () => {
      delete shop.recipes[id];
      saveShop();
      renderShop();
    });
  });

  app.querySelectorAll('.ingredients input').forEach((input) =>
    input.addEventListener('change', () => {
      const set = new Set(shop.checked);
      if (input.checked) set.add(input.dataset.key);
      else set.delete(input.dataset.key);
      shop.checked = [...set];
      saveShop();
      const y = window.scrollY;
      const open = app.querySelector('details.basics')?.open;
      renderShop();
      if (open) app.querySelector('details.basics').open = true;
      window.scrollTo(0, y);
    }),
  );

  app.querySelector('#clear')?.addEventListener('click', () => {
    if (!confirm('Vil du tømme handlelisten?')) return;
    shop = { recipes: {}, checked: [] };
    saveShop();
    renderShop();
  });

  app.querySelector('#reminders')?.addEventListener('click', () => {
    const status = app.querySelector('#share-status');
    const text = remindersText(items, checked);
    if (!text) {
      status.textContent = 'Alt er krysset av. Det er ingenting å sende.';
      return;
    }
    status.textContent = `Sender ${text.split('\n').length} varer til snarveien «${REMINDERS_SHORTCUT}». Skjer det ingenting, se «Slik får du handlelisten inn i Påminnelser» nederst.`;
    location.href = remindersShortcutUrl(text);
  });

  app.querySelector('#copy')?.addEventListener('click', async () => {
    const status = app.querySelector('#share-status');
    const text = remindersText(items, checked);
    if (!text) {
      status.textContent = 'Alt er krysset av. Det er ingenting å kopiere.';
      return;
    }
    try {
      await copyText(text);
      status.textContent = `Kopierte ${text.split('\n').length} varer. Lim inn i en liste i Påminnelser, så blir hver linje en egen påminnelse.`;
    } catch {
      status.textContent = 'Klarte ikke å kopiere. Prøv «Del» i stedet.';
    }
  });

  app.querySelector('#share')?.addEventListener('click', async () => {
    const text = shoppingText(items, checked);
    const status = app.querySelector('#share-status');
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Handleliste', text });
      } else {
        await navigator.clipboard.writeText(text);
        status.textContent = 'Handlelisten er kopiert.';
      }
    } catch {
      // The user closed the share sheet. Nothing to do.
    }
  });

  document.title = 'Handleliste · Oppskrifter';
}

// ---------- Routing ----------

function route() {
  if (wakeLock) wakeLock.release();
  const id = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  const course = COURSES.find((c) => c.slug === id);

  if (course) {
    if (filters.course !== course.key) filters.protein = null;
    filters.course = course.key;
    document.title = course.key === 'hovedrett' ? 'Oppskrifter' : `${course.label} · Oppskrifter`;
    renderTabbar(course.key);
    renderList();
    window.scrollTo(0, listScroll[course.key] ?? 0);
    return;
  }

  if (id === 'handleliste') {
    renderTabbar('handleliste');
    renderShop();
    window.scrollTo(0, 0);
    return;
  }

  const r = recipes.find((x) => x.id === id);
  if (!r) {
    renderTabbar(null);
    app.innerHTML = `<p class="empty">Fant ikke oppskriften. <a href="#/">Gå til alle oppskrifter</a></p>`;
    return;
  }
  renderTabbar(courseOf(r));
  renderDetail(r);
}

window.addEventListener('scroll', () => {
  const id = location.hash.replace(/^#\/?/, '');
  if (COURSES.some((c) => c.slug === id)) listScroll[filters.course] = window.scrollY;
}, { passive: true });

async function init() {
  try {
    const res = await fetch('recipes.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    recipes = (await res.json()).recipes;
    recipes.forEach((r) => (r._search = searchText(r)));
    // Drop recipes from the shopping list that no longer exist.
    for (const id of Object.keys(shop.recipes)) if (!recipes.some((r) => r.id === id)) delete shop.recipes[id];
    saveShop();
  } catch {
    app.innerHTML = '<p class="empty">Klarte ikke å laste oppskriftene. Sjekk nettforbindelsen og last inn siden på nytt.</p>';
    return;
  }
  window.addEventListener('hashchange', route);
  route();
}

init();
