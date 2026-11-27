import L from 'leaflet';
import { Circle, CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, ZoomControl, useMap, useMapEvents } from 'react-leaflet';
import { useEffect, useRef, useState } from 'react';
import { getArrivals } from '../api';
import { approxMetres } from '../geo';

// Xuetang palette: cinnabar = action/live, teal = routes & my location, ink = text
const ORANGE = '#E14B2A'; // cinnabar (name kept — used throughout as "the action colour")
const TEAL = '#4FB3A9';

/* Dead-reckoned bus motion ("the Uber way"). The displayed bus always CHASES a
   target with easing — new data moves the target, never the bus, so there are
   no jumps. The target = last real fix advanced toward the bus's destination
   stop at a deliberately conservative speed: undershooting means corrections
   are gentle forward speed-ups; overshooting would force backward slides. */
const SPEED_FACTOR = 0.6;  // predict at 60% of the ETA-implied speed
const PREDICT_CAP_S = 25;  // no fresh data for this long → pause (bus may be dwelling)
const CHASE_PER_S = 0.6;   // easing: close ~this fraction of the gap per second
const MAX_MPS = 16;        // never predict faster than ~58 km/h
const MAX_VISUAL_MPS = 25; // hard on-screen speed limit (~90 km/h): corrections
                           // move at bus speed, never as a supersonic slide
const GRACE_MS = 40000;    // keep a bus that vanished from one poll this long —
                           // blips (failed fetch, feed flicker) shouldn't delete it
const BACK_TOLERANCE_M = 80; // hold small backward corrections (dwell overshoot);
                             // beyond this, reality wins and the marker drives back
const M_PER_DEG = 111320;

/** Velocity (degrees/second) from a fix toward the destination stop at the
 *  ETA-implied speed, scaled down by SPEED_FACTOR. */
function velocityToward(fix, dest, etaS) {
  if (!dest || !etaS) return { vlat: 0, vlon: 0 };
  const cos = Math.cos((fix.lat * Math.PI) / 180);
  const dLatM = (dest.lat - fix.lat) * M_PER_DEG;
  const dLonM = (dest.lon - fix.lon) * M_PER_DEG * cos;
  const dist = Math.hypot(dLatM, dLonM);
  if (dist < 20) return { vlat: 0, vlon: 0 }; // basically at the stop — hold
  const mps = Math.min(MAX_MPS, (dist / etaS) * SPEED_FACTOR);
  return {
    vlat: ((dLatM / dist) * mps) / M_PER_DEG,
    vlon: ((dLonM / dist) * mps) / (M_PER_DEG * cos),
  };
}

// Small stroke bus glyph for map markers (same drawing as Icon "bus").
const BUS_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3.6" width="14" height="14" rx="3.4"/><path d="M5 11h14M7.4 17.6v2.2M16.6 17.6v2.2"/></svg>';

const busIcon = L.divIcon({
  className: '',
  html: `<div class="busmk-round">${BUS_SVG}</div>`,
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

const busChipIcon = (serviceNo) =>
  L.divIcon({
    className: '',
    html: `<div class="busmk">${BUS_SVG}<b>${serviceNo}</b></div>`,
    iconSize: [46, 22],
    iconAnchor: [23, 11],
  });

// Google-style teardrop pin for a picked location
const placeIcon = L.divIcon({
  className: '',
  html: `<svg width="30" height="40" viewBox="0 0 30 40" xmlns="http://www.w3.org/2000/svg">
    <path d="M15 0C6.7 0 0 6.7 0 15c0 10 15 25 15 25s15-15 15-25C30 6.7 23.3 0 15 0z" fill="${ORANGE}" stroke="#fff" stroke-width="2"/>
    <circle cx="15" cy="15" r="5.5" fill="#fff"/>
  </svg>`,
  iconSize: [30, 40],
  iconAnchor: [15, 40],
});

const myLocationIcon = L.divIcon({
  className: '',
  html: '<div class="mylocation"><div class="mylocation-halo"></div><div class="mylocation-dot"></div></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

/** Live GPS position, watched only while the map pane is on screen and the
 *  app is in the foreground (a running watch keeps the GPS radio awake). */
function useMyLocation(active) {
  const [fix, setFix] = useState(null);
  const [visible, setVisible] = useState(document.visibilityState !== 'hidden');
  useEffect(() => {
    const onVis = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  useEffect(() => {
    if (!active || !visible || !navigator.geolocation) return undefined;
    const id = navigator.geolocation.watchPosition(
      (pos) => setFix({ lat: pos.coords.latitude, lon: pos.coords.longitude, acc: pos.coords.accuracy }),
      () => {}, // denied / no fix: keep the last dot (or none) — the map still works
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [active, visible]);
  return fix;
}

/** Blue dot + light accuracy circle, like Google Maps. Non-interactive so taps
 *  fall through to the stops, buses and map underneath. */
function MyLocationDot({ fix }) {
  return (
    <>
      {fix.acc > 15 && fix.acc < 2000 && (
        <Circle center={[fix.lat, fix.lon]} radius={fix.acc} interactive={false}
          eventHandlers={{ add: (e) => e.target.bringToBack() }}
          pathOptions={{ color: TEAL, weight: 1, opacity: 0.4, fillColor: TEAL, fillOpacity: 0.12 }} />
      )}
      <Marker position={[fix.lat, fix.lon]} icon={myLocationIcon} interactive={false}
        keyboard={false} zIndexOffset={1000} />
    </>
  );
}

function FitBounds({ points }) {
  const map = useMap();
  const signature = JSON.stringify(points);
  useEffect(() => {
    const pts = JSON.parse(signature);
    if (pts.length === 1) map.setView(pts[0], 16);
    else if (pts.length > 1) map.fitBounds(pts, { padding: [40, 40] });
  }, [map, signature]);
  return null;
}

function ClickCatcher({ onPickPoint }) {
  useMapEvents({ click: (e) => onPickPoint(e.latlng.lat, e.latlng.lng) });
  return null;
}

function MoveCatcher({ onMapMove }) {
  useMapEvents({ moveend: (e) => { const c = e.target.getCenter(); onMapMove(c.lat, c.lng); } });
  return null;
}

/** Recompute the map size when its pane becomes visible (tabbed layout). */
function InvalidateOnActive({ active }) {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 80);
    return () => clearTimeout(t);
  }, [active, map]);
  return null;
}

/** Popup DOM for a moving bus: label + 🔔 quick-alarm button (raw Leaflet
 *  markers can't host JSX, so the popup is built by hand). */
function busPopupContent(bus, onQuickAlarmBus) {
  const div = document.createElement('div');
  const label = document.createElement('div');
  label.className = 'pop-label';
  label.innerHTML = `<strong>Bus ${bus.service_no}</strong> — heading to ${bus.toward}`;
  div.appendChild(label);
  if (onQuickAlarmBus) {
    const btn = document.createElement('button');
    btn.textContent = 'Alarm this bus (next 30 min)';
    btn.className = 'pop-cta';
    btn.onclick = () => {
      btn.textContent = '✓ Alarm set — watching its next stop';
      btn.classList.add('done');
      btn.disabled = true;
      onQuickAlarmBus(bus);
    };
    div.appendChild(btn);
  }
  return div;
}

/** Live buses as Leaflet markers in continuous dead-reckoned motion: each
 *  frame the displayed position eases toward (last fix + predicted advance),
 *  so buses move from their very first sample and data refreshes bend their
 *  velocity instead of jumping them. */
function AnimatedBuses({ buses, onQuickAlarmBus }) {
  const map = useMap();
  const store = useRef(new Map()); // id -> { marker, fix:{lat,lon,at}, vel, pos }
  const lastFrame = useRef(0);

  useEffect(() => {
    let raf;
    const tick = () => {
      const now = performance.now();
      const dt = Math.min((now - (lastFrame.current || now)) / 1000, 0.1);
      lastFrame.current = now;
      const k = Math.min(1, CHASE_PER_S * dt);
      store.current.forEach((m) => {
        const age = Math.min((now - m.fix.at) / 1000, PREDICT_CAP_S);
        const tgtLat = m.fix.lat + m.vel.vlat * age;
        const tgtLon = m.fix.lon + m.vel.vlon * age;
        let stepLat = (tgtLat - m.pos.lat) * k;
        let stepLon = (tgtLon - m.pos.lon) * k;
        const cosLat = Math.cos((m.pos.lat * Math.PI) / 180);
        const gapM = Math.hypot((tgtLat - m.pos.lat) * M_PER_DEG, (tgtLon - m.pos.lon) * M_PER_DEG * cosLat);
        // Hard speed limit: however large the correction, the marker moves at
        // plausible bus speed — big gaps become a drive, not a teleport-slide.
        const stepM = Math.hypot(stepLat * M_PER_DEG, stepLon * M_PER_DEG * cosLat);
        const maxM = MAX_VISUAL_MPS * dt;
        if (stepM > maxM) {
          const s = maxM / stepM;
          stepLat *= s;
          stepLon *= s;
        }
        // Small backward corrections are dwell overshoot — hold and let reality
        // catch up. But past BACK_TOLERANCE_M reality wins even backward:
        // vetoing forever left the marker stuck until the 500 m snap, which
        // showed as buses teleporting/"suddenly appearing" on a refresh.
        const backward = stepLat * m.vel.vlat + stepLon * m.vel.vlon < 0;
        if (!backward || gapM > BACK_TOLERANCE_M) {
          m.pos.lat += stepLat;
          m.pos.lon += stepLon;
          m.marker.setLatLng([m.pos.lat, m.pos.lon]);
        }
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const now = performance.now();
    const seen = new Set();
    buses.forEach((b) => {
      seen.add(b.id);
      const fix = { lat: b.lat, lon: b.lon, at: now };
      const vel = velocityToward(fix, b.dest, b.eta_s);
      const existing = store.current.get(b.id);
      if (existing) {
        existing.lastSeen = now;
        // Only accept the sample as a NEW fix if the bus actually moved.
        // Refreshes often re-serve the same position (cache / LTA cadence);
        // resetting the prediction to it would yank the marker backward and
        // make buses seesaw on every poll.
        if (approxMetres([b.lat, b.lon], [existing.fix.lat, existing.fix.lon]) > 8) {
          existing.fix = fix;
          existing.vel = vel;
        }
        // A big gap means stale data from a long background — snap, don't chase.
        if (approxMetres([b.lat, b.lon], [existing.pos.lat, existing.pos.lon]) > 500) {
          existing.pos = { lat: b.lat, lon: b.lon };
          existing.marker.setLatLng([b.lat, b.lon]);
        }
        if (!existing.marker.isPopupOpen()) {
          existing.marker.setPopupContent(busPopupContent(b, onQuickAlarmBus));
        }
      } else {
        // Fade new buses in: entering the feed's window is normal (LTA only
        // exposes the next ~3 arrivals per stop), but popping in reads as a bug.
        const marker = L.marker([b.lat, b.lon], { icon: busChipIcon(b.service_no), zIndexOffset: 500, opacity: 0 })
          .bindPopup(busPopupContent(b, onQuickAlarmBus))
          .addTo(map);
        setTimeout(() => marker.setOpacity(1), 60);
        store.current.set(b.id, { marker, fix, vel, pos: { lat: b.lat, lon: b.lon }, lastSeen: now });
      }
    });
    // Absent buses get a grace window before removal — a single failed poll or
    // feed flicker must not blink them off the map. (Prediction pauses on its
    // own via PREDICT_CAP_S while they wait.)
    store.current.forEach((m, id) => {
      if (!seen.has(id) && now - (m.lastSeen ?? 0) > GRACE_MS) {
        map.removeLayer(m.marker);
        store.current.delete(id);
      }
    });
  }, [buses, map]);

  useEffect(() => () => {
    store.current.forEach((m) => map.removeLayer(m.marker));
    store.current.clear();
  }, [map]);

  return null;
}

/** Popup body that loads a station's live arrivals when opened. Shows only
 *  "my watching buses" by default; chips toggle watching in/out. */
function StopArrivalsPopup({ stop, onAlarmStop, watchedBuses, onToggleWatchBus }) {
  const [services, setServices] = useState(null);
  const [error, setError] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let alive = true;
    getArrivals(stop.id)
      .then((d) => alive && setServices(d.services))
      .catch(() => alive && setError(true));
    return () => { alive = false; };
  }, [stop.id]);

  const isWatching = (s) => watchedBuses?.has(`${stop.id}:${s.service_no}`);
  const watching = (services || []).filter(isWatching);
  const visible = services ? (showAll || watching.length === 0 ? services : watching) : [];
  // Toggling while the full list is visible keeps it expanded, so picking the
  // first bus doesn't fold the popup while the user adds more.
  const toggle = (no) => {
    if (showAll || watching.length === 0) setShowAll(true);
    onToggleWatchBus && onToggleWatchBus(stop.id, stop.name, no);
  };

  return (
    <div className="stoppop">
      <div className="pop-head">
        <strong>{stop.name}</strong>
        <span className="pop-id">{stop.id}</span>
      </div>
      {error && <div className="pop-note">Couldn't load arrivals</div>}
      {!services && !error && <div className="skel-rows pop" aria-label="Loading arrivals"><i /><i /></div>}
      {services && services.length === 0 && <div className="pop-note">No services here</div>}
      {visible.map((s) => (
        <div key={s.service_no} className="pop-row">
          <button
            className={`svc-chip sm ${isWatching(s) ? 'on' : 'off'}`}
            title={isWatching(s) ? 'Watching — click to remove' : 'Click to add to my watching buses'}
            onClick={() => toggle(s.service_no)}>
            {s.service_no}
          </button>
          <span className="pop-etas">
            {s.etas.length === 0 && <i>no timing</i>}
            {s.etas.map((e, i) => (
              <span key={`${i}-${e}`} className={i === 0 ? 'lead' : ''}>{e <= 0 ? 'Arr' : `${e}m`}</span>
            ))}
          </span>
        </div>
      ))}
      {services && watching.length > 0 && watching.length < services.length && (
        <button className="showall pop" onClick={() => setShowAll(!showAll)}>
          {showAll ? '▴ Only my watching buses' : `▾ Show all ${services.length} buses`}
        </button>
      )}
      {onAlarmStop && (
        <button className="pop-cta" onClick={() => onAlarmStop(stop)}>
          Set alarm for this stop
        </button>
      )}
    </div>
  );
}

/* ---------- Scroll story: scrolling the route's stop list drives a bus along
   the line (scroll back = it drives back). Pure presentation of the route the
   app already fetched; the list and the marker talk through a tiny channel so
   scrolling never re-renders the map. ---------- */
const makeRide = () => ({ p: 0, subs: new Set(), set(p) { this.p = p; this.subs.forEach((f) => f(p)); } });

const rideIcon = (serviceNo) => L.divIcon({
  className: '',
  html: `<div class="busmk ride">${BUS_SVG}<b>${serviceNo}</b></div>`,
  iconSize: [46, 26],
  iconAnchor: [23, 13],
});

// For each stop, the polyline vertex nearest to it (polylines can be denser than stops)
function stopVertexIndex(route) {
  const line = route.polyline;
  let from = 0;
  return route.stops.map((s) => {
    let best = from;
    let bestD = Infinity;
    for (let i = from; i < line.length; i += 1) {
      const d = (line[i][0] - s.lat) ** 2 + (line[i][1] - s.lon) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    from = best; // stops are in route order — never search backwards
    return best;
  });
}

function rideIndex(route, vIdx, p) {
  const n = vIdx.length;
  if (!n) return p * (route.polyline.length - 1);
  const s = p * (n - 1);
  const i = Math.floor(s);
  const j = Math.min(n - 1, i + 1);
  return vIdx[i] + (vIdx[j] - vIdx[i]) * (s - i);
}

function pointAt(line, r) {
  const x = Math.max(0, Math.min(line.length - 1, r));
  const i = Math.floor(x);
  const j = Math.min(line.length - 1, i + 1);
  const f = x - i;
  return [line[i][0] + (line[j][0] - line[i][0]) * f, line[i][1] + (line[j][1] - line[i][1]) * f];
}

function RideBus({ route, ride }) {
  const map = useMap();
  useEffect(() => {
    const line = route.polyline;
    if (!line || line.length < 2) return undefined;
    const vIdx = stopVertexIndex(route);
    const travelled = L.polyline([line[0]], { color: TEAL, weight: 7, opacity: 1, interactive: false }).addTo(map);
    const marker = L.marker(line[0], { icon: rideIcon(route.service_no), zIndexOffset: 2000, interactive: false, keyboard: false }).addTo(map);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const update = (p) => {
      const r = rideIndex(route, vIdx, p);
      const pt = pointAt(line, r);
      marker.setLatLng(pt);
      travelled.setLatLngs([...line.slice(0, Math.floor(r) + 1), pt]);
      // keep the bus on screen as it drives out of view
      if (!map.getBounds().pad(-0.18).contains(pt)) map.panTo(pt, { animate: !reduce, duration: 0.35 });
    };
    ride.subs.add(update);
    update(ride.p);
    return () => { ride.subs.delete(update); map.removeLayer(travelled); map.removeLayer(marker); };
  }, [map, route, ride]);
  return null;
}

function RouteStory({ route, ride }) {
  const [idx, setIdx] = useState(0);
  const n = route.stops.length;
  useEffect(() => { ride.set(0); setIdx(0); }, [route, ride]);
  const onScroll = (e) => {
    const el = e.currentTarget;
    const max = el.scrollHeight - el.clientHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0;
    ride.set(p);
    setIdx(Math.round(p * (n - 1)));
  };
  return (
    <div className="routestory">
      <div className="rs-head">
        <span className="svc-plate">{route.service_no}</span>
        <span className="rs-title"><b>{route.stops[idx]?.name ?? 'Route'}</b><small>stop {Math.min(idx + 1, n)} of {n}</small></span>
        <span className="rs-hint">scroll to ride</span>
      </div>
      <div className="rs-progress" aria-hidden="true"><i style={{ width: `${n > 1 ? (idx / (n - 1)) * 100 : 0}%` }} /></div>
      <ol className="rs-list" onScroll={onScroll}>
        {route.stops.map((s, i) => (
          <li key={`${s.id}-${i}`} className={i < idx ? 'passed' : i === idx ? 'here' : ''}>
            <span className="rs-dot" aria-hidden="true" />
            <span className="rs-name">{s.name}</span>
            <span className="rs-road">{s.road}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function BusMap({
  target, stops = [], buses = [], active = true,
  onPickPoint, onMapMove, onAlarmStop, onQuickAlarm, onQuickAlarmBus,
  watchedBuses, onToggleWatchBus, center,
}) {
  const explore = !target;
  const points = explore
    ? (center ? [center] : stops.map((s) => [s.lat, s.lon]))
    : target.type === 'bus'
      ? target.positions.map((p) => [p.lat, p.lon])
      : target.route.polyline;
  const myFix = useMyLocation(active);
  // The nearby view centers on the GPS fix itself — the blue dot already marks
  // it, so only pin a center the user picked/searched somewhere else.
  const showPin = center && !(myFix && approxMetres(center, [myFix.lat, myFix.lon]) < 50);
  const ride = useRef(null);
  if (!ride.current) ride.current = makeRide();
  const routeView = !explore && target.type === 'route';

  return (
    <>
    <MapContainer center={points[0] ?? [1.2975, 103.854]} zoom={15} zoomControl={false}
      style={{ height: '100%', width: '100%' }}>
      <TileLayer
        attribution='<a href="https://www.onemap.gov.sg/" target="_blank" rel="noopener noreferrer">OneMap</a> &copy; contributors | <a href="https://www.sla.gov.sg/" target="_blank" rel="noopener noreferrer">Singapore Land Authority</a>'
        url="https://www.onemap.gov.sg/maps/tiles/Default/{z}/{x}/{y}.png"
        minZoom={11}
        maxZoom={19}
      />
      <ZoomControl position="bottomright" />
      <FitBounds points={points} />
      <InvalidateOnActive active={active} />
      {explore && onPickPoint && <ClickCatcher onPickPoint={onPickPoint} />}
      {explore && onMapMove && <MoveCatcher onMapMove={onMapMove} />}
      {explore && showPin && (
        <Marker position={center} icon={placeIcon}><Popup>Selected location</Popup></Marker>
      )}
      {myFix && <MyLocationDot fix={myFix} />}
      {explore && <AnimatedBuses buses={buses} onQuickAlarmBus={onQuickAlarmBus} />}
      {explore && stops.map((s) => (
        <CircleMarker key={s.id} center={[s.lat, s.lon]} radius={6}
          pathOptions={{ color: ORANGE, weight: 3, fillColor: '#fff', fillOpacity: 1 }}>
          <Popup><StopArrivalsPopup stop={s} onAlarmStop={onAlarmStop}
            watchedBuses={watchedBuses} onToggleWatchBus={onToggleWatchBus} /></Popup>
        </CircleMarker>
      ))}
      {!explore && target.type === 'bus' &&
        target.positions.map((p, i) => (
          <Marker key={i} position={[p.lat, p.lon]} icon={busIcon}>
            <Popup>
              <div className="pop-label"><strong>Bus {target.serviceNo}</strong> → {target.stopName}</div>
              {onQuickAlarm && (
                <button className="pop-cta"
                  onClick={(e) => {
                    e.currentTarget.textContent = '✓ Alarm set';
                    e.currentTarget.classList.add('done');
                    onQuickAlarm(target.serviceNo, target.stopId, target.stopName);
                  }}>
                  Alarm this bus (next 30 min)
                </button>
              )}
            </Popup>
          </Marker>
        ))}
      {!explore && target.type === 'route' && (
        <>
          <Polyline positions={target.route.polyline} pathOptions={{ color: TEAL, weight: 5, opacity: 0.35 }} />
          <RideBus route={target.route} ride={ride.current} />
          {target.route.stops.map((s) => (
            <CircleMarker key={s.id} center={[s.lat, s.lon]} radius={5}
              pathOptions={{ color: ORANGE, weight: 3, fillColor: '#fff', fillOpacity: 1 }}>
              <Popup><StopArrivalsPopup stop={s} onAlarmStop={onAlarmStop}
                watchedBuses={watchedBuses} onToggleWatchBus={onToggleWatchBus} /></Popup>
            </CircleMarker>
          ))}
        </>
      )}
    </MapContainer>
    {routeView && <RouteStory route={target.route} ride={ride.current} />}
    </>
  );
}
