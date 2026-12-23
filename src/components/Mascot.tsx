import { isChristmas } from '../lib/season';

export type MascotMood = 'idle' | 'happy' | 'sad';

/**
 * Burbu, la mascota de BurbuClean, como SVG en línea para poder animar sus partes:
 * parpadea, saluda con la mano derecha y cambia de cara según `mood`.
 * El dibujo base es src/assets/brand/burbu-mascota.svg.
 */
export function Mascot({ mood = 'idle', className = '' }: { mood?: MascotMood; className?: string }) {
  return (
    <svg viewBox="0 0 400 400" className={`mascot mascot-${mood} ${className}`} aria-hidden="true">
      <defs>
        <path id="m-body" d="M200 112c70 0 118 50 118 120c0 58-44 92-118 92s-118-34-118-92c0-70 48-120 118-120z" />
        <g id="m-foam">
          <circle cx="168" cy="118" r="30" /><circle cx="206" cy="98" r="36" /><circle cx="246" cy="112" r="30" />
          <circle cx="274" cy="138" r="22" /><circle cx="140" cy="140" r="20" />
        </g>
        <circle id="m-hand-l" cx="104" cy="292" r="27" />
        <circle id="m-hand-r" cx="296" cy="292" r="27" />
        <g id="m-drops"><circle cx="330" cy="88" r="14" /><circle cx="354" cy="128" r="9" /><circle cx="62" cy="176" r="11" /></g>
      </defs>

      <g fill="#1C92E8" stroke="#1C92E8" strokeWidth="28" strokeLinejoin="round" transform="translate(5 11)">
        <use href="#m-body" /><use href="#m-foam" /><use href="#m-hand-l" /><use href="#m-drops" />
      </g>
      <g fill="#0B4FA8" stroke="#0B4FA8" strokeWidth="28" strokeLinejoin="round">
        <use href="#m-body" /><use href="#m-foam" /><use href="#m-hand-l" /><use href="#m-drops" />
      </g>
      <use href="#m-body" fill="#CFEAFF" />
      <use href="#m-hand-l" fill="#BFE2FF" />
      <g fill="#FFFFFF"><use href="#m-foam" /><use href="#m-drops" /></g>

      <path d="M118 214c4-30 22-54 48-64" fill="none" stroke="#FFFFFF" strokeWidth="13" strokeLinecap="round" />
      <circle cx="114" cy="244" r="6.5" fill="#FFFFFF" />
      <path d="M90 283a16 16 0 0 1 12-10" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" />
      <path d="M322 84a8 8 0 0 1 6-6" fill="none" stroke="#9FD3FA" strokeWidth="4" strokeLinecap="round" />
      <path d="M184 92a20 20 0 0 1 16-14" fill="none" stroke="#D6EEFF" strokeWidth="7" strokeLinecap="round" />

      {/* Mano derecha aparte, delante del cuerpo, para poder saludar */}
      <g className="mascot-wave">
        <use href="#m-hand-r" fill="#1C92E8" stroke="#1C92E8" strokeWidth="28" transform="translate(5 11)" />
        <use href="#m-hand-r" fill="#0B4FA8" stroke="#0B4FA8" strokeWidth="28" />
        <use href="#m-hand-r" fill="#BFE2FF" />
        <path d="M282 283a16 16 0 0 1 12-10" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" />
      </g>

      <ellipse cx="128" cy="266" rx="17" ry="10" fill="#7CC4F5" opacity="0.75" className="mascot-cheek" />
      <ellipse cx="272" cy="266" rx="17" ry="10" fill="#7CC4F5" opacity="0.75" className="mascot-cheek" />

      {mood === 'happy' ? (
        <g fill="none" stroke="#0B2E5C" strokeWidth="9" strokeLinecap="round">
          {/* Ojos sonrientes ^ ^ y boca abierta */}
          <path d="M142 236q18-26 36 0" /><path d="M222 236q18-26 36 0" />
          <path d="M178 258q22 34 44 0z" fill="#0B2E5C" strokeLinejoin="round" />
        </g>
      ) : (
        <>
          <g className="mascot-eyes">
            <ellipse cx="160" cy="232" rx="17" ry="21" fill="#0B2E5C" />
            <ellipse cx="240" cy="232" rx="17" ry="21" fill="#0B2E5C" />
            <circle cx="166" cy="224" r="6.5" fill="#FFFFFF" /><circle cx="155" cy="240" r="3" fill="#FFFFFF" />
            <circle cx="246" cy="224" r="6.5" fill="#FFFFFF" /><circle cx="235" cy="240" r="3" fill="#FFFFFF" />
          </g>
          {mood === 'sad' ? (
            <g fill="none" stroke="#0B2E5C" strokeLinecap="round">
              <path d="M138 202l30 -10M262 202l-30 -10" strokeWidth="7" />
              <path d="M184 274q16 -14 32 0" strokeWidth="8" />
              <path d="M262 252q-8 14 0 22q8-8 0-22z" fill="#7CC4F5" stroke="#0B4FA8" strokeWidth="4" strokeLinejoin="round" className="mascot-tear" />
            </g>
          ) : (
            <path d="M184 262q16 16 32 0" fill="none" stroke="#0B2E5C" strokeWidth="8" strokeLinecap="round" />
          )}
        </>
      )}

      {isChristmas() && (
        <g transform="translate(410 0) scale(-1 1)" strokeLinejoin="round" stroke="#0B4FA8" strokeWidth="9">
          <path d="M136 92C146 36 190 4 238 14c34 7 58 30 62 62l-24 -8c-4 -8 -8 -12 -14 -14c8 14 12 26 14 40z" fill="#DC2626" />
          <circle cx="298" cy="82" r="17" fill="#FFFFFF" />
          <rect x="120" y="80" width="170" height="34" rx="17" fill="#FFFFFF" />
        </g>
      )}
    </svg>
  );
}
