/**
 * Sync Mintlify navigation in docs.json from the English tree.
 *
 * Mirrors EN tab structure and page paths for each configured language,
 * prefixing paths with the language directory (e.g. ko/installation/foo).
 * Preserves localized tab/group labels when subtrees overlap.
 * Nav label translation is opt-in (translateLabels: true); default is path-only sync.
 */

import { readFileSync, readdirSync, writeFileSync } from "fs";
import { join } from "path";
import { REPO_ROOT, loadI18nConfig } from "./i18n-config.mjs";
import {
  translateNavLabels,
  collectAllNavLabelsFromEn,
  lookupNavLabel,
  shouldPreserveNavLabel,
} from "./nav-label-translate.mjs";

/**
 * Collect en label → existing locale title by pairing tabs the same way as
 * sync (overlap / OpenAPI-source, then positional fallback). Index-aligned
 * walks break once a middle empty tab is omitted from the synced tree.
 * @param {object} enEntry
 * @param {object} syncedEntry
 * @param {string[]} [langDirs]
 * @returns {Map<string, string>}
 */
export function collectExistingNavLabelMap(enEntry, syncedEntry, langDirs = []) {
  /** @type {Map<string, string>} */
  const map = new Map();
  const enTabs = enEntry.tabs ?? [];
  const syncedTabs = syncedEntry.tabs ?? [];
  const paired = pairEnglishTabs(enTabs, syncedTabs, langDirs);
  for (let i = 0; i < enTabs.length; i++) {
    const idx = paired[i];
    if (idx >= 0) collectExistingTabLabels(enTabs[i], syncedTabs[idx], map);
  }
  return map;
}

/** @param {object | undefined} enTab @param {object | undefined} syncedTab @param {Map<string, string>} map */
function collectExistingTabLabels(enTab, syncedTab, map) {
  if (!enTab || !syncedTab) return;
  if (enTab.tab && syncedTab.tab) map.set(enTab.tab, syncedTab.tab);
  if (enTab.pages && syncedTab.pages) {
    collectExistingPageLabels(enTab.pages, syncedTab.pages, map);
  }
}

/** @param {unknown[]} enPages @param {unknown[]} syncedPages @param {Map<string, string>} map */
function collectExistingPageLabels(enPages, syncedPages, map) {
  if (!Array.isArray(enPages) || !Array.isArray(syncedPages)) return;
  for (let i = 0; i < enPages.length; i++) {
    const en = enPages[i];
    const synced = syncedPages[i];
    if (typeof en === "string" || typeof synced === "string") continue;
    if (en?.group && synced?.group) map.set(en.group, synced.group);
    if (en?.pages && synced?.pages) {
      collectExistingPageLabels(en.pages, synced.pages, map);
    }
  }
}

/** @param {Map<string, string>} existingMap @param {string} enLabel */
function isAlreadyLocalized(existingMap, enLabel) {
  const existing = existingMap.get(enLabel);
  return Boolean(existing && existing !== enLabel);
}

export const DOCS_JSON_PATH = join(REPO_ROOT, "docs.json");

/**
 * An OpenAPI tab lists operations ("GET /nodes") in `pages` instead of file
 * paths. They are not on disk, so the prune step used to delete them from every
 * non-English nav and the Registry API reference lost its operation list on the
 * next sync.
 */
export const OPENAPI_OPERATION_RE = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) \//;

/**
 * Resolve a nav page path to the on-disk path (case-correct). Returns null if missing.
 * @param {string} pagePath
 */
export function resolvePagePathOnDisk(pagePath) {
  const parts = pagePath.split("/");
  let dir = REPO_ROOT;
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i];
    const isLast = i === parts.length - 1;
    let entries;
    try {
      entries = readdirSync(dir);
    } catch {
      return null;
    }
    const want = isLast ? `${seg}.mdx` : seg;
    const match = entries.find((e) => e.toLowerCase() === want.toLowerCase());
    if (!match) return null;
    if (isLast) {
      return join(...parts.slice(0, -1), match.replace(/\.mdx$/i, ""))
        .replace(/\\/g, "/")
        .replace(/^\.\//, "");
    }
    dir = join(dir, match);
  }
  return pagePath;
}

/**
 * Fix page path casing and optionally drop paths with no MDX on disk.
 * Removes groups that become empty after pruning.
 * @param {unknown} nodes
 * @param {{ pruneMissing?: boolean }} [options]
 */
export function normalizeNavTree(nodes, options = {}) {
  const { pruneMissing = false } = options;
  if (!Array.isArray(nodes)) return [];

  /** @type {unknown[]} */
  const out = [];
  for (const node of nodes) {
    if (typeof node === "string") {
      if (OPENAPI_OPERATION_RE.test(node)) {
        out.push(node);
        continue;
      }
      const resolved = resolvePagePathOnDisk(node);
      if (!resolved) {
        if (!pruneMissing) out.push(node);
        continue;
      }
      out.push(resolved);
      continue;
    }
    if (node && typeof node === "object" && Array.isArray(node.pages)) {
      const pages = normalizeNavTree(node.pages, options);
      if (pages.length === 0 && pruneMissing && node.openapi == null) continue;
      const next = { ...node, pages };
      // Group `root` is the page a sidebar title click opens. Resolve it like
      // any other page path; if the localized file is missing and we are
      // pruning, drop `root` rather than leave a 404 (or English) target.
      if (typeof node.root === "string" && !OPENAPI_OPERATION_RE.test(node.root)) {
        const resolved = resolvePagePathOnDisk(node.root);
        if (resolved) {
          next.root = resolved;
        } else if (pruneMissing) {
          delete next.root;
        }
      }
      out.push(next);
      continue;
    }
    // OpenAPI-only groups have `openapi` and no `pages`; dropping them
    // removes the API reference from the sidebar.
    if (node && typeof node === "object" && node.openapi != null) {
      out.push(node);
    }
  }
  return out;
}

/** @param {string} path @param {string[]} langDirs */
export function hasLangDirPrefix(path, langDirs) {
  return langDirs.some((dir) => path === dir || path.startsWith(`${dir}/`));
}

/** @param {string} path @param {string[]} langDirs */
export function toEnRelativePath(path, langDirs) {
  for (const dir of [...langDirs].sort((a, b) => b.length - a.length)) {
    if (path === dir) return "index";
    if (path.startsWith(`${dir}/`)) return path.slice(dir.length + 1);
  }
  return path;
}

/** @param {string} path @param {string} langDir @param {string[]} langDirs */
export function localizePagePath(path, langDir, langDirs) {
  if (hasLangDirPrefix(path, langDirs)) return path;
  return `${langDir}/${path}`;
}

/**
 * @param {unknown} nodes
 * @param {string} langDir
 * @param {string[]} langDirs
 */
export function localizeNavTree(nodes, langDir, langDirs) {
  if (!Array.isArray(nodes)) return [];
  return nodes.map((node) => {
    if (typeof node === "string") {
      if (OPENAPI_OPERATION_RE.test(node)) return node;
      return localizePagePath(node, langDir, langDirs);
    }
    if (node && typeof node === "object") {
      const next = { ...node };
      if (node.openapi != null) {
        next.openapi = localizeOpenApi(node.openapi, langDir);
      }
      if (typeof node.root === "string" && !OPENAPI_OPERATION_RE.test(node.root)) {
        next.root = localizePagePath(node.root, langDir, langDirs);
      }
      if (Array.isArray(node.pages)) {
        next.pages = localizeNavTree(node.pages, langDir, langDirs);
      }
      return next;
    }
    return node;
  });
}

/** @param {unknown} nodes @param {string[]} langDirs */
export function collectPagePaths(nodes, langDirs) {
  /** @type {string[]} */
  const paths = [];
  if (!Array.isArray(nodes)) return paths;
  for (const node of nodes) {
    if (typeof node === "string") {
      paths.push(node);
    } else if (node && typeof node === "object" && Array.isArray(node.pages)) {
      paths.push(...collectPagePaths(node.pages, langDirs));
    }
  }
  return paths;
}

/** @param {unknown} nodes @param {string[]} langDirs */
function structuralSignature(nodes, langDirs) {
  return collectPagePaths(nodes, langDirs)
    .map((p) => toEnRelativePath(p, langDirs))
    .sort()
    .join("\0");
}

/**
 * @param {unknown[]} existingPages
 * @param {string} signature
 * @param {string[]} langDirs
 */
function findGroupBySignature(existingPages, signature, langDirs) {
  if (!Array.isArray(existingPages)) return null;
  for (const node of existingPages) {
    if (typeof node === "string" || !node?.pages) continue;
    if (structuralSignature(node.pages, langDirs) === signature) return node;
  }
  return null;
}

/** @param {object} newChild @param {object} existingNode @param {string[]} langDirs */
function pathOverlapScore(newChild, existingNode, langDirs) {
  const pathsA = new Set(
    collectPagePaths(newChild.pages, langDirs).map((p) => toEnRelativePath(p, langDirs))
  );
  const pathsB = new Set(
    collectPagePaths(existingNode.pages, langDirs).map((p) =>
      toEnRelativePath(p, langDirs)
    )
  );
  if (pathsB.size === 0) return 0;
  const intersection = [...pathsB].filter((p) => pathsA.has(p)).length;
  return intersection / pathsB.size;
}

/**
 * @param {unknown[]} existingPages
 * @param {object} newChild
 * @param {string[]} langDirs
 */
function findGroupMatch(existingPages, newChild, langDirs) {
  const signature = structuralSignature(newChild.pages, langDirs);
  const exact = findGroupBySignature(existingPages, signature, langDirs);
  if (exact) return exact;

  if (!Array.isArray(existingPages)) return null;
  let best = null;
  let bestScore = 0.35;
  for (const node of existingPages) {
    if (typeof node === "string" || !node?.pages) continue;
    const score = pathOverlapScore(newChild, node, langDirs);
    if (score > bestScore) {
      bestScore = score;
      best = node;
    }
  }
  return best;
}

/** @param {unknown} openapi @returns {string | null} */
export function openApiSourceKey(openapi) {
  if (typeof openapi === "string") return openapi;
  if (openapi && typeof openapi === "object" && typeof openapi.source === "string") {
    return openapi.source;
  }
  return null;
}

/**
 * @param {unknown[]} existingPages
 * @param {object} newChild
 */
function findOpenApiMatch(existingPages, newChild) {
  const source = openApiSourceKey(newChild?.openapi);
  if (!source || !Array.isArray(existingPages)) return null;
  return (
    existingPages.find(
      (node) =>
        node && typeof node === "object" && openApiSourceKey(node.openapi) === source
    ) ?? null
  );
}

export function mergeNavPages(newPages, existingPages, langDirs) {
  if (!Array.isArray(newPages)) return [];
  return newPages.map((newChild) => {
    if (typeof newChild === "string") return newChild;
    if (newChild?.openapi != null && !Array.isArray(newChild.pages)) {
      const match = findOpenApiMatch(existingPages, newChild);
      if (!match) return newChild;
      const merged = { ...newChild };
      if (match.group) merged.group = match.group;
      if (match.icon) merged.icon = match.icon;
      return merged;
    }
    if (!newChild?.pages) return newChild;

    const match = findGroupMatch(existingPages, newChild, langDirs);
    const merged = { ...newChild };
    if (match?.group) merged.group = match.group;
    if (match?.icon) merged.icon = match.icon;
    merged.pages = mergeNavPages(newChild.pages, match?.pages ?? [], langDirs);
    return merged;
  });
}

/**
 * Prefer an already-localized sidebar label over EN or API output.
 * @param {string | undefined} syncedLabel
 * @param {string | undefined} enLabel
 * @param {Map<string, string>} labelMap
 */
function resolveNavLabel(syncedLabel, enLabel, labelMap) {
  if (!enLabel) return syncedLabel ?? enLabel;
  if (syncedLabel && syncedLabel !== enLabel) return syncedLabel;
  return lookupNavLabel(enLabel, labelMap);
}

/**
 * Apply a full English → locale label map by walking the EN tree in parallel.
 * Never overwrites labels that already differ from English (manual or prior translations).
 * @param {unknown[]} syncedPages
 * @param {unknown[]} enPages
 * @param {Map<string, string>} labelMap
 */
function applyLabelMapToPages(syncedPages, enPages, labelMap) {
  if (!Array.isArray(syncedPages) || !Array.isArray(enPages)) return syncedPages;
  return syncedPages.map((synced, i) => {
    if (typeof synced === "string") return synced;
    const en = enPages[i];
    const next = { ...synced };
    if (en?.group) next.group = resolveNavLabel(synced.group, en.group, labelMap);
    if (synced.pages && en?.pages) {
      next.pages = applyLabelMapToPages(synced.pages, en.pages, labelMap);
    }
    return next;
  });
}

/** @param {object} syncedTab @param {object | undefined} enTab @param {Map<string, string>} labelMap */
function applyLabelMapToTab(syncedTab, enTab, labelMap) {
  if (!enTab) return syncedTab;
  if (enTab.openapi != null) return syncedTab;
  const next = { ...syncedTab };
  if (enTab.tab) next.tab = resolveNavLabel(syncedTab.tab, enTab.tab, labelMap);
  if (syncedTab.pages && enTab.pages) {
    next.pages = applyLabelMapToPages(syncedTab.pages, enTab.pages, labelMap);
  }
  return next;
}

/**
 * Apply a label map to a synced entry, pairing each synced tab to its English
 * counterpart by subtree identity rather than array index.
 * @param {object} syncedEntry
 * @param {object} enEntry
 * @param {Map<string, string>} labelMap
 * @param {string[]} [langDirs]
 */
export function applyLabelMapToEntry(syncedEntry, enEntry, labelMap, langDirs = []) {
  const enTabs = enEntry.tabs ?? [];
  const syncedTabs = syncedEntry.tabs ?? [];
  const paired = pairEnglishTabs(enTabs, syncedTabs, langDirs);
  /** @type {Map<number, object>} */
  const syncedToEn = new Map();
  paired.forEach((syncedIdx, enIdx) => {
    if (syncedIdx >= 0) syncedToEn.set(syncedIdx, enTabs[enIdx]);
  });
  return {
    ...syncedEntry,
    tabs: syncedTabs.map((syncedTab, i) =>
      applyLabelMapToTab(syncedTab, syncedToEn.get(i), labelMap)
    ),
  };
}

/** @param {unknown} openapi @param {string} langDir */
export function localizeOpenApi(openapi, langDir) {
  if (typeof openapi === "string") return openapi;
  if (openapi && typeof openapi === "object" && typeof openapi.directory === "string") {
    const directory = openapi.directory.startsWith(`${langDir}/`)
      ? openapi.directory
      : `${langDir}/${openapi.directory}`;
    return { ...openapi, directory };
  }
  return openapi;
}

/** @param {unknown} tabs @param {string[]} langDirs */
function collectTabPagePaths(tabs, langDirs) {
  /** @type {string[]} */
  const paths = [];
  if (!Array.isArray(tabs)) return paths;
  for (const tab of tabs) {
    if (tab?.pages) paths.push(...collectPagePaths(tab.pages, langDirs));
  }
  return paths;
}

/**
 * @param {object} enTab
 * @param {object | undefined} existingTab
 * @param {{ dir: string }} lang
 * @param {string[]} langDirs
 */
export function syncTab(enTab, existingTab, lang, langDirs) {
  if (enTab.openapi != null) {
    return {
      tab: existingTab?.tab ?? enTab.tab,
      openapi: localizeOpenApi(enTab.openapi, lang.dir),
    };
  }

  const localizedPages = localizeNavTree(enTab.pages ?? [], lang.dir, langDirs);
  const mergedPages = mergeNavPages(
    localizedPages,
    existingTab?.pages ?? [],
    langDirs
  );
  const normalizedPages = normalizeNavTree(mergedPages, {
    pruneMissing: lang.code !== "en",
  });

  return {
    tab: existingTab?.tab ?? enTab.tab,
    pages: normalizedPages,
  };
}

/** @param {object | undefined} tab @param {string[]} langDirs */
function relativePageSet(tab, langDirs) {
  return new Set(
    collectPagePaths(tab?.pages ?? [], langDirs).map((p) => toEnRelativePath(p, langDirs))
  );
}

/**
 * Find the existing locale tab that carries the same subtree as an English tab.
 *
 * Tabs used to be paired by array index. That only holds while every locale has
 * the same number of tabs in the same order: the moment English splits or adds a
 * tab (Tutorials, Comfy Router and Agent tools were all added that way) every
 * later locale tab is paired with the wrong English subtree, which moves a
 * locale's labels onto the wrong sections and drops the tabs that run past the
 * end of the English list.
 *
 * @param {object} enTab
 * @param {unknown[] | undefined} existingTabs
 * @param {string[]} langDirs
 * @param {Set<number>} [used] indices already claimed by an earlier English tab
 * @returns {number} index into existingTabs, or -1 when nothing overlaps
 */
export function findMatchingTabIndex(enTab, existingTabs, langDirs, used = new Set()) {
  if (!Array.isArray(existingTabs)) return -1;
  const enIsOpenApi = enTab?.openapi != null;
  const enSet = enIsOpenApi ? null : relativePageSet(enTab, langDirs);
  const enOpenApiSource = enIsOpenApi ? openApiSourceKey(enTab.openapi) : null;

  let best = -1;
  let bestScore = 0.5;
  for (let i = 0; i < existingTabs.length; i++) {
    if (used.has(i)) continue;
    const existing = existingTabs[i];
    if (!existing || typeof existing !== "object") continue;
    if ((existing.openapi != null) !== enIsOpenApi) continue;
    if (enIsOpenApi) {
      if (enOpenApiSource && openApiSourceKey(existing.openapi) === enOpenApiSource) return i;
      continue;
    }
    const set = relativePageSet(existing, langDirs);
    if (set.size === 0) continue;
    let intersection = 0;
    for (const path of set) if (enSet.has(path)) intersection++;
    const score = intersection / set.size;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

/**
 * Pair each English tab to an existing locale tab.
 *
 * Pass 1 claims every overlap / OpenAPI-source match first so a new English
 * tab cannot steal a later locale tab's reviewed label by landing on the
 * same index (RU "Для разработчиков" must not move onto "Built-in Nodes").
 * Pass 2 is positional fallback only for still-unmatched tabs, only at an
 * unclaimed index, and only when OpenAPI-ness matches (both OpenAPI or both
 * not).
 *
 * @param {object[]} enTabs
 * @param {unknown[] | undefined} existingTabs
 * @param {string[]} langDirs
 * @returns {number[]} index into existingTabs for each English tab, or -1
 */
export function pairEnglishTabs(enTabs, existingTabs, langDirs) {
  const tabs = enTabs ?? [];
  const existing = existingTabs ?? [];
  const used = new Set();
  /** @type {number[]} */
  const matched = tabs.map((enTab) => {
    const idx = findMatchingTabIndex(enTab, existing, langDirs, used);
    if (idx >= 0) used.add(idx);
    return idx;
  });
  return matched.map((idx, i) => {
    if (idx >= 0) return idx;
    if (!used.has(i) && existing[i] && typeof existing[i] === "object") {
      const existingIsOpenApi = existing[i].openapi != null;
      const enIsOpenApi = tabs[i]?.openapi != null;
      if (existingIsOpenApi === enIsOpenApi) {
        used.add(i);
        return i;
      }
    }
    return -1;
  });
}

/**
 * @param {object} enEntry
 * @param {object | null} langEntry
 * @param {{ code: string, dir: string }} lang
 * @param {string[]} langDirs
 */
export function syncLanguageEntry(enEntry, langEntry, lang, langDirs) {
  const existingTabs = langEntry?.tabs ?? [];
  const enTabs = enEntry.tabs ?? [];
  const paired = pairEnglishTabs(enTabs, existingTabs, langDirs);

  const syncedTabs = enTabs.map((enTab, i) => {
    const idx = paired[i];
    return syncTab(enTab, idx >= 0 ? existingTabs[idx] : undefined, lang, langDirs);
  }).filter((tab) => {
    // A locale may omit an English tab whose pages are all untranslated.
    // Keep the empty-tab policy aligned with pruneEnglishTree / the nav
    // checker: drop non-OpenAPI tabs that have no pages after prune, and
    // keep OpenAPI tabs even when their pages list is empty.
    if (tab?.openapi != null) return true;
    return Array.isArray(tab?.pages) && tab.pages.length > 0;
  });

  return {
    ...(langEntry ?? {}),
    language: lang.code,
    tabs: syncedTabs,
  };
}

/**
 * @param {object} enEntry
 * @param {object} syncedEntry
 * @param {{ name: string }} lang
 * @param {string[]} langDirs
 * @param {{ dryRun?: boolean, translateLabels?: boolean }} options
 */
async function translateNavLabelsForEntry(enEntry, syncedEntry, lang, langDirs, options) {
  const translateLabels = options.translateLabels === true;
  const allLabels = collectAllNavLabelsFromEn(enEntry);
  const existingMap = collectExistingNavLabelMap(enEntry, syncedEntry, langDirs);
  const kept = allLabels.filter(
    (l) => shouldPreserveNavLabel(l) || isAlreadyLocalized(existingMap, l)
  );
  const needsTranslation = allLabels.filter(
    (l) => !shouldPreserveNavLabel(l) && !isAlreadyLocalized(existingMap, l)
  );

  // Default: path-only sync — mergeNavPages/syncTab already kept existing tab/group titles.
  if (!translateLabels) {
    return {
      entry: syncedEntry,
      translatedLabels: [],
      pendingLabels: needsTranslation.length > 0 ? needsTranslation : undefined,
      keptLabels: kept.length,
    };
  }

  if (needsTranslation.length === 0) {
    return {
      entry: syncedEntry,
      translatedLabels: [],
      keptLabels: kept.length,
    };
  }

  if (options.dryRun) {
    return {
      entry: syncedEntry,
      translatedLabels: needsTranslation,
      keptLabels: kept.length,
      pendingOnly: true,
    };
  }

  console.log(
    `[${lang.code}] Nav labels: ${kept.length} kept, ${needsTranslation.length} to translate` +
      (kept.length > 0 ? ` (${kept.length} existing as reference)` : "")
  );

  const labelMap = await translateNavLabels(needsTranslation, lang, {
    existingMap,
    onBatch: ({ batch, total, count }) => {
      if (total > 1) {
        console.log(`  [${lang.code}] Nav labels batch ${batch}/${total} (${count} labels)`);
      }
    },
  });

  for (const l of allLabels) {
    if (!labelMap.has(l)) {
      labelMap.set(l, lookupNavLabel(l, existingMap));
    }
  }

  return {
    entry: applyLabelMapToEntry(syncedEntry, enEntry, labelMap, langDirs),
    translatedLabels: needsTranslation.map((l) => `${l} → ${labelMap.get(l)}`),
    keptLabels: kept.length,
  };
}

/**
 * @param {object} docsJson
 * @param {Array<{ code: string, dir: string }>} languages
 * @param {{ selectedCodes?: string[] }} [options]
 */
export async function syncDocsJsonNavigation(docsJson, languages, options = {}) {
  const selectedCodes = options.selectedCodes ?? languages.map((l) => l.code);
  const langDirs = languages.map((l) => l.dir);
  const nav = docsJson.navigation;
  if (!nav?.languages) {
    throw new Error("docs.json missing navigation.languages");
  }

  const enEntry = nav.languages.find((l) => l.language === "en");
  if (!enEntry) {
    throw new Error("docs.json missing English (en) navigation entry");
  }

  // Fix EN path casing to match on-disk MDX filenames (case-sensitive hosts / Mintlify).
  const normalizedEnTabs = (enEntry.tabs ?? []).map((tab) => {
    if (tab?.openapi != null || !tab?.pages) return tab;
    return { ...tab, pages: normalizeNavTree(tab.pages, { pruneMissing: false }) };
  });
  if (JSON.stringify(normalizedEnTabs) !== JSON.stringify(enEntry.tabs)) {
    enEntry.tabs = normalizedEnTabs;
  }

  /** @type {Array<{ lang: string, added: string[], removed: string[], translatedLabels: string[], pendingLabels?: string[] }>} */
  const changes = [];

  for (const lang of languages) {
    if (!selectedCodes.includes(lang.code)) continue;

    const idx = nav.languages.findIndex((l) => l.language === lang.code);
    const existing = idx >= 0 ? nav.languages[idx] : null;
    let synced = syncLanguageEntry(enEntry, existing, lang, langDirs);

    /** @type {{ entry: object, translatedLabels: string[], pendingOnly?: boolean }} */
    let labelResult;
    try {
      labelResult = await translateNavLabelsForEntry(enEntry, synced, lang, langDirs, {
        dryRun: options.dryRun,
        translateLabels: options.translateLabels,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[${lang.code}] Nav label translation skipped: ${msg}`);
      labelResult = { entry: synced, translatedLabels: [] };
    }
    synced = labelResult.entry;

    const oldPaths = new Set(
      collectTabPagePaths(existing?.tabs, langDirs).map((p) =>
        toEnRelativePath(p, langDirs)
      )
    );
    const newPaths = new Set(
      collectTabPagePaths(synced.tabs, langDirs).map((p) =>
        toEnRelativePath(p, langDirs)
      )
    );

    const added = [...newPaths].filter((p) => !oldPaths.has(p)).sort();
    const removed = [...oldPaths].filter((p) => !newPaths.has(p)).sort();
    const structureChanged = JSON.stringify(existing?.tabs) !== JSON.stringify(synced.tabs);
    const labelsChanged =
      options.translateLabels === true &&
      labelResult.translatedLabels.length > 0 &&
      !labelResult.pendingOnly;

    if (structureChanged || labelsChanged) {
      changes.push({
        lang: lang.code,
        added,
        removed,
        translatedLabels: labelResult.translatedLabels,
        pendingLabels: labelResult.pendingOnly
          ? labelResult.translatedLabels
          : labelResult.pendingLabels,
      });
      if (idx >= 0) {
        nav.languages[idx] = synced;
      } else {
        nav.languages.push(synced);
      }
    }
  }

  return { docsJson, changes };
}

/**
 * @param {{ selectedCodes?: string[], dryRun?: boolean, docsJsonPath?: string }} [options]
 */
export async function syncDocsJsonFile(options = {}) {
  const config = loadI18nConfig();
  const docsJsonPath = options.docsJsonPath ?? DOCS_JSON_PATH;
  const docsJson = JSON.parse(readFileSync(docsJsonPath, "utf-8"));
  const { changes } = await syncDocsJsonNavigation(docsJson, config.languages, {
    selectedCodes: options.selectedCodes,
    dryRun: options.dryRun,
    translateLabels: options.translateLabels,
  });

  if (changes.length === 0) {
    return { changed: false, changes, docsJsonPath };
  }

  if (!options.dryRun) {
    writeFileSync(docsJsonPath, `${JSON.stringify(docsJson, null, 2)}\n`, "utf-8");
  }

  return { changed: true, changes, docsJsonPath };
}

/**
 * @param {Array<{ lang: string, added: string[], removed: string[] }>} changes
 */
export function formatNavSyncReport(changes) {
  if (changes.length === 0) {
    return "docs.json navigation: already in sync with English structure.";
  }

  const lines = ["docs.json navigation updates:"];
  for (const { lang, added, removed, translatedLabels, pendingLabels } of changes) {
    lines.push(`  [${lang}] +${added.length} / -${removed.length} page path(s)`);
    for (const path of added.slice(0, 12)) {
      lines.push(`    + ${path}`);
    }
    if (added.length > 12) lines.push(`    ... +${added.length - 12} more`);
    for (const path of removed.slice(0, 8)) {
      lines.push(`    - ${path}`);
    }
    if (removed.length > 8) lines.push(`    ... -${removed.length - 8} more`);
    if (pendingLabels?.length) {
      lines.push(
        `    nav labels still English (${pendingLabels.length} total, not auto-translated):`
      );
      for (const label of pendingLabels.slice(0, 8)) {
        lines.push(`      · ${label}`);
      }
      if (pendingLabels.length > 8) {
        lines.push(`      ... +${pendingLabels.length - 8} more`);
      }
    } else if (translatedLabels?.length) {
      lines.push(`    nav labels translated (${translatedLabels.length} new):`);
      for (const label of translatedLabels.slice(0, 8)) {
        lines.push(`      · ${label}`);
      }
      if (translatedLabels.length > 8) {
        lines.push(`      ... +${translatedLabels.length - 8} more`);
      }
    }
  }
  return lines.join("\n");
}
