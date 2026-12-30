/** مين غالباً؟ */
import { Character } from '../art/Character.tsx';
import type { GameProps } from '../room/ctx.ts';
import { Head, Name, NextBtn, PickPlayer, Waiting } from './common.tsx';

export default function MostLikely(p: GameProps) {
  const { g, send } = p;
  const mine = g.me as { isPlayer: boolean; voted: string | null };
  const rv = g.reveal as null | { counts: Record<string, number>; winners: string[]; votes: Record<string, string> | null; pts: Record<string, number> };
  const max = rv ? Math.max(1, ...Object.values(rv.counts)) : 1;
  return (
    <div className="g-screen">
      <Head p={p} />
      <div className="prompt-card paper pop" key={g.round}>
        <p>{g.prompt}</p>
      </div>
      {g.phase === 'vote' && (
        <>
          <PickPlayer p={p} self chosen={mine.voted} onPick={(t) => send('vote', { target: t })} />
          <p className="muted center-text">{g.anonymous ? 'التصويت مخفي' : 'التصويت مكشوف!'}</p>
          <Waiting p={p} done={g.voted ?? []} label="لسا ما صوّتوا" />
        </>
      )}
      {rv && (
        <>
          <div className="bars">
            {Object.entries(rv.counts)
              .sort((a, b) => b[1] - a[1])
              .map(([id, n]) => (
                <div key={id} className={`bar-row ${rv.winners.includes(id) ? 'win' : ''}`}>
                  <Character avatar={p.m(id)?.avatar ?? { c: 'khazzoun', col: -1, hat: null, face: null, neck: null }} expr={rv.winners.includes(id) ? 'exposed' : 'laugh'} size={48} still />
                  <Name p={p} id={id} />
                  <div className="bar">
                    <i style={{ width: `${(n / max) * 100}%` }} />
                  </div>
                  <b className="ltr">{n}</b>
                  {rv.votes && (
                    <small className="muted">
                      {Object.entries(rv.votes)
                        .filter(([, t]) => t === id)
                        .map(([v]) => p.m(v)?.name)
                        .join('، ')}
                    </small>
                  )}
                </div>
              ))}
          </div>
          {rv.winners.length > 0 && (
            <p className="title-award pop">
              اللقب لـ {rv.winners.map((w) => p.m(w)?.name).join(' و ')}!
            </p>
          )}
          <NextBtn p={p} label="السؤال الجاي" />
        </>
      )}
    </div>
  );
}
