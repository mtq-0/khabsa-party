import { useCallback, useEffect, useState } from 'react';
import { sfx } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import { Skyline } from '../art/Skyline.tsx';
import type { Avatar } from '../../shared/characters.ts';
import { api } from '../lib/api.ts';
import { back, go } from '../lib/router.ts';
import { me } from '../lib/session.ts';
import { useStore } from '../lib/store.ts';
import { toast } from '../lib/toast.ts';
import { Btn, copy } from '../ui/kit.tsx';

interface Friend { id: string; name: string; avatar: Avatar; level: number; status: 'friend' | 'sent' | 'incoming'; room: string | null; online: boolean }
interface Recent { id: string; name: string; avatar: Avatar; level: number; games: number }

export default function Friends() {
  const user = useStore(me)!;
  const [data, setData] = useState<{ friends: Friend[]; recent: Recent[] } | null>(null);
  const [code, setCode] = useState('');
  const load = useCallback(() => api<{ friends: Friend[]; recent: Recent[] }>('/friends').then(setData).catch(() => setData({ friends: [], recent: [] })), []);
  useEffect(() => {
    load();
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [load]);
  const add = async (body: Record<string, string>) => {
    try {
      const r = await api<{ status: string }>('/friends/request', { body });
      sfx('good');
      toast(r.status === 'friend' ? 'صرتوا أصحاب!' : 'انبعت الطلب', 'good');
      setCode('');
      load();
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  };
  const respond = async (userId: string, accept: boolean) => {
    await api('/friends/respond', { body: { userId, accept } }).catch(() => {});
    load();
  };
  const friends = data?.friends ?? [];
  const ids = new Set(friends.map((f) => f.id));
  return (
    <div className="screen friends bg-dim">
      <Skyline className="bg-fixed" lights={false} />
      <div className="page narrow">
        <header className="page-head">
          <Btn icon="back" kind="night" size="sm" aria-label="رجوع" sound="back" onClick={() => back('/')} />
          <h1>الأصحاب</h1>
        </header>
        <section className="paper pad">
          <h3>كودك</h3>
          <div className="row">
            <b className="friend-code ltr">{user.friendCode}</b>
            <Btn size="sm" kind="saffron" icon="copy" onClick={() => copy(user.friendCode).then((ok) => ok && toast('انسخ!'))}>
              انسخ
            </Btn>
          </div>
          <form
            className="row"
            style={{ marginTop: 12 }}
            onSubmit={(e) => {
              e.preventDefault();
              add({ code });
            }}
          >
            <input className="field grow" dir="ltr" placeholder="K-XXXXXXX" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} aria-label="كود صاحبك" />
            <Btn type="submit" kind="mint" icon="plus" disabled={code.length < 9}>
              ضيف
            </Btn>
          </form>
        </section>
        <h2 className="sec-title">الشلة</h2>
        <section className="list">
          {friends.length === 0 && <p className="empty">لسا ما في أصحاب. ابعت كودك للشلة أو ضيف حدا لعبت معه.</p>}
          {friends.map((f) => (
            <div key={f.id} className="list-row paper">
              <Character avatar={f.avatar} size={52} still />
              <div className="grow">
                <b>
                  <bdi>{f.name}</bdi>
                </b>
                <small className="muted">
                  مستوى {f.level} · {f.status === 'friend' ? (f.online ? (f.room ? 'بغرفة هلأ' : 'أونلاين') : 'مش أونلاين') : f.status === 'sent' ? 'استنينا يقبل' : 'بده يصير صاحبك'}
                </small>
              </div>
              {f.status === 'incoming' && (
                <>
                  <Btn size="sm" kind="mint" icon="check" aria-label="اقبل" onClick={() => respond(f.id, true)} />
                  <Btn size="sm" kind="stone" icon="x" aria-label="ارفض" onClick={() => respond(f.id, false)} />
                </>
              )}
              {f.status === 'friend' && f.room && (
                <Btn size="sm" kind="tomato" icon="door" onClick={() => go(`/r/${f.room}`)}>
                  الحقه
                </Btn>
              )}
              {f.status !== 'incoming' && <Btn size="sm" kind="ghost" icon="x" aria-label="احذف" onClick={() => respond(f.id, false)} />}
            </div>
          ))}
        </section>
        <h2 className="sec-title">لعبت معهم مؤخراً</h2>
        <section className="list">
          {data?.recent.length === 0 && <p className="empty">العب لعبة وبيطلعوا هون.</p>}
          {data?.recent.map((r) => (
            <div key={r.id} className="list-row paper">
              <Character avatar={r.avatar} size={52} still />
              <div className="grow">
                <b>
                  <bdi>{r.name}</bdi>
                </b>
                <small className="muted">لعبتوا {r.games} مرات</small>
              </div>
              {!ids.has(r.id) && (
                <Btn size="sm" kind="mint" icon="plus" onClick={() => add({ userId: r.id })}>
                  ضيفه
                </Btn>
              )}
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
