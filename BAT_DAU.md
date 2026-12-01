# RALLY 21 — Bàn giao cho Google Antigravity

Đây là dự án cầu lông đôi 2v2 đang chạy ở bản phát hành **v3**, commit **ef9ae8125af266bd4339241c2243ca7677da1359**. Giải nén ZIP rồi mở thư mục **RALLY21** chứa `package.json` trong Antigravity.

[Bản đang chơi được](https://rally-21-arena.greencoast16.chatgpt.site/)

## Lời nhắn có thể dán vào Antigravity

> Hãy tiếp quản dự án RALLY 21 trong thư mục này. Đọc BAT_DAU.md, chạy các bài kiểm tra và mở game trên máy để xác nhận bản gốc. Dùng dự án này làm nền cho yêu cầu tiếp theo của tôi. Khi sửa lối chơi, hãy thử trên màn hình dọc và kiểm tra cả chế độ đấu tập lẫn phòng bốn người. Chỉ triển khai lên tên miền đang dùng khi tôi yêu cầu.

## Chạy lần đầu

Dùng Node.js 24 và npm. Mở terminal tại thư mục có `package.json`. Lần cài đầu cần kết nối đến npm để tải các phiên bản đã khóa trong `package-lock.json`.

**1. Cài thư viện và kiểm tra luật chơi.**

```sh
npm run install:ci
node --test game/match.test.mjs
```

**2. Khởi tạo cơ sở dữ liệu phòng chơi trên máy.** Gói ZIP đã có bản build trong `dist/`. Chạy lệnh dưới đây một lần cho mỗi cơ sở dữ liệu local mới. Dùng cả dòng như một lệnh, trên macOS, Windows hoặc Linux.

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_tense_butterfly.sql
```

**3. Mở game để phát triển.**

```sh
npm run dev
```

Mở địa chỉ do terminal in ra, thường là `http://localhost:5173`. Chọn **Đấu tập** để thử vuốt ngay. Để thử phòng 2v2 bằng giao diện, dùng bốn phiên trình duyệt độc lập, tạo phòng ở phiên đầu rồi mời ba phiên còn lại bằng mã hoặc link. Khi đủ người, chủ phòng bấm **Bắt đầu trận**. Link localhost dùng trên chính máy đang chạy game. Khi chơi trên bốn điện thoại, dùng link HTTPS của bản đã triển khai.

**4. Kiểm tra bản build sau khi chỉnh sửa.**

```sh
npm run build
npm start
```

Mở địa chỉ Wrangler in ra. Dữ liệu phòng trên máy nằm trong `.wrangler/state/`. Backend dùng Cloudflare Workers và D1 với binding tên `DB`; cần cả hai để chia sẻ trạng thái phòng giữa nhiều thiết bị.

## Vị trí chỉnh sửa

| Mục | Tệp hoặc thư mục | Nội dung |
| --- | --- | --- |
| Luật và chuyển động | `game/match.ts` | Quy đổi cú vuốt, điểm rơi, thời gian bay, bước chạy, tầm với, giao cầu, vạch sân và tính điểm. Cả đấu tập và máy chủ dùng chung phần này. |
| Cảm ứng | `game/Arena.tsx` | Nhận thao tác kéo/thả trên canvas, hiển thị dấu ngắm, chặn chọn chữ và menu khi giữ tay. |
| Đồ họa | `game/render.ts`, `public/court/` | Nhân vật được vẽ bằng Canvas 2D. Nền sân vườn và hình nhận diện ở dạng vector. `public/art/` chứa tài nguyên pixel của phiên bản trước. |
| Âm thanh | `game/audio.ts` | Tạo tiếng giao, trả cầu, bỏ nhỏ, đập và ghi điểm bằng Web Audio. |
| Sảnh và giao diện | `app/page.tsx`, `app/globals.css`, `app/layout.tsx` | Sảnh, bảng điểm, hướng dẫn, phòng chờ, âm thanh, chia sẻ và bố cục điện thoại. |
| Backend phòng | `app/api/room/route.ts` | `POST /api/room` xử lý tạo, vào, rời, bắt đầu, lấy trạng thái và đánh cầu. Máy chủ chốt điểm và xử lý cập nhật đồng thời theo số phiên bản của phòng. |
| Dữ liệu | `db/`, `drizzle/` | Schema và migration tạo bảng `rally_rooms`. |
| Chạy và triển khai | `worker/`, `vite.config.ts`, `scripts/`, `.openai/hosting.json` | Cấu hình Vinext, Vite, Worker, D1 và định danh dự án Sites. |
| Kiểm tra | `game/match.test.mjs` | Kiểm tra giao cầu thủ công, chạm vạch, ngoài sân, tốc độ và điểm rơi, đỡ sớm, 20 đều và chuyển dữ liệu ván cũ. |

## Hành vi người chơi đã yêu cầu

- Sân dọc nhìn từ trên xuống. Đội của người chơi luôn ở nửa sân dưới. Nhân vật hoạt hình 2D tự chạy vào tầm đón.
- Vuốt ngắn để bỏ nhỏ, vuốt dài để đánh sâu. Hướng vuốt chọn hướng cầu. Thả tay trên sân đối phương để nhắm đúng vị trí thả. Với cùng đích ngắm, vuốt nhanh cho cầu bay nhanh hơn.
- Mỗi pha bắt đầu bằng giao cầu chéo vào ô sáng. Cầu chạm vạch tính trong sân. Cầu ngoài, mắc lưới hay giao sai ô cho đối thủ một điểm.
- Ván kết thúc ở 21 điểm. Khi hòa 20–20, đội thắng pha tiếp theo thắng ván 21–20.
- Phòng online có bốn tay vợt, chia hai đội. Người chơi mời nhau bằng link hoặc mã 6 ký tự. Chế độ đấu tập gồm một người và ba tay vợt máy.
- Vùng sân xử lý thao tác vuốt trực tiếp. Ô nhập mã chỉ xuất hiện khi người chơi chọn vào phòng bằng mã.

## Phạm vi bàn giao

Gói này có toàn bộ tệp mã nguồn theo commit nêu trên, tệp khóa thư viện, cấu hình, migration, tài nguyên và bản build đi kèm lần phát hành. Các thư viện cài qua npm. Dữ liệu phòng đang hoạt động và thông tin đăng nhập triển khai thuộc môi trường đang chạy. Việc mở dự án hoặc chạy các lệnh local ở trên chỉ tạo dữ liệu trên máy phát triển.
