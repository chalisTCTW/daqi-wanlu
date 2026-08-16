import { useCallback, useEffect, useMemo, useState } from 'react';

export type StrategicLayoutPreference = 'auto' | 'desktop' | 'mobile';

export const STRATEGIC_LAYOUT_STORAGE_KEY = 'daqi-strategic-layout';

export function isCompactLandscape(width: number, height: number): boolean {
  return width >= 640 && width < 1024 && width > height;
}

export function resolveStrategicLayout(preference: StrategicLayoutPreference, width: number, height: number): boolean {
  if (preference === 'mobile') return true;
  if (preference === 'desktop') return false;
  return isCompactLandscape(width, height);
}

function readPreference(): StrategicLayoutPreference {
  try {
    const value = localStorage.getItem(STRATEGIC_LAYOUT_STORAGE_KEY);
    return value === 'desktop' || value === 'mobile' || value === 'auto' ? value : 'auto';
  } catch {
    return 'auto';
  }
}

export function useStrategicLayout() {
  const [preference, setPreferenceState] = useState<StrategicLayoutPreference>(readPreference);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window === 'undefined' ? 1280 : window.innerWidth,
    height: typeof window === 'undefined' ? 720 : window.innerHeight,
  }));

  useEffect(() => {
    const updateViewport = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    updateViewport();
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
    };
  }, []);

  const setPreference = useCallback((nextPreference: StrategicLayoutPreference) => {
    setPreferenceState(nextPreference);
    try {
      localStorage.setItem(STRATEGIC_LAYOUT_STORAGE_KEY, nextPreference);
    } catch {
      // 私密瀏覽或受限儲存環境下仍可在目前工作階段切換。
    }
  }, []);

  const isStrategicLayout = useMemo(
    () => resolveStrategicLayout(preference, viewport.width, viewport.height),
    [preference, viewport.height, viewport.width],
  );

  return {
    preference,
    setPreference,
    isStrategicLayout,
    isCompactLandscape: isCompactLandscape(viewport.width, viewport.height),
  };
}
