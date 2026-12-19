"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, FileText, FlaskConical, Layers, Search, X } from "lucide-react";
import { useInventory } from "@/lib/store/inventory-context";
import { useLanguage } from "@/lib/i18n/language-context";

interface SearchHit {
  id: string;
  type: "Chemical" | "Batch" | "Supplier" | "Document";
  title: string;
  subtitle: string;
  href: string;
}

export function GlobalSearch() {
  const router = useRouter();
  const { chemicals, batches, suppliers, documents } = useInventory();
  const { t } = useLanguage();
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
      }
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const results = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const hits: SearchHit[] = [];

    for (const c of chemicals) {
      if (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `c-${c.id}`,
          type: "Chemical",
          title: c.name,
          subtitle: `${c.code} · ${c.eligibleStock} ${c.unit} eligible`,
          href: `/chemicals/${c.id}`,
        });
      }
    }

    for (const b of batches) {
      if (
        b.batchNumber.toLowerCase().includes(q) ||
        b.chemicalName.toLowerCase().includes(q) ||
        b.storageLocation.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `b-${b.id}`,
          type: "Batch",
          title: `Batch ${b.batchNumber}`,
          subtitle: `${b.chemicalName} · ${b.status} (${b.availableQuantity} ${b.unit})`,
          href: `/batches/${b.id}`,
        });
      }
    }

    for (const s of suppliers) {
      if (
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.contactPerson.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `s-${s.id}`,
          type: "Supplier",
          title: s.name,
          subtitle: `${s.code} · ${s.contactPerson}`,
          href: `/suppliers/${s.id}`,
        });
      }
    }

    for (const d of documents) {
      if (
        d.name.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `d-${d.id}`,
          type: "Document",
          title: d.name,
          subtitle: `${d.category} · ${d.fileType}`,
          href: "/documents",
        });
      }
    }

    return hits.slice(0, 8);
  }, [query, chemicals, batches, suppliers, documents]);

  const navigate = (href: string) => {
    setIsOpen(false);
    setQuery("");
    router.push(href);
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-md">
      <search className="relative">
        <Search
          className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          placeholder={t("search.placeholder")}
          aria-label="Global inventory search"
          spellCheck={false}
          className="h-9 w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-8 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0f2942] focus:bg-white focus:outline-none"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="absolute right-2 top-2 rounded p-0.5 text-slate-400 hover:text-slate-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </search>

      {isOpen && query.trim().length >= 2 && (
        <div
          role="listbox"
          aria-label="Global search results"
          className="absolute left-0 right-0 top-11 z-50 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl"
        >
          {results.length === 0 ? (
            <div className="px-4 py-5 text-center text-xs text-slate-500">
              {t("search.noResults")} &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto thin-scrollbar">
              {results.map((hit) => (
                <li key={hit.id}>
                  <button
                    type="button"
                    onClick={() => navigate(hit.href)}
                    className="flex w-full items-start gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50 cursor-pointer"
                  >
                    <span className="mt-0.5 rounded bg-slate-100 p-1.5 text-slate-600">
                      {hit.type === "Chemical" && (
                        <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {hit.type === "Batch" && (
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {hit.type === "Supplier" && (
                        <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {hit.type === "Document" && (
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-slate-900">
                          {hit.title}
                        </p>
                        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {hit.type}
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-slate-500">
                        {hit.subtitle}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
