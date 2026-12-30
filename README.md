# Sổ tay vào đại học

Trang tĩnh giúp học sinh so điểm với yêu cầu của University of Sydney, SMU, RMIT và các trường khác, kèm lịch hạn nộp, học bổng và danh sách hồ sơ.

- `index.html`: giao diện và kiểu dáng
- `app.js`: tính điểm, so sánh, lưu dữ liệu
- `data.js`: điều kiện, học bổng, bài thi, lịch và link nguồn (tra ngày 28/12/2026)

- `account.js`: đăng nhập và lưu điểm vào tài khoản
- `api/app.js`, `server/`: máy chủ xác thực, phiên và lưu dữ liệu; `api/ping.js` dọn phiên hết hạn mỗi tuần

Không cần bước build. Xem giao diện: `python3 -m http.server`, rồi mở `http://localhost:8000`.

## Đăng nhập

Chỉ bật khi dự án Vercel có cơ sở dữ liệu Neon Postgres (`DATABASE_URL`) và biến `DATA_KEY`. Chưa có thì điểm chỉ lưu trong trình duyệt.

- Đăng nhập bằng Gmail bật khi có đủ `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` và `PARENT_GMAIL`; thêm `STUDENT_GMAIL` cho học sinh. Nhiều Gmail thì cách nhau bằng dấu phẩy. Chỉ các Gmail này vào được, bỏ một địa chỉ rồi deploy lại là mất quyền. Địa chỉ trả về đăng ký với Google: `https://sammy-uni.vercel.app/google`.
- Khi chưa cài Google, trang dùng khóa của máy (passkey) như hai mục dưới. Đã cài Google thì cách này tự tắt.
- Tài khoản phụ huynh đầu tiên được tạo ở `/#cai-dat` bằng `SETUP_CODE` (từ 12 ký tự, đặt trên Vercel, dùng một lần). Mất hết khóa thì đổi `SETUP_CODE`, deploy lại rồi tạo khóa mới.
- Người khác chỉ vào được bằng link mời dùng một lần. Không có đăng ký công khai.
- Mọi điểm, phiên và khóa công khai được mã hóa AES-256-GCM bằng `DATA_KEY` trước khi ghi vào cơ sở dữ liệu. Tạo khóa ở `/#tao-khoa`. Đổi hay mất `DATA_KEY` là mất dữ liệu.
- Khóa bí mật và dữ liệu cá nhân không bao giờ được đưa vào repo này.
