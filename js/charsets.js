// 字符集字表加载与覆盖率统计（按需动态加载，分帧不阻塞主线程）

let catalogPromise = null;
let itemsCache = null;

function mergeRanges(list) {
  const all = list.flat().sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const [a, b] of all) {
    if (out.length && a <= out[out.length - 1][1] + 1) {
      out[out.length - 1][1] = Math.max(out[out.length - 1][1], b);
    } else {
      out.push([a, b]);
    }
  }
  return out;
}

export async function loadCharsets() {
  if (itemsCache) return itemsCache;
  if (!catalogPromise) {
    catalogPromise = import('./charsets-data.js').then((m) => m.charsetCatalog);
  }
  const catalog = await catalogPromise;
  const byId = new Map(catalog.items.map((x) => [x.id, x]));
  const items = catalog.items.map((item) => {
    const ranges = item.derivedFrom
      ? mergeRanges(item.derivedFrom.map((id) => byId.get(id).ranges))
      : item.ranges;
    const total = item.derivedFrom
      ? ranges.reduce((sum, [a, b]) => sum + (b - a + 1), 0)
      : item.total;
    return { ...item, ranges, total };
  });
  itemsCache = { unicode: catalog.unicode, samples: catalog.samples, items };
  return itemsCache;
}

// 组合字符回退：基础字 + 附加符有时能拼出目标字
export function resolveCharacter(font, cp) {
  const direct = font.hasGlyph(cp);
  if (direct === true) return 'direct';
  if (direct === false) {
    const ch = String.fromCodePoint(cp);
    const nfc = ch.normalize('NFC');
    const nfd = ch.normalize('NFD');
    if (nfc !== ch && Array.from(nfc).every((c) => font.hasGlyph(c.codePointAt(0)) === true)) {
      return 'composed';
    }
    if (nfd !== ch && Array.from(nfd).every((c) => font.hasGlyph(c.codePointAt(0)) === true)) {
      return 'composed';
    }
    return 'missing';
  }
  return 'unknown';
}

function yieldFrame() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * 统计指定字表在字体中的覆盖情况
 * @param {object} font 解析后的字体对象，需提供 hasGlyph(cp)
 * @param {Array} items 字表列表
 * @param {object} opts { isCurrent, onProgress }
 */
export async function computeCharsetStats(font, items, opts = {}) {
  const cache = new Map();
  const hasGlyph = (cp) => {
    if (cache.has(cp)) return cache.get(cp);
    const v = font.hasGlyph(cp);
    cache.set(cp, v);
    return v;
  };

  const results = new Map();
  let checked = 0;
  for (const item of items) {
    if (opts.isCurrent && !opts.isCurrent()) return null;
    let covered = 0;
    let composed = 0;
    let unknown = 0;
    for (const [start, end] of item.ranges) {
      for (let cp = start; cp <= end; cp++) {
        const d = hasGlyph(cp);
        if (d === true) covered++;
        else if (d === null) unknown++;
        else {
          const ch = String.fromCodePoint(cp);
          const nfc = ch.normalize('NFC');
          const nfd = ch.normalize('NFD');
          if ((nfc !== ch && Array.from(nfc).every((c) => hasGlyph(c.codePointAt(0)) === true)) ||
              (nfd !== ch && Array.from(nfd).every((c) => hasGlyph(c.codePointAt(0)) === true))) {
            composed++;
          }
        }
        checked++;
        if (checked % 4096 === 0) {
          if (opts.onProgress) opts.onProgress(checked);
          await yieldFrame();
          if (opts.isCurrent && !opts.isCurrent()) return null;
        }
      }
    }
    results.set(item.id, {
      total: item.total,
      covered,
      composed,
      unknown,
      missing: item.total - covered - composed - unknown,
    });
  }
  if (opts.onProgress) opts.onProgress(checked);
  return results;
}

// 取某个字表中缺失/覆盖的码点列表（用于详情分页展示）
export function collectCodepoints(item, statsKind, font, limit = 128, offset = 0) {
  const out = [];
  let skipped = 0;
  const wants = (cp) => {
    const d = font.hasGlyph(cp);
    if (d === null) return statsKind === 'unknown';
    if (d === true) return statsKind === 'covered';
    if (statsKind === 'missing') return true;
    if (statsKind === 'composed') {
      const ch = String.fromCodePoint(cp);
      const nfc = ch.normalize('NFC');
      const nfd = ch.normalize('NFD');
      return (nfc !== ch && Array.from(nfc).every((c) => font.hasGlyph(c.codePointAt(0)) === true)) ||
             (nfd !== ch && Array.from(nfd).every((c) => font.hasGlyph(c.codePointAt(0)) === true));
    }
    return false;
  };
  for (const [start, end] of item.ranges) {
    for (let cp = start; cp <= end; cp++) {
      if (!wants(cp)) continue;
      if (skipped < offset) { skipped++; continue; }
      out.push(cp);
      if (out.length >= limit) return out;
    }
  }
  return out;
}

export function totalChars(font) {
  return font.numGlyphs || 0;
}
