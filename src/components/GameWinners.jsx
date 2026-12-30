import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getGameWinner } from '../api/espn';
import { useSetting } from '../lib/settings';
import { useSeen } from '../lib/useSeen';
import { Card, Headshot, Skeleton, TeamLogo } from './ui';

const RULE = {
  nba: 'The basket or free throw that put the winner ahead for good in the last 30 seconds.',
  nfl: 'The score that put the winner ahead for good in the last 2 minutes or overtime.',
};

/** The late scores that decided a day's (NBA) or week's (NFL) finished games, closest to the buzzer first. */
export default function GameWinners({ lg, games }) {
  const [ref, seen] = useSeen();
  const [spoilerFree] = useSetting('spoilerFree');
  const [shown, setShown] = useState(false); // spoiler-free: tap to reveal
  const hidden = spoilerFree && !shown;
  const ids = (games ?? []).filter((g) => g.status.state === 'post' && !g.status.postponed && !g.status.noScore).map((g) => g.id).sort().join(',');
  const key = `${lg}:${ids}`;
  const open = !!(seen && ids && !hidden);
  const [state, setState] = useState({ key: '', list: [], left: 0, failed: 0 });
  const gamesRef = useRef(games);
  gamesRef.current = games;
  useEffect(() => {
    if (!open) return;
    let alive = true;
    const want = new Set(ids.split(','));
    const todo = gamesRef.current.filter((g) => want.has(g.id));
    setState({ key, list: [], left: todo.length, failed: 0 });
    let i = 0;
    const worker = async () => {
      while (alive && i < todo.length) {
        const w = await getGameWinner(lg, todo[i++]).catch(() => undefined);
        if (!alive) return;
        setState((s) => ({ ...s, list: w ? [...s.list, w] : s.list, left: s.left - 1, failed: s.failed + (w === undefined ? 1 : 0) }));
      }
    };
    for (let n = 0; n < 3; n++) worker();
    return () => { alive = false; };
  }, [open, key, ids, lg]);

  // Always the same element, so the scroll watcher keeps watching it once games end.
  if (!ids) return <section ref={ref} />;
  const mine = state.key === key ? state : null;
  const list = [...(mine?.list ?? [])].sort((a, b) => a.secs - b.secs);
  const loading = !mine || mine.left > 0;
  return (
    <section ref={ref} className="mt-6">
      <h2 className="mb-1.5 px-1 text-[11.5px] font-semibold uppercase tracking-wide text-label-2 md:text-[13px]">Game winners</h2>
      {hidden ? (
        <Card className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-[13.5px] text-label-2">Hidden while spoiler-free is on.</span>
          <button onClick={() => setShown(true)} className="rounded-full bg-fill px-3 py-1 text-[13px] font-semibold text-accent active:opacity-70">Show</button>
        </Card>
      ) : list.length ? (
        <Card className="rise divide-y divide-sep overflow-hidden">
          {list.map((w) => (
            <div key={w.gameId} className="flex items-center">
              {w.playerId ? (
                <Link to={`/${lg}/player/${w.playerId}`} aria-label={`${w.name} profile`} className="shrink-0 py-2.5 pl-3.5 active:opacity-60 md:pl-4">
                  <Headshot src={w.headshot} size={44} />
                </Link>
              ) : (
                <span className="shrink-0 py-2.5 pl-3.5 md:pl-4"><Headshot src={null} size={44} /></span>
              )}
              <Link to={`/${lg}/game/${w.gameId}`} className="min-w-0 flex-1 py-2.5 pl-3 pr-3.5 active:bg-fill">
                <span className="block break-words text-[15px] font-semibold">{w.name}</span>
                <span className="block break-words text-[12.5px] leading-snug text-label">{w.what}</span>
                <span className="num mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11.5px] text-label-2">
                  <TeamLogo abbr={w.teamAbbr} size={14} league={lg} />
                  <span>{w.result}</span>
                  <span className="font-semibold text-accent">{w.when}</span>
                </span>
              </Link>
            </div>
          ))}
        </Card>
      ) : loading ? (
        <Skeleton className="h-[72px] !rounded-2xl" />
      ) : (
        <Card className="px-4 py-3 text-[13.5px] text-label-2">{mine.failed ? 'Some games couldn’t be checked. Try again in a bit.' : 'No game winners in these games.'}</Card>
      )}
      {!hidden && <p className="mt-1.5 px-1 text-[11.5px] leading-snug text-label-3">{RULE[lg]}</p>}
    </section>
  );
}
