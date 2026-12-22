import { addGroup, cleanTitle, parseGroupUrl } from './lib.js';
import { load, update } from './store.js';

const $ = (id) => document.getElementById(id);
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const parsed = parseGroupUrl(tab?.url || '');
const existing = parsed && (await load()).groups.find((g) => g.key === parsed.key);

$('msg').textContent = existing ? `Já cadastrado: ${existing.name}`
  : parsed ? cleanTitle(tab.title) || parsed.key : 'Abra a página de um grupo para salvá-lo.';
$('save').hidden = !parsed || !!existing;
$('save').onclick = async () => {
  $('save').disabled = true;
  try {
    const g = await update((s) => addGroup(s, { url: tab.url, name: tab.title }));
    $('msg').textContent = `Salvo: ${g.name}`;
    $('save').hidden = true;
  } catch (e) { $('msg').textContent = e.message; $('save').disabled = false; }
};
$('app').onclick = () => { chrome.tabs.create({ url: chrome.runtime.getURL('app.html') }); window.close(); };
