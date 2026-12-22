import { withDefaults } from './lib.js';

export const load = async () => withDefaults((await chrome.storage.local.get('state')).state);

// Lock entre popup, painel e service worker, para nenhum sobrescrever o outro.
export const update = (fn) => navigator.locks.request('state', async () => {
  const state = await load();
  const result = fn(state);
  await chrome.storage.local.set({ state });
  return result;
});
