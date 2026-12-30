import { describe, expect, it } from 'vitest';
import { accused } from '../src/engine/kit.ts';
import { groupAnswers } from '../src/engine/modes/sameBrain.ts';
import { netWorth, hintFor } from '../src/engine/modes/auction.ts';
import { survived } from '../src/engine/modes/drawingChaos.ts';
import { scoreAnswer } from '../src/engine/modes/speedQuiz.ts';
import { matchGuess, normalize, containsProfanity, maskProfanity, validName } from '../src/shared/text.ts';
import { sanitizeAvatar } from '../src/shared/characters.ts';
import { levelFromXp, matchXp } from '../src/shared/progression.ts';
import { Sim } from './helpers.ts';

describe('Arabic text', () => {
  it('normalises letter variants, article, digits, repeats', () => {
    expect(normalize('المنسف')).toBe(normalize('منسف'));
    expect(normalize('إجاصة')).toBe(normalize('اجاصه'));
    expect(normalize('٣')).toBe('3');
    expect(normalize('ههههههه')).toBe('ه');
  });
  it('matches guesses with typo tolerance', () => {
    expect(matchGuess('شاورمه', ['شاورما'])).not.toBe('miss');
    expect(matchGuess('الكنافة', ['كنافة'])).toBe('exact');
    expect(matchGuess('قطة', ['كلب'])).toBe('miss');
  });
  it('masks profanity and rejects bad names', () => {
    expect(containsProfanity('يا شرموط')).toBe(true);
    expect(maskProfanity('مرحبا fuck')).not.toContain('fuck');
    expect(validName('a')).toBeNull();
    expect(validName('سامي\u202E')).toBe('سامي');
    expect(validName('<script>')).toBeNull();
  });
});

describe('scoring rules kept from KHABSA 1', () => {
  it('tie at the cut-off favours the outsider', () => {
    expect(accused({ a: 2, b: 2, c: 1 }, 1)).toEqual([]);
    expect(accused({ a: 3, b: 2 }, 1)).toEqual(['a']);
  });
  it('speed quiz points', () => {
    expect(scoreAnswer(0, 10000, true, 1)).toBe(175);
    expect(scoreAnswer(10000, 10000, false, 6)).toBe(150);
  });
  it('outsider: correct voters +1, caught outsider gets nothing, guess +1', () => {
    const sim = new Sim('outsider', 4, { rounds: 1 });
    const s = sim.s as any;
    const out = s.outsiders[0];
    for (const p of sim.players) sim.act(p, 'seen');
    expect(sim.s.phase).toBe('turns');
    // jump to voting
    sim.act(sim.players[0], 'host:skip');
    while (sim.s.phase !== 'vote') sim.timeout();
    for (const p of sim.players) sim.act(p, 'vote', { target: p === out ? sim.players.find((x) => x !== out) : out });
    expect(sim.s.phase).toBe('verdict');
    const v = sim.view(out);
    expect(v.reveal.caught).toEqual([out]);
    for (const p of sim.players) if (p !== out) expect(sim.s.scores[p]).toBe(1);
    expect(sim.s.scores[out]).toBe(0);
    sim.timeout();
    const answer = (sim.s as any).secret.answer;
    sim.act(out, 'guess', { choice: answer });
    expect(sim.s.scores[out]).toBe(1);
  });
});

describe('privacy of views', () => {
  it('outsider never sees the word; picture outsider is not told', () => {
    const sim = new Sim('outsider', 5);
    const out = (sim.s as any).outsiders[0];
    const word = (sim.s as any).secret.word;
    expect(JSON.stringify(sim.view(out))).not.toContain(word);
    const pic = new Sim('outsider-picture', 5, { mode: 'hard' });
    const po = (pic.s as any).outsiders[0];
    expect(pic.view(po).me.role).toBe('unknown');
    expect(JSON.stringify(pic.view(po))).not.toContain((pic.s as any).secret.imgA);
  });
  it('TMDB poster goes only to players who know the word', () => {
    let sim = new Sim('outsider', 5, { category: 'movies', rounds: 3 });
    for (let i = 0; i < 20 && !(sim.s as any).secret.poster; i++) sim = new Sim('outsider', 5, { category: 'movies', rounds: 3 }, i + 11);
    const s = sim.s as any;
    expect(s.secret.poster).toBeTruthy();
    const out = s.outsiders[0];
    const ins = sim.players.find((p) => p !== out)!;
    expect(sim.view(ins).me.poster).toBe(s.secret.poster);
    expect(JSON.stringify(sim.view(out))).not.toContain(s.secret.poster);
  });
  it('TMDB picture pairs: the outsider gets their own still, never the majority one', () => {
    let sim = new Sim('outsider-picture', 4, { category: 'cartoons', mode: 'normal' });
    const s = sim.s as any;
    expect(s.secret.imgA.startsWith('tmdb:')).toBe(true);
    const out = s.outsiders[0];
    expect(sim.view(out).me.image).toBe(s.secret.imgB);
    expect(JSON.stringify(sim.view(out))).not.toContain(s.secret.imgA);
    void sim;
  });
  it('cursed word: own word hidden, others visible', () => {
    const sim = new Sim('cursed-word', 4);
    const v = sim.view('p1');
    expect(v.words.p1).toBeNull();
    expect(typeof v.words.p2).toBe('string');
  });
  it('secret mission: only your own mission', () => {
    const sim = new Sim('secret-mission', 4);
    const v = sim.view('p1');
    expect(v.missions).toBeNull();
    expect(v.me.mission).toBe((sim.s as any).missions.p1);
  });
  it('innocent suspect: suspect sees no details', () => {
    const sim = new Sim('innocent-suspect', 5);
    const sus = (sim.s as any).suspect;
    expect(sim.view(sus).details.every((d: any) => d.value === null)).toBe(true);
    const det = (sim.s as any).detective;
    expect(sim.view(det).details.every((d: any) => typeof d.value === 'string')).toBe(true);
  });
  it('auction: hint only for the tipster, values hidden until appraisal', () => {
    const sim = new Sim('auction', 4);
    const tip = (sim.s as any).tipster[0];
    expect(sim.view(tip).hint).toBeTruthy();
    for (const p of sim.players.filter((x) => x !== tip)) expect(sim.view(p).hint).toBeNull();
    expect(JSON.stringify(sim.view(sim.players[0]).lot)).not.toContain('"v"');
  });
  it('my people: you only see your own team word', () => {
    const sim = new Sim('my-people', 6);
    const s = sim.s as any;
    const v = sim.view('p1');
    expect(v.me.word).toBe(s.words[s.team.p1]);
    expect(JSON.stringify(v)).not.toContain(`"${s.words[1 - s.team.p1]}"`);
  });
  it('speed quiz: correct index hidden during the question', () => {
    const sim = new Sim('speed-quiz', 3);
    sim.timeout();
    expect(sim.s.phase).toBe('question');
    expect(sim.view('p1').reveal).toBeNull();
  });
  it('eyewitness: scene not sent while questions are asked', () => {
    const sim = new Sim('eyewitness', 3);
    expect(sim.view('p1').scene).toBeTruthy();
    sim.timeout();
    expect(sim.s.phase).toBe('q');
    expect(sim.view('p1').scene).toBeNull();
  });
  it('drawing chaos: you may only fetch the drawing you are describing', () => {
    const sim = new Sim('drawing-chaos', 4);
    for (const p of sim.players) sim.act(p, 'text', { text: 'جمل بيسبح' });
    for (const p of sim.players) sim.act(p, 'drawing', { strokes: [{ c: 0, w: 1, p: [1, 1, 50, 50] }] });
    const s = sim.s as any;
    const ids = Object.keys(s.blobs);
    const allowed = sim.players.map((p) => ids.filter((id) => sim.mode.blob!(sim.s, p, id) !== null).length);
    expect(allowed.every((n) => n === 1)).toBe(true);
  });
});

describe('game mechanics', () => {
  it('believe lie rejects lies that are the truth', () => {
    const sim = new Sim('believe-lie', 3);
    const truth = (sim.s as any).fact.a;
    expect(sim.tryAct('p1', 'lie', { text: truth })).toBe(false);
    expect(sim.tryAct('p1', 'lie', { text: 'كذبة واضحة جداً' })).toBe(true);
  });
  it('same brain groups spelling variants and synonyms', () => {
    const g = groupAnswers({ a: 'المنسف', b: 'منسف', c: 'بندوره', d: 'طماطم', e: 'كبة' }, [['بندورة', 'طماطم']]);
    expect(g.find((x) => x.members.includes('a'))!.members).toEqual(['a', 'b']);
    expect(g.find((x) => x.members.includes('c'))!.members.sort()).toEqual(['c', 'd']);
  });
  it('auction bonus and hints are truthful', () => {
    const w = netWorth(100, [
      { name: 'a', desc: '', set: 'x', v: 100, hint: '' },
      { name: 'b', desc: '', set: 'x', v: -50, hint: '' },
      { name: 'c', desc: '', set: 'x', v: 10, hint: '' },
    ]);
    expect(w.total).toBe(100 + 60 + 400);
    expect(hintFor(-10)).toContain('خسارة');
    expect(hintFor(700)).toContain('600');
  });
  it('auction rejects bids above your cash and self-outbidding', () => {
    const sim = new Sim('auction', 3, { startCash: 500 });
    sim.timeout();
    expect(sim.tryAct('p1', 'bid', { amount: 600 })).toBe(false);
    expect(sim.tryAct('p1', 'bid', { amount: 100 })).toBe(true);
    expect(sim.tryAct('p1', 'bid', { amount: 200 })).toBe(false);
    expect(sim.tryAct('p2', 'bid', { amount: 90 })).toBe(false);
  });
  it('cursed word: confirmed report scores and costs a life; false report costs a point', () => {
    const sim = new Sim('cursed-word', 4);
    sim.timeout();
    const before = (sim.s as any).words.p2;
    sim.act('p1', 'report', { target: 'p2' });
    expect(sim.s.phase).toBe('confirm');
    sim.act('p3', 'confirm', { yes: true });
    sim.act('p4', 'confirm', { yes: true });
    expect(sim.s.scores.p1).toBe(2);
    expect((sim.s as any).lives.p2).toBe(2);
    expect((sim.s as any).words.p2).not.toBe(before);
    sim.act('p3', 'report', { target: 'p4' });
    sim.act('p1', 'confirm', { yes: false });
    sim.act('p2', 'confirm', { yes: false });
    expect(sim.s.scores.p3).toBe(-1);
  });
  it('drawing chaos: a chain that survives the telephone is detected', () => {
    expect(survived('جمل بيلعب كورة على السطح', 'جمل بيلعب كورة')).toBe(true);
    expect(survived('جمل بيلعب كورة', 'بطيخة طايرة')).toBe(false);
  });
  it('court: ties are innocent', () => {
    const sim = new Sim('court', 6);
    const s = sim.s as any;
    while (sim.s.phase !== 'deliberate') sim.timeout();
    const jury = sim.view('p1').jury as string[];
    sim.act(jury[0], 'vote', { guilty: true });
    sim.act(jury[1], 'vote', { guilty: false });
    sim.act(jury[2], 'vote', { guilty: true });
    expect(sim.view('p1').reveal.guilty).toBe(true);
    expect(sim.s.scores[s.prosecutor]).toBe(3);
  });
  it('my people: mutual teammates score 3 each', () => {
    const sim = new Sim('my-people', 4);
    const s = sim.s as any;
    while (sim.s.phase !== 'pick') sim.timeout();
    const [a, b] = sim.players.filter((p) => s.team[p] === 0);
    const [c, d] = sim.players.filter((p) => s.team[p] === 1);
    const other = (p: string) => s.words[1 - s.team[p]];
    sim.act(a, 'pick', { target: b });
    sim.act(b, 'pick', { target: a });
    sim.act(c, 'pick', { target: a });
    sim.act(d, 'pick', { target: c });
    for (const p of [a, b, c, d]) sim.act(p, 'guess', { word: p === a ? other(a) : sim.view(p).options.find((o: string) => o !== other(p)) });
    expect(sim.s.scores[a]).toBe(5);
    expect(sim.s.scores[b]).toBe(3);
    expect(sim.s.scores[c]).toBe(0);
    expect(sim.s.scores[d]).toBe(1);
  });
});

describe('progression and validation', () => {
  it('levels and bounded match XP', () => {
    expect(levelFromXp(0).level).toBe(1);
    expect(levelFromXp(120).level).toBe(2);
    expect(matchXp(1, 12, true, 100)).toBeLessThanOrEqual(15 + 30 + 15 + 20 + 20);
  });
  it('locked avatar parts are dropped', () => {
    const a = sanitizeAvatar({ c: 'fanous', col: 3, hat: 'crown', face: 'sunglasses', neck: 'chain' }, 1, []);
    expect(a.c).toBe('khazzoun');
    expect(a.hat).toBeNull();
    expect(a.face).toBe('sunglasses');
    expect(a.neck).toBeNull();
  });
});
