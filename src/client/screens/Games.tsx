import { useState } from 'react';
import { Character } from '../art/Character.tsx';
import { Cover } from '../art/Covers.tsx';
import { Icon } from '../art/Icons.tsx';
import { Skyline } from '../art/Skyline.tsx';
import { FAMILY_NAMES, GAMES, GAME_IDS, isGameId, type Family, type GameId } from '../../shared/games.ts';
import { back, go } from '../lib/router.ts';
import { Btn, Sheet } from '../ui/kit.tsx';
import { PlaySheet } from './Home.tsx';

export function GameCard({ id, onClick, selected }: { id: GameId; onClick: () => void; selected?: boolean }) {
  const g = GAMES[id];
  return (
    <button className={`game-card ${selected ? 'sel' : ''}`} onClick={onClick} style={{ ['--g1' as string]: g.colors[0], ['--g3' as string]: g.colors[2] }}>
      <Cover id={id} />
      <div className="game-card-body">
        <h3>{g.name}</h3>
        <p>{g.tagline}</p>
        <div className="row">
          <span className="chip">
            <Icon name="users" /> <span className="ltr">{g.min}–{g.max}</span>
          </span>
          <span className="chip">
            <Icon name="clock" /> {g.minutes} د
          </span>
          {g.talky && (
            <span className="chip sky" title="بتنلعب بالحكي">
              <Icon name="mic" /> صوت
            </span>
          )}
          {g.origin === 'original' && <span className="chip saffron">أصلية</span>}
        </div>
      </div>
    </button>
  );
}

export function GameRules({ id }: { id: GameId }) {
  const g = GAMES[id];
  return (
    <div className="rules">
      <div className="rules-cover">
        <Cover id={id} still={false} />
      </div>
      <h2 style={{ paddingInlineStart: 0 }}>{g.name}</h2>
      <p className="muted">{g.tagline}</p>
      <ol>
        {g.rules.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ol>
      <div className="row">
        <span className="chip">
          <Icon name="users" /> <span className="ltr">{g.min}–{g.max}</span> لاعبين
        </span>
        <span className="chip">
          <Icon name="clock" /> حوالي {g.minutes} دقايق
        </span>
        {g.talky && <span className="chip sky">بدها حكي (صوت أو قعدة وحدة)</span>}
      </div>
    </div>
  );
}

export default function Games({ id }: { id?: string }) {
  const [fam, setFam] = useState<Family | 'all'>('all');
  const [play, setPlay] = useState<GameId | null>(null);
  const open = id && isGameId(id) ? id : null;
  const list = GAME_IDS.filter((g) => fam === 'all' || GAMES[g].family === fam);
  return (
    <div className="screen games bg-dim">
      <Skyline className="bg-fixed" lights={false} />
      <div className="page">
        <header className="page-head">
          <Btn icon="back" kind="night" size="sm" aria-label="رجوع" sound="back" onClick={() => back('/')} />
          <h1>الألعاب</h1>
          <span className="chip dark">{GAME_IDS.length} لعبة</span>
        </header>
        <button className="party-banner" onClick={() => setPlay('party' as GameId)}>
          <div className="party-chars">
            <Character avatar={{ c: 'falafel', col: -1, hat: 'party', face: null, neck: null }} expr="laugh" size={70} still />
            <Character avatar={{ c: 'battikh', col: -1, hat: 'crown', face: null, neck: null }} expr="win" size={84} still />
            <Character avatar={{ c: 'qattous', col: -1, hat: 'party', face: null, neck: null }} expr="laugh" size={70} still />
          </div>
          <div>
            <h2>حفلة خبصة</h2>
            <p>ألعاب ورا بعض بنفس الغرفة، نقاط للحفلة كلها، ونهائي بنقاط دبل!</p>
          </div>
          <Icon name="party" />
        </button>
        <div className="filters" role="tablist">
          {(['all', ...Object.keys(FAMILY_NAMES)] as (Family | 'all')[]).map((f) => (
            <button key={f} role="tab" aria-selected={fam === f} className={`chip ${fam === f ? 'saffron' : ''}`} onClick={() => setFam(f)}>
              {f === 'all' ? 'الكل' : FAMILY_NAMES[f]}
            </button>
          ))}
        </div>
        <div className="game-grid">
          {list.map((g) => (
            <GameCard key={g} id={g} onClick={() => go(`/games/${g}`)} />
          ))}
        </div>
      </div>
      <Sheet open={!!open} onClose={() => go('/games', true)} label="قواعد اللعبة">
        {open && (
          <>
            <GameRules id={open} />
            <Btn kind="tomato" size="lg" className="block" icon="play" onClick={() => setPlay(open)}>
              العبها مع الشلة
            </Btn>
          </>
        )}
      </Sheet>
      <PlaySheet open={!!play} onClose={() => setPlay(null)} game={play ?? undefined} />
    </div>
  );
}
