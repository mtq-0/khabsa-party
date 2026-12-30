/** خربط الرسمة — drawing telephone */
import { useEffect, useRef, useState } from 'react';
import type { Stroke } from '../../shared/protocol.ts';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import type { GameProps } from '../room/ctx.ts';
import { getBlob, serverNow } from '../net/room.ts';
import { Btn } from '../ui/kit.tsx';
import { DrawCanvas, Drawing, Tools, removeLastGroup } from './Canvas.tsx';
import { Banner, Head, Name, TextInput, Waiting, nm } from './common.tsx';

interface Entry { by: string; kind: 'text' | 'draw'; text: string | null; blob: string | null; missing: boolean }

function Blob({ id }: { id: string }) {
  const [s, setS] = useState<Stroke[] | null>(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    let live = true;
    getBlob<Stroke[]>(id).then((d) => {
      if (!live) return;
      setS(d);
      setDone(true);
    });
    return () => {
      live = false;
    };
  }, [id]);
  return s ? <Drawing strokes={s} /> : <div className="draw-placeholder">{s === null && done ? 'ما في رسمة' : '...'}</div>;
}

function Sketchpad({ p, onSubmit }: { p: GameProps; onSubmit: (s: Stroke[]) => Promise<boolean> | void }) {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [color, setColor] = useState(0);
  const [size, setSize] = useState(1);
  const sent = useRef(false);
  const latest = useRef(strokes);
  const ink = strokes.reduce((t, s) => t + s.p.length / 2, 0);
  latest.current = strokes;
  // hand in automatically just before time runs out
  useEffect(() => {
    const t = setInterval(() => {
      if (!sent.current && p.g.deadline && p.g.deadline - serverNow() < 2600) {
        sent.current = true;
        Promise.resolve(onSubmit(latest.current)).then((ok) => ok === false && (sent.current = false));
      }
    }, 300);
    return () => clearInterval(t);
  }, [p.g.deadline, onSubmit]);
  return (
    <>
      <div className="canvas-wrap">
        <DrawCanvas strokes={strokes} canDraw={strokes.length < 300 && ink < 5800} color={color} size={size} maxPoints={600} onStroke={(s) => setStrokes((l) => [...l, s])} />
      </div>
      <Tools color={color} size={size} setColor={setColor} setSize={setSize} onUndo={() => setStrokes((l) => removeLastGroup(l))} onClear={() => setStrokes([])} />
      <Btn
        kind="tomato"
        icon="send"
        disabled={!strokes.length}
        onClick={() => {
          sent.current = true;
          Promise.resolve(onSubmit(strokes)).then((ok) => ok === false && (sent.current = false));
        }}
      >
        سلّم الرسمة
      </Btn>
    </>
  );
}

function Chain({ p, owner, entries, reveal }: { p: GameProps; owner: string; entries: Entry[]; reveal?: boolean }) {
  const [n, setN] = useState(reveal ? 1 : entries.length);
  useEffect(() => {
    if (!reveal) return;
    setN(1);
    const t = setInterval(() => setN((x) => (x < entries.length ? (sfx('flip'), x + 1) : x)), 2600);
    return () => clearInterval(t);
  }, [owner, reveal, entries.length]);
  return (
    <div className="chain">
      <h3>
        سلسلة <Name p={p} id={owner} />
      </h3>
      {entries.slice(0, n).map((e, i) => (
        <div key={i} className={`chain-step rise ${e.kind}`}>
          <div className="chain-by">
            {p.m(e.by) && <Character avatar={p.m(e.by)!.avatar} size={36} still />}
            <small>
              <bdi>{nm(p, e.by)}</bdi> {i === 0 ? 'كتب' : e.kind === 'draw' ? 'رسم' : 'فهم'}
            </small>
          </div>
          {e.kind === 'text' ? <p className="chain-text">«{e.text}»</p> : e.blob ? <Blob id={e.blob} /> : null}
          {e.missing && <small className="muted">(ما لحق)</small>}
        </div>
      ))}
    </div>
  );
}

export default function DrawingChaos(p: GameProps) {
  const { g, me, send } = p;
  const mine = g.me as { isPlayer: boolean; done: boolean; prev: { kind: string; text: string | null; blob: string | null } | null; suggestion: string | null; voteDraw: string | null; voteText: string | null };
  const chains = (g.chains ?? []) as { owner: string; entries: Entry[] }[];
  const submitDrawing = (s: Stroke[]) => send('drawing', { strokes: s.map((x) => ({ c: x.c, w: x.w, p: x.p })) });
  if (g.phase === 'step') {
    const step = g.step as number;
    return (
      <div className="g-screen draw-screen">
        <Head p={p} title={step === 0 ? 'اكتب جملة غريبة' : g.kind === 'draw' ? 'ارسم هاي الجملة' : 'شو شايف بهالرسمة؟'} sub={<span className="ltr">{step + 1}/{g.steps}</span>} />
        {!mine.isPlayer ? (
          <Banner>إنت بتتفرج</Banner>
        ) : mine.done ? (
          <div className="done-box pop">سلّمت! استنى الباقي...</div>
        ) : step === 0 ? (
          <>
            <TextInput placeholder={mine.suggestion ?? 'جملة'} max={70} onSubmit={(t) => send('text', { text: t })} />
            <Btn size="sm" kind="stone" icon="dice" onClick={() => mine.suggestion && send('text', { text: mine.suggestion })}>
              استخدم الجملة الجاهزة
            </Btn>
          </>
        ) : g.kind === 'draw' ? (
          <>
            <div className="prompt-card paper">
              <p>«{mine.prev?.text}»</p>
            </div>
            <Sketchpad key={g.key} p={p} onSubmit={submitDrawing} />
          </>
        ) : (
          <>
            {mine.prev?.blob && (
              <div className="canvas-wrap">
                <Blob id={mine.prev.blob} />
              </div>
            )}
            <TextInput placeholder="وصفك للرسمة" max={70} onSubmit={(t) => send('text', { text: t })} />
          </>
        )}
        <Waiting p={p} done={g.submitted ?? []} />
      </div>
    );
  }
  if (g.phase === 'show') {
    const cur = chains[g.showing];
    return (
      <div className="g-screen">
        <Head p={p} title="شوفوا شو صار!" sub={<span className="ltr">{g.showing + 1}/{g.order.length}</span>} />
        {cur && <Chain key={cur.owner} p={p} owner={cur.owner} entries={cur.entries} reveal />}
        {cur?.owner === me && (
          <Btn kind="saffron" icon="play" onClick={() => send('next')}>
            السلسلة الجاية
          </Btn>
        )}
      </div>
    );
  }
  return (
    <div className="g-screen">
      <Head p={p} title="صوّتوا!" sub="أحلى رسمة وأهضم تخمين (مش إلك)" />
      <div className="chain-gallery">
        {chains.map((c, ci) => (
          <div key={c.owner} className="chain paper">
            <h3>
              سلسلة <Name p={p} id={c.owner} />
            </h3>
            {c.entries.map((e, k) => {
              const key = `${ci}.${k}`;
              const can = !e.missing && e.by !== me && (e.kind === 'draw' || k > 0);
              const chosen = (e.kind === 'draw' ? mine.voteDraw : mine.voteText) === key;
              return (
                <div key={k} className={`chain-step ${e.kind} ${chosen ? 'chosen' : ''}`}>
                  {e.kind === 'text' ? <p className="chain-text">«{e.text}»</p> : e.blob ? <Blob id={e.blob} /> : null}
                  <div className="row">
                    <small className="muted">
                      <bdi>{nm(p, e.by)}</bdi>
                    </small>
                    {can && g.phase === 'vote' && (
                      <Btn size="sm" kind={chosen ? 'mint' : 'stone'} icon="heart" onClick={() => send('vote', { entry: key, kind: e.kind })}>
                        {e.kind === 'draw' ? 'أحلى رسمة' : 'أهضم تخمين'}
                      </Btn>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
