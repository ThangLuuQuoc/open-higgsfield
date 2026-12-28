# Kế hoạch: tiến gần hơn tới Higgsfield

Cập nhật 2026-12-28. File này để mở dự án ở máy khác là làm tiếp được: lộ trình, phần đã xong, phần còn dở và cách chạy. Quy ước viết mã nằm trong [AGENTS.md](../AGENTS.md), cách cài đặt nằm trong [README.md](../README.md).

## Lộ trình

| Giai đoạn | Nội dung | Trạng thái |
| --- | --- | --- |
| 0. Chạy thật | Tạo thử mọi loại bằng khoá thật, sửa lỗi gặp phải | Chưa làm, chờ khoá |
| 1. Thư viện và dùng lại | Tìm kiếm, yêu thích, thư mục; dùng lại kết quả; model mới; nâng nét | Đã xong |
| 2. Nhân vật, bối cảnh, sản phẩm | Lưu một lần, gọi bằng `@` | Đã xong |
| 3. Cinema nhiều cảnh | Chia kịch bản thành cảnh, quay từng cảnh, ghép thành phim | Đã xong |
| 4. Marketing từ link sản phẩm | Đọc trang sản phẩm, gợi ý kịch bản, tạo nhiều quảng cáo một lúc | Đã xong |
| 5. Phòng chỉnh sửa và âm thanh | Đổi người, đổi bối cảnh, chỉnh sáng, vẽ vùng cần sửa, đổi khung hình; nhạc và hiệu ứng | **Tiếp theo** |
| 6. Ứng dụng một chạm | Mẫu hiệu ứng làm sẵn, link chia sẻ | Chưa làm |

Để sau: Canvas, trợ lý tự động, thanh toán online (hiện super-admin đặt gói cho từng tổ chức).

Không làm: nhân bản giọng nói và huấn luyện khuôn mặt, vì AI Gateway không có và dự án không dùng SDK riêng của nhà cung cấp.

**Cách làm:** mỗi lần một giai đoạn, hỏi trước khi bắt đầu giai đoạn mới. AGENTS.md yêu cầu thiết kế trên Paper trước khi làm giao diện. Giai đoạn 1 đến 4 được phép dựng thẳng bằng shadcn, giai đoạn 5 và 6 cần hỏi lại.

## Chưa kiểm chứng

Giai đoạn 1 đến 4 mới được thử với model giả và bản thay thế cho Trigger.dev, bằng các script tạm không nằm trong repo. **Chưa model nào chạy thật.** Repo chưa có bộ kiểm thử tự động.

Khi chạy thật lần đầu (giai đoạn 0), xem kỹ các điểm sau:

- **Seedance** có thể từ chối ảnh người thật.
- **Veo 3.1 Fast** đang bị giữ ở 8 giây khi có ảnh tham chiếu. Google chỉ ghi điều này cho bản thường.
- **Topaz**: giá credit dựa trên ước tính 0,08 USD cho mỗi credit Topaz. Đối chiếu với hoá đơn đầu tiên.
- **Chia kịch bản và gợi ý kịch bản quảng cáo**: xem model đạo diễn viết tiếng Việt có tốt không.
- **Ghép phim** mới chạy với FFmpeg trên máy cá nhân, chưa chạy trên máy của Trigger.dev. Giá ghép cũng là ước tính.
- **Đọc link sản phẩm**: đã đọc được trang thật của vài cửa hàng. Shopee không đọc được vì trang chỉ hiện nội dung trong trình duyệt; khi đó phải tự thêm ảnh và mô tả.

## Đã cố ý để lại

- **Phim:** khung hình đầu cho từng cảnh, nối tiếp từ khung cuối của cảnh trước, ảnh xem trước cho từng cảnh, hiệu ứng chuyển cảnh, chèn clip từ ngoài phim.
- **Marketing:** người mẫu ảo có sẵn (hiện dùng nhân vật gọi bằng `@`), làm lại theo một quảng cáo mẫu, đọc trang chỉ hiện nội dung bằng JavaScript.

## Giai đoạn 5: việc cần làm

Chưa viết mã. Đi theo thứ tự này:

1. Tra xem model nào trên AI Gateway sửa được ảnh và video theo từng việc: đổi người, đổi bối cảnh, chỉnh sáng, sửa theo vùng vẽ, đổi khung hình. Ghi model và giá vào `lib/catalog.ts`.
2. Tra model tạo nhạc và hiệu ứng âm thanh. Nếu Gateway không có thì báo lại, không tự thêm nhà cung cấp.
3. Chốt giao diện: mở rộng phần sửa video hiện có (`components/video/edit-rail.tsx`, `src/trigger/edit-video.ts`) hay làm một phòng chỉnh sửa riêng. Hỏi trước khi dựng.
4. Làm sửa ảnh và video trước, âm thanh sau.

## Chạy tiếp ở máy khác

1. Clone repo, dùng Node 22, chạy `npm ci`. Phần từ giai đoạn 1 đến 4 nằm trên nhánh `feat/library-films-marketing` cho tới khi được gộp vào `main`.
2. Chạy auth-platform bên cạnh. Bản đó phải có ứng dụng `open-studio` (lệnh `seed:open-studio`); thiếu phần này thì không đăng nhập vào OpenStudio được.
3. Tạo `.env.local` theo README. File này không nằm trong git, nên phải điền lại khoá ở máy mới.
4. Đổi `project` trong `trigger.config.ts` sang dự án Trigger.dev của bạn. Giá trị hiện tại là của tác giả gốc.
5. Kho lưu tệp phải truy cập được từ Internet, vì nhà cung cấp model tải ảnh tham chiếu từ đó.
6. Chạy `npm run db:migrate` rồi `npm run dev`. Database cũ cần thêm các migration từ `0003` đến `0005`.
7. Cài FFmpeg nếu muốn ghép phim trên máy.

Trước khi đẩy mã, chạy `npx tsc --noEmit`, `npx eslint app components lib src` và `npm run build`.
