/** محكمة خبصة */
import { useEffect } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import { Icon } from '../art/Icons.tsx';
import type { GameProps } from '../room/ctx.ts';
import { Btn } from '../ui/kit.tsx';
import { Banner, Head, Name, NextBtn, Points, Waiting } from './common.tsx';

const PHASE: Record<string, string> = { case: 'القضية', prosecution: 'الادعاء العام', defense: 'الدفاع', statement: 'كلمة المتهم الأخيرة', deliberate: 'المحلفين بيقرروا', verdict: 'الحكم' };

export default function Court(p: GameProps) {
  const { g, me, send } = p;
  const mine = g.me as { isPlayer: boolean; hand: string[]; vote: boolean | null };
  const played = (g.played ?? []) as { by: string; card: string }[];
  const rv = g.reveal as null | { guilty: boolean; votes: Record<string, boolean>; sentence: string; pts: Record<string, number> };
  const jury = g.jury as string[];
  useEffect(() => {
    if (played.length) sfx('stamp');
  }, [played.length]);
  useEffect(() => {
    if (g.phase === 'verdict') sfx('stamp');
  }, [g.phase]);
  const role = me === g.defendant ? 'المتهم' : me === g.prosecutor ? 'المدعي العام' : me === g.lawyer ? 'المحامي' : 'محلّف';
  const bench = (
    <div className="court-bench">
      {[
        [g.prosecutor, 'المدعي', { hat: 'detective' }],
        [g.defendant, 'المتهم', {}],
        [g.lawyer, 'المحامي', { neck: 'tie' }],
      ].map(([id, label, extra]) => {
        const m = p.m(id as string);
        if (!m) return null;
        const speaking = g.speaker === id;
        return (
          <div key={label as string} className={`bench-seat ${speaking ? 'speaking' : ''}`}>
            <Character avatar={{ ...m.avatar, ...(extra as object) }} size={speaking ? 110 : 84} expr={speaking ? 'talk' : id === g.defendant ? (rv ? (rv.guilty ? 'lose' : 'win') : 'exposed') : 'suspicious'} />
            <span className="chip">{label as string}</span>
            <Name p={p} id={id as string} />
          </div>
        );
      })}
    </div>
  );
  return (
    <div className="g-screen court">
      <Head p={p} title={PHASE[g.phase]} sub={`إنت: ${role}`} />
      <div className="charge paper">
        <span className="gavel-ico"><Icon name="gavel" /></span>
        <p>{g.charge}</p>
      </div>
      {bench}
      {g.speaker === me && (g.phase === 'prosecution' || g.phase === 'defense' || g.phase === 'statement') && (
        <Banner tone="tomato">
          دورك تحكي! {g.phase !== 'statement' && 'ارمي أدلتك وإنت بتحكي.'}
          <Btn size="sm" kind="saffron" onClick={() => send('done')}>
            خلصت
          </Btn>
        </Banner>
      )}
      {mine.hand.length > 0 && (g.phase === 'prosecution' || g.phase === 'defense' || g.phase === 'case') && (
        <div className="evidence-hand">
          {mine.hand.map((c) => (
            <button key={c} className="evidence-card" disabled={g.speaker !== me} onClick={() => send('play', { card: c })}>
              <small>دليل</small>
              <b>{c}</b>
            </button>
          ))}
        </div>
      )}
      {played.length > 0 && (
        <div className="evidence-table">
          {played.map((e, i) => (
            <div key={i} className={`evidence-card played stamp ${e.by === g.prosecutor ? 'pro' : 'def'}`}>
              <small>{e.by === g.prosecutor ? 'دليل الادعاء' : 'دليل الدفاع'}</small>
              <b>{e.card}</b>
            </div>
          ))}
        </div>
      )}
      {g.phase === 'deliberate' && (
        <>
          {jury.includes(me) ? (
            <div className="row center-row">
              <Btn kind={mine.vote === true ? 'tomato' : 'stone'} size="lg" onClick={() => send('vote', { guilty: true })}>
                مذنب!
              </Btn>
              <Btn kind={mine.vote === false ? 'mint' : 'stone'} size="lg" onClick={() => send('vote', { guilty: false })}>
                بريء
              </Btn>
            </div>
          ) : (
            <Banner>هيئة المحلفين بتقرر...</Banner>
          )}
          <Waiting p={{ ...p, g: { ...g, players: jury } }} done={g.voted ?? []} label="المحلفين" />
        </>
      )}
      {rv && (
        <>
          <div className={`verdict-stamp stamp ${rv.guilty ? 'guilty' : 'innocent'}`}>{rv.guilty ? 'مذنب!' : 'براءة!'}</div>
          {rv.guilty && <p className="sentence pop">{rv.sentence}</p>}
          <Points p={p} pts={rv.pts} />
          <NextBtn p={p} label="القضية الجاية" />
        </>
      )}
    </div>
  );
}
