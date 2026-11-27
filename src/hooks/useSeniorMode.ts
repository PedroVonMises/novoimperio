import { useCallback, useEffect, useState } from 'react';

const KEY_SENIOR = 'ni_senior_mode';
const KEY_LIGHT = 'ni_senior_light';

function readStoredBool(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

export function useSeniorMode() {
  const [seniorMode, setSeniorMode] = useState<boolean>(() => readStoredBool(KEY_SENIOR));
  const [highContrastLight, setHighContrastLight] = useState<boolean>(() =>
    readStoredBool(KEY_LIGHT),
  );

  useEffect(() => {
    const root = document.documentElement;
    if (seniorMode) {
      root.dataset.senior = 'true';
    } else {
      delete root.dataset.senior;
    }
    try {
      window.localStorage.setItem(KEY_SENIOR, String(seniorMode));
    } catch {
      // Ignore storage quota / private mode errors
    }
  }, [seniorMode]);

  useEffect(() => {
    const root = document.documentElement;
    if (highContrastLight) {
      root.dataset.seniorLight = 'true';
    } else {
      delete root.dataset.seniorLight;
    }
    try {
      window.localStorage.setItem(KEY_LIGHT, String(highContrastLight));
    } catch {
      // Ignore storage quota / private mode errors
    }
  }, [highContrastLight]);

  const toggleSeniorMode = useCallback(() => {
    setSeniorMode((prev) => !prev);
    if (seniorMode) {
      setHighContrastLight(false);
    }
  }, [seniorMode]);

  const toggleHighContrastLight = useCallback(() => {
    setHighContrastLight((prev) => !prev);
  }, []);

  return {
    seniorMode,
    highContrastLight,
    toggleSeniorMode,
    toggleHighContrastLight,
  };
}
