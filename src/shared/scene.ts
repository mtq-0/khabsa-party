/** Procedural scene spec for شاهد عيان (Eyewitness). Generated on the server, drawn by the client. */
import type { CharacterId } from './characters.ts';

export const SCENE_COLORS = [
  { hex: '#FF5A36', name: 'أحمر' },
  { hex: '#49C6E5', name: 'أزرق' },
  { hex: '#FFD23F', name: 'أصفر' },
  { hex: '#3DDC97', name: 'أخضر' },
  { hex: '#A47DFF', name: 'بنفسجي' },
  { hex: '#FF7AA2', name: 'زهري' },
  { hex: '#FF8C42', name: 'برتقالي' },
] as const;

export const SCENE_PROPS = {
  cat: { one: 'قطة', many: 'قطط' },
  balloon: { one: 'بالون', many: 'بالونات' },
  pigeon: { one: 'حمامة', many: 'حمامات' },
  star: { one: 'نجمة', many: 'نجوم' },
  plant: { one: 'نبتة', many: 'نباتات' },
  tank: { one: 'خزان مي', many: 'خزانات مي' },
} as const;
export type PropKind = keyof typeof SCENE_PROPS;

export interface ScenePerson {
  c: CharacterId;
  col: number;
  hat: string | null;
  face: string | null;
  x: number;
}
export interface SceneProp {
  k: PropKind;
  x: number;
  y: number;
  col?: number;
}
export interface SceneSpec {
  sky: 'day' | 'sunset' | 'night';
  people: ScenePerson[];
  props: SceneProp[];
  /** satellite dishes on the skyline */
  dishes: number;
}
