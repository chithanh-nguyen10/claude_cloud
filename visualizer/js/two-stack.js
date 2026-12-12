/* 2-Stack Queue
   Hàng đợi dựng từ hai stack, luôn biết giá trị gộp ⊕ (min, max, sum, ...) của mọi phần tử đang trong hàng đợi.

   Cách làm của trang này:
   1. Mỗi thao tác (push / pop / query) chạy đúng thuật toán, và sau mỗi dòng pseudo code
      thì chụp lại trạng thái (một "bước").
   2. Phần phát lại chỉ việc vẽ lần lượt các bước đã chụp, nên lùi / tiến bước rất đơn giản. */
(function () {
'use strict';

const $ = (sel) => document.querySelector(sel);

/* =====================================================================
   1. Phép gộp ⊕
   ===================================================================== */
function gcd(a, b) {
  a = Math.abs(a); b = Math.abs(b);
  while (b !== 0) { [a, b] = [b, a % b]; }
  return a;
}

// apply: tính a ⊕ b      show: cách viết phép tính ra màn hình
const OPERATIONS = {
  min: { apply: (a, b) => Math.min(a, b), show: (a, b) => `min(${a}, ${b})` },
  max: { apply: (a, b) => Math.max(a, b), show: (a, b) => `max(${a}, ${b})` },
  sum: { apply: (a, b) => a + b,          show: (a, b) => `${a} + ${b}` },
  gcd: { apply: gcd,                      show: (a, b) => `gcd(${a}, ${b})` },
  and: { apply: (a, b) => a & b,          show: (a, b) => `${a} & ${b}` },
  or:  { apply: (a, b) => a | b,          show: (a, b) => `${a} | ${b}` },
};
let opName = 'min';
const combine = (a, b) => OPERATIONS[opName].apply(a, b);
const showCombine = (a, b) => OPERATIONS[opName].show(a, b);

/* =====================================================================
   2. Pseudo code (mỗi dòng có một id để tô sáng)
   ===================================================================== */
const PSEUDO = [
  { id: 'push',       indent: 0, kind: 'fn' },
  { id: 'push.if',    indent: 1 },
  { id: 'push.else',  indent: 1 },
  { id: 'push.do',    indent: 1 },

  { id: 'pop',        indent: 0, kind: 'fn' },
  { id: 'pop.if',     indent: 1 },
  { id: 'pop.while',  indent: 2 },
  { id: 'pop.take',   indent: 3 },
  { id: 'pop.if2',    indent: 3 },
  { id: 'pop.else2',  indent: 3 },
  { id: 'pop.do',     indent: 3 },
  { id: 'pop.pop',    indent: 1 },

  { id: 'query',      indent: 0, kind: 'fn' },
  { id: 'query.ret',  indent: 1 },
  { id: 'query.note', indent: 1, kind: 'note' },
];

/* =====================================================================
   3. Trạng thái thuật toán
   ===================================================================== */
const queue = { front: [], back: [] };     // mỗi phần tử: { v: giá trị, agg: giá trị gộp }
const vars = { x: null, agg: null, result: null };
const log = [];                            // các thao tác đã chạy xong
let combineCount = 0;                      // đã tính ⊕ bao nhiêu lần
let opCount = 0;                           // đã chạy bao nhiêu thao tác
let moving = false;                        // đang dời back sang front?
let holding = null;                        // phần tử vừa lấy khỏi back, chưa đặt vào front

const size = () => queue.front.length + queue.back.length;
const topIndex = (stack) => stack.length - 1;
const topOf = (stack) => stack[stack.length - 1];

/* =====================================================================
   4. Ghi lại từng bước
   ===================================================================== */
let steps = [];      // danh sách bước đã chụp
let current = 0;     // bước đang hiển thị

// marks: ô nào cần tô màu, ví dụ { side: 'back', index: 2, kind: 'read' | 'new' | 'out' }
function record(line, msgKey, msgParams, marks) {
  steps.push({
    front: queue.front.map((e) => ({ ...e })),
    back: queue.back.map((e) => ({ ...e })),
    vars: { ...vars },
    moving: moving,
    holding: holding,
    line: line,
    msg: { key: msgKey, params: msgParams || {} },
    marks: marks || [],
    combineCount: combineCount,
    opCount: opCount,
    logLength: log.length,
  });
}
const mark = (side, index, kind) => ({ side, index, kind });

/* =====================================================================
   5. Ba thao tác của thuật toán
   ===================================================================== */
function push(x) {
  const back = queue.back;
  vars.x = x; vars.agg = null; vars.result = null;
  record('push', 'ts.m.push', { x });

  if (back.length === 0) {
    vars.agg = x;
    record('push.if', 'ts.m.pushFirst', { x });
  } else {
    const top = topOf(back);
    vars.agg = combine(top.agg, x);
    combineCount++;
    record('push.else', 'ts.m.pushCombine', { expr: showCombine(top.agg, x), agg: vars.agg },
      [mark('back', topIndex(back), 'read')]);
  }

  back.push({ v: x, agg: vars.agg });
  opCount++;
  log.push({ kind: 'push', value: x });
  record('push.do', 'ts.m.pushDone', { x, agg: vars.agg }, [mark('back', topIndex(back), 'new')]);
}

function pop() {
  const front = queue.front, back = queue.back;
  vars.x = null; vars.agg = null; vars.result = null;

  if (size() === 0) {
    record('pop', 'ts.m.popEmpty');
    return;
  }
  record('pop', 'ts.m.pop');

  if (front.length > 0) {
    record('pop.if', 'ts.m.frontHas', { n: front.length });
  } else {
    record('pop.if', 'ts.m.frontEmpty', { n: back.length });
    moving = true;

    // dời toàn bộ back sang front: thứ tự bị đảo ngược, phần tử cũ nhất lên đỉnh front
    while (back.length > 0) {
      record('pop.while', 'ts.m.whileLeft', { n: back.length }, [mark('back', topIndex(back), 'read')]);

      const x = back.pop().v;
      holding = x;
      vars.x = x; vars.agg = null;
      record('pop.take', 'ts.m.take', { x });

      if (front.length === 0) {
        vars.agg = x;
        record('pop.if2', 'ts.m.moveFirst', { x });
      } else {
        const top = topOf(front);
        vars.agg = combine(x, top.agg);
        combineCount++;
        record('pop.else2', 'ts.m.moveCombine', { expr: showCombine(x, top.agg), agg: vars.agg },
          [mark('front', topIndex(front), 'read')]);
      }

      front.push({ v: x, agg: vars.agg });
      holding = null;
      record('pop.do', 'ts.m.moved', { x, agg: vars.agg }, [mark('front', topIndex(front), 'new')]);
    }
    moving = false;
    record('pop.while', 'ts.m.whileDone');
  }

  const removed = topOf(front).v;
  vars.x = removed; vars.agg = null;
  record('pop.pop', 'ts.m.popping', { x: removed }, [mark('front', topIndex(front), 'out')]);

  front.pop();
  opCount++;
  log.push({ kind: 'pop', value: removed });
  record('pop.pop', 'ts.m.popped', { x: removed });
}

function query() {
  const front = queue.front, back = queue.back;
  vars.x = null; vars.agg = null; vars.result = null;
  record('query', 'ts.m.query');

  const left = front.length > 0 ? topOf(front).agg : null;
  const right = back.length > 0 ? topOf(back).agg : null;
  const marks = [];
  if (left !== null) marks.push(mark('front', topIndex(front), 'read'));
  if (right !== null) marks.push(mark('back', topIndex(back), 'read'));

  let msgKey, params = {};
  if (left === null && right === null) {
    msgKey = 'ts.m.queryEmpty';
  } else if (left === null) {
    vars.result = right; msgKey = 'ts.m.queryOnlyBack'; params = { res: right };
  } else if (right === null) {
    vars.result = left; msgKey = 'ts.m.queryOnlyFront'; params = { res: left };
  } else {
    vars.result = combine(left, right);
    combineCount++;
    msgKey = 'ts.m.queryBoth'; params = { expr: showCombine(left, right), res: vars.result };
  }

  opCount++;
  log.push({ kind: 'query', value: vars.result });
  record('query.ret', msgKey, params, marks);
}

// Cửa sổ trượt độ dài k: push từng phần tử, quá k thì pop, đủ k thì query
function slidingWindow(values, k) {
  values.forEach((x, i) => {
    push(x);
    if (size() > k) pop();
    if (i >= k - 1) query();
  });
}

function resetAll() {
  stopPlaying();
  queue.front = []; queue.back = [];
  vars.x = null; vars.agg = null; vars.result = null;
  log.length = 0;
  combineCount = 0; opCount = 0;
  moving = false; holding = null;
  steps = [];
  record(null, 'ts.m.start');
  showStep(0);
}

/* =====================================================================
   6. Vẽ một bước
   ===================================================================== */
function renderStack(el, items, side, marks) {
  if (items.length === 0) {
    el.innerHTML = `<div class="empty">${t('ts.empty')}</div>`;
    return;
  }
  el.innerHTML = items.map((item, i) => {
    const m = marks.find((mk) => mk.side === side && mk.index === i);
    const classes = ['cell', m ? m.kind : '', i === items.length - 1 ? 'top' : ''].join(' ');
    return `<div class="${classes}"><span class="v">${item.v}</span><span class="agg">agg <b>${item.agg}</b></span></div>`;
  }).join('');
}

// Thứ tự thật của hàng đợi, cũ nhất bên trái.
// Bình thường: đỉnh front ... đáy front (cũ), rồi đáy back ... đỉnh back (mới).
// Khi đang dời back sang front thì ngược lại: phần còn ở back là cũ nhất, rồi phần tử đang cầm, rồi front.
function renderQueueOrder(step) {
  const fromFront = step.front.slice().reverse().map((e) => `<span class="f">${e.v}</span>`);
  const fromBack = step.back.map((e) => `<span class="b">${e.v}</span>`);
  const held = step.holding === null ? [] : [`<span class="h">${step.holding}</span>`];
  const all = step.moving ? fromBack.concat(held, fromFront) : fromFront.concat(fromBack);
  $('#tsQueue').innerHTML = all.length ? all.join('') : `<span class="none">${t('ts.empty')}</span>`;
}

function renderVar(id, value) {
  const el = $(id);
  el.textContent = value === null ? '—' : String(value);
  el.parentElement.classList.toggle('set', value !== null);
}

function renderPseudo(activeLine) {
  $('#tsCode').innerHTML = PSEUDO.map((line) => {
    const classes = ['ln', line.kind || '', line.id === activeLine ? 'run' : ''].join(' ');
    const indent = `style="--indent:${line.indent}"`;
    return `<div class="${classes}" ${indent}>${escapeHtml(t('ts.code.' + line.id))}</div>`;
  }).join('');
  $('#tsOpTag').textContent = '⊕ = ' + opName;
}

function renderMessage(msg) {
  // phép tính trong lời giải thích được in đậm kiểu code
  const params = {};
  for (const [key, value] of Object.entries(msg.params)) params[key] = `<code>${escapeHtml(String(value))}</code>`;
  const el = $('#tsMsg');
  el.innerHTML = t(msg.key, params);
  el.classList.toggle('warn', msg.key === 'ts.m.popEmpty');
}

function renderStats(step) {
  const average = step.opCount ? (step.combineCount / step.opCount).toFixed(2) : '—';
  $('#tsStats').innerHTML =
    row(t('ts.st.ops'), step.opCount) +
    row(t('ts.st.combines'), step.combineCount) +
    row(t('ts.st.avg'), average, t('ts.st.avgNote')) +
    row(t('ts.st.size'), step.front.length + step.back.length);

  const done = log.slice(0, step.logLength);
  $('#tsLog').innerHTML = done.length
    ? done.map((entry) => {
        if (entry.kind === 'push') return `<span>push ${entry.value}</span>`;
        if (entry.kind === 'pop') return `<span>pop → ${entry.value}</span>`;
        return `<span class="q">query = ${entry.value === null ? '—' : entry.value}</span>`;
      }).join('')
    : `<span class="none">${t('ts.logEmpty')}</span>`;
}

function row(label, value, note) {
  return `<div class="kv"><div class="k">${label}</div><div class="v">${value}${note ? `<small>${note}</small>` : ''}</div></div>`;
}

function showStep(index) {
  current = Math.max(0, Math.min(index, steps.length - 1));
  const step = steps[current];

  renderStack($('#tsFront'), step.front, 'front', step.marks);
  renderStack($('#tsBack'), step.back, 'back', step.marks);
  renderQueueOrder(step);
  renderVar('#tsRegX', step.vars.x);
  renderVar('#tsRegAgg', step.vars.agg);
  renderVar('#tsRegRes', step.vars.result);
  renderPseudo(step.line);
  renderMessage(step.msg);
  renderStats(step);

  $('#tsStepNo').textContent = t('ts.stepNo', { i: current, n: steps.length - 1 });
  $('#tsFirst').disabled = $('#tsPrev').disabled = current === 0;
  $('#tsLast').disabled = $('#tsNext').disabled = current === steps.length - 1;
}

/* =====================================================================
   7. Phát lại
   ===================================================================== */
let timer = null;

// thanh tốc độ 1..9, ở giữa (5) là khoảng 0.7 giây mỗi bước
const stepDelay = () => 700 * Math.pow(2, (5 - Number($('#tsSpeed').value)) / 2);

function startPlaying() {
  if (timer !== null) return;
  if (current >= steps.length - 1) return;
  setPlayButton(true);
  const tick = () => {
    if (current >= steps.length - 1) { stopPlaying(); return; }
    showStep(current + 1);
    timer = setTimeout(tick, stepDelay());
  };
  timer = setTimeout(tick, Math.min(250, stepDelay()));
}

function stopPlaying() {
  if (timer !== null) clearTimeout(timer);
  timer = null;
  setPlayButton(false);
}

function setPlayButton(playing) {
  const b = $('#tsPlay');
  b.textContent = playing ? '⏸' : '▶';
  b.title = t(playing ? 'ts.p.pause' : 'ts.p.play');
}

// sau mỗi thao tác của người dùng: chạy tới bước mới (hoặc nhảy thẳng tới nếu chọn "bỏ qua animation")
function afterOperation() {
  if ($('#tsInstant').checked) { stopPlaying(); showStep(steps.length - 1); return; }
  showStep(current);   // cập nhật số bước và nút tiến/lùi ngay, vì vừa có thêm bước mới
  startPlaying();
}

/* =====================================================================
   8. Đọc dữ liệu nhập
   ===================================================================== */
const LIMIT = 1e9;

function parseNumber(text) {
  const n = Number(text.trim());
  if (text.trim() === '' || !Number.isInteger(n) || Math.abs(n) > LIMIT) throw new Error(t('ts.e.int', { s: text.trim() || '∅' }));
  return n;
}

function parseList(text) {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  if (parts.length === 0) throw new Error(t('ts.e.emptyArr'));
  if (parts.length > 40) throw new Error(t('ts.e.tooLong'));
  return parts.map(parseNumber);
}

function showError(err) {
  const box = $('#tsErr');
  box.hidden = !err;
  box.textContent = err ? err.message : '';
}

function runSafely(action) {
  try { showError(null); action(); afterOperation(); }
  catch (err) { showError(err); }
}

/* =====================================================================
   9. Gắn nút bấm
   ===================================================================== */
$('#tsPush').addEventListener('click', () => runSafely(() => push(parseNumber($('#tsVal').value))));
$('#tsPop').addEventListener('click', () => runSafely(pop));
$('#tsQuery').addEventListener('click', () => runSafely(query));
$('#tsVal').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#tsPush').click(); });

$('#tsRun').addEventListener('click', () => {
  try {
    const values = parseList($('#tsArr').value);
    const k = parseNumber($('#tsK').value);
    if (k < 1 || k > values.length) throw new Error(t('ts.e.k', { n: values.length }));
    showError(null);
    resetAll();
    slidingWindow(values, k);
    afterOperation();
  } catch (err) { showError(err); }
});

$('#tsRandom').addEventListener('click', () => {
  const n = 10;
  const maxValue = opName === 'gcd' ? 60 : 20;
  const values = Array.from({ length: n }, () => 1 + Math.floor(Math.random() * maxValue));
  $('#tsArr').value = values.join(' ');
  $('#tsK').value = 2 + Math.floor(Math.random() * 3);
});

$('#tsReset').addEventListener('click', () => { showError(null); resetAll(); });

// đổi phép gộp thì giá trị agg cũ không còn đúng: làm lại từ đầu
$('#tsOp').addEventListener('change', (e) => { opName = e.target.value; resetAll(); });

$('#tsFirst').addEventListener('click', () => { stopPlaying(); showStep(0); });
$('#tsPrev').addEventListener('click', () => { stopPlaying(); showStep(current - 1); });
$('#tsNext').addEventListener('click', () => { stopPlaying(); showStep(current + 1); });
$('#tsLast').addEventListener('click', () => { stopPlaying(); showStep(steps.length - 1); });
$('#tsPlay').addEventListener('click', () => { if (timer !== null) stopPlaying(); else startPlaying(); });

// phím tắt: ← → lùi/tiến, Space chạy/dừng (khi không gõ trong ô nhập)
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, select, textarea, button') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (document.querySelector('[data-sec-panel="twostack"]').hidden) return;
  if (e.key === 'ArrowLeft') { e.preventDefault(); $('#tsPrev').click(); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); $('#tsNext').click(); }
  else if (e.key === ' ') { e.preventDefault(); $('#tsPlay').click(); }
});

I18N.onChange(() => { showStep(current); setPlayButton(timer !== null); });

function escapeHtml(s) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/* =====================================================================
   10. Chuỗi hiển thị (VI / EN)
   ===================================================================== */
I18N.add({
  vi: {
    'ts.nav': '2-Stack Queue',
    'ts.title': '2-Stack Queue',
    'ts.desc': 'Hàng đợi dựng từ hai stack, trả lời được giá trị gộp ⊕ (min, max, gcd, ...) của toàn bộ hàng đợi. ' +
      'Mỗi phần tử lưu kèm <b>agg</b>: giá trị gộp từ nó tới đáy stack. Mỗi phần tử chỉ bị dời từ back sang front đúng 1 lần, nên trung bình O(1) mỗi thao tác. ' +
      'Dùng cho cửa sổ trượt với phép không có nghịch đảo.',
    'ts.op': 'Phép gộp ⊕', 'ts.value': 'Giá trị', 'ts.arr': 'Cửa sổ trượt: dãy số và độ dài k',
    'ts.run': 'Chạy cửa sổ trượt', 'ts.random': 'Ngẫu nhiên', 'ts.reset': 'Xoá hết',
    'ts.p.first': 'Về bước đầu', 'ts.p.prev': 'Lùi một bước', 'ts.p.play': 'Chạy', 'ts.p.pause': 'Dừng',
    'ts.p.next': 'Tiến một bước', 'ts.p.last': 'Tới bước cuối',
    'ts.speed': 'Tốc độ', 'ts.instant': 'Bỏ qua animation', 'ts.stepNo': 'bước {i}/{n}',
    'ts.frontRole': 'lấy ra ở đây', 'ts.backRole': 'thêm vào ở đây',
    'ts.result': 'kết quả', 'ts.queueOrder': 'Thứ tự trong hàng đợi (cũ → mới)', 'ts.empty': 'rỗng',
    'ts.keys': 'Phím tắt: ← → lùi/tiến một bước, Space để chạy/dừng.',
    'ts.pseudo': 'Pseudo code', 'ts.stats': 'Thống kê', 'ts.log': 'Các thao tác đã chạy', 'ts.logEmpty': 'Chưa có thao tác nào',
    'ts.st.ops': 'Số thao tác', 'ts.st.combines': 'Số lần tính ⊕', 'ts.st.avg': 'Trung bình ⊕ / thao tác',
    'ts.st.avgNote': 'luôn ≤ 2: đây là O(1) trung bình', 'ts.st.size': 'Số phần tử trong hàng đợi',

    'ts.code.push': 'push(x):',
    'ts.code.push.if': 'nếu back rỗng: agg ← x',
    'ts.code.push.else': 'ngược lại: agg ← back.top.agg ⊕ x',
    'ts.code.push.do': 'đặt (x, agg) lên đỉnh back',
    'ts.code.pop': 'pop():',
    'ts.code.pop.if': 'nếu front rỗng:',
    'ts.code.pop.while': 'lặp khi back còn phần tử:',
    'ts.code.pop.take': 'x ← lấy giá trị ở đỉnh back ra',
    'ts.code.pop.if2': 'nếu front rỗng: agg ← x',
    'ts.code.pop.else2': 'ngược lại: agg ← x ⊕ front.top.agg',
    'ts.code.pop.do': 'đặt (x, agg) lên đỉnh front',
    'ts.code.pop.pop': 'bỏ phần tử ở đỉnh front',
    'ts.code.query': 'query():',
    'ts.code.query.ret': 'trả về front.top.agg ⊕ back.top.agg',
    'ts.code.query.note': '(stack nào rỗng thì bỏ qua phần đó)',

    'ts.m.start': 'Hàng đợi đang rỗng. Bấm push / pop / query, hoặc chạy cửa sổ trượt.',
    'ts.m.push': 'Thêm {x} vào hàng đợi. Phần tử mới luôn vào stack back.',
    'ts.m.pushFirst': 'back đang rỗng, nên agg của {x} chính là {x}.',
    'ts.m.pushCombine': 'Gộp agg ở đỉnh back với x: {expr} = {agg}.',
    'ts.m.pushDone': 'Đặt ({x}, agg {agg}) lên đỉnh back.',
    'ts.m.pop': 'Lấy phần tử cũ nhất ra khỏi hàng đợi. Phần tử cũ nhất luôn nằm ở đỉnh front.',
    'ts.m.popEmpty': 'Hàng đợi rỗng, không có gì để pop.',
    'ts.m.frontHas': 'front còn {n} phần tử, không cần dời gì cả.',
    'ts.m.frontEmpty': 'front rỗng: dời cả {n} phần tử của back sang front (thứ tự bị đảo ngược).',
    'ts.m.whileLeft': 'back còn {n} phần tử, dời tiếp phần tử ở đỉnh.',
    'ts.m.take': 'Lấy {x} ra khỏi đỉnh back.',
    'ts.m.moveFirst': 'front đang rỗng, nên agg của {x} chính là {x}.',
    'ts.m.moveCombine': 'Gộp x với agg ở đỉnh front: {expr} = {agg}.',
    'ts.m.moved': 'Đặt ({x}, agg {agg}) lên đỉnh front.',
    'ts.m.whileDone': 'back đã rỗng, dời xong.',
    'ts.m.popping': 'Đỉnh front là {x}, phần tử cũ nhất: bỏ nó đi.',
    'ts.m.popped': 'Đã lấy {x} ra khỏi hàng đợi.',
    'ts.m.query': 'Hỏi giá trị gộp của cả hàng đợi.',
    'ts.m.queryEmpty': 'Hàng đợi rỗng, không có kết quả.',
    'ts.m.queryOnlyBack': 'front rỗng, kết quả là agg ở đỉnh back: {res}.',
    'ts.m.queryOnlyFront': 'back rỗng, kết quả là agg ở đỉnh front: {res}.',
    'ts.m.queryBoth': 'Gộp hai agg ở hai đỉnh: {expr} = {res}.',

    'ts.e.int': '"{s}" không phải số nguyên hợp lệ (|x| ≤ 1e9)', 'ts.e.emptyArr': 'Nhập ít nhất một số',
    'ts.e.tooLong': 'Tối đa 40 số để dễ theo dõi', 'ts.e.k': 'k phải từ 1 đến {n}',
  },
  en: {
    'ts.nav': '2-Stack Queue',
    'ts.title': '2-Stack Queue',
    'ts.desc': 'A queue built from two stacks that can report the combined value ⊕ (min, max, gcd, ...) of everything in it. ' +
      'Each element stores <b>agg</b>: the combined value from it down to the bottom of its stack. Every element moves from back to front only once, so each operation is O(1) amortized. ' +
      'Used for sliding windows over operations with no inverse.',
    'ts.op': 'Operation ⊕', 'ts.value': 'Value', 'ts.arr': 'Sliding window: array and length k',
    'ts.run': 'Run sliding window', 'ts.random': 'Random', 'ts.reset': 'Clear',
    'ts.p.first': 'First step', 'ts.p.prev': 'Step back', 'ts.p.play': 'Play', 'ts.p.pause': 'Pause',
    'ts.p.next': 'Step forward', 'ts.p.last': 'Last step',
    'ts.speed': 'Speed', 'ts.instant': 'Skip animation', 'ts.stepNo': 'step {i}/{n}',
    'ts.frontRole': 'removed here', 'ts.backRole': 'added here',
    'ts.result': 'result', 'ts.queueOrder': 'Queue order (old → new)', 'ts.empty': 'empty',
    'ts.keys': 'Shortcuts: ← → step back/forward, Space to play/pause.',
    'ts.pseudo': 'Pseudocode', 'ts.stats': 'Statistics', 'ts.log': 'Operations done', 'ts.logEmpty': 'No operations yet',
    'ts.st.ops': 'Operations', 'ts.st.combines': '⊕ computed', 'ts.st.avg': 'Average ⊕ per operation',
    'ts.st.avgNote': 'always ≤ 2: O(1) amortized', 'ts.st.size': 'Elements in the queue',

    'ts.code.push': 'push(x):',
    'ts.code.push.if': 'if back is empty: agg ← x',
    'ts.code.push.else': 'else: agg ← back.top.agg ⊕ x',
    'ts.code.push.do': 'put (x, agg) on top of back',
    'ts.code.pop': 'pop():',
    'ts.code.pop.if': 'if front is empty:',
    'ts.code.pop.while': 'while back is not empty:',
    'ts.code.pop.take': 'x ← take the value off the top of back',
    'ts.code.pop.if2': 'if front is empty: agg ← x',
    'ts.code.pop.else2': 'else: agg ← x ⊕ front.top.agg',
    'ts.code.pop.do': 'put (x, agg) on top of front',
    'ts.code.pop.pop': 'remove the top of front',
    'ts.code.query': 'query():',
    'ts.code.query.ret': 'return front.top.agg ⊕ back.top.agg',
    'ts.code.query.note': '(skip the side whose stack is empty)',

    'ts.m.start': 'The queue is empty. Press push / pop / query, or run a sliding window.',
    'ts.m.push': 'Add {x} to the queue. New elements always go into the back stack.',
    'ts.m.pushFirst': 'back is empty, so the agg of {x} is just {x}.',
    'ts.m.pushCombine': 'Combine the agg on top of back with x: {expr} = {agg}.',
    'ts.m.pushDone': 'Put ({x}, agg {agg}) on top of back.',
    'ts.m.pop': 'Remove the oldest element. The oldest element is always on top of front.',
    'ts.m.popEmpty': 'The queue is empty, nothing to pop.',
    'ts.m.frontHas': 'front still has {n} element(s), nothing to move.',
    'ts.m.frontEmpty': 'front is empty: move all {n} element(s) of back to front (the order gets reversed).',
    'ts.m.whileLeft': 'back has {n} element(s) left, move the top one.',
    'ts.m.take': 'Take {x} off the top of back.',
    'ts.m.moveFirst': 'front is empty, so the agg of {x} is just {x}.',
    'ts.m.moveCombine': 'Combine x with the agg on top of front: {expr} = {agg}.',
    'ts.m.moved': 'Put ({x}, agg {agg}) on top of front.',
    'ts.m.whileDone': 'back is empty, moving is done.',
    'ts.m.popping': 'The top of front is {x}, the oldest element: remove it.',
    'ts.m.popped': '{x} has left the queue.',
    'ts.m.query': 'Ask for the combined value of the whole queue.',
    'ts.m.queryEmpty': 'The queue is empty, there is no result.',
    'ts.m.queryOnlyBack': 'front is empty, the result is the agg on top of back: {res}.',
    'ts.m.queryOnlyFront': 'back is empty, the result is the agg on top of front: {res}.',
    'ts.m.queryBoth': 'Combine the aggs on both tops: {expr} = {res}.',

    'ts.e.int': '"{s}" is not a valid integer (|x| ≤ 1e9)', 'ts.e.emptyArr': 'Enter at least one number',
    'ts.e.tooLong': 'At most 40 numbers, to keep it readable', 'ts.e.k': 'k must be between 1 and {n}',
  },
});

resetAll();
})();
