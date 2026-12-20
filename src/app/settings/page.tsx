"use client";

import React, { useState } from "react";
import { Plus, RotateCcw, Save, X } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useInventory } from "@/lib/store/inventory-context";
import { useToast } from "@/lib/store/toast-context";
import { SystemSettings } from "@/types";
import { PageHeader } from "@/components/shared/states";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/form-controls";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUIPreferences } from "@/lib/i18n/ui-preferences-context";
import { LanguageSelector } from "@/components/layout/language-selector";

function TagListEditor({
  title,
  description,
  items,
  placeholder,
  disabled,
  onAdd,
  onRemove,
}: {
  title: string;
  description: string;
  items: string[];
  placeholder: string;
  disabled: boolean;
  onAdd: (val: string) => void;
  onRemove: (val: string) => void;
}) {
  const [draft, setDraft] = useState("");
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {items.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800"
            >
              <span>{item}</span>
              {!disabled && items.length > 1 && (
                <button
                  type="button"
                  onClick={() => onRemove(item)}
                  aria-label={`Remove ${item}`}
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-red-600 cursor-pointer"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </span>
          ))}
        </div>

        {!disabled && (
          <div className="flex gap-2">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={placeholder}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const clean = draft.trim();
                  if (clean && !items.includes(clean)) {
                    onAdd(clean);
                    setDraft("");
                  }
                }
              }}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const clean = draft.trim();
                if (clean && !items.includes(clean)) {
                  onAdd(clean);
                  setDraft("");
                }
              }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function SettingsPage() {
  const { settings, permissions, isMockMode, updateSettings, resetDemoData } =
    useInventory();
  const { addToast } = useToast();
  const { t } = useLanguage();
  const {
    compactTables,
    highContrast,
    setCompactTables,
    setHighContrast,
    resetPreferences,
  } = useUIPreferences();

  const [draft, setDraft] = useState<SystemSettings>(settings);
  const [lastSyncedSettings, setLastSyncedSettings] = useState<SystemSettings>(settings);
  const [thresholdError, setThresholdError] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);

  if (settings !== lastSyncedSettings) {
    setLastSyncedSettings(settings);
    setDraft(settings);
  }

  const isAdmin = permissions.canManageSettings;

  const handleSaveAll = async () => {
    setThresholdError(null);
    const { criticalDays, warningDays, advisoryDays } = draft.expiryThresholds;
    if (
      !(
        criticalDays >= 1 &&
        criticalDays < warningDays &&
        warningDays < advisoryDays
      )
    ) {
      setThresholdError(
        "Expiry alert thresholds must satisfy: 1 <= Critical < Warning < Advisory days."
      );
      return;
    }

    try {
      await updateSettings(draft);
      addToast({
        title: "Settings Saved",
        description:
          "Configuration updated. Expiry badges and alert derivations reflect the new thresholds.",
        variant: "success",
      });
    } catch (err) {
      addToast({
        title: "Save Failed",
        description: err instanceof Error ? err.message : "Unable to save settings.",
        variant: "error",
      });
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title={t("settings.title")}
          description={t("settings.description")}
          actions={
            <>
              {isMockMode && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setResetOpen(true)}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("settings.resetDemo")}
                </Button>
              )}
              <Button size="sm" onClick={handleSaveAll}>
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                {t("settings.saveSettings")}
              </Button>
            </>
          }
        />

        {!isAdmin && (
          <div className="rounded-md border border-slate-200 bg-slate-100 px-4 py-2.5 text-xs text-slate-700">
            You can update your personal <strong>Employee Preferences</strong> and{" "}
            <strong>Notification Preferences</strong>. Organization-wide thresholds,
            categories, and storage locations are managed by Admin accounts.
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("settings.language")}</CardTitle>
              <CardDescription>{t("settings.languageDescription")}</CardDescription>
            </CardHeader>
            <CardContent>
              <LanguageSelector />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("settings.display")}</CardTitle>
              <CardDescription>{t("settings.displayDescription")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={compactTables}
                  onChange={(event) => setCompactTables(event.target.checked)}
                  className="h-4 w-4 accent-[#0f2942]"
                />
                {t("settings.compactTables")}
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={highContrast}
                  onChange={(event) => setHighContrast(event.target.checked)}
                  className="h-4 w-4 accent-[#0f2942]"
                />
                {t("settings.highContrast")}
              </label>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  size="sm"
                  onClick={() => {
                    addToast({
                      title: t("settings.saved"),
                      description: t("settings.savedDescription"),
                      variant: "success",
                    });
                  }}
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("settings.savePreferences")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    resetPreferences();
                    addToast({
                      title: t("settings.resetDone"),
                      description: t("settings.resetDescription"),
                      variant: "info",
                    });
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("settings.resetPreferences")}
                </Button>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-500">
                {t("settings.localOnly")}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("settings.notifications")}</CardTitle>
              <CardDescription>{t("settings.notificationsDescription")}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-xs leading-relaxed text-slate-600">
                {t("settings.localOnly")}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("settings.security")}</CardTitle>
              <CardDescription>{t("settings.securityDescription")}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-xs leading-relaxed text-slate-600">
                {t("settings.securityNotice")}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Company Information */}
          <Card>
            <CardHeader>
              <CardTitle>Company &amp; Facility Information</CardTitle>
              <CardDescription>
                Header details used on compliance reports and SDS headers
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="set-comp">Company Name</Label>
                  <Input
                    id="set-comp"
                    disabled={!isAdmin}
                    value={draft.company.companyName}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        company: { ...d.company, companyName: e.target.value },
                      }))
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="set-fcode">Facility Code</Label>
                  <Input
                    id="set-fcode"
                    disabled={!isAdmin}
                    value={draft.company.facilityCode}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        company: { ...d.company, facilityCode: e.target.value },
                      }))
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="set-fname">Facility Name</Label>
                  <Input
                    id="set-fname"
                    disabled={!isAdmin}
                    value={draft.company.facilityName}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        company: { ...d.company, facilityName: e.target.value },
                      }))
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="set-qclead">QC Lead Contact</Label>
                  <Input
                    id="set-qclead"
                    disabled={!isAdmin}
                    value={draft.company.qcLeadName}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        company: { ...d.company, qcLeadName: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="set-addr">Plant Address</Label>
                <Textarea
                  id="set-addr"
                  rows={2}
                  disabled={!isAdmin}
                  value={draft.company.address}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      company: { ...d.company, address: e.target.value },
                    }))
                  }
                />
              </div>
            </CardContent>
          </Card>

          {/* Expiry & Low Stock Thresholds */}
          <Card>
            <CardHeader>
              <CardTitle>Expiry &amp; Low Stock Alert Thresholds</CardTitle>
              <CardDescription>
                Configurable warning horizons (defaults: 90 / 30 / 7 days). Warning
                thresholds complement, and do not replace, facility safety SOPs.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label htmlFor="set-adv">Advisory (Days)</Label>
                  <Input
                    id="set-adv"
                    type="number"
                    min={14}
                    max={365}
                    disabled={!isAdmin}
                    value={draft.expiryThresholds.advisoryDays}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        expiryThresholds: {
                          ...d.expiryThresholds,
                          advisoryDays: Number(e.target.value),
                        },
                      }))
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="set-warn">Warning (Days)</Label>
                  <Input
                    id="set-warn"
                    type="number"
                    min={7}
                    max={180}
                    disabled={!isAdmin}
                    value={draft.expiryThresholds.warningDays}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        expiryThresholds: {
                          ...d.expiryThresholds,
                          warningDays: Number(e.target.value),
                        },
                      }))
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="set-crit">Critical (Days)</Label>
                  <Input
                    id="set-crit"
                    type="number"
                    min={1}
                    max={60}
                    disabled={!isAdmin}
                    value={draft.expiryThresholds.criticalDays}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        expiryThresholds: {
                          ...d.expiryThresholds,
                          criticalDays: Number(e.target.value),
                        },
                      }))
                    }
                  />
                </div>
              </div>

              {thresholdError && (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {thresholdError}
                </p>
              )}

              <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="set-buf">Low Stock Buffer (%)</Label>
                  <Input
                    id="set-buf"
                    type="number"
                    min={0}
                    max={100}
                    disabled={!isAdmin}
                    value={draft.lowStock.defaultWarningBufferPercent}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        lowStock: {
                          ...d.lowStock,
                          defaultWarningBufferPercent: Number(e.target.value),
                        },
                      }))
                    }
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!isAdmin}
                      checked={draft.lowStock.enableAutoAlerts}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          lowStock: {
                            ...d.lowStock,
                            enableAutoAlerts: e.target.checked,
                          },
                        }))
                      }
                      className="h-4 w-4 accent-[#0f2942]"
                    />
                    Auto-generate low stock alerts
                  </label>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Employee Preferences */}
          <Card>
            <CardHeader>
              <CardTitle>Employee Display Preferences</CardTitle>
              <CardDescription>
                Customize table density, date format, and default dashboard timeframe
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="pref-range">Dashboard Range</Label>
                <Select
                  id="pref-range"
                  value={draft.employeePreferences.defaultDashboardRange}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      employeePreferences: {
                        ...d.employeePreferences,
                        defaultDashboardRange: e.target.value as SystemSettings["employeePreferences"]["defaultDashboardRange"],
                      },
                    }))
                  }
                >
                  <option value="30d">Last 30 Days</option>
                  <option value="90d">Last 3 Months</option>
                  <option value="180d">Last 6 Months</option>
                  <option value="ytd">Year to Date</option>
                  <option value="all">All Time</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="pref-pagesize">Rows Per Page</Label>
                <Select
                  id="pref-pagesize"
                  value={draft.employeePreferences.tablePageSize}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      employeePreferences: {
                        ...d.employeePreferences,
                        tablePageSize: Number(e.target.value),
                      },
                    }))
                  }
                >
                  <option value={5}>5 rows</option>
                  <option value={10}>10 rows</option>
                  <option value={15}>15 rows</option>
                  <option value={25}>25 rows</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="pref-date">Date Format</Label>
                <Select
                  id="pref-date"
                  value={draft.employeePreferences.dateFormat}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      employeePreferences: {
                        ...d.employeePreferences,
                        dateFormat: e.target.value as SystemSettings["employeePreferences"]["dateFormat"],
                      },
                    }))
                  }
                >
                  <option value="DD MMM YYYY">01 Dec 2026</option>
                  <option value="YYYY-MM-DD">2026-12-01</option>
                  <option value="MM/DD/YYYY">12/01/2026</option>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Notification Preferences */}
          <Card>
            <CardHeader>
              <CardTitle>Notification Preferences</CardTitle>
              <CardDescription>
                Control in-app alert channels and scheduled email digests (Celery)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="inline-flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={draft.notifications.inAppExpiryAlerts}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        notifications: {
                          ...d.notifications,
                          inAppExpiryAlerts: e.target.checked,
                        },
                      }))
                    }
                    className="h-4 w-4 accent-[#0f2942]"
                  />
                  In-app expiry alerts
                </label>
                <label className="inline-flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={draft.notifications.inAppLowStockAlerts}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        notifications: {
                          ...d.notifications,
                          inAppLowStockAlerts: e.target.checked,
                        },
                      }))
                    }
                    className="h-4 w-4 accent-[#0f2942]"
                  />
                  In-app low stock alerts
                </label>
                <label className="inline-flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={draft.notifications.inAppPendingApprovals}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        notifications: {
                          ...d.notifications,
                          inAppPendingApprovals: e.target.checked,
                        },
                      }))
                    }
                    className="h-4 w-4 accent-[#0f2942]"
                  />
                  Pending adjustment notifications
                </label>
                <label className="inline-flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={draft.notifications.emailDigestEnabled}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        notifications: {
                          ...d.notifications,
                          emailDigestEnabled: e.target.checked,
                        },
                      }))
                    }
                    className="h-4 w-4 accent-[#0f2942]"
                  />
                  Email compliance digest
                </label>
              </div>
              <div className="max-w-xs pt-1">
                <Label htmlFor="notif-freq">Digest Cadence</Label>
                <Select
                  id="notif-freq"
                  value={draft.notifications.digestFrequency}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      notifications: {
                        ...d.notifications,
                        digestFrequency: e.target.value as SystemSettings["notifications"]["digestFrequency"],
                      },
                    }))
                  }
                >
                  <option value="Immediate">Immediate</option>
                  <option value="Daily">Daily Morning Summary</option>
                  <option value="Weekly">Weekly Monday Summary</option>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Configurable Categories, Units, and Storage Locations */}
          <TagListEditor
            title="Configurable Chemical Categories"
            description="Used in Chemical Master registration and dashboard analytics"
            items={draft.chemicalCategories}
            placeholder="Add new category (e.g. Biosecurity Fumigants)"
            disabled={!isAdmin}
            onAdd={(val) =>
              setDraft((d) => ({
                ...d,
                chemicalCategories: [...d.chemicalCategories, val],
              }))
            }
            onRemove={(val) =>
              setDraft((d) => ({
                ...d,
                chemicalCategories: d.chemicalCategories.filter((c) => c !== val),
              }))
            }
          />

          <TagListEditor
            title="Configurable Measurement Units"
            description="Standardized units for chemical receipts and issues"
            items={draft.measurementUnits}
            placeholder="Add unit (e.g. ppm, gallons, ampoules)"
            disabled={!isAdmin}
            onAdd={(val) =>
              setDraft((d) => ({
                ...d,
                measurementUnits: [...d.measurementUnits, val],
              }))
            }
            onRemove={(val) =>
              setDraft((d) => ({
                ...d,
                measurementUnits: d.measurementUnits.filter((u) => u !== val),
              }))
            }
          />

          <div className="lg:col-span-2">
            <TagListEditor
              title="Configurable Storage Locations"
              description="Approved warehouse racks, lab safety cabinets, and cold rooms"
              items={draft.storageLocations}
              placeholder="Add location (e.g. Feed Mill Lab – Shelf B)"
              disabled={!isAdmin}
              onAdd={(val) =>
                setDraft((d) => ({
                  ...d,
                  storageLocations: [...d.storageLocations, val],
                }))
              }
              onRemove={(val) =>
                setDraft((d) => ({
                  ...d,
                  storageLocations: d.storageLocations.filter((l) => l !== val),
                }))
              }
            />
          </div>
        </div>

        <ConfirmDialog
          open={resetOpen}
          onOpenChange={setResetOpen}
          title="Reset Demonstration Data"
          description="Restore all chemicals, batches, stock transactions, suppliers, audit logs, and settings back to the initial demonstration snapshot?"
          confirmLabel="Reset Demo Store"
          variant="warning"
          onConfirm={() => {
            resetDemoData();
            setDraft(settings);
            setResetOpen(false);
            addToast({
              title: "Demo Data Reset",
              description: "Restored initial poultry QC chemical inventory dataset.",
              variant: "info",
            });
          }}
        />
      </div>
    </AppShell>
  );
}
