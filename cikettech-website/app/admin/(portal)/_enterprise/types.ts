/** Response shapes for the enterprise admin API (see cikettech-backend/src/data/admin). */

export type Warehouse = {
  id: string;
  name: string;
  code: string;
  location: string;
  is_default: boolean;
  is_active: boolean;
  item_count: number;
  total_units: number;
  created_at: string;
  updated_at: string;
};

export type StockMovement = {
  id: string;
  inventory_item_id: string;
  item_name: string;
  sku: string;
  warehouse_id: string;
  warehouse_name: string;
  quantity_change: number;
  movement_type: string;
  reference_type: string | null;
  reference_id: string | null;
  note: string;
  actor_email: string;
  created_at: string;
};

export type WarehouseDetails = Warehouse & {
  stock: { inventory_item_id: string; item_name: string; sku: string; item_type: string; minimum_quantity: number; quantity: number }[];
  recent_movements: StockMovement[];
};

export type StockTransfer = {
  id: string;
  inventory_item_id: string;
  item_name: string;
  sku: string;
  from_warehouse_id: string;
  from_warehouse_name: string;
  to_warehouse_id: string;
  to_warehouse_name: string;
  quantity: number;
  note: string;
  actor_email: string;
  created_at: string;
};

export type InventoryOption = {
  id: string;
  item_name: string;
  sku: string;
  quantity: number;
  unit_cost?: number;
};

export type CustomerOption = { id: string; full_name: string; organization: string };
export type SupplierOption = { id: string; supplier_name: string };
export type EmployeeOption = {
  id: string;
  full_name: string;
  employee_number: string;
  department: string;
  status: string;
};

export type InvoiceStatus = "Draft" | "Issued" | "Partially Paid" | "Paid" | "Void";

export type InvoiceSummary = {
  id: string;
  invoice_number: string;
  customer_id: string;
  customer_name: string;
  customer_organization: string;
  sale_id: string | null;
  issue_date: string;
  due_date: string;
  status: InvoiceStatus;
  is_overdue: boolean;
  subtotal: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
  amount_paid: number;
  balance_due: number;
  notes: string;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type Payment = {
  id: string;
  invoice_id: string;
  invoice_number?: string;
  customer_name?: string;
  payment_date: string;
  amount: number;
  method: string;
  reference: string;
  notes: string;
  recorded_by: string;
  created_at: string;
};

export type Invoice = InvoiceSummary & {
  customer_email: string;
  customer_phone: string;
  customer_address: string;
  items: { id: string; description: string; quantity: number; unit_price: number; line_total: number }[];
  payments: Payment[];
};

export type InvoiceMeta = {
  statuses: InvoiceStatus[];
  payment_methods: string[];
  default_tax_rate: number;
  payment_terms_days: number;
  currency: string;
};

export type Expense = {
  id: string;
  expense_date: string;
  category: string;
  description: string;
  amount: number;
  supplier_id: string | null;
  supplier_name: string | null;
  payment_method: string;
  reference: string;
  status: "Recorded" | "Void";
  recorded_by: string;
  created_at: string;
  updated_at: string;
};

export type ProfitAndLoss = {
  period: { from: string | null; to: string | null };
  revenue: { invoiced: number; uninvoiced_sales: number; total: number };
  costs: {
    purchases: number;
    expenses: number;
    expenses_by_category: { category: string; total: number }[];
    payroll_gross: number;
    employer_pension: number;
    total: number;
  };
  gross_profit: number;
  net_profit: number;
  margin_percent: number | null;
  tax_collected: number;
  cash_received: number;
  receivables: { open_invoices: number; outstanding: number; overdue_invoices: number; overdue: number };
  by_month: { month: string; revenue: number; costs: number; purchases: number; expenses: number; payroll: number; net: number }[];
};

export type AttendanceRow = {
  employee_id: string;
  employee_number: string;
  full_name: string;
  department: string;
  job_title: string;
  employee_status: string;
  id: string | null;
  status: string | null;
  check_in: string | null;
  check_out: string | null;
  notes: string | null;
};

export type AttendanceSummary = {
  month: string;
  statuses: string[];
  employees: {
    employee_id: string;
    employee_number: string;
    full_name: string;
    department: string;
    counts: Record<string, number>;
    recorded_days: number;
  }[];
};

export type LeaveRequest = {
  id: string;
  employee_id: string;
  full_name: string;
  employee_number: string;
  department: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  days: number;
  reason: string;
  status: "Pending" | "Approved" | "Rejected" | "Cancelled";
  requested_by: string;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string;
  created_at: string;
};

export type LeaveBalance = {
  employee_id: string;
  employee_number: string;
  full_name: string;
  department: string;
  entitlement: number;
  used: number;
  pending: number;
  other_leave: number;
  remaining: number;
};

export type PayrollTotals = {
  gross: number;
  income_tax: number;
  employee_pension: number;
  other_deductions: number;
  net: number;
  employer_pension: number;
  employer_cost: number;
};

export type PayrollRunSummary = {
  id: string;
  period: string;
  status: "Draft" | "Approved" | "Paid" | "Cancelled";
  pay_date: string | null;
  notes: string;
  created_by: string;
  approved_by: string | null;
  approved_at: string | null;
  paid_by: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
  employee_count: number;
  totals: PayrollTotals;
};

export type PayrollLine = {
  id: string;
  employee_id: string;
  full_name: string;
  employee_number: string;
  department: string;
  job_title: string;
  email: string;
  base_salary: number;
  allowances: number;
  overtime: number;
  gross: number;
  income_tax: number;
  employee_pension: number;
  other_deductions: number;
  net: number;
  employer_pension: number;
};

export type PayrollRun = PayrollRunSummary & { lines: PayrollLine[] };

export type TaxBracket = { up_to: number | null; rate: number; deduction: number };

export type EnterpriseSettings = {
  currency: string;
  company_name: string;
  company_address: string;
  company_tax_id: string;
  purchase_approval_threshold: number;
  default_invoice_tax_rate: number;
  invoice_payment_terms_days: number;
  employee_pension_rate: number;
  employer_pension_rate: number;
  income_tax_brackets: TaxBracket[];
};
