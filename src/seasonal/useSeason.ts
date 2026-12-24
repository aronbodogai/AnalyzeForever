import { useEffect, useState } from 'react';
import { seasonOn, SEASON_IDS } from './calendar';

/** On a development server, `?season=halloween` shows that look on any day. */
function today() {
  const wanted = import.meta.env.DEV ? new URLSearchParams(location.search).get('season') : null;
  return SEASON_IDS.find((id) => id === wanted) ?? seasonOn(new Date());
}

/** Today's seasonal look. Checked every minute, so a page left open changes at midnight. */
export function useSeason() {
  const [season, setSeason] = useState(today);
  useEffect(() => {
    const timer = setInterval(() => setSeason(today()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return season;
}

const STORE = 'af.snow';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Whether snow falls: on, unless the visitor turned it off here or asks their system for less motion. */
export function useSnow() {
  const [snow, setSnow] = useState(() => localStorage.getItem(STORE) !== 'off' && !reduced());
  return [snow, () => {
    localStorage.setItem(STORE, snow ? 'off' : 'on');
    setSnow(!snow);
  }] as const;
}
