/**
 * Country packs: what changes with the country a person LIVES in. A pack chooses the guideline jurisdiction,
 * languages, currency, screening thresholds and local features. It does not describe the person: cuisine
 * preference and cultural identity are separate choices made by the person, and ancestry changes nothing here.
 */
import type { CuisineId, PackId } from './foodgraph/schema.js';
import type { Jurisdiction } from './registry.js';

export interface PackSource {
  title: string;
  publisher: string;
  version: string;
  url: string;
}

export interface DataSource {
  name: string;
  licence: string;
  status: 'in_use' | 'licence_unconfirmed' | 'planned' | 'reference_only';
  note: string;
}

export interface BmiCategory {
  /** lower bound, kg/m² (inclusive) */
  from: number;
  label: { en: string; zh: string };
}

export interface CountryPack {
  id: PackId;
  name: { en: string; zh: string };
  /** where references are looked up, in order; anything found past the first is labelled as a fallback */
  jurisdictions: readonly Jurisdiction[];
  languages: readonly { code: string; name: string; status: 'available' | 'planned' }[];
  currency: string;
  guidelines: readonly PackSource[];
  /** adult body-mass-index categories used for SCREENING in this country; never a trigger for a weight-loss plan */
  bmi: { categories: readonly BmiCategory[]; source: PackSource | null; verified: boolean; note: { en: string; zh: string } };
  /** waist circumference at or above which central obesity is screened for, cm */
  waistCm: { male: number; female: number; source: PackSource | null; verified: boolean } | null;
  /** plate model fractions, when the national guidance uses one */
  plate: { vegFruit: number; wholegrain: number; protein: number; source: PackSource; verified: boolean } | null;
  /** cuisines offered first in this market; an ordering of choices, not an assumption about the person */
  cuisines: readonly CuisineId[];
  features: { hawker: boolean; beverageGrades: boolean; halalInfo: boolean; foodWellness: boolean };
  dataSources: readonly DataSource[];
  regulatory: readonly { en: string; zh: string }[];
}

const USDA: DataSource = {
  name: 'USDA FoodData Central, SR Legacy (2018-04)',
  licence: 'CC0 1.0 (public domain)',
  status: 'in_use',
  note: 'Composition of every food in the seed FoodGraph. US-analysed foods: values for local varieties and preparations can differ.',
};

export const PACKS: Record<PackId, CountryPack> = {
  SG: {
    id: 'SG',
    name: { en: 'Singapore', zh: '新加坡' },
    jurisdictions: ['SG', 'WHO', 'US'],
    languages: [
      { code: 'en', name: 'English', status: 'available' },
      { code: 'zh-Hans', name: '简体中文', status: 'available' },
      { code: 'ms', name: 'Bahasa Melayu', status: 'planned' },
      { code: 'ta', name: 'தமிழ்', status: 'planned' },
    ],
    currency: 'SGD',
    guidelines: [
      { title: 'My Healthy Plate (Nutritious Foods For A Healthy Diet)', publisher: 'Health Promotion Board, HealthHub', version: 'read 2026-12-05', url: 'https://www.healthhub.sg/programmes/nutrition-hub/eat-more' },
      { title: 'Recommended Dietary Allowances for Normal Healthy Persons in Singapore', publisher: 'Health Promotion Board, HealthHub', version: 'last reviewed 15 November 2022', url: 'https://www.healthhub.sg/live-healthy/recommended_dietary_allowances' },
      { title: 'Food Regulations, Sixteenth Schedule (Nutri-Grade beverages)', publisher: 'Singapore Statutes Online', version: 'current version as at 5 December 2026', url: 'https://sso.agc.gov.sg/SL/SFA1973-RG1?ProvIds=Sc16-#Sc16-' },
    ],
    bmi: {
      categories: [
        { from: 0, label: { en: 'Below 18.5: risk of nutritional deficiency', zh: '低于 18.5:有营养不足的风险' } },
        { from: 18.5, label: { en: '18.5–22.9: healthy range (low risk)', zh: '18.5–22.9:健康范围(低风险)' } },
        { from: 23, label: { en: '23.0–27.4: moderate risk', zh: '23.0–27.4:中等风险' } },
        { from: 27.5, label: { en: '27.5 and above: high risk', zh: '27.5 及以上:高风险' } },
      ],
      source: { title: 'Weight, BMI and Health Problems', publisher: 'HealthHub', version: 'last reviewed 10 May 2023', url: 'https://www.healthhub.sg/live-healthy/weight_putting_me_at_risk_of_health_problems' },
      verified: true,
      note: {
        en: 'These are the screening bands Singapore uses for all adults. BMI is a rough screen: it does not measure body fat or health, and it is not a reason on its own to diet.',
        zh: '这是新加坡对所有成年人使用的筛查分段。BMI 只是粗略的筛查指标,不代表体脂或健康状况,也不能单独作为节食的理由。',
      },
    },
    waistCm: null,
    plate: { vegFruit: 0.5, wholegrain: 0.25, protein: 0.25, source: { title: 'My Healthy Plate', publisher: 'Health Promotion Board, HealthHub', version: 'read 2026-12-05', url: 'https://www.healthhub.sg/programmes/nutrition-hub/eat-more' }, verified: true },
    cuisines: ['singapore_hawker', 'chinese', 'malay', 'indian', 'peranakan', 'western', 'japanese', 'korean', 'thai'],
    features: { hawker: true, beverageGrades: true, halalInfo: true, foodWellness: true },
    dataSources: [
      USDA,
      {
        name: 'Singapore Food Insights Database (SG FoodID), Health Promotion Board',
        licence: 'HPB terms of use: worldwide, royalty-free licence to use and adapt the data, commercially or not, with the stated attribution and no implied endorsement',
        status: 'planned',
        note: 'Not integrated yet: the terms allow it, but the database has to be imported and mapped dish by dish. Until then hawker dishes are ZiXi standard-recipe estimates built from USDA ingredient values.',
      },
    ],
    regulatory: [
      { en: 'Personal data is handled under the Personal Data Protection Act; ZiXi keeps your profile on your device.', zh: '个人数据受《个人数据保护法》(PDPA)约束;紫析把你的档案保存在本机。' },
      { en: 'ZiXi gives general wellness information. It is not a medical device and does not diagnose or treat (Health Sciences Authority rules apply to products that do).', zh: '紫析提供一般性的健康信息,不是医疗器械,不作诊断或治疗(此类产品受卫生科学局监管)。' },
      { en: 'Halal certification in Singapore is issued by MUIS. ZiXi checks ingredients only and never labels a dish as halal-certified.', zh: '新加坡的清真认证由回教理事会(MUIS)签发。紫析只核对食材,不会把任何菜品标为"清真认证"。' },
    ],
  },
  US: {
    id: 'US',
    name: { en: 'United States', zh: '美国' },
    jurisdictions: ['US', 'WHO'],
    languages: [
      { code: 'en', name: 'English', status: 'available' },
      { code: 'es', name: 'Español', status: 'planned' },
      { code: 'zh-Hans', name: '简体中文', status: 'available' },
    ],
    currency: 'USD',
    guidelines: [
      { title: 'Dietary Guidelines for Americans', publisher: 'USDA and HHS', version: '2025-2030 (January 2026)', url: 'https://www.realfood.gov/documents/DGA.pdf' },
      { title: 'Dietary Reference Intakes (as tabulated in Dietary Guidelines for Americans 2020-2025, Appendix 1)', publisher: 'National Academies of Sciences, Engineering, and Medicine; USDA and HHS', version: '2020-2025 tabulation', url: 'https://www.dietaryguidelines.gov/sites/default/files/2020-12/Dietary_Guidelines_for_Americans_2020-2025.pdf' },
    ],
    bmi: {
      categories: [
        { from: 0, label: { en: 'Below 18.5: underweight', zh: '低于 18.5:体重过轻' } },
        { from: 18.5, label: { en: '18.5 to under 25: healthy weight', zh: '18.5 至 25 以下:健康体重' } },
        { from: 25, label: { en: '25 to under 30: overweight', zh: '25 至 30 以下:超重' } },
        { from: 30, label: { en: '30 and above: obesity', zh: '30 及以上:肥胖' } },
      ],
      source: { title: 'Adult BMI Categories', publisher: 'Centers for Disease Control and Prevention', version: 'read 2026-12-05', url: 'https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html' },
      verified: true,
      note: {
        en: 'BMI is a rough screen: it does not measure body fat or health, and it is not a reason on its own to diet.',
        zh: 'BMI 只是粗略的筛查指标,不代表体脂或健康状况,也不能单独作为节食的理由。',
      },
    },
    waistCm: null,
    plate: null,
    cuisines: ['american', 'western', 'mexican', 'mediterranean', 'chinese', 'indian', 'japanese', 'korean', 'thai', 'vietnamese', 'middle_eastern'],
    features: { hawker: false, beverageGrades: false, halalInfo: true, foodWellness: true },
    dataSources: [USDA],
    regulatory: [
      { en: 'ZiXi is a general wellness product for suitable adults. It does not diagnose, treat, cure or prevent any disease and is not reviewed by the FDA.', zh: '紫析是面向适合成年人的一般健康产品,不诊断、治疗、治愈或预防任何疾病,未经 FDA 审评。' },
      { en: 'ZiXi is not a HIPAA-covered provider; your profile stays on your device unless you export it.', zh: '紫析不是 HIPAA 所涵盖的医疗机构;除非你自行导出,档案只保存在本机。' },
    ],
  },
  CN: {
    id: 'CN',
    name: { en: 'China (mainland)', zh: '中国大陆' },
    jurisdictions: ['CN', 'WHO', 'US'],
    languages: [
      { code: 'zh-Hans', name: '简体中文', status: 'available' },
      { code: 'en', name: 'English', status: 'available' },
    ],
    currency: 'CNY',
    guidelines: [
      { title: '中国居民膳食指南(2022) / Dietary Guidelines for Chinese Residents (2022)', publisher: 'Chinese Nutrition Society', version: '2022 (a fifth revision is in preparation)', url: 'http://dg.cnsoc.org/article/04/J4-AsD_DR3OLQMnHG0-jZA.html' },
      { title: '中国居民膳食营养素参考摄入量(2023版) / Chinese Dietary Reference Intakes (2023 edition)', publisher: 'Chinese Nutrition Society', version: '2023 edition, summary tables', url: 'https://www.cnsoc.org/drpostand/' },
      { title: '成人肥胖食养指南(2024年版)', publisher: 'National Health Commission', version: '2024', url: 'https://www.nhc.gov.cn/wjw/c100378/202402/afd5dda4bd6745fda10aad8d43a16369/files/1732845128308_77058.pdf' },
    ],
    bmi: {
      categories: [
        { from: 0, label: { en: 'Below 18.5: underweight', zh: '低于 18.5:体重过低' } },
        { from: 18.5, label: { en: '18.5 to under 24: normal', zh: '18.5 至 24 以下:正常' } },
        { from: 24, label: { en: '24 to under 28: overweight', zh: '24 至 28 以下:超重' } },
        { from: 28, label: { en: '28 and above: obesity', zh: '28 及以上:肥胖' } },
      ],
      source: { title: '成人肥胖食养指南(2024年版), citing WS/T 428-2013', publisher: 'National Health Commission', version: '2024', url: 'https://www.nhc.gov.cn/wjw/c100378/202402/afd5dda4bd6745fda10aad8d43a16369/files/1732845128308_77058.pdf' },
      verified: true,
      note: {
        en: 'BMI is a rough screen: it does not measure body fat or health, and it is not a reason on its own to diet.',
        zh: 'BMI 只是粗略的筛查指标,不代表体脂或健康状况,也不能单独作为节食的理由。',
      },
    },
    waistCm: { male: 90, female: 85, source: { title: '成人肥胖食养指南(2024年版), citing WS/T 428-2013', publisher: 'National Health Commission', version: '2024', url: 'https://www.nhc.gov.cn/wjw/c100378/202402/afd5dda4bd6745fda10aad8d43a16369/files/1732845128308_77058.pdf' }, verified: true },
    plate: null,
    cuisines: ['chinese', 'cantonese', 'sichuan', 'jiangnan', 'northern_chinese', 'western', 'japanese', 'korean'],
    features: { hawker: false, beverageGrades: false, halalInfo: true, foodWellness: true },
    dataSources: [
      USDA,
      { name: 'China Food Composition Tables (Standard Edition)', licence: 'copyright of the publisher; licence required', status: 'licence_unconfirmed', note: 'Not used. Values for Chinese varieties and dishes need this source before the China pack is production-ready.' },
    ],
    regulatory: [
      { en: 'Personal information is handled under the Personal Information Protection Law (PIPL); sensitive personal information such as health data needs separate consent. ZiXi keeps your profile on your device.', zh: '个人信息的处理遵循《个人信息保护法》;健康等敏感个人信息需要单独同意。紫析把你的档案保存在本机。' },
      { en: 'Food-wellness content is cultural and dietary information. It is not medical advice and makes no claim to treat disease.', zh: '食养内容属于文化与饮食信息,不是医疗建议,也不声称治疗疾病。' },
    ],
  },
};

export const PACK_LIST: readonly CountryPack[] = [PACKS.SG, PACKS.US, PACKS.CN];

/** The category a body mass index falls in, in this pack's screening scheme; null when the scheme is not verified. */
export function bmiCategory(pack: CountryPack, value: number): BmiCategory | null {
  if (!pack.bmi.verified) return null;
  let found: BmiCategory | null = null;
  for (const c of pack.bmi.categories) if (value >= c.from) found = c;
  return found;
}
