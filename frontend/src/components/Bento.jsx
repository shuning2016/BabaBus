import { useEffect, useState } from 'react';
import { getArrivals } from '../api';
import Icon from './Icon';
import Num from './Num';
import { reducedMotion } from '../fx';

const POLL_MS = 15000;

/**
 * Home bento grid (top of the Favourite tab). Display-only summary of data the
 * app already has; every tile is a shortcut to an existing view.
 *   big tile   — next-bus countdown: a running alarm's soonest bus, else the
 *                first watched bus (My Buses), else the first saved stop, else
 *                the nearest stop. Tap = show that bus on the map.
 *   small tiles — Alarms · Nearby · Favourites · Map (tap = open that tab /
 *                scroll to the list).
 */
export default function Bento({
  favourites, schedules, activeAlarms, stops, areaBuses, onGo, onShowBus, onShowFavs,
}) {
  const busFavs = favourites.filter((f) => f.service_no);
  const stopFavs = favourites.filter((f) => !f.service_no);
  const favStopCount = new Set(favourites.map((f) => f.stop_id)).size;

  // Which stop feeds the countdown when no alarm is running
  const sourceStop = busFavs[0]?.stop_id ?? stopFavs[0]?.stop_id ?? stops[0]?.id ?? null;
  const sourceKind = busFavs[0] ? 'My bus' : stopFavs[0] ? 'Saved stop' : 'Nearest stop';
  const watchedHere = new Set(busFavs.filter((f) => f.stop_id === sourceStop).map((f) => f.service_no));

  const [arr, setArr] = useState(null);
  useEffect(() => {
    if (!sourceStop) { setArr(null); return undefined; }
    let alive = true;
    const load = () => getArrivals(sourceStop).then((d) => alive && setArr(d)).catch(() => {});
    load();
    const t = setInterval(load, POLL_MS);
    return () => { alive = false; clearInterval(t); };
  }, [sourceStop]);

  // Running alarm wins; otherwise the soonest watched (or any) bus at the source stop
  const live = activeAlarms.find((a) => a.buses.length);
  let next = null;
  if (live) {
    const b = live.buses[0];
    next = { kind: 'Alarm running', service: b.service_no, etas: b.etas, stopId: live.schedule.stop_id, stopName: live.stopName };
  } else if (arr) {
    const pool = arr.services.filter((s) => s.etas.length && (!watchedHere.size || watchedHere.has(s.service_no)));
    const pick = (pool.length ? pool : arr.services.filter((s) => s.etas.length))
      .slice().sort((a, b) => a.etas[0] - b.etas[0])[0];
    if (pick) next = { kind: sourceKind, service: pick.service_no, etas: pick.etas, stopId: sourceStop, stopName: arr.stop_name, positions: pick.bus_positions };
  }

  const enabled = schedules.filter((s) => s.enabled).length;
  const nearest = stops[0];
  const eta0 = next?.etas[0];
  // progress toward the stop over a 20-minute horizon (teal = progress)
  const pct = eta0 == null ? 0 : Math.max(4, Math.min(100, 100 - (eta0 / 20) * 100));

  return (
    <div className="bento">
      <button className={`bento-tile bento-big ${eta0 != null && eta0 <= 3 ? 'soon' : ''}`}
        onClick={() => next && onShowBus(next.stopId, next.service, next.positions || [], next.stopName)}
        disabled={!next}>
        <span className="bento-cap"><Icon name="bus" size={14} /> Next bus · {next ? next.kind : 'waiting for data'}</span>
        {next ? (
          <>
            <span className="bento-count">
              {eta0 <= 0 ? <span className="arr">Arr</span> : <><Num value={eta0} className="big" /><small>min</small></>}
            </span>
            <span className="bento-line">
              <span className="svc-plate">{next.service}</span>
              <span className="bento-to">to <strong>{next.stopName}</strong></span>
            </span>
            <span className="bento-track" aria-hidden="true">
              <span className="bento-fill" style={{ width: `${pct}%` }} />
              <span className="bento-bus" style={{ left: `${pct}%` }}><Icon name="bus" size={14} /></span>
              <span className="bento-stop"><Icon name="stop" size={14} /></span>
            </span>
            {next.etas.length > 1 && (
              <span className="bento-then">then {next.etas.slice(1, 3).map((e, i) => (
                <span key={i}><Num value={e} /> min</span>
              ))}</span>
            )}
          </>
        ) : (
          <span className="bento-empty">Watch a bus or save a stop and its countdown lives here.</span>
        )}
      </button>

      <button className={`bento-tile bento-alarm ${activeAlarms.length ? 'live' : ''}`} onClick={() => onGo('alarms')}>
        <span className="bento-ic"><Icon name="bell" size={20} /></span>
        <span className="bento-n"><Num value={enabled} /></span>
        <span className="bento-lbl">{activeAlarms.length ? `${activeAlarms.length} running now` : enabled === 1 ? 'alarm set' : 'alarms set'}</span>
      </button>

      <button className="bento-tile bento-near" onClick={() => onGo('nearby')}>
        <span className="bento-ic"><Icon name="pin" size={20} /></span>
        <span className="bento-n"><Num value={stops.length} /></span>
        <span className="bento-lbl">{nearest ? <>{stops.length === 1 ? 'stop' : 'stops'} · <b>{nearest.name}</b>{nearest.distance_m != null && ` ${nearest.distance_m} m`}</> : 'stops nearby'}</span>
      </button>

      <button className="bento-tile bento-fav" onClick={onShowFavs}>
        <span className="bento-ic"><Icon name="heart" size={20} /></span>
        <span className="bento-n"><Num value={favStopCount} /></span>
        <span className="bento-lbl">{busFavs.length
          ? `${favStopCount === 1 ? 'stop' : 'stops'} · ${busFavs.length} ${busFavs.length === 1 ? 'bus' : 'buses'} watched`
          : favStopCount === 1 ? 'favourite stop' : 'favourite stops'}</span>
      </button>

      <button className="bento-tile bento-map" onClick={() => onGo('map')}>
        <span className="bento-ic"><Icon name="map" size={20} /></span>
        <span className="bento-n"><Num value={areaBuses.length} /></span>
        <span className="bento-lbl">buses moving near you</span>
        <svg className="bento-route" viewBox="0 0 120 40" aria-hidden="true">
          <path d="M4 32 C30 32 30 8 60 8 S90 32 116 20" />
          {reducedMotion()
            ? <circle r="4" cx="60" cy="8" className="bento-dot" />
            : <circle r="4" className="bento-dot"><animateMotion dur="4s" repeatCount="indefinite" path="M4 32 C30 32 30 8 60 8 S90 32 116 20" /></circle>}
        </svg>
      </button>
    </div>
  );
}
