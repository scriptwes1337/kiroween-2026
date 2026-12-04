import { createContext, useCallback, useContext, useEffect, useRef } from 'react';
import type { ComponentProps, KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject } from 'react';
import { Button } from './Button.tsx';
import type { Activation } from './Button.tsx';
import styles from './Dialog.module.css';

/** Keyboard activations inside a dialog are ignored while the key is held (repeat) and for this long after it opens. */
export const DIALOG_GUARD_MS = 400;

interface Props {
  title: string;
  children: ReactNode;
  /** Escape handler. Omit to make Escape do nothing. Escape is guarded like any key. */
  onEscape?: () => void;
  /** Where focus returns when the dialog closes. Defaults to the element focused when it opened. */
  restoreTo?: RefObject<HTMLElement | null>;
  tone?: 'plain' | 'hint';
  id?: string;
}

type Guard = (a?: Activation) => boolean;
const GuardContext = createContext<Guard>(() => false);
/** Inside a Dialog: returns true when a keyboard activation must be dropped (held key, or the dialog just opened). */
export const useDialogGuard = (): Guard => useContext(GuardContext);

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A modal `<dialog>` with an explicit focus trap. Chrome's native modal lets Tab leave the page (to the browser UI),
 * which also blurs the window, so Tab and Shift+Tab are cycled here. Escape is handled on keydown (and its default
 * prevented), because Chrome closes a dialog on a second Escape without firing `cancel` when the first was refused;
 * that would leave the app paused with no dialog on screen. A dialog closed by any other route reopens while it is
 * still meant to be shown. The first element with `data-autofocus` gets focus.
 */
export function Dialog({ title, children, onEscape, restoreTo, tone = 'plain', id }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const openedAt = useRef(0);
  const mounted = useRef(false);
  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    mounted.current = true;
    const before = document.activeElement as HTMLElement | null;
    openedAt.current = performance.now();
    if (!dlg.open) dlg.showModal();
    const auto = dlg.querySelector<HTMLElement>('[data-autofocus]') ?? dlg.querySelector<HTMLElement>(FOCUSABLE);
    auto?.focus();
    return () => {
      mounted.current = false;
      if (dlg.open) dlg.close();
      const target = restoreTo?.current ?? before;
      requestAnimationFrame(() => target?.focus?.({ preventScroll: true }));
    };
  }, [restoreTo]);
  const guard = useCallback<Guard>(a => a?.origin === 'key' && (a.repeat || performance.now() - openedAt.current < DIALOG_GUARD_MS), []);
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDialogElement>) => {
    const dlg = ref.current;
    if (!dlg) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (!guard({ origin: 'key', repeat: e.repeat })) onEscape?.();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = [...dlg.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.offsetParent !== null || el === document.activeElement);
    if (items.length === 0) { e.preventDefault(); return; }
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i < 0 || i >= items.length - 1 ? 0 : i + 1);
    e.preventDefault();
    items[next]?.focus();
  };
  const heading = `${id ?? 'dlg'}-title`;
  return (
    <dialog ref={ref} className={`${styles.dialog} ${styles[tone]}`} aria-labelledby={heading} data-dialog={id ?? 'dialog'}
      onKeyDown={onKeyDown}
      onCancel={e => { e.preventDefault(); }}
      onClose={() => { const dlg = ref.current; if (mounted.current && dlg && !dlg.open) dlg.showModal(); }}>
      <h2 id={heading} className={styles.title}>{title}</h2>
      <GuardContext.Provider value={guard}>{children}</GuardContext.Provider>
    </dialog>
  );
}

/** A button inside a Dialog whose keyboard activation obeys the dialog guard. Pointer activation is never delayed. */
export function DialogButton({ onActivate, ...rest }: ComponentProps<typeof Button>) {
  const guard = useDialogGuard();
  return <Button {...rest} onActivate={a => { if (!guard(a)) onActivate?.(a); }} />;
}
