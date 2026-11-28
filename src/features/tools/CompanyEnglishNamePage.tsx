import { useEffect, useState } from 'react'
import {
  Building2,
  Check,
  Copy,
  Eraser,
  History,
  Languages,
  RotateCcw,
  SlidersHorizontal,
  Trash2
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import {
  translateCompanyName,
  type CompanyTranslationResult,
  type DetectedLegalType,
  type LegalFormatVariant
} from './companyNameTranslator'

interface HistoryEntry {
  id: string
  input: string
  englishName: string
  shortName: string
  shorterName: string
  createdAt: string
}

const HISTORY_STORAGE_KEY = 'bong_sen_company_en_history_v1'
const MAX_HISTORY_ITEMS = 25

function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function CompanyEnglishNamePage() {
  const [companyInput, setCompanyInput] = useState('CÔNG TY TNHH NONO VIỆT NAM')
  const [legalOverride, setLegalOverride] = useState<DetectedLegalType | 'auto'>('auto')
  const [legalVariant, setLegalVariant] = useState<LegalFormatVariant>('standard')
  const [keepAndConnector, setKeepAndConnector] = useState(true)
  const [showCustomize, setShowCustomize] = useState(false)

  // Optional custom overrides for fine-tuning edge cases
  const [customProperEn, setCustomProperEn] = useState<string | undefined>(undefined)
  const [customIndustriesEn, setCustomIndustriesEn] = useState<string | undefined>(undefined)
  const [customCountryEn, setCustomCountryEn] = useState<string | undefined>(undefined)

  const [submittedInput, setSubmittedInput] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory())

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history))
    } catch {
      // ignore storage quota errors
    }
  }, [history])

  const resetCustomParts = () => {
    setCustomProperEn(undefined)
    setCustomIndustriesEn(undefined)
    setCustomCountryEn(undefined)
  }

  const handleInputChange = (val: string) => {
    setCompanyInput(val)
    resetCustomParts()
  }

  const buildTranslation = (raw: string): CompanyTranslationResult =>
    translateCompanyName(raw, {
      legalOverride,
      legalVariant,
      keepAndConnector,
      customProperEn,
      customIndustriesEn,
      customCountryEn
    })

  const previewResult = buildTranslation(companyInput)
  const displayedResult = submittedInput !== null ? buildTranslation(submittedInput) : null

  const handleTranslate = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const trimmed = companyInput.trim()
    if (!trimmed) {
      toast.error('Vui lòng nhập tên công ty bằng tiếng Việt')
      return
    }
    setSubmittedInput(trimmed)

    const translated = buildTranslation(trimmed)
    if (translated.englishName) {
      setHistory((prev) => {
        const deduped = prev.filter(
          (item) =>
            item.input.toUpperCase() !== translated.rawInput.toUpperCase() ||
            item.englishName !== translated.englishName
        )
        return [
          {
            id: `${Date.now()}`,
            input: translated.rawInput,
            englishName: translated.englishName,
            shortName: translated.shortName,
            shorterName: translated.shorterName,
            createdAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
          },
          ...deduped
        ].slice(0, MAX_HISTORY_ITEMS)
      })
    }
  }

  const copyValue = async (text: string, label: string, keyId?: string) => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`Đã copy ${label}: ${text}`)
      if (keyId) {
        setCopiedKey(keyId)
        window.setTimeout(() => setCopiedKey((prev) => (prev === keyId ? null : prev)), 1500)
      }
    } catch {
      toast.error('Không copy được vào clipboard')
    }
  }

  const copyUnifiedBox = async (res: CompanyTranslationResult) => {
    const text = [
      `Tên công ty: ${res.rawInput.toUpperCase()}`,
      `Tên tiếng Anh: ${res.englishName}`,
      `Tên viết tắt: ${res.shortName}`,
      `Tên viết tắt ngắn gọn hơn: ${res.shorterName}`
    ].join('\n')
    await copyValue(text, 'kết quả dịch', 'all')
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Languages className="h-5 w-5 text-primary" />
            Tên Tiếng Anh công ty
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Nhập tên doanh nghiệp tiếng Việt để tự động tạo Tên tiếng Anh, Tên viết tắt và Tên viết tắt ngắn gọn theo chuẩn đăng ký doanh nghiệp.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowCustomize((v) => !v)}
          className="text-xs self-start sm:self-auto"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {showCustomize ? 'Ẩn tùy chỉnh' : 'Tùy chỉnh cách dịch'}
        </Button>
      </div>

      {/* Nhập tên công ty tiếng Việt */}
      <Card>
        <CardHeader className="py-2.5 px-4 border-b border-slate-100">
          <CardTitle className="text-xs font-semibold flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5 text-primary" />
            Tên công ty bằng tiếng Việt (Free text)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 space-y-3">
          <form onSubmit={handleTranslate} className="flex flex-col sm:flex-row gap-2">
            <Input
              value={companyInput}
              onChange={(e) => handleInputChange(e.target.value)}
              placeholder="VD: CÔNG TY TNHH NONO VIỆT NAM"
              className="h-10 text-sm font-semibold uppercase tracking-wide flex-1 bg-white"
            />
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 text-xs"
                onClick={() => {
                  handleInputChange('')
                  setSubmittedInput(null)
                }}
                disabled={!companyInput && !submittedInput}
              >
                <Eraser className="h-3.5 w-3.5" />
                Xóa
              </Button>
              <Button type="submit" size="sm" className="h-10 px-5 text-xs" disabled={!companyInput.trim()}>
                <Languages className="h-3.5 w-3.5" />
                Dịch
              </Button>
            </div>
          </form>

          {/* Panel tùy chỉnh nâng cao */}
          {showCustomize && (
            <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Tùy chỉnh loại hình & phần dịch tiếng Anh
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-[11px] text-slate-600"
                  onClick={() => {
                    setLegalOverride('auto')
                    setLegalVariant('standard')
                    setKeepAndConnector(true)
                    resetCustomParts()
                  }}
                >
                  <RotateCcw className="h-3 w-3" />
                  Đặt lại mặc định
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-[11px] text-slate-600">Loại hình doanh nghiệp</Label>
                  <Select
                    value={legalOverride}
                    onValueChange={(v) => setLegalOverride(v as DetectedLegalType | 'auto')}
                  >
                    <SelectTrigger className="h-8 text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">Tự động nhận diện ({previewResult.legalLabelVi})</SelectItem>
                      <SelectItem value="tnhh">Công ty TNHH (Company Limited)</SelectItem>
                      <SelectItem value="tnhh_mtv">Công ty TNHH MTV</SelectItem>
                      <SelectItem value="co_phan">Công ty Cổ phần (JSC)</SelectItem>
                      <SelectItem value="tu_nhan">Doanh nghiệp tư nhân</SelectItem>
                      <SelectItem value="hop_danh">Công ty Hợp danh</SelectItem>
                      <SelectItem value="tap_doan">Tập đoàn / Tổng công ty</SelectItem>
                      <SelectItem value="none">Không gắn loại hình</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] text-slate-600">Kiểu dịch loại hình</Label>
                  <Select
                    value={legalVariant}
                    onValueChange={(v) => setLegalVariant(v as LegalFormatVariant)}
                  >
                    <SelectTrigger className="h-8 text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="standard">Chuẩn VN (Company Limited / JSC)</SelectItem>
                      <SelectItem value="alt_legal">Thay thế (LLC / Corporation)</SelectItem>
                      <SelectItem value="one_member">Ghi rõ One Member (cho TNHH MTV)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] text-slate-600">Từ nối "VÀ" giữa ngành</Label>
                  <Select
                    value={keepAndConnector ? 'keep' : 'drop'}
                    onValueChange={(v) => setKeepAndConnector(v === 'keep')}
                  >
                    <SelectTrigger className="h-8 text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="keep">Giữ chữ AND (Trading and Services)</SelectItem>
                      <SelectItem value="drop">Bỏ chữ AND (Trading Services)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-[11px] text-slate-600">Tên riêng (English / Brand)</Label>
                  <Input
                    value={customProperEn ?? previewResult.properNameEn}
                    onChange={(e) => setCustomProperEn(e.target.value)}
                    placeholder="VD: LOTUS hoặc BONG SEN"
                    className="h-8 text-xs uppercase bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-slate-600">Ngành nghề / Lĩnh vực (English)</Label>
                  <Input
                    value={customIndustriesEn ?? previewResult.industriesEn}
                    onChange={(e) => setCustomIndustriesEn(e.target.value)}
                    placeholder="VD: CONSTRUCTION TRADING"
                    className="h-8 text-xs uppercase bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-slate-600">Quốc gia / Hậu tố</Label>
                  <Input
                    value={customCountryEn ?? previewResult.countryEn}
                    onChange={(e) => setCustomCountryEn(e.target.value)}
                    placeholder="VD: VIETNAM"
                    className="h-8 text-xs uppercase bg-white"
                  />
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Ô kết quả chung sau khi bấm Dịch */}
      {displayedResult && displayedResult.englishName && (
        <Card className="border-blue-200 bg-blue-50/30">
          <CardHeader className="py-2.5 px-4 border-b border-blue-100 flex flex-row items-center justify-between">
            <CardTitle className="text-xs font-semibold text-blue-950">Kết quả chuyển đổi</CardTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2.5 text-xs bg-white"
              onClick={() => copyUnifiedBox(displayedResult)}
            >
              {copiedKey === 'all' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
              Copy tất cả
            </Button>
          </CardHeader>
          <CardContent className="p-4">
            <div className="rounded-lg border border-blue-100 bg-white divide-y divide-slate-100">
              <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="text-xs sm:text-sm">
                  <span className="text-slate-500 font-medium">Tên công ty: </span>
                  <span className="font-bold text-slate-900 select-all">
                    {displayedResult.rawInput.toUpperCase()}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-slate-500 hover:text-slate-900 shrink-0"
                  onClick={() => copyValue(displayedResult.rawInput.toUpperCase(), 'Tên công ty', 'vi')}
                >
                  {copiedKey === 'vi' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                </Button>
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="text-xs sm:text-sm">
                  <span className="text-slate-500 font-medium">Tên tiếng Anh: </span>
                  <span className="font-mono font-bold text-primary select-all">
                    {displayedResult.englishName}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-slate-500 hover:text-slate-900 shrink-0"
                  onClick={() => copyValue(displayedResult.englishName, 'Tên tiếng Anh', 'en')}
                >
                  {copiedKey === 'en' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                </Button>
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="text-xs sm:text-sm">
                  <span className="text-slate-500 font-medium">Tên viết tắt: </span>
                  <span className="font-mono font-bold text-emerald-700 select-all">
                    {displayedResult.shortName}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-slate-500 hover:text-slate-900 shrink-0"
                  onClick={() => copyValue(displayedResult.shortName, 'Tên viết tắt', 'short')}
                >
                  {copiedKey === 'short' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                </Button>
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="text-xs sm:text-sm">
                  <span className="text-slate-500 font-medium">Tên viết tắt ngắn gọn hơn: </span>
                  <span className="font-mono font-bold text-amber-800 select-all">
                    {displayedResult.shorterName}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-slate-500 hover:text-slate-900 shrink-0"
                  onClick={() => copyValue(displayedResult.shorterName, 'Tên viết tắt ngắn gọn hơn', 'shorter')}
                >
                  {copiedKey === 'shorter' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Lịch sử đã dịch */}
      {history.length > 0 && (
        <Card>
          <CardHeader className="py-2 px-4 border-b border-slate-100 flex flex-row items-center justify-between">
            <CardTitle className="text-xs font-semibold flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-slate-500" />
              Lịch sử đã dịch ({history.length})
            </CardTitle>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-[11px] text-red-600 hover:text-red-700 hover:bg-red-50"
              onClick={() => setHistory([])}
            >
              <Trash2 className="h-3 w-3" />
              Xóa tất cả
            </Button>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] text-slate-600 uppercase">
                <tr>
                  <th className="px-3 py-1.5 whitespace-nowrap">Giờ</th>
                  <th className="px-3 py-1.5 whitespace-nowrap">Tên công ty</th>
                  <th className="px-3 py-1.5 whitespace-nowrap">Tên tiếng Anh</th>
                  <th className="px-3 py-1.5 whitespace-nowrap">Tên viết tắt</th>
                  <th className="px-3 py-1.5 whitespace-nowrap">Ngắn gọn hơn</th>
                  <th className="px-3 py-1.5 text-center whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[11px]">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80">
                    <td className="px-3 py-2 whitespace-nowrap text-slate-400">{item.createdAt}</td>
                    <td className="px-3 py-2 font-medium text-slate-800">{item.input}</td>
                    <td className="px-3 py-2 font-mono text-slate-900">
                      <button
                        type="button"
                        onClick={() => copyValue(item.englishName, 'Tên tiếng Anh')}
                        className="text-left hover:text-primary hover:underline"
                      >
                        {item.englishName}
                      </button>
                    </td>
                    <td className="px-3 py-2 font-mono text-emerald-700">
                      <button
                        type="button"
                        onClick={() => copyValue(item.shortName, 'Tên viết tắt')}
                        className="text-left hover:underline"
                      >
                        {item.shortName}
                      </button>
                    </td>
                    <td className="px-3 py-2 font-mono text-amber-800">
                      <button
                        type="button"
                        onClick={() => copyValue(item.shorterName, 'Tên viết tắt ngắn gọn')}
                        className="text-left hover:underline"
                      >
                        {item.shorterName}
                      </button>
                    </td>
                    <td className="px-3 py-2 text-center whitespace-nowrap">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 text-[11px]"
                        onClick={() => {
                          handleInputChange(item.input)
                          setSubmittedInput(item.input)
                        }}
                      >
                        Nạp lại
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
