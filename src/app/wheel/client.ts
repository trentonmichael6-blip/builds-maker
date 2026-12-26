import { act, read } from 'app/community/client';

export interface WheelRule {
  text: string;
  /** A rule the server can check, from app/challenge/rules. Without one, players are trusted. */
  twist?: string;
}
export const getRules = () => read<{ rules: WheelRule[] }>('/wheel').then((r) => r.rules);
/** Owner only */
export const saveRules = (rules: WheelRule[]) => act('PUT', '/wheel', { rules });
