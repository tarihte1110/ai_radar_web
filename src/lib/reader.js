// Runs in the browser and in Astro: no node imports here.

// Built from source data, never from model text. The pattern keeps shell characters out.
export function tryCommand({ source, url }) {
  if (source !== 'Hugging Face Trending') return null;
  const m = /^https:\/\/huggingface\.co\/([\w.-]+\/[\w.-]+)$/.exec(url);
  return m ? `hf download ${m[1]}` : null;
}

export function createStore(storage, key) {
  let data = new Map();
  try { data = new Map(JSON.parse(storage.getItem(key) ?? '[]')); } catch { /* unreadable: start empty */ }
  const persist = () => { try { storage.setItem(key, JSON.stringify([...data])); } catch { /* private mode or full: keep in memory */ } };
  return {
    has: (k) => data.has(k),
    entries: () => [...data],
    set(k, v = 1) { data.set(k, v); persist(); },
    delete(k) { data.delete(k); persist(); },
    toggle(k, v = 1) { const on = !data.has(k); on ? data.set(k, v) : data.delete(k); persist(); return on; },
  };
}
