import { useEffect } from 'react';

/** The part of a Letter page inside the margins, in CSS pixels. A4 is a little taller. */
const PAPER = { width: 725, height: 960 };

/** Prints the page on one sheet, by making it smaller when it is a bit too long. */
export function usePrintOnePage() {
  useEffect(() => {
    let page: HTMLElement | null = null;
    const before = () => {
      page = document.querySelector('[data-print="page"]');
      if (!page) {
        return;
      }
      // The print styles are already on for a moment, so this is the height it will have on paper
      const paper = document.createElement('style');
      paper.textContent = [...document.styleSheets]
        .flatMap((s) => {
          try {
            return [...s.cssRules];
          } catch {
            return []; // from another site
          }
        })
        .filter(
          (r): r is CSSMediaRule => r instanceof CSSMediaRule && r.media.mediaText === 'print',
        )
        .flatMap((r) => [...r.cssRules].map((x) => x.cssText))
        .join('\n');
      document.head.append(paper);
      page.style.width = `${PAPER.width}px`;
      const tall = page.scrollHeight;
      paper.remove();
      page.style.width = '';
      // Smaller than this can't be read, so a very long guide goes on to a second page
      page.style.zoom = String(Math.max(0.62, Math.min(1, PAPER.height / tall)));
    };
    const after = () => {
      if (page) {
        page.style.zoom = '';
      }
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);
}
