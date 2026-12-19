import {
  addCommissionAdjustment,
  addExpense,
  adjustStock,
  approveAdjustment,
  approveAttendance,
  approveExpense,
  archiveTherapist,
  cancelBooking,
  checkIn,
  clearUnavailable,
  closeShift,
  createBooking,
  dispatchTransfer,
  extendSession,
  finishSession,
  markNoShow,
  markRoomReady,
  moveToWaitlist,
  physicalCount,
  queueSmsPreview,
  reassignSession,
  receiveStock,
  receiveTransfer,
  recordWaste,
  refundPayment,
  rescheduleBooking,
  resolveShortage,
  saveAccount,
  saveCommissionRule,
  saveProduct,
  saveSchedule,
  saveService,
  saveSmsTemplate,
  saveTherapist,
  setCustomerConsent,
  setOpeningFloat,
  setUnavailable,
  startSession,
  takePayment,
  voidPayment,
  type Actor,
  type OpResult,
} from "@/lib/pos/ops";
import type { PosDatabase } from "@/lib/pos/types";

export const CRITICAL_OPERATIONS = new Set([
  "createBooking",
  "rescheduleBooking",
  "finishSession",
  "takePayment",
  "refundPayment",
  "voidPayment",
  "dispatchTransfer",
  "receiveTransfer",
]);

export type CommandName =
  | "createBooking"
  | "rescheduleBooking"
  | "cancelBooking"
  | "markNoShow"
  | "moveToWaitlist"
  | "checkIn"
  | "startSession"
  | "extendSession"
  | "reassignSession"
  | "finishSession"
  | "markRoomReady"
  | "saveTherapist"
  | "archiveTherapist"
  | "setUnavailable"
  | "clearUnavailable"
  | "saveSchedule"
  | "takePayment"
  | "refundPayment"
  | "voidPayment"
  | "receiveStock"
  | "recordWaste"
  | "adjustStock"
  | "physicalCount"
  | "resolveShortage"
  | "dispatchTransfer"
  | "receiveTransfer"
  | "setOpeningFloat"
  | "addExpense"
  | "approveExpense"
  | "closeShift"
  | "saveCommissionRule"
  | "addCommissionAdjustment"
  | "approveAdjustment"
  | "saveSmsTemplate"
  | "queueSmsPreview"
  | "saveService"
  | "saveProduct"
  | "saveAccount"
  | "approveAttendance"
  | "setCustomerConsent"
  | "markAttendance";

export function runCommand(
  db: PosDatabase,
  actor: Actor,
  name: string,
  payload: Record<string, unknown>,
): OpResult<unknown> {
  switch (name as CommandName) {
    case "createBooking":
      return createBooking(db, actor, payload as Parameters<typeof createBooking>[2]);
    case "rescheduleBooking":
      return rescheduleBooking(db, actor, payload as Parameters<typeof rescheduleBooking>[2]);
    case "cancelBooking":
      return cancelBooking(db, actor, String(payload.bookingId));
    case "markNoShow":
      return markNoShow(db, actor, String(payload.bookingId));
    case "moveToWaitlist":
      return moveToWaitlist(db, actor, String(payload.bookingId));
    case "checkIn":
      return checkIn(db, actor, String(payload.bookingId));
    case "startSession":
      return startSession(db, actor, String(payload.bookingId));
    case "extendSession":
      return extendSession(db, actor, String(payload.sessionId), Number(payload.extraMinutes));
    case "reassignSession":
      return reassignSession(db, actor, String(payload.sessionId), String(payload.therapistId));
    case "finishSession":
      return finishSession(db, actor, payload as Parameters<typeof finishSession>[2]);
    case "markRoomReady":
      return markRoomReady(db, actor, String(payload.roomId));
    case "saveTherapist":
      return saveTherapist(db, actor, payload as Parameters<typeof saveTherapist>[2]);
    case "archiveTherapist":
      return archiveTherapist(db, actor, String(payload.therapistId));
    case "setUnavailable":
      return setUnavailable(db, actor, payload as Parameters<typeof setUnavailable>[2]);
    case "clearUnavailable":
      return clearUnavailable(db, actor, String(payload.therapistId));
    case "saveSchedule":
      return saveSchedule(db, actor, payload as Parameters<typeof saveSchedule>[2]);
    case "takePayment":
      return takePayment(db, actor, payload as Parameters<typeof takePayment>[2]);
    case "refundPayment":
      return refundPayment(db, actor, payload as Parameters<typeof refundPayment>[2]);
    case "voidPayment":
      return voidPayment(db, actor, payload as Parameters<typeof voidPayment>[2]);
    case "receiveStock":
      return receiveStock(db, actor, payload as Parameters<typeof receiveStock>[2]);
    case "recordWaste":
      return recordWaste(db, actor, payload as Parameters<typeof recordWaste>[2]);
    case "adjustStock":
      return adjustStock(db, actor, payload as Parameters<typeof adjustStock>[2]);
    case "physicalCount":
      return physicalCount(db, actor, payload as Parameters<typeof physicalCount>[2]);
    case "resolveShortage":
      return resolveShortage(db, actor, payload as Parameters<typeof resolveShortage>[2]);
    case "dispatchTransfer":
      return dispatchTransfer(db, actor, payload as Parameters<typeof dispatchTransfer>[2]);
    case "receiveTransfer":
      return receiveTransfer(db, actor, String(payload.transferId));
    case "setOpeningFloat":
      return setOpeningFloat(db, actor, payload as Parameters<typeof setOpeningFloat>[2]);
    case "addExpense":
      return addExpense(db, actor, payload as Parameters<typeof addExpense>[2]);
    case "approveExpense":
      return approveExpense(db, actor, String(payload.expenseId), Boolean(payload.approve));
    case "closeShift":
      return closeShift(db, actor, payload as Parameters<typeof closeShift>[2]);
    case "saveCommissionRule":
      return saveCommissionRule(db, actor, payload as Parameters<typeof saveCommissionRule>[2]);
    case "addCommissionAdjustment":
      return addCommissionAdjustment(db, actor, payload as Parameters<typeof addCommissionAdjustment>[2]);
    case "approveAdjustment":
      return approveAdjustment(db, actor, String(payload.adjustmentId));
    case "saveSmsTemplate":
      return saveSmsTemplate(db, actor, payload as Parameters<typeof saveSmsTemplate>[2]);
    case "queueSmsPreview":
      return queueSmsPreview(db, actor, payload as Parameters<typeof queueSmsPreview>[2]);
    case "saveService":
      return saveService(db, actor, payload as Parameters<typeof saveService>[2]);
    case "saveProduct":
      return saveProduct(db, actor, payload as Parameters<typeof saveProduct>[2]);
    case "saveAccount":
      return saveAccount(db, actor, payload as Parameters<typeof saveAccount>[2]);
    case "approveAttendance":
      return approveAttendance(db, actor, String(payload.markId));
    case "setCustomerConsent":
      return setCustomerConsent(db, actor, payload as Parameters<typeof setCustomerConsent>[2]);
    case "markAttendance": {
      if (!actor.accountId) return { ok: false, error: "Sign in before changing records." };
      const kind = payload.kind;
      if (kind !== "in" && kind !== "out" && kind !== "break_start" && kind !== "break_end") {
        return { ok: false, error: "Choose a time punch." };
      }
      return {
        ok: true,
        data: { kind },
        db: {
          ...db,
          attendance: [
            ...db.attendance,
            {
              id: `att-${crypto.randomUUID()}`,
              accountId: actor.accountId,
              branchId: actor.branchId,
              kind,
              at: new Date().toISOString(),
              approved: false,
              synthetic: db.backend === "demo",
            },
          ],
        },
      };
    }
    default:
      return { ok: false, error: "That operation is not available." };
  }
}
