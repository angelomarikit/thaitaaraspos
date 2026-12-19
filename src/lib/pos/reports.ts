import { inRange } from "@/lib/pos/manila";
import type {
  Branch,
  PaymentMethod,
  PosDatabase,
  ResolvedRange,
  SalesTotals,
  StockItem,
} from "@/lib/pos/types";

export interface BranchReport {
  branch: Branch;
  sales: SalesTotals;
  activeSessions: number;
  availableTherapists: number;
  lowStock: number | "unavailable";
}

export interface ServiceRank {
  key: string;
  label: string;
  amountCentavos: number;
  tickets: number;
}

export interface TherapistRank {
  therapistId: string;
  name: string;
  branchName: string;
  amountCentavos: number;
  sessions: number;
  /** Null while the owner has not configured a rate. */
  commissionCentavos: number | null;
}

export interface OwnerReport {
  rows: BranchReport[];
  totals: SalesTotals;
  paymentMix: { method: PaymentMethod; label: string; amountCentavos: number }[];
  topServices: ServiceRank[];
  therapistPerformance: TherapistRank[];
  /** Approved cash expenses in the period. They are not part of net sales. */
  expenseCentavos: number;
}

export function salesTotals(
  db: PosDatabase,
  branchId: string | null,
  range: ResolvedRange,
): SalesTotals {
  const payments = db.payments.filter(
    (payment) => branchId === null || payment.branchId === branchId,
  );
  const paid = payments.filter(
    (payment) => payment.status === "paid" && inRange(payment.paidAt, range),
  );
  const refunds = db.refunds.filter((refund) => {
    if (branchId !== null && refund.branchId !== branchId) return false;
    if (!inRange(refund.postedAt, range)) return false;
    const payment = db.payments.find((item) => item.id === refund.paymentId);
    return Boolean(payment && payment.status !== "void");
  });
  const collected = paid.reduce((sum, payment) => sum + payment.amountCentavos, 0);
  const discounts = paid.reduce((sum, payment) => sum + payment.discountCentavos, 0);
  const refunded = refunds.reduce((sum, refund) => sum + refund.amountCentavos, 0);
  const net = collected - refunded;
  return {
    grossCentavos: collected + discounts,
    discountCentavos: discounts,
    refundCentavos: refunded,
    netCentavos: net,
    paidTickets: paid.length,
    status: net === 0 ? "zero" : "ready",
  };
}

export function lowStockCount(branch: Branch, stock: StockItem[]): number | "unavailable" {
  if (branch.stockSnapshot === "unavailable") return "unavailable";
  return stock.filter(
    (item) =>
      item.branchId === branch.id && item.onHand !== null && item.onHand <= item.threshold,
  ).length;
}

export function buildOwnerReport(db: PosDatabase, range: ResolvedRange): OwnerReport {
  const rows = db.branches.map((branch) => ({
    branch,
    sales: salesTotals(db, branch.id, range),
    activeSessions: db.sessions.filter(
      (session) => session.branchId === branch.id && session.status === "in_session",
    ).length,
    availableTherapists: db.therapists.filter(
      (person) => person.branchId === branch.id && person.status === "available",
    ).length,
    lowStock: lowStockCount(branch, db.stock),
  }));
  const totals = salesTotals(db, null, range);
  const methods: { method: PaymentMethod; label: string }[] = [
    { method: "cash", label: "Cash" },
    { method: "gcash", label: "GCash" },
    { method: "maya", label: "Maya" },
    { method: "card", label: "Card" },
  ];
  const paymentMix = methods.map(({ method, label }) => {
    const collected = db.payments
      .filter((payment) => payment.status === "paid" && payment.method === method && inRange(payment.paidAt, range))
      .reduce((sum, payment) => sum + payment.amountCentavos, 0);
    const refunded = db.refunds
      .filter((refund) => inRange(refund.postedAt, range))
      .filter((refund) => db.payments.find((payment) => payment.id === refund.paymentId && payment.status !== "void" && payment.method === method))
      .reduce((sum, refund) => sum + refund.amountCentavos, 0);
    return { method, label, amountCentavos: collected - refunded };
  });
  const serviceMap = new Map<string, ServiceRank>();
  for (const payment of db.payments) {
    if (payment.status !== "paid" || !inRange(payment.paidAt, range)) continue;
    const key = payment.serviceId ?? payment.serviceLabel;
    const current = serviceMap.get(key) ?? { key, label: payment.serviceLabel, amountCentavos: 0, tickets: 0 };
    current.amountCentavos += payment.amountCentavos + payment.discountCentavos;
    current.tickets += 1;
    serviceMap.set(key, current);
  }
  for (const refund of db.refunds) {
    if (!inRange(refund.postedAt, range)) continue;
    const payment = db.payments.find((item) => item.id === refund.paymentId);
    if (!payment || payment.status === "void") continue;
    const key = payment.serviceId ?? payment.serviceLabel;
    const current = serviceMap.get(key) ?? { key, label: payment.serviceLabel, amountCentavos: 0, tickets: 0 };
    current.amountCentavos -= refund.amountCentavos;
    serviceMap.set(key, current);
  }
  const topServices = [...serviceMap.values()].sort((a, b) => b.amountCentavos - a.amountCentavos);
  const therapistMap = new Map<string, TherapistRank>();
  for (const payment of db.payments) {
    if (payment.status !== "paid" || !payment.therapistId || !inRange(payment.paidAt, range)) continue;
    const person = db.therapists.find((item) => item.id === payment.therapistId);
    const branch = db.branches.find((item) => item.id === payment.branchId);
    const current = therapistMap.get(payment.therapistId) ?? {
      therapistId: payment.therapistId,
      name: person?.name ?? "Therapist",
      branchName: branch?.name ?? "Branch",
      amountCentavos: 0,
      sessions: 0,
      commissionCentavos: null,
    };
    current.amountCentavos += payment.amountCentavos;
    current.sessions += 1;
    therapistMap.set(payment.therapistId, current);
  }
  for (const refund of db.refunds) {
    if (!inRange(refund.postedAt, range)) continue;
    const payment = db.payments.find((item) => item.id === refund.paymentId);
    if (!payment || payment.status === "void" || !payment.therapistId) continue;
    const current = therapistMap.get(payment.therapistId);
    if (current) current.amountCentavos -= refund.amountCentavos;
  }
  const therapistPerformance = [...therapistMap.values()].map((row) => ({
    ...row,
    commissionCentavos: commissionFor(db, row.therapistId, row.amountCentavos),
  }));
  const expenseCentavos = db.expenses
    .filter((expense) => expense.status === "approved" && inRange(expense.at, range))
    .reduce((sum, expense) => sum + expense.amountCentavos, 0);
  return { rows, totals, paymentMix, topServices, therapistPerformance, expenseCentavos };
}

function commissionFor(db: PosDatabase, therapistId: string, amountCentavos: number): number | null {
  const person = db.therapists.find((item) => item.id === therapistId);
  const rules = db.commissionRules.filter((rule) => rule.branchId === null || rule.branchId === person?.branchId);
  const rule = rules.find((item) => item.serviceId !== null) ?? rules.find((item) => item.serviceId === null);
  if (!rule || rule.rateBps === null) return null;
  return Math.round((amountCentavos * rule.rateBps) / 10_000);
}

export function reportCsv(db: PosDatabase, range: ResolvedRange): string {
  const header = ["Branch", "Receipt", "When", "Method", "Status", "Gross centavos", "Discount centavos", "Refund centavos", "Net centavos", "Service"];
  const lines = [header.join(",")];
  const cell = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
  for (const payment of db.payments) {
    if (!inRange(payment.paidAt, range) || payment.status === "unpaid") continue;
    const refunded = db.refunds
      .filter((refund) => refund.paymentId === payment.id && inRange(refund.postedAt, range))
      .reduce((sum, refund) => sum + refund.amountCentavos, 0);
    const branch = db.branches.find((item) => item.id === payment.branchId)?.code ?? "";
    const gross = payment.status === "paid" ? payment.amountCentavos + payment.discountCentavos : 0;
    const net = payment.status === "paid" ? payment.amountCentavos - refunded : 0;
    lines.push(
      [
        branch,
        payment.receiptNo,
        payment.paidAt,
        payment.method,
        payment.status,
        gross,
        payment.status === "paid" ? payment.discountCentavos : 0,
        payment.status === "paid" ? refunded : 0,
        net,
        payment.serviceLabel,
      ]
        .map(cell)
        .join(","),
    );
  }
  return lines.join("\n");
}

export function rowsMatchOwnerTotal(report: OwnerReport): boolean {
  const sum = report.rows.reduce((total, row) => total + row.sales.netCentavos, 0);
  return sum === report.totals.netCentavos;
}
