-- Performance indexes for hot query paths (spec 21.1).
CREATE INDEX IF NOT EXISTS idx_expenses_user_created ON expenses (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_offline_queue_user_created ON offline_queue (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_offline_queue_idempotency ON offline_queue (user_id, idempotency_key);
CREATE INDEX IF NOT EXISTS idx_call_history_caller ON call_history (caller_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_history_callee ON call_history (callee_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_deadlines_user_due ON deadlines (user_id, due_date);
CREATE INDEX IF NOT EXISTS idx_daily_tasks_user_date ON daily_task_items (user_id, task_date);
CREATE INDEX IF NOT EXISTS idx_personal_goals_user ON personal_goals (user_id, is_completed);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_notifications_user ON user_notifications (user_id, created_at DESC);
DO $$ BEGIN
  IF to_regclass('career_profiles') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_career_profiles_user ON career_profiles (user_id);
  END IF;
END $$;
DO $$ BEGIN
  IF to_regclass('budgets') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_budgets_user_month ON budgets (user_id, month);
  END IF;
END $$;
