# Bông Sen Workspace — Quy tắc Dự án (Workspace Rules)

## 1. Quy tắc Layout & Header cố định cho mọi màn hình có bảng dữ liệu
Khi tạo mới hoặc chỉnh sửa bất kỳ màn hình danh sách / bảng dữ liệu nào trong `src/features/**`:

1. **Cố định phần Header (Topbar + Tiêu đề + Nút thao tác + KPI + Bộ lọc + CardHeader + Tiêu đề cột) khi cuộn bảng:**
   - Container gốc của màn hình bảng chính dùng:
     `className="flex flex-col gap-2 lg:h-[calc(100vh-6.5rem)] lg:overflow-hidden"`
     *(Với màn hình nhiều khu vực dài phía trên như form + bảng lịch sử hoặc cây thư mục + bảng, giữ cuộn trang tự nhiên nhưng phần `<CardContent>` chứa bảng đặt `max-h-[60vh]`–`max-h-[70vh] overflow-auto`.)*
   - Toàn bộ các khối phía trên bảng (hàng Tiêu đề + nút thao tác, lưới thẻ KPI, thanh bộ lọc) đều gắn `shrink-0`.
   - `<Card>` bao bảng dùng:
     `className="flex flex-col flex-1 min-h-0 overflow-hidden"`
   - `<CardHeader>` của bảng dùng:
     `className="shrink-0 space-y-0 py-1.5 px-3 border-b border-slate-200 ..."`
   - `<CardContent>` bọc `<table>` dùng:
     `className="p-0 max-h-[70vh] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto"`
   - Thanh phân trang (`Trang X / Y`) hoặc thanh tổng kết đáy bảng đặt **bên ngoài** `<CardContent>`, ở đáy `<Card>` với `shrink-0`.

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

## 3. Quy tắc chung khác
- Hỗ trợ đồng bộ **Light Mode / Dark Mode** (`.dark` CSS rules trong `src/index.css` và `ThemeContext`).
- Mọi thao tác **xóa khách hàng (CRM)** chỉ cho phép 2 tài khoản `hau.nguyen` và `nhi.pham` (cả Frontend lẫn Supabase RPC/Trigger).
- Khi chạy lệnh trên Windows PowerShell: dùng `;` thay cho `&&`, dùng `npm.cmd` / `npx.cmd`.
