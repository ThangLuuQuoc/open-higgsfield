# Kế hoạch: tiến gần hơn tới Higgsfield

Cập nhật 2026-12-29. File này để mở dự án ở máy khác là làm tiếp được: lộ trình, phần đã xong, phần còn dở và cách chạy. Quy ước viết mã nằm trong [AGENTS.md](../AGENTS.md), cách cài đặt nằm trong [README.md](../README.md).

## Lộ trình

| Giai đoạn | Nội dung | Trạng thái |
| --- | --- | --- |
| 0. Chạy thật | Tạo thử mọi loại bằng khoá thật, sửa lỗi gặp phải | Chưa làm, chờ khoá |
| 1. Thư viện và dùng lại | Tìm kiếm, yêu thích, thư mục; dùng lại kết quả; model mới; nâng nét | Đã xong |
| 2. Nhân vật, bối cảnh, sản phẩm | Lưu một lần, gọi bằng `@` | Đã xong |
| 3. Cinema nhiều cảnh | Chia kịch bản thành cảnh, quay từng cảnh, ghép thành phim | Đã xong |
| 4. Marketing từ link sản phẩm | Đọc trang sản phẩm, gợi ý kịch bản, tạo nhiều quảng cáo một lúc | Đã xong |
| 5. Phòng chỉnh sửa và âm thanh | Đổi người, đổi bối cảnh, chỉnh sáng, vẽ vùng cần sửa, đổi khung hình; nhạc và hiệu ứng | Đã xong |
| 6. Ứng dụng một chạm | Mẫu hiệu ứng làm sẵn, link chia sẻ | Đã xong |

Để sau: Canvas, trợ lý tự động, thanh toán online (hiện super-admin đặt gói cho từng tổ chức).

Không làm: nhân bản giọng nói và huấn luyện khuôn mặt, vì AI Gateway không có và dự án không dùng SDK riêng của nhà cung cấp.

**Cách làm:** mỗi lần một giai đoạn, hỏi trước khi bắt đầu giai đoạn mới. AGENTS.md yêu cầu thiết kế trên Paper trước khi làm giao diện. Giai đoạn 1 đến 5 được phép dựng thẳng bằng shadcn, giai đoạn 6 cần hỏi lại.

## Chưa kiểm chứng

Giai đoạn 1 đến 5 mới được thử với model giả và bản thay thế cho Trigger.dev, bằng các script tạm không nằm trong repo. **Chưa model nào chạy thật.** Repo chưa có bộ kiểm thử tự động.

Khi chạy thật lần đầu (giai đoạn 0), xem kỹ các điểm sau:

- **Seedance** có thể từ chối ảnh người thật.
- **Veo 3.1 Fast** đang bị giữ ở 8 giây khi có ảnh tham chiếu. Google chỉ ghi điều này cho bản thường.
- **Topaz**: giá credit dựa trên ước tính 0,08 USD cho mỗi credit Topaz. Đối chiếu với hoá đơn đầu tiên.
- **Chia kịch bản và gợi ý kịch bản quảng cáo**: xem model đạo diễn viết tiếng Việt có tốt không.
- **Ghép phim và lồng âm thanh** mới chạy với FFmpeg trên máy cá nhân, chưa chạy trên máy của Trigger.dev. Giá ghép cũng là ước tính.
- **Sửa theo vùng và đổi khung ảnh** (FLUX.1 Fill): tài liệu không nói rõ giới hạn kích thước. Đang gửi ảnh khoảng 2 megapixel, cạnh chia hết cho 16. Xem đường nối giữa phần mới và phần cũ, nhất là khi đổi từ ảnh dọc sang ảnh ngang. Ảnh PNG nền trong suốt sẽ thành nền trắng.
- **Đổi người, đổi bối cảnh, chỉnh sáng trên ảnh**: model vẽ lại cả tấm, nên chi tiết nhỏ có thể khác đi và kích thước là của model.
- **Sửa video** (Seedance 2.5 và 2.6 Flash): giá khi có video đầu vào là ước tính, bằng 1,2 lần giá tạo mới. Đối chiếu với hoá đơn. Bản Flash có ghi hỗ trợ sửa video nhưng tài liệu hướng dẫn chỉ nói về bản 2.5.
- **Nhạc và hiệu ứng** (ElevenLabs): chưa rõ mô tả được dài bao nhiêu, đang chặn ở 2.000 và 450 ký tự.
- **Đọc link sản phẩm**: đã đọc được trang thật của vài cửa hàng. Shopee không đọc được vì trang chỉ hiện nội dung trong trình duyệt; khi đó phải tự thêm ảnh và mô tả.

## Đã cố ý để lại

- **Phim:** khung hình đầu cho từng cảnh, nối tiếp từ khung cuối của cảnh trước, ảnh xem trước cho từng cảnh, hiệu ứng chuyển cảnh, chèn clip từ ngoài phim.
- **Marketing:** người mẫu ảo có sẵn (hiện dùng nhân vật gọi bằng `@`), làm lại theo một quảng cáo mẫu, đọc trang chỉ hiện nội dung bằng JavaScript.
- **Phòng chỉnh sửa:** tô vùng trên video (chưa thấy model nào trên Gateway nhận), tẩy bớt nét cọ (hiện có hoàn tác và xoá hết), so sánh hai phiên bản cạnh nhau.
- **Âm thanh:** tải tệp nhạc của mình lên, tự hạ nhạc khi có giọng nói, cắt đoạn nhạc, tách riêng nhạc và lời của video.

## Giai đoạn 6: đã hoàn thành

- **Ứng dụng một chạm (`/apps` & Explore `/`):** 12 mẫu dựng sẵn trong `lib/apps.ts` chia 3 nhóm (*Cinema & Motion*, *Ads & Talking*, *Transform & Retouch*), mở thẳng form đã có qua `openDraft` (không thêm loại generation mới).
- **Link chia sẻ công khai (`/s/[token]`):** bảng `share_links` (migration `0007`), tạo/xem/thu hồi ngay tại hộp thoại **Share** trong trình xem kết quả, hỗ trợ chọn hạn `24h` / `7 ngày` / `30 ngày`, mở 1 tệp ảnh/video không cần đăng nhập qua `/api/s/[token]/file` (ký link S3 ngắn hạn 5 phút kèm `Cache-Control: no-store`). Trang công khai không hiện prompt; tạo và thu hồi link cần quyền `generation:create`. Sau khi thu hồi, link S3 đã phát trước đó còn mở được tối đa 5 phút.

## Chạy tiếp ở máy khác

1. Clone repo, dùng Node 22, chạy `npm ci`. Phần từ giai đoạn 1 đến 6 nằm trên nhánh `feat/library-films-marketing` cho tới khi được gộp vào `main`.
2. Chạy auth-platform bên cạnh. Bản đó phải có ứng dụng `open-studio` (lệnh `seed:open-studio`); thiếu phần này thì không đăng nhập vào OpenStudio được.
3. Tạo `.env.local` theo README. File này không nằm trong git, nên phải điền lại khoá ở máy mới.
4. Đổi `project` trong `trigger.config.ts` sang dự án Trigger.dev của bạn. Giá trị hiện tại là dự án thử nghiệm của máy đang phát triển.
5. Kho lưu tệp phải truy cập được từ Internet, vì nhà cung cấp model tải ảnh tham chiếu từ đó.
6. Chạy `npm run db:migrate` rồi `npm run dev`. Database cũ cần thêm các migration từ `0003` đến `0007`. Muốn có database và kho tệp ngay trên máy thì điền `LOCAL_DB_PASSWORD` cùng các biến `AWS_*` vào `.env.local`, rồi chạy `docker compose -f docker-compose.dev.yml --env-file .env.local up -d`.
7. Cài FFmpeg nếu muốn ghép phim hoặc lồng âm thanh trên máy.
8. **Test tạo video text-to-video qua Google Flow (AutoVeo ACP Bridge — 1 tab, 1 tài khoản):** chỉ dùng thử nghiệm cá nhân (không thay thế Giai đoạn 0 với AI Gateway / Seedance, và chỉ hỗ trợ tạo video từ chữ; các yêu cầu kèm ảnh/frame/Lipsync/sửa video sẽ bị từ chối và hoàn credit ngay). Thêm vào `.env.local`:
   ```dotenv
   VIDEO_PROVIDER=autoveo
   AUTOVEO_URL=http://127.0.0.1:5174
   AUTOVEO_MODEL=Veo 3.1 - Lite
   AUTOVEO_AGENT_TOKEN=<token trong .data/agent-token.txt của AutoVeo>
   ```
   Chạy `npm run dev:server` trong thư mục AutoVeo (không nằm trong repo này), dán cùng token đó vào tab Setting của Extension trên Chrome/Edge và mở 1 tab `https://labs.google/fx/tools/flow` đã đăng nhập.

Trước khi đẩy mã, chạy `npx tsc --noEmit`, `npx eslint app components lib src` và `npm run build`.
