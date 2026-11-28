/**
 * Tính Lợi nhuận (LN) cho Hồ sơ dịch vụ:
 * - Nếu có Giá thu trung gian (Giá TG > 0): LN = Giá TG - Chi phí (CP)
 * - Nếu không có Giá TG (= 0): LN = Giá báo khách (Giá KH) - Chi phí (CP)
 */
export function calculateCaseProfit(
  quotedPrice: number | string | null | undefined,
  intermediaryPrice: number | string | null | undefined,
  costAmount: number | string | null | undefined
): number {
  const quoted = Number(quotedPrice) || 0
  const inter = Number(intermediaryPrice) || 0
  const cost = Number(costAmount) || 0
  return (inter > 0 ? inter : quoted) - cost
}
