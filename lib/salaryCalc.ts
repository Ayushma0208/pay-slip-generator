export const PROFESSIONAL_TAX = 200
/** Indian payroll month is treated as a 30-day cycle, not office working days. */
export const PAY_CYCLE_DAYS = 30

const MEDICAL_RATIO = 1250 / 52000
const CONVEYANCE_RATIO = 1600 / 52000

export function getDefaultBasic(grossSalary: number): number {
  return parseFloat((grossSalary * 0.5).toFixed(2))
}

export function getDefaultHra(grossSalary: number, basic?: number | null): number {
  const stdBasic =
    basic != null && !Number.isNaN(basic) ? parseFloat(Number(basic).toFixed(2)) : getDefaultBasic(grossSalary)
  return parseFloat((stdBasic * 0.4).toFixed(2))
}

export function getDefaultMedicalAllowance(grossSalary: number): number {
  return parseFloat((grossSalary * MEDICAL_RATIO).toFixed(2))
}

export function getDefaultConveyanceAllowance(grossSalary: number): number {
  return parseFloat((grossSalary * CONVEYANCE_RATIO).toFixed(2))
}

export function getDefaultSpecialAllowance(
  grossSalary: number,
  medicalAllowance?: number | null,
  conveyanceAllowance?: number | null,
  basic?: number | null,
  hra?: number | null
): number {
  const stdBasic =
    basic != null && !Number.isNaN(basic) ? parseFloat(Number(basic).toFixed(2)) : getDefaultBasic(grossSalary)
  const stdHRA =
    hra != null && !Number.isNaN(hra) ? parseFloat(Number(hra).toFixed(2)) : getDefaultHra(grossSalary, stdBasic)
  const medical =
    medicalAllowance != null && !Number.isNaN(medicalAllowance)
      ? parseFloat(Number(medicalAllowance).toFixed(2))
      : getDefaultMedicalAllowance(grossSalary)
  const conveyance =
    conveyanceAllowance != null && !Number.isNaN(conveyanceAllowance)
      ? parseFloat(Number(conveyanceAllowance).toFixed(2))
      : getDefaultConveyanceAllowance(grossSalary)
  return parseFloat((grossSalary - stdBasic - stdHRA - medical - conveyance).toFixed(2))
}

export function getDefaultPfAmount(grossSalary: number): number {
  return parseFloat((grossSalary * 0.5 * 0.12).toFixed(2))
}

/** A blank component is 0 and is left off the payslip. Typed numbers are not recalculated. */
function enteredAmount(value: number | null | undefined): number {
  if (value == null || Number.isNaN(Number(value))) return 0
  return parseFloat(Number(value).toFixed(2))
}

function inclusiveCalendarDays(fromDate: string, toDate: string): number {
  const from = new Date(fromDate + 'T12:00:00')
  const to = new Date(toDate + 'T12:00:00')
  if (to < from) return 0
  return Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1
}

function isFullCalendarMonth(fromDate: string, toDate: string): boolean {
  const from = new Date(fromDate + 'T12:00:00')
  const to = new Date(toDate + 'T12:00:00')
  if (from.getFullYear() !== to.getFullYear() || from.getMonth() !== to.getMonth()) {
    return false
  }
  const lastDay = new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate()
  return from.getDate() === 1 && to.getDate() === lastDay
}

/** Days credited in the 30-day cycle for this from/to range (before LOP). */
export function getPayCycleDaysInPeriod(fromDate: string, toDate: string): number {
  if (isFullCalendarMonth(fromDate, toDate)) return PAY_CYCLE_DAYS
  return Math.min(inclusiveCalendarDays(fromDate, toDate), PAY_CYCLE_DAYS)
}

export type SalaryLineItem = { label: string; amount: number }

export type SalaryCalculationOptions = {
  reimbursements?: SalaryLineItem[]
  /** Extra earning lines (e.g. Gift Allowance) — label + amount */
  extraAllowances?: SalaryLineItem[]
  basic?: number | null
  hra?: number | null
  /** Override standard medical allowance (monthly gross component) */
  medicalAllowance?: number | null
  /** Override standard conveyance / convenience allowance (monthly) */
  conveyanceAllowance?: number | null
  /** Override standard special allowance (monthly) */
  specialAllowance?: number | null
  /** PF employee deduction. null or omitted prints nothing. */
  pfAmount?: number | null
  /**
   * When set, this number is printed as Actual Payable Days and Days Payable.
   * Omit it to use the pay period minus LOP.
   */
  actualPayableDays?: number | null
}

export type SalaryCalculation = ReturnType<typeof calculateSalary>

export function calculateSalary(
  grossSalary: number,
  fromDate: string,
  toDate: string,
  lopDays: number,
  customDeductions: SalaryLineItem[],
  options: SalaryCalculationOptions = {}
) {
  const from = new Date(fromDate + 'T12:00:00')
  const year = from.getFullYear()
  const month = from.getMonth()
  const calendarDaysInMonth = new Date(year, month + 1, 0).getDate()

  const daysInPeriod = getPayCycleDaysInPeriod(fromDate, toDate)
  const totalWorkingDays = PAY_CYCLE_DAYS
  const calculatedPaidDays = parseFloat(Math.max(0, daysInPeriod - lopDays).toFixed(1))
  const overrideDays = options.actualPayableDays
  const effectivePaidDays =
    overrideDays != null && !Number.isNaN(Number(overrideDays))
      ? parseFloat(Math.max(0, Number(overrideDays)).toFixed(1))
      : calculatedPaidDays

  const stdBasic = enteredAmount(options.basic)
  const stdHRA = enteredAmount(options.hra)
  const stdMedical = enteredAmount(options.medicalAllowance)
  const stdConveyance = enteredAmount(options.conveyanceAllowance)
  const stdSpecial = enteredAmount(options.specialAllowance)

  const actualBasic = stdBasic
  const actualHRA = stdHRA
  const actualMedical = stdMedical
  const actualConveyance = stdConveyance
  const actualSpecial = stdSpecial

  const extraAllowances = (options.extraAllowances ?? [])
    .filter((a) => a.label)
    .map((a) => ({
      label: a.label,
      amount: enteredAmount(parseFloat(String(a.amount))),
    }))
    .filter((a) => a.amount !== 0)
  const totalExtraAllowances = parseFloat(
    extraAllowances.reduce((sum, a) => sum + a.amount, 0).toFixed(2)
  )

  const salaryEarnings =
    actualBasic + actualHRA + actualMedical + actualConveyance + actualSpecial + totalExtraAllowances
  const totalEarningsA = parseFloat(salaryEarnings.toFixed(2))

  const pfEmployee = enteredAmount(options.pfAmount)
  const totalPfDeductionsB = pfEmployee

  const professionalTax = PROFESSIONAL_TAX
  const otherTaxDeductions = customDeductions
    .filter((d) => d.label)
    .map((d) => ({ label: d.label, amount: enteredAmount(parseFloat(String(d.amount))) }))
    .filter((d) => d.amount !== 0)
  const otherTaxTotal = parseFloat(
    otherTaxDeductions.reduce((sum, d) => sum + d.amount, 0).toFixed(2)
  )
  const totalTaxesDeductionsC = parseFloat((professionalTax + otherTaxTotal).toFixed(2))

  const reimbursements = (options.reimbursements ?? [])
    .filter((r) => r.label)
    .map((r) => ({ label: r.label, amount: enteredAmount(parseFloat(String(r.amount))) }))
    .filter((r) => r.amount !== 0)
  const totalReimbursementsD = parseFloat(
    reimbursements.reduce((sum, r) => sum + r.amount, 0).toFixed(2)
  )

  const pfEmployer = pfEmployee
  const pfOtherCharges = parseFloat((pfEmployee / 12).toFixed(2))
  const totalOtherComponentsE = parseFloat((pfEmployer + pfOtherCharges).toFixed(2))

  const totalDeductions = parseFloat((totalPfDeductionsB + totalTaxesDeductionsC).toFixed(2))
  const netPay = parseFloat(
    (totalEarningsA - totalPfDeductionsB - totalTaxesDeductionsC + totalReimbursementsD).toFixed(2)
  )
  const totalCost = parseFloat((totalEarningsA + totalOtherComponentsE).toFixed(2))

  return {
    grossSalary,
    stdBasic,
    stdHRA,
    stdMedical,
    stdConveyance,
    stdSpecial,
    actualBasic,
    actualHRA,
    actualMedical,
    actualConveyance,
    actualSpecial,
    extraAllowances,
    totalExtraAllowances,
    totalEarningsA,
    pf: pfEmployee,
    pfEmployee,
    totalPfDeductionsB,
    professionalTax,
    otherTaxDeductions,
    totalTaxesDeductionsC,
    reimbursements,
    totalReimbursementsD,
    pfEmployer,
    pfOtherCharges,
    totalOtherComponentsE,
    customDeductions: otherTaxDeductions,
    totalDeductions,
    netPay,
    totalCost,
    actualGross: totalEarningsA,
    effectivePaidDays,
    daysPayable: effectivePaidDays,
    lopDays,
    totalWorkingDays,
    totalDaysInMonth: calendarDaysInMonth,
    fromDate,
    toDate,
  }
}
