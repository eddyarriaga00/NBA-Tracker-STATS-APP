import { useEffect, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { currentSeason, fromKey, getNbaScoreboard, getNflScoreboard, seasonOptions, toKey } from '../api/espn';
import { useCommentCounts } from '../components/Comments';
import GameCard, { GameTile } from '../components/GameCard';
import { useSetting } from '../lib/settings';
import MyTeamsToday from '../components/MyTeamsToday';
import OnThisDay from '../components/OnThisDay';
import GameWinners from '../components/GameWinners';
import TopPlayers from '../components/TopPlayers';
import LatestMoves from '../components/Moves';
import { CardExtras, useNextGames, useStreaks } from '../lib/cardExtras';
import { Icon } from '../components/icons';
import { Empty, ErrorState, PageTitle, SeasonPicker, Segmented, Skeleton } from '../components/ui';
import { SORTS, sectionGames, useGameSort } from '../lib/gameSort';
import { scoresDelay } from '../lib/livePolling';
import { relaxed, useScoresPush } from '../lib/livePush';
import PullToRefresh from '../components/PullToRefresh';
import Freshness from '../components/Freshness';
import { useFavorites } from '../lib/favorites';
import { useLeague } from '../lib/league';
import { useData } from '../lib/useData';

const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

const VIEWS = [
  { value: 'compact', label: 'Compact tiles', d: 'M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z' },
  { value: 'full', label: 'Detailed cards', d: 'M3 3h14v6H3zM3 11h14v6H3z' },
];

function ViewToggle({ value, onChange }) {
  return (
    <div role="group" aria-label="Layout" className="flex shrink-0 rounded-[9px] bg-fill p-[2px]">
      {VIEWS.map((v) => (
        <button
          key={v.value}
          aria-label={v.label}
          title={v.label}
          aria-pressed={value === v.value}
          onClick={() => onChange(v.value)}
          className={`grid h-[28px] w-[30px] place-items-center rounded-[7px] transition ${value === v.value ? 'bg-card text-label shadow-sm' : 'text-label-2'}`}
        >
          <svg aria-hidden width="15" height="15" viewBox="0 0 20 20"><path d={v.d} fill="currentColor" fillRule="evenodd" /></svg>
        </button>
      ))}
    </div>
  );
}

function GameGrid({ games, loading, error, reload, emptyTitle, emptySub, byDay = false }) {
  const rooms = useMemo(() => (games ?? []).map((g) => `${g.league}:game:${g.id}`), [games]);
  const counts = useCommentCounts(rooms);
  const { isFav } = useFavorites();
  const [mode, setMode] = useGameSort();
  const [view, setView] = useSetting('scoresView');
  const compact = view !== 'full';
  const fav = (g) => isFav(g.league, g.home.id) || isFav(g.league, g.away.id);

  if (loading && !games)
    return compact ? (
      <Skeleton className="h-[330px] !rounded-2xl" />
    ) : (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-[156px] !rounded-2xl" />)}
      </div>
    );
  if (error && !games) return <ErrorState error={error} onRetry={reload} />;
  if (!games.length) return <Empty title={emptyTitle} subtitle={emptySub} />;

  const sections = sectionGames(games, mode, { byDay, isFav: fav });
  let index = 0;
  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <Link to={`/${games[0].league}/standings`} className="mr-auto flex items-center gap-0.5 pl-1 text-[14px] font-semibold text-accent active:opacity-60">
          Standings
          <Icon.ChevronRight className="h-4 w-4" />
        </Link>
        <ViewToggle value={compact ? 'compact' : 'full'} onChange={setView} />
        {games.length > 1 && (
          <Segmented
            className="w-[168px] md:w-52"
            value={mode}
            onChange={setMode}
            options={Object.entries(SORTS).map(([value, s]) => ({ value, label: s.label }))}
          />
        )}
      </div>
      {sections.map((sec) => (
        <section key={sec.key} className="mb-5 last:mb-0">
          {sec.title && sections.length > 1 && (
            <h2 className="mb-1.5 flex items-center gap-1.5 px-1 text-[11.5px] font-semibold uppercase tracking-wide text-label-2 md:mb-2 md:text-[13px]">
              {sec.live && <span className="live-dot h-[7px] w-[7px] rounded-full bg-live" />}
              <span className={sec.live ? 'text-live' : ''}>{sec.title}</span>
              <span className="font-normal text-label-3">· {sec.games.length}</span>
            </h2>
          )}
          {compact ? (
            // Each game is its own rounded tile, so live/favourite rings follow the corners; a lone game fills the row.
            <div className="rise grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-2.5 xl:grid-cols-4">
              {sec.games.map((g) => (
                <GameTile key={g.id} g={g} favorite={fav(g)} comments={counts[`${g.league}:game:${g.id}`] ?? 0} className={sec.games.length === 1 ? 'col-span-full' : ''} />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3 xl:grid-cols-3">
              {sec.games.map((g) => (
                <GameCard key={g.id} g={g} index={index++} favorite={fav(g)} comments={counts[`${g.league}:game:${g.id}`] ?? 0} />
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

// ---------- NBA: pick a day ----------

function DateStrip({ selected, onSelect }) {
  const todayKey = toKey(new Date());
  const selKey = toKey(selected);
  const start = addDays(selected, -selected.getDay());
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));

  return (
    <div className="flex items-center gap-1">
      <button aria-label="Previous week" onClick={() => onSelect(addDays(selected, -7))} className="grid h-9 w-8 shrink-0 place-items-center rounded-full text-accent hover:bg-fill">
        <Icon.ChevronLeft className="h-5 w-5" />
      </button>
      <div className="grid flex-1 grid-cols-7 border-b border-sep">
        {days.map((d) => {
          const k = toKey(d);
          const sel = k === selKey;
          return (
            <button
              key={k}
              onClick={() => onSelect(d)}
              aria-current={sel ? 'date' : undefined}
              className={`relative flex flex-col items-center pb-[7px] pt-0.5 transition active:scale-95 ${sel ? 'text-accent' : k === todayKey ? 'text-label' : 'text-label-2'}`}
            >
              <span className={`num whitespace-nowrap text-[10px] font-medium md:text-[11.5px] ${sel ? '' : 'text-label-3'}`}>
                <span className="md:hidden">{d.getMonth() + 1}/{d.getDate()}</span>
                <span className="max-md:hidden">{d.toLocaleDateString([], { month: 'short', day: 'numeric' })}</span>
              </span>
              <span className="text-[15.5px] font-bold leading-tight md:text-[17px]">{d.toLocaleDateString([], { weekday: 'short' })}</span>
              <span aria-hidden className={`absolute bottom-0 h-[3px] w-6 rounded-full ${sel ? 'bg-accent' : ''}`} />
            </button>
          );
        })}
      </div>
      <button aria-label="Next week" onClick={() => onSelect(addDays(selected, 7))} className="grid h-9 w-8 shrink-0 place-items-center rounded-full text-accent hover:bg-fill">
        <Icon.ChevronRight className="h-5 w-5" />
      </button>
      <label className="relative grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full text-accent hover:bg-fill">
        <Icon.Calendar className="h-5 w-5" />
        <span className="sr-only">Pick a date</span>
        <input
          type="date"
          value={`${selKey.slice(0, 4)}-${selKey.slice(4, 6)}-${selKey.slice(6)}`}
          onChange={(e) => e.target.value && onSelect(fromKey(e.target.value.replaceAll('-', '')))}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}

function NbaScores() {
  const [params, setParams] = useSearchParams();
  const key = /^\d{8}$/.test(params.get('d') ?? '') ? params.get('d') : toKey(new Date());
  const date = useMemo(() => fromKey(key), [key]);
  const isToday = key === toKey(new Date());

  const nbaPush = useRef(false);
  const { data: polled, error, loading, reload, updatedAt } = useData((fresh) => getNbaScoreboard(key, { fresh }), [key], {
    pollMs: (d) => relaxed(scoresDelay(d), nbaPush.current),
    remember: `scores:nba:${key}`,
  });
  const games = useScoresPush('nba', polled, reload, nbaPush);

  const select = (d) => {
    const k = toKey(d);
    setParams(k === toKey(new Date()) ? {} : { d: k }, { replace: true });
  };
  const live = games?.filter((g) => g.status.state === 'in').length ?? 0;
  const streaks = useStreaks('nba', isToday);
  const anyFinal = isToday && !!games?.some((g) => g.status.state === 'post');
  const next = useNextGames('nba', { on: anyFinal, dateKey: key });
  const extras = useMemo(() => (isToday ? { streaks, next } : null), [isToday, streaks, next]);

  return (
    <div>
      <PullToRefresh onRefresh={reload} hint />
      <PageTitle
        eyebrow={date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}
        right={
          <>
            {live > 0 && <span className="rounded-full bg-live/12 px-2.5 py-1 text-[12px] font-semibold text-live">{live} Live</span>}
            {!isToday && (
              <button onClick={() => select(new Date())} className="rounded-full bg-fill px-3 py-1 text-[13px] font-semibold text-accent active:opacity-70">
                Today
              </button>
            )}
          </>
        }
      >
        Scores
      </PageTitle>
      <DateStrip selected={date} onSelect={select} />
      {live > 0 && <div className="mt-2 flex justify-end px-1"><Freshness updatedAt={updatedAt} error={error} /></div>}
      <div className="mt-4">
        {isToday && <MyTeamsToday games={games} league="nba" />}
        <CardExtras.Provider value={extras}>
          <GameGrid games={games} loading={loading} error={error} reload={reload} emptyTitle="No Games" emptySub="There are no NBA games on this day." />
        </CardExtras.Provider>
        <GameWinners lg="nba" games={games} />
        <TopPlayers lg="nba" games={games} label={isToday ? 'Today' : date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} />
        {isToday && <LatestMoves lg="nba" />}
        {isToday && <OnThisDay lg="nba" />}
      </div>
    </div>
  );
}

// ---------- NFL: pick a week ----------

function weekChipLabel(type, w) {
  if (type === '1') return w.label.replace('Preseason ', 'Pre ').replace('Week ', 'Wk ').replace('Hall of Fame Weekend', 'HOF');
  if (type === '3') return w.label.replace(' Round', '').replace('Conference Championship', 'Conf. Champ.');
  return w.short;
}

function NflScores() {
  const [params, setParams] = useSearchParams();
  const w = params.get('w');
  // A week from the link, if it's one that can exist (season type 1-3, week 1-25, a year ESPN covers).
  const asked = w && /^\d-\d+-\d{4}$/.test(w) ? (([type, week, year]) => ({ type, week, year }))(w.split('-')) : null;
  const sel = asked && asked.type >= 1 && asked.type <= 3 && asked.week >= 1 && asked.week <= 25 && asked.year >= 1999 && asked.year <= new Date().getFullYear() + 1 ? asked : null;
  const strip = useRef(null);

  const nflPush = useRef(false);
  const { data: polled, error, loading, reload, updatedAt } = useData((fresh) => getNflScoreboard(sel, { fresh }), [w], {
    pollMs: (d) => relaxed(scoresDelay(d?.games), nflPush.current),
    remember: `scores:nfl:${w ?? ''}`,
  });
  const pushed = useScoresPush('nfl', polled?.games, reload, nflPush);
  const data = useMemo(() => (polled ? { ...polled, games: pushed ?? polled.games } : polled), [polled, pushed]);

  const curKey = data ? `${data.type}-${data.week}` : null;
  const chips = useMemo(() => {
    if (!data) return [];
    return data.calendar
      .filter((c) => c.type !== '1' || data.type === '1')
      .flatMap((c) => c.weeks.map((wk) => ({ key: `${c.type}-${wk.week}`, type: c.type, week: wk.week, label: weekChipLabel(c.type, wk), detail: wk.detail })));
  }, [data]);

  useEffect(() => {
    const box = strip.current;
    const el = box?.querySelector('[data-active]');
    if (el) box.scrollLeft = el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2;
  }, [curKey, chips.length]);

  const pick = (c) => setParams({ w: `${c.type}-${c.week}-${data.year}` }, { replace: true });


  const current = chips.find((c) => c.key === curKey);
  const live = data?.games.filter((g) => g.status.state === 'in').length ?? 0;
  const idx = chips.findIndex((c) => c.key === curKey);
  const thisWeek = !sel && !!data;
  const streaks = useStreaks('nfl', thisWeek);
  const after = chips[idx + 1];
  const nextWeek = useMemo(() => (after ? { type: after.type, week: after.week, year: data.year } : null), [after?.key, data?.year]); // eslint-disable-line react-hooks/exhaustive-deps
  const anyFinal = thisWeek && data.games.some((g) => g.status.state === 'post');
  const next = useNextGames('nfl', { on: anyFinal && !!nextWeek, nextWeek });
  const extras = useMemo(() => (thisWeek ? { streaks, next } : null), [thisWeek, streaks, next]);
  // Finished games stay in the banner for the day they were played.
  const recent = (g) => g.status.state !== 'post' || new Date(g.date).toDateString() === new Date().toDateString();

  return (
    <div>
      <PullToRefresh onRefresh={reload} hint />
      <PageTitle
        eyebrow={current ? `${current.label.replace('Wk', 'Week')} · ${current.detail ?? ''}` : 'NFL'}
        right={
          <>
            {live > 0 && <span className="rounded-full bg-live/12 px-2.5 py-1 text-[12px] font-semibold text-live">{live} Live</span>}
            {w && (
              <button onClick={() => setParams({}, { replace: true })} className="rounded-full bg-fill px-3 py-1 text-[13px] font-semibold text-accent active:opacity-70">
                This Week
              </button>
            )}
            <SeasonPicker
              options={seasonOptions('nfl', 'scores')}
              value={Number(data?.year ?? sel?.year ?? currentSeason('nfl'))}
              onChange={(yr) => setParams(yr === currentSeason('nfl') ? {} : { w: `2-1-${yr}` }, { replace: true })}
            />
          </>
        }
      >
        Scores
      </PageTitle>

      <div className="flex items-center gap-1">
        <button aria-label="Previous week" disabled={idx <= 0} onClick={() => pick(chips[idx - 1])} className="grid h-9 w-8 shrink-0 place-items-center rounded-full text-accent hover:bg-fill disabled:opacity-30">
          <Icon.ChevronLeft className="h-5 w-5" />
        </button>
        <div ref={strip} className="no-scrollbar relative flex flex-1 gap-1 overflow-x-auto border-b border-sep">
          {chips.map((c) => (
            <button
              key={c.key}
              data-active={c.key === curKey || undefined}
              aria-current={c.key === curKey ? 'true' : undefined}
              onClick={() => pick(c)}
              className={`relative flex shrink-0 flex-col items-center px-2 pb-[7px] pt-0.5 transition active:scale-95 ${c.key === curKey ? 'text-accent' : 'text-label-2'}`}
            >
              <span className={`num whitespace-nowrap text-[10px] font-medium md:text-[11.5px] ${c.key === curKey ? '' : 'text-label-3'}`}>{c.detail || '\u00a0'}</span>
              <span className="whitespace-nowrap text-[15.5px] font-bold leading-tight md:text-[17px]">{c.label}</span>
              <span aria-hidden className={`absolute bottom-0 h-[3px] w-6 rounded-full ${c.key === curKey ? 'bg-accent' : ''}`} />
            </button>
          ))}
          {!chips.length && <Skeleton className="h-8 w-full" />}
        </div>
        <button aria-label="Next week" disabled={idx < 0 || idx >= chips.length - 1} onClick={() => pick(chips[idx + 1])} className="grid h-9 w-8 shrink-0 place-items-center rounded-full text-accent hover:bg-fill disabled:opacity-30">
          <Icon.ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {live > 0 && <div className="mt-2 flex justify-end px-1"><Freshness updatedAt={updatedAt} error={error} /></div>}
      <div className="mt-4">
        {loading && !data ? (
          <GameGrid loading />
        ) : error && !data ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data.games.length ? (
          <Empty title="No Games" subtitle="There are no NFL games this week." />
        ) : (
          <>
            {thisWeek && <MyTeamsToday games={data.games} league="nfl" filter={recent} />}
            <CardExtras.Provider value={extras}>
              <GameGrid games={data.games} byDay />
            </CardExtras.Provider>
            <GameWinners lg="nfl" games={data.games} />
            <TopPlayers lg="nfl" games={data.games} label={current?.label.replace('Wk', 'Week') ?? ''} />
            {thisWeek && <LatestMoves lg="nfl" />}
            {thisWeek && <OnThisDay lg="nfl" />}
          </>
        )}
        {data?.byes?.length > 0 && (
          <p className="mt-2 px-1 text-[13px] text-label-2">
            <span className="font-semibold">Bye:</span> {data.byes.join(', ')}
          </p>
        )}
      </div>
    </div>
  );
}

export default function Scores() {
  const lg = useLeague();
  return lg === 'nfl' ? <NflScores /> : <NbaScores />;
}
