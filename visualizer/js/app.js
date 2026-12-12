/* Khung trang CP Visualizer: theme sáng/tối, ngôn ngữ, menu bên trái.
   Theme và ngôn ngữ dùng chung với CP Calc (cùng khoá localStorage). */
(function () {
'use strict';

I18N.add({
  vi: { 'vz.home': 'Về trang chủ CP Tools', 'vz.group.ds': 'Cấu trúc dữ liệu' },
  en: { 'vz.home': 'Back to CP Tools', 'vz.group.ds': 'Data structures' },
});

const all = (sel) => Array.from(document.querySelectorAll(sel));

/* ----- Theme: sáng / tối / theo hệ thống ----- */
function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
  else delete root.dataset.theme;

  all('#themeSwitch [data-th]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.th === (theme || 'system'))));

  try {
    if (theme === 'light' || theme === 'dark') localStorage.setItem('cpcalc.theme', theme);
    else localStorage.removeItem('cpcalc.theme');
  } catch (e) { /* trình duyệt chặn lưu: bỏ qua */ }
}
document.getElementById('themeSwitch').addEventListener('click', (e) => {
  const b = e.target.closest('[data-th]');
  if (b) applyTheme(b.dataset.th);
});
applyTheme(document.documentElement.dataset.theme || 'system');

/* ----- Ngôn ngữ VI / EN ----- */
function syncLangButtons() {
  all('.lang button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === I18N.lang)));
}
all('.lang button').forEach((b) => b.addEventListener('click', () => { I18N.setLang(b.dataset.lang); syncLangButtons(); }));
syncLangButtons();

/* ----- Menu bên trái: mỗi nút mở một mục ----- */
function showSection(name) {
  all('#subnav [data-sec]').forEach((b) => b.setAttribute('aria-current', String(b.dataset.sec === name)));
  all('[data-sec-panel]').forEach((p) => { p.hidden = p.dataset.secPanel !== name; });
}
document.getElementById('subnav').addEventListener('click', (e) => {
  const b = e.target.closest('[data-sec]');
  if (b) showSection(b.dataset.sec);
});

// các module khác đăng ký chuỗi xong mới dịch trang
window.addEventListener('DOMContentLoaded', () => I18N.apply());
})();
