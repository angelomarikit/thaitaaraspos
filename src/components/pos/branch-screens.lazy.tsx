"use client";

import dynamic from "next/dynamic";
import { ScreenSkeleton } from "@/components/pos/ui";

const load = { loading: () => <ScreenSkeleton /> };

export const WalkInScreen = dynamic(() => import("@/components/pos/branch-flow").then((m) => ({ default: m.WalkInScreen })), load);
export const BookingsScreen = dynamic(() => import("@/components/pos/branch-flow").then((m) => ({ default: m.BookingsScreen })), load);
export const BoardScreen = dynamic(() => import("@/components/pos/branch-flow").then((m) => ({ default: m.BoardScreen })), load);
export const RoomsScreen = dynamic(() => import("@/components/pos/branch-flow").then((m) => ({ default: m.RoomsScreen })), load);
export const SessionsScreen = dynamic(() => import("@/components/pos/branch-flow").then((m) => ({ default: m.SessionsScreen })), load);
export const CheckoutScreen = dynamic(() => import("@/components/pos/branch-flow").then((m) => ({ default: m.CheckoutScreen })), load);
export const CustomersScreen = dynamic(() => import("@/components/pos/branch-flow").then((m) => ({ default: m.CustomersScreen })), load);
export const SalesHistoryScreen = dynamic(() => import("@/components/pos/branch-flow").then((m) => ({ default: m.SalesHistoryScreen })), load);
export const StockScreen = dynamic(() => import("@/components/pos/branch-flow").then((m) => ({ default: m.StockScreen })), load);
export const ShiftScreen = dynamic(() => import("@/components/pos/branch-flow").then((m) => ({ default: m.ShiftScreen })), load);
export const MyDayScreen = dynamic(() => import("@/components/pos/branch-flow").then((m) => ({ default: m.MyDayScreen })), load);