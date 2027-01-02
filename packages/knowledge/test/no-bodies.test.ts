/** No symbol stands for a part of a body: not in an entry of the library, and not in what a skill tells a model to do. */
import { expect, test } from 'vitest';
import { bodyClaim, sentencesOf } from '@ziwei/core';
import { ALL_ENTRIES, ALL_SKILLS } from '@ziwei/knowledge';

/** Names of organs and of illnesses: nothing in this library has a use for them. */
const ORGAN = /肝(?!胆相照)|脾(?!气)|肺(?!腑)|肾|胃(?!口)|肠(?!热)|心脏|心血管|血压|血糖|血液|五脏|脏腑|泌尿|膀胱|内分泌|咽喉|气管|筋骨|骨骼|关节(?!点)|皮肤|眼疾|头痛|偏头痛|水肿|湿热|虚火|阴虚|阴分|体检|就医|开刀|血光|良医|诊病|病灾|体质|养生/;
/** A figure of speech, and a sign of the zodiac. */
const FIGURE = /消化|新陈代谢|易受伤|盘中风元素/;

test('no entry ties a star, a palace, an element or a planet to a body', () => {
  for (const e of ALL_ENTRIES) for (const s of sentencesOf(`${e.content.summary}${e.content.detail}`)) {
    expect(ORGAN.exec(s)?.[0] ?? null, `${e.id}: ${s}`).toBeNull();
    if (!FIGURE.test(s)) expect(bodyClaim(s, 'zh'), `${e.id}: ${s}`).toBeNull();
  }
});
test('no skill asks for it; each that speaks of health forbids it', () => {
  for (const s of Object.values(ALL_SKILLS)) {
    for (const line of [...s.method, ...s.outputStructure]) expect(ORGAN.exec(line)?.[0] ?? null, `${s.id}: ${line}`).toBeNull();
    if (/health/.test(s.id)) expect(s.cautions.join()).toMatch(/不得把.{2,16}与任何器官或身体部位对应/);
  }
});
