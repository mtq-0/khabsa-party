import { useEffect, useState } from 'react';
import { sfx, unlockAudio } from '../audio/audio.ts';
import { Character } from '../art/Character.tsx';
import { Logo } from '../art/Logo.tsx';
import { Skyline } from '../art/Skyline.tsx';

/** Animated logo introduction: the letters drop in, Khazzoun pops up, the eye starts watching. */
export function Intro({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const a = setTimeout(() => setStep(1), 900);
    const b = setTimeout(() => setStep(2), 1700);
    const c = setTimeout(onDone, 4200);
    return () => [a, b, c].forEach(clearTimeout);
  }, [onDone]);
  const go = () => {
    unlockAudio();
    sfx('reveal');
    onDone();
  };
  return (
    <div className="screen intro" onPointerDown={go} role="button" aria-label="اكبس عشان تبلّش">
      <Skyline lights={false} />
      <div className="intro-stack">
        <Logo width="min(82vw, 560px)" animated />
        <div className={`intro-mascot ${step >= 1 ? 'up' : ''}`}>
          <Character avatar={{ c: 'khazzoun', col: -1, hat: 'shmagh', face: null, neck: null }} expr={step >= 2 ? 'laugh' : 'surprised'} size={150} />
        </div>
        <p className={`intro-tag ${step >= 2 ? 'on' : ''}`}>اللعب بلّش... والخبصة علينا!</p>
        <p className="intro-tap">اكبس بأي مكان</p>
      </div>
    </div>
  );
}
