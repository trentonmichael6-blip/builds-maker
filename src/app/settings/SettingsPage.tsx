import { OrnamentDisplay, VaultWeaponGroupingStyle } from '@destinyitemmanager/dim-api-types';
import MenuAccounts from 'app/accounts/MenuAccounts';
import { currentAccountSelector, hasD1AccountSelector } from 'app/accounts/selectors';
import { clarityDiscordLinkDirect, clarityLinkDirect } from 'app/clarity/about';
import { settingsSelector } from 'app/dim-api/selectors';
import ExternalLink from 'app/dim-ui/ExternalLink';
import { Empty } from 'app/dim-ui/State';
import TranslatedText from 'app/dim-ui/TranslatedText';
import { t } from 'app/i18next-t';
import TagIcon from 'app/inventory/TagIcon';
import { itemTagList } from 'app/inventory/dim-item-info';
import { allItemsSelector } from 'app/inventory/selectors';
import { useLoadStores } from 'app/inventory/store/hooks';
import { accountRoute } from 'app/routes';
import WishListSettings from 'app/settings/WishListSettings';
import { useIsPhonePortrait } from 'app/shell/selectors';
import SoundSettings from 'app/sounds/SoundSettings';
import DimApiSettings from 'app/storage/DimApiSettings';
import { useThunkDispatch } from 'app/store/thunk-dispatch';
import StreamDeckSettings from 'app/stream-deck/StreamDeckSettings/StreamDeckSettings';
import { SyncSettings } from 'app/sync/Sync';
import { clearAppBadge } from 'app/utils/app-badge';
import { compact } from 'app/utils/collections';
import { compareByIndex } from 'app/utils/comparators';
import { noop } from 'app/utils/functions';
import { usePageTitle } from 'app/utils/hooks';
import { errorLog } from 'app/utils/log';
import { useMaxParallelCores } from 'app/utils/parallel-cores';
import clsx from 'clsx';
import { range } from 'es-toolkit';
import React, { useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation, useSearchParams } from 'react-router';
import ErrorBoundary from '../dim-ui/ErrorBoundary';
import GearSize from '../inventory-page/GearSize';
import '../inventory-page/StoreBucket.scss';
import InventoryItem from '../inventory/InventoryItem';
import CharacterOrderEditor from './CharacterOrderEditor';
import Checkbox from './Checkbox';
import { CustomStatsSettings } from './CustomStatsSettings';
import LanguageSetting from './LanguageSetting';
import Select, { mapToOptions } from './Select';
import * as styles from './SettingsPage.m.scss';
import SortOrderEditor, { SortProperty } from './SortOrderEditor';
import Spreadsheets from './Spreadsheets';
import { TroubleshootingSettings } from './Troubleshooting';
import { setCharacterOrder } from './actions';
import { useSetSetting } from './hooks';
import { Settings } from './initial-settings';
import { itemSortSettingsSelector } from './item-sort';

const TAG = 'settings';

export const settingClass = styles.setting;
export const fineprintClass = styles.fineprint;
export const horizontalClass = styles.horizontal;

const themeOptions = mapToOptions({
  default: 'Default (Beyond Light)',
  classic: 'DIM Classic',
  dimdark: 'DIM Dark Mode',
  buildsmaker: 'Builds Maker',
  europa: 'Europa',
  neomuna: 'Neomuna',
  pyramid: 'Pyramid Fleet',
  throneworld: 'Throne World',
  vexnet: 'Vex Network',
});

const groups = {
  account: 'Account',
  look: 'Look',
  inventory: 'Inventory',
  notifications: 'Notifications',
  privacy: 'Privacy and data',
  advanced: 'Advanced',
};
type Group = keyof typeof groups;
/** Old links to a part of the page still open the right group */
const parts: { [id: string]: Group | undefined } = {
  sync: 'account',
  appearance: 'look',
  items: 'look',
  sounds: 'look',
  inventory: 'inventory',
  wishlist: 'inventory',
  storage: 'privacy',
  spreadsheets: 'privacy',
  'stream-deck': 'advanced',
  troubleshooting: 'advanced',
};
interface Item {
  group: Group;
  words: string;
  node: React.ReactNode;
  /** Rarely used, so it waits under More */
  more: boolean;
}

/** The words someone sees in a setting: its text, and the labels and choices given to its controls. */
function textIn(node: React.ReactNode): string {
  if (Array.isArray(node)) {
    return node.map((n) => textIn(n as React.ReactNode)).join(' ');
  }
  if (React.isValidElement<Record<string, unknown>>(node)) {
    return ['label', 'title', 'children', 'options', 'text']
      .map((k) => textIn(node.props[k] as React.ReactNode))
      .join(' ');
  }
  return typeof node === 'string' || typeof node === 'number' ? String(node) : '';
}
/** "backups" also finds "backup" */
const stem = (w: string) => (w.length > 3 ? w.replace(/s$/, '') : w);

// Old ornament setting; keeping these strings from being culled
// t('Settings.OrnamentDisplayExplanationHide')
// t('Settings.OrnamentDisplayExplanationShow')

export default function SettingsPage() {
  usePageTitle(t('Settings.Settings'));
  const dispatch = useThunkDispatch();
  const settings = useSelector(settingsSelector);
  const currentAccount = useSelector(currentAccountSelector);
  const hasD1Account = useSelector(hasD1AccountSelector);
  const isPhonePortrait = useIsPhonePortrait();
  useLoadStores(currentAccount);
  const setSetting = useSetSetting();
  const allItems = useSelector(allItemsSelector);

  const [maxParallelCores, setMaxParallelCores] = useMaxParallelCores();

  const exampleWeapon = allItems.find(
    (i) => i.bucket.inWeapons && !i.isExotic && !i.masterwork && !i.deepsightInfo,
  );
  // Include a masterworked item because they look different in some themes
  const exampleWeaponMasterworked = allItems.find(
    (i) => i.bucket.inWeapons && !i.isExotic && i.masterwork && !i.deepsightInfo,
  );
  const exampleArmor = allItems.find((i) => i.bucket.inArmor && !i.isExotic);
  const exampleOrnament =
    allItems.find(
      (i) => i !== exampleArmor && i.bucket.inArmor && i.isExotic && i.ornamentIconDef,
    ) || allItems.find((i) => i !== exampleArmor && i.ornamentIconDef);
  const exampleArchivedArmor = allItems.find(
    (i) => i !== exampleArmor && i !== exampleOrnament && i.bucket.inArmor && !i.isExotic,
  );
  const godRoll = {
    wishListPerks: new Set<number>(),
    notes: undefined,
    isUndesirable: false,
  };

  const onCheckChange = (checked: boolean, name: keyof Settings) => {
    if (name.length === 0) {
      errorLog(TAG, new Error('You need to have a name on the form input'));
    }

    setSetting(name, checked);
  };
  const onChange: React.ChangeEventHandler<HTMLInputElement | HTMLSelectElement> = (e) => {
    if (e.target.name.length === 0) {
      errorLog(TAG, new Error('You need to have a name on the form input'));
    }

    if (isInputElement(e.target) && e.target.type === 'checkbox') {
      setSetting(e.target.name as keyof Settings, e.target.checked);
    } else {
      setSetting(e.target.name as keyof Settings, e.target.value);
    }
  };

  const onChangeNumeric: React.ChangeEventHandler<HTMLInputElement | HTMLSelectElement> = (e) => {
    if (e.target.name.length === 0) {
      errorLog(TAG, new Error('You need to have a name on the form input'));
    }

    setSetting(e.target.name as keyof Settings, parseInt(e.target.value, 10));
  };

  const onBadgePostmasterChanged = (checked: boolean, name: keyof Settings) => {
    if (!checked) {
      clearAppBadge();
    }
    onCheckChange(checked, name);
  };

  const changeTheme = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const theme = e.target.value;
    setSetting('theme', theme);
  };

  const changeDescriptionDisplay = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSetting('descriptionsToDisplay', e.target.value);
  };

  const resetItemSize = (e: React.MouseEvent) => {
    e.preventDefault();
    setSetting('itemSize', 50);
    return false;
  };

  const changeVaultWeaponGrouping = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const vaultWeaponGrouping = e.target.value;
    setSetting('vaultWeaponGrouping', vaultWeaponGrouping);
  };

  const onMaxParallelCoresChanged: React.ChangeEventHandler<HTMLInputElement> = (e) => {
    setMaxParallelCores(parseInt(e.target.value, 10));
  };

  const itemSortOrderChanged = (sortOrder: SortProperty[]) => {
    setSetting(
      'itemSortOrderCustom',
      sortOrder.filter((o) => o.enabled).map((o) => o.id),
    );
    setSetting(
      'itemSortReversals',
      sortOrder.filter((o) => o.reversed).map((o) => o.id),
    );
  };

  const characterSortOrderChanged = (order: string[]) => {
    dispatch(setCharacterOrder(order));
  };

  const tagLabelList = itemTagList.map((tagLabel) => t(tagLabel.label));
  const listSeparator = ['ja', 'zh-cht', 'zh-chs'].includes(settings.language) ? '、' : ', ';
  const tagListString = tagLabelList.join(listSeparator);
  const itemSortProperties = {
    typeName: t('Settings.SortByType'),
    rarity: t('Settings.SortByRarity'),
    primStat: t('Settings.SortByPrimary'),
    amount: t('Settings.SortByAmount'),
    rating: t('Settings.SortByRating'),
    classType: t('Settings.SortByClassType'),
    ammoType: t('Settings.SortByAmmoType'),
    name: t('Settings.SortName'),
    tag: t('Settings.SortByTag', { taglist: tagListString }),
    season: t('Settings.SortBySeason'),
    acquisitionRecency: t('Settings.SortByRecent'),
    elementWeapon: t('Settings.SortByWeaponElement'),
    breakerType: t('Settings.SortByBreakerType'),
    masterworked: t('Settings.Masterworked'),
    crafted: t('Settings.SortByCrafted'),
    deepsight: t('Settings.SortByDeepsight'),
    featured: t('Settings.SortByFeatured'),
    tier: t('Settings.SortByTier'),
    armorArchetype: t('Settings.ArmorArchetypeModslot'),
    weaponFrame: t('Settings.WeaponFrame'),
  };

  const vaultWeaponGroupingOptions = mapToOptions({
    '': t('Settings.VaultGroupingNone'),
    typeName: t('Settings.SortByType'),
    rarity: t('Settings.SortByRarity'),
    ammoType: t('Settings.SortByAmmoType'),
    tag: t('Settings.SortByTag', { taglist: tagListString }),
    elementWeapon: t('Settings.SortByWeaponElement'),
    breakerType: t('Settings.SortByBreakerType'),
  });

  const descriptionDisplayOptions = mapToOptions({
    both: t('Settings.BothDescriptions'),
    bungie: t('Settings.BungieDescriptionOnly'),
    community: t('Settings.CommunityDescriptionOnly'),
  });

  const charColOptions = range(2, 6).map((num) => ({
    value: num,
    name: t('Settings.ColumnSize', { num }),
  }));
  const numberOfSpacesOptions = range(1, 10).map((count) => ({
    value: count,
    name: t('Settings.SpacesSize', { count }),
  }));

  const sortSettings = useSelector(itemSortSettingsSelector);

  const itemSortCustom = Object.entries(itemSortProperties)
    .map(([id, displayName]): SortProperty => ({
      id,
      displayName,
      enabled: sortSettings.sortOrder.includes(id),
      reversed: sortSettings.sortReversals.includes(id),
    }))
    .sort(compareByIndex(sortSettings.sortOrder, (o) => o.id));

  const card = (
    group: Group,
    words: string,
    help: React.ReactNode,
    node: React.ReactNode,
    more = false,
  ): Item => ({
    group,
    words: `${words} ${textIn(help)} ${textIn(node)}`,
    more,
    node: (
      <div className={styles.setting}>
        {node}
        {Boolean(help) && <div className={styles.fineprint}>{help}</div>}
      </div>
    ),
  });
  /** A part with its own heading, made elsewhere */
  const part = (group: Group, words: string, node: React.ReactNode, more = false): Item => ({
    group,
    words: `${words} ${textIn(node)}`,
    node,
    more,
  });
  const check = (name: keyof Settings & string, label: string, change = onCheckChange) => (
    <Checkbox label={label} name={name} value={Boolean(settings[name])} onChange={change} />
  );
  const orders = [
    ['mostRecent', t('Settings.CharacterOrderRecent')],
    ['mostRecentReverse', t('Settings.CharacterOrderReversed')],
    ['fixed', t('Settings.CharacterOrderFixed')],
    ['custom', t('Settings.SortCustom')],
  ];
  const examples = [
    exampleWeapon && { item: exampleWeapon, tag: 'keep' as const, wishlistRoll: godRoll },
    exampleWeaponMasterworked && {
      item: exampleWeaponMasterworked,
      tag: 'favorite' as const,
      wishlistRoll: godRoll,
    },
    exampleArmor && { item: exampleArmor },
    exampleOrnament && { item: exampleOrnament },
    exampleArchivedArmor && {
      item: exampleArchivedArmor,
      tag: 'archive' as const,
      searchHidden: true,
    },
  ].filter((e) => e !== undefined);

  // The words are what the search looks through, with other names people use
  const items: Item[] = compact([
    part(
      'account',
      'account turn on sync turn off save every device erase saved copy sign out log out switch platform bungie',
      <div className={styles.setting}>
        {currentAccount ? (
          <MenuAccounts closeDropdown={noop} />
        ) : (
          <p>
            <Link to="/login">Sign in with Bungie</Link> to see your own gear.
          </p>
        )}
      </div>,
    ),
    part('account', 'sync save devices phone computer', <SyncSettings />),

    card(
      'look',
      'language translate',
      'The language of Destiny names and most of the site.',
      <LanguageSetting />,
    ),
    card(
      'look',
      'theme color dark background',
      'The colors around your gear.',
      <Select
        label={t('Settings.Theme')}
        name="theme"
        value={settings.theme}
        options={themeOptions}
        onChange={changeTheme}
      />,
    ),
    card(
      'look',
      'icons example columns items per row wide size',
      isPhonePortrait ? t('Settings.InventoryColumnsMobileLine2') : 'More per row makes it wider.',
      <>
        {examples.length > 0 && (
          <div className="sub-bucket">
            {examples.map((e) => (
              <InventoryItem key={e.item.index} {...e} autoLockTagged={settings.autoLockTagged} />
            ))}
          </div>
        )}
        {isPhonePortrait ? (
          <Select
            label={t('Settings.InventoryColumnsMobile')}
            name="charColMobile"
            value={settings.charColMobile}
            options={charColOptions}
            onChange={onChangeNumeric}
          />
        ) : (
          <Select
            label={t('Settings.InventoryColumns')}
            name="charCol"
            value={settings.charCol}
            options={charColOptions}
            onChange={onChangeNumeric}
          />
        )}
      </>,
    ),
    card(
      'look',
      'gear size comfortable compact close together inventory',
      'Comfortable has bigger icons. Compact fits more on the screen. Kept on this device.',
      <div className={styles.horizontal}>
        <span>Gear in the inventory</span>
        <GearSize />
      </div>,
    ),
    !isPhonePortrait &&
      card(
        'look',
        'icon size bigger smaller items',
        '50 looks the sharpest.',
        <div className={styles.itemSize}>
          <label htmlFor="itemSize">{t('Settings.SizeItem')}</label>
          <input
            id="itemSize"
            value={settings.itemSize}
            type="range"
            min="48"
            max="66"
            name="itemSize"
            onChange={onChangeNumeric}
          />
          {Math.max(48, settings.itemSize)}
          <button type="button" className="dim-button" onClick={resetItemSize}>
            {t('Settings.ResetToDefault')}
          </button>
        </div>,
      ),
    card(
      'look',
      'ornaments skins icons',
      settings.ornamentDisplay === OrnamentDisplay.All
        ? 'Hover over armor, or hold it on a phone, to see it without the ornament.'
        : 'Icons show the plain gear.',
      <Checkbox
        label={t('Settings.OrnamentDisplay')}
        name="ornamentDisplay"
        value={settings.ornamentDisplay === OrnamentDisplay.All}
        onChange={(checked, name) =>
          setSetting(name, checked ? OrnamentDisplay.All : OrnamentDisplay.None)
        }
      />,
    ),
    part('look', 'sounds audio volume mute noise', <SoundSettings />),

    card(
      'inventory',
      'single character hide other characters',
      'Your other characters go away, and gear this one can use shows up in the vault.',
      check('singleCharacter', t('Settings.SingleCharacter')),
    ),
    !settings.singleCharacter &&
      card(
        'inventory',
        'character order sort titan hunter warlock first',
        'Which character comes first.',
        <>
          <span id="character-order">{t('Settings.CharacterOrder')}</span>
          <ul className={styles.radioOptions} aria-labelledby="character-order">
            {orders.map(([value, name]) => (
              <li key={value}>
                <label>
                  <input
                    type="radio"
                    name="characterOrder"
                    checked={settings.characterOrder === value}
                    value={value}
                    onChange={onChange}
                  />
                  <span>{name}</span>
                </label>
              </li>
            ))}
            {settings.characterOrder === 'custom' && (
              <CharacterOrderEditor onSortOrderChanged={characterSortOrderChanged} />
            )}
          </ul>
        </>,
      ),
    card(
      'inventory',
      'lock unlock tags favorite keep archive junk infuse automatic',
      <>
        <TagIcon tag="favorite" /> <TagIcon tag="keep" /> <TagIcon tag="archive" /> get locked.{' '}
        <TagIcon tag="junk" /> <TagIcon tag="infuse" /> get unlocked. Crafted guns stay unlocked so
        you can reshape them.
      </>,
      check('autoLockTagged', t('Settings.AutoLockTagged')),
    ),
    $featureFlags.wishLists &&
      part(
        'inventory',
        'good rolls god roll wish list wishlist voltron thumbs up',
        <WishListSettings />,
      ),
    card(
      'inventory',
      'sort order gear power name rarity',
      'Drag to change what counts first. Search is:dupe to find gear you have twice.',
      <>
        <span>{t('Settings.SetSort')}</span>
        <SortOrderEditor order={itemSortCustom} onSortOrderChanged={itemSortOrderChanged} />
      </>,
      true,
    ),
    card(
      'inventory',
      'vault group weapons type rarity ammo element rows',
      'Keeps similar guns together in the vault.',
      <>
        <Select
          label={t('Settings.SetVaultWeaponGrouping')}
          name="vaultWeaponGrouping"
          value={settings.vaultWeaponGrouping}
          options={vaultWeaponGroupingOptions}
          onChange={changeVaultWeaponGrouping}
        />
        {settings.vaultWeaponGrouping && (
          <Checkbox
            label={t('Settings.VaultWeaponGroupingStyle')}
            name="vaultWeaponGroupingStyle"
            value={settings.vaultWeaponGroupingStyle !== VaultWeaponGroupingStyle.Inline}
            onChange={(checked, setting) =>
              setSetting(
                setting,
                checked ? VaultWeaponGroupingStyle.Lines : VaultWeaponGroupingStyle.Inline,
              )
            }
          />
        )}
      </>,
      true,
    ),
    card(
      'inventory',
      'vault armor class rows',
      'Hunter, Titan and Warlock armor each get their own row.',
      <Checkbox
        label={t('Settings.VaultArmorGroupingStyle')}
        name="vaultArmorGroupingStyle"
        value={settings.vaultArmorGroupingStyle !== VaultWeaponGroupingStyle.Inline}
        onChange={(checked, setting) =>
          setSetting(
            setting,
            checked ? VaultWeaponGroupingStyle.Lines : VaultWeaponGroupingStyle.Inline,
          )
        }
      />,
      true,
    ),
    card(
      'inventory',
      'vault below under equipped classic layout',
      'Only changes the classic layout, where the vault is a column.',
      check('vaultBelow', t('Settings.VaultUnder')),
      true,
    ),
    card(
      'inventory',
      'postmaster collect button hide',
      'You can still move things out one at a time.',
      check('hidePullFromPostmaster', t('Settings.HidePullFromPostmaster')),
      true,
    ),
    card(
      'inventory',
      'farming mode free slots space empty',
      'Farming Mode moves gear to your vault so new drops have room.',
      <Select
        label={t('Settings.InventoryNumberOfSpacesToClear')}
        name="inventoryClearSpaces"
        value={settings.inventoryClearSpaces}
        options={numberOfSpacesOptions}
        onChange={onChangeNumeric}
      />,
      true,
    ),
    $featureFlags.clarityDescriptions &&
      card(
        'inventory',
        'perk descriptions clarity community numbers',
        <TranslatedText
          text={t('Views.About.CommunityInsight')}
          values={{
            clarityLink: <ExternalLink href={clarityLinkDirect}>Clarity</ExternalLink>,
            clarityDiscordLink: (
              <ExternalLink href={clarityDiscordLinkDirect}>Clarity Discord Server</ExternalLink>
            ),
          }}
        />,
        <Select
          label={t('Settings.CommunityData')}
          name="descriptionsToDisplay"
          value={settings.descriptionsToDisplay}
          options={descriptionDisplayOptions}
          onChange={changeDescriptionDisplay}
        />,
        true,
      ),
    card('inventory', 'custom stat total armor weights', '', <CustomStatsSettings />, true),

    card(
      'notifications',
      'notifications comments replies followers bell',
      'Comments, replies, new followers and the weekly challenge.',
      <div className={styles.horizontal}>
        <span>What the bell tells you about</span>
        <Link
          className="dim-button"
          to={currentAccount ? `${accountRoute(currentAccount)}/notifications` : '/login'}
        >
          Choose
        </Link>
      </div>,
    ),
    card(
      'notifications',
      'postmaster badge app icon count',
      t('Settings.BadgePostmasterExplanation'),
      check('badgePostmaster', t('Settings.BadgePostmaster'), onBadgePostmasterChanged),
    ),

    card(
      'privacy',
      'cookies youtube videos privacy consent',
      'Says if YouTube videos can load on their own.',
      <div className={styles.horizontal}>
        <span>Cookies and videos</span>
        <Link className="dim-button" to="/cookies">
          Change
        </Link>
      </div>,
    ),
    card(
      'privacy',
      'download delete my data account erase privacy',
      'One file with everything we have about you, or a button to erase it.',
      <div className={styles.horizontal}>
        <span>Download or delete all your data</span>
        <Link className="dim-button" to="/privacy#your-data">
          Open
        </Link>
      </div>,
    ),
    part(
      'privacy',
      'backup restore import export download my data storage search history loadouts tags',
      <ErrorBoundary name="StorageSettings">
        <DimApiSettings />
      </ErrorBoundary>,
    ),
    part('privacy', 'spreadsheet csv excel export import tags notes', <Spreadsheets />),

    card(
      'advanced',
      'processor cores cpu speed performance optimizer slow',
      'More cores find armor sets faster, but the rest of your computer gets slower meanwhile.',
      <div className={styles.itemSize}>
        <label htmlFor="maxParallelCores">{t('Settings.MaxParallelCores')}</label>
        <input
          id="maxParallelCores"
          value={maxParallelCores}
          type="range"
          min="1"
          max={navigator.hardwareConcurrency || 4}
          name="maxParallelCores"
          onChange={onMaxParallelCoresChanged}
        />
        {maxParallelCores}
      </div>,
    ),
    hasD1Account &&
      card(
        'advanced',
        'destiny 1 armor quality',
        'Shows how good the stats on Destiny 1 armor are.',
        check('itemQuality', t('Settings.EnableAdvancedStats')),
      ),
    $featureFlags.elgatoStreamDeck &&
      !isPhonePortrait &&
      part('advanced', 'elgato stream deck buttons plugin', <StreamDeckSettings />),
    currentAccount?.destinyVersion === 2 &&
      card(
        'advanced',
        'troubleshooting profile raw data debug help',
        'Only needed when someone helping you with a problem asks for it.',
        <TroubleshootingSettings />,
      ),
  ]);

  const [params, setParams] = useSearchParams();
  const { hash } = useLocation();
  const asked = params.get('group') ?? parts[hash.slice(1)] ?? '';
  const group = asked in groups ? (asked as Group) : 'account';
  const [q, setQ] = useState('');
  const words = q.toLowerCase().split(/\s+/).filter(Boolean).map(stem);
  const found = items.filter((i) =>
    words.every((w) => `${i.words} ${groups[i.group]}`.toLowerCase().includes(w)),
  );
  const shown = words.length ? found : items.filter((i) => i.group === group);
  const list = (some: Item[]) =>
    some.map((i) => <React.Fragment key={i.words}>{i.node}</React.Fragment>);
  const rare = shown.filter((i) => i.more);

  return (
    <div className={clsx('dim-page', styles.settings)}>
      <h1>{t('Settings.Settings')}</h1>
      <input
        type="search"
        className={styles.search}
        aria-label="Search settings"
        placeholder="Search settings"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {!words.length && (
        <div className={styles.tabs} role="group" aria-label="Kind of setting">
          {(Object.keys(groups) as Group[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={k === group}
              className={clsx('dim-button', { selected: k === group })}
              onClick={() => setParams({ group: k }, { replace: true })}
            >
              {groups[k]}
            </button>
          ))}
        </div>
      )}
      <form onSubmit={(e) => e.preventDefault()}>
        {words.length > 0 ? (
          <>
            <p className={styles.fineprint} role="status">
              {shown.length === 1 ? '1 match' : `${shown.length} matches`}
            </p>
            {list(shown)}
            {!shown.length && <Empty>No setting by that name. Try another word.</Empty>}
          </>
        ) : (
          <>
            {list(shown.filter((i) => !i.more))}
            {rare.length > 0 && (
              <details className={styles.more}>
                <summary>More</summary>
                {list(rare)}
              </details>
            )}
          </>
        )}
      </form>
    </div>
  );
}

function isInputElement(element: HTMLElement): element is HTMLInputElement {
  return element.nodeName === 'INPUT';
}
