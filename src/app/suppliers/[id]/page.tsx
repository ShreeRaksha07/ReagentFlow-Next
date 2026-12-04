"use client";

import React, { Suspense, use, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Edit3, FileText, Mail, MapPin, Phone, User } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useInventory } from "@/lib/store/inventory-context";
import { ErrorState, PageHeader } from "@/components/shared/states";
import { BatchStatusBadge, SupplierStatusBadge } from "@/components/shared/status-badge";
import { SupplierFormDialog } from "@/components/suppliers/supplier-form-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatDisplayDate } from "@/lib/utils/date";

function SupplierDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    suppliers,
    batches,
    chemicals,
    transactions,
    documents,
    settings,
    permissions,
  } = useInventory();
  const [editOpen, setEditOpen] = useState(false);

  const supplier = suppliers.find((s) => s.id === id);

  const supplierBatches = useMemo(
    () =>
      batches
        .filter((b) => b.supplierId === id)
        .sort((a, b) => b.receivedDate.localeCompare(a.receivedDate)),
    [batches, id]
  );

  const suppliedChemicals = useMemo(() => {
    const ids = new Set(supplierBatches.map((b) => b.chemicalId));
    return chemicals.filter((c) => ids.has(c.id));
  }, [chemicals, supplierBatches]);

  const purchaseHistory = useMemo(
    () =>
      transactions.filter(
        (t) => t.type === "STOCK_IN" && t.supplierId === id
      ),
    [transactions, id]
  );

  const supplierDocs = useMemo(
    () => documents.filter((d) => d.supplierId === id),
    [documents, id]
  );

  if (!supplier) {
    return (
      <AppShell>
        <ErrorState
          title="Supplier not found"
          description="The requested supplier ID does not exist."
        />
      </AppShell>
    );
  }

  const dateFmt = settings.employeePreferences.dateFormat;

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title={supplier.name}
          description={`${supplier.code} · Primary Contact: ${supplier.contactPerson}`}
          actions={
            <>
              <Link href="/suppliers">
                <Button variant="outline" size="sm">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  All Suppliers
                </Button>
              </Link>
              {permissions.canManageSuppliers && (
                <Button size="sm" onClick={() => setEditOpen(true)}>
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit Supplier
                </Button>
              )}
            </>
          }
        />

        {/* Profile & Chemicals Supplied */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Supplier Information</CardTitle>
                <CardDescription>{supplier.notes || "No remarks logged"}</CardDescription>
              </div>
              <SupplierStatusBadge status={supplier.status} />
            </CardHeader>
            <CardContent className="grid gap-4 text-xs sm:grid-cols-2">
              <div className="flex items-start gap-2.5">
                <User className="mt-0.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                <div>
                  <p className="text-slate-500">Account Contact</p>
                  <p className="font-semibold text-slate-900">{supplier.contactPerson}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Phone className="mt-0.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                <div>
                  <p className="text-slate-500">Phone</p>
                  <p className="font-semibold text-slate-900">{supplier.phone}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                <div>
                  <p className="text-slate-500">Email</p>
                  <p className="font-semibold text-slate-900">{supplier.email}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                <div>
                  <p className="text-slate-500">Address</p>
                  <p className="font-medium text-slate-800">{supplier.address}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Chemicals Supplied ({suppliedChemicals.length})</CardTitle>
              <CardDescription>Catalog items sourced from this vendor</CardDescription>
            </CardHeader>
            <CardContent>
              {suppliedChemicals.length === 0 ? (
                <p className="text-xs text-slate-500">No chemicals delivered yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {suppliedChemicals.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-center justify-between rounded border border-slate-200 px-3 py-2"
                    >
                      <Link
                        href={`/chemicals/${c.id}`}
                        className="font-semibold text-[#0f2942] hover:underline"
                      >
                        {c.name}
                      </Link>
                      <span className="font-mono text-[11px] text-slate-500">
                        {c.code}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Batch Delivery History */}
        <Card>
          <CardHeader>
            <CardTitle>Batch Delivery History ({supplierBatches.length})</CardTitle>
            <CardDescription>Lots received and current QC status</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Batch No.</th>
                    <th className="px-4 py-2.5">Chemical</th>
                    <th className="px-4 py-2.5 text-right">Received / Avail.</th>
                    <th className="px-4 py-2.5">Received Date</th>
                    <th className="px-4 py-2.5">Expiry Date</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {supplierBatches.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-2.5 font-mono font-semibold">
                        <Link
                          href={`/batches/${b.id}`}
                          className="text-[#0f2942] hover:underline"
                        >
                          {b.batchNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5">{b.chemicalName}</td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {b.receivedQuantity} / {b.availableQuantity} {b.unit}
                      </td>
                      <td className="px-4 py-2.5">
                        {formatDisplayDate(b.receivedDate, dateFmt)}
                      </td>
                      <td className="px-4 py-2.5">
                        {formatDisplayDate(b.expiryDate, dateFmt)}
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

        {/* Purchase History & Associated Documents */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Purchase &amp; Stock-In History</CardTitle>
              <CardDescription>Invoice-linked receipts from {supplier.code}</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {purchaseHistory.length === 0 ? (
                <p className="p-5 text-xs text-slate-500">No Stock-In receipts recorded.</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-xs">
                  {purchaseHistory.map((tx) => (
                    <li
                      key={tx.id}
                      className="flex items-center justify-between px-5 py-3"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          {tx.chemicalName} ({tx.batchNumber})
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Ref: {tx.referenceNumber || "—"} ·{" "}
                          {formatDisplayDate(tx.transactionDate, dateFmt)}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-emerald-700">
                        +{tx.quantityDelta} {tx.unit}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-[#0f2942]" aria-hidden="true" />
                Associated Documents ({supplierDocs.length})
              </CardTitle>
              <CardDescription>SDS sheets, COAs, and invoices</CardDescription>
            </CardHeader>
            <CardContent>
              {supplierDocs.length === 0 ? (
                <p className="text-xs text-slate-500">No documents linked to this supplier.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {supplierDocs.map((doc) => (
                    <li
                      key={doc.id}
                      className="rounded border border-slate-200 px-3 py-2"
                    >
                      <p className="font-semibold text-slate-900">{doc.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {doc.category} · {doc.fileSizeLabel} ·{" "}
                        {formatDisplayDate(doc.uploadDate, dateFmt)}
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
      </div>

      <SupplierFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        editingSupplier={supplier}
      />
    </AppShell>
  );
}

export default function SupplierDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-500">Loading supplier details...</div>}>
      <SupplierDetailContent params={params} />
    </Suspense>
  );
}
