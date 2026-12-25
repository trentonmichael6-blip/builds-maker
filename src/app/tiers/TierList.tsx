/* eslint css-modules/no-unused-class: off -- these files share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { t } from 'app/i18next-t';
import { currentStoreSelector } from 'app/inventory/selectors';
import { useLoadStores } from 'app/inventory/store/hooks';
import { editLoadout } from 'app/loadout-drawer/loadout-events';
import { Loadout } from 'app/loadout/loadout-types';
import { loadoutsForClassTypeSelector } from 'app/loadout/loadouts-selector';
import { usePageTitle } from 'app/utils/hooks';
import { DestinyClass } from 'bungie-api-ts/destiny2';
import clsx from 'clsx';
import { useState } from 'react';
import { useSelector } from 'react-redux';
import CommunityTiers from './CommunityTiers';
import * as styles from './TierList.m.scss';
import { tierFor, tiers, useScores } from './scores';
import { tierStyles } from './tier-styles';

/** Your own scores, or everyone's votes. */
export default function TierListPage({ account }: { account: DestinyAccount }) {
  usePageTitle('Tier List');
  const [tab, setTab] = useState<'yours' | 'community'>('yours');
  return (
    <div className={clsx('dim-page', styles.page)}>
      <h1>Tier list</h1>
      <div className={styles.filters} role="group" aria-label="Whose tier list">
        {(['yours', 'community'] as const).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={tab === name}
            className={clsx('dim-button', { selected: tab === name })}
            onClick={() => setTab(name)}
          >
            {name === 'yours' ? 'Yours' : 'Community'}
          </button>
        ))}
      </div>
      {tab === 'yours' ? <TierList account={account} /> : <CommunityTiers />}
    </div>
  );
}

/** Score your own loadouts from 1 to 100 and see them as a tier list. */
function TierList({ account }: { account: DestinyAccount }) {
  const loaded = useLoadStores(account);
  const store = useSelector(currentStoreSelector);
  const loadouts = useSelector(
    loadoutsForClassTypeSelector(store?.classType ?? DestinyClass.Unknown),
  );
  const [scores, setScores] = useScores();
  const [picked, setPicked] = useState<{ loadout: Loadout; score: number }>();

  if (!loaded || !store) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  const pick = (loadout: Loadout) => setPicked({ loadout, score: scores[loadout.id] ?? 50 });
  const save = (score?: number) => {
    if (picked) {
      const next = { ...scores };
      if (score) {
        next[picked.loadout.id] = score;
      } else {
        delete next[picked.loadout.id];
      }
      setScores(next);
      setPicked(undefined);
    }
  };
  const chip = (l: Loadout) => (
    <button
      type="button"
      key={l.id}
      className={clsx(styles.chip, { [styles.picked]: picked?.loadout.id === l.id })}
      onClick={() => pick(l)}
    >
      {l.name}
      {scores[l.id] ? <span>{scores[l.id]}</span> : null}
    </button>
  );
  const ranked = loadouts.filter((l) => scores[l.id]).sort((a, b) => scores[b.id] - scores[a.id]);
  const unranked = loadouts.filter((l) => !scores[l.id]);

  return (
    <>
      <p>Pick a loadout and score it from 1 to 100. Scores stay in this browser for now.</p>
      {picked && (
        <div className={styles.scorer}>
          <h2>{picked.loadout.name}</h2>
          <strong>{picked.score}</strong>
          <input
            type="range"
            min={1}
            max={100}
            aria-label="Score"
            value={picked.score}
            onChange={(e) => setPicked({ ...picked, score: parseInt(e.target.value, 10) })}
          />
          <div className={styles.actions}>
            <button type="button" className="dim-button" onClick={() => save(picked.score)}>
              Save score
            </button>
            {scores[picked.loadout.id] !== undefined && (
              <button type="button" className="dim-button" onClick={() => save()}>
                Clear score
              </button>
            )}
            <button
              type="button"
              className="dim-button"
              onClick={() => editLoadout(picked.loadout, store.id)}
            >
              Open loadout
            </button>
          </div>
        </div>
      )}
      <div className={styles.tiers}>
        {tiers.map(({ name }) => (
          <div key={name} className={styles.tier}>
            <b className={tierStyles[name]}>{name}</b>
            <div>{ranked.filter((l) => tierFor(scores[l.id]) === name).map(chip)}</div>
          </div>
        ))}
      </div>
      <h2>Not scored yet</h2>
      <div className={styles.unranked}>
        {unranked.length ? unranked.map(chip) : <p>Nothing left to score.</p>}
      </div>
    </>
  );
}
