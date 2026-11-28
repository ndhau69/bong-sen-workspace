export type DetectedLegalType =
  | 'tnhh_mtv'
  | 'tnhh'
  | 'co_phan'
  | 'tu_nhan'
  | 'hop_danh'
  | 'tap_doan'
  | 'ho_kinh_doanh'
  | 'none'

export type LegalFormatVariant = 'standard' | 'alt_legal' | 'one_member'

export interface TranslateOptions {
  legalOverride?: DetectedLegalType | 'auto'
  legalVariant?: LegalFormatVariant
  keepAndConnector?: boolean
  customProperEn?: string
  customIndustriesEn?: string
  customCountryEn?: string
}

export interface CompanyTranslationResult {
  rawInput: string
  normalizedVi: string
  unitPrefixVi: string
  unitPrefixEn: string
  detectedLegalType: DetectedLegalType
  effectiveLegalType: DetectedLegalType
  legalLabelVi: string
  legalFullEn: string
  legalAbbrEn: string
  legalShorterAbbrEn: string
  properNameVi: string
  properNameEn: string
  industriesMatched: Array<{ vi: string; en: string }>
  industriesEn: string
  countryVi: string
  countryEn: string
  englishName: string
  shortName: string
  shorterName: string
  alternatives: Array<{ label: string; value: string }>
}

export const SAMPLE_COMPANY_NAMES = [
  'CÔNG TY TNHH NONO VIỆT NAM',
  'CÔNG TY TNHH XÂY DỰNG THƯƠNG MẠI VIỄN PHÁT',
  'CÔNG TY TNHH THƯƠNG MẠI VÀ DỊCH VỤ BÔNG SEN',
  'CÔNG TY CỔ PHẦN ĐẦU TƯ PHÁT TRIỂN ĐÔ THỊ HOÀNG GIA VIỆT NAM',
  'CÔNG TY TNHH MTV VẬN TẢI QUỐC TẾ AN PHÁT'
]

export function stripVietnameseDiacritics(input: string): string {
  return input
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function normalizeMatchKey(input: string): string {
  return stripVietnameseDiacritics(input)
    .toUpperCase()
    .replace(/[.,;:()[\]"'“”‘’]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

interface LegalPattern {
  type: DetectedLegalType
  labelVi: string
  patternKeys: string[]
  isGroup?: boolean
}

const LEGAL_PATTERNS: LegalPattern[] = [
  {
    type: 'tnhh_mtv',
    labelVi: 'Công ty TNHH Một thành viên',
    patternKeys: [
      'CONG TY TRACH NHIEM HUU HAN MOT THANH VIEN',
      'CONG TY TRACH NHIEM HUU HAN 1 THANH VIEN',
      'CONG TY TNHH MOT THANH VIEN',
      'CONG TY TNHH 1 THANH VIEN',
      'CONG TY TNHH MTV',
      'CONG TY TNHH 1TV',
      'CTY TNHH MTV',
      'CTY TNHH 1TV',
      'TNHH MOT THANH VIEN',
      'TNHH 1 THANH VIEN',
      'TNHH MTV',
      'TNHH 1TV'
    ]
  },
  {
    type: 'tnhh',
    labelVi: 'Công ty TNHH',
    patternKeys: [
      'CONG TY TRACH NHIEM HUU HAN HAI THANH VIEN TRO LEN',
      'CONG TY TRACH NHIEM HUU HAN 2 THANH VIEN TRO LEN',
      'CONG TY TNHH HAI THANH VIEN TRO LEN',
      'CONG TY TNHH 2 THANH VIEN TRO LEN',
      'CONG TY TRACH NHIEM HUU HAN TAP DOAN',
      'CONG TY TRACH NHIEM HUU HAN',
      'CONG TY TNHH TAP DOAN',
      'CONG TY TNHH',
      'CTY TNHH',
      'TNHH'
    ]
  },
  {
    type: 'co_phan',
    labelVi: 'Công ty Cổ phần',
    patternKeys: [
      'CONG TY CO PHAN TAP DOAN',
      'CONG TY CO PHAN',
      'CTY CO PHAN',
      'CONG TY CP',
      'CTY CP',
      'CTCP',
      'CO PHAN'
    ]
  },
  {
    type: 'tu_nhan',
    labelVi: 'Doanh nghiệp tư nhân',
    patternKeys: ['DOANH NGHIEP TU NHAN', 'DNTN']
  },
  {
    type: 'hop_danh',
    labelVi: 'Công ty Hợp danh',
    patternKeys: ['CONG TY HOP DANH', 'CTHD', 'HOP DANH']
  },
  {
    type: 'tap_doan',
    labelVi: 'Tập đoàn / Tổng công ty',
    patternKeys: ['TONG CONG TY', 'TAP DOAN']
  },
  {
    type: 'ho_kinh_doanh',
    labelVi: 'Hộ kinh doanh',
    patternKeys: ['HO KINH DOANH', 'HKD']
  }
]

const UNIT_PREFIXES: Array<{ key: string; vi: string; en: string }> = [
  { key: 'VAN PHONG DAI DIEN', vi: 'Văn phòng đại diện', en: 'REPRESENTATIVE OFFICE OF' },
  { key: 'VPDD', vi: 'VPĐD', en: 'REPRESENTATIVE OFFICE OF' },
  { key: 'DIA DIEM KINH DOANH', vi: 'Địa điểm kinh doanh', en: 'BUSINESS LOCATION OF' },
  { key: 'CHI NHANH', vi: 'Chi nhánh', en: 'BRANCH OF' }
]

interface SectorEntry {
  vi: string
  en: string
  allowShort?: boolean
}

const SECTOR_PHRASES: SectorEntry[] = [
  // Multi-word compound phrases (longest first will also be enforced)
  { vi: 'CUNG UNG NGUON NHAN LUC', en: 'HUMAN RESOURCES SUPPLY' },
  { vi: 'CUNG UNG NHAN LUC', en: 'HUMAN RESOURCES SUPPLY' },
  { vi: 'PHAT TRIEN PHAN MEM', en: 'SOFTWARE DEVELOPMENT' },
  { vi: 'CONG NGHE THONG TIN', en: 'INFORMATION TECHNOLOGY' },
  { vi: 'CHUYEN PHAT NHANH QUOC TE', en: 'INTERNATIONAL EXPRESS' },
  { vi: 'THUONG MAI QUOC TE', en: 'INTERNATIONAL TRADING' },
  { vi: 'VAN TAI QUOC TE', en: 'INTERNATIONAL TRANSPORT' },
  { vi: 'GIAO NHAN QUOC TE', en: 'INTERNATIONAL FORWARDING' },
  { vi: 'DU LICH QUOC TE', en: 'INTERNATIONAL TOURISM' },
  { vi: 'GIAO DUC QUOC TE', en: 'INTERNATIONAL EDUCATION' },
  { vi: 'HOP TAC QUOC TE', en: 'INTERNATIONAL COOPERATION' },
  { vi: 'XUAT NHAP KHAU', en: 'IMPORT EXPORT' },
  { vi: 'XUAT KHAU VA NHAP KHAU', en: 'IMPORT AND EXPORT' },
  { vi: 'VAT LIEU XAY DUNG', en: 'CONSTRUCTION MATERIALS' },
  { vi: 'XAY DUNG CONG TRINH DAN DUNG', en: 'CIVIL CONSTRUCTION' },
  { vi: 'XAY DUNG CONG TRINH', en: 'CONSTRUCTION WORKS' },
  { vi: 'XAY DUNG DAN DUNG', en: 'CIVIL CONSTRUCTION' },
  { vi: 'XAY DUNG CONG NGHIEP', en: 'INDUSTRIAL CONSTRUCTION' },
  { vi: 'XAY DUNG CO BAN', en: 'BASIC CONSTRUCTION' },
  { vi: 'TRANG TRI NOI THAT', en: 'INTERIOR DECORATION' },
  { vi: 'THIET KE NOI THAT', en: 'INTERIOR DESIGN' },
  { vi: 'THIET KE XAY DUNG', en: 'CONSTRUCTION DESIGN' },
  { vi: 'GIAI PHAP CONG NGHE', en: 'TECHNOLOGY SOLUTIONS' },
  { vi: 'CHUYEN DOI SO', en: 'DIGITAL TRANSFORMATION' },
  { vi: 'TU VAN DAU TU', en: 'INVESTMENT CONSULTING' },
  { vi: 'TU VAN THIET KE', en: 'DESIGN CONSULTANCY' },
  { vi: 'TU VAN XAY DUNG', en: 'CONSTRUCTION CONSULTING' },
  { vi: 'TU VAN QUAN LY', en: 'MANAGEMENT CONSULTING' },
  { vi: 'TU VAN DOANH NGHIEP', en: 'BUSINESS CONSULTING' },
  { vi: 'TU VAN TAI CHINH', en: 'FINANCIAL CONSULTING' },
  { vi: 'TU VAN GIAO DUC', en: 'EDUCATION CONSULTING' },
  { vi: 'TU VAN DU HOC', en: 'STUDY ABROAD CONSULTING' },
  { vi: 'TU VAN THUE', en: 'TAX CONSULTING' },
  { vi: 'TU VAN LUAT', en: 'LEGAL CONSULTING' },
  { vi: 'DAU TU PHAT TRIEN DO THI', en: 'URBAN INVESTMENT AND DEVELOPMENT' },
  { vi: 'PHAT TRIEN DO THI', en: 'URBAN DEVELOPMENT' },
  { vi: 'DAU TU PHAT TRIEN', en: 'INVESTMENT DEVELOPMENT' },
  { vi: 'DAU TU XAY DUNG', en: 'CONSTRUCTION INVESTMENT' },
  { vi: 'DAU TU TAI CHINH', en: 'FINANCIAL INVESTMENT' },
  { vi: 'DAU TU THUONG MAI', en: 'INVESTMENT TRADING' },
  { vi: 'BAT DONG SAN', en: 'REAL ESTATE' },
  { vi: 'CO KHI CHE TAO', en: 'MECHANICAL MANUFACTURING' },
  { vi: 'NANG LUONG TAI TAO', en: 'RENEWABLE ENERGY' },
  { vi: 'NANG LUONG MAT TROI', en: 'SOLAR ENERGY' },
  { vi: 'CHUYEN PHAT NHANH', en: 'EXPRESS DELIVERY' },
  { vi: 'GIAO NHAN VAN TAI', en: 'FREIGHT FORWARDING' },
  { vi: 'VAN TAI HANG HOA', en: 'CARGO TRANSPORT' },
  { vi: 'VAN TAI DUONG BO', en: 'ROAD TRANSPORT' },
  { vi: 'VAN TAI BIEN', en: 'MARITIME TRANSPORT' },
  { vi: 'VAN TAI DUONG BIEN', en: 'MARITIME TRANSPORT' },
  { vi: 'VAN TAI HANH KHACH', en: 'PASSENGER TRANSPORT' },
  { vi: 'TO CHUC SU KIEN', en: 'EVENT ORGANIZATION' },
  { vi: 'VE SINH CONG NGHIEP', en: 'INDUSTRIAL CLEANING' },
  { vi: 'DICH VU BAO VE', en: 'SECURITY SERVICES' },
  { vi: 'BAO VE AN NINH', en: 'SECURITY' },
  { vi: 'THIET BI Y TE', en: 'MEDICAL EQUIPMENT' },
  { vi: 'THIET BI DIEN TU', en: 'ELECTRONIC EQUIPMENT' },
  { vi: 'THIET BI DIEN', en: 'ELECTRICAL EQUIPMENT' },
  { vi: 'THIET BI CONG NGHIEP', en: 'INDUSTRIAL EQUIPMENT' },
  { vi: 'MAY MOC THIET BI', en: 'MACHINERY AND EQUIPMENT' },
  { vi: 'CHAM SOC SUC KHOE', en: 'HEALTHCARE' },
  { vi: 'DO GO MY NGHE', en: 'FINE ART WOODWORK' },
  { vi: 'MAY MAC XUAT KHAU', en: 'GARMENT EXPORT' },
  { vi: 'NONG NGHIEP CONG NGHE CAO', en: 'HIGH-TECH AGRICULTURE' },
  { vi: 'NONG LAM THUY SAN', en: 'AGRICULTURE FORESTRY AND FISHERIES' },
  { vi: 'THUC PHAM CHUC NANG', en: 'FUNCTIONAL FOOD' },
  { vi: 'BAO HIEM NHAN THO', en: 'LIFE INSURANCE' },
  { vi: 'KHO BAI', en: 'WAREHOUSING' },
  { vi: 'GIAO NHAN', en: 'FORWARDING' },
  { vi: 'VAN TAI', en: 'TRANSPORT' },
  { vi: 'VAN CHUYEN', en: 'TRANSPORT' },
  { vi: 'THUONG MAI', en: 'TRADING' },
  { vi: 'DICH VU', en: 'SERVICES' },
  { vi: 'XAY DUNG', en: 'CONSTRUCTION' },
  { vi: 'SAN XUAT', en: 'PRODUCTION' },
  { vi: 'CHE BIEN', en: 'PROCESSING' },
  { vi: 'PHAN PHOI', en: 'DISTRIBUTION' },
  { vi: 'KINH DOANH', en: 'TRADING' },
  { vi: 'DAU TU', en: 'INVESTMENT' },
  { vi: 'PHAT TRIEN', en: 'DEVELOPMENT' },
  { vi: 'TU VAN', en: 'CONSULTING' },
  { vi: 'THIET KE', en: 'DESIGN' },
  { vi: 'THI CONG', en: 'CONSTRUCTION' },
  { vi: 'CONG NGHE', en: 'TECHNOLOGY' },
  { vi: 'PHAN MEM', en: 'SOFTWARE' },
  { vi: 'VIEN THONG', en: 'TELECOMMUNICATIONS' },
  { vi: 'TRUYEN THONG', en: 'MEDIA' },
  { vi: 'QUANG CAO', en: 'ADVERTISING' },
  { vi: 'GIAO DUC', en: 'EDUCATION' },
  { vi: 'DAO TAO', en: 'TRAINING' },
  { vi: 'DU LICH', en: 'TOURISM' },
  { vi: 'KHACH SAN', en: 'HOTEL' },
  { vi: 'NHA HANG', en: 'RESTAURANT' },
  { vi: 'KE TOAN', en: 'ACCOUNTING' },
  { vi: 'KIEM TOAN', en: 'AUDITING' },
  { vi: 'TAI CHINH', en: 'FINANCE' },
  { vi: 'BAO HIEM', en: 'INSURANCE' },
  { vi: 'KY THUAT', en: 'ENGINEERING' },
  { vi: 'CO KHI', en: 'MECHANICAL' },
  { vi: 'DIEN TU', en: 'ELECTRONICS' },
  { vi: 'DIEN LANH', en: 'REFRIGERATION' },
  { vi: 'TU DONG HOA', en: 'AUTOMATION' },
  { vi: 'NOI THAT', en: 'INTERIOR' },
  { vi: 'KIEN TRUC', en: 'ARCHITECTURE' },
  { vi: 'HA TANG', en: 'INFRASTRUCTURE' },
  { vi: 'DO THI', en: 'URBAN' },
  { vi: 'MOI TRUONG', en: 'ENVIRONMENT' },
  { vi: 'NANG LUONG', en: 'ENERGY' },
  { vi: 'NONG NGHIEP', en: 'AGRICULTURE' },
  { vi: 'CONG NGHIEP', en: 'INDUSTRY' },
  { vi: 'NONG SAN', en: 'AGRICULTURAL PRODUCTS' },
  { vi: 'THUY SAN', en: 'SEAFOOD' },
  { vi: 'HAI SAN', en: 'SEAFOOD' },
  { vi: 'LAM SAN', en: 'FORESTRY PRODUCTS' },
  { vi: 'THUC PHAM', en: 'FOOD' },
  { vi: 'DUOC PHAM', en: 'PHARMACEUTICALS' },
  { vi: 'MY PHAM', en: 'COSMETICS' },
  { vi: 'Y TE', en: 'MEDICAL' },
  { vi: 'DET MAY', en: 'TEXTILE AND GARMENT' },
  { vi: 'MAY MAC', en: 'GARMENT' },
  { vi: 'GIAY DA', en: 'FOOTWEAR' },
  { vi: 'BAO BI', en: 'PACKAGING' },
  { vi: 'IN AN', en: 'PRINTING' },
  { vi: 'SAT THEP', en: 'IRON AND STEEL' },
  { vi: 'HOA CHAT', en: 'CHEMICALS' },
  { vi: 'NHAN LUC', en: 'HUMAN RESOURCES' },
  { vi: 'AN NINH', en: 'SECURITY' },
  { vi: 'BAO VE', en: 'SECURITY' },
  { vi: 'QUOC TE', en: 'INTERNATIONAL' },
  { vi: 'TOAN CAU', en: 'GLOBAL' },
  { vi: 'TAP DOAN', en: 'GROUP' },
  { vi: 'HANG HAI', en: 'MARITIME' },
  { vi: 'HANG KHONG', en: 'AVIATION' },
  { vi: 'DO GO', en: 'WOODEN FURNITURE' },
  { vi: 'VAT TU', en: 'MATERIALS' },
  { vi: 'THIET BI', en: 'EQUIPMENT' },
  { vi: 'THEP', en: 'STEEL' },
  { vi: 'NHUA', en: 'PLASTICS' },
  { vi: 'LUAT', en: 'LAW' },
  // Common Vietnamese business abbreviations (only matched safely when tokens remain for proper name)
  { vi: 'CNTT', en: 'INFORMATION TECHNOLOGY', allowShort: true },
  { vi: 'VLXD', en: 'CONSTRUCTION MATERIALS', allowShort: true },
  { vi: 'XNK', en: 'IMPORT EXPORT', allowShort: true },
  { vi: 'BDS', en: 'REAL ESTATE', allowShort: true },
  { vi: 'TM', en: 'TRADING', allowShort: true },
  { vi: 'DV', en: 'SERVICES', allowShort: true },
  { vi: 'XD', en: 'CONSTRUCTION', allowShort: true },
  { vi: 'SX', en: 'PRODUCTION', allowShort: true },
  { vi: 'VT', en: 'TRANSPORT', allowShort: true },
  { vi: 'TV', en: 'CONSULTING', allowShort: true }
].sort((a, b) => b.vi.split(' ').length - a.vi.split(' ').length || b.vi.length - a.vi.length)

const TRAILING_ENGLISH_WORDS = new Set([
  'LOGISTICS',
  'HOLDINGS',
  'HOLDING',
  'GROUP',
  'TECH',
  'TECHNOLOGY',
  'TECHNOLOGIES',
  'SOLUTIONS',
  'SOLUTION',
  'SERVICES',
  'SERVICE',
  'TRADING',
  'CONSTRUCTION',
  'CONSULTING',
  'CONSULTANCY',
  'MEDIA',
  'DIGITAL',
  'SYSTEMS',
  'SYSTEM',
  'GLOBAL',
  'INTERNATIONAL',
  'PHARMA',
  'FOOD',
  'FOODS',
  'EXPRESS',
  'VENTURES',
  'CAPITAL',
  'LAND',
  'HOMES',
  'STUDIO',
  'AGENCY',
  'ACCOUNTING',
  'LAW',
  'CARGO',
  'FREIGHT',
  'ENGINEERING'
])

export function getLegalStrings(
  legalType: DetectedLegalType,
  variant: LegalFormatVariant = 'standard'
): { labelVi: string; fullEn: string; abbrEn: string; shorterAbbrEn: string } {
  switch (legalType) {
    case 'tnhh_mtv':
      if (variant === 'one_member') {
        return {
          labelVi: 'Công ty TNHH MTV',
          fullEn: 'ONE MEMBER COMPANY LIMITED',
          abbrEn: 'ONE MEMBER CO., LTD',
          shorterAbbrEn: 'CO., LTD.'
        }
      }
      if (variant === 'alt_legal') {
        return {
          labelVi: 'Công ty TNHH MTV',
          fullEn: 'SINGLE MEMBER LIMITED LIABILITY COMPANY',
          abbrEn: 'LLC',
          shorterAbbrEn: 'LLC'
        }
      }
      return {
        labelVi: 'Công ty TNHH MTV',
        fullEn: 'COMPANY LIMITED',
        abbrEn: 'CO., LTD',
        shorterAbbrEn: 'CO., LTD.'
      }
    case 'tnhh':
      if (variant === 'alt_legal') {
        return {
          labelVi: 'Công ty TNHH',
          fullEn: 'LIMITED LIABILITY COMPANY',
          abbrEn: 'LLC',
          shorterAbbrEn: 'LLC'
        }
      }
      return {
        labelVi: 'Công ty TNHH',
        fullEn: 'COMPANY LIMITED',
        abbrEn: 'CO., LTD',
        shorterAbbrEn: 'CO., LTD.'
      }
    case 'co_phan':
      if (variant === 'alt_legal') {
        return {
          labelVi: 'Công ty Cổ phần',
          fullEn: 'CORPORATION',
          abbrEn: 'CORP.',
          shorterAbbrEn: 'CORP.'
        }
      }
      return {
        labelVi: 'Công ty Cổ phần',
        fullEn: 'JOINT STOCK COMPANY',
        abbrEn: 'JSC',
        shorterAbbrEn: 'JSC'
      }
    case 'tu_nhan':
      return {
        labelVi: 'Doanh nghiệp tư nhân',
        fullEn: 'PRIVATE ENTERPRISE',
        abbrEn: 'PRIVATE ENTERPRISE',
        shorterAbbrEn: 'P.E'
      }
    case 'hop_danh':
      return {
        labelVi: 'Công ty Hợp danh',
        fullEn: 'PARTNERSHIP COMPANY',
        abbrEn: 'PARTNERSHIP',
        shorterAbbrEn: 'PARTNERSHIP'
      }
    case 'tap_doan':
      return {
        labelVi: 'Tập đoàn / Tổng công ty',
        fullEn: 'CORPORATION',
        abbrEn: 'CORP.',
        shorterAbbrEn: 'CORP.'
      }
    case 'ho_kinh_doanh':
      return {
        labelVi: 'Hộ kinh doanh',
        fullEn: 'BUSINESS HOUSEHOLD',
        abbrEn: 'BUSINESS HOUSEHOLD',
        shorterAbbrEn: 'BH'
      }
    case 'none':
    default:
      return {
        labelVi: 'Chưa xác định loại hình',
        fullEn: '',
        abbrEn: '',
        shorterAbbrEn: ''
      }
  }
}

function makeInitials(wordsText: string): string {
  const words = wordsText
    .replace(/[^A-Z0-9\s]/gi, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && w !== 'AND')
  return words.map((w) => (/^\d+$/.test(w) ? w : w.charAt(0).toUpperCase())).join('')
}

function cleanSpaces(input: string): string {
  return input.replace(/\s+/g, ' ').trim()
}

export function translateCompanyName(rawInput: string, options: TranslateOptions = {}): CompanyTranslationResult {
  const cleanedRaw = rawInput.replace(/^[\s"'“”]+|[\s"'“”]+$/g, '').replace(/\s+/g, ' ').trim()
  const normalizedUpper = normalizeMatchKey(cleanedRaw)

  if (!cleanedRaw) {
    return {
      rawInput: '',
      normalizedVi: '',
      unitPrefixVi: '',
      unitPrefixEn: '',
      detectedLegalType: 'none',
      effectiveLegalType: 'none',
      legalLabelVi: 'Chưa xác định',
      legalFullEn: '',
      legalAbbrEn: '',
      legalShorterAbbrEn: '',
      properNameVi: '',
      properNameEn: '',
      industriesMatched: [],
      industriesEn: '',
      countryVi: '',
      countryEn: '',
      englishName: '',
      shortName: '',
      shorterName: '',
      alternatives: []
    }
  }

  let workingKey = normalizedUpper
  // Keep `&` tokenized smoothly when surrounded by spaces (e.g., TM & DV -> TM AND_OP DV)
  const rawTokenKey = stripVietnameseDiacritics(cleanedRaw)
    .toUpperCase()
    .replace(/[.,;:()[\]"'“”‘’]/g, ' ')
    .replace(/\s+-\s+/g, ' ')
    .replace(/\s+\/\s+/g, ' ')
    .replace(/\s*&\s*/g, (m, offset, full) => {
      const prev = full[offset - 1] || ' '
      const next = full[offset + m.length] || ' '
      return /\s/.test(prev) || /\s/.test(next) ? ' VA ' : '&'
    })
    .replace(/\s+/g, ' ')
    .trim()

  workingKey = rawTokenKey

  // 1. Detect unit prefix (Chi nhánh / VPĐD / Địa điểm kinh doanh)
  let unitPrefixVi = ''
  let unitPrefixEn = ''
  for (const unit of UNIT_PREFIXES) {
    if (workingKey.startsWith(unit.key + ' ')) {
      unitPrefixVi = unit.vi
      unitPrefixEn = unit.en
      workingKey = workingKey.slice(unit.key.length).trim()
      break
    }
  }

  // 2. Detect legal form (at start, or if found with "CONG TY ...")
  let detectedLegalType: DetectedLegalType = 'none'
  let hasGroupFromLegal = false

  // Sort legal patterns by length desc so longer patterns always win
  const sortedLegalChoices = LEGAL_PATTERNS.flatMap((group) =>
    group.patternKeys.map((k) => ({ type: group.type, key: k }))
  ).sort((a, b) => b.key.length - a.key.length)

  for (const item of sortedLegalChoices) {
    if (workingKey === item.key || workingKey.startsWith(item.key + ' ')) {
      detectedLegalType = item.type
      if (item.key.endsWith('TAP DOAN')) {
        hasGroupFromLegal = true
      }
      workingKey = workingKey.slice(item.key.length).trim()
      break
    }
  }

  // Remove accidental leading connector/dash after legal form (with word boundary so VAN TAI is untouched)
  workingKey = workingKey.replace(/^(?:VA\b\s*|[-/]+\s*)+/, '').trim()

  // 3. Detect country suffix ("VIET NAM" / "TAI VIET NAM") at the end
  let countryVi = ''
  let countryEn = ''
  if (workingKey === 'TAI VIET NAM' || workingKey.endsWith(' TAI VIET NAM')) {
    countryVi = 'Việt Nam'
    countryEn = 'VIETNAM'
    workingKey = workingKey.slice(0, workingKey.length - 'TAI VIET NAM'.length).trim()
  } else if (workingKey === 'VIET NAM' || workingKey.endsWith(' VIET NAM')) {
    countryVi = 'Việt Nam'
    countryEn = 'VIETNAM'
    workingKey = workingKey.slice(0, workingKey.length - 'VIET NAM'.length).trim()
  } else if (workingKey === 'VIETNAM' || workingKey.endsWith(' VIETNAM')) {
    countryVi = 'Việt Nam'
    countryEn = 'VIETNAM'
    workingKey = workingKey.slice(0, workingKey.length - 'VIETNAM'.length).trim()
  }

  // 4. Parse leading Vietnamese industry phrases + connectors (preserving remaining proper name)
  const tokens = workingKey ? workingKey.split(/\s+/).filter(Boolean) : []
  const industriesMatched: Array<{ vi: string; en: string }> = []
  let idx = 0

  while (idx < tokens.length) {
    // Skip leading connector ONLY between matched industry entries
    if ((tokens[idx] === 'VA' || tokens[idx] === '-') && industriesMatched.length > 0) {
      // Check if next tokens match another industry phrase
      const nextSlice = tokens.slice(idx + 1).join(' ')
      const nextMatch = SECTOR_PHRASES.find((entry) => {
        const words = entry.vi.split(' ')
        if (idx + 1 + words.length >= tokens.length && countryEn === '') {
          // Avoid consuming all remaining tokens if there would be no proper name left
          return false
        }
        return nextSlice === entry.vi || nextSlice.startsWith(entry.vi + ' ')
      })
      if (nextMatch) {
        if (options.keepAndConnector ?? true) {
          industriesMatched.push({ vi: 'VÀ', en: 'AND' })
        }
        idx += 1
        continue
      }
      break
    }

    const remainingSlice = tokens.slice(idx).join(' ')
    const matched = SECTOR_PHRASES.find((entry) => {
      const words = entry.vi.split(' ')
      const isExactOrPrefix = remainingSlice === entry.vi || remainingSlice.startsWith(entry.vi + ' ')
      if (!isExactOrPrefix) return false
      // Always keep at least 1 token for proper name (unless countryEn exists or single-word brand)
      const remainingAfterMatch = tokens.length - (idx + words.length)
      if (remainingAfterMatch <= 0 && !countryEn) {
        return false
      }
      if (entry.allowShort && remainingAfterMatch <= 0) {
        return false
      }
      return true
    })

    if (!matched) {
      break
    }

    industriesMatched.push({ vi: matched.vi, en: matched.en })
    idx += matched.vi.split(' ').length
  }

  // Remove dangling connector at the end of industriesMatched
  while (industriesMatched.length > 0 && industriesMatched[industriesMatched.length - 1].en === 'AND') {
    industriesMatched.pop()
  }

  let properTokens = tokens.slice(idx)
  // Restore `&` nicely if it was turned into VA inside proper name
  properTokens = properTokens.map((t) => (t === 'VA' ? '&' : t))

  // Check if properTokens ends with already-English sector suffixes like LOGISTICS / HOLDINGS / GROUP
  const trailingEnWords: string[] = []
  while (properTokens.length > 1) {
    const last = properTokens[properTokens.length - 1]
    if (TRAILING_ENGLISH_WORDS.has(last)) {
      trailingEnWords.unshift(last)
      properTokens.pop()
    } else {
      break
    }
  }

  const properNameVi = properTokens.join(' ')
  const properNameEnAuto = properNameVi

  // Apply custom overrides if user edited any segment
  const properNameEn = (options.customProperEn !== undefined ? options.customProperEn : properNameEnAuto).trim().toUpperCase()
  const countryEnFinal = (options.customCountryEn !== undefined ? options.customCountryEn : countryEn).trim().toUpperCase()
  const autoIndustriesParts = [
    ...trailingEnWords,
    ...industriesMatched.map((i) => i.en),
    ...(hasGroupFromLegal ? ['GROUP'] : [])
  ]
  const autoIndustriesStr = cleanSpaces(autoIndustriesParts.join(' '))
  const industriesEnFinal = (
    options.customIndustriesEn !== undefined ? options.customIndustriesEn : autoIndustriesStr
  )
    .trim()
    .toUpperCase()

  const effectiveLegalType: DetectedLegalType =
    options.legalOverride && options.legalOverride !== 'auto' ? options.legalOverride : detectedLegalType

  const legalStrings = getLegalStrings(effectiveLegalType, options.legalVariant || 'standard')

  // Core body before legal type: [ProperName] + [Country] + [Industries]
  const fullPrefixBody = cleanSpaces([properNameEn, countryEnFinal, industriesEnFinal].filter(Boolean).join(' '))
  const fullBodyWithLegal = cleanSpaces([fullPrefixBody, legalStrings.fullEn].filter(Boolean).join(' '))
  const englishName = unitPrefixEn ? cleanSpaces(`${unitPrefixEn} ${fullBodyWithLegal}`) : fullBodyWithLegal

  // Abbreviation logic matching VN legal practice + user's ChatGPT reference:
  // 1) If company has Country (VIETNAM): shortName keeps "[Proper] VIETNAM [LEGAL_ABBR]", shorter replaces VIETNAM -> VN + "[LEGAL_SHORTER_ABBR]"
  //    e.g., NONO VIETNAM COMPANY LIMITED -> shortName: "NONO VIETNAM CO., LTD", shorterName: "NONO VN CO., LTD."
  // 2) If company has NO Country & HAS Industries (e.g., VIEN PHAT CONSTRUCTION TRADING COMPANY LIMITED):
  //    shortName: "VIEN PHAT CONSTRUCTION TRADING CO., LTD", shorterName: "VPCT CO., LTD" (initials of full prefix + abbr)
  // 3) If company has neither Country nor Industries (e.g., BONG SEN COMPANY LIMITED):
  //    shortName: "BONG SEN CO., LTD", shorterName: "BS CO., LTD." (or keep single word "NONO CO., LTD.")
  let shortName = ''
  let shorterName = ''

  const abbrSuffix = legalStrings.abbrEn
  const shorterAbbrSuffix = legalStrings.shorterAbbrEn || abbrSuffix

  if (countryEnFinal) {
    shortName = cleanSpaces([properNameEn, countryEnFinal, abbrSuffix].filter(Boolean).join(' '))
    const countryShort = countryEnFinal === 'VIETNAM' ? 'VN' : makeInitials(countryEnFinal) || countryEnFinal
    shorterName = cleanSpaces([properNameEn, countryShort, shorterAbbrSuffix].filter(Boolean).join(' '))
  } else if (industriesEnFinal) {
    shortName = cleanSpaces([fullPrefixBody, abbrSuffix].filter(Boolean).join(' '))
    const initials = makeInitials(fullPrefixBody)
    shorterName = cleanSpaces([initials, abbrSuffix].filter(Boolean).join(' '))
  } else {
    shortName = cleanSpaces([properNameEn, abbrSuffix].filter(Boolean).join(' '))
    const properWordCount = properNameEn ? properNameEn.split(/\s+/).filter(Boolean).length : 0
    const compactProper = properWordCount >= 2 ? makeInitials(properNameEn) : properNameEn
    shorterName = cleanSpaces([compactProper, shorterAbbrSuffix].filter(Boolean).join(' '))
  }

  if (unitPrefixEn) {
    shortName = cleanSpaces(`${unitPrefixEn} ${shortName}`)
    shorterName = cleanSpaces(`${unitPrefixEn} ${shorterName}`)
  }

  // Build extra clean alternatives (deduplicated)
  const rawAlts: Array<{ label: string; value: string }> = []
  const addAlt = (label: string, value: string) => {
    const clean = cleanSpaces(value)
    if (!clean) return
    if (clean === englishName || clean === shortName || clean === shorterName) return
    if (rawAlts.some((a) => a.value === clean)) return
    rawAlts.push({ label, value: clean })
  }

  if (industriesEnFinal && countryEnFinal && abbrSuffix) {
    addAlt('Đầy đủ + viết tắt loại hình', [fullPrefixBody, abbrSuffix].filter(Boolean).join(' '))
  }
  if (industriesEnFinal && properNameEn && abbrSuffix) {
    addAlt('Giữ tên thương hiệu', [properNameEn, abbrSuffix].filter(Boolean).join(' '))
  }
  const allInitials = makeInitials(fullPrefixBody)
  if (allInitials && allInitials.length >= 2 && abbrSuffix) {
    addAlt('Viết tắt chữ cái đầu', `${allInitials} ${abbrSuffix}`)
  }
  if (effectiveLegalType === 'tnhh' || effectiveLegalType === 'tnhh_mtv') {
    addAlt('Dạng LLC (Mỹ)', [fullPrefixBody, 'LLC'].filter(Boolean).join(' '))
    if (effectiveLegalType === 'tnhh_mtv') {
      addAlt('Ghi rõ One Member', [fullPrefixBody, 'ONE MEMBER COMPANY LIMITED'].filter(Boolean).join(' '))
    }
  } else if (effectiveLegalType === 'co_phan') {
    addAlt('Dạng J.S.C có dấu chấm', [fullPrefixBody, 'J.S.C'].filter(Boolean).join(' '))
    addAlt('Dạng Corporation', [fullPrefixBody, 'CORPORATION'].filter(Boolean).join(' '))
  }
  if (industriesMatched.some((i) => i.en === 'SERVICES' || i.en === 'TRADING')) {
    addAlt(
      'Đảo ngành + "and"',
      [
        properNameEn,
        countryEnFinal,
        industriesEnFinal.replace('TRADING SERVICES', 'TRADING AND SERVICES'),
        legalStrings.fullEn
      ]
        .filter(Boolean)
        .join(' ')
    )
  }

  return {
    rawInput: cleanedRaw,
    normalizedVi: normalizedUpper,
    unitPrefixVi,
    unitPrefixEn,
    detectedLegalType,
    effectiveLegalType,
    legalLabelVi: legalStrings.labelVi,
    legalFullEn: legalStrings.fullEn,
    legalAbbrEn: legalStrings.abbrEn,
    legalShorterAbbrEn: legalStrings.shorterAbbrEn,
    properNameVi,
    properNameEn,
    industriesMatched,
    industriesEn: industriesEnFinal,
    countryVi,
    countryEn: countryEnFinal,
    englishName,
    shortName,
    shorterName,
    alternatives: rawAlts.slice(0, 6)
  }
}
