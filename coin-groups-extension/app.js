import * as L from './lib.js';
import { load, update } from './store.js';

const $ = (id) => document.getElementById(id);
function h(tag, props = {}, ...kids) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids.flat().filter((k) => k != null));
  return el;
}
const say = (t, bad) => { $('msg').textContent = t; $('msg').className = bad ? 'bad' : 'ok'; };
const act = (fn) => async (e) => { try { await fn(e); } catch (x) { say(x.message, true); } };
const open = (url) => chrome.tabs.create({ url });
const link = (g) => h('a', { href: g.url, target: '_blank', rel: 'noopener', textContent: g.name });
const table = (heads, rows) => h('div', { className: 'scroll' }, h('table', {},
  h('thead', {}, h('tr', {}, heads.map((t) => h('th', { textContent: t })))),
  h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c) => (c instanceof HTMLTableCellElement ? c : h('td', {}, c ?? '')))))))); 
const num = (v, money) => h('td', { className: 'num', textContent: v == null ? '—' : money ? v.toFixed(2) : v });
const select = (opts, value, label, onchange) => {
  const s = h('select', { ariaLabel: label, onchange }, Object.entries(opts).map(([v, t]) => h('option', { value: v, textContent: t })));
  s.value = value;
  return s;
};

const STATUS = { found: 'Encontrado', requested: 'Entrada pedida', member: 'Membro', left: 'Descartado' };
const LINKS = { unknown: 'Conferir regras', yes: 'Permite links', no: 'Proíbe links' };
const TABS = { ronda: 'Ronda de hoje', grupos: 'Grupos', publicar: 'Publicar', resultados: 'Resultados', config: 'Configurar' };
const draft = { campaign: '', url: '', template: 'Found this one on eBay and thought some of you might like it.\n\n{link}' };
let tab = 'ronda', state, report = null;

const editGroup = (n, patch) => act(async (e) => {
  await update((s) => Object.assign(s.groups.find((g) => g.n === n), patch(e.target)));
  await render();
});
const groupTable = (groups) => table(['Grupo', 'Situação', 'Regras', 'Intervalo (dias)', 'Campaign ID próprio', 'Notas'], groups.map((g) => [
  link(g),
  select(STATUS, g.status, 'Situação', editGroup(g.n, (t) => ({ status: t.value }))),
  select(LINKS, g.links, 'Regras', editGroup(g.n, (t) => ({ links: t.value }))),
  h('input', { type: 'number', min: 1, value: g.intervalDays, ariaLabel: 'Intervalo em dias', onchange: editGroup(g.n, (t) => ({ intervalDays: Math.max(1, +t.value || 7) })) }),
  h('input', { value: g.campid, placeholder: 'opcional', ariaLabel: 'Campaign ID próprio', onchange: editGroup(g.n, (t) => {
    const v = t.value.trim();
    if (v && !L.validCampid(v)) throw new Error('O Campaign ID tem 10 dígitos.');
    return { campid: v };
  }) }),
  h('input', { value: g.notes, ariaLabel: 'Notas', onchange: editGroup(g.n, (t) => ({ notes: t.value })) }),
]));

const views = {
  ronda() {
    const todo = state.groups.filter((g) => ['found', 'requested'].includes(g.status) || (g.status === 'member' && g.links === 'unknown'));
    return [
      h('h2', { textContent: '1. Buscar grupos novos' }),
      h('div', { className: 'row' }, L.keywordsForDay(state.settings.keywords).map((k) => h('button', { textContent: k, onclick: () => open(L.searchUrl(k)) }))),
      h('p', { className: 'mut', textContent: 'Entre no grupo que interessar, leia as regras, peça entrada e salve pelo ícone da extensão.' }),
      h('h2', { textContent: `2. Pendentes (${todo.length})` }),
      todo.length ? groupTable(todo) : h('p', { className: 'mut', textContent: 'Nada pendente.' }),
    ];
  },
  grupos: () => [state.groups.length ? groupTable(state.groups) : h('p', { className: 'mut', textContent: 'Nenhum grupo salvo ainda.' })],
  publicar() {
    const pending = state.posts.filter((p) => p.status === 'opened');
    const close = (n, ok) => act(async () => {
      await update((s) => {
        if (ok) Object.assign(s.posts.find((p) => p.n === n), { status: 'posted', postedAt: Date.now() });
        else s.posts = s.posts.filter((p) => p.n !== n);
      });
      await render();
    });
    const field = (key, tag, label, props) => h('label', {}, label, h(tag, { value: draft[key], oninput: (e) => { draft[key] = e.target.value; }, ...props }));
    const groups = state.groups.filter((g) => g.status === 'member');
    return [
      pending.length ? h('h2', { textContent: 'Você publicou?' }) : null,
      pending.length ? table(['Grupo', 'Campanha', 'Custom ID', ''], pending.map((p) => [
        state.groups.find((g) => g.n === p.groupN).name, p.campaign, p.customid,
        h('div', { className: 'row' },
          h('button', { className: 'main', textContent: 'Publiquei', onclick: close(p.n, true) }),
          h('button', { textContent: 'Copiar de novo', onclick: act(async () => { await navigator.clipboard.writeText(p.text); say('Texto copiado.'); }) }),
          h('button', { textContent: 'Não publiquei', onclick: close(p.n, false) })),
      ])) : null,
      h('h2', { textContent: 'Campanha' }),
      h('div', { className: 'grid' }, field('campaign', 'input', 'Nome da campanha', { placeholder: 'morgan-dezembro' }), field('url', 'input', 'Link da eBay', { placeholder: 'https://www.ebay.com/itm/...' })),
      field('template', 'textarea', 'Texto ({link} e {grupo} são trocados; #ad entra no início)', { rows: 5 }),
      h('h2', { textContent: `Grupos (${L.postedToday(state)} de ${state.settings.dailyCap} posts hoje)` }),
      groups.length ? table(['Grupo', 'Notas', ''], groups.map((g) => {
        const why = L.blockReason(state, g);
        return [link(g), g.notes, why || h('button', { className: 'main', textContent: 'Copiar texto e abrir grupo', onclick: act(async () => {
          const p = await update((s) => L.openPost(s, { groupN: g.n, ...draft }));
          await navigator.clipboard.writeText(p.text);
          await render();
          say(`Texto copiado com ${p.customid}. Cole no grupo, publique e confirme aqui.`);
          await open(g.url);
        }) })];
      })) : h('p', { className: 'mut', textContent: 'Marque como "Membro" os grupos que já aceitaram você.' }),
    ];
  },
  resultados() {
    const cls = { continuar: 'ok', parar: 'bad' };
    const rank = (by, title) => {
      const rows = L.ranking(state, by);
      return [h('h2', { textContent: title }), rows.length ? table(['Nome', 'Posts', 'Cliques', 'Ganhos', 'Ganho por post', 'Veredito'],
        rows.map((r) => [r.name, num(r.posts), num(r.clicks), num(r.earnings, true), num(r.perPost, true), h('span', { className: cls[r.verdict] || 'mut', textContent: r.verdict })]))
        : h('p', { className: 'mut', textContent: 'Sem posts confirmados.' })];
    };
    const mapping = report && (() => {
      const opts = { '-1': '— não tem —', ...Object.fromEntries(report.headers.map((t, i) => [i, t || `Coluna ${i + 1}`])) };
      const pick = (k, label) => h('label', {}, label, select(opts, String(report.cols[k]), label, (e) => { report.cols[k] = +e.target.value; }));
      return [h('div', { className: 'grid' }, pick('custom', 'Custom ID'), pick('clicks', 'Cliques'), pick('earnings', 'Ganhos')),
        h('button', { className: 'main', textContent: 'Importar', onclick: act(async () => {
          const sum = await update((s) => { const x = L.summarizeReport(report, report.cols, s); L.applyReport(s, x); return x; });
          report = null;
          await render();
          say(`${sum.matched} linha(s) importada(s), ${sum.ignored} de outras origens ignorada(s).`);
        }) })];
    })();
    return [
      h('h2', { textContent: 'Importar relatório da EPN (CSV)' }),
      h('p', { className: 'mut', textContent: 'Exporte sempre o período completo: cada importação substitui a anterior.' }),
      h('input', { type: 'file', accept: '.csv,text/csv', ariaLabel: 'Relatório CSV', onchange: act(async (e) => {
        report = L.inspectReport(await e.target.files[0].text());
        await render();
        say('Confira as colunas e importe.');
      }) }),
      ...(mapping || []), ...rank('group', 'Por grupo'), ...rank('campaign', 'Por campanha'),
    ];
  },
  config() {
    const s = state.settings;
    const f = (id, label, props) => h('label', {}, label, h('input', { id, value: s[id], ...props }));
    return [
      h('div', { className: 'grid' }, f('campid', 'Campaign ID da EPN (10 dígitos)', { inputMode: 'numeric' }),
        f('hour', 'Hora do lembrete (0–23)', { type: 'number', min: 0, max: 23 }),
        f('dailyCap', 'Máximo de posts por dia', { type: 'number', min: 1 }),
        f('minPosts', 'Posts sem ganho até "parar"', { type: 'number', min: 1 })),
      h('label', {}, 'Buscas (uma por linha; 3 por dia, em rodízio)', h('textarea', { id: 'keywords', rows: 10, value: s.keywords.join('\n') })),
      h('div', { className: 'row' },
        h('button', { className: 'main', textContent: 'Salvar', onclick: act(async () => {
          const campid = $('campid').value.trim();
          if (campid && !L.validCampid(campid)) throw new Error('O Campaign ID tem 10 dígitos.');
          const int = (id, min, max) => {
            const v = Number($(id).value);
            if ($(id).value === '' || !Number.isInteger(v) || v < min || v > max) throw new Error('Confira os números da configuração.');
            return v;
          };
          const settings = { campid, hour: int('hour', 0, 23), dailyCap: int('dailyCap', 1, 1000), minPosts: int('minPosts', 1, 1000),
            keywords: $('keywords').value.split('\n').map((k) => k.trim()).filter(Boolean) };
          await update((st) => { st.settings = settings; });
          await render();
          say('Salvo.');
        }) }),
        h('button', { textContent: 'Baixar backup', onclick: () => {
          const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
          h('a', { href: url, download: `coin-groups-${L.localDay()}.json` }).click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        } }),
        h('label', { className: 'btn' }, 'Restaurar backup', h('input', { type: 'file', accept: '.json', hidden: true, onchange: act(async (e) => {
          const data = JSON.parse(await e.target.files[0].text());
          if (!Array.isArray(data.groups) || !Array.isArray(data.posts)) throw new Error('Arquivo de backup inválido.');
          if (!confirm('Substituir todos os dados atuais pelos do backup?')) return;
          await update((st) => { Object.assign(st, L.withDefaults(data)); });
          await render();
          say('Backup restaurado.');
        }) }))),
    ];
  },
};

async function render() {
  state = await load();
  $('nav').replaceChildren(...Object.entries(TABS).map(([k, t]) => {
    const b = h('button', { textContent: t, onclick: () => { tab = k; say(''); render(); } });
    if (k === tab) b.setAttribute('aria-current', 'page');
    return b;
  }));
  $('view').replaceChildren(...views[tab]().filter((x) => x != null));
}

// Grupo salvo pelo popup aparece aqui ao voltar para o painel.
window.addEventListener('focus', () => { if (['ronda', 'grupos'].includes(tab) && !$('view').contains(document.activeElement)) render(); });
chrome.action.setBadgeText({ text: '' });
render();
