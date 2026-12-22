import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../lib.js';

const C = '5338000000';
const setup = () => {
  const s = L.withDefaults({ settings: { campid: C } });
  for (const k of ['aaa', 'bbb']) Object.assign(L.addGroup(s, { url: `https://www.facebook.com/groups/${k}/posts/1`, name: `(3) ${k} | Facebook` }), { status: 'member', links: 'yes' });
  return s;
};
const post = (s, groupN, now = Date.now()) => {
  const p = L.openPost(s, { groupN, campaign: 'dez', url: 'https://www.ebay.com/itm/123456789012', template: 'Hi {link}' }, now);
  return Object.assign(p, { status: 'posted', postedAt: now });
};

test('grupo: URL, título, duplicado', () => {
  const s = setup();
  assert.equal(s.groups[0].name, 'aaa');
  assert.throws(() => L.addGroup(s, { url: 'https://m.facebook.com/groups/AAA', name: '' }), /já está/);
  for (const u of ['https://www.facebook.com/groups/feed/', 'https://evilfacebook.com/groups/x', 'https://www.facebook.com/x', ''])
    assert.equal(L.parseGroupUrl(u), null);
});

test('link: troca tracking alheio, mantém variação e busca', () => {
  const u = new URL(L.trackedLink('https://www.ebay.com/itm/Morgan-Dollar/123456789012?campid=999&var=5&_trk=x', C, 'g0001p00001'));
  assert.equal(u.pathname, '/itm/123456789012');
  assert.deepEqual(Object.fromEntries(u.searchParams), { var: '5', mkevt: '1', mkcid: '1', mkrid: '711-53200-19255-0', siteid: '0', campid: C, toolid: '10001', customid: 'g0001p00001' });
  assert.match(L.trackedLink('https://www.ebay.co.uk/sch/i.html?_nkw=coin', C, 'a'), /_nkw=coin.*710-53481-19255-0/);
  for (const bad of ['https://ebay.us/abc', 'https://ebay.com.evil.com/itm/1', 'x']) assert.throws(() => L.trackedLink(bad, C, 'a'));
  assert.throws(() => L.trackedLink('https://www.ebay.com/', '12', 'a'), /Campaign ID/);
});

test('post: id único por grupo, #ad uma vez só, intervalo e limite', () => {
  const s = setup();
  const a = post(s, 1), b = post(s, 2);
  assert.equal(a.customid, 'g0001p00001');
  assert.equal(b.customid, 'g0002p00002');
  assert.match(a.text, /^#ad Hi https/);
  assert.equal(L.buildText('#ad oi', 'L', ''), '#ad oi\n\nL');
  assert.match(L.blockReason(s, s.groups[0]), /Aguardar 7/);
  assert.equal(L.blockReason(s, s.groups[0], Date.now() + 8 * 864e5), '');
  s.settings.dailyCap = 2; s.groups[0].intervalDays = 0;
  assert.match(L.blockReason(s, s.groups[0]), /Limite/);
  s.groups[0].links = 'unknown';
  assert.throws(() => post(s, 1), /Regras/);
});

test('números', () => {
  for (const [t, n] of [['$1,234.56', 1234.56], ['1.234,56', 1234.56], ['1,234', 1234], ['0,123', 0.123], ['(2.50)', -2.5], ['-3', -3], ['', 0]])
    assert.equal(L.toNumber(t), n);
});

test('relatório: preâmbulo, estorno, reimportar não soma, veredito', () => {
  const s = setup();
  const old = Date.now() - 40 * 864e5;
  for (let i = 0; i < 3; i++) { post(s, 1, old + i * 8 * 864e5); post(s, 2, old + i * 8 * 864e5); }
  const r = L.inspectReport('\uFEFFTransaction Detail\nClick Timestamp,"Custom ID",Earnings\nx,g0001p00001,"$1,000.50"\nx,g0001p00001,-0.50\nx,outro,9\n');
  assert.deepEqual(r.cols, { custom: 1, clicks: -1, earnings: 2 });
  for (let i = 0; i < 2; i++) { const sum = L.summarizeReport(r, r.cols, s); assert.equal(sum.ignored, 1); L.applyReport(s, sum); }
  const [x, y] = L.ranking(s);
  assert.deepEqual([x.name, x.earnings, x.clicks, x.verdict], ['aaa', 1000, null, 'continuar']);
  assert.deepEqual([y.name, y.earnings, y.verdict], ['bbb', 0, 'parar']);
  assert.throws(() => L.applyReport(s, L.summarizeReport(L.inspectReport('Custom ID,Clicks\nzzz,1'), { custom: 0, clicks: 1, earnings: -1 }, s)), /Nenhuma linha/);
});

test('ronda: rodízio cobre todas as buscas', () => {
  const k = L.DEFAULTS.settings.keywords, seen = new Set();
  for (let d = 0; d < 10; d++) L.keywordsForDay(k, new Date(2026, 0, 1 + d, 12).getTime()).forEach((x) => seen.add(x));
  assert.equal(seen.size, k.length);
});
