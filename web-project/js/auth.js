/* =====================================================
   auth.js - Đăng ký / Đăng nhập / Đổi mật khẩu
   Gắn SAU main.js, chỉ cần ở contact.html.

   Script này TIẾP QUẢN 3 form: #form-register, #form-login, #form-change-pass
   (chặn xử lý cũ của main.js cho 3 form này), dùng dữ liệu riêng trong localStorage:
     - vnt_users   : danh sách tài khoản (mật khẩu được băm SHA-256)
     - vnt_session : người đang đăng nhập
   Tài khoản cũ do main.js tạo sẽ được sao chép sang một lần (nếu nhận ra được).
   ===================================================== */
(function () {
  'use strict';

  var USERS_KEY = 'vnt_users';
  var SESSION_KEY = 'vnt_session';
  var HOME = 'index.html';
  var REDIRECT_DELAY_MS = 1200;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var PASS_NAMES = ['password', 'pass', 'matKhau', 'pwd'];
  var NAME_NAMES = ['name', 'fullName', 'fullname', 'hoTen', 'username'];

  /* ---------- Tiện ích lưu trữ ---------- */
  function read(key, fallback) {
    try {
      var v = JSON.parse(localStorage.getItem(key));
      return v === null || v === undefined ? fallback : v;
    } catch (e) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }
  function users() { var u = read(USERS_KEY, []); return Array.isArray(u) ? u : []; }
  function session() { var s = read(SESSION_KEY, null); return s && s.email ? s : null; }

  function pick(obj, names) {
    for (var i = 0; i < names.length; i++) if (obj[names[i]]) return String(obj[names[i]]);
    return '';
  }

  /* ---------- Băm mật khẩu SHA-256 ---------- */
  function sha256(text) {
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) {
          return ('0' + b.toString(16)).slice(-2);
        }).join('');
      });
    }
    return Promise.resolve('plain:' + text);   // trình duyệt quá cũ / http không an toàn
  }

  /* ---------- Giao diện ---------- */
  function val(id) { var el = document.getElementById(id); return el ? el.value : ''; }
  function clear(ids) { ids.forEach(function (id) { var el = document.getElementById(id); if (el) el.value = ''; }); }

  function say(form, text, ok) {
    var el = form.querySelector('.msg');
    if (!el) return;
    el.textContent = text;
    el.style.cssText = text
      ? 'display:block;margin-top:12px;padding:10px 14px;border-radius:10px;font-size:14px;' +
        (ok ? 'background:#e6f4ea;color:#166534;' : 'background:#fde8e8;color:#b91c1c;')
      : 'display:none;';
  }

  function openTab(name) {
    var btn = document.querySelector('.tab-btn[data-tab="' + name + '"]');
    if (btn) btn.click();
  }

  function renderStatus() {
    var box = document.getElementById('account-status');
    if (!box) return;
    box.innerHTML = '';
    var s = session();
    if (!s) return;

    var span = document.createElement('span');
    span.appendChild(document.createTextNode('Xin chào, '));
    var b = document.createElement('b');
    b.textContent = s.name;
    span.appendChild(b);
    span.appendChild(document.createTextNode(' (' + s.email + ')'));

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary btn-small';
    btn.textContent = 'Đăng xuất';
    btn.addEventListener('click', function () {
      try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
      location.reload();
    });

    box.appendChild(span);
    box.appendChild(btn);
  }

  /* ---------- Sao chép tài khoản cũ (một lần) ---------- */
  function migrate() {
    if (localStorage.getItem(USERS_KEY) !== null) return Promise.resolve();

    var found = null;
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (found || k === USERS_KEY || k === SESSION_KEY) return;
        var v = read(k, null);
        if (Array.isArray(v) && v.length && v.every(function (u) {
          return u && typeof u === 'object' && u.email && pick(u, PASS_NAMES);
        })) found = v;
      });
    } catch (e) {}

    var out = [], jobs = [];
    (found || []).forEach(function (u) {
      var pass = pick(u, PASS_NAMES);
      var item = {
        name: pick(u, NAME_NAMES) || String(u.email).split('@')[0],
        email: String(u.email).toLowerCase(),
        pass: pass
      };
      if (/^[a-f0-9]{64}$/i.test(pass)) out.push(item);
      else jobs.push(sha256(pass).then(function (h) { item.pass = h; out.push(item); }));
    });
    return Promise.all(jobs).then(function () { write(USERS_KEY, out); });
  }

  /* ---------- Xử lý 3 form ---------- */
  function doRegister(form) {
    var name = val('reg-name').trim();
    var email = val('reg-email').trim().toLowerCase();
    var p1 = val('reg-pass');
    var p2 = val('reg-pass2');

    if (!name || !email || !p1 || !p2) return say(form, 'Vui lòng nhập đầy đủ thông tin.', false);
    if (name.length < 2) return say(form, 'Họ và tên quá ngắn.', false);
    if (!EMAIL_RE.test(email)) return say(form, 'Email không hợp lệ.', false);
    if (p1.length < 6) return say(form, 'Mật khẩu phải có ít nhất 6 ký tự.', false);
    if (p1 !== p2) return say(form, 'Hai mật khẩu không khớp.', false);
    if (users().some(function (u) { return u.email === email; })) {
      return say(form, 'Email này đã được đăng ký.', false);
    }

    return sha256(p1).then(function (h) {
      var list = users();
      list.push({ name: name, email: email, pass: h });
      if (!write(USERS_KEY, list)) return say(form, 'Không lưu được dữ liệu, hãy kiểm tra trình duyệt.', false);
      say(form, 'Đăng ký thành công! Hãy đăng nhập.', true);
      clear(['reg-name', 'reg-email', 'reg-pass', 'reg-pass2']);
      var le = document.getElementById('login-email');
      if (le) le.value = email;
      setTimeout(function () { openTab('login'); say(form, '', true); }, 900);
    });
  }

  function doLogin(form) {
    var email = val('login-email').trim().toLowerCase();
    var pass = val('login-pass');

    if (!email || !pass) return say(form, 'Vui lòng nhập email và mật khẩu.', false);
    if (!EMAIL_RE.test(email)) return say(form, 'Email không hợp lệ.', false);
    var user = users().filter(function (u) { return u.email === email; })[0];
    if (!user) return say(form, 'Email này chưa được đăng ký.', false);

    return sha256(pass).then(function (h) {
      if (h !== user.pass) return say(form, 'Mật khẩu không đúng.', false);
      write(SESSION_KEY, { name: user.name, email: user.email });
      clear(['login-pass']);
      say(form, 'Đăng nhập thành công. Xin chào ' + user.name + '!', true);
      renderStatus();
      setTimeout(function () { location.href = HOME; }, REDIRECT_DELAY_MS);
    });
  }

  function doChangePass(form) {
    var s = session();
    var oldP = val('cp-old');
    var p1 = val('cp-new');
    var p2 = val('cp-new2');

    if (!s) return say(form, 'Bạn cần đăng nhập để đổi mật khẩu.', false);
    if (!oldP || !p1 || !p2) return say(form, 'Vui lòng nhập đầy đủ thông tin.', false);
    if (p1.length < 6) return say(form, 'Mật khẩu mới phải có ít nhất 6 ký tự.', false);
    if (p1 !== p2) return say(form, 'Hai mật khẩu mới không khớp.', false);
    if (p1 === oldP) return say(form, 'Mật khẩu mới phải khác mật khẩu cũ.', false);

    var list = users();
    var user = list.filter(function (u) { return u.email === s.email; })[0];
    if (!user) return say(form, 'Không tìm thấy tài khoản, hãy đăng nhập lại.', false);

    return Promise.all([sha256(oldP), sha256(p1)]).then(function (r) {
      if (r[0] !== user.pass) return say(form, 'Mật khẩu cũ không đúng.', false);
      user.pass = r[1];
      write(USERS_KEY, list);
      clear(['cp-old', 'cp-new', 'cp-new2']);
      say(form, 'Đổi mật khẩu thành công.', true);
    });
  }

  var HANDLERS = {
    'form-register': doRegister,
    'form-login': doLogin,
    'form-change-pass': doChangePass
  };

  // Bắt sự kiện submit ở pha capture để chạy TRƯỚC code cũ của main.js và chặn nó
  document.addEventListener('submit', function (e) {
    var fn = HANDLERS[e.target && e.target.id];
    if (!fn) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    fn(e.target);
  }, true);

  function init() {
    migrate().then(renderStatus);
    setTimeout(renderStatus, 200);   // vẽ lại phòng khi main.js vẽ đè
  }
  if (window.jQuery) window.jQuery(init); else document.addEventListener('DOMContentLoaded', init);

  window.VNTAuth = { hash: sha256, usersKey: USERS_KEY, sessionKey: SESSION_KEY };
})();
