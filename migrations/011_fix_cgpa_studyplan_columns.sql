-- Fix schema drift found by integration tests.
ALTER TABLE cgpa_profiles ADD COLUMN IF NOT EXISTS prev_points NUMERIC DEFAULT 0;
ALTER TABLE study_plans ADD COLUMN IF NOT EXISTS ai_generated BOOLEAN DEFAULT false;
ALTER TABLE study_plans ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;
