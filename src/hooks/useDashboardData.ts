import { useState, useEffect, useMemo, useCallback } from 'react';
import type { Kalender, Aufgaben } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';

export function useDashboardData() {
  const [kalender, setKalender] = useState<Kalender[]>([]);
  const [aufgaben, setAufgaben] = useState<Aufgaben[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchAll = useCallback(async () => {
    setError(null);
    try {
      const [kalenderData, aufgabenData] = await Promise.all([
        LivingAppsService.getKalender(),
        LivingAppsService.getAufgaben(),
      ]);
      setKalender(kalenderData);
      setAufgaben(aufgabenData);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Fehler beim Laden der Daten'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Silent background refresh (no loading state change → no flicker)
  useEffect(() => {
    async function silentRefresh() {
      try {
        const [kalenderData, aufgabenData] = await Promise.all([
          LivingAppsService.getKalender(),
          LivingAppsService.getAufgaben(),
        ]);
        setKalender(kalenderData);
        setAufgaben(aufgabenData);
      } catch {
        // silently ignore — stale data is better than no data
      }
    }
    function handleRefresh() { void silentRefresh(); }
    window.addEventListener('dashboard-refresh', handleRefresh);
    return () => window.removeEventListener('dashboard-refresh', handleRefresh);
  }, []);

  const kalenderMap = useMemo(() => {
    const m = new Map<string, Kalender>();
    kalender.forEach(r => m.set(r.record_id, r));
    return m;
  }, [kalender]);

  return { kalender, setKalender, aufgaben, setAufgaben, loading, error, fetchAll, kalenderMap };
}