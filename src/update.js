// "A new version is available": the build writes version.json (the same stamp that is on every script address, see scripts/stamp.py).
// The page knows its own stamp from the address it was loaded from, asks for version.json now and then, and says so when they differ.

/** The `v` stamp in a script address such as ./src/main.js?v=3f9a1c2b7e, or null for an unstamped (development) copy. */
export function versionFromUrl(url) {
  try { return new URL(url).searchParams.get("v") || null; } catch { return null; }
}

/**
 * @param current      this page's stamp (null: a development copy, never nags)
 * @param fetchLatest  async () => the published stamp, or null when it cannot be read
 * @param onNew        called once for each newer stamp found
 * @param minGap       ms: the least time between two real requests
 */
export function createUpdateWatcher({ current, fetchLatest, onNew, minGap = 60000, now = () => Date.now() }) {
  let last = -Infinity, told = null, busy = false;
  return {
    async check({ force = false } = {}) {
      if (!current || busy || (!force && now() - last < minGap)) return false;
      busy = true; last = now();
      try {
        const latest = await fetchLatest();
        if (latest && latest !== current && latest !== told) { told = latest; onNew(latest); return true; }
      } catch { /* offline: try again later */ } finally { busy = false; }
      return false;
    },
  };
}
