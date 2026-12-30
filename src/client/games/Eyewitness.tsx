/** شاهد عيان — KHABSA original */
import { useEffect } from 'react';
import { sfx } from '../audio/audio.ts';
import { SceneView } from '../art/Scene.tsx';
import type { SceneSpec } from '../../shared/scene.ts';
import type { GameProps } from '../room/ctx.ts';
import { Banner, Choices, Head, Points, Waiting } from './common.tsx';

export default function Eyewitness(p: GameProps) {
  const { g, send } = p;
  const scene = g.scene as SceneSpec | null;
  const q = g.question as { q: string; o: string[] } | null;
  const mine = g.me as { isPlayer: boolean; choice: number | null };
  useEffect(() => {
    if (g.phase === 'look') sfx('whoosh');
    if (g.phase === 'answer' && mine.choice != null) sfx(mine.choice === g.correct ? 'good' : 'bad');
  }, [g.phase, g.key]);
  if (g.phase === 'look')
    return (
      <div className="g-screen">
        <Head p={p} title="ركّز!" sub="احفظ كل تفصيلة" />
        {scene && <SceneView spec={scene} className="pop" />}
      </div>
    );
  if (g.phase === 'reveal')
    return (
      <div className="g-screen">
        <Head p={p} title="الرسمة الأصلية والمتغيّرة" />
        <div className="scene-pair">
          {g.original && <SceneView spec={g.original as SceneSpec} />}
          {g.changed && <SceneView spec={g.changed as SceneSpec} />}
        </div>
        <Points p={p} pts={g.pts ?? {}} />
      </div>
    );
  return (
    <div className="g-screen">
      <Head p={p} title={g.phase === 'change' ? 'رجعت الرسمة... بس في إشي تغيّر!' : 'سؤال'} sub={<span className="ltr">{g.qi + 1}/{g.qn}</span>} />
      {g.phase === 'change' && scene && <SceneView spec={scene} />}
      {g.phase === 'q' && <Banner>الرسمة اختفت! شو بتتذكر؟</Banner>}
      {q && (
        <div className="prompt-card paper pop" key={g.qi}>
          <p>{q.q}</p>
        </div>
      )}
      {q && <Choices options={q.o} chosen={mine.choice} correct={g.correct ?? null} disabled={!mine.isPlayer || g.phase === 'answer'} onPick={(i) => send('answer', { choice: i })} />}
      {g.phase !== 'answer' && <Waiting p={p} done={g.answered ?? []} label="لسا بيفكروا" />}
    </div>
  );
}
