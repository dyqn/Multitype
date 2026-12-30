import { parseFontBuffer, parseFontFile, serializeFontMeta, restoreFontFromMeta } from './parser.js';
import {
  CACHE_VERSION, getAllMeta, putMetas, deleteMetaKeys,
  getFileRecord, putFileRecord, clearCache, getCacheStats,
} from './cache.js';
import {
  STYLE_OPTIONS, SCRIPT_OPTIONS, FEATURE_OPTIONS,
  inferStyle, inferScripts, inferFeatures, describeFeature,
} from './classify.js';
import { loadCharsets, computeCharsetStats, collectCodepoints } from './charsets.js';
import { pickPosters } from './posters.js';
import { SPECIMENS, pickSpecimens } from './specimens.js';
import { DESIGN_POSTERS, pickDesignPosters } from './design-posters.js';
import { loadState, saveState, PRESETS } from './store.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const COMPARE_COLORS = ['#0a0a0a', '#5c5c5c', '#a3a3a3', '#e0e0e0'];
const MAX_FILE_SIZE = 150 * 1024 * 1024;
const INSP_TABS = new Set(['overview', 'posters', 'charsets', 'opentype', 'info']);
const collator = new Intl.Collator('zh-CN');
const escCharCache = new Map();
const escChar = (ch) => {
  let v = escCharCache.get(ch);
  if (v === undefined) { v = esc(ch); escCharCache.set(ch, v); }
  return v;
};

const state = {
  fonts: [],
  aliasSeq: 0,
  keyToEntry: new Map(),
  filters: { style: null, script: null, features: new Set(), favOnly: false, recentOnly: false, group: null, query: '' },
  favorites: new Set(loadState('favorites', [])),
  recentKeys: loadState('recent-keys', []),
  groups: loadState('groups', {}),
  groupsOrder: loadState('groups-order', []),
  pendingDeleteGroup: null,
  pendingDeleteTimer: null,
  sort: 'name',
  view: 'list',
  sampleText: loadState('sample-text', PRESETS[0].text),
  fontSize: loadState('font-size', 28),
  lineHeight: loadState('line-height', 145),
  letterSpacing: loadState('letter-spacing', 0),
  onlyComplete: false,
  darkCanvas: false,
  theme: loadState('theme', 'light'),
  selectedKey: null,
  inspectorTab: (() => {
    const t = loadState('inspector-tab', 'overview');
    return INSP_TABS.has(t) ? t : 'overview';
  })(),
  inspectorToken: 0,
  inspPostersAll: false,
  inspSpecimenMode: loadState('inspector-specimen-mode', 'design'),
  inspPostersSeed: 0,
  specimenPreview: { items: [], index: 0, zoom: 140, zoomTouched: false },
  charsets: null,
  charsetStats: null,
  charsetExpanded: false,
  compare: (() => {
    const saved = loadState('compare', {}) || {};
    return {
      mode: saved.mode || 'side', size: saved.size || 36, lh: saved.lh || 140,
      ls: saved.ls ?? 0,
      dark: Boolean(saved.dark), text: saved.text || PRESETS[0].text, items: [],
    };
  })(),
  history: loadState('history', []),
};

let toastTimer = 0;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4500);
}

function notice(msg) {
  let el = $('source-notice');
  if (!el) {
    el = document.createElement('p');
    el.id = 'source-notice';
    el.className = 'privacy-note';
    el.style.color = 'var(--warn)';
    el.style.background = 'var(--warn-soft)';
    const host = $('source-info');
    if (host) host.prepend(el);
  }
  el.textContent = msg;
}

function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  $('btn-theme').title = state.theme === 'dark' ? '切换为浅色界面' : '切换为深色界面';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = state.theme === 'dark' ? '#101114' : '#f4f4f4';
}

function persistCompare() {
  const { items, ...prefs } = state.compare;
  saveState('compare', prefs);
}
function persistFavorites() { saveState('favorites', [...state.favorites]); renderMenu(); }
function persistGroups() {
  saveState('groups', state.groups);
  saveState('groups-order', state.groupsOrder);
}

function entryKey(font) {
  return `local:${font.postscriptName}|${font.family}|${font.subfamily}`;
}

async function sha256(buffer) {
  if (!crypto.subtle) return `${buffer.byteLength}-${Date.now()}-${Math.random()}`;
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)].slice(0, 10)
    .map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function registerFontFace(alias, buffer, postscriptName, fullName) {
  // 优先使用 local() 避免重复占用大内存；失败再回退二进制缓冲
  const safe = (s) => String(s || '').replace(/["\\]/g, '\\$&');
  try {
    const face = new FontFace(alias, `local("${safe(postscriptName)}"), local("${safe(fullName)}")`);
    await face.load();
    document.fonts.add(face);
    return true;
  } catch {
    if (!buffer) return false;
    try {
      const face = new FontFace(alias, buffer);
      await face.load();
      document.fonts.add(face);
      return true;
    } catch (err) {
      console.warn('FontFace 加载失败', fullName, err);
      return false;
    }
  }
}

function cacheRecord(entry) {
  return {
    key: entry.key,
    version: CACHE_VERSION,
    source: entry.source,
    addedAt: entry.addedAt,
    fileName: entry.fileName || '',
    fingerprint: entry.source === 'file' ? entry.key.slice(5) : '',
    font: serializeFontMeta(entry.font),
  };
}

function decorate(font, source, buffer, fileName = '') {
  const key = source === 'file' ? `file:${font.__fingerprint || fileName}` : entryKey(font);
  const alias = `mt-${++state.aliasSeq}`;
  font.alias = alias;
  font.key = key;
  font.source = source;
  font.fileName = fileName;
  font.style = inferStyle(font.family, font.fullName);
  font.scripts = inferScripts(font, state.charsets?.samples);
  font.charCount = font.numGlyphs;
  font.features = inferFeatures(font, font.scripts, font.charCount);
  font.styleCount = 1;
  return {
    key, font, alias, source,
    addedAt: Date.now(),
    facePromise: null,
  };
}

async function loadFontBuffer(buffer, source, fileName = '') {
  const font = await parseFontBuffer(buffer);
  if (source === 'file') font.__fingerprint = await sha256(buffer);
  const entry = decorate(font, source, buffer, fileName);
  entry.facePromise = registerFontFace(entry.alias, buffer, font.postscriptName, font.fullName);
  return entry;
}

function mergeFileStyles() {
  const byFamily = new Map();
  for (const entry of state.fonts) {
    if (entry.source !== 'file') continue;
    const k = entry.font.family.toLowerCase();
    if (!byFamily.has(k)) byFamily.set(k, []);
    byFamily.get(k).push(entry);
  }
  for (const list of byFamily.values()) {
    const count = list.length;
    for (const e of list) e.font.styleCount = count;
  }
}

function getLocalFontsQuery() {
  if (typeof window.queryLocalFonts === 'function') return () => window.queryLocalFonts();
  if (typeof navigator.fonts?.queryLocalFonts === 'function') return () => navigator.fonts.queryLocalFonts();
  return null;
}

async function renderCacheInfo() {
  const el = $('cache-info');
  if (!el) return;
  const stats = await getCacheStats();
  const mb = stats.fileBytes / (1024 * 1024);
  el.textContent = stats.metaCount
    ? `已缓存 ${stats.metaCount} 款${stats.fileCount ? ` · 文件 ${stats.fileCount} 个 / ${mb.toFixed(1)} MB` : ''}`
    : '暂无缓存';
}

async function restoreCachedFonts() {
  const metas = await getAllMeta();
  if (!metas.length) { renderCacheInfo(); return 0; }
  let restored = 0;
  const stale = [];
  for (const rec of metas) {
    if (state.keyToEntry.has(rec.key)) continue;
    const font = restoreFontFromMeta(rec.font || {});
    const entry = decorate(font, rec.source, null, rec.fileName || '');
    entry.key = rec.key;
    font.key = rec.key;
    entry.addedAt = rec.addedAt || Date.now();
    let buffer = null;
    if (rec.source === 'file') {
      const fingerprint = rec.fingerprint || rec.key.slice(5);
      font.__fingerprint = fingerprint;
      const fileRec = await getFileRecord(fingerprint);
      if (!fileRec?.buffer) { stale.push(rec.key); continue; }
      buffer = fileRec.buffer;
    }
    state.fonts.push(entry);
    state.keyToEntry.set(entry.key, entry);
    entry.facePromise = registerFontFace(entry.alias, buffer, font.postscriptName, font.fullName);
    restored++;
  }
  if (stale.length) await deleteMetaKeys(stale);
  if (restored) {
    mergeFileStyles();
    updateCharsetSamples();
    recomputeDerived();
    renderAll();
  }
  renderCacheInfo();
  return restored;
}

// 增量同步本机字体：仅解析新增字面，并清理已卸载的字面；已缓存字体直接复用元数据
async function syncLocalFonts({ quiet = false, onProgress = null } = {}) {
  const queryLocalFonts = getLocalFontsQuery();
  if (!queryLocalFonts) {
    if (!quiet) {
      const msg = '当前环境不支持读取本机字体：请使用桌面版 Chrome / Edge 打开本地服务或 HTTPS 站点；也可直接把 .ttf / .otf 文件拖进页面。';
      toast(msg);
      notice(msg);
    }
    return { added: 0, removed: 0, failed: 0, unsupported: true };
  }
  const fontDataList = await queryLocalFonts();
  const skip = /Apple Color Emoji|Segoe UI Emoji|GB18030 Bitmap|^LastResort$|Apple Symbols|Segoe UI Symbol/i;
  const cachedLocal = new Map(state.fonts.filter((e) => e.source === 'local').map((e) => [e.key, e]));
  // FontData 只有 family / style / postscriptName / fullName（没有 subfamily）；
  // 建立唯一 PostScript 名与可变字体命名实例索引，让缓存真正命中，避免每次全量重解析
  const psCount = new Map();
  for (const entry of cachedLocal.values()) {
    const ps = entry.font?.postscriptName;
    if (ps) psCount.set(ps, (psCount.get(ps) || 0) + 1);
  }
  const byPS = new Map();
  const instanceIndex = new Map();
  for (const entry of cachedLocal.values()) {
    const ps = entry.font?.postscriptName;
    if (ps && psCount.get(ps) === 1) byPS.set(ps, entry);
    const aliases = [
      ...(entry.font?.aliases || []),
      ...(entry.font?.variableInstances || []).map((inst) => inst.postscriptName || inst.name),
    ];
    for (const ips of aliases) {
      if (ips && !instanceIndex.has(ips)) instanceIndex.set(ips, entry);
    }
  }
  const fdGuess = (fd) => `local:${fd.postscriptName}|${fd.family}|${fd.style || fd.subfamily || 'Regular'}`;
  const seen = new Set();
  const toParse = [];
  const toFixFace = [];
  let scanned = 0;
  let cacheHits = 0;
  for (const fd of fontDataList) {
    if (skip.test(fd.family) || skip.test(fd.postscriptName || '')) continue;
    scanned++;
    const hit = cachedLocal.get(fdGuess(fd)) || byPS.get(fd.postscriptName) || instanceIndex.get(fd.postscriptName);
    if (hit) {
      seen.add(hit.key);
      cacheHits++;
      if (!(await hit.facePromise)) toFixFace.push(fd);
      continue;
    }
    toParse.push(fd);
  }
  const total = toParse.length + toFixFace.length;
  let processed = 0;
  let added = 0;
  let failed = 0;
  let merged = 0;
  const metaBatch = [];
  const batch = [];
  const flush = async () => {
    if (batch.length) {
      insertEntriesIntoList(batch);
      renderFilters();
      renderSourceInfo();
      batch.length = 0;
    }
    if (metaBatch.length) {
      await putMetas(metaBatch.splice(0));
      renderCacheInfo();
    }
  };
  for (const fd of toParse) {
    try {
      const buffer = await fd.blob().then((b) => b.arrayBuffer());
      const guess = fdGuess(fd);
      if (cachedLocal.has(guess)) { seen.add(guess); continue; }
      const entry = await loadFontBuffer(buffer, 'local');
      if (state.keyToEntry.has(entry.key)) {
        seen.add(entry.key);
        merged++;
        const existing = state.keyToEntry.get(entry.key);
        const aliases = existing.font.aliases || (existing.font.aliases = []);
        const ps = fd.postscriptName;
        if (ps && !aliases.includes(ps)) {
          aliases.push(ps);
          metaBatch.push(cacheRecord(existing));
        }
        continue;
      }
      state.fonts.push(entry);
      state.keyToEntry.set(entry.key, entry);
      seen.add(entry.key);
      batch.push(entry);
      metaBatch.push(cacheRecord(entry));
      added++;
    } catch { failed++; }
    processed++;
    if (batch.length >= 8) await flush();
    if (onProgress) onProgress(processed, total);
    if (processed % 8 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  for (const fd of toFixFace) {
    try {
      const buffer = await fd.blob().then((b) => b.arrayBuffer());
      const entry = cachedLocal.get(fdGuess(fd)) || byPS.get(fd.postscriptName) || instanceIndex.get(fd.postscriptName);
      if (entry) {
        const ok = await registerFontFace(entry.alias, buffer, entry.font.postscriptName, entry.font.fullName);
        if (ok) entry.facePromise = Promise.resolve(true);
      }
    } catch { failed++; }
    processed++;
    if (onProgress) onProgress(processed, total);
    if (processed % 8 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  await flush();
  const removedKeys = [];
  for (const [key, entry] of cachedLocal) {
    if (seen.has(key)) continue;
    removedKeys.push(key);
    const idx = state.fonts.indexOf(entry);
    if (idx >= 0) state.fonts.splice(idx, 1);
    state.keyToEntry.delete(key);
    if (state.selectedKey === key) closeInspector();
    state.compare.items = state.compare.items.filter((x) => x.key !== key);
  }
  if (removedKeys.length) await deleteMetaKeys(removedKeys);
  if (added || removedKeys.length) {
    mergeFileStyles();
    updateCharsetSamples();
    recomputeDerived();
    renderAll();
  }
  renderCacheInfo();
  return {
    added,
    removed: removedKeys.length,
    failed,
    scanned,
    cacheHits,
    merged,
    localCount: state.fonts.filter((e) => e.source === 'local').length,
  };
}

async function scanLocalFonts() {
  const btn = $('btn-local-fonts');
  const oldHTML = btn.innerHTML;
  btn.disabled = true;
  btn.textContent = '正在读取…';
  try {
    const { added, removed, failed, scanned, localCount, unsupported } = await syncLocalFonts({
      onProgress: (p, t) => { btn.textContent = t ? `正在解析字面… ${p}/${t}` : '正在读取…'; },
    });
    if (!unsupported) {
      const mergedCount = Math.max(0, scanned - localCount - failed);
      const parts = [`已读取 ${scanned} 个本机字面`];
      if (localCount !== scanned) {
        parts.push(`载入 ${localCount} 款字体${mergedCount ? `（合并 ${mergedCount} 个可变字重实例）` : ''}`);
      }
      if (added) parts.push(`新增 ${added} 款`);
      if (removed) parts.push(`移除 ${removed} 款`);
      if (failed) parts.push(`${failed} 个解析失败`);
      toast(parts.join('，'));
    }
  } catch (err) {
    let permState = 'unknown';
    try { permState = (await navigator.permissions.query({ name: 'local-fonts' })).state; } catch { /* 忽略 */ }
    const detail = `${err?.name || 'Error'}: ${err?.message || err}（权限 ${permState}，页面可见 ${document.visibilityState}）`;
    let advice = '可改用「打开字体文件」或把 .ttf / .otf / .ttc 拖进页面。';
    if (err?.name === 'NotAllowedError' || permState === 'denied') {
      advice = '浏览器已阻止本机字体权限：请点击地址栏左侧图标 → 网站设置 →「本地字体」改为允许（或在 chrome://settings/content/localFonts 移除阻止记录）；也可改用「打开字体文件」或拖入字体文件。';
    } else if (/visible/i.test(err?.message || '')) {
      advice = '标签页不可见时不允许调用，请切回该浏览器标签页后重新点击；也可改用「打开字体文件」或拖入字体文件。';
    }
    const msg = `本机字体读取失败 · ${advice} 诊断：${detail}`;
    toast(msg);
    notice(msg);
    console.warn('[Multitype] queryLocalFonts failed', err, { permState, visibility: document.visibilityState });
  } finally {
    btn.disabled = false;
    btn.innerHTML = oldHTML;
  }
}

async function syncLocalFontsQuietly() {
  try {
    const { added, removed, unsupported } = await syncLocalFonts({ quiet: true });
    if (!unsupported && (added || removed)) {
      toast(`已同步本机字体变化：新增 ${added} 款，移除 ${removed} 款`);
    }
  } catch (err) {
    if (err?.name !== 'NotAllowedError') {
      notice('后台同步本机字体未完成，可点击「读取本机字体」重试。');
    }
    console.warn('[Multitype] quiet sync failed', err);
  }
}

async function rescanLocalFonts() {
  const localKeys = state.fonts.filter((e) => e.source === 'local').map((e) => e.key);
  for (const key of localKeys) {
    const idx = state.fonts.findIndex((e) => e.key === key);
    if (idx >= 0) state.fonts.splice(idx, 1);
    state.keyToEntry.delete(key);
  }
  if (state.selectedKey && !state.keyToEntry.has(state.selectedKey)) closeInspector();
  const removed = new Set(localKeys);
  state.compare.items = state.compare.items.filter((x) => !removed.has(x.key));
  await deleteMetaKeys(localKeys);
  renderAll();
  await scanLocalFonts();
}

let pendingClearCache = false;
let clearCacheTimer = 0;
function cancelPendingClearCache() {
  pendingClearCache = false;
  clearTimeout(clearCacheTimer);
  const btn = $('btn-clear-cache');
  if (btn) { btn.textContent = '清除缓存'; btn.classList.remove('confirm-del'); }
}
async function handleClearCache() {
  const btn = $('btn-clear-cache');
  if (!pendingClearCache) {
    pendingClearCache = true;
    btn.textContent = '确认清除?';
    btn.classList.add('confirm-del');
    clearCacheTimer = setTimeout(cancelPendingClearCache, 3000);
    return;
  }
  cancelPendingClearCache();
  const ok = await clearCache();
  if (!ok) { toast('清除缓存失败，请检查浏览器存储权限'); return; }
  state.fonts = [];
  state.keyToEntry.clear();
  state.selectedKey = null;
  state.compare.items = [];
  state.charsetStats = null;
  closeInspector();
  renderAll();
  renderCacheInfo();
  toast('已清除本机字体缓存');
}

async function handleFiles(fileList) {
  const files = [...fileList].filter((f) => /\.(ttf|otf|ttc|otc)$/i.test(f.name));
  if (!files.length) { toast('请选择 .ttf / .otf / .ttc / .otc 字体文件'); return; }
  const btn = $('btn-open-file');
  const oldHTML = btn.innerHTML;
  let added = 0;
  let failed = 0;
  let skipped = 0;
  const batch = [];
  const metaBatch = [];
  const flush = async () => {
    if (batch.length) {
      insertEntriesIntoList(batch);
      renderFilters();
      renderSourceInfo();
      batch.length = 0;
    }
    if (metaBatch.length) {
      await putMetas(metaBatch.splice(0));
      renderCacheInfo();
    }
  };
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (file.size > MAX_FILE_SIZE) { skipped++; continue; }
    try {
      const buffer = await file.arrayBuffer();
      const fingerprint = await sha256(buffer);
      const key = `file:${fingerprint}`;
      if (state.keyToEntry.has(key)) { skipped++; continue; }
      const entry = await loadFontBuffer(buffer, 'file', file.name);
      state.fonts.push(entry);
      state.keyToEntry.set(entry.key, entry);
      batch.push(entry);
      metaBatch.push(cacheRecord(entry));
      putFileRecord(fingerprint, file.name, buffer);
      added++;
    } catch { failed++; }
    if (batch.length >= 4 || (files.length > 12 && i % 12 === 11)) {
      await flush();
      if (files.length > 12) btn.textContent = `解析中 ${i + 1}/${files.length}`;
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  await flush();
  btn.innerHTML = oldHTML;
  if (added) {
    mergeFileStyles();
    updateCharsetSamples();
    recomputeDerived();
    renderAll();
    toast(`已载入 ${added} 款字体${skipped ? `，跳过 ${skipped} 个重复/超限` : ''}${failed ? `，${failed} 个解析失败` : ''}`);
  } else {
    toast(`没有新增字体（重复 ${skipped}，失败 ${failed}）`);
  }
}

function updateCharsetSamples() {
  if (!state.charsets) return;
  for (const entry of state.fonts) {
    entry.font.scripts = inferScripts(entry.font, state.charsets.samples);
    entry.font.features = inferFeatures(entry.font, entry.font.scripts, entry.font.charCount);
  }
}

function recomputeDerived() {
  for (const entry of state.fonts) {
    entry.font.features = inferFeatures(entry.font, entry.font.scripts, entry.font.charCount);
  }
}

function matchesFilters(e) {
  const q = state.filters.query.trim().toLowerCase();
  const f = e.font;
  if (q && ![f.family, f.subfamily, f.fullName, f.postscriptName, f.designer, f.vendor]
    .some((v) => String(v || '').toLowerCase().includes(q))) return false;
  if (state.filters.style && f.style !== state.filters.style) return false;
  if (state.filters.script && !f.scripts.includes(state.filters.script)) return false;
  if (state.filters.features.size) {
    for (const ft of state.filters.features) if (!f.features.has(ft)) return false;
  }
  if (state.filters.favOnly && !state.favorites.has(e.key)) return false;
  if (state.filters.recentOnly && !state.recentKeys.includes(e.key)) return false;
  if (state.filters.group) {
    const members = state.groups[state.filters.group] || [];
    if (!members.includes(e.key)) return false;
  }
  if (state.onlyComplete) {
    const cov = f.getCoverage(state.sampleText);
    if (cov.missing.length > 0 || cov.status === 'unknown') return false;
  }
  return true;
}

const styleRank = Object.fromEntries(STYLE_OPTIONS.map((x, i) => [x.id, i]));
function entryComparator(a, b) {
  if (state.filters.recentOnly) {
    const ia = state.recentKeys.indexOf(a.key);
    const ib = state.recentKeys.indexOf(b.key);
    if (ia !== ib) return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib);
  }
  const fa = state.favorites.has(a.key) ? 1 : 0;
  const fb = state.favorites.has(b.key) ? 1 : 0;
  if (fa !== fb) return fb - fa;
  if (state.sort === 'chars') return (b.font.charCount || 0) - (a.font.charCount || 0);
  if (state.sort === 'style') {
    const d = (styleRank[a.font.style] ?? 9) - (styleRank[b.font.style] ?? 9);
    return d || collator.compare(a.font.family, b.font.family);
  }
  if (state.sort === 'added') return a.addedAt - b.addedAt;
  return collator.compare(a.font.family, b.font.family) ||
    collator.compare(a.font.subfamily, b.font.subfamily);
}

function getFilteredEntries() {
  return state.fonts.filter(matchesFilters).sort(entryComparator);
}

function renderPreview(text, font, maxHighlight = 80) {
  const cov = font.getCoverage(text);
  const missing = new Set(cov.missing);
  if (!missing.size) return { html: esc(text), cov };
  let highlighted = 0;
  const out = [];
  for (const ch of Array.from(text)) {
    if (missing.has(ch) && highlighted < maxHighlight) {
      out.push(`<span class="missing">${escChar(ch)}</span>`);
      highlighted++;
    } else {
      out.push(escChar(ch));
    }
  }
  return { html: out.join(''), cov };
}

function renderFilters() {
  const chip = (label, active, attr, count) =>
    `<button type="button" class="chip${active ? ' active' : ''}" ${attr}>${esc(label)}${count != null ? `<span class="chip-count">${count}</span>` : ''}</button>`;

  const countBy = (pred) => state.fonts.filter(pred).length;
  $('filter-style').innerHTML =
    chip('全部', !state.filters.style, 'data-style=""') +
    STYLE_OPTIONS.map((o) => chip(o.label, state.filters.style === o.id,
      `data-style="${o.id}"`, countBy((e) => e.font.style === o.id) || null)).join('');
  $('filter-script').innerHTML =
    chip('全部', !state.filters.script, 'data-script=""') +
    SCRIPT_OPTIONS.map((o) => chip(o.label, state.filters.script === o.id,
      `data-script="${o.id}"`, countBy((e) => e.font.scripts.includes(o.id)) || null)).join('');
  $('filter-feature').innerHTML = FEATURE_OPTIONS.map((o) =>
    chip(o.label, state.filters.features.has(o.id), `data-feature="${o.id}"`)).join('');
  $('filter-favorites').innerHTML =
    chip('只看收藏', state.filters.favOnly, 'data-fav="1"', state.favorites.size || null);

  const groups = state.groupsOrder.filter((g) => state.groups[g]);
  $('filter-groups').innerHTML = groups.map((g) => {
    const active = state.filters.group === g;
    const confirming = state.pendingDeleteGroup === g;
    return `<button type="button" class="chip chip-group-item${active ? ' active' : ''}${confirming ? ' confirm-del' : ''}" data-group="${esc(g)}" title="${confirming ? '再次点击确认删除' : '点击筛选，点 × 删除分组'}">${esc(g)}<span class="chip-count">${state.groups[g].length}</span><span class="chip-del" data-del-group="${esc(g)}" title="${confirming ? '确认删除分组' : '删除分组'}">${confirming ? '确认?' : '×'}</span></button>`;
  }).join('');
  renderMenu();
}

function renderMenu() {
  const nav = state.filters.recentOnly ? 'recent' : state.filters.favOnly ? 'favorites' : 'all';
  $('side-menu').querySelectorAll('.menu-item').forEach((b) => {
    b.classList.toggle('active', b.dataset.nav === nav);
  });
  $('menu-all-count').textContent = state.fonts.length || '';
  $('menu-fav-count').textContent = state.favorites.size || '';
  $('menu-recent-count').textContent = state.recentKeys.filter((k) => state.keyToEntry.has(k)).length || '';
}

function markRecent(key) {
  state.recentKeys = [key, ...state.recentKeys.filter((k) => k !== key)].slice(0, 60);
  saveState('recent-keys', state.recentKeys);
  renderMenu();
}

function cancelPendingDelete() {
  if (state.pendingDeleteTimer) clearTimeout(state.pendingDeleteTimer);
  state.pendingDeleteTimer = null;
  if (state.pendingDeleteGroup) {
    state.pendingDeleteGroup = null;
    renderFilters();
  }
}

function deleteGroup(name) {
  if (!state.groups[name]) return;
  delete state.groups[name];
  state.groupsOrder = state.groupsOrder.filter((g) => g !== name);
  if (state.filters.group === name) state.filters.group = null;
  if (state.pendingDeleteTimer) clearTimeout(state.pendingDeleteTimer);
  state.pendingDeleteTimer = null;
  state.pendingDeleteGroup = null;
  persistGroups();
  renderFilters();
  renderList();
  if (state.selectedKey && state.inspectorTab === 'overview') {
    const entry = state.keyToEntry.get(state.selectedKey);
    if (entry) $('insp-body').innerHTML = renderInspOverview(entry);
  }
  toast(`已删除分组「${name}」`);
}

function renderSourceInfo() {
  const local = state.fonts.filter((e) => e.source === 'local').length;
  const file = state.fonts.filter((e) => e.source === 'file').length;
  const el = $('source-info');
  if (!state.fonts.length) {
    el.innerHTML = '<p>尚未载入字体。</p><p class="muted">点击「读取本机字体」，或直接把 <code>.ttf / .otf</code> 拖进页面。</p><p class="privacy-note">所有解析均在本机完成，字体文件不会上传。</p>';
    return;
  }
  el.innerHTML = `<p><strong>${state.fonts.length}</strong> 款字体 · 本机 ${local} / 文件 ${file}</p>
    <p class="privacy-note">字体解析全部在本机完成，文件不会上传。</p>`;
  renderCacheInfo();
}

function renderPresets() {
  $('preset-row').innerHTML = PRESETS.map((p) =>
    `<button type="button" class="preset-btn" data-preset="${p.id}" title="${esc(p.text.slice(0, 30))}">${esc(p.label)}</button>`).join('') +
    (state.history.length
      ? `<button type="button" class="preset-btn" data-preset="__history" title="最近使用过的文案">历史</button>` : '');
}

function applyDisplayStyles() {
  const container = $('font-list');
  container.className = `font-list view-${state.view}${state.darkCanvas ? ' dark-canvas' : ''}`;
  container.style.setProperty('--preview-size', `${state.fontSize}px`);
  container.style.setProperty('--preview-lh', (state.lineHeight / 100).toFixed(2));
  container.style.setProperty('--preview-ls', `${state.letterSpacing}px`);
}

const STYLE_LABEL = Object.fromEntries(STYLE_OPTIONS.map((x) => [x.id, x.label]));

function fontRowHTML(e) {
  const f = e.font;
  const { html, cov } = renderPreview(state.sampleText, f);
  const isFav = state.favorites.has(e.key);
  const inCompare = state.compare.items.some((c) => c.key === e.key);
  const covClass = cov.status === 'complete' ? '' : cov.status === 'unknown' ? 'unknown' : cov.status === 'none' ? 'none' : 'partial';
  const covText = cov.status === 'complete' ? `不缺字 · ${cov.supported} 字`
    : cov.status === 'unknown' ? '无法判定'
    : `缺 ${cov.missing.length} 字 / ${cov.total}`;
  const tags = [
    STYLE_LABEL[f.style] || '其他',
    f.variableAxes.length ? '<span class="tag tag-var">可变</span>' : '',
    f.features.has('openSource') ? '<span class="tag">开源</span>' : '',
    e.source === 'file' ? '<span class="tag">文件</span>' : '',
    f.scripts.includes('sc') ? '简' : '',
    f.scripts.includes('tc') ? '繁' : '',
    f.scripts.includes('ja') ? '日' : '',
    f.scripts.includes('ko') ? '韩' : '',
  ].filter(Boolean).map((t) => (t.startsWith('<') ? t : `<span class="tag">${esc(t)}</span>`)).join('');
  return `<article class="font-row${state.selectedKey === e.key ? ' selected' : ''}${isFav ? ' fav-pinned' : ''}" role="listitem" data-key="${esc(e.key)}">
    <div class="font-head">
      <div class="font-name" title="${esc(f.fullName)}">${esc(f.family)}</div>
      <div class="font-sub" title="${esc(f.postscriptName)}">${esc(f.subfamily)} · ${esc(f.postscriptName)}</div>
      <div class="font-tags">${tags}</div>
    </div>
    <div class="font-preview" style="font-family:'${e.alias}',sans-serif">${html}</div>
    <div class="font-actions">
      <span class="cov-pill ${covClass}" title="按当前文案检测">${covText}</span>
      <div class="row-btns">
        <button type="button" class="mini-btn star${isFav ? ' active' : ''}" data-act="fav" title="收藏">★</button>
        <button type="button" class="mini-btn${inCompare ? ' active' : ''}" data-act="compare" title="加入对比">比</button>
        <button type="button" class="mini-btn" data-act="detail" title="查看详情">详情</button>
      </div>
    </div>
  </article>`;
}

function updateListChrome() {
  const visible = $('font-list').children.length;
  $('result-count').textContent = `共 ${visible} 款字体 / 已载入 ${state.fonts.length} 款`;
  $('empty-state').hidden = visible > 0;
  $('empty-title').textContent = state.fonts.length ? '没有符合筛选条件的字体' : '还没有字体';
  $('empty-desc').textContent = state.fonts.length
    ? '试着放宽筛选条件，或关闭「只看不缺字」。'
    : '读取本机字库，或拖入 TTF / OTF 文件开始试字。';
  $('btn-empty-local').hidden = state.fonts.length > 0;
  $('btn-empty-file').hidden = state.fonts.length > 0;
  renderMenu();
}

// 逐批按当前排序插入新解析的字体，避免等全部解析完才一次性重绘
function insertEntriesIntoList(entries) {
  if (!entries.length) return;
  const container = $('font-list');
  applyDisplayStyles();
  const visible = entries.filter(matchesFilters).sort(entryComparator);
  const tpl = document.createElement('template');
  for (const e of visible) {
    tpl.innerHTML = fontRowHTML(e);
    const row = tpl.content.firstElementChild;
    const children = container.children;
    let lo = 0;
    let hi = children.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const other = state.keyToEntry.get(children[mid].dataset.key);
      if (other && entryComparator(other, e) < 0) lo = mid + 1;
      else hi = mid;
    }
    container.insertBefore(row, children[lo] || null);
  }
  updateListChrome();
}

function renderList() {
  const list = getFilteredEntries();
  const container = $('font-list');
  applyDisplayStyles();
  container.innerHTML = list.map(fontRowHTML).join('');
  updateListChrome();
}

function renderAll() {
  renderFilters();
  renderSourceInfo();
  renderPresets();
  renderList();
  $('compare-count').textContent = String(state.compare.items.length);
}

/* ---------- Inspector ---------- */
function syncSelectedRow() {
  const list = $('font-list');
  list.querySelectorAll('.font-row.selected').forEach((el) => el.classList.remove('selected'));
  if (!state.selectedKey) return;
  for (const row of list.querySelectorAll('.font-row')) {
    if (row.dataset.key === state.selectedKey) { row.classList.add('selected'); break; }
  }
}

function syncCompareButtons() {
  const keys = new Set(state.compare.items.map((x) => x.key));
  $('font-list').querySelectorAll('[data-act="compare"]').forEach((btn) => {
    const row = btn.closest('.font-row');
    btn.classList.toggle('active', Boolean(row && keys.has(row.dataset.key)));
  });
}

function closeInspector() {
  if (!$('specimen-modal').hidden) closeSpecimenModal();
  state.inspectorToken++;
  state.selectedKey = null;
  $('inspector').classList.remove('has-selection');
  $('inspector').setAttribute('aria-hidden', 'false');
  $('insp-title').textContent = '未选择字体';
  $('insp-title').style.fontFamily = '';
  $('insp-sub').textContent = '点击任意字体查看详情';
  $('insp-close').hidden = true;
  $('insp-tabs').hidden = true;
  $('insp-body').hidden = true;
  $('insp-body').innerHTML = '';
  $('insp-empty').hidden = false;
  syncSelectedRow();
}

async function openInspector(key) {
  const entry = state.keyToEntry.get(key);
  if (!entry) return;
  await entry.facePromise;
  const f = entry.font;
  state.selectedKey = key;
  markRecent(key);
  state.inspectorToken++;
  state.charsetStats = null;
  state.charsetExpanded = false;
  state.inspPostersAll = false;
  $('inspector').classList.add('has-selection');
  $('inspector').setAttribute('aria-hidden', 'false');
  $('insp-close').hidden = false;
  $('insp-tabs').hidden = false;
  $('insp-body').hidden = false;
  $('insp-empty').hidden = true;
  $('insp-title').textContent = f.family;
  $('insp-title').style.fontFamily = `'${entry.alias}', var(--title-font)`;
  $('insp-sub').textContent = `${f.subfamily} · ${f.postscriptName}`;
  syncSelectedRow();
  setInspectorTab(state.inspectorTab, true);
}

function setInspectorTab(tab, force = false) {
  if (!INSP_TABS.has(tab)) return;
  if (!force && tab === state.inspectorTab && state.selectedKey) return;
  if (!$('specimen-modal').hidden) closeSpecimenModal();
  state.inspectorTab = tab;
  saveState('inspector-tab', tab);
  document.querySelectorAll('#insp-tabs button').forEach((b) => {
    const active = b.dataset.inspTab === tab;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  if (!state.selectedKey) return;
  state.inspectorToken++;
  renderInspectorTab();
}

function renderInspectorTab() {
  const entry = state.keyToEntry.get(state.selectedKey);
  if (!entry) return;
  const token = state.inspectorToken;
  switch (state.inspectorTab) {
    case 'posters':
      $('insp-body').innerHTML = renderInspPosters(entry);
      break;
    case 'charsets':
      $('insp-body').innerHTML = `<div class="insp-section">
        <h3>字符集覆盖</h3>
        <div id="charset-box"><p class="muted">正在统计字表覆盖…</p></div>
      </div>`;
      ensureCharsetStats(entry, token);
      break;
    case 'opentype':
      $('insp-body').innerHTML = `<div class="insp-section">
        <h3>OpenType 特性（${entry.font.features.length}）</h3>
        <div id="feature-box">${renderFeatures(entry.font)}</div>
      </div>`;
      break;
    case 'info':
      $('insp-body').innerHTML = renderInspInfo(entry);
      break;
    default:
      $('insp-body').innerHTML = renderInspOverview(entry);
  }
}

function renderInspOverview(entry) {
  const f = entry.font;
  const key = entry.key;
  const cov = f.getCoverage(state.sampleText);
  const axes = f.variableAxes.map((a) => `
    <div class="axis-row"><label>${esc(a.name || a.tag)} (${esc(a.tag)})
      <input type="range" data-axis="${esc(a.tag)}" min="${a.min}" max="${a.max}" step="${Math.max((a.max - a.min) / 100, 0.01)}" value="${a.default}">
    </label></div>`).join('');
  return `
    <div class="insp-section">
      <h3>字形细节 · 当前文案</h3>
      <div class="insp-hero" id="insp-hero" style="font-family:'${entry.alias}',serif;font-size:44px;line-height:1.4">${esc(state.sampleText)}</div>
      <p class="muted" style="font-size:12px;margin:8px 0 0">${cov.status === 'complete'
        ? `不缺字（${cov.supported} 个字符）`
        : `缺 ${cov.missing.length} 字，共 ${cov.total} 个字符`}</p>
    </div>
    ${axes ? `<div class="insp-section"><h3>可变轴（实时预览）</h3><div class="axes-box">${axes}</div></div>` : ''}
    <div class="insp-section">
      <h3>收藏与分组</h3>
      <div class="charset-tools">
        <button type="button" id="insp-fav-btn" class="mini-btn${state.favorites.has(key) ? ' active' : ''}">${state.favorites.has(key) ? '★ 已收藏' : '☆ 收藏字体'}</button>
        <button type="button" id="insp-cmp-btn" class="mini-btn">${state.compare.items.some((x) => x.key === key) ? '移出对比' : '加入对比'}</button>
      </div>
      ${state.groupsOrder.length ? `<div class="charset-tools">
        <select id="insp-group-select" aria-label="选择分组">${state.groupsOrder.filter((g) => state.groups[g]).map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}</select>
        <button type="button" id="insp-add-to-group" class="mini-btn">加入分组</button>
      </div>` : '<p class="muted" style="font-size:12px">可在左侧创建自定义分组。</p>'}
    </div>`;
}

function renderInspPosters(entry) {
  const mode = state.inspSpecimenMode;
  const all = state.inspPostersAll;
  const subtabs = `<div class="insp-subtabs">
    <button type="button" data-sp-mode="design" class="${mode === 'design' ? 'active' : ''}">设计海报</button>
    <button type="button" data-sp-mode="real" class="${mode === 'real' ? 'active' : ''}">场景样张</button>
    <button type="button" data-sp-mode="text" class="${mode === 'text' ? 'active' : ''}">文字样张</button>
  </div>`;
  if (mode === 'design') {
    const list = pickDesignPosters(entry.font, all ? 99 : 6, state.inspPostersSeed);
    state.specimenPreview.items = list.map((p) => ({
      title: p.title,
      meta: p.missing.length ? `缺 ${p.missing.length} 字` : '不缺字',
      html: p.render(),
      kind: 'design',
    }));
    return `<div class="insp-section">
      <h3>设计海报 · 4:5 版式</h3>
      ${subtabs}
      <div class="dp-grid" style="--sp-font:'${entry.alias}',serif">${list.map((p, i) => `
        <div class="dp-tile sp-clickable" data-sp-index="${i}" role="button" tabindex="0" title="点击放大查看">
          ${p.render()}
        </div>`).join('')}</div>
      <div class="charset-tools" style="margin-top:10px">
        <button type="button" id="insp-posters-shuffle" class="mini-btn">换一组</button>
        <button type="button" id="insp-posters-more" class="link-btn">${all ? '收起部分海报' : `展开全部 ${DESIGN_POSTERS.length} 套设计海报`}</button>
      </div>
    </div>`;
  }
  if (mode === 'real') {
    const list = pickSpecimens(entry.font, all ? 99 : 6);
    state.specimenPreview.items = list.map((sp) => ({
      title: sp.title,
      meta: sp.missing.length ? `缺 ${sp.missing.length} 字` : '不缺字',
      html: sp.render(),
    }));
    return `<div class="insp-section">
      <h3>真实场景样张 · 按缺字自动排序</h3>
      ${subtabs}
      <div class="specimen-list" style="--sp-font:'${entry.alias}',serif">${list.map((sp, i) => `
        <div class="specimen-item sp-clickable" data-sp-index="${i}" role="button" tabindex="0" title="点击放大查看">
          ${sp.render()}
        </div>`).join('')}</div>
      <button type="button" id="insp-posters-more" class="link-btn" style="margin-top:10px">${all ? '收起部分样张' : `展开全部 ${SPECIMENS.length} 套场景样张`}</button>
    </div>`;
  }
  const posters = pickPosters(entry.font, all ? 99 : 6);
  state.specimenPreview.items = posters.map((p) => ({
    title: p.kicker,
    meta: p.missing.length ? `缺 ${p.missing.length} 字` : '不缺字',
    html: `<div class="sp-text-sheet">${esc(p.text)}</div>`,
  }));
  return `<div class="insp-section">
    <h3>中文样张 · 自动避开缺字</h3>
    ${subtabs}
      <div class="poster-grid" style="--sp-font:'${entry.alias}',serif">${posters.map((p, i) => `
      <div class="poster-card sp-clickable" data-sp-index="${i}" role="button" tabindex="0" title="点击放大查看">
        <div class="poster-text" style="font-family:'${entry.alias}',serif">${esc(p.text)}</div>
      </div>`).join('')}</div>
    <button type="button" id="insp-posters-more" class="link-btn" style="margin-top:10px">${all ? '收起部分样张' : '展开全部样张'}</button>
  </div>`;
}

/* ---------- Specimen lightbox ---------- */
function openSpecimenModal(index) {
  const items = state.specimenPreview.items;
  if (!items.length) return;
  if (!state.specimenPreview.zoomTouched) {
    state.specimenPreview.zoom = items[index]?.kind === 'design' ? 100 : 140;
  }
  state.specimenPreview.index = Math.max(0, Math.min(items.length - 1, index));
  $('specimen-modal').hidden = false;
  renderSpecimenModal();
}

function closeSpecimenModal() {
  $('specimen-modal').hidden = true;
}

function renderSpecimenModal() {
  const items = state.specimenPreview.items;
  const idx = state.specimenPreview.index;
  const item = items[idx];
  if (!item) return;
  const entry = state.keyToEntry.get(state.selectedKey);
  $('sp-modal-title').textContent = item.title;
  $('sp-modal-sub').textContent = `${entry ? entry.font.family : ''} · ${item.meta} · ${idx + 1} / ${items.length}`;
  const stage = $('sp-modal-stage');
  stage.style.setProperty('--sp-font', entry ? `'${entry.alias}',serif` : 'inherit');
  stage.style.setProperty('--sp-zoom', String(state.specimenPreview.zoom / 100));
  stage.innerHTML = `<div class="sp-modal-canvas${item.kind === 'design' ? ' is-design' : ''}">${item.html}</div>`;
  stage.scrollTop = 0;
  $('sp-modal-prev').disabled = items.length < 2;
  $('sp-modal-next').disabled = items.length < 2;
  $('sp-modal-zoom').value = state.specimenPreview.zoom;
  $('sp-modal-zoom-out').textContent = `${state.specimenPreview.zoom}%`;
}

function stepSpecimen(delta) {
  const len = state.specimenPreview.items.length;
  if (!len) return;
  state.specimenPreview.index = (state.specimenPreview.index + delta + len) % len;
  renderSpecimenModal();
}

function renderInspInfo(entry) {
  const f = entry.font;
  const cov = f.getCoverage(state.sampleText);
  const meta = [
    ['完整名称', f.fullName],
    ['子家族', f.subfamily],
    ['PostScript', f.postscriptName],
    ['字形数', f.numGlyphs.toLocaleString()],
    ['cmap 格式', `format ${f.cmapFormat}`],
    ['单位 / em', f.unitsPerEm],
    ['字重分类', f.weightClass],
    ['设计师', f.designer || '—'],
    ['厂商标识', f.vendor || '—'],
    ['授权信息', f.licenseText || '未声明（请以字体内授权为准）'],
    ['来源', entry.source === 'file' ? `本地文件 ${entry.fileName}` : '本机已安装字体'],
    ['当前文案', cov.status === 'complete' ? `不缺字（${cov.supported}）` : `缺 ${cov.missing.length} 字`],
    ['风格分类', f.style || '其他'],
    ['书写系统', (f.scripts || []).join('、') || '—'],
    ['版本', f.versionName || '—'],
    ['等宽 / 斜体', `${f.isFixedPitch ? '等宽' : '比例'} / ${f.italicAngle ? `${f.italicAngle}°` : '常规'}`],
  ];
  return `<div class="insp-section">
    <h3>字体信息</h3>
    <dl class="meta-grid">${meta.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
  </div>`;
}

async function ensureCharsetStats(entry, token) {
  if (!state.charsets) {
    try { state.charsets = await loadCharsets(); }
    catch (err) {
      const box = $('charset-box');
      if (box && token === state.inspectorToken) box.innerHTML = `<p class="muted">字表加载失败：${esc(err.message)}</p>`;
      return;
    }
  }
  if (token !== state.inspectorToken) return;
  if (state.charsetStats) { renderCharsetResult(entry); return; }
  await runCharsetStats(entry, token);
}

function renderFeatures(f) {
  if (!f.features.length) return '<p class="muted">未检测到可展示的 OpenType 特性。</p>';
  return f.features.map((ft) => {
    const d = describeFeature(ft.tag);
    const samples = f.featureSamples.filter((s) => s.tag === ft.tag);
    return `<div class="feature-item">
      <div class="feature-top">
        <span class="feature-tag">${esc(d.tag)}</span>
        <span class="feature-name">${esc(d.title)}</span>
        <span class="feature-kind">${ft.kind === 'positioning' ? '定位' : '替换'}</span>
      </div>
      <div class="feature-desc">${esc(d.desc)}</div>
      ${samples.length ? `<div class="feature-sample">示例：${samples.map((s) => `${esc(s.from)}<span class="sample-arrow">→</span>${esc(s.to)}`).join('　')}</div>` : ''}
    </div>`;
  }).join('');
}

async function runCharsetStats(entry, token) {
  const box = $('charset-box');
  if (!box) return;
  const allItems = state.charsets.items;
  const defaultItems = allItems.filter((x) => !x.deferred);
  const stats = await computeCharsetStats(entry.font, defaultItems, {
    isCurrent: () => token === state.inspectorToken,
    onProgress: (n) => { if (box) box.innerHTML = `<p class="muted">正在统计字表覆盖… ${n.toLocaleString()} 码点</p>`; },
  });
  if (!stats || token !== state.inspectorToken) return;
  state.charsetStats = stats;
  renderCharsetResult(entry);
}

async function expandCharsets(entry, token) {
  const deferred = state.charsets.items.filter((x) => x.deferred);
  const stats = await computeCharsetStats(entry.font, deferred, {
    isCurrent: () => token === state.inspectorToken,
  });
  if (!stats || token !== state.inspectorToken) return;
  for (const [id, value] of stats) state.charsetStats.set(id, value);
  state.charsetExpanded = true;
  renderCharsetResult(entry);
}

function renderCharsetResult(entry) {
  const box = $('charset-box');
  if (!box || !state.charsetStats) return;
  const items = state.charsets.items.filter((x) => state.charsetStats.has(x.id));
  const byId = Object.fromEntries(items.map((x) => [x.id, x]));
  const rows = items.map((item) => {
    const s = state.charsetStats.get(item.id);
    const pct = s.total ? (s.covered / s.total * 100) : 0;
    return `<div class="charset-row">
      <span title="${esc(item.note || item.source)}">${esc(item.label)}</span>
      <span class="num">${s.covered.toLocaleString()} / ${s.total.toLocaleString()}</span>
      <span class="bar"><i style="width:${pct.toFixed(1)}%"></i></span>
    </div>`;
  }).join('');
  const deferredCount = state.charsets.items.filter((x) => x.deferred && !state.charsetStats.has(x.id)).length;
  box.innerHTML = `<div class="charset-tools">
      <select id="cs-item">${items.map((x) => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join('')}</select>
      <select id="cs-kind">
        <option value="missing">缺失字符</option>
        <option value="covered">已覆盖</option>
        <option value="composed">组合字符</option>
        <option value="unknown">无法判定</option>
      </select>
      <button type="button" id="cs-prev" class="mini-btn">上一页</button>
      <button type="button" id="cs-next" class="mini-btn">下一页</button>
      <span id="cs-page" class="muted" style="font-size:11px"></span>
    </div>
    <div id="cs-glyphs" class="charset-glyphs"></div>
    <div style="margin-top:10px">${rows}</div>
    ${deferredCount ? `<button type="button" id="cs-expand" class="link-btn" style="margin-top:10px">展开 ${deferredCount} 组扩展字表（含 CJK 扩展区，耗时较长）</button>` : ''}`;
  const token = state.inspectorToken;
  let page = 0;
  const PAGE = 128;
  const renderPage = () => {
    const item = byId[$('cs-item').value];
    const kind = $('cs-kind').value;
    const cps = collectCodepoints(item, kind, entry.font, PAGE, page * PAGE);
    $('cs-page').textContent = `${page * PAGE + 1}–${page * PAGE + cps.length}`;
    $('cs-glyphs').innerHTML = cps.length
      ? cps.map((cp) => `<span class="${kind === 'missing' ? 'miss' : kind === 'composed' ? 'comp' : ''}">${esc(String.fromCodePoint(cp))}</span>`).join('')
      : '<span class="muted" style="font-size:12px">暂无字符</span>';
    $('cs-prev').disabled = page === 0;
    $('cs-next').disabled = cps.length < PAGE;
  };
  $('cs-item').addEventListener('change', () => { page = 0; renderPage(); });
  $('cs-kind').addEventListener('change', () => { page = 0; renderPage(); });
  $('cs-prev').addEventListener('click', () => { if (page > 0) { page--; renderPage(); } });
  $('cs-next').addEventListener('click', () => { page++; renderPage(); });
  const expandBtn = $('cs-expand');
  if (expandBtn) expandBtn.addEventListener('click', () => expandCharsets(entry, token));
  renderPage();
}

/* ---------- Compare ---------- */
function openCompare() {
  $('compare-modal').hidden = false;
  renderCompare();
}

function closeCompare() {
  $('compare-modal').hidden = true;
}

function toggleCompare(key) {
  const idx = state.compare.items.findIndex((x) => x.key === key);
  if (idx >= 0) state.compare.items.splice(idx, 1);
  else {
    if (state.compare.items.length >= 4) { toast('最多同时对比 4 款字体'); return; }
    state.compare.items.push({ key, offsetX: 0, offsetY: 0 });
  }
  persistCompare();
  $('compare-count').textContent = String(state.compare.items.length);
  syncCompareButtons();
  if (!$('compare-modal').hidden) renderCompare();
}

function renderCompare() {
  const c = state.compare;
  const stage = $('compare-stage');
  stage.className = `compare-stage mode-${c.mode}${c.dark ? ' dark' : ''}`;
  stage.style.setProperty('--compare-size', `${c.size}px`);
  stage.style.setProperty('--compare-lh', (c.lh / 100).toFixed(2));
  stage.style.setProperty('--compare-ls', `${c.ls}px`);
  document.querySelectorAll('[data-cmode]').forEach((b) => b.classList.toggle('active', b.dataset.cmode === c.mode));
  $('compare-size').value = c.size;
  $('compare-size-out').textContent = `${c.size}px`;
  $('compare-lh').value = c.lh;
  $('compare-lh-out').textContent = (c.lh / 100).toFixed(2);
  $('compare-ls').value = c.ls;
  $('compare-ls-out').textContent = `${c.ls}px`;
  $('compare-dark').checked = c.dark;
  $('compare-text').value = c.text;

  const items = c.items.map((it) => ({ ...it, entry: state.keyToEntry.get(it.key) })).filter((x) => x.entry);
  $('compare-sub').textContent = `· ${items.length} / 4 款`;
  const legend = $('compare-legend');
  if (c.mode === 'overlay' && items.length) {
    legend.hidden = false;
    legend.innerHTML = items.map((it, i) => {
      const f = it.entry.font;
      const cov = f.getCoverage(c.text);
      return `<span class="compare-legend-item">
        <span class="compare-swatch" style="background:${COMPARE_COLORS[i]}"></span>
        <strong>${esc(f.family)}</strong>
        <span class="muted">${esc(f.subfamily)}</span>
        <span class="cov-pill ${cov.status === 'complete' ? '' : cov.status === 'none' ? 'none' : 'partial'}">${cov.status === 'complete' ? '不缺字' : `缺 ${cov.missing.length} 字`}</span>
      </span>`;
    }).join('');
  } else {
    legend.hidden = true;
    legend.innerHTML = '';
  }
  if (!items.length) {
    stage.innerHTML = '<div class="compare-empty">还没有加入对比字体。在字体列表点击「比」即可添加（最多 4 款）。</div>';
    return;
  }
  stage.innerHTML = items.map((it, i) => {
    const f = it.entry.font;
    const cov = f.getCoverage(c.text);
    return `<div class="compare-panel" data-key="${esc(it.key)}">
      <div class="compare-panel-head">
        <span class="compare-swatch" style="background:${COMPARE_COLORS[i]}"></span>
        <strong>${esc(f.family)}</strong>
        <span class="muted">${esc(f.subfamily)}</span>
        <span class="cov-pill ${cov.status === 'complete' ? '' : cov.status === 'none' ? 'none' : 'partial'}" style="margin-left:auto">${cov.status === 'complete' ? '不缺字' : `缺 ${cov.missing.length} 字`}</span>
      </div>
      <div class="compare-body" style="font-family:'${it.entry.alias}',sans-serif;--ox:${it.offsetX || 0}px;--oy:${it.offsetY || 0}px">${esc(c.text)}</div>
    </div>`;
  }).join('');

  if (c.mode === 'overlay') {
    stage.querySelectorAll('.compare-body').forEach((body) => {
      body.addEventListener('pointerdown', (ev) => {
        const panel = body.closest('.compare-panel');
        const idx = items.findIndex((x) => x.key === panel.dataset.key);
        const item = c.items.find((x) => x.key === panel.dataset.key);
        if (!item) return;
        body.setPointerCapture(ev.pointerId);
        body.classList.add('dragging');
        const sx = ev.clientX;
        const sy = ev.clientY;
        const ox0 = item.offsetX || 0;
        const oy0 = item.offsetY || 0;
        const clamp = (v) => Math.max(-200, Math.min(200, Math.round(v * 2) / 2));
        const move = (e) => {
          item.offsetX = clamp(ox0 + e.clientX - sx);
          item.offsetY = clamp(oy0 + e.clientY - sy);
          body.style.setProperty('--ox', `${item.offsetX}px`);
          body.style.setProperty('--oy', `${item.offsetY}px`);
        };
        const up = () => {
          body.classList.remove('dragging');
          body.removeEventListener('pointermove', move);
          body.removeEventListener('pointerup', up);
          body.removeEventListener('pointercancel', up);
          persistCompare();
        };
        body.addEventListener('pointermove', move);
        body.addEventListener('pointerup', up);
        body.addEventListener('pointercancel', up);
      });
    });
  }
}

/* ---------- Events ---------- */
function bindEvents() {
  $('btn-local-fonts').addEventListener('click', scanLocalFonts);
  $('btn-empty-local').addEventListener('click', scanLocalFonts);
  $('btn-open-file').addEventListener('click', () => $('file-input').click());
  $('btn-empty-file').addEventListener('click', () => $('file-input').click());
  $('file-input').addEventListener('change', (e) => {
    handleFiles(e.target.files);
    e.target.value = '';
  });
  $('btn-theme').addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    saveState('theme', state.theme);
    applyTheme();
  });
  $('btn-compare').addEventListener('click', openCompare);
  $('compare-close').addEventListener('click', closeCompare);
  $('compare-modal').addEventListener('click', (e) => {
    if (e.target === $('compare-modal')) closeCompare();
  });
  $('sp-modal-close').addEventListener('click', closeSpecimenModal);
  $('sp-modal-prev').addEventListener('click', () => stepSpecimen(-1));
  $('sp-modal-next').addEventListener('click', () => stepSpecimen(1));
  $('sp-modal-zoom').addEventListener('input', (e) => {
    state.specimenPreview.zoomTouched = true;
    state.specimenPreview.zoom = Number(e.target.value);
    $('sp-modal-stage').style.setProperty('--sp-zoom', String(state.specimenPreview.zoom / 100));
    $('sp-modal-zoom-out').textContent = `${state.specimenPreview.zoom}%`;
  });
  $('specimen-modal').addEventListener('click', (e) => {
    if (e.target === $('specimen-modal')) closeSpecimenModal();
  });
  $('insp-close').addEventListener('click', closeInspector);
  $('insp-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-insp-tab]');
    if (btn) setInspectorTab(btn.dataset.inspTab);
  });

  let searchTimer = 0;
  $('search').addEventListener('input', (e) => {
    state.filters.query = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(renderList, 100);
  });
  $('sort').addEventListener('change', (e) => { state.sort = e.target.value; renderList(); });
  document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
    state.view = b.dataset.view;
    document.querySelectorAll('[data-view]').forEach((x) => x.classList.toggle('active', x === b));
    applyDisplayStyles();
  }));

  $('sample-text').value = state.sampleText;
  let textTimer = 0;
  $('sample-text').addEventListener('input', (e) => {
    state.sampleText = e.target.value;
    saveState('sample-text', state.sampleText);
    clearTimeout(textTimer);
    textTimer = setTimeout(() => {
      if (state.sampleText.trim() && state.sampleText !== state.history[0]) {
        state.history = [state.sampleText, ...state.history].slice(0, 10);
        saveState('history', state.history);
        renderPresets();
      }
      renderList();
      if (state.selectedKey) openInspector(state.selectedKey);
    }, 120);
  });
  $('preset-row').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-preset]');
    if (!btn) return;
    const id = btn.dataset.preset;
    let text = '';
    if (id === '__history') text = state.history[0] || '';
    else {
      const p = PRESETS.find((x) => x.id === id);
      text = p ? p.text : '';
    }
    if (!text) return;
    state.sampleText = text;
    $('sample-text').value = text;
    saveState('sample-text', text);
    renderList();
    if (state.selectedKey) openInspector(state.selectedKey);
  });

  $('font-size').value = state.fontSize;
  $('font-size-out').textContent = `${state.fontSize}px`;
  let sizeSaveTimer = 0;
  $('font-size').addEventListener('input', (e) => {
    state.fontSize = Number(e.target.value);
    $('font-size-out').textContent = `${state.fontSize}px`;
    $('font-list').style.setProperty('--preview-size', `${state.fontSize}px`);
    clearTimeout(sizeSaveTimer);
    sizeSaveTimer = setTimeout(() => saveState('font-size', state.fontSize), 200);
  });
  $('line-height').value = state.lineHeight;
  $('line-height-out').textContent = (state.lineHeight / 100).toFixed(2);
  let lhSaveTimer = 0;
  $('line-height').addEventListener('input', (e) => {
    state.lineHeight = Number(e.target.value);
    $('line-height-out').textContent = (state.lineHeight / 100).toFixed(2);
    $('font-list').style.setProperty('--preview-lh', (state.lineHeight / 100).toFixed(2));
    clearTimeout(lhSaveTimer);
    lhSaveTimer = setTimeout(() => saveState('line-height', state.lineHeight), 200);
  });
  $('letter-spacing').value = state.letterSpacing;
  $('letter-spacing-out').textContent = `${state.letterSpacing}px`;
  let lsSaveTimer = 0;
  $('letter-spacing').addEventListener('input', (e) => {
    state.letterSpacing = Number(e.target.value);
    $('letter-spacing-out').textContent = `${state.letterSpacing}px`;
    $('font-list').style.setProperty('--preview-ls', `${state.letterSpacing}px`);
    clearTimeout(lsSaveTimer);
    lsSaveTimer = setTimeout(() => saveState('letter-spacing', state.letterSpacing), 200);
  });
  $('only-complete').addEventListener('change', (e) => {
    state.onlyComplete = e.target.checked;
    renderList();
  });
  $('dark-canvas').addEventListener('change', (e) => {
    state.darkCanvas = e.target.checked;
    applyDisplayStyles();
  });

  // 筛选侧栏事件委托
  $('sidebar').addEventListener('click', (e) => {
    const del = e.target.closest('[data-del-group]');
    if (del) {
      const name = del.dataset.delGroup;
      if (state.pendingDeleteGroup === name) {
        deleteGroup(name);
      } else {
        cancelPendingDelete();
        state.pendingDeleteGroup = name;
        renderFilters();
        state.pendingDeleteTimer = setTimeout(() => {
          state.pendingDeleteGroup = null;
          state.pendingDeleteTimer = null;
          renderFilters();
        }, 3000);
      }
      return;
    }
    cancelPendingDelete();
    const nav = e.target.closest('[data-nav]');
    if (nav) {
      const mode = nav.dataset.nav;
      state.filters.favOnly = mode === 'favorites';
      state.filters.recentOnly = mode === 'recent';
      renderFilters();
      renderList();
      return;
    }
    const t = e.target.closest('[data-style],[data-script],[data-feature],[data-fav],[data-group]');
    if (t) {
      if (t.dataset.style !== undefined) {
        state.filters.style = t.dataset.style || null;
      } else if (t.dataset.script !== undefined) {
        state.filters.script = t.dataset.script || null;
      } else if (t.dataset.feature) {
        const ft = t.dataset.feature;
        if (state.filters.features.has(ft)) state.filters.features.delete(ft);
        else state.filters.features.add(ft);
      } else if (t.dataset.fav) {
        state.filters.favOnly = !state.filters.favOnly;
        state.filters.recentOnly = false;
      } else if (t.dataset.group !== undefined) {
        state.filters.group = t.dataset.group || null;
      }
      renderFilters();
      renderList();
      return;
    }
  });
  $('btn-add-group').addEventListener('click', () => {
    cancelPendingDelete();
    const name = $('new-group-name').value.trim();
    if (!name) return;
    if (!state.groups[name]) {
      state.groups[name] = [];
      state.groupsOrder.push(name);
      persistGroups();
      renderFilters();
      toast(`已创建分组「${name}」，在字体详情中可加入分组`);
    }
    $('new-group-name').value = '';
  });
  $('btn-reset-filters').addEventListener('click', () => {
    state.filters = { style: null, script: null, features: new Set(), favOnly: false, recentOnly: false, group: null, query: '' };
    $('search').value = '';
    $('only-complete').checked = false;
    state.onlyComplete = false;
    renderFilters();
    renderList();
  });

  // 字体列表事件委托
  $('font-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    const row = e.target.closest('.font-row');
    if (!row) return;
    const key = row.dataset.key;
    if (btn) {
      const act = btn.dataset.act;
      if (act === 'fav') {
        if (state.favorites.has(key)) state.favorites.delete(key);
        else state.favorites.add(key);
        persistFavorites();
        renderFilters();
        renderList();
      } else if (act === 'compare') {
        toggleCompare(key);
      } else if (act === 'detail') {
        openInspector(key);
      }
      return;
    }
    openInspector(key);
  });

  // 详情面板：可变轴与分组
  $('insp-body').addEventListener('input', (e) => {
    const axis = e.target.closest('[data-axis]');
    if (!axis || !state.selectedKey) return;
    const entry = state.keyToEntry.get(state.selectedKey);
    const hero = $('insp-hero');
    if (!entry || !hero) return;
    const settings = {};
    $('insp-body').querySelectorAll('[data-axis]').forEach((el) => {
      settings[el.dataset.axis] = Number(el.value);
    });
    hero.style.fontVariationSettings = Object.entries(settings)
      .map(([k, v]) => `"${k}" ${v}`).join(', ');
  });
  $('insp-body').addEventListener('click', (e) => {
    if (!state.selectedKey) return;
    const key = state.selectedKey;
    if (e.target.closest('#insp-fav-btn')) {
      if (state.favorites.has(key)) state.favorites.delete(key);
      else state.favorites.add(key);
      persistFavorites();
      renderFilters();
      renderList();
      const btn = $('insp-fav-btn');
      if (btn) {
        btn.textContent = state.favorites.has(key) ? '★ 已收藏' : '☆ 收藏字体';
        btn.classList.toggle('active', state.favorites.has(key));
      }
    } else if (e.target.closest('#insp-cmp-btn')) {
      toggleCompare(key);
      const btn = $('insp-cmp-btn');
      if (btn) btn.textContent = state.compare.items.some((x) => x.key === key) ? '移出对比' : '加入对比';
    } else if (e.target.closest('[data-sp-mode]')) {
      state.inspSpecimenMode = e.target.closest('[data-sp-mode]').dataset.spMode;
      state.inspPostersAll = false;
      saveState('inspector-specimen-mode', state.inspSpecimenMode);
      $('insp-body').innerHTML = renderInspPosters(state.keyToEntry.get(key));
    } else if (e.target.closest('#insp-posters-more')) {
      state.inspPostersAll = !state.inspPostersAll;
      $('insp-body').innerHTML = renderInspPosters(state.keyToEntry.get(key));
    } else if (e.target.closest('#insp-posters-shuffle')) {
      state.inspPostersSeed++;
      state.inspPostersAll = false;
      $('insp-body').innerHTML = renderInspPosters(state.keyToEntry.get(key));
    } else if (e.target.closest('#insp-add-to-group')) {
      const group = $('insp-group-select')?.value;
      if (!group) return;
      if (!state.groups[group]) state.groups[group] = [];
      if (!state.groups[group].includes(key)) {
        state.groups[group].push(key);
        persistGroups();
        renderFilters();
        toast(`已加入分组「${group}」`);
      }
    } else {
      const card = e.target.closest('[data-sp-index]');
      if (card) openSpecimenModal(Number(card.dataset.spIndex));
    }
  });
  $('insp-body').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const card = e.target.closest('[data-sp-index]');
    if (!card) return;
    e.preventDefault();
    openSpecimenModal(Number(card.dataset.spIndex));
  });

  // 对比控制
  document.querySelectorAll('[data-cmode]').forEach((b) => b.addEventListener('click', () => {
    state.compare.mode = b.dataset.cmode;
    persistCompare();
    renderCompare();
  }));
  $('compare-size').addEventListener('input', (e) => {
    state.compare.size = Number(e.target.value);
    $('compare-size-out').textContent = `${state.compare.size}px`;
    persistCompare();
    renderCompare();
  });
  $('compare-lh').addEventListener('input', (e) => {
    state.compare.lh = Number(e.target.value);
    $('compare-lh-out').textContent = (state.compare.lh / 100).toFixed(2);
    persistCompare();
    renderCompare();
  });
  $('compare-ls').addEventListener('input', (e) => {
    state.compare.ls = Number(e.target.value);
    $('compare-ls-out').textContent = `${state.compare.ls}px`;
    persistCompare();
    renderCompare();
  });
  $('compare-dark').addEventListener('change', (e) => {
    state.compare.dark = e.target.checked;
    persistCompare();
    renderCompare();
  });
  $('compare-text').addEventListener('input', (e) => {
    state.compare.text = e.target.value;
    persistCompare();
    renderCompare();
  });
  $('compare-clear').addEventListener('click', () => {
    state.compare.items = [];
    persistCompare();
    $('compare-count').textContent = '0';
    syncCompareButtons();
    renderCompare();
  });

  // 拖放文件
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragDepth++;
    $('drop-overlay').hidden = false;
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) $('drop-overlay').hidden = true;
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    $('drop-overlay').hidden = true;
    if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
  });

  // 缓存管理
  $('btn-rescan').addEventListener('click', () => { rescanLocalFonts(); });
  $('btn-clear-cache').addEventListener('click', () => { handleClearCache(); });

  // 快捷键
  window.addEventListener('keydown', (e) => {
    const inInput = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
    const spOpen = !$('specimen-modal').hidden;
    if (spOpen && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      stepSpecimen(e.key === 'ArrowLeft' ? -1 : 1);
    } else if (e.key === '/' && !inInput) { e.preventDefault(); $('search').focus(); }
    else if (e.key === 'Escape') {
      if (spOpen) closeSpecimenModal();
      else if (!$('compare-modal').hidden) closeCompare();
      else if (state.selectedKey) closeInspector();
    } else if (e.key.toLowerCase() === 'c' && !inInput && !spOpen && !e.ctrlKey && !e.metaKey && !e.altKey) {
      openCompare();
    }
  });
}

async function init() {
  applyTheme();
  bindEvents();
  try {
    state.charsets = await loadCharsets();
    updateCharsetSamples();
  } catch (err) {
    console.warn('字表加载失败', err);
  }
  recomputeDerived();
  const restored = await restoreCachedFonts();
  renderAll();
  if (restored) toast(`已从本机缓存恢复 ${restored} 款字体`);
  if (!getLocalFontsQuery()) {
    notice('当前浏览器环境不支持「读取本机字体」：请使用桌面版 Chrome / Edge 打开本页（HTTPS 或 localhost），或把 .ttf / .otf 字体文件直接拖进页面。');
  } else {
    syncLocalFontsQuietly();
  }
}

init();
