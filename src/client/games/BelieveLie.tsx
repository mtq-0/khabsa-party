/** كذبة وصدّقوها */
import { useEffect, useState } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import type { GameProps } from '../room/ctx.ts';
import { Report } from '../room/RoomBar.tsx';
import { Banner, Head, NextBtn, Points, TextInput, Waiting , nm } from './common.tsx';

interface Opt { id: string; text: string; mine: boolean; truth?: boolean; authors?: string[]; pickers?: string[] }

export default function BelieveLie(p: GameProps) {
  const { g, send } = p;
  const mine = g.me as { isPlayer: boolean; lie: string | null; pick: string | null };
  const opts = (g.options ?? []) as Opt[];
  const rv = g.reveal as null | { answer: string; pts: Record<string, number> };
  const [report, setReport] = useState<{ target: string; text: string } | null>(null);
  useEffect(() => {
    if (rv) sfx('reveal');
  }, [!!rv]);
  const q = <div className="prompt-card paper pop" key={g.round}><p>{String(g.question).replace('___', '______')}</p></div>;
  if (g.phase === 'write')
    return (
      <div className="g-screen">
        <Head p={p} title="اكتب كذبة مقنعة" sub="الجواب الحقيقي غريب... كذبتك لازم تكون أغرب أو أقنع" />
        {q}
        {mine.isPlayer && <TextInput placeholder="كذبتك" max={40} done={!!mine.lie} doneText={`كذبتك: ${mine.lie ?? ''}`} onSubmit={(t) => send('lie', { text: t })} />}
        <Waiting p={p} done={g.written ?? []} />
      </div>
    );
  return (
    <div className="g-screen">
      <Head p={p} title={rv ? 'الحقيقة هي...' : 'وين الحقيقة؟'} />
      {q}
      <div className="lie-options">
        {opts.map((o, i) => {
          const chosen = mine.pick === o.id;
          return (
            <div key={o.id} className={`lie-opt rise d${(i % 5) + 1} ${chosen ? 'chosen' : ''} ${rv ? (o.truth ? 'truth' : 'lie') : ''}`}>
              <button disabled={!!rv || o.mine || !!mine.pick || !mine.isPlayer} onClick={() => (sfx('vote'), send('pick', { option: o.id }))}>
                <bdi>{o.text}</bdi>
                {o.mine && !rv && <small>كذبتك</small>}
              </button>
              {rv && (
                <div className="lie-meta">
                  {o.truth ? <b className="stamp">الحقيقة!</b> : o.authors?.length ? <span>كذبة {o.authors.map((a) => nm(p, a)).join(' و ')}</span> : <span>كذبة خبصة</span>}
                  <div className="lie-pickers">
                    {o.pickers?.map((x) => (p.m(x) ? <Character key={x} avatar={p.m(x)!.avatar} size={30} still expr={o.truth ? 'win' : 'exposed'} /> : null))}
                  </div>
                  {!o.truth && o.authors?.[0] && o.authors[0] !== p.me && (
                    <button className="report-link" onClick={() => setReport({ target: o.authors![0], text: o.text })}>
                      بلّغ
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {!rv && <Waiting p={p} done={g.picked ?? []} label="لسا بيختاروا" />}
      {rv && (
        <>
          <Banner tone="mint">الحقيقة: {rv.answer}</Banner>
          <Points p={p} pts={rv.pts} />
          <NextBtn p={p} label="السؤال الجاي" />
        </>
      )}
      <Report room={p.room} target={report?.target ?? null} context={report?.text} onClose={() => setReport(null)} />
    </div>
  );
}
