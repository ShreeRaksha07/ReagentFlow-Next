"use client";

import React, { Suspense, use, useMemo } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowLeftRight, Ban, CheckCircle2, FileText } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useInventory } from "@/lib/store/inventory-context";
import { ErrorState, PageHeader } from "@/components/shared/states";
import { ApprovalStatusBadge, BatchStatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDisplayDate } from "@/lib/utils/date";

function BatchDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { batches, transactions, documents, settings, permissions } = useInventory();

  const batch = batches.find((b) => b.id === id);

  const batchTransactions = useMemo(
    () => transactions.filter((tx) => tx.batchId === id),
    [transactions, id]
  );

  const batchDocs = useMemo(
    () => documents.filter((d) => d.batchId === id),
    [documents, id]
  );

  if (!batch) {
    return (
      <AppShell>
        <ErrorState
          title="Batch record not found"
          description="The requested batch ID could not be located."
        />
      </AppShell>
    );
  }

  const dateFmt = settings.employeePreferences.dateFormat;

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title={`Batch ${batch.batchNumber}`}
          description={`${batch.chemicalName} (${batch.chemicalCode}) · Supplier: ${batch.supplierName}`}
          actions={
            <>
              <Link href="/batches">
                <Button variant="outline" size="sm">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  All Batches
                </Button>
              </Link>
              {batch.isEligibleForIssue && permissions.canPerformStockOut && (
                <Link href={`/stock?tab=out&chemicalId=${batch.chemicalId}`}>
                  <Button variant="default" size="sm">
                    <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                    Issue From Chemical
                  </Button>
                </Link>
              )}
            </>
          }
        />

        {/* Eligibility / FEFO Banner */}
        <div
          className={`flex items-start gap-3 rounded-lg border p-4 text-xs ${
            batch.isEligibleForIssue
              ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
              : "border-red-200 bg-red-50/80 text-red-900"
          }`}
        >
          {batch.isEligibleForIssue ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          ) : (
            <Ban className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
          )}
          <div>
            {batch.isEligibleForIssue ? (
              <>
                <p className="font-semibold">
                  Eligible for Stock Out — FEFO Priority #{batch.fefoRank}
                </p>
                <p className="mt-0.5">
                  {batch.fefoRank === 1
                    ? "This is the earliest-expiring eligible batch for this chemical and should be issued first."
                    : "Earlier-expiring eligible batches exist; FEFO recommends exhausting lower-rank lots first."}
                </p>
              </>
            ) : (
              <>
                <p className="font-semibold">
                  Blocked From Normal Issuance ({batch.status})
                </p>
                <p className="mt-0.5">
                  {batch.status === "Expired"
                    ? "Expired batches cannot be issued for normal operational consumption."
                    : batch.status === "Quarantined"
                      ? `Quarantined: ${batch.quarantineReason ?? "Pending QC Manager review."}`
                      : "This batch has zero remaining stock or its chemical master is archived."}
                </p>
              </>
            )}
          </div>
        </div>

        {/* Batch Metadata */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Lot Specifications &amp; Provenance</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-slate-500">Status</dt>
                  <dd className="mt-1">
                    <BatchStatusBadge status={batch.status} />
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Available / Received Qty</dt>
                  <dd className="mt-1 font-mono text-sm font-bold text-slate-900">
                    {batch.availableQuantity} / {batch.receivedQuantity} {batch.unit}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Chemical Master</dt>
                  <dd className="mt-1 font-semibold">
                    <Link
                      href={`/chemicals/${batch.chemicalId}`}
                      className="text-[#0f2942] hover:underline"
                    >
                      {batch.chemicalName} ({batch.chemicalCode})
                    </Link>
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Supplier</dt>
                  <dd className="mt-1 font-semibold">
                    <Link
                      href={`/suppliers/${batch.supplierId}`}
                      className="text-[#0f2942] hover:underline"
                    >
                      {batch.supplierName}
                    </Link>
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Manufacturing Date</dt>
                  <dd className="mt-1 font-medium text-slate-900">
                    {formatDisplayDate(batch.manufacturingDate, dateFmt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Received Date</dt>
                  <dd className="mt-1 font-medium text-slate-900">
                    {formatDisplayDate(batch.receivedDate, dateFmt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Expiry Date</dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {formatDisplayDate(batch.expiryDate, dateFmt)} (
                    {batch.daysUntilExpiry < 0
                      ? `${Math.abs(batch.daysUntilExpiry)}d ago`
                      : `${batch.daysUntilExpiry}d remaining`}
                    )
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Storage Location</dt>
                  <dd className="mt-1 font-medium text-slate-900">
                    {batch.storageLocation}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Invoice Reference</dt>
                  <dd className="mt-1 font-mono text-slate-900">
                    {batch.invoiceReference || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Remarks</dt>
                  <dd className="mt-1 text-slate-700">{batch.remarks || "—"}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-[#0f2942]" aria-hidden="true" />
                Batch Documents
              </CardTitle>
              <CardDescription>Invoices, COAs &amp; QC inspection files</CardDescription>
            </CardHeader>
            <CardContent>
              {batchDocs.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No documents directly linked to this batch.
                </p>
              ) : (
                <ul className="space-y-2">
                  {batchDocs.map((d) => (
                    <li
                      key={d.id}
                      className="rounded-md border border-slate-200 p-2.5 text-xs"
                    >
                      <p className="font-semibold text-slate-900">{d.name}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {d.category} · {d.fileSizeLabel}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <Link href="/documents" className="mt-3 block">
                <Button variant="outline" size="sm" className="w-full">
                  Manage Documents
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* Batch Transaction Ledger */}
        <Card>
          <CardHeader>
            <CardTitle>Batch Stock Transaction History</CardTitle>
            <CardDescription>
              Complete immutable movement log for lot {batch.batchNumber}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {batchTransactions.length === 0 ? (
              <p className="p-5 text-xs text-slate-500">
                No transactions logged for this batch.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5 text-right">Delta</th>
                      <th className="px-4 py-2.5 text-right">Balance After</th>
                      <th className="px-4 py-2.5">Details / Purpose</th>
                      <th className="px-4 py-2.5">Approval</th>
                      <th className="px-4 py-2.5">Performed By</th>
                      <th className="px-4 py-2.5">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {batchTransactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="px-4 py-2.5 font-mono">{tx.transactionCode}</td>
                        <td className="px-4 py-2.5">
                          <Badge
                            variant={
                              tx.type === "STOCK_IN"
                                ? "success"
                                : tx.type === "STOCK_OUT"
                                  ? "navy"
                                  : "warning"
                            }
                          >
                            {tx.type.replace("_", " ")}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold">
                          {tx.quantityDelta > 0 ? "+" : ""}
                          {tx.quantityDelta} {tx.unit}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">
                          {tx.quantityAfter} {tx.unit}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {tx.usagePurpose ||
                            tx.adjustmentReason ||
                            tx.referenceNumber ||
                            tx.remarks ||
                            "—"}
                        </td>
                        <td className="px-4 py-2.5">
                          <ApprovalStatusBadge status={tx.approvalStatus} />
                        </td>
                        <td className="px-4 py-2.5">{tx.performedByName}</td>
                        <td className="px-4 py-2.5">
                          {formatDisplayDate(tx.transactionDate, dateFmt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

export default function BatchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-500">Loading batch details...</div>}>
      <BatchDetailContent params={params} />
    </Suspense>
  );
}
