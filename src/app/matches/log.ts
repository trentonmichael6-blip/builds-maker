import { useLocalSetting, writeLocalSetting } from 'app/utils/local-setting';
import { useMemo } from 'react';
import { MatchLog, cleanLog, emptyLog } from './match-stats';

const key = 'bm-match-log';

/** Read fresh, so a change made in another tab a moment ago isn't written over. */
export function readLog(): MatchLog {
  try {
    return cleanLog(JSON.parse(localStorage.getItem(key) ?? 'null'));
  } catch {
    return emptyLog;
  }
}

export function changeLog(change: (log: MatchLog) => MatchLog) {
  const old = readLog();
  const next = change(old);
  if (next !== old) {
    writeLocalSetting(key, next);
  }
}

export function useLog() {
  const [saved] = useLocalSetting<unknown>(key, emptyLog);
  return useMemo(() => cleanLog(saved), [saved]);
}
