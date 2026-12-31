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
| 9. Trợ lý sáng tạo | Trò chuyện để lên kế hoạch, duyệt giá rồi tạo ảnh, video, quảng cáo, giọng đọc | Đã dựng, đã thử thật vài lượt |
| 10. Quảng cáo theo mẫu | Lấy nhịp của một video mẫu để viết quảng cáo cho sản phẩm của shop; đọc sản phẩm từ ảnh chụp màn hình | Đã dựng, đã thử thật một lượt |

Để sau: Canvas, thanh toán online (hiện super-admin đặt gói cho từng tổ chức).

Không làm: nhân bản giọng nói và huấn luyện khuôn mặt, vì AI Gateway không có và dự án không dùng SDK riêng của nhà cung cấp.

**Cách làm:** mỗi lần một giai đoạn, hỏi trước khi bắt đầu giai đoạn mới. AGENTS.md yêu cầu thiết kế trên Paper trước khi làm giao diện. Giai đoạn 1 đến 5, 7A, 7B, 8, 9 và 10 được phép dựng thẳng bằng shadcn, giai đoạn mới cần hỏi lại.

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
- **Trợ lý**: đã thử thật và đã làm một ảnh, một clip, một giọng đọc từ kế hoạch. Chưa bấm tạo quảng cáo, ảnh sản phẩm hay người nói từ kế hoạch, chưa thử với link có ảnh sản phẩm thật.
- **Giá ảnh của Nano Banana 3**: ảnh 1K ghi 0,0336 USD nhưng lần chạy thật hết 0,044 USD vì model tính cả phần suy nghĩ. Giá ảnh xem trước đã theo số này; giá ảnh 2K trong Image Studio chưa đo lại.
- **Giá Seedream 5.5**: ngoài 0,035 USD mỗi ảnh còn khoảng 0,008 USD cho mỗi ảnh đưa vào. Bảng giá của Gateway không ghi khoản này, con số suy ra từ số dư và khớp cả ba lần đo. Seedream 4.5 có thể cũng vậy, chưa đo.
- **Đọc link sản phẩm**: đã đọc được trang thật của vài cửa hàng. Shopee không đọc được vì trang chỉ hiện nội dung trong trình duyệt; khi đó dùng ảnh chụp màn hình (giai đoạn 10).
- **Quảng cáo theo mẫu và đọc ảnh chụp màn hình**: đã chạy thật một lượt (xem giai đoạn 10). Chưa thử: ảnh chụp thật từ Shopee hay TikTok Shop (ảnh đã thử là tự ghép), video mẫu do người khác quay, mẫu dài gần 60 giây (ước tính tốn khoảng 0,02 USD, bằng mức đang thu), mẫu không có lời, bước Make it a film cho tới lúc quay.

## Đã cố ý để lại

- **Trợ lý:** phim nhiều cảnh, montage và phòng chỉnh sửa; clip và tệp âm thanh làm đầu vào; chia sẻ cuộc trò chuyện với người khác trong tổ chức; tự làm tiếp bước sau khi bước trước xong.
- **Phim:** hiệu ứng chuyển cảnh, chèn clip hoặc ảnh từ ngoài phim, nhiều người nói trong một cảnh, giọng cố định trên model khác ngoài HappyWan.
- **Product Studio:** đổi trang phục cho clip có sẵn.
- **Montage:** tự hạ nhạc khi có giọng nói, chọn đoạn nào của clip dài, hiệu ứng chuyển cảnh, phông chữ và logo của shop, lịch sử nhiều bản kịch bản.
- **Marketing:** đọc trang chỉ hiện nội dung bằng JavaScript.
- **Quảng cáo theo mẫu:** lấy video mẫu từ link TikTok hoặc YouTube (chỉ nhận tệp tải lên), sửa tay từng nhịp, ép clip dài đúng bằng nhịp mẫu.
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

## Giai đoạn 9: đã dựng

- **Trang Assistant (`/assistant`)** và ô nhập ở trang chủ. Cuộc trò chuyện là của riêng từng người (bảng `chats`, `chat_messages`, migration `0011`), kết quả thì vào thư viện chung.
- **Duyệt cả kế hoạch:** trợ lý không tự tạo gì. Nó đưa ra một thẻ có từng món, model và giá. Người dùng sửa, bỏ bớt rồi bấm một lần. Mỗi món chỉ tạo được một lần; xoá kết quả thì tạo lại được.
- **Làm được:** ảnh, video, ảnh sản phẩm, quảng cáo, người nói, giọng đọc. Trợ lý đọc link sản phẩm người dùng gửi, tìm ảnh trong thư viện, gọi nhân vật bằng `@` và thêm người mẫu có sẵn.
- **Phí:** trừ theo số token thật của Claude Haiku 5.5 (lượt gọi trên 100.000 token đắt gấp 5, đã tính), hiện dưới mỗi câu trả lời và trong sổ credit. Câu trả lời lỗi không bị trừ. Cần ít nhất 5 credit để hỏi.
- **Thử thật (31/12/2026):** với Gemini 3.8 Flash mỗi câu trả lời hết khoảng 0,005 đến 0,01 USD và trừ 1 đến 2 credit. Sau đó đổi sang Claude Haiku 5.5: năm câu hết 0,0105 USD, mỗi câu trừ 1 credit. Ảnh làm từ kế hoạch đúng nhân vật. Năm lỗi lộ ra và đã sửa:
  - Kênh chữ chạy trực tiếp mất kết nối thì cả câu trả lời hỏng. Giờ chữ đi theo metadata của run.
  - Trợ lý không thấy ảnh lấy từ trang sản phẩm nên nhận nhầm logo là sản phẩm. Giờ nó xem ảnh trước, không có ảnh sản phẩm thì xin.
  - Tên cuộc trò chuyện bị cắt giữa chữ.
  - Ảnh tìm được trong thư viện ở câu trước không được nhắc lại, nên khi sửa kế hoạch trợ lý bỏ mất ảnh. Giờ mỗi kế hoạch cũ kèm tên ảnh nó dùng.
  - Kế hoạch ghi 9:16 nhưng clip mở đầu bằng ảnh 4:3 nên ra 4:3. Giờ kế hoạch ghi đúng khung của ảnh, và trợ lý phải nói trước hoặc đề nghị làm lại ảnh dọc.

## Giai đoạn 10: đã dựng, đã thử thật một lượt

- **Quảng cáo theo mẫu (trong Montage):** tải lên một video quảng cáo 5 đến 60 giây, Gemini 3.8 Flash xem và chia thành từng nhịp (mở đầu, vấn đề, sản phẩm, bằng chứng, ưu đãi, kêu gọi), mỗi nhịp có số giây, tác dụng và cách quay. Mốc thời gian được chỉnh theo chỗ cắt cảnh đo bằng FFmpeg. Bấm viết kịch bản thì mỗi nhịp ra một câu, độ dài vừa số giây của nhịp đó, gắn với clip hoặc ảnh của shop gần giống nhất. Mỗi câu ghi lại mẫu quay thế nào để shop quay theo.
- **Chỉ lấy nhịp:** model được dặn không ghi lại lời, tên, giá, gương mặt hay nhạc của video mẫu, và model viết kịch bản không được xem video mẫu.
- **Make it a film:** đưa các nhịp sang một phim mới trong Cinema Studio, dùng khi shop chưa có clip. Gọi sản phẩm và nhân vật bằng `@` ở đó.
- **Đọc ảnh chụp màn hình:** dán (Ctrl+V) hoặc chọn 1 đến 4 ảnh chụp ở ô link sản phẩm, trong Marketing Studio và Montage. Claude Haiku 5.5 đọc tên, mô tả và chỉ chỗ ảnh sản phẩm để cắt ra. Giá 1 credit. Đọc xong thì bản sao kèm theo lượt đọc bị xoá, tệp tải lên gốc tự xoá sau một ngày. Giá bán và khuyến mãi không được lấy vì hay đổi.
- Thẻ kết im lặng của video mẫu không tính là một nhịp, vì Montage có thẻ kết riêng.
- Loại generation mới là `product-read`; `montage-script` có thêm phần `sample`. Migration `0012`.
- **Thử thật (31/12/2026), hết 0,024 USD:** mẫu là quảng cáo hộp quà 14,5 giây dựng trước đó, sản phẩm là gói cà phê đọc từ ảnh chụp. Nhịp nhận ra 5,0 / 3,0 / 2,4 / 1,6 giây, khớp bốn câu gốc; video mới cắt ở 3,4 / 2,6 / 3,0 / 1,2 giây. Đọc ảnh chụp 0,0007 USD, xem mẫu 0,007 đến 0,009 USD, viết lời 0,0008 USD, dựng 480p 0,006 USD. Ba lỗi lộ ra và đã sửa: ô đọc ảnh chụp không biết khi nào xong, ảnh cắt dính nút của app, thẻ kết của mẫu bị viết thành một câu.

## Chọn model trên AI Gateway

Bảng giá ngày 31/12/2026. Chỉ có 9 model ghi giá 0, không có model nào tạo ảnh hay video, và không model nào cam kết không dùng dữ liệu để huấn luyện. Giá 0 có thể là khuyến mãi.

| Việc | Model | Giá | Nhận xét |
|---|---|---|---|
| Trợ lý trò chuyện | `anthropic/claude-haiku-5.5` | 0,10 / 0,50 USD mỗi triệu token | **Đang dùng.** Đúng cả ba câu thử, tiếng Việt tự nhiên, xem được ảnh. Giá token bằng 1/7,5 Gemini 3.8 Flash |
| Viết lời cho model ảnh và video | `anthropic/claude-haiku-5.5` | như trên | **Đã chuyển.** Viết lời cho một clip tốn khoảng 0,0001 USD. Phần sửa video (`direct-edit`) phải xem clip nên giữ Gemini 3.8 Flash |
| Giọng đọc nháp | `fish-audio/s3-pro` | 0 | **Dùng trong chế độ tiết kiệm.** Trong app mất 6,8 giây, chép lại đúng từng chữ. Chưa nghe bằng tai |
| Giọng đọc dự phòng | `fish-audio/s3-pro-free` | 0 | Dự phòng cho giọng trên. Hai lần thử đều không trả lời trong khoảng một phút |
| Chép lời nháp | `fish-audio/transcribe-2-pro` | 0 | Chữ đúng, nhưng mốc từng chữ thô, không hợp phụ đề |
| Thử nội bộ | `nvidia/nemotron-3.5-lightning-free` | 0 | Hơn 30 giây, một câu không ra kế hoạch. Có thể giữ lại câu hỏi: không đưa dữ liệu khách vào |
| Phụ đề | `elevenlabs/scribe-v2` | 0,0033 USD mỗi phút | Giữ nguyên: mốc từng chữ chính xác |
| Ảnh có nhân vật, sản phẩm | `bytedance/seedream-5.5` cỡ nhỏ | 0,02 USD | Đang dùng cỡ lớn, 0,035 USD. Dưới 2,6 triệu điểm ảnh thì rẻ hơn |
| Ảnh nháp | `meta/muse-image-2.0` | 0,01 USD | **Dùng trong chế độ tiết kiệm.** Ảnh đẹp, giữ đúng nhân vật. Phải gửi kích thước điểm ảnh mới ra đúng khung |
| Clip nháp | `bytedance/seedance-v1.0-pro-fast` | 0,0097 USD mỗi giây, 480p | **Dùng trong chế độ tiết kiệm.** Clip 5 giây tốn 0,0485 USD, tạo trong 10 giây. Không có tiếng. Rẻ bằng nửa Grok Imagine 1.5 Lite |

Thử thêm việc viết chữ bằng model giá 0, mỗi việc hai lần: `reflection/beam-contributor` viết lại ý tưởng và chia cảnh đạt cả bốn lần, 5 đến 13 giây, nhưng dùng dữ liệu để huấn luyện và không trò chuyện nhiều lượt được. Nemotron viết lại ý tưởng được (27 đến 36 giây) nhưng chia cảnh sai cấu trúc cả hai lần. Flint chia cảnh quá 60 giây cả hai lần. Bảng giá đổi nhanh: cùng ngày, `scaledown/toolcall` đã hết miễn phí, còn 8 model giá 0.

Đã loại khỏi trợ lý: `recursive/flint-v1.1` (không trả lời trong 100 giây), `reflection/beam-contributor` (hỏng từ câu thứ hai, dùng dữ liệu để huấn luyện), `stealth/glyph-cluster` (đòi gói Pro), `scaledown/toolcall` và `langchain/raven-1` (không hợp việc).

### Chế độ tiết kiệm

Nút "Saver" ở Video, Image, Audio (Voice), Cinema, Marketing, Lipsync, Product và trợ lý. Mặc định tắt, nhớ theo từng trình duyệt, bật một chỗ là áp dụng mọi chỗ. Khi bật, app tự lấy model rẻ nhất làm được việc, ở cỡ nhỏ nhất; tắt đi thì về lại lựa chọn cũ.

| Việc | Model khi bật | Credit |
|---|---|---|
| Ảnh, ảnh sản phẩm | Muse Image 2.0 | 2 |
| Clip 5 giây chỉ từ lời | Seedance 1.0 Pro Fast, 480p, không tiếng | 7 |
| Clip 5 giây từ một ảnh, Lipsync | Grok Imagine 1.5 Lite, 480p | 13 |
| Clip có @ hoặc hai khung hình, Cinema, Marketing | Wan 3.0, 480p | khoảng 34 |
| Giọng đọc | Fish S3 Pro, một giọng | 0 |

- Giọng miễn phí bận hoặc hỏng thì thử bản miễn phí chậm (tối đa 4 phút), rồi báo lỗi. App không tự chuyển sang giọng trả tiền.
- Chưa áp dụng cho: Films, Montage, phòng chỉnh sửa, nhạc và hiệu ứng.
- Cần theo dõi: giá 0 có thể hết bất cứ lúc nào, khi đó sửa `usdPerChar` của `SAVER_SPEECH_MODEL`. Điều khoản thương mại của giọng Fish chưa rõ.
- Thử thật ngày 31/12/2026, hết 0,070 USD: hai ảnh, một clip có Haiku viết lời, một câu cho trợ lý. Trợ lý chọn đúng ba model rẻ và tự báo clip không có tiếng.
- Muse bỏ qua tỉ lệ (xin 3:4 thì ra 4:5), nên app gửi kích thước điểm ảnh (`MUSE_SIZES`) như với Seedream. Thử hai ảnh 9:16, một ảnh có ảnh mẫu 3:4 và một ảnh chỉ từ lời: đều ra đúng 1152×2048, hết 0,02 USD. Bốn khung còn lại chưa chạy thật.
- Chưa thử thật: Lipsync, Marketing, Cinema và Product Studio khi bật chế độ này.

## Màu giao diện

Menu tài khoản có mục "Theme": sáng hoặc tối, 3 nền (Studio, Zinc, Slate) và 8 màu nhấn (Lime, Mono, Indigo, Violet, Rose, Amber, Emerald, Cyan), ghép tự do, nhớ theo từng trình duyệt. Mặc định vẫn là tối, Studio và Lime.

- Ở nền sáng, chữ và nút nằm trên ảnh hay video vẫn giữ màu tối. Màu nhấn dùng làm chữ được làm đậm hơn để đọc được trên nền trắng.
- App chưa tự theo chế độ sáng tối của máy.
- Violet và Rose được làm sáng hơn bản gốc để chữ đọc được trên nền tối.
- Khách chưa đăng nhập chưa có chỗ chọn, vì mục này nằm trong menu tài khoản.

## Chạy tiếp ở máy khác

1. Clone repo, dùng Node 22, chạy `npm ci`. Giai đoạn 1 đến 10 đã ở trên `main`.
2. Chạy auth-platform bên cạnh. Bản đó phải có ứng dụng `open-studio` (lệnh `seed:open-studio`); thiếu phần này thì không đăng nhập vào OpenStudio được.
3. Tạo `.env.local` theo README. File này không nằm trong git, nên phải điền lại khoá ở máy mới.
4. Đổi `project` trong `trigger.config.ts` sang dự án Trigger.dev của bạn. Giá trị hiện tại là dự án thử nghiệm của máy đang phát triển.
5. Kho lưu tệp phải truy cập được từ Internet, vì nhà cung cấp model tải ảnh tham chiếu từ đó.
6. Chạy `npm run db:migrate` rồi `npm run dev`. Database cũ cần thêm các migration từ `0003` đến `0012`. Muốn có database và kho tệp ngay trên máy thì điền `LOCAL_DB_PASSWORD` cùng các biến `AWS_*` vào `.env.local`, rồi chạy `docker compose -f docker-compose.dev.yml --env-file .env.local up -d`.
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
