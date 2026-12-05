# Bông Sen Workspace — Quy tắc Dự án (Workspace Rules)

## 1. Quy tắc Layout & Header cố định cho mọi màn hình có bảng dữ liệu
Khi tạo mới hoặc chỉnh sửa bất kỳ màn hình danh sách / bảng dữ liệu nào trong `src/features/**`:

1. **Cố định & tối ưu gọn tối đa phần Header (Tiêu đề + Nút thao tác + KPI + Pill + Bộ lọc + CardHeader + Tiêu đề cột) để tăng diện tích hiển thị dòng dữ liệu bên dưới:**
   - Container gốc của màn hình bảng chính dùng:
     `className="flex flex-col gap-1.5 lg:-mt-3 lg:h-[calc(100vh-4.75rem)] lg:overflow-hidden"`
     *(Với màn hình nhiều khu vực dài phía trên như form + bảng lịch sử hoặc cây thư mục + bảng, giữ cuộn trang tự nhiên nhưng phần `<CardContent>` chứa bảng đặt `max-h-[60vh]`–`max-h-[75vh] overflow-auto`.)*
   - Hàng tiêu đề & nút thao tác: gom gọn trên 1 hàng (`items-center`), tiêu đề `text-base font-bold leading-none`, **không** để dòng mô tả phụ dài chiếm chỗ bên dưới tiêu đề, nút thao tác dùng `h-7 px-2.5 text-xs`.
   - Thẻ KPI tổng hợp: trình bày **1 dòng ngang inline** (`px-2.5 py-1.5`, nhãn và giá trị đặt cùng hàng, icon `h-4 w-4`) thay vì xếp 2 tầng cao.
   - Thanh pill trạng thái nhanh: `px-2 py-1 gap-1`, từng pill dùng `px-2.5 py-0.5 text-[11px]`; **số đếm `(count)` trong pill để chữ thường (`font-normal`), không in đậm (`font-bold`)**.
   - Thanh bộ lọc: `px-2 py-1 gap-1`, **ô tìm kiếm đặt cố định độ rộng `w-full sm:w-[270px] shrink-0`** (không dùng `flex-1` kéo giãn quá dài) đồng nhất trên mọi màn hình; **bỏ chữ `"Tất cả "` ở nhãn `allLabel`** (dùng nhãn ngắn như `Năm`, `Tháng`, `Loại DV`, `Trạng thái`, `TTTT`, `Người gửi`, `PIC`...) để toàn bộ bộ lọc hiển thị đầy đủ trên 1 hàng ở mức zoom 100%.
   - Toàn bộ các khối phía trên bảng đều gắn `shrink-0`.
   - `<Card>` bao bảng dùng:
     `className="flex flex-col flex-1 min-h-0 overflow-hidden"`
   - `<CardHeader>` của bảng dùng:
     `className="shrink-0 space-y-0 py-1 px-2.5 border-b border-slate-200 ..."` — ô chọn số dòng hiển thị (`25 dòng`, `50 dòng`, `100 dòng`, `Tất cả`) đặt rộng tối thiểu `w-[104px] whitespace-nowrap` để không bị cắt chữ `25...`.
   - `<CardContent>` bọc `<table>` dùng:
     `className="p-0 max-h-[75vh] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto"` và `<th>` dùng `py-1`.
   - Thanh phân trang (`Trang X / Y`) hoặc thanh tổng kết đáy bảng đặt **bên ngoài** `<CardContent>`, ở đáy `<Card>` với `shrink-0 px-3 py-1 text-[11px]` (nút phân trang `h-6 w-6 p-0`).

2. **Bắt buộc cho `<table>` Sticky Header (tránh lỗi Chromium bị lọt nội dung `<tbody>` lên trên `<thead>`):**
   - Dùng `border-separate border-spacing-0` trên `<table>` (**không** dùng `border-collapse`).
   - Đặt `sticky top-0 z-20 bg-slate-50 border-b border-slate-200` trực tiếp lên **từng thẻ `<th>`** (không đặt `sticky` lên `<thead>`).
   - Nếu `<th>` dùng nền nhấn (như cột highlight), dùng màu đặc không trong suốt (VD: `bg-blue-50`, tránh `bg-blue-50/50`) để không nhìn xuyên chữ khi cuộn ở cả Light Mode và Dark Mode.
   - Nếu bảng có 2 hàng `<thead>` (`rowSpan={2}`), cố định chiều cao hàng 1 (VD: `h-6`) và đặt `top-6` cho các `<th>` ở hàng 2.
   - Trên `<tbody>`, dùng `[&>tr>td]:border-b [&>tr>td]:border-slate-100 dark:[&>tr>td]:border-slate-800 [&>tr:last-child>td]:border-b-0` thay cho `divide-y` (vì `border-separate` không vẽ border trên `<tr>`).

## 2. Quy tắc Bộ lọc Multi-Choice cho mọi thanh lọc dữ liệu
Khi tạo mới hoặc chỉnh sửa bất kỳ bộ lọc danh sách / bảng dữ liệu nào:
- **Mặc định dùng Multi-choice (`MultiSelectFilter` tại `src/components/common/MultiSelectFilter.tsx`)** cho toàn bộ các dropdown lọc giá trị (Năm, Tháng, Loại dịch vụ, Trạng thái, TTTT, Người gửi, PIC, Khách hàng, Thư mục, Nhân viên, Công nợ, ...).
- Quy ước state: dùng mảng `string[]` (`[]` = "Tất cả", không lọc; có phần tử = lọc khớp bất kỳ giá trị nào trong mảng).
- Chỉ giữ Single-select cho các control không phải bộ lọc nhiều giá trị như: Sắp xếp (`sortMode`), Số dòng/trang (`pageSize`), chọn Năm bảng kỳ (`selectedYear` ở Công nợ DVKT / Dashboard), chọn cột thống kê (`summaryColumnKey` ở BCT), hoặc ô sửa dữ liệu inline trong bảng.
- Card chứa thanh bộ lọc phải gắn `relative z-30` để dropdown `z-50` nổi phía trên header bảng `z-20` mà không bị che.
- Nếu màn hình có thêm thanh pill đếm nhanh trạng thái bên trên (như Hồ sơ dịch vụ, BCT), click các pill phải đồng bộ 2 chiều với mảng state multi-choice của bộ lọc.

## 3. Quy tắc sắp xếp & đánh số thứ tự Khách hàng (CRM) và Báo cáo Thuế (BCT)
- Danh sách khách hàng (`public.customers`) luôn được tự động sắp xếp & đánh lại `sheet_no` (`1..N`) bởi hàm/trigger `resequence_customers_by_priority` (`0028_customers_auto_sort_renumber.sql`) theo thứ tự ưu tiên:
  1. **Đang hoạt động** & **`PIC = Nhi`** (ưu tiên đầu danh sách).
  2. **Đang hoạt động** & **các PIC khác** (gom nhóm theo tên PIC tăng dần; chưa gán PIC ở cuối nhóm đang hoạt động).
  3. **Tất cả doanh nghiệp Ngưng hoạt động** (hoặc không ở trạng thái `Đang hoạt động`) đưa xuống cuối danh sách.
- Khi thêm mới, xóa hoặc sửa `PIC` / `Trạng thái hoạt động`, `sheet_no` tự động nhảy và đánh lại chuẩn `1..N`; màn hình **Báo cáo Thuế - BCTC** tự động lấy và sắp xếp đúng theo `sheet_no` của danh sách Khách hàng.
- Cột **MST (`tax_code`)** ở cả **Khách hàng** và **Báo cáo Thuế - BCTC** luôn có nút icon **Copy** nhỏ đi kèm để sao chép nhanh.

## 4. Quy tắc chung khác
- Hỗ trợ đồng bộ **Light Mode / Dark Mode** (`.dark` CSS rules trong `src/index.css` và `ThemeContext`).
- Mọi thao tác **xóa khách hàng (CRM)** chỉ cho phép 2 tài khoản `hau.nguyen` và `nhi.pham` (cả Frontend lẫn Supabase RPC/Trigger).
- Khi chạy lệnh trên Windows PowerShell: dùng `;` thay cho `&&`, dùng `npm.cmd` / `npx.cmd`.
