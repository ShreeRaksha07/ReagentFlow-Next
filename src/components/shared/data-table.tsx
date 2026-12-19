"use client";

import React, { useId, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { Input } from "@/components/ui/form-controls";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  sortValue?: (row: T) => string | number;
  cell: (row: T) => React.ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
}

interface DataTableProps<T> {
  caption: string;
  data: T[];
  columns: DataTableColumn<T>[];
  getRowId: (row: T) => string;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  filterControls?: React.ReactNode;
  pageSize?: number;
  emptyState?: React.ReactNode;
  defaultSortKey?: string;
  defaultSortDir?: "ascending" | "descending";
  onRowClick?: (row: T) => void;
}

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

export function DataTable<T>({
  caption,
  data,
  columns,
  getRowId,
  searchPlaceholder,
  searchValue,
  onSearchChange,
  filterControls,
  pageSize = 10,
  emptyState,
  defaultSortKey,
  defaultSortDir = "ascending",
  onRowClick,
}: DataTableProps<T>) {
  const { t } = useLanguage();
  const captionId = useId();
  const [sortKey, setSortKey] = useState<string | null>(defaultSortKey ?? null);
  const [sortDir, setSortDir] = useState<"ascending" | "descending">(defaultSortDir);
  const [page, setPage] = useState(1);
  const [announcement, setAnnouncement] = useState("");

  const sortedData = useMemo(() => {
    if (!sortKey) return data;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return data;
    const factor = sortDir === "ascending" ? 1 : -1;
    const getter = col.sortValue;
    return [...data].sort((a, b) => {
      const va = getter(a);
      const vb = getter(b);
      if (typeof va === "number" && typeof vb === "number") {
        return factor * (va - vb);
      }
      return factor * collator.compare(String(va), String(vb));
    });
  }, [data, columns, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, safePage, pageSize]);

  const handleSort = (col: DataTableColumn<T>) => {
    if (!col.sortValue) return;
    const nextDir: "ascending" | "descending" =
      sortKey === col.key && sortDir === "ascending" ? "descending" : "ascending";
    setSortKey(col.key);
    setSortDir(nextDir);
    setPage(1);
    setAnnouncement(
      `${t("table.sortedBy")} ${col.header}, ${nextDir}, ${data.length} rows`
    );
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white shadow-2xs">
      {(onSearchChange || filterControls) && (
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
          {onSearchChange ? (
            <search className="relative w-full lg:max-w-xs">
              <Search
                className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={searchValue ?? ""}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  setPage(1);
                }}
                placeholder={searchPlaceholder ?? t("table.searchPlaceholder")}
                aria-label={searchPlaceholder ?? t("table.searchPlaceholder")}
                className="pl-8"
                spellCheck={false}
              />
            </search>
          ) : (
            <div />
          )}
          {filterControls && (
            <div className="flex flex-wrap items-center gap-2">{filterControls}</div>
          )}
        </div>
      )}

      <div role="status" className="visually-hidden">
        {announcement}
      </div>

      {pagedRows.length === 0 ? (
        <div className="p-8">
          {emptyState ?? (
            <p className="text-center text-sm text-slate-500">
              {t("common.noResults")}
            </p>
          )}
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby={captionId}
          className="overflow-x-auto thin-scrollbar focus-visible:outline-2 focus-visible:outline-[#0f2942]"
        >
          <table className="w-full min-w-[720px] border-separate border-spacing-0 text-left text-sm">
            <caption id={captionId} className="visually-hidden">
              {caption}
            </caption>
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                {columns.map((col) => {
                  const isSorted = sortKey === col.key;
                  const alignClass =
                    col.align === "right"
                      ? "text-right"
                      : col.align === "center"
                        ? "text-center"
                        : "text-left";
                  return (
                    <th
                      key={col.key}
                      scope="col"
                      aria-sort={isSorted ? sortDir : undefined}
                      className={cn(
                        "sticky top-0 z-10 border-b border-slate-200 bg-slate-50",
                        col.sortValue ? "p-0" : "px-4 py-3",
                        alignClass,
                        col.className
                      )}
                    >
                      {col.sortValue ? (
                        <button
                          type="button"
                          onClick={() => handleSort(col)}
                          title={`${t("table.sortBy")} ${col.header}`}
                          className={cn(
                            "flex min-h-[40px] w-full items-center gap-1.5 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0f2942] cursor-pointer",
                            col.align === "right" && "justify-end",
                            col.align === "center" && "justify-center"
                          )}
                        >
                          <span>{col.header}</span>
                          {isSorted ? (
                            sortDir === "ascending" ? (
                              <ArrowUp className="h-3.5 w-3.5 text-[#0f2942]" aria-hidden="true" />
                            ) : (
                              <ArrowDown className="h-3.5 w-3.5 text-[#0f2942]" aria-hidden="true" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          )}
                        </button>
                      ) : (
                        col.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {pagedRows.map((row) => (
                <tr
                  key={getRowId(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(
                    "transition-colors hover:bg-slate-50/80",
                    onRowClick && "cursor-pointer"
                  )}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        "border-b border-slate-100 px-4 py-3 align-middle text-slate-700",
                        col.align === "right" && "text-right",
                        col.align === "center" && "text-center",
                        col.className
                      )}
                    >
                      {col.cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {sortedData.length > 0 && (
        <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600 sm:flex-row">
          <p>
            {t("table.showing")}{" "}
            <span className="font-semibold text-slate-900">
              {(safePage - 1) * pageSize + 1}
            </span>
            –
            <span className="font-semibold text-slate-900">
              {Math.min(safePage * pageSize, sortedData.length)}
            </span>{" "}
            {t("table.of")}{" "}
            <span className="font-semibold text-slate-900">{sortedData.length}</span>{" "}
            {sortedData.length === 1 ? t("table.record") : t("table.records")}
          </p>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label={t("table.previous")}
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              {t("table.previous")}
            </Button>
            <span className="px-2 font-medium text-slate-700">
              {t("table.page")} {safePage} {t("table.of")} {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label={t("table.next")}
            >
              {t("table.next")}
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
