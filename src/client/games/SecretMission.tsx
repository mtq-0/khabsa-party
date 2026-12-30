/** المهمة السرية */
import { useState } from 'react';
import { Character } from '../art/Character.tsx';
import type { GameProps } from '../room/ctx.ts';
import { Btn, Sheet } from '../ui/kit.tsx';
import { Banner, Choices, Head, Name, NextBtn, Points, SecretCard, nm } from './common.tsx';

export default function SecretMission(p: GameProps) {
  const { g, me, send } = p;
  const mine = g.me as { isPlayer: boolean; mission: string | null; claimed: boolean; burned: string | null; used: string[]; verdicts: Record<string, boolean | null> };
  const options = g.options as Record<string, string[]> | null;
  const claims = g.claims as null | { player: string; mission: string; voted: string[]; result: Record<string, boolean> | null }[];
  const exposes = (g.exposes ?? []) as { by: string; target: string; ok: boolean }[];
  const burned = g.burned as Record<string, string>;
  const [expose, setExpose] = useState<string | null>(null);
  const card = (
    <SecretCard tone={mine.burned ? 'tomato' : 'night'} autoOpen={g.phase !== 'brief'}>
      <small className="muted">مهمتك السرية</small>
      <p className="q-text">{mine.mission}</p>
      {mine.burned && <b className="stamp">انحرقت! كشفك {nm(p, mine.burned)}</b>}
    </SecretCard>
  );
  if (g.phase === 'brief')
    return (
      <div className="g-screen">
        <Head p={p} title="مهمتك" sub={`موضوع الحكي: ${g.topic}`} />
        {card}
        <Banner>نفّذها بالحكي وإنتوا بتحكوا عن الموضوع، بدون ما حدا ينتبه.</Banner>
      </div>
    );
  if (g.phase === 'talk')
    return (
      <div className="g-screen">
        <Head p={p} title="احكوا!" sub={`الموضوع: ${g.topic}`} />
        {card}
        {!mine.claimed && !mine.burned && (
          <Btn kind="mint" icon="check" onClick={() => send('claim')}>
            خلّصت مهمتي!
          </Btn>
        )}
        {mine.claimed && <Banner tone="mint">قلت إنك خلّصت. بالآخر الشلة بتحكم.</Banner>}
        <h3 className="sec-title small">شاكك بحدا؟ اكشفه ({g.maxExposes - mine.used.length} محاولات)</h3>
        <div className="pick-grid">
          {g.players
            .filter((id) => id !== me)
            .map((id) => (
              <div key={id} className="mission-target">
                <Character avatar={p.m(id)!.avatar} size={64} expr={burned[id] ? 'exposed' : (g.claimed as string[]).includes(id) ? 'win' : 'idle'} still={!!burned[id]} />
                <Name p={p} id={id} />
                {burned[id] ? (
                  <span className="chip tomato">انكشف</span>
                ) : (
                  <Btn size="sm" kind="saffron" disabled={mine.used.includes(id) || mine.used.length >= g.maxExposes} onClick={() => setExpose(id)}>
                    اكشفه
                  </Btn>
                )}
              </div>
            ))}
        </div>
        {exposes.slice(-3).map((e, i) => (
          <Banner key={i} tone={e.ok ? 'mint' : 'tomato'}>
            {nm(p, e.by)} {e.ok ? `كشف مهمة ${nm(p, e.target)}! +2` : `غلط بكشف ${nm(p, e.target)}. -1`}
          </Banner>
        ))}
        <Sheet open={!!expose} onClose={() => setExpose(null)} label="اكشف">
          <h2>شو مهمة {nm(p, expose)}؟</h2>
          {expose && options?.[expose] && (
            <Choices
              cols={1}
              options={options[expose]}
              onPick={(_, o) => {
                send('expose', { target: expose, choice: o });
                setExpose(null);
              }}
            />
          )}
        </Sheet>
      </div>
    );
  if (g.phase === 'verify')
    return (
      <div className="g-screen">
        <Head p={p} title="الحكم" sub="فعلاً نفّذوا مهماتهم؟" />
        {claims?.map((c) => (
          <div key={c.player} className="claim paper">
            <div className="row">
              <Character avatar={p.m(c.player)!.avatar} size={56} still />
              <div className="grow">
                <Name p={p} id={c.player} />
                <p>{c.mission}</p>
              </div>
            </div>
            {c.player !== me && (
              <div className="row center-row">
                <Btn size="sm" kind={mine.verdicts[c.player] === true ? 'mint' : 'stone'} icon="check" onClick={() => send('verdict', { target: c.player, yes: true })}>
                  نفّذها
                </Btn>
                <Btn size="sm" kind={mine.verdicts[c.player] === false ? 'tomato' : 'stone'} icon="x" onClick={() => send('verdict', { target: c.player, yes: false })}>
                  لأ
                </Btn>
              </div>
            )}
          </div>
        ))}
      </div>
    );
  const missions = g.missions as Record<string, string> | null;
  return (
    <div className="g-screen">
      <Head p={p} title="المهمات كانت" />
      {missions &&
        Object.entries(missions).map(([id, m]) => {
          const c = claims?.find((x) => x.player === id);
          const yes = c?.result ? Object.values(c.result).filter(Boolean).length : 0;
          const total = c?.result ? Object.values(c.result).length : 0;
          return (
            <div key={id} className="list-row paper">
              <Character avatar={p.m(id)?.avatar ?? p.m(me)!.avatar} size={44} still expr={c && yes * 2 > total ? 'win' : burned[id] ? 'exposed' : 'idle'} />
              <div className="grow">
                <Name p={p} id={id} />
                <p>{m}</p>
              </div>
              {burned[id] ? <span className="chip tomato">انحرقت</span> : c ? <span className={`chip ${yes * 2 > total ? 'mint' : ''}`}>{yes}/{total}</span> : <span className="chip">ما ادّعى</span>}
            </div>
          );
        })}
      <Points p={p} pts={g.pts ?? {}} />
      <NextBtn p={p} />
    </div>
  );
}
