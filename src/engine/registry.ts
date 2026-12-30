import type { GameId } from '../shared/games.ts';
import type { Kind } from './content.ts';
import type { Mode } from './kit.ts';
import { createAuction } from './modes/auction.ts';
import { createBelieveLie } from './modes/believeLie.ts';
import { createCourt } from './modes/court.ts';
import { createCursedWord } from './modes/cursedWord.ts';
import { createDrawGuess } from './modes/drawGuess.ts';
import { createDrawingChaos } from './modes/drawingChaos.ts';
import { createEyewitness } from './modes/eyewitness.ts';
import { createFiveSeconds } from './modes/fiveSeconds.ts';
import { createInnocentSuspect } from './modes/innocentSuspect.ts';
import { createMakeLaugh } from './modes/makeLaugh.ts';
import { createMostLikely } from './modes/mostLikely.ts';
import { createMyPeople } from './modes/myPeople.ts';
import { createOddQuestion } from './modes/oddQuestion.ts';
import { createOutsider } from './modes/outsider.ts';
import { createOutsiderDraw } from './modes/outsiderDraw.ts';
import { createSameBrain } from './modes/sameBrain.ts';
import { createSecretMission } from './modes/secretMission.ts';
import { createSpeedQuiz } from './modes/speedQuiz.ts';
import { createTaboo } from './modes/taboo.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const MODES: Record<GameId, Mode<any>> = {
  outsider: createOutsider('word'),
  'odd-question': createOddQuestion(),
  'outsider-picture': createOutsider('picture'),
  'outsider-draw': createOutsiderDraw(),
  'most-likely': createMostLikely(),
  taboo: createTaboo(),
  'speed-quiz': createSpeedQuiz(),
  'draw-guess': createDrawGuess(),
  'innocent-suspect': createInnocentSuspect(),
  'believe-lie': createBelieveLie(),
  'cursed-word': createCursedWord(),
  'drawing-chaos': createDrawingChaos(),
  'secret-mission': createSecretMission(),
  court: createCourt(),
  auction: createAuction(),
  'same-brain': createSameBrain(),
  'make-laugh': createMakeLaugh(),
  'five-seconds': createFiveSeconds(),
  'my-people': createMyPeople(),
  eyewitness: createEyewitness(),
};

/** content kind whose categories feed the game's "category" setting */
export const CATEGORY_KIND: Partial<Record<GameId, Kind>> = {
  outsider: 'word',
  'odd-question': 'qpair',
  'outsider-picture': 'picture',
  'outsider-draw': 'draw',
  'most-likely': 'likely',
  taboo: 'taboo',
  'speed-quiz': 'trivia',
  'draw-guess': 'draw',
};
