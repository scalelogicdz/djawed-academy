import {test,after} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {randomUUID} from 'node:crypto';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();after(()=>db.close());
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
create table auth.users(id uuid primary key,email text,deleted_at timestamptz);
create table public.profiles(id uuid primary key,access_mode text,is_admin boolean,ever_full_access boolean,trial_expires_at timestamptz);`);
await db.exec(readFileSync('supabase/trial-reminders.sql','utf8'));
const trial=randomUUID();
for(const [id,mode,admin,ever,hours] of [[trial,'trial',false,false,23],[randomUUID(),'trial',false,false,25],[randomUUID(),'trial',false,false,-1],[randomUUID(),'full',false,true,10],[randomUUID(),'trial',true,false,10]]){
 await db.query('insert into auth.users values($1,$2,null)',[id,id+'@example.test']);
 await db.query("insert into public.profiles values($1,$2,$3,$4,now()+$5*interval '1 hour')",[id,mode,admin,ever,hours]);
}
const claim=()=>db.query('select * from public.claim_trial_reminder($1,$2,$3)',['sender@example.test','https://academy.example.test','213551242082']);
let job;
test('only a never-full trial in its final 24 hours queues once; concurrent claims cannot share it',async()=>{
 const results=await Promise.all([claim(),claim()]);assert.equal(results.reduce((n,r)=>n+r.rows.length,0),1);
 job=results.flatMap(r=>r.rows)[0];assert.equal(job.student_id,trial);
 assert.equal((await db.query('select count(*)::int n from public.trial_reminder_jobs')).rows[0].n,1);
});
test('a failed delivery retries the original snapshot and successful delivery is never requeued',async()=>{
 await db.query("update public.trial_reminder_jobs set status='failed',locked_until=null");
 const retry=(await claim()).rows[0];assert.equal(retry.id,job.id);assert.deepEqual(retry.payload,job.payload);
 await db.query("update public.trial_reminder_jobs set status='sent',locked_until=null");assert.equal((await claim()).rows.length,0);
});
test('upgrade cancels queued reminders and ordinary users cannot access the queue or worker RPC',async()=>{
 await db.query("update public.trial_reminder_jobs set status='failed',locked_until=null");
 await db.query("update public.profiles set access_mode='full',ever_full_access=true where id=$1",[trial]);
 assert.equal((await claim()).rows.length,0);assert.equal((await db.query('select status from public.trial_reminder_jobs')).rows[0].status,'cancelled');
 await db.exec('set role authenticated');await assert.rejects(claim(),/permission denied/);await assert.rejects(db.query('select * from public.trial_reminder_jobs'),/permission denied/);await db.exec('reset role');
});
