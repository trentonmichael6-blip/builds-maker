import { SignInNeeded } from 'app/sign-in/sign-in';
import { errorMessage } from 'app/utils/errors';
import clsx from 'clsx';
import React, {
  createContext,
  use,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import * as styles from './Form.m.scss';
import { Box, problemWith } from './problems';

const BusyContext = createContext(false);

type Problems = ReadonlyMap<Box, string>;
const none: Problems = new Map();

/** What went wrong, and what to do about it. The words they typed are never touched. */
function explain(e: unknown) {
  if (!navigator.onLine) {
    return "You're offline. Nothing you typed is lost. Connect again, then press the button again.";
  }
  const status = (e as { status?: number }).status;
  return status === undefined || status >= 500
    ? `${errorMessage(e)} Nothing you typed is lost.`
    : errorMessage(e);
}

/** The line under one box that says what to fix. */
function Note({ box, id, text }: { box: Box; id: string; text: string }) {
  useLayoutEffect(() => {
    const before = box.getAttribute('aria-describedby');
    box.setAttribute('aria-invalid', 'true');
    box.setAttribute('aria-describedby', before ? `${before} ${id}` : id);
    return () => {
      box.removeAttribute('aria-invalid');
      if (before) {
        box.setAttribute('aria-describedby', before);
      } else {
        box.removeAttribute('aria-describedby');
      }
    };
  }, [box, id]);
  return createPortal(
    <span id={id} className={styles.problem}>
      {text}
    </span>,
    box.closest('label') ?? box.parentElement!,
  );
}

/**
 * Every form on the site uses this. It checks the boxes and says what is wrong beside each one, shows
 * what the server said, ignores a second click while the first is on its way, and keeps what people
 * typed when something fails. The server checks everything again.
 *
 * Use the normal `required`, `min`, `max` and `type`. `data-missing` changes the words for an empty box.
 */
export default function Form({
  onSend,
  check,
  children,
  className,
  ref,
  ...props
}: {
  /** Throw to show an error. An error with `field` lands beside the box with that name. */
  onSend: () => unknown;
  /** Other checks: the name of a box and what is wrong with it. */
  check?: () => Record<string, string | undefined | false>;
  ref?: React.Ref<HTMLFormElement>;
} & Omit<React.ComponentProps<'form'>, 'onSubmit' | 'ref' | 'noValidate'>) {
  const own = useRef<HTMLFormElement>(null);
  const id = useId();
  const sending = useRef(false);
  const gone = useRef(false);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState(none);
  const [error, setError] = useState('');

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);

  const boxes = () =>
    [...(own.current?.elements ?? [])].filter(
      (el): el is Box =>
        el instanceof HTMLInputElement ||
        el instanceof HTMLSelectElement ||
        el instanceof HTMLTextAreaElement,
    );
  const find = () => {
    const found = new Map<Box, string>();
    const more = check?.() ?? {};
    for (const box of boxes()) {
      const text = problemWith(box) || (box.name && more[box.name]);
      if (text) {
        found.set(box, text);
      }
    }
    return found;
  };
  const show = (found: Problems) => {
    setProblems(found);
    const [first] = found.keys();
    for (const box of found.keys()) {
      const folded = box.closest('details');
      if (folded) {
        folded.open = true;
      }
    }
    first?.focus();
  };

  const submit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (sending.current) {
      return;
    }
    setError('');
    const found = find();
    show(found);
    if (found.size) {
      return;
    }
    sending.current = true;
    setBusy(true);
    try {
      await onSend();
    } catch (err) {
      // The sign-in sheet is already open for this one
      if (!(err instanceof SignInNeeded) && !gone.current) {
        const field = (err as { field?: string }).field;
        const box = field && boxes().find((b) => b.name === field);
        if (box) {
          show(new Map([[box, errorMessage(err)]]));
        } else {
          setError(explain(err));
        }
      }
    } finally {
      sending.current = false;
      if (!gone.current) {
        setBusy(false);
      }
    }
  };

  // Fixing a box takes its line away, or changes it when something else is still wrong
  const target = useRef<EventTarget>(null);
  const typed = (e: React.SyntheticEvent) => {
    target.current = e.target;
  };
  // After every render, since the parent holds what was typed
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    const box = target.current as Box | null;
    target.current = null;
    if (box && problems.has(box)) {
      const next = new Map(problems);
      const text = find().get(box);
      if (text) {
        next.set(box, text);
      } else {
        next.delete(box);
      }
      if (next.get(box) !== problems.get(box)) {
        setProblems(next);
      }
    }
  });

  return (
    <form
      {...props}
      noValidate
      aria-busy={busy}
      className={clsx(styles.form, className)}
      ref={(el) => {
        own.current = el;
        if (typeof ref === 'function') {
          ref(el);
        } else if (ref) {
          ref.current = el;
        }
      }}
      onSubmit={submit}
      onChange={typed}
    >
      <BusyContext value={busy}>{children}</BusyContext>
      {[...problems].map(([box, text], i) =>
        box.isConnected ? <Note key={i} box={box} id={`${id}-${i}`} text={text} /> : null,
      )}
      <div role="alert" className={clsx(error && styles.error)}>
        {error}
      </div>
    </form>
  );
}

/** The button that sends a form. It can always be pressed, so people hear what is missing. */
export function Send({
  children,
  busy: busyText,
  className,
  ...props
}: {
  /** What it says while it's sending */
  busy?: string;
} & Omit<React.ComponentProps<'button'>, 'type'>) {
  const busy = use(BusyContext);
  return (
    <button type="submit" aria-disabled={busy} className={clsx('dim-button', className)} {...props}>
      {busy && busyText ? busyText : children}
    </button>
  );
}
