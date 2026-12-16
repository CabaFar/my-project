import { useMemo, useState } from 'react'

const YEAR_LABELS = [
  'السنة الأولى',
  'السنة الثانية',
  'السنة الثالثة',
  'السنة الرابعة',
  'السنة الخامسة',
] as const

/** نسب التناقص السنوي كما في ملف IHC */
const DEPRECIATION = [0, 0.15, 0.1, 0.1, 0.1] as const

function formatMoney(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return new Intl.NumberFormat('en-US', {
    style: 'decimal',
    maximumFractionDigits: 0,
  }).format(value)
}

function formatPct(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return new Intl.NumberFormat('en-US', {
    style: 'decimal',
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(value)
}

function toNumber(raw: string): number {
  const n = Number(raw)
  return Number.isFinite(n) ? n : 0
}

function excelRound(value: number, digits = 0): number {
  const f = 10 ** digits
  return Math.round((value + Number.EPSILON) * f) / f
}

type YearRow = {
  year: number
  label: string
  depreciationPct: number
  vehicleValue: number
  basicPremium: number
  vat: number
  customerAmount: number
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fall through
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  } catch {
    return false
  }
}

/**
 * مطابق لمعادلات ورقة IHC:
 * Rate% = ROUND(مبلغ العميل / القيمة التأمينية * 100, 2)
 * قيمة كل سنة بعد التناقص، ثم قسط العميل = القيمة × النسبة (السنة الأولى = المبلغ المدخل)
 * القسط الأساسي = ROUND(مبلغ العميل * 100/115)
 * الضريبة = ROUND(القسط الأساسي * 15%)
 */
function computeInsuranceSchedule(
  sumInsured: number,
  tenureYears: number,
  customerAnnual: number,
): { ratePct: number; rows: YearRow[]; totals: { basic: number; vat: number; customer: number } } {
  const tenure = Math.min(5, Math.max(0, Math.round(tenureYears)))
  const ratePct =
    sumInsured > 0 ? excelRound((customerAnnual / sumInsured) * 100, 2) : 0

  const vehicleValues: number[] = []
  let value = sumInsured
  for (let i = 0; i < 5; i++) {
    if (i === 0) {
      vehicleValues.push(value)
    } else {
      value = value - value * DEPRECIATION[i]
      vehicleValues.push(value)
    }
  }

  const rows: YearRow[] = []
  for (let i = 0; i < 5; i++) {
    if (tenure < i + 1 || sumInsured <= 0) continue
    const vehicleValue = excelRound(vehicleValues[i], 0)
    const customerAmount =
      i === 0
        ? excelRound(customerAnnual, 0)
        : excelRound((vehicleValue * ratePct) / 100, 0)
    const basicPremium = excelRound((customerAmount * 100) / 115, 0)
    const vat = excelRound(basicPremium * 0.15, 0)
    rows.push({
      year: i + 1,
      label: YEAR_LABELS[i],
      depreciationPct: DEPRECIATION[i] * 100,
      vehicleValue,
      basicPremium,
      vat,
      customerAmount,
    })
  }

  const totals = rows.reduce(
    (acc, row) => ({
      basic: acc.basic + row.basicPremium,
      vat: acc.vat + row.vat,
      customer: acc.customer + row.customerAmount,
    }),
    { basic: 0, vat: 0, customer: 0 },
  )

  return { ratePct, rows, totals }
}

export default function InsuranceCalculator() {
  const [sumInsured, setSumInsured] = useState('88000')
  const [tenure, setTenure] = useState<1 | 2 | 3 | 4 | 5>(5)
  const [customerAnnual, setCustomerAnnual] = useState('7130')
  const [lesseeName, setLesseeName] = useState('')
  const [lesseeId, setLesseeId] = useState('')
  const [copyMsg, setCopyMsg] = useState<string | null>(null)

  const result = useMemo(
    () =>
      computeInsuranceSchedule(
        toNumber(sumInsured),
        tenure,
        toNumber(customerAnnual),
      ),
    [sumInsured, tenure, customerAnnual],
  )

  async function copyResult() {
    const lines = [
      'حاسبة التأمين — بنك الرياض',
      lesseeName.trim() ? `اسم المستأجر: ${lesseeName.trim()}` : null,
      lesseeId.trim() ? `رقم الهوية / الإقامة: ${lesseeId.trim()}` : null,
      `القيمة التأمينية: ${formatMoney(toNumber(sumInsured))}`,
      `عدد سنوات التأجير: ${tenure}`,
      `المبلغ المطلوب من العميل (السنة الأولى): ${formatMoney(toNumber(customerAnnual))}`,
      `النسبة %: ${formatPct(result.ratePct)}`,
      '',
      ...result.rows.map(
        (row) =>
          `${row.label}: قيمة ${formatMoney(row.vehicleValue)} | أساسي ${formatMoney(row.basicPremium)} | ضريبة ${formatMoney(row.vat)} | مطلوب من العميل ${formatMoney(row.customerAmount)}`,
      ),
      '',
      `مجموع القسط الأساسي: ${formatMoney(result.totals.basic)}`,
      `مجموع الضريبة: ${formatMoney(result.totals.vat)}`,
      `مجموع المطلوب من العميل: ${formatMoney(result.totals.customer)}`,
    ].filter((line) => line !== null) as string[]

    const ok = await copyText(lines.join('\n'))
    setCopyMsg(ok ? 'تم نسخ نتيجة التأمين' : 'تعذر النسخ — حاول مرة أخرى')
    window.setTimeout(() => setCopyMsg(null), 2200)
  }

  return (
    <div className="calc-layout insurance-calc">
      <div className="calc-form">
        <label>
          القيمة التأمينية / سعر السيارة (ر.س)
          <input
            type="number"
            min="0"
            step="1"
            inputMode="decimal"
            lang="en"
            value={sumInsured}
            onChange={(e) => setSumInsured(e.target.value)}
            placeholder="مثال: 88000"
          />
        </label>

        <label>
          عدد سنوات التأجير
          <div className="calc-toggle wide" role="group" aria-label="عدد سنوات التأجير">
            {([1, 2, 3, 4, 5] as const).map((y) => (
              <button
                key={y}
                type="button"
                className={tenure === y ? 'active' : ''}
                onClick={() => setTenure(y)}
              >
                {y === 1 ? 'سنة' : `${y} سنوات`}
              </button>
            ))}
          </div>
        </label>

        <label>
          المبلغ السنوي المطلوب من العميل (ر.س)
          <input
            type="number"
            min="0"
            step="1"
            inputMode="decimal"
            lang="en"
            value={customerAnnual}
            onChange={(e) => setCustomerAnnual(e.target.value)}
            placeholder="مثال: 7130"
          />
        </label>

        <div className="calc-result-row highlight insurance-rate-chip">
          <span>النسبة المحسوبة %</span>
          <strong lang="en">{formatPct(result.ratePct)}%</strong>
        </div>

        <label>
          اسم المستأجر (اختياري)
          <input
            value={lesseeName}
            onChange={(e) => setLesseeName(e.target.value)}
            placeholder="اسم العميل"
          />
        </label>

        <label>
          رقم الهوية / الإقامة (اختياري)
          <input
            value={lesseeId}
            onChange={(e) => setLesseeId(e.target.value)}
            placeholder="XXXXXXXXXX"
            dir="ltr"
            inputMode="numeric"
          />
        </label>
      </div>

      <aside className="calc-results" aria-live="polite">
        <div className="calc-results-head">
          <h3>جدول التأمين المتوقع</h3>
          <button type="button" className="btn-ghost calc-copy-btn" onClick={() => void copyResult()}>
            نسخ النتيجة
          </button>
        </div>
        {copyMsg && <p className="calc-copy-feedback">{copyMsg}</p>}

        <div className="insurance-table-wrap">
          <table className="insurance-table">
            <thead>
              <tr>
                <th>السنة</th>
                <th>التناقص %</th>
                <th>قيمة المركبة</th>
                <th>القسط الأساسي</th>
                <th>ضريبة 15%</th>
                <th>مطلوب من العميل</th>
              </tr>
            </thead>
            <tbody>
              {result.rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="insurance-empty">
                    أدخل سعر السيارة والمبلغ السنوي لعرض الجدول
                  </td>
                </tr>
              ) : (
                result.rows.map((row) => (
                  <tr key={row.year}>
                    <td>{row.label}</td>
                    <td lang="en">{formatPct(row.depreciationPct)}%</td>
                    <td lang="en">{formatMoney(row.vehicleValue)}</td>
                    <td lang="en">{formatMoney(row.basicPremium)}</td>
                    <td lang="en">{formatMoney(row.vat)}</td>
                    <td lang="en">{formatMoney(row.customerAmount)}</td>
                  </tr>
                ))
              )}
            </tbody>
            {result.rows.length > 0 && (
              <tfoot>
                <tr>
                  <th colSpan={3}>مجموع الأقساط</th>
                  <th lang="en">{formatMoney(result.totals.basic)}</th>
                  <th lang="en">{formatMoney(result.totals.vat)}</th>
                  <th lang="en">{formatMoney(result.totals.customer)}</th>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <div className="calc-result-row highlight">
          <span>إجمالي المطلوب من العميل على مدة العقد</span>
          <strong lang="en">{formatMoney(result.totals.customer)} ر.س</strong>
        </div>

        <p className="calc-note">
          تنويه: هذه المعادلة للاحتساب المتوقع للسنوات اللاحقة بناءً على تناقص القيمة
          التأمينية ومعايير التسعير للأفراد، علمًا أن هذا التسعير المتوقع غير مُلزم على بنك
          الرياض إنما لغرض حساب تكاليف التأمين بين المؤجر والمستأجر.
        </p>
      </aside>
    </div>
  )
}
