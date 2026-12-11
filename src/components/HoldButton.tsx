"use client";

import { useEffect, useRef, useState } from "react";

/** Press and hold for 1.5s. Release early cancels. Keyboard: hold Space or Enter. */
export function HoldButton({
  label,
  onComplete,
  disabled,
  ms = 1500,
}: {
  label: string;
  onComplete: () => void;
  disabled?: boolean;
  ms?: number;
}) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  const start = () => {
    if (disabled || timer.current) return;
    setHolding(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setHolding(false);
      onComplete();
    }, ms);
  };
  useEffect(() => cancel, []);

  return (
    <div>
      <button
        type="button"
        disabled={disabled}
        data-holding={holding}
        className="hold btn relative overflow-hidden select-none touch-none"
        onPointerDown={(e) => {
          if (e.button === 0) start();
        }}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if ((e.key === " " || e.key === "Enter") && !e.repeat) {
            e.preventDefault();
            start();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === " " || e.key === "Enter") cancel();
        }}
        onBlur={cancel}
      >
        <span className="hold-fill" aria-hidden />
        <span className="relative">{label}</span>
      </button>
      <p className="text-xs text-ink-2 mt-1">Press and hold for 1.5 seconds.</p>
    </div>
  );
}
