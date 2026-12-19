"use client";

import { useMemo, useState } from "react";
import { DateRangeBar, useDateRange } from "@/components/pos/DateRangeBar";
import { usePos } from "@/components/pos/PosProvider";
import { EmptyState, MoneyText, PageIntro, Panel, PosButton, SampleBadge, usePageTitle } from "@/components/pos/ui";
import { formatManilaDateTime, formatManilaTime } from "@/lib/pos/manila";
import { formatCentavos, formatMethod } from "@/lib/pos/money";
import {
  approveAdjustment,
  approveAttendance,
  approveExpense,
  receiveTransfer,
  refundPayment,
  resolveShortage,
  saveAccount,
  saveCommissionRule,
  saveProduct,
  saveService,
  saveSmsTemplate,
  voidPayment,
  adjustStock,
} from "@/lib/pos/ops";
import { posRepository } from "@/lib/pos/repository";
import { reportCsv } from "@/lib/pos/reports";
import { accountById, branchById, productById, roleLabel, therapistById } from "@/lib/pos/select";
import type { BranchCode, Role } from "@/lib/pos/types";

function useOwnerForm() {
  const pos = usePos();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function act<T>(name: string, payload: Record<string, unknown>, local: Parameters<typeof pos.run<T>>[0]) {
    if (pos.live) return pos.command<T>(name, payload);
    return pos.run(local);
  }
  return { ...pos, error, notice, setError, setNotice, act };
}

function Note({ error, notice }: { error: string; notice: string }) {
  return (
    <>
      {error ? <p className="text-sm font-semibold text-magenta">{error}</p> : null}
      {notice ? <p className="text-sm font-semibold">{notice}</p> : null}
    </>
  );
}

export function OwnerSales() {
  usePageTitle("Sales & Receipts");
  const { db, act, error, notice, setError, setNotice } = useOwnerForm();
  const { range } = useDateRange();
  const [reason, setReason] = useState("");
  const [paymentId, setPaymentId] = useState("");
  if (!db) return null;
  const rows = db.payments.filter((payment) => new Date(payment.paidAt) >= range.start && new Date(payment.paidAt) < range.end);
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <PageIntro title="Sales & Receipts" description="Open a receipt to refund or void it. The original row stays. Only the owner can approve either one." />
      <DateRangeBar />
      <Note error={error} notice={notice} />
      {rows.length === 0 ? (
        <EmptyState title="No receipts" message="No payments fall in these dates." />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((payment) => (
            <li key={payment.id} className="break-words rounded-xl border border-line p-3 text-sm">
              <p className="font-semibold">
                {payment.receiptNo} · {branchById(db, payment.branchId)?.name} · {formatCentavos(payment.amountCentavos)}
              </p>
              <p>
                {payment.serviceLabel} · {formatMethod(payment.method)} · {payment.status === "paid" ? "Paid" : payment.status === "void" ? "Void" : "Unpaid"}
              </p>
              <p className="text-muted">{formatManilaDateTime(new Date(payment.paidAt))}</p>
              <PosButton className="mt-2" variant="secondary" onClick={() => setPaymentId(payment.id)}>
                Open ticket
              </PosButton>
            </li>
          ))}
        </ul>
      )}
      {paymentId ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void act("refundPayment", { paymentId, amountCentavos: db.payments.find((item) => item.id === paymentId)?.amountCentavos ?? 0, reason, restockRetail: false }, (database, actor) => refundPayment(database, actor, { paymentId, amountCentavos: database.payments.find((item) => item.id === paymentId)?.amountCentavos ?? 0, reason, restockRetail: false })).then((result) => {
              if (result.ok) setNotice(`Refund posted for ${paymentId}.`);
              else setError(result.error);
            });
          }}
        >
          <label className="text-sm font-medium">
            Reason for {db.payments.find((item) => item.id === paymentId)?.receiptNo}
            <input className="pos-input mt-1" value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <PosButton type="submit">Refund full amount</PosButton>
            <PosButton
              type="button"
              variant="danger"
              onClick={() => {
                void act("voidPayment", { paymentId, reason }, (database, actor) => voidPayment(database, actor, { paymentId, reason })).then((result) => {
                  if (result.ok) setNotice("Payment voided. The original receipt remains.");
                  else setError(result.error);
                });
              }}
            >
              Void
            </PosButton>
          </div>
        </form>
      ) : null}
    </div>
  );
}

export function OwnerInventory() {
  usePageTitle("Inventory & Transfers");
  const { db, act, error, notice, setError, setNotice } = useOwnerForm();
  const [productId, setProductId] = useState("sample-oil");
  const [branchId, setBranchId] = useState("");
  const [quantity, setQuantity] = useState("0");
  const [reason, setReason] = useState("");
  if (!db) return null;
  const branch = branchId || db.branches[0].id;
  const transit = db.transfers.filter((transfer) => transfer.status === "in_transit");
  const usage = new Map<string, number>();
  for (const movement of db.movements) {
    if (movement.kind !== "usage" || !movement.sourceId) continue;
    const session = db.sessions.find((item) => item.id === movement.sourceId);
    const label = session ? (db.services.find((service) => service.id === session.serviceId)?.name ?? "Service") : "Service";
    usage.set(label, (usage.get(label) ?? 0) + Math.abs(movement.quantity));
  }
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <PageIntro title="Inventory & Transfers" description="In-transit stock is not on hand at either branch. Adjustments need the owner. A count that does not match keeps the usage already posted." />
      <Note error={error} notice={notice} />
      <ul className="flex flex-col gap-3">
        {db.stock.map((item) => (
          <li key={item.id} className="text-sm">
            <span className="font-semibold">{productById(db, item.productId)?.name}</span>
            <span className="text-muted"> · {branchById(db, item.branchId)?.code}</span>
            <span className="mt-1 block">
              {item.onHand === null ? "Count not available" : `${item.onHand} ${item.unit}`} · alert at {item.threshold}
            </span>
          </li>
        ))}
      </ul>
      <Panel title="Usage by service">
        {usage.size === 0 ? <p className="text-sm">No service has posted supply use yet.</p> : (
          <ul className="text-sm">
            {[...usage.entries()].map(([label, quantityUsed]) => (
              <li key={label}>
                {label}: {quantityUsed}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="In transit">
        {transit.length === 0 ? (
          <p className="text-sm">Nothing is in transit.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {transit.map((transfer) => (
              <li key={transfer.id} className="text-sm">
                {transfer.quantity} {transfer.unit} · {branchById(db, transfer.fromBranchId)?.code} to {branchById(db, transfer.toBranchId)?.code}
                <PosButton className="mt-2" onClick={() => {
                  void act("receiveTransfer", { transferId: transfer.id }, (database, actor) => receiveTransfer(database, actor, transfer.id)).then((result) => {
                    if (result.ok) setNotice("Transfer received.");
                    else setError(result.error);
                  });
                }}>
                  Receive
                </PosButton>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void act("adjustStock", { branchId: branch, productId, quantity: Number(quantity), reason }, (database, actor) =>
            adjustStock(database, actor, { branchId: branch, productId, quantity: Number(quantity), reason }),
          ).then((result) => {
            if (result.ok) setNotice("Adjustment posted.");
            else setError(result.error);
          });
        }}
      >
        <label className="text-sm font-medium">
          Branch
          <select className="pos-input mt-1" value={branch} onChange={(event) => setBranchId(event.target.value)}>
            {db.branches.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          Item
          <select className="pos-input mt-1" value={productId} onChange={(event) => setProductId(event.target.value)}>
            {db.products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          Adjustment quantity (negative removes)
          <input className="pos-input mt-1" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
        </label>
        <label className="text-sm font-medium">
          Reason
          <input className="pos-input mt-1" value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
        <PosButton type="submit">Post owner adjustment</PosButton>
        <PosButton
          type="button"
          variant="secondary"
          onClick={() => {
            void act("resolveShortage", { branchId: branch, productId, actualQuantity: Number(quantity), note: reason }, (database, actor) =>
              resolveShortage(database, actor, { branchId: branch, productId, actualQuantity: Number(quantity), note: reason }),
            ).then((result) => {
              if (result.ok) setNotice("Shortage resolution recorded.");
              else setError(result.error);
            });
          }}
        >
          Resolve shortage
        </PosButton>
      </form>
    </div>
  );
}

export function OwnerCatalog() {
  usePageTitle("Services & Products");
  const { db, act, error, notice, setError, setNotice } = useOwnerForm();
  const [serviceId, setServiceId] = useState("sample-massage-60");
  const [price, setPrice] = useState("500.00");
  const [duration, setDuration] = useState("60");
  const [category, setCategory] = useState("Sample (not on the website menu)");
  const [oil, setOil] = useState("20");
  const [branches, setBranches] = useState<BranchCode[]>(["LB", "MV", "BAY"]);
  const [productName, setProductName] = useState("");
  if (!db) return null;
  const selected = db.services.find((service) => service.id === serviceId);
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <PageIntro title="Services & Products" description="Website names stay. A price you set here is snapshotted onto each new session. Past sessions keep the price they started with." />
      <Note error={error} notice={notice} />
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!selected) return;
          const pesos = Number(price);
          const servicePayload = {
              id: selected.id,
              name: selected.name,
              category,
              durationMinutes: Number(duration),
              priceCentavos: price.trim() === "" ? null : Math.round(pesos * 100),
              kind: selected.kind,
              branchCodes: branches,
              recipe: oil.trim() === "" || Number(oil) <= 0 ? [] : [{ productId: "sample-oil", quantity: Number(oil) }],
              cleaningBufferMinutes: selected.cleaningBufferMinutes,
              active: selected.active,
            };
          void act("saveService", servicePayload, (database, actor) => saveService(database, actor, servicePayload)).then((result) => {
            if (result.ok) setNotice("Service saved. New sessions will copy this price and recipe.");
            else setError(result.error);
          });
        }}
      >
        <label className="text-sm font-medium">
          Service
          <select
            className="pos-input mt-1"
            value={serviceId}
            onChange={(event) => {
              const next = db.services.find((service) => service.id === event.target.value);
              setServiceId(event.target.value);
              if (!next) return;
              setCategory(next.category);
              setDuration(String(next.durationMinutes));
              setPrice(next.priceCentavos === null ? "" : (next.priceCentavos / 100).toFixed(2));
              setOil(String(next.recipe.find((line) => line.productId === "sample-oil")?.quantity ?? ""));
              setBranches(next.branchCodes);
            }}
          >
            {db.services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          Category
          <input className="pos-input mt-1" value={category} onChange={(event) => setCategory(event.target.value)} />
        </label>
        <label className="text-sm font-medium">
          Duration in minutes
          <input className="pos-input mt-1" value={duration} onChange={(event) => setDuration(event.target.value)} />
        </label>
        <label className="text-sm font-medium">
          Price in pesos, blank if unpublished
          <input className="pos-input mt-1" value={price} onChange={(event) => setPrice(event.target.value)} />
        </label>
        <label className="text-sm font-medium">
          Massage oil per session, in mL
          <input className="pos-input mt-1" value={oil} onChange={(event) => setOil(event.target.value)} />
        </label>
        <fieldset className="text-sm">
          <legend className="font-medium">Offered at</legend>
          {(["LB", "MV", "BAY"] as BranchCode[]).map((code) => (
            <label key={code} className="mt-2 flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                checked={branches.includes(code)}
                onChange={(event) => setBranches(event.target.checked ? [...branches, code] : branches.filter((item) => item !== code))}
              />
              {code}
            </label>
          ))}
        </fieldset>
        <PosButton type="submit">Save service</PosButton>
      </form>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const productPayload = { name: productName, unit: "piece", priceCentavos: 30000, kind: "retail" as const, active: true, threshold: 2 };
          void act("saveProduct", productPayload, (database, actor) => saveProduct(database, actor, productPayload)).then((result) => {
            if (result.ok) {
              setNotice("Sample retail product added at ₱300.00.");
              setProductName("");
            } else setError(result.error);
          });
        }}
      >
        <label className="text-sm font-medium">
          New sample retail product
          <input className="pos-input mt-1" value={productName} onChange={(event) => setProductName(event.target.value)} />
        </label>
        <PosButton type="submit" variant="secondary">
          Add product
        </PosButton>
      </form>
      <Panel title="Current sample recipe">
        {db.services.filter((service) => service.sample).map((service) => (
          <p key={service.id} className="text-sm">
            {service.name} <SampleBadge /> · {service.priceCentavos === null ? "Price not published" : formatCentavos(service.priceCentavos)} ·{" "}
            {service.recipe.map((line) => `${line.quantity} ${db.products.find((product) => product.id === line.productId)?.unit ?? ""}`).join(", ") || "No supplies"}
          </p>
        ))}
      </Panel>
    </div>
  );
}

export function OwnerAccounts() {
  usePageTitle("Accounts");
  const { db, act, error, notice, setError, setNotice } = useOwnerForm();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<Role>("receptionist");
  const [branchId, setBranchId] = useState("");
  const [password, setPassword] = useState("");
  if (!db) return null;
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <PageIntro title="Accounts" description="Usernames, roles, and branches only. Passwords are not stored. A new account uses the same development sign-in as the others." />
      <Note error={error} notice={notice} />
      <ul className="flex flex-col gap-3">
        {db.accounts.map((account) => (
          <li key={account.id} className="break-words rounded-xl border border-line p-3 text-sm">
            <p className="font-semibold">{account.displayName}</p>
            <p className="text-muted">
              {account.username} · {roleLabel[account.role]} · {account.branchId ? branchById(db, account.branchId)?.name : "All branches"} · {account.active ? "Active" : "Inactive"}
            </p>
            <PosButton
              className="mt-2"
              variant="secondary"
              onClick={() => {
                const accountPayload = {
                    id: account.id,
                    username: account.username,
                    displayName: account.displayName,
                    role: account.role,
                    branchId: account.branchId,
                    therapistId: account.therapistId,
                    active: !account.active,
                  };
                void act("saveAccount", accountPayload, (database, actor) => saveAccount(database, actor, accountPayload)).then((result) => {
                  if (result.ok) setNotice(account.active ? "Account turned off." : "Account turned on.");
                  else setError(result.error);
                });
              }}
            >
              {account.active ? "Turn off" : "Turn on"}
            </PosButton>
          </li>
        ))}
      </ul>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const accountPayload = {
              username,
              displayName,
              role,
              branchId: role === "owner" ? null : branchId,
              therapistId: null,
              active: true,
              password,
            };
          void act("saveAccount", accountPayload, (database, actor) =>
            saveAccount(database, actor, {
              username,
              displayName,
              role,
              branchId: role === "owner" ? null : branchId,
              therapistId: null,
              active: true,
            }),
          ).then((result) => {
            if (result.ok) setNotice(password ? "Account created. The password was not stored in POS tables." : "Account created. No password was stored.");
            else setError(result.error);
          });
        }}
      >
        <label className="text-sm font-medium">
          Username
          <input className="pos-input mt-1" value={username} onChange={(event) => setUsername(event.target.value)} />
        </label>
        <label className="text-sm font-medium">
          Display name
          <input className="pos-input mt-1" value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
        </label>
        <label className="text-sm font-medium">
          Role
          <select className="pos-input mt-1" value={role} onChange={(event) => setRole(event.target.value as Role)}>
            <option value="receptionist">Receptionist</option>
            <option value="staff">Staff</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          Branch
          <select className="pos-input mt-1" value={branchId} onChange={(event) => setBranchId(event.target.value)}>
            <option value="">Choose a branch</option>
            {db.branches.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          Password for a live account
          <input className="pos-input mt-1" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <PosButton type="submit">Create account</PosButton>
      </form>
    </div>
  );
}

export function OwnerReports() {
  usePageTitle("Reports");
  const { db } = usePos();
  const { range } = useDateRange();
  const report = useMemo(() => (db ? posRepository.reports(db, range) : null), [db, range]);
  if (!db || !report) return null;
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <PageIntro
        title="Reports"
        description="Net sales are paid amounts after discounts, minus refunds posted in these dates. Unpaid tickets, voids, and expenses stay out."
        actions={
          <PosButton
            onClick={() => {
              const csv = reportCsv(db, range);
              const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
              const link = document.createElement("a");
              link.href = url;
              link.download = `thai-taaras-${range.from}.csv`;
              link.click();
              URL.revokeObjectURL(url);
            }}
          >
            Export CSV
          </PosButton>
        }
      />
      <DateRangeBar />
      <Panel title="Net sales">
        <MoneyText sales={report.totals} />
        <p className="mt-2 text-sm text-muted">
          Gross {formatCentavos(report.totals.grossCentavos)} · Discounts {formatCentavos(report.totals.discountCentavos)} · Refunds {formatCentavos(report.totals.refundCentavos)} · Expenses {formatCentavos(report.expenseCentavos)} are separate
        </p>
      </Panel>
      <Panel title="By branch">
        <ul className="flex flex-col gap-2 text-sm">
          {report.rows.map((row) => (
            <li key={row.branch.id}>
              <a className="font-semibold text-violet" href={`/owner/branches/${row.branch.code}`}>
                {row.branch.name}
              </a>
              <span className="ml-2"><MoneyText sales={row.sales} /></span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Payment mix">
        <ul className="flex flex-col gap-2 text-sm">
          {report.paymentMix.map((item) => (
            <li key={item.method} className="flex justify-between gap-3">
              <span>{item.label}</span>
              <span>{formatCentavos(item.amountCentavos)}</span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Top services">
        {report.topServices.length === 0 ? <p className="text-sm">No paid services in these dates.</p> : (
          <ul className="flex flex-col gap-2 text-sm">
            {report.topServices.map((item) => (
              <li key={item.key} className="flex justify-between gap-3">
                <span className="break-words">{item.label}</span>
                <span>{formatCentavos(item.amountCentavos)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Therapist performance">
        {report.therapistPerformance.length === 0 ? (
          <p className="text-sm">No paid ticket is tied to a therapist yet. Commission rates stay unset until you save one.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {report.therapistPerformance.map((item) => (
              <li key={item.therapistId}>
                {item.name} · {item.branchName} · {formatCentavos(item.amountCentavos)} · {item.commissionCentavos === null ? "Rate unset" : `Commission ${formatCentavos(item.commissionCentavos)}`}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

export function OwnerMore({ section }: { section: string }) {
  const { db, act, error, notice, setError, setNotice } = useOwnerForm();
  const [rate, setRate] = useState("");
  const [body, setBody] = useState(db?.smsTemplates[0]?.body ?? "");
  usePageTitle(section === "attendance" ? "Attendance" : section === "commissions" ? "Commissions" : section === "expenses" ? "Expenses" : "SMS");
  if (!db) return null;
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Note error={error} notice={notice} />
      {section === "attendance" ? (
        <>
          <PageIntro title="Attendance" description="Punches stay as recorded. Approval does not change the time." />
          {db.attendance.length === 0 ? <EmptyState title="No punches" message="Time in from My Day will show up here." /> : (
            <ul className="flex flex-col gap-3">
              {db.attendance.map((mark) => (
                <li key={mark.id} className="text-sm">
                  <span className="font-semibold">{accountById(db, mark.accountId)?.displayName}</span>
                  <span className="text-muted"> · {mark.kind} · {formatManilaTime(new Date(mark.at))} · {mark.approved ? "Approved" : "Waiting"}</span>
                  {mark.approved ? null : (
                    <PosButton className="mt-2" onClick={() => {
                      void act("approveAttendance", { markId: mark.id }, (database, actor) => approveAttendance(database, actor, mark.id)).then((result) => {
                        if (result.ok) setNotice("Punch approved.");
                        else setError(result.error);
                      });
                    }}>
                      Approve
                    </PosButton>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
      {section === "commissions" ? (
        <>
          <PageIntro title="Commissions" description="Rates stay unset until you save one. An unset rate does not become zero." />
          {db.commissionRules.length === 0 ? <p className="text-sm">No rate is configured.</p> : (
            <ul className="text-sm">
              {db.commissionRules.map((rule) => (
                <li key={rule.id}>{rule.rateBps === null ? "Unset" : `${rule.rateBps / 100}%`}</li>
              ))}
            </ul>
          )}
          <label className="text-sm font-medium">
            Rate in percent, blank to keep unset
            <input className="pos-input mt-1" value={rate} onChange={(event) => setRate(event.target.value)} />
          </label>
          <PosButton
            onClick={() => {
              const rulePayload = {
                  id: "rule-all",
                  branchId: null,
                  serviceId: null,
                  rateBps: rate.trim() === "" ? null : Math.round(Number(rate) * 100),
                };
              void act("saveCommissionRule", rulePayload, (database, actor) => saveCommissionRule(database, actor, rulePayload)).then((result) => {
                if (result.ok) setNotice(rate.trim() === "" ? "Rate left unset." : "Rate saved.");
                else setError(result.error);
              });
            }}
          >
            Save rate
          </PosButton>
          <ul className="flex flex-col gap-2 text-sm">
            {db.commissionAdjustments.map((item) => (
              <li key={item.id}>
                {therapistById(db, item.therapistId)?.name} · {formatCentavos(item.amountCentavos)} · {item.status}
                {item.status === "pending" ? (
                  <PosButton className="mt-2" onClick={() => {
                    void act("approveAdjustment", { adjustmentId: item.id }, (database, actor) => approveAdjustment(database, actor, item.id)).then((result) => {
                      if (result.ok) setNotice("Adjustment approved.");
                      else setError(result.error);
                    });
                  }}>
                    Approve
                  </PosButton>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {section === "expenses" ? (
        <>
          <PageIntro title="Expenses" description="Approved cash expenses affect the drawer, not net sales." />
          {db.expenses.length === 0 ? <EmptyState title="No expenses" message="A shift can request one. It waits here." /> : (
            <ul className="flex flex-col gap-3 text-sm">
              {db.expenses.map((expense) => (
                <li key={expense.id}>
                  {formatCentavos(expense.amountCentavos)} · {expense.reason} · {expense.status}
                  {expense.status === "pending" ? (
                    <PosButton className="mt-2" onClick={() => {
                      void act("approveExpense", { expenseId: expense.id, approve: true }, (database, actor) => approveExpense(database, actor, expense.id, true)).then((result) => {
                        if (result.ok) setNotice("Expense approved.");
                        else setError(result.error);
                      });
                    }}>
                      Approve
                    </PosButton>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
      {section === "sms" ? (
        <>
          <PageIntro title="SMS" description="Templates and previews only. Sending is off because no provider is configured." />
          <label className="text-sm font-medium">
            Reminder
            <textarea className="pos-input mt-1 min-h-24" value={body} onChange={(event) => setBody(event.target.value)} />
          </label>
          <PosButton
            onClick={() => {
              void act("saveSmsTemplate", { id: "sms-reminder", name: "Appointment reminder", body }, (database, actor) => saveSmsTemplate(database, actor, { id: "sms-reminder", name: "Appointment reminder", body })).then((result) => {
                if (result.ok) setNotice("Template saved.");
                else setError(result.error);
              });
            }}
          >
            Save template
          </PosButton>
          <ul className="flex flex-col gap-2 text-sm">
            {db.smsQueue.map((item) => (
              <li key={item.id}>
                {item.body} · Consent {item.consent} · Preview
              </li>
            ))}
          </ul>
          <PosButton disabled title="No SMS provider is configured">
            Send SMS
          </PosButton>
          <p className="text-sm text-muted">Send SMS is unavailable until a provider is configured. This demo does not send messages.</p>
        </>
      ) : null}
    </div>
  );
}
