const rateLimitStore = {};

function rateLimit(maxRequests = 10, windowMs = 60000) {
    return (req, res, next) => {
        const key = req.ip + req.path;
        const now = Date.now();
        if (!rateLimitStore[key] || now - rateLimitStore[key].start > windowMs) {
            rateLimitStore[key] = { start: now, count: 1 };
            return next();
        }
        rateLimitStore[key].count++;
        if (rateLimitStore[key].count > maxRequests) {
            return res.status(429).json({ error: 'Too many requests. Please try again later.' });
        }
        next();
    };
}

// Prevent the in-memory limiter from growing without bound.
const rateLimitCleanup = setInterval(() => {
    const now = Date.now();
    for (const key of Object.keys(rateLimitStore)) {
        if (now - rateLimitStore[key].start > 10 * 60 * 1000) delete rateLimitStore[key];
    }
}, 5 * 60 * 1000);
if (rateLimitCleanup.unref) rateLimitCleanup.unref();

module.exports = rateLimit;