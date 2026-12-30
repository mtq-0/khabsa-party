/** Art lab (dev only): every character × expression, for visual review via screenshots. */
import { createRoot } from 'react-dom/client';
import './styles/base.css';
import './styles/ui.css';
import './styles/art.css';
import { Character } from './art/Character.tsx';
import { Logo, Mark } from './art/Logo.tsx';
import { Cover } from './art/Covers.tsx';
import { GAME_IDS } from '../shared/games.ts';
import { Skyline } from './art/Skyline.tsx';
import { CHARACTER_IDS, EXPRESSIONS, type Avatar } from '../shared/characters.ts';

const params = new URLSearchParams(location.search);
const view = params.get('v') ?? 'chars';
const hats = ['shmagh', 'taqiyeh', 'cap', 'party', 'chef', 'detective', 'fez', 'headphones', 'crown', 'halo', null, null];
const faces = ['sunglasses', 'mustache', 'glasses', 'monocle', 'mask', null];
const necks = ['bowtie', 'scarf', 'chain', 'medal', 'tie', null];

function Lab() {
  if (view === 'icon') return (<div style={{ width: 512, height: 512, display: 'grid', placeItems: 'center', background: 'transparent' }}><Mark size={512} /></div>);
  if (view === 'og') return (
    <div style={{ position: 'relative', width: 1200, height: 630, overflow: 'hidden' }}>
      <Skyline />
      <div style={{ position: 'absolute', top: 40, left: 0, right: 0, display: 'grid', justifyItems: 'center' }}><Logo width={640} /></div>
      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 6 }}>
        {(['qattous', 'dalleh', 'falafel', 'khazzoun', 'battikh', 'boumeh', 'jammoul'] as const).map((c, i) => <Character key={c} avatar={{ c, col: -1, hat: c === 'khazzoun' ? 'shmagh' : c === 'falafel' ? 'party' : null, face: null, neck: null }} expr={(['laugh', 'suspicious', 'win', 'surprised', 'laugh', 'think', 'exposed'] as const)[i]} size={c === 'khazzoun' ? 210 : 150} still />)}
      </div>
    </div>);
  if (view === 'covers') return (<div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10, padding: 10, background: '#0F2A3A' }}>{GAME_IDS.map((g) => <div key={g} style={{ border: '3px solid #1A1423', borderRadius: 16, overflow: 'hidden' }}><Cover id={g} /></div>)}</div>);
  if (view === 'sky') return (<div style={{ height: '100vh' }}><Skyline /></div>);
  if (view === 'logo') return (<div style={{ padding: 30, background: '#0F2A3A', display: 'flex', gap: 30, alignItems: 'center' }}><Logo width={600} /><Mark size={160} /><Mark size={32} /></div>);
  if (view === 'expr') {
    const c = (params.get('c') ?? 'khazzoun') as Avatar['c'];
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: 16, background: '#123B4F' }}>
        {EXPRESSIONS.map((e) => (
          <div key={e} style={{ textAlign: 'center' }}>
            <Character avatar={{ c, col: -1, hat: null, face: null, neck: null }} expr={e} size={150} still />
            <div>{e}</div>
          </div>
        ))}
      </div>
    );
  }
  if (view === 'acc') {
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: 16, background: '#123B4F' }}>
        {CHARACTER_IDS.map((c, i) => (
          <Character key={c} avatar={{ c, col: -1, hat: hats[i % hats.length], face: faces[i % faces.length], neck: necks[i % necks.length] }} expr="idle" size={150} still />
        ))}
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: 16, background: '#123B4F' }}>
      {CHARACTER_IDS.map((c) => (
        <div key={c} style={{ textAlign: 'center' }}>
          <Character avatar={{ c, col: -1, hat: null, face: null, neck: null }} expr="idle" size={150} still />
          <div>{c}</div>
        </div>
      ))}
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<Lab />);
