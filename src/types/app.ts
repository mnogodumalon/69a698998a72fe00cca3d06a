// AUTOMATICALLY GENERATED TYPES - DO NOT EDIT

export interface Mitarbeiter {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    vorname?: string;
    nachname?: string;
    personalnummer?: string;
    email?: string;
    telefon?: string;
    abteilung?: 'elektroinstallation' | 'wartung' | 'kundendienst' | 'lager' | 'verwaltung';
  };
}

export interface Werkzeuge {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    standort?: string;
    anschaffungspreis?: number;
    werkzeugbezeichnung?: string;
    hersteller?: string;
    modellnummer?: string;
    seriennummer?: string;
    anschaffungsdatum?: string; // Format: YYYY-MM-DD oder ISO String
    kategorie?: 'bohrmaschine' | 'schlagbohrmaschine' | 'akkuschrauber' | 'winkelschleifer' | 'stichsaege' | 'kreissaege' | 'multimeter' | 'spannungspruefer' | 'kabelzange' | 'abisolierzange' | 'crimpzange' | 'leitungssucher' | 'leiter' | 'sonstiges';
    zustand?: 'neu' | 'sehr_gut' | 'gut' | 'befriedigend' | 'ausreichend' | 'defekt';
  };
}

export interface Werkzeugausgabe {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    werkzeug?: string; // applookup -> URL zu 'Werkzeuge' Record
    mitarbeiter?: string; // applookup -> URL zu 'Mitarbeiter' Record
    ausgabedatum?: string; // Format: YYYY-MM-DD oder ISO String
    geplantes_rueckgabedatum?: string; // Format: YYYY-MM-DD oder ISO String
    zustand_ausgabe?: 'sehr_gut' | 'gut' | 'neu' | 'befriedigend' | 'ausreichend';
    tatsaechliches_rueckgabedatum?: string; // Format: YYYY-MM-DD oder ISO String
    zustand_rueckgabe?: 'neu' | 'sehr_gut' | 'gut' | 'befriedigend' | 'ausreichend' | 'defekt';
    bemerkungen?: string;
  };
}

export const APP_IDS = {
  MITARBEITER: '69a69882a7e952bf388a1590',
  WERKZEUGE: '69a69887d7626e3063cd680d',
  WERKZEUGAUSGABE: '69a69888e22b229c525bdc03',
} as const;

// Helper Types for creating new records
export type CreateMitarbeiter = Mitarbeiter['fields'];
export type CreateWerkzeuge = Werkzeuge['fields'];
export type CreateWerkzeugausgabe = Werkzeugausgabe['fields'];