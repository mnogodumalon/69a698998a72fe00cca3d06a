import type { Werkzeugausgabe } from './app';

export type EnrichedWerkzeugausgabe = Werkzeugausgabe & {
  werkzeugName: string;
  mitarbeiterName: string;
};
