export default function createWebAppManifest(publicPath: string) {
  return {
    name: 'Builds Maker',
    short_name: 'Builds Maker',
    description: 'An item and loadout manager for Destiny.',
    icons: [
      {
        src: `${publicPath}android-chrome-192x192-6-2018.png`,
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: `${publicPath}android-chrome-512x512-6-2018.png`,
        sizes: '512x512',
        type: 'image/png',
      },
      {
        src: `${publicPath}android-chrome-mask-512x512-6-2018.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Vendors',
        url: `${publicPath}vendors`,
        description: "View vendors' wares",
      },
      {
        name: 'Loadouts',
        url: `${publicPath}loadouts`,
        description: 'Create & share loadouts',
      },
      {
        name: 'Settings',
        url: `${publicPath}settings`,
      },
    ],
    theme_color: '#0b0f14',
    background_color: '#0b0f14',
    display: 'standalone',
    display_override: ['window-controls-overlay'],
    categories: ['games', 'entertainment', 'productivity', 'utilities'],
    start_url: `${publicPath}?utm_source=homescreen`,
    launch_handler: {
      client_mode: ['navigate-existing'],
    },
  };
}
