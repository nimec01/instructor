UPDATE `instructions`
SET `cascading_updated_at` = `cascading_updated_at` * 1000
WHERE `cascading_updated_at` > 0 AND `cascading_updated_at` < 1000000000000;