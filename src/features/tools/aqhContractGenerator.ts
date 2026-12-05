export type AqhContractType = 'chay' | 'thue'

export interface AqhPartyInfo {
  companyName: string
  address: string
  representative: string
  position: string
  phone: string
  taxCode: string
  bankAccount: string
}

export interface AqhContractInput {
  type: AqhContractType
  contractNo: string
  signDate: string // YYYY-MM-DD
  expiryDate: string // DD/MM/YYYY
  customer: AqhPartyInfo
}

export const AQH_COMPANY_INFO: AqhPartyInfo = {
  companyName: 'CÔNG TY TNHH THƯƠNG MẠI VÀ DỊCH VỤ VẬN TẢI ANH QUANG HUY',
  address: '25 Lê Tự Nhất Thống, Phường Hải Vân, Thành phố Đà Nẵng, Việt Nam',
  representative: 'Ông PHẠM VĂN HƯNG',
  position: 'Giám đốc',
  phone: '0977 569 875',
  taxCode: '0402206392',
  bankAccount: '1376 797979 tại Ngân hàng TMCP Quân Đội – Chi nhánh Nam Đà Nẵng',
}

export const SAMPLE_CUSTOMER_RAW = `CÔNG TY CỔ PHẦN WILSON HÒA BÌNH
Địa chỉ\t: Thôn Sỏi, Xã An Nghĩa, Tỉnh Phú Thọ, Việt Nam
Đại diện\t: Ông PHẠM HOÀI VIỆT          Chức vụ: Tổng Giám đốc
Điện thoại\t: 0218 390 5000
Mã số thuế\t: 5400466771
Tài khoản\t: 1022607651 tại Ngân hàng Vietcombank – CN Hà Nội; 1462 201 017 410 tại Ngân hàng Agribank – CN Tây Đô – Hà Nội`

function normNfc(s: string): string {
  return String(s || '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
}

function stripDiacritics(s: string): string {
  return s
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

export function extractShortCompanyNameNoDiacritics(companyName: string): string {
  const noAccent = stripDiacritics(companyName)
    .toUpperCase()
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  const stripped = noAccent
    .replace(
      /^(CONG TY\s+(TNHH\s+(MOT THANH VIEN|MTV)|TRACH NHIEM HUU HAN\s+(MOT THANH VIEN|MTV)|TNHH|TRACH NHIEM HUU HAN|CO PHAN|CP|HOP DANH)|DOANH NGHIEP TU NHAN|DNTN|HO KINH DOANH|HKD|HOP TAC XA|HTX|CONG TY)\s+/i,
      ''
    )
    .trim()

  return stripped || noAccent || 'KHACH HANG'
}

export function buildAqhContractBaseFileName(
  type: AqhContractType,
  companyName: string,
  year: string,
  month: string,
  day: string
): string {
  const shortName = extractShortCompanyNameNoDiacritics(companyName)
  const dateTag = `${year}${month}${day}`
  return type === 'chay'
    ? `HDVC_${shortName}_AQH_CHAY_${dateTag}`
    : `HDVC_AQH_${shortName}_THUE_${dateTag}`
}

function formatSignerLabel(representative: string, position: string): string {
  const cleanName = normNfc(representative)
    .replace(/^(Ông|Bà|Anh|Chị|Mr\.?|Ms\.?|Mrs\.?)\s+/i, '')
    .trim()
    .toUpperCase()
  if (!cleanName) return ''

  const posNorm = stripDiacritics(position).toLowerCase().trim()
  if (posNorm.includes('tong giam doc')) return `TGĐ. ${cleanName}`
  if (posNorm.includes('pho giam doc')) return `PGĐ. ${cleanName}`
  if (posNorm.includes('giam doc')) return `GĐ. ${cleanName}`
  return cleanName
}

export function buildCompanyAbbreviation(companyName: string): string {
  const cleaned = stripDiacritics(companyName)
    .toUpperCase()
    .replace(
      /\b(CONG TY|TNHH|MTV|MOT THANH VIEN|CO PHAN|CP|THUONG MAI|DICH VU|TM|DV|VAN TAI|SAN XUAT|SX|DAU TU|XAY DUNG|VA|VN|VIET NAM)\b/g,
      ' '
    )
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!cleaned) return 'KH'
  const words = cleaned.split(' ').filter(Boolean)
  if (words.length === 1) return words[0].slice(0, 4)
  return words
    .slice(0, 4)
    .map((w) => w[0])
    .join('')
}

export function buildSuggestedContractNo(
  type: AqhContractType,
  companyName: string,
  signDate: string
): string {
  const parts = signDate.split('-')
  const mm = parts[1] || String(new Date().getMonth() + 1).padStart(2, '0')
  const yy = (parts[0] || String(new Date().getFullYear())).slice(-2)
  const abbr = buildCompanyAbbreviation(companyName)
  return type === 'chay' ? `${mm}${yy}-HĐVC/${abbr}-AQH` : `${mm}${yy}-HĐVC/AQH-${abbr}`
}

export function parseCustomerInfoBlock(raw: string): AqhPartyInfo {
  const result: AqhPartyInfo = {
    companyName: '',
    address: '',
    representative: '',
    position: '',
    phone: '',
    taxCode: '',
    bankAccount: '',
  }

  const lines = raw
    .normalize('NFC')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  for (const line of lines) {
    const lower = stripDiacritics(line).toLowerCase()

    const colonIdx = line.indexOf(':')
    const labelPart = colonIdx > 0 ? stripDiacritics(line.slice(0, colonIdx)).toLowerCase().trim() : ''
    const valuePart = colonIdx > 0 ? line.slice(colonIdx + 1).replace(/\s+/g, ' ').trim() : ''

    if (
      !result.companyName &&
      (lower.startsWith('cong ty') ||
        lower.startsWith('doanh nghiep') ||
        lower.startsWith('ho kinh doanh') ||
        lower.startsWith('hop tac xa') ||
        colonIdx === -1)
    ) {
      if (colonIdx > 0 && (labelPart.includes('ten') || labelPart.includes('cong ty') || labelPart.includes('ben'))) {
        result.companyName = valuePart.toUpperCase()
      } else if (colonIdx === -1) {
        result.companyName = normNfc(line).toUpperCase()
      }
      continue
    }

    if (labelPart.includes('dia chi')) {
      result.address = valuePart
    } else if (labelPart.includes('dai dien')) {
      const chucVuMatch = valuePart.match(/^(.*?)\s*Chức\s*vụ\s*:\s*(.+)$/i)
      if (chucVuMatch) {
        result.representative = normNfc(chucVuMatch[1])
        result.position = normNfc(chucVuMatch[2])
      } else {
        result.representative = valuePart
      }
    } else if (labelPart.includes('chuc vu')) {
      result.position = valuePart
    } else if (labelPart.includes('dien thoai') || labelPart === 'sdt' || labelPart === 'dt') {
      result.phone = valuePart
    } else if (labelPart.includes('ma so thue') || labelPart === 'mst') {
      result.taxCode = valuePart
    } else if (labelPart.includes('tai khoan') || labelPart === 'stk') {
      result.bankAccount = valuePart
    } else if (!result.companyName && valuePart) {
      result.companyName = valuePart.toUpperCase()
    }
  }

  return result
}

export interface FormattedContractModel {
  type: AqhContractType
  contractNo: string
  day: string
  month: string
  year: string
  expiryDate: string
  sideA: AqhPartyInfo
  sideB: AqhPartyInfo
  leftSigner: string
  rightSigner: string
  dieu2ConditionText: string
  dieu31Bullets: string[]
  dieu32Bullets: string[]
}

export function buildContractModel(input: AqhContractInput): FormattedContractModel {
  const [y, m, d] = (input.signDate || '').split('-')
  const now = new Date()
  const day = (d || String(now.getDate())).padStart(2, '0')
  const month = (m || String(now.getMonth() + 1)).padStart(2, '0')
  const year = y || String(now.getFullYear())

  const customer: AqhPartyInfo = {
    companyName: normNfc(input.customer.companyName).toUpperCase(),
    address: normNfc(input.customer.address),
    representative: normNfc(input.customer.representative),
    position: normNfc(input.customer.position),
    phone: normNfc(input.customer.phone),
    taxCode: normNfc(input.customer.taxCode),
    bankAccount: normNfc(input.customer.bankAccount),
  }

  const isChay = input.type === 'chay'
  const sideA = isChay ? customer : AQH_COMPANY_INFO
  const sideB = isChay ? AQH_COMPANY_INFO : customer
  const customerSigner = formatSignerLabel(customer.representative, customer.position)

  const dieu31Bullets = [
    'Bên A có trách nhiệm thông báo cho bên B số lượng hàng vận chuyển trước 01 ngày, địa điểm bốc hàng, chuẩn bị hàng đầy đủ như đã thông báo để bên B sử dụng loại xe phù hợp.',
    'Chuẩn bị chứng từ đầy đủ, hợp lệ, hợp pháp của hàng hóa vận chuyển giao cho bên B ngay sau khi hàng được xếp lên phương tiện vận chuyển của bên B.',
    'Phối hợp với bên nhận hàng để giải phóng xe ngay khi phương tiện vận chuyển đến địa điểm giao hàng.',
    'Thanh toán tiền vận chuyển đúng theo Điều 2 của Hợp đồng này.',
  ]

  if (isChay) {
    dieu31Bullets.push(
      'Trường hợp bên A không thanh toán đúng theo Điều 2 của Hợp đồng này thì phải trả lãi theo mức lãi suất nợ quá hạn trung bình trên thị trường tại thời điểm thanh toán.'
    )
  }

  const dieu32Bullets = [
    'Giới thiệu người đại diện nhận hàng và phương tiện vận chuyển thể hiện rõ: Họ tên, số CMND/CCCD, số điện thoại liên lạc của lái xe và biển số xe vận chuyển.',
    'Chịu trách nhiệm về kỹ thuật và pháp lý cho phương tiện vận tải; kiểm đếm hàng khi nhận hàng và đảm bảo hàng hóa an toàn, nguyên vẹn trong quá trình vận chuyển. Giao hàng đủ số lượng/khối lượng, đúng tiến độ, đúng địa điểm và đúng người nhận hàng theo yêu cầu của bên A. Trường hợp người ký nhận hàng không đúng với thông báo của bên A thì lái xe bên B phải thông báo để bên A xử lý ngay khi giao hàng.',
    'Trường hợp có sự cố phương tiện không vận chuyển tiếp tục được thì bên B phải có trách nhiệm sang hàng hóa sang phương tiện khác để đảm bảo giao hàng đúng thời hạn. Trường hợp bên B giao hàng chậm hơn thời hạn đã thỏa thuận, bên B phải chịu trách nhiệm đền bù thiệt hại cho bên A với mức tiền phạt là 5% giá trị cước của chuyến hàng đó trên mỗi ngày chậm giao hàng và không vượt quá 30% giá trị cước vận chuyển của chuyến hàng.',
    'Trường hợp phương tiện Bên B giao hàng nhưng hàng hóa bị hư hỏng, mất mát thì Bên B phải chịu trách nhiệm bồi thường cho bên A 100% giá trị hàng mất, hư hỏng theo giá trị trên Hóa Đơn bán hàng của bên A và các chi phí phát sinh do việc mất, hư hỏng này gây ra.',
    isChay
      ? 'Chuyển giao Biên bản giao nhận hàng hóa và chứng từ liên quan sau khi giao nhận hàng xong qua Fax, Mail hoặc Zalo ngay sau khi giao hàng xong và gửi trực tiếp chứng từ gốc cho bên A.'
      : 'Chuyển giao Biên bản giao nhận hàng hóa và chứng từ liên quan ngay sau khi giao nhận hàng xong qua Fax, Mail hoặc Zalo ngay sau khi giao hàng xong và gửi trực tiếp chứng từ gốc về địa chỉ trụ sở cho bên A.',
  ]

  return {
    type: input.type,
    contractNo: normNfc(input.contractNo) || buildSuggestedContractNo(input.type, customer.companyName, input.signDate),
    day,
    month,
    year,
    expiryDate: normNfc(input.expiryDate) || '31/12/2027',
    sideA,
    sideB,
    leftSigner: isChay ? customerSigner : 'GĐ. PHẠM VĂN HƯNG',
    rightSigner: isChay ? 'GĐ. PHẠM VĂN HƯNG' : customerSigner,
    dieu2ConditionText: isChay
      ? 'Sau khi thực hiện xong việc vận chuyển/cẩu, hai bên tiến hành quyết toán khối lượng thực tế vận chuyển/cẩu bằng văn bản hoặc email (bảng kê chi tiết vận chuyển/cẩu), bên B cung cấp cho bên A đầy đủ Biên bản giao nhận hàng hóa có xác nhận của các bên, Hóa đơn vận chuyển/cẩu, phiếu thu (nếu thanh toán bằng tiền mặt) và các giấy tờ khác có liên quan. Bên A thanh toán cho bên B kể từ ngày giao xong hàng và nhận đủ các chứng từ vận chuyển.'
      : 'Sau khi thực hiện xong việc vận chuyển/cẩu, hai bên tiến hành quyết toán khối lượng thực tế vận chuyển/cẩu bằng văn bản hoặc email (bảng kê chi tiết vận chuyển/cẩu), bên B cung cấp cho bên A đầy đủ Biên bản giao nhận hàng hóa có xác nhận của các bên, Hóa đơn vận chuyển/cẩu, phiếu thu (nếu thanh toán bằng tiền mặt) và các giấy tờ khác có liên quan. Bên A thanh toán cho bên B kể từ ngày giao xong hàng và nhận đủ các chứng từ vận chuyển do bên B cung cấp.',
    dieu31Bullets,
    dieu32Bullets,
  }
}

// ============================================================================
// Pure Browser ZIP (STORE method with standard CRC32) for zero-dependency .docx
// ============================================================================
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function createZipBlob(files: Array<{ name: string; content: string }>): Blob {
  const encoder = new TextEncoder()
  const localParts: Uint8Array[] = []
  const centralParts: Uint8Array[] = []
  let offset = 0

  for (const f of files) {
    const nameBytes = encoder.encode(f.name)
    const dataBytes = encoder.encode(f.content)
    const checksum = crc32(dataBytes)
    const size = dataBytes.length

    // Local file header (30 bytes + name)
    const lh = new Uint8Array(30 + nameBytes.length)
    const ldv = new DataView(lh.buffer)
    ldv.setUint32(0, 0x04034b50, true)
    ldv.setUint16(4, 20, true)
    ldv.setUint16(6, 0x0800, true) // UTF-8 filename flag
    ldv.setUint16(8, 0, true) // STORE (no compression)
    ldv.setUint16(10, 0, true)
    ldv.setUint16(12, 0, true)
    ldv.setUint32(14, checksum, true)
    ldv.setUint32(18, size, true)
    ldv.setUint32(22, size, true)
    ldv.setUint16(26, nameBytes.length, true)
    ldv.setUint16(28, 0, true)
    lh.set(nameBytes, 30)

    localParts.push(lh, dataBytes)

    // Central directory header (46 bytes + name)
    const ch = new Uint8Array(46 + nameBytes.length)
    const cdv = new DataView(ch.buffer)
    cdv.setUint32(0, 0x02014b50, true)
    cdv.setUint16(4, 20, true)
    cdv.setUint16(6, 20, true)
    cdv.setUint16(8, 0x0800, true)
    cdv.setUint16(10, 0, true)
    cdv.setUint16(12, 0, true)
    cdv.setUint16(14, 0, true)
    cdv.setUint32(16, checksum, true)
    cdv.setUint32(20, size, true)
    cdv.setUint32(24, size, true)
    cdv.setUint16(28, nameBytes.length, true)
    cdv.setUint16(30, 0, true)
    cdv.setUint16(32, 0, true)
    cdv.setUint16(34, 0, true)
    cdv.setUint16(36, 0, true)
    cdv.setUint32(38, 0, true)
    cdv.setUint32(42, offset, true)
    ch.set(nameBytes, 46)

    centralParts.push(ch)
    offset += lh.length + dataBytes.length
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0)
  const eocd = new Uint8Array(22)
  const edv = new DataView(eocd.buffer)
  edv.setUint32(0, 0x06054b50, true)
  edv.setUint16(4, 0, true)
  edv.setUint16(6, 0, true)
  edv.setUint16(8, files.length, true)
  edv.setUint16(10, files.length, true)
  edv.setUint32(12, centralSize, true)
  edv.setUint32(16, offset, true)
  edv.setUint16(20, 0, true)

  return new Blob(
    [...(localParts as BlobPart[]), ...(centralParts as BlobPart[]), eocd as BlobPart],
    {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    }
  )
}

// ============================================================================
// OpenXML (.docx) Builder — Exact ND 30/2020/ND-CP Standard
// ============================================================================
function escXml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function runXml(text: string, opts: { size?: number; bold?: boolean; italic?: boolean } = {}): string {
  const { size = 26, bold = false, italic = false } = opts
  const b = bold ? '<w:b/><w:bCs/>' : ''
  const i = italic ? '<w:i/><w:iCs/>' : ''
  return `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>${b}${i}<w:color w:val="000000"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr><w:t xml:space="preserve">${escXml(text)}</w:t></w:r>`
}

function paraXml(
  runs: string | string[],
  opts: {
    align?: 'left' | 'center' | 'both'
    before?: number
    after?: number
    line?: number
    firstLine?: number
    keepNext?: boolean
  } = {}
): string {
  const { align = 'both', before = 0, after = 80, line = 276, firstLine = 0, keepNext = false } = opts
  const kn = keepNext ? '<w:keepNext/>' : ''
  const ind = firstLine ? `<w:ind w:firstLine="${firstLine}"/>` : ''
  const content = Array.isArray(runs) ? runs.join('') : runs
  return `<w:p><w:pPr>${kn}<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>${ind}<w:jc w:val="${align}"/></w:pPr>${content}</w:p>`
}

function pText(
  text: string,
  opts: {
    size?: number
    bold?: boolean
    italic?: boolean
    align?: 'left' | 'center' | 'both'
    before?: number
    after?: number
    firstLine?: number
    keepNext?: boolean
    boldPrefix?: string
  } = {}
): string {
  const { size = 26, bold = false, italic = false, boldPrefix = '' } = opts
  const runs =
    boldPrefix && text.startsWith(boldPrefix)
      ? [
          runXml(boldPrefix, { size, bold: true, italic }),
          runXml(text.slice(boldPrefix.length), { size, bold: false, italic }),
        ]
      : [runXml(text, { size, bold, italic })]
  return paraXml(runs, opts)
}

function separatorLineTableXml(): string {
  return `<w:tbl>
  <w:tblPr>
    <w:tblW w:w="3300" w:type="dxa"/>
    <w:jc w:val="center"/>
    <w:tblBorders>
      <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:bottom w:val="single" w:sz="6" w:space="0" w:color="000000"/>
      <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
    </w:tblBorders>
    <w:tblCellMar>
      <w:top w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/>
      <w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/>
    </w:tblCellMar>
  </w:tblPr>
  <w:tblGrid><w:gridCol w:w="3300"/></w:tblGrid>
  <w:tr>
    <w:trPr><w:trHeight w:val="40" w:hRule="exact"/></w:trPr>
    <w:tc><w:tcPr><w:tcW w:w="3300" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="40" w:lineRule="exact"/></w:pPr></w:p></w:tc>
  </w:tr>
</w:tbl>`
}

function partyInfoTableXml(party: AqhPartyInfo): string {
  const col1 = 1950
  const col2 = 7405
  const repLine = party.position
    ? `${party.representative}          Chức vụ: ${party.position}`
    : party.representative

  const rows: Array<{ label: string; value: string; boldPart?: string }> = [
    { label: 'Địa chỉ', value: party.address || '................................................................' },
    {
      label: 'Đại diện',
      value: repLine || '................................................................',
      boldPart: party.representative || undefined,
    },
    { label: 'Điện thoại', value: party.phone || '................................' },
    { label: 'Mã số thuế', value: party.taxCode || '................................' },
    { label: 'Tài khoản', value: party.bankAccount || '................................................................' },
  ]

  const trs = rows
    .map((r) => {
      let valRuns: string[]
      if (r.boldPart && r.value.includes(r.boldPart)) {
        const idx = r.value.indexOf(r.boldPart)
        valRuns = [
          runXml(': ' + r.value.slice(0, idx), { size: 26 }),
          runXml(r.boldPart, { size: 26, bold: true }),
          runXml(r.value.slice(idx + r.boldPart.length), { size: 26 }),
        ]
      } else {
        valRuns = [runXml(': ' + r.value, { size: 26 })]
      }
      return `<w:tr>
      <w:trPr><w:cantSplit/></w:trPr>
      <w:tc><w:tcPr><w:tcW w:w="${col1}" w:type="dxa"/></w:tcPr>${paraXml([runXml(r.label, { size: 26 })], { align: 'left', before: 0, after: 40 })}</w:tc>
      <w:tc><w:tcPr><w:tcW w:w="${col2}" w:type="dxa"/></w:tcPr>${paraXml(valRuns, { align: 'both', before: 0, after: 40 })}</w:tc>
    </w:tr>`
    })
    .join('\n')

  return `<w:tbl>
  <w:tblPr>
    <w:tblW w:w="${col1 + col2}" w:type="dxa"/>
    <w:tblLayout w:type="fixed"/>
    <w:tblBorders>
      <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
    </w:tblBorders>
    <w:tblCellMar><w:top w:w="20" w:type="dxa"/><w:bottom w:w="20" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:right w:w="40" w:type="dxa"/></w:tblCellMar>
  </w:tblPr>
  <w:tblGrid><w:gridCol w:w="${col1}"/><w:gridCol w:w="${col2}"/></w:tblGrid>
  ${trs}
</w:tbl>`
}

function signatureTableXml(leftSigner: string, rightSigner: string): string {
  const c1 = 4677
  const c2 = 4678
  return `<w:tbl>
  <w:tblPr>
    <w:tblW w:w="${c1 + c2}" w:type="dxa"/>
    <w:tblLayout w:type="fixed"/>
    <w:tblBorders>
      <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
    </w:tblBorders>
  </w:tblPr>
  <w:tblGrid><w:gridCol w:w="${c1}"/><w:gridCol w:w="${c2}"/></w:tblGrid>
  <w:tr>
    <w:trPr><w:cantSplit/></w:trPr>
    <w:tc>
      <w:tcPr><w:tcW w:w="${c1}" w:type="dxa"/></w:tcPr>
      ${paraXml([runXml('ĐẠI DIỆN BÊN A', { size: 26, bold: true })], { align: 'center', before: 160, after: 40, keepNext: true })}
      ${paraXml([runXml('(Ký, ghi rõ họ tên, đóng dấu)', { size: 24, italic: true })], { align: 'center', before: 0, after: 1400, keepNext: true })}
      ${paraXml([runXml(leftSigner, { size: 26, bold: true })], { align: 'center', before: 0, after: 0 })}
    </w:tc>
    <w:tc>
      <w:tcPr><w:tcW w:w="${c2}" w:type="dxa"/></w:tcPr>
      ${paraXml([runXml('ĐẠI DIỆN BÊN B', { size: 26, bold: true })], { align: 'center', before: 160, after: 40, keepNext: true })}
      ${paraXml([runXml('(Ký, ghi rõ họ tên, đóng dấu)', { size: 24, italic: true })], { align: 'center', before: 0, after: 1400, keepNext: true })}
      ${paraXml([runXml(rightSigner, { size: 26, bold: true })], { align: 'center', before: 0, after: 0 })}
    </w:tc>
  </w:tr>
</w:tbl>`
}

function buildDocumentXml(m: FormattedContractModel): string {
  const parts: string[] = [
    // Quốc hiệu & Tiêu ngữ
    pText('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', { size: 26, bold: true, align: 'center', before: 0, after: 0 }),
    pText('Độc lập - Tự do - Hạnh phúc', { size: 26, bold: true, align: 'center', before: 0, after: 40 }),
    separatorLineTableXml(),

    // Tên & Số hợp đồng
    pText('HỢP ĐỒNG NGUYÊN TẮC', { size: 28, bold: true, align: 'center', before: 220, after: 40 }),
    pText(`Số: ${m.contractNo}`, { size: 26, italic: true, align: 'center', before: 0, after: 180 }),

    // Căn cứ pháp lý
    pText(
      '- Căn cứ Bộ luật Dân sự số 91/2015/QH13 của nước Cộng hòa Xã hội Chủ nghĩa Việt Nam đã được Quốc hội khóa XIII, kỳ họp thứ 10 thông qua ngày 24 tháng 11 năm 2015, có hiệu lực thi hành từ ngày 01 tháng 01 năm 2017;',
      { size: 26, italic: true, align: 'both', firstLine: 720, after: 60 }
    ),
    pText(
      '- Căn cứ Luật thương mại số 36/2005/QH11 của nước Cộng hòa xã hội chủ nghĩa Việt Nam đã được Quốc hội Khóa XI, kỳ họp thứ 7 thông qua ngày 14 tháng 06 năm 2005, có hiệu lực thi hành từ ngày 01 tháng 01 năm 2006;',
      { size: 26, italic: true, align: 'both', firstLine: 720, after: 60 }
    ),
    pText('- Căn cứ vào nhu cầu và năng lực của các bên liên quan.', {
      size: 26,
      italic: true,
      align: 'both',
      firstLine: 720,
      after: 60,
    }),

    // Dòng mở đầu
    pText(
      `Hôm nay, ngày ${m.day} tháng ${m.month} năm ${m.year}, tại CÔNG TY TNHH THƯƠNG MẠI VÀ DỊCH VỤ VẬN TẢI ANH QUANG HUY, chúng tôi gồm có:`,
      { size: 26, align: 'both', firstLine: 720, before: 80, after: 80 }
    ),

    // BÊN A
    pText('BÊN A (BÊN THUÊ VẬN CHUYỂN):', { size: 26, bold: true, align: 'left', before: 80, after: 40, keepNext: true }),
    pText(m.sideA.companyName || '................................................................', {
      size: 26,
      bold: true,
      align: 'left',
      after: 40,
      keepNext: true,
    }),
    partyInfoTableXml(m.sideA),

    // BÊN B
    pText('BÊN B (BÊN VẬN CHUYỂN):', { size: 26, bold: true, align: 'left', before: 120, after: 40, keepNext: true }),
    pText(m.sideB.companyName || '................................................................', {
      size: 26,
      bold: true,
      align: 'left',
      after: 40,
      keepNext: true,
    }),
    partyInfoTableXml(m.sideB),

    // Dẫn nhập
    pText(
      'Sau khi bàn bạc, hai bên thống nhất ký kết và thực hiện Hợp đồng vận chuyển hàng hóa (sau đây gọi tắt là “Hợp đồng”) với các điều khoản dưới đây.',
      { size: 26, align: 'both', firstLine: 720, before: 120, after: 80 }
    ),

    // ĐIỀU 1
    pText('ĐIỀU 1: HÀNG HÓA THUÊ VẬN CHUYỂN/CẨU VÀ TỔ CHỨC THỰC HIỆN', {
      size: 26,
      bold: true,
      align: 'left',
      before: 160,
      after: 80,
      keepNext: true,
    }),
    pText('- Hàng hóa: Vật tư, hàng hóa các loại.', {
      size: 26,
      align: 'both',
      firstLine: 720,
      after: 80,
      boldPrefix: '- Hàng hóa:',
    }),
    pText('- Thời gian và tuyến đường vận chuyển/cẩu: theo thực tế từng lô/chuyến hàng.', {
      size: 26,
      align: 'both',
      firstLine: 720,
      after: 80,
      boldPrefix: '- Thời gian và tuyến đường vận chuyển/cẩu:',
    }),
    pText(
      '- Phương thức giao nhận hàng: Bên B nhận hàng theo chuyến hoặc khối lượng qua cân / đếm số lượng từ kho, nhà máy hoặc nơi nhận hàng và giao hàng theo số lượng kiểm đếm thực tế đối với các loại hàng vận chuyển cho khách hàng của bên A.',
      { size: 26, align: 'both', firstLine: 720, after: 80, boldPrefix: '- Phương thức giao nhận hàng:' }
    ),

    // ĐIỀU 2
    pText('ĐIỀU 2: CƯỚC PHÍ VÀ PHƯƠNG THỨC THANH TOÁN', {
      size: 26,
      bold: true,
      align: 'left',
      before: 160,
      after: 80,
      keepNext: true,
    }),
    pText('- Cước phí: Tùy theo thỏa thuận của hai bên theo thực tế từng lô/chuyến hàng.', {
      size: 26,
      align: 'both',
      firstLine: 720,
      after: 80,
      boldPrefix: '- Cước phí:',
    }),
    pText(
      '- Giá trị thanh toán: Tổng giá trị thanh toán được hai bên quyết toán theo khối lượng hàng thực tế vận chuyển/cẩu.',
      { size: 26, align: 'both', firstLine: 720, after: 80, boldPrefix: '- Giá trị thanh toán:' }
    ),
    pText('- Phương thức thanh toán: Bằng tiền mặt, chuyển khoản hoặc bù trừ công nợ.', {
      size: 26,
      align: 'both',
      firstLine: 720,
      after: 80,
      boldPrefix: '- Phương thức thanh toán:',
    }),
    pText(`- Điều kiện thanh toán: ${m.dieu2ConditionText}`, {
      size: 26,
      align: 'both',
      firstLine: 720,
      after: 80,
      boldPrefix: '- Điều kiện thanh toán:',
    }),

    // ĐIỀU 3
    pText('ĐIỀU 3: TRÁCH NHIỆM CỦA HAI BÊN', {
      size: 26,
      bold: true,
      align: 'left',
      before: 160,
      after: 80,
      keepNext: true,
    }),
    pText('3.1. Trách nhiệm của Bên A:', {
      size: 26,
      bold: true,
      align: 'left',
      firstLine: 720,
      before: 80,
      after: 60,
      keepNext: true,
    }),
    ...m.dieu31Bullets.map((b) => pText(`- ${b}`, { size: 26, align: 'both', firstLine: 720, after: 80 })),
    pText('3.2. Trách nhiệm của Bên B:', {
      size: 26,
      bold: true,
      align: 'left',
      firstLine: 720,
      before: 80,
      after: 60,
      keepNext: true,
    }),
    ...m.dieu32Bullets.map((b) => pText(`- ${b}`, { size: 26, align: 'both', firstLine: 720, after: 80 })),

    // ĐIỀU 4
    pText('ĐIỀU 4: CAM KẾT CHUNG', {
      size: 26,
      bold: true,
      align: 'left',
      before: 160,
      after: 80,
      keepNext: true,
    }),
    pText(
      'Hai bên cam kết thực hiện đúng các điều khoản ghi trong Hợp đồng đã ký kết trên tinh thần hợp tác và hỗ trợ lẫn nhau. Trong quá trình thực hiện Hợp đồng, nếu vì lý do khách quan dẫn đến vướng mắc, trở ngại hoặc một trong các bên thấy cần sửa đổi, bổ sung các nội dung của Hợp đồng thì phải thông báo cho bên kia biết để hai bên cùng bàn bạc, thống nhất giải quyết. Mọi sửa đổi, bổ sung liên quan đến Hợp đồng phải được lập thành Phụ lục Hợp đồng và có đủ chữ ký của đại diện hai bên mới có hiệu lực thực hiện.',
      { size: 26, align: 'both', firstLine: 720, after: 80 }
    ),
    pText(
      'Không bên nào được đơn phương huỷ bỏ Hợp đồng. Trường hợp có tranh chấp xảy ra, trước hết phải được giải quyết thông qua hình thức thương lượng giữa hai bên trên cơ sở tôn trọng, bình đẳng và cùng có lợi. Trong trường hợp hai bên không tự giải quyết được, một trong các bên có quyền khởi kiện ra Tòa án có thẩm quyền nơi có trụ sở của bên Nguyên đơn để yêu cầu giải quyết tranh chấp. Phán quyết của tòa án là quyết định cuối cùng và buộc hai bên thực hiện. Các chi phí liên quan và án phí do bên thua kiện chịu.',
      { size: 26, align: 'both', firstLine: 720, after: 80 }
    ),
    pText(`Hợp đồng này có hiệu lực kể từ ngày ký và tự động thanh lý tại ngày ${m.expiryDate}.`, {
      size: 26,
      align: 'both',
      firstLine: 720,
      after: 80,
    }),
    pText(
      'Hợp đồng này được lập thành 02 (hai) bản bằng Tiếng Việt có nội dung và giá trị pháp lý như nhau. Mỗi bên giữ 01 (một) bản để thực hiện./.',
      { size: 26, align: 'both', firstLine: 720, after: 80 }
    ),

    // Chữ ký
    signatureTableXml(m.leftSigner, m.rightSigner),
  ]

  const sectPr = `<w:sectPr>
  <w:headerReference w:type="default" r:id="rIdHeader"/>
  <w:pgSz w:w="11906" w:h="16838"/>
  <w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1701" w:header="567" w:footer="567" w:gutter="0"/>
  <w:titlePg/>
</w:sectPr>`

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${parts.join('\n    ')}
    ${sectPr}
  </w:body>
</w:document>`
}

const CONTENT_TYPES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
</Types>`

const ROOT_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`

const DOC_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rIdHeader" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
</Relationships>`

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
        <w:sz w:val="26"/><w:szCs w:val="26"/><w:lang w:val="vi-VN"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr><w:spacing w:after="80" w:line="276" w:lineRule="auto"/></w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
</w:styles>`

const HEADER_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr><w:jc w:val="center"/></w:pPr>
    <w:fldSimple w:instr=" PAGE ">
      <w:r>
        <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr>
        <w:t>2</w:t>
      </w:r>
    </w:fldSimple>
  </w:p>
</w:hdr>`

export function downloadAqhContractDocx(input: AqhContractInput): string {
  const model = buildContractModel(input)
  const blob = createZipBlob([
    { name: '[Content_Types].xml', content: CONTENT_TYPES_XML },
    { name: '_rels/.rels', content: ROOT_RELS_XML },
    { name: 'word/_rels/document.xml.rels', content: DOC_RELS_XML },
    { name: 'word/styles.xml', content: STYLES_XML },
    { name: 'word/header1.xml', content: HEADER_XML },
    { name: 'word/document.xml', content: buildDocumentXml(model) },
  ])

  const fileName = `${buildAqhContractBaseFileName(input.type, input.customer.companyName, model.year, model.month, model.day)}.docx`

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return fileName
}

function escHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function partyTableHtml(party: AqhPartyInfo): string {
  const repHtml = party.representative
    ? `<strong>${escHtml(party.representative)}</strong>${party.position ? `&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Chức vụ: ${escHtml(party.position)}` : ''}`
    : '................................................................'

  return `<table class="info-tbl">
    <tr><td class="lbl">Địa chỉ</td><td>: ${escHtml(party.address || '................................................................')}</td></tr>
    <tr><td class="lbl">Đại diện</td><td>: ${repHtml}</td></tr>
    <tr><td class="lbl">Điện thoại</td><td>: ${escHtml(party.phone || '................................')}</td></tr>
    <tr><td class="lbl">Mã số thuế</td><td>: ${escHtml(party.taxCode || '................................')}</td></tr>
    <tr><td class="lbl">Tài khoản</td><td>: ${escHtml(party.bankAccount || '................................................................')}</td></tr>
  </table>`
}

export function exportAqhContractPdf(input: AqhContractInput): boolean {
  const m = buildContractModel(input)
  const docTitle = buildAqhContractBaseFileName(input.type, input.customer.companyName, m.year, m.month, m.day)

  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${escHtml(docTitle)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 20mm 15mm 20mm 30mm;
    }
    body {
      font-family: "Times New Roman", Times, serif;
      font-size: 13pt;
      line-height: 1.32;
      color: #000;
      margin: 0;
      padding: 0;
    }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .italic { font-style: italic; }
    .qh { font-size: 13pt; font-weight: 700; margin: 0; }
    .tn { font-size: 13pt; font-weight: 700; margin: 2pt 0 3pt; }
    .tn-line { width: 58mm; border: none; border-top: 1px solid #000; margin: 0 auto 14pt; }
    .title { font-size: 14pt; font-weight: 700; margin: 0 0 3pt; }
    .contract-no { font-size: 13pt; font-style: italic; margin: 0 0 10pt; }
    p { text-align: justify; margin: 0 0 4pt; }
    p.indent { text-indent: 12.7mm; }
    .party-hdr { font-weight: 700; text-align: left; margin: 7pt 0 2pt; page-break-after: avoid; }
    .party-name { font-weight: 700; text-align: left; margin: 0 0 3pt; page-break-after: avoid; }
    .info-tbl { width: 100%; border-collapse: collapse; margin: 0 0 4pt; }
    .info-tbl td { vertical-align: top; padding: 1.5pt 0; text-align: justify; }
    .info-tbl td.lbl { width: 34mm; text-align: left; white-space: nowrap; }
    .article { font-weight: 700; text-align: left; margin: 9pt 0 4pt; page-break-after: avoid; }
    .sub-article { font-weight: 700; text-align: left; text-indent: 12.7mm; margin: 5pt 0 3pt; page-break-after: avoid; }
    .sig-tbl { width: 100%; border-collapse: collapse; margin-top: 12pt; page-break-inside: avoid; }
    .sig-tbl td { width: 50%; text-align: center; vertical-align: top; }
    .sig-note { font-size: 12pt; font-style: italic; margin-top: 2pt; }
    .sig-space { height: 24mm; }
  </style>
</head>
<body>
  <div class="center">
    <div class="qh">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
    <div class="tn">Độc lập - Tự do - Hạnh phúc</div>
    <hr class="tn-line" />
    <div class="title">HỢP ĐỒNG NGUYÊN TẮC</div>
    <div class="contract-no">Số: ${escHtml(m.contractNo)}</div>
  </div>

  <p class="indent italic">- Căn cứ Bộ luật Dân sự số 91/2015/QH13 của nước Cộng hòa Xã hội Chủ nghĩa Việt Nam đã được Quốc hội khóa XIII, kỳ họp thứ 10 thông qua ngày 24 tháng 11 năm 2015, có hiệu lực thi hành từ ngày 01 tháng 01 năm 2017;</p>
  <p class="indent italic">- Căn cứ Luật thương mại số 36/2005/QH11 của nước Cộng hòa xã hội chủ nghĩa Việt Nam đã được Quốc hội Khóa XI, kỳ họp thứ 7 thông qua ngày 14 tháng 06 năm 2005, có hiệu lực thi hành từ ngày 01 tháng 01 năm 2006;</p>
  <p class="indent italic">- Căn cứ vào nhu cầu và năng lực của các bên liên quan.</p>

  <p class="indent" style="margin-top:6pt;">Hôm nay, ngày ${escHtml(m.day)} tháng ${escHtml(m.month)} năm ${escHtml(m.year)}, tại CÔNG TY TNHH THƯƠNG MẠI VÀ DỊCH VỤ VẬN TẢI ANH QUANG HUY, chúng tôi gồm có:</p>

  <div class="party-hdr">BÊN A (BÊN THUÊ VẬN CHUYỂN):</div>
  <div class="party-name">${escHtml(m.sideA.companyName || '................................................................')}</div>
  ${partyTableHtml(m.sideA)}

  <div class="party-hdr">BÊN B (BÊN VẬN CHUYỂN):</div>
  <div class="party-name">${escHtml(m.sideB.companyName || '................................................................')}</div>
  ${partyTableHtml(m.sideB)}

  <p class="indent" style="margin-top:6pt;">Sau khi bàn bạc, hai bên thống nhất ký kết và thực hiện Hợp đồng vận chuyển hàng hóa (sau đây gọi tắt là “Hợp đồng”) với các điều khoản dưới đây.</p>

  <div class="article">ĐIỀU 1: HÀNG HÓA THUÊ VẬN CHUYỂN/CẨU VÀ TỔ CHỨC THỰC HIỆN</div>
  <p class="indent"><strong>- Hàng hóa:</strong> Vật tư, hàng hóa các loại.</p>
  <p class="indent"><strong>- Thời gian và tuyến đường vận chuyển/cẩu:</strong> theo thực tế từng lô/chuyến hàng.</p>
  <p class="indent"><strong>- Phương thức giao nhận hàng:</strong> Bên B nhận hàng theo chuyến hoặc khối lượng qua cân / đếm số lượng từ kho, nhà máy hoặc nơi nhận hàng và giao hàng theo số lượng kiểm đếm thực tế đối với các loại hàng vận chuyển cho khách hàng của bên A.</p>

  <div class="article">ĐIỀU 2: CƯỚC PHÍ VÀ PHƯƠNG THỨC THANH TOÁN</div>
  <p class="indent"><strong>- Cước phí:</strong> Tùy theo thỏa thuận của hai bên theo thực tế từng lô/chuyến hàng.</p>
  <p class="indent"><strong>- Giá trị thanh toán:</strong> Tổng giá trị thanh toán được hai bên quyết toán theo khối lượng hàng thực tế vận chuyển/cẩu.</p>
  <p class="indent"><strong>- Phương thức thanh toán:</strong> Bằng tiền mặt, chuyển khoản hoặc bù trừ công nợ.</p>
  <p class="indent"><strong>- Điều kiện thanh toán:</strong> ${escHtml(m.dieu2ConditionText)}</p>

  <div class="article">ĐIỀU 3: TRÁCH NHIỆM CỦA HAI BÊN</div>
  <div class="sub-article">3.1. Trách nhiệm của Bên A:</div>
  ${m.dieu31Bullets.map((b) => `<p class="indent">- ${escHtml(b)}</p>`).join('\n  ')}
  <div class="sub-article">3.2. Trách nhiệm của Bên B:</div>
  ${m.dieu32Bullets.map((b) => `<p class="indent">- ${escHtml(b)}</p>`).join('\n  ')}

  <div class="article">ĐIỀU 4: CAM KẾT CHUNG</div>
  <p class="indent">Hai bên cam kết thực hiện đúng các điều khoản ghi trong Hợp đồng đã ký kết trên tinh thần hợp tác và hỗ trợ lẫn nhau. Trong quá trình thực hiện Hợp đồng, nếu vì lý do khách quan dẫn đến vướng mắc, trở ngại hoặc một trong các bên thấy cần sửa đổi, bổ sung các nội dung của Hợp đồng thì phải thông báo cho bên kia biết để hai bên cùng bàn bạc, thống nhất giải quyết. Mọi sửa đổi, bổ sung liên quan đến Hợp đồng phải được lập thành Phụ lục Hợp đồng và có đủ chữ ký của đại diện hai bên mới có hiệu lực thực hiện.</p>
  <p class="indent">Không bên nào được đơn phương huỷ bỏ Hợp đồng. Trường hợp có tranh chấp xảy ra, trước hết phải được giải quyết thông qua hình thức thương lượng giữa hai bên trên cơ sở tôn trọng, bình đẳng và cùng có lợi. Trong trường hợp hai bên không tự giải quyết được, một trong các bên có quyền khởi kiện ra Tòa án có thẩm quyền nơi có trụ sở của bên Nguyên đơn để yêu cầu giải quyết tranh chấp. Phán quyết của tòa án là quyết định cuối cùng và buộc hai bên thực hiện. Các chi phí liên quan và án phí do bên thua kiện chịu.</p>
  <p class="indent">Hợp đồng này có hiệu lực kể từ ngày ký và tự động thanh lý tại ngày ${escHtml(m.expiryDate)}.</p>
  <p class="indent">Hợp đồng này được lập thành 02 (hai) bản bằng Tiếng Việt có nội dung và giá trị pháp lý như nhau. Mỗi bên giữ 01 (một) bản để thực hiện./.</p>

  <table class="sig-tbl">
    <tr>
      <td>
        <div class="bold">ĐẠI DIỆN BÊN A</div>
        <div class="sig-note">(Ký, ghi rõ họ tên, đóng dấu)</div>
        <div class="sig-space"></div>
        <div class="bold">${escHtml(m.leftSigner)}</div>
      </td>
      <td>
        <div class="bold">ĐẠI DIỆN BÊN B</div>
        <div class="sig-note">(Ký, ghi rõ họ tên, đóng dấu)</div>
        <div class="sig-space"></div>
        <div class="bold">${escHtml(m.rightSigner)}</div>
      </td>
    </tr>
  </table>
</body>
</html>`

  const win = window.open('', '_blank', 'width=900,height=1050')
  if (!win) return false
  win.document.open()
  win.document.write(html)
  win.document.close()
  win.focus()
  setTimeout(() => {
    win.print()
  }, 250)
  return true
}
