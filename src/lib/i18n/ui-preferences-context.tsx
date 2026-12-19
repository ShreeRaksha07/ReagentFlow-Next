"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";

const UI_PREFERENCES_STORAGE_KEY = "reagentflow_ui_preferences";
const UI_PREFERENCES_CHANGE_EVENT = "reagentflow-ui-preferences-change";

interface UIPreferences {
  compactTables: boolean;
  highContrast: boolean;
}

interface UIPreferencesContextValue extends UIPreferences {
  setCompactTables: (value: boolean) => void;
  setHighContrast: (value: boolean) => void;
  resetPreferences: () => void;
}

const DEFAULT_PREFERENCES: UIPreferences = {
  compactTables: false,
  highContrast: false,
};

const UIPreferencesContext = createContext<UIPreferencesContextValue | null>(null);

function readPreferences(serialized: string): UIPreferences {
  try {
    const saved = JSON.parse(serialized) as Partial<UIPreferences>;
    return {
      compactTables: Boolean(saved.compactTables),
      highContrast: Boolean(saved.highContrast),
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function subscribeToPreferences(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(UI_PREFERENCES_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(UI_PREFERENCES_CHANGE_EVENT, onStoreChange);
  };
}

function getPreferencesSnapshot(): string {
  return window.localStorage.getItem(UI_PREFERENCES_STORAGE_KEY) ?? "{}";
}

function getServerPreferencesSnapshot(): string {
  return "{}";
}

function writePreferences(preferences: UIPreferences) {
  window.localStorage.setItem(
    UI_PREFERENCES_STORAGE_KEY,
    JSON.stringify(preferences)
  );
  window.dispatchEvent(new Event(UI_PREFERENCES_CHANGE_EVENT));
}

export function UIPreferencesProvider({ children }: { children: React.ReactNode }) {
  const serializedPreferences = useSyncExternalStore(
    subscribeToPreferences,
    getPreferencesSnapshot,
    getServerPreferencesSnapshot
  );
  const preferences = useMemo(
    () => readPreferences(serializedPreferences),
    [serializedPreferences]
  );

  useEffect(() => {
    document.documentElement.dataset.compactTables = String(preferences.compactTables);
    document.documentElement.dataset.highContrast = String(preferences.highContrast);
  }, [preferences]);

  const value = useMemo<UIPreferencesContextValue>(
    () => ({
      ...preferences,
      setCompactTables: (compactTables) =>
        writePreferences({ ...preferences, compactTables }),
      setHighContrast: (highContrast) =>
        writePreferences({ ...preferences, highContrast }),
      resetPreferences: () => writePreferences(DEFAULT_PREFERENCES),
    }),
    [preferences]
  );

  return (
    <UIPreferencesContext.Provider value={value}>
      {children}
    </UIPreferencesContext.Provider>
  );
}

export function useUIPreferences() {
  const context = useContext(UIPreferencesContext);
  if (!context) {
    throw new Error("useUIPreferences must be used within UIPreferencesProvider");
  }
  return context;
}
