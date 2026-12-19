import type { BranchCode, ServiceItem } from "@/lib/pos/types";

const ALL_BRANCHES: BranchCode[] = ["LB", "MV", "BAY"];

/**
 * Services copied from the public website mock catalog.
 * Every website price is 0, so POS treats those prices as unpublished.
 * Invented items live in SAMPLE_SERVICES and are labeled sample.
 */
const website = (
  item: Omit<ServiceItem, "priceCentavos" | "source" | "sample" | "active" | "kind" | "branchCodes" | "recipe" | "cleaningBufferMinutes">,
): ServiceItem => ({
  ...item,
  priceCentavos: null,
  source: "website",
  sample: false,
  active: true,
  kind: "service",
  branchCodes: ALL_BRANCHES,
  recipe: [],
  cleaningBufferMinutes: 10,
});

export const WEBSITE_SERVICES: ServiceItem[] = [
  website({
    id: "svc-auto-chair",
    name: "Auto Massage Chair",
    category: "Auto Massage Chair",
    durationMinutes: 30,
    durationLabel: "15 / 20 / 25 / 30 Minutes",
  }),
  website({
    id: "svc-signature",
    name: "Thai Taaras Signature Massage",
    category: "Traditional Massage",
    durationMinutes: 60,
    durationLabel: "1 / 1.5 / 2 Hours",
  }),
  website({
    id: "svc-combination",
    name: "Thai Taaras Combination Massage",
    category: "Traditional Massage",
    durationMinutes: 60,
    durationLabel: "1 / 1.5 / 2 Hours",
  }),
  website({
    id: "svc-thai",
    name: "Thai Taaras Thai Massage",
    category: "Traditional Massage",
    durationMinutes: 60,
    durationLabel: "1 / 1.5 / 2 Hours",
  }),
  website({
    id: "svc-shiatsu",
    name: "Thai Taaras Shiatsu Massage",
    category: "Traditional Massage",
    durationMinutes: 60,
    durationLabel: "1 / 1.5 / 2 Hours",
  }),
  website({
    id: "svc-swedish",
    name: "Thai Taaras Swedish Massage",
    category: "Traditional Massage",
    durationMinutes: 60,
    durationLabel: "1 / 1.5 / 2 Hours",
  }),
  website({
    id: "svc-signature-plus",
    name: "Thai Taaras Signature Massage Plus",
    category: "Traditional Massage Plus",
    durationMinutes: 60,
    durationLabel: "1 / 1.5 / 2 Hours",
  }),
  website({
    id: "svc-combination-plus",
    name: "Thai Taaras Combination Massage Plus",
    category: "Traditional Massage Plus",
    durationMinutes: 60,
    durationLabel: "1 / 1.5 / 2 Hours",
  }),
  website({
    id: "svc-swedish-plus",
    name: "Thai Taaras Swedish Massage Plus",
    category: "Traditional Massage Plus",
    durationMinutes: 60,
    durationLabel: "1 / 1.5 / 2 Hours",
  }),
  website({
    id: "svc-signature-deluxe",
    name: "Thai Taaras Signature Massage Deluxe",
    category: "Traditional Massage Deluxe",
    durationMinutes: 90,
    durationLabel: "1 / 1.5 Hours",
  }),
  website({
    id: "svc-combination-deluxe",
    name: "Thai Taaras Combination Massage Deluxe",
    category: "Traditional Massage Deluxe",
    durationMinutes: 90,
    durationLabel: "1 / 1.5 Hours",
  }),
  website({
    id: "svc-hot-stone-ventosa",
    name: "Hot Stone or Ventosa Therapy",
    category: "Additional Services",
    durationMinutes: 30,
    durationLabel: "Add-on Therapy",
  }),
  website({
    id: "svc-ear-candling",
    name: "Ear Candling Therapy",
    category: "Additional Services",
    durationMinutes: 30,
    durationLabel: "Therapy Session",
  }),
  website({
    id: "svc-hand-spa",
    name: "Hand Spa",
    category: "Additional Services",
    durationMinutes: 45,
    durationLabel: "Hand Care",
  }),
  website({
    id: "svc-foot-spa",
    name: "Foot Spa",
    category: "Additional Services",
    durationMinutes: 45,
    durationLabel: "Foot Care",
  }),
  website({
    id: "svc-manicure",
    name: "Manicure",
    category: "Additional Services",
    durationMinutes: 45,
    durationLabel: "Cleaning with Polish",
  }),
  website({
    id: "svc-pedicure",
    name: "Pedicure",
    category: "Additional Services",
    durationMinutes: 45,
    durationLabel: "Cleaning with Polish",
  }),
];

export const SAMPLE_SERVICES: ServiceItem[] = [
  {
    id: "sample-massage-60",
    name: "Sample 60-minute massage",
    category: "Sample (not on the website menu)",
    durationMinutes: 60,
    durationLabel: "60 minutes",
    priceCentavos: 50_000,
    source: "sample",
    sample: true,
    active: true,
    kind: "service",
    branchCodes: ALL_BRANCHES,
    recipe: [{ productId: "sample-oil", quantity: 20 }],
    cleaningBufferMinutes: 10,
  },
  {
    id: "sample-addon-towel",
    name: "Sample hot towel add-on",
    category: "Sample add-on",
    durationMinutes: 0,
    durationLabel: "Add-on",
    priceCentavos: 5_000,
    source: "sample",
    sample: true,
    active: true,
    kind: "addon",
    branchCodes: ALL_BRANCHES,
    recipe: [],
    cleaningBufferMinutes: 0,
  },
];
