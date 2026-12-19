"use client";

import { Fragment, useState } from "react";
import { EmptyState, PosButton } from "@/components/pos/ui";

export interface RecordRow {
  id: string;
  cells: string[];
  detail: React.ReactNode;
}

export function RecordList({
  headers,
  rows,
  emptyTitle,
  emptyMessage,
}: {
  headers: string[];
  rows: RecordRow[];
  emptyTitle: string;
  emptyMessage: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  if (rows.length === 0) return <EmptyState title={emptyTitle} message={emptyMessage} />;

  return (
    <div>
      <div className="pos-table-scroll hidden md:block">
        <table className="w-full min-w-[36rem] table-fixed border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
              {headers.map((header) => (
                <th key={header} className="px-2 py-2 font-semibold">
                  {header}
                </th>
              ))}
              <th className="w-28 px-2 py-2 font-semibold"> </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Fragment key={row.id}>
                <tr className="border-b border-line">
                  {row.cells.map((cell, index) => (
                    <td key={`${row.id}-${index}`} className="break-words px-2 py-3 align-top">
                      {cell}
                    </td>
                  ))}
                  <td className="px-2 py-2 align-top">
                    <PosButton variant="secondary" onClick={() => setOpen(open === row.id ? null : row.id)}>
                      {open === row.id ? "Hide" : "Details"}
                    </PosButton>
                  </td>
                </tr>
                {open === row.id ? (
                  <tr className="border-b border-line">
                    <td colSpan={headers.length + 1} className="bg-soft px-3 py-3">
                      {row.detail}
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-line rounded-xl border border-line md:hidden">
        {rows.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              className="flex min-h-11 w-full flex-col items-start gap-1 px-3 py-3 text-left"
              aria-expanded={open === row.id}
              onClick={() => setOpen(open === row.id ? null : row.id)}
            >
              <span className="break-words font-semibold">{row.cells[0]}</span>
              <span className="break-words text-sm text-muted">{row.cells.slice(1).join(" · ")}</span>
              <span className="text-xs font-semibold text-violet">{open === row.id ? "Hide details" : "View details"}</span>
            </button>
            {open === row.id ? <div className="px-3 pb-3 text-sm">{row.detail}</div> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
