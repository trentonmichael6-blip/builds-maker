/* eslint css-modules/no-unused-class: off -- Goals and its small parts share one stylesheet */
import { showNotification } from 'app/notifications/notifications';
import { refresh } from 'app/shell/refresh-events';
import { useEffect, useEffectEvent, useState } from 'react';
import { createPortal } from 'react-dom';
import { StepLine } from './GoalCard';
import * as styles from './Goals.m.scss';
import { Goal, Session, stepDone } from './goals';

interface PictureInPicture {
  requestWindow: (size: { width: number; height: number }) => Promise<Window>;
}
const pip = (window as { documentPictureInPicture?: PictureInPicture }).documentPictureInPicture;
/** Chrome, Edge and Opera on a computer can keep a small page on top of everything else. */
export const canPopOut = Boolean(pip);

/** The small window starts empty, without any of the site's styles. */
function copyStyles(to: Document) {
  for (const sheet of document.styleSheets) {
    try {
      const style = to.createElement('style');
      style.textContent = [...sheet.cssRules].map((rule) => rule.cssText).join('\n');
      to.head.append(style);
    } catch {
      // A sheet from another address can't be read, only linked
      if (sheet.href) {
        const link = to.createElement('link');
        link.rel = 'stylesheet';
        link.href = sheet.href;
        to.head.append(link);
      }
    }
  }
}

/** Tracked goals in a small window that stays on top of the game. */
export default function PopOut({
  goals,
  session,
  onClose,
}: {
  goals: Goal[];
  session: Session | null;
  onClose: () => void;
}) {
  const [root, setRoot] = useState<HTMLElement>();
  const closed = useEffectEvent(onClose);
  const lines = goals.flatMap((g) => g.steps.filter((s) => !stepDone(s)).map((s) => ({ g, s })));
  const size = useEffectEvent(() => ({
    width: 340,
    height: Math.min(520, 70 + 84 * Math.max(1, Math.min(5, lines.length))),
  }));

  useEffect(() => {
    let win: Window | undefined;
    let gone = false;
    pip
      ?.requestWindow(size())
      .then((w) => {
        if (gone) {
          w.close();
          return;
        }
        win = w;
        copyStyles(w.document);
        w.document.title = 'Goals';
        w.document.documentElement.className = document.documentElement.className;
        w.document.body.className = document.body.className;
        w.document.body.style.padding = '0';
        w.addEventListener('pagehide', () => closed());
        setRoot(w.document.body);
      })
      .catch(() => {
        showNotification({ type: 'error', title: "Your browser didn't allow the small window" });
        closed();
      });
    // The normal auto refresh stops while this tab is in the background
    const timer = setInterval(() => refresh(), 60_000);
    return () => {
      gone = true;
      clearInterval(timer);
      win?.close();
    };
  }, []);

  return (
    root &&
    createPortal(
      <div className={styles.float}>
        {lines.length ? (
          lines
            .slice(0, 5)
            .map(({ g, s }) => (
              <StepLine key={`${g.id}|${s.id}`} step={s} goal={g} session={session} small />
            ))
        ) : (
          <strong>All done. Go turn it in.</strong>
        )}
      </div>,
      root,
    )
  );
}
