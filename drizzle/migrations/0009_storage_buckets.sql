-- 0009_storage_buckets
-- The storage policies from 0001 (message-images) and 0004 (portfolio) point at
-- buckets that only existed as hand-made dashboard objects. Create them here so a
-- fresh project can serve chat attachments and portfolio images without manual steps.
--
-- Both stay private: the app shows every object through a signed URL.

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('message-images', 'message-images', false),
  ('portfolio', 'portfolio', false)
ON CONFLICT (id) DO NOTHING;
