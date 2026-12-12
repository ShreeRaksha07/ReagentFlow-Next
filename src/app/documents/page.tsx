"use client";

import React, { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Download,
  Eye,
  FileText,
  Plus,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useInventory } from "@/lib/store/inventory-context";
import { useToast } from "@/lib/store/toast-context";
import { documentUploadSchema } from "@/lib/validations/entities";
import {
  DocumentCategory,
  DocumentFileType,
  InventoryDocument,
} from "@/types";
import { DataTable, DataTableColumn } from "@/components/shared/data-table";
import { EmptyState, PageHeader } from "@/components/shared/states";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  Input,
  Label,
  Select,
  Textarea,
} from "@/components/ui/form-controls";
import { formatDisplayDate } from "@/lib/utils/date";
import { documentService } from "@/services";

type UploadSchema = z.infer<typeof documentUploadSchema>;

const DOCUMENT_CATEGORIES: DocumentCategory[] = [
  "Safety Data Sheets (SDS)",
  "Purchase Invoices",
  "Chemical Certificates",
  "Quality Inspection Documents",
  "Other Supporting Documents",
];

function inferFileType(filename: string): DocumentFileType {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".csv")) return "CSV";
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) return "XLSX";
  if (lower.endsWith(".png") || lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
    return "PNG";
  }
  if (lower.endsWith(".txt")) return "TXT";
  return "PDF";
}

export default function DocumentsPage() {
  const {
    documents,
    chemicals,
    batches,
    suppliers,
    settings,
    permissions,
    isMockMode,
    uploadDocument,
    deleteDocument,
  } = useInventory();
  const { addToast } = useToast();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<InventoryDocument | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InventoryDocument | null>(null);
  const [pickedFile, setPickedFile] = useState<{
    fileName: string;
    sizeLabel: string;
    fileType: DocumentFileType;
    objectUrl?: string;
    file?: File;
  } | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<UploadSchema>({
    resolver: zodResolver(documentUploadSchema) as never,
    defaultValues: {
      name: "",
      category: "Safety Data Sheets (SDS)",
      chemicalId: "",
      batchId: "",
      supplierId: "",
      version: "Rev 1.0",
      summary: "",
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (categoryFilter !== "ALL" && d.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        (d.chemicalName ?? "").toLowerCase().includes(q) ||
        (d.batchNumber ?? "").toLowerCase().includes(q) ||
        d.uploadedByName.toLowerCase().includes(q)
      );
    });
  }, [documents, search, categoryFilter]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const kb = Math.max(1, Math.round(file.size / 1024));
    const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
    const objectUrl = URL.createObjectURL(file);
    setPickedFile({
      fileName: file.name,
      sizeLabel,
      fileType: inferFileType(file.name),
      objectUrl,
      file,
    });
    setValue("name", file.name, { shouldValidate: true });
  };

  const onUploadSubmit = async (values: UploadSchema) => {
    const payload = {
      name: values.name,
      category: values.category,
      chemicalId: values.chemicalId || undefined,
      batchId: values.batchId || undefined,
      supplierId: values.supplierId || undefined,
      version: values.version,
      summary: values.summary,
      fileType: pickedFile?.fileType ?? ("PDF" as DocumentFileType),
      fileSizeLabel: pickedFile?.sizeLabel ?? "250 KB",
      contentPreview: isMockMode
        ? `DOCUMENT RECORD: ${values.name}\nCategory: ${values.category}\nVersion: ${values.version || "1.0"}\nSummary: ${values.summary}\n\n(Temporary demo preview — persistent binary storage requires Django media / S3 backend.)`
        : `DOCUMENT RECORD: ${values.name}\nCategory: ${values.category}\nVersion: ${values.version || "1.0"}\nSummary: ${values.summary}`,
      storageMode: isMockMode ? ("demo-preview" as const) : ("backend" as const),
      objectUrl: isMockMode ? pickedFile?.objectUrl : undefined,
      file: pickedFile?.file,
    };

    if (!isMockMode) {
      try {
        await documentService.upload(payload);
      } catch (err) {
        addToast({
          title: "Upload Failed",
          description:
            err instanceof Error ? err.message : "Unable to upload document to backend.",
          variant: "error",
        });
        return;
      }
    }

    uploadDocument(payload);

    addToast({
      title: "Document Uploaded",
      description: `${values.name} added to QC Document Center.`,
      variant: "success",
    });
    setPickedFile(null);
    reset();
    setUploadOpen(false);
  };

  const handleDownload = async (doc: InventoryDocument) => {
    if (!isMockMode) {
      try {
        const blob = await documentService.download(doc.id);
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = doc.name;
        a.click();
        URL.revokeObjectURL(url);
        return;
      } catch (err) {
        addToast({
          title: "Download Failed",
          description:
            err instanceof Error ? err.message : "Unable to download document.",
          variant: "error",
        });
        return;
      }
    }

    if (doc.objectUrl) {
      const a = document.createElement("a");
      a.href = doc.objectUrl;
      a.download = doc.name;
      a.click();
      return;
    }

    const blob = new Blob(
      [
        `${doc.name}\nCategory: ${doc.category}\nUploaded By: ${doc.uploadedByName} (${doc.uploadDate})\n\n${doc.contentPreview}`,
      ],
      { type: "text/plain;charset=utf-8" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = doc.name.replace(/\.[^.]+$/, "") + "-preview.txt";
    a.click();
    URL.revokeObjectURL(url);
    addToast({
      title: "Demo Preview Downloaded",
      description: `Downloaded ${doc.name} metadata preview (binary files require backend storage).`,
      variant: "info",
    });
  };

  const dateFmt = settings.employeePreferences.dateFormat;

  const columns: DataTableColumn<InventoryDocument>[] = [
    {
      key: "name",
      header: "Document Name",
      sortValue: (r) => r.name,
      cell: (r) => (
        <div className="min-w-[200px]">
          <button
            type="button"
            onClick={() => setPreviewDoc(r)}
            className="text-left font-semibold text-[#0f2942] hover:underline cursor-pointer"
          >
            {r.name}
          </button>
          <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
            {r.summary}
          </p>
        </div>
      ),
    },
    {
      key: "category",
      header: "Document Type",
      sortValue: (r) => r.category,
      cell: (r) => <Badge variant="neutral">{r.category}</Badge>,
    },
    {
      key: "linked",
      header: "Associated Record",
      cell: (r) => (
        <div className="text-xs text-slate-600">
          {r.chemicalName && <p className="font-medium text-slate-800">{r.chemicalName}</p>}
          {r.batchNumber && (
            <p className="font-mono text-[11px] text-slate-500">Batch: {r.batchNumber}</p>
          )}
          {!r.chemicalName && !r.batchNumber && <span>{r.supplierName ?? "Facility-wide"}</span>}
        </div>
      ),
    },
    {
      key: "uploadedByName",
      header: "Uploaded By",
      sortValue: (r) => r.uploadedByName,
      cell: (r) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">{r.uploadedByName}</p>
          <p className="text-[11px] text-slate-500">
            {formatDisplayDate(r.uploadDate, dateFmt)}
          </p>
        </div>
      ),
    },
    {
      key: "fileType",
      header: "File",
      sortValue: (r) => r.fileType,
      cell: (r) => (
        <span className="font-mono text-xs text-slate-600">
          {r.fileType} · {r.fileSizeLabel}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      cell: (r) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            title="Preview document"
            onClick={() => setPreviewDoc(r)}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sr-only">Preview {r.name}</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="Download document"
            onClick={() => handleDownload(r)}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sr-only">Download {r.name}</span>
          </Button>
          {permissions.canDeleteDocuments && (
            <Button
              variant="ghost"
              size="sm"
              title="Delete document"
              onClick={() => setDeleteTarget(r)}
            >
              <Trash2 className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
              <span className="sr-only">Delete {r.name}</span>
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <AppShell>
      <div className="space-y-5">
        <PageHeader
          title="QC Document Center"
          description="Safety Data Sheets (SDS), purchase invoices, certificates of analysis (COA), and inspection records."
          actions={
            permissions.canUploadDocuments && (
              <Button onClick={() => setUploadOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Upload Document
              </Button>
            )
          }
        />

        <DataTable
          caption="Quality control and compliance documents"
          data={filtered}
          columns={columns}
          getRowId={(r) => r.id}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search document name, chemical, batch..."
          pageSize={settings.employeePreferences.tablePageSize}
          filterControls={
            <Select
              aria-label="Filter by document category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-60"
            >
              <option value="ALL">All Document Categories</option>
              {DOCUMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
          }
          emptyState={
            <EmptyState
              icon={<FileText className="h-5 w-5" aria-hidden="true" />}
              title="No documents found"
              description="Upload an SDS, invoice, or COA or adjust your category filter."
            />
          }
        />

        {/* Upload Dialog */}
        <Dialog
          open={uploadOpen}
          onOpenChange={setUploadOpen}
          title="Upload Compliance Document"
          description="Attach SDS sheets, supplier COAs, or purchase invoices. Production binaries route to secure backend object storage."
          maxWidthClass="max-w-xl"
        >
          <form onSubmit={handleSubmit(onUploadSubmit)} noValidate className="space-y-4">
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-center">
              <UploadCloud className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
              <label
                htmlFor="doc-file-input"
                className="mt-2 block text-xs font-semibold text-[#0f2942] hover:underline cursor-pointer"
              >
                Choose file from computer (optional in demo)
              </label>
              <input
                id="doc-file-input"
                type="file"
                onChange={handleFileChange}
                className="mt-2 text-xs text-slate-500"
              />
              {pickedFile && (
                <p className="mt-1 text-[11px] font-medium text-emerald-700">
                  Selected: {pickedFile.fileName} ({pickedFile.sizeLabel})
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="doc-name" required>
                  Document Title / Filename
                </Label>
                <Input
                  id="doc-name"
                  placeholder="e.g. SDS-Peracetic-Acid-R4.pdf"
                  hasError={Boolean(errors.name)}
                  {...register("name")}
                />
                <FieldError message={errors.name?.message} />
              </div>

              <div>
                <Label htmlFor="doc-cat" required>
                  Document Category
                </Label>
                <Select
                  id="doc-cat"
                  hasError={Boolean(errors.category)}
                  {...register("category")}
                >
                  {DOCUMENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
                <FieldError message={errors.category?.message} />
              </div>

              <div>
                <Label htmlFor="doc-chem">Associated Chemical</Label>
                <Select id="doc-chem" {...register("chemicalId")}>
                  <option value="">None / Facility-wide</option>
                  {chemicals.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="doc-batch">Associated Batch</Label>
                <Select id="doc-batch" {...register("batchId")}>
                  <option value="">None</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batchNumber} ({b.chemicalCode})
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="doc-sup">Supplier</Label>
                <Select id="doc-sup" {...register("supplierId")}>
                  <option value="">None</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="doc-ver">Version / Lot Ref</Label>
                <Input id="doc-ver" placeholder="e.g. Rev 2.0" {...register("version")} />
              </div>
            </div>

            <div>
              <Label htmlFor="doc-summary" required>
                Summary / Key Notes
              </Label>
              <Textarea
                id="doc-summary"
                rows={2}
                placeholder="Brief summary of compliance details or hazard clauses..."
                hasError={Boolean(errors.summary)}
                {...register("summary")}
              />
              <FieldError message={errors.summary?.message} />
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setUploadOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Save Document</Button>
            </div>
          </form>
        </Dialog>

        {/* Preview Dialog */}
        <Dialog
          open={Boolean(previewDoc)}
          onOpenChange={(open) => !open && setPreviewDoc(null)}
          title={previewDoc?.name ?? "Document Preview"}
          description={
            previewDoc
              ? `${previewDoc.category} · ${previewDoc.fileType} (${previewDoc.fileSizeLabel})`
              : undefined
          }
          maxWidthClass="max-w-xl"
        >
          {previewDoc && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-2 rounded-md border border-slate-200 bg-slate-50 p-3">
                <div>
                  <span className="text-slate-500">Uploaded By: </span>
                  <strong className="text-slate-900">{previewDoc.uploadedByName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Upload Date: </span>
                  <strong className="text-slate-900">
                    {formatDisplayDate(previewDoc.uploadDate, dateFmt)}
                  </strong>
                </div>
                {previewDoc.chemicalName && (
                  <div className="col-span-2">
                    <span className="text-slate-500">Chemical: </span>
                    <strong className="text-slate-900">{previewDoc.chemicalName}</strong>
                  </div>
                )}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <p className="font-semibold text-slate-800">Content Preview</p>
                  <Badge variant={previewDoc.storageMode === "backend" ? "success" : "warning"}>
                    {previewDoc.storageMode === "backend"
                      ? "Persistent Backend Storage"
                      : previewDoc.objectUrl
                        ? "Session Demo File"
                        : "Demo Metadata Preview"}
                  </Badge>
                </div>
                <pre className="whitespace-pre-wrap rounded-md border border-slate-200 bg-slate-900 p-4 font-mono text-[11px] leading-relaxed text-slate-100">
                  {previewDoc.contentPreview}
                </pre>
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setPreviewDoc(null)}>
                  Close
                </Button>
                <Button onClick={() => handleDownload(previewDoc)}>
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download
                </Button>
              </div>
            </div>
          )}
        </Dialog>

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          title="Delete Document"
          description={`Remove "${deleteTarget?.name}" from the QC document repository? This action is recorded in the audit log.`}
          confirmLabel="Delete Document"
          variant="destructive"
          onConfirm={async () => {
            if (!deleteTarget) return;
            if (!isMockMode) {
              try {
                await documentService.remove(deleteTarget.id);
              } catch (err) {
                addToast({
                  title: "Delete Failed",
                  description:
                    err instanceof Error ? err.message : "Unable to delete document from backend.",
                  variant: "error",
                });
                return;
              }
            }
            if (deleteTarget.objectUrl) {
              URL.revokeObjectURL(deleteTarget.objectUrl);
            }
            deleteDocument(deleteTarget.id);
            addToast({
              title: "Document Removed",
              description: `${deleteTarget.name} deleted.`,
              variant: "info",
            });
            setDeleteTarget(null);
          }}
        />
      </div>
    </AppShell>
  );
}
