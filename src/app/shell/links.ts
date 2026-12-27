/** Shared constants for external links that may be used on multiple pages. */

export const bungieHelpLink = 'https://mastodon.social/@bungiehelp';
export const discordLink = 'https://discord.gg/UK2GWC7';
/** The one for this site. The one above is DIM's. */
export const ourDiscord = 'https://discord.gg/jHbnFKbjJn';
export const userGuideLink = 'https://guide.dim.gg';
export const wishListGuideLink =
  'https://github.com/DestinyItemManager/DIM/wiki/Creating-Wish-Lists';
export const bungieHelpAccount = '@BungieHelp';

export function userGuideUrl(topic: string) {
  return `${userGuideLink}/${topic}`;
}

export const troubleshootingLink = userGuideUrl('Troubleshooting');
