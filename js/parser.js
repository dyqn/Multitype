// 自研 SFNT 字体解析器：name / cmap / head / maxp / post / OS/2 / fvar / GSUB / GPOS / ttcf
// 全部在浏览器本地完成，字体文件不上传

const UTF16BE = 'utf-16be';
const MAX_SUBSTITUTIONS = 12000;

function createDecoder(encoding) {
  try { return new TextDecoder(encoding); } catch { return new TextDecoder('utf-8'); }
}

function decodeNameBytes(bytes, platformID, encodingID) {
  if (platformID === 3 || platformID === 0) {
    if (platformID === 0 || encodingID === 0 || encodingID === 1 || encodingID === 10) {
      return createDecoder(UTF16BE).decode(bytes);
    }
    if (encodingID === 2) return createDecoder('shift_jis').decode(bytes);
    if (encodingID === 3) return createDecoder('gb18030').decode(bytes);
    if (encodingID === 4) return createDecoder('big5').decode(bytes);
    if (encodingID === 5) return createDecoder('euc-kr').decode(bytes);
    return createDecoder(UTF16BE).decode(bytes);
  }
  if (platformID === 1) {
    if (encodingID === 0) return createDecoder('macintosh').decode(bytes);
    if (encodingID === 1) return createDecoder('shift_jis').decode(bytes);
    if (encodingID === 2) return createDecoder('big5').decode(bytes);
    if (encodingID === 3) return createDecoder('euc-kr').decode(bytes);
    if (encodingID === 25) return createDecoder('gb18030').decode(bytes);
    return createDecoder('macintosh').decode(bytes);
  }
  if (platformID === 2 && (encodingID === 0 || encodingID === 1)) {
    return createDecoder(encodingID === 0 ? 'ascii' : UTF16BE).decode(bytes);
  }
  return createDecoder(UTF16BE).decode(bytes);
}

function languageScore(platformID, languageID) {
  if (platformID === 3) {
    if ([2052, 1028, 3076, 4100, 5124].includes(languageID)) return 100; // zh
    if (languageID === 1033 || languageID === 0x0409) return 70; // en
    if (languageID === 1041) return 45; // ja
    if (languageID === 1042) return 40; // ko
    return 30;
  }
  if (platformID === 1) {
    if ([19, 33].includes(languageID)) return 100; // zh (Mac)
    if (languageID === 0 || languageID === 11) return 70; // en
    if (languageID === 17) return 45; // ja
    if (languageID === 23) return 40; // ko
    return 30;
  }
  return 50;
}

function platformScore(platformID, encodingID) {
  if (platformID === 3 && (encodingID === 1 || encodingID === 10)) return 30;
  if (platformID === 0) return 25;
  if (platformID === 3) return 20;
  if (platformID === 1 && encodingID === 0) return 15;
  return 10;
}

function parseNameTable(view, offset, length) {
  const format = view.getUint16(offset);
  const count = view.getUint16(offset + 2);
  const stringOffset = offset + view.getUint16(offset + 4);
  const records = new Map();
  for (let i = 0; i < count; i++) {
    const p = offset + 6 + i * 12;
    if (p + 12 > offset + length) break;
    const platformID = view.getUint16(p);
    const encodingID = view.getUint16(p + 2);
    const languageID = view.getUint16(p + 4);
    const nameID = view.getUint16(p + 6);
    const strLen = view.getUint16(p + 8);
    const strOff = view.getUint16(p + 10);
    const start = stringOffset + strOff;
    if (start + strLen > offset + length) continue;
    const bytes = new Uint8Array(view.buffer, view.byteOffset + start, strLen);
    let value;
    try { value = decodeNameBytes(bytes, platformID, encodingID).replace(/\0/g, '').trim(); }
    catch { continue; }
    if (!value) continue;
    if (!records.has(nameID)) records.set(nameID, []);
    const list = records.get(nameID);
    list.push({
      value,
      score: languageScore(platformID, languageID) * 10 + platformScore(platformID, encodingID),
      platformID, languageID,
    });
  }
  for (const list of records.values()) list.sort((a, b) => b.score - a.score);
  return records;
}

function pickName(records, ids) {
  for (const id of ids) {
    const list = records.get(id);
    if (list && list.length) return list[0].value;
  }
  return '';
}

function allNames(records, id) {
  return (records.get(id) || []).map((x) => x.value);
}

function parseCmapFormat4(view, subOffset) {
  const segCountX2 = view.getUint16(subOffset + 6);
  const segCount = segCountX2 / 2;
  const endBase = subOffset + 14;
  const startBase = endBase + segCountX2 + 2;
  const deltaBase = startBase + segCountX2;
  const rangeBase = deltaBase + segCountX2;
  const glyphArrayBase = rangeBase + segCountX2;
  return (cp) => {
    if (cp > 0xffff) return 0;
    for (let i = 0; i < segCount; i++) {
      const end = view.getUint16(endBase + i * 2);
      if (cp > end) continue;
      const start = view.getUint16(startBase + i * 2);
      if (cp < start) return 0;
      const delta = view.getInt16(deltaBase + i * 2);
      const rangeOffset = view.getUint16(rangeBase + i * 2);
      if (rangeOffset === 0) return (cp + delta) & 0xffff;
      const addr = rangeBase + i * 2 + rangeOffset + (cp - start) * 2;
      if (addr + 2 > view.byteLength) return 0;
      const gid = view.getUint16(addr);
      return gid === 0 ? 0 : (gid + delta) & 0xffff;
    }
    return 0;
  };
}

function parseCmapFormat12(view, subOffset, fixed) {
  const numGroups = view.getUint32(subOffset + 12);
  const groupsBase = subOffset + 16;
  return (cp) => {
    let lo = 0;
    let hi = numGroups - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const p = groupsBase + mid * 12;
      if (p + 12 > view.byteLength) return 0;
      const start = view.getUint32(p);
      const end = view.getUint32(p + 4);
      if (cp < start) hi = mid - 1;
      else if (cp > end) lo = mid + 1;
      else return fixed ? view.getUint32(p + 8) : (view.getUint32(p + 8) + (cp - start));
    }
    return 0;
  };
}

function parseCmapFormat6(view, subOffset) {
  const firstCode = view.getUint16(subOffset + 6);
  const entryCount = view.getUint16(subOffset + 8);
  return (cp) => {
    const idx = cp - firstCode;
    if (idx < 0 || idx >= entryCount) return 0;
    return view.getUint16(subOffset + 10 + idx * 2);
  };
}

function parseCmapFormat0(view, subOffset) {
  return (cp) => (cp < 0 || cp > 255 ? 0 : view.getUint8(subOffset + 6 + cp));
}

function buildCmap(view, offset, length) {
  const numTables = view.getUint16(offset + 2);
  const candidates = [];
  for (let i = 0; i < numTables; i++) {
    const p = offset + 4 + i * 8;
    if (p + 8 > offset + length) break;
    const platformID = view.getUint16(p);
    const encodingID = view.getUint16(p + 2);
    const subOffset = offset + view.getUint32(p + 4);
    if (subOffset + 2 > view.byteLength) continue;
    const format = view.getUint16(subOffset);
    let priority = 0;
    if (format === 12 && ((platformID === 3 && encodingID === 10) || (platformID === 0 && encodingID === 4))) priority = 95;
    else if (format === 13 && platformID === 3 && encodingID === 10) priority = 88;
    else if (format === 4 && platformID === 3 && encodingID === 1) priority = 80;
    else if (format === 12) priority = 75;
    else if (format === 4 && platformID === 0) priority = 70;
    else if (format === 4) priority = 60;
    else if (format === 6) priority = 35;
    else if (format === 0) priority = 20;
    else if (format === 13) priority = 25;
    if (priority > 0) candidates.push({ priority, format, subOffset, lookup: null });
  }
  candidates.sort((a, b) => b.priority - a.priority);
  for (const c of candidates) {
    try {
      if (c.format === 12) c.lookup = parseCmapFormat12(view, c.subOffset, false);
      else if (c.format === 13) c.lookup = parseCmapFormat12(view, c.subOffset, true);
      else if (c.format === 4) c.lookup = parseCmapFormat4(view, c.subOffset);
      else if (c.format === 6) c.lookup = parseCmapFormat6(view, c.subOffset);
      else if (c.format === 0) c.lookup = parseCmapFormat0(view, c.subOffset);
      if (c.lookup) return c;
    } catch { /* 尝试下一个子表 */ }
  }
  return null;
}

function mergeRanges(ranges) {
  if (!ranges.length) return [];
  ranges.sort((a, b) => a[0] - b[0]);
  const out = [ranges[0].slice()];
  for (let i = 1; i < ranges.length; i++) {
    const [s, e] = ranges[i];
    const last = out[out.length - 1];
    if (s <= last[1] + 1) { if (e > last[1]) last[1] = e; }
    else out.push([s, e]);
  }
  return out;
}

// 从选中的 cmap 子表直接提取「有字形」的码点区间，用于IndexedDB缓存与精确缺字检测
function extractCmapRanges(view, cmap, numGlyphs) {
  const maxGid = numGlyphs || 65535;
  const ranges = [];
  const add = (s, e) => { if (e >= s) ranges.push([s, e]); };
  try {
    if (cmap.format === 12 || cmap.format === 13) {
      const numGroups = view.getUint32(cmap.subOffset + 12);
      const base = cmap.subOffset + 16;
      for (let i = 0; i < numGroups && base + i * 12 + 12 <= view.byteLength; i++) {
        const p = base + i * 12;
        const start = view.getUint32(p);
        const end = view.getUint32(p + 4);
        const startGid = view.getUint32(p + 8);
        if (end < start || startGid <= 0 || startGid >= maxGid) continue;
        add(start, Math.min(end, start + maxGid - startGid - 1));
      }
    } else if (cmap.format === 4) {
      const segCountX2 = view.getUint16(cmap.subOffset + 6);
      const segCount = segCountX2 / 2;
      const endBase = cmap.subOffset + 14;
      const startBase = endBase + segCountX2 + 2;
      const deltaBase = startBase + segCountX2;
      const rangeBase = deltaBase + segCountX2;
      for (let i = 0; i < segCount; i++) {
        const end = view.getUint16(endBase + i * 2);
        const start = view.getUint16(startBase + i * 2);
        if (end < start || start === 0xffff) continue;
        const delta = view.getInt16(deltaBase + i * 2);
        const rangeOffset = view.getUint16(rangeBase + i * 2);
        let runStart = -1;
        for (let cp = start; cp <= end; cp++) {
          let gid;
          if (rangeOffset === 0) gid = (cp + delta) & 0xffff;
          else {
            const addr = rangeBase + i * 2 + rangeOffset + (cp - start) * 2;
            const raw = addr + 2 <= view.byteLength ? view.getUint16(addr) : 0;
            gid = raw === 0 ? 0 : (raw + delta) & 0xffff;
          }
          if (gid > 0 && gid < maxGid) {
            if (runStart < 0) runStart = cp;
          } else if (runStart >= 0) {
            add(runStart, cp - 1);
            runStart = -1;
          }
        }
        if (runStart >= 0) add(runStart, end);
      }
    } else if (cmap.format === 6) {
      const first = view.getUint16(cmap.subOffset + 6);
      const count = view.getUint16(cmap.subOffset + 8);
      let runStart = -1;
      for (let i = 0; i < count; i++) {
        const gid = view.getUint16(cmap.subOffset + 10 + i * 2);
        const cp = first + i;
        if (gid > 0 && gid < maxGid) { if (runStart < 0) runStart = cp; }
        else if (runStart >= 0) { add(runStart, cp - 1); runStart = -1; }
      }
      if (runStart >= 0) add(runStart, first + count - 1);
    } else if (cmap.format === 0) {
      let runStart = -1;
      for (let cp = 0; cp < 256; cp++) {
        const gid = view.getUint8(cmap.subOffset + 6 + cp);
        if (gid > 0 && gid < maxGid) { if (runStart < 0) runStart = cp; }
        else if (runStart >= 0) { add(runStart, cp - 1); runStart = -1; }
      }
      if (runStart >= 0) add(runStart, 255);
    }
  } catch { return []; }
  return mergeRanges(ranges);
}

function hasGlyphFromRanges(ranges) {
  return (cp) => {
    if (!ranges || !ranges.length) return false;
    let lo = 0;
    let hi = ranges.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const [s, e] = ranges[mid];
      if (cp < s) hi = mid - 1;
      else if (cp > e) lo = mid + 1;
      else return true;
    }
    return false;
  };
}

function createCoverage(hasGlyph) {
  let covCacheText = null;
  let covCache = null;
  return (text) => {
    if (text === covCacheText && covCache) return covCache;
    const chars = Array.from(text || '');
    const unique = new Map();
    for (const ch of chars) {
      const cp = ch.codePointAt(0);
      if (!unique.has(cp)) unique.set(cp, ch);
    }
    const missing = [];
    let supported = 0;
    let unknown = 0;
    for (const [cp, ch] of unique) {
      if (/[\s\u0000-\u001f\u007f-\u009f\u200b-\u200f\uFE00-\uFE0F\u{E0100}-\u{E01EF}]/u.test(ch)) continue;
      const r = hasGlyph(cp);
      if (r === true) supported++;
      else if (r === null) unknown++;
      else missing.push(ch);
    }
    const total = supported + missing.length + unknown;
    const status = unknown > 0 && supported === 0 && missing.length === 0
      ? 'unknown'
      : missing.length === 0 ? (unknown > 0 ? 'partial' : 'complete')
      : supported === 0 ? 'none' : 'partial';
    covCache = { status, missing, supported, unknown, total };
    covCacheText = text;
    return covCache;
  };
}

function parseFvar(view, offset, records) {
  const axesOffset = offset + view.getUint16(offset + 4);
  const axisCount = view.getUint16(offset + 8);
  const axisSize = view.getUint16(offset + 10);
  const instanceCount = view.getUint16(offset + 12);
  const instanceSize = view.getUint16(offset + 14);
  const axes = [];
  for (let i = 0; i < axisCount && axisSize >= 20; i++) {
    const p = axesOffset + i * axisSize;
    if (p + 20 > view.byteLength) break;
    const tag = String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + p, 4));
    axes.push({
      tag,
      min: view.getInt32(p + 4) / 65536,
      default: view.getInt32(p + 8) / 65536,
      max: view.getInt32(p + 12) / 65536,
      hidden: Boolean(view.getUint16(p + 16) & 0x0002),
      name: pickName(records, [view.getUint16(p + 18)]),
    });
  }
  const instancesBase = axesOffset + axisCount * axisSize;
  const instances = [];
  for (let i = 0; i < instanceCount && instanceSize >= 6 + axisCount * 4; i++) {
    const p = instancesBase + i * instanceSize;
    if (p + instanceSize > view.byteLength) break;
    const nameID = view.getUint16(p);
    const coords = [];
    for (let a = 0; a < axisCount; a++) coords.push(view.getInt32(p + 6 + a * 4) / 65536);
    const psID = instanceSize >= 6 + axisCount * 4 + 2
      ? view.getUint16(p + 6 + axisCount * 4) : 0;
    instances.push({
      name: pickName(records, [nameID]),
      postscriptName: psID ? pickName(records, [psID]) : '',
      coordinates: coords,
    });
  }
  return { axes, instances };
}

function readCoverage(view, offset) {
  const format = view.getUint16(offset);
  const glyphs = [];
  if (format === 1) {
    const count = view.getUint16(offset + 2);
    for (let i = 0; i < count; i++) glyphs.push(view.getUint16(offset + 4 + i * 2));
  } else if (format === 2) {
    const count = view.getUint16(offset + 2);
    for (let i = 0; i < count; i++) {
      const p = offset + 4 + i * 6;
      const start = view.getUint16(p);
      const end = view.getUint16(p + 2);
      for (let g = start; g <= end; g++) glyphs.push(g);
    }
  }
  return glyphs;
}

function parseLayoutTables(view, tables, reverseCmap) {
  const gsub = tables.get('GSUB');
  const gpos = tables.get('GPOS');
  const features = [];
  const samples = [];

  function collectTags(table, kind) {
    if (!table) return;
    const { offset, length } = table;
    if (offset + 10 > view.byteLength) return;
    const scriptListOffset = offset + view.getUint16(offset + 4);
    const featureListOffset = offset + view.getUint16(offset + 6);
    const featureCount = view.getUint16(featureListOffset);
    const featureTags = [];
    for (let i = 0; i < featureCount; i++) {
      const p = featureListOffset + 2 + i * 6;
      if (p + 6 > offset + length) break;
      featureTags.push(String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + p, 4)));
    }
    const enabled = new Set();
    const scriptCount = view.getUint16(scriptListOffset);
    for (let i = 0; i < scriptCount; i++) {
      const p = scriptListOffset + 2 + i * 6;
      if (p + 6 > view.byteLength) break;
      const scriptOffset = scriptListOffset + view.getUint16(p + 4);
      if (scriptOffset + 4 > view.byteLength) continue;
      const defaultLang = view.getUint16(scriptOffset);
      const langSysOffsets = [];
      if (defaultLang) langSysOffsets.push(scriptOffset + defaultLang);
      const langCount = view.getUint16(scriptOffset + 2);
      for (let j = 0; j < langCount; j++) {
        const lp = scriptOffset + 4 + j * 6;
        if (lp + 6 > view.byteLength) break;
        langSysOffsets.push(scriptOffset + view.getUint16(lp + 4));
      }
      for (const ls of langSysOffsets) {
        if (ls + 4 > view.byteLength) continue;
        const count = view.getUint16(ls + 4);
        for (let k = 0; k < count; k++) {
          const idx = view.getUint16(ls + 6 + k * 2);
          if (featureTags[idx]) enabled.add(featureTags[idx]);
        }
      }
    }
    for (const tag of enabled) {
      if (!features.some((f) => f.tag === tag)) {
        features.push({ tag, kind });
      }
    }
  }

  collectTags(gsub, 'substitution');
  collectTags(gpos, 'positioning');

  // 展开 GSUB Lookup Type 1 / Type 4 的替换示例
  if (gsub && reverseCmap) {
    try {
      const lookupListOffset = gsub.offset + view.getUint16(gsub.offset + 8);
      const lookupCount = view.getUint16(lookupListOffset);
      const featureListOffset = gsub.offset + view.getUint16(gsub.offset + 6);
      const featureCount = view.getUint16(featureListOffset);
      const lookupToFeatures = new Map();
      for (let i = 0; i < featureCount; i++) {
        const p = featureListOffset + 2 + i * 6;
        const tag = String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + p, 4));
        const fOff = featureListOffset + view.getUint16(p + 4);
        const n = view.getUint16(fOff + 2);
        for (let k = 0; k < n; k++) {
          const li = view.getUint16(fOff + 4 + k * 2);
          if (!lookupToFeatures.has(li)) lookupToFeatures.set(li, tag);
        }
      }
      const glyphText = (gid) => reverseCmap.get(gid) || '';
      let budget = MAX_SUBSTITUTIONS;
      for (let li = 0; li < lookupCount; li++) {
        const lookupOffset = lookupListOffset + view.getUint16(lookupListOffset + 2 + li * 2);
        const lookupType = view.getUint16(lookupOffset);
        const subCount = view.getUint16(lookupOffset + 4);
        const tag = lookupToFeatures.get(li);
        if (!tag || !['liga', 'dlig', 'clig', 'hlig', 'rlig', 'ss01', 'ss02', 'ss03', 'ss04', 'aalt', 'salt', 'calt'].includes(tag)) continue;
        for (let si = 0; si < subCount && budget > 0; si++) {
          const subOffset = lookupOffset + view.getUint16(lookupOffset + 6 + si * 2);
          if (lookupType === 1) {
            const fmt = view.getUint16(subOffset);
            const cov = readCoverage(view, subOffset + view.getUint16(subOffset + 2));
            const mapping = new Map();
            if (fmt === 1) {
              const delta = view.getInt16(subOffset + 4);
              for (const g of cov) mapping.set(g, (g + delta + 0x10000) & 0xffff);
            } else if (fmt === 2) {
              const count = view.getUint16(subOffset + 4);
              for (let k = 0; k < count && k < cov.length; k++) {
                mapping.set(cov[k], view.getUint16(subOffset + 6 + k * 2));
              }
            }
            for (const [from, to] of mapping) {
              const a = glyphText(from);
              const b = glyphText(to);
              if (a && b && a !== b && samples.filter((s) => s.tag === tag).length < 3) {
                samples.push({ tag, from: a, to: b });
              }
              if (--budget <= 0) break;
            }
          } else if (lookupType === 4) {
            const cov = readCoverage(view, subOffset + view.getUint16(subOffset + 2));
            const setCount = view.getUint16(subOffset + 4);
            for (let ci = 0; ci < setCount && ci < cov.length && budget > 0; ci++) {
              const setOffset = subOffset + view.getUint16(subOffset + 6 + ci * 2);
              const ligCount = view.getUint16(setOffset);
              const first = glyphText(cov[ci]);
              for (let k = 0; k < ligCount && budget > 0; k++) {
                const ligOffset = setOffset + view.getUint16(setOffset + 2 + k * 2);
                const ligGlyph = view.getUint16(ligOffset);
                const compCount = view.getUint16(ligOffset + 2);
                let source = first;
                let ok = Boolean(first);
                for (let c = 1; c < compCount; c++) {
                  const ch = glyphText(view.getUint16(ligOffset + 4 + (c - 1) * 2));
                  if (!ch) { ok = false; break; }
                  source += ch;
                }
                const target = glyphText(ligGlyph);
                if (ok && target && source !== target && samples.filter((s) => s.tag === tag).length < 3) {
                  samples.push({ tag, from: source, to: target });
                }
                budget--;
              }
            }
          }
        }
      }
    } catch { /* 特性示例为增强信息，失败不影响主流程 */ }
  }

  return { features, samples };
}

export function readSfntTableDirectory(view, sfntOffset = 0) {
  const tag = String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + sfntOffset, 4));
  const tables = new Map();
  let version = tag;
  let fontOffset = sfntOffset;
  let collectionFonts = [];

  if (tag === 'ttcf') {
    const numFonts = view.getUint32(sfntOffset + 8);
    for (let i = 0; i < numFonts; i++) {
      const off = view.getUint32(sfntOffset + 12 + i * 4);
      collectionFonts.push({ offset: off, tables: readSingleDirectory(view, off) });
    }
    version = 'ttcf';
  } else {
    tables.set('__directory', readSingleDirectory(view, sfntOffset));
    fontOffset = sfntOffset;
  }
  return { version, tables: tables.get('__directory') || collectionFonts[0]?.tables, collectionFonts, fontOffset };
}

function readSingleDirectory(view, offset) {
  const numTables = view.getUint16(offset + 4);
  const tables = new Map();
  for (let i = 0; i < numTables; i++) {
    const p = offset + 12 + i * 16;
    if (p + 16 > view.byteLength) break;
    const tag = String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + p, 4));
    const tableOffset = view.getUint32(p + 8);
    const tableLength = view.getUint32(p + 12);
    tables.set(tag, { offset: tableOffset, length: tableLength });
  }
  return tables;
}

/**
 * 解析单个字体（ArrayBuffer）
 * options.collectionIndex / options.postscriptName 用于 TTC 选字面
 */
export async function parseFontBuffer(buffer, options = {}) {
  const view = new DataView(buffer);
  if (view.byteLength < 12) throw new Error('文件过小，不是有效的字体文件');

  const dir = readSfntTableDirectory(view, 0);
  let tables = dir.tables;
  let sfntVersion = dir.version;

  if (dir.version === 'ttcf') {
    let chosen = dir.collectionFonts[0];
    if (options.postscriptName || options.collectionIndex != null) {
      const match = dir.collectionFonts.find((entry, index) => {
        if (options.collectionIndex != null && index !== options.collectionIndex) return false;
        const nameT = entry.tables.get('name');
        if (!nameT) return index === options.collectionIndex;
        const recs = parseNameTable(view, nameT.offset, nameT.length);
        return pickName(recs, [6, 4, 1]) === options.postscriptName;
      });
      if (match) chosen = match;
    }
    tables = chosen.tables;
    const firstTag = String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + chosen.offset, 4));
    sfntVersion = firstTag;
  }

  if (!tables || !tables.has('name') || !tables.has('cmap')) {
    throw new Error('不支持的字体格式：缺少 name 或 cmap 表（暂不支持 WOFF/WOFF2 压缩字体）');
  }

  const nameTable = tables.get('name');
  const records = parseNameTable(view, nameTable.offset, nameTable.length);
  const cmap = buildCmap(view, tables.get('cmap').offset, tables.get('cmap').length);

  const family = pickName(records, [16, 1, 21]) || '未命名字体';
  const subfamily = pickName(records, [17, 2, 22]) || 'Regular';
  const fullName = pickName(records, [4, 1]) || family;
  const postscriptName = pickName(records, [6, 3, 4]) || family.replace(/\s+/g, '-');
  const designer = pickName(records, [9, 11]);
  const licenseText = pickName(records, [13, 14]);
  const versionName = pickName(records, [5]);

  const head = tables.get('head');
  const maxp = tables.get('maxp');
  const post = tables.get('post');
  const os2 = tables.get('OS/2');
  const fvarT = tables.get('fvar');

  const unitsPerEm = head ? view.getUint16(head.offset + 18) : 1000;
  const numGlyphs = maxp ? view.getUint16(maxp.offset + 4) : 0;
  const isFixedPitch = post ? view.getUint32(post.offset + 12) !== 0 : false;
  const italicAngle = post ? view.getInt32(post.offset + 4) / 65536 : 0;
  const weightClass = os2 ? view.getUint16(os2.offset + 4) : 400;
  const vendor = os2
    ? String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + os2.offset + 32, 4))
    : '';

  const variable = fvarT ? parseFvar(view, fvarT.offset, records) : { axes: [], instances: [] };
  const cmapRanges = cmap ? extractCmapRanges(view, cmap, numGlyphs) : [];
  const lookup = cmap ? cmap.lookup : () => 0;
  const hasGlyph = (cp) => {
    try {
      const gid = lookup(cp);
      if (gid === null || gid === undefined) return null;
      return gid !== 0 && gid < (numGlyphs || 65535);
    } catch { return null; }
  };

  // 反向 cmap（用于 OpenType 替换示例），只枚举 cmap 主要格式的关键区段
  const reverseCmap = new Map();
  try {
    if (cmap && cmap.format === 12) {
      const groupsBase = cmap.subOffset + 16;
      const numGroups = view.getUint32(cmap.subOffset + 12);
      for (let i = 0; i < numGroups && reverseCmap.size < 40000; i++) {
        const p = groupsBase + i * 12;
        const start = view.getUint32(p);
        const end = view.getUint32(p + 4);
        const gid = view.getUint32(p + 8);
        if (end - start > 1000) continue;
        for (let cp = start; cp <= end; cp++) {
          if (!reverseCmap.has(gid + cp - start)) reverseCmap.set(gid + cp - start, String.fromCodePoint(cp));
        }
      }
    } else {
      for (let cp = 0x20; cp < 0x10000 && reverseCmap.size < 40000; cp++) {
        if (cp >= 0xd800 && cp <= 0xdfff) continue;
        const gid = lookup(cp);
        if (gid > 0 && !reverseCmap.has(gid)) reverseCmap.set(gid, String.fromCodePoint(cp));
      }
    }
  } catch { /* 忽略 */ }

  const layout = parseLayoutTables(view, tables, reverseCmap);

  const getCoverage = createCoverage(hasGlyph);

  return {
    cmapRanges,
    sfntVersion,
    family,
    subfamily,
    fullName,
    postscriptName,
    designer,
    licenseText,
    versionName,
    vendor,
    unitsPerEm,
    numGlyphs,
    isFixedPitch,
    italicAngle,
    weightClass,
    variableAxes: variable.axes,
    variableInstances: variable.instances,
    features: layout.features,
    featureSamples: layout.samples,
    cmapFormat: cmap ? cmap.format : 0,
    hasGlyph,
    getCoverage,
    charactersForGlyphs: (gids) => gids.map((g) => reverseCmap.get(g) || ''),
  };
}

export async function parseFontFile(file, options = {}) {
  const buffer = await file.arrayBuffer();
  const font = await parseFontBuffer(buffer, options);
  font.fileBuffer = buffer;
  font.fileName = file.name || font.postscriptName;
  font.fileSize = file.size || buffer.byteLength;
  return font;
}

const META_FIELDS = [
  'cmapRanges', 'sfntVersion', 'family', 'subfamily', 'fullName', 'postscriptName',
  'designer', 'licenseText', 'versionName', 'vendor', 'unitsPerEm', 'numGlyphs',
  'isFixedPitch', 'italicAngle', 'weightClass', 'variableAxes', 'variableInstances',
  'aliases', 'features', 'featureSamples', 'cmapFormat',
];

export function serializeFontMeta(font) {
  const meta = {};
  for (const field of META_FIELDS) {
    const value = font[field];
    if (value !== undefined) meta[field] = value instanceof Set ? [...value] : value;
  }
  return meta;
}

export function restoreFontFromMeta(meta) {
  const ranges = meta.cmapRanges || [];
  const hasGlyph = hasGlyphFromRanges(ranges);
  return {
    ...meta,
    cmapRanges: ranges,
    hasGlyph,
    getCoverage: createCoverage(hasGlyph),
    charactersForGlyphs: (gids) => gids.map(() => ''),
  };
}
