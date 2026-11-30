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

const app = document.getElementById('app');
const filters = { q: '', protein: null, effort: null, maxTime: null };
let recipes = [];
let listScroll = 0;
let wakeLock = null;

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

function formatAmount(amount, unit) {
  if (amount == null) return '';
  if (METRIC_UNITS.has(unit)) {
    const step = amount < 10 ? 1 : amount < 100 ? 5 : 10;
    return String(Math.max(step, Math.round(amount / step) * step));
  }
  if (amount >= 10) return String(Math.round(amount));
  // Thirds read badly in fractions, so round to quarters.
  const q = Math.round(amount * 4) / 4 || 0.25;
  const whole = Math.floor(q);
  const frac = FRACTIONS[q - whole] ?? '';
  return whole && frac ? `${whole} ${frac}` : whole ? String(whole) : frac;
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

function renderList() {
  const usedProteins = Object.keys(PROTEINS).filter((p) => recipes.some((r) => r.protein.includes(p)));

  app.innerHTML = `
    <header class="top">
      <h1>Oppskrifter</h1>
      <label class="visually-hidden" for="q">Søk i oppskrifter</label>
      <input id="q" class="search" type="search" placeholder="Søk etter rett, ingrediens eller stikkord"
        autocomplete="off" enterkeyhint="search" value="${esc(filters.q)}">
      <div class="chips" role="group" aria-label="Filtrer på protein">
        ${chip('Alle', !filters.protein, { protein: '' })}
        ${usedProteins.map((p) => chip(PROTEINS[p], filters.protein === p, { protein: p })).join('')}
      </div>
      <div class="chips" role="group" aria-label="Filtrer på tid og innsats">
        ${TIME_FILTERS.map((t) => chip(t.label, filters.maxTime === t.max, { time: t.max })).join('')}
        ${Object.entries(EFFORTS).map(([k, e]) => chip(e.label, filters.effort === k, { effort: k })).join('')}
      </div>
    </header>
    <p class="count" id="count"></p>
    <ul class="cards" id="cards"></ul>
  `;

  const q = app.querySelector('#q');
  q.addEventListener('input', () => {
    filters.q = q.value;
    renderCards();
  });

  app.querySelectorAll('.chip').forEach((btn) =>
    btn.addEventListener('click', () => {
      const { protein, time, effort } = btn.dataset;
      if (protein !== undefined) filters.protein = protein || null;
      if (time !== undefined) filters.maxTime = filters.maxTime === Number(time) ? null : Number(time);
      if (effort !== undefined) filters.effort = filters.effort === effort ? null : effort;
      const y = window.scrollY;
      renderList();
      window.scrollTo(0, y);
    }),
  );

  renderCards();
}

function renderCards() {
  const list = recipes.filter(matches);
  const count = app.querySelector('#count');
  const cards = app.querySelector('#cards');

  count.textContent = list.length === 1 ? '1 oppskrift' : `${list.length} oppskrifter`;

  if (!list.length) {
    cards.innerHTML = `<li class="empty">${recipes.length ? 'Ingen oppskrifter passer søket.' : 'Ingen oppskrifter ennå.'}</li>`;
    return;
  }

  cards.innerHTML = list
    .map(
      (r) => `
      <li>
        <a class="card" href="#/${encodeURIComponent(r.id)}">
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
            <div class="tags">
              ${r.protein.map((p) => `<span class="tag protein">${esc(PROTEINS[p] ?? p)}</span>`).join('')}
              ${(r.tags ?? []).slice(0, 3).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}
            </div>
          </div>
        </a>
      </li>`,
    )
    .join('');
}

// ---------- Detail view ----------

function renderIngredients(r, servings) {
  const factor = servings / r.servings;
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
  let servings = r.servings;
  const effort = EFFORTS[r.effort];
  const canWake = 'wakeLock' in navigator;

  app.innerHTML = `
    <nav class="bar">
      <a class="icon-btn" href="#/" aria-label="Tilbake til alle oppskrifter">‹ Alle</a>
      ${canWake ? '<button type="button" class="icon-btn" id="wake" aria-pressed="false">Hold skjermen på</button>' : ''}
    </nav>
    ${r.image ? `<img class="hero" src="images/${encodeURI(r.image)}" alt="">` : ''}
    <article class="detail">
      <h1>${esc(r.title)}</h1>
      ${r.description ? `<p class="lead">${esc(r.description)}</p>` : ''}
      <div class="tags">
        ${r.protein.map((p) => `<span class="tag protein">${esc(PROTEINS[p] ?? p)}</span>`).join('')}
        ${(r.tags ?? []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}
      </div>

      <div class="facts">
        <div class="fact"><b>${formatMinutes(r.time.total)}</b><small>Totalt</small></div>
        <div class="fact"><b>${r.time.active ? formatMinutes(r.time.active) : '–'}</b><small>Aktiv tid</small></div>
        <div class="fact"><b>${effortDots(r.effort)}</b><small>${esc(effort?.label)}</small></div>
      </div>

      <div class="section-head">
        <h2>Ingredienser</h2>
        <div class="stepper">
          <button type="button" id="less" aria-label="Færre porsjoner">−</button>
          <output id="servings" aria-live="polite"></output>
          <button type="button" id="more" aria-label="Flere porsjoner">+</button>
        </div>
      </div>
      <div id="ingredients"></div>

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
    </article>
  `;

  const out = app.querySelector('#servings');
  const less = app.querySelector('#less');
  const box = app.querySelector('#ingredients');

  const update = () => {
    const checked = new Set([...box.querySelectorAll('input:checked')].map((i) => i.dataset.key));
    out.textContent = `${servings} porsjoner`;
    less.disabled = servings <= 1;
    box.innerHTML = renderIngredients(r, servings);
    box.querySelectorAll('input').forEach((i) => (i.checked = checked.has(i.dataset.key)));
  };

  less.addEventListener('click', () => {
    servings = Math.max(1, servings - 1);
    update();
  });
  app.querySelector('#more').addEventListener('click', () => {
    servings = Math.min(24, servings + 1);
    update();
  });
  app.querySelectorAll('.steps li').forEach((li) => li.addEventListener('click', () => li.classList.toggle('done')));
  app.querySelector('#wake')?.addEventListener('click', (e) => toggleWakeLock(e.currentTarget));

  update();
  document.title = `${r.title} · Oppskrifter`;
  window.scrollTo(0, 0);
}

// ---------- Routing ----------

function route() {
  if (wakeLock) wakeLock.release();
  const id = decodeURIComponent(location.hash.replace(/^#\/?/, ''));

  if (!id) {
    document.title = 'Oppskrifter';
    renderList();
    window.scrollTo(0, listScroll);
    return;
  }

  const r = recipes.find((x) => x.id === id);
  if (!r) {
    app.innerHTML = `<p class="empty">Fant ikke oppskriften. <a href="#/">Gå til alle oppskrifter</a></p>`;
    return;
  }
  renderDetail(r);
}

window.addEventListener('scroll', () => {
  if (!location.hash.replace(/^#\/?/, '')) listScroll = window.scrollY;
}, { passive: true });

async function init() {
  try {
    const res = await fetch('recipes.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    recipes = (await res.json()).recipes;
    recipes.forEach((r) => (r._search = searchText(r)));
  } catch {
    app.innerHTML = '<p class="empty">Klarte ikke å laste oppskriftene. Sjekk nettforbindelsen og last inn siden på nytt.</p>';
    return;
  }
  window.addEventListener('hashchange', route);
  route();
}

init();
