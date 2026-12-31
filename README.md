# Learn English

Website tự học từ vựng theo buổi, có trang quản trị riêng. Giao diện dùng JavaScript, Vite và phông Be Vietnam Pro đóng gói cùng ứng dụng. Supabase lưu danh mục, từ vựng và quyền quản trị viên. Mọi người đều có thể đọc nội dung của buổi đang mở.

## Chạy trên Windows

Dùng Node.js 24 và PowerShell tại thư mục dự án.

```powershell
npm.cmd ci
npm.cmd run doctor
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

- [Học viên trên máy](http://127.0.0.1:5173/) chọn buổi, chọn Luyện tập hoặc Kiểm tra, dạng bài, số câu và bấm Bắt đầu. Thời gian 0 phút nghĩa là không hẹn giờ.
- [Quản trị trên máy](http://127.0.0.1:5173/admin.html) cần kết nối Supabase để đăng nhập.
- Khi chưa có cấu hình, ứng dụng dùng hai buổi mẫu với 10 từ. Lệnh `npm.cmd run preview -- --host 127.0.0.1 --port 5173 --strictPort` phục vụ bản đã build. Chỉ chạy một máy chủ trên cổng này.

## Học và kiểm tra

Thẻ ghi nhớ có tự đánh giá. Các dạng khác gồm dịch hai chiều, điền chữ, điền câu, định nghĩa, nghe chép, nghe chọn nghĩa, trắc nghiệm, ghép cặp, đảo chữ và đề trộn. Giọng đọc dùng tiếng Anh trên thiết bị. Nếu thiếu giọng hoặc phát âm lỗi, câu nghe chuyển sang câu có chữ.

Luyện tập mặc định chọn tất cả từ sau khi gộp những dòng trùng từ và nghĩa. Có thể dùng nút −, + hoặc nhập số lượng. Khi đổi nhóm buổi hoặc bắt đầu một lượt luyện mới, số lượng trở về mức tối đa. Mỗi dạng chỉ dùng các từ đủ dữ liệu. Số câu kiểm tra được chọn riêng.

Lượt luyện cho phản hồi ngay và đưa từ chưa nhớ trở lại một lần trong lượt. Có thể tiếp tục ôn từ trang chọn buổi. Lượt kiểm tra chỉ chấm khi nộp hoặc hết giờ. Câu bỏ trống tính sai. Điểm dùng để tự đánh giá.

Tiến độ, câu trả lời và lịch sử chỉ sống trong bộ nhớ của từng tab. F5, rời trang hoặc kết thúc phiên sẽ xóa chúng. Ứng dụng kiểm tra lại quyền khi chuyển lượt, trở lại tab và nộp bài. Câu của buổi đã khóa bị loại khỏi mẫu số. Việc khóa không thu hồi được bản sao người khác đã tải xuống.

### Luyện viết dưới thẻ ghi nhớ

Chạm vào hàng gạch dưới trong **Luyện viết** và gõ lại từ. Mỗi gạch dành cho một chữ hoặc chữ số. Có thể bỏ qua khoảng trắng và dấu câu. Chữ sai có gạch đứt màu đỏ. Khi gõ đủ, ô tự xóa sau 0,65 giây để bạn viết tiếp trên cùng thẻ. Có thể gõ ngay lượt mới mà không cần chờ. Luyện viết không tính điểm, không lưu nội dung và không tự chuyển thẻ.

## Tài khoản quản trị

1. Chủ trang dùng **Đăng nhập bằng GitHub** tại [trang quản trị](https://qbao020206-tech.github.io/learn-english/admin.html). Chọn **Quản lý tài khoản**.
2. Xác minh đúng địa chỉ email của người nhận trước khi cấp quyền. Nhập tên, email riêng chưa sử dụng và mật khẩu riêng từ 12 ký tự, tối đa 72 byte. Bấm **Tạo và cấp quyền** và xác nhận. Tài khoản dùng được ngay, không có thư xác nhận. Chuyển mật khẩu qua kênh riêng an toàn.
3. Admin dùng email và mật khẩu trên cùng trang. Admin quản lý nội dung, kể cả xuất dữ liệu và xóa buổi. Chỉ Super Admin có thể quản lý tài khoản. Học viên vẫn vào thẳng trang học.
4. **Thu hồi quyền** chặn quyền quản trị ngay từ truy vấn tiếp theo. Người đó vẫn có thể xác thực nhưng không vào được khu vực quản trị. Dùng **Cấp lại quyền** để khôi phục. Nút thùng rác xóa vĩnh viễn tài khoản sau xác nhận, giữ nguyên nội dung học. Nếu mạng lỗi trong lúc tạo, bấm **Tải lại** để kiểm tra danh sách và trạng thái quyền trước khi thử lại.

### Xem và sửa thông tin tài khoản

Trong **Quản lý tài khoản**, bấm tên, email hoặc biểu tượng bút chì của Admin. Cửa sổ hiển thị quyền hiện tại, ngày tạo và lần đăng nhập gần nhất theo giờ trên thiết bị. Sửa tên hoặc email rồi chọn **Lưu thay đổi**. Hãy xác minh địa chỉ email mới với người nhận trước khi xác nhận vì thay đổi có hiệu lực ngay mà không gửi thư xác nhận.

Để thay mật khẩu, chọn **Đặt mật khẩu mới** và nhập hai lần. Hệ thống không hiển thị mật khẩu cũ. Bỏ chọn để giữ mật khẩu hiện tại. Sửa thông tin vẫn giữ nguyên trạng thái quyền. Nếu dữ liệu đã thay đổi, đóng cửa sổ và mở lại tài khoản để lấy thông tin mới nhất.

Chọn **Bạn · GitHub** để xem thông tin chủ trang và mở liên kết chỉnh sửa hồ sơ trên GitHub.

## Nhập và sao lưu

1. Đăng nhập bằng tài khoản quản trị được cấp quyền. Mở **Nhập Excel hoặc CSV** và chọn tệp XLSX nhiều tab hoặc CSV UTF-8 một buổi. Giới hạn 5 MB và 5.000 dòng dữ liệu mỗi tab. Dùng giá trị tĩnh, không nhập công thức.
2. Hàng đầu gồm `word` và `meaning_vi`. Dùng dấu `|` để ngăn các nghĩa. Có thể bổ sung `item_code`, `pos`, `definition_en`, `example`, `ipa` và `aliases_en`. Xem hai tab mẫu trong [tài liệu yêu cầu](docs/Phuong_an_WEB_Learn_English.md).
3. Kiểm tra lỗi, dòng trùng, cột nhận diện và chọn đích cho từng tab. Đổi **Tên buổi học** theo ý muốn. Nếu tên sheet trùng tên buổi, hãy kiểm tra kỹ đích cập nhật hoặc chọn **Tạo buổi mới** và đặt tên khác. Chọn **Đối chiếu**, xem nội dung thêm, sửa và loại bỏ rồi mới xác nhận. Mỗi lần lưu chỉ áp dụng cho một tab. Một tab lỗi không hoàn tác các tab đã lưu trước đó.
4. Buổi mới được khóa. Dùng **Xem và sửa** để xem thẻ, sửa từ. Bấm **Mở buổi** để công khai. Chọn **Thứ tự** để đặt vị trí.
5. Dùng **Xuất Excel** để lưu riêng bản sao từ vựng. Giữ nguyên `item_code` khi sửa hoặc đổi thứ tự dòng. Nếu để trống, mã sinh theo số dòng. Khi khôi phục, chọn đúng buổi đích, nhất là khi tên bị rút gọn theo giới hạn tên tab Excel. Kiểm tra lại thứ tự và trạng thái khóa riêng. Bản sao từ vựng không bao gồm quyền quản trị.

### Đổi tên và xóa buổi

Tìm buổi theo tên hoặc lọc theo trạng thái. Bấm biểu tượng bút chì để đổi tên. Khi nhập lại, tên và từ vựng được cập nhật cùng giao dịch. Nếu cần giữ bản sao, hãy xuất Excel trước khi xóa. Biểu tượng thùng rác mở hộp xác nhận. Chọn **Xóa vĩnh viễn** sẽ xóa buổi và toàn bộ từ thuộc buổi đó. Nếu buổi đã thay đổi sau lúc mở trang, tải lại danh sách để xem phiên bản mới trước khi tiếp tục.

## Kiểm thử

Chạy trên bản sao sạch chưa có `.env` hay biến `VITE_*` khi thử demo. Không xóa cấu hình thật.

```powershell
npm.cmd test
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run smoke
npm.cmd run integration
```

- Bộ kiểm thử Node.js chạy nghiệp vụ, xử lý Excel, Edge Function với API mô phỏng, các migration và phân quyền trên PGlite với `auth.uid()` giả lập.
- Smoke dùng Chromium trên 4173. Bộ kiểm thử tích hợp dùng 4174 và API giả lập, bao gồm ngắt mạng, khóa giữa bài, đồng hồ và quản trị.
- Các kiểm thử trên máy chưa xác minh OAuth hoặc chính sách đang chạy trên Supabase thật.

## Phát hành

`npm.cmd run login` trong terminal tương tác dùng các CLI chính thức để đăng nhập GitHub và Supabase khi cần. Không gửi mã xác thực hoặc khóa qua chat. Xác minh tài khoản và quyền công khai trước khi tạo kho GitHub. Chỉ dùng tổ chức Supabase Free đã kiểm tra và dự án mới dành riêng cho website này.

Sau khi liên kết CLI với đúng project, kiểm tra lịch sử migration, xem trước bằng `npx.cmd supabase db push --remote --dry-run --skip-vault` rồi áp dụng bằng `npx.cmd supabase db push --remote --skip-vault`. Không reset dữ liệu từ xa.

Đặt `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY` loại `sb_publishable_…` trong `.env.local` và GitHub Actions repository variables. Không đưa khóa riêng, mật khẩu hoặc thông tin xác thực vào Vite. Tạo GitHub OAuth App với callback do Supabase cung cấp. Cấu hình provider GitHub trong Supabase Auth, Site URL là URL Pages, thêm redirect chính xác đến `admin.html` trên Pages và máy phát triển. Chỉ cấp quyền trong `public.admin_users` sau khi xác minh danh tính GitHub và UUID Supabase của chủ tài khoản.

Bật Email và GitHub trong Supabase Auth. Đặt `is_super_admin` cho duy nhất chủ kho đã xác minh bằng kết nối cơ sở dữ liệu riêng. Chỉ chủ kho có phiên OAuth GitHub được gọi chức năng quản lý tài khoản. RPC `managed_accounts` chỉ dành cho vai trò máy chủ. Hàm kiểm tra dấu nhận diện do máy chủ đặt trong `app_metadata` và sử dụng `admin_users` làm nguồn quyền cho RLS.

Triển khai bằng `npx.cmd supabase functions deploy manage-admins --remote --use-api` sau migration. Giữ kiểm tra JWT và xác minh nguồn trang trong `supabase/functions/manage-admins/handler.js` khi đổi tên miền. Biến dịch vụ do Supabase cấp cho Edge Function. Trình duyệt gửi thông tin đăng nhập trực tiếp đến Supabase Auth qua HTTPS và gửi yêu cầu tạo tài khoản đến Edge Function qua HTTPS. Không lưu mật khẩu vào Pages hoặc bảng dữ liệu nội dung.

Workflow [Pages](.github/workflows/pages.yml) kiểm thử trước khi build với cấu hình thật, chỉ tải lên `dist` và chỉ triển khai nhánh `main`. Chọn nguồn GitHub Actions cho Pages. Sau khi triển khai, kiểm tra cả hai URL, truy vấn trực tiếp bằng khách và người đăng nhập thường, quyền quản trị, khóa buổi và hai phiên độc lập. Trạng thái triển khai hiện tại nằm trong [GitHub Actions](https://github.com/qbao020206-tech/learn-english/actions).
