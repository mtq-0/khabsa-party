import { useEffect, useState } from 'react';
import { Character } from '../art/Character.tsx';
import { Skyline } from '../art/Skyline.tsx';
import type { Avatar } from '../../shared/characters.ts';
import { api } from '../lib/api.ts';
import { back } from '../lib/router.ts';
import { me } from '../lib/session.ts';
import { useStore } from '../lib/store.ts';
import { Btn } from '../ui/kit.tsx';

interface Row { id: string; name: string; avatar: Avatar; xp: number; level: number; title: string | null }

export default function Leaderboard() {
  const user = useStore(me)!;
  const [scope, setScope] = useState<'friends' | 'global'>('friends');
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    setRows(null);
    api<Row[]>(`/leaderboard?scope=${scope}`).then(setRows).catch(() => setRows([]));
  }, [scope]);
  const top = rows?.slice(0, 3) ?? [];
  return (
    <div className="screen board bg-dim">
      <Skyline className="bg-fixed" lights={false} />
      <div className="page narrow">
        <header className="page-head">
          <Btn icon="back" kind="night" size="sm" aria-label="رجوع" sound="back" onClick={() => back('/')} />
          <h1>المتصدرين</h1>
        </header>
        <div className="seg" role="tablist" style={{ marginBottom: 14 }}>
          <button aria-pressed={scope === 'friends'} onClick={() => setScope('friends')}>
            أصحابي
          </button>
          <button aria-pressed={scope === 'global'} onClick={() => setScope('global')}>
            الكل
          </button>
        </div>
        {top.length > 0 && (
          <div className="podium">
            {[top[1], top[0], top[2]].map((r, i) =>
              r ? (
                <div key={r.id} className={`pod pod-${[2, 1, 3][i]}`}>
                  <Character avatar={r.avatar} expr={i === 1 ? 'win' : 'laugh'} size={i === 1 ? 110 : 84} still />
                  <b>
                    <bdi>{r.name}</bdi>
                  </b>
                  <div className="pod-block">{[2, 1, 3][i]}</div>
                </div>
              ) : (
                <div key={i} />
              ),
            )}
          </div>
        )}
        <section className="list">
          {rows === null && <p className="empty">لحظة...</p>}
          {rows?.length === 0 && <p className="empty">{scope === 'friends' ? 'ضيف أصحاب عشان تتنافسوا.' : 'لسا ما في حدا. كن الأول!'}</p>}
          {rows?.map((r, i) => (
            <div key={r.id} className={`list-row paper ${r.id === user.id ? 'me' : ''}`}>
              <span className={`place p${Math.min(i + 1, 4)}`}>{i + 1}</span>
              <Character avatar={r.avatar} size={46} still />
              <div className="grow">
                <b>
                  <bdi>{r.name}</bdi>
                </b>
                <small className="muted">{r.title ?? `مستوى ${r.level}`}</small>
              </div>
              <span className="chip">
                <span className="ltr">{r.xp}</span> XP
              </span>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
