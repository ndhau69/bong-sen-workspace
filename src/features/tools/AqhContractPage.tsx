import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ClipboardPaste,
  FileDown,
  FileText,
  Printer,
  RotateCcw,
  Sparkles,
  Truck,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  buildContractModel,
  buildSuggestedContractNo,
  downloadAqhContractDocx,
  exportAqhContractPdf,
  parseCustomerInfoBlock,
  SAMPLE_CUSTOMER_RAW,
  type AqhContractType,
  type AqhPartyInfo,
} from './aqhContractGenerator'

const EMPTY_CUSTOMER: AqhPartyInfo = {
  companyName: '',
  address: '',
  representative: '',
  position: '',
  phone: '',
  taxCode: '',
  bankAccount: '',
}

function todayIso(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function AqhContractPage() {
  const [rawPaste, setRawPaste] = useState('')
  const [customer, setCustomer] = useState<AqhPartyInfo>(EMPTY_CUSTOMER)
  const [contractType, setContractType] = useState<AqhContractType>('chay')
  const [signDate, setSignDate] = useState<string>(todayIso)
  const [expiryDate, setExpiryDate] = useState<string>('31/12/2027')
  const [customContractNo, setCustomContractNo] = useState<string>('')
  const [hasGenerated, setHasGenerated] = useState<boolean>(false)

  const effectiveContractNo = useMemo(() => {
    if (customContractNo.trim()) return customContractNo.trim()
    return buildSuggestedContractNo(contractType, customer.companyName, signDate)
  }, [customContractNo, contractType, customer.companyName, signDate])

  const contractModel = useMemo(
    () =>
      buildContractModel({
        type: contractType,
        contractNo: effectiveContractNo,
        signDate,
        expiryDate,
        customer,
      }),
    [contractType, effectiveContractNo, signDate, expiryDate, customer]
  )

  const handleRawPasteChange = (val: string) => {
    setRawPaste(val)
    if (val.trim()) {
      const parsed = parseCustomerInfoBlock(val)
      setCustomer(parsed)
    }
  }

  const handleLoadSample = () => {
    setRawPaste(SAMPLE_CUSTOMER_RAW)
    const parsed = parseCustomerInfoBlock(SAMPLE_CUSTOMER_RAW)
    setCustomer(parsed)
    setCustomContractNo('')
    toast.success('Đã điền thông tin khách hàng mẫu')
  }

  const handleReset = () => {
    setRawPaste('')
    setCustomer(EMPTY_CUSTOMER)
    setCustomContractNo('')
    setSignDate(todayIso())
    setExpiryDate('31/12/2027')
    setHasGenerated(false)
  }

  const handleSelectType = (type: AqhContractType) => {
    if (!customer.companyName.trim()) {
      toast.warning('Vui lòng dán hoặc nhập tên công ty khách hàng trước.')
      return
    }
    setContractType(type)
    setCustomContractNo('')
    setHasGenerated(true)
    toast.success(
      type === 'chay'
        ? 'Đã tạo bản Hợp đồng Chạy (Khách hàng là Bên A — Anh Quang Huy là Bên B)'
        : 'Đã tạo bản Hợp đồng Thuê (Anh Quang Huy là Bên A — Khách hàng là Bên B)'
    )
  }

  const handleExportWord = () => {
    if (!customer.companyName.trim()) {
      toast.warning('Vui lòng nhập thông tin khách hàng trước khi xuất Word.')
      return
    }
    const fileName = downloadAqhContractDocx({
      type: contractType,
      contractNo: effectiveContractNo,
      signDate,
      expiryDate,
      customer,
    })
    toast.success(`Đã tải file Word chuẩn NĐ 30: ${fileName}`)
  }

  const handleExportPdf = () => {
    if (!customer.companyName.trim()) {
      toast.warning('Vui lòng nhập thông tin khách hàng trước khi xuất PDF.')
      return
    }
    const ok = exportAqhContractPdf({
      type: contractType,
      contractNo: effectiveContractNo,
      signDate,
      expiryDate,
      customer,
    })
    if (!ok) {
      toast.error('Trình duyệt đang chặn cửa sổ popup in PDF. Hãy cho phép popup và thử lại.')
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-1">
            <Link
              to="/tools"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-primary dark:text-slate-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Quay lại Công cụ
            </Link>
          </div>
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            <FileText className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            Tạo hợp đồng Anh Quang Huy
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Nhập thông tin khách hàng, chọn Hợp đồng Chạy hoặc Thuê và xuất file Word (.docx) / PDF chuẩn Nghị định 30/2020/NĐ-CP.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN: Input Form + 2 Action Buttons */}
        <div className="space-y-4 lg:col-span-5">
          <Card className="border-slate-200/80 dark:border-slate-800">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Thông tin khách hàng</CardTitle>
                  <CardDescription className="text-xs">
                    Dán nguyên cụm thông tin khách hàng vào khung bên dưới rồi chọn loại hợp đồng.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleLoadSample}
                    className="h-7 px-2.5 text-xs"
                  >
                    <Sparkles className="mr-1 h-3 w-3" />
                    Ví dụ mẫu
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    onClick={handleReset}
                    title="Làm mới"
                    className="h-7 w-7"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Quick paste box */}
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <ClipboardPaste className="h-3.5 w-3.5 text-amber-600" />
                  Nhập / dán thông tin khách hàng
                </label>
                <textarea
                  rows={8}
                  value={rawPaste}
                  onChange={(e) => handleRawPasteChange(e.target.value)}
                  placeholder={`CÔNG TY CỔ PHẦN WILSON HÒA BÌNH\nĐịa chỉ : Thôn Sỏi, Xã An Nghĩa, Tỉnh Phú Thọ, Việt Nam\nĐại diện : Ông PHẠM HOÀI VIỆT   Chức vụ: Tổng Giám đốc\nĐiện thoại : 0218 390 5000\nMã số thuế : 5400466771\nTài khoản : 1022607651 tại Ngân hàng Vietcombank – CN Hà Nội`}
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              {/* Contract Metadata */}
              <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Số hợp đồng
                  </label>
                  <Input
                    value={customContractNo}
                    onChange={(e) => setCustomContractNo(e.target.value)}
                    placeholder={effectiveContractNo}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Ngày ký
                  </label>
                  <Input
                    type="date"
                    value={signDate}
                    onChange={(e) => setSignDate(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Thanh lý ngày
                  </label>
                  <Input
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    placeholder="31/12/2027"
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              {/* 2 Main Buttons: Hợp đồng Chạy | Hợp đồng Thuê */}
              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <Button
                  type="button"
                  onClick={() => handleSelectType('chay')}
                  className={`h-11 flex-col gap-0.5 text-xs font-semibold ${
                    hasGenerated && contractType === 'chay'
                      ? 'bg-emerald-600 text-white ring-2 ring-emerald-500/40 hover:bg-emerald-700'
                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <Truck className="h-4 w-4" />
                    Tạo hợp đồng Chạy
                  </span>
                  <span className="text-[10px] font-normal opacity-90">KH Bên A • AQH Bên B</span>
                </Button>

                <Button
                  type="button"
                  onClick={() => handleSelectType('thue')}
                  className={`h-11 flex-col gap-0.5 text-xs font-semibold ${
                    hasGenerated && contractType === 'thue'
                      ? 'bg-blue-600 text-white ring-2 ring-blue-500/40 hover:bg-blue-700'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <FileText className="h-4 w-4" />
                    Tạo hợp đồng Thuê
                  </span>
                  <span className="text-[10px] font-normal opacity-90">AQH Bên A • KH Bên B</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* RIGHT COLUMN: Live ND30 Preview + Export Word / PDF */}
        <div className="space-y-4 lg:col-span-7">
          <Card className="border-slate-200/80 dark:border-slate-800">
            <CardHeader className="flex flex-col gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  Xem trước hợp đồng (Chuẩn NĐ 30/2020/NĐ-CP)
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      contractType === 'chay'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                        : 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300'
                    }`}
                  >
                    {contractType === 'chay' ? 'Hợp đồng Chạy' : 'Hợp đồng Thuê'}
                  </span>
                </CardTitle>
                <CardDescription className="mt-0.5 text-xs">
                  Số HĐ: <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">{contractModel.contractNo}</span>
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleExportWord}
                  disabled={!customer.companyName.trim()}
                  className="h-8 bg-blue-600 text-xs text-white hover:bg-blue-700"
                >
                  <FileDown className="mr-1.5 h-3.5 w-3.5" />
                  Xuất Word (.docx)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleExportPdf}
                  disabled={!customer.companyName.trim()}
                  className="h-8 border-rose-200 text-xs text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40"
                >
                  <Printer className="mr-1.5 h-3.5 w-3.5" />
                  Xuất PDF / In A4
                </Button>
              </div>
            </CardHeader>

            <CardContent className="bg-slate-100/80 p-4 dark:bg-slate-950/60">
              {!customer.companyName.trim() ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white/80 px-6 py-20 text-center dark:border-slate-700 dark:bg-slate-900/50">
                  <FileText className="mb-3 h-10 w-10 text-amber-500/80" />
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Dán thông tin khách hàng bên trái rồi bấm &ldquo;Tạo hợp đồng Chạy&rdquo; hoặc &ldquo;Tạo hợp đồng Thuê&rdquo;
                  </p>
                  <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                    Bản xem trước chuẩn Nghị định 30/2020/NĐ-CP (Times New Roman 13pt, khổ A4, lề 2–2–3–1.5 cm) sẽ hiện ngay tại đây cùng nút xuất file Word (.docx) và PDF.
                  </p>
                </div>
              ) : (
                <div
                  className="mx-auto max-h-[720px] overflow-y-auto rounded border border-slate-300 bg-white px-8 py-7 text-[13px] leading-[1.45] text-black shadow-sm"
                  style={{ fontFamily: '"Times New Roman", Times, serif' }}
                >
                  {/* Quốc hiệu & Tiêu ngữ */}
                  <div className="text-center">
                    <div className="font-bold">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                    <div className="font-bold">Độc lập - Tự do - Hạnh phúc</div>
                    <div className="mx-auto mb-4 mt-1 h-[1px] w-44 bg-black" />
                    <div className="text-[15px] font-bold">HỢP ĐỒNG NGUYÊN TẮC</div>
                    <div className="mb-3 italic">Số: {contractModel.contractNo}</div>
                  </div>

                  {/* Căn cứ */}
                  <div className="space-y-1 text-justify italic">
                    <p className="indent-7">
                      - Căn cứ Bộ luật Dân sự số 91/2015/QH13 của nước Cộng hòa Xã hội Chủ nghĩa Việt Nam đã được Quốc hội khóa XIII, kỳ họp thứ 10 thông qua ngày 24 tháng 11 năm 2015, có hiệu lực thi hành từ ngày 01 tháng 01 năm 2017;
                    </p>
                    <p className="indent-7">
                      - Căn cứ Luật thương mại số 36/2005/QH11 của nước Cộng hòa xã hội chủ nghĩa Việt Nam đã được Quốc hội Khóa XI, kỳ họp thứ 7 thông qua ngày 14 tháng 06 năm 2005, có hiệu lực thi hành từ ngày 01 tháng 01 năm 2006;
                    </p>
                    <p className="indent-7">- Căn cứ vào nhu cầu và năng lực của các bên liên quan.</p>
                  </div>

                  <p className="mt-2.5 text-justify indent-7">
                    Hôm nay, ngày {contractModel.day} tháng {contractModel.month} năm {contractModel.year}, tại CÔNG TY TNHH THƯƠNG MẠI VÀ DỊCH VỤ VẬN TẢI ANH QUANG HUY, chúng tôi gồm có:
                  </p>

                  {/* BÊN A */}
                  <div className="mt-2.5 font-bold">BÊN A (BÊN THUÊ VẬN CHUYỂN):</div>
                  <div className="font-bold">{contractModel.sideA.companyName}</div>
                  <table className="mt-1 w-full text-left">
                    <tbody>
                      <tr>
                        <td className="w-28 align-top">Địa chỉ</td>
                        <td className="text-justify">: {contractModel.sideA.address}</td>
                      </tr>
                      <tr>
                        <td className="align-top">Đại diện</td>
                        <td>
                          : <strong>{contractModel.sideA.representative}</strong>
                          {contractModel.sideA.position ? ` — Chức vụ: ${contractModel.sideA.position}` : ''}
                        </td>
                      </tr>
                      <tr>
                        <td className="align-top">Điện thoại</td>
                        <td>: {contractModel.sideA.phone}</td>
                      </tr>
                      <tr>
                        <td className="align-top">Mã số thuế</td>
                        <td>: {contractModel.sideA.taxCode}</td>
                      </tr>
                      <tr>
                        <td className="align-top">Tài khoản</td>
                        <td className="text-justify">: {contractModel.sideA.bankAccount}</td>
                      </tr>
                    </tbody>
                  </table>

                  {/* BÊN B */}
                  <div className="mt-3 font-bold">BÊN B (BÊN VẬN CHUYỂN):</div>
                  <div className="font-bold">{contractModel.sideB.companyName}</div>
                  <table className="mt-1 w-full text-left">
                    <tbody>
                      <tr>
                        <td className="w-28 align-top">Địa chỉ</td>
                        <td className="text-justify">: {contractModel.sideB.address}</td>
                      </tr>
                      <tr>
                        <td className="align-top">Đại diện</td>
                        <td>
                          : <strong>{contractModel.sideB.representative}</strong>
                          {contractModel.sideB.position ? ` — Chức vụ: ${contractModel.sideB.position}` : ''}
                        </td>
                      </tr>
                      <tr>
                        <td className="align-top">Điện thoại</td>
                        <td>: {contractModel.sideB.phone}</td>
                      </tr>
                      <tr>
                        <td className="align-top">Mã số thuế</td>
                        <td>: {contractModel.sideB.taxCode}</td>
                      </tr>
                      <tr>
                        <td className="align-top">Tài khoản</td>
                        <td className="text-justify">: {contractModel.sideB.bankAccount}</td>
                      </tr>
                    </tbody>
                  </table>

                  <p className="mt-2.5 text-justify indent-7">
                    Sau khi bàn bạc, hai bên thống nhất ký kết và thực hiện Hợp đồng vận chuyển hàng hóa (sau đây gọi tắt là “Hợp đồng”) với các điều khoản dưới đây.
                  </p>

                  {/* Điều 1 */}
                  <div className="mt-3 font-bold">ĐIỀU 1: HÀNG HÓA THUÊ VẬN CHUYỂN/CẨU VÀ TỔ CHỨC THỰC HIỆN</div>
                  <p className="mt-1 text-justify indent-7">
                    <strong>- Hàng hóa:</strong> Vật tư, hàng hóa các loại.
                  </p>
                  <p className="mt-1 text-justify indent-7">
                    <strong>- Thời gian và tuyến đường vận chuyển/cẩu:</strong> theo thực tế từng lô/chuyến hàng.
                  </p>
                  <p className="mt-1 text-justify indent-7">
                    <strong>- Phương thức giao nhận hàng:</strong> Bên B nhận hàng theo chuyến hoặc khối lượng qua cân / đếm số lượng từ kho, nhà máy hoặc nơi nhận hàng và giao hàng theo số lượng kiểm đếm thực tế đối với các loại hàng vận chuyển cho khách hàng của bên A.
                  </p>

                  {/* Điều 2 */}
                  <div className="mt-3 font-bold">ĐIỀU 2: CƯỚC PHÍ VÀ PHƯƠNG THỨC THANH TOÁN</div>
                  <p className="mt-1 text-justify indent-7">
                    <strong>- Cước phí:</strong> Tùy theo thỏa thuận của hai bên theo thực tế từng lô/chuyến hàng.
                  </p>
                  <p className="mt-1 text-justify indent-7">
                    <strong>- Giá trị thanh toán:</strong> Tổng giá trị thanh toán được hai bên quyết toán theo khối lượng hàng thực tế vận chuyển/cẩu.
                  </p>
                  <p className="mt-1 text-justify indent-7">
                    <strong>- Phương thức thanh toán:</strong> Bằng tiền mặt, chuyển khoản hoặc bù trừ công nợ.
                  </p>
                  <p className="mt-1 text-justify indent-7">
                    <strong>- Điều kiện thanh toán:</strong> {contractModel.dieu2ConditionText}
                  </p>

                  {/* Điều 3 */}
                  <div className="mt-3 font-bold">ĐIỀU 3: TRÁCH NHIỆM CỦA HAI BÊN</div>
                  <div className="mt-1.5 font-bold indent-7">3.1. Trách nhiệm của Bên A:</div>
                  {contractModel.dieu31Bullets.map((b, i) => (
                    <p key={`31-${i}`} className="mt-1 text-justify indent-7">
                      - {b}
                    </p>
                  ))}
                  <div className="mt-1.5 font-bold indent-7">3.2. Trách nhiệm của Bên B:</div>
                  {contractModel.dieu32Bullets.map((b, i) => (
                    <p key={`32-${i}`} className="mt-1 text-justify indent-7">
                      - {b}
                    </p>
                  ))}

                  {/* Điều 4 */}
                  <div className="mt-3 font-bold">ĐIỀU 4: CAM KẾT CHUNG</div>
                  <p className="mt-1 text-justify indent-7">
                    Hai bên cam kết thực hiện đúng các điều khoản ghi trong Hợp đồng đã ký kết trên tinh thần hợp tác và hỗ trợ lẫn nhau. Trong quá trình thực hiện Hợp đồng, nếu vì lý do khách quan dẫn đến vướng mắc, trở ngại hoặc một trong các bên thấy cần sửa đổi, bổ sung các nội dung của Hợp đồng thì phải thông báo cho bên kia biết để hai bên cùng bàn bạc, thống nhất giải quyết. Mọi sửa đổi, bổ sung liên quan đến Hợp đồng phải được lập thành Phụ lục Hợp đồng và có đủ chữ ký của đại diện hai bên mới có hiệu lực thực hiện.
                  </p>
                  <p className="mt-1 text-justify indent-7">
                    Không bên nào được đơn phương huỷ bỏ Hợp đồng. Trường hợp có tranh chấp xảy ra, trước hết phải được giải quyết thông qua hình thức thương lượng giữa hai bên trên cơ sở tôn trọng, bình đẳng và cùng có lợi. Trong trường hợp hai bên không tự giải quyết được, một trong các bên có quyền khởi kiện ra Tòa án có thẩm quyền nơi có trụ sở của bên Nguyên đơn để yêu cầu giải quyết tranh chấp. Phán quyết của tòa án là quyết định cuối cùng và buộc hai bên thực hiện. Các chi phí liên quan và án phí do bên thua kiện chịu.
                  </p>
                  <p className="mt-1 text-justify indent-7">
                    Hợp đồng này có hiệu lực kể từ ngày ký và tự động thanh lý tại ngày {contractModel.expiryDate}.
                  </p>
                  <p className="mt-1 text-justify indent-7">
                    Hợp đồng này được lập thành 02 (hai) bản bằng Tiếng Việt có nội dung và giá trị pháp lý như nhau. Mỗi bên giữ 01 (một) bản để thực hiện./.
                  </p>

                  {/* Signature table */}
                  <div className="mt-6 grid grid-cols-2 text-center">
                    <div>
                      <div className="font-bold">ĐẠI DIỆN BÊN A</div>
                      <div className="text-[12px] italic">(Ký, ghi rõ họ tên, đóng dấu)</div>
                      <div className="h-16" />
                      <div className="font-bold">{contractModel.leftSigner}</div>
                    </div>
                    <div>
                      <div className="font-bold">ĐẠI DIỆN BÊN B</div>
                      <div className="text-[12px] italic">(Ký, ghi rõ họ tên, đóng dấu)</div>
                      <div className="h-16" />
                      <div className="font-bold">{contractModel.rightSigner}</div>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
