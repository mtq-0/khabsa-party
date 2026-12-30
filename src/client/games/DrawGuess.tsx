/** ارسم وخمّن */
import { useEffect, useState } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import type { GameProps } from '../room/ctx.ts';
import { Btn } from '../ui/kit.tsx';
import { DrawCanvas, Tools, useSharedCanvas } from './Canvas.tsx';
import { Banner, Head, Name, Points, TextInput , nm } from './common.tsx';

export default function DrawGuess(p: GameProps) {
  const { g, send } = p;
  const mine = g.me as { isPlayer: boolean; drawer: boolean; guessed: boolean };
  const cv = useSharedCanvas(g.phase === 'draw' ? g.key : `idle-${g.turnNo}`);
  const [color, setColor] = useState(0);
  const [size, setSize] = useState(1);
  const feed = (g.feed ?? []) as { id: number; pid: string; kind: string; text: string }[];
  const last = feed[feed.length - 1];
  useEffect(() => {
    if (last?.kind === 'correct') sfx('good');
    if (last?.kind === 'close') sfx('boing');
  }, [last?.id]);
  // keep the finished drawing on screen during the turn summary
  const [kept, setKept] = useState(cv.strokes);
  useEffect(() => {
    if (g.phase === 'draw') setKept(cv.strokes);
  }, [cv.strokes, g.phase]);
  if (g.phase === 'choose')
    return (
      <div className="g-screen">
        <Head p={p} title={mine.drawer ? 'اختار شو بدك ترسم' : <><Name p={p} id={g.drawer} /> عم يختار...</>} />
        {!mine.drawer && p.m(g.drawer) && (
          <div className="wait-stage">
            <Character avatar={p.m(g.drawer)!.avatar} expr="think" size={140} />
            <span>جهّز حالك تخمّن...</span>
          </div>
        )}
        {mine.drawer && g.choices && (
          <div className="choices" style={{ ['--cols' as string]: 1 }}>
            {(g.choices as string[]).map((w, i) => (
              <button key={w} className={`choice c${i}`} onClick={() => send('choose', { index: i })}>
                {w}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  const drawing = g.phase === 'draw';
  return (
    <div className="g-screen draw-screen">
      <Head p={p} title={mine.drawer && drawing ? <>ارسم: {g.word}</> : g.word ? <>الكلمة: {g.word}</> : <span className="mask" dir="rtl">{[...(g.mask as string)].map((ch, i) => <i key={i} className={ch === '_' ? 'slot' : ch === ' ' ? 'gap' : 'slot on'}>{ch === '_' ? '' : ch}</i>)}</span>} sub={drawing ? <>الرسّام: <Name p={p} id={g.drawer} /></> : undefined} />
      <div className="canvas-wrap">
        <DrawCanvas strokes={drawing ? cv.strokes : kept} canDraw={drawing && mine.drawer} color={color} size={size} onChunk={cv.onChunk} />
      </div>
      {drawing && mine.drawer && <Tools color={color} size={size} setColor={setColor} setSize={setSize} onUndo={cv.undo} onClear={cv.clear} />}
      {drawing && !mine.drawer && mine.isPlayer && (mine.guessed ? <Banner tone="mint">عرفتها! استنى الباقي.</Banner> : <TextInput placeholder="شو هاي؟" max={40} button="خمّن" onSubmit={(t) => send('guess', { text: t }, { quiet: true })} />)}
      <div className="feed">
        {feed.slice(-6).map((f) => (
          <span key={f.id} className={`chip ${f.kind === 'correct' ? 'mint' : f.kind === 'close' ? 'saffron' : f.kind === 'sys' ? 'dark' : ''}`}>
            {f.kind !== 'sys' && <bdi>{nm(p, f.pid)}: </bdi>}
            <bdi>{f.text}</bdi>
          </span>
        ))}
      </div>
      {g.phase === 'turnEnd' && (
        <>
          <Points p={p} pts={g.tpts ?? {}} />
          {p.host && (
            <Btn kind="tomato" icon="play" onClick={() => send('host:skip', {}, { quiet: true })}>
              الدور الجاي
            </Btn>
          )}
        </>
      )}
    </div>
  );
}
