// Lógica pura, sem APIs do Chrome (testada em test/lib.test.mjs).

export const DEFAULTS = {
  settings: {
    campid: '', hour: 9, dailyCap: 5, minPosts: 3,
    keywords: ['coin collectors', 'coin collecting', 'numismatics', 'silver dollars', 'morgan dollars',
      'ancient coins', 'world coins', 'gold coins', 'error coins', 'US coins buy sell trade'],
  },
  groups: [], posts: [], reports: {}, groupSeq: 0, postSeq: 0, lastReminder: '',
};

export const withDefaults = (s = {}) => {
  const d = structuredClone(DEFAULTS);
  return { ...d, ...s, settings: { ...d.settings, ...s.settings } };
};

const DAY = 864e5;
export const localDay = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ---------- Facebook ----------
const RESERVED = new Set(['feed', 'discover', 'joins', 'search', 'create', 'browse', 'category', 'notifications']);

export function parseGroupUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' || !/(^|\.)facebook\.com$/.test(u.hostname)) return null;
  const m = u.pathname.match(/^\/groups\/([\w.-]+)/);
  if (!m || RESERVED.has(m[1].toLowerCase())) return null;
  return { key: m[1].toLowerCase(), url: `https://www.facebook.com/groups/${m[1]}/` };
}

export const cleanTitle = (t = '') =>
  t.replace(/^\(\d+\+?\)\s*/, '').replace(/\s*\|\s*Facebook\s*$/i, '').trim();

export const searchUrl = (q) => `https://www.facebook.com/search/groups/?q=${encodeURIComponent(q)}`;

export function keywordsForDay(keywords, t = Date.now(), n = 3) {
  if (keywords.length <= n) return [...keywords];
  const d = new Date(t);
  const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
  return Array.from({ length: n }, (_, i) => keywords[(day * n + i) % keywords.length]);
}

export function addGroup(state, { url, name }) {
  const p = parseGroupUrl(url);
  if (!p) throw new Error('Isso não é a página de um grupo do Facebook.');
  if (state.groups.some((g) => g.key === p.key)) throw new Error('Este grupo já está cadastrado.');
  const group = {
    n: ++state.groupSeq, key: p.key, url: p.url, name: cleanTitle(name) || p.key,
    status: 'found', links: 'unknown', intervalDays: 7, campid: '', notes: '', addedAt: Date.now(),
  };
  state.groups.push(group);
  return group;
}

// ---------- eBay Partner Network ----------
// host -> [mkrid, siteid]
const SITES = {
  'ebay.com': ['711-53200-19255-0', '0'],
  'ebay.co.uk': ['710-53481-19255-0', '3'],
  'ebay.ca': ['706-53473-19255-0', '2'],
  'ebay.com.au': ['705-53470-19255-0', '15'],
  'ebay.de': ['707-53477-19255-0', '77'],
  'ebay.fr': ['709-53476-19255-0', '71'],
  'ebay.it': ['724-53478-19255-0', '101'],
  'ebay.es': ['1185-53479-19255-0', '186'],
};
const TRACKING = ['mkevt', 'mkcid', 'mkrid', 'siteid', 'campid', 'toolid', 'customid'];

export const validCampid = (c) => /^\d{10}$/.test(c);

// Só letras e números: g<grupo>p<post>
export const customId = (groupN, postN) =>
  `g${String(groupN).padStart(4, '0')}p${String(postN).padStart(5, '0')}`;

export function trackedLink(raw, campid, customid) {
  let u;
  try { u = new URL(raw.trim()); } catch { throw new Error('Link da eBay inválido.'); }
  const site = SITES[u.hostname.replace(/^www\./, '')];
  if (u.protocol !== 'https:' || !site) {
    throw new Error('Use o link completo da eBay (https://www.ebay.com/...), não o encurtado.');
  }
  if (!validCampid(campid)) throw new Error('Configure o Campaign ID da EPN (10 dígitos).');
  const item = u.pathname.match(/\/itm\/(?:[^/]+\/)?(\d{9,})/);
  const out = new URL(item ? `/itm/${item[1]}` : u.pathname, u.origin);
  if (item) {
    if (u.searchParams.has('var')) out.searchParams.set('var', u.searchParams.get('var'));
  } else {
    u.searchParams.forEach((v, k) => { if (!TRACKING.includes(k)) out.searchParams.append(k, v); });
  }
  const p = { mkevt: '1', mkcid: '1', mkrid: site[0], siteid: site[1], campid, toolid: '10001', customid };
  for (const [k, v] of Object.entries(p)) out.searchParams.set(k, v);
  return out.href;
}

// ---------- Posts ----------
export const postedToday = (state, now = Date.now()) =>
  state.posts.filter((p) => p.status === 'posted' && localDay(p.postedAt) === localDay(now)).length;

// Motivo para não publicar no grupo agora, ou '' se estiver liberado.
export function blockReason(state, g, now = Date.now()) {
  if (g.status !== 'member') return 'Ainda não é membro';
  if (g.links === 'no') return 'Regras proíbem links';
  if (g.links !== 'yes') return 'Regras não conferidas';
  if (state.posts.some((p) => p.groupN === g.n && p.status === 'opened')) return 'Post aberto, falta confirmar';
  const last = Math.max(0, ...state.posts.filter((p) => p.groupN === g.n && p.status === 'posted').map((p) => p.postedAt));
  const wait = Math.ceil((last + g.intervalDays * DAY - now) / DAY);
  if (last && wait > 0) return `Aguardar ${wait} dia(s)`;
  if (postedToday(state, now) >= state.settings.dailyCap) return 'Limite diário atingido';
  return '';
}

const DISCLOSED = /^\s*#(ad|advertisement|sponsored)\b/i;

export function buildText(template, link, groupName) {
  let t = template.replaceAll('{grupo}', () => groupName);
  t = t.includes('{link}') ? t.replaceAll('{link}', () => link) : `${t.trimEnd()}\n\n${link}`;
  return DISCLOSED.test(t) ? t : `#ad ${t.trimStart()}`;
}

export function openPost(state, { groupN, campaign, url, template }, now = Date.now()) {
  const g = state.groups.find((x) => x.n === groupN);
  if (!g) throw new Error('Grupo não encontrado.');
  const why = blockReason(state, g, now);
  if (why) throw new Error(why);
  if (!campaign.trim()) throw new Error('Dê um nome à campanha.');
  const id = customId(g.n, state.postSeq + 1);
  const link = trackedLink(url, g.campid || state.settings.campid, id);
  const post = {
    n: ++state.postSeq, groupN, customid: id, campaign: campaign.trim(), url: link,
    text: buildText(template, link, g.name), status: 'opened', openedAt: now,
  };
  state.posts.push(post);
  return post;
}

// ---------- Relatórios ----------
export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const head = text.slice(0, 5000);
  const delim = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else q = false;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}

export function toNumber(s = '') {
  const neg = /^\s*\(.*\)\s*$|-/.test(s);
  let t = s.replace(/[^\d.,]/g, '');
  const dot = t.lastIndexOf('.'), comma = t.lastIndexOf(',');
  if (dot >= 0 && comma >= 0) t = comma > dot ? t.replaceAll('.', '').replace(',', '.') : t.replaceAll(',', '');
  else if (comma >= 0) t = /^[1-9]\d{0,2}(,\d{3})+$/.test(t) ? t.replaceAll(',', '') : t.replace(',', '.');
  const n = parseFloat(t) || 0;
  return neg ? -n : n;
}

const COLS = {
  custom: /^(custom|sub) ?id/,
  clicks: /^(total )?clicks?$/,
  earnings: /^(total |net |your )?(earnings?|commissions?|payout)\b/,
};
const norm = (h) => h.toLowerCase().replace(/[_-]+/g, ' ').trim();

// Acha o cabeçalho (o arquivo pode ter linhas de título antes) e sugere as colunas.
export function inspectReport(text) {
  const rows = parseCsv(text);
  const at = Math.max(0, rows.slice(0, 20).findIndex((r) => r.some((c) => COLS.custom.test(norm(c)))));
  const headers = rows[at] || [];
  const cols = Object.fromEntries(Object.entries(COLS).map(([k, re]) => [k, headers.findIndex((h) => re.test(norm(h)))]));
  return { headers, cols, rows: rows.slice(at + 1) };
}

export function summarizeReport({ rows }, cols, state) {
  if (cols.custom < 0) throw new Error('Escolha a coluna do Custom ID.');
  if (cols.clicks < 0 && cols.earnings < 0) throw new Error('Escolha a coluna de cliques ou a de ganhos.');
  const known = new Set(state.posts.map((p) => p.customid));
  const byId = {};
  let matched = 0;
  for (const r of rows) {
    const id = (r[cols.custom] || '').toLowerCase();
    if (!known.has(id)) continue;
    matched++;
    const x = (byId[id] ||= { clicks: 0, earnings: 0 });
    if (cols.clicks >= 0) x.clicks += toNumber(r[cols.clicks]);
    if (cols.earnings >= 0) x.earnings += toNumber(r[cols.earnings]);
  }
  return { byId, matched, ignored: rows.length - matched, hasClicks: cols.clicks >= 0, hasEarnings: cols.earnings >= 0 };
}

// Cliques e ganhos guardam cada um o último relatório, então reimportar substitui em vez de somar.
export function applyReport(state, sum, now = Date.now()) {
  if (!sum.matched) throw new Error('Nenhuma linha tem um Custom ID gerado por esta extensão. Nada foi importado.');
  for (const m of ['clicks', 'earnings']) {
    if (!sum[m === 'clicks' ? 'hasClicks' : 'hasEarnings']) continue;
    state.reports[m] = { at: now, byId: Object.fromEntries(Object.entries(sum.byId).map(([k, v]) => [k, v[m]])) };
  }
}

export function ranking(state, by = 'group') {
  const { clicks, earnings } = state.reports;
  const map = new Map();
  for (const p of state.posts) {
    if (p.status !== 'posted') continue;
    const key = by === 'group' ? p.groupN : p.campaign;
    if (!map.has(key)) map.set(key, { key, posts: 0, measured: 0, clicks: 0, earnings: 0 });
    const r = map.get(key);
    r.posts++;
    if (earnings && p.postedAt <= earnings.at) r.measured++;
    r.clicks += clicks?.byId[p.customid] || 0;
    r.earnings += earnings?.byId[p.customid] || 0;
  }
  return [...map.values()].map((r) => ({
    ...r,
    name: by === 'group' ? state.groups.find((g) => g.n === r.key)?.name ?? `Grupo ${r.key}` : r.key,
    clicks: clicks ? r.clicks : null,
    earnings: earnings ? r.earnings : null,
    perPost: earnings && r.measured ? r.earnings / r.measured : null,
    verdict: !earnings ? 'sem relatório' : r.earnings > 0 ? 'continuar'
      : r.measured >= state.settings.minPosts ? 'parar' : 'testando',
  })).sort((a, b) => (b.perPost ?? -Infinity) - (a.perPost ?? -Infinity) || (b.clicks ?? 0) - (a.clicks ?? 0) || b.posts - a.posts);
}
