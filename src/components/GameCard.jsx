import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, LiveBadge, TeamLogo } from './ui';
import { Icon } from './icons';
import FootballField from './FootballField';
import { gameHeat } from '../lib/excitement';
import { useSpoilers } from '../lib/settings';
import { nextLabel, useCardExtras, usePregame } from '../lib/cardExtras';
import { useSeen } from '../lib/useSeen';
import { edgeColor } from '../lib/color';
import { useTheme } from '../lib/theme';
import RollingNumber from './RollingNumber';
import { MORPH_NAME, seedGame, setMorph, useMorph } from '../lib/morph';

const lastName = (n = '') => n.split(' ').slice(1).join(' ') || n;

function Streak({ s }) {
  return <span className={`font-semibold ${s[0] === 'W' ? 'text-[#30a46c]' : s[0] === 'L' ? 'text-live' : ''}`}>{s}</span>;
}

const md = (d) => {
  const x = new Date(d);
  return Number.isNaN(x.getTime()) ? '' : `${x.getMonth() + 1}/${x.getDate()}`;
};

function Form({ form }) {
  return (
    <span className="mt-[3px] flex gap-[3px]" aria-label="Last games, oldest first">
      {form.map((f, i) => (
        <span
          key={i}
          title={`${md(f.date)} ${f.r} ${f.atVs ?? ''} ${f.opp ?? ''} ${f.score ?? ''}`.replace(/\s+/g, ' ').trim()}
          className="flex w-[31px] flex-col items-center gap-[2px]"
        >
          <span className={`h-[7px] w-[7px] rounded-full ${f.r === 'W' ? 'bg-[#30a46c]' : 'border-[1.5px] border-live'}`} />
          <span className="text-[9.5px] leading-none text-label-3 num">{md(f.date)}</span>
        </span>
      ))}
    </span>
  );
}

// A game can list six local channels; the card names the first and counts the rest.
// Every channel is listed; long lists wrap.
const shortBroadcast = (b) => String(b ?? '').split(/,\s*/).filter(Boolean).join(', ');

function Injuries({ inj }) {
  const groups = [
    { list: inj.out ?? [], word: 'out', dot: 'bg-live' },
    { list: inj.gtd ?? [], word: 'GTD', dot: 'bg-[#ffcc00]' },
  ].filter((x) => x.list.length);
  return groups.map((x) => (
    <span key={x.word} title={x.list.map((i) => `${i.name}: ${i.status}`).join('\n')} className="mt-1 flex items-start gap-1 text-[11px] font-semibold leading-[14px] text-label-2">
      <span className={`mt-[3.5px] h-[7px] w-[7px] shrink-0 rounded-full ${x.dot}`} />
      <span className="min-w-0 break-words">{x.list.map((i) => i.name).join(', ')} {x.word}</span>
    </span>
  ));
}

function TeamRow({ t, state, dim, hasBall, redZone, hide, extra, edge, noScore }) {
  const showScore = state !== 'pre' && t.score != null && !hide && !noScore;
  return (
    <div className="relative flex items-center gap-3">
      {/* The winner's side of the card carries a thin edge in the team's colour. */}
      {edge && <span aria-hidden className="absolute -bottom-0.5 -left-3.5 -top-0.5 w-[3.5px] rounded-r-full md:-left-4" style={{ background: edge }} />}
      <TeamLogo abbr={t.abbr} size={26} className="md:h-[30px] md:w-[30px]" />
      <div className="min-w-0 flex-1">
        <div className={`flex items-center gap-1.5 min-w-0 [overflow-wrap:anywhere] text-[15px] font-semibold leading-tight md:text-[17px] ${dim ? 'text-label-2' : ''}`}>
          {t.name}
          {hasBall && (
            <span
              title="Possession"
              className={`inline-block h-[9px] w-[14px] rounded-[50%] ${redZone ? 'bg-live' : 'bg-[#8b5a2b]'}`}
            />
          )}
        </div>
        {/* Records update after a game ends, so they'd spoil the result. */}
        <div className={`flex gap-1.5 min-w-0 [overflow-wrap:anywhere] text-[11px] text-label-2 num md:text-[12px] items-center`}>
          {hide ? '\u00a0' : (
            <>
              <span>{t.record}</span>
              {extra?.streak && <><span className="text-label-3">·</span><Streak s={extra.streak} /></>}
              {extra?.next && <><span className="text-label-3">·</span><span className="min-w-0 [overflow-wrap:anywhere]">Next {nextLabel(extra.next)}</span></>}
            </>
          )}
        </div>
        {/* Last games get their own line so their dates always fit next to an injury note. */}
        {!hide && extra?.form?.length > 0 && <Form form={extra.form} />}
        {state === 'pre' && extra?.inj && <Injuries inj={extra.inj} />}
        </div>
      {showScore && (
        <div className="flex items-center gap-1.5">
          {state === 'in' ? (
            <RollingNumber value={t.score} className="num font-display text-[22px] font-bold tracking-tight md:text-[26px]" />
          ) : (
            <span className={`num font-display text-[22px] font-bold leading-none tracking-tight md:text-[26px] ${dim ? 'text-label-3' : ''}`}>{t.score}</span>
          )}
          <span
            className={`h-0 w-0 border-y-[5px] border-r-[6px] border-y-transparent ${
              state === 'post' && t.winner ? 'border-r-label' : 'border-r-transparent'
            }`}
          />
        </div>
      )}
    </div>
  );
}

// "in 2h 15m" next to the start time, for games later today.
function useNow(ms) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

export function countdownText(start, now) {
  const left = start - now;
  if (left <= 60_000) return 'Starting soon';
  const mins = Math.ceil(left / 60_000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `in ${h}h${m ? ` ${m}m` : ''}` : `in ${m}m`;
}

function Countdown({ g, plain = false }) {
  const now = useNow(20_000);
  const start = Date.parse(g.date);
  if (!start || g.timeValid === false || g.status.postponed) return null;
  if (new Date(start).toDateString() !== new Date(now).toDateString()) return null; // today only
  if (start - now < -30 * 60_000) return null; // long overdue: the status will update soon
  const soon = start - now <= 15 * 60_000;
  if (plain) return <span className={`num shrink-0 ${soon ? 'font-semibold text-accent' : ''}`}>{countdownText(start, now)}</span>;
  return (
    <span
      className={`num shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        soon ? 'bg-accent/15 text-accent' : 'bg-fill text-label-2'
      }`}
    >
      {countdownText(start, now)}
    </span>
  );
}

export function HeatBadge({ g }) {
  const heat = gameHeat(g);
  if (!heat) return null;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
        heat.hot ? 'bg-[#ffd60a]/20 text-[#806000] dark:text-[#ffd60a]' : 'bg-fill text-label-2'
      }`}
    >
      {heat.hot && <span aria-hidden>🔥</span>}
      {heat.label}
    </span>
  );
}

export default function GameCard({ g, index = 0, comments = 0, favorite = false }) {
  const { status, home, away, situation } = g;
  const spoilers = useSpoilers();
  const morph = useMorph(g.id);
  const { dark } = useTheme();
  // Postponed, cancelled, or no score on record: there's no result to show (or to hide).
  const off = !!(status.postponed || status.noScore);
  const hide = spoilers.hidden(g) && !off;
  const final = status.state === 'post' && !hide && !off;
  const edgeOf = (t) => (final && t.winner ? edgeColor(t.color, dark) : null);
  const live = status.state === 'in';
  const poss = live && !hide ? situation?.possession : null;
  const ctx = useCardExtras();
  // Form and injuries load for any upcoming game once its card is near the screen.
  const [cardRef, near] = useSeen(500);
  const pre = usePregame(g, near);
  const extraFor = (t) =>
    (ctx || pre) && !hide
      ? {
          streak: ctx?.streaks?.[t.id],
          form: pre?.[t.id]?.form,
          inj: pre?.[t.id],
          next: status.state === 'post' ? ctx?.next?.[t.id] : null,
        }
      : null;

  let footer = null;
  if (hide) {
    footer = (
      <span className="flex items-center justify-between gap-2">
        <span>Score hidden</span>
        <button
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); spoilers.reveal(g); }}
          className="rounded-full bg-fill px-2.5 py-0.5 text-[12px] font-semibold text-accent active:scale-95"
        >
          Reveal
        </button>
      </span>
    );
  } else if (status.noScore) {
    footer = <span>ESPN has no score on record for this game.</span>;
  } else if (live && situation?.downDistance) {
    const team = poss === home.id ? home.abbr : poss === away.id ? away.abbr : '';
    footer = (
      <span className={situation.redZone ? 'font-semibold text-live' : ''}>
        {team && <span className="font-semibold text-label">{team} ball · </span>}
        {situation.full || situation.downDistance}
      </span>
    );
  } else if (status.state !== 'pre' && g.leaders.length) {
    footer = (
      <div className={`grid gap-x-3 gap-y-0.5 ${g.league === 'nba' && g.leaders.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {g.leaders.map((l, i) => (
          <div key={i} className="min-w-0 [overflow-wrap:anywhere]">
            <span className="font-semibold text-label">{l.primary}</span> · {l.secondary}
          </div>
        ))}
      </div>
    );
  } else if (g.venue) {
    footer = <span className="block min-w-0 [overflow-wrap:anywhere]">{g.venue}</span>;
  }

  return (
    <Link
      ref={cardRef}
      to={`/${g.league}/game/${g.id}`}
      className="rise block transition active:scale-[0.985]"
      // The tapped card grows into the game page's header (and back again).
      onClick={() => { seedGame(g); setMorph(g.id); }}
      style={{ animationDelay: `${Math.min(index, 10) * 30}ms`, viewTransitionName: morph ? MORPH_NAME : undefined }}
    >
      <Card className={`overflow-hidden transition hover:shadow-[0_6px_24px_rgba(0,0,0,0.08)] dark:hover:bg-card-2 ${favorite ? 'ring-1 ring-[#ffcc00]/60' : ''}`}>
        <div className="flex items-start justify-between gap-3 px-3.5 pt-2.5 text-[12px] md:px-4 md:pt-3 md:text-[13px]">
          {live ? (
            <span className="flex min-w-0 items-center gap-2 [&>*:first-child]:shrink-0 [&>*:first-child]:whitespace-nowrap">
              <LiveBadge label={status.label} />
              {!hide && situation?.stoppage && situation.stoppage.label !== 'Halftime' && (
                <span className={`min-w-0 [overflow-wrap:anywhere] rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${situation.stoppage.kind === 'injury' ? 'bg-live/12 text-live' : 'bg-[#ffd60a]/20 text-[#806000] dark:text-[#ffd60a]'}`}>{situation.stoppage.icon} {situation.stoppage.label}</span>
              )}
            </span>
          ) : (
            <span className="flex shrink-0 items-center gap-2">
              <span className={`shrink-0 font-semibold ${final ? 'text-label' : 'text-label-2'}`}>
                {status.postponed ? status.label || 'Postponed' : status.label}
              </span>
              {status.state === 'pre' && <Countdown g={g} />}
            </span>
          )}
          <span className="flex min-w-0 items-center justify-end gap-2 text-label-2">
            <HeatBadge g={g} />
            {favorite && <Icon.Star filled className="h-3.5 w-3.5 shrink-0 text-[#ffcc00]" />}
            <span className="min-w-0 break-words text-right leading-[15px]">{shortBroadcast(g.broadcast)}</span>
            {comments > 0 && (
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-fill px-2 py-0.5 text-[11px] font-semibold text-label-2">
                <Icon.Chat className="h-3 w-3" />
                {comments}
              </span>
            )}
          </span>
        </div>
        {g.note && <div className="min-w-0 [overflow-wrap:anywhere] px-4 pt-1 text-[12px] font-medium text-accent">{g.note}</div>}
        <div className="space-y-2 px-3.5 pb-3 pt-2.5 md:space-y-3 md:px-4 md:pb-3.5 md:pt-3">
          <TeamRow t={away} state={status.state} dim={final && !away.winner} hasBall={poss && poss === away.id} redZone={situation?.redZone} hide={hide} extra={extraFor(away)} edge={edgeOf(away)} noScore={off} />
          <TeamRow t={home} state={status.state} dim={final && !home.winner} hasBall={poss && poss === home.id} redZone={situation?.redZone} hide={hide} extra={extraFor(home)} edge={edgeOf(home)} noScore={off} />
        </div>
        {live && !hide && g.league === 'nfl' && situation && (
          <div className="px-3.5 pb-2.5 md:px-4">
            <FootballField situation={situation} home={home} away={away} size="sm" />
          </div>
        )}
        {footer && <div className="border-t border-sep px-3.5 py-2 text-[11.5px] text-label-2 md:px-4 md:py-2.5 md:text-[12px]">{footer}</div>}
      </Card>
    </Link>
  );
}


function TileRow({ t, big, score, live, dim, winner, hasBall, redZone, children }) {
  return (
    <div className="relative flex items-center gap-2">
      <TeamLogo abbr={t.abbr} size={30} />
      <div className="min-w-0 flex-1">
        <div className="flex h-[23px] items-center gap-1.5">
          {score && live ? (
            <RollingNumber value={t.score} className="num font-display text-[23px] font-bold leading-none tracking-tight" />
          ) : (
            <span className={`num whitespace-nowrap font-display leading-none tracking-tight ${score ? 'text-[23px] font-bold' : 'text-[18px] font-semibold'} ${dim ? 'text-label-3' : ''}`}>{big}</span>
          )}
          {winner && <span aria-label="Winner" className="h-0 w-0 border-y-[5px] border-r-[6px] border-y-transparent border-r-label" />}
          {hasBall && <span title="Possession" className={`inline-block h-[8px] w-[12px] rounded-[50%] ${redZone ? 'bg-live' : 'bg-[#8b5a2b]'}`} />}
        </div>
        <div className={`mt-[2px] break-words text-[11.5px] leading-[14px] ${dim ? 'text-label-3' : 'text-label-2'}`}>{t.name}</div>
      </div>
      {/* Status sits beside the short score line; the name below keeps the full width. */}
      {children && <div className="absolute right-0 top-0 flex flex-col items-end text-right text-[11px] leading-[13px] text-label-2">{children}</div>}
    </div>
  );
}

/** The small score tile: two of them fit side by side on a phone. */
export function GameTile({ g, comments = 0, favorite = false, className = '' }) {
  const { status, home, away, situation } = g;
  const spoilers = useSpoilers();
  const morph = useMorph(g.id);
  const off = !!(status.postponed || status.noScore);
  const hide = spoilers.hidden(g) && !off;
  const live = status.state === 'in';
  const pre = status.state === 'pre' || off;
  const final = status.state === 'post' && !hide && !off;
  const poss = live && !hide ? situation?.possession : null;
  const row = (t) => ({
    t,
    live,
    score: !pre && !hide && t.score != null,
    big: pre ? t.record || '\u2013' : hide ? '\u2013' : t.score ?? '\u2013',
    dim: final && !t.winner,
    winner: final && t.winner,
    hasBall: !!poss && poss === t.id,
    redZone: situation?.redZone,
  });
  const down = live && !hide ? situation?.downDistance : null;
  return (
    <Link
      to={`/${g.league}/game/${g.id}`}
      onClick={() => { seedGame(g); setMorph(g.id); }}
      style={{ viewTransitionName: morph ? MORPH_NAME : undefined }}
      className={`relative flex flex-col rounded-2xl bg-card px-2.5 py-2.5 transition active:bg-fill md:px-3 ${
        live ? 'shadow-[inset_0_0_0_1.5px_var(--live)]' : favorite ? 'shadow-[inset_0_0_0_1.5px_rgba(255,204,0,0.6)]' : ''
      } ${className}`}
    >
      <div className="space-y-2">
        <TileRow {...row(away)}>
          <span className={`flex max-w-full items-center gap-1 text-[12.5px] font-bold leading-[14px] ${live ? 'text-live' : final ? 'text-label' : 'text-label-2'}`}>
            {live && <span className="live-dot h-[6px] w-[6px] shrink-0 rounded-full bg-live" />}
            <span className="min-w-0 [overflow-wrap:anywhere]">{status.postponed ? status.label || 'Postponed' : status.noScore ? 'No score' : status.label}</span>
          </span>
        </TileRow>
        <TileRow {...row(home)} />
      </div>
      {(g.broadcast || comments > 0 || favorite || hide || down || status.state === 'pre') && (
        <div className="mt-auto flex flex-wrap items-center gap-x-1.5 gap-y-[3px] pt-2 text-[11px] leading-[13px] text-label-2">
          {hide ? (
            <button
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); spoilers.reveal(g); }}
              className="shrink-0 rounded-full bg-fill px-2 py-[1px] text-[11px] font-semibold text-accent active:scale-95"
            >
              Reveal
            </button>
          ) : down ? (
            <span className={`shrink-0 ${situation.redZone ? 'font-semibold text-live' : ''}`}>{down}</span>
          ) : status.state === 'pre' && !off ? (
            <Countdown g={g} plain />
          ) : null}

          {(favorite || comments > 0) && (
            <span className="ml-auto flex shrink-0 items-center gap-1.5">
              {favorite && <Icon.Star filled className="h-3 w-3 text-[#ffcc00]" />}
              {comments > 0 && (
                <span className="num flex items-center gap-[3px] font-semibold">
                  <Icon.Chat className="h-3 w-3" />
                  {comments}
                </span>
              )}
            </span>
          )}
          {g.broadcast && <span className="w-full break-words text-[10.5px] leading-[13px] text-label-3">{shortBroadcast(g.broadcast)}</span>}
        </div>
      )}
    </Link>
  );
}
