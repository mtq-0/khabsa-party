/** All built-in content, bundled into the worker. */
import type { Banks } from './content.ts';
import categories from '../../content/categories.json';
import word from '../../content/words.json';
import draw from '../../content/draw-words.json';
import qpair from '../../content/question-pairs.json';
import likely from '../../content/most-likely.json';
import taboo from '../../content/taboo.json';
import trivia from '../../content/trivia.json';
import picture from '../../content/picture-pairs.json';
import cases from '../../content/cases.json';
import facts from '../../content/facts.json';
import cursed from '../../content/cursed.json';
import topics from '../../content/topics.json';
import chaos from '../../content/chaos.json';
import missions from '../../content/missions.json';
import charges from '../../content/charges.json';
import evidence from '../../content/evidence.json';
import sentences from '../../content/sentences.json';
import lots from '../../content/lots.json';
import brain from '../../content/brain.json';
import laugh from '../../content/laugh.json';
import five from '../../content/five.json';
import pairs from '../../content/pairs.json';
import synonyms from '../../content/synonyms.json';
import pictureTmdb from '../../content/picture-tmdb.json';
import posters from '../../content/tmdb-posters.json';

export const BANKS = { categories, word, draw, qpair, likely, taboo, trivia, picture: [...picture, ...pictureTmdb], cases, facts, cursed, topics, chaos, missions, charges, evidence, sentences, lots, brain, laugh, five, pairs, synonyms, posters } as unknown as Banks;
