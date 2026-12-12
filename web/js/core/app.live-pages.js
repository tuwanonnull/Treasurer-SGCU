// Pages use Firestore's default document ID order. Rebuild downstream listeners
// only when their exclusive boundary changes (including inserts and deletes).
window.sgcuListenPages = function (store, base, size, ready, failed, { constraints = [], serverOnly = false, loading } = {}) {
  const pages = [];
  let stopped = false;
  function trim(index) {
    for (const page of pages.splice(index)) page.stop?.();
  }
  function stop() {
    stopped = true;
    trim(0);
  }
  function listen(index, cursor) {
    const page = { after: cursor?.id };
    pages.push(page);
    const current = () => !stopped && pages[index] === page;
    function error(reason) {
      if (!current()) return;
      trim(index + 1);
      page.docs = null;
      failed(reason);
    }
    function receive(snapshot) {
      if (!current()) return;
      if (serverOnly && snapshot.metadata?.fromCache) {
        page.docs = null;
        loading?.();
        return;
      }
      page.docs = snapshot.docs;
      const last = page.docs.at(-1);
      if (page.docs.length < size) {
        trim(index + 1);
      } else if (pages[index + 1]?.after !== last.id) {
        trim(index + 1);
        loading?.();
        listen(index + 1, last);
        return;
      }
      if (pages.every(part => part.docs)) ready(pages.flatMap(part => part.docs));
    }
    try {
      const query = store.query(base, ...constraints, ...(cursor ? [store.startAfter(cursor)] : []), store.limit(size));
      page.stop = serverOnly
        ? store.onSnapshot(query, { includeMetadataChanges: true }, receive, error)
        : store.onSnapshot(query, receive, error);
    } catch (reason) {
      error(reason);
    }
  }
  listen(0);
  return stop;
};
