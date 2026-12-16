import { useState, useEffect, useMemo } from 'react';

const STORAGE_KEY = 'anthrocollect-theme-mode';

/** Theme mode from Formulus: 'system' means follow device preference */
const FORMULUS_MODES = ['light', 'dark', 'system'];

function getSystemPrefersDark() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function getInitialMode() {
  if (typeof window === 'undefined') return 'light';
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === 'dark' || stored === 'light') return stored;
  return getSystemPrefersDark() ? 'dark' : 'light';
}

/**
 * Hook that returns the current theme mode ('light' | 'dark') for buildTheme.
 *
 * When formulusApi.getThemeMode exists (app running inside Formulus), uses the
 * host theme (System / Light / Dark) and polls so theme switches in the host
 * are reflected. See ODE PR #484: getThemeMode() → 'light' | 'dark' | 'system'.
 *
 * When not in Formulus (e.g. browser dev), uses localStorage + prefers-color-scheme.
 *
 * @param {object} [formulusApi] - Formulus WebView API (optional)
 * @returns {'light'|'dark'}
 */
export function useThemeMode(formulusApi) {
  const [formulusMode, setFormulusMode] = useState(null); // 'light' | 'dark' | 'system' | null
  const [standaloneMode, setStandaloneMode] = useState(getInitialMode);
  const [systemResolved, setSystemResolved] = useState(() =>
    getSystemPrefersDark() ? 'dark' : 'light'
  );

  // Formulus: fetch theme from host and poll so host theme switches are reflected
  useEffect(() => {
    const getThemeMode = formulusApi?.getThemeMode;
    if (typeof getThemeMode !== 'function') return;

    let cancelled = false;

    const fetchMode = async () => {
      try {
        const mode = await getThemeMode();
        if (cancelled || !FORMULUS_MODES.includes(mode)) return;
        setFormulusMode(mode);
      } catch (e) {
        console.warn('useThemeMode: getThemeMode failed', e);
      }
    };

    fetchMode();
    const interval = setInterval(fetchMode, 2000); // Poll so host theme switches apply
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [formulusApi]);

  // When Formulus says 'system', subscribe to prefers-color-scheme so device theme changes apply
  useEffect(() => {
    if (formulusMode !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e) => setSystemResolved(e.matches ? 'dark' : 'light');
    setSystemResolved(media.matches ? 'dark' : 'light');
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, [formulusMode]);

  // Standalone (browser): follow localStorage + prefers-color-scheme
  useEffect(() => {
    if (formulusMode !== null) return; // We're in Formulus, don't touch standalone

    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') return;

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e) => setStandaloneMode(e.matches ? 'dark' : 'light');
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, [formulusMode]);

  // Resolved mode for buildTheme: always 'light' | 'dark'
  return useMemo(() => {
    if (formulusMode === null) return standaloneMode;
    if (formulusMode === 'system') return systemResolved;
    return formulusMode;
  }, [formulusMode, standaloneMode, systemResolved]);
}

export default useThemeMode;
