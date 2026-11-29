/* =====================================================
  forgot-password.js - Chức năng "Quên mật khẩu" (demo)
  Gắn SAU main.js, chỉ dùng ở contact.html.


  Luồng:
  1) Nhập email đã đăng ký -> hệ thống tạo mã xác nhận 6 số
     (đồ án không có máy chủ gửi mail nên mã được HIỂN THỊ trên màn hình).
  2) Nhập mã + mật khẩu mới + nhập lại -> cập nhật vào localStorage.
  ===================================================== */
(function ($) {
 'use strict';


 // Nếu biết chính xác khóa localStorage lưu DANH SÁCH tài khoản, điền vào đây.
 // Để trống thì script tự dò mảng chứa các đối tượng có trường email.
 var USERS_KEY = 'vnt_users';   // khóa do auth.js lưu
 var EMAIL_FIELD = 'email';
 var PASS_FIELD = 'pass';   // đổi nếu main.js dùng tên khác (vd: 'pass', 'matKhau')


 var CODE_TTL_MS = 5 * 60 * 1000;   // mã có hiệu lực 5 phút
 var MAX_TRIES = 5;                 // nhập sai quá 5 lần thì hủy mã
 var pending = null;                // { email, code, expires, tries }


 /* ---------- Tìm danh sách tài khoản ---------- */
 function readJSON(key) {
   try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
 }


 function isUserList(v) {
   return Array.isArray(v) && v.length > 0 &&
          v.every(function (u) { return u && typeof u === 'object' && u[EMAIL_FIELD]; });
 }


 function findUsers() {
   var keys;
   try {
     keys = USERS_KEY ? [USERS_KEY] : Object.keys(localStorage);
   } catch (e) { return null; }


   // Ưu tiên khóa có chữ user / account / member
   keys.sort(function (a, b) {
     var pa = /user|account|member/i.test(a) ? 0 : 1;
     var pb = /user|account|member/i.test(b) ? 0 : 1;
     return pa - pb;
   });


   for (var i = 0; i < keys.length; i++) {
     var list = readJSON(keys[i]);
     if (isUserList(list)) return { key: keys[i], list: list };
   }
   return null;
 }


 /* ---------- Băm SHA-256 (chỉ dùng nếu mật khẩu cũ đang được băm) ---------- */
 function looksHashed(list) {
   return list.some(function (u) { return /^[a-f0-9]{64}$/i.test(String(u[PASS_FIELD] || '')); });
 }


 function sha256(text) {
   var data = new TextEncoder().encode(text);
   return crypto.subtle.digest('SHA-256', data).then(function (buf) {
     return Array.prototype.map.call(new Uint8Array(buf), function (b) {
       return ('0' + b.toString(16)).slice(-2);
     }).join('');
   });
 }


 /* ---------- Tiện ích giao diện ---------- */
 function say($form, text, ok) {
   // .msg mặc định bị ẩn trong style.css nên phải bật hiển thị khi có nội dung
   $form.find('.msg').text(text).removeClass('success error')
     .addClass(ok ? 'success' : 'error').toggle(!!text);
 }


 function randomCode() {
   var n = new Uint32Array(1);
   crypto.getRandomValues(n);
   return String(100000 + (n[0] % 900000));
 }


 function showTab(name) {
   $('.tab-btn[data-tab="' + name + '"]').trigger('click');
 }


 /* ---------- Gắn sự kiện ---------- */
 $(function () {
   var $req = $('#form-forgot-request');
   var $reset = $('#form-forgot-reset');
   if (!$req.length) return;     // trang khác contact.html thì bỏ qua


   // Liên kết "Quên mật khẩu?" dưới form đăng nhập
   $('#link-forgot').on('click', function (e) {
     e.preventDefault();
     showTab('forgot');
   });


   // Bước 1: nhận email, tạo mã
   $req.on('submit', function (e) {
     e.preventDefault();
     var email = $.trim($('#fg-email').val()).toLowerCase();


     if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
       return say($req, 'Vui lòng nhập email hợp lệ.', false);
     }
     var db = findUsers();
     if (!db) {
       return say($req, 'Chưa có tài khoản nào được đăng ký trên trình duyệt này.', false);
     }
     var found = db.list.some(function (u) {
       return String(u[EMAIL_FIELD]).toLowerCase() === email;
     });
     if (!found) {
       return say($req, 'Email này chưa được đăng ký.', false);
     }


     pending = { email: email, code: randomCode(), expires: Date.now() + CODE_TTL_MS, tries: 0 };
     say($req, 'Mã xác nhận (demo, thực tế sẽ gửi qua email): ' + pending.code, true);
     $reset.slideDown(150);
     $('#fg-code').trigger('focus');
   });


   // Bước 2: kiểm tra mã, đặt mật khẩu mới
   $reset.on('submit', function (e) {
     e.preventDefault();
     if (!pending) return say($reset, 'Hãy nhập email và nhận mã trước.', false);
     if (Date.now() > pending.expires) {
       pending = null;
       return say($reset, 'Mã đã hết hạn, vui lòng gửi lại mã.', false);
     }


     var code = $.trim($('#fg-code').val());
     var p1 = $('#fg-new').val();
     var p2 = $('#fg-new2').val();


     if (code !== pending.code) {
       pending.tries++;
       if (pending.tries >= MAX_TRIES) {
         pending = null;
         return say($reset, 'Nhập sai quá nhiều lần, vui lòng gửi lại mã.', false);
       }
       return say($reset, 'Mã xác nhận không đúng.', false);
     }
     if (p1.length < 6) return say($reset, 'Mật khẩu mới phải có ít nhất 6 ký tự.', false);
     if (p1 !== p2) return say($reset, 'Hai mật khẩu không khớp.', false);


     var db = findUsers();
     if (!db) return say($reset, 'Không đọc được dữ liệu tài khoản.', false);


     var needHash = window.VNTAuth ? true : looksHashed(db.list);
     var done = function (value) {
       db.list.forEach(function (u) {
         if (String(u[EMAIL_FIELD]).toLowerCase() === pending.email) u[PASS_FIELD] = value;
       });
       localStorage.setItem(db.key, JSON.stringify(db.list));
       pending = null;
       $req[0].reset();
       $reset[0].reset();
       $reset.hide();
       say($req, '', true);
       say($reset, 'Đặt lại mật khẩu thành công. Hãy đăng nhập bằng mật khẩu mới.', true);
       setTimeout(function () { showTab('login'); }, 1200);
     };


     if (needHash) { (window.VNTAuth ? window.VNTAuth.hash : sha256)(p1).then(done); } else { done(p1); }
   });
 });
})(jQuery);



