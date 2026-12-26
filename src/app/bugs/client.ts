import UAParser from 'ua-parser-js';

export interface Report {
  page: string;
  device: string;
  site: string;
  message: string;
}

/** Browser and system without their full versions, screen size, and whether it is a touch screen. */
export function deviceLine() {
  const parser = new UAParser();
  const { name, version } = parser.getBrowser();
  const plain = (s: string | undefined, other: string) =>
    s
      ?.replace(/[^a-z ]/gi, '')
      .trim()
      .slice(0, 20) || other;
  const major = /^\d{1,3}/.exec(version ?? '')?.[0];
  return [
    `${plain(name, 'Unknown browser')}${major ? ` ${major}` : ''}`,
    plain(parser.getOS().name, 'Unknown system'),
    `${Math.round(window.screen.width)}x${Math.round(window.screen.height)}`,
    navigator.maxTouchPoints > 0 ? 'touch' : 'no touch',
  ].join(', ');
}

/** Sent without the sign-in, so the server never learns who it is from. */
export async function sendReport(report: Report & { website: string }) {
  let response;
  try {
    response = await fetch(`${$BUILDS_API_URL}/bugs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify(report),
    });
  } catch {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? 'Something went wrong. Try again.');
  }
}
