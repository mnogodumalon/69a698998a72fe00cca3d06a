import { useState, useEffect, useMemo, useCallback } from 'react';
import type { Mitarbeiter, Werkzeuge, Werkzeugausgabe } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';

export function useDashboardData() {
  const [mitarbeiter, setMitarbeiter] = useState<Mitarbeiter[]>([]);
  const [werkzeuge, setWerkzeuge] = useState<Werkzeuge[]>([]);
  const [werkzeugausgabe, setWerkzeugausgabe] = useState<Werkzeugausgabe[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchAll = useCallback(async () => {
    setError(null);
    try {
      const [mitarbeiterData, werkzeugeData, werkzeugausgabeData] = await Promise.all([
        LivingAppsService.getMitarbeiter(),
        LivingAppsService.getWerkzeuge(),
        LivingAppsService.getWerkzeugausgabe(),
      ]);
      setMitarbeiter(mitarbeiterData);
      setWerkzeuge(werkzeugeData);
      setWerkzeugausgabe(werkzeugausgabeData);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Fehler beim Laden der Daten'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const mitarbeiterMap = useMemo(() => {
    const m = new Map<string, Mitarbeiter>();
    mitarbeiter.forEach(r => m.set(r.record_id, r));
    return m;
  }, [mitarbeiter]);

  const werkzeugeMap = useMemo(() => {
    const m = new Map<string, Werkzeuge>();
    werkzeuge.forEach(r => m.set(r.record_id, r));
    return m;
  }, [werkzeuge]);

  return { mitarbeiter, setMitarbeiter, werkzeuge, setWerkzeuge, werkzeugausgabe, setWerkzeugausgabe, loading, error, fetchAll, mitarbeiterMap, werkzeugeMap };
}