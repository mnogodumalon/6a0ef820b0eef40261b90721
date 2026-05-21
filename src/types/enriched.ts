import type { Aufgaben } from './app';

export type EnrichedAufgaben = Aufgaben & {
  terminName: string;
};
