/** نفس المخ */
import { useState } from 'react';
import { Character } from '../art/Character.tsx';
import type { GameProps } from '../room/ctx.ts';
import { Btn } from '../ui/kit.tsx';
import { Banner, Head, Points, TextInput, Waiting } from './common.tsx';

interface Group { id: string; label: string; members: string[] }
interface Merge { id: number; a: string; b: string; by: string; yes: number; no: number; mine: boolean | null }

export default function SameBrain(p: GameProps) {
  const { g, me, send } = p;
  const mine = g.me as { isPlayer: boolean; answer: string | null };
  const groups = (g.groups ?? []) as Group[];
  const merges = (g.merges ?? []) as Merge[];
  const answers = (g.answers ?? {}) as Record<string, string>;
  const [sel, setSel] = useState<string | null>(null);
  const label = (id: string) => groups.find((x) => x.id === id)?.label ?? '';
  const q = <div className="prompt-card paper pop" key={g.round}><p>{g.question}</p></div>;
  if (g.phase === 'answer')
    return (
      <div className="g-screen">
        <Head p={p} title="فكّر زي الشلة" />
        {q}
        {mine.isPlayer && <TextInput placeholder="جوابك (كلمة أو كلمتين)" max={32} done={!!mine.answer} doneText={`جوابك: ${mine.answer ?? ''}`} onSubmit={(t) => send('answer', { text: t })} />}
        <Waiting p={p} done={g.answered ?? []} />
      </div>
    );
  return (
    <div className="g-screen">
      <Head p={p} title={g.phase === 'review' ? 'مين فكّر زيك؟' : 'النقاط'} />
      {q}
      <div className="brain-groups">
        {groups.map((gr) => (
          <button key={gr.id} className={`brain-group ${gr.members.length > 1 ? 'match' : ''} ${sel === gr.id ? 'sel' : ''}`} disabled={g.phase !== 'review'} onClick={() => setSel(sel === gr.id ? null : gr.id)}>
            <b>
              <bdi>{gr.label}</bdi>
            </b>
            <div className="brain-faces">
              {gr.members.map((id) => (p.m(id) ? <Character key={id} avatar={p.m(id)!.avatar} size={38} still expr={gr.members.length > 1 ? 'win' : 'confused'} title={`${p.m(id)!.name}: ${answers[id]}`} /> : null))}
            </div>
            {gr.members.length > 1 && <span className="chip mint">+{gr.members.length - 1}</span>}
          </button>
        ))}
      </div>
      {g.phase === 'review' && (
        <>
          {sel && (
            <Banner>
              اختار جواب ثاني تدمجه مع «{label(sel)}»:
              <div className="row">
                {groups
                  .filter((x) => x.id !== sel)
                  .map((x) => (
                    <Btn key={x.id} size="sm" kind="stone" onClick={() => (send('merge', { a: sel, b: x.id }), setSel(null))}>
                      {x.label}
                    </Btn>
                  ))}
              </div>
            </Banner>
          )}
          {merges.map((m) => (
            <div key={m.id} className="merge-req paper">
              <p>
                «{label(m.a)}» = «{label(m.b)}»؟ <small className="muted">({m.yes} نعم / {m.no} لا)</small>
              </p>
              <div className="row">
                <Btn size="sm" kind={m.mine === true ? 'mint' : 'stone'} icon="check" onClick={() => send('merge-vote', { id: m.id, yes: true })}>
                  نفس الإشي
                </Btn>
                <Btn size="sm" kind={m.mine === false ? 'tomato' : 'stone'} icon="x" onClick={() => send('merge-vote', { id: m.id, yes: false })}>
                  لأ
                </Btn>
              </div>
            </div>
          ))}
          <p className="muted center-text">اكبس على جواب عشان تطلب دمجه مع جواب ثاني (الأغلبية بتقرر).</p>
          <Btn kind={(g.doneReview as string[]).includes(me) ? 'mint' : 'tomato'} icon="check" disabled={(g.doneReview as string[]).includes(me)} onClick={() => send('done-review')}>
            تمام، احسبوا
          </Btn>
        </>
      )}
      {g.phase === 'scored' && <Points p={p} pts={g.pts ?? {}} />}
    </div>
  );
}
