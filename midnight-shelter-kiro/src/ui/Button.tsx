import { forwardRef, useRef } from 'react';
import type { ButtonHTMLAttributes, MouseEvent } from 'react';
import styles from './Button.module.css';

export interface Activation { origin: 'key' | 'pointer'; repeat: boolean }

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  variant?: 'primary' | 'ghost' | 'danger';
  /** Receives where the activation came from. Keyboard activation (detail 0) is subject to the flow guard; pointer is not. */
  onActivate?: (a: Activation) => void;
}

/** A 44 px minimum target with a visible focus ring. `onActivate` distinguishes keyboard from pointer activation. */
export const Button = forwardRef<HTMLButtonElement, Props>(function Button({ variant = 'ghost', onActivate, className, onKeyDown, onKeyUp, ...rest }, ref) {
  const repeat = useRef(false);
  return (
    <button
      ref={ref}
      type="button"
      {...rest}
      className={[styles.btn, styles[variant], className].filter(Boolean).join(' ')}
      onKeyDown={e => { repeat.current = e.repeat; onKeyDown?.(e); }}
      // Space activates on key up; a long-held Space is still one deliberate press, so only Enter repeats are dropped.
      onKeyUp={e => { if (e.key === ' ') repeat.current = false; onKeyUp?.(e); }}
      onClick={(e: MouseEvent<HTMLButtonElement>) => {
        const fromKey = e.detail === 0;
        onActivate?.({ origin: fromKey ? 'key' : 'pointer', repeat: fromKey && repeat.current });
        repeat.current = false;
      }}
    />
  );
});
