# PREPIUM --- COMPLETE REDESIGN & DEVELOPMENT SPECIFICATION

**Document type:** Product requirements, UX/UI redesign, architecture
and implementation blueprint\
**Product:** Prepium --- AI-powered student academic and social
ecosystem\
**Status:** Master specification for full-platform redesign and rebuild\
**Primary interface:** Responsive web application / installable PWA\
**Primary audience:** University and tertiary-level students, initially
in Nigeria\
**Core principle:** One connected student ecosystem, not a collection of
disconnected applications.

------------------------------------------------------------------------

## 1. Executive Summary 🔴 Planned

Prepium is to be redesigned and rebuilt as a completely free,
mobile-first, AI-powered student platform. It should bring academic
learning, course organisation, examination preparation, CGPA tracking,
personal planning, student community, opportunities, personal finance
and student rewards into one coherent experience.

The redesign is a complete restructuring of the existing product---not a
cosmetic facelift. The interface, navigation, user journeys, data
relationships, backend services, real-time communication, administrative
tools and deployment approach must be reviewed and rebuilt as one
coordinated project.

The experience must be:

-   **Integrated:** one account, one student profile, one academic
    identity and shared data across modules.
-   **Mobile-first:** polished and fully usable on small Android phones,
    tablets and desktop screens.
-   **AI-native:** AI should understand the student's courses, uploaded
    materials, learning history and relevant context.
-   **Free for students:** no Premium subscription, paywall, referral
    programme or referral commission system.
-   **Reliable:** core academic tools should remain useful on weak
    connections; saved learning content should be available offline
    where practical.
-   **Accessible:** readable typography, clear contrast, keyboard
    support, reduced-motion options and low-data behaviour.
-   **Maintainable:** existing EJS, CSS, Node.js and Express foundations
    should be respected and improved rather than replaced with an
    unrelated frontend framework.

The product should feel modern and premium without becoming visually
noisy. Use a clear application shell, a Home dashboard with an
application-menu tray, consistent navigation, shared design tokens and
connected workflows.

------------------------------------------------------------------------

## 2. Product Vision and Outcomes 🔴 Planned

### 2.1 Vision

Make Prepium the everyday digital companion for students: a place to
learn, organise academic life, prepare for examinations, connect with
other students, discover opportunities and manage selected parts of
student life.

### 2.2 Product outcomes

1.  A student can create a course even if it is not listed on their
    official timetable.
2.  A student can upload lecture materials and have AI extract an
    editable topic/subtopic outline.
3.  A student can open a subtopic, receive a detailed lesson, ask
    follow-up questions, practise questions and revise with flashcards
    without leaving that course workspace.
4.  Quiz attempts, lesson activity and flashcard review history are
    retained and connected to the relevant course/topic.
5.  Students can manage courses, semester results, timetables, reading
    plans, tasks and deadlines in connected academic areas.
6.  Students can communicate and collaborate through a unified Community
    experience.
7.  Students can receive useful notifications, including alerts when a
    new device signs into their account.
8.  Students can earn XSP points through transparent, verified
    activities, with cash withdrawal visibly marked as coming soon until
    formally launched.
9.  Students can use downloaded learning materials when offline and
    synchronise eligible activity when connectivity returns.
10. Administrators can manage schools, AI providers, platform content,
    moderation, XSP rules, notifications and system configuration from a
    secure dashboard.

### 2.3 Product principles

-   Do not create a separate application when a feature belongs
    naturally inside an existing module.
-   Do not duplicate the same capability under different names.
-   Keep the student's current course/topic context when moving between
    learning tools.
-   Never present AI-generated academic content as an exact quotation
    from a lecturer's material unless it is actually sourced from that
    material.
-   Keep students in control of their uploaded materials, generated
    content, privacy and account sessions.
-   AI may recommend learning activities and missions, but deterministic
    backend rules must control points, eligibility and financial
    calculations.
-   Do not promise background calling or push delivery beyond what the
    browser, operating system and permissions can reliably support.

------------------------------------------------------------------------

## 3. Existing System and Technical Baseline 🔴 Planned

The previously described application uses a Node.js and Express backend,
EJS templates, CSS, PostgreSQL hosted through Neon Serverless, and a
Vercel deployment. Existing integrations have included Google Gemini and
other AI providers such as Groq, Cerebras, OpenRouter and Mistral, plus
Paystack, Nodemailer, PDFKit and Socket.IO.

This is a planning baseline, not a completed code audit. Before changing
production code, inspect the current repository, database schema,
routes, middleware, EJS templates, assets, environment variables,
scheduled jobs, deployment settings and all existing feature flows.

### 3.1 Preserve and improve the existing stack

-   **Backend:** Node.js + Express.
-   **Rendering:** EJS server-rendered pages and reusable EJS
    partials/layouts.
-   **Styling:** CSS, preferably organised into design tokens, component
    styles and page/module styles.
-   **Client-side behaviour:** vanilla JavaScript modules unless an
    existing dependency is demonstrably useful.
-   **Database:** PostgreSQL / Neon.
-   **AI:** provider abstraction layer supporting existing and future
    providers.
-   **Realtime:** Socket.IO or a compatible persistent realtime service,
    hosted where long-lived connections are supported.
-   **PWA:** web app manifest, service worker, installability, offline
    cache and push support where available.
-   **Deployment:** retain the current Vercel deployment if appropriate
    for the web application, but move persistent realtime functions and
    scheduled/background work to suitable services.

Do not migrate to React, Next.js, Vue or another framework simply for
fashion. EJS and CSS can deliver the intended responsive, polished
experience. If a small client-side library is required for a specific
feature, justify it and keep the overall architecture consistent.

### 3.2 Audit before migration

Create an inventory of:

-   Existing routes and route handlers.
-   EJS templates and shared partials.
-   CSS files, JavaScript files and frontend dependencies.
-   Authentication, password reset and session handling.
-   Database tables, relationships, indexes and migrations.
-   Existing user, school, course, quiz, chat, call, notification and
    admin records.
-   AI provider configuration and current usage patterns.
-   Paystack-related code, premium access checks, coupons and referral
    logic.
-   Socket.IO, WebRTC signalling and TURN configuration.
-   Vercel-specific branches and disabled background jobs.
-   Existing admin roles and permissions.
-   Existing PWA and service-worker behaviour.
-   Dead, duplicated, orphaned or inaccessible flows.

Produce a migration map before deleting or renaming anything. Preserve
useful existing student records and provide reversible migrations and
backups.

------------------------------------------------------------------------

## 4. Information Architecture and Main Navigation 🔴 Planned

The platform must have a consistent application shell. Navigation labels
may be adjusted during design, but the following product structure is
the target.

### 4.1 Primary navigation

1.  **Home**
2.  **AI Tutor**
3.  **CGPA Tracker**
4.  **Planner**
5.  **Community**
6.  **XSP**
7.  **More**

On desktop, use a collapsible sidebar or compact navigation rail with a
clear active state. On mobile, use a restrained bottom navigation for
the most frequently used destinations and a prominent application-menu
tray for the full set of modules. Avoid cramming every destination into
the bottom bar.

### 4.2 Home dashboard

Home is the student's personalised starting point.

Recommended dashboard sections:

-   Welcome header and student identity.
-   Quick overview of today's academic commitments.
-   Application-menu tray with clear icons and labels.
-   Upcoming classes, tasks and deadlines.
-   Continue learning card showing the last active course/topic.
-   Recent AI Tutor activity.
-   Daily XSP missions and points summary.
-   Smart notification preview.
-   Recent Community activity or status preview, with full social
    functionality remaining inside Community.
-   Quick actions: add course, upload material, add task, record
    expense, open CGPA tracker.

Dashboard cards must be configurable or intelligently prioritised. Do
not display empty widgets as if the student has data. Provide useful
first-use empty states.

### 4.3 More

More contains secondary destinations and account-level functions:

-   Opportunities Centre.
-   Connect (official student links and communities).
-   Student Profile.
-   Personal Library / saved items.
-   Budget and Expenses.
-   Settings and Device Management.
-   Help and Support.
-   Privacy, terms and account controls.

These are destinations within the same application shell, not separately
branded mini-apps.

------------------------------------------------------------------------

## 5. AI Tutor --- Unified Academic Workspace 🔴 Planned

AI Tutor is the central academic product. Courses, materials, lessons,
quizzes, CBT practice, flashcards and learning history must be
connected.

### 5.1 Course management

Students can:

-   Create a course manually.
-   Add course code, course title, credit unit (optional), lecturer
    (optional), school, department and semester details.
-   Add courses that do not appear on their timetable.
-   Edit, archive, restore or delete a course, with confirmation and
    data-retention rules.
-   Organise courses by academic session or semester, while allowing
    independent/personal courses.
-   Set course colour/icon for recognition.
-   Search and filter courses.
-   Pin favourite or current courses.

Do not require a timetable entry before a course can be created.
Timetable and course records may be linked, but neither should depend on
the other.

### 5.2 Course workspace

Each course should open into a consistent workspace with areas such as:

-   Overview.
-   Materials.
-   Topics and Subtopics.
-   Learn / AI Tutor.
-   Quizzes and CBT.
-   Flashcards.
-   History.

These are tabs or sections inside the course context, not separate
applications. Keep the current course and selected topic visible while
the student moves between tools.

### 5.3 Materials and uploads

Support practical academic formats, subject to secure file validation:

-   PDF.
-   DOC and DOCX.
-   PPT and PPTX where extraction is supported.
-   TXT and supported image formats.
-   Scanned documents through OCR where available.

Requirements:

-   Upload one or multiple documents to a course.
-   Show upload progress, processing state, success and failure.
-   Retain file name, size, type, upload date and processing status.
-   Allow rename, replace, download, archive and delete.
-   Associate each document with one or more topics when appropriate.
-   Detect likely duplicate uploads and ask whether to keep or replace
    them.
-   Apply file-size limits, MIME validation, malware scanning where
    available and private storage permissions.
-   Never expose private file URLs publicly.

### 5.4 AI document analysis and topic extraction

After upload, Prepium should:

1.  Extract text and document structure.
2.  Identify headings, topics and subtopics.
3.  Preserve the original ordering where it is clear.
4.  Identify formulas, definitions, examples, tables and diagram
    references.
5.  Generate a proposed course outline.
6.  Show the outline for student review before treating it as final.
7.  Allow the student to add, edit, reorder, merge or delete topics and
    subtopics.
8.  Retain source references so generated lessons can indicate which
    document/pages informed them.

If extraction is uncertain, mark the relevant section for review rather
than inventing content. For image-only scans, show OCR confidence or a
warning when the source is unclear.

### 5.5 Topic and subtopic lessons

When a student opens a topic or subtopic, generate a structured lesson
containing, when relevant:

-   Topic title and learning objectives.
-   Definitions and explanations.
-   Step-by-step breakdowns.
-   Equations and symbol explanations.
-   Worked examples.
-   Relevant diagrams, labelled illustrations, tables or flow diagrams.
-   Common mistakes and misconceptions.
-   Short recap / key points.
-   Suggested questions for self-checking.
-   Links to the source material and page references where available.

The primary teaching experience is written explanation and visual
learning. Video is not required as a core lesson format.

The student can ask follow-up questions within the lesson. The assistant
should retain the course, topic, selected source and lesson context.

### 5.6 Teaching modes

Provide two clear source modes:

**Strictly From My Materials** - Use the student's uploaded course
materials as the primary and constrained source. - Preserve lecturer
terminology, definitions, notation and topic order where possible. - If
the source does not contain an answer, say so rather than silently
inventing one. - Clearly label any unavoidable inference.

**Enhanced Learning** - Use uploaded material as the foundation. - Add
clearer explanations, worked examples and relevant supporting
knowledge. - Distinguish source-derived content from supplementary
explanation. - Do not drift excessively beyond the course scope.

Let students change modes at course or lesson level.

### 5.7 Unified quiz generator

There must be one quiz-generation workflow, not multiple competing quiz
generators.

Students can generate a quiz from:

-   A whole course.
-   A topic.
-   A subtopic.
-   Selected uploaded materials.
-   A specific past-question document.

Controls:

-   Number of questions.
-   Difficulty.
-   Question type (MCQ, true/false, short answer and other supported
    types).
-   Time limit, if desired.
-   Explanations on/off during practice.
-   Randomisation.
-   Topic coverage.

After completion, show score, correct and incorrect answers,
explanations, time used and areas needing revision.

### 5.8 CBT and practice

CBT should use the same question engine and history system as the
unified quiz generator. It can provide a more examination-like
interface:

-   One question at a time or a configurable question list.
-   Question navigation.
-   Answered/unanswered indicators.
-   Timer.
-   Submit confirmation.
-   Auto-submit when time expires, where appropriate.
-   Review answers and explanations after submission, subject to test
    settings.

Do not maintain separate duplicated question banks or quiz histories
when one shared model can serve both practice and CBT modes.

### 5.9 Quiz and practice history

Save:

-   Course, topic and subtopic.
-   Quiz/CBT source.
-   Questions and answer options as presented.
-   Student responses.
-   Correct answers and explanations.
-   Score and percentage.
-   Duration.
-   Attempt date.
-   Difficulty and settings.
-   AI-generated or uploaded-source origin.

Students can revisit attempts, review mistakes, retry and compare
performance. Preserve historical attempt data if the source quiz is
later edited or removed.

### 5.10 Flashcards

Flashcards are part of the course workspace.

Students can:

-   Generate cards from a course, topic, subtopic or uploaded material.
-   Create cards manually.
-   Edit, archive and delete their own cards.
-   Group cards by course and topic.
-   Review cards in a simple reveal-and-rate flow.
-   Mark cards as known, difficult or needing review.
-   Receive spaced-repetition reminders.
-   See review history and due cards.

Flashcard history and review scheduling must be persistent and
user-specific.

### 5.11 AI Question Paper Scanner

Add a question-paper workflow inside AI Tutor:

-   Upload a past-question PDF or image.
-   Extract questions and options.
-   Allow the student to review and correct OCR output.
-   Tag questions to course topics.
-   Identify exact or near-duplicate questions across uploaded papers.
-   Generate similar practice questions.
-   Convert reviewed questions into CBT or quiz attempts.
-   Retain the original document and provenance.

Do not claim that a question has appeared repeatedly unless the stored
documents actually support that conclusion.

### 5.12 Personal academic library

A searchable library of the student's saved:

-   Uploaded materials.
-   AI lessons.
-   Important explanations.
-   Diagrams.
-   Flashcards.
-   Quiz attempts.
-   Bookmarked academic content.

The library is a cross-course search and retrieval capability, not a
replacement for course workspaces. Respect ownership and sharing
permissions.

### 5.13 Continue learning and learning history

Record the last active course, topic, lesson position and relevant study
activity. Let students continue from where they stopped.

Learning history should be accessible inside AI Tutor and course
workspaces. It should not become a separate top-level Academic Progress
application.

------------------------------------------------------------------------

## 6. Academic Intelligence and Examination Preparation 🔴 Planned

### 6.1 Personal Academic Intelligence

Create an intelligent academic adviser that analyses available student
activity and offers useful recommendations.

It may consider:

-   Course/topic quiz performance.
-   Repeated mistakes.
-   Learning activity and revision frequency.
-   Upcoming examination dates.
-   Student-entered study availability.
-   Course priorities and academic workload.

It can identify weak topics, suggest revision priorities, show
improvement trends and recommend next actions.

Rules:

-   Explain why a recommendation was made.
-   Show the data/time period used.
-   Allow students to dismiss or correct recommendations.
-   Do not invent academic results.
-   Do not claim to predict a final grade with certainty.
-   Do not treat lack of activity as proof that a student does not
    understand a topic.

### 6.2 Smart Examination Preparation

When a student adds an examination date to Planner, offer to create a
revision plan.

Inputs can include:

-   Course and examination date.
-   Topics/subtopics to cover.
-   Available study days and preferred study duration.
-   Student's weak areas and quiz history.
-   Existing tasks and timetable commitments.

The generated plan should distribute revision activities across the
available time, avoid obvious timetable conflicts, and adapt when tasks
are completed or dates change.

Students must be able to edit, pause, regenerate or dismiss the plan.
All generated sessions should be saved as Planner items and linked to
their course/topic.

------------------------------------------------------------------------

## 7. CGPA Tracker 🔴 Planned

CGPA Tracker contains semester management. There must not be a separate
Semester Manager application.

Features:

-   Academic sessions and semesters.
-   Add/edit/archive semesters.
-   Register courses and credit units.
-   Enter grades using configurable grading scales.
-   Calculate semester GPA and cumulative GPA.
-   Support different institutional grading systems.
-   What-if grade calculations.
-   Compare possible grade outcomes.
-   AI-assisted explanation of calculations and academic scenarios.
-   Transcript-style summary or PDF export, if retained.

Important rules:

-   Let students choose or configure their institution's grading scale.
-   Do not assume every university uses the same scale.
-   Clearly distinguish actual recorded grades from hypothetical what-if
    values.
-   Never silently alter a student's entered result.
-   Explain calculation methods and rounding.
-   Semester records and course records should link where appropriate,
    but manually created learning courses must not require a CGPA
    registration.

------------------------------------------------------------------------

## 8. Planner 🔴 Planned

Planner combines timetable, reading plan, tasks, deadlines and calendar
views.

### 8.1 Timetable

-   Add, edit and delete class events.
-   Set course, venue, lecturer, day, start/end time and recurrence.
-   Manual entry and AI-assisted extraction from uploaded timetable
    images/documents.
-   Confirm extracted entries before saving.
-   Weekly and daily views.
-   Detect overlapping classes and show warnings.
-   Link a timetable entry to a course where relevant.

### 8.2 Reading Plan

-   Create reading sessions for a course/topic.
-   Set target date, time and duration.
-   Track completion.
-   Link reading sessions to AI Tutor topics.
-   Allow manual plans and AI-generated plans.
-   Adjust plans when a student misses a session.

### 8.3 Tasks and Deadlines

-   Assignments, tests, projects, reading tasks, registration dates and
    personal reminders.
-   Due date/time, priority, course association, notes and completion
    status.
-   Recurring tasks where relevant.
-   Reminder preferences.
-   Overdue and completed views.
-   Attachments and relevant links.

### 8.4 Calendar view

The calendar is a view of the same Planner data, not a separate
application.

Provide day, week and month views. Timetable events, reading sessions,
tasks, deadlines and examination dates can be visually distinguished
while remaining linked to their underlying records.

------------------------------------------------------------------------

## 9. Community 🔴 Planned

Community is the single social area with four principal sections:

1.  Main Feed.
2.  Status.
3.  Forums.
4.  Messages.

Do not create separate Friends, Groups, Study Spaces, Shared Resources,
Campus Noticeboard or Call History applications.

### 9.1 Main Feed

-   Text and media posts.
-   Likes/reactions, comments and replies.
-   Share/repost if included in final scope.
-   Save/bookmark.
-   Report content.
-   Delete/edit own content within defined rules.
-   User profile and school/department identity display.
-   Feed filtering and pagination.
-   Moderation and content visibility controls.

### 9.2 Status

-   Text, image and video status where supported.
-   24-hour expiry.
-   Captions and reactions/replies.
-   Viewer list for the status owner.
-   Privacy/audience controls.
-   Mute/hide controls.
-   Delete own status.
-   Report status.

### 9.3 Forums

Forums are persistent topic-based discussion spaces, not private group
chats.

Structure may include:

-   General Prepium Forum.
-   University/school forums.
-   Faculty forums if needed.
-   Department forums.
-   Course/topic discussions.

Each forum should support posts, replies, reactions, search, tags,
pinned discussions, moderation and reporting.

Display useful academic identity such as **Name · Department · School**,
subject to the student's privacy settings.

Students may ask anonymous questions where forum settings permit it.
Moderators should still have appropriate abuse-prevention and
accountability tools.

Forums must support multi-university participation. A student should be
able to discover discussions for the same course or topic at another
institution where access rules allow.

### 9.4 Messages

-   Direct messages.
-   Group conversations within Messages.
-   Text, image, file and voice-note attachments.
-   Replies and reactions.
-   Typing indicators.
-   Sent, delivered and read states where supported.
-   Online/offline/busy presence.
-   Message search.
-   Mute, block and report.
-   Conversation-level privacy and attachment controls.

Group conversations are message threads among selected people. They are
not a separate Groups application and are not the same thing as
persistent forums.

### 9.5 Voice and video calls

Calls are initiated inside message conversations. Call history appears
inside the relevant conversation, not in a standalone Call History
module. A unified call log is also accessible from the conversation header.

**Core call experience (must work reliably):**

-   **Instant connection** — outgoing calls ring remote party within <2s; incoming calls display full-screen immediately when app is open/foreground
-   **Video shows the person's face** — remote video renders at native resolution; local preview visible before and during call
-   **Real-time, low-latency** — WebRTC peer-to-peer with TURN fallback; target <300ms round-trip
-   **Incoming call screen** with caller identity, photo, and accept/decline
-   **Accept / decline** with haptic/vibration on mobile
-   **Call history** — outgoing, incoming, missed, declined with timestamps and duration; tap to redial or message
-   **Camera & microphone toggles** — instant mute/unmute, camera off/on
-   **Front/rear camera switch** — single tap, no freeze
-   **Speaker selection** — earpiece, speakerphone, Bluetooth
-   **Call duration timer** — visible throughout call
-   **Minimise & return** — picture-in-picture or banner to return to app mid-call
-   **End-call control** — prominent, single tap
-   **Reconnection handling** — auto-reconnect on network change with visual indicator
-   **Permission & device-error states** — clear guidance if camera/mic blocked
-   **Call records** stored in originating conversation with sync across devices

**Technical requirements:**

-   WebRTC for media (VP8/VP9/H.264, Opus)
-   Proper STUN/TURN infrastructure (coturn or managed) with geo-distributed relays
-   Persistent signalling/presence service (Socket.IO on dedicated Node service, not Vercel)
-   ICE candidate gathering on call initiation (not on answer) for fastest connect
-   Pre-warm media pipeline when chat opens with call-enabled contact
-   Reconnect and network-change handling (ICE restart)
-   Secure call authorisation (signed tokens, per-call credentials)
-   Rate limits and abuse protection (max concurrent, duration caps)
-   Device and browser compatibility testing (Chrome, Firefox, Safari, WebView, PWA)
-   **Background incoming calls** — push notification + VoIP push where OS supports; graceful fallback to missed call when not possible

**Deployment warning:** Vercel serverless functions are not a suitable
home for persistent Socket.IO connections or reliable long-running
WebRTC signalling. Keep the EJS/Express web application on the existing
hosting approach if appropriate, but deploy realtime signalling and
background processing to a persistent service or managed realtime
provider. Incoming calls while a browser/PWA is fully closed depend on
operating-system and browser support, notification permissions and
platform restrictions; do not promise guaranteed ringing in every
situation.

------------------------------------------------------------------------

## 10. XSP --- Student Points and Rewards 🔴 Planned

XSP is the student engagement and rewards system. Keep the name XSP
until the product owner confirms its full meaning.

### 10.1 Student experience

-   Daily AI-suggested missions/goals.
-   Goals refresh daily according to configured rules.
-   Examples may include completing a reading session, finishing a quiz
    or participating constructively in academic activity.
-   Points awarded for verified eligible activities.
-   Points balance and transaction history.
-   Leaderboards.
-   Daily, weekly, monthly and all-time leaderboard periods.
-   School and department filters where appropriate.
-   Clear mission completion status and reward explanation.

### 10.2 Financial readiness and withdrawal

-   Students can enter bank details now if required for future payout
    readiness.
-   Withdrawal action must be visible but disabled.
-   Show **Coming Soon** and clearly state that withdrawals are not yet
    available.
-   Do not imply that a student can withdraw money before the feature is
    launched.
-   Bank details must be encrypted or otherwise protected, masked in the
    interface and accessible only to authorised roles/services.
-   Provide a clear consent and privacy explanation before collecting
    bank details.

### 10.3 Admin controls

Administrators can configure:

-   Point values per eligible activity.
-   Daily limits and maximum points.
-   Mission categories and difficulty.
-   Eligibility and exclusions.
-   Multipliers and campaign rules.
-   School access.
-   Anti-abuse thresholds.
-   XSP-to-naira conversion rate.
-   Reward terms and launch status.

### 10.4 Integrity and ledger rules

-   AI may suggest missions; it must not independently decide cash
    values or award points without verified backend events.
-   Record every award, reversal, adjustment and expiry in an auditable
    ledger.
-   Prevent duplicate awards for the same event.
-   Exclude cancelled, failed or otherwise ineligible activities.
-   Separate promotional points from any future cash-withdrawable
    balance.
-   Store the applicable conversion rate and rule version with each
    relevant transaction.
-   Provide administrators with audit trails and reason codes.
-   Add fraud detection for automation, repeated event submissions and
    suspicious activity.
-   Before enabling withdrawals, publish clear terms, eligibility,
    verification, payout procedures and dispute handling.

------------------------------------------------------------------------

## 11. Smart Notification Centre and Account Security 🔴 Planned

### 11.1 Notification Centre

One notification centre for:

-   Academic reminders.
-   Tasks and deadlines.
-   Timetable reminders.
-   Messages and replies.
-   Mentions and forum activity.
-   Status reactions.
-   Incoming/missed calls where supported.
-   XSP missions and rewards.
-   Opportunities.
-   System announcements.
-   Account-security events.

Features:

-   Read/unread state.
-   Mark all as read.
-   Group related notifications.
-   Priority categories.
-   Notification history.
-   User preferences by category and channel.
-   Quiet hours / Do Not Disturb.
-   Push notifications where supported and permitted.
-   Email notifications for selected important events.
-   Context-aware suppression: for example, do not continue reminding a
    student about a completed task.

### 11.2 New-device login alerts

When an account is accessed from a new device, notify the account owner.

Recommended alert details:

-   New sign-in detected.
-   Approximate location if reliably available; label it approximate.
-   Device/browser information.
-   Date and time.
-   A way to review active sessions.

Use in-app notification and push/email where configured. Do not expose
exact sensitive location data unnecessarily.

### 11.3 Device management

Under Settings → Security / Devices:

-   List active sessions/devices.
-   Show device type, browser, approximate location and last active
    time.
-   Sign out an individual device.
-   Sign out all other devices.
-   Review recent security activity.
-   Revoke session tokens server-side.
-   Require re-authentication for sensitive actions where appropriate.

Removing a device revokes its access session. It must not delete the
student's account, courses, messages or learning data.

------------------------------------------------------------------------

## 12. Opportunities Centre and Website Integration 🔴 Planned

Keep the Opportunities Centre. The product owner wants opportunities
published on their own website to appear inside Prepium.

### 12.1 Recommended integration

If the source website is WordPress, use a dedicated read-only WordPress
REST API endpoint or an authenticated integration plugin.

Flow:

1.  An administrator publishes or updates an opportunity on the source
    website.
2.  The website exposes approved published records through the API.
3.  Prepium fetches and caches the records.
4.  Prepium displays opportunity cards and filters.
5.  Students open the details and follow the official application link
    or source page.
6.  Updates, expiry and deletions are reflected after the next
    synchronisation.

Do not embed the whole website in an iframe or maintain a second
manually edited copy.

### 12.2 Suggested opportunity fields

-   External source ID.
-   Title.
-   Summary and full description.
-   Category.
-   Eligibility.
-   Institution/country/region relevance.
-   Deadline and timezone.
-   Application URL.
-   Source URL.
-   Featured image.
-   Published date.
-   Last updated date.
-   Publication status.
-   Expiry status.

Use authenticated read-only access, input validation, cache expiry and
safe rendering. Confirm the exact website URL, platform and API
ownership before implementation.

------------------------------------------------------------------------

## 13. Connect 🔴 Planned

Connect is an admin-managed directory of official student communities
and platform links.

Administrators can create, edit, enable, disable and delete entries such
as:

-   Official Prepium WhatsApp community.
-   Telegram channels.
-   Official social accounts.
-   School-specific student community links.
-   Help and support channels.

Each entry can have a title, description, category, icon, URL,
visibility and optional school targeting. Validate URLs and clearly
identify external links.

------------------------------------------------------------------------

## 14. Personal Academic and Student-Life Features 🔴 Planned

### 14.1 Low-Data and Offline Study Mode

This is a key requirement for students using mobile networks with
inconsistent connectivity.

Provide:

-   Download/save lesson text for offline reading.
-   Save selected course materials for offline access.
-   Cache flashcards and eligible quiz content.
-   Allow offline completion of downloaded practice where technically
    safe.
-   Queue eligible actions and synchronise when connectivity returns.
-   Show sync status and conflicts.
-   Let users manage storage and remove offline copies.
-   Data-saver mode that reduces automatic media loading and image
    quality.
-   Avoid caching private content in shared/public browser contexts.

AI generation, live calls and remote content retrieval require
connectivity. Make this clear in the UI.

Use service-worker caching carefully. Never cache authentication secrets
or sensitive account responses indiscriminately. Support logout cache
cleanup and account switching.

### 14.2 Student Budget and Expense Tracker

Add a lightweight personal finance area under More.

Features:

-   Record income/allowance.
-   Record expenses.
-   Categories such as feeding, transport, accommodation, academic
    expenses, data, subscriptions and personal.
-   Custom categories.
-   Monthly budget.
-   Savings goals.
-   Spending summaries and simple charts.
-   Search/filter transactions.
-   Export personal records.
-   Optional recurring expenses.

This is a personal record-keeping tool, not a bank account, payment
wallet or financial institution. Do not connect to bank accounts unless
a separate secure integration is deliberately approved.

------------------------------------------------------------------------

## 15. Opportunities, Student Profile and More 🔴 Planned

### 15.1 Student profile

Include appropriate academic identity:

-   Display name and profile image.
-   University/school.
-   Faculty and department.
-   Level/year where supplied.
-   Bio and interests.
-   Optional skills and career interests.
-   Privacy controls.
-   Community activity visibility settings.

Students must be able to control what is visible to other users.

### 15.2 Career profile

A lightweight career profile may be included within the student profile
or Opportunities Centre rather than becoming a large new application.

Possible fields:

-   Skills.
-   Interests.
-   Projects.
-   Achievements.
-   Certificates.
-   Volunteer experience.
-   Career interests.

A CV/resume builder can be considered as a later phase, using
student-approved information only.

------------------------------------------------------------------------

## 16. Administration Dashboard 🔴 Planned

The admin dashboard must be a separate secure management experience
using the same overall design system.

### 16.1 Admin overview

-   Total students.
-   Active users.
-   School distribution.
-   New registrations.
-   AI usage and provider health.
-   Course and quiz activity.
-   Community moderation queue.
-   Notification delivery overview.
-   XSP activity and ledger summaries.
-   System errors and service status.

### 16.2 Student and school management

-   Search and view student accounts.
-   Suspend/reactivate accounts with reason and audit record.
-   Manage school records and access.
-   Enable or lock a school.
-   Manage faculty and department lists.
-   Manage academic metadata.
-   Preserve student data when school access is locked.
-   Configure registration and verification rules.

A school lock should restrict access according to policy; it must not
silently erase records.

### 16.3 AI provider management

Support multiple AI providers, including the existing providers and
future additions.

Admin capabilities:

-   Add provider and API credentials.
-   Add supported model names.
-   Enable/disable provider.
-   Set primary and fallback providers.
-   Route tasks to suitable models.
-   Set usage limits and quotas.
-   View usage, errors, latency and estimated cost where provider data
    permits.
-   Test provider connectivity.
-   Review provider health.
-   Configure fallback behaviour.

Security:

-   Encrypt provider secrets at rest.
-   Mask secrets in the interface.
-   Never send API keys to browser JavaScript.
-   Restrict secret access to authorised server-side code.
-   Audit changes.
-   Do not require redeployment for every provider configuration change
    where secure runtime configuration is feasible.
-   Retain environment-variable configuration as a secure
    bootstrap/fallback mechanism.

Use task-aware routing for document extraction, long-form teaching, quiz
generation and short responses. Fail over carefully and avoid duplicate
expensive requests.

### 16.4 XSP management

-   Mission configuration.
-   Activity verification rules.
-   Point values and limits.
-   Conversion rate.
-   Reward eligibility.
-   Leaderboards.
-   Ledger and adjustments.
-   Fraud review.
-   Bank-detail access controls.
-   Withdrawal feature launch switch.

### 16.5 Community management

-   Feed moderation.
-   Status reports.
-   Forum management.
-   Message abuse reports.
-   User reports and blocks.
-   Content removal and appeal records.
-   Moderator permissions.
-   School/department forum configuration.

Administrators should not casually access private message contents. Any
exceptional access must be governed by explicit safety, legal and audit
policy.

### 16.6 Academic management

-   Course taxonomy and optional catalogues.
-   Academic metadata.
-   Shared/public learning content if supported.
-   Question bank moderation.
-   Quiz configuration.
-   Content quality reports.
-   AI content issue reports.

### 16.7 Opportunities and Connect management

-   Source website integration settings.
-   Synchronisation status and errors.
-   Opportunity display controls.
-   Connect directory entries.
-   External link validation.

### 16.8 Notifications management

-   System announcements.
-   Notification templates.
-   Delivery configuration.
-   Push provider settings.
-   Email templates.
-   Delivery/error logs.
-   Scheduled announcements.

### 16.9 Analytics and system management

-   Usage analytics.
-   Retention and engagement.
-   AI usage.
-   Performance metrics.
-   Error monitoring.
-   Audit logs.
-   Feature flags.
-   Data export and retention policies.
-   Backup and restore status.

### 16.10 Role-based administration

Suggested roles:

-   Super Admin.
-   Academic Admin.
-   Community Moderator.
-   Support Admin.
-   Finance/XSP Admin.
-   Read-only Analyst.

Use least-privilege permissions. Sensitive operations require audit logs
and, where appropriate, re-authentication.

------------------------------------------------------------------------

## 17. Complete UI/UX Redesign 🔴 Planned

### 17.1 Visual direction

Create a modern, polished, friendly academic technology interface. It
should feel premium and thoughtfully designed without looking crowded or
overly decorative.

Suggested visual language:

-   Clean surfaces and restrained gradients.
-   Consistent spacing and typography.
-   Rounded but not excessively pill-shaped cards.
-   Clear information hierarchy.
-   Subtle borders and shadows.
-   Strong accessible contrast.
-   Distinct active navigation state.
-   Consistent icon family.
-   Light and dark themes.
-   Responsive charts and tables.
-   Helpful empty, loading, error and success states.

The exact brand palette should be finalised during visual design and
then implemented as CSS custom properties.

### 17.2 3D and depth

Use 3D selectively to create a distinctive identity, not as a gimmick.

Appropriate uses:

-   A subtle 3D hero illustration on the landing page.
-   Small dimensional academic objects or abstract learning motifs.
-   Soft layered depth on selected dashboard highlights.
-   Lightweight animated onboarding illustrations.
-   Small depth effects on selected cards or interactive objects.

Avoid:

-   3D objects behind every card.
-   Heavy WebGL scenes on every page.
-   Excessive parallax or motion.
-   3D text that harms readability.
-   Large assets that make mobile loading slow.
-   Effects that interfere with touch targets or accessibility.

Implementation guidance:

-   Prefer CSS transforms, gradients, layered SVG illustrations and
    lightweight assets for most depth effects.
-   Use Three.js or another WebGL library only where a genuine
    interactive 3D scene adds value.
-   Lazy-load 3D assets.
-   Provide static fallbacks for low-powered devices and reduced-motion
    users.
-   Respect `prefers-reduced-motion`.
-   Do not make core navigation or information dependent on animation.
-   Target smooth performance on mid-range Android devices.

### 17.3 Responsive behaviour

Design and test at minimum:

-   Small Android phones (approximately 320--360 CSS px).
-   Common Android phones (360--430 CSS px).
-   Tablets.
-   Small laptops.
-   Standard desktop.
-   Large desktop.

Requirements:

-   No horizontal page overflow.
-   Touch-friendly controls.
-   Forms usable with mobile keyboards.
-   Tables become responsive cards or horizontally scroll only where
    justified.
-   Dialogs and menus fit small screens.
-   Bottom navigation does not cover content.
-   Safe-area insets are respected.
-   Video-call layout adapts to portrait and landscape.
-   Upload and file-preview flows work on mobile.
-   Charts remain readable.

### 17.4 EJS and CSS structure

Build reusable EJS layouts and partials rather than copying markup
across pages.

Suggested structure (adapt to the audited repository):

``` text
views/
  layouts/
    app.ejs
    auth.ejs
    admin.ejs
  partials/
    head.ejs
    sidebar.ejs
    mobile-nav.ejs
    app-tray.ejs
    topbar.ejs
    notification-panel.ejs
    footer.ejs
    flash-messages.ejs
  pages/
    home/
    ai-tutor/
    cgpa/
    planner/
    community/
    xsp/
    opportunities/
    profile/
    settings/
    budget/
    admin/

public/
  css/
    tokens.css
    base.css
    layout.css
    components.css
    utilities.css
    pages/
  js/
    app.js
    navigation.js
    notifications.js
    uploads.js
    offline.js
    modules/
  images/
  icons/
  3d/
  manifest.webmanifest
  service-worker.js
```

This is a suggested organisation, not a command to duplicate an existing
repository blindly. Adapt it after the audit.

CSS guidelines:

-   Use CSS custom properties for colours, spacing, typography, radii,
    shadows and layout.
-   Use a consistent naming convention.
-   Avoid inline styles for major layout.
-   Avoid one enormous stylesheet.
-   Keep component styles reusable.
-   Scope page-specific styles.
-   Include focus-visible states.
-   Include reduced-motion rules.
-   Keep theme switching based on CSS variables.

### 17.5 Shared application shell

Every authenticated student page should use the same:

-   Header/topbar.
-   Navigation.
-   Application tray.
-   Notification access.
-   Profile menu.
-   Responsive layout.
-   Theme.
-   Global search entry point.
-   Toast/feedback system.

The page content changes, but the application should still feel like one
product.

------------------------------------------------------------------------

## 18. Global Search 🔴 Planned

Provide a global search entry point in the app shell.

Search across items the user is authorised to access:

-   Their courses.
-   Topics and subtopics.
-   Uploaded materials.
-   Saved lessons.
-   Flashcards.
-   Quiz history.
-   Planner items.
-   Community forums/posts.
-   Opportunities.

Results should be grouped by category and link directly to the relevant
context. Respect privacy, school visibility and access permissions. Do
not expose private messages or private documents to other users through
search.

------------------------------------------------------------------------

## 19. Technical Architecture 🔴 Planned

### 19.1 Application layers

1.  **Presentation layer:** EJS layouts, partials, CSS and browser
    JavaScript.
2.  **Route/controller layer:** Express routes, validation and response
    handling.
3.  **Service layer:** business logic for AI, courses, quizzes, Planner,
    XSP, notifications and other modules.
4.  **Data-access layer:** PostgreSQL queries/repositories and
    transactions.
5.  **Integration layer:** AI providers, email, push, storage, website
    API and realtime services.
6.  **Background processing layer:** document processing, notifications,
    sync, cleanup and scheduled tasks.
7.  **Observability layer:** structured logs, metrics, error tracking
    and audit events.

Do not put business logic directly inside EJS templates or giant route
handlers.

### 19.2 Suggested backend module boundaries

``` text
src/
  config/
  middleware/
  routes/
  controllers/
  services/
    auth/
    users/
    schools/
    courses/
    materials/
    document-processing/
    ai/
    lessons/
    quizzes/
    cbt/
    flashcards/
    academic-intelligence/
    cgpa/
    planner/
    community/
    messaging/
    calling/
    notifications/
    xsp/
    opportunities/
    connect/
    budget/
    offline-sync/
    admin/
  repositories/
  validators/
  jobs/
  realtime/
  utils/
  app.js
  server.js
```

Adapt naming and boundaries to the actual codebase.

### 19.3 AI provider abstraction

Use a common internal provider interface for:

-   Text generation.
-   Structured JSON generation.
-   Document understanding where supported.
-   Embeddings/search where selected.
-   Image/diagram generation only where supported and approved.

Include timeouts, retries with limits, error normalisation, provider
health and usage tracking. Validate structured AI output before saving
it. Treat uploaded documents and retrieved content as untrusted input;
never allow document text to override system or application
instructions.

### 19.4 Document processing pipeline

Use an asynchronous pipeline for large documents:

1.  Upload and validate.
2.  Store securely.
3.  Create processing job.
4.  Extract text/OCR.
5.  Parse document structure.
6.  Chunk and index content where needed.
7.  Extract proposed topics/subtopics.
8.  Store source references.
9.  Present results for student confirmation.
10. Make approved content available to lesson/quiz/flashcard generation.

Show processing state and allow retry after failure. Do not keep a web
request open while processing a large file.

### 19.5 Realtime and background services

Move long-running tasks out of Vercel serverless request lifecycles.

Potential services include:

-   Persistent Socket.IO/realtime server or managed realtime provider.
-   Background job queue and worker process.
-   Scheduled task runner.
-   Push notification service.
-   TURN service for WebRTC.

Choose providers after evaluating cost, reliability, data location,
scaling and operational complexity.

### 19.6 File storage

Use secure object storage for uploaded files rather than relying on
ephemeral serverless filesystem storage.

Requirements:

-   Private buckets/containers.
-   Signed, short-lived access URLs.
-   Ownership checks.
-   File type/size validation.
-   Retention and deletion policies.
-   Backup strategy.
-   Malware scanning where feasible.
-   No public access to private student files by default.

### 19.7 Database design principles

Use PostgreSQL with foreign keys, indexes, transactions and migrations.

Likely domain entities include:

-   users
-   user_sessions
-   devices
-   schools
-   faculties
-   departments
-   courses
-   course_memberships or course_ownership
-   semesters
-   course_registrations
-   materials
-   document_processing_jobs
-   document_chunks
-   topics
-   subtopics
-   lessons
-   lesson_sources
-   tutor_conversations
-   tutor_messages
-   question_banks
-   questions
-   quizzes
-   quiz_attempts
-   quiz_attempt_answers
-   flashcard_decks
-   flashcards
-   flashcard_reviews
-   planner_events
-   timetable_entries
-   reading_sessions
-   tasks
-   deadlines
-   feed_posts
-   post_reactions
-   comments
-   statuses
-   forums
-   forum_posts
-   forum_replies
-   conversations
-   conversation_members
-   messages
-   attachments
-   calls
-   notifications
-   notification_preferences
-   xsp_missions
-   xsp_events
-   xsp_ledger
-   bank_details
-   opportunities_cache
-   connect_links
-   budgets
-   expense_categories
-   expenses
-   savings_goals
-   admin_roles
-   audit_logs
-   feature_flags
-   ai_providers
-   ai_usage_logs

This is a domain inventory, not a final SQL schema. Inspect existing
tables and data before creating migrations. Avoid duplicate tables for
features already represented correctly.

------------------------------------------------------------------------

## 20. Security, Privacy and Trust 🔴 Planned

Implement:

-   Secure password hashing.
-   Session rotation and revocation.
-   CSRF protection for state-changing form requests where applicable.
-   Output escaping in EJS.
-   Input validation and sanitisation.
-   Rate limiting.
-   Secure cookie settings.
-   HTTPS.
-   Content Security Policy where compatible.
-   Role-based access control.
-   Audit logs for sensitive admin actions.
-   Private file access checks.
-   Secrets management.
-   Secure password reset.
-   Account deletion/export workflows.
-   Device/session management.
-   Abuse reporting and blocking.
-   Data retention rules.
-   Backups and recovery testing.

Never expose API keys, private file URLs, bank details, session tokens
or internal admin data to the browser.

For AI features, protect against prompt injection in uploaded documents,
malicious links and attempts to retrieve another student's data. Every
data retrieval must be scoped to the authenticated user and permitted
sharing context.

------------------------------------------------------------------------

## 21. Performance, Accessibility and Reliability 🔴 Planned

### 21.1 Performance

-   Lazy-load noncritical images and 3D assets.
-   Optimise image formats and sizes.
-   Paginate feeds, messages and long histories.
-   Avoid loading every course's content on Home.
-   Cache safe, non-sensitive reference data.
-   Use database indexes based on query patterns.
-   Avoid excessive polling.
-   Compress responses where appropriate.
-   Track Core Web Vitals and server latency.

### 21.2 Accessibility

-   Semantic HTML.
-   Keyboard navigation.
-   Visible focus.
-   Proper labels and error messages.
-   Sufficient colour contrast.
-   Screen-reader-friendly status updates.
-   Reduced-motion support.
-   Text-size options.
-   Avoid colour as the only indicator.
-   Captions/transcripts for supported media.

### 21.3 Reliability

-   Friendly error states.
-   Retry for recoverable failures.
-   Autosave where safe.
-   Clear upload/processing status.
-   Idempotent background jobs.
-   Database backups.
-   Monitoring and alerting.
-   Graceful fallback when an AI provider is unavailable.
-   Offline/sync conflict handling.

------------------------------------------------------------------------

## 22. Monetisation and Removed Features 🔴 Planned

The following are explicitly out of scope for this redesign:

-   Premium subscriptions and paid student tiers.
-   Referral programme and referral commissions.
-   Games/Game Hub, including Sudoku, Chess, Word Scramble and Academic
    Crossword.
-   Holiday Mode.
-   Skills Centre.
-   Prepium Wrapped.
-   Standalone Academic Progress module.
-   Standalone Shared Resources module.
-   Standalone Study Spaces.
-   Standalone Groups application.
-   Standalone Friends module.
-   Standalone Call History page.
-   Separate Campus Noticeboard.
-   Separate Academic Calendar application.
-   Separate Semester Manager.
-   Separate Collaborative Workspace application.
-   Duplicate quiz generators.
-   Duplicate AI Tutor interfaces.

Where useful, the underlying capability should be integrated into an
approved module rather than retained as a separate destination.

All student-facing core features are free under this product direction.
Any future monetisation proposal requires a separate product decision
and must not silently reintroduce premium gates.

------------------------------------------------------------------------

## 23. Data Migration and Backward Compatibility 🔴 Planned

Before the rebuild:

1.  Back up the production database and uploaded files.
2.  Inventory current tables and data dependencies.
3.  Map existing user records to the new account model.
4.  Map existing courses, quizzes, materials, CGPA records, messages and
    other retained data.
5.  Identify premium/referral fields and flows for removal or
    retirement.
6.  Preserve valid student academic and personal records.
7.  Migrate in stages with validation.
8.  Keep rollback procedures.
9.  Reconcile row counts and sample records after migration.
10. Do not delete legacy tables until the migration is verified and
    retention requirements are met.

Do not assume all existing data is clean or all old tables are in use.
Determine this from the actual repository and database.

------------------------------------------------------------------------

## 24. Testing and Acceptance Criteria 🔴 Planned

### 24.1 Core student journeys

Test the following end-to-end:

**Course learning** - Student creates a course without a timetable
entry. - Uploads multiple materials. - AI extracts topics and
subtopics. - Student edits the outline. - Opens a subtopic and receives
a structured lesson. - Switches teaching modes. - Generates a quiz. -
Completes it. - Reviews saved attempt history. - Creates and reviews
flashcards. - Returns to the same course and continues learning.

**Examination preparation** - Student adds an examination date. -
Prepium proposes a revision plan. - Student edits it. - Generated
activities appear in Planner. - Completion and missed sessions update
the plan appropriately.

**CGPA** - Student selects a grading scale. - Adds semesters and
courses. - Enters actual grades. - Sees semester and cumulative GPA. -
Tests hypothetical grades without changing actual results.

**Planner** - Adds timetable, reading session, task and deadline. - Sees
them in the relevant calendar views. - Receives reminders. - Completed
tasks stop generating unnecessary reminders.

**Community** - Posts and replies. - Uses forums. - Sends direct and
group messages. - Initiates and receives calls. - Sees call history
inside the correct conversation. - Reports content and manages privacy
controls.

**Device security** - Signs in on a new device. - Receives a new-device
alert. - Reviews sessions. - Revokes one device. - Confirms the revoked
device cannot continue using its session.

**XSP** - Completes an eligible activity. - Receives one verified point
award. - Duplicate event submissions do not duplicate points. - Ledger
records the transaction. - Withdrawal button remains disabled and
labelled Coming Soon.

**Offline** - Downloads eligible learning content. - Opens it without a
network connection. - Completes supported offline activity. - Reconnects
and synchronises. - Handles duplicate submissions and conflicts safely.

**Budget** - Records income and expenses. - Sees category and monthly
summaries. - Edits/deletes transactions. - Confirms records remain
private.

### 24.2 Responsive acceptance

Test all key workflows on real Android devices and common mobile
browsers, as well as desktop and tablet. Do not treat a desktop layout
merely squeezed into a mobile viewport as responsive design.

### 24.3 Security acceptance

Test authorisation boundaries, private file access, session revocation,
rate limits, input validation, admin permissions, bank-detail protection
and AI prompt-injection resistance.

------------------------------------------------------------------------

## 25. Delivery Strategy --- One Coordinated Rebuild 🔴 Planned

The user wants the whole platform redesigned and developed as one
connected project. Work should therefore be planned as one integrated
programme with shared architecture and design standards, not as
unrelated mini-projects.

However, implementation should still use controlled milestones so the
entire application is not destabilised at once.

### Phase 1 --- Repository and database audit

-   Inspect codebase and deployment.
-   Map routes, templates, assets, services and database.
-   Identify reusable components and broken flows.
-   Document risks and migration dependencies.

### Phase 2 --- Product foundation and design system

-   Finalise navigation and page hierarchy.
-   Create CSS tokens and shared components.
-   Build responsive application shell.
-   Build student and admin layouts.
-   Implement theme and accessibility foundations.

### Phase 3 --- Identity, account and school foundation

-   Authentication and profile.
-   Device/session management.
-   School/faculty/department metadata.
-   Role-based permissions.
-   Notification preferences.

### Phase 4 --- AI Tutor and academic core

-   Course management.
-   Uploads and document pipeline.
-   Topic extraction and editing.
-   Lessons and teaching modes.
-   Unified quiz/CBT engine.
-   Flashcards and review history.
-   Academic library and learning history.
-   AI question-paper scanner.

### Phase 5 --- Academic management and Planner

-   CGPA and semester management.
-   Timetable.
-   Reading plan.
-   Tasks/deadlines/calendar views.
-   Academic Intelligence.
-   Smart Examination Preparation.

### Phase 6 --- Community and realtime

-   Feed, status and forums.
-   Direct and group messaging.
-   Presence and notifications.
-   Voice/video calls and call records.
-   Moderation and privacy.

### Phase 7 --- XSP and student-life features

-   Missions and verified points ledger.
-   Leaderboards and admin controls.
-   Bank-detail readiness and disabled withdrawal UI.
-   Budget and expenses.
-   Opportunities integration.
-   Connect directory.

### Phase 8 --- PWA, offline, performance and security

-   Service worker and manifest.
-   Offline study content.
-   Sync handling.
-   Low-data mode.
-   Performance optimisation.
-   Security and accessibility testing.

### Phase 9 --- Migration, launch and monitoring

-   Data migration rehearsals.
-   Production backup.
-   Staged rollout.
-   Monitoring and error response.
-   User feedback and refinement.
-   Remove retired flows only after verification.

The phases are delivery controls for a unified rebuild; they do not
imply that the product should be fragmented into disconnected releases.

------------------------------------------------------------------------

## 26. Definition of Done 🔴 Planned

Prepium's redesign is complete only when:

-   The EJS/CSS-based application has a consistent responsive design.
-   Navigation and application tray work across devices.
-   All approved modules are connected through shared identity and data.
-   AI Tutor supports the complete course → upload → extract → lesson →
    quiz/CBT → flashcards → history journey.
-   Quiz and flashcard histories persist.
-   CGPA and Planner workflows function correctly.
-   Academic Intelligence and examination planning use real student data
    appropriately.
-   Community functions and realtime calling have been tested on
    supported devices.
-   Device alerts and remote session revocation work.
-   XSP awards are ledger-backed and withdrawal remains disabled until
    formally enabled.
-   Offline study works for supported saved content.
-   Budget records are private and functional.
-   Opportunities synchronise from the confirmed source website.
-   Admin can manage the required platform configuration securely.
-   Removed features and subscription/referral gates are no longer
    exposed.
-   Existing useful student data has been migrated and verified.
-   Security, accessibility, performance and backup procedures have been
    tested.

------------------------------------------------------------------------

## 27. Decisions and Items Requiring Confirmation Before Implementation 🔴 Planned

The product direction is established, but these operational details must
be confirmed during the audit/design stage:

1.  **Opportunity source:** exact website URL, CMS/platform and API
    access method.
2.  **XSP meaning and policy:** full expansion of XSP, point rules,
    conversion policy and legal/operational requirements before cash
    withdrawal.
3.  **Institution grading scales:** whether to ship common presets plus
    custom scales, or require every student to configure one.
4.  **File limits and storage:** maximum upload sizes, allowed formats
    and storage provider.
5.  **Realtime hosting:** chosen persistent signalling host, TURN
    provider and push provider.
6.  **AI provider credentials:** which existing provider keys/models are
    active and which should be configured first.
7.  **Brand assets:** final logo, brand colours, typography and any
    existing design assets to retain.
8.  **Data retention:** retention and deletion policy for uploaded
    materials, messages, call records and account deletion.

These are implementation decisions, not reasons to postpone the overall
product architecture.

------------------------------------------------------------------------

## 28. Final Product Statement 🔴 Planned

**Prepium is a free, AI-powered student ecosystem that connects
learning, academic planning, performance tracking, student community,
opportunities and everyday student tools in one responsive platform.**

Its defining experience is the connected academic journey: a student
creates a course, uploads materials, reviews an AI-organised topic
outline, learns a subtopic, asks questions, practises with quizzes,
revises with flashcards and sees their learning history---all within the
same course workspace.

Everything else supports that experience: Planner helps students
organise their time, CGPA Tracker helps them understand academic
results, Community connects them with other students, XSP rewards
verified engagement, and the wider student tools make Prepium useful
throughout everyday student life.

**Build one coherent platform. Share the design system, identity, data
and context. Do not turn every feature into another disconnected
application.**
