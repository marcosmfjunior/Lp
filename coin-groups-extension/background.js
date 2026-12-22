import { localDay } from './lib.js';
import { load, update } from './store.js';

const openApp = () => chrome.tabs.create({ url: chrome.runtime.getURL('app.html') });

async function remind() {
  const s = await load();
  const today = localDay();
  if (new Date().getHours() < s.settings.hour || s.lastReminder === today) return;
  await update((st) => { st.lastReminder = today; });
  await chrome.action.setBadgeText({ text: '1' });
  await chrome.notifications.create('ronda', {
    type: 'basic', iconUrl: 'icon.png', title: 'Ronda de grupos de moedas',
    message: 'Buscas de hoje prontas. Clique para abrir.',
  });
}

const start = async () => {
  await chrome.alarms.create('ronda', { periodInMinutes: 30 });
  await remind();
};
chrome.runtime.onInstalled.addListener(start);
chrome.runtime.onStartup.addListener(start);
chrome.alarms.onAlarm.addListener(remind);
chrome.notifications.onClicked.addListener((id) => { chrome.notifications.clear(id); openApp(); });
