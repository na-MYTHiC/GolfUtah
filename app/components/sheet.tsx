"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Icon } from "./icons";

/**
 * The panel that slides up from the bottom. A native modal dialog, so
 * focus moves in, stays in and comes back, Escape closes it, and it sits
 * above everything whatever is pinned or blurred underneath.
 *
 * Mount it to open it.
 */
export function Sheet({
  title,
  onClose,
  children,
  footer,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  // Layout effect, so it closes while still on the page: that's what hands
  // focus back to the button that opened it.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // The dialog fills its own box, so a click that lands on the element
      // itself came from the backdrop.
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="flex min-h-full flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between bg-sheet pl-5 pr-2 pt-2">
          <h2 className="wide text-lg font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-12 w-12 items-center justify-center rounded-full text-ink-2 active:bg-chip"
          >
            <Icon name="close" />
          </button>
        </header>
        <div
          className="px-5 pt-1"
          style={{ paddingBottom: footer ? "1rem" : "calc(1.5rem + var(--safe-bottom))" }}
        >
          {children}
        </div>
        {footer && (
          <div
            className="sticky bottom-0 border-t border-line bg-sheet px-5 pt-3"
            style={{ paddingBottom: "calc(0.75rem + var(--safe-bottom))" }}
          >
            {footer}
          </div>
        )}
      </div>
    </dialog>
  );
}

/** A row of choices where exactly one is on. */
export function Choices<T extends string | number>({
  label,
  options,
  value,
  onChange,
  hideLabel = false,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  hideLabel?: boolean;
}) {
  return (
    <fieldset>
      <legend className={hideLabel ? "sr-only" : "mb-2 font-semibold"}>{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
            className={`min-h-11 rounded-lg px-4 text-[0.9375rem] font-medium ${
              o.value === value ? "bg-accent text-on-accent" : "bg-chip text-ink active:bg-chip-2"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
