-- 006_task_details.sql — catatan tugas dan lokasi folder opsional
ALTER TABLE tasks ADD COLUMN note TEXT;
ALTER TABLE tasks ADD COLUMN folder_path TEXT;
