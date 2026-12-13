-- SM-2 spaced-repetition state on flashcards (used by review/due endpoints).
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS ease_factor NUMERIC DEFAULT 2.5;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS interval_days INTEGER DEFAULT 0;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS next_review_at TIMESTAMP;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS lapses INTEGER DEFAULT 0;
