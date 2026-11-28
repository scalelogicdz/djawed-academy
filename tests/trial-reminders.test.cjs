const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function load(path,deps={},globals={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{exports,require:n=>deps[n]??require(n),process,Buffer,URL,AbortSignal,Date,Intl,console,...globals});return exports;}
function setup({upgraded=false,expired=false,providerOk=true,recordFails=false}={}){
 const calls=[],updates=[];let claimed=false;
 const expiry=expired?'2020-01-01T00:00:00Z':'2030-01-01T00:00:00Z';
 const payload={version:1,from:'sender@example.test',url:'https://academy.example.test',whatsapp:'213551242082',expires_at:expiry};
 const job={id:'job-1',student_id:'student-1',expires_at:expiry,recipient:'student@example.test',payload};
 const profile={access_mode:upgraded?'full':'trial',is_admin:false,ever_full_access:upgraded,trial_expires_at:expiry};
 const db={rpc:async()=>({data:claimed?[]:(claimed=true,[job])}),from:()=>({select(){return this},eq(){return this},single:async()=>({data:profile}),update(value){return{eq:async()=>{updates.push(value);return{error:recordFails&&value.status==='sent'?{}:null}}}}})};
 const api=load('lib/trialReminders.ts',{'@/lib/supabase/admin':{createAdminClient:()=>db},'@/lib/emailLogoV1':{EMAIL_LOGO_V1:'test-logo'},'@/lib/lessonEmails':{lessonEmailConfig:()=>({key:'test-key',from:payload.from,url:payload.url}),escapeEmailHtml:s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')}},{setTimeout:fn=>fn(),fetch:async(url,options)=>{calls.push({url,...options});return{ok:providerOk}}});
 return{api,calls,updates,payload};
}
test('reminder has the correct WhatsApp number, prefilled upgrade message, Algerian expiry and private recipient',async()=>{
 const {api,calls,payload}=setup();await api.dispatchTrialReminders();assert.equal(calls.length,1);
 const body=JSON.parse(calls[0].body);assert.deepEqual(body.to,['student@example.test']);assert.equal(body.cc,undefined);
 const href=body.html.match(/href="(https:\/\/wa.me\/[^\"]+)/)[1];const url=new URL(href);
 assert.equal(url.pathname,'/213551242082');assert.equal(url.searchParams.get('text'),api.TRIAL_UPGRADE_MESSAGE);
 assert.match(body.text,/بتوقيت الجزائر/);assert.equal(body.attachments.length,1);
 assert.doesNotMatch(body.text,/24 ساعة/);assert.match(body.text,/يُحذف/);
 assert.throws(()=>api.trialReminderMessage({...payload,whatsapp:'bad"<script>'}),/Invalid/);
});
test('upgraded and expired trials never contact the email provider',async()=>{
 for(const options of [{upgraded:true},{expired:true}]){
  const {api,calls,updates}=setup(options);await api.dispatchTrialReminders();assert.equal(calls.length,0);assert.equal(updates[0].status,'cancelled');
 }
});
test('retries retain identical email body and provider key after ambiguous delivery',async()=>{
 const first=setup({recordFails:true});await first.api.dispatchTrialReminders();const retry=setup();await retry.api.dispatchTrialReminders();
 assert.equal(first.calls[0].body,retry.calls[0].body);assert.equal(first.calls[0].headers['Idempotency-Key'],retry.calls[0].headers['Idempotency-Key']);
 assert.equal(first.updates.at(-1).status,'failed');
 const failure=setup({providerOk:false});await failure.api.dispatchTrialReminders();assert.equal(failure.updates[0].status,'failed');
});
test('worker endpoint rejects missing or wrong authentication without sending',async()=>{
 let sent=0;const api=load('app/api/workers/trial-reminders/route.ts',{'next/server':{NextResponse:{json:(body,options)=>({body,status:options?.status||200})}},'@/lib/trialReminders':{dispatchTrialReminders:async()=>{sent++;return{sent:0}}}},{process:{env:{TRIAL_REMINDER_WORKER_SECRET:'private-test-token'}}});
 for(const token of ['', 'Bearer incorrect'])assert.equal((await api.POST({headers:{get:()=>token}})).status,401);
 assert.equal(sent,0);assert.equal((await api.POST({headers:{get:()=> 'Bearer private-test-token'}})).status,200);assert.equal(sent,1);
});
