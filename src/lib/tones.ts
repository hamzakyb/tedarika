import type { Tone } from "@/components/ui";
import type { ListingStatus, SupplierOrderStatus } from "./types";

export const statusTone = (s: ListingStatus): Tone =>
  s === "active" ? "green" : s === "error" || s === "rejected" ? "red" : s === "needs_mapping" ? "orange" : s === "passive" ? "gray" : "blue";

export const supplierTone = (s: SupplierOrderStatus): Tone =>
  s === "pending" ? "orange" : s === "ordered" ? "blue" : s === "shipped" ? "pink" : s === "delivered" ? "green" : s === "problem" ? "red" : "gray";

export const marketplaceStatusTone = (s: string | null | undefined): Tone =>
  s === "Delivered" ? "green" : s === "Cancelled" || s === "UnSupplied" || s === "Returned" || s === "UnDelivered" ? "red" : s === "Shipped" || s === "AtCollectionPoint" ? "blue" : s === "Created" ? "orange" : "gray";

export const logTone = (s: string): Tone => (s === "success" ? "green" : s === "partial" ? "yellow" : "red");
export const LOG_STATUS_LABEL: Record<string, string> = { success: "Başarılı", partial: "Kısmen", error: "Hata" };

export const MARKETPLACE_COLOR: Record<string, string> = {
  trendyol: "bg-orange-500",
  hepsiburada: "bg-amber-500",
  n11: "bg-violet-600",
  ciceksepeti: "bg-pink-500",
  amazon: "bg-zinc-800",
};
