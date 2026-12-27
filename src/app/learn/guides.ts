import { getFile } from 'app/sign-in/lite-defs';
import { useEffect, useState } from 'react';
import content from './content.json';

export interface Guide {
  id: string;
  title: string;
  /** For search engines and link previews */
  description: string;
  intro: string;
  sections: { h: string; p?: string[]; list?: string[] }[];
  /** Bungie's own pages it was checked against */
  sources: string[][];
  /** The parts of the game's data it explains. See scripts/basics.mjs. */
  checks: string[];
  updated: string;
  links: string[][];
}
/** The server has a copy for search engines. Run scripts/learn.mjs after a change. */
export const guides: Guide[] = content.pages;
const checked: Record<string, string> = content.checked;

/** Guides about something Bungie changed since they were written. */
export const stale = (now: Record<string, string>) =>
  guides.filter((g) => g.checks.some((c) => now[c] !== undefined && now[c] !== checked[c]));

/** Which guides need another look. Empty until it is known. */
export function useStale() {
  const [list, setList] = useState<Guide[]>([]);
  useEffect(() => {
    getFile<Record<string, string>>('basics').then(
      (now) => setList(stale(now)),
      () => undefined,
    );
  }, []);
  return list;
}

/** The description search engines and link previews read, while this page is open. */
export function useDescription(text: string) {
  useEffect(() => {
    const tag = document.querySelector('meta[name="description"]');
    const before = tag?.getAttribute('content');
    tag?.setAttribute('content', text);
    return () => tag?.setAttribute('content', before ?? '');
  }, [text]);
}
