'use strict';

/* =========================================================
   Sổ Chi - quản lý chi tiêu cá nhân
   Dữ liệu chỉ nằm trên máy (localStorage), không gửi đi đâu.
   ========================================================= */

const KEY = 'sochi.v1';
const MAX_AMOUNT = 999999999999;
const COLORS = ['#d9632f', '#8a5a36', '#2f6fb0', '#7a5cc2', '#16828e', '#c04c7c', '#4c8b3b', '#c43d4b', '#a07a12', '#4a62c9', '#0f8a72', '#66757f'];
const CAT_ICONS = ['utensils', 'coffee', 'shopping-basket', 'shopping-bag', 'shirt', 'bike', 'car', 'fuel', 'plane', 'bed-double', 'zap', 'smartphone', 'heart-pulse', 'dumbbell', 'gamepad-2', 'music', 'graduation-cap', 'book-open', 'users', 'baby', 'paw-print', 'gift', 'wallet', 'briefcase-business', 'circle-dollar-sign', 'piggy-bank', 'ellipsis'];
const NOTES = [[10000, '#9a7b14'], [20000, '#2f6fb0'], [50000, '#b84a7b'], [100000, '#458636'], [200000, '#b4572b'], [500000, '#147c8a']];

const DEFAULT_CATS = [
  ['an-uong', 'expense', 'Ăn uống', 'utensils', 0],
  ['ca-phe', 'expense', 'Cà phê', 'coffee', 1],
  ['di-lai', 'expense', 'Đi lại', 'bike', 2],
  ['di-cho', 'expense', 'Đi chợ', 'shopping-basket', 6],
  ['nha-o', 'expense', 'Nhà ở', 'bed-double', 3],
  ['hoa-don', 'expense', 'Điện, nước, mạng', 'zap', 8],
  ['mua-sam', 'expense', 'Mua sắm', 'shopping-bag', 5],
  ['suc-khoe', 'expense', 'Sức khỏe', 'heart-pulse', 7],
  ['giai-tri', 'expense', 'Giải trí', 'gamepad-2', 9],
  ['hoc-tap', 'expense', 'Học tập', 'graduation-cap', 4],
  ['gia-dinh', 'expense', 'Gia đình', 'users', 10],
  ['khac', 'expense', 'Khác', 'ellipsis', 11],
  ['luong', 'income', 'Lương', 'briefcase-business', 10],
  ['thuong', 'income', 'Thưởng', 'gift', 8],
  ['them', 'income', 'Thu nhập thêm', 'circle-dollar-sign', 2],
  ['thu-khac', 'income', 'Thu khác', 'wallet', 11],
].map(([id, type, name, icon, c]) => ({ id, type, name, icon, color: COLORS[c] }));

/* ---------- Tiện ích ---------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (name) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.ellipsis}</svg>`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const nf = new Intl.NumberFormat('vi-VN');
const money = (n) => `${n < 0 ? '−' : ''}${nf.format(Math.abs(Math.round(n)))}\u00a0₫`;
const m$ = (n, sign = '') => `<span class="m">${sign}${money(n)}</span>`;
const short = (n) => {
  const a = Math.abs(n), s = n < 0 ? '−' : '';
  const f = (x) => x.toLocaleString('vi-VN', { maximumFractionDigits: x < 10 ? 1 : 0 });
  if (a >= 1e9) return `${s}${f(a / 1e9)} tỷ`;
  if (a >= 1e6) return `${s}${f(a / 1e6)}tr`;
  if (a >= 1e3) return `${s}${f(a / 1e3)}k`;
  return `${s}${a}`;
};
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

/* Ngày lưu dạng 'YYYY-MM-DD' theo giờ máy, tránh lệch múi giờ */
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const thisMonth = () => today().slice(0, 7);
const addMonth = (mk, n) => { const [y, m] = mk.split('-').map(Number); return ymd(new Date(y, m - 1 + n, 1)).slice(0, 7); };
const daysIn = (mk) => { const [y, m] = mk.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const monthName = (mk) => { const [y, m] = mk.split('-'); return `Tháng ${+m}, ${y}`; };
const dayName = (ds) => {
  const t = new Date();
  if (ds === ymd(t)) return 'Hôm nay';
  if (ds === ymd(new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1))) return 'Hôm qua';
  const [y, m, d] = ds.split('-').map(Number);
  const wd = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'][new Date(y, m - 1, d).getDay()];
  return `${wd}, ${d}/${m}${y !== t.getFullYear() ? '/' + y : ''}`;
};

/* ---------- Kho dữ liệu ---------- */
const blank = () => ({ version: 1, tx: [], cats: DEFAULT_CATS.map((c) => ({ ...c })), budget: 0, catBudgets: {}, recurring: [], settings: { theme: 'auto', hide: false, lastBackup: null, snooze: null } });

/* Kiểm tra và làm sạch dữ liệu (dùng cả khi đọc máy lẫn khi nhập file) */
function sanitize(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.tx)) throw new Error('bad data');
  const base = blank();
  const okType = (t) => (t === 'income' ? 'income' : 'expense');
  const okAmt = (n) => Number.isFinite(n) && n > 0 && n <= MAX_AMOUNT;
  const okId = (s) => typeof s === 'string' && /^[\w-]{1,80}$/.test(s);
  const cats = (Array.isArray(raw.cats) ? raw.cats : []).filter((c) => c && okId(c.id) && typeof c.name === 'string').map((c) => ({
    id: c.id, type: okType(c.type), name: c.name.slice(0, 30),
    icon: CAT_ICONS.includes(c.icon) ? c.icon : 'ellipsis',
    color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : COLORS[11],
  }));
  for (const d of base.cats) if ((d.id === 'khac' || d.id === 'thu-khac') && !cats.some((c) => c.id === d.id)) cats.push(d);
  const tx = raw.tx.filter((t) => t && okId(t.id) && okAmt(t.amount) && /^\d{4}-\d{2}-\d{2}$/.test(t.date)).map((t) => ({
    id: t.id, type: okType(t.type), amount: Math.round(t.amount), cat: String(t.cat), date: t.date,
    note: String(t.note || '').slice(0, 120), at: Number(t.at) || 0, ...(okId(t.rule) ? { rule: t.rule } : {}),
  }));
  const recurring = (Array.isArray(raw.recurring) ? raw.recurring : []).filter((r) => r && okId(r.id) && okAmt(r.amount) && /^\d{4}-\d{2}$/.test(r.start)).map((r) => ({
    id: r.id, type: okType(r.type), amount: Math.round(r.amount), cat: String(r.cat), note: String(r.note || '').slice(0, 120),
    day: Math.min(31, Math.max(1, Math.round(r.day) || 1)), start: r.start, last: /^\d{4}-\d{2}$/.test(r.last) ? r.last : null,
  }));
  const catBudgets = {};
  for (const [k, v] of Object.entries(raw.catBudgets || {})) if (okId(k) && okAmt(v)) catBudgets[k] = v;
  const s = raw.settings || {};
  return {
    version: 1, tx, cats: cats.length > 2 ? cats : base.cats, recurring, catBudgets,
    budget: okAmt(raw.budget) ? raw.budget : 0,
    settings: { theme: ['auto', 'light', 'dark'].includes(s.theme) ? s.theme : 'auto', hide: !!s.hide, lastBackup: Number(s.lastBackup) || null, snooze: Number(s.snooze) || null },
  };
}

let loadError = false;
function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    return raw ? sanitize(JSON.parse(raw)) : blank();
  } catch (e) {
    loadError = true;
    // Giữ lại bản gốc để còn cứu được, không ghi đè mất
    try { if (raw) localStorage.setItem(`${KEY}.hong`, raw); } catch (_) { /* bộ nhớ đầy */ }
    return blank();
  }
}
let db = load();

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch (e) {
    setTimeout(() => toast('Chưa lưu được. Bộ nhớ trình duyệt đầy hoặc đang ở chế độ ẩn danh.'), 50);
    return false;
  }
}

const catOf = (id, type) => db.cats.find((c) => c.id === id) || db.cats.find((c) => c.id === (type === 'income' ? 'thu-khac' : 'khac'));
const catBox = (c, cls = '') => `<span class="cat ${cls}" style="--c:${c.color}">${icon(c.icon)}</span>`;
const inMonth = (mk) => db.tx.filter((t) => t.date.startsWith(mk));
const sum = (list, type) => list.reduce((s, t) => (t.type === type ? s + t.amount : s), 0);
const byNewest = (a, b) => b.date.localeCompare(a.date) || b.at - a.at;
function groupByCat(list) {
  const map = new Map();
  for (const t of list) if (t.type === 'expense') { const id = catOf(t.cat, t.type).id; map.set(id, (map.get(id) || 0) + t.amount); }
  return [...map].sort((a, b) => b[1] - a[1]);
}

/* ---------- Khoản lặp lại hàng tháng ---------- */
const dueDate = (rule, mk) => `${mk}-${pad(Math.min(rule.day, daysIn(mk)))}`;
function runRecurring() {
  let added = 0;
  const now = today();
  for (const r of db.recurring) {
    let mk = r.last ? addMonth(r.last, 1) : r.start;
    for (let i = 0; i < 120 && dueDate(r, mk) <= now; i++, mk = addMonth(mk, 1)) {
      const id = `r_${r.id}_${mk}`;
      if (!db.tx.some((t) => t.id === id)) { db.tx.push({ id, type: r.type, amount: r.amount, cat: r.cat, note: r.note, date: dueDate(r, mk), at: Date.now(), rule: r.id }); added++; }
      r.last = mk;
    }
  }
  if (added) save();
  return added;
}

/* ---------- Trạng thái giao diện ---------- */
const ui = { tab: 'home', month: thisMonth(), q: '', filter: 'all', limit: 100 };

/* ---------- Màn hình: Tổng quan ---------- */
function monthBar(extra = '') {
  return `<header class="top"><div class="month">
    <button class="icon-btn" data-act="prev" aria-label="Tháng trước">${icon('chevron-left')}</button>
    <strong>${monthName(ui.month)}</strong>
    <button class="icon-btn" data-act="next" aria-label="Tháng sau" ${ui.month >= thisMonth() ? 'disabled' : ''}>${icon('chevron-right')}</button>
  </div>${extra}</header>`;
}

function heroBlock(list) {
  const spent = sum(list, 'expense');
  const isNow = ui.month === thisMonth();
  const label = isNow ? 'tháng này' : `tháng ${+ui.month.slice(5)}`;
  if (!db.budget) {
    return `<section class="hero"><p class="lead">Đã chi ${label}</p><div class="big">${m$(spent)}</div>
      ${isNow ? `<p class="sub">Đặt ngân sách để biết mỗi ngày còn tiêu được bao nhiêu.</p><button class="cta" data-act="budget">Đặt ngân sách tháng</button>` : ''}</section>`;
  }
  const used = Math.min(100, (spent / db.budget) * 100);
  const left = db.budget - spent;
  if (!isNow) {
    return `<section class="hero ${left < 0 ? 'over' : ''}"><p class="lead">Đã chi ${label}</p><div class="big">${m$(spent)}</div>
      <p class="sub">${left < 0 ? 'Vượt ngân sách' : 'Còn dư so với ngân sách'} ${m$(Math.abs(left))}</p>
      <div class="pace"><i style="width:${used}%"></i></div></section>`;
  }
  const now = today(), d = new Date().getDate(), dim = daysIn(ui.month), daysLeft = dim - d + 1;
  const spentToday = sum(list.filter((t) => t.date === now && !t.rule), 'expense');
  const upcoming = db.recurring.filter((r) => r.type === 'expense' && r.start <= ui.month && (!r.last || r.last < ui.month)).reduce((s, r) => s + r.amount, 0);
  const perDay = Math.max(0, (db.budget - (spent - spentToday) - upcoming) / daysLeft);
  const todayLeft = Math.floor((perDay - spentToday) / 1000) * 1000;
  const over = left < 0;
  const fixed = sum(list.filter((t) => t.rule), 'expense');
  const flexBudget = db.budget - fixed - upcoming;
  const fast = flexBudget > 0 ? (spent - fixed) / flexBudget > d / dim + 0.05 : true;
  const note = over ? 'Bạn đã chi quá ngân sách đã đặt.' : `Vạch vàng là hôm nay. ${fast ? 'Bạn đang chi hơi nhanh.' : 'Bạn đang đúng nhịp.'}`;
  return `<section class="hero ${over ? 'over' : ''}">
    <p class="lead">${over ? 'Đã vượt ngân sách tháng' : todayLeft < 0 ? 'Hôm nay đã tiêu lố' : 'Hôm nay còn tiêu được'}</p>
    <div class="big">${m$(over ? -left : Math.abs(todayLeft))}</div>
    <p class="sub">Đã tiêu hôm nay ${m$(spentToday)}</p>
    <div class="pace" role="img" aria-label="Đã dùng ${Math.round((spent / db.budget) * 100)}% ngân sách, tháng đã qua ${Math.round((d / dim) * 100)}%">
      <i style="width:${used}%"></i><b style="left:${(d / dim) * 100}%"></b></div>
    <div class="pace-row"><span>Đã chi <span class="m">${short(spent)}</span> / <span class="m">${short(db.budget)}</span></span><span>${daysLeft === 1 ? 'Ngày cuối tháng' : `Còn ${daysLeft} ngày`}</span></div>
    <p class="pace-note">${note}</p>
    ${upcoming ? `<p class="sub" style="margin-top:6px">Đã chừa ${m$(upcoming)} cho khoản cố định sắp tới.</p>` : ''}
  </section>`;
}

/* Gợi ý ghi nhanh: các khoản lặp lại nhiều trong 60 ngày */
function frequent() {
  const since = ymd(new Date(Date.now() - 60 * 864e5));
  const map = new Map();
  for (const t of db.tx) {
    if (t.type !== 'expense' || t.rule || t.date < since) continue;
    const k = `${t.cat}|${t.amount}|${t.note}`;
    const v = map.get(k) || { n: 0, t };
    v.n++; map.set(k, v);
  }
  return [...map.values()].filter((v) => v.n >= 2).sort((a, b) => b.n - a.n).slice(0, 6).map((v) => v.t);
}

function txRow(t, showDate) {
  const c = catOf(t.cat, t.type);
  const sub = [t.note ? c.name : '', showDate ? dayName(t.date) : ''].filter(Boolean).join(', ');
  return `<button class="row" data-act="edit" data-id="${t.id}">${catBox(c)}
    <span class="grow"><span class="t">${esc(t.note || c.name)}</span>${sub || t.rule ? `<span class="s">${t.rule ? icon('repeat') : ''}<span class="clip">${esc(sub || 'Hàng tháng')}</span></span>` : ''}</span>
    <span class="amt ${t.type === 'income' ? 'pos' : ''}">${m$(t.amount, t.type === 'income' ? '+' : '−')}</span></button>`;
}

function backupNotice() {
  const { lastBackup, snooze } = db.settings;
  const day = 864e5, now = Date.now();
  if (db.tx.length < 15 || (lastBackup && now - lastBackup < 14 * day) || (snooze && now - snooze < 7 * day)) return '';
  return `<div class="notice"><strong>Đến lúc sao lưu</strong>Dữ liệu chỉ nằm trên máy này. Lưu một bản sang Drive hoặc iCloud để không mất.
    <div class="actions"><button class="link" data-act="backup">Sao lưu ngay</button><button class="link" data-act="snooze">Để sau</button></div></div>`;
}

function viewHome() {
  const list = inMonth(ui.month);
  const income = sum(list, 'income'), spent = sum(list, 'expense');
  const recent = [...list].sort(byNewest).slice(0, 5);
  const top = groupByCat(list).slice(0, 3);
  const freq = ui.month === thisMonth() ? frequent() : [];
  return `${monthBar(`<button class="icon-btn" data-act="hide" aria-label="${db.settings.hide ? 'Hiện số tiền' : 'Ẩn số tiền'}">${icon(db.settings.hide ? 'eye-off' : 'eye')}</button>`)}
    ${loadError ? '<div class="notice"><strong>Không đọc được dữ liệu cũ</strong>Bản gốc vẫn được giữ lại trên máy. Vào Cài đặt để nhập file sao lưu gần nhất.</div>' : ''}
    ${heroBlock(list)}
    <div class="flow"><div><span>Thu vào</span><strong class="pos">${m$(income)}</strong></div>
      <div><span>Thu trừ chi</span><strong class="${income - spent < 0 ? 'neg' : ''}">${m$(income - spent)}</strong></div></div>
    ${backupNotice()}
    ${freq.length ? `<section class="sec"><div class="sec-head"><h2>Ghi nhanh</h2><span>Chạm là lưu cho hôm nay</span></div><div class="quick">
      ${freq.map((t) => { const c = catOf(t.cat, t.type); return `<button data-act="quick" data-id="${t.id}">${catBox(c, 'sm')}<span><small>${esc(t.note || c.name)}</small><strong class="m">${short(t.amount)}</strong></span></button>`; }).join('')}
    </div></section>` : ''}
    <section class="sec"><div class="sec-head"><h2>Gần đây</h2>${recent.length ? '<button class="link" data-act="tab" data-tab="history">Xem tất cả</button>' : ''}</div>
      <div class="card">${recent.length ? recent.map((t) => txRow(t, true)).join('') : '<div class="empty"><strong>Chưa có khoản nào</strong>Bấm nút + bên dưới để ghi khoản đầu tiên.</div>'}</div></section>
    ${top.length ? `<section class="sec"><div class="sec-head"><h2>Chi nhiều nhất</h2><button class="link" data-act="tab" data-tab="stats">Thống kê</button></div>
      <div class="card">${catBars(top, spent)}</div></section>` : ''}`;
}

function catBars(rows, total, prev) {
  const max = rows.length ? rows[0][1] : 1;
  return rows.map(([id, v]) => {
    const c = catOf(id, 'expense'), limit = db.catBudgets[id];
    let right = '';
    if (limit) right = v > limit ? `<span class="neg">Vượt ${m$(v - limit)}</span>` : `<span>Còn ${m$(limit - v)}</span>`;
    else if (prev) { const p = prev.get(id) || 0; right = p && v === p ? '<span>Bằng tháng trước</span>' : p ? `<span>${v >= p ? 'Tăng' : 'Giảm'} <span class="m">${short(Math.abs(v - p))}</span> so với tháng trước</span>` : ''; }
    return `<div class="bar-item">${catBox(c)}<div class="grow">
      <div class="bar-top"><span>${esc(c.name)}</span><strong>${m$(v)}</strong></div>
      <div class="track" style="--c:${c.color}"><i style="width:${Math.max(2, Math.min(100, (v / (limit || max)) * 100))}%"></i></div>
      <div class="bar-sub"><span>${Math.round((v / total) * 100)}% tổng chi${limit ? ', ngân sách ' + short(limit) : ''}</span>${right}</div></div></div>`;
  }).join('');
}

/* ---------- Màn hình: Lịch sử ---------- */
function historyList() {
  const q = fold(ui.q.trim());
  // Khi đang tìm kiếm thì tìm trong mọi tháng
  let list = (q ? db.tx : inMonth(ui.month)).filter((t) => ui.filter === 'all' || t.type === ui.filter);
  if (q) list = list.filter((t) => fold(`${t.note} ${catOf(t.cat, t.type).name} ${t.amount}`).includes(q));
  list = [...list].sort(byNewest);
  if (!list.length) return `<div class="card sec"><div class="empty"><strong>${q ? 'Không tìm thấy' : 'Chưa có khoản nào'}</strong>${q ? 'Thử từ khóa khác.' : 'Đổi tháng hoặc bấm + để ghi khoản mới.'}</div></div>`;
  const totals = new Map();
  for (const t of list) totals.set(t.date, (totals.get(t.date) || 0) + (t.type === 'income' ? t.amount : -t.amount));
  const shown = list.slice(0, ui.limit);
  let html = q ? `<p class="hint">${list.length} kết quả trong tất cả các tháng</p>` : '', day = '';
  for (const t of shown) {
    if (t.date !== day) {
      if (day) html += '</div>';
      day = t.date;
      html += `<div class="day-head"><b>${dayName(day)}</b><span>${m$(totals.get(day), totals.get(day) > 0 ? '+' : '')}</span></div><div class="card">`;
    }
    html += txRow(t);
  }
  html += '</div>';
  if (list.length > shown.length) html += `<button class="secondary" data-act="more">Xem thêm ${list.length - shown.length} khoản</button>`;
  return html;
}

function viewHistory() {
  return `${monthBar()}
    <label class="search">${icon('search')}<input id="q" type="search" placeholder="Tìm ghi chú, danh mục" value="${esc(ui.q)}" autocomplete="off"></label>
    <div class="seg filters">${[['all', 'Tất cả'], ['expense', 'Chi'], ['income', 'Thu']].map(([v, l]) => `<button data-act="filter" data-v="${v}" aria-pressed="${ui.filter === v}">${l}</button>`).join('')}</div>
    <div id="hist">${historyList()}</div>`;
}

/* ---------- Màn hình: Thống kê ---------- */
function niceMax(v) {
  if (v <= 0) return 100000;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((x) => x >= v);
}
const column = (x, w, h, base, fill) => {
  if (h <= 0) return '';
  const r = Math.min(4, w / 2, h);
  return `<path fill="${fill}" d="M${x} ${base}v${-(h - r)}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>`;
};
const gridLines = (max, W, H, L) => [0, 0.5, 1].map((k) => {
  const y = H - k * H + 8;
  return `<line class="grid" x1="${L}" x2="${W}" y1="${y}" y2="${y}"/><text class="m" x="${L - 6}" y="${y + 3.5}" text-anchor="end">${short(max * k)}</text>`;
}).join('');

function dailyChart(list) {
  const n = daysIn(ui.month), vals = Array(n).fill(0);
  for (const t of list) if (t.type === 'expense') vals[+t.date.slice(8) - 1] += t.amount;
  const elapsed = ui.month === thisMonth() ? new Date().getDate() : n;
  const avg = vals.slice(0, elapsed).reduce((a, b) => a + b, 0) / elapsed;
  const W = 340, H = 120, L = 38, step = (W - L) / n, max = niceMax(Math.max(...vals));
  const bars = vals.map((v, i) => column(L + i * step + 1, step - 2, v ? Math.max(2, (v / max) * H) : 0, H + 8, 'var(--expense)')).join('');
  const labels = [1, 8, 15, 22, n].map((d) => `<text x="${L + (d - 0.5) * step}" y="${H + 23}" text-anchor="middle">${d}</text>`).join('');
  const hits = vals.map((v, i) => `<rect class="hit" x="${L + i * step}" y="0" width="${step}" height="${H + 8}" data-read="daily-read" data-text="Ngày ${i + 1}/${+ui.month.slice(5)}: ${money(v)}"><title>Ngày ${i + 1}: ${db.settings.hide ? 'đã ẩn' : money(v)}</title></rect>`).join('');
  const ay = H + 8 - (avg / max) * H;
  return `<section class="sec"><div class="sec-head"><h2>Chi theo ngày</h2><span>Trung bình ${m$(avg)}</span></div>
    <div class="card pad chart"><p class="readout" id="daily-read">Chạm vào một cột để xem số tiền. Đường đứt là mức trung bình.</p>
    <svg viewBox="0 0 ${W} ${H + 28}" role="img" aria-label="Biểu đồ chi tiêu từng ngày">${gridLines(max, W, H, L)}${bars}<line class="avg" x1="${L}" x2="${W}" y1="${ay}" y2="${ay}"/>${labels}${hits}</svg></div></section>`;
}

function sixMonths() {
  const months = [-5, -4, -3, -2, -1, 0].map((i) => addMonth(ui.month, i));
  const data = months.map((mk) => { const l = inMonth(mk); return { mk, i: sum(l, 'income'), e: sum(l, 'expense') }; });
  const W = 340, H = 120, L = 38, step = (W - L) / 6, max = niceMax(Math.max(...data.flatMap((d) => [d.i, d.e])));
  const bw = 16;
  const bars = data.map((d, k) => {
    const c = L + k * step + step / 2;
    return column(c - bw - 1, bw, (d.i / max) * H, H + 8, 'var(--income)') + column(c + 1, bw, (d.e / max) * H, H + 8, 'var(--expense)') +
      `<text x="${c}" y="${H + 23}" text-anchor="middle">T${+d.mk.slice(5)}</text>` +
      `<rect class="hit" x="${L + k * step}" y="0" width="${step}" height="${H + 8}" data-read="six-read" data-text="${monthName(d.mk)}: thu ${money(d.i)}, chi ${money(d.e)}"/>`;
  }).join('');
  return `<section class="sec"><div class="sec-head"><h2>6 tháng gần nhất</h2></div><div class="card pad chart">
    <div class="legend"><span><i style="background:var(--income)"></i>Thu</span><span><i style="background:var(--expense)"></i>Chi</span></div>
    <p class="readout" id="six-read">Chạm vào một tháng để xem chi tiết.</p>
    <svg viewBox="0 0 ${W} ${H + 28}" role="img" aria-label="Thu và chi 6 tháng gần nhất">${gridLines(max, W, H, L)}${bars}</svg>
    <details><summary>Xem dạng bảng</summary><table><tr><th>Tháng</th><th>Thu</th><th>Chi</th></tr>
    ${data.map((d) => `<tr><td>${+d.mk.slice(5)}/${d.mk.slice(0, 4)}</td><td class="m">${money(d.i)}</td><td class="m">${money(d.e)}</td></tr>`).join('')}</table></details></div></section>`;
}

function viewStats() {
  const list = inMonth(ui.month);
  const spent = sum(list, 'expense'), income = sum(list, 'income');
  const prevKey = addMonth(ui.month, -1);
  // Tháng đang diễn ra: so cùng số ngày của tháng trước cho công bằng
  const cut = ui.month === thisMonth() ? pad(new Date().getDate()) : '31';
  const prevList = inMonth(prevKey).filter((t) => t.date.slice(8) <= cut);
  const prevSpent = sum(prevList, 'expense');
  let cmp = 'Chưa có dữ liệu tháng trước để so sánh.';
  if (prevSpent) cmp = `${spent >= prevSpent ? 'Nhiều hơn' : 'Ít hơn'} ${m$(Math.abs(spent - prevSpent))} so với ${ui.month === thisMonth() ? 'cùng kỳ tháng trước' : 'tháng trước'}.`;
  const rows = groupByCat(list);
  return `${monthBar()}
    <div class="total"><p>Tổng chi</p><div class="big">${m$(spent)}</div><p>${cmp}</p>
      ${income ? `<p>${income >= spent ? `Bạn giữ lại được <b class="pos">${Math.round(((income - spent) / income) * 100)}%</b> thu nhập.` : `Chi vượt thu <b class="neg">${m$(spent - income)}</b>.`}</p>` : ''}</div>
    <section class="sec"><div class="sec-head"><h2>Theo danh mục</h2></div>
      <div class="card">${rows.length ? catBars(rows, spent, new Map(groupByCat(prevList))) : '<div class="empty"><strong>Chưa có khoản chi</strong>Biểu đồ sẽ hiện khi bạn ghi khoản đầu tiên.</div>'}</div></section>
    ${spent ? dailyChart(list) : ''}
    ${sixMonths()}`;
}

/* ---------- Màn hình: Cài đặt ---------- */
const menuRow = (act, ic, title, sub, cls = '') => `<button class="row ${cls}" data-act="${act}">${icon(ic)}<span class="grow"><span class="t">${title}</span>${sub ? `<span class="s">${sub}</span>` : ''}</span><span class="chev">${icon('chevron-right')}</span></button>`;

function viewSettings() {
  const s = db.settings;
  const last = s.lastBackup ? `Lần gần nhất: ${new Date(s.lastBackup).toLocaleDateString('vi-VN')}` : 'Chưa sao lưu lần nào';
  return `<header class="top"><h1>Cài đặt</h1></header>
    <div class="card">
      ${menuRow('budget', 'target', 'Ngân sách', db.budget ? `<span class="m">${money(db.budget)}</span>&nbsp;mỗi tháng` : 'Chưa đặt')}
      ${menuRow('recurring', 'repeat', 'Khoản hàng tháng', db.recurring.length ? `${db.recurring.length} khoản tự ghi` : 'Tiền nhà, mạng, lương')}
      ${menuRow('cats', 'tags', 'Danh mục', `${db.cats.length} danh mục`)}
    </div>
    <section class="sec"><div class="sec-head"><h2>Giao diện</h2></div>
      <div class="seg">${[['auto', 'Theo máy'], ['light', 'Sáng'], ['dark', 'Tối']].map(([v, l]) => `<button data-act="theme" data-v="${v}" aria-pressed="${s.theme === v}">${l}</button>`).join('')}</div></section>
    <section class="sec"><div class="sec-head"><h2>Dữ liệu</h2><span>${db.tx.length} khoản</span></div>
      <div class="card">
        ${menuRow('backup', 'download', 'Sao lưu', last)}
        ${menuRow('restore', 'upload', 'Khôi phục từ file sao lưu', '')}
        ${menuRow('csv', 'file-spreadsheet', 'Xuất CSV', 'Mở bằng Excel, Power BI, pandas')}
        ${menuRow('wipe', 'trash-2', 'Xóa toàn bộ dữ liệu', '', 'danger')}
      </div></section>
    <section class="sec"><div class="card">${menuRow('install', 'smartphone', 'Cài lên màn hình chính', 'Mở nhanh như một app')}</div></section>
    <p class="hint">Dữ liệu chỉ lưu trên máy này, không gửi lên máy chủ nào.</p>`;
}

/* ---------- Vẽ lại ---------- */
const TABS = [['home', 'house', 'Tổng quan'], ['history', 'list', 'Lịch sử'], null, ['stats', 'chart-column', 'Thống kê'], ['settings', 'settings', 'Cài đặt']];
const VIEWS = { home: viewHome, history: viewHistory, stats: viewStats, settings: viewSettings };

function applyTheme() {
  const dark = db.settings.theme === 'dark' || (db.settings.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name="theme-color"]').content = dark ? '#0e1515' : '#f2f5f4';
}

function render() {
  applyTheme();
  document.body.classList.toggle('hide-money', db.settings.hide);
  $('#view').innerHTML = VIEWS[ui.tab]();
  $('#tabbar').innerHTML = TABS.map((t) => (t
    ? `<button class="tab" data-act="tab" data-tab="${t[0]}" ${ui.tab === t[0] ? 'aria-current="page"' : ''}>${icon(t[1])}<span>${t[2]}</span></button>`
    : `<button class="fab" data-act="add" aria-label="Thêm khoản thu chi">${icon('plus')}</button>`)).join('');
}

/* ---------- Thông báo ngắn ---------- */
let toastTimer;
function toast(msg, undo) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Hoàn tác</button>' : ''}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, undo ? 5000 : 3000);
  if (undo) $('button', el).onclick = () => { el.hidden = true; undo(); save(); render(); };
}

/* ---------- Bảng trượt ---------- */
let sheetKeys = null;
function openSheet(html) {
  const sheet = $('#sheet');
  if (sheet.hidden) history.pushState({ sheet: true }, ''); // nút Back của Android sẽ đóng bảng
  sheet.className = 'sheet';
  sheet.onclick = null; // bỏ xử lý của bảng trước
  sheet.innerHTML = html;
  sheet.hidden = false; $('#scrim').hidden = false;
  sheet.scrollTop = 0;
  document.body.style.overflow = 'hidden';
  sheetKeys = null;
  return sheet;
}
function hideSheet() {
  $('#sheet').hidden = true; $('#scrim').hidden = true;
  $('#sheet').innerHTML = '';
  document.body.style.overflow = '';
  sheetKeys = null;
}
function closeSheet() {
  if ($('#sheet').hidden) return;
  hideSheet();
  if (history.state && history.state.sheet) history.back();
}
addEventListener('popstate', () => { if (!(history.state && history.state.sheet)) hideSheet(); });

const sheetHead = (title) => `<div class="sheet-head"><h2 id="sheet-title">${title}</h2><button class="icon-btn" data-close aria-label="Đóng">${icon('x')}</button></div>`;

/* Ô nhập số tiền có tự chèn dấu chấm ngăn cách */
const parseMoney = (s) => Math.min(MAX_AMOUNT, Number(String(s).replace(/\D/g, '')) || 0);
const moneyInput = (id, value, ph = '0') => `<input class="field money" id="${id}" inputmode="numeric" autocomplete="off" placeholder="${ph}" value="${value ? nf.format(value) : ''}">`;
document.addEventListener('input', (e) => {
  if (e.target.classList.contains('money')) { const n = parseMoney(e.target.value); e.target.value = n ? nf.format(n) : ''; }
});

/* ---------- Thêm / sửa khoản ---------- */
let lastCat = {};
function entrySheet(tx) {
  const isEdit = !!tx;
  const defDate = ui.month === thisMonth() ? today() : `${ui.month}-01`;
  const f = isEdit ? { ...tx } : { type: 'expense', amount: 0, cat: '', note: '', date: defDate };
  const catList = () => db.cats.filter((c) => c.type === f.type);
  const pickCat = () => { if (!catList().some((c) => c.id === f.cat)) f.cat = catList().some((c) => c.id === lastCat[f.type]) ? lastCat[f.type] : catList()[0].id; };
  pickCat();

  const sheet = openSheet(`
    <div class="sheet-head"><h2 id="sheet-title" hidden>${isEdit ? 'Sửa khoản' : 'Thêm khoản'}</h2>
      <div class="seg"><button data-type="expense">Chi</button><button data-type="income">Thu</button></div>
      <span style="display:flex">${isEdit ? `<button class="icon-btn danger" data-del aria-label="Xóa khoản này">${icon('trash-2')}</button>` : ''}<button class="icon-btn" data-close aria-label="Đóng">${icon('x')}</button></span></div>
    <div class="amount" aria-live="polite"><span id="amt"></span><button class="icon-btn" data-clear aria-label="Xóa số tiền">${icon('x')}</button></div>
    <div class="notes" aria-label="Cộng nhanh theo mệnh giá">${NOTES.map(([v, c]) => `<button class="note-btn" style="--n:${c}" data-add="${v}" aria-label="Cộng ${money(v)}">${v / 1000}k</button>`).join('')}</div>
    <div class="cats" id="cats"></div>
    <div class="meta"><input class="field" type="date" id="f-date" value="${f.date}" max="${today()}" aria-label="Ngày"><input class="field" id="f-note" placeholder="Ghi chú" maxlength="120" value="${esc(f.note)}" autocomplete="off" enterkeyhint="done" aria-label="Ghi chú"></div>
    ${isEdit ? '' : `<label class="check"><input type="checkbox" id="f-repeat">Tự ghi lại vào ngày này mỗi tháng</label>`}
    <div class="keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'del'].map((k) => `<button data-key="${k}" ${k === 'del' ? 'aria-label="Xóa một số"' : ''}>${k === 'del' ? icon('delete') : k}</button>`).join('')}</div>
    <button class="primary" id="f-save"></button>`);

  const paint = () => {
    $('#amt', sheet).textContent = money(f.amount);
    $('.amount', sheet).classList.toggle('zero', !f.amount);
    $('[data-clear]', sheet).hidden = !f.amount;
    sheet.querySelectorAll('[data-type]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.type === f.type));
    sheet.querySelectorAll('[data-cat]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.cat === f.cat));
    const btn = $('#f-save', sheet);
    btn.disabled = !f.amount;
    btn.textContent = isEdit ? 'Lưu thay đổi' : f.type === 'income' ? 'Lưu khoản thu' : 'Lưu khoản chi';
  };
  const paintCats = () => {
    $('#cats', sheet).innerHTML = catList().map((c) => `<button data-cat="${c.id}">${catBox(c, 'sm')}<span>${esc(c.name)}</span></button>`).join('');
    paint();
    const on = $(`[data-cat="${f.cat}"]`, sheet);
    if (on) $('#cats', sheet).scrollLeft = on.offsetLeft - 16;
  };
  const press = (k) => {
    if (k === 'del') f.amount = Math.floor(f.amount / 10);
    else { const n = Number(`${f.amount}${k}`); if (n <= MAX_AMOUNT) f.amount = n; }
    paint();
  };
  const submit = () => {
    if (!f.amount) return;
    f.note = $('#f-note', sheet).value.trim();
    f.date = $('#f-date', sheet).value || today();
    if (f.date > today()) f.date = today();
    lastCat[f.type] = f.cat;
    if (isEdit) {
      Object.assign(tx, { type: f.type, amount: f.amount, cat: f.cat, note: f.note, date: f.date });
    } else {
      const item = { ...f, id: uid(), at: Date.now() };
      if ($('#f-repeat', sheet).checked) {
        const mk = f.date.slice(0, 7), prev = addMonth(thisMonth(), -1);
        const rule = { id: uid(), type: f.type, amount: f.amount, cat: f.cat, note: f.note, day: +f.date.slice(8), start: mk, last: mk > prev ? mk : prev };
        db.recurring.push(rule);
        item.rule = rule.id;
      }
      db.tx.push(item);
      runRecurring();
    }
    if (save()) toast(isEdit ? 'Đã lưu thay đổi' : `Đã lưu ${money(f.amount)}`);
    ui.month = f.date.slice(0, 7) > thisMonth() ? thisMonth() : f.date.slice(0, 7);
    closeSheet(); render();
    if (navigator.vibrate) navigator.vibrate(15);
  };

  sheet.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.key) press(d.key);
    else if (d.add) { f.amount = Math.min(MAX_AMOUNT, f.amount + Number(d.add)); paint(); }
    else if (d.cat) { f.cat = d.cat; paint(); }
    else if (d.type) { f.type = d.type; pickCat(); paintCats(); }
    else if ('clear' in d) { f.amount = 0; paint(); }
    else if ('del' in d) removeTx(tx.id);
    else if (b.id === 'f-save') submit();
  };
  const note = $('#f-note', sheet);
  // Khi bàn phím chữ mở thì ẩn bàn phím số cho đỡ chật
  note.onfocus = () => { if (matchMedia('(pointer: coarse)').matches) sheet.classList.add('typing'); };
  note.onblur = () => setTimeout(() => sheet.classList.remove('typing'), 150);
  note.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); note.blur(); } };
  sheetKeys = (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('del');
    else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') submit();
  };
  paintCats();
}

function removeTx(id) {
  const i = db.tx.findIndex((t) => t.id === id);
  if (i < 0) return;
  const [gone] = db.tx.splice(i, 1);
  save(); closeSheet(); render();
  toast('Đã xóa khoản này', () => db.tx.push(gone));
}

/* ---------- Ngân sách ---------- */
function budgetSheet() {
  const cats = db.cats.filter((c) => c.type === 'expense');
  const sheet = openSheet(`${sheetHead('Ngân sách mỗi tháng')}
    <form class="form">
      <label for="b-total">Tổng được chi trong một tháng (₫)</label>${moneyInput('b-total', db.budget, 'Ví dụ 8.000.000')}
      <details ${Object.keys(db.catBudgets).length ? 'open' : ''}><summary>Giới hạn riêng từng danh mục</summary>
        ${cats.map((c) => `<label for="b-${c.id}">${esc(c.name)}</label>${moneyInput(`b-${c.id}`, db.catBudgets[c.id], 'Không giới hạn')}`).join('')}</details>
      <button class="primary">Lưu ngân sách</button>
    </form>`);
  $('form', sheet).onsubmit = (e) => {
    e.preventDefault();
    db.budget = parseMoney($('#b-total', sheet).value);
    db.catBudgets = {};
    for (const c of cats) { const v = parseMoney($(`#b-${c.id}`, sheet).value); if (v) db.catBudgets[c.id] = v; }
    if (save()) toast('Đã lưu ngân sách');
    closeSheet(); render();
  };
}

/* ---------- Khoản hàng tháng ---------- */
function recurringSheet() {
  const sheet = openSheet(`${sheetHead('Khoản hàng tháng')}
    <div class="card">${db.recurring.length ? db.recurring.map((r) => { const c = catOf(r.cat, r.type); return `<button class="row" data-rule="${r.id}">${catBox(c)}<span class="grow"><span class="t">${esc(r.note || c.name)}</span><span class="s">Ngày ${r.day} hàng tháng</span></span><span class="amt ${r.type === 'income' ? 'pos' : ''}">${m$(r.amount)}</span></button>`; }).join('') : '<div class="empty"><strong>Chưa có khoản nào</strong>Thêm tiền nhà, tiền mạng hay lương để app tự ghi mỗi tháng.</div>'}</div>
    <button class="primary" data-new>Thêm khoản hàng tháng</button>`);
  sheet.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('new' in b.dataset) ruleForm();
    else if (b.dataset.rule) ruleForm(db.recurring.find((r) => r.id === b.dataset.rule));
  };
}

function ruleForm(rule) {
  const r = rule ? { ...rule } : { type: 'expense', amount: 0, cat: 'nha-o', note: '', day: 1 };
  const sheet = openSheet(`${sheetHead(rule ? 'Sửa khoản hàng tháng' : 'Thêm khoản hàng tháng')}
    <form class="form">
      <label for="r-amt">Số tiền (₫)</label>${moneyInput('r-amt', r.amount)}
      <label for="r-cat">Danh mục</label><select class="field" id="r-cat">${['expense', 'income'].map((t) => `<optgroup label="${t === 'expense' ? 'Khoản chi' : 'Khoản thu'}">${db.cats.filter((c) => c.type === t).map((c) => `<option value="${c.id}" ${c.id === r.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join('')}</select>
      <label for="r-note">Tên gợi nhớ</label><input class="field" id="r-note" maxlength="120" value="${esc(r.note)}" placeholder="Ví dụ Tiền trọ">
      <label for="r-day">Ngày trong tháng</label><select class="field" id="r-day">${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${i + 1 === r.day ? 'selected' : ''}>Ngày ${i + 1}</option>`).join('')}</select>
      ${rule ? '<p class="hint">Thay đổi áp dụng cho các lần ghi sau.</p>' : '<label class="check" id="r-now-row"><input type="checkbox" id="r-now">Ghi luôn khoản của tháng này</label>'}
      <button class="primary">Lưu</button>
      ${rule ? '<button type="button" class="secondary danger" id="r-del">Ngừng tự ghi</button>' : ''}
    </form>`);
  const syncNow = () => { const row = $('#r-now-row', sheet); if (row) row.hidden = +$('#r-day', sheet).value > new Date().getDate(); };
  $('#r-day', sheet).onchange = syncNow; syncNow();
  if (rule) $('#r-del', sheet).onclick = () => {
    db.recurring = db.recurring.filter((x) => x.id !== rule.id);
    save(); render(); recurringSheet(); toast('Đã ngừng. Các khoản đã ghi vẫn giữ nguyên.');
  };
  $('form', sheet).onsubmit = (e) => {
    e.preventDefault();
    const amount = parseMoney($('#r-amt', sheet).value);
    if (!amount) { toast('Nhập số tiền trước đã'); return; }
    const cat = $('#r-cat', sheet).value, day = +$('#r-day', sheet).value;
    const data = { amount, cat, type: catOf(cat).type, note: $('#r-note', sheet).value.trim(), day };
    if (rule) Object.assign(rule, data);
    else {
      const passed = day <= new Date().getDate();
      const start = passed && !$('#r-now', sheet).checked ? addMonth(thisMonth(), 1) : thisMonth();
      db.recurring.push({ id: uid(), ...data, start, last: null });
    }
    runRecurring(); save(); render(); recurringSheet(); toast('Đã lưu');
  };
}

/* ---------- Danh mục ---------- */
function catsSheet() {
  const group = (type, title) => `<div class="day-head"><b>${title}</b></div><div class="card">${db.cats.filter((c) => c.type === type).map((c) => `<button class="row" data-id="${c.id}">${catBox(c)}<span class="grow"><span class="t">${esc(c.name)}</span></span><span class="chev">${icon('pencil')}</span></button>`).join('')}</div>`;
  const sheet = openSheet(`${sheetHead('Danh mục')}<button class="primary" data-new>Thêm danh mục</button>${group('expense', 'Khoản chi')}${group('income', 'Khoản thu')}`);
  sheet.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('new' in b.dataset) catForm();
    else if (b.dataset.id) catForm(db.cats.find((c) => c.id === b.dataset.id));
  };
}

function catForm(cat) {
  const c = cat ? { ...cat } : { type: 'expense', name: '', icon: 'shirt', color: COLORS[0] };
  const locked = cat && (cat.id === 'khac' || cat.id === 'thu-khac');
  const sheet = openSheet(`${sheetHead(cat ? 'Sửa danh mục' : 'Thêm danh mục')}
    <form class="form">
      ${cat ? '' : '<div class="seg"><button type="button" data-type="expense">Khoản chi</button><button type="button" data-type="income">Khoản thu</button></div>'}
      <label for="c-name">Tên</label><input class="field" id="c-name" maxlength="30" value="${esc(c.name)}" required>
      <label>Màu</label><div class="swatches">${COLORS.map((x, i) => `<button type="button" data-color="${x}" style="--c:${x}" aria-label="Màu ${i + 1}"></button>`).join('')}</div>
      <label>Biểu tượng</label><div class="icon-grid">${CAT_ICONS.map((n) => `<button type="button" data-icon="${n}" aria-label="${n}">${icon(n)}</button>`).join('')}</div>
      <button class="primary">Lưu danh mục</button>
      ${cat && !locked ? '<button type="button" class="secondary danger" id="c-del">Xóa danh mục</button>' : ''}
    </form>`);
  const paint = () => {
    for (const k of ['type', 'color', 'icon']) sheet.querySelectorAll(`[data-${k}]`).forEach((b) => b.setAttribute('aria-pressed', b.dataset[k] === c[k]));
  };
  sheet.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    for (const k of ['type', 'color', 'icon']) if (b.dataset[k]) { c[k] = b.dataset[k]; paint(); }
    if (b.id === 'c-del') {
      const fallback = cat.type === 'income' ? 'thu-khac' : 'khac';
      if (!confirm(`Xóa danh mục "${cat.name}"? Các khoản đã ghi sẽ chuyển sang "${catOf(fallback).name}".`)) return;
      for (const t of [...db.tx, ...db.recurring]) if (t.cat === cat.id) t.cat = fallback;
      db.cats = db.cats.filter((x) => x.id !== cat.id);
      delete db.catBudgets[cat.id];
      save(); render(); catsSheet();
    }
  };
  $('form', sheet).onsubmit = (e) => {
    e.preventDefault();
    c.name = $('#c-name', sheet).value.trim();
    if (!c.name) return;
    if (cat) Object.assign(cat, c); else db.cats.push({ ...c, id: uid() });
    save(); render(); catsSheet();
  };
  paint();
}

/* ---------- Cài lên màn hình chính ---------- */
let installPrompt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });
function installSheet() {
  const sheet = openSheet(`${sheetHead('Cài lên màn hình chính')}
    <div class="card pad">
      <strong>iPhone, iPad</strong><ol class="steps"><li>Mở trang này bằng Safari.</li><li>Bấm nút Chia sẻ (ô vuông có mũi tên lên).</li><li>Chọn “Thêm vào MH chính”.</li></ol>
      <strong>Android</strong><ol class="steps"><li>Mở trang này bằng Chrome.</li><li>Bấm menu ba chấm.</li><li>Chọn “Cài đặt ứng dụng” hoặc “Thêm vào màn hình chính”.</li></ol>
    </div>
    <p class="hint">Trên iPhone, app ngoài màn hình chính có kho dữ liệu riêng với Safari. Hãy cài trước rồi mới bắt đầu ghi.</p>
    ${installPrompt ? '<button class="primary" id="do-install">Cài ngay</button>' : ''}`);
  if (installPrompt) $('#do-install', sheet).onclick = () => { installPrompt.prompt(); installPrompt = null; closeSheet(); };
}

/* ---------- Sao lưu, khôi phục, xuất ---------- */
async function deliver(name, type, text) {
  const file = new File([text], name, { type });
  // Trên điện thoại: mở bảng Chia sẻ để lưu vào Drive / iCloud / Tệp
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}
async function backup() {
  // .json được chia sẻ dưới dạng text/plain vì một số máy không cho chia sẻ application/json
  const ok = await deliver(`so-chi-sao-luu-${today()}.json`, 'text/plain', JSON.stringify(db));
  if (ok) { db.settings.lastBackup = Date.now(); save(); render(); toast('Đã tạo file sao lưu'); }
}
function exportCsv() {
  const cell = (v) => { let s = String(v); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const rows = [['ngay', 'loai', 'danh_muc', 'so_tien', 'ghi_chu', 'hang_thang']];
  for (const t of [...db.tx].sort(byNewest).reverse()) rows.push([t.date, t.type === 'income' ? 'thu' : 'chi', catOf(t.cat, t.type).name, t.amount, t.note, t.rule ? 1 : 0]);
  const csv = '\ufeff' + rows.map((r) => r.map((v) => (typeof v === 'number' ? v : cell(v))).join(',')).join('\r\n');
  deliver(`so-chi-${today()}.csv`, 'text/csv', csv);
}
$('#import-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const next = sanitize(JSON.parse(await file.text()));
    if (!confirm(`File có ${next.tx.length} khoản. Thay toàn bộ ${db.tx.length} khoản đang có trên máy bằng file này?`)) return;
    db = next; loadError = false; runRecurring(); save(); render(); toast('Đã khôi phục dữ liệu');
  } catch (_) { toast('Không đọc được file. Hãy chọn file .json do Sổ Chi tạo ra.'); }
});

/* ---------- Sự kiện ---------- */
const ACTIONS = {
  tab: (d) => { ui.tab = d.tab; ui.q = ''; ui.limit = 100; scrollTo(0, 0); },
  prev: () => { ui.month = addMonth(ui.month, -1); },
  next: () => { if (ui.month < thisMonth()) ui.month = addMonth(ui.month, 1); },
  filter: (d) => { ui.filter = d.v; },
  more: () => { ui.limit += 200; },
  hide: () => { db.settings.hide = !db.settings.hide; save(); },
  theme: (d) => { db.settings.theme = d.v; save(); },
  snooze: () => { db.settings.snooze = Date.now(); save(); },
  add: () => entrySheet(),
  edit: (d) => entrySheet(db.tx.find((t) => t.id === d.id)),
  quick: (d) => {
    const src = db.tx.find((t) => t.id === d.id);
    const item = { id: uid(), type: src.type, amount: src.amount, cat: src.cat, note: src.note, date: today(), at: Date.now() };
    db.tx.push(item); save();
    toast(`Đã lưu ${money(item.amount)}`, () => { db.tx = db.tx.filter((t) => t.id !== item.id); });
    if (navigator.vibrate) navigator.vibrate(15);
  },
  budget: budgetSheet, recurring: recurringSheet, cats: catsSheet, install: installSheet,
  backup: () => { backup(); },
  csv: () => { exportCsv(); },
  restore: () => $('#import-file').click(),
  wipe: () => {
    if (!confirm(`Xóa vĩnh viễn ${db.tx.length} khoản, ngân sách và danh mục của bạn? Không thể hoàn tác.`)) return;
    const theme = db.settings.theme;
    db = blank(); db.settings.theme = theme; save(); toast('Đã xóa toàn bộ dữ liệu');
  },
};
const NO_RENDER = new Set(['add', 'edit', 'budget', 'recurring', 'cats', 'install', 'backup', 'csv', 'restore']);

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-close]') || e.target.id === 'scrim') { closeSheet(); return; }
  const hit = e.target.closest('.hit');
  if (hit) {
    hit.ownerSVGElement.querySelectorAll('.hit.on').forEach((x) => x.classList.remove('on'));
    hit.classList.add('on');
    const out = document.getElementById(hit.dataset.read);
    out.innerHTML = `<b class="m">${esc(hit.dataset.text)}</b>`;
    return;
  }
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  ACTIONS[act](el.dataset);
  if (!NO_RENDER.has(act)) render();
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') { ui.q = e.target.value; ui.limit = 100; $('#hist').innerHTML = historyList(); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeSheet();
  else if (sheetKeys) sheetKeys(e);
});

/* Mở lại app sang ngày mới: ghi khoản đến hạn và nhảy sang tháng mới */
let seenDay = today();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || seenDay === today()) return;
  if (ui.month === seenDay.slice(0, 7)) ui.month = thisMonth();
  seenDay = today();
  runRecurring(); render();
});
addEventListener('storage', (e) => { if (e.key === KEY) { db = load(); render(); } });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render);

if (history.state && history.state.sheet) history.replaceState(null, '');
runRecurring();
render();

/* Xin trình duyệt giữ dữ liệu lâu dài, và bật chạy offline */
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
