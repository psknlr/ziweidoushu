/** Navigation vocabulary shared by the shell and its views. */
export type View = 'chat' | 'today' | 'nourish' | 'discover' | 'you';
export type DiscoverSection = 'newyear' | 'profile' | 'chart' | 'tarot';
export type ChatDomain = 'core' | 'chart';
export type NourishSection = 'plan' | 'personal' | 'log' | 'hawker' | 'wellness' | 'profile';

/** A request to open a section, from outside the view (a chip on the home screen, a task, a shortcut). */
export interface SectionRequest<T extends string> {
  section: T;
  nonce: number;
}
