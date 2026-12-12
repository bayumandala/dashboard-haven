-- 003_event_body.sql — isi undangan (DESCRIPTION .ics) untuk detail agenda eksternal
ALTER TABLE calendar_events_cache ADD COLUMN body TEXT;
