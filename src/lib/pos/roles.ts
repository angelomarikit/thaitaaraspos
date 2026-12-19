import type { Role } from "@/lib/pos/types";

export function isOwnerRole(role: Role): boolean {
  return role === "owner";
}

/** Branch front desk — role `staff` and legacy `receptionist` accounts. */
export function isBranchPosRole(role: Role): boolean {
  return role === "staff" || role === "receptionist";
}

export function displayRoleLabel(role: Role): string {
  if (role === "owner") return "Admin";
  return "Staff";
}