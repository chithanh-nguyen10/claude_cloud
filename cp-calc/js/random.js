/* Phần 6: Random — sinh test ngẫu nhiên: dãy số, hoán vị, chuỗi, cây, DAG, đồ thị, lưới.
 *
 * Cách tổ chức:
 *   1. Bộ sinh số ngẫu nhiên có seed (cùng seed + cùng tuỳ chọn = cùng kết quả).
 *   2. Hàm đọc ô nhập (chấp nhận biểu thức như 2e5, 1e9+7, 10^18).
 *   3. Mỗi loại test là một mục trong GENERATORS: danh sách ô nhập + hàm run() trả về văn bản.
 *   4. Giao diện được dựng tự động từ GENERATORS.
 */
(function () {
'use strict';
const { $, $$, esc } = UI;

const MAX_ITEMS = 2e6;          // tổng số phần tử tối đa của một lần sinh (mọi test cộng lại)
const PREVIEW_CHARS = 200000;   // ô kết quả chỉ hiện chừng này ký tự, Chép / Tải về vẫn lấy đủ
const SAFE = BigInt(Number.MAX_SAFE_INTEGER);

class GenError extends Error {
  constructor(key, params) { super(key); this.key = key; this.params = params || {}; }
}

/* =====================================================================
   1. Số ngẫu nhiên có seed (thuật toán sfc32)
   ===================================================================== */
function makeRng(seedText) {
  // băm chuỗi seed thành 4 số 32-bit
  let h = 1779033703 ^ seedText.length;
  const words = [];
  for (let k = 0; k < 4; k++) {
    for (let i = 0; i < seedText.length; i++) {
      h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    words.push(h >>> 0);
    h = (h + 0x9e3779b9) | 0;
  }
  let [a, b, c, d] = words;

  function next32() {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  }
  for (let i = 0; i < 15; i++) next32();

  const rng = {
    // số thực trong [0, 1) với 53 bit ngẫu nhiên
    float() { return (next32() * 2097152 + (next32() >>> 11)) / 9007199254740992; },
    // số nguyên trong [lo, hi], lo và hi là Number (dùng cho chỉ số, kích thước)
    int(lo, hi) { return lo + Math.floor(rng.float() * (hi - lo + 1)); },
    // số nguyên lớn trong [lo, hi], lo và hi là BigInt
    big(lo, hi) {
      let r = 0n;
      for (let i = 0; i < 3; i++) r = (r << 32n) | BigInt(next32());
      return lo + r % (hi - lo + 1n);
    },
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = rng.int(0, i);
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    },
    pick(arr) { return arr[rng.int(0, arr.length - 1)]; },
  };
  return rng;
}

// trả về hàm rút một số trong [lo, hi] (BigInt): nhanh bằng Number khi khoảng đủ nhỏ
function drawer(rng, lo, hi) {
  if (lo >= -SAFE && hi <= SAFE) {
    const l = Number(lo), h = Number(hi);
    return () => rng.int(l, h);
  }
  return () => rng.big(lo, hi);
}

const compare = (x, y) => (x < y ? -1 : x > y ? 1 : 0);   // dùng được cho cả Number lẫn BigInt

/* =====================================================================
   2. Đọc ô nhập
   ===================================================================== */
function readBig(text, name) {
  let v;
  try { v = UI.evalField(String(text).trim() || '0'); } catch (e) { throw new GenError('rd.e.int', { name }); }
  if (typeof v === 'bigint') return v;
  if (typeof v === 'number' && Number.isInteger(v)) return BigInt(v);
  throw new GenError('rd.e.int', { name });
}

function readCount(text, name, lo, hi) {
  const v = readBig(text, name);
  if (v < BigInt(lo) || v > BigInt(hi)) throw new GenError('rd.e.count', { name, lo, hi: fmtNum(hi) });
  return Number(v);
}

function readRange(o, loKey, hiKey) {
  const lo = readBig(o[loKey], loKey), hi = readBig(o[hiKey], hiKey);
  if (lo > hi) throw new GenError('rd.e.range', { lo: loKey, hi: hiKey });
  return [lo, hi];
}

function fmtNum(x) { return Number(x) >= 1e5 ? Number(x).toExponential().replace('e+', 'e') : String(x); }

/* =====================================================================
   3. Các hàm sinh dùng chung
   ===================================================================== */

// k số phân biệt trong [lo, hi] (BigInt), thứ tự ngẫu nhiên
function distinctValues(rng, lo, hi, k) {
  const span = hi - lo + 1n;
  if (span < BigInt(k)) throw new GenError('rd.e.distinct', { span: String(span), n: k });

  // khoảng hẹp: xáo một phần dãy các độ lệch 0..span−1 rồi lấy k số đầu
  if (span <= BigInt(3 * k + 10)) {
    const offsets = Array.from({ length: Number(span) }, (_, i) => i);
    for (let i = 0; i < k; i++) {
      const j = rng.int(i, offsets.length - 1);
      [offsets[i], offsets[j]] = [offsets[j], offsets[i]];
    }
    const small = lo >= -SAFE && hi <= SAFE;
    return offsets.slice(0, k).map((d) => (small ? Number(lo) + d : lo + BigInt(d)));
  }

  // khoảng rộng: rút ngẫu nhiên, gặp số trùng thì rút lại
  const draw = drawer(rng, lo, hi), seen = new Set(), out = [];
  while (out.length < k) {
    const v = draw();
    if (!seen.has(v)) { seen.add(v); out.push(v); }
  }
  return out;
}

// hoán vị ngẫu nhiên của 0..n−1
const randomPerm = (rng, n) => rng.shuffle(Array.from({ length: n }, (_, i) => i));

// cây ngẫu nhiên đều (mọi cây có xác suất như nhau) bằng mã Prüfer; trả về danh sách cạnh
function pruferTree(rng, n) {
  if (n === 1) return [];
  if (n === 2) return [[0, 1]];
  const code = Array.from({ length: n - 2 }, () => rng.int(0, n - 1));
  const degree = new Array(n).fill(1);
  code.forEach((v) => degree[v]++);
  const edges = [];
  let ptr = 0;
  while (degree[ptr] !== 1) ptr++;
  let leaf = ptr;
  for (const v of code) {
    edges.push([leaf, v]);
    degree[v]--;
    if (degree[v] === 1 && v < ptr) leaf = v;
    else { ptr++; while (degree[ptr] !== 1) ptr++; leaf = ptr; }
  }
  edges.push([leaf, n - 1]);
  return edges;
}

// cha của từng đỉnh khi treo cây ở gốc 0 (BFS)
function parentsFromEdges(n, edges) {
  const adj = Array.from({ length: n }, () => []);
  edges.forEach(([u, v]) => { adj[u].push(v); adj[v].push(u); });
  const parent = new Array(n).fill(-1), seen = new Array(n).fill(false);
  const queue = [0]; seen[0] = true;
  for (let h = 0; h < queue.length; h++) {
    for (const w of adj[queue[h]]) if (!seen[w]) { seen[w] = true; parent[w] = queue[h]; queue.push(w); }
  }
  return parent;
}

// thêm cạnh ngẫu nhiên (không trùng) cho đủ m; key(e) nhận diện một cạnh
function fillDistinctEdges(rng, edges, m, maxM, key, randomEdge, allEdges) {
  const used = new Set(edges.map(key));
  if (edges.length >= m) return;
  if (m > maxM / 2) {
    // đồ thị dày: liệt kê mọi cạnh còn trống rồi chọn ngẫu nhiên
    const free = allEdges().filter((e) => !used.has(key(e)));
    rng.shuffle(free);
    for (const e of free) { if (edges.length >= m) break; edges.push(e); }
    return;
  }
  // đồ thị thưa: rút ngẫu nhiên, trùng thì rút lại
  while (edges.length < m) {
    const e = randomEdge(), k = key(e);
    if (!used.has(k)) { used.add(k); edges.push(e); }
  }
}

function weightDrawer(rng, o) {
  if (!o.weighted) return null;
  const [lo, hi] = readRange(o, 'wlo', 'whi');
  return drawer(rng, lo, hi);
}

const edgeLine = (u, v, base, w) => (u + base) + ' ' + (v + base) + (w ? ' ' + w() : '');

/* =====================================================================
   4. Các loại test
   Mỗi ô nhập: { k: tên, type: 'num' | 'text' | 'select' | 'check', def, opts, showIf }
   run(o, rng) trả về { text, graph? } (graph: dữ liệu để mở trong Graph Editor)
   ===================================================================== */
const WEIGHT_FIELDS = [
  { k: 'weighted', type: 'check', def: false },
  { k: 'wlo', type: 'num', def: '1', showIf: (o) => o.weighted },
  { k: 'whi', type: 'num', def: '1e9', showIf: (o) => o.weighted },
];
const BASE_FIELD = { k: 'base', type: 'select', opts: ['b1', 'b0'], def: 'b1' };
const baseOf = (o) => (o.base === 'b0' ? 0 : 1);

const GENERATORS = [
  /* ---------------------------------------------------------- dãy số */
  {
    id: 'arr',
    fields: [
      { k: 'n', type: 'num', def: '10' },
      { k: 'lo', type: 'num', def: '1' },
      { k: 'hi', type: 'num', def: '100' },
      { k: 'sort', type: 'select', opts: ['none', 'asc', 'desc'], def: 'none' },
      { k: 'parity', type: 'select', opts: ['any', 'even', 'odd'], def: 'any' },
      { k: 'sep', type: 'select', opts: ['space', 'line'], def: 'space' },
      { k: 'distinct', type: 'check', def: false },
      { k: 'showN', type: 'check', def: true },
    ],
    size: (o) => readCount(o.n, 'n', 1, MAX_ITEMS),
    run(o, rng) {
      const n = readCount(o.n, 'n', 1, MAX_ITEMS);
      let [lo, hi] = readRange(o, 'lo', 'hi');

      // chẵn / lẻ: rút số k rồi đổi thành 2k (chẵn) hoặc 2k + 1 (lẻ)
      const off = o.parity === 'odd' ? 1n : 0n;
      if (o.parity !== 'any') {
        lo = ceilDiv(lo - off, 2n); hi = floorDiv(hi - off, 2n);
        if (lo > hi) throw new GenError('rd.e.noParity', { p: t('rd.o.' + o.parity) });
      }

      let values;
      if (o.distinct) values = distinctValues(rng, lo, hi, n);
      else { const draw = drawer(rng, lo, hi); values = Array.from({ length: n }, draw); }

      if (o.parity !== 'any') {
        values = values.map((k) => (typeof k === 'bigint' ? 2n * k + off : 2 * k + Number(off)));
      }
      if (o.sort === 'asc') values.sort(compare);
      if (o.sort === 'desc') values.sort((x, y) => compare(y, x));

      const lines = [];
      if (o.showN) lines.push(String(n));
      lines.push(values.join(o.sep === 'line' ? '\n' : ' '));
      return { text: lines.join('\n') };
    },
  },

  /* ---------------------------------------------------------- hoán vị */
  {
    id: 'perm',
    fields: [
      { k: 'n', type: 'num', def: '10' },
      BASE_FIELD,
      { k: 'kind', type: 'select', opts: ['random', 'derange', 'cycle', 'sorted', 'reversed'], def: 'random' },
      { k: 'showN', type: 'check', def: true },
    ],
    size: (o) => readCount(o.n, 'n', 1, MAX_ITEMS),
    run(o, rng) {
      const n = readCount(o.n, 'n', 1, MAX_ITEMS);
      const p = Array.from({ length: n }, (_, i) => i);

      if (o.kind === 'random') rng.shuffle(p);
      if (o.kind === 'reversed') p.reverse();
      if (o.kind === 'derange') {
        // không có p[i] = i: xáo lại tới khi được (trung bình khoảng 2.7 lần)
        if (n < 2) throw new GenError('rd.e.derange', { n });
        do { rng.shuffle(p); } while (p.some((v, i) => v === i));
      }
      if (o.kind === 'cycle') {
        // thuật toán Sattolo: hoán vị chỉ gồm một chu trình dài n
        for (let i = n - 1; i > 0; i--) {
          const j = rng.int(0, i - 1);
          [p[i], p[j]] = [p[j], p[i]];
        }
      }

      const base = baseOf(o), lines = [];
      if (o.showN) lines.push(String(n));
      lines.push(p.map((v) => v + base).join(' '));
      return { text: lines.join('\n') };
    },
  },

  /* ---------------------------------------------------------- chuỗi */
  {
    id: 'str',
    fields: [
      { k: 'len', type: 'num', def: '10' },
      { k: 'count', type: 'num', def: '1' },
      { k: 'alpha', type: 'select', opts: ['lower', 'upper', 'letters', 'digits', 'bin', 'ab', 'custom'], def: 'lower' },
      { k: 'chars', type: 'text', def: 'abc', showIf: (o) => o.alpha === 'custom' },
      { k: 'skind', type: 'select', opts: ['random', 'palin', 'uniq'], def: 'random' },
      { k: 'showLen', type: 'check', def: false },
    ],
    size: (o) => readCount(o.len, 'len', 1, MAX_ITEMS) * readCount(o.count, 'count', 1, MAX_ITEMS),
    run(o, rng) {
      const len = readCount(o.len, 'len', 1, MAX_ITEMS), count = readCount(o.count, 'count', 1, MAX_ITEMS);
      const ALPHABETS = {
        lower: 'abcdefghijklmnopqrstuvwxyz', upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789', bin: '01', ab: 'ab',
        letters: 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',
      };
      const alphabet = [...new Set(o.alpha === 'custom' ? o.chars.replace(/\s/g, '') : ALPHABETS[o.alpha])];
      if (!alphabet.length) throw new GenError('rd.e.alpha');
      if (o.skind === 'uniq' && len > alphabet.length) throw new GenError('rd.e.uniq', { k: alphabet.length, n: len });

      const lines = [];
      for (let s = 0; s < count; s++) {
        let chars;
        if (o.skind === 'uniq') chars = rng.shuffle(alphabet.slice()).slice(0, len);
        else chars = Array.from({ length: len }, () => rng.pick(alphabet));
        if (o.skind === 'palin') for (let i = 0; i < len / 2; i++) chars[len - 1 - i] = chars[i];
        if (o.showLen) lines.push(String(len));
        lines.push(chars.join(''));
      }
      return { text: lines.join('\n') };
    },
  },

  /* ---------------------------------------------------------- cây */
  {
    id: 'tree',
    graph: true,
    fields: [
      { k: 'n', type: 'num', def: '10', label: 'rd.f.nodes' },
      BASE_FIELD,
      { k: 'shape', type: 'select', opts: ['prufer', 'randparent', 'deep', 'path', 'star', 'binary', 'caterpillar'], def: 'prufer' },
      { k: 'format', type: 'select', opts: ['edges', 'parent'], def: 'edges' },
      ...WEIGHT_FIELDS,
      { k: 'shuffle', type: 'check', def: true },
      { k: 'showN', type: 'check', def: true },
    ],
    size: (o) => readCount(o.n, 'n', 1, MAX_ITEMS),
    run(o, rng) {
      const n = readCount(o.n, 'n', 1, MAX_ITEMS);
      const base = baseOf(o), weight = weightDrawer(rng, o);

      // 1) dựng cây theo hình dạng, đỉnh 0 là gốc
      let edges = [];
      const attach = (pickParent) => { for (let i = 1; i < n; i++) edges.push([pickParent(i), i]); };
      switch (o.shape) {
        case 'prufer': edges = pruferTree(rng, n); break;
        case 'randparent': attach((i) => rng.int(0, i - 1)); break;
        case 'deep': attach((i) => rng.int(Math.max(0, i - 3), i - 1)); break;
        case 'path': attach((i) => i - 1); break;
        case 'star': attach(() => 0); break;
        case 'binary': attach((i) => (i - 1) >> 1); break;
        case 'caterpillar': {
          const spine = Math.max(1, Math.ceil(n / 2));
          attach((i) => (i < spine ? i - 1 : rng.int(0, spine - 1)));
          break;
        }
      }

      // 2) xáo nhãn đỉnh (dạng dãy parent giữ gốc là đỉnh đầu tiên)
      if (o.shuffle) {
        const label = randomPerm(rng, n);
        if (o.format === 'parent') { const z = label.indexOf(0); [label[0], label[z]] = [label[z], label[0]]; }
        edges = edges.map(([u, v]) => [label[u], label[v]]);
        rng.shuffle(edges);
        edges = edges.map(([u, v]) => (rng.int(0, 1) ? [u, v] : [v, u]));
      }

      // 3) in ra
      const weights = edges.map(() => (weight ? weight() : null));
      const lines = [];
      if (o.showN) lines.push(String(n));
      if (o.format === 'parent') {
        const parent = parentsFromEdges(n, edges);
        const wOf = new Map();
        edges.forEach(([u, v], i) => { wOf.set(u + ',' + v, weights[i]); wOf.set(v + ',' + u, weights[i]); });
        const ps = [];
        for (let i = 1; i < n; i++) ps.push(String(parent[i] + base) + (weight ? ' ' + wOf.get(parent[i] + ',' + i) : ''));
        lines.push(weight ? ps.join('\n') : ps.join(' '));
      } else {
        edges.forEach(([u, v], i) => lines.push((u + base) + ' ' + (v + base) + (weight ? ' ' + weights[i] : '')));
      }

      const edgeText = edges.map(([u, v], i) => (u + base) + ' ' + (v + base) + (weight ? ' ' + weights[i] : ''));
      return { text: lines.join('\n').replace(/^\n/, ''), graph: { n, base, directed: false, lines: edgeText } };
    },
  },

  /* ---------------------------------------------------------- DAG */
  {
    id: 'dag',
    graph: true,
    fields: [
      { k: 'n', type: 'num', def: '8', label: 'rd.f.nodes' },
      { k: 'm', type: 'num', def: '12' },
      BASE_FIELD,
      ...WEIGHT_FIELDS,
      { k: 'connected', type: 'check', def: true },
      { k: 'shuffle', type: 'check', def: true },
      { k: 'showNM', type: 'check', def: true },
    ],
    size: (o) => readCount(o.n, 'n', 1, MAX_ITEMS) + readCount(o.m, 'm', 0, MAX_ITEMS),
    run(o, rng) {
      const n = readCount(o.n, 'n', 1, MAX_ITEMS), m = readCount(o.m, 'm', 0, MAX_ITEMS);
      const base = baseOf(o), weight = weightDrawer(rng, o);
      const maxM = n * (n - 1) / 2;
      if (m > maxM) throw new GenError('rd.e.mMax', { max: maxM });
      if (o.connected && m < n - 1) throw new GenError('rd.e.mMin', { min: n - 1 });

      // các đỉnh đánh số theo thứ tự topo: mọi cạnh đi từ số nhỏ sang số lớn
      const edges = [];
      if (o.connected) for (let j = 1; j < n; j++) edges.push([rng.int(0, j - 1), j]);
      fillDistinctEdges(rng, edges, m, maxM,
        ([u, v]) => u * n + v,
        () => { let u = rng.int(0, n - 1), v = rng.int(0, n - 2); if (v >= u) v++; return u < v ? [u, v] : [v, u]; },
        () => { const all = []; for (let u = 0; u < n; u++) for (let v = u + 1; v < n; v++) all.push([u, v]); return all; });

      // xáo nhãn: thứ tự topo trở thành ngẫu nhiên
      const label = o.shuffle ? randomPerm(rng, n) : Array.from({ length: n }, (_, i) => i);
      rng.shuffle(edges);
      const out = edges.map(([u, v]) => edgeLine(label[u], label[v], base, weight));
      return { text: (o.showNM ? [n + ' ' + m] : []).concat(out).join('\n'), graph: { n, base, directed: true, lines: out } };
    },
  },

  /* ---------------------------------------------------------- đồ thị */
  {
    id: 'graph',
    graph: true,
    fields: [
      { k: 'n', type: 'num', def: '8', label: 'rd.f.nodes' },
      { k: 'm', type: 'num', def: '12' },
      BASE_FIELD,
      ...WEIGHT_FIELDS,
      { k: 'directed', type: 'check', def: false },
      { k: 'connected', type: 'check', def: true },
      { k: 'loops', type: 'check', def: false },
      { k: 'multi', type: 'check', def: false },
      { k: 'showNM', type: 'check', def: true },
    ],
    size: (o) => readCount(o.n, 'n', 1, MAX_ITEMS) + readCount(o.m, 'm', 0, MAX_ITEMS),
    run(o, rng) {
      const n = readCount(o.n, 'n', 1, MAX_ITEMS), m = readCount(o.m, 'm', 0, MAX_ITEMS);
      const base = baseOf(o), weight = weightDrawer(rng, o);
      const pairs = o.directed ? n * (n - 1) : n * (n - 1) / 2;
      const maxM = o.multi ? (pairs + (o.loops ? n : 0) > 0 ? Infinity : 0) : pairs + (o.loops ? n : 0);
      if (m > maxM) throw new GenError('rd.e.mMax', { max: maxM });
      if (o.connected && m < n - 1) throw new GenError('rd.e.mMin', { min: n - 1 });

      // một cạnh ngẫu nhiên theo các tuỳ chọn khuyên / có hướng
      const randomEdge = () => {
        const u = rng.int(0, n - 1);
        let v;
        if (o.loops) v = rng.int(0, n - 1);
        else { v = rng.int(0, n - 2); if (v >= u) v++; }
        return o.directed || u <= v ? [u, v] : [v, u];
      };

      // liên thông: bắt đầu từ một cây khung ngẫu nhiên (có hướng thì là liên thông yếu)
      const edges = [];
      if (o.connected && n > 1) {
        const order = randomPerm(rng, n);
        for (let i = 1; i < n; i++) {
          const a = order[rng.int(0, i - 1)], b = order[i];
          edges.push(o.directed ? (rng.int(0, 1) ? [a, b] : [b, a]) : [Math.min(a, b), Math.max(a, b)]);
        }
      }

      if (o.multi) {
        while (edges.length < m) edges.push(randomEdge());
      } else {
        fillDistinctEdges(rng, edges, m, maxM, ([u, v]) => u * n + v, randomEdge, () => {
          const all = [];
          for (let u = 0; u < n; u++) {
            for (let v = o.directed ? 0 : u; v < n; v++) {
              if (u === v && !o.loops) continue;
              all.push([u, v]);
            }
          }
          return all;
        });
      }

      rng.shuffle(edges);
      const out = edges.map(([u, v]) => (o.directed || rng.int(0, 1) ? edgeLine(u, v, base, weight) : edgeLine(v, u, base, weight)));
      return { text: (o.showNM ? [n + ' ' + m] : []).concat(out).join('\n'), graph: { n, base, directed: o.directed, lines: out } };
    },
  },

  /* ---------------------------------------------------------- lưới */
  {
    id: 'grid',
    fields: [
      { k: 'rows', type: 'num', def: '6' },
      { k: 'cols', type: 'num', def: '10' },
      { k: 'gkind', type: 'select', opts: ['chars', 'nums'], def: 'chars' },
      { k: 'cells', type: 'text', def: '.#', showIf: (o) => o.gkind === 'chars' },
      { k: 'pct', type: 'num', def: '25', showIf: (o) => o.gkind === 'chars' },
      { k: 'lo', type: 'num', def: '0', showIf: (o) => o.gkind === 'nums' },
      { k: 'hi', type: 'num', def: '9', showIf: (o) => o.gkind === 'nums' },
      { k: 'se', type: 'check', def: false, showIf: (o) => o.gkind === 'chars' },
      { k: 'showRC', type: 'check', def: true },
    ],
    size: (o) => readCount(o.rows, 'rows', 1, MAX_ITEMS) * readCount(o.cols, 'cols', 1, MAX_ITEMS),
    run(o, rng) {
      const rows = readCount(o.rows, 'rows', 1, MAX_ITEMS), cols = readCount(o.cols, 'cols', 1, MAX_ITEMS);
      const lines = [];
      if (o.showRC) lines.push(rows + ' ' + cols);

      if (o.gkind === 'nums') {
        const [lo, hi] = readRange(o, 'lo', 'hi');
        const draw = drawer(rng, lo, hi);
        for (let r = 0; r < rows; r++) lines.push(Array.from({ length: cols }, draw).join(' '));
        return { text: lines.join('\n') };
      }

      // ký tự đầu là ô thường; các ký tự còn lại chiếm khoảng pct% số ô
      const chars = [...o.cells.replace(/\s/g, '')];
      if (!chars.length) throw new GenError('rd.e.alpha');
      const pct = readCount(o.pct, 'pct', 0, 100);
      const grid = Array.from({ length: rows }, () => Array.from({ length: cols }, () =>
        chars.length > 1 && rng.float() * 100 < pct ? chars[rng.int(1, chars.length - 1)] : chars[0]));

      if (o.se) {
        // đặt ô bắt đầu S và ô kết thúc E ở hai vị trí khác nhau
        if (rows * cols < 2) throw new GenError('rd.e.se');
        const a = rng.int(0, rows * cols - 1);
        let b = rng.int(0, rows * cols - 2); if (b >= a) b++;
        grid[Math.floor(a / cols)][a % cols] = 'S';
        grid[Math.floor(b / cols)][b % cols] = 'E';
      }
      grid.forEach((row) => lines.push(row.join('')));
      return { text: lines.join('\n') };
    },
  },
];

function floorDiv(a, b) { const q = a / b; return (a % b !== 0n && (a < 0n) !== (b < 0n)) ? q - 1n : q; }
function ceilDiv(a, b) { return -floorDiv(-a, b); }

/* =====================================================================
   5. Giao diện (dựng từ GENERATORS)
   ===================================================================== */
const root = $('#tab-rand');

function fieldHtml(gen, f) {
  const id = `rd-${gen.id}-${f.k}`;
  const labelKey = f.label || 'rd.f.' + f.k;
  if (f.type === 'check') {
    return `<label class="rd-check" data-field="${f.k}"><input type="checkbox" id="${id}"${f.def ? ' checked' : ''}><span data-i18n="${labelKey}"></span></label>`;
  }
  const label = `<label for="${id}" data-i18n="${labelKey}"></label>`;
  if (f.type === 'select') {
    const options = f.opts.map((v) => `<option value="${v}"${v === f.def ? ' selected' : ''} data-i18n="rd.o.${v}"></option>`).join('');
    return `<div class="field" data-field="${f.k}">${label}<select class="input" id="${id}">${options}</select></div>`;
  }
  return `<div class="field" data-field="${f.k}">${label}<input class="input mono" id="${id}" value="${esc(f.def)}" spellcheck="false"></div>`;
}

function panelHtml(gen, first) {
  const inputs = gen.fields.filter((f) => f.type !== 'check').map((f) => fieldHtml(gen, f)).join('');
  const checks = gen.fields.filter((f) => f.type === 'check').map((f) => fieldHtml(gen, f)).join('');
  return `<div data-sec-panel="${gen.id}" class="content rd-panel" data-gen="${gen.id}"${first ? '' : ' hidden'}>
    <div class="sec-head"><h2 data-i18n="rd.${gen.id}.title"></h2><p data-i18n-html="rd.${gen.id}.desc"></p></div>
    <div class="card"><div class="card-body">
      <div class="fields rd-fields">${inputs}</div>
      <div class="rd-checks">${checks}</div>
      <div class="rd-common">
        <div class="field"><label data-i18n="rd.T"></label><input class="input mono" data-common="T" value="1"></div>
        <div class="field rd-seed"><label data-i18n="rd.seed"></label><input class="input mono" data-common="seed" data-i18n-ph="rd.seedPh" spellcheck="false"></div>
        <button class="btn primary" data-act="gen" data-i18n="rd.gen"></button>
      </div>
      <div class="msg err" data-role="err" hidden></div>
    </div></div>
    <div class="card"><header><h3 data-i18n="rd.out"></h3><span class="tag" data-role="info"></span></header><div class="card-body">
      <textarea class="input rd-out" data-role="out" rows="16" readonly spellcheck="false"></textarea>
      <p class="hint" data-role="partial" hidden></p>
      <div class="row">
        <button class="btn sm" data-act="copy" data-i18n="rd.copy"></button>
        <button class="btn sm" data-act="download" data-i18n="rd.download"></button>
        ${gen.graph ? '<button class="btn sm" data-act="graph" data-i18n="rd.openGraph"></button>' : ''}
      </div>
    </div></div>
  </div>`;
}

root.innerHTML = `<div class="layout">
  <nav class="subnav" data-subnav="rand">
    ${GENERATORS.map((g, i) => `<button data-sec="${g.id}"${i === 0 ? ' aria-current="true"' : ''} data-i18n="rd.${g.id}.nav"></button>`).join('')}
  </nav>
  <div class="content">${GENERATORS.map((g, i) => panelHtml(g, i === 0)).join('')}</div>
</div>`;

/* ----- mỗi bảng: đọc tuỳ chọn, sinh, hiển thị ----- */
const results = new Map();   // id → { text, graph, seed }
const errors = new Map();    // id → lỗi gần nhất (giữ lại để dịch lại khi đổi ngôn ngữ)

function showError(gen, panel) {
  const box = panel.querySelector('[data-role="err"]'), e = errors.get(gen.id);
  box.hidden = !e;
  panel.querySelector('[data-role="out"]').classList.toggle('stale', !!e);   // kết quả cũ, không ứng với tuỳ chọn mới
  if (e) box.textContent = e instanceof GenError ? t(e.key, e.params) : UI.errMsg(e);
}

function readOptions(gen, panel) {
  const o = {};
  gen.fields.forEach((f) => {
    const el = panel.querySelector(`#rd-${gen.id}-${f.k}`);
    o[f.k] = f.type === 'check' ? el.checked : el.value;
  });
  return o;
}

function updateVisibility(gen, panel) {
  const o = readOptions(gen, panel);
  gen.fields.forEach((f) => {
    if (f.showIf) panel.querySelector(`[data-field="${f.k}"]`).hidden = !f.showIf(o);
  });
}

function generate(gen, panel) {
  const typedSeed = panel.querySelector('[data-common="seed"]').value.trim();
  const seed = typedSeed || Math.floor(Math.random() * 1e9).toString(36);
  try {
    const o = readOptions(gen, panel);
    const T = readCount(panel.querySelector('[data-common="T"]').value, 'T', 1, 1e5);
    if (T * gen.size(o) > MAX_ITEMS) throw new GenError('rd.e.big', { max: fmtNum(MAX_ITEMS) });

    const rng = makeRng(seed);
    const tests = [];
    for (let i = 0; i < T; i++) tests.push(gen.run(o, rng));
    const text = (T > 1 ? [String(T)] : []).concat(tests.map((r) => r.text)).join('\n') + '\n';

    results.set(gen.id, { text, graph: T === 1 ? tests[0].graph : null, seed });
    errors.delete(gen.id);
    showResult(gen, panel);
  } catch (e) {
    errors.set(gen.id, e);
  }
  showError(gen, panel);
}

function showResult(gen, panel) {
  const r = results.get(gen.id);
  if (!r) return;
  const out = panel.querySelector('[data-role="out"]');
  const partial = panel.querySelector('[data-role="partial"]');
  out.value = r.text.length > PREVIEW_CHARS ? r.text.slice(0, PREVIEW_CHARS) : r.text;
  partial.hidden = r.text.length <= PREVIEW_CHARS;
  partial.textContent = t('rd.partial', { k: PREVIEW_CHARS.toLocaleString() });
  const lineCount = r.text.split('\n').length - 1;
  const size = r.text.length < 1024 ? r.text.length + ' B' : r.text.length < 1048576 ? (r.text.length / 1024).toFixed(1) + ' KB' : (r.text.length / 1048576).toFixed(2) + ' MB';
  panel.querySelector('[data-role="info"]').textContent = t('rd.info', { lines: lineCount, size, seed: r.seed });
}

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const a = document.createElement('a');
  a.href = url; a.download = name + '.txt';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function openInGraphEditor(gen) {
  const r = results.get(gen.id);
  if (!r || !r.graph) { UI.toast(t('rd.graphOne'), 'err'); return; }
  if (r.graph.n > 5000) { UI.toast(t('rd.graphBig'), 'err'); return; }
  const g = r.graph;
  const text = g.n + ' ' + g.lines.length + '\n' + g.lines.join('\n');
  window.GraphEditor.openText(t('rd.' + gen.id + '.nav'), text, { directed: g.directed, base: String(g.base) });
}

GENERATORS.forEach((gen) => {
  const panel = root.querySelector(`[data-gen="${gen.id}"]`);
  const regenerate = UI.debounce(() => generate(gen, panel), 250);

  panel.addEventListener('input', (e) => {
    if (e.target.matches('[data-role="out"]')) return;
    updateVisibility(gen, panel);
    regenerate();
  });
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const r = results.get(gen.id);
    if (b.dataset.act === 'gen') generate(gen, panel);
    if (b.dataset.act === 'copy' && r) UI.copy(r.text);
    if (b.dataset.act === 'download' && r) download('random-' + gen.id, r.text);
    if (b.dataset.act === 'graph') openInGraphEditor(gen);
  });
  panel.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) generate(gen, panel); });

  updateVisibility(gen, panel);
});

// sinh lần đầu khi mục được mở (không tốn thời gian lúc tải trang)
function generateVisible() {
  if (root.hidden) return;
  const panel = root.querySelector('.rd-panel:not([hidden])');
  const gen = panel && GENERATORS.find((g) => g.id === panel.dataset.gen);
  if (gen && !results.has(gen.id)) generate(gen, panel);
}
document.addEventListener('tabshow', (e) => { if (e.detail === 'rand') generateVisible(); });
document.addEventListener('secshow', () => setTimeout(generateVisible, 0));
I18N.onChange(() => GENERATORS.forEach((gen) => {
  const panel = root.querySelector(`[data-gen="${gen.id}"]`);
  showResult(gen, panel);
  showError(gen, panel);
}));

/* =====================================================================
   6. Chuỗi hiển thị (VI / EN)
   ===================================================================== */
I18N.add({
  vi: {
    'tab.rand': 'Random',
    'rd.T': 'Số test T', 'rd.seed': 'Seed', 'rd.seedPh': 'để trống = ngẫu nhiên', 'rd.gen': 'Sinh lại',
    'rd.out': 'Kết quả', 'rd.copy': 'Chép', 'rd.download': 'Tải .txt', 'rd.openGraph': 'Mở trong Graph Editor',
    'rd.info': '{lines} dòng · {size} · seed {seed}',
    'rd.partial': 'Chỉ hiện {k} ký tự đầu. Chép và Tải về vẫn lấy đủ.',
    'rd.graphOne': 'Chỉ mở được khi T = 1', 'rd.graphBig': 'Graph Editor chỉ nhận tối đa 5000 đỉnh',

    'rd.arr.nav': 'Dãy số', 'rd.arr.title': 'Dãy số ngẫu nhiên',
    'rd.arr.desc': 'n số nguyên trong [lo, hi]. Ô nhập nhận biểu thức như <code>2e5</code>, <code>1e9+7</code>, <code>-10^18</code>. Có thể yêu cầu các số phân biệt, sắp xếp, chỉ chẵn hoặc chỉ lẻ.',
    'rd.perm.nav': 'Hoán vị', 'rd.perm.title': 'Hoán vị ngẫu nhiên',
    'rd.perm.desc': 'Hoán vị của 1..n (hoặc 0..n−1). <b>Không điểm cố định</b>: không có p[i] = i. <b>Một chu trình</b>: đi theo i → p[i] qua đủ n phần tử rồi mới quay lại.',
    'rd.str.nav': 'Chuỗi', 'rd.str.title': 'Chuỗi ngẫu nhiên',
    'rd.str.desc': 'Một hay nhiều chuỗi trên bảng chữ cái chọn sẵn hoặc tự nhập. Có thể sinh chuỗi đối xứng (palindrome) hoặc chuỗi mọi ký tự khác nhau.',
    'rd.tree.nav': 'Cây', 'rd.tree.title': 'Cây ngẫu nhiên',
    'rd.tree.desc': '<b>Ngẫu nhiên đều</b> dùng mã Prüfer: mọi cây có xác suất như nhau, độ sâu thường khoảng √n. <b>Cha ngẫu nhiên</b> cho cây nông (độ sâu khoảng log n), <b>sâu</b> cho cây dài gần như đường thẳng. In dạng danh sách cạnh hoặc dãy parent p₂ … pₙ.',
    'rd.dag.nav': 'DAG', 'rd.dag.title': 'Đồ thị có hướng không chu trình (DAG)',
    'rd.dag.desc': 'Mọi cạnh đi theo một thứ tự topo ẩn, nên chắc chắn không có chu trình. Xáo nhãn để thứ tự topo không trùng thứ tự 1..n. Không có cạnh trùng.',
    'rd.graph.nav': 'Đồ thị', 'rd.graph.title': 'Đồ thị ngẫu nhiên',
    'rd.graph.desc': 'n đỉnh, m cạnh, tuỳ chọn có hướng, liên thông (có hướng thì là liên thông yếu), khuyên (cạnh u u) và cạnh trùng.',
    'rd.grid.nav': 'Lưới', 'rd.grid.title': 'Lưới / ma trận',
    'rd.grid.desc': 'Lưới ký tự: ký tự đầu tiên là ô thường, các ký tự còn lại chiếm khoảng % số ô đã chọn, có thể đặt ô S và E. Hoặc ma trận số trong [lo, hi].',

    'rd.f.n': 'n', 'rd.f.nodes': 'Số đỉnh n', 'rd.f.m': 'Số cạnh m', 'rd.f.lo': 'Nhỏ nhất (lo)', 'rd.f.hi': 'Lớn nhất (hi)',
    'rd.f.sort': 'Thứ tự', 'rd.f.parity': 'Chẵn / lẻ', 'rd.f.sep': 'Ngăn cách', 'rd.f.distinct': 'Các số phân biệt',
    'rd.f.showN': 'In n ở dòng đầu', 'rd.f.showNM': 'In "n m" ở dòng đầu', 'rd.f.showLen': 'In độ dài trước mỗi chuỗi', 'rd.f.showRC': 'In "số hàng số cột" ở dòng đầu',
    'rd.f.base': 'Đánh số từ', 'rd.f.kind': 'Loại', 'rd.f.len': 'Độ dài', 'rd.f.count': 'Số chuỗi', 'rd.f.alpha': 'Bảng chữ cái',
    'rd.f.chars': 'Ký tự tuỳ chọn', 'rd.f.skind': 'Kiểu chuỗi', 'rd.f.shape': 'Hình dạng', 'rd.f.format': 'Cách in',
    'rd.f.weighted': 'Có trọng số', 'rd.f.wlo': 'Trọng số nhỏ nhất', 'rd.f.whi': 'Trọng số lớn nhất', 'rd.f.shuffle': 'Xáo nhãn đỉnh và thứ tự cạnh',
    'rd.f.connected': 'Liên thông', 'rd.f.directed': 'Có hướng', 'rd.f.loops': 'Cho phép khuyên (u u)', 'rd.f.multi': 'Cho phép cạnh trùng',
    'rd.f.rows': 'Số hàng', 'rd.f.cols': 'Số cột', 'rd.f.gkind': 'Nội dung', 'rd.f.cells': 'Ký tự ô (ô thường đứng đầu)', 'rd.f.pct': '% ô đặc biệt', 'rd.f.se': 'Đặt ô S và E',

    'rd.o.none': 'Không sắp', 'rd.o.asc': 'Tăng dần', 'rd.o.desc': 'Giảm dần', 'rd.o.any': 'Tuỳ ý', 'rd.o.even': 'chẵn', 'rd.o.odd': 'lẻ',
    'rd.o.space': 'Dấu cách', 'rd.o.line': 'Xuống dòng', 'rd.o.b1': '1..n', 'rd.o.b0': '0..n−1',
    'rd.o.random': 'Ngẫu nhiên', 'rd.o.derange': 'Không điểm cố định', 'rd.o.cycle': 'Một chu trình', 'rd.o.sorted': '1, 2, …, n', 'rd.o.reversed': 'n, …, 2, 1',
    'rd.o.lower': 'a–z', 'rd.o.upper': 'A–Z', 'rd.o.letters': 'a–z và A–Z', 'rd.o.digits': '0–9', 'rd.o.bin': '01', 'rd.o.ab': 'ab', 'rd.o.custom': 'Tự nhập',
    'rd.o.palin': 'Palindrome', 'rd.o.uniq': 'Mọi ký tự khác nhau',
    'rd.o.prufer': 'Ngẫu nhiên đều (Prüfer)', 'rd.o.randparent': 'Cha ngẫu nhiên (nông)', 'rd.o.deep': 'Sâu', 'rd.o.path': 'Đường thẳng',
    'rd.o.star': 'Hình sao', 'rd.o.binary': 'Nhị phân đầy đủ', 'rd.o.caterpillar': 'Con sâu (caterpillar)',
    'rd.o.edges': 'Danh sách cạnh', 'rd.o.parent': 'Dãy parent p₂ … pₙ', 'rd.o.chars': 'Ký tự', 'rd.o.nums': 'Số',

    'rd.e.int': '{name} phải là số nguyên', 'rd.e.count': '{name} phải từ {lo} đến {hi}', 'rd.e.range': 'Cần {lo} ≤ {hi}',
    'rd.e.noParity': 'Không có số {p} nào trong [lo, hi]',
    'rd.e.distinct': 'Khoảng [lo, hi] chỉ có {span} số, không đủ {n} số phân biệt',
    'rd.e.derange': 'Không có hoán vị không điểm cố định với n = {n}', 'rd.e.alpha': 'Chưa có ký tự nào',
    'rd.e.uniq': 'Bảng chữ cái chỉ có {k} ký tự, không đủ cho chuỗi dài {n} với mọi ký tự khác nhau',
    'rd.e.mMax': 'Với các tuỳ chọn này m tối đa là {max}', 'rd.e.mMin': 'Đồ thị liên thông cần m ≥ n − 1 = {min}',
    'rd.e.se': 'Lưới cần ít nhất 2 ô để đặt S và E', 'rd.e.big': 'Quá lớn: tổng cộng tối đa khoảng {max} phần tử',
  },
  en: {
    'tab.rand': 'Random',
    'rd.T': 'Test count T', 'rd.seed': 'Seed', 'rd.seedPh': 'empty = random', 'rd.gen': 'Generate again',
    'rd.out': 'Output', 'rd.copy': 'Copy', 'rd.download': 'Download .txt', 'rd.openGraph': 'Open in Graph Editor',
    'rd.info': '{lines} lines · {size} · seed {seed}',
    'rd.partial': 'Only the first {k} characters are shown. Copy and Download take everything.',
    'rd.graphOne': 'Only available when T = 1', 'rd.graphBig': 'The Graph Editor takes at most 5000 nodes',

    'rd.arr.nav': 'Array', 'rd.arr.title': 'Random array',
    'rd.arr.desc': 'n integers in [lo, hi]. Fields accept expressions like <code>2e5</code>, <code>1e9+7</code>, <code>-10^18</code>. Values can be distinct, sorted, only even or only odd.',
    'rd.perm.nav': 'Permutation', 'rd.perm.title': 'Random permutation',
    'rd.perm.desc': 'A permutation of 1..n (or 0..n−1). <b>Derangement</b>: no p[i] = i. <b>Single cycle</b>: following i → p[i] visits all n elements before coming back.',
    'rd.str.nav': 'String', 'rd.str.title': 'Random string',
    'rd.str.desc': 'One or more strings over a preset or custom alphabet. Strings can be palindromes or use every character at most once.',
    'rd.tree.nav': 'Tree', 'rd.tree.title': 'Random tree',
    'rd.tree.desc': '<b>Uniform</b> uses a Prüfer code: every tree is equally likely, depth is usually about √n. <b>Random parent</b> gives shallow trees (depth about log n), <b>deep</b> gives long, almost path-like trees. Printed as an edge list or a parent array p₂ … pₙ.',
    'rd.dag.nav': 'DAG', 'rd.dag.title': 'Directed acyclic graph (DAG)',
    'rd.dag.desc': 'Every edge follows a hidden topological order, so there is never a cycle. Shuffling the labels keeps that order from matching 1..n. No duplicate edges.',
    'rd.graph.nav': 'Graph', 'rd.graph.title': 'Random graph',
    'rd.graph.desc': 'n nodes and m edges, optionally directed, connected (weakly, when directed), with self-loops (u u) and duplicate edges.',
    'rd.grid.nav': 'Grid', 'rd.grid.title': 'Grid / matrix',
    'rd.grid.desc': 'A character grid: the first character is the normal cell, the others fill about the chosen % of cells, with optional S and E cells. Or a matrix of numbers in [lo, hi].',

    'rd.f.n': 'n', 'rd.f.nodes': 'Nodes n', 'rd.f.m': 'Edges m', 'rd.f.lo': 'Minimum (lo)', 'rd.f.hi': 'Maximum (hi)',
    'rd.f.sort': 'Order', 'rd.f.parity': 'Even / odd', 'rd.f.sep': 'Separator', 'rd.f.distinct': 'Distinct values',
    'rd.f.showN': 'Print n on the first line', 'rd.f.showNM': 'Print "n m" on the first line', 'rd.f.showLen': 'Print the length before each string', 'rd.f.showRC': 'Print "rows cols" on the first line',
    'rd.f.base': 'Numbered from', 'rd.f.kind': 'Kind', 'rd.f.len': 'Length', 'rd.f.count': 'Strings', 'rd.f.alpha': 'Alphabet',
    'rd.f.chars': 'Custom characters', 'rd.f.skind': 'String kind', 'rd.f.shape': 'Shape', 'rd.f.format': 'Output format',
    'rd.f.weighted': 'Weighted', 'rd.f.wlo': 'Minimum weight', 'rd.f.whi': 'Maximum weight', 'rd.f.shuffle': 'Shuffle node labels and edge order',
    'rd.f.connected': 'Connected', 'rd.f.directed': 'Directed', 'rd.f.loops': 'Allow self-loops (u u)', 'rd.f.multi': 'Allow duplicate edges',
    'rd.f.rows': 'Rows', 'rd.f.cols': 'Columns', 'rd.f.gkind': 'Content', 'rd.f.cells': 'Cell characters (normal cell first)', 'rd.f.pct': '% special cells', 'rd.f.se': 'Place S and E cells',

    'rd.o.none': 'Unsorted', 'rd.o.asc': 'Ascending', 'rd.o.desc': 'Descending', 'rd.o.any': 'Any', 'rd.o.even': 'even', 'rd.o.odd': 'odd',
    'rd.o.space': 'Space', 'rd.o.line': 'New line', 'rd.o.b1': '1..n', 'rd.o.b0': '0..n−1',
    'rd.o.random': 'Random', 'rd.o.derange': 'Derangement', 'rd.o.cycle': 'Single cycle', 'rd.o.sorted': '1, 2, …, n', 'rd.o.reversed': 'n, …, 2, 1',
    'rd.o.lower': 'a–z', 'rd.o.upper': 'A–Z', 'rd.o.letters': 'a–z and A–Z', 'rd.o.digits': '0–9', 'rd.o.bin': '01', 'rd.o.ab': 'ab', 'rd.o.custom': 'Custom',
    'rd.o.palin': 'Palindrome', 'rd.o.uniq': 'All characters different',
    'rd.o.prufer': 'Uniform (Prüfer)', 'rd.o.randparent': 'Random parent (shallow)', 'rd.o.deep': 'Deep', 'rd.o.path': 'Path',
    'rd.o.star': 'Star', 'rd.o.binary': 'Complete binary', 'rd.o.caterpillar': 'Caterpillar',
    'rd.o.edges': 'Edge list', 'rd.o.parent': 'Parent array p₂ … pₙ', 'rd.o.chars': 'Characters', 'rd.o.nums': 'Numbers',

    'rd.e.int': '{name} must be an integer', 'rd.e.count': '{name} must be between {lo} and {hi}', 'rd.e.range': 'Needs {lo} ≤ {hi}',
    'rd.e.noParity': 'There is no {p} number in [lo, hi]',
    'rd.e.distinct': '[lo, hi] holds only {span} numbers, not enough for {n} distinct values',
    'rd.e.derange': 'There is no derangement with n = {n}', 'rd.e.alpha': 'No characters given',
    'rd.e.uniq': 'The alphabet has only {k} characters, not enough for a length-{n} string with all characters different',
    'rd.e.mMax': 'With these options m is at most {max}', 'rd.e.mMin': 'A connected graph needs m ≥ n − 1 = {min}',
    'rd.e.se': 'The grid needs at least 2 cells for S and E', 'rd.e.big': 'Too large: at most about {max} elements in total',
  },
});
})();
