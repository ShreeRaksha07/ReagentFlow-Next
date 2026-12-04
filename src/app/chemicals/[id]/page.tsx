"use client";

import React, { Suspense, use, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowLeftRight,
  Edit3,
  FileText,
  Layers,
  ShieldAlert,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useInventory } from "@/lib/store/inventory-context";
import { ErrorState, PageHeader } from "@/components/shared/states";
import { BatchStatusBadge, ChemicalStatusBadge } from "@/components/shared/status-badge";
import { ChemicalFormDialog } from "@/components/chemicals/chemical-form-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatDisplayDate } from "@/lib/utils/date";

function ChemicalDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    chemicals,
    batches,
    transactions,
    documents,
    settings,
    permissions,
  } = useInventory();
  const [editOpen, setEditOpen] = useState(false);

  const chemical = chemicals.find((c) => c.id === id);

  const chemicalBatches = useMemo(() => {
    return batches
      .filter((b) => b.chemicalId === id)
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  }, [batches, id]);

  const chemicalTransactions = useMemo(() => {
    return transactions.filter((t) => t.chemicalId === id).slice(0, 12);
  }, [transactions, id]);

  const linkedDocuments = useMemo(() => {
    return documents.filter(
      (d) => d.chemicalId === id || d.id === chemical?.sdsDocumentId
    );
  }, [documents, id, chemical?.sdsDocumentId]);

  if (!chemical) {
    return (
      <AppShell>
        <ErrorState
          title="Chemical record not found"
          description="The requested chemical ID does not exist in the current inventory master."
        />
      </AppShell>
    );
  }

  const dateFmt = settings.employeePreferences.dateFormat;

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title={chemical.name}
          description={`${chemical.code} · ${chemical.category} · Unit: ${chemical.unit}`}
          actions={
            <>
              <Link href="/chemicals">
                <Button variant="outline" size="sm">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  All Chemicals
                </Button>
              </Link>
              {permissions.canPerformStockOut && !chemical.isArchived && (
                <Link href={`/stock?tab=out&chemicalId=${chemical.id}`}>
                  <Button variant="default" size="sm">
                    <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                    Issue Stock (FEFO)
                  </Button>
                </Link>
              )}
              {permissions.canManageChemicals && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setEditOpen(true)}
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit Master
                </Button>
              )}
            </>
          }
        />

        {/* Stock & Status Summary */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-slate-500">Eligible Available Stock</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900">
                {chemical.eligibleStock} {chemical.unit}
              </p>
              <div className="mt-2">
                <ChemicalStatusBadge status={chemical.status} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-slate-500">Minimum Stock Threshold</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900">
                {chemical.minStockLevel} {chemical.unit}
              </p>
              <p className="mt-2 text-[11px] text-slate-500">
                {chemical.activeBatchCount} eligible batch(es)
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-slate-500">Quarantined Hold Stock</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-amber-700">
                {chemical.quarantinedStock} {chemical.unit}
              </p>
              <p className="mt-2 text-[11px] text-slate-500">
                Excluded from normal issue
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-slate-500">Expired Stock</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-red-700">
                {chemical.expiredStock} {chemical.unit}
              </p>
              <p className="mt-2 text-[11px] text-red-600">
                Blocked awaiting disposal
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Safety, Storage & Handling */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Chemical Profile &amp; Handling SOP</CardTitle>
              <CardDescription>{chemical.description}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-xs font-semibold text-slate-800">
                  Storage Requirements
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {chemical.storageRequirements}
                </p>
              </div>
              <div className="rounded-md border border-amber-200 bg-amber-50/60 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  Safety &amp; PPE Requirements
                </p>
                <p className="mt-1 text-xs leading-relaxed text-amber-900/90">
                  {chemical.safetyInfo}
                </p>
              </div>
              <div className="rounded-md border border-slate-200 bg-white p-3.5 sm:col-span-2">
                <p className="text-xs font-semibold text-slate-800">
                  Handling &amp; Application Instructions
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {chemical.handlingInstructions}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-[#0f2942]" aria-hidden="true" />
                SDS &amp; QC Documents
              </CardTitle>
              <CardDescription>
                Reference: {chemical.sdsReference || "Not assigned"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {linkedDocuments.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No documents currently attached. Upload SDS or COA files in Documents.
                </p>
              ) : (
                <ul className="space-y-2">
                  {linkedDocuments.map((doc) => (
                    <li
                      key={doc.id}
                      className="rounded-md border border-slate-200 p-2.5 text-xs"
                    >
                      <p className="font-semibold text-slate-900">{doc.name}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {doc.category} · {doc.fileSizeLabel}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <Link href="/documents" className="mt-3 block">
                <Button variant="outline" size="sm" className="w-full">
                  Open Document Center
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* Batches Table (FEFO sorted) */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-[#0f2942]" aria-hidden="true" />
                Registered Batches (FEFO Priority Order)
              </CardTitle>
              <CardDescription>
                Eligible batches ranked by earliest expiry date first
              </CardDescription>
            </div>
            {permissions.canRegisterBatches && (
              <Link href={`/batches?action=new&chemicalId=${chemical.id}`}>
                <Button size="sm" variant="outline">
                  Register Batch
                </Button>
              </Link>
            )}
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">FEFO</th>
                    <th className="px-4 py-2.5">Batch No.</th>
                    <th className="px-4 py-2.5">Supplier</th>
                    <th className="px-4 py-2.5 text-right">Available</th>
                    <th className="px-4 py-2.5">Expiry Date</th>
                    <th className="px-4 py-2.5">Location</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {chemicalBatches.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        {b.fefoRank ? (
                          <Badge variant={b.fefoRank === 1 ? "navy" : "neutral"}>
                            FEFO #{b.fefoRank}
                          </Badge>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono font-semibold">
                        <Link
                          href={`/batches/${b.id}`}
                          className="text-[#0f2942] hover:underline"
                        >
                          {b.batchNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{b.supplierName}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold">
                        {b.availableQuantity} / {b.receivedQuantity} {b.unit}
                      </td>
                      <td className="px-4 py-2.5">
                        {formatDisplayDate(b.expiryDate, dateFmt)}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {b.storageLocation}
                      </td>
                      <td className="px-4 py-2.5">
                        <BatchStatusBadge status={b.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Recent Transactions */}
        <Card>
          <CardHeader>
            <CardTitle>Recent Stock Movements</CardTitle>
            <CardDescription>Last 12 recorded movements for {chemical.code}</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {chemicalTransactions.length === 0 ? (
              <p className="p-5 text-xs text-slate-500">
                No stock transactions logged for this chemical yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">Txn Code</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5">Batch</th>
                      <th className="px-4 py-2.5 text-right">Delta</th>
                      <th className="px-4 py-2.5">Performed By</th>
                      <th className="px-4 py-2.5">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {chemicalTransactions.map((tx) => (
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
                        <td className="px-4 py-2.5 font-mono">{tx.batchNumber}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold">
                          {tx.quantityDelta > 0 ? "+" : ""}
                          {tx.quantityDelta} {tx.unit}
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

      <ChemicalFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        editingChemical={chemical}
      />
    </AppShell>
  );
}

export default function ChemicalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-500">Loading chemical details...</div>}>
      <ChemicalDetailContent params={params} />
    </Suspense>
  );
}
