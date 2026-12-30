/** مين الأطرش بالزفة؟ */
import { Character } from '../art/Character.tsx';
import type { GameProps } from '../room/ctx.ts';
import { Btn } from '../ui/kit.tsx';
import { Banner, Head, Name, NextBtn, PickPlayer, Points, SecretCard, TextInput, Verdict, Waiting, nm } from './common.tsx';

export default function OddQuestion(p: GameProps) {
  const { g, me, send } = p;
  const mine = g.me as { isPlayer: boolean; question: string | null; answer: string | null; voted: string | null };
  const answers = g.answers as { player: string; text: string }[] | null;
  const rv = g.reveal as null | { outsider: string; question: string; caught: boolean; pts: Record<string, number>; counts: Record<string, number> };
  const ready: string[] = g.ready ?? [];
  const board = answers && (
    <div className="answer-board">
      {answers.map((a, i) => (
        <div key={a.player} className={`answer-note rise d${(i % 5) + 1} ${rv?.outsider === a.player ? 'odd' : ''}`}>
          {p.m(a.player) && <Character avatar={p.m(a.player)!.avatar} size={52} still expr={rv?.outsider === a.player ? 'exposed' : 'idle'} />}
          <div>
            <Name p={p} id={a.player} />
            <p>
              <bdi>{a.text}</bdi>
            </p>
          </div>
          {rv && <span className="chip">{rv.counts[a.player] ?? 0} صوت</span>}
        </div>
      ))}
    </div>
  );
  switch (g.phase) {
    case 'answer':
      return (
        <div className="g-screen">
          <Head p={p} title="جاوب سؤالك" sub={`التصنيف: ${g.category}`} />
          {mine.isPlayer && mine.question && (
            <>
              <SecretCard tone="mint" autoOpen>
                <small className="muted">سؤالك</small>
                <p className="q-text">{mine.question}</p>
              </SecretCard>
              <TextInput placeholder="جوابك (قصير)" max={60} done={!!mine.answer} doneText={`جوابك: ${mine.answer ?? ''}`} onSubmit={(t) => send('answer', { text: t })} />
            </>
          )}
          <Waiting p={p} done={g.answered ?? []} />
        </div>
      );
    case 'discuss':
    case 'vote':
      return (
        <div className="g-screen">
          <Head p={p} title={g.phase === 'vote' ? 'مين الأطرش؟' : 'سؤال الأغلبية كان:'} sub={g.phase === 'discuss' ? undefined : 'صوّت على صاحب الجواب الغريب'} />
          {g.phase === 'discuss' && <p className="q-text paper pad">{g.majority}</p>}
          {g.phase === 'discuss' && <p className="muted center-text">إذا سؤالك كان مختلف... إنت الأطرش! اعمل حالك عادي.</p>}
          {board}
          {g.phase === 'discuss' ? (
            <>
              <Btn kind={ready.includes(me) ? 'mint' : 'tomato'} icon="hand" disabled={ready.includes(me)} onClick={() => send('ready')}>
                {ready.includes(me) ? 'مستنيين الباقي' : 'جاهز للتصويت'}
              </Btn>
              <Waiting p={p} done={ready} />
            </>
          ) : (
            <>
              <PickPlayer p={p} chosen={mine.voted} onPick={(t) => send('vote', { target: t })} />
              <Waiting p={p} done={g.voted ?? []} label="لسا ما صوّتوا" />
            </>
          )}
        </div>
      );
    case 'verdict':
      return (
        <div className="g-screen">
          <Head p={p} />
          <Verdict p={p} who={rv!.outsider} good={rv!.caught} stamp={rv!.caught ? 'انكشف!' : 'هرب!'} line={<>{nm(p, rv!.outsider)} كان الأطرش. سؤاله كان: «{rv!.question}»</>} />
          {board}
          <Points p={p} pts={rv!.pts} />
          <NextBtn p={p} />
        </div>
      );
  }
  return <Banner>...</Banner>;
}
