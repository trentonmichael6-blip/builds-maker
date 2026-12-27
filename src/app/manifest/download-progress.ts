import { Observable } from 'app/utils/observable';

/** How many of Bungie's item files have arrived, or undefined when nothing is downloading. */
export const manifestProgress$ = new Observable<{ done: number; of: number } | undefined>(
  undefined,
);
