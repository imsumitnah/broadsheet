// Saves articles in this browser. Replace this file to use an online database.
function openStore() {
  const KEY = 'broadsheet-articles';
  let listener = null;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const emit = () => listener && listener({
    docs: Object.entries(load()).map(([id, data]) => ({ id, data: () => data }))
  });
  const change = (fn) => {
    const all = load();
    fn(all);
    localStorage.setItem(KEY, JSON.stringify(all));
    emit();
  };
  addEventListener('storage', emit);
  return {
    doc(path) {
      const id = path.split('/')[1];
      return {
        set: async (data) => change((all) => { all[id] = data; }),
        delete: async () => change((all) => { delete all[id]; })
      };
    },
    collection() {
      return { onSnapshot(next) { listener = next; setTimeout(emit); } };
    }
  };
}
