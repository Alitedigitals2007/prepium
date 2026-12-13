// Middleware to check if user is logged in
const isAuth = (req, res, next) => {
    if (req.session.user) return next();
    if (req.xhr || req.headers.accept?.includes('json') || req.headers['content-type']?.includes('multipart') || req.headers['content-type']?.includes('json') || req.path.startsWith('/api/')) {
        return res.status(401).json({ success: false, message: 'Not authenticated' });
    }
    res.redirect('/login');
};

// Middleware to check if user is a student (not admin)
const isStudent = (req, res, next) => {
    if (req.session.user && !req.session.user.is_admin) return next();
    if (req.xhr || req.headers.accept?.includes('json') || req.path.startsWith('/api/')) {
        return res.status(403).json({ success: false, message: 'Students only' });
    }
    return res.redirect('/dashboard');
};

// Middleware to check if user is admin
const isAdmin = (req, res, next) => {
    if (req.session.user && req.session.user.is_admin === true) {
        return next();
    }
    if (req.xhr || req.headers.accept?.includes('json') || req.path.startsWith('/api/')) {
        return res.status(403).json({ success: false, message: 'Admin access required' });
    }
    res.status(403).send("Access Denied: Admins Only");
};

module.exports = { isAuth, isStudent, isAdmin };