/** خمس ثواني */
import { useEffect } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import type { GameProps } from '../room/ctx.ts';
import { Btn, useNow } from '../ui/kit.tsx';
import { Banner, Head, Name, Points } from './common.tsx';

const DIFF = { easy: 'سهل', medium: 'متوسط', hard: 'صعب' } as const;

export default function FiveSeconds(p: GameProps) {
  const { g, send } = p;
  const mine = g.me as { isPlayer: boolean; hot: boolean; judge: boolean | null };
  const hot = g.hot as string;
  const now = useNow(100);
  const left = g.deadline ? Math.max(0, (g.deadline - now) / 1000) : 0;
  useEffect(() => {
    if (g.phase === 'answer') sfx('go');
    if (g.phase === 'result') sfx(g.passed ? 'good' : 'bad');
  }, [g.phase, g.key]);
  return (
    <div className="g-screen five">
      <Head p={p} title={<>الدور على <Name p={p} id={hot} /></>} sub={`${DIFF[g.difficulty as keyof typeof DIFF]} · بـ ${g.worth} نقاط`} />
      <div className="hot-seat">
        {p.m(hot) && <Character avatar={p.m(hot)!.avatar} size={150} expr={g.phase === 'answer' ? 'exposed' : g.phase === 'result' ? (g.passed ? 'win' : 'lose') : 'think'} />}
      </div>
      {g.phase === 'ready' ? (
        <div className="cd-num pop">جاهز؟</div>
      ) : (
        <div className="prompt-card paper pop">
          <p>{g.prompt}</p>
        </div>
      )}
      {g.phase === 'answer' && (
        <div className="five-clock" style={{ ['--p' as string]: `${(left / (g.secs ?? 5)) * 100}%` }}>
          <b className="ltr">{left.toFixed(1)}</b>
        </div>
      )}
      {mine.hot && g.phase === 'answer' && (
        <>
          <Banner tone="tomato">قول ثلاث أجوبة بصوت عالي! يلا!</Banner>
          <Btn kind="mint" size="lg" onClick={() => send('done')}>
            خلصت!
          </Btn>
        </>
      )}
      {!mine.hot && mine.isPlayer && (g.phase === 'judge' || g.phase === 'answer') && (
        <div className="row center-row">
          <Btn kind={mine.judge === true ? 'mint' : 'stone'} size="lg" icon="check" onClick={() => send('judge', { ok: true })}>
            زبطت
          </Btn>
          <Btn kind={mine.judge === false ? 'tomato' : 'stone'} size="lg" icon="x" onClick={() => send('judge', { ok: false })}>
            ما زبطت
          </Btn>
        </div>
      )}
      {g.phase === 'result' && <div className={`stamp-box stamp ${g.passed ? 'free' : 'caught'}`}>{g.passed ? `زبطت! +${g.worth}` : 'ما زبطت!'}</div>}
      <Points p={p} pts={{}} />
    </div>
  );
}
