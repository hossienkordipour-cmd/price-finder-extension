const cooldownKey = 'piqoTorobRetryAt';
const defaultCooldownMs = 5 * 60 * 1000;

export function createTorobRequestGuard(storage, now = Date.now) {
  let retryAt = 0;
  let ready;
  let queue = Promise.resolve();

  return (fetchPage, url, options) => {
    const request = queue.then(async () => {
      ready ??= Promise.resolve().then(() => storage?.get(cooldownKey)).then(saved => {
        if (Number.isFinite(saved?.[cooldownKey])) retryAt = saved[cooldownKey];
      }).catch(() => {});
      await ready;
      if (now() < retryAt) return null;

      const response = await fetchPage(url, options);
      if (response.status === 490) {
        const header = response.headers.get('Retry-After')?.trim();
        const time = now();
        const deadline = /^\d+$/.test(header) ? time + Number(header) * 1000 : Date.parse(header);
        retryAt = Number.isFinite(deadline) ? Math.max(time, deadline) : time + defaultCooldownMs;
        // Chrome may suspend the worker between searches.
        try { await storage?.set({ [cooldownKey]: retryAt }); } catch { /* Keep the in-memory deadline. */ }
      }
      return response;
    });
    queue = request.catch(() => {});
    return request;
  };
}
