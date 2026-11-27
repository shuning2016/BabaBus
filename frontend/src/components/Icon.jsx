/**
 * BabaBus icon set — Xuetang "plan A, slightly round": 24px grid, 2.2 stroke,
 * round caps/joins, currentColor so every icon inherits its button's colour.
 * Pure presentation; replaces the emoji that used to sit in buttons.
 */
const P = {
  heart: <path d="M12 20s-7.4-4.6-7.4-10.1A4.2 4.2 0 0 1 12 7.5a4.2 4.2 0 0 1 7.4 2.4C19.4 15.4 12 20 12 20z" />,
  star: <path d="M12 3.6l2.5 5.1 5.6.8-4.05 3.95.95 5.6L12 16.4l-5 2.65.95-5.6L3.9 9.5l5.6-.8z" />,
  alarm: (
    <>
      <circle cx="12" cy="13" r="7" />
      <path d="M12 9.6V13l2.3 1.6M4.6 5.4l2.6-2M19.4 5.4l-2.6-2" />
    </>
  ),
  bell: (
    <>
      <path d="M6.2 16.6V11a5.8 5.8 0 0 1 11.6 0v5.6l1.6 1.8H4.6z" />
      <path d="M10 20.6a2.2 2.2 0 0 0 4 0" />
    </>
  ),
  map: (
    <>
      <path d="M3.8 6.4l5.2-2.2 6 2.2 5.2-2.2v13.4l-5.2 2.2-6-2.2-5.2 2.2z" />
      <path d="M9 4.2v13.4M15 6.4v13.4" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-6.6-6.1-6.6-11.2a6.6 6.6 0 0 1 13.2 0C18.6 14.9 12 21 12 21z" />
      <circle cx="12" cy="9.8" r="2.4" />
    </>
  ),
  route: (
    <>
      <circle cx="6" cy="18" r="2.2" />
      <circle cx="18" cy="6" r="2.2" />
      <path d="M8.2 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.8" />
    </>
  ),
  edit: <path d="M4.5 19.5l1-4.2L15.6 5.2a2 2 0 0 1 2.9 0l.3.3a2 2 0 0 1 0 2.9L8.7 18.5zM13.6 7.2l3.2 3.2" />,
  trash: <path d="M4.8 7h14.4M9.6 7V5.2h4.8V7M6.6 7l.9 12.2a1.6 1.6 0 0 0 1.6 1.5h5.8a1.6 1.6 0 0 0 1.6-1.5L17.4 7M10.2 11v5.6M13.8 11v5.6" />,
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.2" />
      <path d="M15.4 15.4l4.6 4.6" />
    </>
  ),
  chevron: <path d="M6.5 9.5l5.5 5.5 5.5-5.5" />,
  back: <path d="M14.5 6.5L9 12l5.5 5.5" />,
  x: <path d="M7 7l10 10M17 7L7 17" />,
  minus: <path d="M6.5 12h11" />,
  download: <path d="M12 4.5v10.2M7.6 10.4l4.4 4.4 4.4-4.4M5.5 19.5h13" />,
  locate: (
    <>
      <circle cx="12" cy="12" r="6.2" />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
      <path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 11.2v5M12 7.8v.1" />
    </>
  ),
  check: <path d="M5.5 12.5l4.2 4.2 8.8-9" />,
  alert: <path d="M12 4.2L21 19.6H3zM12 10v4.4M12 17.2v.1" />,
  sleep: <path d="M5.5 8.5h5l-5 6h5M13.5 5h5l-5 6h5" />,
  bus: (
    <>
      <rect x="5" y="3.6" width="14" height="14" rx="3.4" />
      <path d="M5 11h14M8.4 7.2h7.2M7.4 17.6v2.2M16.6 17.6v2.2" />
      <circle cx="8.6" cy="14.3" r=".9" fill="currentColor" />
      <circle cx="15.4" cy="14.3" r=".9" fill="currentColor" />
    </>
  ),
  stop: (
    <>
      <path d="M12 21V10.4" />
      <rect x="6.6" y="3" width="10.8" height="7.4" rx="2.6" />
      <path d="M9.6 6.7h4.8M9 21h6" />
    </>
  ),
  phone: (
    <>
      <rect x="7" y="2.8" width="10" height="18.4" rx="2.8" />
      <path d="M10.8 17.8h2.4" />
    </>
  ),
  bellOff: (
    <>
      <path d="M8.4 5.6A5.8 5.8 0 0 1 17.8 11v4M6.2 9.8v6.8l-1.6 1.8h12.6M10 20.6a2.2 2.2 0 0 0 4 0" />
      <path d="M4 4l16 16" />
    </>
  ),
};

export default function Icon({ name, size = 20, className = '', strokeWidth = 2.2, title }) {
  return (
    <svg className={`ic ic-${name} ${className}`} width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}>
      {title && <title>{title}</title>}
      {P[name]}
    </svg>
  );
}

/** Empty-state illustration: a little paper bus under a cinnabar eave, the
 *  bus stop's teal sign beside it. Wheels spin, the eave bobs (CSS). */
export function EmptyArt({ kind = 'bus' }) {
  return (
    <svg className={`emptyart emptyart-${kind}`} width="148" height="96" viewBox="0 0 148 96" aria-hidden="true">
      <path className="ea-ground" d="M10 84h128" stroke="#DCE8DE" strokeWidth="3" strokeLinecap="round" />
      <path className="ea-eave" d="M28 22 Q72 2 116 22" fill="none" stroke="#E14B2A" strokeWidth="6" strokeLinecap="round" />
      <g className="ea-bus">
        <rect x="34" y="32" width="72" height="42" rx="12" fill="#FDFCF8" stroke="#2A3646" strokeWidth="3" />
        <rect x="42" y="40" width="22" height="14" rx="4" fill="#EAF4EE" stroke="#2A3646" strokeWidth="2.4" />
        <rect x="70" y="40" width="28" height="14" rx="4" fill="#EAF4EE" stroke="#2A3646" strokeWidth="2.4" />
        <path d="M40 62h60" stroke="#DCE8DE" strokeWidth="3" strokeLinecap="round" />
        <g className="ea-wheel" style={{ transformOrigin: '52px 76px' }}>
          <circle cx="52" cy="76" r="7" fill="#2A3646" /><path d="M52 71v10" stroke="#FDFCF8" strokeWidth="2" />
        </g>
        <g className="ea-wheel" style={{ transformOrigin: '90px 76px' }}>
          <circle cx="90" cy="76" r="7" fill="#2A3646" /><path d="M90 71v10" stroke="#FDFCF8" strokeWidth="2" />
        </g>
      </g>
      {kind === 'alarm' ? (
        <g className="ea-sign">
          <circle cx="126" cy="44" r="11" fill="#E8F4F2" stroke="#4FB3A9" strokeWidth="3" />
          <path d="M126 38.5v6l3.5 2.4" stroke="#4FB3A9" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        </g>
      ) : (
        <g className="ea-sign">
          <path d="M126 84V46" stroke="#2A3646" strokeWidth="3" strokeLinecap="round" />
          <rect x="116" y="30" width="20" height="16" rx="5" fill="#4FB3A9" />
          <path d="M121 38h10" stroke="#FDFCF8" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}
