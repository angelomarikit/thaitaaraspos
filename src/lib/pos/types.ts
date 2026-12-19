/** Shared POS model. A future Supabase adapter must persist these shapes. */

export type Role = "owner" | "receptionist" | "staff";

export type BranchCode = "LB" | "MV" | "BAY";

export type TherapistStatus =
  | "available"
  | "reserved"
  | "in_session"
  | "on_break"
  | "off_duty"
  | "unavailable";

export type PaymentMethod = "cash" | "gcash" | "maya" | "card";

export type PaymentStatus = "paid" | "void" | "unpaid";

export type DatePreset = "today" | "yesterday" | "week" | "month" | "custom";

export interface Branch {
  id: string;
  code: BranchCode;
  /** Stable website branch id. POS does not create the other locations. */
  websiteBranchId: string;
  name: string;
  address: string;
  posEnabled: true;
  stockSnapshot: "ready" | "unavailable";
}

export interface Account {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  branchId: string | null;
  therapistId: string | null;
  active: boolean;
  synthetic: boolean;
}

export interface Shift {
  id: string;
  accountId: string;
  branchId: string | null;
  label: string;
  startedAt: string;
  status: "open" | "closed";
  openingFloatCentavos: number;
  countedCashCentavos: number | null;
  closedAt: string | null;
  synthetic: boolean;
}

export interface RecipeLine {
  productId: string;
  quantity: number;
}

export interface ServiceItem {
  id: string;
  name: string;
  category: string;
  durationMinutes: number;
  durationLabel: string;
  /** Null when the website catalog has no published price. Integer centavos. */
  priceCentavos: number | null;
  source: "website" | "sample";
  sample: boolean;
  active: boolean;
  kind: "service" | "addon";
  /** Empty means the service is offered at every enabled POS branch. */
  branchCodes: BranchCode[];
  recipe: RecipeLine[];
  cleaningBufferMinutes: number;
}

export interface ProductItem {
  id: string;
  name: string;
  unit: string;
  priceCentavos: number | null;
  kind: "retail" | "consumable";
  source: "sample";
  sample: boolean;
  active: boolean;
}

export interface Therapist {
  id: string;
  branchId: string;
  name: string;
  skills: string[];
  photoUrl: string | null;
  status: TherapistStatus;
  statusReason: string | null;
  roomName: string | null;
  nextBookingAt: string | null;
  accountId: string | null;
  archived: boolean;
  /** Reception toggle. Existing bookings stay, and new ones are blocked until this is cleared. */
  manualUnavailable: boolean;
  /** When set, the manual unavailable state ends at this instant. Null means open-ended. */
  unavailableUntil: string | null;
  synthetic: boolean;
}

export interface Schedule {
  id: string;
  therapistId: string;
  branchId: string;
  label: string;
  startsAt: string;
  endsAt: string;
  kind: "shift" | "break" | "leave";
  synthetic: boolean;
}

export interface Room {
  id: string;
  branchId: string;
  name: string;
  kind: "room" | "bed";
  status: "ready" | "occupied" | "cleaning";
  synthetic: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  guest: boolean;
  smsConsent: "unknown" | "granted" | "denied";
  synthetic: boolean;
}

export interface Booking {
  id: string;
  branchId: string;
  customerId: string;
  serviceId: string;
  therapistId: string;
  roomId: string | null;
  startsAt: string;
  endsAt: string;
  status: "booked" | "checked_in" | "cancelled" | "no_show" | "waitlist";
  /** Kept when a therapist becomes unavailable. The booking is not deleted. */
  needsReassignment: boolean;
  synthetic: boolean;
}

export interface Session {
  id: string;
  branchId: string;
  bookingId: string | null;
  customerId: string;
  serviceId: string;
  therapistId: string;
  roomId: string | null;
  status: "in_session" | "finished";
  paymentStatus: "unpaid" | "paid";
  startedAt: string;
  endsAt: string;
  /** Price copied when the session starts. Later catalog edits do not change it. */
  priceCentavos: number | null;
  recipe: RecipeLine[];
  suppliesPosted: boolean;
  finishedAt: string | null;
  interrupted: boolean;
  synthetic: boolean;
}

export interface Payment {
  id: string;
  branchId: string;
  receiptNo: string;
  /** Amount collected after discount, in centavos. */
  amountCentavos: number;
  discountCentavos: number;
  method: PaymentMethod;
  status: PaymentStatus;
  paidAt: string;
  serviceLabel: string;
  /** Same id on a retry returns the original receipt instead of a second payment. */
  operationId: string;
  reference: string | null;
  tenderedCentavos: number | null;
  changeCentavos: number | null;
  sessionIds: string[];
  productLines: { productId: string; quantity: number; unitPriceCentavos: number }[];
  serviceId: string | null;
  therapistId: string | null;
  synthetic: boolean;
  sample: boolean;
}

export interface Refund {
  id: string;
  paymentId: string;
  branchId: string;
  amountCentavos: number;
  postedAt: string;
  reason: string;
  approvedByAccountId: string;
  /** Retail units go back on hand only when the owner confirms they can be sold again. */
  restockRetail: boolean;
  synthetic: boolean;
  sample: boolean;
}

export interface StockItem {
  id: string;
  branchId: string;
  productId: string;
  /** Null when the count was not available. */
  onHand: number | null;
  unit: string;
  threshold: number;
  synthetic: boolean;
  sample: boolean;
}

export interface StockMovement {
  id: string;
  branchId: string;
  productId: string;
  quantity: number;
  unit: string;
  reason: string;
  at: string;
  actorAccountId: string;
  kind: "receive" | "usage" | "waste" | "adjustment" | "count" | "transfer_out" | "transfer_in" | "retail" | "restock";
  sourceId: string | null;
  synthetic: boolean;
  sample: boolean;
}

export interface Transfer {
  id: string;
  fromBranchId: string;
  toBranchId: string;
  productId: string;
  quantity: number;
  status: "draft" | "in_transit" | "received";
  unit: string;
  reason: string;
  dispatchedAt: string | null;
  receivedAt: string | null;
  dispatchedBy: string | null;
  receivedBy: string | null;
  synthetic: boolean;
  sample: boolean;
}

export interface ActivityEvent {
  id: string;
  branchId: string | null;
  at: string;
  actorAccountId: string;
  action: string;
  detail: string;
  synthetic: boolean;
}

export interface QueueEntry {
  id: string;
  branchId: string;
  customerId: string;
  estimatedWaitMinutes: number;
  createdAt: string;
  serviceId: string | null;
  status: "waiting";
  synthetic: boolean;
}

export interface CartLine {
  id: string;
  branchId: string;
  itemId: string;
  kind: "service" | "product";
  quantity: number;
}

export interface AttendanceMark {
  id: string;
  accountId: string;
  branchId: string | null;
  kind: "in" | "out" | "break_start" | "break_end";
  at: string;
  approved: boolean;
  synthetic: boolean;
}

export interface Expense {
  id: string;
  branchId: string;
  shiftId: string | null;
  amountCentavos: number;
  reason: string;
  status: "pending" | "approved" | "rejected";
  at: string;
  actorAccountId: string;
  approvedByAccountId: string | null;
  synthetic: boolean;
  sample: boolean;
}

export interface CommissionRule {
  id: string;
  branchId: string | null;
  serviceId: string | null;
  /** Basis points of the service price. Null means the rate has not been configured. */
  rateBps: number | null;
  synthetic: boolean;
}

export interface CommissionAdjustment {
  id: string;
  branchId: string;
  therapistId: string;
  amountCentavos: number;
  reason: string;
  status: "pending" | "approved";
  at: string;
  actorAccountId: string;
  approvedByAccountId: string | null;
  synthetic: boolean;
}

export interface SmsTemplate {
  id: string;
  name: string;
  body: string;
  synthetic: boolean;
}

export interface SmsPreview {
  id: string;
  branchId: string;
  customerId: string;
  templateId: string;
  body: string;
  consent: "unknown" | "granted" | "denied";
  status: "preview";
  at: string;
  synthetic: boolean;
}

export interface ShortageClearance {
  id: string;
  branchId: string;
  productId: string;
  sessionId: string | null;
  actualQuantity: number;
  note: string;
  at: string;
  actorAccountId: string;
  used: boolean;
  synthetic: boolean;
}

export interface PosDatabase {
  version: 1;
  synthetic: boolean;
  backend: "demo" | "supabase";
  seededAt: string;
  lastRefreshAt: string;
  branches: Branch[];
  accounts: Account[];
  shifts: Shift[];
  services: ServiceItem[];
  products: ProductItem[];
  therapists: Therapist[];
  schedules: Schedule[];
  rooms: Room[];
  customers: Customer[];
  bookings: Booking[];
  sessions: Session[];
  payments: Payment[];
  refunds: Refund[];
  stock: StockItem[];
  movements: StockMovement[];
  transfers: Transfer[];
  activity: ActivityEvent[];
  queue: QueueEntry[];
  carts: CartLine[];
  attendance: AttendanceMark[];
  expenses: Expense[];
  commissionRules: CommissionRule[];
  commissionAdjustments: CommissionAdjustment[];
  smsTemplates: SmsTemplate[];
  smsQueue: SmsPreview[];
  clearances: ShortageClearance[];
  settings: { smsProviderConfigured: false };
}

export interface DemoOverlay {
  version: 1;
  carts: CartLine[];
  attendance: AttendanceMark[];
  lastRefreshAt: string | null;
}

export interface ResolvedRange {
  preset: DatePreset;
  start: Date;
  end: Date;
  from: string;
  to: string;
  label: string;
}

export interface SalesTotals {
  grossCentavos: number;
  discountCentavos: number;
  refundCentavos: number;
  netCentavos: number;
  paidTickets: number;
  /** Zero is a real total. Unavailable is reserved for data that did not load. */
  status: "ready" | "zero";
}

export interface SessionUser {
  accountId: string;
  signedInAt: string;
}
