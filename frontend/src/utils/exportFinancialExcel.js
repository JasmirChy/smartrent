import * as XLSX from 'xlsx';
import { formatDualDate, formatDualMonthLabel } from './nepaliDate';

const getLocalDateString = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const parseLocalDateObj = (rawInput) => {
  if (!rawInput) return null;
  if (rawInput instanceof Date) {
    return Number.isNaN(rawInput.getTime()) ? null : rawInput;
  }
  const str = String(rawInput).trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (isoMatch) {
    const dt = new Date(
      Number(isoMatch[1]),
      Number(isoMatch[2]) - 1,
      Number(isoMatch[3])
    );
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const dt = new Date(str);
  return Number.isNaN(dt.getTime()) ? null : dt;
};

export function computeFinancialSummary({
  analytics = {},
  bills = [],
  expenses = [],
  now = new Date(),
  dueSoonDays = 10,
}) {
  const kpis = analytics?.kpis || {};
  const safeBills = Array.isArray(bills) ? bills : [];
  const safeExpenses = Array.isArray(expenses) ? expenses : [];

  const settledBills = safeBills.filter((b) =>
    ['APPROVED', 'PAID_CASH'].includes(b.status)
  );
  const openBills = safeBills.filter(
    (b) => !['APPROVED', 'PAID_CASH'].includes(b.status)
  );

  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const cutoffDate = new Date(startOfToday);
  cutoffDate.setDate(cutoffDate.getDate() + Number(dueSoonDays || 10));

  const dueSoonBills = openBills.filter((b) => {
    const dueRaw = b.due_date || b.cycle_start_date || b.created_at;
    if (!dueRaw) return true;
    const dueDt = parseLocalDateObj(dueRaw);
    return !dueDt || dueDt <= cutoffDate;
  });

  const calculatedRevenue = settledBills.reduce(
    (sum, b) => sum + (Number(b.total_payable || 0) || 0),
    0
  );
  const calculatedPending = openBills.reduce(
    (sum, b) => sum + (Number(b.total_payable || 0) || 0),
    0
  );
  const calculatedDueSoon = dueSoonBills.reduce(
    (sum, b) => sum + (Number(b.total_payable || 0) || 0),
    0
  );
  const calculatedExpenses = safeExpenses.reduce(
    (sum, e) => sum + (Number(e.amount || 0) || 0),
    0
  );
  const calculatedElec = settledBills.reduce(
    (sum, b) => sum + (Number(b.electricity_amount || 0) || 0),
    0
  );
  const calculatedWater = settledBills.reduce(
    (sum, b) => sum + (Number(b.water_bill || 0) || 0),
    0
  );
  const calculatedFines = settledBills.reduce(
    (sum, b) => sum + (Number(b.damage_fine_amount || 0) || 0),
    0
  );

  const totalRevenue = Number(kpis.total_revenue || 0) || calculatedRevenue;
  const totalExpenses = Number(kpis.total_expenses || 0) || calculatedExpenses;
  const netProfit = totalRevenue - totalExpenses;

  return {
    settledBills,
    openBills,
    dueSoonBills,
    totalRevenue,
    totalPending: calculatedPending,
    totalDueSoon: calculatedDueSoon,
    totalExpenses,
    netProfit,
    electricityCollected: Number(kpis.electricity_collected || 0) || calculatedElec,
    waterCollected: Number(kpis.water_collected || 0) || calculatedWater,
    finesCollected: Number(kpis.fines_collected || 0) || calculatedFines,
  };
}

export function exportSmartRentFinancialExcel({
  analytics = {},
  bills = [],
  expenses = [],
  tenants = [],
}) {
  const wb = XLSX.utils.book_new();
  const kpis = analytics?.kpis || {};
  const todayStr = getLocalDateString();
  const stats = computeFinancialSummary({ analytics, bills, expenses });

  const summaryRows = [
    ['SMARTRENT PROPERTY MANAGEMENT — INCOME, EXPENSES & RECEIPTS REPORT'],
    ['Generated On (AD / BS)', formatDualDate(todayStr)],
    [],
    ['KEY FINANCIAL METRIC', 'AMOUNT (NPR)'],
    ['Total Collected Income (Approved & Cash)', stats.totalRevenue],
    ['  • Electricity Collected', stats.electricityCollected],
    ['  • Water Supply Collected', stats.waterCollected],
    ['  • Damage / Rule Fines Collected', stats.finesCollected],
    ['Total Pending / Unpaid Tenant Dues (All Open Bills)', stats.totalPending],
    [`Dues Within ${10}-Day Window`, stats.totalDueSoon],
    ['Total Whole-House Expenses', stats.totalExpenses],
    ['Net Property Profit (Collected - Expenses)', stats.netProfit],
    [],
    ['UNIT & INVOICE COUNTS', 'COUNT'],
    ['Occupied / Total Rooms', `${kpis.occupied_rooms || 0} / ${kpis.total_rooms || 0}`],
    ['Settled Receipts Count', stats.settledBills.length],
    ['All Open / Unpaid Invoices Count', stats.openBills.length],
    ['Due Within 10 Days Count', stats.dueSoonBills.length],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 48 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Executive Summary');

  const paymentRows = (Array.isArray(bills) ? bills : []).map((b, idx) => ({
    'S.N.': idx + 1,
    'Receipt / Ref ID': b.transaction_reference || `BILL-${b.id}`,
    'Tenant Name': b.tenant_name || 'N/A',
    'Tenant Email': b.tenant_email || '',
    'Tenant Phone': b.tenant_phone || '',
    'Room No.': b.room_number || '',
    'Billing Cycle (AD / BS)': formatDualMonthLabel(b.billing_month_label),
    'Due Date (AD / BS)': formatDualDate(b.due_date, 'N/A'),
    'Base Rent (Rs.)': Number(b.base_rent || 0),
    'Water Bill (Rs.)': Number(b.water_bill || 0),
    'Prev Meter': Number(b.previous_meter_reading || 0),
    'Curr Meter':
      b.current_meter_reading != null ? Number(b.current_meter_reading) : '',
    'Units Used': Number(b.units_consumed || 0),
    'Electricity (Rs.)': Number(b.electricity_amount || 0),
    'Fine (Rs.)': Number(b.damage_fine_amount || 0),
    'Fine Reason': b.damage_fine_reason || '',
    'Total Amount (Rs.)': Number(b.total_payable || 0),
    'Method': b.payment_method || 'PENDING',
    'Status': b.status_display || b.status,
    'Settled Date': b.paid_at
      ? formatDualDate(String(b.paid_at).split('T')[0])
      : 'Not Settled',
  }));

  const wsPayments = XLSX.utils.json_to_sheet(
    paymentRows.length > 0
      ? paymentRows
      : [{ Info: 'No bills or receipts recorded yet.' }]
  );
  wsPayments['!cols'] = [
    { wch: 7 },  // S.N.
    { wch: 24 }, // Receipt / Ref ID
    { wch: 22 }, // Tenant Name
    { wch: 26 }, // Tenant Email
    { wch: 16 }, // Tenant Phone
    { wch: 12 }, // Room No.
    { wch: 30 }, // Billing Cycle (AD / BS)
    { wch: 28 }, // Due Date (AD / BS)
    { wch: 15 }, // Base Rent (Rs.)
    { wch: 15 }, // Water Bill (Rs.)
    { wch: 13 }, // Prev Meter
    { wch: 13 }, // Curr Meter
    { wch: 13 }, // Units Used
    { wch: 17 }, // Electricity (Rs.)
    { wch: 14 }, // Fine (Rs.)
    { wch: 34 }, // Fine Reason
    { wch: 18 }, // Total Amount (Rs.)
    { wch: 15 }, // Method
    { wch: 20 }, // Status
    { wch: 26 }, // Settled Date
  ];
  XLSX.utils.book_append_sheet(wb, wsPayments, 'Payments & Receipts');

  const expenseRows = (Array.isArray(expenses) ? expenses : []).map(
    (exp, idx) => ({
      'S.N.': idx + 1,
      'Expense Date (AD / BS)': exp.expense_date
        ? formatDualDate(exp.expense_date)
        : 'N/A',
      'Category': exp.category_display || exp.category,
      'Expense Title': exp.title || '',
      'Amount (Rs.)': Number(exp.amount || 0),
      'Notes': exp.notes || '',
    })
  );
  const wsExpenses = XLSX.utils.json_to_sheet(
    expenseRows.length > 0
      ? expenseRows
      : [{ Info: 'No whole-house expenses recorded yet.' }]
  );
  wsExpenses['!cols'] = [
    { wch: 7 },
    { wch: 28 },
    { wch: 24 },
    { wch: 30 },
    { wch: 16 },
    { wch: 34 },
  ];
  XLSX.utils.book_append_sheet(wb, wsExpenses, 'House Expenses');

  const safeTenants = Array.isArray(tenants) ? tenants : [];
  const tenantRows = safeTenants.map((u, idx) => {
    const tenantAllPending = stats.openBills
      .filter(
        (b) =>
          (b.tenant && u.id && String(b.tenant) === String(u.id)) ||
          (b.tenant_email && u.email && b.tenant_email === u.email)
      )
      .reduce((sum, b) => sum + (Number(b.total_payable || 0) || 0), 0);

    const tenantDueSoon = stats.dueSoonBills
      .filter(
        (b) =>
          (b.tenant && u.id && String(b.tenant) === String(u.id)) ||
          (b.tenant_email && u.email && b.tenant_email === u.email)
      )
      .reduce((sum, b) => sum + (Number(b.total_payable || 0) || 0), 0);

    return {
      'S.N.': idx + 1,
      'Tenant Name': u.full_name || '',
      'Email': u.email || '',
      'Phone': u.phone_number || '',
      'Room': u.room_number ? `Room ${u.room_number}` : 'Unassigned',
      'Total Paid (Rs.)': Number(u.total_paid_amount || 0),
      'All Open Dues (Rs.)': tenantAllPending,
      'Due Within 10 Days (Rs.)': tenantDueSoon,
    };
  });

  const wsTenants = XLSX.utils.json_to_sheet(
    tenantRows.length > 0
      ? tenantRows
      : [{ Info: 'No registered tenants.' }]
  );
  wsTenants['!cols'] = [
    { wch: 7 },
    { wch: 24 },
    { wch: 26 },
    { wch: 16 },
    { wch: 15 },
    { wch: 18 },
    { wch: 20 },
    { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTenants, 'Tenant Summary');

  XLSX.writeFile(
    wb,
    `SmartRent-Income-Expenses-Receipts-${todayStr}.xlsx`
  );
}
