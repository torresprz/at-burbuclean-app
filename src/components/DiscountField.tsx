import type { DiscountType } from '../lib/domain';
import { onlyNumber } from '../lib/format';

const TYPES: { value: DiscountType; label: string }[] = [
  { value: 'pesos', label: 'Pesos' },
  { value: 'porcentaje', label: 'Porcentaje' },
];

/** Descuento a mano en pesos o porcentaje. Cambiar de tipo borra el valor. */
export function DiscountField({ label, type, value, onChange }: { label: string; type: DiscountType; value: string; onChange: (type: DiscountType, value: string) => void }) {
  const pesos = type === 'pesos';
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="seg seg-2" role="group" aria-label="Tipo de descuento">
        {TYPES.map((t) => (
          <button key={t.value} type="button" className={'seg-btn' + (type === t.value ? ' active' : '')} aria-pressed={type === t.value}
            onClick={() => { if (t.value !== type) onChange(t.value, ''); }}>
            {t.label}
          </button>
        ))}
      </div>
      <div className={'input-affix' + (pesos ? '' : ' suffix')}>
        <span aria-hidden="true">{pesos ? '$' : '%'}</span>
        <input type="text" inputMode={pesos ? 'decimal' : 'numeric'} className="input mono" autoComplete="off" maxLength={8}
          aria-label={pesos ? 'Descuento en pesos' : 'Descuento en porcentaje'} value={value} placeholder="Sin descuento"
          onChange={(e) => onChange(type, onlyNumber(e.target.value, pesos))} />
      </div>
    </div>
  );
}
