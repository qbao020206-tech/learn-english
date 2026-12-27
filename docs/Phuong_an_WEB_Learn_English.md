# WEB | Learn English
## Phương án xây dựng website học từ vựng theo buổi

**Quyết định đề xuất** — Đăng giao diện học viên và quản trị viên lên GitHub Pages. Dùng Supabase để lưu từ vựng, xác thực quản trị viên và kiểm soát quyền đọc. Học viên vào thẳng bằng đường dẫn. Bản đầu phục vụ tự học, chỉ theo dõi tiến độ và các lần kiểm tra trong phiên hiện tại của mỗi tab.

Khi quản trị viên mở buổi 3, học viên có thể chọn buổi 1 và 3 để tạo một bộ câu hỏi chung. Khi quản trị viên khóa lại buổi 3, lần truy vấn tiếp theo không trả về từ của buổi đó. Cả hai thao tác đều không cần sửa mã nguồn hay đăng lại web.

## 1. Chọn phương án vận hành

| Phương án | Cập nhật nội dung | Giới hạn | Khi nên chọn |
|---|---|---|---|
| Chỉ GitHub Pages | Chuyển Excel thành JSON trên máy rồi đăng lại bản tĩnh | Nội dung đã công khai có thể được tải hoặc xem trong lịch sử Git. Nút khóa bằng JavaScript chỉ ẩn giao diện. | Cá nhân tự học, chấp nhận công khai bộ từ và cập nhật thủ công |
| GitHub Pages + Supabase | Quản trị viên nhập Excel, sửa từ và bật/tắt buổi ngay trên web | Phụ thuộc vào kết nối Supabase. Ai cũng có thể đọc nội dung đang mở nếu dùng chế độ công khai. | **Chọn cho bản đầu** nếu cả nhóm dùng chung một bộ buổi học |
| GitHub Pages + Supabase có kiểm tra mã mời | Cấp và thu hồi đường dẫn riêng từng lớp, kiểm tra mỗi lần lấy dữ liệu | Cần thêm phần kiểm tra mã phía máy chủ. Người có link có thể gửi lại cho người khác. | Cần giới hạn người được xem hoặc mỗi lớp học theo lịch khác nhau |

Nếu muốn mọi thứ chỉ dùng GitHub, có thể giữ các sheet chưa công bố ở máy cá nhân và chỉ xuất những buổi muốn mở. Khi đóng buổi phải xuất lại trang. Cách này không đáp ứng đầy đủ yêu cầu quản trị ngay trên web và bảo vệ dữ liệu đã phát hành.

## 2. Trách nhiệm của từng thành phần

| Thành phần | Nội dung lưu hoặc xử lý |
|---|---|
| Kho GitHub | Mã nguồn, cấu hình triển khai, tệp SQL tạo cấu trúc và quyền, dữ liệu minh họa |
| GitHub Pages | HTML, CSS, JavaScript và tài nguyên giao diện đã biên dịch |
| Supabase PostgreSQL | Danh sách buổi, nội dung từng từ, trạng thái khóa, danh sách quản trị viên |
| Supabase Auth | Đăng nhập bằng GitHub cho quản trị viên |
| Trình duyệt học viên | Giữ lựa chọn buổi, tiến độ, câu sai và điểm trong bộ nhớ tạm của trang. Xóa khi kết thúc phiên |
| Máy quản trị viên | File Excel gốc và các bản sao lưu riêng |

**Hai đường dẫn ví dụ** trong cùng một website

- Học viên mở `https://<ten-github>.github.io/learn-english/`.
- Quản trị viên mở `https://<ten-github>.github.io/learn-english/admin.html`. Người chưa đăng nhập chỉ thấy nút đăng nhập. Biết địa chỉ này không cấp quyền quản trị.

Dùng hai trang HTML đầu vào của Vite. Cấu hình `base` là `/learn-english/` nếu kho có tên đó. Đăng ký chính xác địa chỉ chuyển hướng đăng nhập trong Supabase và cấu hình callback của GitHub OAuth theo hướng dẫn Supabase.

## 3. Quy trình của quản trị viên

1. Đăng nhập ở GitHub thông qua Supabase Auth. Chủ dự án cấp quyền lần đầu cho đúng ID người dùng trong Supabase. Các tài khoản GitHub khác không tự có quyền quản trị.
2. Chọn tệp Excel, xem tên các tab, đánh dấu tab muốn nhập và đối chiếu các cột.
3. Xem trước số từ hợp lệ, số dòng trống, lỗi và từ trùng của từng tab. Ví dụ, nếu dòng 8 thiếu nghĩa, hiển thị tên tab và dòng 8 để sửa.
4. Chọn tạo mới hoặc cập nhật một buổi đã tồn tại. Khi cập nhật, hiển thị rõ số dòng thêm, sửa và dự kiến loại bỏ. Không xóa âm thầm những từ vắng mặt trong lần nhập mới.
5. Lưu trọn từng tab trong một giao dịch cơ sở dữ liệu. Nếu lỗi giữa chừng, giữ nguyên phiên bản trước của tab đó. Mỗi buổi mới mặc định khóa. Khi thay đổi một buổi đang mở, yêu cầu xác nhận trước khi công bố thay đổi.
6. Xem thử dưới góc nhìn học viên, sau đó bấm **Mở buổi**. Cho phép đóng lại mà vẫn giữ toàn bộ nội dung.
7. Cho phép sửa từng từ, sắp xếp buổi, xuất bản sao dữ liệu và xem thời điểm cập nhật gần nhất.

### Quy ước file nhập

Mỗi tab Excel tương ứng một buổi, tên tab là tên hiển thị ban đầu. Hàng đầu tiên là tên cột. Mỗi dòng sau biểu diễn một từ hoặc cụm từ theo một nghĩa. Có thể dùng Google Sheets để biên soạn rồi tải xuống Excel. Nếu dùng CSV, mỗi tệp chỉ chứa một buổi. Bản đầu nhập bản sao tại thời điểm tải lên, chưa đồng bộ tự động với Google Sheets.

| Cột | Yêu cầu | Mục đích |
|---|---|---|
| word | Bắt buộc | Từ hoặc cụm từ tiếng Anh |
| meaning_vi | Bắt buộc | Nghĩa chính. Phân cách các đáp án cùng nghĩa bằng dấu gạch đứng |
| pos | Nên có | Từ loại, giúp tạo phương án nhiễu hợp lý |
| definition_en | Tùy chọn | Định nghĩa tiếng Anh để hỏi ngược ra từ |
| example | Tùy chọn | Câu mẫu chứa đúng từ hoặc cụm từ cần điền |
| ipa | Tùy chọn | Phiên âm hiển thị sau khi lật thẻ |
| aliases_en | Tùy chọn | Biến thể chính tả tiếng Anh được chấp nhận, ví dụ centre cho center |
| item_code | Nên có khi nhập lại | Mã duy nhất trong buổi, giữ ổn định khi đổi cách viết |

**Dữ liệu dùng thử** — Sao chép từng khối sau vào ô A1 của một tab riêng. Các cột cách nhau bằng ký tự tab. Có thể bổ sung cột tùy chọn sau.

**Tab Buổi 01 - Tuyển dụng**

```tsv
item_code	word	meaning_vi	pos	definition_en	example
A01	apply	ứng tuyển|nộp đơn	verb	to formally ask for a job	You can apply for the job online.
A02	recruit	tuyển dụng|tuyển người	verb	to find new people to work for an organization	We need to recruit two engineers.
A03	hire	thuê|tuyển vào làm	verb	to give someone a job	They plan to hire a designer.
A04	interview	phỏng vấn	verb	to ask a candidate questions about a job	We will interview three candidates.
A05	applicant	ứng viên|người nộp đơn	noun	a person who applies for a job	Each applicant must send a CV.
```

**Tab Buổi 02 - Văn phòng**

```tsv
item_code	word	meaning_vi	pos	definition_en	example
B01	deadline	hạn chót|hạn cuối	noun	the latest time to finish something	The deadline is Friday.
B02	invoice	hóa đơn|hoá đơn	noun	a document listing what a customer must pay	Please email the invoice today.
B03	meeting	cuộc họp	noun	a gathering to discuss something	The meeting starts at nine.
B04	report	báo cáo	noun	a document presenting information	Please read the report before lunch.
B05	follow up	theo dõi tiếp|liên hệ lại	verb	to take further action after an earlier contact	I will follow up with the client tomorrow.
```

**Quy tắc dữ liệu** — Bỏ qua hàng hoàn toàn trống. Báo lỗi khi trùng mã trong cùng buổi. Nếu thiếu mã, tạo mã khi nhập lần đầu và đưa mã vào bản xuất lại. Chỉ gộp các dòng thực sự cùng từ và cùng nghĩa khi luyện nhiều buổi. Ví dụ, giữ riêng hai thẻ cho “book” nghĩa là sách và “book” nghĩa là đặt chỗ. Không yêu cầu phiên âm hoặc ví dụ để dùng chức năng cơ bản.

## 4. Hành trình học viên

### Một đường dẫn, nhiều phiên độc lập

Mỗi học viên mở cùng URL sẽ chạy một bản giao diện riêng trên thiết bị của mình. Tất cả cùng đọc các buổi đang mở từ Supabase. Việc chọn buổi, xáo trộn câu hỏi, chấm điểm và ôn lại từ sai diễn ra trong từng tab. Không tạo tài khoản khách dùng chung, không ghi điểm hay câu trả lời vào Supabase.

Ví dụ, A và B cùng chọn buổi 1. A làm đề lần đầu được 6/10, lần hai được 9/10. B mới học 4 từ. A chỉ thấy hai điểm của A, B chỉ thấy tiến độ của B. Khi A kết thúc phiên, B vẫn học tiếp. Quản trị viên có thể điều chỉnh nội dung chung nhưng không có báo cáo kết quả cá nhân.

| Thao tác | Kết quả dự kiến |
|---|---|
| Chuyển giữa Học, Kiểm tra và Kết quả trong cùng trang | Giữ dữ liệu để xem lại, so sánh các lần làm và luyện câu sai |
| Mở một tab mới từ đường dẫn | Bắt đầu phiên độc lập |
| Chuyển tạm sang ứng dụng khác rồi quay lại | Còn tiến độ nếu trình duyệt vẫn giữ trang trong bộ nhớ |
| Bấm **Kết thúc phiên** | Xóa ngay dữ liệu học, dừng đồng hồ và âm thanh, trở về màn hình chọn buổi |
| Đóng tab và mở lại URL, tải lại trang bằng F5 hoặc rời trang rồi quay lại | Bắt đầu lại từ đầu |

Dùng một trang học viên với các màn hình chuyển bằng JavaScript. Giữ trạng thái trong biến của trang. Không ghi dữ liệu học viên vào localStorage, sessionStorage, IndexedDB, URL hoặc lịch sử điều hướng. Khi trang được phục hồi từ bộ nhớ đệm điều hướng, đặt lại trạng thái và biểu mẫu qua sự kiện pageshow với persisted bằng true. Không dựa vào sự kiện đóng tab để gửi yêu cầu xóa. Giải pháp này không hỗ trợ lịch ôn qua ngày hoặc tiếp tục bài ở thiết bị khác.

Trên máy dùng chung, hiển thị nút **Kết thúc phiên** ở mọi màn hình. Nếu hai người lần lượt dùng đúng một tab đang mở, website không thể tự biết đã đổi người. Hiển thị lời nhắc ngắn rằng việc tải lại trang sẽ mất tiến độ.

Nhiều lượt đọc cùng lúc có thể ảnh hưởng tốc độ tải tùy hạn mức và dung lượng bộ từ. Chỉ tải từ của các buổi đã chọn, dùng lại trong bộ nhớ của phiên sau khi kiểm tra trạng thái buổi. Không gọi cơ sở dữ liệu cho từng đáp án.

### Chọn nội dung

**Trang chọn buổi** hiển thị ô chọn, tên, trạng thái và số từ của từng buổi đang mở. Buổi bị khóa có biểu tượng khóa, không thể chọn. Có nút chọn tất cả buổi đang mở, bỏ chọn và tiếp tục lượt đang làm trong phiên. Đếm lại số từ sau khi lọc trùng.

**Ví dụ** — Khi buổi 1 và 2 đều mở, hai tab mẫu cho 10 mục. Học viên có thể chọn học 10 từ, ôn các từ vừa trả lời sai hoặc tạo bài kiểm tra. Nếu buổi 2 bị khóa trước khi bắt đầu, ứng dụng thông báo rõ và mời tiếp tục với 5 từ của buổi 1.

| Dạng | Ví dụ | Luyện | Kiểm tra |
|---|---|---|---|
| Lật thẻ | applicant → ứng viên, từ loại, IPA nếu có, nút nghe và câu ví dụ | Tự đánh giá | Không tính điểm |
| Điền chữ | a _ p l _ c a n t → điền p, i | Gợi ý từng chữ | Chấm các vị trí khuyết |
| Việt → Anh | Người nộp đơn → applicant | Gõ | Gõ |
| Anh → Việt | applicant → ứng viên hoặc người nộp đơn | Gõ hoặc tự đối chiếu | Gõ theo đáp án đã khai báo |
| Định nghĩa Anh → từ | a person who applies for a job → applicant | Gõ | Gõ |
| Nghe chép từ | Nghe “deadline” rồi gõ lại | Cho phát chậm | Phát lại theo cấu hình |
| Trắc nghiệm | Chọn nghĩa của invoice | Phản hồi ngay | Chấm sau nộp |
| Điền từ trong câu | Please email the ___ today. → invoice | Chọn hoặc gõ | Chọn hoặc gõ |
| Ghép cặp | Ghép bốn từ với bốn nghĩa | Luyện nhanh | Tùy chọn, một điểm mỗi cặp |
| Nghe chọn nghĩa | Nghe “meeting” → chọn cuộc họp | Luyện nghe hiểu | Trắc nghiệm âm thanh |

### Cách tổ chức một lượt học

- Lần đầu học nhóm nhỏ 5–10 từ bằng thẻ. Cho nghe lại ở tốc độ thường và chậm. Ưu tiên giọng tiếng Anh có sẵn trên thiết bị.
- Chuyển từ nhận biết sang tự nhớ bằng cách ghép cặp, điền chữ, rồi gõ trọn từ mà không có gợi ý.
- Từ sai quay lại sau vài câu khác, ưu tiên đổi dạng. Nếu gõ sai “applicant” khi nghe, lần sau có thể hỏi từ bằng định nghĩa tiếng Anh.
- Theo dõi kết quả trong phiên theo kỹ năng. Một người có thể hiểu nghĩa của “deadline” nhưng vẫn chưa viết được từ đó khi nghe.
- Lặp lại các từ chưa thuộc sau vài câu khác và ở cuối phiên. Chỉ tính đã nhớ khi trả lời đúng không cần gợi ý.
- **Tiến độ phiên này** hiển thị số từ đã học, tổng số từ, số từ cần ôn và tỷ lệ trả lời đúng. **Lịch sử kiểm tra trong phiên** liệt kê các lượt làm, điểm và câu sai. Chỉ cho ôn lại nội dung buổi vẫn mở.

### Tham khảo sản phẩm

| Sản phẩm | Điểm tham khảo | Cách áp dụng |
|---|---|---|
| Quizlet Write | Tập trung vòng sau vào những câu chưa đúng | Nút “Luyện lại từ sai” sau khi chấm |
| Anki | Đánh giá độ khó trên từng thẻ | Dùng đánh giá để ưu tiên thẻ khó trong phiên |
| Clozemaster | Điền từ theo ngữ cảnh bằng lựa chọn hoặc gõ | Dùng cột example cho hai mức độ khó |
| Duolingo Practice | Tách luyện nghe, từ vựng và lỗi sai | Cho chọn kỹ năng độc lập với việc chọn buổi |
| Duolingo Image Flashcards, tháng 10/2026 | Nhìn ảnh rồi tự nói từ, gặp lại thẻ khó | Để giai đoạn sau, thêm ảnh riêng cho danh từ cụ thể và nút tự đối chiếu |

## 5. Tạo và chấm bài kiểm tra

**Đề gợi ý khi có ít nhất 20 từ phù hợp** — 5 câu trắc nghiệm, 4 câu điền chữ, 4 câu dịch hai chiều, 4 câu nghe chép và 3 câu điền từ theo ngữ cảnh. Học viên được chọn số câu, dạng, trộn thứ tự và thời gian. Ưu tiên mỗi từ một lần trước khi cho lặp. Nếu nguồn từ ít, thông báo số câu khả dụng hoặc cho phép lặp có chủ đích.

1. Kiểm tra lại quyền đọc tất cả buổi đã chọn. Chỉ tạo đề từ các mục hợp lệ. Tránh lấy đáp án nhiễu ngoài phạm vi đã chọn.
2. Loại các phương án nhiễu trùng nghĩa hoặc cũng có thể đúng. Nếu không đủ bốn lựa chọn, giảm số lựa chọn hoặc chuyển sang gõ. Khi câu hỏi tiếng Việt có nhiều từ tiếng Anh cùng đúng, bổ sung ngữ cảnh hoặc chấp nhận mọi đáp án hợp lệ đã khai báo.
3. Điền chữ phải để lại ít nhất một chữ cái nhìn thấy. Giữ nguyên khoảng trắng, dấu nháy và gạch nối. Bỏ qua từ một chữ cái cho dạng này.
4. Chỉ tạo câu ngữ cảnh khi tìm thấy đáp án theo ranh giới từ và câu có đủ dữ kiện. Nếu câu dùng dạng chia khác như “applied” cho “apply”, bỏ qua hoặc cho quản trị viên khai báo đáp án riêng.
5. So sánh sau khi chuẩn hóa Unicode, bỏ khoảng trắng thừa và bỏ phân biệt hoa thường khi phù hợp. Giữ dấu tiếng Việt. Chấp nhận bất kỳ đáp án nào trong danh sách cùng nghĩa. Không tự coi mọi lỗi chính tả là đúng. Nêu rõ nếu câu trả lời chưa nằm trong danh sách.
6. Kiểm tra âm thanh trước khi bắt đầu. Nếu không có giọng phù hợp, đổi sang dạng khác và thông báo. Từ đồng âm như “right” và “write” cần câu gợi nghĩa hoặc được loại khỏi đề nghe đơn lẻ.
7. Trong khi luyện, cho xem giải thích ngay. Khi kiểm tra, chỉ công bố đáp án sau khi nộp. Tính tỷ lệ đúng bằng số câu đúng chia cho số câu hợp lệ. Câu bỏ trống tính sai. Nếu không có câu hợp lệ thì không tạo đề.
8. Hiển thị tổng điểm, thống kê từng kỹ năng và từng buổi, đáp án đã nhập, đáp án chấp nhận và nút ôn lại phần sai. Điểm lần đầu và lần làm lại được hiển thị riêng cho đến khi kết thúc phiên.

**Giới hạn** — Trình duyệt đã nhận nội dung để luyện và có thể xem đáp án. Điểm phù hợp để tự đánh giá. Nếu dùng cho thi lấy điểm, cần quản lý danh tính, tạo đề và chấm ở máy chủ, đồng thời kiểm soát quyền xem bộ từ trong thời gian thi.

## 6. Cấu trúc dữ liệu và quyền

| Nơi lưu | Cấu trúc đề xuất | Ý nghĩa |
|---|---|---|
| Supabase | lessons(id, title, sort_order, is_open, updated_at) | Thông tin buổi có thể công khai. is_open mặc định false |
| Supabase | vocabulary(id, lesson_id, item_code, word, meaning_vi[], pos, definition_en, example, ipa, aliases_en[], revision) | Mỗi mục thuộc một buổi. Cặp lesson_id và item_code là duy nhất |
| Supabase | admin_users(user_id) | ID tham chiếu người dùng Supabase Auth. Chỉ chủ dự án cấp hoặc thu hồi |
| Bộ nhớ trang | progress(vocabulary_id, revision, skill, correct, mistakes) | Tiến độ trong phiên theo từ và kỹ năng |
| Bộ nhớ trang | attempts(id, lesson_ids, created_at, score, results) | Các lần kiểm tra trong phiên |

Nếu cập nhật nghĩa làm thay đổi điều cần học, tăng revision để đánh giá lại đúng mục. Nếu chỉ sửa lỗi trình bày, giữ ID và tiến độ. Không lưu nguyên bộ từ vào bộ nhớ lâu dài của trình duyệt khi muốn đóng quyền học.

### Phân quyền khi sử dụng đường dẫn công khai

| Thao tác | Khách hoặc tài khoản chưa được cấp quyền | Quản trị viên được chỉ định |
|---|---|---|
| Xem tên và trạng thái buổi | Có | Có |
| Đọc từ của buổi mở | Có | Có |
| Đọc từ của buổi khóa | Không | Có |
| Nhập và sửa từ, đổi trạng thái | Không | Có |
| Tự thêm bản thân vào danh sách quản trị | Không | Không |

Bật Row Level Security (RLS) và cấp quyền tối thiểu trên các bảng. Quy tắc đọc từ kiểm tra sự tồn tại của buổi tương ứng đang mở, hoặc kiểm tra người gọi có ID trong danh sách quản trị. Khách không có quyền ghi. Chỉ cho tài khoản đăng nhập tra cứu tư cách quản trị của chính mình. Áp dụng kiểm tra cho cả chức năng nhập hàng loạt. Dùng khóa công khai của Supabase trên web. Giữ khóa bí mật, service_role, bí mật OAuth và mật khẩu cơ sở dữ liệu ngoài mã nguồn và bản build.

**Khi khóa giữa lượt** — Kiểm tra lại trước khi bắt đầu học, khi đổi lượt và khi quay lại tab. Nếu muốn cập nhật sớm hơn, theo dõi thay đổi trạng thái buổi. Loại từ đã bị khóa khỏi phiên đang chạy, thông báo và bỏ câu bị hủy khỏi mẫu số. Mất kết nối thì tạm dừng tải nội dung mới. Không có cách thu hồi bản sao, ảnh chụp hay dữ liệu người học đã nhận trước lúc khóa.

**Khi chỉ ai có link hợp lệ mới được xem** — Chuyển sang phương án mã mời trước khi phát hành. Gỡ quyền đọc trực tiếp của khách với dữ liệu cần giới hạn. Một Supabase Edge Function kiểm tra mã mời còn hiệu lực, lớp được cấp và trạng thái buổi trên từng yêu cầu. Lưu bản băm mã phía máy chủ, cho phép hết hạn và thu hồi, giới hạn số lần thử. Không đưa mã thật vào kho GitHub. Nếu mỗi lớp mở buổi khác nhau, dùng bảng class_lessons(class_id, lesson_id, is_open) thay trạng thái chung. Mã mời xác nhận người giữ link, không chứng minh danh tính.

## 7. Công cụ và trình tự thực hiện

| Công việc | Công cụ và ngôn ngữ đề xuất |
|---|---|
| Giao diện trên laptop và điện thoại | HTML, CSS, JavaScript theo module, Vite để chạy thử và đóng gói |
| Truy vấn, đăng nhập và chính sách dữ liệu | SQL, PostgreSQL, Supabase Auth và thư viện @supabase/supabase-js |
| Đọc Excel trong trình duyệt | SheetJS CE. Đọc dữ liệu ô, không thực thi công thức hay chèn HTML từ ô vào trang |
| Đọc từ thành tiếng | Web Speech API. Có thể bổ sung audio thu sẵn cho những từ dễ phát âm sai |
| Theo dõi tiến độ trong phiên | Biến JavaScript trong bộ nhớ của trang học viên |
| Phát triển và triển khai | VS Code, Git, Node.js và npm cho công cụ phát triển, GitHub Actions và GitHub Pages |
| Kiểm thử | Vitest cho chấm đáp án và tạo đề, Playwright cho luồng trên trình duyệt |

**Mốc 1 — Kiểm chứng việc khóa buổi.** Dùng hai buổi mẫu, tạo một quản trị viên, kiểm tra bằng cửa sổ riêng tư. Chỉ tiếp tục khi quản trị viên có thể mở và đóng buổi mà khách không đọc được từ đã khóa qua API.

**Mốc 2 — Nhập và học.** Hoàn thiện xem trước Excel, xử lý trùng, chọn nhiều buổi, thẻ từ, điền chữ, dịch hai chiều và nghe chép. Thử trên trình duyệt máy tính và điện thoại.

**Mốc 3 — Kiểm tra.** Thêm trắc nghiệm, tạo đề hỗn hợp, chấm điểm, phân loại lỗi và ôn lại. Bổ sung câu theo ngữ cảnh cho các dòng có ví dụ.

**Mốc 4 — Kiểm tra hoạt động đồng thời.** Thử trên nhiều thiết bị, kiểm tra kết thúc phiên, tải lại trang và quay lại bằng lịch sử trình duyệt. Kiểm tra khôi phục dữ liệu từ vựng của quản trị viên từ bản sao riêng.

### Kiểm thử trước khi sử dụng

- [ ] Mở URL học viên ở cửa sổ riêng tư vào thẳng danh sách buổi.
- [ ] Khách truy vấn trực tiếp một buổi khóa không nhận được từ và không thể thay đổi trạng thái.
- [ ] Tài khoản GitHub đăng nhập thành công nhưng không thuộc danh sách quản trị không thể nhập hay sửa.
- [ ] Nhập hai tab mẫu tạo hai buổi khóa. Nhập lại đúng mã không nhân đôi số từ.
- [ ] Chọn hai buổi mẫu đã mở thu được 10 mục. Đóng buổi 2 trước khi học thì còn 5 mục sau khi xác nhận lại.
- [ ] Với “applicant”, cả “ứng viên” và “người nộp đơn” đều được chấm đúng.
- [ ] Thiết bị thiếu giọng tiếng Anh vẫn có thể làm các dạng còn lại.
- [ ] Buổi bị khóa giữa bài không làm học viên mất điểm cho câu hệ thống hủy.
- [ ] Hai học viên vào cùng một link và làm cùng đề, mỗi người chỉ thấy điểm và câu sai của mình.
- [ ] Chuyển màn hình trong trang vẫn giữ kết quả. Kết thúc phiên ở tab A không ảnh hưởng tab B.
- [ ] Tải lại, đóng rồi mở lại hoặc rời trang rồi quay lại bằng nút Back đều bắt đầu phiên trống.
- [ ] Không có yêu cầu gửi điểm hoặc đáp án học viên lên Supabase, không còn kết quả học tập trong bộ nhớ lưu trữ của trình duyệt.

### Vận hành lâu dài

GitHub Free hỗ trợ Pages với kho công khai. Chỉ đưa nội dung có thể công bố vào kho. Supabase Free hiện có hạn mức cơ sở dữ liệu 500 MB mỗi dự án và có thể tạm dừng khi hoạt động thấp trong 7 ngày. Khi đó giao diện GitHub Pages vẫn có thể tải nhưng nội dung từ xa cần chờ khôi phục. Kiểm tra chính sách hiện hành khi triển khai.

Giữ tệp gốc, xuất bản sao sau mỗi lần cập nhật lớn và định kỳ sao lưu cơ sở dữ liệu ở nơi riêng tư. Thử khôi phục từ bản sao. Chỉ sao lưu nội dung và cấu hình quản trị. Tiến độ và điểm của học viên kết thúc cùng phiên.

## 8. Tài liệu tham khảo

- [GitHub Pages và website tĩnh](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [Giới hạn và lưu ý về mật khẩu](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [Triển khai Vite](https://vite.dev/guide/static-deploy)
- [Supabase bảo vệ dữ liệu](https://supabase.com/docs/guides/database/secure-data) · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [GitHub OAuth](https://supabase.com/docs/guides/auth/social-sign-in/auth-github) · [Edge Functions](https://supabase.com/docs/guides/functions/auth-headers)
- [Hạn mức Supabase](https://supabase.com/pricing) · [Tạm dừng dự án](https://supabase.com/docs/guides/platform/free-project-pausing) · [Sao lưu](https://supabase.com/docs/guides/platform/backups)
- [SheetJS](https://docs.sheetjs.com/docs/solutions/input/) · [Giọng đọc trên thiết bị](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/getVoices) · [Khôi phục trang và pageshow](https://developer.mozilla.org/en-US/docs/Web/API/Window/pageshow_event) · [Giới hạn của pagehide](https://developer.mozilla.org/en-US/docs/Web/API/Window/pagehide_event)
- [Quizlet Write](https://help.quizlet.com/hc/en-us/articles/360030990531-Studying-with-Write-mode) · [Anki FSRS](https://docs.ankiweb.net/deck-options.html#fsrs) · [Clozemaster](https://www.clozemaster.com/) · [Duolingo Practice](https://blog.duolingo.com/guide-to-duolingo-practice-hub/) · [Duolingo Image Flashcards](https://blog.duolingo.com/october-2026-update/)
