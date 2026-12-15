"use client";

/** Dropdown filter: the closed button shows only the name; the count sits
 *  beside each option when the list is open (the owner's ask, 2026-12-14).
 *  `label` overrides the button text while another view is on. Shared by
 *  All Customers and the real-estate project pages. */

import { useState } from "react";
import { ChevronDown } from "lucide-react";

/** `sub` = a small second line under the label (an amount, a note). */
export type FilterOption = { value: string; label: string; count?: number; sub?: string };

export default function FilterDropdown({ value, onChange, options, title, label, wide }: {
  value: string; onChange: (v: string) => void; options: FilterOption[]; title?: string; label?: string; wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const cur = options.find((o) => o.value === value);
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} title={title} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-2.5 text-sm font-medium text-fg outline-none hover:border-brand-blue/50">
        {label ?? cur?.label ?? "—"} <ChevronDown className="h-3.5 w-3.5 text-fg-faint" />
      </button>
      {open && (
        <>
          <button aria-hidden tabIndex={-1} onClick={() => setOpen(false)} className="fixed inset-0 z-10 cursor-default" />
          <div className={`absolute left-0 z-20 mt-1 max-h-80 ${wide ? "w-64" : "w-56"} overflow-auto rounded-xl border border-border bg-bg py-1 shadow-lg`}>
            {options.map((o) => (
              <button key={o.value} type="button" onClick={() => { onChange(o.value); setOpen(false); }} className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-bg-soft ${o.value === value ? "font-bold text-brand-blue" : "text-fg"}`}>
                <span>{o.label}{o.sub && <span className="block text-[11px] font-normal text-fg-faint">{o.sub}</span>}</span>{o.count != null && <span className="text-xs text-fg-faint">{o.count.toLocaleString("en-IN")}</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
