import { useMemo, useState } from 'react'
import {
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Table2,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { VSIC_2025_LEVEL4, type Vsic2025Item } from '@/data/vsic2025'
import {
  adviseBusinessLines,
  exportBusinessLinesToExcel,
  generateComparisonNotes,
  OFFICIAL_REFERENCE_LINKS,
  renderBusinessLinesToPngDataUrl,
  searchVsic2025,
  type AdvisedBusinessLine,
} from './businessLineAdvisor'

const QUICK_EXAMPLES = [
  'nông sản, rau củ quả hoa tươi, trái cây',
  'quán cà phê, trà sữa, nhà hàng ăn uống',
  'xây dựng nhà ở, thi công nội thất, kiến trúc',
  'lập trình phần mềm, website, quảng cáo marketing',
  'vận tải hàng hóa, logistics, kho bãi, xuất nhập khẩu',
  'thời trang quần áo, mỹ phẩm, bán hàng online TMĐT',
]

export function BusinessLineAdvisorPage() {
  const [freetext, setFreetext] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [results, setResults] = useState<AdvisedBusinessLine[]>([])
  const [matchedBundles, setMatchedBundles] = useState<string[]>([])
  const [hasAdvised, setHasAdvised] = useState(false)
  const [viewMode, setViewMode] = useState<'image' | 'edit'>('image')
  const [manualQuery, setManualQuery] = useState('')

  const activeItems = useMemo(() => results.filter((r) => r.selected), [results])

  const comparisonNotes = useMemo(() => generateComparisonNotes(results), [results])

  const pngDataUrl = useMemo(() => {
    if (activeItems.length === 0) return ''
    return renderBusinessLinesToPngDataUrl(results, comparisonNotes, companyName)
  }, [results, activeItems.length, comparisonNotes, companyName])

  const manualCandidates = useMemo(() => {
    const q = manualQuery.trim()
    if (!q) return []
    const existing = new Set(results.map((r) => r.code))
    return searchVsic2025(q, 12).filter((item) => !existing.has(item.code))
  }, [manualQuery, results])

  const handleAdvise = (overrideText?: string) => {
    const text = (overrideText ?? freetext).trim()
    if (!text) {
      toast.warning('Vui lòng nhập mô tả ngành nghề cần tư vấn.')
      return
    }
    const { items, matchedBundles: bundles } = adviseBusinessLines(text)
    setResults(items)
    setMatchedBundles(bundles)
    setHasAdvised(true)
    setViewMode('image')
    if (items.length === 0) {
      toast.info('Chưa tìm thấy mã khớp trực tiếp. Bạn có thể tìm và thêm thủ công bên dưới.')
    } else {
      toast.success(`Đã tư vấn ${items.length} mã ngành cấp 4 chuẩn VSIC 2025`)
    }
  }

  const handleReset = () => {
    setFreetext('')
    setCompanyName('')
    setResults([])
    setMatchedBundles([])
    setHasAdvised(false)
    setManualQuery('')
  }

  const handleToggleSelect = (code: string) => {
    setResults((prev) => {
      const next = prev.map((item) =>
        item.code === code ? { ...item, selected: !item.selected } : item
      )
      // Ensure primary stays on a selected item
      const active = next.filter((i) => i.selected)
      if (active.length > 0 && !active.some((i) => i.isPrimary)) {
        const firstCode = active[0].code
        return next.map((i) => ({ ...i, isPrimary: i.code === firstCode }))
      }
      return next
    })
  }

  const handleSetPrimary = (code: string) => {
    setResults((prev) =>
      prev.map((item) => ({
        ...item,
        selected: item.code === code ? true : item.selected,
        isPrimary: item.code === code,
      }))
    )
  }

  const handleRemove = (code: string) => {
    setResults((prev) => {
      const next = prev.filter((item) => item.code !== code)
      const active = next.filter((i) => i.selected)
      if (active.length > 0 && !active.some((i) => i.isPrimary)) {
        const firstCode = active[0].code
        return next.map((i) => ({ ...i, isPrimary: i.code === firstCode }))
      }
      return next
    })
  }

  const handleAddManual = (item: Vsic2025Item) => {
    setResults((prev) => {
      if (prev.some((r) => r.code === item.code)) return prev
      const shouldBePrimary = !prev.some((r) => r.selected && r.isPrimary)
      return [
        ...prev,
        {
          code: item.code,
          name: item.name,
          level1: item.level1,
          isPrimary: shouldBePrimary,
          selected: true,
          reason: 'Thêm thủ công từ danh mục VSIC 2025',
          score: 100,
          changeNote: item.changeNote,
          children: item.children,
        },
      ]
    })
    setHasAdvised(true)
    setManualQuery('')
    toast.success(`Đã thêm mã ${item.code} — ${item.name}`)
  }

  const handleExportExcel = () => {
    if (activeItems.length === 0) {
      toast.warning('Chưa có mã ngành nào được chọn để xuất Excel.')
      return
    }
    exportBusinessLinesToExcel(results, comparisonNotes, companyName)
    toast.success(`Đã xuất Excel ${activeItems.length} mã ngành chuẩn VSIC 2025`)
  }

  const handleDownloadPng = () => {
    if (!pngDataUrl) return
    const a = document.createElement('a')
    a.href = pngDataUrl
    const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    a.download = `Tu_van_nganh_nghe_VSIC2025_${dateTag}.png`
    a.click()
    toast.success('Đã tải xuống hình ảnh danh mục ngành nghề (PNG)')
  }

  const handleCopyPng = async () => {
    if (!pngDataUrl) return
    try {
      const res = await fetch(pngDataUrl)
      const blob = await res.blob()
      if (navigator.clipboard && 'write' in navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
        toast.success('Đã copy hình ảnh vào clipboard — dán thẳng vào Zalo / Facebook!')
        return
      }
      handleDownloadPng()
    } catch {
      handleDownloadPng()
    }
  }

  const handleCopyText = async () => {
    if (activeItems.length === 0) return
    const text = activeItems
      .map(
        (item, idx) =>
          `${idx + 1}. ${item.code} - ${item.name}${item.isPrimary ? ' (Ngành chính)' : ''}`
      )
      .join('\n')
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Đã copy danh sách mã ngành dạng text')
    } catch {
      toast.error('Không thể copy tự động trên trình duyệt này')
    }
  }

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            <BookOpen className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            Tư vấn ngành nghề (Chuẩn VSIC 2025)
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Tra cứu &amp; tư vấn mã ngành cấp 4 theo QĐ 36/2025/QĐ-TTg ({VSIC_2025_LEVEL4.length} mã) &amp;
            Nghị định 168/2025/NĐ-CP • Xử lý nội bộ 0 token
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {OFFICIAL_REFERENCE_LINKS.map((link) => (
            <a
              key={link.url}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              title={link.label}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300"
            >
              <span>{link.shortLabel}</span>
              <ExternalLink className="h-3 w-3 opacity-75" />
            </a>
          ))}
        </div>
      </div>

      {/* Main 2-column workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN: Input + Manual Search */}
        <div className="space-y-4 lg:col-span-4">
          <Card className="border-slate-200/80 dark:border-slate-800">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Nhập thông tin ngành nghề</CardTitle>
              <CardDescription>
                Nhập tự do mô tả hoạt động kinh doanh của khách hàng (cách nhau bởi dấu phẩy hoặc xuống dòng).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Mô tả ngành nghề kinh doanh (Freetext)
                </label>
                <textarea
                  rows={5}
                  value={freetext}
                  onChange={(e) => setFreetext(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault()
                      handleAdvise()
                    }
                  }}
                  placeholder="Ví dụ: vận tải hàng hóa, logistics, kho bãi, xuất nhập khẩu..."
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Tên công ty (tuỳ chọn — hiển thị trên ảnh &amp; file Excel)
                </label>
                <Input
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="VD: CÔNG TY TNHH NAM NGÂN"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Button
                  type="button"
                  onClick={() => handleAdvise()}
                  className="flex-1 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  <Sparkles className="mr-1.5 h-4 w-4" />
                  Tư vấn ngành nghề
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={handleReset}
                  title="Làm mới"
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
              </div>

              {/* Quick sample chips */}
              <div className="pt-1">
                <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
                  Gợi ý nhanh (bấm để thử)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_EXAMPLES.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => {
                        setFreetext(sample)
                        handleAdvise(sample)
                      }}
                      className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-left text-xs text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Manual search & add across all 495 codes */}
          <Card className="border-slate-200/80 dark:border-slate-800">
            <CardHeader className="pb-2.5">
              <CardTitle className="text-sm">Tìm &amp; bổ sung mã thủ công (495 mã VSIC 2025)</CardTitle>
              <CardDescription className="text-xs">
                Gõ mã 4 chữ số hoặc từ khóa (kể cả chi tiết cấp 5) để thêm vào danh sách.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={manualQuery}
                  onChange={(e) => setManualQuery(e.target.value)}
                  placeholder="Tìm mã (VD: 4632, 0118, hoa, kho bãi...)"
                  className="pl-8 text-sm"
                />
              </div>

              {manualCandidates.length > 0 && (
                <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900">
                  {manualCandidates.map((item) => (
                    <div
                      key={item.code}
                      className="flex items-start justify-between gap-2 p-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/70"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {item.code}
                        </span>
                        <span className="mx-1.5 text-slate-300 dark:text-slate-600">|</span>
                        <span className="text-slate-800 dark:text-slate-200">{item.name}</span>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => handleAddManual(item)}
                        className="h-6 shrink-0 px-2 text-xs text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800 dark:text-emerald-400 dark:hover:bg-emerald-950/50"
                      >
                        <Plus className="mr-0.5 h-3.5 w-3.5" />
                        Thêm
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT COLUMN: Visual Image Result + Editable Table + Export */}
        <div className="space-y-4 lg:col-span-8">
          <Card className="border-slate-200/80 dark:border-slate-800">
            <CardHeader className="flex flex-col gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  Kết quả tư vấn ngành nghề cấp 4
                  {activeItems.length > 0 && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
                      {activeItems.length} mã
                    </span>
                  )}
                </CardTitle>
                {matchedBundles.length > 0 && (
                  <CardDescription className="mt-0.5 text-xs">
                    Nhóm ngành khớp: <span className="font-medium text-slate-700 dark:text-slate-300">{matchedBundles.join(' • ')}</span>
                  </CardDescription>
                )}
              </div>

              {results.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {/* View Switcher */}
                  <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setViewMode('image')}
                      className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition ${
                        viewMode === 'image'
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      Dạng hình ảnh
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('edit')}
                      className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition ${
                        viewMode === 'edit'
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <Table2 className="h-3.5 w-3.5" />
                      Chỉnh sửa ({results.length})
                    </button>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleCopyPng}
                    disabled={activeItems.length === 0}
                    className="h-8 text-xs"
                  >
                    <Copy className="mr-1 h-3.5 w-3.5" />
                    Copy ảnh
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleDownloadPng}
                    disabled={activeItems.length === 0}
                    className="h-8 text-xs"
                  >
                    <Download className="mr-1 h-3.5 w-3.5" />
                    Tải ảnh PNG
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleExportExcel}
                    disabled={activeItems.length === 0}
                    className="h-8 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                  >
                    <FileSpreadsheet className="mr-1 h-3.5 w-3.5" />
                    Xuất Excel
                  </Button>
                </div>
              )}
            </CardHeader>

            <CardContent className="pt-4">
              {!hasAdvised && results.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900/40">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Nhập ngành nghề bên trái và bấm &ldquo;Tư vấn ngành nghề&rdquo;
                  </p>
                  <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                    Hệ thống sẽ tự động đối chiếu 495 mã ngành cấp 4 chuẩn VSIC 2025 (QĐ 36/2025/QĐ-TTg),
                    xuất danh sách dạng hình ảnh PNG sắc nét để gửi khách hàng và xuất file Excel chuẩn 2 sheet.
                  </p>
                </div>
              ) : results.length === 0 ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
                  Không tìm thấy mã ngành phù hợp với mô tả vừa nhập. Hãy thử từ khóa ngắn hơn hoặc dùng ô
                  <strong> Tìm &amp; bổ sung mã thủ công</strong> bên trái.
                </div>
              ) : viewMode === 'image' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      Xem trước hình ảnh PNG (2x sắc nét). Muốn tích bỏ bớt mã hoặc đổi Ngành chính, chuyển sang tab{' '}
                      <button
                        type="button"
                        onClick={() => setViewMode('edit')}
                        className="font-semibold text-emerald-600 underline hover:text-emerald-700 dark:text-emerald-400"
                      >
                        Chỉnh sửa
                      </button>
                      .
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyText}
                      className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      <Copy className="h-3 w-3" />
                      Copy text
                    </button>
                  </div>
                  {pngDataUrl ? (
                    <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 p-2 shadow-inner dark:border-slate-700 dark:bg-slate-950">
                      <img
                        src={pngDataUrl}
                        alt="Danh mục ngành nghề kinh doanh chuẩn VSIC 2025"
                        className="mx-auto w-full rounded bg-white shadow-sm"
                      />
                    </div>
                  ) : (
                    <p className="py-8 text-center text-sm text-slate-500">
                      Hãy chọn ít nhất 1 mã ngành ở tab Chỉnh sửa để hiển thị hình ảnh.
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="max-h-[480px] overflow-auto rounded-lg border border-slate-200 dark:border-slate-700">
                    <table className="w-full border-separate border-spacing-0 text-left text-sm">
                      <thead>
                        <tr className="bg-slate-50 text-xs font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          <th className="sticky top-0 z-10 w-10 border-b border-slate-200 bg-slate-50 px-2.5 py-2.5 text-center dark:border-slate-700 dark:bg-slate-800">
                            Chọn
                          </th>
                          <th className="sticky top-0 z-10 w-10 border-b border-slate-200 bg-slate-50 px-2 py-2.5 text-center dark:border-slate-700 dark:bg-slate-800">
                            STT
                          </th>
                          <th className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800">
                            Tên ngành (VSIC 2025)
                          </th>
                          <th className="sticky top-0 z-10 w-24 border-b border-slate-200 bg-slate-50 px-2.5 py-2.5 text-center dark:border-slate-700 dark:bg-slate-800">
                            Mã ngành
                          </th>
                          <th className="sticky top-0 z-10 w-28 border-b border-slate-200 bg-slate-50 px-2.5 py-2.5 text-center dark:border-slate-700 dark:bg-slate-800">
                            Ngành chính
                          </th>
                          <th className="sticky top-0 z-10 w-10 border-b border-slate-200 bg-slate-50 px-2 py-2.5 text-center dark:border-slate-700 dark:bg-slate-800" />
                        </tr>
                      </thead>
                      <tbody>
                        {results.map((item, idx) => (
                          <tr
                            key={item.code}
                            className={`transition-colors ${
                              !item.selected
                                ? 'bg-slate-50/50 opacity-50 dark:bg-slate-900/40'
                                : item.isPrimary
                                  ? 'bg-emerald-50/70 dark:bg-emerald-950/25'
                                  : 'bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/60'
                            }`}
                          >
                            <td className="border-b border-slate-100 px-2.5 py-2 text-center dark:border-slate-800">
                              <button
                                type="button"
                                onClick={() => handleToggleSelect(item.code)}
                                className={`inline-flex h-5 w-5 items-center justify-center rounded border transition ${
                                  item.selected
                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                    : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                                }`}
                                title={item.selected ? 'Bỏ chọn mã này' : 'Chọn mã này'}
                              >
                                {item.selected && <Check className="h-3.5 w-3.5" />}
                              </button>
                            </td>
                            <td className="border-b border-slate-100 px-2 py-2 text-center text-xs text-slate-500 dark:border-slate-800">
                              {idx + 1}
                            </td>
                            <td className="border-b border-slate-100 px-3 py-2 dark:border-slate-800">
                              <div className="font-medium text-slate-900 dark:text-slate-100">
                                {item.name}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                {item.reason}
                              </div>
                            </td>
                            <td className="border-b border-slate-100 px-2.5 py-2 text-center font-mono text-sm font-bold text-slate-800 dark:border-slate-800 dark:text-slate-100">
                              {item.code}
                            </td>
                            <td className="border-b border-slate-100 px-2.5 py-2 text-center dark:border-slate-800">
                              <button
                                type="button"
                                onClick={() => handleSetPrimary(item.code)}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                                  item.isPrimary && item.selected
                                    ? 'bg-emerald-600 text-white shadow-sm'
                                    : 'border border-slate-200 bg-white text-slate-500 hover:border-emerald-300 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-emerald-700 dark:hover:text-emerald-300'
                                }`}
                              >
                                <Star className="h-3 w-3" />
                                {item.isPrimary && item.selected ? 'Chính (x)' : 'Chọn'}
                              </button>
                            </td>
                            <td className="border-b border-slate-100 px-2 py-2 text-center dark:border-slate-800">
                              <button
                                type="button"
                                onClick={() => handleRemove(item.code)}
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                                title="Xóa khỏi danh sách"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Comparison notes table */}
                  {comparisonNotes.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-800/50 dark:bg-amber-950/20">
                      <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-amber-900 dark:text-amber-300">
                        Đối chiếu cập nhật từ VSIC 2018 sang VSIC 2025 &amp; Lưu ý hoạt động
                      </h3>
                      <div className="space-y-2 text-xs text-amber-950 dark:text-amber-100/90">
                        {comparisonNotes.map((note, idx) => (
                          <div
                            key={`${note.codes}-${idx}`}
                            className="rounded border border-amber-200/80 bg-white/80 p-2.5 dark:border-amber-900/50 dark:bg-slate-900/60"
                          >
                            <div className="font-mono font-bold text-amber-800 dark:text-amber-300">
                              {idx + 1}. Mã {note.codes}
                            </div>
                            <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                              <strong>Đối chiếu VSIC 2025:</strong> {note.comparison}
                            </p>
                            <p className="mt-0.5 text-slate-600 dark:text-slate-400">
                              <strong>Lưu ý &amp; Điều kiện:</strong> {note.conditions}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
