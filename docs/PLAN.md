# Kế hoạch: tiến gần hơn tới Higgsfield

Cập nhật 2026-12-31. File này để mở dự án ở máy khác là làm tiếp được: lộ trình, phần đã xong, phần còn dở và cách chạy. Quy ước viết mã nằm trong [AGENTS.md](../AGENTS.md), cách cài đặt nằm trong [README.md](../README.md).

## Lộ trình

| Giai đoạn | Nội dung | Trạng thái |
| --- | --- | --- |
| 0. Chạy thật | Tạo thử mọi loại bằng khoá thật, sửa lỗi gặp phải | Đã xong ở mức rẻ nhất; còn các model đắt và kho tệp trên Internet |
| 1. Thư viện và dùng lại | Tìm kiếm, yêu thích, thư mục; dùng lại kết quả; model mới; nâng nét | Đã xong |
| 2. Nhân vật, bối cảnh, sản phẩm | Lưu một lần, gọi bằng `@` | Đã xong |
| 3. Cinema nhiều cảnh | Chia kịch bản thành cảnh, quay từng cảnh, ghép thành phim | Đã xong |
| 4. Marketing từ link sản phẩm | Đọc trang sản phẩm, gợi ý kịch bản, tạo nhiều quảng cáo một lúc | Đã xong |
| 5. Phòng chỉnh sửa và âm thanh | Đổi người, đổi bối cảnh, chỉnh sáng, vẽ vùng cần sửa, đổi khung hình; nhạc và hiệu ứng | Đã xong |
| 6. Ứng dụng một chạm | Mẫu hiệu ứng làm sẵn, link chia sẻ | Đã xong |
| 7A. Product Studio | Người mẫu có sẵn, chụp sản phẩm, mặc thử đồ, người cầm sản phẩm rồi nói | Đã xong |
| 7B. Montage và phụ đề | Ghép clip, ảnh của shop thành quảng cáo có lời đọc, phụ đề, nhạc và thẻ kết; phụ đề cho video bất kỳ | Đã xong |
| 8. Phim liền mạch | Ảnh xem trước cho từng cảnh, nối tiếp từ khung cuối cảnh trước, giọng cố định cho nhân vật | Đã xong |

Để sau: Canvas, trợ lý tự động, thanh toán online (hiện super-admin đặt gói cho từng tổ chức).

Không làm: nhân bản giọng nói và huấn luyện khuôn mặt, vì AI Gateway không có và dự án không dùng SDK riêng của nhà cung cấp.

**Cách làm:** mỗi lần một giai đoạn, hỏi trước khi bắt đầu giai đoạn mới. AGENTS.md yêu cầu thiết kế trên Paper trước khi làm giao diện. Giai đoạn 1 đến 5, 7A, 7B và 8 được phép dựng thẳng bằng shadcn, giai đoạn mới cần hỏi lại.

## Chưa kiểm chứng

Ngày 30/12/2026 đã chạy thật phần lớn các luồng với model rẻ nhất ở 480p (Grok Imagine 1.5 Lite, Seedance 2.6 Flash). Wan 3.0 đã chạy qua Marketing Studio và Cinema Studio với ảnh người, clip 5 giây mất khoảng 7 phút. Seedance 2.5, Seedance 2.6, Kling và Veo chưa chạy. Repo chưa có bộ kiểm thử tự động.

Các điểm cần nhớ hoặc còn phải xem:

- **Seedance** từ chối ảnh có người trông như thật. Grok Imagine và Wan 3.0 nhận, nên Cinema và Marketing cho chọn Seedance, Kling hoặc Wan. Kling chưa thử với ảnh người. Phim nhiều cảnh mặc định dùng HappyWan, đổi được sang model khác.
- **Cỡ hình gửi cho model:** mỗi model gọi 480p một kiểu (`sizes` trong `lib/catalog.ts`). Gửi sai thì Wan làm ở 1080p và tính tiền gấp bốn. Khi thêm model, đối chiếu cỡ video nhận được và số tiền của lần chạy đầu. Chưa có tài liệu cho Kling 4.0.
- **Veo 3.1 Fast** đang bị giữ ở 8 giây khi có ảnh tham chiếu. Google chỉ ghi điều này cho bản thường.
- **Topaz**: giá credit dựa trên ước tính 0,08 USD cho mỗi credit Topaz. Nâng nét ảnh đúng 0,08 USD. Nâng nét video tính theo kích thước thật của clip, khớp với bảng giá của Topaz và một hoá đơn thật (0,16 USD). Clip cũ chưa lưu kích thước được tính như khung 4:3, có thể cao hơn thực tế.
- **Chia kịch bản và gợi ý kịch bản quảng cáo**: xem model đạo diễn viết tiếng Việt có tốt không.
- **Ghép phim và lồng âm thanh** mới chạy với FFmpeg trên máy cá nhân, chưa chạy trên máy của Trigger.dev. Giá ghép cũng là ước tính.
- **Sửa theo vùng và đổi khung ảnh** (FLUX.1 Fill): tài liệu không nói rõ giới hạn kích thước. Đang gửi ảnh khoảng 2 megapixel, cạnh chia hết cho 16. Xem đường nối giữa phần mới và phần cũ, nhất là khi đổi từ ảnh dọc sang ảnh ngang. Ảnh PNG nền trong suốt sẽ thành nền trắng.
- **Đổi người, đổi bối cảnh, chỉnh sáng trên ảnh**: model vẽ lại cả tấm, nên chi tiết nhỏ có thể khác đi và kích thước là của model.
- **Sửa video** (Seedance 2.5 và 2.6 Flash): bản Flash chạy được, clip 4 giây ở 480p hết khoảng 0,20 USD, đúng mức app tính. Model chỉ nhận clip qua link trên Internet, chỉ nhận `duration: -1` và luôn giữ khung của clip gốc.
- **Nhạc và hiệu ứng** (ElevenLabs): chưa rõ mô tả được dài bao nhiêu, đang chặn ở 2.000 và 450 ký tự.
- **Product Studio**: cả ba chế độ mới chạy với Seedream 5.5. Seedream đóng dấu "AI generated" ở góc ảnh. Người cầm sản phẩm rồi nói đã chạy với Grok Imagine 1.5 Lite, chưa có ai nghe lại giọng tiếng Việt. Bao bì nhiều chữ tiếng Việt giữ đúng từng chữ ở mặt trước, nhưng model tự bịa chữ nhỏ ở mặt bên không có trong ảnh. Túi đạt. Ảnh có nhiều món (người khác đang đeo kính và mặc áo) thì phải ghi rõ món nào, ví dụ "chỉ lấy cặp kính": để trống thì model lấy nhầm áo, ghi rõ thì lấy đúng kính. Lời dặn không bịa chữ ở mặt bên bao bì và chụp túi gần hơn chưa chạy lại. Chưa thử giày.
- **Montage và phụ đề**: đã chạy thật với Eleven v4 Turbo và Scribe v2 ở 480p, trên một clip nói và ba ảnh: viết kịch bản, viết thêm hai mở đầu, dựng 9 video (3 mở đầu, 3 khung hình) trong 30 giây, ghi phụ đề bốn lần, hết tổng cộng khoảng 0,02 USD. Kịch bản tiếng Việt đọc được nhưng câu kết còn chung chung. Lời đọc được máy nghe lại đúng từng chữ, chưa có người nghe lại. Chưa thử: 720p trở lên, clip quay ngang bằng điện thoại, video dài vài phút, chạy trên máy của Trigger.dev.
- **Phim liền mạch**: đã chạy thật ở 480p với HappyWan: một ảnh xem trước, một cảnh mở từ ảnh đó, một cảnh nối tiếp quay hai lần, cảnh nào cũng có lời tiếng Việt. Giọng giống nhau giữa các cảnh và khớp bản thu của ElevenLabs, máy nghe lại đúng từng chữ, chưa có người nghe lại. Cảnh đầu mở gần như trùng ảnh xem trước. Cảnh nối tiếp có giọng thì đúng người, đúng bối cảnh nhưng mở gần hơn khoảng 10%, dặn kỹ hơn trong prompt không đỡ, vì HappyWan không nhận khung đầu cố định cùng lúc với giọng. Bước ghép phim đã bù phần lệch này: trên hai clip thật, độ nhảy hình ở chỗ cắt giảm từ 41,7 xuống 4,2 (hai khung liền nhau bình thường lệch 1 đến 3). Chưa thử: cảnh không lời (khung đầu được ghim cố định), nhiều nhân vật, 720p trở lên, model khác. Mỗi cảnh 3 giây mất 3 đến 5 phút và khoảng 0,155 USD.
- **Giá ảnh của Nano Banana 3**: ảnh 1K ghi 0,0336 USD nhưng lần chạy thật hết 0,044 USD vì model tính cả phần suy nghĩ. Giá ảnh xem trước đã theo số này; giá ảnh 2K trong Image Studio chưa đo lại.
- **Giá Seedream 5.5**: ngoài 0,035 USD mỗi ảnh còn khoảng 0,008 USD cho mỗi ảnh đưa vào. Bảng giá của Gateway không ghi khoản này, con số suy ra từ số dư và khớp cả ba lần đo. Seedream 4.5 có thể cũng vậy, chưa đo.
- **Đọc link sản phẩm**: đã đọc được trang thật của vài cửa hàng. Shopee không đọc được vì trang chỉ hiện nội dung trong trình duyệt; khi đó phải tự thêm ảnh và mô tả.

## Đã cố ý để lại

- **Phim:** hiệu ứng chuyển cảnh, chèn clip hoặc ảnh từ ngoài phim, nhiều người nói trong một cảnh, giọng cố định trên model khác ngoài HappyWan.
- **Product Studio:** đọc ảnh chụp màn hình Shopee hoặc TikTok để lấy sản phẩm; đổi trang phục cho clip có sẵn.
- **Montage:** tự hạ nhạc khi có giọng nói, chọn đoạn nào của clip dài, hiệu ứng chuyển cảnh, phông chữ và logo của shop, lịch sử nhiều bản kịch bản.
- **Marketing:** làm lại theo một quảng cáo mẫu, đọc trang chỉ hiện nội dung bằng JavaScript.
- **Đổi khung video:** ghép nền mờ bằng FFmpeg, miễn phí. Đã thử nhờ Seedance vẽ tiếp phần ngoài khung ba lần, không lần nào kín khung.
- **Phòng chỉnh sửa:** tô vùng trên video (chưa thấy model nào trên Gateway nhận), tẩy bớt nét cọ (hiện có hoàn tác và xoá hết), so sánh hai phiên bản cạnh nhau.
- **Âm thanh:** tải tệp nhạc của mình lên, tự hạ nhạc khi có giọng nói, cắt đoạn nhạc, tách riêng nhạc và lời của video.

## Giai đoạn 6: đã hoàn thành

- **Ứng dụng một chạm (`/apps` & Explore `/`):** 15 mẫu (3 mẫu thêm ở giai đoạn 7A) dựng sẵn trong `lib/apps.ts` chia 3 nhóm (*Cinema & Motion*, *Ads & Talking*, *Transform & Retouch*), mở thẳng form đã có qua `openDraft` (không thêm loại generation mới).
- **Link chia sẻ công khai (`/s/[token]`):** bảng `share_links` (migration `0007`), tạo/xem/thu hồi ngay tại hộp thoại **Share** trong trình xem kết quả, hỗ trợ chọn hạn `24h` / `7 ngày` / `30 ngày`, mở 1 tệp ảnh/video không cần đăng nhập qua `/api/s/[token]/file` (ký link S3 ngắn hạn 5 phút kèm `Cache-Control: no-store`). Trang công khai không hiện prompt; tạo và thu hồi link cần quyền `generation:create`. Sau khi thu hồi, link S3 đã phát trước đó còn mở được tối đa 5 phút.

## Giai đoạn 7A: đã hoàn thành

- **Product Studio (`/studios/product`):** một loại generation mới, `product`, tạo 1 đến 4 ảnh theo ba chế độ: chụp sản phẩm, mặc thử, người cầm sản phẩm. Có 9 bối cảnh chọn sẵn. Tác vụ là `src/trigger/product-photo.ts`.
- **Người mẫu có sẵn:** 8 người do AI vẽ, khai báo trong `lib/cast.ts`, ảnh trong `public/art/cast/`. Chọn người nào thì tổ chức có một nhân vật bình thường của người đó (cột `cast`, migration `0008`), nên gọi bằng `@` được ở mọi nơi. Nút **People** có ở Marketing Studio và Lipsync Studio.
- **Hai bước cho người cầm sản phẩm:** duyệt ảnh trước, rồi bấm **Make it talk** để sang Lipsync Studio với ảnh, lời thoại và độ dài điền sẵn. Ảnh của hai chế độ kia có **Make a video ad**.
- **Tránh model từ chối ảnh người:** model có `refusesPeople` trong `lib/catalog.ts` (Seedance). Chọn người trong Marketing Studio thì tự đổi sang Wan 3.0.

## Giai đoạn 7B: đã hoàn thành

- **Montage (`/studios/marketing/montage`):** thêm clip và ảnh (tải lên, lấy từ thư viện hoặc đọc từ link sản phẩm), AI xem chúng rồi viết kịch bản, mỗi câu gắn với một clip hoặc ảnh. Sửa xong mới trả tiền dựng. Clip có người nói thì giữ được tiếng gốc. Mỗi montage được lưu trong bảng `montages` (migration `0009`) và dựng lại được nhiều lần.
- **Nhiều mở đầu và ba khung hình:** tối đa 3 mở đầu, mỗi khung 9:16, 1:1, 16:9 ra một video riêng, chỉ tốn thêm lời đọc của câu mở đầu và thời gian ghép.
- **Thẻ kết:** 2,5 giây cuối có ảnh, tên, giá và lời kêu gọi, ghép bằng FFmpeg.
- **Phụ đề cho video bất kỳ (`/edit?tool=captions`):** nghe video rồi ghi chữ theo ba kiểu. Sửa chữ hoặc đổi kiểu rồi ghi lại thì không phải nghe lại.

## Giai đoạn 8: đã hoàn thành

- **Ảnh xem trước:** nút **Preview** ở mỗi cảnh vẽ khung mở đầu bằng Nano Banana 3 ở 1K, khoảng 0,045 USD, rẻ hơn nhiều so với quay. Ảnh sau vẽ theo ảnh trước để giữ bối cảnh và quần áo. Quay cảnh thì clip mở đầu bằng đúng ảnh đang chọn. Loại generation mới là `still`, tác vụ là `src/trigger/draw-still.ts`.
- **Nối cảnh:** bật **Carry on from shot N** thì cảnh mở đầu bằng khung cuối của clip cảnh trước. Khung này được cắt bằng FFmpeg lúc quay.
- **Chỗ cắt mượt:** khi ghép, cảnh trước tiến dần tới đúng khung mà cảnh nối tiếp mở ra, rồi tan vào cảnh đó trong 5 khung hình. Làm bằng FFmpeg, không gọi model, thời lượng và tiếng giữ nguyên. Chỉ áp dụng khi cảnh sau được quay nối từ đúng lần quay đứng trước nó.
- **Giọng cố định:** mỗi nhân vật chọn một giọng trong `VOICES` (cột `voice`, migration `0010`); 8 người mẫu có sẵn đã có giọng riêng. Mỗi cảnh có ô chọn người nói và lời thoại. Lời được ElevenLabs đọc trước rồi đưa cho HappyWan nói theo.
- **Model của phim:** chọn một model cho cả phim. Mặc định là HappyWan (0,05 USD mỗi giây ở 480p) vì nhận ảnh người và nhận giọng.
- **Chia kịch bản** tách luôn lời thoại của nhân vật và đề xuất cảnh nào nối tiếp.

## Chạy tiếp ở máy khác

1. Clone repo, dùng Node 22, chạy `npm ci`. Giai đoạn 1 đến 8 đã ở trên `main`.
2. Chạy auth-platform bên cạnh. Bản đó phải có ứng dụng `open-studio` (lệnh `seed:open-studio`); thiếu phần này thì không đăng nhập vào OpenStudio được.
3. Tạo `.env.local` theo README. File này không nằm trong git, nên phải điền lại khoá ở máy mới.
4. Đổi `project` trong `trigger.config.ts` sang dự án Trigger.dev của bạn. Giá trị hiện tại là dự án thử nghiệm của máy đang phát triển.
5. Kho lưu tệp phải truy cập được từ Internet, vì nhà cung cấp model tải ảnh tham chiếu từ đó.
6. Chạy `npm run db:migrate` rồi `npm run dev`. Database cũ cần thêm các migration từ `0003` đến `0010`. Muốn có database và kho tệp ngay trên máy thì điền `LOCAL_DB_PASSWORD` cùng các biến `AWS_*` vào `.env.local`, rồi chạy `docker compose -f docker-compose.dev.yml --env-file .env.local up -d`.
7. Cài FFmpeg (có libass) nếu muốn ghép phim, dựng montage, ghi phụ đề hoặc lồng âm thanh trên máy.
8. **Test tạo video text-to-video qua Google Flow (AutoVeo ACP Bridge — 1 tab, 1 tài khoản):** chỉ dùng thử nghiệm cá nhân (không thay thế Giai đoạn 0 với AI Gateway / Seedance, và chỉ hỗ trợ tạo video từ chữ; các yêu cầu kèm ảnh/frame/Lipsync/sửa video sẽ bị từ chối và hoàn credit ngay). Thêm vào `.env.local`:
   ```dotenv
   VIDEO_PROVIDER=autoveo
   AUTOVEO_URL=http://127.0.0.1:5174
   AUTOVEO_MODEL=Veo 3.1 - Lite
   AUTOVEO_AGENT_TOKEN=<token trong .data/agent-token.txt của AutoVeo>
   ```
   Chạy `npm run dev:server` trong thư mục AutoVeo (không nằm trong repo này), dán cùng token đó vào tab Setting của Extension trên Chrome/Edge và mở 1 tab `https://flow.google.com/` đã đăng nhập.

Trước khi đẩy mã, chạy `npx tsc --noEmit`, `npx eslint app components lib src` và `npm run build`.
