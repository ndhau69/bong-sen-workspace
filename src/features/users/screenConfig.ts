import type { AppRole } from '@/types/database'

export type ScreenKey =
  | 'dashboard'
  | 'customers'
  | 'tax_reports'
  | 'cks_reconciliation'
  | 'cases'
  | 'finance'
  | 'other_debt'
  | 'viettel_post'
  | 'company_english_name'
  | 'business_line_advisor'
  | 'aqh_contract'
  | 'address_converter'
  | 'documents'
  | 'reports'
  | 'settings'
  | 'user_access'

export interface ScreenDefinition {
  key: ScreenKey
  label: string
  path: string
  description: string
}

export const APP_SCREENS: ScreenDefinition[] = [
  { key: 'dashboard', label: 'Dashboard', path: '/', description: 'Tổng quan chỉ số & biểu đồ thống kê' },
  {
    key: 'tax_reports',
    label: 'Báo cáo Thuế - BCTC',
    path: '/tax-reports',
    description: 'Tracking tiến độ báo cáo Thuế hàng quý & BCTC cho khách hàng đang hoạt động'
  },
  { key: 'cases', label: 'Hồ sơ dịch vụ', path: '/cases', description: 'Danh sách & chi tiết hồ sơ dịch vụ' },
  { key: 'finance', label: 'Công nợ DVKT', path: '/finance', description: 'Theo dõi danh sách khách hàng & công nợ DVKT' },
  {
    key: 'other_debt',
    label: 'Công nợ DV KHÁC',
    path: '/other-debt',
    description: 'Theo dõi công nợ trung gian (Giá TG) theo Người gửi từ Hồ sơ dịch vụ'
  },
  {
    key: 'cks_reconciliation',
    label: 'Đối soát CKS - HĐĐT',
    path: '/cks-reconciliation',
    description: 'Theo dõi và đối soát thanh toán Chữ ký số & Hóa đơn điện tử'
  },
  { key: 'customers', label: 'Khách hàng', path: '/customers', description: 'Quản lý khách hàng (CRM)' },
  { key: 'documents', label: 'Tài liệu', path: '/documents', description: 'Kho lưu trữ tài liệu & chứng từ' },
  { key: 'reports', label: 'Báo cáo', path: '/reports', description: 'Báo cáo tổng hợp & xuất Excel' },
  {
    key: 'viettel_post',
    label: 'Công cụ → Tạo đơn Viettel Post',
    path: '/viettel-post',
    description: 'Tạo đơn nhanh & quản lý lịch sử vận đơn Viettel Post'
  },
  {
    key: 'company_english_name',
    label: 'Công cụ → Tên Tiếng Anh công ty',
    path: '/company-english-name',
    description: 'Chuyển đổi tên công ty tiếng Việt sang tiếng Anh & tên viết tắt'
  },
  {
    key: 'business_line_advisor',
    label: 'Công cụ → Tư vấn ngành nghề',
    path: '/business-line-advisor',
    description: 'Tư vấn mã ngành nghề cấp 4 chuẩn VSIC 2025, xuất hình ảnh & Excel'
  },
  {
    key: 'aqh_contract',
    label: 'Công cụ → Tạo hợp đồng Anh Quang Huy',
    path: '/aqh-contract',
    description: 'Tạo hợp đồng vận chuyển Chạy / Thuê cho Anh Quang Huy, xuất Word & PDF chuẩn NĐ 30'
  },
  {
    key: 'address_converter',
    label: 'Công cụ → Chuyển đổi địa chỉ 3 cấp → 2 cấp',
    path: '/address-converter',
    description: 'Tra cứu & chuyển đổi địa chỉ hành chính cũ 3 cấp sang địa chỉ mới 2 cấp qua API công khai'
  },
  { key: 'settings', label: 'Cấu hình hệ thống', path: '/settings', description: 'Danh mục dịch vụ, quy trình, Audit Log, Google Sheets' },
  { key: 'user_access', label: 'Người dùng & Phân quyền', path: '/user-access', description: 'Tạo người dùng, vai trò và phân quyền màn hình Show/Hide' }
]

export const DEFAULT_ROLE_VISIBILITY: Record<AppRole, Record<ScreenKey, boolean>> = {
  admin: {
    dashboard: true,
    customers: true,
    tax_reports: true,
    cks_reconciliation: true,
    cases: true,
    finance: true,
    other_debt: true,
    viettel_post: true,
    company_english_name: true,
    business_line_advisor: true,
    aqh_contract: true,
    address_converter: true,
    documents: true,
    reports: true,
    settings: true,
    user_access: true
  },
  manager: {
    dashboard: true,
    customers: true,
    tax_reports: true,
    cks_reconciliation: true,
    cases: true,
    finance: true,
    other_debt: true,
    viettel_post: true,
    company_english_name: true,
    business_line_advisor: true,
    aqh_contract: true,
    address_converter: true,
    documents: true,
    reports: true,
    settings: true,
    user_access: false
  },
  staff: {
    dashboard: true,
    customers: true,
    tax_reports: true,
    cks_reconciliation: true,
    cases: true,
    finance: false,
    other_debt: false,
    viettel_post: true,
    company_english_name: true,
    business_line_advisor: true,
    aqh_contract: true,
    address_converter: true,
    documents: true,
    reports: true,
    settings: false,
    user_access: false
  },
  accountant: {
    dashboard: true,
    customers: true,
    tax_reports: true,
    cks_reconciliation: true,
    cases: true,
    finance: true,
    other_debt: true,
    viettel_post: true,
    company_english_name: true,
    business_line_advisor: true,
    aqh_contract: true,
    address_converter: true,
    documents: true,
    reports: true,
    settings: false,
    user_access: false
  }
}
