/**
 * Singapore Nutri-Grade for beverages: the grading rule of the Food Regulations, Sixteenth Schedule (read on
 * Singapore Statutes Online, "current version as at 05 Dec 2026").
 *
 * What ZiXi shows is an ESTIMATE worked out from a recipe, not the mark on a product: the legal "sugar" figure
 * leaves out lactose and galactose, which a recipe estimate cannot separate, so a milky drink can come out one
 * grade poorer here than its official label.
 */
export type NutriGrade = 'A' | 'B' | 'C' | 'D';

export const NUTRI_GRADE_SOURCE = {
  title: 'Food Regulations, Sixteenth Schedule',
  url: 'https://sso.agc.gov.sg/SL/SFA1973-RG1?ProvIds=Sc16-#Sc16-',
  retrieved: '2026-12-05',
} as const;

/** Upper bounds (inclusive) of grades A, B and C per 100 ml; above the last is D. */
export const NUTRI_GRADE_THRESHOLDS = {
  sugarG: [1, 5, 10],
  satFatG: [0.7, 1.2, 2.8],
} as const;

const GRADES: readonly NutriGrade[] = ['A', 'B', 'C', 'D'];

const band = (value: number, bounds: readonly number[]): number => {
  const i = bounds.findIndex((b) => value <= b);
  return i === -1 ? bounds.length : i;
};

export interface NutriGradeResult {
  grade: NutriGrade;
  sugarGrade: NutriGrade;
  satFatGrade: NutriGrade;
  /** which measure decided the grade */
  decidedBy: 'sugar' | 'sat_fat' | 'both' | 'sweetener';
}

/**
 * Grade a drink from its sugar and saturated fat per 100 ml. The final grade is the poorer of the two; a drink
 * that would be A but contains a sweetener (anything added in place of sugar to give a sweet taste) is B.
 */
export function nutriGrade(per100ml: { sugarG: number; satFatG: number }, containsSweetener = false): NutriGradeResult {
  const sugar = band(Math.max(0, per100ml.sugarG), NUTRI_GRADE_THRESHOLDS.sugarG);
  const fat = band(Math.max(0, per100ml.satFatG), NUTRI_GRADE_THRESHOLDS.satFatG);
  let index = Math.max(sugar, fat);
  let decidedBy: NutriGradeResult['decidedBy'] = sugar === fat ? 'both' : sugar > fat ? 'sugar' : 'sat_fat';
  if (index === 0 && containsSweetener) {
    index = 1;
    decidedBy = 'sweetener';
  }
  return { grade: GRADES[index] as NutriGrade, sugarGrade: GRADES[sugar] as NutriGrade, satFatGrade: GRADES[fat] as NutriGrade, decidedBy };
}

/** What the law attaches to each grade, in plain words. */
export const NUTRI_GRADE_MEANING: Record<NutriGrade, { en: string; zh: string }> = {
  A: { en: 'Lowest in sugar and saturated fat. The mark is optional.', zh: '糖与饱和脂肪最低。标识为自愿标注。' },
  B: { en: 'Low in sugar and saturated fat. The mark is optional.', zh: '糖与饱和脂肪较低。标识为自愿标注。' },
  C: { en: 'Higher in sugar or saturated fat. The mark is mandatory on the package.', zh: '糖或饱和脂肪较高。包装上必须标注。' },
  D: { en: 'Highest in sugar or saturated fat. The mark is mandatory and advertising is prohibited.', zh: '糖或饱和脂肪最高。必须标注,且禁止广告宣传。' },
};
