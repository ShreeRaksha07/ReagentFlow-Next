"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AuditAction,
  AuditLogEntry,
  AuditModule,
  AuthSession,
  AuthUser,
  Batch,
  BatchFormValues,
  BatchWithDetails,
  Chemical,
  ChemicalFormValues,
  ChemicalWithMetrics,
  DocumentUploadValues,
  Employee,
  EmployeeFormValues,
  InventoryAlert,
  InventoryDocument,
  LoginCredentials,
  RegisterCredentials,
  RegistrationResult,
  RolePermissions,
  StockAdjustmentPayload,
  StockInPayload,
  StockOutPayload,
  StockTransaction,
  StockTransactionWithDetails,
  Supplier,
  SupplierFormValues,
  SupplierWithMetrics,
  SystemSettings,
  UserRole,
} from "@/types";
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_BATCHES,
  INITIAL_CHEMICALS,
  INITIAL_DOCUMENTS,
  INITIAL_EMPLOYEES,
  INITIAL_SETTINGS,
  INITIAL_SUPPLIERS,
  INITIAL_TRANSACTIONS,
} from "@/mock-data";
import { getPermissionsForRole, ROLE_LABELS } from "@/lib/constants/roles";
import {
  buildDeduplicatedAlerts,
  enrichBatchesWithDetails,
  enrichChemicalsWithMetrics,
  enrichSuppliersWithMetrics,
} from "@/lib/utils/inventory";
import { getTodayIso } from "@/lib/utils/date";
import {
  API_CONFIG,
  AUTH_SESSION_CLEARED_EVENT,
  alertService,
  auditService,
  authService,
  batchService,
  chemicalService,
  clearStoredAuthSession,
  documentService,
  employeeService,
  getStoredRefreshToken,
  getStoredToken,
  persistStoredAuthSession,
  readStoredAuthSession,
  settingsService,
  stockService,
  supplierService,
} from "@/services";

const DEMO_STORAGE_KEY = "reagentflow_demo_db_v2";

interface DemoDatabaseState {
  chemicals: Chemical[];
  batches: Batch[];
  transactions: StockTransaction[];
  suppliers: Supplier[];
  employees: Employee[];
  auditLogs: AuditLogEntry[];
  documents: InventoryDocument[];
  settings: SystemSettings;
  alertState: InventoryAlert[];
}

function createEmptyDb(): DemoDatabaseState {
  return {
    chemicals: [],
    batches: [],
    transactions: [],
    suppliers: [],
    employees: [],
    auditLogs: [],
    documents: [],
    settings: INITIAL_SETTINGS,
    alertState: [],
  };
}

function createInitialDb(): DemoDatabaseState {
  if (!API_CONFIG.useMockData) {
    return createEmptyDb();
  }
  return {
    chemicals: INITIAL_CHEMICALS,
    batches: INITIAL_BATCHES,
    transactions: INITIAL_TRANSACTIONS,
    suppliers: INITIAL_SUPPLIERS,
    employees: INITIAL_EMPLOYEES,
    auditLogs: INITIAL_AUDIT_LOGS,
    documents: INITIAL_DOCUMENTS,
    settings: INITIAL_SETTINGS,
    alertState: [],
  };
}

interface InventoryContextValue {
  isHydrated: boolean;
  isMockMode: boolean;
  session: AuthSession | null;
  currentUser: AuthUser | null;
  permissions: RolePermissions;

  // Raw & enriched collections
  chemicals: ChemicalWithMetrics[];
  batches: BatchWithDetails[];
  transactions: StockTransactionWithDetails[];
  suppliers: SupplierWithMetrics[];
  employees: Employee[];
  auditLogs: AuditLogEntry[];
  documents: InventoryDocument[];
  settings: SystemSettings;
  alerts: InventoryAlert[];
  unreadAlertCount: number;

  // Auth operations
  login: (credentials: LoginCredentials) => Promise<AuthSession>;
  register: (credentials: RegisterCredentials) => Promise<RegistrationResult>;
  loginWithDemoRole: (role: UserRole) => Promise<AuthSession>;
  logout: () => void;

  // Chemical operations
  addChemical: (values: ChemicalFormValues) => Promise<Chemical>;
  updateChemical: (id: string, values: ChemicalFormValues) => Promise<void>;
  toggleArchiveChemical: (id: string) => Promise<void>;

  // Batch operations
  registerBatch: (values: BatchFormValues) => Promise<Batch>;
  toggleQuarantineBatch: (id: string, reason?: string) => Promise<void>;

  // Stock operations
  performStockIn: (payload: StockInPayload) => Promise<{ batch: Batch; transaction: StockTransaction }>;
  performStockOut: (payload: StockOutPayload) => Promise<StockTransaction[]>;
  submitStockAdjustment: (payload: StockAdjustmentPayload) => Promise<StockTransaction>;
  reviewStockAdjustment: (transactionId: string, decision: "Approved" | "Rejected", note?: string) => Promise<void>;

  // Supplier operations
  addSupplier: (values: SupplierFormValues) => Promise<Supplier>;
  updateSupplier: (id: string, values: SupplierFormValues) => Promise<void>;

  // Alert operations
  markAlertRead: (alertId: string) => Promise<void>;
  markAllAlertsRead: () => Promise<void>;
  acknowledgeAlert: (alertId: string) => Promise<void>;

  // Employee operations
  addEmployee: (values: EmployeeFormValues) => Employee;
  updateEmployee: (id: string, values: EmployeeFormValues) => Promise<void>;
  toggleEmployeeStatus: (id: string) => Promise<void>;
  updateEmployeeApproval: (
    id: string,
    approvalStatus: "APPROVED" | "REJECTED",
    rejectionReason?: string
  ) => Promise<void>;

  // Document operations
  uploadDocument: (values: DocumentUploadValues) => Promise<InventoryDocument>;
  deleteDocument: (id: string) => Promise<void>;

  // Settings & demo management
  updateSettings: (next: SystemSettings) => Promise<void>;
  resetDemoData: () => void;
}

const InventoryContext = createContext<InventoryContextValue | null>(null);

const emptySubscribe = () => () => {};

export function InventoryProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<DemoDatabaseState>(createInitialDb);
  const [session, setSession] = useState<AuthSession | null>(null);
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [storageLoaded, setStorageLoaded] = useState(false);
  const isHydrated = isClient && storageLoaded;

  // Hydrate persisted demo store (mock mode only) & auth session asynchronously on mount
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        if (API_CONFIG.useMockData) {
          const savedDb = window.localStorage.getItem(DEMO_STORAGE_KEY);
          if (savedDb) {
            const parsed = JSON.parse(savedDb) as Partial<DemoDatabaseState>;
            setDb((prev) => ({
              ...prev,
              ...parsed,
              settings: parsed.settings
                ? { ...INITIAL_SETTINGS, ...parsed.settings }
                : INITIAL_SETTINGS,
            }));
          }
        }
        const savedAuth = readStoredAuthSession<AuthSession>();
        if (savedAuth?.user && savedAuth?.accessToken) {
          setSession(savedAuth);
        }
      } catch {
        // Fallback safely to clean initial state
      } finally {
        setStorageLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Clear React session immediately if apiRequest invalidates storage after a failed refresh
  useEffect(() => {
    const handleCleared = () => setSession(null);
    window.addEventListener(AUTH_SESSION_CLEARED_EVENT, handleCleared);
    return () => window.removeEventListener(AUTH_SESSION_CLEARED_EVENT, handleCleared);
  }, []);

  const refreshLiveData = useCallback(async () => {
    if (API_CONFIG.useMockData || !session?.accessToken) return;
    const results = await Promise.allSettled([
      chemicalService.list(),
      batchService.list(),
      stockService.listTransactions(),
      supplierService.list(),
      employeeService.list(),
      auditService.list(),
      documentService.list(),
      settingsService.get(),
      alertService.list(),
    ]);
    const [chem, bat, tx, sup, emp, aud, doc, setRes, alrt] = results;
    setDb((prev) => ({
      chemicals: chem.status === "fulfilled" ? chem.value : prev.chemicals,
      batches: bat.status === "fulfilled" ? bat.value : prev.batches,
      transactions: tx.status === "fulfilled" ? tx.value : prev.transactions,
      suppliers: sup.status === "fulfilled" ? sup.value : prev.suppliers,
      employees: emp.status === "fulfilled" ? emp.value : prev.employees,
      auditLogs: aud.status === "fulfilled" ? aud.value : prev.auditLogs,
      documents: doc.status === "fulfilled" ? doc.value : prev.documents,
      settings:
        setRes.status === "fulfilled"
          ? { ...INITIAL_SETTINGS, ...setRes.value }
          : prev.settings,
      alertState: alrt.status === "fulfilled" ? alrt.value : prev.alertState,
    }));
  }, [session?.accessToken]);

  // Load live data from Django REST API when mock mode is disabled and user is authenticated
  useEffect(() => {
    if (API_CONFIG.useMockData || !isHydrated || !session?.accessToken) return;
    void refreshLiveData();
  }, [isHydrated, session?.accessToken, refreshLiveData]);

  useEffect(() => {
    if (!isHydrated || !API_CONFIG.useMockData) return;
    try {
      const serializableDb: DemoDatabaseState = {
        ...db,
        documents: db.documents.map((doc) => {
          const { objectUrl: _ephemeral, ...rest } = doc;
          void _ephemeral;
          return rest;
        }),
      };
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(serializableDb));
    } catch {
      // Ignore quota issues in demo storage
    }
  }, [db, isHydrated]);

  const currentUser = session?.user ?? null;
  const permissions = useMemo(
    () => getPermissionsForRole(currentUser?.role),
    [currentUser?.role]
  );

  const createAuditEntry = useCallback(
    (
      prev: DemoDatabaseState,
      action: AuditAction,
      module: AuditModule,
      affectedRecord: string,
      previousValue: string,
      updatedValue: string,
      affectedRecordId?: string,
      notes?: string,
      actorOverride?: AuthUser
    ): AuditLogEntry => {
      const actor = actorOverride ?? currentUser;
      const seq = prev.auditLogs.length + 1;
      const ym = getTodayIso().slice(2, 7).replace("-", "");
      return {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        activityId: `ACT-${ym}-${String(seq).padStart(3, "0")}`,
        employeeId: actor?.id ?? "system",
        employeeName: actor?.fullName ?? "System",
        employeeRole: actor?.role ?? "SYSTEM",
        action,
        module,
        affectedRecord,
        affectedRecordId,
        previousValue,
        updatedValue,
        timestamp: new Date().toISOString(),
        ipAddress: "10.24.14.22",
        notes,
      };
    },
    [currentUser]
  );

  const todayIso = isClient ? getTodayIso() : "";

  // Enriched collections (evaluated with runtime date only on client to keep SSR/prerender deterministic)
  const batches = useMemo(
    () =>
      todayIso
        ? enrichBatchesWithDetails(
            db.batches,
            db.chemicals,
            db.suppliers,
            db.settings.expiryThresholds,
            todayIso
          )
        : [],
    [db.batches, db.chemicals, db.suppliers, db.settings.expiryThresholds, todayIso]
  );

  const chemicals = useMemo(
    () => enrichChemicalsWithMetrics(db.chemicals, batches),
    [db.chemicals, batches]
  );

  const suppliers = useMemo(
    () => enrichSuppliersWithMetrics(db.suppliers, batches),
    [db.suppliers, batches]
  );

  const transactions = useMemo<StockTransactionWithDetails[]>(() => {
    const chemMap = new Map(db.chemicals.map((c) => [c.id, c]));
    const batchMap = new Map(db.batches.map((b) => [b.id, b]));
    const supMap = new Map(db.suppliers.map((s) => [s.id, s]));
    const empMap = new Map(db.employees.map((e) => [e.id, e]));

    return [...db.transactions]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((tx) => {
        const chem = chemMap.get(tx.chemicalId);
        const bat = batchMap.get(tx.batchId);
        const sup = tx.supplierId ? supMap.get(tx.supplierId) : undefined;
        const approver = tx.approvedById ? empMap.get(tx.approvedById) : undefined;
        return {
          ...tx,
          chemicalName: chem?.name ?? "Unknown Chemical",
          chemicalCode: chem?.code ?? "—",
          batchNumber: bat?.batchNumber ?? "—",
          supplierName: sup?.name,
          approvedByName: tx.approvedByName ?? approver?.fullName,
        };
      });
  }, [db.transactions, db.chemicals, db.batches, db.suppliers, db.employees]);

  const alerts = useMemo(
    () =>
      todayIso
        ? buildDeduplicatedAlerts(
            chemicals,
            batches,
            db.transactions,
            db.alertState,
            db.settings,
            todayIso
          )
        : [],
    [chemicals, batches, db.transactions, db.alertState, db.settings, todayIso]
  );

  const unreadAlertCount = useMemo(
    () => alerts.filter((a) => !a.isRead).length,
    [alerts]
  );

  // Auth methods
  const persistSession = (nextSession: AuthSession, remember: boolean) => {
    setSession(nextSession);
    persistStoredAuthSession(nextSession, remember);
  };

  const login = useCallback(
    async (credentials: LoginCredentials) => {
      const nextSession = await authService.login(credentials, db.employees);
      persistSession(nextSession, Boolean(credentials.rememberMe));
      setDb((prev) => ({
        ...prev,
        auditLogs: [
          createAuditEntry(
            prev,
            "LOGIN",
            "Auth",
            `${nextSession.user.fullName} (${nextSession.user.employeeId})`,
            "Signed Out",
            `Signed In as ${ROLE_LABELS[nextSession.user.role]}`,
            nextSession.user.id,
            "Interactive session started.",
            nextSession.user
          ),
          ...prev.auditLogs,
        ],
      }));
      return nextSession;
    },
    [db.employees, createAuditEntry]
  );

  const registerAccount = useCallback(
    async (credentials: RegisterCredentials) => {
      return authService.register(credentials);
    },
    []
  );

  const loginWithDemoRole = useCallback(
    async (role: UserRole) => {
      const nextSession = await authService.loginWithDemoRole(role, db.employees);
      persistSession(nextSession, true);
      setDb((prev) => ({
        ...prev,
        auditLogs: [
          createAuditEntry(
            prev,
            "LOGIN",
            "Auth",
            `${nextSession.user.fullName} (${nextSession.user.employeeId})`,
            "Signed Out",
            `Demo Session (${ROLE_LABELS[nextSession.user.role]})`,
            nextSession.user.id,
            "Demo role quick sign-in.",
            nextSession.user
          ),
          ...prev.auditLogs,
        ],
      }));
      return nextSession;
    },
    [db.employees, createAuditEntry]
  );

  const logout = useCallback(() => {
    const refresh = session?.refreshToken ?? getStoredRefreshToken() ?? undefined;
    const access = session?.accessToken ?? getStoredToken() ?? undefined;
    setSession(null);
    clearStoredAuthSession();
    if (!API_CONFIG.useMockData) {
      authService.logout(refresh, access).catch(() => {
        // Local session is already cleared; ignore backend/network errors
      });
    }
  }, [session?.refreshToken, session?.accessToken]);

  // Chemical methods
  const addChemical = useCallback(
    async (values: ChemicalFormValues): Promise<Chemical> => {
      if (!API_CONFIG.useMockData) {
        const created = await chemicalService.create(values);
        setDb((prev) => ({
          ...prev,
          chemicals: [created, ...prev.chemicals],
        }));
        void refreshLiveData();
        return created;
      }

      const now = new Date().toISOString();
      const created: Chemical = {
        ...values,
        id: `chem-${Date.now()}`,
        isArchived: false,
        createdAt: now,
        updatedAt: now,
      };
      setDb((prev) => ({
        ...prev,
        chemicals: [created, ...prev.chemicals],
        auditLogs: [
          createAuditEntry(
            prev,
            "CREATE",
            "Chemicals",
            `${created.name} (${created.code})`,
            "None",
            `Category: ${created.category}, Min: ${created.minStockLevel} ${created.unit}`,
            created.id
          ),
          ...prev.auditLogs,
        ],
      }));
      return created;
    },
    [createAuditEntry, refreshLiveData]
  );

  const updateChemical = useCallback(
    async (id: string, values: ChemicalFormValues) => {
      if (!API_CONFIG.useMockData) {
        const updated = await chemicalService.update(id, values);
        setDb((prev) => ({
          ...prev,
          chemicals: prev.chemicals.map((c) => (c.id === id ? updated : c)),
        }));
        void refreshLiveData();
        return;
      }

      setDb((prev) => {
        const existing = prev.chemicals.find((c) => c.id === id);
        if (!existing) return prev;
        const now = new Date().toISOString();
        return {
          ...prev,
          chemicals: prev.chemicals.map((c) =>
            c.id === id ? { ...c, ...values, updatedAt: now } : c
          ),
          auditLogs: [
            createAuditEntry(
              prev,
              "UPDATE",
              "Chemicals",
              `${values.name} (${values.code})`,
              `Min: ${existing.minStockLevel} ${existing.unit}, Category: ${existing.category}`,
              `Min: ${values.minStockLevel} ${values.unit}, Category: ${values.category}`,
              id
            ),
            ...prev.auditLogs,
          ],
        };
      });
    },
    [createAuditEntry, refreshLiveData]
  );

  const toggleArchiveChemical = useCallback(
    async (id: string) => {
      if (!API_CONFIG.useMockData) {
        const target = db.chemicals.find((c) => c.id === id);
        if (!target) return;
        const updated = await chemicalService.toggleArchive(id, !target.isArchived);
        setDb((prev) => ({
          ...prev,
          chemicals: prev.chemicals.map((c) => (c.id === id ? updated : c)),
        }));
        void refreshLiveData();
        return;
      }

      setDb((prev) => {
        const target = prev.chemicals.find((c) => c.id === id);
        if (!target) return prev;
        const nextArchived = !target.isArchived;
        return {
          ...prev,
          chemicals: prev.chemicals.map((c) =>
            c.id === id
              ? { ...c, isArchived: nextArchived, updatedAt: new Date().toISOString() }
              : c
          ),
          auditLogs: [
            createAuditEntry(
              prev,
              nextArchived ? "ARCHIVE" : "RESTORE",
              "Chemicals",
              `${target.name} (${target.code})`,
              `isArchived: ${target.isArchived}`,
              `isArchived: ${nextArchived}`,
              id
            ),
            ...prev.auditLogs,
          ],
        };
      });
    },
    [createAuditEntry, db.chemicals, refreshLiveData]
  );

  // Batch methods
  const registerBatch = useCallback(
    async (values: BatchFormValues): Promise<Batch> => {
      if (!API_CONFIG.useMockData) {
        const created = await batchService.create(values);
        setDb((prev) => ({
          ...prev,
          batches: [created, ...prev.batches],
        }));
        void refreshLiveData();
        return created;
      }
      const now = new Date().toISOString();
      const chemForUnit = db.chemicals.find((c) => c.id === values.chemicalId);
      const unit = chemForUnit?.unit ?? values.unit;
      const created: Batch = {
        ...values,
        unit,
        id: `bat-${Date.now()}`,
        availableQuantity: values.receivedQuantity,
        isQuarantined: false,
        createdAt: now,
        updatedAt: now,
      };

      setDb((prev) => {
        const chem = prev.chemicals.find((c) => c.id === values.chemicalId);
        const ym = values.receivedDate.slice(2, 7).replace("-", "");
        const txCode = `TXN-${ym}-${String(prev.transactions.length + 1).padStart(3, "0")}`;
        const initialTx: StockTransaction = {
          id: `tx-${Date.now()}`,
          transactionCode: txCode,
          type: "STOCK_IN",
          chemicalId: values.chemicalId,
          batchId: created.id,
          quantityDelta: values.receivedQuantity,
          quantityBefore: 0,
          quantityAfter: values.receivedQuantity,
          unit,
          supplierId: values.supplierId,
          referenceNumber: values.invoiceReference || "BATCH-REG",
          approvalStatus: "Approved",
          performedById: currentUser?.id ?? "emp-3",
          performedByName: currentUser?.fullName ?? "QC Staff",
          remarks: values.remarks || "Initial batch registration receipt.",
          transactionDate: values.receivedDate,
          createdAt: now,
        };

        const batchAlert: InventoryAlert = {
          id: `alrt-new-${created.id}`,
          dedupeKey: `new-batch-${created.id}`,
          category: "OPERATIONAL",
          type: "NEW_BATCH_RECEIVED",
          severity: "Info",
          title: `New Batch Registered: ${created.batchNumber}`,
          message: `${values.receivedQuantity} ${values.unit} of ${chem?.name ?? "Chemical"} logged into ${values.storageLocation}.`,
          chemicalId: values.chemicalId,
          chemicalName: chem?.name,
          batchId: created.id,
          batchNumber: created.batchNumber,
          actionHref: `/batches/${created.id}`,
          createdAt: values.receivedDate,
          isRead: false,
          isAcknowledged: false,
        };

        return {
          ...prev,
          batches: [created, ...prev.batches],
          transactions: [initialTx, ...prev.transactions],
          alertState: [batchAlert, ...prev.alertState],
          auditLogs: [
            createAuditEntry(
              prev,
              "CREATE",
              "Batches",
              `Batch ${created.batchNumber} (${chem?.name ?? created.chemicalId})`,
              "None",
              `Qty: ${created.receivedQuantity} ${created.unit}, Exp: ${created.expiryDate}`,
              created.id
            ),
            ...prev.auditLogs,
          ],
        };
      });

      return created;
    },
    [createAuditEntry, currentUser, db.chemicals, refreshLiveData]
  );

  const toggleQuarantineBatch = useCallback(
    async (id: string, reason?: string) => {
      if (!API_CONFIG.useMockData) {
        const target = db.batches.find((b) => b.id === id);
        if (!target) return;
        const updated = await batchService.toggleQuarantine(
          id,
          !target.isQuarantined,
          reason
        );
        setDb((prev) => ({
          ...prev,
          batches: prev.batches.map((b) => (b.id === id ? updated : b)),
        }));
        void refreshLiveData();
        return;
      }
      setDb((prev) => {
        const target = prev.batches.find((b) => b.id === id);
        if (!target) return prev;
        const nextQuarantined = !target.isQuarantined;
        const chem = prev.chemicals.find((c) => c.id === target.chemicalId);
        return {
          ...prev,
          batches: prev.batches.map((b) =>
            b.id === id
              ? {
                  ...b,
                  isQuarantined: nextQuarantined,
                  quarantineReason: nextQuarantined
                    ? reason || "Placed on QC Quarantine Hold."
                    : undefined,
                  updatedAt: new Date().toISOString(),
                }
              : b
          ),
          auditLogs: [
            createAuditEntry(
              prev,
              nextQuarantined ? "QUARANTINE" : "RELEASE_QUARANTINE",
              "Batches",
              `Batch ${target.batchNumber} (${chem?.name ?? ""})`,
              `isQuarantined: ${target.isQuarantined}`,
              `isQuarantined: ${nextQuarantined}`,
              id,
              reason
            ),
            ...prev.auditLogs,
          ],
        };
      });
    },
    [createAuditEntry, db.batches, refreshLiveData]
  );

  // Stock operations
  const performStockIn = useCallback(
    async (payload: StockInPayload) => {
      if (!API_CONFIG.useMockData) {
        const res = await stockService.submitStockIn(payload);
        await refreshLiveData();
        return {
          batch: res.batch as Batch,
          transaction: res.transaction,
        };
      }
      const now = new Date().toISOString();
      const chem = db.chemicals.find((c) => c.id === payload.chemicalId);
      const unit = chem?.unit ?? "L";
      let beforeQty = 0;
      let resultBatch: Batch;

      if (payload.mode === "existing_batch" && payload.batchId) {
        const existing = db.batches.find((b) => b.id === payload.batchId);
        if (!existing) throw new Error("Selected batch not found.");
        beforeQty = existing.availableQuantity;
        resultBatch = {
          ...existing,
          receivedQuantity: Number((existing.receivedQuantity + payload.quantity).toFixed(2)),
          availableQuantity: Number((existing.availableQuantity + payload.quantity).toFixed(2)),
          updatedAt: now,
        };
      } else if (payload.mode === "new_batch" && payload.newBatch) {
        resultBatch = {
          id: `bat-${Date.now()}`,
          batchNumber: payload.newBatch.batchNumber,
          chemicalId: payload.chemicalId,
          supplierId: payload.supplierId,
          receivedQuantity: payload.quantity,
          availableQuantity: payload.quantity,
          unit,
          manufacturingDate: payload.newBatch.manufacturingDate,
          receivedDate: payload.receivedDate,
          expiryDate: payload.newBatch.expiryDate,
          storageLocation: payload.newBatch.storageLocation,
          isQuarantined: false,
          invoiceReference: payload.referenceNumber,
          remarks: payload.remarks,
          createdAt: now,
          updatedAt: now,
        };
      } else {
        throw new Error("Invalid Stock-In batch parameters.");
      }

      const ym = payload.receivedDate.slice(2, 7).replace("-", "");
      const txCode = `TXN-${ym}-${String(db.transactions.length + 1).padStart(3, "0")}`;
      const resultTx: StockTransaction = {
        id: `tx-${Date.now()}`,
        transactionCode: txCode,
        type: "STOCK_IN",
        chemicalId: payload.chemicalId,
        batchId: resultBatch.id,
        quantityDelta: payload.quantity,
        quantityBefore: beforeQty,
        quantityAfter: resultBatch.availableQuantity,
        unit,
        supplierId: payload.supplierId,
        referenceNumber: payload.referenceNumber,
        approvalStatus: "Approved",
        performedById: currentUser?.id ?? "emp-3",
        performedByName: currentUser?.fullName ?? "QC Staff",
        remarks: payload.remarks,
        transactionDate: payload.receivedDate,
        createdAt: now,
      };

      const batchAlert: InventoryAlert = {
        id: `alrt-stockin-${resultTx.id}`,
        dedupeKey: `new-batch-${resultBatch.id}-${resultTx.id}`,
        category: "OPERATIONAL",
        type: "NEW_BATCH_RECEIVED",
        severity: "Info",
        title: `Stock-In Logged: ${resultBatch.batchNumber}`,
        message: `+${payload.quantity} ${unit} of ${chem?.name ?? "Chemical"} received (Ref: ${payload.referenceNumber}).`,
        chemicalId: payload.chemicalId,
        chemicalName: chem?.name,
        batchId: resultBatch.id,
        batchNumber: resultBatch.batchNumber,
        actionHref: `/batches/${resultBatch.id}`,
        createdAt: payload.receivedDate,
        isRead: false,
        isAcknowledged: false,
      };

      setDb((prev) => {
        const nextBatches =
          payload.mode === "existing_batch"
            ? prev.batches.map((b) => (b.id === resultBatch.id ? resultBatch : b))
            : [resultBatch, ...prev.batches];

        return {
          ...prev,
          batches: nextBatches,
          transactions: [resultTx, ...prev.transactions],
          alertState: [batchAlert, ...prev.alertState],
          auditLogs: [
            createAuditEntry(
              prev,
              "STOCK_IN",
              "Stock",
              `Batch ${resultBatch.batchNumber} (${chem?.name ?? ""})`,
              `${beforeQty} ${unit}`,
              `${resultBatch.availableQuantity} ${unit} (+${payload.quantity} ${unit})`,
              resultBatch.id,
              `Ref: ${payload.referenceNumber}`
            ),
            ...prev.auditLogs,
          ],
        };
      });

      return { batch: resultBatch, transaction: resultTx };
    },
    [createAuditEntry, currentUser, db.batches, db.chemicals, db.transactions.length, refreshLiveData]
  );

  const performStockOut = useCallback(
    async (payload: StockOutPayload) => {
      if (!API_CONFIG.useMockData) {
        const created = await stockService.submitStockOut(payload);
        await refreshLiveData();
        return created;
      }
      const now = new Date().toISOString();
      const refToday = getTodayIso();
      const chem = db.chemicals.find((c) => c.id === payload.chemicalId);
      const unit = chem?.unit ?? "L";
      const enriched = enrichBatchesWithDetails(
        db.batches,
        db.chemicals,
        db.suppliers,
        db.settings.expiryThresholds,
        refToday
      );

      const batchUpdates = new Map<string, number>();
      const createdTxs: StockTransaction[] = [];
      const auditMeta: { batchNumber: string; beforeQty: number; afterQty: number; qty: number; batchId: string }[] = [];
      const ym = refToday.slice(2, 7).replace("-", "");
      let seqOffset = 0;

      for (const alloc of payload.allocations) {
        if (alloc.quantity <= 0) continue;
        const targetMeta = enriched.find((b) => b.id === alloc.batchId);
        if (!targetMeta) throw new Error("Selected batch not found.");
        if (!targetMeta.isEligibleForIssue) {
          throw new Error(
            `Batch ${targetMeta.batchNumber} is ${targetMeta.status} and cannot be issued.`
          );
        }
        if (alloc.quantity > targetMeta.availableQuantity) {
          throw new Error(
            `Cannot issue ${alloc.quantity} ${unit} from batch ${targetMeta.batchNumber}; only ${targetMeta.availableQuantity} ${unit} available.`
          );
        }

        const beforeQty = targetMeta.availableQuantity;
        const afterQty = Number((beforeQty - alloc.quantity).toFixed(2));
        batchUpdates.set(alloc.batchId, afterQty);

        seqOffset += 1;
        const tx: StockTransaction = {
          id: `tx-${Date.now()}-${seqOffset}`,
          transactionCode: `TXN-${ym}-${String(db.transactions.length + seqOffset).padStart(3, "0")}`,
          type: "STOCK_OUT",
          chemicalId: payload.chemicalId,
          batchId: alloc.batchId,
          quantityDelta: -alloc.quantity,
          quantityBefore: beforeQty,
          quantityAfter: afterQty,
          unit,
          usagePurpose: payload.usagePurpose,
          departmentOrLocation: payload.departmentOrLocation,
          issuedTo: payload.issuedTo,
          approvalStatus: "Approved",
          performedById: currentUser?.id ?? "emp-3",
          performedByName: currentUser?.fullName ?? "QC Staff",
          remarks: payload.remarks,
          transactionDate: refToday,
          createdAt: now,
        };
        createdTxs.push(tx);
        auditMeta.push({
          batchNumber: targetMeta.batchNumber,
          beforeQty,
          afterQty,
          qty: alloc.quantity,
          batchId: alloc.batchId,
        });
      }

      setDb((prev) => ({
        ...prev,
        batches: prev.batches.map((b) =>
          batchUpdates.has(b.id)
            ? { ...b, availableQuantity: batchUpdates.get(b.id)!, updatedAt: now }
            : b
        ),
        transactions: [...createdTxs, ...prev.transactions],
        auditLogs: [
          ...auditMeta.map((m) =>
            createAuditEntry(
              prev,
              "STOCK_OUT",
              "Stock",
              `Batch ${m.batchNumber} (${chem?.name ?? ""})`,
              `${m.beforeQty} ${unit}`,
              `${m.afterQty} ${unit} (-${m.qty} ${unit})`,
              m.batchId,
              `Issued to ${payload.issuedTo} (${payload.departmentOrLocation})`
            )
          ),
          ...prev.auditLogs,
        ],
      }));

      return createdTxs;
    },
    [createAuditEntry, currentUser, db.batches, db.chemicals, db.settings.expiryThresholds, db.suppliers, db.transactions.length, refreshLiveData]
  );

  const submitStockAdjustment = useCallback(
    async (payload: StockAdjustmentPayload) => {
      if (!API_CONFIG.useMockData) {
        const created = await stockService.submitAdjustment(payload);
        await refreshLiveData();
        return created;
      }
      const now = new Date().toISOString();
      const refToday = getTodayIso();
      const batch = db.batches.find((b) => b.id === payload.batchId);
      if (!batch) throw new Error("Selected batch not found.");
      if (payload.adjustedQuantity < 0) {
        throw new Error("Negative stock is strictly prohibited.");
      }

      const chem = db.chemicals.find((c) => c.id === batch.chemicalId);
      const canAutoApprove =
        currentUser?.role === "ADMIN" || currentUser?.role === "QC_MANAGER";
      const delta = Number((payload.adjustedQuantity - batch.availableQuantity).toFixed(2));
      const ym = refToday.slice(2, 7).replace("-", "");
      const txCode = `TXN-${ym}-${String(db.transactions.length + 1).padStart(3, "0")}`;

      const createdTx: StockTransaction = {
        id: `tx-${Date.now()}`,
        transactionCode: txCode,
        type: "ADJUSTMENT",
        chemicalId: batch.chemicalId,
        batchId: batch.id,
        quantityDelta: delta,
        quantityBefore: batch.availableQuantity,
        quantityAfter: payload.adjustedQuantity,
        unit: batch.unit,
        adjustmentReason: payload.reason,
        approvalStatus: canAutoApprove ? "Approved" : "Pending Approval",
        approvedById: canAutoApprove ? currentUser?.id : undefined,
        approvedByName: canAutoApprove ? currentUser?.fullName : undefined,
        approvedAt: canAutoApprove ? now : undefined,
        performedById: currentUser?.id ?? "emp-3",
        performedByName: currentUser?.fullName ?? "QC Staff",
        remarks: payload.remarks,
        transactionDate: refToday,
        createdAt: now,
      };

      setDb((prev) => ({
        ...prev,
        batches: canAutoApprove
          ? prev.batches.map((b) =>
              b.id === batch.id
                ? { ...b, availableQuantity: payload.adjustedQuantity, updatedAt: now }
                : b
            )
          : prev.batches,
        transactions: [createdTx, ...prev.transactions],
        auditLogs: [
          createAuditEntry(
            prev,
            canAutoApprove ? "ADJUSTMENT_APPROVE" : "ADJUSTMENT_REQUEST",
            "Stock",
            `Batch ${batch.batchNumber} (${chem?.name ?? ""})`,
            `${batch.availableQuantity} ${batch.unit}`,
            `${payload.adjustedQuantity} ${batch.unit} (${createdTx.approvalStatus})`,
            batch.id,
            payload.reason
          ),
          ...prev.auditLogs,
        ],
      }));

      return createdTx;
    },
    [createAuditEntry, currentUser, db.batches, db.chemicals, db.transactions.length, refreshLiveData]
  );

  const reviewStockAdjustment = useCallback(
    async (transactionId: string, decision: "Approved" | "Rejected", note?: string) => {
      if (!API_CONFIG.useMockData) {
        await stockService.reviewAdjustment(transactionId, decision, note);
        await refreshLiveData();
        return;
      }
      const now = new Date().toISOString();
      setDb((prev) => {
        const tx = prev.transactions.find((t) => t.id === transactionId);
        if (!tx || tx.type !== "ADJUSTMENT" || tx.approvalStatus !== "Pending Approval") {
          return prev;
        }
        const batch = prev.batches.find((b) => b.id === tx.batchId);
        if (!batch) return prev;
        const chem = prev.chemicals.find((c) => c.id === tx.chemicalId);

        const nextBatches =
          decision === "Approved"
            ? prev.batches.map((b) =>
                b.id === batch.id
                  ? { ...b, availableQuantity: Math.max(0, tx.quantityAfter), updatedAt: now }
                  : b
              )
            : prev.batches;

        const nextTransactions = prev.transactions.map((t) =>
          t.id === transactionId
            ? {
                ...t,
                approvalStatus: decision,
                approvedById: currentUser?.id,
                approvedByName: currentUser?.fullName,
                approvedAt: now,
                remarks: note ? `${t.remarks ?? ""} | Review: ${note}`.trim() : t.remarks,
              }
            : t
        );

        return {
          ...prev,
          batches: nextBatches,
          transactions: nextTransactions,
          auditLogs: [
            createAuditEntry(
              prev,
              decision === "Approved" ? "ADJUSTMENT_APPROVE" : "ADJUSTMENT_REJECT",
              "Stock",
              `Batch ${batch.batchNumber} (${chem?.name ?? ""})`,
              `${batch.availableQuantity} ${batch.unit} (Pending)`,
              decision === "Approved"
                ? `${tx.quantityAfter} ${tx.unit} (Approved)`
                : `${batch.availableQuantity} ${batch.unit} (Rejected)`,
              batch.id,
              note
            ),
            ...prev.auditLogs,
          ],
        };
      });
    },
    [createAuditEntry, currentUser, refreshLiveData]
  );

  // Supplier methods
  const addSupplier = useCallback(
    async (values: SupplierFormValues): Promise<Supplier> => {
      if (!API_CONFIG.useMockData) {
        const created = await supplierService.create(values);
        setDb((prev) => ({
          ...prev,
          suppliers: [created, ...prev.suppliers],
        }));
        void refreshLiveData();
        return created;
      }
      const now = new Date().toISOString();
      const created: Supplier = {
        ...values,
        id: `sup-${Date.now()}`,
        createdAt: now,
        updatedAt: now,
      };
      setDb((prev) => ({
        ...prev,
        suppliers: [created, ...prev.suppliers],
        auditLogs: [
          createAuditEntry(
            prev,
            "CREATE",
            "Suppliers",
            `${created.name} (${created.code})`,
            "None",
            `Status: ${created.status}`,
            created.id
          ),
          ...prev.auditLogs,
        ],
      }));
      return created;
    },
    [createAuditEntry, refreshLiveData]
  );

  const updateSupplier = useCallback(
    async (id: string, values: SupplierFormValues) => {
      if (!API_CONFIG.useMockData) {
        const updated = await supplierService.update(id, values);
        setDb((prev) => ({
          ...prev,
          suppliers: prev.suppliers.map((s) => (s.id === id ? updated : s)),
        }));
        void refreshLiveData();
        return;
      }
      setDb((prev) => {
        const existing = prev.suppliers.find((s) => s.id === id);
        if (!existing) return prev;
        return {
          ...prev,
          suppliers: prev.suppliers.map((s) =>
            s.id === id ? { ...s, ...values, updatedAt: new Date().toISOString() } : s
          ),
          auditLogs: [
            createAuditEntry(
              prev,
              existing.status !== values.status ? "STATUS_CHANGE" : "UPDATE",
              "Suppliers",
              `${values.name} (${values.code})`,
              `Status: ${existing.status}`,
              `Status: ${values.status}`,
              id
            ),
            ...prev.auditLogs,
          ],
        };
      });
    },
    [createAuditEntry, refreshLiveData]
  );

  // Alert methods
  const upsertAlertState = useCallback(
    (prev: DemoDatabaseState, target: InventoryAlert, patch: Partial<InventoryAlert>) => {
      const exists = prev.alertState.some((a) => a.dedupeKey === target.dedupeKey);
      if (exists) {
        return prev.alertState.map((a) =>
          a.dedupeKey === target.dedupeKey ? { ...a, ...patch } : a
        );
      }
      return [{ ...target, ...patch }, ...prev.alertState];
    },
    []
  );

  const markAlertRead = useCallback(
    async (alertId: string) => {
      const target = alerts.find((a) => a.id === alertId);
      if (!target) return;
      if (!API_CONFIG.useMockData && !alertId.startsWith("alrt-")) {
        const updated = await alertService.markRead(alertId);
        setDb((prev) => ({
          ...prev,
          alertState: upsertAlertState(prev, updated, { isRead: true }),
        }));
        return;
      }
      setDb((prev) => ({
        ...prev,
        alertState: upsertAlertState(prev, target, { isRead: true }),
      }));
    },
    [alerts, upsertAlertState]
  );

  const markAllAlertsRead = useCallback(async () => {
    if (!API_CONFIG.useMockData) {
      await alertService.markAllRead();
    }
    setDb((prev) => {
      const merged = new Map(prev.alertState.map((a) => [a.dedupeKey, a]));
      for (const a of alerts) {
        merged.set(a.dedupeKey, { ...a, isRead: true });
      }
      return { ...prev, alertState: Array.from(merged.values()) };
    });
  }, [alerts]);

  const acknowledgeAlert = useCallback(
    async (alertId: string) => {
      const target = alerts.find((a) => a.id === alertId);
      if (!target) return;
      if (!API_CONFIG.useMockData && !alertId.startsWith("alrt-")) {
        const updated = await alertService.acknowledge(alertId);
        setDb((prev) => ({
          ...prev,
          alertState: upsertAlertState(prev, updated, {
            isRead: true,
            isAcknowledged: true,
            acknowledgedByName: updated.acknowledgedByName,
            acknowledgedAt: updated.acknowledgedAt,
          }),
        }));
        void refreshLiveData();
        return;
      }
      const now = new Date().toISOString();
      setDb((prev) => ({
        ...prev,
        alertState: upsertAlertState(prev, target, {
          isRead: true,
          isAcknowledged: true,
          acknowledgedByName: currentUser?.fullName ?? "QC Manager",
          acknowledgedAt: now,
        }),
        auditLogs: [
          createAuditEntry(
            prev,
            "ACKNOWLEDGE",
            "Alerts",
            target.title,
            "Unacknowledged",
            `Acknowledged by ${currentUser?.fullName ?? "QC Manager"}`,
            target.id
          ),
          ...prev.auditLogs,
        ],
      }));
    },
    [alerts, createAuditEntry, currentUser, refreshLiveData, upsertAlertState]
  );

  // Employee methods
  const addEmployee = useCallback(
    (values: EmployeeFormValues): Employee => {
      const created: Employee = {
        ...values,
        id: `emp-${Date.now()}`,
        joinedDate: getTodayIso(),
        lastActiveAt: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        employees: [created, ...prev.employees],
        auditLogs: [
          createAuditEntry(
            prev,
            "CREATE",
            "Employees",
            `${created.fullName} (${created.employeeId})`,
            "None",
            `Role: ${ROLE_LABELS[created.role]}, Status: ${created.status}`,
            created.id
          ),
          ...prev.auditLogs,
        ],
      }));
      return created;
    },
    [createAuditEntry, refreshLiveData]
  );

  const updateEmployee = useCallback(
    async (id: string, values: EmployeeFormValues) => {
      if (!API_CONFIG.useMockData) {
        const existing = db.employees.find((e) => e.id === id);
        let updated = existing;
        if (!existing || existing.role !== values.role) {
          updated = await employeeService.updateRole(id, values.role);
        }
        if (existing && existing.status !== values.status) {
          updated = await employeeService.updateStatus(id, values.status === "Active");
        }
        if (updated) {
          setDb((prev) => ({
            ...prev,
            employees: prev.employees.map((e) => (e.id === id ? updated! : e)),
          }));
        }
        return;
      }

      setDb((prev) => {
        const existing = prev.employees.find((e) => e.id === id);
        if (!existing) return prev;
        const roleChanged = existing.role !== values.role;
        return {
          ...prev,
          employees: prev.employees.map((e) => (e.id === id ? { ...e, ...values } : e)),
          auditLogs: [
            createAuditEntry(
              prev,
              roleChanged ? "ROLE_CHANGE" : "UPDATE",
              "Employees",
              `${values.fullName} (${values.employeeId})`,
              `Role: ${ROLE_LABELS[existing.role]}, Status: ${existing.status}`,
              `Role: ${ROLE_LABELS[values.role]}, Status: ${values.status}`,
              id
            ),
            ...prev.auditLogs,
          ],
        };
      });
    },
    [createAuditEntry, db.employees]
  );

  const toggleEmployeeStatus = useCallback(
    async (id: string) => {
      if (!API_CONFIG.useMockData) {
        const existing = db.employees.find((e) => e.id === id);
        if (!existing) return;
        const nextActive = existing.status !== "Active";
        const updated = await employeeService.updateStatus(id, nextActive);
        setDb((prev) => ({
          ...prev,
          employees: prev.employees.map((e) => (e.id === id ? updated : e)),
        }));
        return;
      }

      setDb((prev) => {
        const existing = prev.employees.find((e) => e.id === id);
        if (!existing) return prev;
        const nextStatus = existing.status === "Active" ? "Inactive" : "Active";
        return {
          ...prev,
          employees: prev.employees.map((e) =>
            e.id === id ? { ...e, status: nextStatus } : e
          ),
          auditLogs: [
            createAuditEntry(
              prev,
              "STATUS_CHANGE",
              "Employees",
              `${existing.fullName} (${existing.employeeId})`,
              `Status: ${existing.status}`,
              `Status: ${nextStatus}`,
              id
            ),
            ...prev.auditLogs,
          ],
        };
      });
    },
    [createAuditEntry, db.employees]
  );

  const updateEmployeeApproval = useCallback(
    async (
      id: string,
      approvalStatus: "APPROVED" | "REJECTED",
      rejectionReason?: string
    ) => {
      if (API_CONFIG.useMockData) {
        throw new Error("Employee approval is available only with the Django backend.");
      }
      const updated = await employeeService.updateApproval(
        id,
        approvalStatus,
        rejectionReason
      );
      setDb((prev) => ({
        ...prev,
        employees: prev.employees.map((employee) =>
          employee.id === id ? updated : employee
        ),
      }));
    },
    []
  );

  // Document methods
  const uploadDocument = useCallback(
    async (values: DocumentUploadValues): Promise<InventoryDocument> => {
      if (!API_CONFIG.useMockData) {
        const created = await documentService.upload(values);
        setDb((prev) => ({
          ...prev,
          documents: [created, ...prev.documents],
        }));
        void refreshLiveData();
        return created;
      }
      const chem = db.chemicals.find((c) => c.id === values.chemicalId);
      const bat = db.batches.find((b) => b.id === values.batchId);
      const sup = db.suppliers.find((s) => s.id === values.supplierId);
      const { file: _file, ...docFields } = values;
      void _file;
      const created: InventoryDocument = {
        ...docFields,
        id: `doc-${Date.now()}`,
        storageMode: API_CONFIG.useMockData ? "demo-preview" : "backend",
        chemicalName: chem?.name,
        batchNumber: bat?.batchNumber,
        supplierName: sup?.name,
        uploadedById: currentUser?.id ?? "emp-2",
        uploadedByName: currentUser?.fullName ?? "QC User",
        uploadDate: getTodayIso(),
      };
      setDb((prev) => ({
        ...prev,
        documents: [created, ...prev.documents],
        auditLogs: [
          createAuditEntry(
            prev,
            "UPLOAD",
            "Documents",
            created.name,
            "None",
            `Category: ${created.category}`,
            created.id
          ),
          ...prev.auditLogs,
        ],
      }));
      return created;
    },
    [createAuditEntry, currentUser, db.batches, db.chemicals, db.suppliers, refreshLiveData]
  );

  const deleteDocument = useCallback(
    async (id: string) => {
      if (!API_CONFIG.useMockData) {
        await documentService.remove(id);
        setDb((prev) => ({
          ...prev,
          documents: prev.documents.filter((d) => d.id !== id),
        }));
        void refreshLiveData();
        return;
      }
      setDb((prev) => {
        const existing = prev.documents.find((d) => d.id === id);
        if (!existing) return prev;
        return {
          ...prev,
          documents: prev.documents.filter((d) => d.id !== id),
          auditLogs: [
            createAuditEntry(
              prev,
              "DELETE",
              "Documents",
              existing.name,
              `Category: ${existing.category}`,
              "Removed from document repository",
              id
            ),
            ...prev.auditLogs,
          ],
        };
      });
    },
    [createAuditEntry, refreshLiveData]
  );

  // Settings
  const updateSettings = useCallback(
    async (next: SystemSettings) => {
      if (!API_CONFIG.useMockData) {
        const saved = await settingsService.update(next);
        setDb((prev) => ({
          ...prev,
          settings: saved,
        }));
        void refreshLiveData();
        return;
      }
      setDb((prev) => ({
        ...prev,
        settings: next,
        auditLogs: [
          createAuditEntry(
            prev,
            "UPDATE",
            "Settings",
            "System Configuration",
            `Thresholds: ${prev.settings.expiryThresholds.advisoryDays}/${prev.settings.expiryThresholds.warningDays}/${prev.settings.expiryThresholds.criticalDays}d`,
            `Thresholds: ${next.expiryThresholds.advisoryDays}/${next.expiryThresholds.warningDays}/${next.expiryThresholds.criticalDays}d`,
            "settings"
          ),
          ...prev.auditLogs,
        ],
      }));
    },
    [createAuditEntry, refreshLiveData]
  );

  const resetDemoData = useCallback(() => {
    if (!API_CONFIG.useMockData) return;
    const fresh = createInitialDb();
    setDb(fresh);
    try {
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // Ignore
    }
  }, []);

  const value: InventoryContextValue = {
    isHydrated,
    isMockMode: API_CONFIG.useMockData,
    session,
    currentUser,
    permissions,
    chemicals,
    batches,
    transactions,
    suppliers,
    employees: db.employees,
    auditLogs: db.auditLogs,
    documents: db.documents,
    settings: db.settings,
    alerts,
    unreadAlertCount,
    login,
    register: registerAccount,
    loginWithDemoRole,
    logout,
    addChemical,
    updateChemical,
    toggleArchiveChemical,
    registerBatch,
    toggleQuarantineBatch,
    performStockIn,
    performStockOut,
    submitStockAdjustment,
    reviewStockAdjustment,
    addSupplier,
    updateSupplier,
    markAlertRead,
    markAllAlertsRead,
    acknowledgeAlert,
    addEmployee,
    updateEmployee,
    toggleEmployeeStatus,
    updateEmployeeApproval,
    uploadDocument,
    deleteDocument,
    updateSettings,
    resetDemoData,
  };

  return (
    <InventoryContext.Provider value={value}>{children}</InventoryContext.Provider>
  );
}

export function useInventory() {
  const ctx = useContext(InventoryContext);
  if (!ctx) throw new Error("useInventory must be used within InventoryProvider");
  return ctx;
}
