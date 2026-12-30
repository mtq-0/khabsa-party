/** اضحكني إذا بتقدر */
import { useState } from 'react';
import { Character } from '../art/Character.tsx';
import { LaughScene } from '../art/Scene.tsx';
import type { GameProps } from '../room/ctx.ts';
import { Report } from '../room/RoomBar.tsx';
import { Head, NextBtn, Points, TextInput, Waiting , nm } from './common.tsx';

interface Cap { id: string; text: string; mine: boolean; by?: string; votes?: number }

export default function MakeLaugh(p: GameProps) {
  const { g, send } = p;
  const mine = g.me as { isPlayer: boolean; caption: string | null; vote: string | null };
  const caps = (g.captions ?? []) as Cap[];
  const [report, setReport] = useState<Cap | null>(null);
  const res = g.phase === 'results';
  const stage = (
    <div className="laugh-stage">
      {g.scene && <LaughScene id={g.scene} />}
      <div className="prompt-card paper">
        <p>{g.prompt}</p>
      </div>
    </div>
  );
  if (g.phase === 'write')
    return (
      <div className="g-screen">
        <Head p={p} title="اكتب أهضم تعليق" />
        {stage}
        {mine.isPlayer && <TextInput placeholder="تعليقك..." max={100} multiline done={!!mine.caption} doneText={`تعليقك: ${mine.caption ?? ''}`} onSubmit={(t) => send('caption', { text: t })} />}
        <Waiting p={p} done={g.written ?? []} />
      </div>
    );
  const max = Math.max(1, ...caps.map((c) => c.votes ?? 0));
  return (
    <div className="g-screen">
      <Head p={p} title={res ? 'الأهضم!' : 'صوّت للأهضم'} />
      {stage}
      <div className="captions">
        {(res ? [...caps].sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0)) : caps).map((c, i) => (
          <div key={c.id} className={`caption-card rise d${(i % 5) + 1} ${mine.vote === c.id ? 'chosen' : ''} ${res && c.votes === max ? 'top' : ''}`}>
            <button disabled={res || c.mine || !!mine.vote || !mine.isPlayer} onClick={() => send('vote', { caption: c.id })}>
              <bdi>«{c.text}»</bdi>
              {c.mine && !res && <small>تعليقك</small>}
            </button>
            {res && (
              <div className="row">
                {c.by && p.m(c.by) && <Character avatar={p.m(c.by)!.avatar} size={36} still expr={c.votes === max ? 'laugh' : 'idle'} />}
                <bdi>{nm(p, c.by)}</bdi>
                <span className="chip">{c.votes} صوت</span>
                {!c.mine && (
                  <button className="report-link" onClick={() => setReport(c)}>
                    بلّغ
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      {!res && <Waiting p={p} done={g.voted ?? []} label="لسا بيصوّتوا" />}
      {res && (
        <>
          <Points p={p} pts={g.pts ?? {}} />
          <NextBtn p={p} label="الموقف الجاي" />
        </>
      )}
      <Report room={p.room} target={report?.by ?? null} context={report?.text} onClose={() => setReport(null)} />
    </div>
  );
}
