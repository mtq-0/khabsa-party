/** KHABSA icon set: chunky 24px strokes with rounded joins, drawn for this game. */
import type { SVGProps } from 'react';

const P: Record<string, string> = {
  play: 'M8 5.5v13a1 1 0 0 0 1.5.9l10-6.5a1 1 0 0 0 0-1.8l-10-6.5A1 1 0 0 0 8 5.5Z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  skip: 'M13 6l-6 6 6 6M19 6l-6 6 6 6',
  door: 'M5 21V4.5A1.5 1.5 0 0 1 6.5 3h8A1.5 1.5 0 0 1 16 4.5V21M3 21h18M12.5 12.5h.01M16 7h3.5V21',
  dice: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm3.5 4.5h.01m7 0h.01m-3.5 3.5h.01m-3.5 3.5h.01m7 0h.01',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7.5 8.5c.8-3.6 3.8-6 7.5-6s6.7 2.4 7.5 6',
  friends: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c.6-3.2 3-5.5 6-5.5s5.4 2.3 6 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4m2.5 3.8c1.4.8 2.3 2.3 2.6 5.5',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 13.5l1.6 1.2-2 3.4-1.9-.7a7.7 7.7 0 0 1-2 1.2L14.8 21h-4l-.3-2.4a7.7 7.7 0 0 1-2-1.2l-1.9.7-2-3.4 1.6-1.2a7.6 7.6 0 0 1 0-2.4L4.6 9.9l2-3.4 1.9.7a7.7 7.7 0 0 1 2-1.2l.3-2h4l.3 2a7.7 7.7 0 0 1 2 1.2l1.9-.7 2 3.4-1.6 1.2a7.6 7.6 0 0 1 0 2.4Z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0V4Zm0 2H4.5c0 3 1.5 5 4 5.5M16 6h3.5c0 3-1.5 5-4 5.5M12 13v4m-4 4h8l-1-4H9l-1 4Z',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Zm-6.5 9a6.5 6.5 0 0 0 13 0M12 18.5V21',
  micOff: 'M9 9v3a3 3 0 0 0 5.1 2.1M15 10V6a3 3 0 0 0-5.7-1.3M5.5 12a6.5 6.5 0 0 0 10.6 5M18.5 12c0 .7-.1 1.4-.3 2M12 18.5V21M3 3l18 18',
  speaker: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Zm12 -.5a4 4 0 0 1 0 6m2.5-9a8 8 0 0 1 0 12',
  headset: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15a2 2 0 0 0 2 2h1v-5H6a2 2 0 0 0-2 2Zm16 0a2 2 0 0 1-2 2h-1v-5h1a2 2 0 0 1 2 2Zm-3 2c0 2-2 4-5 4',
  crown: 'M4 18 3 7l5 4 4-6 4 6 5-4-1 11H4Zm0 3h16',
  check: 'M5 12.5 10 17.5 19 7',
  x: 'M6 6l12 12M18 6 6 18',
  back: 'M9 6l6 6-6 6',
  share: 'M12 3v12m0-12-4 4m4-4 4 4M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  unlock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 6.8-1.2',
  star: 'm12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4l-5.3 3 1.2-6L3.4 9.3l6-.7L12 3Z',
  chat: 'M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-5 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z',
  kick: 'M16 17l5-5-5-5M21 12H9M12 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h7',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Zm9.5 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  pencil: 'M4 20l1-4.5L15.5 5a2 2 0 0 1 2.8 0l.7.7a2 2 0 0 1 0 2.8L8.5 19 4 20Zm9.5-13 3.5 3.5',
  eraser: 'M8 20h12M5.5 15.5l9-9a2 2 0 0 1 2.8 0l1.2 1.2a2 2 0 0 1 0 2.8L11 18H8l-2.5-2.5Z',
  undo: 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  trash: 'M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3',
  heart: 'M12 20s-8-4.6-8-10.5A4.5 4.5 0 0 1 12 6.6 4.5 4.5 0 0 1 20 9.5C20 15.4 12 20 12 20Z',
  flag: 'M5 21V4m0 0h11l-2 4 2 4H5',
  music: 'M9 18V6l11-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  palette: 'M12 3a9 9 0 0 0 0 18c1.4 0 2-1 1.6-2.2-.5-1.4.4-2.8 1.9-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10Zm-4.5 9h.01m2-4.5h.01m5 0h.01',
  party: 'M4 20 9 7l8 8-13 5Zm9-15c1 1 1 2 0 3m5 2c1 0 2 0 3 1M16 4l.5-1.5M20 8l1.5-.5',
  refresh: 'M20 11a8 8 0 0 0-14.3-4.5L4 8.5m0-5v5h5M4 13a8 8 0 0 0 14.3 4.5l1.7-2m0 5v-5h-5',
  home: 'M4 11 12 4l8 7v9H4v-9Zm6 9v-6h4v6',
  info: 'M12 8h.01M11 12h1v5h1M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v4.5l3 2',
  users: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2.5 19c.5-3 2.7-5 5.5-5s5 2 5.5 5m-1-4.3A5.5 5.5 0 0 1 16 14c2.8 0 5 2 5.5 5',
  send: 'M4 12 20 4l-6 16-3-7-7-1Z',
  logout: 'M15 17l5-5-5-5M20 12H9M12 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h7',
  hand: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-6.5a1.5 1.5 0 0 1 3 0V11m0-5a1.5 1.5 0 0 1 3 0v6m-9 1-1.6-1.6a1.6 1.6 0 0 0-2.3 2.3L9 19c1.5 1.5 3 2 5 2a6 6 0 0 0 6-6v-5a1.5 1.5 0 0 0-3 0',
  gavel: 'M14 4l6 6m-8-4 6 6m-4.5-4.5L5 18m-2 3h9',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13.5v9M9.5 10c0-1 1-1.6 2.5-1.6s2.5.6 2.5 1.6-1 1.4-2.5 1.6-2.5.7-2.5 1.7 1 1.7 2.5 1.7 2.5-.7 2.5-1.7',
};

export type IconName = keyof typeof P;

export function Icon({ name, size, className = '', solid: forceSolid, ...rest }: { name: IconName; size?: number; solid?: boolean } & Omit<SVGProps<SVGSVGElement>, 'fill'>) {
  const solid = forceSolid || name === 'play' || name === 'star' || name === 'heart';
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={`ico ${className}`} fill={solid ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...rest}>
      <path d={P[name]} />
    </svg>
  );
}
