ALTER TABLE email_digests ADD COLUMN outlook_unread INTEGER CHECK (outlook_unread IN (0, 1));
