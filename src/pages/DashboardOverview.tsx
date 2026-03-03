import { useState, useMemo } from 'react';
import { useDashboardData } from '@/hooks/useDashboardData';
import { enrichWerkzeugausgabe } from '@/lib/enrich';
import type { EnrichedWerkzeugausgabe } from '@/types/enriched';
import type { Werkzeuge, Werkzeugausgabe } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { LivingAppsService, extractRecordId, createRecordUrl } from '@/services/livingAppsService';
import { formatDate, formatCurrency, displayLookup, lookupKey } from '@/lib/formatters';
import { AI_PHOTO_SCAN } from '@/config/ai-features';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertCircle, Wrench, Users, PackageCheck, AlertTriangle, Plus, Search, ArrowUpDown, ChevronRight, RotateCcw, Pencil, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { StatCard } from '@/components/StatCard';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { WerkzeugausgabeDialog } from '@/components/dialogs/WerkzeugausgabeDialog';
import { WerkzeugeDialog } from '@/components/dialogs/WerkzeugeDialog';

const ZUSTAND_LABELS: Record<string, string> = {
  neu: 'Neu', sehr_gut: 'Sehr gut', gut: 'Gut', befriedigend: 'Befriedigend',
  ausreichend: 'Ausreichend', defekt: 'Defekt',
};

const KATEGORIE_LABELS: Record<string, string> = {
  bohrmaschine: 'Bohrmaschine', schlagbohrmaschine: 'Schlagbohrmaschine',
  akkuschrauber: 'Akkuschrauber', winkelschleifer: 'Winkelschleifer',
  stichsaege: 'Stichsäge', kreissaege: 'Kreissäge', multimeter: 'Multimeter',
  spannungspruefer: 'Spannungsprüfer', kabelzange: 'Kabelzange',
  abisolierzange: 'Abisolierzange', crimpzange: 'Crimpzange',
  leitungssucher: 'Leitungssucher', leiter: 'Leiter', sonstiges: 'Sonstiges',
};

function zustandColor(zustand: string | undefined) {
  const k = lookupKey(zustand) ?? zustand ?? '';
  if (k === 'neu' || k === 'sehr_gut') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (k === 'gut') return 'bg-blue-50 text-blue-700 border-blue-200';
  if (k === 'befriedigend') return 'bg-amber-50 text-amber-700 border-amber-200';
  if (k === 'ausreichend') return 'bg-orange-50 text-orange-700 border-orange-200';
  if (k === 'defekt') return 'bg-red-50 text-red-700 border-red-200';
  return 'bg-muted text-muted-foreground border-border';
}

function isOverdue(ausgabe: Werkzeugausgabe): boolean {
  if (ausgabe.fields.tatsaechliches_rueckgabedatum) return false;
  if (!ausgabe.fields.geplantes_rueckgabedatum) return false;
  return new Date(ausgabe.fields.geplantes_rueckgabedatum) < new Date();
}

export default function DashboardOverview() {
  const {
    mitarbeiter, werkzeuge, werkzeugausgabe,
    mitarbeiterMap, werkzeugeMap,
    loading, error, fetchAll,
  } = useDashboardData();

  // All hooks before early returns
  const [activeTab, setActiveTab] = useState<'inventory' | 'checkouts'>('inventory');
  const [search, setSearch] = useState('');
  const [filterZustand, setFilterZustand] = useState<string>('alle');
  const [selectedWerkzeug, setSelectedWerkzeug] = useState<Werkzeuge | null>(null);
  const [ausgabeDialog, setAusgabeDialog] = useState<{ open: boolean; record?: EnrichedWerkzeugausgabe }>({ open: false });
  const [werkzeugDialog, setWerkzeugDialog] = useState<{ open: boolean; record?: Werkzeuge }>({ open: false });
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'ausgabe' | 'werkzeug'; id: string } | null>(null);

  const enrichedAusgaben = useMemo(
    () => enrichWerkzeugausgabe(werkzeugausgabe, { werkzeugeMap, mitarbeiterMap }),
    [werkzeugausgabe, werkzeugeMap, mitarbeiterMap]
  );

  const activeAusgaben = useMemo(
    () => enrichedAusgaben.filter(a => !a.fields.tatsaechliches_rueckgabedatum),
    [enrichedAusgaben]
  );

  const overdueAusgaben = useMemo(
    () => activeAusgaben.filter(isOverdue),
    [activeAusgaben]
  );

  const checkedOutIds = useMemo(() => {
    const ids = new Set<string>();
    activeAusgaben.forEach(a => {
      const id = extractRecordId(a.fields.werkzeug);
      if (id) ids.add(id);
    });
    return ids;
  }, [activeAusgaben]);

  const filteredWerkzeuge = useMemo(() => {
    return werkzeuge.filter(w => {
      const matchSearch = !search ||
        (w.fields.werkzeugbezeichnung ?? '').toLowerCase().includes(search.toLowerCase()) ||
        (w.fields.hersteller ?? '').toLowerCase().includes(search.toLowerCase()) ||
        (w.fields.seriennummer ?? '').toLowerCase().includes(search.toLowerCase());
      const k = lookupKey(w.fields.zustand) ?? '';
      const matchZustand = filterZustand === 'alle' || k === filterZustand;
      return matchSearch && matchZustand;
    });
  }, [werkzeuge, search, filterZustand]);

  const filteredAusgaben = useMemo(() => {
    return enrichedAusgaben.filter(a => {
      const matchSearch = !search ||
        a.werkzeugName.toLowerCase().includes(search.toLowerCase()) ||
        a.mitarbeiterName.toLowerCase().includes(search.toLowerCase());
      if (filterZustand === 'offen') return matchSearch && !a.fields.tatsaechliches_rueckgabedatum;
      if (filterZustand === 'zurueck') return matchSearch && !!a.fields.tatsaechliches_rueckgabedatum;
      if (filterZustand === 'ueberfaellig') return matchSearch && isOverdue(a);
      return matchSearch;
    });
  }, [enrichedAusgaben, search, filterZustand]);

  const werkzeugAusgabenMap = useMemo(() => {
    const m = new Map<string, EnrichedWerkzeugausgabe[]>();
    enrichedAusgaben.forEach(a => {
      const id = extractRecordId(a.fields.werkzeug);
      if (!id) return;
      const list = m.get(id) ?? [];
      list.push(a);
      m.set(id, list);
    });
    return m;
  }, [enrichedAusgaben]);

  const defektCount = useMemo(
    () => werkzeuge.filter(w => lookupKey(w.fields.zustand) === 'defekt').length,
    [werkzeuge]
  );

  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'ausgabe') {
      await LivingAppsService.deleteWerkzeugausgabeEntry(deleteTarget.id);
    } else {
      await LivingAppsService.deleteWerkzeugeEntry(deleteTarget.id);
    }
    fetchAll();
    setDeleteTarget(null);
    if (selectedWerkzeug?.record_id === deleteTarget.id) setSelectedWerkzeug(null);
  };

  const werkzeugDetail = selectedWerkzeug ? werkzeugeMap.get(selectedWerkzeug.record_id) : null;
  const detailAusgaben = werkzeugDetail ? (werkzeugAusgabenMap.get(werkzeugDetail.record_id) ?? []) : [];
  const isCheckedOut = werkzeugDetail ? checkedOutIds.has(werkzeugDetail.record_id) : false;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight">Werkzeug-Übersicht</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Bestand, Ausgaben & Rückgaben verwalten</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => { setWerkzeugDialog({ open: true }); }}>
            <Plus size={15} className="mr-1.5" /> Werkzeug
          </Button>
          <Button size="sm" onClick={() => setAusgabeDialog({ open: true })}>
            <PackageCheck size={15} className="mr-1.5" /> Ausgabe erfassen
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Werkzeuge gesamt"
          value={String(werkzeuge.length)}
          description="im Inventar"
          icon={<Wrench size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Ausgegeben"
          value={String(checkedOutIds.size)}
          description="aktuell verliehen"
          icon={<ArrowUpDown size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Verfügbar"
          value={String(werkzeuge.length - checkedOutIds.size)}
          description="sofort verfügbar"
          icon={<PackageCheck size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Überfällig"
          value={String(overdueAusgaben.length)}
          description="Rückgabe ausstehend"
          icon={<AlertTriangle size={18} className={overdueAusgaben.length > 0 ? 'text-destructive' : 'text-muted-foreground'} />}
        />
      </div>

      {/* Tab Bar */}
      <div className="flex gap-1 bg-muted/50 rounded-xl p-1 w-fit">
        <button
          className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${activeTab === 'inventory' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          onClick={() => { setActiveTab('inventory'); setSearch(''); setFilterZustand('alle'); setSelectedWerkzeug(null); }}
        >
          Inventar
        </button>
        <button
          className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${activeTab === 'checkouts' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          onClick={() => { setActiveTab('checkouts'); setSearch(''); setFilterZustand('alle'); setSelectedWerkzeug(null); }}
        >
          Ausgaben
          {overdueAusgaben.length > 0 && (
            <span className="bg-destructive text-destructive-foreground text-xs rounded-full px-1.5 py-0 leading-5 min-w-[1.2rem] text-center">{overdueAusgaben.length}</span>
          )}
        </button>
      </div>

      {/* Search + Filter */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={activeTab === 'inventory' ? 'Werkzeug, Hersteller, Seriennummer …' : 'Werkzeug oder Mitarbeiter …'}
            className="pl-9 h-9 text-sm"
          />
          {search && (
            <button className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" onClick={() => setSearch('')}>
              <X size={14} />
            </button>
          )}
        </div>
        {activeTab === 'inventory' ? (
          <div className="flex gap-1.5 flex-wrap">
            {['alle', 'neu', 'sehr_gut', 'gut', 'befriedigend', 'ausreichend', 'defekt'].map(z => (
              <button
                key={z}
                onClick={() => setFilterZustand(z)}
                className={`px-3 py-1.5 text-xs rounded-lg border font-medium transition-colors ${filterZustand === z ? 'bg-primary text-primary-foreground border-primary' : 'bg-background text-muted-foreground border-border hover:border-primary/50'}`}
              >
                {z === 'alle' ? 'Alle' : ZUSTAND_LABELS[z]}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex gap-1.5 flex-wrap">
            {[
              { key: 'alle', label: 'Alle' },
              { key: 'offen', label: 'Offen' },
              { key: 'ueberfaellig', label: 'Überfällig' },
              { key: 'zurueck', label: 'Zurückgegeben' },
            ].map(f => (
              <button
                key={f.key}
                onClick={() => setFilterZustand(f.key)}
                className={`px-3 py-1.5 text-xs rounded-lg border font-medium transition-colors ${filterZustand === f.key ? 'bg-primary text-primary-foreground border-primary' : 'bg-background text-muted-foreground border-border hover:border-primary/50'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Content */}
      {activeTab === 'inventory' ? (
        <div className={`grid gap-4 ${selectedWerkzeug ? 'lg:grid-cols-[1fr_360px]' : 'grid-cols-1'}`}>
          {/* Inventory Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 content-start">
            {filteredWerkzeuge.length === 0 ? (
              <div className="col-span-full text-center py-16 text-muted-foreground text-sm">
                Keine Werkzeuge gefunden
              </div>
            ) : filteredWerkzeuge.map(w => {
              const checkedOut = checkedOutIds.has(w.record_id);
              const zustandKey = lookupKey(w.fields.zustand) ?? '';
              const katKey = lookupKey(w.fields.kategorie) ?? w.fields.kategorie ?? '';
              const isSelected = selectedWerkzeug?.record_id === w.record_id;
              return (
                <button
                  key={w.record_id}
                  onClick={() => setSelectedWerkzeug(isSelected ? null : w)}
                  className={`text-left rounded-2xl border p-4 transition-all hover:shadow-md ${isSelected ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : 'border-border bg-card hover:border-primary/40'}`}
                >
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm leading-tight truncate">{w.fields.werkzeugbezeichnung ?? '—'}</p>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">{w.fields.hersteller ?? ''} {w.fields.modellnummer ? `· ${w.fields.modellnummer}` : ''}</p>
                    </div>
                    <span className={`shrink-0 text-xs px-2 py-0.5 rounded-full border font-medium ${checkedOut ? 'bg-orange-50 text-orange-700 border-orange-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                      {checkedOut ? 'Ausgegeben' : 'Verfügbar'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {katKey && (
                      <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-lg">{KATEGORIE_LABELS[katKey] ?? katKey}</span>
                    )}
                    {zustandKey && (
                      <span className={`text-xs px-2 py-0.5 rounded-lg border ${zustandColor(w.fields.zustand)}`}>{ZUSTAND_LABELS[zustandKey] ?? zustandKey}</span>
                    )}
                    {w.fields.standort && (
                      <span className="text-xs text-muted-foreground">📍 {w.fields.standort}</span>
                    )}
                  </div>
                  {w.fields.anschaffungspreis != null && (
                    <p className="text-xs text-muted-foreground mt-2">{formatCurrency(w.fields.anschaffungspreis)}</p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Detail Panel */}
          {selectedWerkzeug && werkzeugDetail && (
            <div className="rounded-2xl border bg-card p-5 space-y-4 h-fit sticky top-4">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="font-bold text-base leading-tight">{werkzeugDetail.fields.werkzeugbezeichnung ?? '—'}</h2>
                  <p className="text-sm text-muted-foreground mt-0.5">{werkzeugDetail.fields.hersteller ?? ''}</p>
                </div>
                <button className="text-muted-foreground hover:text-foreground p-1" onClick={() => setSelectedWerkzeug(null)}>
                  <X size={16} />
                </button>
              </div>

              <div className="flex gap-2">
                <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${isCheckedOut ? 'bg-orange-50 text-orange-700 border-orange-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                  {isCheckedOut ? 'Ausgegeben' : 'Verfügbar'}
                </span>
                {werkzeugDetail.fields.zustand && (
                  <span className={`text-xs px-2 py-0.5 rounded-full border ${zustandColor(werkzeugDetail.fields.zustand)}`}>
                    {ZUSTAND_LABELS[lookupKey(werkzeugDetail.fields.zustand) ?? ''] ?? displayLookup(werkzeugDetail.fields.zustand)}
                  </span>
                )}
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                {werkzeugDetail.fields.seriennummer && (<><dt className="text-muted-foreground">Seriennr.</dt><dd className="font-medium truncate">{werkzeugDetail.fields.seriennummer}</dd></>)}
                {werkzeugDetail.fields.modellnummer && (<><dt className="text-muted-foreground">Modell</dt><dd className="font-medium truncate">{werkzeugDetail.fields.modellnummer}</dd></>)}
                {werkzeugDetail.fields.standort && (<><dt className="text-muted-foreground">Standort</dt><dd className="font-medium">{werkzeugDetail.fields.standort}</dd></>)}
                {werkzeugDetail.fields.anschaffungsdatum && (<><dt className="text-muted-foreground">Gekauft</dt><dd className="font-medium">{formatDate(werkzeugDetail.fields.anschaffungsdatum)}</dd></>)}
                {werkzeugDetail.fields.anschaffungspreis != null && (<><dt className="text-muted-foreground">Preis</dt><dd className="font-medium">{formatCurrency(werkzeugDetail.fields.anschaffungspreis)}</dd></>)}
              </dl>

              <div className="flex gap-2 pt-1">
                <Button size="sm" variant="outline" className="flex-1" onClick={() => setWerkzeugDialog({ open: true, record: werkzeugDetail })}>
                  <Pencil size={13} className="mr-1" /> Bearbeiten
                </Button>
                <Button size="sm" variant="outline" className="flex-1" onClick={() => setAusgabeDialog({ open: true })}>
                  <PackageCheck size={13} className="mr-1" /> Ausgeben
                </Button>
                <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => setDeleteTarget({ type: 'werkzeug', id: werkzeugDetail.record_id })}>
                  <Trash2 size={13} />
                </Button>
              </div>

              {/* Recent checkouts for this tool */}
              {detailAusgaben.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Ausgaben</p>
                  <div className="space-y-1.5">
                    {detailAusgaben.slice(0, 5).map(a => (
                      <div key={a.record_id} className="flex items-center justify-between text-xs bg-muted/50 rounded-lg px-3 py-2 gap-2">
                        <div className="min-w-0">
                          <p className="font-medium truncate">{a.mitarbeiterName || '—'}</p>
                          <p className="text-muted-foreground">{formatDate(a.fields.ausgabedatum)}</p>
                        </div>
                        <span className={`shrink-0 px-2 py-0.5 rounded-full border text-xs ${a.fields.tatsaechliches_rueckgabedatum ? 'bg-muted text-muted-foreground border-border' : isOverdue(a) ? 'bg-red-50 text-red-700 border-red-200' : 'bg-orange-50 text-orange-700 border-orange-200'}`}>
                          {a.fields.tatsaechliches_rueckgabedatum ? 'Zurück' : isOverdue(a) ? 'Überfällig' : 'Offen'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* Checkouts Tab */
        <div className="space-y-2">
          {filteredAusgaben.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground text-sm">
              Keine Ausgaben gefunden
            </div>
          ) : filteredAusgaben.map(a => {
            const overdue = isOverdue(a);
            const returned = !!a.fields.tatsaechliches_rueckgabedatum;
            return (
              <div key={a.record_id} className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center gap-3 ${overdue ? 'border-red-200 bg-red-50/30' : returned ? 'border-border bg-muted/20' : 'border-border bg-card'}`}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-sm">{a.werkzeugName || '—'}</p>
                    <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${overdue ? 'bg-red-50 text-red-700 border-red-200' : returned ? 'bg-muted text-muted-foreground border-border' : 'bg-orange-50 text-orange-700 border-orange-200'}`}>
                      {returned ? 'Zurückgegeben' : overdue ? 'Überfällig' : 'Offen'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1">
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <Users size={11} /> {a.mitarbeiterName || '—'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Ausgabe: {formatDate(a.fields.ausgabedatum)}
                    </p>
                    {a.fields.geplantes_rueckgabedatum && (
                      <p className={`text-xs ${overdue ? 'text-red-600 font-medium' : 'text-muted-foreground'}`}>
                        Geplant: {formatDate(a.fields.geplantes_rueckgabedatum)}
                      </p>
                    )}
                    {returned && (
                      <p className="text-xs text-emerald-600">Zurück: {formatDate(a.fields.tatsaechliches_rueckgabedatum)}</p>
                    )}
                  </div>
                  {a.fields.bemerkungen && (
                    <p className="text-xs text-muted-foreground mt-1 italic">{a.fields.bemerkungen}</p>
                  )}
                </div>
                <div className="flex gap-1.5 shrink-0">
                  {!returned && (
                    <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => {
                      const id = extractRecordId(a.fields.werkzeug);
                      const w = id ? werkzeugeMap.get(id) : undefined;
                      if (w) setSelectedWerkzeug(w);
                      setActiveTab('inventory');
                    }}>
                      <ChevronRight size={13} className="mr-1" /> Werkzeug
                    </Button>
                  )}
                  <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setAusgabeDialog({ open: true, record: a })}>
                    <Pencil size={13} />
                  </Button>
                  <Button size="sm" variant="ghost" className="h-8 text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => setDeleteTarget({ type: 'ausgabe', id: a.record_id })}>
                    <Trash2 size={13} />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Dialogs */}
      <WerkzeugausgabeDialog
        open={ausgabeDialog.open}
        onClose={() => setAusgabeDialog({ open: false })}
        onSubmit={async (fields) => {
          if (ausgabeDialog.record) {
            await LivingAppsService.updateWerkzeugausgabeEntry(ausgabeDialog.record.record_id, fields);
          } else {
            await LivingAppsService.createWerkzeugausgabeEntry(
              selectedWerkzeug
                ? { ...fields, werkzeug: createRecordUrl(APP_IDS.WERKZEUGE, selectedWerkzeug.record_id) }
                : fields
            );
          }
          fetchAll();
        }}
        defaultValues={ausgabeDialog.record?.fields}
        werkzeugeList={werkzeuge}
        mitarbeiterList={mitarbeiter}
        enablePhotoScan={AI_PHOTO_SCAN['Werkzeugausgabe']}
      />

      <WerkzeugeDialog
        open={werkzeugDialog.open}
        onClose={() => setWerkzeugDialog({ open: false })}
        onSubmit={async (fields) => {
          if (werkzeugDialog.record) {
            await LivingAppsService.updateWerkzeugeEntry(werkzeugDialog.record.record_id, fields);
          } else {
            await LivingAppsService.createWerkzeugeEntry(fields);
          }
          fetchAll();
        }}
        defaultValues={werkzeugDialog.record?.fields}
        enablePhotoScan={AI_PHOTO_SCAN['Werkzeuge']}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Eintrag löschen"
        description={deleteTarget?.type === 'werkzeug' ? 'Dieses Werkzeug wirklich löschen? Alle zugehörigen Ausgaben bleiben erhalten.' : 'Diese Ausgabe wirklich löschen?'}
        onConfirm={handleDeleteConfirm}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
      </div>
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  );
}

function DashboardError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4">
      <div className="w-12 h-12 rounded-2xl bg-destructive/10 flex items-center justify-center">
        <AlertCircle size={22} className="text-destructive" />
      </div>
      <div className="text-center">
        <h3 className="font-semibold text-foreground mb-1">Fehler beim Laden</h3>
        <p className="text-sm text-muted-foreground max-w-xs">{error.message}</p>
      </div>
      <Button variant="outline" size="sm" onClick={onRetry}>Erneut versuchen</Button>
    </div>
  );
}
