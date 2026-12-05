import { PolicyRegistry } from '../registry.js';
import { CN_RULES } from './cn.js';
import { SG_RULES } from './sg.js';
import { US_RULES } from './us.js';
import { WHO_RULES } from './who.js';

export { US_RULES, US_GUIDELINE_MESSAGES } from './us.js';
export { WHO_RULES } from './who.js';
export { SG_RULES, SG_GUIDELINE_MESSAGES } from './sg.js';
export { CN_RULES, CN_GUIDELINE_MESSAGES, CN_PAGODA, CN_PAGODA_SOURCE } from './cn.js';

/** The registry the engine uses. */
export const REGISTRY = new PolicyRegistry([...US_RULES, ...WHO_RULES, ...SG_RULES, ...CN_RULES]);
