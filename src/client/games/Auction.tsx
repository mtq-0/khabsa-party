/** مزاد المجانين — fake money only */
import { useEffect } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import { Icon } from '../art/Icons.tsx';
import type { GameProps } from '../room/ctx.ts';
import { Btn } from '../ui/kit.tsx';
import { Banner, Head, Name } from './common.tsx';

interface Won { name: string; set: string; v: number | null }

export default function Auction(p: GameProps) {
  const { g, me, send } = p;
  const lot = g.lot as { name: string; desc: string; set: string; index: number } | null;
  const high = g.high as { pid: string; amount: number } | null;
  const cash = g.cash as Record<string, number>;
  const won = (g.won ?? {}) as Record<string, Won[]>;
  const worth = g.worth as Record<string, { cash: number; items: number; bonus: number; total: number; sets: string[] }> | null;
  const myCash = cash[me] ?? 0;
  useEffect(() => {
    if (high) sfx('coin');
  }, [high?.amount]);
  useEffect(() => {
    if (g.phase === 'sold') sfx('stamp');
  }, [g.phase, g.round]);
  const base = high?.amount ?? 0;
  const bid = (inc: number) => send('bid', { amount: Math.max(g.minBid, base + inc) }, { quiet: false });
  const wallet = (
    <div className="wallets">
      {g.players.map((id) => (
        <div key={id} className={`wallet ${high?.pid === id ? 'lead' : ''}`}>
          {p.m(id) && <Character avatar={p.m(id)!.avatar} size={44} still expr={high?.pid === id ? 'win' : 'idle'} />}
          <small>
            <bdi>{p.m(id)?.name}</bdi>
          </small>
          <b className="ltr">{cash[id]}</b>
          <span className="items-count">{(won[id] ?? []).length} أغراض</span>
        </div>
      ))}
    </div>
  );
  if (g.phase === 'appraisal' && worth)
    return (
      <div className="g-screen">
        <Head p={p} title="التقييم النهائي!" sub="هلأ بنعرف قديش بتسوى أغراضكم فعلاً" />
        {Object.entries(worth)
          .sort((a, b) => b[1].total - a[1].total)
          .map(([id, w], i) => (
            <div key={id} className="appraise paper rise" style={{ animationDelay: `${i * 0.5}s` }}>
              <div className="row">
                {p.m(id) && <Character avatar={p.m(id)!.avatar} size={56} still expr={i === 0 ? 'win' : w.items < 0 ? 'lose' : 'laugh'} />}
                <Name p={p} id={id} />
                <b className="grow ltr big">{w.total}</b>
              </div>
              <div className="won-list">
                {(won[id] ?? []).map((it, k) => (
                  <span key={k} className={`chip ${(it.v ?? 0) < 0 ? 'tomato' : (it.v ?? 0) >= 600 ? 'mint' : ''}`}>
                    {it.name}: <span className="ltr">{it.v}</span>
                  </span>
                ))}
              </div>
              <small className="muted">
                مصاري {w.cash} + أغراض {w.items} {w.bonus ? `+ مجموعات ${w.bonus} (${w.sets.join('، ')})` : ''}
              </small>
            </div>
          ))}
      </div>
    );
  return (
    <div className="g-screen auction">
      <Head p={p} title={g.phase === 'present' ? 'الغرض الجاي...' : g.phase === 'sold' ? 'بيع!' : 'زاودوا!'} sub={<span className="ltr">{(lot?.index ?? 0) + 1}/{g.total}</span>} />
      {lot && (
        <div className={`lot-card paper ${g.phase === 'present' ? 'flip-in' : ''}`} key={lot.index}>
          <span className="chip dark">{lot.set}</span>
          <h2>{lot.name}</h2>
          <p>{lot.desc}</p>
          <small className="muted">
            جمّع {g.setSize} من نفس المجموعة = +{g.setBonus}
          </small>
        </div>
      )}
      {g.hint && (
        <Banner tone="sky">
          <Icon name="eye" /> تلميح سري إلك بس: {g.hint}
        </Banner>
      )}
      {g.tipster && g.tipster !== me && g.phase !== 'sold' && (
        <p className="muted center-text">
          <Name p={p} id={g.tipster} /> معه تلميح سري عن هالغرض...
        </p>
      )}
      <div className="high-bid">
        {high ? (
          <>
            <span>أعلى مزايدة</span>
            <b className="ltr pop" key={high.amount}>
              {high.amount}
            </b>
            <Name p={p} id={high.pid} />
          </>
        ) : (
          <span>{g.phase === 'sold' ? 'محدا بدّو ياه!' : 'لسا ما حدا زاود'}</span>
        )}
      </div>
      {g.phase === 'bid' && (g.me as { isPlayer: boolean }).isPlayer && (
        <div className="bid-pad">
          {[10, 50, 100, 250].map((inc) => (
            <Btn key={inc} kind={inc >= 100 ? 'tomato' : 'saffron'} disabled={high?.pid === me || base + inc > myCash} onClick={() => bid(inc)}>
              <span className="ltr">+{inc}</span>
            </Btn>
          ))}
          <Btn kind="lemon" disabled={high?.pid === me || myCash <= base || myCash < g.minBid} onClick={() => send('bid', { amount: myCash })}>
            كل مصاريّ!
          </Btn>
        </div>
      )}
      {g.phase === 'sold' && high && (
        <Banner tone="mint">
          <Name p={p} id={high.pid} /> اشترى «{lot?.name}» بـ <span className="ltr">{high.amount}</span>
        </Banner>
      )}
      {wallet}
      <p className="muted center-text small">مصاري خبصة وهمية. ما في أي فلوس حقيقية.</p>
    </div>
  );
}
