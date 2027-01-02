/**
 * The calendar of 2027 as every reader shares it: the sky's larger turns, and the twelve solar months of the year.
 *
 * It was worked out once by the engine this site reads charts with (astronomy-engine for the sky, lunar-typescript for the
 * months) and is kept here as a table, so that the general reading needs no engine in the browser and no moment of
 * waiting. packages/core/test/newyear-yearbook.test.ts works all of it out again and compares; a date here is never typed
 * in by hand.
 *
 * `at` is Universal Time to the minute. The months begin at their solar term, in Beijing time, as BaZi counts them, and
 * run from the Start of Spring of 2027 to the one of 2028.
 */
import type { BranchKey, StemKey } from '../keys.js';
import type { AspectKey, PlanetKey, SignKey } from '../astro/tables.js';

export type SkyTurn =
  | { at: string; what: 'enters' | 'retrograde' | 'direct'; body: PlanetKey; sign: SignKey }
  | { at: string; what: 'solar' | 'lunar'; kind: 'total' | 'annular' | 'partial' | 'penumbral'; sign: SignKey }
  | { at: string; what: 'new' | 'full'; sign: SignKey }
  | { at: string; what: 'aspect'; body: PlanetKey; aspect: AspectKey; with: PlanetKey };

/** New and full moons, the turns of every planet, where Mars and Jupiter change sign, the eclipses, and the slow planets' exact aspects. */
export const SKY_2027: readonly SkyTurn[] = [
  { at: '2027-01-07T20:25', what: 'new', sign: 'capricorn' },
  { at: '2027-01-10T13:01', what: 'retrograde', body: 'mars', sign: 'virgo' },
  { at: '2027-01-15T07:22', what: 'aspect', body: 'uranus', aspect: 'sextile', with: 'neptune' },
  { at: '2027-01-22T12:18', what: 'full', sign: 'leo' },
  { at: '2027-02-06T16:00', what: 'solar', kind: 'annular', sign: 'aquarius' },
  { at: '2027-02-08T12:24', what: 'direct', body: 'uranus', sign: 'gemini' },
  { at: '2027-02-09T17:36', what: 'retrograde', body: 'mercury', sign: 'pisces' },
  { at: '2027-02-20T23:13', what: 'lunar', kind: 'penumbral', sign: 'virgo' },
  { at: '2027-02-21T14:16', what: 'enters', body: 'mars', sign: 'leo' },
  { at: '2027-03-03T12:35', what: 'direct', body: 'mercury', sign: 'aquarius' },
  { at: '2027-03-08T09:30', what: 'new', sign: 'pisces' },
  { at: '2027-03-22T10:44', what: 'full', sign: 'libra' },
  { at: '2027-04-01T14:11', what: 'direct', body: 'mars', sign: 'leo' },
  { at: '2027-04-03T13:23', what: 'aspect', body: 'jupiter', aspect: 'trine', with: 'saturn' },
  { at: '2027-04-06T23:52', what: 'new', sign: 'aries' },
  { at: '2027-04-13T02:13', what: 'direct', body: 'jupiter', sign: 'leo' },
  { at: '2027-04-20T22:28', what: 'full', sign: 'scorpio' },
  { at: '2027-05-06T10:59', what: 'new', sign: 'taurus' },
  { at: '2027-05-08T12:15', what: 'retrograde', body: 'pluto', sign: 'aquarius' },
  { at: '2027-05-14T14:48', what: 'enters', body: 'mars', sign: 'virgo' },
  { at: '2027-05-20T11:00', what: 'full', sign: 'scorpio' },
  { at: '2027-06-04T19:41', what: 'new', sign: 'gemini' },
  { at: '2027-06-06T12:04', what: 'aspect', body: 'uranus', aspect: 'sextile', with: 'neptune' },
  { at: '2027-06-10T18:19', what: 'retrograde', body: 'mercury', sign: 'cancer' },
  { at: '2027-06-15T08:02', what: 'aspect', body: 'uranus', aspect: 'trine', with: 'pluto' },
  { at: '2027-06-19T00:45', what: 'full', sign: 'sagittarius' },
  { at: '2027-06-28T20:35', what: 'aspect', body: 'neptune', aspect: 'sextile', with: 'pluto' },
  { at: '2027-07-04T03:03', what: 'new', sign: 'cancer' },
  { at: '2027-07-04T19:41', what: 'direct', body: 'mercury', sign: 'gemini' },
  { at: '2027-07-09T22:50', what: 'retrograde', body: 'neptune', sign: 'aries' },
  { at: '2027-07-11T22:46', what: 'aspect', body: 'jupiter', aspect: 'trine', with: 'saturn' },
  { at: '2027-07-15T05:40', what: 'enters', body: 'mars', sign: 'libra' },
  { at: '2027-07-18T16:03', what: 'lunar', kind: 'penumbral', sign: 'capricorn' },
  { at: '2027-07-26T04:45', what: 'enters', body: 'jupiter', sign: 'virgo' },
  { at: '2027-08-02T10:07', what: 'solar', kind: 'total', sign: 'leo' },
  { at: '2027-08-09T17:53', what: 'retrograde', body: 'saturn', sign: 'aries' },
  { at: '2027-08-17T07:14', what: 'lunar', kind: 'penumbral', sign: 'aquarius' },
  { at: '2027-08-31T17:42', what: 'new', sign: 'virgo' },
  { at: '2027-09-02T01:52', what: 'enters', body: 'mars', sign: 'scorpio' },
  { at: '2027-09-10T16:37', what: 'aspect', body: 'jupiter', aspect: 'square', with: 'uranus' },
  { at: '2027-09-15T09:15', what: 'retrograde', body: 'uranus', sign: 'gemini' },
  { at: '2027-09-15T23:04', what: 'full', sign: 'pisces' },
  { at: '2027-09-30T02:37', what: 'new', sign: 'libra' },
  { at: '2027-10-07T14:40', what: 'retrograde', body: 'mercury', sign: 'scorpio' },
  { at: '2027-10-15T13:48', what: 'full', sign: 'aries' },
  { at: '2027-10-15T23:14', what: 'enters', body: 'mars', sign: 'sagittarius' },
  { at: '2027-10-16T18:04', what: 'aspect', body: 'neptune', aspect: 'sextile', with: 'pluto' },
  { at: '2027-10-18T03:51', what: 'direct', body: 'pluto', sign: 'aquarius' },
  { at: '2027-10-28T14:11', what: 'direct', body: 'mercury', sign: 'libra' },
  { at: '2027-10-29T13:37', what: 'new', sign: 'scorpio' },
  { at: '2027-11-14T03:26', what: 'full', sign: 'taurus' },
  { at: '2027-11-25T18:38', what: 'enters', body: 'mars', sign: 'capricorn' },
  { at: '2027-11-28T03:25', what: 'new', sign: 'sagittarius' },
  { at: '2027-12-13T16:09', what: 'full', sign: 'gemini' },
  { at: '2027-12-15T09:43', what: 'direct', body: 'neptune', sign: 'aries' },
  { at: '2027-12-24T02:50', what: 'direct', body: 'saturn', sign: 'aries' },
  { at: '2027-12-27T20:13', what: 'new', sign: 'capricorn' },
  { at: '2028-01-03T16:01', what: 'enters', body: 'mars', sign: 'aquarius' },
  { at: '2028-01-12T04:13', what: 'lunar', kind: 'partial', sign: 'cancer' },
  { at: '2028-01-12T08:49', what: 'retrograde', body: 'jupiter', sign: 'virgo' },
  { at: '2028-01-13T06:53', what: 'aspect', body: 'uranus', aspect: 'trine', with: 'pluto' },
  { at: '2028-01-24T11:04', what: 'retrograde', body: 'mercury', sign: 'aquarius' },
  { at: '2028-01-26T15:08', what: 'solar', kind: 'annular', sign: 'aquarius' },
];

export interface SolarMonth {
  /** when it begins, Beijing time */
  from: string;
  /** the solar term it begins with */
  jie: number;
  stem: StemKey;
  branch: BranchKey;
}
export const MONTHS_2027: readonly SolarMonth[] = [
  { from: '2027-02-04 09:46', jie: 1, stem: 'renHeavenly', branch: 'yinEarthly' },
  { from: '2027-03-06 03:39', jie: 2, stem: 'guiHeavenly', branch: 'maoEarthly' },
  { from: '2027-04-05 08:17', jie: 3, stem: 'jiaHeavenly', branch: 'chenEarthly' },
  { from: '2027-05-06 01:25', jie: 4, stem: 'yiHeavenly', branch: 'siEarthly' },
  { from: '2027-06-06 05:25', jie: 5, stem: 'bingHeavenly', branch: 'wuEarthly' },
  { from: '2027-07-07 15:37', jie: 6, stem: 'dingHeavenly', branch: 'weiEarthly' },
  { from: '2027-08-08 01:26', jie: 7, stem: 'wuHeavenly', branch: 'shenEarthly' },
  { from: '2027-09-08 04:28', jie: 8, stem: 'jiHeavenly', branch: 'youEarthly' },
  { from: '2027-10-08 20:17', jie: 9, stem: 'gengHeavenly', branch: 'xuEarthly' },
  { from: '2027-11-07 23:38', jie: 10, stem: 'xinHeavenly', branch: 'haiEarthly' },
  { from: '2027-12-07 16:37', jie: 11, stem: 'renHeavenly', branch: 'ziEarthly' },
  { from: '2028-01-06 03:54', jie: 0, stem: 'guiHeavenly', branch: 'chouEarthly' },
];
/** The end of the twelfth month: the Start of Spring of 2028, Beijing time. */
export const YEAR_ENDS = '2028-02-04 15:31';
export const LUNAR_NEW_YEAR = '2027-02-06';
