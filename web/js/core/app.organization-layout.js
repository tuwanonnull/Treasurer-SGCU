/* Layout is selected at page load; switching requires matching server rules and a reload. */
(() => {
  const config = typeof SGCU_APP_CONFIG === "object" ? SGCU_APP_CONFIG : {};
  const grouped = config.firestore?.organizationLayout === "grouped-v1";
  const paths = {
    organizationCatalog: "organizations/main/catalog",
    orgStructureMembers: "organizations/main/chartMembers",
    organizationRepresentativeApplications: "organizations/main/representativeApplications"
  };
  window.sgcuOrganizationLayout = {
    grouped: () => grouped,
    collection: key => grouped && paths[key] ? paths[key] : (config.firestore?.collections?.[key] || key),
    publicCache: () => globalThis.sgcuSystemLayout?.selected("cache") ? globalThis.sgcuSystemLayout.collection("publicCache") : grouped ? "system/cache/entries" : (config.firestore?.collections?.publicCache || "publicCache"),
    cacheKey: key => grouped ? `${key}:organizations-grouped-v1` : key
  };
})();
