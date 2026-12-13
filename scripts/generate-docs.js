'use strict';

const fs = require('fs');
const path = require('path');
const swaggerJSDoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');

const options = {
    definition: {
        openapi: '3.0.3',
        info: {
            title: 'Prepium API',
            version: '1.0.0',
            description: 'Prepium - AI-powered student academic and social ecosystem API',
            contact: {
                name: 'Prepium Team',
                email: 'support@prepium.com'
            },
            license: {
                name: 'ISC',
                url: 'https://opensource.org/licenses/ISC'
            }
        },
        servers: [
            {
                url: 'https://theprepium.vercel.app',
                description: 'Production server'
            },
            {
                url: 'http://localhost:3000',
                description: 'Development server'
            }
        ],
        components: {
            securitySchemes: {
                sessionAuth: {
                    type: 'apiKey',
                    in: 'cookie',
                    name: 'connect.sid',
                    description: 'Session cookie authentication'
                }
            },
            schemas: {
                User: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        fullname: { type: 'string' },
                        email: { type: 'string', format: 'email' },
                        university_id: { type: 'integer' },
                        is_admin: { type: 'boolean' },
                        has_paid: { type: 'boolean' },
                        created_at: { type: 'string', format: 'date-time' }
                    }
                },
                Course: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        user_id: { type: 'integer' },
                        code: { type: 'string' },
                        title: { type: 'string' },
                        credit_units: { type: 'integer' },
                        lecturer: { type: 'string' },
                        university_id: { type: 'integer' },
                        faculty_id: { type: 'integer' },
                        department_id: { type: 'integer' },
                        session_id: { type: 'integer' },
                        semester_id: { type: 'integer' },
                        color: { type: 'string' },
                        icon: { type: 'string' },
                        is_personal: { type: 'boolean' },
                        is_archived: { type: 'boolean' },
                        created_at: { type: 'string', format: 'date-time' }
                    }
                },
                Material: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        course_id: { type: 'integer' },
                        user_id: { type: 'integer' },
                        original_filename: { type: 'string' },
                        stored_filename: { type: 'string' },
                        file_path: { type: 'string' },
                        file_size: { type: 'integer' },
                        mime_type: { type: 'string' },
                        file_hash: { type: 'string' },
                        title: { type: 'string' },
                        description: { type: 'string' },
                        status: { type: 'string', enum: ['uploading', 'processing', 'ready', 'failed', 'archived'] },
                        created_at: { type: 'string', format: 'date-time' }
                    }
                },
                Topic: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        course_id: { type: 'integer' },
                        parent_id: { type: 'integer' },
                        material_id: { type: 'integer' },
                        title: { type: 'string' },
                        description: { type: 'string' },
                        learning_objectives: { type: 'array', items: { type: 'string' } },
                        sort_order: { type: 'integer' },
                        is_subtopic: { type: 'boolean' },
                        is_ai_generated: { type: 'boolean' },
                        is_approved: { type: 'boolean' }
                    }
                },
                Lesson: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        topic_id: { type: 'integer' },
                        course_id: { type: 'integer' },
                        user_id: { type: 'integer' },
                        title: { type: 'string' },
                        content: { type: 'string' },
                        teaching_mode: { type: 'string', enum: ['strict', 'enhanced'] },
                        learning_objectives: { type: 'array', items: { type: 'string' } },
                        key_points: { type: 'array', items: { type: 'string' } },
                        worked_examples: { type: 'array', items: { type: 'object' } },
                        common_mistakes: { type: 'array', items: { type: 'string' } },
                        diagrams: { type: 'array', items: { type: 'object' } },
                        source_references: { type: 'array', items: { type: 'object' } },
                        word_count: { type: 'integer' },
                        reading_time_minutes: { type: 'integer' },
                        version: { type: 'integer' },
                        is_published: { type: 'boolean' }
                    }
                },
                Question: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        bank_id: { type: 'integer' },
                        topic_id: { type: 'integer' },
                        type: { type: 'string', enum: ['mcq', 'true_false', 'short_answer', 'fill_blank', 'essay'] },
                        stem: { type: 'string' },
                        options: { type: 'array', items: { type: 'object' } },
                        correct_answer: { type: 'string' },
                        explanation: { type: 'string' },
                        difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
                        tags: { type: 'array', items: { type: 'string' } },
                        is_ai_generated: { type: 'boolean' }
                    }
                },
                Quiz: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        user_id: { type: 'integer' },
                        course_id: { type: 'integer' },
                        topic_id: { type: 'integer' },
                        bank_id: { type: 'integer' },
                        title: { type: 'string' },
                        description: { type: 'string' },
                        type: { type: 'string', enum: ['practice', 'cbt', 'exam', 'challenge'] },
                        settings: { type: 'object' },
                        question_ids: { type: 'array', items: { type: 'integer' } },
                        total_questions: { type: 'integer' },
                        max_score: { type: 'integer' },
                        passing_score: { type: 'integer' },
                        time_limit_seconds: { type: 'integer' }
                    }
                },
                QuizAttempt: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        quiz_id: { type: 'integer' },
                        user_id: { type: 'integer' },
                        status: { type: 'string', enum: ['in_progress', 'submitted', 'auto_submitted', 'abandoned'] },
                        started_at: { type: 'string', format: 'date-time' },
                        submitted_at: { type: 'string', format: 'date-time' },
                        time_spent_seconds: { type: 'integer' },
                        score: { type: 'integer' },
                        max_score: { type: 'integer' },
                        percentage: { type: 'number' },
                        passed: { type: 'boolean' },
                        answers: { type: 'object' }
                    }
                },
                Flashcard: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        deck_id: { type: 'integer' },
                        user_id: { type: 'integer' },
                        topic_id: { type: 'integer' },
                        front: { type: 'string' },
                        back: { type: 'string' },
                        hint: { type: 'string' },
                        difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
                        tags: { type: 'array', items: { type: 'string' } },
                        is_ai_generated: { type: 'boolean' },
                        ease_factor: { type: 'number' },
                        interval_days: { type: 'integer' },
                        next_review_at: { type: 'string', format: 'date-time' }
                    }
                },
                FlashcardDeck: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        user_id: { type: 'integer' },
                        course_id: { type: 'integer' },
                        topic_id: { type: 'integer' },
                        name: { type: 'string' },
                        description: { type: 'string' },
                        source_type: { type: 'string', enum: ['manual', 'ai_generated', 'imported'] },
                        source_material_id: { type: 'integer' },
                        card_count: { type: 'integer' },
                        is_public: { type: 'boolean' }
                    }
                },
                FeedPost: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        user_id: { type: 'integer' },
                        course_id: { type: 'integer' },
                        content: { type: 'string' },
                        media: { type: 'array', items: { type: 'object' } },
                        is_pinned: { type: 'boolean' },
                        visibility: { type: 'string', enum: ['public', 'followers', 'course', 'private'] },
                        stats: { type: 'object' }
                    }
                },
                Conversation: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        type: { type: 'string', enum: ['direct', 'group'] },
                        name: { type: 'string' },
                        creator_id: { type: 'integer' },
                        last_message_at: { type: 'string', format: 'date-time' }
                    }
                },
                Message: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        conversation_id: { type: 'integer' },
                        sender_id: { type: 'integer' },
                        kind: { type: 'string', enum: ['text', 'image', 'video', 'audio', 'file', 'location', 'contact', 'sticker', 'system'] },
                        content: { type: 'string' },
                        media: { type: 'object' },
                        is_edited: { type: 'boolean' },
                        sent_at: { type: 'string', format: 'date-time' }
                    }
                },
                QuizAttempt: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        quiz_id: { type: 'integer' },
                        user_id: { type: 'integer' },
                        status: { type: 'string' },
                        score: { type: 'integer' },
                        max_score: { type: 'integer' },
                        percentage: { type: 'number' },
                        passed: { type: 'boolean' }
                    }
                },
                FlashcardReview: {
                    type: 'object',
                    properties: {
                        flashcard_id: { type: 'integer' },
                        rating: { type: 'integer', minimum: 0, maximum: 3 }
                    }
                },
                Error: {
                    type: 'object',
                    properties: {
                        success: { type: 'boolean', example: false },
                        error: { type: 'string' },
                        message: { type: 'string' }
                    }
                },
                Success: {
                    type: 'object',
                    properties: {
                        success: { type: 'boolean', example: true }
                    }
                },
                PaginatedResponse: {
                    type: 'object',
                    properties: {
                        data: { type: 'array', items: { type: 'object' } },
                        pagination: {
                            type: 'object',
                            properties: {
                                page: { type: 'integer' },
                                limit: { type: 'integer' },
                                total: { type: 'integer' },
                                totalPages: { type: 'integer' }
                            }
                        }
                    }
                }
            }
        },
        security: [
            { sessionAuth: [] }
        ],
        tags: [
            { name: 'Authentication', description: 'User authentication and registration' },
            { name: 'Courses', description: 'Course management' },
            { name: 'Materials', description: 'Study materials upload and processing' },
            { name: 'Topics', description: 'Topic and subtopic management' },
            { name: 'Lessons', description: 'AI-generated lessons' },
            { name: 'Questions', description: 'Question banks and questions' },
            { name: 'Quizzes', description: 'Quiz and CBT management' },
            { name: 'Flashcards', description: 'Flashcard decks and spaced repetition' },
            { name: 'Academic', description: 'Academic intelligence and study plans' },
            { name: 'Exam Preparation', description: 'Exam preparation plans and revision' },
            { name: 'Feed', description: 'Social feed posts and interactions' },
            { name: 'Forums', description: 'Forum discussions' },
            { name: 'Messages', description: 'Direct and group messaging' },
            { name: 'Calls', description: 'Voice and video calls' },
            { name: 'Notifications', description: 'Notifications and preferences' },
            { name: 'Scanner', description: 'Question paper scanning' },
            { name: 'Library', description: 'Personal academic library' },
            { name: 'Settings', description: 'User settings and preferences' },
            { name: 'Admin', description: 'Administrative endpoints' },
            { name: 'XP & Rewards', description: 'XP missions, leaderboards, and rewards' },
            { name: 'Admin - Universities', description: 'University management' },
            { name: 'Admin - Roles', description: 'Roles and permissions management' },
            { name: 'Admin - Users', description: 'User role assignments' }
        ]
    },
    apis: ['./src/routes/*.js', './app.js']
};

const swaggerSpec = swaggerJSDoc(options);

// Write OpenAPI spec to file
fs.writeFileSync(
    path.join(__dirname, '../docs/openapi.json'),
    JSON.stringify(swaggerSpec, null, 2)
);

console.log('OpenAPI spec generated at docs/openapi.json');

// Also generate HTML documentation
const html = `
<!DOCTYPE html>
<html>
<head>
    <title>Prepium API Documentation</title>
    <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.9.0/swagger-ui.css">
    <style>
        body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
        .header { background: #1a1a2e; color: white; padding: 1rem 2rem; display: flex; justify-content: space-between; align-items: center; }
        .header h1 { margin: 0; font-size: 1.5rem; }
        .version { background: #2563eb; color: white; padding: 0.25rem 1rem; border-radius: 0.5rem; font-size: 0.875rem; }
        #swagger-ui { max-width: 1200px; margin: 0 auto; padding: 2rem; }
    </style>
</head>
<body>
    <div class="header">
        <h1>Prepium API Documentation</h1>
        <span class="version">v1.0.0</span>
    </div>
    <div id="swagger-ui"></div>
    <script src="https://unpkg.com/swagger-ui-dist@5.9.0/swagger-ui-bundle.js"></script>
    <script>
        window.onload = function() {
            SwaggerUIBundle({
                url: './openapi.json',
                dom_id: '#swagger-ui',
                deepLinking: true,
                presets: [SwaggerUIBundle.presets.apis],
                layout: 'BaseLayout',
                tryItOutEnabled: true
            });
        };
    </script>
</body>
</html>
`;

fs.writeFileSync(path.join(__dirname, '../docs/index.html'), html);
console.log('HTML documentation generated at docs/index.html');

console.log('\nDocumentation generation complete!');
console.log('- OpenAPI spec: docs/openapi.json');
console.log('- HTML docs: docs/index.html');
console.log('\nTo serve docs locally: npx serve docs');