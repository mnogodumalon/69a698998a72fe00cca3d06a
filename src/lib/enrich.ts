import type { EnrichedWerkzeugausgabe } from '@/types/enriched';
import type { Mitarbeiter, Werkzeugausgabe, Werkzeuge } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolveDisplay(url: string | undefined, map: Map<string, any>, ...fields: string[]): string {
  if (!url) return '';
  const id = extractRecordId(url);
  if (!id) return '';
  const r = map.get(id);
  if (!r) return '';
  return fields.map(f => String(r.fields[f] ?? '')).join(' ').trim();
}

interface WerkzeugausgabeMaps {
  werkzeugeMap: Map<string, Werkzeuge>;
  mitarbeiterMap: Map<string, Mitarbeiter>;
}

export function enrichWerkzeugausgabe(
  werkzeugausgabe: Werkzeugausgabe[],
  maps: WerkzeugausgabeMaps
): EnrichedWerkzeugausgabe[] {
  return werkzeugausgabe.map(r => ({
    ...r,
    werkzeugName: resolveDisplay(r.fields.werkzeug, maps.werkzeugeMap, 'werkzeugbezeichnung'),
    mitarbeiterName: resolveDisplay(r.fields.mitarbeiter, maps.mitarbeiterMap, 'vorname', 'nachname'),
  }));
}
