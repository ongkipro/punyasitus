// Stops a child spawned with `detached: true` together with everything it started.
// `pnpm exec` does not forward SIGTERM, so signalling only the wrapper orphaned
// astro/wrangler/workerd; resolving on the wrapper's own exit returned while workerd
// still held its SQLite files open ("database is locked" on the next step).
const isGroupAlive = (pid) => {
  try {
    process.kill(-pid, 0);
    return true;
  } catch {
    return false;
  }
};

const signalGroup = (pid, signal) => {
  try {
    process.kill(-pid, signal);
  } catch {
    // group already gone
  }
};

export async function stopProcessGroup(pid, graceMs = 5000) {
  if (!pid) return;
  signalGroup(pid, "SIGTERM");
  const deadline = Date.now() + graceMs;
  while (isGroupAlive(pid) && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!isGroupAlive(pid)) return;
  signalGroup(pid, "SIGKILL");
  while (isGroupAlive(pid)) {
    await new Promise((r) => setTimeout(r, 50));
  }
}
