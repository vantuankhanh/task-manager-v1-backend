# CLAUDE.md – Task Manager v1 backend (task-manager-v1-backend)

Cập nhật lần cuối: 2026-12-14 (vá `pnpm audit`, D101 (a) của VTK IAM: Fastify 5, gỡ 9 gói không dùng, audit 0 lỗ hổng, 128 test đạt; đã commit và push). Trước đó cùng ngày (M17 bước 4 của VTK IAM: SDK `@vtk-iam/node` 0.8.0 với route `/api/auth/notices`, 128 test đạt; đã commit 2026-12-14, chưa push). Trước đó: 2026-12-03 (bảng TODO 8.8 của VTK IAM lên production lúc 02:35–02:38 +07: `user_pkey` đã thêm bằng `Script-Migration-User-Primary-Key.sql`, backend chạy commit `bd409f7`, mọi kiểm đạt, không rollback). Trước đó: 2026-12-03 (8.8 trong mã: `DELETE /api/user` kiểm "không xóa admin cuối cùng" và xóa trong một transaction (`src/utils/runInTransaction.js`, khóa dòng `FOR UPDATE`); script đã thử hai chiều trên PostgreSQL local). Trước đó: 2026-11-28 (17.41 của VTK IAM đã triển khai lên production lúc 09:06 +07, commit `740056c`, mọi kiểm đạt, không rollback). Trước đó: 2026-11-23 (17.41 của VTK IAM, trong working tree, chưa commit: winston chỉ ghi tên lỗi và các dòng stack, không ghi message, `detail` hay `query`, kèm `error.code` đã lọc (17.48 (b)) (`src/loggers/errorLogFormat.js`, 10 test mới, 114 trên 114); trước đó: D49 (c) của VTK IAM xong trong working tree, chưa commit: nhật ký yêu cầu ghi mẫu route (ví dụ `/api/gettaskbyuser/:name`) thay cho đường dẫn thật khi có route khớp, thêm 3 test, sửa `fastify.log` thành `app.log` ở `src/server.js`; trước đó: ADR-020 của VTK IAM: `@vtk-iam/node` 0.7.0 trong `vendor/`, route `POST /api/iam/account-deleted` nhận thêm sự kiện rút lại đồng ý, thêm test cho sự kiện này và các trường hợp bị từ chối; chưa commit).

## 1. Quy tắc

- Theo quy tắc chung của chủ dự án (Van Tuan Khanh) trong `~/.claude/CLAUDE.md`: trả lời bằng tiếng Việt; mã, comment, lệnh và commit bằng tiếng Anh; không dùng em dash, dùng en dash "–"; tên biến đầy đủ, không viết tắt (trừ `id`, `url`, `http`, `json`, `db`, `ui`, `api`); comment là câu đầy đủ, nói vì sao và dẫn yêu cầu (ví dụ `FR-AUTHZ-10`, `ADR-020`).
- Git: chỉ commit, merge, push khi được yêu cầu trong lượt đó; "commit" là tạo nhánh từ `main`, commit bằng skill `git-commit`, fast-forward vào `main`, xóa nhánh local, không push. Conventional Commits, tiêu đề tối đa 72 ký tự, không có dòng co-author. Giữ nguyên thay đổi chưa commit của chủ dự án.
- Không log token, mã, cookie hay header `Authorization`; không bao giờ kết nối máy chủ production.
- `package.json`: không thêm trường `packageManager`; SDK của IAM nằm ở `vendor/vtk-iam-node-<phiên bản>.tgz`.
- Backend này không có script `dev:iam`. Không chạy `pnpm dev` / `npm run dev` với `.env` hiện có nếu chưa chắc `DB_*` trỏ tới database trên máy này; chạy local theo "Rehearsing locally" trong `docs/IAM-MIGRATION.md` (IAM `http://localhost:8007`, API cổng 8000, database nháp).
- Nội dung trang `/privacy` nằm ở repo frontend và phải đúng với mã ở đây (bảng, route, `src/utils/iamAccountDeletion.js`); đổi cách ẩn danh thì sửa trang đó cùng lúc.

## 2. Tổng quan

Fastify 5 + PostgreSQL (`pg`), chạy dưới PM2 cài toàn cục trên máy chủ (`pm2` không còn là dependency của repo). Đăng nhập chỉ qua VTK IAM bằng `@vtk-iam/node` (BFF, cookie httpOnly): `/api/auth/*`, `GET /api/me`; vai trò `admin` lấy từ access token của ứng dụng IAM `taskmanager-v1`. API: `https://api-taskmanager-v1.vantuankhanh.com`. Tài liệu: `Readme.md`, `docs/IAM-MIGRATION.md`.

Lệnh: `pnpm test` (hoặc `node --test "test/**/*.test.js"`; database giả và IAM giả, không cần mạng hay `.env`; hiện 128 test), `pnpm start` (production).

## 3. Tiến độ

- Xong: đăng nhập chỉ qua VTK IAM (2026-10-16), làm mới hồ sơ theo phiên IAM, ẩn danh người dùng khi IAM xóa tài khoản (2026-10-27, SDK 0.6.0), ADR-020 của VTK IAM (SDK 0.7.0, sự kiện `application-consent-withdrawn`, production 2026-11-23), log không chứa dữ liệu nhạy cảm (17.41, production 2026-11-28), bảng TODO 8.8 (transaction khi xóa người dùng, khóa chính `user_pkey`, production 2026-12-03). Chưa thử trên production một lần xóa người dùng thật khi đã đăng nhập.
- Sau khi triển khai (backend rồi frontend): chủ dự án đặt URL `https://taskmanagerv1.vantuankhanh.com/privacy` và phiên bản `2026-11-22` cho ứng dụng `taskmanager-v1` ở console IAM.
- Xong (2026-12-14, đã commit, chưa push, chưa triển khai): M17 bước 4 của VTK IAM, ADR-021: SDK 0.8.0 (người đã đồng ý bản thông báo cũ được hỏi bằng hộp, không phải đăng nhập lại), test cho hai route thông báo kể cả đường từ chối.
- Xong (2026-12-14, đã commit và push, chưa triển khai): vá `pnpm audit` (D101 (a) của VTK IAM, bảng TODO 20.6), từ 131 xuống 0. Gỡ `aws-sdk`, `axios`, `mock-aws-s3`, `morgan`, `nock`, `nodemon`, `pm2`, `@fastify/cookie`, `@fastify/env` vì mã không dùng; Fastify 4 lên 5 (logger truyền qua `loggerInstance`), `@fastify/rate-limit` 11, `@fastify/swagger` 9, `@fastify/swagger-ui` 6, `uuid` 11, `pino-pretty` 13. Trường `hostname` trong log không còn kèm cổng.
