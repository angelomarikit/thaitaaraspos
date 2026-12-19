"use client";

import dynamic from "next/dynamic";
import { ScreenSkeleton } from "@/components/pos/ui";

const load = { loading: () => <ScreenSkeleton /> };

export const OwnerSales = dynamic(() => import("@/components/pos/owner-flow").then((m) => ({ default: m.OwnerSales })), load);
export const OwnerInventory = dynamic(() => import("@/components/pos/owner-flow").then((m) => ({ default: m.OwnerInventory })), load);
export const OwnerCatalog = dynamic(() => import("@/components/pos/owner-flow").then((m) => ({ default: m.OwnerCatalog })), load);
export const OwnerAccounts = dynamic(() => import("@/components/pos/owner-flow").then((m) => ({ default: m.OwnerAccounts })), load);
export const OwnerReports = dynamic(() => import("@/components/pos/owner-flow").then((m) => ({ default: m.OwnerReports })), load);
export const OwnerMore = dynamic(() => import("@/components/pos/owner-flow").then((m) => ({ default: m.OwnerMore })), load);