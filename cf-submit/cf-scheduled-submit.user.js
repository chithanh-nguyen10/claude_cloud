// ==UserScript==
// @name         Codeforces: hẹn giờ submit
// @namespace    cp-tools
// @version      1.0.0
// @description  Hẹn giờ nộp bài trên Codeforces, rồi báo kết quả chấm. Schedule a Codeforces submission and get its verdict.
// @match        https://codeforces.com/*
// @match        https://*.codeforces.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

/*
 * Cách dùng: mở trang Submit của Codeforces, chọn bài, ngôn ngữ, dán code như bình thường,
 * nhưng thay vì bấm Submit thì mở bảng "Hẹn giờ" (nút ⏰ ở góc phải dưới) và chọn giờ nộp.
 * Đến giờ, script điền lại đúng form đó và bấm Submit giúp bạn, rồi theo dõi kết quả qua API.
 *
 * Script chạy ngay trong trình duyệt đã đăng nhập, không cần và không lưu mật khẩu.
 * Điều kiện: máy bật, trình duyệt mở, có ít nhất một tab Codeforces đang mở lúc đến giờ.
 *
 * Các bước của một lần hẹn (job.status):
 *   waiting  → đang chờ tới giờ
 *   opening  → tới giờ nhưng tab không ở trang Submit: mở trang Submit (thử lại nếu chưa mở được)
 *   sending  → đã điền form và bấm Submit, chờ trang tải lại
 *   checking → Codeforces đã nhận bài, đang đợi kết quả chấm qua API
 *   done     → có kết quả        failed → lỗi (ghi rõ lý do)        cancelled → đã huỷ
 */
(function () {
  'use strict';

  /* =====================================================================
     1. Chữ hiển thị (tiếng Việt nếu trình duyệt dùng tiếng Việt, không thì tiếng Anh)
     ===================================================================== */
  const VI = (navigator.language || '').toLowerCase().startsWith('vi');
  const TEXT = {
    title: ['Hẹn giờ submit', 'Scheduled submit'],
    current: ['Bài đang chọn trên trang này', 'Problem selected on this page'],
    problem: ['Bài', 'Problem'],
    language: ['Ngôn ngữ', 'Language'],
    code: ['Code', 'Code'],
    lines: ['{n} dòng', '{n} lines'],
    at: ['Nộp lúc', 'Submit at'],
    schedule: ['Hẹn giờ', 'Schedule'],
    notSubmitPage: ['Mở trang Submit của một contest (hoặc Problemset) rồi điền form như bình thường để hẹn giờ.',
      'Open a contest (or Problemset) Submit page and fill in the form as usual to schedule it.'],
    noCode: ['Chưa có code: dán code vào ô Source code hoặc chọn file trước.', 'No code yet: paste it into Source code or choose a file first.'],
    noProblem: ['Chưa chọn bài.', 'No problem selected.'],
    pastTime: ['Giờ nộp phải ở tương lai.', 'The submit time must be in the future.'],
    scheduled: ['Đã hẹn: {p} lúc {t}', 'Scheduled: {p} at {t}'],
    jobs: ['Các lần hẹn', 'Scheduled'],
    none: ['Chưa hẹn bài nào.', 'Nothing scheduled.'],
    cancel: ['Huỷ', 'Cancel'],
    remove: ['Xoá', 'Remove'],
    clearDone: ['Xoá các mục đã xong', 'Clear finished'],
    offset: ['Đồng hồ máy {d} so với Codeforces (đã tự bù).', 'Your clock is {d} vs Codeforces (corrected).'],
    offsetFast: ['nhanh {s}s', '{s}s fast'],
    offsetSlow: ['chậm {s}s', '{s}s slow'],
    offsetOk: ['khớp', 'in sync'],
    keepOpen: ['Giữ trình duyệt mở và máy không ngủ tới giờ nộp.', 'Keep the browser open and the computer awake until then.'],
    s_waiting: ['còn {left}', 'in {left}'],
    s_opening: ['đang mở trang Submit… (lần {k})', 'opening the Submit page… (try {k})'],
    s_sending: ['đang nộp…', 'submitting…'],
    s_checking: ['đã nộp, đang chấm…', 'submitted, judging…'],
    s_done: ['xong', 'done'],
    s_failed: ['lỗi', 'failed'],
    s_cancelled: ['đã huỷ', 'cancelled'],
    errNoForm: ['Không mở được trang Submit sau {k} lần thử (contest chưa bắt đầu, đã kết thúc, hoặc phiên đăng nhập hết hạn).',
      'Could not open the Submit page after {k} tries (contest not started or over, or you are logged out).'],
    errUnknown: ['Không rõ Codeforces có nhận bài không. Hãy xem trang My submissions.', 'Not sure the submission went through. Check My submissions.'],
    errFill: ['Không điền được form: {m}', 'Could not fill in the form: {m}'],
    errNoVerdict: ['Đã nộp nhưng hết thời gian chờ kết quả. Xem trang My submissions.', 'Submitted, but gave up waiting for the verdict. Check My submissions.'],
    notifyTitle: ['Codeforces: {p}', 'Codeforces: {p}'],
    tests: ['{n} test đúng', '{n} tests passed'],
  };
  function t(key, params) {
    let s = TEXT[key][VI ? 0 : 1];
    for (const k in params || {}) s = s.split('{' + k + '}').join(params[k]);
    return s;
  }

  /* =====================================================================
     2. Lưu trữ: danh sách lần hẹn dùng chung mọi tab (localStorage của codeforces.com)
     ===================================================================== */
  const KEY_JOBS = 'cfss.jobs';
  const KEY_LEADER = 'cfss.leader';

  function loadJobs() {
    try { return JSON.parse(localStorage.getItem(KEY_JOBS)) || []; } catch (e) { return []; }
  }
  function saveJobs(jobs) { localStorage.setItem(KEY_JOBS, JSON.stringify(jobs)); }
  function updateJob(id, change) {
    const jobs = loadJobs();
    const job = jobs.find((j) => j.id === id);
    if (!job) return null;
    Object.assign(job, change);
    saveJobs(jobs);
    return job;
  }

  // mỗi tab có một mã riêng; sessionStorage giữ nguyên mã khi tab chuyển trang
  let TAB = sessionStorage.getItem('cfss.tab');
  if (!TAB) { TAB = Math.random().toString(36).slice(2); sessionStorage.setItem('cfss.tab', TAB); }

  // chỉ một tab ("tab chính") lo việc tới giờ thì nộp, để không nộp hai lần
  function isLeader() {
    let leader = null;
    try { leader = JSON.parse(localStorage.getItem(KEY_LEADER)); } catch (e) { /* hỏng thì coi như chưa có */ }
    const now = Date.now();
    if (!leader || leader.tab === TAB || now - leader.t > 3000) {
      localStorage.setItem(KEY_LEADER, JSON.stringify({ tab: TAB, t: now }));
      return true;
    }
    return false;
  }

  /* =====================================================================
     3. Đồng hồ: bù độ lệch giữa máy bạn và máy chủ Codeforces
     ===================================================================== */
  let clockOffset = 0;   // giờ Codeforces = Date.now() + clockOffset (mili giây)
  const serverNow = () => Date.now() + clockOffset;

  async function measureClockOffset() {
    const samples = [];
    for (let i = 0; i < 3; i++) {
      try {
        const t0 = Date.now();
        const res = await fetch(location.origin + '/robots.txt?_=' + t0, { method: 'HEAD', cache: 'no-store' });
        const t1 = Date.now();
        const date = Date.parse(res.headers.get('Date'));
        // header Date chỉ chính xác tới giây: lấy giữa giây (+500ms) và giữa lúc gửi / nhận
        if (date) samples.push(date + 500 - (t0 + t1) / 2);
      } catch (e) { /* mạng lỗi: bỏ qua mẫu này */ }
    }
    if (samples.length) {
      samples.sort((a, b) => a - b);
      const median = samples[Math.floor(samples.length / 2)];
      clockOffset = Math.abs(median) < 1500 ? 0 : median;   // lệch dưới 1.5 giây thì coi như khớp (header không chính xác hơn)
    }
    render();
  }

  // đồng hồ tích tắc 4 lần/giây; chạy trong Web Worker để tab nền không bị trình duyệt làm chậm
  function startTicker(onTick) {
    let fallback = null;
    const useInterval = () => { if (!fallback) fallback = setInterval(onTick, 250); };
    try {
      const src = 'setInterval(function () { postMessage(0); }, 250);';
      const worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      worker.onmessage = onTick;
      worker.onerror = useInterval;          // trang chặn Worker: dùng setInterval thường
    } catch (e) { useInterval(); }
  }

  /* =====================================================================
     4. Đọc và điền form Submit của Codeforces
     ===================================================================== */
  function findSubmitForm() {
    const forms = Array.from(document.querySelectorAll('form'));
    return forms.find((f) => f.querySelector('[name="programTypeId"]') && f.querySelector('[name="source"]')) || null;
  }

  function problemField(form) {
    return form.querySelector('[name="submittedProblemIndex"]') || form.querySelector('[name="submittedProblemCode"]');
  }

  // trình soạn thảo Ace trên trang (nếu đang bật)
  function aceEditor() {
    const el = document.getElementById('editor');
    if (!window.ace || !el || el.offsetParent === null) return null;
    try { return window.ace.edit('editor'); } catch (e) { return null; }
  }

  function readCode(form) {
    const ace = aceEditor();
    if (ace) return ace.getValue();
    return form.querySelector('[name="source"]').value;
  }

  function readFileInput(form) {
    const input = form.querySelector('input[type="file"]');
    const file = input && input.files && input.files[0];
    if (!file) return Promise.resolve(null);
    return file.text();
  }

  // đọc toàn bộ những gì người dùng đã chọn trên form hiện tại
  async function readForm(form) {
    const pf = problemField(form);
    const lang = form.querySelector('select[name="programTypeId"]');
    const fromFile = await readFileInput(form);
    const problemValue = pf ? pf.value.trim() : '';
    const problemLabel = pf && pf.tagName === 'SELECT' ? (pf.selectedOptions[0] || {}).textContent : problemValue;
    return {
      problemName: pf ? pf.name : '',
      problemValue,
      problemLabel: (problemLabel || '').trim(),
      langId: lang.value,
      langLabel: (lang.selectedOptions[0] || {}).textContent.trim(),
      code: fromFile !== null ? fromFile : readCode(form),
    };
  }

  // điền lại form theo một lần hẹn, rồi bấm Submit của chính trang (để Codeforces tự thêm các trường ẩn)
  function fillAndSubmit(form, job) {
    const pf = form.querySelector(`[name="${job.problemName}"]`);
    if (!pf) throw new Error('problem field');
    pf.value = job.problemValue;
    if (pf.value !== job.problemValue) throw new Error(job.problemLabel);
    pf.dispatchEvent(new Event('change', { bubbles: true }));

    const lang = form.querySelector('select[name="programTypeId"]');
    lang.value = job.langId;
    if (lang.value !== job.langId) throw new Error(job.langLabel);
    lang.dispatchEvent(new Event('change', { bubbles: true }));

    const fileInput = form.querySelector('input[type="file"]');
    if (fileInput) fileInput.value = '';
    form.querySelector('[name="source"]').value = job.code;
    const ace = aceEditor();
    if (ace) ace.setValue(job.code, -1);

    // Codeforces đôi khi hỏi xác nhận (ví dụ ngôn ngữ trông không khớp code): tự đồng ý cho lần nộp này
    window.confirm = () => true;

    const button = form.querySelector('input[type="submit"], button[type="submit"]');
    if (button) button.click(); else form.submit();
  }

  /* =====================================================================
     5. Xử lý các lần hẹn theo thời gian
     ===================================================================== */
  const MAX_OPEN_TRIES = 30;      // tới giờ mà trang Submit chưa mở được: thử lại tối đa chừng này lần
  const RETRY_MS = 2000;
  const isStatusPage = () => /\/(my|status)(\/|$)|\/submissions\//.test(location.pathname);

  function onTick() {
    render();
    if (!isLeader()) return;
    const now = serverNow();
    for (const job of loadJobs()) {
      if (job.status === 'waiting' && now >= job.at) startJob(job);
    }
  }

  function startJob(job) {
    const form = findSubmitForm();
    if (form && location.pathname === job.submitPath) {
      submitNow(form, job);
      return;
    }
    updateJob(job.id, { status: 'opening', tab: TAB, tries: 1 });
    location.href = job.submitPath;
  }

  function submitNow(form, job) {
    try {
      updateJob(job.id, { status: 'sending', tab: TAB, sentAt: Date.now() });
      fillAndSubmit(form, job);
    } catch (e) {
      updateJob(job.id, { status: 'failed', error: t('errFill', { m: e.message }) });
      notify(job, t('errFill', { m: e.message }));
    }
  }

  // mỗi lần trang tải xong: tiếp tục các lần hẹn mà tab này đang làm dở
  function resumeAfterPageLoad() {
    for (const job of loadJobs()) {
      if (job.tab !== TAB) continue;

      if (job.status === 'opening') {
        const form = findSubmitForm();
        if (form) submitNow(form, job);
        else if (job.tries >= MAX_OPEN_TRIES) {
          updateJob(job.id, { status: 'failed', error: t('errNoForm', { k: job.tries }) });
          notify(job, t('errNoForm', { k: job.tries }));
        } else {
          updateJob(job.id, { tries: job.tries + 1 });
          setTimeout(() => { location.href = job.submitPath; }, RETRY_MS);
        }
      }

      if (job.status === 'sending') {
        const form = findSubmitForm();
        const errorText = form && Array.from(form.querySelectorAll('.error')).map((e) => e.textContent.trim()).filter(Boolean).join(' · ');
        if (isStatusPage()) {
          updateJob(job.id, { status: 'checking' });
          watchVerdict(job.id);
        } else if (errorText) {
          updateJob(job.id, { status: 'failed', error: errorText });
          notify(job, errorText);
        } else if (Date.now() - job.sentAt > 60000) {
          updateJob(job.id, { status: 'failed', error: t('errUnknown') });
        }
      }

      if (job.status === 'checking') watchVerdict(job.id);
    }
  }

  /* =====================================================================
     6. Lấy kết quả chấm qua API (user.status)
     ===================================================================== */
  const watching = new Set();

  function currentHandle() {
    const a = document.querySelector('.lang-chooser a[href^="/profile/"], #header a[href^="/profile/"]');
    return a ? a.getAttribute('href').split('/').pop() : null;
  }

  // "1234A" (Problemset) hoặc "A" trong contest 1234 → { contestId, index }
  function problemId(job) {
    if (job.problemName === 'submittedProblemCode') {
      const m = /^(\d+)\s*([A-Za-z]\d*)$/.exec(job.problemValue);
      return m ? { contestId: Number(m[1]), index: m[2].toUpperCase() } : { contestId: null, index: job.problemValue };
    }
    const m = /\/(contest|gym)\/(\d+)/.exec(job.submitPath);
    return { contestId: m ? Number(m[2]) : null, index: job.problemValue.toUpperCase() };
  }

  async function watchVerdict(jobId) {
    if (watching.has(jobId)) return;
    watching.add(jobId);
    const job0 = loadJobs().find((j) => j.id === jobId);
    const handle = job0.handle || currentHandle();
    const want = problemId(job0);
    const deadline = Date.now() + 15 * 60 * 1000;

    while (Date.now() < deadline) {
      try {
        const res = await fetch(`${location.origin}/api/user.status?handle=${encodeURIComponent(handle)}&from=1&count=10`, { cache: 'no-store' });
        const data = await res.json();
        const sub = (data.result || []).find((s) =>
          s.creationTimeSeconds * 1000 >= job0.sentAt - 120000 &&
          s.problem.index === want.index &&
          (want.contestId === null || s.problem.contestId === want.contestId));
        if (sub) {
          updateJob(jobId, { submissionId: sub.id, contestId: sub.problem.contestId });
          if (sub.verdict && sub.verdict !== 'TESTING') {
            const job = updateJob(jobId, { status: 'done', verdict: sub.verdict, passed: sub.passedTestCount, time: sub.timeConsumedMillis });
            notify(job, verdictText(job));
            watching.delete(jobId);
            render();
            return;
          }
        }
      } catch (e) { /* API bận hoặc mạng lỗi: thử lại sau */ }
      await new Promise((r) => setTimeout(r, 3000));
    }
    updateJob(jobId, { status: 'failed', error: t('errNoVerdict') });
    watching.delete(jobId);
  }

  function verdictText(job) {
    const name = (job.verdict || '').replace(/_/g, ' ');
    return job.verdict === 'OK' ? 'Accepted' + (job.time !== undefined ? ` (${job.time} ms)` : '') : `${name} · ${t('tests', { n: job.passed || 0 })}`;
  }

  function notify(job, message) {
    render();
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    try { new Notification(t('notifyTitle', { p: job.problemLabel }), { body: message }); } catch (e) { /* trình duyệt không cho */ }
  }

  /* =====================================================================
     7. Giao diện: nút ⏰ ở góc phải dưới, bấm vào mở bảng
     ===================================================================== */
  const style = document.createElement('style');
  style.textContent = `
    .cfss-btn { position: fixed; right: 18px; bottom: 18px; z-index: 99999; border: 0; border-radius: 22px; padding: 9px 14px;
      background: #3b5998; color: #fff; font: 600 14px/1 system-ui, sans-serif; cursor: pointer; box-shadow: 0 4px 14px rgba(0,0,0,.25); }
    .cfss-panel { position: fixed; right: 18px; bottom: 64px; z-index: 99999; width: 380px; max-width: calc(100vw - 36px); max-height: 75vh; overflow: auto;
      background: #fff; color: #222; border: 1px solid #ccd; border-radius: 10px; box-shadow: 0 10px 30px rgba(0,0,0,.25);
      font: 13px/1.45 system-ui, sans-serif; padding: 12px 14px; }
    .cfss-panel h3 { margin: 0 0 8px; font-size: 15px; }
    .cfss-panel h4 { margin: 12px 0 6px; font-size: 13px; color: #555; }
    .cfss-panel .kv { display: grid; grid-template-columns: 80px 1fr; gap: 2px 8px; margin-bottom: 8px; }
    .cfss-panel .kv b { overflow-wrap: anywhere; }
    .cfss-panel input[type="datetime-local"] { font: inherit; padding: 4px 6px; border: 1px solid #bbc; border-radius: 6px; }
    .cfss-panel button { font: inherit; padding: 4px 10px; border: 1px solid #bbc; border-radius: 6px; background: #f4f5f8; cursor: pointer; }
    .cfss-panel button.main { background: #3b5998; border-color: #3b5998; color: #fff; font-weight: 600; }
    .cfss-panel .row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin: 6px 0; }
    .cfss-panel .muted { color: #667; font-size: 12px; }
    .cfss-panel .err { color: #c00; }
    .cfss-panel .job { border-top: 1px solid #e3e3ea; padding: 7px 0; display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; }
    .cfss-panel .job .st { font-weight: 600; }
    .cfss-panel .st.done.ok { color: #0a0; } .cfss-panel .st.done.bad, .cfss-panel .st.failed { color: #c00; }
    @media (prefers-color-scheme: dark) {
      .cfss-panel { background: #1e2228; color: #e6e6e6; border-color: #3a3f47; }
      .cfss-panel h4, .cfss-panel .muted { color: #9aa3ad; }
      .cfss-panel button { background: #2b3038; color: #e6e6e6; border-color: #444b55; }
      .cfss-panel input[type="datetime-local"] { background: #2b3038; color: #e6e6e6; border-color: #444b55; color-scheme: dark; }
      .cfss-panel .job { border-color: #333a42; }
    }`;
  document.head.appendChild(style);

  const button = document.createElement('button');
  button.className = 'cfss-btn';
  const panel = document.createElement('div');
  panel.className = 'cfss-panel';
  panel.hidden = sessionStorage.getItem('cfss.open') !== '1';
  document.body.append(button, panel);
  button.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    sessionStorage.setItem('cfss.open', panel.hidden ? '0' : '1');
    if (!panel.hidden) renderForm();
  });

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pad = (x) => String(x).padStart(2, '0');
  const localInputValue = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
  function fmtLeft(ms) {
    if (ms < 0) ms = 0;
    const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
  }

  // phần trên của bảng: đọc form Submit của trang hiện tại để hẹn giờ.
  // Ô giờ và các nút chỉ dựng một lần; khi form đổi thì chỉ cập nhật phần tóm tắt,
  // để không thay mất nút "Hẹn giờ" ngay lúc đang bấm (ô code mất focus sẽ bắn sự kiện change).
  async function renderForm() {
    const box = panel.querySelector('.cfss-form');
    if (!box) return;
    const form = findSubmitForm();
    if (!form) { box.innerHTML = `<p class="muted">${esc(t('notSubmitPage'))}</p>`; return; }
    if (!box.querySelector('.kv')) {
      box.innerHTML = `
        <h4>${esc(t('current'))}</h4>
        <div class="kv"></div>
        <div class="row"><span>${esc(t('at'))}</span><input type="datetime-local" step="1" value="${localInputValue(serverNow() + 5 * 60 * 1000)}"></div>
        <div class="row">
          <button data-add="60">+1m</button><button data-add="300">+5m</button><button data-add="3600">+1h</button>
          <button class="main" data-schedule>${esc(t('schedule'))}</button>
        </div>
        <p class="err" data-err hidden></p>`;
    }
    const data = await readForm(form);
    box.querySelector('.kv').innerHTML = `
      <span>${esc(t('problem'))}</span><b>${esc(data.problemLabel || '—')}</b>
      <span>${esc(t('language'))}</span><b>${esc(data.langLabel)}</b>
      <span>${esc(t('code'))}</span><b>${esc(t('lines', { n: data.code ? data.code.split('\n').length : 0 }))}</b>`;
  }

  panel.addEventListener('click', async (e) => {
    const add = e.target.closest('[data-add]');
    if (add) {
      const input = panel.querySelector('input[type="datetime-local"]');
      const base = Math.max(Date.parse(input.value) || 0, serverNow());
      input.value = localInputValue(base + Number(add.dataset.add) * 1000);
      return;
    }
    if (e.target.closest('[data-schedule]')) { scheduleFromPage(); return; }
    const cancel = e.target.closest('[data-cancel]');
    if (cancel) { updateJob(cancel.dataset.cancel, { status: 'cancelled' }); render(); return; }
    const remove = e.target.closest('[data-remove]');
    if (remove) { saveJobs(loadJobs().filter((j) => j.id !== remove.dataset.remove)); render(); return; }
    if (e.target.closest('[data-clear]')) {
      saveJobs(loadJobs().filter((j) => !['done', 'failed', 'cancelled'].includes(j.status)));
      render();
    }
  });

  async function scheduleFromPage() {
    const errBox = panel.querySelector('[data-err]');
    const fail = (msg) => { errBox.hidden = false; errBox.textContent = msg; };
    const form = findSubmitForm();
    if (!form) return;
    const data = await readForm(form);
    if (!data.problemValue) return fail(t('noProblem'));
    if (!data.code.trim()) return fail(t('noCode'));
    // giờ nhập được hiểu là giờ thật (giờ Codeforces); mọi so sánh đều dùng serverNow() đã bù lệch
    const at = Date.parse(panel.querySelector('input[type="datetime-local"]').value);
    if (!at || at <= serverNow()) return fail(t('pastTime'));

    const jobs = loadJobs();
    jobs.push(Object.assign({ id: Date.now().toString(36), status: 'waiting', at, submitPath: location.pathname, handle: currentHandle(), created: Date.now() }, data));
    saveJobs(jobs);
    errBox.hidden = true;
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    render();
  }

  // phần dưới của bảng: danh sách các lần hẹn (vẽ lại mỗi lần tích tắc)
  function render() {
    const jobs = loadJobs();
    const waiting = jobs.filter((j) => ['waiting', 'opening', 'sending', 'checking'].includes(j.status)).length;
    button.textContent = waiting ? `⏰ ${waiting}` : '⏰';
    if (panel.hidden) return;

    if (!panel.querySelector('.cfss-form')) {
      panel.innerHTML = `<h3>${esc(t('title'))}</h3><div class="cfss-form"></div><h4>${esc(t('jobs'))}</h4><div class="cfss-jobs"></div>
        <p class="muted cfss-clock"></p><p class="muted">${esc(t('keepOpen'))}</p>`;
      renderForm();
    }

    const now = serverNow();
    panel.querySelector('.cfss-jobs').innerHTML = jobs.length ? jobs.slice().sort((a, b) => a.at - b.at).map((j) => {
      let state = t('s_' + j.status, { left: fmtLeft(j.at - now), k: j.tries || 1 });
      let cls = j.status;
      if (j.status === 'done') { state = verdictText(j); cls += j.verdict === 'OK' ? ' ok' : ' bad'; }
      if (j.status === 'failed') state = t('s_failed') + ': ' + j.error;
      const link = j.submissionId && j.contestId ? ` · <a href="/contest/${j.contestId}/submission/${j.submissionId}" target="_blank">#${j.submissionId}</a>` : '';
      const action = j.status === 'waiting'
        ? `<button data-cancel="${j.id}">${esc(t('cancel'))}</button>`
        : ['done', 'failed', 'cancelled'].includes(j.status) ? `<button data-remove="${j.id}">${esc(t('remove'))}</button>` : '';
      return `<div class="job"><div><b>${esc(j.problemLabel)}</b> · ${esc(j.langLabel)}<br>
        <span class="muted">${esc(new Date(j.at).toLocaleString())}</span><br><span class="st ${cls}">${esc(state)}</span>${link}</div>
        <div>${action}</div></div>`;
    }).join('') + (jobs.some((j) => ['done', 'failed', 'cancelled'].includes(j.status)) ? `<div class="row"><button data-clear>${esc(t('clearDone'))}</button></div>` : '')
      : `<p class="muted">${esc(t('none'))}</p>`;

    const sec = (Math.abs(clockOffset) / 1000).toFixed(1);
    const d = clockOffset === 0 ? t('offsetOk') : clockOffset > 0 ? t('offsetSlow', { s: sec }) : t('offsetFast', { s: sec });
    panel.querySelector('.cfss-clock').textContent = t('offset', { d });
  }

  // khi tab khác đổi danh sách thì vẽ lại ngay
  window.addEventListener('storage', (e) => { if (e.key === KEY_JOBS) render(); });
  // form Submit thay đổi (chọn bài, đổi ngôn ngữ, dán code) thì cập nhật phần tóm tắt
  let summaryTimer = null;
  const onFormEdit = (e) => {
    if (panel.hidden || !e.target.closest || !e.target.closest('form') || e.target.closest('.cfss-panel')) return;
    clearTimeout(summaryTimer);
    summaryTimer = setTimeout(renderForm, 300);
  };
  document.addEventListener('change', onFormEdit);
  document.addEventListener('input', onFormEdit);

  /* =====================================================================
     8. Khởi động
     ===================================================================== */
  render();
  resumeAfterPageLoad();
  measureClockOffset();
  startTicker(onTick);
})();
