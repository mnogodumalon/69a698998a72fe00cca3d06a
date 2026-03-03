import { useState, useEffect, useRef, useCallback } from 'react';
import type { Werkzeugausgabe, Werkzeuge, Mitarbeiter } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId, createRecordUrl } from '@/services/livingAppsService';
import {
  Dialog, DialogContent, DialogHeader,
  DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem,
  SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Camera, CheckCircle2, FileText, ImagePlus, Loader2, Sparkles, Upload, X } from 'lucide-react';
import { fileToDataUri, extractFromPhoto } from '@/lib/ai';
import { lookupKey } from '@/lib/formatters';

interface WerkzeugausgabeDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (fields: Werkzeugausgabe['fields']) => Promise<void>;
  defaultValues?: Werkzeugausgabe['fields'];
  werkzeugeList: Werkzeuge[];
  mitarbeiterList: Mitarbeiter[];
  enablePhotoScan?: boolean;
}

export function WerkzeugausgabeDialog({ open, onClose, onSubmit, defaultValues, werkzeugeList, mitarbeiterList, enablePhotoScan = false }: WerkzeugausgabeDialogProps) {
  const [fields, setFields] = useState<Partial<Werkzeugausgabe['fields']>>({});
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanSuccess, setScanSuccess] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setFields(defaultValues ?? {});
      setPreview(null);
      setScanSuccess(false);
    }
  }, [open, defaultValues]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSubmit(fields as Werkzeugausgabe['fields']);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handlePhotoScan(file: File) {
    setScanning(true);
    setScanSuccess(false);
    try {
      const uri = await fileToDataUri(file);
      if (file.type.startsWith('image/')) setPreview(uri);
      const schema = `{\n  "werkzeug": string | null, // Name des Werkzeuge-Eintrags (z.B. "Jonas Schmidt")\n  "mitarbeiter": string | null, // Vor- und Nachname (z.B. "Jonas Schmidt")\n  "ausgabedatum": string | null, // YYYY-MM-DD // Ausgabedatum\n  "geplantes_rueckgabedatum": string | null, // YYYY-MM-DD // Geplantes Rückgabedatum\n  "zustand_ausgabe": "sehr_gut" | "gut" | "neu" | "befriedigend" | "ausreichend" | null, // Zustand bei Ausgabe\n  "tatsaechliches_rueckgabedatum": string | null, // YYYY-MM-DD // Tatsächliches Rückgabedatum\n  "zustand_rueckgabe": "neu" | "sehr_gut" | "gut" | "befriedigend" | "ausreichend" | "defekt" | null, // Zustand bei Rückgabe\n  "bemerkungen": string | null, // Bemerkungen\n}`;
      const raw = await extractFromPhoto<Record<string, unknown>>(uri, schema);
      setFields(prev => {
        const merged = { ...prev } as Record<string, unknown>;
        function matchName(name: string, candidates: string[]): boolean {
          const n = name.toLowerCase().trim();
          return candidates.some(c => c.toLowerCase().includes(n) || n.includes(c.toLowerCase()));
        }
        const applookupKeys = new Set<string>(["werkzeug", "mitarbeiter"]);
        for (const [k, v] of Object.entries(raw)) {
          if (applookupKeys.has(k)) continue;
          if (v != null) merged[k] = v;
        }
        const werkzeugName = raw['werkzeug'] as string | null;
        if (werkzeugName) {
          const werkzeugMatch = werkzeugeList.find(r => matchName(werkzeugName!, [String(r.fields.werkzeugbezeichnung ?? '')]));
          if (werkzeugMatch) merged['werkzeug'] = createRecordUrl(APP_IDS.WERKZEUGE, werkzeugMatch.record_id);
        }
        const mitarbeiterName = raw['mitarbeiter'] as string | null;
        if (mitarbeiterName) {
          const mitarbeiterMatch = mitarbeiterList.find(r => matchName(mitarbeiterName!, [[r.fields.vorname ?? '', r.fields.nachname ?? ''].filter(Boolean).join(' ')]));
          if (mitarbeiterMatch) merged['mitarbeiter'] = createRecordUrl(APP_IDS.MITARBEITER, mitarbeiterMatch.record_id);
        }
        return merged as Partial<Werkzeugausgabe['fields']>;
      });
      setScanSuccess(true);
      setTimeout(() => setScanSuccess(false), 3000);
    } catch (err) {
      console.error('Scan fehlgeschlagen:', err);
    } finally {
      setScanning(false);
    }
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) handlePhotoScan(f);
    e.target.value = '';
  }

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && (file.type.startsWith('image/') || file.type === 'application/pdf')) {
      handlePhotoScan(file);
    }
  }, []);

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{defaultValues ? 'Werkzeugausgabe bearbeiten' : 'Werkzeugausgabe hinzufügen'}</DialogTitle>
        </DialogHeader>

        {enablePhotoScan && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-sm font-medium">
              <Sparkles className="h-4 w-4 text-primary" />
              KI-Erkennung
              <span className="text-muted-foreground font-normal">(füllt Felder automatisch aus)</span>
            </div>

            <input ref={fileInputRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={handleFileSelect} />
            <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFileSelect} />

            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => !scanning && fileInputRef.current?.click()}
              className={`
                relative rounded-xl border-2 border-dashed transition-all duration-200 cursor-pointer
                ${scanning
                  ? 'border-primary/40 bg-primary/5'
                  : scanSuccess
                    ? 'border-green-500/40 bg-green-50/50 dark:bg-green-950/20'
                    : dragOver
                      ? 'border-primary bg-primary/10 scale-[1.01]'
                      : 'border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/50'
                }
              `}
            >
              {scanning ? (
                <div className="flex flex-col items-center justify-center py-8 gap-3">
                  <div className="h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center">
                    <Loader2 className="h-7 w-7 text-primary animate-spin" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-medium">KI analysiert...</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Felder werden automatisch ausgefüllt</p>
                  </div>
                </div>
              ) : scanSuccess ? (
                <div className="flex flex-col items-center justify-center py-8 gap-3">
                  <div className="h-14 w-14 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                    <CheckCircle2 className="h-7 w-7 text-green-600 dark:text-green-400" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-medium text-green-700 dark:text-green-400">Felder ausgefüllt!</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Prüfe die Werte und passe sie ggf. an</p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8 gap-3">
                  <div className="h-14 w-14 rounded-full bg-primary/8 flex items-center justify-center">
                    <ImagePlus className="h-7 w-7 text-primary/70" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-medium">Foto oder Dokument hochladen</p>
                  </div>
                </div>
              )}

              {preview && !scanning && (
                <div className="absolute top-2 right-2">
                  <div className="relative group">
                    <img src={preview} alt="" className="h-10 w-10 rounded-md object-cover border shadow-sm" />
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); setPreview(null); }}
                      className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-muted-foreground/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" className="flex-1 h-9 text-xs" disabled={scanning}
                onClick={e => { e.stopPropagation(); cameraInputRef.current?.click(); }}>
                <Camera className="h-3.5 w-3.5 mr-1.5" />Kamera
              </Button>
              <Button type="button" variant="outline" size="sm" className="flex-1 h-9 text-xs" disabled={scanning}
                onClick={e => { e.stopPropagation(); fileInputRef.current?.click(); }}>
                <Upload className="h-3.5 w-3.5 mr-1.5" />Foto wählen
              </Button>
              <Button type="button" variant="outline" size="sm" className="flex-1 h-9 text-xs" disabled={scanning}
                onClick={e => {
                  e.stopPropagation();
                  if (fileInputRef.current) {
                    fileInputRef.current.accept = 'application/pdf,.pdf';
                    fileInputRef.current.click();
                    setTimeout(() => { if (fileInputRef.current) fileInputRef.current.accept = 'image/*,application/pdf'; }, 100);
                  }
                }}>
                <FileText className="h-3.5 w-3.5 mr-1.5" />Dokument
              </Button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="werkzeug">Werkzeug</Label>
            <Select
              value={extractRecordId(fields.werkzeug) ?? 'none'}
              onValueChange={v => setFields(f => ({ ...f, werkzeug: v === 'none' ? undefined : createRecordUrl(APP_IDS.WERKZEUGE, v) }))}
            >
              <SelectTrigger id="werkzeug"><SelectValue placeholder="Auswählen..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">—</SelectItem>
                {werkzeugeList.map(r => (
                  <SelectItem key={r.record_id} value={r.record_id}>
                    {r.fields.werkzeugbezeichnung ?? r.record_id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="mitarbeiter">Mitarbeiter</Label>
            <Select
              value={extractRecordId(fields.mitarbeiter) ?? 'none'}
              onValueChange={v => setFields(f => ({ ...f, mitarbeiter: v === 'none' ? undefined : createRecordUrl(APP_IDS.MITARBEITER, v) }))}
            >
              <SelectTrigger id="mitarbeiter"><SelectValue placeholder="Auswählen..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">—</SelectItem>
                {mitarbeiterList.map(r => (
                  <SelectItem key={r.record_id} value={r.record_id}>
                    {r.fields.vorname ?? r.record_id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="ausgabedatum">Ausgabedatum</Label>
            <Input
              id="ausgabedatum"
              type="date"
              value={fields.ausgabedatum ?? ''}
              onChange={e => setFields(f => ({ ...f, ausgabedatum: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="geplantes_rueckgabedatum">Geplantes Rückgabedatum</Label>
            <Input
              id="geplantes_rueckgabedatum"
              type="date"
              value={fields.geplantes_rueckgabedatum ?? ''}
              onChange={e => setFields(f => ({ ...f, geplantes_rueckgabedatum: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="zustand_ausgabe">Zustand bei Ausgabe</Label>
            <Select
              value={lookupKey(fields.zustand_ausgabe) ?? 'none'}
              onValueChange={v => setFields(f => ({ ...f, zustand_ausgabe: v === 'none' ? undefined : v as 'sehr_gut' | 'gut' | 'neu' | 'befriedigend' | 'ausreichend' }))}
            >
              <SelectTrigger id="zustand_ausgabe"><SelectValue placeholder="Auswählen..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">—</SelectItem>
                <SelectItem value="sehr_gut">Sehr gut</SelectItem>
                <SelectItem value="gut">Gut</SelectItem>
                <SelectItem value="neu">Neu</SelectItem>
                <SelectItem value="befriedigend">Befriedigend</SelectItem>
                <SelectItem value="ausreichend">Ausreichend</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="tatsaechliches_rueckgabedatum">Tatsächliches Rückgabedatum</Label>
            <Input
              id="tatsaechliches_rueckgabedatum"
              type="date"
              value={fields.tatsaechliches_rueckgabedatum ?? ''}
              onChange={e => setFields(f => ({ ...f, tatsaechliches_rueckgabedatum: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="zustand_rueckgabe">Zustand bei Rückgabe</Label>
            <Select
              value={lookupKey(fields.zustand_rueckgabe) ?? 'none'}
              onValueChange={v => setFields(f => ({ ...f, zustand_rueckgabe: v === 'none' ? undefined : v as 'neu' | 'sehr_gut' | 'gut' | 'befriedigend' | 'ausreichend' | 'defekt' }))}
            >
              <SelectTrigger id="zustand_rueckgabe"><SelectValue placeholder="Auswählen..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">—</SelectItem>
                <SelectItem value="neu">Neu</SelectItem>
                <SelectItem value="sehr_gut">Sehr gut</SelectItem>
                <SelectItem value="gut">Gut</SelectItem>
                <SelectItem value="befriedigend">Befriedigend</SelectItem>
                <SelectItem value="ausreichend">Ausreichend</SelectItem>
                <SelectItem value="defekt">Defekt</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="bemerkungen">Bemerkungen</Label>
            <Textarea
              id="bemerkungen"
              value={fields.bemerkungen ?? ''}
              onChange={e => setFields(f => ({ ...f, bemerkungen: e.target.value }))}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Abbrechen</Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Speichern...' : defaultValues ? 'Speichern' : 'Erstellen'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}