/** تحدي السرعة */
import { useEffect } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import type { GameProps } from '../room/ctx.ts';
import { useNow } from '../ui/kit.tsx';
import { Choices, Head, Points, Waiting , nm } from './common.tsx';

export default function SpeedQuiz(p: GameProps) {
  const { g, me, send } = p;
  const q = g.question as { q: string; o: string[]; c: string } | null;
  const mine = g.me as { isPlayer: boolean; choice: number | null };
  const rv = g.reveal as null | { correct: number; choices: Record<string, number>; first: string | null; pts: Record<string, number> };
  const now = useNow(200);
  useEffect(() => {
    if (rv && mine.choice != null) sfx(mine.choice === rv.correct ? 'good' : 'bad');
  }, [!!rv]);
  if (g.phase === 'countdown')
    return (
      <div className="g-screen center-stack">
        <Character avatar={p.m(me)!.avatar} expr="think" size={140} />
        <p className="cd-num pop">{Math.max(1, Math.ceil(((g.deadline ?? now) - now) / 1000))}</p>
        <p>جهّز صوابعك...</p>
      </div>
    );
  return (
    <div className="g-screen">
      <Head p={p} sub={q?.c} />
      {q && (
        <div className="prompt-card paper pop" key={g.round}>
          <p>{q.q}</p>
        </div>
      )}
      {q && <Choices options={q.o} chosen={mine.choice} correct={rv?.correct ?? null} disabled={!mine.isPlayer || !!rv} onPick={(i) => send('answer', { choice: i })} />}
      {!rv && <Waiting p={p} done={g.answered ?? []} label="لسا بيفكروا" />}
      {rv && (
        <>
          {rv.first && <p className="center-text">أسرع جواب صح: <b>{nm(p, rv.first)}</b></p>}
          <Points p={p} pts={rv.pts} />
        </>
      )}
    </div>
  );
}
