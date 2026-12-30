/** مين من جماعتي؟ — KHABSA original */
import { Character } from '../art/Character.tsx';
import type { GameProps } from '../room/ctx.ts';
import { Banner, Choices, Head, Name, NextBtn, PickPlayer, Points, SecretCard, TextInput, Waiting, nm } from './common.tsx';

export default function MyPeople(p: GameProps) {
  const { g, me, send } = p;
  const mine = g.me as { isPlayer: boolean; word: string | null; pick: string | null; guess: string | null };
  const clues = (g.clues ?? []) as { pid: string; text: string }[];
  const rv = g.reveal as null | { team: Record<string, number>; words: [string, string]; picks: Record<string, string>; guesses: Record<string, string>; pts: Record<string, number> };
  const byPlayer = (id: string) => clues.filter((c) => c.pid === id).map((c) => c.text);
  const card = (
    <SecretCard key={g.phase === 'reveal' ? g.key : 'card'} tone="night" autoOpen={g.phase !== 'reveal'} onSeen={() => g.phase === 'reveal' && send('seen', {}, { quiet: true })}>
      <small className="muted">كلمة فريقك</small>
      <p className="big-word">{mine.word}</p>
      <small>في فريق ثاني إله كلمة قريبة. مين معك؟</small>
    </SecretCard>
  );
  const board = (
    <div className="clue-board">
      {g.players.map((id) => (
        <div key={id} className={`clue-col ${g.turn === id ? 'turn' : ''} ${rv ? `team${rv.team[id]}` : ''}`}>
          {p.m(id) && <Character avatar={p.m(id)!.avatar} size={54} still={g.turn !== id} expr={g.turn === id ? 'think' : 'idle'} />}
          <Name p={p} id={id} />
          <div className="clues">
            {byPlayer(id).map((t, i) => (
              <span key={i} className="chip pop">
                <bdi>{t}</bdi>
              </span>
            ))}
          </div>
          {rv && <small className="muted">اختار: {nm(p, rv.picks[id])}</small>}
        </div>
      ))}
    </div>
  );
  if (g.phase === 'reveal')
    return (
      <div className="g-screen">
        <Head p={p} title="شوف كلمتك" />
        {card}
        <p className="muted center-text"><span className="ltr">{g.seen}/{g.players.length}</span> شافوا بطاقاتهم</p>
      </div>
    );
  if (g.phase === 'clue')
    return (
      <div className="g-screen">
        <Head p={p} title={g.turn === me ? 'دورك: تلميح بكلمة وحدة' : <>دور <Name p={p} id={g.turn} /></>} />
        <details className="peek">
          <summary>كلمتي</summary>
          {card}
        </details>
        {g.turn === me && <TextInput placeholder="كلمة وحدة بتلمّح لكلمتك" max={20} button="لمّح" onSubmit={(t) => send('clue', { text: t })} />}
        {board}
      </div>
    );
  if (g.phase === 'pick')
    return (
      <div className="g-screen">
        <Head p={p} title="مين من جماعتك؟" sub="اختار شريك، وخمّن كلمة الفريق الثاني" />
        {board}
        {mine.isPlayer && (
          <>
            <PickPlayer p={p} chosen={mine.pick} onPick={(t) => send('pick', { target: t })} />
            <Banner>كلمة الفريق الثاني كانت...</Banner>
            <Choices options={(g.options as string[]) ?? []} chosen={mine.guess} onPick={(_, o) => send('guess', { word: o })} cols={3} />
          </>
        )}
        <Waiting p={p} done={g.picked ?? []} />
      </div>
    );
  return (
    <div className="g-screen">
      <Head p={p} title="الفريقين كانوا" />
      {rv && (
        <div className="teams-reveal">
          {[0, 1].map((t) => (
            <div key={t} className={`team-card paper t${t}`}>
              <b className="big-word">{rv.words[t]}</b>
              <div className="row">
                {Object.keys(rv.team)
                  .filter((id) => rv.team[id] === t)
                  .map((id) => {
                    const mutual = rv.picks[id] && rv.picks[rv.picks[id]] === id && rv.team[rv.picks[id]] === t;
                    return p.m(id) ? <Character key={id} avatar={p.m(id)!.avatar} size={56} still expr={mutual ? 'win' : 'idle'} title={p.m(id)!.name} /> : null;
                  })}
              </div>
            </div>
          ))}
        </div>
      )}
      {board}
      {rv && <Points p={p} pts={rv.pts} />}
      <NextBtn p={p} />
    </div>
  );
}
