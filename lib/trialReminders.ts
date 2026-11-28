import { createAdminClient } from '@/lib/supabase/admin';
import { lessonEmailConfig, escapeEmailHtml } from '@/lib/lessonEmails';
import { EMAIL_LOGO_V1 } from '@/lib/emailLogoV1';

export const TRIAL_UPGRADE_WHATSAPP = '213551242082';
export const TRIAL_UPGRADE_MESSAGE = 'السلام عليكم، حاب نرقّي حسابي في منصة Djawed Logic إلى الوصول الكامل.';
type ReminderPayload = {version:number;from:string;url:string;whatsapp:string;expires_at:string};

export function trialReminderMessage(payload:ReminderPayload) {
  if(payload.version!==1 || !/^\d{8,15}$/.test(payload.whatsapp) || !Number.isFinite(Date.parse(payload.expires_at))) throw new Error('Invalid reminder payload');
  const platformUrl=new URL(payload.url).origin;
  if(!platformUrl.startsWith('https://'))throw new Error('Invalid platform URL');
  const whatsapp=`https://wa.me/${payload.whatsapp}?text=${encodeURIComponent(TRIAL_UPGRADE_MESSAGE)}`;
  const expiry=new Intl.DateTimeFormat('ar-DZ',{timeZone:'Africa/Algiers',dateStyle:'long',timeStyle:'short'}).format(new Date(payload.expires_at));
  const detail=`تجربتك المجانية في Djawed Logic توشك على الانتهاء. تنتهي صلاحية حسابك يوم ${expiry} بتوقيت الجزائر.`;
  const upgrade='حاب تكمّل التعلّم وتفتح كامل الدورة؟ تواصل معنا عبر واتساب لترقية حسابك إلى وصول كامل.';
  const deletion='إذا لم تتم الترقية، ينتهي الوصول ويُحذف حساب التجربة تلقائياً بعد انتهاء المدة.';
  return {
    subject:'تجربتك المجانية توشك على الانتهاء — Djawed Logic',
    text:`${detail}\n\n${upgrade}\n${whatsapp}\n\n${deletion}\n\n${platformUrl}`,
    html:`<div dir="rtl" lang="ar" style="font-family:Arial,sans-serif;background:#EDF5FF;padding:24px;color:#102347;line-height:1.9"><div style="max-width:520px;margin:auto;background:#fff;border-radius:20px;padding:28px"><img src="cid:djawed-logic-logo-v1" alt="Djawed Logic" width="84" height="96" style="display:block;max-width:100%;height:auto;margin-bottom:20px"><h2 style="margin:0 0 16px">تجربتك المجانية توشك على الانتهاء</h2><p>${escapeEmailHtml(detail)}</p><p>${upgrade}</p><p style="margin:24px 0"><a href="${escapeEmailHtml(whatsapp)}" style="display:inline-block;padding:13px 24px;border-radius:12px;background:#0A66FF;color:#fff;text-decoration:none;font-weight:bold">ترقية الوصول عبر واتساب</a></p><p style="font-size:13px;color:#64748b">${deletion}</p><a href="${escapeEmailHtml(platformUrl)}" dir="ltr" style="color:#0A66FF">${escapeEmailHtml(platformUrl)}</a></div></div>`,
    attachments:[{filename:'djawed-logic-logo.png',content:EMAIL_LOGO_V1,content_type:'image/png',content_id:'djawed-logic-logo-v1'}],
  };
}

export async function dispatchTrialReminders() {
  const config=lessonEmailConfig();
  if(!config)throw new Error('Reminder email configuration unavailable');
  const db=createAdminClient();const deadline=Date.now()+35_000;
  const result={sent:0,failed:0,cancelled:0};
  while(Date.now()<deadline){
    const {data,error}=await db.rpc('claim_trial_reminder',{email_from:config.from,platform_url:config.url,whatsapp_number:TRIAL_UPGRADE_WHATSAPP});
    if(error)throw new Error('Reminder queue unavailable');
    const job=data?.[0];if(!job)break;
    try {
      // Recheck immediately before delivery; upgrades and expiry cancel stale jobs.
      const {data:profile,error:profileError}=await db.from('profiles').select('access_mode,is_admin,ever_full_access,trial_expires_at').eq('id',job.student_id).single();
      if(profileError)throw new Error('Trial access lookup failed');
      if(profile?.access_mode!=='trial'||profile.is_admin||profile.ever_full_access||Date.parse(profile.trial_expires_at)!==Date.parse(job.expires_at)||Date.parse(job.expires_at)<=Date.now()){
        const {error}=await db.from('trial_reminder_jobs').update({status:'cancelled',locked_until:null}).eq('id',job.id);
        if(error)throw new Error('Could not cancel reminder');result.cancelled++;continue;
      }
      const response=await fetch('https://api.resend.com/emails',{
        method:'POST',headers:{Authorization:`Bearer ${config.key}`,'Content-Type':'application/json','Idempotency-Key':`trial-reminder/v1/${job.id}`},
        body:JSON.stringify({from:job.payload.from,to:[job.recipient],...trialReminderMessage(job.payload)}),signal:AbortSignal.timeout(10_000),
      });
      if(!response.ok)throw new Error('Reminder provider rejected delivery');
      const {error}=await db.from('trial_reminder_jobs').update({status:'sent',sent_at:new Date().toISOString(),locked_until:null}).eq('id',job.id);
      if(error)throw new Error('Could not record reminder');result.sent++;
    }catch{
      await db.from('trial_reminder_jobs').update({status:'failed',locked_until:null,next_attempt_at:new Date(Date.now()+600_000).toISOString()}).eq('id',job.id);
      result.failed++;break;
    }
    await new Promise(resolve=>setTimeout(resolve,750));
  }
  return result;
}
