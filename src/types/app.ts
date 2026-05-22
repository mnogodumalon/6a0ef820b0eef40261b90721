// AUTOMATICALLY GENERATED TYPES - DO NOT EDIT

export type LookupValue = { key: string; label: string };
export type GeoLocation = { lat: number; long: number; info?: string };

export type AttachmentType = 'file' | 'note' | 'url' | 'json';
export interface Attachment {
  id: string;
  type: AttachmentType;
  label: string | null;
  value: string | null;
  active: boolean;
  createdat?: string | null;
  updatedat?: string | null;
}

export interface AttachmentInput {
  type: AttachmentType;
  label?: string;
  value: string;
  active?: boolean;
}

export interface Kalender {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    titel?: string;
    beschreibung?: string;
    beginn?: string; // Format: YYYY-MM-DD oder ISO String
    ende?: string; // Format: YYYY-MM-DD oder ISO String
    ort?: string;
    kategorie?: LookupValue;
    wiederholung?: LookupValue;
    erinnerung?: LookupValue;
    notizen?: string;
  };
}

export interface Aufgaben {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    aufgabe_titel?: string;
    aufgabe_beschreibung?: string;
    prioritaet_nummer?: number;
    status?: LookupValue;
    faelligkeitsdatum?: string; // Format: YYYY-MM-DD oder ISO String
    aufgabe_kategorie?: LookupValue;
    termin?: string; // applookup -> URL zu 'Kalender' Record
    aufgabe_notizen?: string;
  };
}

export const APP_IDS = {
  KALENDER: '6a0ef80b637a13195a5277f8',
  AUFGABEN: '6a0ef810b4c94bcf7e1eb806',
} as const;


export const LOOKUP_OPTIONS: Record<string, Record<string, {key: string, label: string}[]>> = {
  'kalender': {
    kategorie: [{ key: "privat", label: "Privat" }, { key: "dienstlich", label: "Dienstlich" }],
    wiederholung: [{ key: "keine", label: "Keine" }, { key: "taeglich", label: "Täglich" }, { key: "woechentlich", label: "Wöchentlich" }, { key: "monatlich", label: "Monatlich" }, { key: "jaehrlich", label: "Jährlich" }],
    erinnerung: [{ key: "keine_erinnerung", label: "Keine" }, { key: "min_5", label: "5 Minuten vorher" }, { key: "min_15", label: "15 Minuten vorher" }, { key: "min_30", label: "30 Minuten vorher" }, { key: "std_1", label: "1 Stunde vorher" }, { key: "tag_1", label: "1 Tag vorher" }],
  },
  'aufgaben': {
    status: [{ key: "offen", label: "Offen" }, { key: "in_bearbeitung", label: "In Bearbeitung" }, { key: "erledigt", label: "Erledigt" }],
    aufgabe_kategorie: [{ key: "privat", label: "Privat" }, { key: "dienstlich", label: "Dienstlich" }],
  },
};

export const FIELD_TYPES: Record<string, Record<string, string>> = {
  'kalender': {
    'titel': 'string/text',
    'beschreibung': 'string/textarea',
    'beginn': 'date/datetimeminute',
    'ende': 'date/datetimeminute',
    'ort': 'string/text',
    'kategorie': 'lookup/radio',
    'wiederholung': 'lookup/select',
    'erinnerung': 'lookup/select',
    'notizen': 'string/textarea',
  },
  'aufgaben': {
    'aufgabe_titel': 'string/text',
    'aufgabe_beschreibung': 'string/textarea',
    'prioritaet_nummer': 'number',
    'status': 'lookup/radio',
    'faelligkeitsdatum': 'date/date',
    'aufgabe_kategorie': 'lookup/radio',
    'termin': 'applookup/select',
    'aufgabe_notizen': 'string/textarea',
  },
};

type StripLookup<T> = {
  [K in keyof T]: T[K] extends LookupValue | undefined ? string | LookupValue | undefined
    : T[K] extends LookupValue[] | undefined ? string[] | LookupValue[] | undefined
    : T[K];
};

// Helper Types for creating new records (lookup fields as plain strings for API)
export type CreateKalender = StripLookup<Kalender['fields']>;
export type CreateAufgaben = StripLookup<Aufgaben['fields']>;