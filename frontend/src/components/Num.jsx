import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../fx';

/**
 * Bouncy counting number. When `value` changes it counts from the old value
 * to the new one (ease-out), then the digits land with a spring bounce.
 * First mount counts up from `from` (default 0). Display only — the number
 * shown always settles on exactly `value`.
 */
export default function Num({ value, from = 0, duration = 520, className = '' }) {
  const [shown, setShown] = useState(() => (reducedMotion() ? value : from));
  const [landKey, setLandKey] = useState(0);
  const shownRef = useRef(shown);
  shownRef.current = shown;

  useEffect(() => {
    if (reducedMotion() || typeof value !== 'number') { setShown(value); return undefined; }
    const start = shownRef.current;
    if (start === value) return undefined;
    let raf;
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / duration);
      const eased = 1 - (1 - k) ** 3;
      const v = Math.round(start + (value - start) * eased);
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
      else setLandKey((n) => n + 1);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return (
    <span className={`num ${className}`} aria-label={String(value)}>
      {String(shown).split('').map((d, i) => (
        <span key={`${landKey}-${i}`} className="num-d" style={{ '--i': i }} aria-hidden="true">{d}</span>
      ))}
    </span>
  );
}
