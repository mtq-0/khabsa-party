/** مين برا السالفة؟ + مين برا الصورة؟ */
import { useState } from 'react';
import { Character } from '../art/Character.tsx';
import type { GameProps } from '../room/ctx.ts';
import { Btn } from '../ui/kit.tsx';
import { Banner, Choices, Head, Name, NextBtn, PickPlayer, Points, SecretCard, Verdict, Waiting, nm } from './common.tsx';

interface Credit { a: string; l: string; u: string }

export const imgUrl = (k: string, size = 'w780') => (k.startsWith('tmdb:') ? `https://image.tmdb.org/t/p/${size}${k.slice(5)}` : `/photos/${k}.webp`);

function Photo({ k, credit }: { k: string | null | undefined; credit?: Credit | null }) {
  if (!k) return null;
  return (
    <figure className="photo">
      <img src={imgUrl(k)} alt="" draggable={false} referrerPolicy="no-referrer" />
      {credit && credit.a === 'TMDB' ? (
        <figcaption>
          <a href={credit.u} target="_blank" rel="noopener noreferrer">
            صورة من TMDB
          </a>
        </figcaption>
      ) : credit && (
        <figcaption>
          <a href={credit.u} target="_blank" rel="noopener noreferrer">
            {credit.a}
          </a>{' '}
          · {credit.l}
        </figcaption>
      )}
    </figure>
  );
}

function MyCard({ p, compact }: { p: GameProps; compact?: boolean }) {
  const { g } = p;
  const me = g.me as { role?: string; word?: string; poster?: string | null; category?: string | null; image?: string | null };
  const pic = g.variant === 'picture';
  const isOut = me.role === 'outsider';
  return (
    <SecretCard key={g.phase === 'reveal' ? g.key : 'card'} tone={isOut ? 'tomato' : 'mint'} autoOpen={compact} onSeen={() => g.phase === 'reveal' && p.send('seen', {}, { quiet: true })}>
      {pic ? (
        <>
          {me.image ? <Photo k={me.image} /> : <p className="big-word">إنت برا الصورة!</p>}
          <p className="muted">{me.image ? 'هاي صورتك. اوصفها بدون ما تفضحها.' : `ما معك صورة. التصنيف: ${me.category}`}</p>
        </>
      ) : isOut ? (
        <>
          <Character avatar={p.m(p.me)!.avatar} expr="exposed" size={90} still />
          <p className="big-word">إنت برا السالفة!</p>
          <p>{me.category ? `التصنيف: ${me.category}` : 'ولا حتى التصنيف بتعرفه!'} — اعمل حالك فاهم.</p>
        </>
      ) : (
        <>
          <small className="muted">الكلمة السرية</small>
          {me.poster && <img className="poster" src={`https://image.tmdb.org/t/p/w342${me.poster}`} alt="" referrerPolicy="no-referrer" />}
          <p className="big-word">{me.word}</p>
          <p className="muted">التصنيف: {me.category}</p>
        </>
      )}
    </SecretCard>
  );
}

export default function Outsider(p: GameProps) {
  const { g, me, send } = p;
  const [peek, setPeek] = useState(false);
  const mine = g.me as { isPlayer: boolean; voted?: string | null; options?: string[]; guess?: string | null; role?: string };
  const rv = g.reveal as null | { outsiders: string[]; caught: string[]; answer: string | null; poster?: string | null; imgA: string | null; imgB: string | null; labelB: string | null; credits: { a: Credit; b: Credit } | null; guesses: Record<string, string>; pts: Record<string, number>; counts: Record<string, number> };
  const pic = g.variant === 'picture';
  const ready: string[] = g.ready ?? [];
  if (!mine.isPlayer) return <Spectate p={p} />;

  switch (g.phase) {
    case 'reveal':
      return (
        <div className="g-screen">
          <Head p={p} title="شوف بطاقتك" sub="خبّي الشاشة عن اللي جنبك" />
          <MyCard p={p} />
          <p className="muted center-text"><span className="ltr">{g.seen}/{g.players.length}</span> شافوا بطاقاتهم</p>
        </div>
      );
    case 'turns': {
      const asker = g.asker as string;
      const askee = g.askee as string;
      return (
        <div className="g-screen">
          <Head p={p} title={pic ? 'دور الوصف' : 'دور الأسئلة'} />
          <div className="qa-stage">
            <div className="qa-who">
              <Character avatar={p.m(asker)!.avatar} expr="talk" size={110} />
              <Name p={p} id={asker} />
            </div>
            <div className="qa-arrow">{pic ? 'يوصف لـ' : 'يسأل'}</div>
            <div className="qa-who">
              <Character avatar={p.m(askee)!.avatar} expr="think" size={110} />
              <Name p={p} id={askee} />
            </div>
          </div>
          {asker === me ? (
            <Banner tone="tomato">
              {pic ? `دورك! اوصف صورتك لـ ${nm(p, askee)} بكلمة أو جملة.` : `دورك! اسأل ${nm(p, askee)} سؤال عن الكلمة.`}
              <Btn kind="saffron" icon="check" onClick={() => send('turn:done')}>
                خلصت
              </Btn>
            </Banner>
          ) : askee === me ? (
            <Banner tone="sky">{pic ? 'اسمع الوصف... هل بيشبه صورتك؟' : 'جاوب بذكاء! لا تفضح الكلمة.'}</Banner>
          ) : (
            <Banner>ركّز بالجواب... مين حاسس حاله غريب؟</Banner>
          )}
          <div className="row center-row">
            <Btn size="sm" kind="stone" icon="eye" onClick={() => setPeek((x) => !x)}>
              بطاقتي
            </Btn>
            <Btn size="sm" kind={ready.includes(me) ? 'mint' : 'saffron'} icon="hand" disabled={!g.canVote || ready.includes(me)} onClick={() => send('ready')}>
              {g.canVote ? (ready.includes(me) ? 'جاهز' : 'جاهز للتصويت') : 'التصويت بعد ما الكل يسأل'}
            </Btn>
          </div>
          {peek && <MyCard p={p} compact />}
          <div className="turn-track" aria-label="مين سأل">
            {g.players.map((id) => (
              <span key={id} className={`chip ${(g.asked?.[id] ?? 0) > 0 ? 'done' : ''}`}>
                <bdi>{nm(p, id)}</bdi> <span className="ltr">{g.asked?.[id] ?? 0}</span>
              </span>
            ))}
          </div>
          {ready.length > 0 && <Waiting p={p} done={ready} label="لسا مش جاهزين" />}
        </div>
      );
    }
    case 'discuss':
      return (
        <div className="g-screen">
          <Head p={p} title="ناقشوا!" sub="مين شكله برا السالفة؟ دافعوا عن حالكم" />
          <MyCard p={p} compact />
          <Btn kind={ready.includes(me) ? 'mint' : 'tomato'} size="lg" icon="hand" disabled={ready.includes(me)} onClick={() => send('ready')}>
            {ready.includes(me) ? 'مستنيين الباقي' : 'جاهز للتصويت'}
          </Btn>
          <Waiting p={p} done={ready} />
        </div>
      );
    case 'vote':
      return (
        <div className="g-screen">
          <Head p={p} title="صوّت!" sub={`مين ${pic ? 'برا الصورة' : 'برا السالفة'}؟ (${g.outsiderCount > 1 ? `في ${g.outsiderCount}` : 'واحد'})`} />
          <PickPlayer p={p} chosen={mine.voted} onPick={(t) => send('vote', { target: t })} />
          <Waiting p={p} done={g.voted ?? []} label="لسا ما صوّتوا" />
        </div>
      );
    case 'verdict': {
      const o = rv!.outsiders[0];
      const caught = rv!.outsiders.length > 1 ? rv!.caught.length > 0 : rv!.caught.includes(o);
      return (
        <div className="g-screen">
          <Head p={p} />
          <Verdict p={p} who={o} good={caught} stamp={caught ? 'انمسك!' : 'هرب!'} line={rv!.outsiders.length > 1 ? rv!.outsiders.map((x) => `${nm(p, x)} ${rv!.caught.includes(x) ? 'انمسك' : 'هرب'}`).join(' · ') : <>{nm(p, o)} كان برا {pic ? 'الصورة' : 'السالفة'}!</>} />
        </div>
      );
    }
    case 'guess':
      return (
        <div className="g-screen">
          <Head p={p} title="الفرصة الأخيرة" />
          {rv!.outsiders.includes(me) ? (
            <>
              <Banner tone="tomato">{pic ? 'شو كانت صورة الأغلبية؟' : 'شو كانت الكلمة؟ خمّن صح وخذ بونص!'}</Banner>
              <Choices options={mine.options ?? []} chosen={mine.guess} onPick={(_, o) => send('guess', { choice: o })} cols={3} />
            </>
          ) : (
            <Banner>
              <Name p={p} id={rv!.outsiders[0]} /> عم يحاول يخمّن {pic ? 'الصورة' : 'الكلمة'}...
            </Banner>
          )}
        </div>
      );
    case 'roundEnd':
      return (
        <div className="g-screen">
          <Head p={p} title={pic ? 'الصور كانت' : 'الكلمة كانت'} />
          {pic ? (
            <div className="photo-pair">
              <div>
                <Photo k={rv!.imgA} credit={rv!.credits?.a} />
                <b>{rv!.answer}</b>
                <small>صورة الأغلبية</small>
              </div>
              {rv!.imgB && (
                <div>
                  <Photo k={rv!.imgB} credit={rv!.credits?.b} />
                  <b>{rv!.labelB}</b>
                  <small>صورة اللي برا</small>
                </div>
              )}
            </div>
          ) : (
            <div className="center-stack">
              {rv!.poster && <img className="poster pop" src={`https://image.tmdb.org/t/p/w342${rv!.poster}`} alt="" referrerPolicy="no-referrer" />}
              <p className="big-word pop">{rv!.answer}</p>
            </div>
          )}
          {Object.entries(rv!.guesses).map(([k, v]) => (
            <Banner key={k} tone={v === rv!.answer ? 'mint' : 'tomato'}>
              <Name p={p} id={k} /> خمّن: {v} {v === rv!.answer ? '— صح! +1' : '— غلط'}
            </Banner>
          ))}
          <Points p={p} pts={rv!.pts} />
          <NextBtn p={p} />
        </div>
      );
  }
  return null;
}

function Spectate({ p }: { p: GameProps }) {
  return (
    <div className="g-screen">
      <Head p={p} title="إنت بتتفرج" sub="بتلعب الجولة الجاية" />
      <Points p={p} pts={{}} />
    </div>
  );
}
