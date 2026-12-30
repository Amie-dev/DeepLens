import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getThemeColors, type ThemeColors, type ThemeMode } from '@/theme/colors';
import { getPreference, setPreference } from '@/db/queries';
import { DEFAULT_EXTREME_MODEL_ID, DEFAULT_MODEL_ID } from '@/ai/models';
import { getApiKey } from '@/security/keys';

interface AppContextValue {
  themeMode: ThemeMode;
  colors: ThemeColors;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  defaultModel: string;
  setDefaultModel: (model: string) => Promise<void>;
  extremeModel: string;
  setExtremeModel: (model: string) => Promise<void>;
  hasOpenRouterKey: boolean;
  hasSearchKey: boolean;
  refreshKeyStatus: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>('dark');
  const [defaultModel, setDefaultModelState] = useState<string>(DEFAULT_MODEL_ID);
  const [extremeModel, setExtremeModelState] = useState<string>(DEFAULT_EXTREME_MODEL_ID);
  const [hasOpenRouterKey, setHasOpenRouterKey] = useState(false);
  const [hasSearchKey, setHasSearchKey] = useState(false);

  const refreshKeyStatus = useCallback(async () => {
    const [or, fc, exa, tav] = await Promise.all([
      getApiKey('openrouter'),
      getApiKey('firecrawl'),
      getApiKey('exa'),
      getApiKey('tavily'),
    ]);
    setHasOpenRouterKey(Boolean(or));
    setHasSearchKey(Boolean(fc || exa || tav));
  }, []);

  useEffect(() => {
    (async () => {
      const [tm, dm, em] = await Promise.all([
        getPreference<ThemeMode>('theme_mode', 'dark'),
        getPreference<string>('default_model', DEFAULT_MODEL_ID),
        getPreference<string>('extreme_model', DEFAULT_EXTREME_MODEL_ID),
      ]);
      setThemeModeState(tm);
      setDefaultModelState(dm);
      setExtremeModelState(em);
      await refreshKeyStatus();
    })().catch(() => {});
  }, [refreshKeyStatus]);

  const setThemeMode = useCallback(async (mode: ThemeMode) => {
    setThemeModeState(mode);
    await setPreference('theme_mode', mode);
  }, []);

  const setDefaultModel = useCallback(async (model: string) => {
    setDefaultModelState(model);
    await setPreference('default_model', model);
  }, []);

  const setExtremeModel = useCallback(async (model: string) => {
    setExtremeModelState(model);
    await setPreference('extreme_model', model);
  }, []);

  const colors = getThemeColors(themeMode);

  return (
    <AppContext.Provider
      value={{
        themeMode,
        colors,
        setThemeMode,
        defaultModel,
        setDefaultModel,
        extremeModel,
        setExtremeModel,
        hasOpenRouterKey,
        hasSearchKey,
        refreshKeyStatus,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
