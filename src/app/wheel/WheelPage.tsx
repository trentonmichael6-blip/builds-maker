/* eslint css-modules/no-unused-class: off -- the wheel's parts share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { ChallengeInfo, getChallenge } from 'app/challenge/client';
import { communityOnline, useSession } from 'app/community/client';
import { bungieNetPath } from 'app/dim-ui/BungieImage';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import useConfirm from 'app/dim-ui/useConfirm';
import { t } from 'app/i18next-t';
import { allItemsSelector } from 'app/inventory/selectors';
import { useLoadStores } from 'app/inventory/store/hooks';
import CopyLink from 'app/share-card/CopyLink';
import { useNoChrome } from 'app/shell/chrome';
import { SignInLink } from 'app/sign-in/SignInPrompt';
import { play } from 'app/sounds/sounds';
import { noop } from 'app/utils/functions';
import { usePageTitle } from 'app/utils/hooks';
import { useLocalSetting } from 'app/utils/local-setting';
import clsx from 'clsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router';
import MakeChallenge from './MakeChallenge';
import Reveal from './Reveal';
import RulesEditor from './RulesEditor';
import Wheel, { Spin } from './Wheel';
import * as styles from './Wheel.m.scss';
import { WheelRule, getRules } from './client';
import { about, classNames, colorOf, elementColors, loadExotics } from './data';
import { Slice } from './draw';
import { pick } from './pick';
import {
  Exotic,
  Filters,
  Saved,
  checkText,
  everything,
  fairRules,
  poolOf,
  readSaved,
} from './pool';

const nothingSaved = readSaved(null);
const MAX_SPINS = 400;
const count = (n: number) => `${n} ${n === 1 ? 'exotic' : 'exotics'}`;

const sliceOf = (x: Exotic): Slice => ({
  key: x.hashes[0],
  name: x.name,
  sub: about(x),
  color: colorOf(x),
  icon: bungieNetPath(x.icon),
});
const ruleSlice = (r: WheelRule): Slice => ({
  key: r.text,
  name: r.text,
  sub: r.twist ? 'Checked by the site' : 'On trust',
  color:
    Object.entries(elementColors).find(([e]) => r.twist === `only:${e.toLowerCase()}`)?.[1] ??
    (r.twist ? '#ecd06a' : '#8fa0ae'),
});

/** One round: an exotic, and a rule if that is on. */
interface Round {
  phase: 'exotic' | 'shown' | 'rule' | 'done';
  /** Which wheel is on screen. It stays there under the result. */
  wheel: 'exotic' | 'rule';
  exotic: Exotic;
  rule?: WheelRule;
  /** Rules were on, but none of them work with this exotic */
  noRule?: boolean;
  spin: Spin;
  slices: Slice[];
}

/** The Exotic Wheel: every exotic in the game, one fair pick. */
export default function WheelPage({ account }: { account?: DestinyAccount }) {
  usePageTitle('Exotic Wheel');
  const session = useSession();
  const admin = Boolean(account && session?.user.admin);
  const [stored, setSaved] = useLocalSetting<Saved>('bm-wheel', nothingSaved);
  const saved = useMemo(() => readSaved(stored), [stored]);
  const { filters, spins } = saved;

  const [list, setList] = useState<Exotic[]>();
  const [failed, setFailed] = useState(false);
  const [rules, setRules] = useState<WheelRule[]>();
  const [rulesFailed, setRulesFailed] = useState(false);
  const [challenges, setChallenges] = useState<ChallengeInfo>();
  const [round, setRound] = useState<Round>();
  const [recording, setRecording] = useState(false);
  const [dialog, confirm] = useConfirm();
  const calm = useCalm();

  const load = useCallback(() => {
    setFailed(false);
    loadExotics().then(setList, () => setFailed(true));
  }, []);
  useEffect(load, [load]);
  useEffect(() => {
    if (communityOnline) {
      getRules().then(setRules, () => setRulesFailed(true));
    } else {
      setRulesFailed(true);
    }
  }, []);
  const user = session?.user.id;
  const loadChallenges = useCallback(
    // Only used to skip exotics that had a week already, so the wheel works without it
    () => (communityOnline ? getChallenge().then(setChallenges, noop) : undefined),
    [],
  );
  // It is a big answer, so only for the people who need it
  const needsChallenges = filters.fresh || admin;
  useEffect(() => {
    if (needsChallenges) {
      loadChallenges();
    }
  }, [loadChallenges, needsChallenges, user]);

  // What this person has, on any character or in the vault
  const gearLoaded = useLoadStores(account);
  const allItems = useSelector(allItemsSelector);
  const owned = useMemo(() => new Set(allItems.map((i) => i.hash)), [allItems]);
  const used = useMemo(() => {
    const weeks = challenges
      ? [
          ...(challenges.current ? [challenges.current] : []),
          ...(challenges.planned ?? []),
          ...challenges.past,
        ]
      : [];
    return new Set([
      ...spins.map((s) => s.hash),
      ...weeks.flatMap((c) => c.items.flatMap((i) => i.hashes)),
    ]);
  }, [spins, challenges]);
  const onlyOwned = Boolean(account) && filters.owned;
  const waiting = onlyOwned && !gearLoaded;
  const pool = useMemo(
    () => (list && !waiting ? poolOf(list, { ...filters, owned: onlyOwned }, owned, used) : []),
    [list, waiting, filters, onlyOwned, owned, used],
  );
  const poolSlices = useMemo(() => pool.map(sliceOf), [pool]);

  const setFilter = (change: Partial<Filters>) =>
    setSaved({ ...saved, filters: { ...filters, ...change } });

  const spinning = round?.phase === 'exotic' || round?.phase === 'rule';
  const rulesOn = saved.rules && Boolean(rules?.length);
  const ruleNext = rulesOn && round?.phase === 'shown';

  const lastSpin = useRef(0);
  const landedAt = useRef(0);
  const spinExotic = () => {
    // The pick. Everything the wheel does after this only shows it.
    const i = pick(pool.length);
    if (i === undefined || spinning) {
      return;
    }
    const exotic = pool[i];
    if (exotic.shot) {
      // So the big picture is there when the wheel stops
      new Image().src = bungieNetPath(exotic.shot);
    }
    play('spin');
    setRound({
      phase: 'exotic',
      wheel: 'exotic',
      exotic,
      spin: { id: ++lastSpin.current, winner: poolSlices[i], slices: 92, ms: 9200 },
      slices: poolSlices,
    });
  };
  const spinRule = () => {
    if (!round || spinning) {
      return;
    }
    const fair = fairRules(round.exotic, rules ?? []);
    const i = pick(fair.length);
    if (i === undefined) {
      setRound({ ...round, phase: 'done', rule: undefined, noRule: true });
      return;
    }
    const slices = fair.map(ruleSlice);
    play('spin');
    setRound({
      ...round,
      phase: 'rule',
      wheel: 'rule',
      rule: fair[i],
      spin: { id: ++lastSpin.current, winner: slices[i], slices: 48, ms: 6400 },
      slices,
    });
  };
  const next = ruleNext ? spinRule : spinExotic;

  const onLand = () => {
    landedAt.current = Date.now();
    if (round?.phase === 'exotic') {
      const { exotic } = round;
      setSaved({
        ...saved,
        spins: [{ name: exotic.name, hash: exotic.hashes[0] }, ...spins].slice(0, MAX_SPINS),
      });
      const fair = fairRules(exotic, rules ?? []).length > 0;
      setRound({ ...round, phase: rulesOn && fair ? 'shown' : 'done', noRule: rulesOn && !fair });
    } else if (round?.phase === 'rule') {
      const [first, ...rest] = spins;
      if (first) {
        setSaved({ ...saved, spins: [{ ...first, rule: round.rule?.text }, ...rest] });
      }
      setRound({ ...round, phase: 'done' });
    }
  };

  const { awake, enter, leave } = useRecording(recording, setRecording, () => {
    // A second click right as it lands shouldn't throw the result away
    if (Date.now() - landedAt.current > 1200) {
      next();
    }
  });

  if (!list && !failed) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  const idle = { name: 'Exotic Wheel', sub: count(pool.length) };
  const result = round && !spinning ? round : undefined;
  // Turning rules off or on after a spin still leaves a way forward
  const done = result && !ruleNext ? result : undefined;
  const addRule = rulesOn && done && !done.noRule;

  return (
    <div className={clsx('dim-page', styles.page)}>
      {dialog}
      <header className={styles.head}>
        <h1>Exotic Wheel</h1>
        <p>Every exotic in the game. The pick is random and made before the wheel moves.</p>
      </header>

      {failed ? (
        <div className={styles.notice}>
          <p>
            The list of exotics isn&apos;t here yet. That happens for a few minutes after the site
            updates.
          </p>
          <button type="button" className="dim-button" onClick={load}>
            Try again
          </button>
        </div>
      ) : (
        <>
          <div
            className={clsx(styles.stage, {
              [styles.recording]: recording,
              [styles.asleep]: recording && !awake && round,
            })}
            onClick={(e) => {
              const onControl = (e.target as Element).closest('button, a');
              if (!onControl && !recording && !round && pool.length) {
                next();
              }
            }}
          >
            <Wheel
              key={round?.wheel}
              slices={round?.slices ?? poolSlices}
              spin={round?.spin}
              idle={idle}
              calm={calm}
              drift={recording && !round}
              onLand={onLand}
            />
            {round?.phase === 'rule' && (
              <p className={styles.under}>
                <span>Rule for</span> <b>{round.exotic.name}</b>
              </p>
            )}
            {result && <Reveal key={result.spin.id} exotic={result.exotic} rule={result.rule} />}
            {recording && (!round || (awake && !spinning)) && (
              <button
                type="button"
                data-sound="none"
                disabled={!pool.length && !ruleNext}
                className={clsx('dim-button', styles.spin, round && styles.corner)}
                onClick={next}
              >
                {ruleNext ? 'Spin the rule' : round ? 'Spin again' : 'Spin'}
              </button>
            )}
            {recording && (
              <button
                type="button"
                className={clsx('dim-button', styles.leave, awake && styles.leaveShown)}
                onClick={leave}
              >
                Leave full screen
              </button>
            )}
          </div>
          <p className={styles.hidden} role="status">
            {result &&
              `The wheel landed on ${result.exotic.name}, ${about(result.exotic)}.${
                result.rule ? ` The rule is: ${result.rule.text}.` : ''
              }`}
          </p>

          <div className={styles.actions}>
            <button
              type="button"
              data-sound="none"
              className={clsx('dim-button', styles.primary)}
              disabled={spinning || (!pool.length && !ruleNext)}
              onClick={next}
            >
              {spinning
                ? 'Spinning'
                : ruleNext
                  ? 'Spin the rule'
                  : round
                    ? 'Spin again'
                    : 'Spin the wheel'}
            </button>
            <button type="button" className="dim-button" onClick={enter}>
              Full screen
            </button>
            <CopyLink path="/exotic-wheel" />
            {result && (
              <>
                {result.exotic.slug && (
                  <Link className="dim-button" to={`../guns/${result.exotic.slug}`}>
                    About this gun
                  </Link>
                )}
                <Link
                  className="dim-button"
                  to={`../builds?q=${encodeURIComponent(result.exotic.name)}`}
                >
                  Builds with it
                </Link>
                {addRule && (
                  <button type="button" data-sound="none" className="dim-button" onClick={spinRule}>
                    {result.rule ? 'Another rule' : 'Spin a rule for it'}
                  </button>
                )}
              </>
            )}
          </div>
          {result?.noRule && (
            <p className={styles.dim}>
              None of the rules on the list work with this exotic, so it has none.
            </p>
          )}

          {admin && done && (
            <MakeChallenge
              key={done.spin.id}
              exotic={done.exotic}
              rule={done.rule}
              onMade={loadChallenges}
            />
          )}

          <section className={styles.panel} aria-label="What is on the wheel">
            <div className={styles.filters}>
              <Choice
                label="Class"
                value={filters.cls}
                options={[
                  ['', 'Any'],
                  ['1', classNames[1]],
                  ['0', classNames[0]],
                  ['2', classNames[2]],
                ]}
                disabled={spinning}
                onChange={(cls) => setFilter({ cls })}
              />
              <Choice
                label="Gear"
                value={filters.kind}
                options={[
                  ['', 'All'],
                  ['weapon', 'Weapons'],
                  ['armor', 'Armor'],
                ]}
                disabled={spinning}
                onChange={(kind) => setFilter({ kind: kind as Filters['kind'] })}
              />
              <div className={styles.checks}>
                {account ? (
                  <Check
                    checked={filters.owned}
                    disabled={spinning}
                    onChange={(on) => setFilter({ owned: on })}
                  >
                    Only what I own
                  </Check>
                ) : (
                  <span className={styles.dim}>
                    <SignInLink className={styles.link}>Sign in</SignInLink> to spin only what you
                    own.
                  </span>
                )}
                <Check
                  checked={filters.fresh}
                  disabled={spinning}
                  onChange={(on) => setFilter({ fresh: on })}
                >
                  No repeats
                </Check>
              </div>
            </div>
            <p className={styles.count}>
              <b>{waiting ? 'Loading your gear' : count(pool.length)}</b>{' '}
              <span className={styles.dim}>
                {!waiting && 'on the wheel. '}
                {filters.fresh &&
                  'No repeats skips your past spins here and exotics that had a weekly challenge.'}
              </span>
            </p>
            {!waiting && pool.length === 0 && (
              <p className={styles.notice}>
                Nothing is left to spin with these filters.{' '}
                {filters.fresh && spins.length > 0
                  ? 'Turn off No repeats or clear your past spins.'
                  : 'Try another class or kind of gear.'}{' '}
                <button
                  type="button"
                  className={styles.link}
                  onClick={() => setSaved({ ...saved, filters: everything })}
                >
                  Put everything back
                </button>
              </p>
            )}
          </section>

          <section className={styles.panel}>
            <Check
              checked={saved.rules}
              disabled={spinning}
              onChange={(on) => setSaved({ ...saved, rules: on })}
            >
              <b>Spin a rule too</b>
            </Check>
            <p className={styles.dim}>
              After the exotic, a second wheel picks a rule, like no super. It skips rules that
              would make the exotic useless.
            </p>
            {rulesFailed && (
              <p className={styles.notice}>The rules didn&apos;t load. Refresh to try again.</p>
            )}
            {saved.rules && rules && <RuleList rules={rules} />}
            {admin && rules && <RulesEditor rules={rules} onSaved={setRules} />}
          </section>

          {spins.length > 0 && (
            <section>
              <div className={styles.titleRow}>
                <h2>Past spins</h2>
                <button
                  type="button"
                  className="dim-button"
                  disabled={spinning}
                  onClick={async () => {
                    if (await confirm('Clear your past spins?')) {
                      setSaved({ ...saved, spins: [] });
                    }
                  }}
                >
                  Clear them
                </button>
              </div>
              <PastSpins spins={spins} />
            </section>
          )}
        </>
      )}
    </div>
  );
}

/** Does this person want less motion? Follows the setting while the page is open. */
function useCalm() {
  const [calm, setCalm] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const q = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setCalm(q.matches);
    q.addEventListener('change', change);
    return () => q.removeEventListener('change', change);
  }, []);
  return calm;
}

/**
 * The view for recording: the wheel and nothing else. It fills the window by itself, and the
 * screen too where the browser allows it. Space or a click spins, Escape leaves.
 */
function useRecording(on: boolean, setOn: (on: boolean) => void, spin: () => void) {
  const [awake, setAwake] = useState(true);
  useNoChrome(on);
  const latest = useRef(spin);
  useEffect(() => {
    latest.current = spin;
  });

  const enter = () => {
    setOn(true);
    setAwake(true);
    // iPhones don't have this, and it can be turned off. The view works the same without it.
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(noop);
  };
  const leave = useCallback(() => {
    setOn(false);
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(noop);
    }
  }, [setOn]);

  useEffect(() => {
    if (!on) {
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    let asleep = false;
    let woke = false;
    const stir = () => {
      asleep = false;
      setAwake(true);
      clearTimeout(timer);
      timer = setTimeout(() => {
        asleep = true;
        setAwake(false);
      }, 2500);
    };
    const onDown = (e: PointerEvent) => {
      // A finger can't hover, so its first tap only brings the buttons back
      woke = asleep && e.pointerType === 'touch';
      stir();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        leave();
      } else if (e.key === 'Tab') {
        stir();
      } else if (e.key === ' ' && !(e.target as Element).closest?.('button')) {
        e.preventDefault();
        if (!e.repeat) {
          latest.current();
        }
      }
    };
    const onClick = (e: MouseEvent) => {
      if (!woke && !(e.target as Element).closest('button, a')) {
        latest.current();
      }
    };
    const onScreen = () => {
      if (!document.fullscreenElement) {
        leave();
      }
    };
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = 'hidden';
    (document.activeElement as HTMLElement | null)?.blur();
    stir();
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointermove', stir);
    window.addEventListener('pointerdown', onDown);
    // The click that opened this view is still on its way up when this runs
    const soon = setTimeout(() => window.addEventListener('click', onClick));
    document.addEventListener('fullscreenchange', onScreen);
    return () => {
      document.documentElement.style.overflow = overflow;
      clearTimeout(timer);
      clearTimeout(soon);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointermove', stir);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('click', onClick);
      document.removeEventListener('fullscreenchange', onScreen);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(noop);
      }
    };
  }, [on, leave]);
  return { awake, enter, leave };
}

function Choice({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  options: [value: string, text: string][];
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset className={styles.choice} disabled={disabled}>
      <legend>{label}</legend>
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          className={clsx('dim-button', { selected: value === v })}
          onClick={() => onChange(v)}
        >
          {text}
        </button>
      ))}
    </fieldset>
  );
}

function Check({
  checked,
  disabled,
  onChange,
  children,
}: {
  checked: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <label className={styles.check}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{children}</span>
    </label>
  );
}

function RuleList({ rules }: { rules: WheelRule[] }) {
  const groups = [
    {
      title: 'The site checks these when someone enters the challenge',
      list: rules.filter((r) => r.twist),
    },
    { title: "These are on trust, the site can't see them", list: rules.filter((r) => !r.twist) },
  ];
  return (
    <div className={styles.rules}>
      {groups
        .filter((g) => g.list.length)
        .map((g) => (
          <div key={g.title}>
            <h3>{g.title}</h3>
            <ul>
              {g.list.map((r) => (
                <li key={r.text}>
                  {r.text}
                  {checkText(r) && <span className={styles.dim}> ({checkText(r)})</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
    </div>
  );
}

function PastSpins({ spins }: { spins: Saved['spins'] }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ol className={styles.past} reversed>
        {(all ? spins : spins.slice(0, 10)).map((s, i) => (
          <li key={spins.length - i} value={spins.length - i}>
            {s.name}
            {s.rule && <span className={styles.dim}> {s.rule}</span>}
          </li>
        ))}
      </ol>
      {spins.length > 10 && (
        <button type="button" className={styles.link} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${spins.length}`}
        </button>
      )}
    </>
  );
}
