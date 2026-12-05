import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, FileText, Languages, MapPin, Truck, Wrench } from 'lucide-react'
import { useScreenPermissions } from '@/features/users/useScreenPermissions'
import type { ScreenKey } from '@/features/users/screenConfig'

interface ToolCardItem {
  key: ScreenKey
  to: string
  title: string
  description: string
  icon: React.ComponentType<{ className?: string }>
  iconBg: string
  iconColor: string
  hoverBorder: string
}

const TOOL_CARDS: ToolCardItem[] = [
  {
    key: 'viettel_post',
    to: '/viettel-post',
    title: 'Tạo đơn Viettel Post',
    description: 'Tạo vận đơn nhanh, tra cứu lịch sử gửi hàng và mở link đơn hàng trực tiếp trên Viettel Post.',
    icon: Truck,
    iconBg: 'bg-rose-50 dark:bg-rose-950/50',
    iconColor: 'text-rose-600 dark:text-rose-400',
    hoverBorder: 'hover:border-rose-300 dark:hover:border-rose-700',
  },
  {
    key: 'company_english_name',
    to: '/company-english-name',
    title: 'Tư vấn tên công ty Tiếng Anh',
    description: 'Chuyển đổi tên doanh nghiệp tiếng Việt sang tiếng Anh chuẩn đăng ký kinh doanh và tên viết tắt.',
    icon: Languages,
    iconBg: 'bg-blue-50 dark:bg-blue-950/50',
    iconColor: 'text-blue-600 dark:text-blue-400',
    hoverBorder: 'hover:border-blue-300 dark:hover:border-blue-700',
  },
  {
    key: 'business_line_advisor',
    to: '/business-line-advisor',
    title: 'Tư vấn ngành nghề',
    description: 'Tư vấn mã ngành cấp 4 chuẩn VSIC 2025 (495 mã, 0 token), xem dạng hình ảnh PNG và xuất file Excel.',
    icon: BookOpen,
    iconBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
    hoverBorder: 'hover:border-emerald-300 dark:hover:border-emerald-700',
  },
  {
    key: 'aqh_contract',
    to: '/aqh-contract',
    title: 'Tạo hợp đồng Anh Quang Huy',
    description: 'Nhập thông tin khách hàng để tạo nhanh Hợp đồng Chạy / Thuê và xuất Word (.docx) hoặc PDF chuẩn NĐ 30.',
    icon: FileText,
    iconBg: 'bg-amber-50 dark:bg-amber-950/50',
    iconColor: 'text-amber-600 dark:text-amber-400',
    hoverBorder: 'hover:border-amber-300 dark:hover:border-amber-700',
  },
  {
    key: 'address_converter',
    to: '/address-converter',
    title: 'Chuyển đổi địa chỉ 3 cấp → 2 cấp',
    description: 'Chọn địa chỉ cũ (Tỉnh – Huyện – Xã) để tra cứu nhanh địa chỉ mới 2 cấp (Tỉnh – Xã) dạng nối chuỗi.',
    icon: MapPin,
    iconBg: 'bg-teal-50 dark:bg-teal-950/50',
    iconColor: 'text-teal-600 dark:text-teal-400',
    hoverBorder: 'hover:border-teal-300 dark:hover:border-teal-700',
  },
]

export function ToolsHubPage() {
  const { isScreenVisible } = useScreenPermissions()
  const visibleTools = TOOL_CARDS.filter((tool) => isScreenVisible(tool.key))

  const isCompact = visibleTools.length >= 4

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          <Wrench className="h-5 w-5 text-primary" />
          Công cụ hỗ trợ
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Chọn chức năng cần sử dụng bên dưới.
        </p>
      </div>

      {visibleTools.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
          Tài khoản của bạn chưa được cấp quyền sử dụng công cụ nào.
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 ${
            isCompact
              ? 'gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
              : 'gap-5 sm:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {visibleTools.map((tool) => {
            const Icon = tool.icon
            return (
              <Link
                key={tool.key}
                to={tool.to}
                className={`group flex flex-col justify-between rounded-xl border border-slate-200 bg-white shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 ${
                  isCompact ? 'p-4' : 'p-6'
                } ${tool.hoverBorder}`}
              >
                <div>
                  <div
                    className={`inline-flex items-center justify-center rounded-xl ${
                      isCompact ? 'mb-3 h-10 w-10' : 'mb-4 h-12 w-12'
                    } ${tool.iconBg} ${tool.iconColor}`}
                  >
                    <Icon className={isCompact ? 'h-5 w-5' : 'h-6 w-6'} />
                  </div>
                  <h2
                    className={`font-semibold text-slate-900 group-hover:text-primary dark:text-slate-100 ${
                      isCompact ? 'text-sm' : 'text-base'
                    }`}
                  >
                    {tool.title}
                  </h2>
                  <p
                    className={`leading-relaxed text-slate-500 dark:text-slate-400 ${
                      isCompact ? 'mt-1.5 text-xs' : 'mt-2 text-sm'
                    }`}
                  >
                    {tool.description}
                  </p>
                </div>

                <div
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold text-primary ${
                    isCompact ? 'mt-4' : 'mt-5'
                  }`}
                >
                  <span>Mở chức năng</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
