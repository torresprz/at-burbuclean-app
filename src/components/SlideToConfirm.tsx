import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Icon } from './icons';

interface Props {
  label: string;
  busyLabel?: string;
  busy?: boolean;
  disabled?: boolean;
  /** "ios": estilo "desliza para apagar" del iPhone (vidrio + perilla blanca). */
  variant?: 'wa' | 'ios';
  /** Se invoca DENTRO del gesto del usuario (necesario para portapapeles y apertura de apps en iOS). */
  onConfirm: () => void;
}

const THRESHOLD = 0.88;

/**
 * Control "desliza para confirmar": evita envíos accidentales sin pedir un diálogo extra.
 * Accesible: el control es un botón; con teclado, Enter/Espacio confirma.
 */
export function SlideToConfirm({ label, busyLabel = 'Enviando…', busy, disabled, variant = 'wa', onConfirm }: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ x: number; max: number } | null>(null);
  const pendingTouch = useRef(false);
  const touchTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(touchTimer.current), []);
  const [offset, setOffset] = useState(0);
  const [done, setDone] = useState(false);
  const locked = busy || disabled || done;
  const progress = drag ? offset / drag.max : done ? 1 : 0;

  const finish = () => {
    setDone(true);
    onConfirm();
    // Si la acción falla, el control vuelve a quedar disponible al terminar "busy".
    window.setTimeout(() => { setDone(false); setOffset(0); }, 1200);
  };

  const onDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (locked || !trackRef.current) return;
    const knob = e.currentTarget.getBoundingClientRect().width;
    setDrag({ x: e.clientX - offset, max: trackRef.current.clientWidth - knob - 8 });
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    setOffset(Math.min(Math.max(0, e.clientX - drag.x), drag.max));
  };
  const onUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    const reached = offset / drag.max >= THRESHOLD;
    setOffset(reached ? drag.max : 0);
    setDrag(null);
    if (!reached) return;
    // En pantallas táctiles, iOS solo reconoce "touchend" como gesto válido para abrir apps/portapapeles.
    // Si "touchend" no llega (algunas versiones de iOS), se confirma igual tras un instante.
    if (e.pointerType === 'touch') {
      pendingTouch.current = true;
      touchTimer.current = window.setTimeout(onTouchEnd, 350);
    } else finish();
  };
  function onTouchEnd() {
    window.clearTimeout(touchTimer.current);
    if (pendingTouch.current) { pendingTouch.current = false; finish(); }
  }
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if ((e.key === 'Enter' || e.key === ' ') && !locked) { e.preventDefault(); finish(); }
  };

  return (
    <div ref={trackRef} className={'slide-track' + (variant === 'ios' ? ' slide-ios' : '') + (locked ? ' locked' : '') + (busy || done ? ' busy' : '')}>
      <span className="slide-fill" style={{ width: `calc(${offset}px + 56px)` }} aria-hidden="true" />
      <span className="slide-label" style={{ opacity: busy || done ? 1 : Math.max(0, 1 - progress * 1.6) }}>
        {busy || done ? busyLabel : label}
      </span>
      <button
        type="button"
        className="slide-knob"
        style={{ transform: `translateX(${offset}px)`, transition: drag ? 'none' : undefined }}
        aria-label={`${label}. Desliza a la derecha o presiona Enter.`}
        disabled={disabled || busy}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => { setDrag(null); setOffset(0); }}
        onTouchEnd={onTouchEnd}
        onKeyDown={onKey}
      >
        {busy || done ? <span className="slide-spinner" aria-hidden="true" /> : <Icon.arrowR />}
      </button>
    </div>
  );
}
