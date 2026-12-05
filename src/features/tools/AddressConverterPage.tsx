import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Loader2,
  MapPin,
  RotateCcw,
  Search,
  Sparkles,
  AlertTriangle,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'

const API_BASE = 'https://tinhthanhpho.com/api/v1'

interface OldProvince {
  code: string
  name: string
  type: string
}

interface OldDistrict {
  code: string
  name: string
  type: string
}

interface OldWard {
  code: string
  name: string
  type: string
}

interface NewProvince {
  code: string
  name: string
  type: string
}

interface MergeHistoryEntry {
  id: number
  old_ward_code: string
  new_ward_code: string
  notes: string | null
  scope: string | null
  is_unchanged: number
  new_ward?: {
    code: string
    name: string
    type: string
    province_code: string
    legal_refs?: Array<{
      number?: string
      date?: string
      effective_date?: string
    }>
  }
}

function formatUnitName(type: string | undefined, name: string | undefined): string {
  const n = (name || '').trim()
  const t = (type || '').trim()
  if (!n) return ''
  if (!t) return n
  if (n.toLowerCase().startsWith(t.toLowerCase())) return n
  return `${t} ${n}`
}

function normalizeSearch(s: string): string {
  return s
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

interface SearchableOption {
  value: string
  label: string
}

function SearchableDropdown({
  value,
  onChange,
  options,
  placeholder,
  searchPlaceholder = 'Gõ để tìm nhanh...',
  disabled = false,
}: {
  value: string
  onChange: (val: string) => void
  options: SearchableOption[]
  placeholder: string
  searchPlaceholder?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const selectedLabel = useMemo(
    () => options.find((o) => o.value === value)?.label || '',
    [options, value]
  )

  const filteredOptions = useMemo(() => {
    const q = normalizeSearch(query)
    if (!q) return options
    return options.filter((o) => normalizeSearch(o.label).includes(q))
  }, [options, query])

  useEffect(() => {
    if (!open) {
      setQuery('')
      return
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 20)
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((v) => !v)}
        className={`flex h-8 w-full items-center justify-between rounded-md border border-slate-200 bg-white px-2.5 text-left text-xs transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-900 ${
          disabled
            ? 'cursor-not-allowed opacity-50'
            : 'cursor-pointer hover:border-slate-300 dark:hover:border-slate-600'
        }`}
      >
        <span
          className={`truncate ${
            selectedLabel
              ? 'text-slate-900 dark:text-slate-100'
              : 'text-slate-400 dark:text-slate-500'
          }`}
        >
          {selectedLabel || placeholder}
        </span>
        <ChevronDown className="ml-2 h-4 w-4 shrink-0 text-slate-400" />
      </button>

      {open && !disabled && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <div className="relative border-b border-slate-100 p-1.5 dark:border-slate-800">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-3.5 w-3.5 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="h-7 w-full rounded border border-slate-200 bg-slate-50 pl-7 pr-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>
          <div className="max-h-60 overflow-y-auto py-1">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-400">
                Không tìm thấy kết quả phù hợp
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value)
                      setOpen(false)
                    }}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs transition ${
                      isSelected
                        ? 'bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <Check className="ml-2 h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function AddressConverterPage() {
  const [street, setStreet] = useState('')

  const [provinces, setProvinces] = useState<OldProvince[]>([])
  const [newProvincesMap, setNewProvincesMap] = useState<Record<string, NewProvince>>({})
  const [districts, setDistricts] = useState<OldDistrict[]>([])
  const [wards, setWards] = useState<OldWard[]>([])

  const [provinceCode, setProvinceCode] = useState('')
  const [districtCode, setDistrictCode] = useState('')
  const [wardCode, setWardCode] = useState('')

  const [loadingProvinces, setLoadingProvinces] = useState(false)
  const [loadingDistricts, setLoadingDistricts] = useState(false)
  const [loadingWards, setLoadingWards] = useState(false)
  const [converting, setConverting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const [results, setResults] = useState<MergeHistoryEntry[]>([])
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null)

  // Load 63 old provinces & 34 new provinces on mount (in-memory only)
  useEffect(() => {
    let active = true
    const loadInitial = async () => {
      setLoadingProvinces(true)
      setErrorMsg('')
      try {
        const [oldRes, newRes] = await Promise.all([
          fetch(`${API_BASE}/provinces?limit=100`),
          fetch(`${API_BASE}/new-provinces?limit=100`),
        ])
        if (!oldRes.ok || !newRes.ok) {
          throw new Error('Không thể tải danh mục Tỉnh/Thành phố từ API.')
        }
        const oldJson = await oldRes.json()
        const newJson = await newRes.json()
        if (!active) return

        const oldList: OldProvince[] = (oldJson.data || []).sort((a: OldProvince, b: OldProvince) =>
          a.name.localeCompare(b.name, 'vi')
        )
        const newMap: Record<string, NewProvince> = {}
        for (const p of (newJson.data || []) as NewProvince[]) {
          newMap[p.code] = p
        }
        setProvinces(oldList)
        setNewProvincesMap(newMap)
      } catch (err) {
        if (!active) return
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi kết nối API danh mục hành chính.')
      } finally {
        if (active) setLoadingProvinces(false)
      }
    }
    loadInitial()
    return () => {
      active = false
    }
  }, [])

  // Load old districts when old province changes
  useEffect(() => {
    if (!provinceCode) {
      setDistricts([])
      setDistrictCode('')
      setWards([])
      setWardCode('')
      setResults([])
      return
    }
    let active = true
    const loadDistricts = async () => {
      setLoadingDistricts(true)
      setDistrictCode('')
      setWards([])
      setWardCode('')
      setResults([])
      setErrorMsg('')
      try {
        const res = await fetch(`${API_BASE}/provinces/${provinceCode}/districts?limit=100`)
        if (!res.ok) throw new Error('Không thể tải danh sách Quận/Huyện.')
        const json = await res.json()
        if (!active) return
        const list: OldDistrict[] = (json.data || []).sort((a: OldDistrict, b: OldDistrict) =>
          a.name.localeCompare(b.name, 'vi')
        )
        setDistricts(list)
      } catch (err) {
        if (!active) return
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải Quận/Huyện.')
      } finally {
        if (active) setLoadingDistricts(false)
      }
    }
    loadDistricts()
    return () => {
      active = false
    }
  }, [provinceCode])

  // Load old wards when old district changes
  useEffect(() => {
    if (!districtCode) {
      setWards([])
      setWardCode('')
      setResults([])
      return
    }
    let active = true
    const loadWards = async () => {
      setLoadingWards(true)
      setWardCode('')
      setResults([])
      setErrorMsg('')
      try {
        const res = await fetch(`${API_BASE}/districts/${districtCode}/wards?limit=100`)
        if (!res.ok) throw new Error('Không thể tải danh sách Phường/Xã.')
        const json = await res.json()
        if (!active) return
        const list: OldWard[] = (json.data || []).sort((a: OldWard, b: OldWard) =>
          a.name.localeCompare(b.name, 'vi')
        )
        setWards(list)
      } catch (err) {
        if (!active) return
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải Phường/Xã.')
      } finally {
        if (active) setLoadingWards(false)
      }
    }
    loadWards()
    return () => {
      active = false
    }
  }, [districtCode])

  // Convert automatically when ward is selected
  useEffect(() => {
    if (!wardCode) {
      setResults([])
      return
    }
    let active = true
    const convertWard = async () => {
      setConverting(true)
      setErrorMsg('')
      try {
        const res = await fetch(`${API_BASE}/merge-history/ward/${wardCode}`)
        if (!res.ok) throw new Error('Không thể tra cứu chuyển đổi cho Phường/Xã này.')
        const json = await res.json()
        if (!active) return
        setResults((json.data || []) as MergeHistoryEntry[])
      } catch (err) {
        if (!active) return
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi chuyển đổi địa chỉ.')
        setResults([])
      } finally {
        if (active) setConverting(false)
      }
    }
    convertWard()
    return () => {
      active = false
    }
  }, [wardCode])

  const selectedProvince = useMemo(
    () => provinces.find((p) => p.code === provinceCode),
    [provinces, provinceCode]
  )
  const selectedDistrict = useMemo(
    () => districts.find((d) => d.code === districtCode),
    [districts, districtCode]
  )
  const selectedWard = useMemo(() => wards.find((w) => w.code === wardCode), [wards, wardCode])

  const handleCopy = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedIndex(idx)
      toast.success('Đã sao chép địa chỉ mới!')
      setTimeout(() => setCopiedIndex((prev) => (prev === idx ? null : prev)), 1800)
    } catch {
      toast.error('Không thể sao chép tự động')
    }
  }

  const handleReset = () => {
    setStreet('')
    setProvinceCode('')
    setDistrictCode('')
    setWardCode('')
    setDistricts([])
    setWards([])
    setResults([])
    setErrorMsg('')
  }

  return (
    <div className="space-y-2.5 lg:-mt-3 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Link
            to="/tools"
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:border-slate-300 hover:text-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Công cụ
          </Link>
          <h1 className="flex items-center gap-1.5 text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            <MapPin className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Chuyển đổi địa chỉ 3 cấp → 2 cấp
          </h1>
        </div>
        {(provinceCode || street) && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleReset}
            className="h-7 px-2.5 text-xs"
          >
            <RotateCcw className="mr-1 h-3 w-3" />
            Đặt lại
          </Button>
        )}
      </div>

      {/* Input Card */}
      <Card className="border-slate-200/80 dark:border-slate-800">
        <CardContent className="p-3 space-y-2.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {/* Số nhà, tên đường */}
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Số nhà, đường / thôn (tùy chọn)
              </label>
              <Input
                value={street}
                onChange={(e) => setStreet(e.target.value)}
                placeholder="VD: 25 Lê Tự Nhất Thống..."
                className="h-8 text-xs"
              />
            </div>

            {/* Tỉnh/Thành phố cũ */}
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Tỉnh / Thành phố (cũ)
              </label>
              <SearchableDropdown
                value={provinceCode}
                onChange={setProvinceCode}
                disabled={loadingProvinces}
                placeholder={loadingProvinces ? 'Đang tải...' : '— Chọn Tỉnh/TP cũ —'}
                searchPlaceholder="Gõ tên Tỉnh/TP (vd: quang nam)..."
                options={provinces.map((p) => ({
                  value: p.code,
                  label: formatUnitName(p.type, p.name),
                }))}
              />
            </div>

            {/* Quận/Huyện cũ */}
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Quận / Huyện (cũ)
              </label>
              <SearchableDropdown
                value={districtCode}
                onChange={setDistrictCode}
                disabled={!provinceCode || loadingDistricts}
                placeholder={
                  loadingDistricts
                    ? 'Đang tải...'
                    : provinceCode
                      ? '— Chọn Quận/Huyện —'
                      : 'Chọn Tỉnh/TP trước'
                }
                searchPlaceholder="Gõ tên Quận/Huyện (vd: que son)..."
                options={districts.map((d) => ({
                  value: d.code,
                  label: formatUnitName(d.type, d.name),
                }))}
              />
            </div>

            {/* Phường/Xã cũ */}
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Phường / Xã (cũ)
              </label>
              <SearchableDropdown
                value={wardCode}
                onChange={setWardCode}
                disabled={!districtCode || loadingWards}
                placeholder={
                  loadingWards
                    ? 'Đang tải...'
                    : districtCode
                      ? '— Chọn Phường/Xã —'
                      : 'Chọn Quận/Huyện trước'
                }
                searchPlaceholder="Gõ tên Phường/Xã (vd: que lam)..."
                options={wards.map((w) => ({
                  value: w.code,
                  label: formatUnitName(w.type, w.name),
                }))}
              />
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
              {errorMsg}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Result Section */}
      {converting && (
        <Card className="border-slate-200/80 dark:border-slate-800">
          <CardContent className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            Đang tra cứu địa chỉ mới 2 cấp...
          </CardContent>
        </Card>
      )}

      {!converting && wardCode && results.length > 0 && (
        <Card className="border-slate-200/80 dark:border-slate-800">
          <CardContent className="space-y-3 p-3.5">
            {results.map((entry, idx) => {
              const nw = entry.new_ward
              const newProv = nw?.province_code ? newProvincesMap[nw.province_code] : undefined
              const newWardFull = formatUnitName(nw?.type, nw?.name)
              const newProvFull = formatUnitName(newProv?.type, newProv?.name)
              const streetTrim = street.trim().replace(/,\s*$/, '')
              const fullNewAddress = [streetTrim, newWardFull, newProvFull]
                .filter(Boolean)
                .join(', ')
              const isExact = results.length === 1 && entry.scope !== 'partial'
              const decree = nw?.legal_refs?.[0]?.number

              return (
                <div key={entry.id || idx} className="space-y-2.5">
                  {/* Highlighted New Address Banner */}
                  <div>
                    <div className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <MapPin className="h-3 w-3 text-rose-500" />
                      <span>
                        Địa chỉ mới{results.length > 1 ? ` (Phương án ${idx + 1})` : ''}:
                      </span>
                    </div>
                    <div className="flex flex-col gap-2 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-2 sm:flex-row sm:items-center sm:justify-between dark:border-emerald-800/60 dark:bg-emerald-950/30">
                      <div className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                        {fullNewAddress}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleCopy(fullNewAddress, idx)}
                        className="h-7 shrink-0 border-emerald-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-slate-200"
                      >
                        {copiedIndex === idx ? (
                          <>
                            <Check className="mr-1 h-3.5 w-3.5 text-emerald-600" />
                            Đã sao chép
                          </>
                        ) : (
                          <>
                            <Copy className="mr-1 h-3.5 w-3.5" />
                            Sao chép
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  {/* Side-by-side comparison cards: Trước đây | Hiện tại */}
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                      <div className="mb-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Trước đây (3 cấp)
                      </div>
                      <div className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">Phường/Xã:</span>{' '}
                          {formatUnitName(selectedWard?.type, selectedWard?.name)}
                        </div>
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">Quận/Huyện:</span>{' '}
                          {formatUnitName(selectedDistrict?.type, selectedDistrict?.name)}
                        </div>
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">Tỉnh/Thành:</span>{' '}
                          {formatUnitName(selectedProvince?.type, selectedProvince?.name)}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                      <div className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Hiện tại (2 cấp)</span>
                      </div>
                      <div className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">Phường/Xã:</span>{' '}
                          {newWardFull}{' '}
                          {nw?.code && (
                            <span className="text-[11px] text-slate-500">(Mã: {nw.code})</span>
                          )}
                        </div>
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">Tỉnh/Thành:</span>{' '}
                          {newProvFull}{' '}
                          {nw?.province_code && (
                            <span className="text-[11px] text-slate-500">(Mã: {nw.province_code})</span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">Trạng thái:</span>
                          {isExact ? (
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Chính xác
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              {entry.notes || 'Chia tách / sáp nhập một phần'}
                            </span>
                          )}
                          {decree && (
                            <span className="text-[11px] text-slate-400">• NQ {decree}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
