import { useEffect } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import { GAMES } from '../../shared/games.ts';
import type { RoomView } from '../../shared/protocol.ts';
import { loadMe } from '../lib/session.ts';
import { toast } from '../lib/toast.ts';
import { act } from '../net/room.ts';
import { Btn } from '../ui/kit.tsx';

const run = (a: string) => act(a).catch((e) => toast(e.message, 'bad'));

function Confetti() {
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: 28 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 7) * 0.18}s`, background: ['#FFB627', '#FF5A36', '#3DDC97', '#49C6E5', '#FF7AA2'][i % 5] }} />
      ))}
    </div>
  );
}

export function Results({ room }: { room: RoomView }) {
  const r = room.results;
  const host = room.hostId === room.me;
  const party = room.party;
  const m = (id: string) => room.members.find((x) => x.id === id);
  const name = (id: string) => m(id)?.name ?? r?.names?.[id] ?? 'لاعب طلع';
  const iWon = !!r?.winners.includes(room.me);
  useEffect(() => {
    sfx(party?.finished ? 'win' : iWon ? 'win' : 'reveal');
    loadMe();
  }, [r?.gameId, party?.index, party?.finished, iWon]);
  if (!r) return null;
  const top = r.ranking.slice(0, 3);
  const podium = [top[1], top[0], top[2]];
  const myXp = r.xp?.[room.me];
  const nextGame = party && !party.finished ? party.games[party.index + 1] : null;
  const partyRank = party ? Object.entries(party.scores).sort((a, b) => b[1] - a[1]) : [];
  return (
    <div className="results">
      {(iWon || party?.finished) && <Confetti />}
      <header className="results-head rise">
        <span className="chip dark">{party?.finished ? 'خلصت الحفلة!' : 'خلصت اللعبة'}</span>
        <h1>{party?.finished ? 'ملك الحفلة' : GAMES[r.gameId].name}</h1>
      </header>

      {!party?.finished && (
        <section className="podium big">
          {podium.map((p, i) =>
            p ? (
              <div key={p.playerId} className={`pod pod-${[2, 1, 3][i]} rise d${i + 1}`}>
                {m(p.playerId) && <Character avatar={m(p.playerId)!.avatar} expr={p.place === 1 ? 'win' : p.place === 2 ? 'laugh' : 'surprised'} size={p.place === 1 ? 130 : 96} />}
                <b>
                  <bdi>{name(p.playerId)}</bdi>
                </b>
                <div className="pod-block">
                  <span className="ltr">{p.score}</span>
                </div>
              </div>
            ) : (
              <div key={i} />
            ),
          )}
        </section>
      )}

      {r.teams && (
        <section className="teams-result">
          {r.teams.map((t) => (
            <div key={t.team} className={`team-card paper ${r.winners.length && t.members.every((x) => r.winners.includes(x)) ? 'win' : ''}`}>
              <b>فريق {t.team === 0 ? 'الشمس' : 'القمر'}</b>
              <span className="ltr big">{t.score}</span>
              <small>{t.members.map((x) => name(x)).join('، ')}</small>
            </div>
          ))}
        </section>
      )}

      {r.awards && r.awards.length > 0 && (
        <section className="awards">
          {r.awards.map((a, i) => (
            <div key={i} className="award paper rise">
              {m(a.playerId) && <Character avatar={m(a.playerId)!.avatar} expr="win" size={56} still />}
              <div>
                <b>
                  <bdi>{name(a.playerId)}</bdi>
                </b>
                <p>
                  <bdi>{a.title}</bdi>
                </p>
              </div>
            </div>
          ))}
        </section>
      )}

      {!party?.finished && (
        <section className="rank-list">
          {r.ranking.slice(3).map((p) => (
            <div key={p.playerId} className="list-row paper">
              <span className="place p4">{p.place}</span>
              {m(p.playerId) && <Character avatar={m(p.playerId)!.avatar} expr="lose" size={44} still />}
              <b className="grow">
                <bdi>{name(p.playerId)}</bdi>
              </b>
              <span className="ltr">{p.score}</span>
            </div>
          ))}
        </section>
      )}

      {myXp === 0 && <span className="chip dark">ما في XP هالمرة: اللعبة كانت قصيرة كثير أو لاعب واحد</span>}
      {myXp != null && myXp > 0 && (
        <div className="xp-gain pop">
          <b>+{myXp} XP</b>
          <span>على حسابك</span>
        </div>
      )}

      {party && (
        <section className="party-table paper">
          <h3>{party.finished ? 'الترتيب النهائي للحفلة' : `نقاط الحفلة بعد ${party.index + 1} من ${party.games.length}`}</h3>
          {partyRank.map(([id, pts], i) => (
            <div key={id} className={`list-row ${i === 0 ? 'lead' : ''}`}>
              <span className={`place p${Math.min(i + 1, 4)}`}>{i + 1}</span>
              {m(id) && <Character avatar={{ ...m(id)!.avatar, hat: party.finished && i === 0 ? 'crown' : m(id)!.avatar.hat }} expr={party.finished && i === 0 ? 'win' : 'idle'} size={44} still />}
              <b className="grow">
                <bdi>{name(id)}</bdi>
              </b>
              <span className="chip">
                <span className="ltr">{pts}</span>
              </span>
            </div>
          ))}
          {party.finished && party.stats && (
            <div className="party-stats">
              {party.stats.map((st, i) => (
                <div key={i} className="stat-card rise" style={{ animationDelay: `${i * 0.12}s` }}>
                  {m(st.playerId) && <Character avatar={m(st.playerId)!.avatar} expr={i === 0 ? 'win' : 'laugh'} size={64} still />}
                  <b>{st.title}</b>
                  <span>
                    <bdi>{name(st.playerId)}</bdi>
                  </span>
                  <small>{st.detail}</small>
                </div>
              ))}
            </div>
          )}
          {nextGame && (
            <p className="next-game">
              اللعبة الجاية: <b>{GAMES[nextGame].name}</b> {party.index + 1 === party.games.length - 1 ? '(النهائي!)' : ''}
            </p>
          )}
        </section>
      )}

      <footer className="lobby-actions">
        {host ? (
          party && !party.finished ? (
            <>
              <Btn kind="tomato" size="lg" icon="play" onClick={() => run('party-next')}>
                اللعبة الجاية
              </Btn>
              <Btn kind="stone" onClick={() => confirm('نوقف الحفلة ونرجع للغرفة؟') && run('to-lobby')}>
                وقّف الحفلة
              </Btn>
            </>
          ) : (
            <>
              {!party && (
                <Btn kind="tomato" size="lg" icon="refresh" onClick={() => run('rematch')}>
                  كمان مرة!
                </Btn>
              )}
              <Btn kind="saffron" size="lg" icon="dice" onClick={() => run('to-lobby')}>
                لعبة ثانية
              </Btn>
            </>
          )
        ) : (
          <span className="chip dark">{party && !party.finished ? 'اللعبة الجاية بتبلّش لحالها بعد شوي...' : 'استنوا المضيف يختار...'}</span>
        )}
      </footer>
    </div>
  );
}
