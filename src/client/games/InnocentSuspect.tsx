/** المتهم البريء */
import { Character } from '../art/Character.tsx';
import type { GameProps } from '../room/ctx.ts';
import { Btn } from '../ui/kit.tsx';
import { Banner, Choices, Head, Name, NextBtn, PickPlayer, Points, SecretCard, Verdict, Waiting, nm } from './common.tsx';

const ROLE = { detective: 'المحقق', suspect: 'المتهم البريء', witness: 'شاهد', spectator: 'متفرج' } as const;

export default function InnocentSuspect(p: GameProps) {
  const { g, me, send } = p;
  const mine = g.me as { role: keyof typeof ROLE; options: string[] | null; guessLabel: string };
  const details = g.details as { key: string; label: string; value: string | null }[];
  const rv = g.reveal as null | { suspect: string; accused: string | null; caught: boolean; guess: string | null; pts: Record<string, number> };
  const det = g.detective as string;
  const file = (
    <div className="case-file paper">
      <span className="tape" />
      <small>ملف القضية</small>
      <h3>{g.title}</h3>
      <ul>
        {details.map((d) => (
          <li key={d.key}>
            <b>{d.label}:</b> {d.value ?? <i className="redacted">██████</i>}
          </li>
        ))}
      </ul>
    </div>
  );
  const roleCard = (
    <SecretCard key={g.phase === 'brief' ? g.key : 'card'} tone={mine.role === 'suspect' ? 'tomato' : mine.role === 'detective' ? 'night' : 'mint'} autoOpen={g.phase !== 'brief'} onSeen={() => g.phase === 'brief' && send('seen', {}, { quiet: true })}>
      <small className="muted">دورك</small>
      <p className="big-word">{ROLE[mine.role]}</p>
      {mine.role === 'suspect' && <p>ما بتعرف تفاصيل القضية! جاوب كأنك شاهد عارف كل إشي.</p>}
      {mine.role === 'witness' && <p>إنت شفت كل إشي. ساعد المحقق بس بدون ما تفضح التفاصيل للمتهم.</p>}
      {mine.role === 'detective' && <p>إنت بتعرف التفاصيل. استجوب الشهود ودوّر على اللي ما بيعرف.</p>}
      {file}
    </SecretCard>
  );
  switch (g.phase) {
    case 'brief':
      return (
        <div className="g-screen">
          <Head p={p} title="قضية جديدة!" sub={<>المحقق: <Name p={p} id={det} /></>} />
          {roleCard}
          <p className="muted center-text"><span className="ltr">{g.seen}/{g.players.length}</span> قرأوا بطاقاتهم</p>
        </div>
      );
    case 'pick':
    case 'question':
      return (
        <div className="g-screen">
          <Head p={p} title={g.phase === 'question' ? 'استجواب!' : 'المحقق بيختار مين يستجوب'} sub={<span className="ltr">{g.asked}/{g.maxQuestions}</span>} />
          {g.phase === 'question' ? (
            <div className="qa-stage">
              <div className="qa-who">
                <Character avatar={{ ...p.m(det)!.avatar, hat: 'detective' }} expr="suspicious" size={110} />
                <Name p={p} id={det} />
              </div>
              <div className="qa-arrow">بيسأل</div>
              <div className="qa-who">
                <Character avatar={p.m(g.current)!.avatar} expr="talk" size={110} />
                <Name p={p} id={g.current} />
              </div>
            </div>
          ) : null}
          {mine.role === 'detective' && g.phase === 'pick' && (
            <>
              <Banner>اختار مين بدك تستجوب (بالصوت):</Banner>
              <PickPlayer p={p} onPick={(t) => send('question', { target: t })} />
            </>
          )}
          {(mine.role === 'detective' || me === g.current) && g.phase === 'question' && (
            <Btn kind="saffron" icon="check" onClick={() => send('next')}>
              خلص الاستجواب
            </Btn>
          )}
          {mine.role === 'detective' && g.asked >= 3 && (
            <Btn kind="tomato" icon="gavel" onClick={() => send('to-accuse')}>
              عرفته! بدي أتهم
            </Btn>
          )}
          <div className="role-strip">
            <span className="chip saffron">إنت: {ROLE[mine.role]}</span>
            <small className="grow">{mine.role === 'suspect' ? 'ما بتعرف التفاصيل... جاوب بثقة!' : 'لا تفضح التفاصيل للمتهم.'}</small>
          </div>
          {mine.role === 'suspect' ? (
            <div className="case-file paper">
              <small>عنوان القضية</small>
              <h3>{g.title}</h3>
            </div>
          ) : (
            file
          )}
        </div>
      );
    case 'accuse':
      return (
        <div className="g-screen">
          <Head p={p} title="ساعة الحقيقة" sub="المحقق بيتهم..." />
          {mine.role === 'detective' ? <PickPlayer p={p} onPick={(t) => send('accuse', { target: t })} /> : <Banner>كلكم بريئين... إلا واحد ما بيعرف شو صار!</Banner>}
        </div>
      );
    case 'verdict':
      return (
        <div className="g-screen">
          <Head p={p} />
          <Verdict p={p} who={rv!.suspect} good={rv!.caught} stamp={rv!.caught ? 'انمسك!' : 'هرب!'} line={rv!.accused ? <>المحقق اتّهم {nm(p, rv!.accused)}. المتهم البريء كان {nm(p, rv!.suspect)}!</> : 'المحقق ما اتّهم حدا!'} />
        </div>
      );
    case 'guess':
      return (
        <div className="g-screen">
          <Head p={p} title={`${mine.guessLabel}؟`} />
          {mine.options ? (
            <>
              <Banner tone="tomato">آخر فرصة: خمّن هالتفصيلة من القضية (+1)</Banner>
              <Choices options={mine.options} onPick={(_, o) => send('guess', { choice: o })} />
            </>
          ) : (
            <Banner>
              <Name p={p} id={rv!.suspect} /> عم يخمّن {mine.guessLabel}...
            </Banner>
          )}
        </div>
      );
    default:
      return (
        <div className="g-screen">
          <Head p={p} title="القضية كاملة" />
          {file}
          {rv?.guess && <Banner tone="saffron">المتهم خمّن: {rv.guess}</Banner>}
          {rv && <Points p={p} pts={rv.pts} />}
          <NextBtn p={p} label="القضية الجاية" />
        </div>
      );
  }
}
