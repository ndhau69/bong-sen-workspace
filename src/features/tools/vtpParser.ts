export interface ParsedVtpQuickInput {
  receiverName: string
  receiverPhone: string
  receiverAddress: string
  productName?: string
}

export const VTP_QUICK_TEMPLATE = '[Tên] - [SĐT] - [Địa chỉ] [Nội dung hàng hóa]'

/**
 * Tách chuỗi nhập nhanh Viettel Post dạng:
 * - `[Hậu] - [0905245298] - [16 Nhơn Hòa 20, An Khê, Đà Nẵng] [HĐ 401 + HĐVC]`
 * - `[Tên] - [SĐT] - [Địa chỉ]`
 * - hoặc dạng phân tách bằng ` - ` không có ngoặc vuông
 */
export function parseVtpQuickInput(raw: string): ParsedVtpQuickInput | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  const bracketMatches = Array.from(trimmed.matchAll(/\[([^\]]*)\]/g)).map((m) => m[1].trim())
  if (bracketMatches.length >= 3) {
    const receiverName = bracketMatches[0] || ''
    const receiverPhone = bracketMatches[1] || ''
    const receiverAddress = bracketMatches[2] || ''
    if (!receiverName || !receiverPhone || !receiverAddress) return null
    return {
      receiverName,
      receiverPhone,
      receiverAddress,
      productName: bracketMatches[3] ? bracketMatches[3] : undefined
    }
  }

  const parts = trimmed
    .split(/\s+-\s+/)
    .map((p) => p.trim())
    .filter(Boolean)
  if (parts.length >= 3) {
    return {
      receiverName: parts[0],
      receiverPhone: parts[1],
      receiverAddress: parts[2],
      productName: parts[3] ? parts[3] : undefined
    }
  }

  return null
}

export function isVtpTemplatePlaceholder(parsed: ParsedVtpQuickInput): boolean {
  return (
    parsed.receiverName === 'Tên' ||
    parsed.receiverPhone === 'SĐT' ||
    parsed.receiverAddress === 'Địa chỉ' ||
    parsed.productName === 'Nội dung hàng hóa'
  )
}
