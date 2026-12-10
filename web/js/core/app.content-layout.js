/* Default remains legacy. A cutover requires matching rules/backend and a reload. */
(function () {
  const config = () => typeof SGCU_APP_CONFIG === "object" ? SGCU_APP_CONFIG : {};
  const grouped = () => config().firestore?.contentLayout === "grouped-v1";
  const paths = { newsItems: "content/main/news", downloadDocuments: "content/main/documents", publicCache: "system/cache/entries" };
  window.sgcuContentLayout = {
    grouped,
    collection: (key) => key === "publicCache" && globalThis.sgcuSystemLayout?.selected("cache") ? globalThis.sgcuSystemLayout.collection(key) : grouped() ? paths[key] : (config().firestore?.collections?.[key] || key),
    cacheKey: (key) => grouped() ? `${key}:content-grouped-v1` : key
  };
})();
