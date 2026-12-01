/**
 * Small in-memory rate limiter, keyed by logged-in user id.
 * Good enough for a single server instance (Render free tier). If the backend
 * ever runs on more than one instance, move this to Redis or express-rate-limit
 * with a shared store.
 */
export const rateLimitPerUser = ({ max, windowMs }) => {
  const hits = new Map(); // userId -> array of timestamps

  return (req, res, next) => {
    const key = req.user?.id ?? req.ip;
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);

    if (recent.length >= max) {
      const retryAfter = Math.ceil((windowMs - (now - recent[0])) / 1000);
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({ error: 'Too many requests. Please wait a bit and try again.' });
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
};
