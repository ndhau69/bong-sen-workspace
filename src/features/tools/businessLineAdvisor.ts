import * as XLSX from 'xlsx'
import { VSIC_2025_BY_CODE, VSIC_2025_LEVEL4, type Vsic2025Item } from '@/data/vsic2025'

export interface AdvisedBusinessLine {
  code: string
  name: string
  level1: string
  isPrimary: boolean
  selected: boolean
  reason: string
  score: number
  changeNote: string
  children: string[]
}

export interface ComparisonNoteRow {
  codes: string
  comparison: string
  conditions: string
}

export const OFFICIAL_REFERENCE_LINKS = [
  {
    label: 'Cổng thông tin quốc gia về ĐKDN — Tra cứu ngành nghề',
    shortLabel: 'Tra cứu ngành nghề (ĐKDN)',
    url: 'https://dangkykinhdoanh.gov.vn/vn/pages/nganhnghe.aspx',
  },
  {
    label: 'Cổng thông tin điều kiện đầu tư kinh doanh',
    shortLabel: 'Điều kiện kinh doanh',
    url: 'https://dieukien.dkkd.gov.vn/',
  },
  {
    label: 'Toàn văn Nghị định 168/2025/NĐ-CP về đăng ký doanh nghiệp',
    shortLabel: 'Nghị định 168/2025/NĐ-CP',
    url: 'https://xaydungchinhsach.chinhphu.vn/toan-van-nghi-dinh-168-2025-nd-cp-ve-dang-ky-doanh-nghiep-119250702175708554.htm',
  },
] as const

export function normalizeVi(input: string): string {
  return input
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

interface DomainBundle {
  id: string
  label: string
  triggers: string[]
  primaryCode: string
  codes: Array<{ code: string; reason: string; weight?: number }>
}

const DOMAIN_BUNDLES: DomainBundle[] = [
  {
    id: 'nong-san-rau-cu-hoa-trai-cay',
    label: 'Nông sản, rau củ quả, trái cây, hoa tươi',
    triggers: [
      'nong san',
      'rau cu',
      'rau qua',
      'trai cay',
      'hoa qua',
      'hoa tuoi',
      'cay canh',
      'nong lam san',
      'cu qua',
      'trai cay sach',
      'rau sach',
    ],
    primaryCode: '4632',
    codes: [
      { code: '4620', reason: 'Bán buôn nông sản nguyên liệu, hoa tươi, cây trồng', weight: 98 },
      { code: '4631', reason: 'Bán buôn gạo, lúa mỳ, ngũ cốc', weight: 88 },
      { code: '4632', reason: 'Bán buôn thực phẩm (gồm rau, củ, quả, trái cây)', weight: 100 },
      { code: '4633', reason: 'Bán buôn đồ uống (nước ép, đồ uống bổ trợ)', weight: 78 },
      { code: '4610', reason: 'Đại lý, môi giới, đấu giá nông sản & hàng hóa', weight: 82 },
      { code: '4679', reason: 'Bán buôn chuyên doanh khác bổ trợ', weight: 74 },
      { code: '4690', reason: 'Bán buôn tổng hợp nhiều nhóm hàng', weight: 76 },
      { code: '4711', reason: 'Bán lẻ tổng hợp thực phẩm, nông sản chiếm tỷ trọng lớn', weight: 84 },
      { code: '4719', reason: 'Bán lẻ tổng hợp khác', weight: 72 },
      { code: '4721', reason: 'Bán lẻ lương thực (gạo, ngũ cốc)', weight: 80 },
      { code: '4722', reason: 'Bán lẻ thực phẩm (rau, củ, quả, trái cây tươi)', weight: 96 },
      { code: '4723', reason: 'Bán lẻ đồ uống', weight: 70 },
      { code: '4773', reason: 'Bán lẻ hoa tươi, cây cảnh và hàng hóa mới khác', weight: 94 },
      { code: '4790', reason: 'Dịch vụ trung gian bán lẻ (sàn/kênh online)', weight: 75 },
      { code: '0118', reason: 'Trồng rau, đậu các loại và trồng hoa', weight: 86 },
      { code: '0121', reason: 'Trồng cây ăn quả', weight: 85 },
      { code: '1030', reason: 'Sơ chế, chế biến và bảo quản rau quả', weight: 83 },
      { code: '4933', reason: 'Vận tải hàng hóa bằng đường bộ (giao nhận nông sản)', weight: 77 },
      { code: '5210', reason: 'Kho bãi, kho lạnh và lưu giữ hàng hóa', weight: 76 },
    ],
  },
  {
    id: 'fnb-nha-hang-cafe',
    label: 'Nhà hàng, quán ăn, cà phê, trà sữa, F&B',
    triggers: [
      'nha hang',
      'quan an',
      'an uong',
      'ca phe',
      'cafe',
      'coffee',
      'tra sua',
      'do uong',
      'f b',
      'fnb',
      'bep an',
      'suat an',
      'banh ngot',
      'tiem banh',
    ],
    primaryCode: '5610',
    codes: [
      { code: '5610', reason: 'Nhà hàng và các dịch vụ ăn uống phục vụ lưu động', weight: 100 },
      { code: '5630', reason: 'Dịch vụ phục vụ đồ uống (cà phê, trà sữa, nước giải khát)', weight: 96 },
      { code: '5621', reason: 'Cung cấp dịch vụ ăn uống theo hợp đồng không thường xuyên', weight: 84 },
      { code: '5629', reason: 'Dịch vụ ăn uống khác (suất ăn công nghiệp/văn phòng)', weight: 82 },
      { code: '4632', reason: 'Bán buôn thực phẩm, nguyên liệu F&B', weight: 78 },
      { code: '4633', reason: 'Bán buôn đồ uống', weight: 76 },
      { code: '4722', reason: 'Bán lẻ thực phẩm, đồ ăn mang về', weight: 80 },
      { code: '4723', reason: 'Bán lẻ đồ uống', weight: 79 },
      { code: '1071', reason: 'Sản xuất các loại bánh từ bột', weight: 74 },
      { code: '1079', reason: 'Sản xuất thực phẩm khác chưa phân vào đâu', weight: 72 },
      { code: '4790', reason: 'Dịch vụ trung gian bán lẻ (đặt món online)', weight: 70 },
    ],
  },
  {
    id: 'xay-dung-noi-that',
    label: 'Xây dựng, thi công, nội thất, kiến trúc',
    triggers: [
      'xay dung',
      'thi cong',
      'noi that',
      'kien truc',
      'vat lieu xay dung',
      'vlxd',
      'sua chua nha',
      'hoan thien cong trinh',
      'co dien',
      'mep',
    ],
    primaryCode: '4101',
    codes: [
      { code: '4101', reason: 'Xây dựng nhà để ở', weight: 100 },
      { code: '4102', reason: 'Xây dựng nhà không để ở', weight: 95 },
      { code: '4330', reason: 'Hoàn thiện công trình xây dựng (nội thất, sơn, lát)', weight: 94 },
      { code: '4321', reason: 'Lắp đặt hệ thống điện', weight: 88 },
      { code: '4322', reason: 'Lắp đặt hệ thống cấp, thoát nước, điều hòa', weight: 87 },
      { code: '4329', reason: 'Lắp đặt hệ thống xây dựng khác', weight: 82 },
      { code: '4311', reason: 'Phá dỡ công trình', weight: 76 },
      { code: '4312', reason: 'Chuẩn bị mặt bằng', weight: 78 },
      { code: '4390', reason: 'Hoạt động xây dựng chuyên dụng khác', weight: 80 },
      { code: '7110', reason: 'Hoạt động kiến trúc và tư vấn kỹ thuật có liên quan', weight: 90 },
      { code: '7410', reason: 'Hoạt động thiết kế chuyên dụng (thiết kế nội thất)', weight: 92 },
      { code: '4663', reason: 'Bán buôn vật liệu, thiết bị lắp đặt khác trong xây dựng', weight: 86 },
      { code: '4752', reason: 'Bán lẻ đồ ngũ kim, sơn, kính và thiết bị lắp đặt xây dựng', weight: 84 },
      { code: '3100', reason: 'Sản xuất giường, tủ, bàn, ghế (nội thất)', weight: 79 },
    ],
  },
  {
    id: 'cntt-phan-mem-marketing',
    label: 'CNTT, phần mềm, website, quảng cáo, truyền thông',
    triggers: [
      'phan mem',
      'lap trinh',
      'cong nghe thong tin',
      'cntt',
      'website',
      'thiet ke web',
      'ung dung',
      'app',
      'quang cao',
      'marketing',
      'truyen thong',
      'digital',
      'media',
      'thiet ke do hoa',
    ],
    primaryCode: '6201',
    codes: [
      { code: '6201', reason: 'Lập trình máy vi tính (phần mềm, web, app)', weight: 100 },
      { code: '6202', reason: 'Tư vấn máy vi tính và quản trị hệ thống máy vi tính', weight: 94 },
      { code: '6209', reason: 'Hoạt động dịch vụ CNTT và dịch vụ khác liên quan đến máy vi tính', weight: 90 },
      { code: '6311', reason: 'Xử lý dữ liệu, cho thuê và các hoạt động liên quan', weight: 86 },
      { code: '6312', reason: 'Cổng thông tin', weight: 82 },
      { code: '5820', reason: 'Xuất bản phần mềm', weight: 84 },
      { code: '7310', reason: 'Quảng cáo (digital marketing, booking truyền thông)', weight: 95 },
      { code: '7320', reason: 'Nghiên cứu thị trường và thăm dò dư luận', weight: 80 },
      { code: '7410', reason: 'Hoạt động thiết kế chuyên dụng (đồ họa, nhận diện thương hiệu)', weight: 88 },
      { code: '7020', reason: 'Hoạt động tư vấn quản lý (tư vấn chuyển đổi số, kinh doanh)', weight: 78 },
      { code: '4651', reason: 'Bán buôn máy vi tính, thiết bị ngoại vi và phần mềm', weight: 76 },
      { code: '4740', reason: 'Bán lẻ thiết bị công nghệ thông tin và truyền thông', weight: 74 },
    ],
  },
  {
    id: 'van-tai-logistics',
    label: 'Vận tải, logistics, giao nhận, kho bãi, xuất nhập khẩu',
    triggers: [
      'van tai',
      'logistics',
      'giao nhan',
      'kho bai',
      'kho lanh',
      'chuyen phat',
      'ship hang',
      'van chuyen',
      'xuat nhap khau',
      'xnk',
      'hai quan',
    ],
    primaryCode: '4933',
    codes: [
      { code: '4933', reason: 'Vận tải hàng hóa bằng đường bộ', weight: 100 },
      { code: '5229', reason: 'Hoạt động dịch vụ hỗ trợ khác liên quan đến vận tải (logistics, giao nhận)', weight: 96 },
      { code: '5210', reason: 'Kho bãi và lưu giữ hàng hóa', weight: 94 },
      { code: '5224', reason: 'Bốc xếp hàng hóa', weight: 86 },
      { code: '5225', reason: 'Hoạt động dịch vụ hỗ trợ trực tiếp cho vận tải đường bộ', weight: 82 },
      { code: '5320', reason: 'Chuyển phát', weight: 88 },
      { code: '4932', reason: 'Vận tải hành khách đường bộ khác', weight: 76 },
      { code: '4610', reason: 'Đại lý, môi giới, đấu giá hàng hóa (ủy thác XNK)', weight: 84 },
      { code: '4690', reason: 'Bán buôn tổng hợp (thương mại XNK)', weight: 80 },
      { code: '8292', reason: 'Dịch vụ đóng gói hàng hóa', weight: 75 },
    ],
  },
  {
    id: 'thoi-trang-my-pham-tmdt',
    label: 'Thời trang, quần áo, mỹ phẩm, thương mại điện tử',
    triggers: [
      'thoi trang',
      'quan ao',
      'may mac',
      'my pham',
      'giay dep',
      'tui xach',
      'thuong mai dien tu',
      'tmdt',
      'ban hang online',
      'ban online',
      'shop online',
    ],
    primaryCode: '4641',
    codes: [
      { code: '4641', reason: 'Bán buôn vải, hàng may mặc, giày dép', weight: 98 },
      { code: '4649', reason: 'Bán buôn đồ dùng khác cho gia đình (mỹ phẩm, phụ kiện)', weight: 94 },
      { code: '4771', reason: 'Bán lẻ hàng may mặc, giày dép, hàng da và giả da', weight: 96 },
      { code: '4772', reason: 'Bán lẻ thuốc, dụng cụ y tế, mỹ phẩm và vật phẩm vệ sinh', weight: 95 },
      { code: '4790', reason: 'Hoạt động dịch vụ trung gian bán lẻ (sàn TMĐT / bán online)', weight: 92 },
      { code: '4719', reason: 'Bán lẻ tổng hợp khác', weight: 82 },
      { code: '4690', reason: 'Bán buôn tổng hợp', weight: 80 },
      { code: '1410', reason: 'May trang phục (trừ trang phục từ da lông thú)', weight: 84 },
      { code: '7310', reason: 'Quảng cáo, tiếp thị sản phẩm online', weight: 78 },
      { code: '8292', reason: 'Dịch vụ đóng gói hàng hóa', weight: 74 },
      { code: '5210', reason: 'Kho bãi và lưu giữ hàng hóa', weight: 72 },
    ],
  },
  {
    id: 'spa-lam-dep-y-te',
    label: 'Spa, thẩm mỹ, làm đẹp, tóc, nail, chăm sóc sức khỏe',
    triggers: [
      'spa',
      'lam dep',
      'tham my',
      'cham soc da',
      'cat toc',
      'salon toc',
      'nail',
      'massage',
      'duong sinh',
      'nha khoa',
      'phong kham',
      'duoc pham',
    ],
    primaryCode: '9610',
    codes: [
      { code: '9610', reason: 'Dịch vụ tắm hơi, massage và các dịch vụ tăng cường sức khỏe tương tự', weight: 100 },
      { code: '9631', reason: 'Cắt tóc, làm đầu, gội đầu', weight: 94 },
      { code: '4772', reason: 'Bán lẻ mỹ phẩm, vật phẩm vệ sinh, dụng cụ y tế', weight: 90 },
      { code: '4649', reason: 'Bán buôn mỹ phẩm, đồ dùng cá nhân và gia đình', weight: 86 },
      { code: '8620', reason: 'Hoạt động của các phòng khám đa khoa, chuyên khoa và nha khoa', weight: 82 },
      { code: '8699', reason: 'Hoạt động y tế khác chưa được phân vào đâu', weight: 78 },
      { code: '8559', reason: 'Giáo dục khác (đào tạo nghề spa/thẩm mỹ khi đủ điều kiện)', weight: 74 },
    ],
  },
  {
    id: 'bds-luu-tru',
    label: 'Bất động sản, môi giới, cho thuê, khách sạn, homestay',
    triggers: [
      'bat dong san',
      'bds',
      'moi gioi nha dat',
      'cho thue nha',
      'cho thue van phong',
      'khach san',
      'homestay',
      'luu tru',
      'can ho dich vu',
    ],
    primaryCode: '6810',
    codes: [
      { code: '6810', reason: 'Kinh doanh bất động sản, quyền sử dụng đất', weight: 100 },
      { code: '6820', reason: 'Tư vấn, môi giới, đấu giá bất động sản, đấu giá quyền sử dụng đất', weight: 96 },
      { code: '5510', reason: 'Dịch vụ lưu trú ngắn ngày (khách sạn, homestay, resort)', weight: 92 },
      { code: '5590', reason: 'Cơ sở lưu trú khác (ký túc xá, phòng trọ dài ngày)', weight: 84 },
      { code: '8110', reason: 'Dịch vụ hỗ trợ tổng hợp (quản lý vận hành tòa nhà)', weight: 80 },
      { code: '8121', reason: 'Vệ sinh chung nhà cửa', weight: 75 },
    ],
  },
  {
    id: 'ke-toan-tu-van-doanh-nghiep',
    label: 'Kế toán, thuế, tư vấn quản lý, hành chính văn phòng',
    triggers: [
      'ke toan',
      'dai ly thue',
      'tu van thue',
      'kiem toan',
      'tu van doanh nghiep',
      'tu van quan ly',
      'thanh lap doanh nghiep',
      'dich vu van phong',
      'nhan su',
    ],
    primaryCode: '6920',
    codes: [
      { code: '6920', reason: 'Hoạt động liên quan đến kế toán, kiểm toán và tư vấn về thuế', weight: 100 },
      { code: '7020', reason: 'Hoạt động tư vấn quản lý', weight: 95 },
      { code: '8211', reason: 'Dịch vụ hành chính văn phòng tổng hợp', weight: 88 },
      { code: '8219', reason: 'Photo, chuẩn bị tài liệu và các hoạt động hỗ trợ văn phòng đặc biệt khác', weight: 82 },
      { code: '7810', reason: 'Hoạt động của các trung tâm, đại lý tư vấn, giới thiệu và môi giới lao động', weight: 80 },
      { code: '8299', reason: 'Hoạt động dịch vụ hỗ trợ kinh doanh khác còn lại', weight: 78 },
    ],
  },
  {
    id: 'o-to-xe-may-gara',
    label: 'Ô tô, xe máy, gara sửa chữa, rửa xe, phụ tùng',
    triggers: [
      'o to',
      'xe hoi',
      'xe may',
      'mo to',
      'gara',
      'sua chua o to',
      'sua chua xe',
      'rua xe',
      'phu tung o to',
      'phu tung xe',
      'cham soc xe',
    ],
    primaryCode: '9531',
    codes: [
      { code: '9531', reason: 'Bảo dưỡng, sửa chữa ô tô và xe có động cơ khác (mã mới VSIC 2025)', weight: 100 },
      { code: '9532', reason: 'Bảo dưỡng, sửa chữa mô tô, xe máy (mã mới VSIC 2025)', weight: 92 },
      { code: '4781', reason: 'Bán lẻ ô tô và xe có động cơ khác (mã mới VSIC 2025)', weight: 94 },
      { code: '4782', reason: 'Bán lẻ phụ tùng và các bộ phận phụ trợ của ô tô (mã mới VSIC 2025)', weight: 90 },
      { code: '4783', reason: 'Bán lẻ mô tô, xe máy và phụ tùng (mã mới VSIC 2025)', weight: 86 },
      { code: '4661', reason: 'Bán buôn nhiên liệu rắn, lỏng, khí và dầu mỡ bôi trơn', weight: 78 },
      { code: '7710', reason: 'Cho thuê xe có động cơ', weight: 80 },
    ],
  },
  {
    id: 'giao-duc-dao-tao',
    label: 'Giáo dục, đào tạo, ngoại ngữ, kỹ năng, du học',
    triggers: [
      'giao duc',
      'dao tao',
      'trung tam ngoai ngu',
      'tieng anh',
      'day hoc',
      'ky nang mem',
      'du hoc',
      'gia su',
      'tin hoc',
    ],
    primaryCode: '8559',
    codes: [
      { code: '8559', reason: 'Giáo dục khác chưa được phân vào đâu (ngoại ngữ, tin học, kỹ năng)', weight: 100 },
      { code: '8560', reason: 'Dịch vụ hỗ trợ giáo dục (tư vấn du học, khảo thí)', weight: 92 },
      { code: '8551', reason: 'Giáo dục thể thao và giải trí', weight: 82 },
      { code: '8552', reason: 'Giáo dục văn hóa nghệ thuật', weight: 82 },
      { code: '7020', reason: 'Hoạt động tư vấn quản lý', weight: 76 },
      { code: '8230', reason: 'Tổ chức giới thiệu và xúc tiến thương mại (hội thảo, sự kiện)', weight: 74 },
    ],
  },
  {
    id: 'du-lich-su-kien',
    label: 'Du lịch, lữ hành, đặt vé, tổ chức sự kiện',
    triggers: [
      'du lich',
      'lu hanh',
      'tour',
      've may bay',
      'dat ve',
      'su kien',
      'event',
      'hoi nghi',
    ],
    primaryCode: '7912',
    codes: [
      { code: '7912', reason: 'Điều hành tua du lịch', weight: 100 },
      { code: '7911', reason: 'Đại lý du lịch', weight: 95 },
      { code: '7990', reason: 'Dịch vụ đặt chỗ và các dịch vụ hỗ trợ liên quan đến du lịch', weight: 92 },
      { code: '8230', reason: 'Tổ chức giới thiệu và xúc tiến thương mại (sự kiện, hội chợ)', weight: 90 },
      { code: '4932', reason: 'Vận tải hành khách đường bộ khác (xe du lịch)', weight: 82 },
      { code: '5510', reason: 'Dịch vụ lưu trú ngắn ngày', weight: 80 },
    ],
  },
]

const SYNONYM_EXPANSIONS: Array<[string, string[]]> = [
  ['trai cay', ['qua', 'cay an qua', 'thuc pham']],
  ['hoa qua', ['qua', 'cay an qua', 'thuc pham']],
  ['rau cu', ['rau', 'qua', 'thuc pham']],
  ['hoa tuoi', ['hoa', 'cay canh', 'hoa va cay']],
  ['nong san', ['nong lam san', 'gao', 'ngu coc', 'thuc pham']],
  ['hai san', ['thuy san', 'ca', 'tom', 'thuc pham']],
  ['thuy san', ['thuy san', 'nuoi trong thuy san', 'che bien thuy san']],
  ['ca phe', ['ca phe', 'do uong', 'phuc vu do uong']],
  ['cafe', ['ca phe', 'do uong', 'phuc vu do uong']],
  ['tra sua', ['do uong', 'phuc vu do uong']],
  ['nha hang', ['nha hang', 'an uong']],
  ['quan an', ['nha hang', 'an uong']],
  ['online', ['trung gian ban le', 'ban le']],
  ['tmdt', ['trung gian ban le', 'ban le']],
  ['thuong mai dien tu', ['trung gian ban le', 'ban le']],
  ['web', ['lap trinh may vi tinh', 'cong thong tin']],
  ['app', ['lap trinh may vi tinh', 'phan mem']],
  ['phan mem', ['lap trinh may vi tinh', 'xuat ban phan mem', 'tu van may vi tinh']],
  ['noi that', ['hoan thien cong trinh', 'thiet ke chuyen dung', 'giuong tu ban ghe']],
  ['logistics', ['ho tro khac lien quan den van tai', 'kho bai', 'van tai hang hoa']],
  ['chuyen phat', ['chuyen phat', 'van tai hang hoa']],
  ['my pham', ['my pham', 'ban le thuoc dung cu y te my pham', 'ban buon do dung khac cho gia dinh']],
  ['quan ao', ['may mac', 'trang phuc', 'vai']],
  ['thoi trang', ['may mac', 'giay dep', 'trang phuc']],
  ['gara', ['bao duong sua chua o to', 'phu tung o to']],
  ['o to', ['o to', 'xe co dong co']],
  ['xe may', ['mo to xe may']],
  ['bds', ['bat dong san']],
  ['homestay', ['luu tru ngan ngay']],
  ['khach san', ['luu tru ngan ngay']],
  ['du hoc', ['ho tro giao duc']],
  ['ngoai ngu', ['giao duc khac']],
  ['in an', ['in an', 'dich vu lien quan den in']],
  ['bao bi', ['bao bi', 'san pham tu plastic', 'giay']],
  ['co khi', ['gia cong co khi', 'san xuat cac cau kien kim loai']],
  ['dien mat troi', ['san xuat dien', 'lap dat he thong dien']],
  ['nang luong', ['san xuat dien', 'truyen tai va phan phoi dien']],
]

const STOP_WORDS = new Set([
  'va',
  'cac',
  'loai',
  'kinh',
  'doanh',
  'cong',
  'ty',
  'dich',
  'vu',
  'hoat',
  'dong',
  'muon',
  'lam',
  'mo',
  'chuyen',
  've',
  'cho',
  'cua',
  'tai',
  'voi',
  'tu',
  'den',
  'nhu',
  'khac',
  'ban',
  'hang',
])

interface IndexedVsic {
  item: Vsic2025Item
  normName: string
  normChildren: string[]
  normAll: string
}

const INDEXED_VSIC: IndexedVsic[] = VSIC_2025_LEVEL4.map((item) => {
  const normName = normalizeVi(item.name)
  const normChildren = item.children.map((c) => normalizeVi(c))
  return {
    item,
    normName,
    normChildren,
    normAll: `${item.code} ${normName} ${normChildren.join(' ')}`,
  }
})

export function searchVsic2025(query: string, limit = 30): Vsic2025Item[] {
  const norm = normalizeVi(query)
  if (!norm) return VSIC_2025_LEVEL4.slice(0, limit)
  const tokens = norm.split(' ').filter((t) => t.length >= 2)

  const scored: Array<{ item: Vsic2025Item; score: number }> = []
  for (const idx of INDEXED_VSIC) {
    let score = 0
    if (idx.item.code === norm) score += 200
    else if (idx.item.code.startsWith(norm)) score += 120
    if (idx.normName.includes(norm)) score += 100
    if (idx.normChildren.some((c) => c.includes(norm))) score += 75
    if (tokens.length > 0) {
      let matchedTokens = 0
      for (const tok of tokens) {
        if (idx.normName.includes(tok)) {
          score += 18
          matchedTokens++
        } else if (idx.normChildren.some((c) => c.includes(tok))) {
          score += 12
          matchedTokens++
        }
      }
      if (matchedTokens === tokens.length) score += 30
    }
    if (score > 0) scored.push({ item: idx.item, score })
  }

  scored.sort((a, b) => b.score - a.score || a.item.code.localeCompare(b.item.code))
  return scored.slice(0, limit).map((s) => s.item)
}

export function adviseBusinessLines(freetext: string): {
  items: AdvisedBusinessLine[]
  matchedBundles: string[]
} {
  const raw = freetext.trim()
  if (!raw) return { items: [], matchedBundles: [] }

  const normFull = normalizeVi(raw)
  const clauses = raw
    .split(/[,;\n/+|]+|\bvà\b/gi)
    .map((c) => c.trim())
    .filter((c) => c.length >= 2)

  const normClauses = clauses.map((c) => normalizeVi(c)).filter(Boolean)
  const scoreMap = new Map<string, { score: number; reasons: string[]; bundleOrder?: number }>()
  const matchedBundles: string[] = []
  let suggestedPrimaryCode: string | null = null

  // 1. Check domain bundles
  for (const bundle of DOMAIN_BUNDLES) {
    const matchedTriggers = bundle.triggers.filter((t) => normFull.includes(t))
    if (matchedTriggers.length > 0) {
      matchedBundles.push(bundle.label)
      if (!suggestedPrimaryCode) suggestedPrimaryCode = bundle.primaryCode
      const triggerBoost = Math.min(matchedTriggers.length * 10, 30)
      bundle.codes.forEach((entry, orderIdx) => {
        if (!VSIC_2025_BY_CODE[entry.code]) return
        const prev = scoreMap.get(entry.code)
        const addScore = (entry.weight ?? 80) + triggerBoost
        if (!prev) {
          scoreMap.set(entry.code, {
            score: addScore,
            reasons: [entry.reason],
            bundleOrder: matchedBundles.length === 1 ? orderIdx : undefined,
          })
        } else {
          prev.score = Math.max(prev.score, addScore) + 12
          if (!prev.reasons.includes(entry.reason)) prev.reasons.push(entry.reason)
        }
      })
    }
  }

  // 2. Direct 4-digit code mentions in text
  const codeMentions = raw.match(/\b\d{4}\b/g) || []
  for (const code of codeMentions) {
    if (VSIC_2025_BY_CODE[code]) {
      const prev = scoreMap.get(code)
      if (!prev) {
        scoreMap.set(code, { score: 150, reasons: ['Khớp trực tiếp mã cấp 4 trong nội dung nhập'] })
      } else {
        prev.score += 60
      }
      if (!suggestedPrimaryCode) suggestedPrimaryCode = code
    }
  }

  // 3. Build expanded search phrases from clauses + synonyms
  const expandedPhrases: Array<{ phrase: string; source: string; boost: number }> = []
  for (const nc of normClauses) {
    expandedPhrases.push({ phrase: nc, source: nc, boost: 1 })
    for (const [key, targets] of SYNONYM_EXPANSIONS) {
      if (nc.includes(key)) {
        for (const t of targets) {
          expandedPhrases.push({ phrase: t, source: key, boost: 0.85 })
        }
      }
    }
  }

  // 4. Lexical + Level-5 child matching across all 495 VSIC 2025 codes
  for (const idx of INDEXED_VSIC) {
    let lexScore = 0
    const matchedLabels: string[] = []

    for (const ep of expandedPhrases) {
      if (ep.phrase.length < 3) continue
      if (idx.normName.includes(ep.phrase)) {
        lexScore += 55 * ep.boost
        matchedLabels.push(`Khớp tên ngành "${ep.source}"`)
      } else if (idx.normChildren.some((ch) => ch.includes(ep.phrase))) {
        lexScore += 45 * ep.boost
        matchedLabels.push(`Khớp chi tiết cấp 5 "${ep.source}"`)
      } else {
        const toks = ep.phrase
          .split(' ')
          .filter((t) => t.length >= 2 && !STOP_WORDS.has(t))
        if (toks.length >= 2) {
          const hitName = toks.filter((t) => idx.normName.includes(t)).length
          const hitChild = toks.filter((t) => idx.normChildren.some((ch) => ch.includes(t))).length
          const ratio = Math.max(hitName, hitChild) / toks.length
          if (ratio >= 0.75) {
            lexScore += Math.round(35 * ratio * ep.boost)
            matchedLabels.push(`Liên quan "${ep.source}"`)
          }
        }
      }
    }

    if (lexScore >= 30) {
      const prev = scoreMap.get(idx.item.code)
      const uniqueLabel = matchedLabels[0] || 'Khớp từ khóa ngành nghề'
      if (!prev) {
        scoreMap.set(idx.item.code, {
          score: lexScore,
          reasons: [uniqueLabel],
        })
      } else {
        prev.score += Math.min(lexScore * 0.4, 30)
      }
    }
  }

  // Sort & cap
  const entries = Array.from(scoreMap.entries())
    .map(([code, meta]) => ({
      item: VSIC_2025_BY_CODE[code],
      ...meta,
    }))
    .filter((e) => Boolean(e.item))

  // If a single bundle matched cleanly, preserve its logical business order first, then any extra lexical hits
  entries.sort((a, b) => {
    if (a.bundleOrder !== undefined && b.bundleOrder !== undefined) {
      return a.bundleOrder - b.bundleOrder
    }
    if (a.bundleOrder !== undefined) return -1
    if (b.bundleOrder !== undefined) return 1
    return b.score - a.score || a.item.code.localeCompare(b.item.code)
  })

  const maxResults = matchedBundles.length > 0 ? 22 : 16
  const topEntries = entries.slice(0, maxResults)

  if (!suggestedPrimaryCode && topEntries.length > 0) {
    // Pick highest scoring entry as primary
    const best = [...topEntries].sort((a, b) => b.score - a.score)[0]
    suggestedPrimaryCode = best.item.code
  }

  const items: AdvisedBusinessLine[] = topEntries.map((e) => ({
    code: e.item.code,
    name: e.item.name,
    level1: e.item.level1,
    isPrimary: e.item.code === suggestedPrimaryCode,
    selected: true,
    reason: e.reasons[0] || 'Phù hợp mô tả ngành nghề',
    score: Math.round(e.score),
    changeNote: e.item.changeNote,
    children: e.item.children,
  }))

  // Ensure exactly 1 primary if list is non-empty
  if (items.length > 0 && !items.some((i) => i.isPrimary)) {
    items[0].isPrimary = true
  }

  return { items, matchedBundles }
}

export function generateComparisonNotes(items: AdvisedBusinessLine[]): ComparisonNoteRow[] {
  const active = items.filter((i) => i.selected)
  if (active.length === 0) return []

  const notes: ComparisonNoteRow[] = []
  const codes = active.map((i) => i.code)
  const codeSet = new Set(codes)

  // 1. Retail VSIC 2025 wording update (47xx excluding 478x & 4790)
  const retailCodes = codes.filter(
    (c) => c.startsWith('47') && !c.startsWith('478') && c !== '4790'
  )
  if (retailCodes.length > 0) {
    notes.push({
      codes: retailCodes.join(', '),
      comparison:
        'Đã lược bỏ cụm từ phân loại theo địa điểm bán hàng ("trong cửa hàng tổng hợp / chuyên doanh") theo chuẩn VSIC 2025 (QĐ 36/2025/QĐ-TTg).',
      conditions:
        'Bao phủ mọi hình thức bán lẻ tại cửa hàng, siêu thị, chợ, lưu động hoặc online cho từng nhóm mặt hàng tương ứng.',
    })
  }

  // 2. Warning about old 478x (moved to vehicles in VSIC 2025)
  const hasFoodOrAgriRetail = retailCodes.some((c) => ['4711', '4721', '4722', '4723', '4773'].includes(c))
  const hasVehicleRetail = codes.some((c) => ['4781', '4782', '4783', '9531', '9532'].includes(c))
  if (hasFoodOrAgriRetail && !hasVehicleRetail) {
    notes.push({
      codes: '4781, 4789 (Đã loại bỏ)',
      comparison:
        'VSIC 2025 bỏ hoàn toàn nhóm 478 bán lưu động/tại chợ; nhóm 478 mới là Bán lẻ ô tô, mô tô, xe máy và phụ tùng.',
      conditions:
        'Không đưa mã 4781, 4789 vào hồ sơ kinh doanh nông sản / thực phẩm / bán lẻ thông thường.',
    })
  } else if (hasVehicleRetail) {
    const vehCodes = codes.filter((c) => ['4781', '4782', '4783', '9531', '9532'].includes(c))
    notes.push({
      codes: vehCodes.join(', '),
      comparison:
        'VSIC 2025 bỏ toàn bộ nhóm 45 (VSIC 2018), chuyển bán lẻ ô tô/xe máy sang nhóm 478 (4781–4783) và bảo dưỡng sửa chữa sang nhóm 953 (9531–9532).',
      conditions:
        'Áp dụng đúng mã mới theo QĐ 36/2025/QĐ-TTg; cơ sở sửa chữa quy mô lớn cần đảm bảo PCCC & môi trường.',
    })
  }

  // 3. Primary business line guidance
  const primary = active.find((i) => i.isPrimary)
  if (primary) {
    const top3 = active.slice(0, 3).map((i) => i.code).join(' / ')
    notes.push({
      codes: top3,
      comparison: 'Lựa chọn 01 mã làm Ngành chính (đánh dấu x) theo Nghị định 168/2025/NĐ-CP.',
      conditions: `Đang chọn ${primary.code} (${primary.name}) làm ngành chính. Doanh nghiệp có thể chuyển dấu x sang mã có tỷ trọng doanh thu dự kiến cao nhất.`,
    })
  }

  // 4. Leading-zero codes & supplementary / conditional business alerts
  const leadingZeroCodes = codes.filter((c) => c.startsWith('0'))
  const conditionalHints: string[] = []
  const conditionalCodes: string[] = []

  if (leadingZeroCodes.length > 0) {
    conditionalCodes.push(...leadingZeroCodes)
    conditionalHints.push(
      `Mã ${leadingZeroCodes.join(', ')} giữ định dạng text (@) tránh mất số 0 ở đầu.`
    )
  }

  const foodProcessing = codes.filter((c) => c.startsWith('10') || c.startsWith('56'))
  if (foodProcessing.length > 0) {
    conditionalCodes.push(...foodProcessing)
    conditionalHints.push(
      `Mã ${foodProcessing.join(', ')} cần đáp ứng điều kiện An toàn thực phẩm (ATTP) khi vận hành xưởng sơ chế / cơ sở ăn uống.`
    )
  }

  const transportCodes = codes.filter((c) => ['4932', '4933'].includes(c))
  if (transportCodes.length > 0) {
    conditionalCodes.push(...transportCodes)
    conditionalHints.push(
      `Mã ${transportCodes.join(', ')} cần Giấy phép kinh doanh vận tải bằng xe ô tô nếu thu cước vận chuyển.`
    )
  }

  if (codeSet.has('5210')) {
    conditionalCodes.push('5210')
    conditionalHints.push('Kho bãi / kho lạnh (5210) quy mô lớn cần đáp ứng điều kiện PCCC.')
  }

  const bdsCodes = codes.filter((c) => ['6810', '6820'].includes(c))
  if (bdsCodes.length > 0) {
    conditionalCodes.push(...bdsCodes)
    conditionalHints.push(
      `Mã ${bdsCodes.join(', ')} là ngành nghề kinh doanh có điều kiện theo Luật Kinh doanh BĐS (chứng chỉ môi giới/sàn giao dịch nếu kinh doanh dịch vụ).`
    )
  }

  if (codeSet.has('6920')) {
    conditionalCodes.push('6920')
    conditionalHints.push(
      'Mã 6920 (dịch vụ kế toán / đại lý thuế) cần giấy chứng nhận đủ điều kiện kinh doanh dịch vụ kế toán / chứng chỉ hành nghề khi cung cấp dịch vụ.'
    )
  }

  const eduCodes = codes.filter((c) => c.startsWith('85'))
  if (eduCodes.length > 0) {
    conditionalCodes.push(...eduCodes)
    conditionalHints.push(
      `Mã ${eduCodes.join(', ')} cần giấy phép hoạt động giáo dục / đào tạo từ Sở GD&ĐT trước khi tuyển sinh.`
    )
  }

  const travelCodes = codes.filter((c) => ['7911', '7912'].includes(c))
  if (travelCodes.length > 0) {
    conditionalCodes.push(...travelCodes)
    conditionalHints.push(
      `Mã ${travelCodes.join(', ')} cần Giấy phép kinh doanh dịch vụ lữ hành nội địa/quốc tế và ký quỹ theo Luật Du lịch.`
    )
  }

  const medCodes = codes.filter((c) => c.startsWith('86'))
  if (medCodes.length > 0) {
    conditionalCodes.push(...medCodes)
    conditionalHints.push(
      `Mã ${medCodes.join(', ')} cần Giấy phép hoạt động khám chữa bệnh của Sở Y tế / Bộ Y tế.`
    )
  }

  if (conditionalHints.length > 0) {
    const uniqCondCodes = Array.from(new Set(conditionalCodes))
    notes.push({
      codes: uniqCondCodes.join(', '),
      comparison: 'Nhóm ngành bổ trợ & ngành nghề cần lưu ý điều kiện hoạt động (tra cứu thêm tại dieukien.dkkd.gov.vn).',
      conditions: conditionalHints.join(' '),
    })
  }

  // 5. Official VSIC 2018 -> 2025 change notes for any remaining changed codes
  const otherChanged = active.filter(
    (i) =>
      i.changeNote &&
      !retailCodes.includes(i.code) &&
      !['4781', '4782', '4783', '9531', '9532'].includes(i.code)
  )
  if (otherChanged.length > 0) {
    const sample = otherChanged.slice(0, 4)
    notes.push({
      codes: sample.map((s) => s.code).join(', '),
      comparison: sample.map((s) => `${s.code}: ${s.changeNote}`).join(' | '),
      conditions:
        'Đã chuẩn hóa nguyên văn tên ngành cấp 4 theo Bảng so sánh VSIC 2018 - 2025 (QĐ 36/2025/QĐ-TTg).',
    })
  }

  return notes
}

export function exportBusinessLinesToExcel(
  items: AdvisedBusinessLine[],
  notes: ComparisonNoteRow[],
  companyName?: string
) {
  const active = items.filter((i) => i.selected)
  if (active.length === 0) return

  const cleanCompany = companyName?.trim()
  const titleText = cleanCompany
    ? `DANH MỤC NGÀNH, NGHỀ KINH DOANH CHUẨN VSIC 2025 (${cleanCompany.toUpperCase()})`
    : 'DANH MỤC NGÀNH, NGHỀ KINH DOANH CHUẨN VSIC 2025'
  const subtitleText =
    'Đối chiếu 100% nguyên văn từ Bảng so sánh VSIC 2018 - 2025 (QĐ 36/2025/QĐ-TTg) | Ghi cấp 4 không chi tiết theo Nghị định 168/2025/NĐ-CP'

  const sheet1Rows: Array<Array<string | number>> = [
    [titleText],
    [subtitleText],
    [],
    ['STT', 'Tên ngành', 'Mã ngành', 'Ngành chính'],
    ...active.map((item, idx) => [idx + 1, item.name, item.code, item.isPrimary ? 'x' : '']),
  ]

  const ws1 = XLSX.utils.aoa_to_sheet(sheet1Rows)
  ws1['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 3 } },
  ]
  ws1['!cols'] = [{ wch: 7 }, { wch: 76 }, { wch: 14 }, { wch: 15 }]

  // Force text format '@' on Mã ngành column (col C, row index >= 4) to preserve leading zeros like 0118, 0121
  for (let r = 4; r < sheet1Rows.length; r++) {
    const addr = XLSX.utils.encode_cell({ r, c: 2 })
    if (ws1[addr]) {
      ws1[addr].t = 's'
      ws1[addr].v = String(ws1[addr].v)
      ws1[addr].z = '@'
    }
  }

  const sheet2Rows: Array<Array<string | number>> = [
    ['ĐỐI CHIẾU CẬP NHẬT TỪ VSIC 2018 SANG VSIC 2025 & LƯU Ý HOẠT ĐỘNG'],
    [],
    ['STT', 'Mã ngành', 'Nội dung đối chiếu VSIC 2025', 'Lưu ý áp dụng & Điều kiện hoạt động'],
    ...notes.map((n, idx) => [idx + 1, n.codes, n.comparison, n.conditions]),
  ]

  const ws2 = XLSX.utils.aoa_to_sheet(sheet2Rows)
  ws2['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }]
  ws2['!cols'] = [{ wch: 7 }, { wch: 24 }, { wch: 52 }, { wch: 58 }]

  const wb = XLSX.utils.book_new()
  const sheet1Name = `Danh muc VSIC 2025 (${active.length}ma)`.slice(0, 31)
  XLSX.utils.book_append_sheet(wb, ws1, sheet1Name)
  XLSX.utils.book_append_sheet(wb, ws2, 'Doi chieu VSIC 2025 & Dieu kien')

  const safeSlug = cleanCompany
    ? normalizeVi(cleanCompany).replace(/\s+/g, '_').slice(0, 32)
    : 'Tu_van'
  const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  XLSX.writeFile(wb, `Danh_muc_nganh_nghe_${safeSlug}_VSIC2025_${dateTag}.xlsx`)
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const test = current ? `${current} ${word}` : word
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current)
      current = word
    } else {
      current = test
    }
  }
  if (current) lines.push(current)
  return lines.length > 0 ? lines : ['']
}

export function renderBusinessLinesToPngDataUrl(
  items: AdvisedBusinessLine[],
  notes: ComparisonNoteRow[],
  companyName?: string
): string {
  const active = items.filter((i) => i.selected)
  if (active.length === 0) return ''

  const scale = 2
  const width = 1080
  const padX = 36
  const tableWidth = width - padX * 2
  const colWidths = [56, tableWidth - 56 - 118 - 118, 118, 118]
  const fontFamily = '"Segoe UI", system-ui, -apple-system, Roboto, sans-serif'

  // Pre-measure heights using an offscreen canvas
  const measureCanvas = document.createElement('canvas')
  const mctx = measureCanvas.getContext('2d')
  if (!mctx) return ''

  mctx.font = `500 14px ${fontFamily}`
  const rowLayouts = active.map((item) => {
    const lines = wrapCanvasText(mctx, item.name, colWidths[1] - 24)
    const rowHeight = Math.max(40, lines.length * 20 + 18)
    return { item, lines, rowHeight }
  })

  // Measure notes section
  mctx.font = `400 12.5px ${fontFamily}`
  const noteLayouts = notes.map((n) => {
    const text = `[${n.codes}] ${n.comparison} — ${n.conditions}`
    const lines = wrapCanvasText(mctx, text, tableWidth - 28)
    return { lines, height: lines.length * 18 + 10 }
  })

  const headerHeight = 104
  const tableHeaderHeight = 40
  const rowsTotalHeight = rowLayouts.reduce((s, r) => s + r.rowHeight, 0)
  const notesHeaderHeight = notes.length > 0 ? 44 : 0
  const notesBodyHeight = noteLayouts.reduce((s, n) => s + n.height, 0)
  const footerHeight = 44
  const totalHeight =
    headerHeight +
    20 +
    tableHeaderHeight +
    rowsTotalHeight +
    (notes.length > 0 ? 22 + notesHeaderHeight + notesBodyHeight + 12 : 0) +
    footerHeight +
    20

  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = totalHeight * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  ctx.scale(scale, scale)

  // Background
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, totalHeight)

  // Header Banner
  const grad = ctx.createLinearGradient(0, 0, width, headerHeight)
  grad.addColorStop(0, '#0f172a')
  grad.addColorStop(1, '#1e3a5f')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, width, headerHeight)

  const cleanCompany = companyName?.trim()
  const title = cleanCompany
    ? `DANH MỤC NGÀNH, NGHỀ KINH DOANH CHUẨN VSIC 2025 — ${cleanCompany.toUpperCase()}`
    : 'DANH MỤC NGÀNH, NGHỀ KINH DOANH CHUẨN VSIC 2025'
  ctx.fillStyle = '#ffffff'
  ctx.font = `700 18px ${fontFamily}`
  ctx.fillText(title, padX, 42, tableWidth)

  ctx.fillStyle = '#cbd5e1'
  ctx.font = `400 12.5px ${fontFamily}`
  ctx.fillText(
    `Đối chiếu nguyên văn QĐ 36/2025/QĐ-TTg (VSIC 2025) • Ghi mã cấp 4 theo Nghị định 168/2025/NĐ-CP • Tổng cộng ${active.length} mã ngành`,
    padX,
    70,
    tableWidth
  )

  // Table Header
  let y = headerHeight + 20
  ctx.fillStyle = '#f1f5f9'
  ctx.fillRect(padX, y, tableWidth, tableHeaderHeight)
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 1
  ctx.strokeRect(padX, y, tableWidth, tableHeaderHeight)

  const headers = ['STT', 'Tên ngành kinh tế (VSIC 2025)', 'Mã ngành', 'Ngành chính']
  ctx.fillStyle = '#0f172a'
  ctx.font = `700 13px ${fontFamily}`
  let x = padX
  headers.forEach((h, i) => {
    const cw = colWidths[i]
    if (i === 1) {
      ctx.textAlign = 'left'
      ctx.fillText(h, x + 12, y + 25)
    } else {
      ctx.textAlign = 'center'
      ctx.fillText(h, x + cw / 2, y + 25)
    }
    if (i > 0) {
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x, y + tableHeaderHeight)
      ctx.stroke()
    }
    x += cw
  })

  y += tableHeaderHeight

  // Table Rows
  rowLayouts.forEach((row, idx) => {
    const { item, lines, rowHeight } = row
    ctx.fillStyle = item.isPrimary ? '#ecfdf5' : idx % 2 === 0 ? '#ffffff' : '#f8fafc'
    ctx.fillRect(padX, y, tableWidth, rowHeight)

    ctx.strokeStyle = '#e2e8f0'
    ctx.strokeRect(padX, y, tableWidth, rowHeight)

    let cx = padX
    // Vertical grid lines
    for (let i = 1; i < colWidths.length; i++) {
      cx += colWidths[i - 1]
      ctx.beginPath()
      ctx.moveTo(cx, y)
      ctx.lineTo(cx, y + rowHeight)
      ctx.stroke()
    }

    const midY = y + rowHeight / 2 + 5

    // STT
    ctx.fillStyle = '#475569'
    ctx.font = `500 13px ${fontFamily}`
    ctx.textAlign = 'center'
    ctx.fillText(String(idx + 1), padX + colWidths[0] / 2, midY)

    // Name
    ctx.fillStyle = item.isPrimary ? '#065f46' : '#0f172a'
    ctx.font = item.isPrimary ? `700 14px ${fontFamily}` : `500 14px ${fontFamily}`
    ctx.textAlign = 'left'
    const textBlockH = lines.length * 20
    const startTextY = y + (rowHeight - textBlockH) / 2 + 15
    lines.forEach((ln, li) => {
      ctx.fillText(ln, padX + colWidths[0] + 12, startTextY + li * 20)
    })

    // Code
    ctx.fillStyle = '#1e293b'
    ctx.font = `700 14px "Consolas", monospace`
    ctx.textAlign = 'center'
    ctx.fillText(item.code, padX + colWidths[0] + colWidths[1] + colWidths[2] / 2, midY)

    // Primary
    if (item.isPrimary) {
      const badgeX = padX + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] / 2
      ctx.fillStyle = '#059669'
      ctx.beginPath()
      ctx.roundRect(badgeX - 36, y + rowHeight / 2 - 12, 72, 24, 12)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.font = `700 12px ${fontFamily}`
      ctx.fillText('Chính (x)', badgeX, y + rowHeight / 2 + 4)
    }

    y += rowHeight
  })

  // Notes section
  if (notes.length > 0) {
    y += 22
    const boxHeight = notesHeaderHeight + notesBodyHeight + 10
    ctx.fillStyle = '#fffbeb'
    ctx.strokeStyle = '#fcd34d'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.roundRect(padX, y, tableWidth, boxHeight, 8)
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = '#92400e'
    ctx.font = `700 13px ${fontFamily}`
    ctx.textAlign = 'left'
    ctx.fillText('ĐỐI CHIẾU VSIC 2018 → VSIC 2025 & LƯU Ý ĐIỀU KIỆN HOẠT ĐỘNG', padX + 14, y + 26)

    let ny = y + notesHeaderHeight
    ctx.fillStyle = '#78350f'
    ctx.font = `400 12.5px ${fontFamily}`
    noteLayouts.forEach((nl) => {
      nl.lines.forEach((ln, li) => {
        ctx.fillText(ln, padX + 14, ny + li * 18)
      })
      ny += nl.height
    })
    y += boxHeight
  }

  // Footer
  ctx.fillStyle = '#64748b'
  ctx.font = `400 11.5px ${fontFamily}`
  ctx.textAlign = 'left'
  ctx.fillText(
    'Bông Sen Workspace • Tra cứu chuẩn VSIC 2025 (QĐ 36/2025/QĐ-TTg) & NĐ 168/2025/NĐ-CP',
    padX,
    totalHeight - 18
  )
  ctx.textAlign = 'right'
  ctx.fillText(
    `Ngày xuất: ${new Date().toLocaleDateString('vi-VN')}`,
    width - padX,
    totalHeight - 18
  )

  return canvas.toDataURL('image/png')
}
