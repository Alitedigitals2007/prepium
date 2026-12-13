const express = require('express');
const router = express.Router();

// Import all route modules
const authRoutes = require('./auth');
const courseRoutes = require('./courses');
const materialRoutes = require('./materials');
const topicRoutes = require('./topics');
const lessonRoutes = require('./lessons');
const questionRoutes = require('./questions');
const quizRoutes = require('./quizzes');
const flashcardRoutes = require('./flashcards');
const libraryRoutes = require('./library');
const scannerRoutes = require('./scanner');

// Mount all API routes under /api
router.use('/api', authRoutes);
router.use('/api/courses', courseRoutes);
router.use('/api/materials', materialRoutes);
router.use('/api/topics', topicRoutes);
router.use('/api/lessons', lessonRoutes);
router.use('/api/questions', questionRoutes);
router.use('/api/quizzes', quizRoutes);
router.use('/api/flashcards', flashcardRoutes);
router.use('/api/library', libraryRoutes);
router.use('/api', scannerRoutes);

module.exports = router;