/* =====================================================
   nav-account.js - Bổ sung cho main.js
   1) Menu: đã đăng nhập thì hiện "Xin chào, tên" + nút Đăng xuất
   2) Trang Liên hệ: bấm Đăng ký / Đăng nhập trên menu thì mở đúng tab
   3) Trang Liên hệ: đã đăng nhập thì ẩn tab Đăng nhập, Đăng ký
   4) Đăng ký / đăng nhập xong -> tự chuyển về trang chủ
   Gắn SAU main.js ở cả 4 trang.
   ===================================================== */
(function ($) {
  'use strict';

  // Nếu biết chính xác tên khóa localStorage lưu người đang đăng nhập, điền vào đây.
  // Để trống thì script tự dò các khóa có chữ current / logged / login / session / auth.
  var MANUAL_KEY = '';

  var TABS = ['login', 'register', 'change-pass', 'forgot'];

  function parse(v) {
    try { return JSON.parse(v); } catch (e) { return v; }
  }

  function nameOf(u) {
    if (typeof u === 'string') return u.indexOf('@') > -1 ? u.split('@')[0] : u;
    if (!u || typeof u !== 'object') return '';
    return u.name || u.fullName || u.fullname || u.username ||
           (u.email ? String(u.email).split('@')[0] : '');
  }

  function findSession() {
    var keys = [];
    try {
      keys = MANUAL_KEY
        ? [MANUAL_KEY]
        : Object.keys(localStorage).filter(function (k) {
            return /current|logged|login|session|auth/i.test(k);
          });
    } catch (e) { return null; }

    for (var i = 0; i < keys.length; i++) {
      var v = parse(localStorage.getItem(keys[i]));
      if (!v || v === true || v === 'true' || v === 'false' || Array.isArray(v)) continue;
      var n = nameOf(v);
      if (n) return { key: keys[i], name: n };
    }
    return null;
  }

  function injectStyle() {
    $('<style>')
      .text('.nav-hello{font-weight:600;margin-right:12px;color:#1e293b}' +
            '@media (max-width:768px){.nav-hello{display:none}}')
      .appendTo('head');
  }

  function renderNav(session) {
    var $box = $('.nav-auth');
    if (!$box.length || !session) return;
    $box.empty();
    $('<span class="nav-hello">').text('Xin chào, ' + session.name).appendTo($box);
    $('<a href="#" class="btn-auth btn-register">').text('Đăng xuất')
      .on('click', function (e) {
        e.preventDefault();
        localStorage.removeItem(session.key);
        location.href = 'index.html';
      }).appendTo($box);
  }

  function openTab(name) {
    if (TABS.indexOf(name) === -1) return;
    $('.tab-btn').removeClass('active').filter('[data-tab="' + name + '"]').addClass('active');
    $('.tab-panel').removeClass('active');
    $('#tab-' + name).addClass('active');
  }

  function hashTab() {
    return location.hash.replace('#', '');
  }

  // Sau khi đăng ký / đăng nhập thành công -> tự chuyển về trang chủ
  var REDIRECT_TO = 'index.html';
  var REDIRECT_DELAY_MS = 1200;   // chờ để người dùng kịp đọc thông báo thành công

  function watchAuth(selector) {
    $(selector).on('submit', function () {
      if (findSession()) return;                // đã đăng nhập từ trước thì bỏ qua
      var tries = 0;
      var timer = setInterval(function () {     // chờ main.js xử lý xong rồi mới kiểm tra
        tries++;
        if (findSession()) {
          clearInterval(timer);
          setTimeout(function () { location.href = REDIRECT_TO; }, REDIRECT_DELAY_MS);
        } else if (tries >= 10) {
          clearInterval(timer);                 // sai mật khẩu / lỗi nhập: không chuyển trang
        }
      }, 300);
    });
  }

  $(function () {
    injectStyle();
    var session = findSession();
    renderNav(session);
    watchAuth('#form-login, #form-register');

    // Chỉ chạy phần tab trên trang có form tài khoản
    if (!$('.tab-btn').length) return;

    if (session) {
      // Đã đăng nhập: bỏ tab Đăng nhập, Đăng ký, mở sẵn Đổi mật khẩu
      $('.tab-btn[data-tab="login"], .tab-btn[data-tab="register"], .tab-btn[data-tab="forgot"]').hide();
      openTab('change-pass');
    } else if (TABS.indexOf(hashTab()) > -1) {
      openTab(hashTab());
    }

    $(window).on('hashchange', function () {
      if (!session) openTab(hashTab());
    });
  });
})(jQuery);
