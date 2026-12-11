// One toast at a time for the whole app (Quiete, Toast): a new one replaces the old one.
import { useSyncExternalStore } from 'react';

export type Toast = { id: number; testo: string; azione?: { etichetta: string; fn: () => void } };
let attuale: Toast | null = null;
let n = 0;
const ascoltatori = new Set<() => void>();

export function mostraToast(testo: string, azione?: Toast['azione']) {
  attuale = { id: ++n, testo, azione };
  ascoltatori.forEach((f) => f());
}
export function chiudiToast(id: number) {
  if (attuale?.id !== id) return;
  attuale = null;
  ascoltatori.forEach((f) => f());
}
export function useToast() {
  return useSyncExternalStore(
    (f) => { ascoltatori.add(f); return () => { ascoltatori.delete(f); }; },
    () => attuale,
  );
}
