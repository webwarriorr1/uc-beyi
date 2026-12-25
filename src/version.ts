export const APP_VERSION = '4.10.1';

export async function checkForFreshBuild(): Promise<string | null> {
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { version?: string };
    if (data?.version && data.version !== APP_VERSION) {
      return data.version;
    }
    return null;
  } catch {
    return null;
  }
}

export function forceFreshReload(tag?: string) {
  const ver = tag || String(Date.now());
  const url = `${window.location.origin}${window.location.pathname}?v=${encodeURIComponent(ver)}`;
  window.location.replace(url);
}
