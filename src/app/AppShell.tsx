import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Users,
  FileCheck2,
  ReceiptText,
  Briefcase,
  Wallet,
  HandCoins,
  Files,
  BarChart3,
  Settings,
  ShieldCheck,
  Search,
  Menu,
  X,
  LogOut,
  KeyRound,
  WifiOff,
  ChevronDown,
  ChevronRight,
  Wrench,
  Truck,
  Languages,
  Moon,
  Sun
} from 'lucide-react'
import { useAuth } from '@/features/auth/AuthContext'
import { useTheme } from '@/features/theme/ThemeContext'
import { useScreenPermissions } from '@/features/users/useScreenPermissions'
import type { ScreenKey } from '@/features/users/screenConfig'
import { Permissions } from '@/lib/permissions'
import { ROLE_SHORT_LABELS } from '@/lib/formatters'
import { NotificationBell } from '@/features/notifications/NotificationBell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

interface NavItem {
  key: ScreenKey | 'tools'
  to: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  visible: boolean
  isGroupOnly?: boolean
  children?: NavItem[]
}

export function AppShell() {
  const { profile, signOut } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const { isScreenVisible } = useScreenPermissions()
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [toolsExpanded, setToolsExpanded] = useState(false)
  const [settingsExpanded, setSettingsExpanded] = useState(false)
  const [globalSearch, setGlobalSearch] = useState('')
  const [isOnline, setIsOnline] = useState(() => navigator.onLine)
  const [pwdDialogOpen, setPwdDialogOpen] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [savingPwd, setSavingPwd] = useState(false)

  useEffect(() => {
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  useEffect(() => {
    if (
      location.pathname.startsWith('/viettel-post') ||
      location.pathname.startsWith('/company-english-name')
    ) {
      setToolsExpanded(true)
    }
    if (location.pathname.startsWith('/user-access')) {
      setSettingsExpanded(true)
    }
  }, [location.pathname])

  const vtpChild: NavItem = {
    key: 'viettel_post',
    to: '/viettel-post',
    label: 'Tạo đơn Viettel Post',
    icon: Truck,
    visible: isScreenVisible('viettel_post')
  }

  const companyEnglishChild: NavItem = {
    key: 'company_english_name',
    to: '/company-english-name',
    label: 'Tên Tiếng Anh công ty',
    icon: Languages,
    visible: isScreenVisible('company_english_name')
  }

  const userAccessChild: NavItem = {
    key: 'user_access',
    to: '/user-access',
    label: 'Người dùng & Phân quyền',
    icon: ShieldCheck,
    visible: profile?.role === 'admin' && isScreenVisible('user_access')
  }

  const toolsChildren = [vtpChild, companyEnglishChild].filter((item) => item.visible)

  const allNavItems: NavItem[] = [
    { key: 'dashboard', to: '/', label: 'Dashboard', icon: LayoutDashboard, visible: isScreenVisible('dashboard') },
    { key: 'tax_reports', to: '/tax-reports', label: 'Báo cáo Thuế - BCTC', icon: FileCheck2, visible: isScreenVisible('tax_reports') },
    { key: 'cases', to: '/cases', label: 'Hồ sơ dịch vụ', icon: Briefcase, visible: isScreenVisible('cases') },
    {
      key: 'finance',
      to: '/finance',
      label: 'Công nợ DVKT',
      icon: Wallet,
      visible: Permissions.canViewFinance(profile?.role) && isScreenVisible('finance')
    },
    {
      key: 'other_debt',
      to: '/other-debt',
      label: 'Công nợ DV KHÁC',
      icon: HandCoins,
      visible: Permissions.canViewFinance(profile?.role) && isScreenVisible('other_debt')
    },
    { key: 'cks_reconciliation', to: '/cks-reconciliation', label: 'Đối soát CKS - HĐĐT', icon: ReceiptText, visible: isScreenVisible('cks_reconciliation') },
    { key: 'customers', to: '/customers', label: 'Khách hàng', icon: Users, visible: isScreenVisible('customers') },
    { key: 'documents', to: '/documents', label: 'Tài liệu', icon: Files, visible: isScreenVisible('documents') },
    { key: 'reports', to: '/reports', label: 'Báo cáo', icon: BarChart3, visible: isScreenVisible('reports') },
    {
      key: 'tools',
      to: toolsChildren[0]?.to || '/viettel-post',
      label: 'Công cụ',
      icon: Wrench,
      isGroupOnly: true,
      visible: toolsChildren.length > 0,
      children: toolsChildren.length > 0 ? toolsChildren : undefined
    },
    {
      key: 'settings',
      to: '/settings',
      label: 'Cấu hình hệ thống',
      icon: Settings,
      visible: isScreenVisible('settings') || userAccessChild.visible,
      children: userAccessChild.visible ? [userAccessChild] : undefined
    }
  ]
  const navItems = allNavItems.filter((item) => item.visible)

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!globalSearch.trim()) return
    navigate(`/cases?q=${encodeURIComponent(globalSearch.trim())}`)
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < 6) {
      toast.error('Mật khẩu mới tối thiểu 6 ký tự')
      return
    }
    setSavingPwd(true)
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    setSavingPwd(false)
    if (error) {
      toast.error(error.message)
      return
    }
    toast.success('Đã đổi mật khẩu thành công')
    setNewPassword('')
    setPwdDialogOpen(false)
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <NavLink
        to="/"
        onClick={() => setMobileOpen(false)}
        className="flex items-center gap-2.5 px-4 py-3.5 border-b border-slate-100 hover:bg-slate-50/80 transition-colors cursor-pointer"
        title="Quay về Dashboard"
      >
        <img
          src={`${import.meta.env.BASE_URL}logo.png`}
          alt="Bông Sen Accounting"
          className="h-8 w-auto shrink-0 object-contain dark:bg-white/95 dark:px-2 dark:py-0.5 dark:rounded-md"
        />
        <span className="border-l border-slate-200 pl-2 text-[10px] font-semibold tracking-[0.12em] text-primary uppercase whitespace-nowrap">
          WORKSPACE
        </span>
      </NavLink>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon
          const hasChildren = Boolean(item.children && item.children.length > 0)
          if (hasChildren) {
            const isChildActive = item.children!.some((c) => location.pathname.startsWith(c.to))
            const isExpanded = item.key === 'tools' ? toolsExpanded : settingsExpanded
            const toggleExpanded = () =>
              item.key === 'tools'
                ? setToolsExpanded((v) => !v)
                : setSettingsExpanded((v) => !v)
            const hasOwnScreen = !item.isGroupOnly && isScreenVisible(item.key as ScreenKey)

            return (
              <div key={item.key} className="space-y-1">
                <div className="flex items-center gap-1">
                  {hasOwnScreen ? (
                    <NavLink
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex-1 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors min-w-0',
                          isActive || isChildActive
                            ? 'bg-blue-50/70 text-primary'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  ) : (
                    <button
                      type="button"
                      onClick={toggleExpanded}
                      className={cn(
                        'flex-1 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors min-w-0',
                        isChildActive
                          ? 'bg-blue-50/70 text-primary'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={toggleExpanded}
                    className="p-1.5 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    aria-label={`Mở rộng menu con ${item.label}`}
                  >
                    {isExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {isExpanded && (
                  <div className="ml-4 pl-2.5 border-l border-slate-200 space-y-1">
                    {item.children!.map((child) => {
                      const ChildIcon = child.icon
                      return (
                        <NavLink
                          key={child.to}
                          to={child.to}
                          onClick={() => setMobileOpen(false)}
                          className={({ isActive }) =>
                            cn(
                              'flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
                              isActive
                                ? 'bg-blue-50 text-primary'
                                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                            )
                          }
                        >
                          <ChildIcon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{child.label}</span>
                        </NavLink>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          }

          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-blue-50 text-primary'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          )
        })}
      </nav>

      <div className="border-t border-slate-100 p-3 space-y-2">
        <div className="rounded-lg bg-slate-50 px-3 py-2">
          <div className="text-xs font-semibold text-slate-900 truncate">{profile?.full_name}</div>
          <div className="text-[11px] text-slate-500 truncate">
            {profile?.role ? ROLE_SHORT_LABELS[profile.role] : ''} • {profile?.employee_code || 'NV'}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0 text-slate-600 hover:text-slate-900"
            onClick={toggleTheme}
            title={isDark ? 'Chuyển sang chế độ Sáng (Light Mode)' : 'Chuyển sang chế độ Tối (Dark Mode)'}
            aria-label={isDark ? 'Chuyển sang chế độ Sáng' : 'Chuyển sang chế độ Tối'}
          >
            {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="flex-1 justify-center gap-1 px-1.5 text-xs text-slate-600 whitespace-nowrap"
            onClick={() => setPwdDialogOpen(true)}
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0" />
            Đổi MK
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="flex-1 justify-center gap-1 px-1.5 text-xs text-red-600 hover:text-red-700 hover:bg-red-50 whitespace-nowrap"
            onClick={() => signOut()}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            Đăng xuất
          </Button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-[80vw] h-full z-10">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 rounded-md p-1 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {!isOnline && (
          <div className="bg-amber-600 text-white px-4 py-1.5 text-xs flex items-center justify-center gap-2">
            <WifiOff className="h-3.5 w-3.5" />
            <span>Bạn đang ngoại tuyến (Offline). Dữ liệu nhạy cảm chỉ đồng bộ khi có Internet.</span>
          </div>
        )}

        {/* Topbar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden shrink-0"
              onClick={() => setMobileOpen(true)}
              aria-label="Mở menu"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <form onSubmit={handleSearchSubmit} className="relative w-full max-w-md hidden sm:block">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Tìm nhanh mã hồ sơ, tên khách hàng, MST..."
                className="pl-9 bg-slate-50 border-slate-200 focus:bg-white"
              />
            </form>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <NotificationBell />
            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="h-8 w-8 rounded-full bg-blue-100 text-primary font-semibold text-xs flex items-center justify-center">
                {profile?.full_name?.charAt(0).toUpperCase() || 'U'}
              </div>
              <div className="text-right">
                <div className="text-xs font-semibold text-slate-800 leading-tight">{profile?.full_name}</div>
                <div className="text-[10px] text-slate-500 leading-tight">
                  {profile?.role ? ROLE_SHORT_LABELS[profile.role] : ''}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 lg:p-6 pb-20 lg:pb-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>

        {/* Mobile Bottom Nav (4 lối tắt chính + Menu) */}
        <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 lg:hidden grid grid-cols-5 h-14 pb-[env(safe-area-inset-bottom)]">
          {[
            { key: 'dashboard' as ScreenKey, to: '/', label: 'Tổng quan', icon: LayoutDashboard },
            { key: 'tax_reports' as ScreenKey, to: '/tax-reports', label: 'BCT - BCTC', icon: FileCheck2 },
            { key: 'cases' as ScreenKey, to: '/cases', label: 'Hồ sơ', icon: Briefcase },
            { key: 'customers' as ScreenKey, to: '/customers', label: 'Khách hàng', icon: Users }
          ]
            .filter((item) => isScreenVisible(item.key))
            .map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium',
                    isActive ? 'text-primary' : 'text-slate-500'
                  )
                }
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-slate-500"
          >
            <Menu className="h-4 w-4" />
            <span>Thêm</span>
          </button>
        </nav>
      </div>

      {/* Dialog Đổi mật khẩu */}
      <Dialog open={pwdDialogOpen} onOpenChange={setPwdDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Đổi mật khẩu</DialogTitle>
            <DialogDescription>Nhập mật khẩu mới cho tài khoản của bạn (tối thiểu 6 ký tự).</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-pwd">Mật khẩu mới</Label>
              <Input
                id="new-pwd"
                type="password"
                minLength={6}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPwdDialogOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={savingPwd}>
                {savingPwd ? 'Đang lưu...' : 'Cập nhật mật khẩu'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
