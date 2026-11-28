# Trial expiry reminder

Once per trial, email eligible never-full trial students during their last 24
hours. An independent Supabase cron checks every ten minutes, so the first
attempt is normally 23h50m–24h before expiry. Upgraded, expired and admin accounts
are excluded. Reminders contain the precise expiry in Algeria time, the existing
inline logo, a blue WhatsApp upgrade button for +213551242082 and a prefilled
English message. They do not change access or deletion behavior.

`trial_reminder_jobs` and its claim RPC are service-only. Unique trial-expiry
keys, five-minute leases, immutable payloads and Resend idempotency keys protect
against duplicates. Retries stop after expiry or an upgrade. Ambiguous delivery
after 23 hours is held rather than risking a second send.

Deployment: apply `trial-reminders.sql`, set production
`TRIAL_REMINDER_WORKER_SECRET` and the matching Vault secret
`trial_reminder_worker_token`, deploy the worker endpoint, then apply
`trial-reminder-scheduler.sql`. Secrets belong in provider settings, never Git.
The scheduler calls only the fixed HTTPS academy worker URL. It does no HTTP
work when no eligible reminders need processing. The pg_net request queue and
response log are private to database operators; students cannot read the
worker's Authorization header. Check cron history and
`net._http_response` for scheduler failures; check queue statuses for delivery.

Automatic emails use the existing Resend sender, API key and platform URL.
