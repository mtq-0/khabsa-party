/** مين برا الرسمة؟ — one shared canvas, one line per turn, each player in their own colour. */
import { useEffect, useMemo, useState } from 'react';
import { DRAW_COLORS, type Stroke } from '../../shared/protocol.ts';
import { sfx } from '../audio/audio.ts';
import type { GameProps } from '../room/ctx.ts';
import { on, sendDraw } from '../net/room.ts';
import { Btn } from '../ui/kit.tsx';
import { DrawCanvas, Tools } from './Canvas.tsx';
import { Banner, Choices, Head, Name, NextBtn, PickPlayer, Points, SecretCard, Verdict, Waiting, nm } from './common.tsx';

export default function OutsiderDraw(p: GameProps) {
  const { g, me, send } = p;
  const mine = g.me as { isPlayer: boolean; role: string | null; word: string | null; category: string | null; options: string[] | null; voted: string | null; color: number | null };
  const lines = (g.lines ?? []) as { pid: string; s: Stroke }[];
  const colors = g.colors as Record<string, number>;
  const rv = g.reveal as null | { outsider: string; caught: boolean; answer: string | null; guess: string | null; pts: Record<string, number> };
  const [size, setSize] = useState(1);
  const [live, setLive] = useState<Stroke[]>([]);
  const [pending, setPending] = useState<Stroke | null>(null);
  const ready: string[] = g.ready ?? [];
  const isMyTurn = g.phase === 'turn' && g.drawer === me;
  // live preview of the drawer's line
  useEffect(() => {
    setLive([]);
    setPending(null);
    return on('draw', (m) => m.k === g.key && m.s && setLive((l) => [...l, m.s!]));
  }, [g.key]);
  const strokes = useMemo(() => [...lines.map((l) => l.s), ...live, ...(pending ? [pending] : [])], [lines, live, pending]);
  const card = (
    <SecretCard key={g.phase === 'reveal' ? g.key : 'card'} tone={mine.role === 'outsider' ? 'tomato' : 'mint'} autoOpen={g.phase !== 'reveal'} onSeen={() => g.phase === 'reveal' && send('seen', {}, { quiet: true })}>
      {mine.role === 'outsider' ? (
        <>
          <p className="big-word">إنت برا الرسمة!</p>
          <p>{mine.category ? `التصنيف: ${mine.category}` : 'ولا بتعرف التصنيف!'} — ارسم خط بيبيّن إنك فاهم.</p>
        </>
      ) : (
        <>
          <small className="muted">ارسموا</small>
          <p className="big-word">{mine.word}</p>
          <small>{mine.category}</small>
        </>
      )}
    </SecretCard>
  );
  const legend = (
    <div className="color-legend">
      {Object.entries(colors).map(([pid, c]) => (
        <span key={pid} className={`chip ${g.drawer === pid ? 'saffron' : ''}`}>
          <i className="dot" style={{ background: DRAW_COLORS[c] }} />
          <bdi>{nm(p, pid)}</bdi> <small className="ltr">{g.drawn?.[pid] ?? 0}</small>
        </span>
      ))}
    </div>
  );
  if (g.phase === 'reveal')
    return (
      <div className="g-screen">
        <Head p={p} title="شوف كلمتك" />
        {card}
        <p className="muted center-text"><span className="ltr">{g.seen}/{g.players.length}</span> شافوا بطاقاتهم</p>
      </div>
    );
  if (g.phase === 'turn' || g.phase === 'discuss' || g.phase === 'vote')
    return (
      <div className="g-screen draw-screen">
        <Head p={p} title={g.phase === 'turn' ? (isMyTurn ? 'دورك! خط واحد بس' : <>دور <Name p={p} id={g.drawer} /></>) : g.phase === 'vote' ? 'مين برا الرسمة؟' : 'ناقشوا الرسمة'} />
        <div className="canvas-wrap">
          <DrawCanvas
            strokes={strokes}
            canDraw={isMyTurn && !pending}
            color={mine.color ?? 0}
            size={size}
            maxPoints={g.maxPoints ?? 300}
            onChunk={(s) => sendDraw(g.key, s)}
            onStroke={(s) => {
              setPending(s);
              sfx('pop');
              send('line', { stroke: { c: s.c, w: s.w, p: s.p } }).then((ok) => !ok && setPending(null));
            }}
          />
        </div>
        {isMyTurn && <Tools color={mine.color ?? 0} size={size} setColor={() => {}} setSize={setSize} colors={false} />}
        {legend}
        {g.phase === 'vote' ? (
          <>
            <PickPlayer p={p} chosen={mine.voted} onPick={(t) => send('vote', { target: t })} />
            <Waiting p={p} done={g.voted ?? []} label="لسا ما صوّتوا" />
          </>
        ) : (
          <>
            <details className="peek">
              <summary>بطاقتي</summary>
              {card}
            </details>
            <Btn size="sm" kind={ready.includes(me) ? 'mint' : 'saffron'} icon="hand" disabled={(g.phase === 'turn' && !g.canVote) || ready.includes(me)} onClick={() => send('ready')}>
              {ready.includes(me) ? 'جاهز' : g.phase === 'turn' && !g.canVote ? `كل واحد يرسم ${g.laps} خطوط الأول` : 'جاهز للتصويت'}
            </Btn>
            {ready.length > 0 && <Waiting p={p} done={ready} label="لسا مش جاهزين" />}
          </>
        )}
      </div>
    );
  if (g.phase === 'verdict')
    return (
      <div className="g-screen">
        <Head p={p} />
        <Verdict p={p} who={rv!.outsider} good={rv!.caught} stamp={rv!.caught ? 'انكشف!' : 'هرب!'} line={<>{nm(p, rv!.outsider)} كان برا الرسمة!</>} />
      </div>
    );
  if (g.phase === 'guess')
    return (
      <div className="g-screen">
        <Head p={p} title="شو كانت الكلمة؟" />
        <div className="canvas-wrap small">
          <DrawCanvas strokes={strokes} canDraw={false} color={0} size={1} />
        </div>
        {mine.options ? <Choices options={mine.options} chosen={null} onPick={(_, o) => send('guess', { choice: o })} cols={3} /> : <Banner><Name p={p} id={rv!.outsider} /> عم يخمّن...</Banner>}
      </div>
    );
  return (
    <div className="g-screen">
      <Head p={p} title="الكلمة كانت" />
      <p className="big-word pop">{rv?.answer}</p>
      {rv?.guess && <Banner tone={rv.guess === rv.answer ? 'mint' : 'tomato'}>خمّن: {rv.guess} {rv.guess === rv.answer ? '— صح! +1' : ''}</Banner>}
      <div className="canvas-wrap small">
        <DrawCanvas strokes={strokes} canDraw={false} color={0} size={1} />
      </div>
      {rv && <Points p={p} pts={rv.pts} />}
      <NextBtn p={p} />
    </div>
  );
}
