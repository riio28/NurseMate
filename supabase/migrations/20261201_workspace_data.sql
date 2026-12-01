-- NurseMate persistent workspace storage.
-- Run this once in Supabase Dashboard -> SQL Editor.

alter table public.users
add column if not exists workspace_data jsonb not null default
'{
  "medications": [],
  "vitals": [],
  "checkIns": [],
  "moods": [],
  "journals": [],
  "contacts": [],
  "activities": []
}'::jsonb;
