/** Made by scripts/learn.mjs from src/app/learn/content.json. Don't edit it here. */
export const PAGES = [
  {
    id: 'first-week',
    title: 'Your first week',
    description: 'What to do first in Destiny 2, in order, and what you get for free.',
    intro:
      "Destiny 2 is big, and nobody learns it all at once. Do these in order and skip anything you don't enjoy.",
    sections: [
      {
        h: 'Do these first',
        list: [
          'Follow your Ghost through the New Light quest, called A Guardian Rises. It teaches the basics.',
          'Visit the Tower and talk to Ikora Rey. She gives you a few ready-made builds to try.',
          'Play the Cayde’s Fate mission from the Timeline. It is a short catch-up on the story.',
        ],
      },
      {
        h: 'Then pick a free campaign',
        list: [
          'Shadowkeep takes you to the Moon.',
          'Beyond Light takes you to Europa and unlocks Stasis, an ice subclass.',
        ],
        p: ['Both stories are free for everyone.'],
      },
      {
        h: 'What is free',
        list: [
          'The New Light quest, and the Shadowkeep and Beyond Light campaigns',
          'The first mission of every newer campaign',
          'Arc, Solar, Void and Stasis subclasses',
          'Every destination, with its patrols, public events and lost sectors',
          'Crucible, except Trials of Osiris',
          'Gambit and Dares of Eternity',
          'The Prophecy dungeon, and the Vault of Glass, King’s Fall and Crota’s End raids',
        ],
      },
      {
        h: 'What costs money',
        p: [
          "Newer expansions, most dungeons and some older packs are paid. You don't need any of them to find out if you like the game, so try the free parts first.",
        ],
      },
      {
        h: 'Tips that save time',
        list: [
          "Dismantle gear you won't use. It gives you materials.",
          'Open your Inventory and attune to a weapon you want. It is free, and that weapon drops much more often.',
          'Lost something? The Postmaster in the Tower holds items you missed.',
        ],
      },
    ],
    sources: [
      [
        'Available Content',
        'https://help.bungie.net/hc/en-us/articles/44243991218196--2-Available-Content-Expansions-Seasons-and-More',
      ],
      [
        'A Path for New Players',
        'https://help.bungie.net/hc/en-us/articles/45297505570580--4-A-Path-for-New-Players',
      ],
      [
        'What is the Tower?',
        'https://help.bungie.net/hc/en-us/articles/45546622514580--5-What-is-the-Tower',
      ],
      [
        'Inventory and Materials',
        'https://help.bungie.net/hc/en-us/articles/46375911849364--9-Inventory-Attunement-Currencies-and-Materials',
      ],
    ],
    checks: ['seasons'],
    updated: '2026-12-26',
    links: [
      ['Check off your first week', '/start#checklist'],
      ['PvE or PvP?', '/learn/pve-pvp'],
    ],
  },
  {
    id: 'classes',
    title: 'Classes',
    description: 'Titan, Hunter and Warlock explained in plain English, so you can pick one.',
    intro:
      'Your class decides how you move and which armor you wear. All three can play everything, so pick the one that sounds fun.',
    sections: [
      {
        h: 'Hunter',
        p: [
          'Fast and sneaky. Hunters dodge out of trouble, and are good at boosting their weapon and ability damage.',
        ],
      },
      {
        h: 'Titan',
        p: [
          'Up close and tough. Titans put up barricades, shield their team and like a good punch.',
        ],
      },
      {
        h: 'Warlock',
        p: [
          'Space wizard. Warlocks set down rifts that help the people standing in them, and are good at healing.',
        ],
      },
      {
        h: 'You can change your mind',
        p: [
          'You have room for three characters, so you can try all of them. Guns are shared through your vault. Armor only fits the class it was made for.',
        ],
      },
    ],
    sources: [
      [
        'Getting Started with Destiny 2',
        'https://help.bungie.net/hc/en-us/articles/44229874536468--1-Getting-Started-with-Destiny-2',
      ],
      [
        'Your Guardian',
        'https://help.bungie.net/hc/en-us/articles/45080200239892--3-Your-Guardian-Subclasses-Abilities-and-Gear',
      ],
    ],
    checks: ['subclasses'],
    updated: '2026-12-26',
    links: [
      ['Help me pick', '/start'],
      ['Subclasses', '/learn/subclasses'],
    ],
  },
  {
    id: 'subclasses',
    title: 'Subclasses',
    description:
      'What each Destiny 2 subclass does, which are free, and what aspects and fragments are.',
    intro:
      'A subclass is your set of powers. Every class can use every element, and you can switch any time once it is unlocked.',
    sections: [
      {
        h: 'The free ones',
        list: [
          'Solar: fire. Burns enemies, and can heal you.',
          'Arc: lightning. Makes you fast and chains damage between enemies.',
          'Void: purple energy. Weakens enemies, and can turn you invisible or shield you.',
          'Stasis: ice. Slows and freezes. You unlock it in the free Beyond Light campaign.',
        ],
      },
      {
        h: 'The paid ones',
        list: [
          'Strand: green threads. Lifts enemies up and pulls things apart. Unlocked in Lightfall.',
          'Prismatic: a mix of Light and Darkness powers. Unlocked in The Final Shape.',
        ],
      },
      {
        h: 'What you pick',
        list: [
          'Super: your biggest move. It charges as you fight.',
          'Grenade, melee and class ability: smaller powers that come back on their own.',
          'Aspects: two big upgrades that change how your powers work.',
          'Fragments: small bonuses. Your aspects decide how many you can use.',
        ],
      },
      {
        h: 'Where to start',
        p: [
          'Pick one element and stay with it for a few days. It is easier to learn one than to jump between all of them.',
        ],
      },
    ],
    sources: [
      [
        'Available Content',
        'https://help.bungie.net/hc/en-us/articles/44243991218196--2-Available-Content-Expansions-Seasons-and-More',
      ],
      [
        'Your Guardian',
        'https://help.bungie.net/hc/en-us/articles/45080200239892--3-Your-Guardian-Subclasses-Abilities-and-Gear',
      ],
      [
        'A Path for New Players',
        'https://help.bungie.net/hc/en-us/articles/45297505570580--4-A-Path-for-New-Players',
      ],
    ],
    checks: ['subclasses', 'words'],
    updated: '2026-12-26',
    links: [['Exotics', '/learn/exotics']],
  },
  {
    id: 'stats',
    title: 'Stats',
    description:
      'What the six armor stats do in Destiny 2: Weapons, Health, Class, Grenade, Super and Melee.',
    intro:
      "Armor gives you six stats. Each one goes up to 200. You don't need all of them, so pick two or three that fit how you play.",
    sections: [
      {
        h: 'What each one does',
        list: [
          'Weapons: faster reloads and handling, and more weapon damage to regular enemies and minibosses.',
          'Health: more health from Orbs of Power, and less flinching when you are shot while aiming.',
          'Class: your class ability comes back sooner.',
          'Grenade: your grenade comes back sooner.',
          'Super: you get more Super energy.',
          'Melee: your melee comes back sooner.',
        ],
      },
      {
        h: 'Past 100',
        p: [
          'The first 100 points do what is listed above. Going over 100 adds something extra, like stronger grenades from the Grenade stat.',
        ],
      },
      {
        h: 'An easy start',
        p: [
          'Like shooting? Go for Weapons and Health. Like throwing grenades? Go for Grenade first.',
        ],
      },
      {
        h: 'Armor types',
        p: [
          'The name on a piece of armor tells you its two best stats. Gunner is Weapons then Grenade. Bulwark is Health then Class. Brawler is Melee then Health. Grenadier is Grenade then Super. Paragon is Super then Melee. Specialist is Class then Weapons.',
        ],
      },
    ],
    sources: [
      [
        'Your Guardian',
        'https://help.bungie.net/hc/en-us/articles/45080200239892--3-Your-Guardian-Subclasses-Abilities-and-Gear',
      ],
    ],
    checks: ['stats'],
    updated: '2026-12-26',
    links: [
      ['Mods', '/learn/mods'],
      ['Armor sets', '/learn/armor-sets'],
    ],
  },
  {
    id: 'mods',
    title: 'Mods',
    description: 'How armor and weapon mods work in Destiny 2, without the jargon.',
    intro:
      'Mods are small upgrades you plug into your gear. You can swap them whenever you like, so there is no wrong choice.',
    sections: [
      {
        h: 'On armor',
        p: [
          'Each piece has one spot for a stat, and three for that kind of armor. So a helmet has its own mods, and so do boots.',
        ],
      },
      {
        h: 'Energy',
        p: [
          "Every mod costs some of the armor's energy. When there is no room left, take one off or upgrade the piece.",
        ],
      },
      { h: 'On guns', p: ['Current Legendary guns have one mod spot.'] },
      {
        h: 'Where to start',
        list: [
          'Put a mod for your best stat on every piece.',
          "Add mods that match your gun's element, so they really do something.",
          'Building from this site? Every build page lists its mods.',
        ],
      },
    ],
    sources: [
      [
        'Your Guardian',
        'https://help.bungie.net/hc/en-us/articles/45080200239892--3-Your-Guardian-Subclasses-Abilities-and-Gear',
      ],
    ],
    checks: ['stats'],
    updated: '2026-12-26',
    links: [['Stats', '/learn/stats']],
  },
  {
    id: 'armor-sets',
    title: 'Armor sets',
    description: 'What armor set bonuses and tiers mean in Destiny 2.',
    intro: 'Some armor belongs to a set. Wear enough pieces of one set and you get a bonus.',
    sections: [
      {
        h: 'Two or four pieces',
        p: [
          'Two pieces give the first bonus. Four pieces give the second one too. You can also wear two pieces from two sets and get both smaller bonuses.',
        ],
      },
      {
        h: 'Tiers',
        p: [
          'Newer gear has a tier from 1 to 5. A higher tier has better stats. Harder activities and higher Power give higher tiers.',
        ],
      },
      {
        h: 'Should you care yet?',
        p: [
          'Not in your first week. Wear what has the highest Power, and look at sets when you have a build you like.',
        ],
      },
    ],
    sources: [
      [
        'Your Guardian',
        'https://help.bungie.net/hc/en-us/articles/45080200239892--3-Your-Guardian-Subclasses-Abilities-and-Gear',
      ],
      [
        'Understanding The Director',
        'https://help.bungie.net/hc/en-us/articles/45946334996756--7-Understanding-The-Director',
      ],
    ],
    checks: ['stats'],
    updated: '2026-12-26',
    links: [
      ['Stats', '/learn/stats'],
      ['Exotics', '/learn/exotics'],
    ],
  },
  {
    id: 'exotics',
    title: 'Exotics',
    description:
      'What makes Exotic weapons and armor special, how many you can wear, and how to get them.',
    intro:
      'Exotics are the gold items. Each one does something no other item does, and most builds are made around one.',
    sections: [
      {
        h: 'The one rule',
        p: [
          'You can wear one Exotic gun and one Exotic armor piece at a time. Everything else is Legendary or lower.',
        ],
      },
      {
        h: 'Where they come from',
        list: [
          'Exotic missions and quests. Some need an expansion.',
          'Exotic Engrams, which can drop while you play. Master Rahool in the Tower opens them.',
          'Xûr sells some. He is in the Tower from Friday until the Tuesday reset.',
        ],
      },
      {
        h: 'Catalysts',
        p: [
          'Some Exotic guns have a catalyst, an upgrade you earn and then turn on. The gun works fine without it.',
        ],
      },
      {
        h: 'Where to start',
        p: ['Use the first Exotic you like. You can find out what it goes with on its gun page.'],
      },
    ],
    sources: [
      [
        'Your Guardian',
        'https://help.bungie.net/hc/en-us/articles/45080200239892--3-Your-Guardian-Subclasses-Abilities-and-Gear',
      ],
      [
        'A Path for New Players',
        'https://help.bungie.net/hc/en-us/articles/45297505570580--4-A-Path-for-New-Players',
      ],
      [
        'What is the Tower?',
        'https://help.bungie.net/hc/en-us/articles/45546622514580--5-What-is-the-Tower',
      ],
    ],
    checks: ['words'],
    updated: '2026-12-26',
    links: [
      ['Guns', '/guns'],
      ['Armor sets', '/learn/armor-sets'],
    ],
  },
  {
    id: 'ammo',
    title: 'Ammo types',
    description: 'Primary, Special and Heavy ammo in Destiny 2, and when to use each.',
    intro: 'There are three kinds of ammo. The color tells you which is which.',
    sections: [
      { h: 'Primary, white', p: ['Never runs out. Use it on regular enemies.'] },
      {
        h: 'Special, green',
        p: ['Hits harder, but you have less of it. Use it on tough enemies.'],
      },
      {
        h: 'Heavy, purple',
        p: [
          'Hits the hardest, and you have the least. Save it for bosses. The game also calls it Power ammo.',
        ],
      },
      {
        h: 'Your three guns',
        p: [
          'The first two spots hold Primary or Special guns. The third is always Heavy. A good start is one Primary, one Special and one Heavy, so you always have something to shoot.',
        ],
      },
      {
        h: 'Getting more',
        p: [
          'Special and Heavy ammo come from beating enemies. Pick up the green and purple bricks they leave.',
        ],
      },
    ],
    sources: [
      [
        'Your Guardian',
        'https://help.bungie.net/hc/en-us/articles/45080200239892--3-Your-Guardian-Subclasses-Abilities-and-Gear',
      ],
    ],
    checks: [],
    updated: '2026-12-26',
    links: [['Guns', '/guns']],
  },
  {
    id: 'pve-pvp',
    title: 'PvE and PvP',
    description: 'The difference between PvE and PvP in Destiny 2, and what to play first.',
    intro:
      'PvE is you against the game. PvP is you against other players. You can do both, or never touch one of them.',
    sections: [
      {
        h: 'Alone',
        list: [
          'Campaigns, patrols and lost sectors.',
          'Solo Ops in the Portal: short missions made for one person.',
        ],
      },
      {
        h: 'With others',
        list: [
          'Fireteam Ops: three players. Some find a team for you.',
          'Arena Ops: up to six players, and the game finds them for you.',
          'Dungeons are for up to three, and raids for up to six. Leave those for later.',
        ],
      },
      {
        h: 'Against others',
        list: [
          'Crucible is PvP. Control is the most popular mode and the best place to start.',
          'Gambit is a bit of both: two teams race to beat a boss.',
        ],
      },
      {
        h: 'You will lose at first',
        p: [
          "Everyone does. Play a few Control matches, stay near your team and don't look at the score too much.",
        ],
      },
      {
        h: 'Builds are different',
        p: [
          'A PvE build is made to clear lots of enemies. A PvP build is made to win fights with people. That is why builds here say which one they are for.',
        ],
      },
    ],
    sources: [
      ['Activities', 'https://help.bungie.net/hc/en-us/articles/46668136913172--10-Activities'],
    ],
    checks: [],
    updated: '2026-12-26',
    links: [
      ['PvE builds', '/builds'],
      ['Your first week', '/learn/first-week'],
    ],
  },
];
