/** الكلمة الملعونة */
import { useEffect } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import { Icon } from '../art/Icons.tsx';
import type { GameProps } from '../room/ctx.ts';
import { Btn } from '../ui/kit.tsx';
import { Banner, Head, Name, NextBtn, Points, nm } from './common.tsx';

export default function CursedWord(p: GameProps) {
  const { g, me, send } = p;
  const words = g.words as Record<string, string | null>;
  const lives = g.lives as Record<string, number>;
  const report = g.report as null | { by: string; target: string; word: string | null; voters: string[]; votes: string[] };
  const log = (g.log ?? []) as { id: number; by: string; target: string; word: string | null; ok: boolean }[];
  const lastLog = log[log.length - 1];
  useEffect(() => {
    if (report) sfx('buzz');
  }, [report?.by, report?.target]);
  useEffect(() => {
    if (lastLog) sfx(lastLog.ok ? 'stamp' : 'boing');
  }, [lastLog?.id]);
  const grid = (
    <div className="cursed-grid">
      {g.players.map((id) => {
        const m = p.m(id);
        if (!m) return null;
        const dead = (lives[id] ?? 0) <= 0;
        return (
          <div key={id} className={`cursed-slot ${dead ? 'dead' : ''} ${id === me ? 'me' : ''}`}>
            <div className="cursed-word">{id === me ? '؟؟؟' : words[id]}</div>
            <Character avatar={m.avatar} size={70} expr={dead ? 'lose' : report?.target === id ? 'exposed' : 'idle'} still={dead} />
            <b>
              <bdi>{m.name}</bdi>
            </b>
            <div className="hearts" aria-label={`${lives[id]} قلوب`}>
              {Array.from({ length: g.maxLives }, (_, i) => (
                <Icon key={i} name="heart" className={i < (lives[id] ?? 0) ? 'on' : ''} />
              ))}
            </div>
            {g.phase === 'talk' && id !== me && !dead && (
              <Btn size="sm" kind="tomato" onClick={() => send('report', { target: id })}>
                قالها!
              </Btn>
            )}
          </div>
        );
      })}
    </div>
  );
  if (g.phase === 'brief')
    return (
      <div className="g-screen">
        <Head p={p} title="الموضوع" />
        <div className="prompt-card paper pop">
          <p>{g.topic}</p>
        </div>
        <Banner>كل واحد إله كلمة ملعونة فوق راسه. إنت بتشوف كلمات الكل... إلا كلمتك!</Banner>
        {grid}
      </div>
    );
  if (g.phase === 'confirm' && report)
    return (
      <div className="g-screen">
        <Head p={p} title="بلاغ!" sub={<><Name p={p} id={report.by} /> بيقول إنه <Name p={p} id={report.target} /> قال كلمته</>} />
        <div className="center-stack">
          <Character avatar={p.m(report.target)!.avatar} expr="exposed" size={130} />
          <p className="big-word">{report.word ?? '؟؟؟'}</p>
        </div>
        {report.voters.includes(me) && !report.votes.includes(me) && (
          <div className="row center-row">
            <Btn kind="mint" size="lg" icon="check" onClick={() => send('confirm', { yes: true })}>
              قالها!
            </Btn>
            <Btn kind="stone" size="lg" icon="x" onClick={() => send('confirm', { yes: false })}>
              ما قالها
            </Btn>
          </div>
        )}
        {report.target === me && (
          <Btn kind="tomato" onClick={() => send('admit')}>
            ماشي، قلتها
          </Btn>
        )}
        <p className="muted center-text">
          صوّت {report.votes.length} من {report.voters.length}
        </p>
      </div>
    );
  return (
    <div className="g-screen">
      <Head p={p} title={g.phase === 'roundEnd' ? 'خلصت الجولة' : 'احكوا!'} sub={g.phase === 'talk' ? `الموضوع: ${g.topic}` : undefined} />
      {lastLog && g.phase === 'talk' && (
        <Banner tone={lastLog.ok ? 'mint' : 'tomato'} key={lastLog.id}>
          {lastLog.ok ? (
            <>
              {nm(p, lastLog.by)} مسك {nm(p, lastLog.target)} وهو بيقول «{lastLog.word}»! +2
            </>
          ) : (
            <>بلاغ {nm(p, lastLog.by)} طلع غلط. -1</>
          )}
        </Banner>
      )}
      {grid}
      {g.phase === 'roundEnd' && (
        <>
          <Points p={p} pts={g.pts ?? {}} />
          <NextBtn p={p} />
        </>
      )}
    </div>
  );
}
