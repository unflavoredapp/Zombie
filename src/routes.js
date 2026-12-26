export function siteMount() {
  const path = location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/studio" || path.startsWith("/studio/")) return "studio";
  if (path === "/ztranded" || path.startsWith("/ztranded/")) return "ztranded";
  if (path === "/zombie" || path.startsWith("/zombie/")) return "ztranded";
  return "root";
}

export function mountBase() {
  const mount = siteMount();
  if (mount === "studio") return "/studio/";
  if (mount === "ztranded") return "/ztranded/";
  return "./";
}

export function assetUrl(path) {
  const clean = String(path || "").replace(/^\.\//, "").replace(/^\//, "");
  const base = mountBase();
  if (base === "./") return `./${clean}`;
  return `${base}${clean}`;
}

export function isStudioMount() {
  return siteMount() === "studio";
}
