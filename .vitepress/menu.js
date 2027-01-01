// The menus are the largest part of the data that every page loads. The
// config holds each menu once, in English, and the labels of each other
// language as a list. The theme builds the menus of VitePress from them.

// menuLabels returns every text of the menus once, in a fixed order.
export function menuLabels({ nav, menus }) {
  const texts = ({ text, items = [] }) => [text, ...items.flatMap(texts)];
  return [...new Set([...nav, ...menus.flat()].flatMap(texts))];
}

// expandMenus returns the site data with the tabs and the side menus of every
// language.
export function expandMenus(site) {
  const { menu, ...themeConfig } = site.themeConfig;
  if (!menu) return site;
  const english = menuLabels(menu);
  const locales = Object.entries(site.locales).map(([code, locale]) => {
    if (!locale.themeConfig?.labels) return [code, locale];
    const { labels, ownTab, ...rest } = locale.themeConfig;
    const translated = new Map(english.map((text, index) => [text, labels[index] ?? text]));
    return [code, { ...locale, themeConfig: { ...rest, ...localMenu(code, menu, translated, ownTab) } }];
  });
  return {
    ...site,
    themeConfig: { ...themeConfig, nav: menu.nav, sidebar: sidebarOf(menu.keys, menu.menus) },
    locales: Object.fromEntries(locales),
  };
}

const sidebarOf = (keys, menus, prefix = "") =>
  Object.fromEntries(keys.map(([key, menu]) => [prefix + key, menus[menu]]));

function localMenu(code, { nav, menus, keys }, labels, ownTab) {
  const local = (item) => ({
    ...item,
    text: labels.get(item.text),
    ...(item.link?.startsWith("/") && { link: `/${code}${item.link}` }),
    ...(item.items && { items: item.items.map(local) }),
  });
  return {
    nav: [
      ...nav.map((tab) => ({
        ...local(tab),
        // The pages of the own tab are in no other tab.
        activeMatch: `^(?!${ownTab?.link ?? " "})(?:${tab.activeMatch.replaceAll("^/", `^/${code}/`)})`,
      })),
      ...(ownTab ? [{ text: ownTab.text, link: ownTab.link, activeMatch: `^${ownTab.link}` }] : []),
    ],
    sidebar: {
      ...(ownTab && { [ownTab.link]: [{ text: ownTab.text, items: ownTab.items }] }),
      ...sidebarOf(keys, menus.map((menu) => menu.map(local)), `/${code}`),
    },
  };
}
