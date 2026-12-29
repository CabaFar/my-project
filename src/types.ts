export type StageId = '0' | '04' | '77' | '118' | '120'

export type DateFilter = 'today' | 'week' | 'month' | 'all'

/** حالة متابعة الطلبات الجديدة (مرحلة 0) */
export type InquiryStatus = 'new' | 'contacted' | 'documents' | 'declined'

export const INQUIRY_STATUSES: {
  id: InquiryStatus
  label: string
}[] = [
  { id: 'new', label: 'جديد' },
  { id: 'contacted', label: 'تم التواصل' },
  { id: 'documents', label: 'ارسل المستندات' },
  { id: 'declined', label: 'لايرغب' },
]

export const INQUIRY_STATUS_LABELS: Record<InquiryStatus, string> = {
  new: 'جديد',
  contacted: 'تم التواصل',
  documents: 'ارسل المستندات',
  declined: 'لايرغب',
}

/** تصنيفات مصدر الطلب الجاهزة في نموذج الإضافة/التعديل */
export const ORDER_SOURCES: string[] = [
  'مندوب معرض 🚗',
  'مندوب وكالة 🚙',
  'موظف فرع 🏦',
  'عميل مباشر',
  'حراج',
]

/** مدن الطلب الجاهزة في نموذج الإضافة/التعديل (حقل اختياري) */
export const ORDER_CITIES: string[] = [
  'حائل',
  'الرياض',
  'تبوك',
  'القصيم',
  'عرعر',
  'سكاكا',
  'الدمام',
  'الخبر',
  'الاحساء',
  'جدة',
  'طريف',
  'المدينة المنورة',
  'مكة',
  'ابها',
  'نجران',
  'جيزان',
]

export function isInquiryStatus(value: unknown): value is InquiryStatus {
  return (
    value === 'new' ||
    value === 'contacted' ||
    value === 'documents' ||
    value === 'declined'
  )
}

export type HistoryAction =
  | 'create'
  | 'update'
  | 'move'
  | 'delete'
  | 'delete_stage'
  | 'target'
  | 'reply'
  | 'month_carry'

export interface Order {
  id: string
  orderNumber: string
  customerName: string
  showroom: string
  financeAmount: number
  commission: number
  stage: StageId
  /** رقم جوال العميل */
  phone: string
  /** السيارة المطلوبة */
  carModel: string
  /** مصدر الطلب */
  source: string
  /** مدينة الطلب (اختيارية؛ الطلبات القديمة قد لا تحملها) */
  city?: string
  /** تاريخ آخر تواصل (YYYY-MM-DD) */
  lastContactAt: string
  /** حالة متابعة الطلبات الجديدة */
  inquiryStatus: InquiryStatus
  /**
   * توافق خلفي مع الأجهزة القديمة:
   * true عندما تكون الحالة تم التواصل أو ارسل المستندات.
   */
  replied: boolean
  /** Free-text notes about the order / customer. */
  notes: string
  /** شهر اللوحة الميلادي YYYY-MM */
  boardMonth: string
  createdAt: string
  updatedAt: string
}

export interface Stage {
  id: StageId
  code: string
  title: string
  description: string
}

export interface HistoryEntry {
  id: string
  at: string
  action: HistoryAction
  orderId?: string
  orderNumber?: string
  customerName?: string
  fromStage?: StageId | null
  toStage?: StageId | null
  detail: string
}

/** Stages whose financing amounts count toward totals (not stage 0 inquiries). */
export const FINANCE_COUNT_STAGES: StageId[] = ['04', '77', '118', '120']

export function countsTowardFinance(stage: StageId): boolean {
  return FINANCE_COUNT_STAGES.includes(stage)
}

export function repliedFromInquiryStatus(status: InquiryStatus): boolean {
  return status === 'contacted' || status === 'documents'
}

/** مراحل يمكن ترحيلها للشهر التالي */
export const CARRY_MONTH_STAGES: StageId[] = ['0', '04', '77']

/** مراحل قابلة للتصدير إلى Excel */
export const EXCEL_EXPORT_STAGES: StageId[] = ['118', '120']

export function canCarryToNextMonth(stage: StageId): boolean {
  return CARRY_MONTH_STAGES.includes(stage)
}

export function canExportToExcel(stage: StageId): boolean {
  return EXCEL_EXPORT_STAGES.includes(stage)
}
