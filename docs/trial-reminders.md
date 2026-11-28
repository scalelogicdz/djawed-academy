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
work when no eligible reminders need processing. The final scheduler uses the
synchronous `http` extension so the Vault token is never written to pg_net's
managed request queue. Earlier migration history records the initial pg_net
setup; the final transport migration replaces it. Check cron history for HTTP
failures and queue statuses for delivery. Worker failures become failed cron
runs and retry on the next ten-minute tick.

Automatic emails use the existing Resend sender, API key and platform URL.
