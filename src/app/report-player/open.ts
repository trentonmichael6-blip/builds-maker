import { EventBus } from 'app/utils/observable';

/** Opens the pop-up. With a match, its links go to that match. */
export const reportPlayer$ = new EventBus<{ match?: string }>();
