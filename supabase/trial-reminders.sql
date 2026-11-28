begin;
create table public.trial_reminder_jobs(
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.profiles(id) on delete cascade,
 expires_at timestamptz not null,
 recipient text not null,
 payload jsonb not null,
 status text not null default 'pending' check(status in ('pending','sending','sent','failed','cancelled','held')),
 first_attempt_at timestamptz,
 locked_until timestamptz,
 next_attempt_at timestamptz not null default now(),
 sent_at timestamptz,
 created_at timestamptz not null default now(),
 unique(student_id,expires_at)
);
alter table public.trial_reminder_jobs enable row level security;
revoke all on public.trial_reminder_jobs from public,anon,authenticated;
grant all on public.trial_reminder_jobs to service_role;
create index trial_reminder_pending on public.trial_reminder_jobs(status,next_attempt_at);

create function public.claim_trial_reminder(email_from text,platform_url text,whatsapp_number text)
returns setof public.trial_reminder_jobs language plpgsql security definer set search_path='' as $fn$
begin
 if email_from is null or email_from ~ E'[\r\n]' or platform_url !~ '^https://' or whatsapp_number !~ '^[0-9]{8,15}$' then
   raise exception 'Invalid reminder configuration';
 end if;
 update public.trial_reminder_jobs j set status='cancelled',locked_until=null
 where j.status in ('pending','failed','sending') and not exists(
   select 1 from public.profiles p join auth.users u on u.id=p.id
   where p.id=j.student_id and p.access_mode='trial' and not p.is_admin and not p.ever_full_access
     and p.trial_expires_at=j.expires_at and p.trial_expires_at>now() and u.deleted_at is null and u.email=j.recipient
 );
 update public.trial_reminder_jobs set status='held',locked_until=null
 where status in ('pending','failed','sending') and first_attempt_at<now()-interval '23 hours'
   and (locked_until is null or locked_until<now());
 insert into public.trial_reminder_jobs(student_id,expires_at,recipient,payload)
 select p.id,p.trial_expires_at,u.email,jsonb_build_object('version',1,'from',email_from,'url',platform_url,'whatsapp',whatsapp_number,'expires_at',p.trial_expires_at)
 from public.profiles p join auth.users u on u.id=p.id
 where p.access_mode='trial' and not p.is_admin and not p.ever_full_access
   and p.trial_expires_at>now() and p.trial_expires_at<=now()+interval '24 hours'
   and u.email is not null and u.deleted_at is null
 on conflict(student_id,expires_at) do nothing;
 return query update public.trial_reminder_jobs j set status='sending',locked_until=now()+interval '5 minutes',first_attempt_at=coalesce(j.first_attempt_at,now())
 where j.id=(select q.id from public.trial_reminder_jobs q
   where q.status in ('pending','failed','sending') and q.next_attempt_at<=now()
     and (q.locked_until is null or q.locked_until<now())
   order by q.created_at,q.id for update skip locked limit 1)
 returning j.*;
end $fn$;
revoke all on function public.claim_trial_reminder(text,text,text) from public,anon,authenticated;
grant execute on function public.claim_trial_reminder(text,text,text) to service_role;
notify pgrst,'reload schema';
commit;
