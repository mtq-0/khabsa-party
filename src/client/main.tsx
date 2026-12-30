import { createRoot } from 'react-dom/client';
import './styles/base.css';
import './styles/ui.css';
import './styles/art.css';
import './styles/screens.css';
import { App } from './App.tsx';
import { lowFx } from './lib/prefs.ts';

if (lowFx()) document.documentElement.classList.add('lowfx');
createRoot(document.getElementById('root')!).render(<App />);
