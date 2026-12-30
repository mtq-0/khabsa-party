/** ممنوع تحكي! */
import { useEffect } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import type { GameProps } from '../room/ctx.ts';
import { Btn } from '../ui/kit.tsx';
import { Banner, Head, Name, TextInput , nm } from './common.tsx';

const TEAM = ['فريق الشمس', 'فريق القمر'];

export default function Taboo(p: GameProps) {
  const { g, me, send } = p;
  const mine = g.me as { isPlayer: boolean; team: number | null; explainer: boolean };
  const card = g.card as { w: string; f: string[] } | null;
  const teams = g.teams as Record<string, number>;
  const ts = g.teamScores as [number, number];
  const myTeamTurn = mine.team === g.team;
  const feed = (g.feed ?? []) as { id: number; pid: string; text: string; ok: boolean }[];
  const last = feed[feed.length - 1];
  useEffect(() => {
    if (last?.ok) sfx('good');
  }, [last?.id]);
  const scoreboard = (
    <div className="team-scores">
      {[0, 1].map((t) => (
        <div key={t} className={`team-score t${t} ${g.team === t ? 'active' : ''}`}>
          <b>{TEAM[t]}</b>
          <span className="ltr">{ts[t]}</span>
          <div className="team-faces">
            {Object.keys(teams)
              .filter((id) => teams[id] === t)
              .map((id) => (p.m(id) ? <Character key={id} avatar={p.m(id)!.avatar} size={30} still expr={id === g.explainer ? 'talk' : 'idle'} /> : null))}
          </div>
        </div>
      ))}
    </div>
  );
  if (g.phase === 'ready')
    return (
      <div className="g-screen">
        <Head p={p} title={`دور ${TEAM[g.team]}`} />
        {scoreboard}
        <div className="center-stack">
          {p.m(g.explainer) && <Character avatar={p.m(g.explainer)!.avatar} expr="talk" size={120} />}
          <p>
            الشارح: <Name p={p} id={g.explainer} />
          </p>
          {mine.explainer ? (
            <Btn kind="tomato" size="lg" icon="play" onClick={() => send('start')}>
              أنا جاهز، ورجيني البطاقة
            </Btn>
          ) : (
            <p className="muted">{myTeamTurn ? 'جهزوا حالكم تخمّنوا!' : 'إنتوا الحرّاس: راقبوا الكلمات الممنوعة.'}</p>
          )}
        </div>
      </div>
    );
  if (g.phase === 'turn')
    return (
      <div className="g-screen">
        <Head p={p} title={mine.explainer ? 'اشرح!' : myTeamTurn ? 'خمّن!' : 'راقب!'} />
        {scoreboard}
        {card ? (
          <div className={`taboo-card pop ${g.buzzed ? 'buzzed' : ''}`} key={g.cardNo}>
            <p className="taboo-word">{card.w}</p>
            <div className="taboo-forbidden">
              {card.f.map((f) => (
                <span key={f}>{f}</span>
              ))}
            </div>
          </div>
        ) : (
          <div className="taboo-card hidden-card">
            <Character avatar={p.m(g.explainer)?.avatar ?? p.m(me)!.avatar} expr="talk" size={100} />
            <p>اسمع <Name p={p} id={g.explainer} /> وخمّن</p>
          </div>
        )}
        {mine.explainer && (
          <div className="row center-row">
            <Btn kind="mint" size="lg" icon="check" onClick={() => send('correct', { card: g.cardNo })}>
              صح!
            </Btn>
            <Btn kind="stone" icon="refresh" disabled={g.skipsLeft <= 0} onClick={() => send('skip', { card: g.cardNo })}>
              تخطّى ({g.skipsLeft})
            </Btn>
          </div>
        )}
        {!mine.explainer && myTeamTurn && mine.isPlayer && <TextInput placeholder="اكتب تخمينك" max={40} button="خمّن" onSubmit={(t) => send('guess', { text: t })} />}
        {!myTeamTurn && mine.isPlayer && (
          <Btn kind="tomato" size="xl" className="buzz-btn" disabled={g.buzzed} onClick={() => (sfx('buzz'), send('buzz', { card: g.cardNo }))}>
            ممنوع!
          </Btn>
        )}
        <div className="feed">
          {feed.slice(-5).map((f) => (
            <span key={f.id} className={`chip ${f.ok ? 'mint' : ''}`}>
              <bdi>{nm(p, f.pid)}</bdi>: <bdi>{f.text}</bdi>
            </span>
          ))}
        </div>
      </div>
    );
  const played = (g.played ?? []) as { w: string; r: string }[];
  return (
    <div className="g-screen">
      <Head p={p} title="خلص الدور" />
      {scoreboard}
      <div className="played-list">
        {played.length === 0 && <Banner>ولا بطاقة!</Banner>}
        {played.map((x, i) => (
          <span key={i} className={`chip ${x.r === 'correct' ? 'mint' : x.r === 'buzz' ? 'tomato' : ''}`}>
            {x.w} {x.r === 'correct' ? '+1' : x.r === 'buzz' ? '-1' : '(تخطّي)'}
          </span>
        ))}
      </div>
    </div>
  );
}
