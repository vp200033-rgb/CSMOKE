const THROW = ['Stojąc', 'Jumpthrow', 'Run + jumpthrow'];
const STATUS = ['Oczekuje na zatwierdzenie', 'Zatwierdzony', 'Odrzucony'];
let csrf = '', user = null, maps = [], pt = { start: null, end: null };

const $ = id => document.getElementById(id);
const msg = (id, t) => { $(id).textContent = t; };
// Tworzenie elementów przez textContent - treść od użytkowników nigdy nie trafia do innerHTML
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); Object.assign(n, props); n.append(...kids.flat()); return n; };

async function api(path, opt = {}) {
  const r = await fetch('api/' + path, { credentials: 'same-origin', ...opt, headers: { ...(opt.headers || {}), 'X-CSRF-Token': csrf } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Błąd serwera');
  return d;
}
const post = (p, b) => api(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });

function show(id) {
  document.querySelectorAll('main > section').forEach(s => s.hidden = s.id !== id);
  ({ viewer: loadLineups, mineBox: loadMine, adminBox: loadPending, addBox: initAdd }[id] || (() => {}))();
}

function renderNav() {
  const n = $('nav'); n.replaceChildren();
  const b = (t, f) => n.append(el('button', { textContent: t, onclick: f }));
  b('Lineupy', () => show('viewer'));
  if (user) {
    b('Dodaj lineup', () => show('addBox'));
    b('Moje zgłoszenia', () => show('mineBox'));
    if (user.role === 2) b('Panel admina', () => show('adminBox'));
    b('Wyloguj (' + user.nickname + ')', async () => { await post('logout.php', {}); location.reload(); });
  } else b('Zaloguj / Rejestracja', () => show('authBox'));
}

function radar(box, map, items) {
  box.replaceChildren(el('img', { src: map.radar_image_url, alt: map.display_name }));
  items.forEach((l, i) => [['start', l.start_x, l.start_y], ['end', l.end_x, l.end_y]].forEach(([c, x, y]) => {
    const d = el('div', { className: 'dot ' + c, textContent: i + 1, title: l.title });
    d.style.left = x + '%'; d.style.top = y + '%'; box.append(d);
  }));
}

function card(l, { admin = false, mine = false } = {}) {
  const imgs = [l.crosshair_image_url, l.standing_image_url, l.landing_image_url].filter(u => u && !u.endsWith('black_placeholder.png'));
  const meta = [l.map_name, l.side, l.site, THROW[l.throw_type], l.author && 'autor: ' + l.author, mine && STATUS[l.status]].filter(Boolean).join(' · ');
  const c = el('article', { className: 'card' },
    el('h3', { textContent: l.title }),
    el('p', { className: 'meta', textContent: meta }),
    el('p', { textContent: l.description || '' }),
    el('div', { className: 'imgs' }, imgs.map(u => el('img', { src: u, loading: 'lazy' }))));
  if (l.video_url) c.append(el('a', { href: l.video_url, target: '_blank', rel: 'noopener noreferrer', textContent: 'Wideo' }));
  if (admin) {
    const act = a => async () => { await post('review.php', { id: l.id, action: a }); loadPending(); };
    c.append(el('div', {}, el('button', { textContent: 'Zatwierdź', onclick: act('approve') }), el('button', { textContent: 'Odrzuć', onclick: act('reject') })));
  }
  return c;
}

async function loadLineups() {
  const m = maps.find(x => x.id == $('mapSelect').value); if (!m) return;
  const ls = await api('lineups.php?map_id=' + m.id);
  radar($('radar'), m, ls);
  $('list').replaceChildren(...ls.map((l, i) => { const c = card(l); c.prepend(el('span', { className: 'num', textContent: '#' + (i + 1) })); return c; }));
  if (!ls.length) $('list').textContent = 'Brak lineupów dla tej mapy.';
}
async function loadMine() {
  const ls = await api('lineups.php?mine=1');
  $('mineList').replaceChildren(...ls.map(l => card(l, { mine: true })));
  if (!ls.length) $('mineList').textContent = 'Nic jeszcze nie dodałeś.';
}
async function loadPending() {
  const ls = await api('lineups.php?pending=1');
  $('pendingList').replaceChildren(...ls.map(l => card(l, { admin: true })));
  if (!ls.length) $('pendingList').textContent = 'Brak oczekujących zgłoszeń.';
}

function initAdd() {
  const m = maps.find(x => x.id == $('addMap').value);
  if (m) radar($('addRadar'), m, []);
  pt = { start: null, end: null };
}
$('addRadar').addEventListener('click', e => {
  const img = $('addRadar').querySelector('img'); if (!img) return;
  const r = img.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width * 100).toFixed(1), y = ((e.clientY - r.top) / r.height * 100).toFixed(1);
  pt[document.querySelector('input[name=pt]:checked').value] = [x, y];
  $('addRadar').querySelectorAll('.dot').forEach(d => d.remove());
  for (const k of ['start', 'end']) if (pt[k]) {
    const d = el('div', { className: 'dot ' + k }); d.style.left = pt[k][0] + '%'; d.style.top = pt[k][1] + '%'; $('addRadar').append(d);
  }
});

$('addForm').onsubmit = async e => {
  e.preventDefault();
  if (!pt.start || !pt.end) return msg('addMsg', 'Zaznacz na radarze punkt startu i punkt wybuchu.');
  const fd = new FormData(e.target);
  fd.set('start_x', pt.start[0]); fd.set('start_y', pt.start[1]);
  fd.set('end_x', pt.end[0]); fd.set('end_y', pt.end[1]);
  try {
    await api('add_lineup.php', { method: 'POST', body: fd });
    e.target.reset(); msg('addMsg', ''); show('mineBox');
  } catch (err) { msg('addMsg', err.message); }
};

for (const [id, path] of [['loginForm', 'login.php'], ['regForm', 'register.php']]) {
  $(id).onsubmit = async e => {
    e.preventDefault();
    try { user = (await post(path, Object.fromEntries(new FormData(e.target)))).user; renderNav(); show('viewer'); }
    catch (err) { msg('authMsg', err.message); }
  };
}

(async () => {
  const me = await api('me.php'); csrf = me.csrf; user = me.user;
  maps = await api('maps.php');
  for (const id of ['mapSelect', 'addMap']) $(id).replaceChildren(...maps.map(m => el('option', { value: m.id, textContent: m.display_name })));
  $('mapSelect').onchange = loadLineups; $('addMap').onchange = initAdd;
  renderNav(); show('viewer');
})();
