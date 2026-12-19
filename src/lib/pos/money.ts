const php = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Format integer centavos as Philippine pesos. */
export function formatCentavos(centavos: number): string {
  return php.format(centavos / 100);
}

export function formatMethod(method: "cash" | "gcash" | "maya" | "card"): string {
  if (method === "gcash") return "GCash";
  if (method === "maya") return "Maya";
  if (method === "card") return "Card";
  return "Cash";
}
