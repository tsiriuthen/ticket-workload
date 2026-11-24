-- REQ-008 BR-13: the 30-day clean-up deletes with a WHERE on createdAt, and PostgreSQL applies SELECT policies
-- to the rows such a DELETE reads, so the job also needs to see them. Same flag as notification_cleanup.
CREATE POLICY notification_cleanup_read ON "Notification" FOR SELECT USING (current_setting('app.job', true) = 'notifications-cleanup');
