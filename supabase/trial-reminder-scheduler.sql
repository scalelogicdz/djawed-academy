-- Apply after the production worker and matching Vault/environment secret exist.
begin;
create extension if not exists pg_net with schema extensions;
revoke all on net.http_request_queue,net._http_response from public,anon,authenticated;
create or replace function public.invoke_trial_reminder_worker()
returns bigint language plpgsql security definer set search_path='' as $fn$
declare token text; request_id bigint;
begin
 if not exists(
   select 1 from public.profiles p
   where p.access_mode='trial' and not p.is_admin and not p.ever_full_access
     and p.trial_expires_at>now() and p.trial_expires_at<=now()+interval '24 hours'
     and not exists(select 1 from public.trial_reminder_jobs j
       where j.student_id=p.id and j.expires_at=p.trial_expires_at
       and (j.status in ('sent','held','cancelled') or j.locked_until>now() or j.next_attempt_at>now()))
 ) then return null; end if;
 select decrypted_secret into token from vault.decrypted_secrets where name='trial_reminder_worker_token';
 if token is null or length(token)<32 then raise exception 'Reminder worker secret missing'; end if;
 select net.http_post(
   url:='https://academy.djawedkhalfaoui.com/api/workers/trial-reminders',
   headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||token),
   body:='{}'::jsonb,timeout_milliseconds:=60000
 ) into request_id;
 return request_id;
end $fn$;
revoke all on function public.invoke_trial_reminder_worker() from public,anon,authenticated,service_role;
select cron.schedule('send-trial-expiry-reminders','*/10 * * * *','select public.invoke_trial_reminder_worker()');
commit;
