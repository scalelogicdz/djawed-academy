import { NextResponse } from 'next/server';
import { persistentRateLimit } from '@/lib/persistentRateLimit';
import { clientIp, readJsonObject } from '@/lib/security';

export const dynamic = 'force-dynamic';

const MAX_TEXT = 500;

function clean(value: unknown, max = MAX_TEXT) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin') || '';
  const allowedOrigins = new Set([
    'https://course.djawedkhalfaoui.com',
    'https://academy.djawedkhalfaoui.com',
  ]);

  if (origin && !allowedOrigins.has(origin) && process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'origin_not_allowed' }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    const rate=await persistentRateLimit('leads-ip',clientIp(request),10,600);
    if(!rate.allowed)return NextResponse.json({error:'طلبات كثيرة. حاول بعد قليل.'},{status:429,headers:{'Retry-After':String(rate.retryAfterSeconds)}});
  }catch{return NextResponse.json({error:'تعذر التحقق الأمني. حاول بعد قليل.'},{status:503,headers:{'Retry-After':'30'}});}
  try {
    const parsed=await readJsonObject(request,16*1024);
    if(!parsed)return NextResponse.json({error:'invalid_json'},{status:400});
    body = parsed;
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const payload = {
    name: clean(body.name, 120),
    whatsapp: clean(body.whatsapp, 40),
    source: clean(body.source, 40),
    campaign: clean(body.campaign, 180),
    adset: clean(body.adset, 180),
    adsetName: clean(body.adsetName, 180),
    ad: clean(body.ad, 180),
    stage: clean(body.stage, 300),
    level: clean(body.level, 300),
    obstacle: clean(body.obstacle, 500),
    desiredOutcome: clean(body.desiredOutcome, 500),
    contactTime: clean(body.contactTime, 80),
    fbclid: clean(body.fbclid, 500),
    ttclid: clean(body.ttclid, 500),
    landingUrl: clean(body.landingUrl, 1000),
    utmSource: clean(body.utmSource, 180),
    utmMedium: clean(body.utmMedium, 180),
    utmCampaign: clean(body.utmCampaign, 180),
    utmContent: clean(body.utmContent, 180),
    campaignId: clean(body.campaignId, 180),
    adsetId: clean(body.adsetId, 180),
    adId: clean(body.adId, 180),
    browserEventId: clean(body.browserEventId, 100),
  };

  if (payload.name.length < 2 || payload.whatsapp.length < 6) {
    return NextResponse.json({ error: 'invalid_lead' }, { status: 400 });
  }

  try{
    const rate=await persistentRateLimit('leads-phone',payload.whatsapp.replace(/\D/g,''),3,3600);
    if(!rate.allowed)return NextResponse.json({error:'وصلنا طلبك. حاول لاحقاً إذا احتجت إعادة إرساله.'},{status:429,headers:{'Retry-After':String(rate.retryAfterSeconds)}});
    const global=await persistentRateLimit('leads-global','all',200,600);
    if(!global.allowed)return NextResponse.json({error:'الخدمة مشغولة. حاول بعد قليل.'},{status:429,headers:{'Retry-After':String(global.retryAfterSeconds)}});
  }catch{return NextResponse.json({error:'تعذر التحقق الأمني. حاول بعد قليل.'},{status:503,headers:{'Retry-After':'30'}});}

  const webhookUrl = process.env.GOOGLE_LEADS_WEBHOOK_URL;
  if (!webhookUrl) {
    return NextResponse.json({ error: 'crm_not_configured' }, { status: 500 });
  }

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
    });

    const text = await response.text();
    let result: any = null;
    try {
      result = JSON.parse(text);
    } catch {
      result = { raw: text.slice(0, 500) };
    }

    if (!response.ok || result?.success === false) {
      console.error('CRM webhook failed', response.status, result);
      return NextResponse.json({ error: 'crm_write_failed' }, { status: 502 });
    }

    const workspaceUrl = process.env.DLCOD_LEADS_URL;
    const workspaceSecret = process.env.DLCOD_LEADS_SECRET;
    const leadId = result?.leadId ? String(result.leadId) : null;
    if (workspaceUrl && workspaceSecret && leadId) {
      try {
        const forwarded = await fetch(workspaceUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${workspaceSecret}` },
          body: JSON.stringify({ ...payload, leadId }),
          cache: 'no-store',
          redirect: 'error',
          signal: AbortSignal.timeout(3500),
        });
        if (!forwarded.ok) console.error('DLCOD lead delivery failed', forwarded.status);
      } catch {
        console.error('DLCOD lead delivery unavailable');
      }
    }
    return NextResponse.json({ ok: true, leadId });
  } catch (error) {
    console.error('CRM webhook error', error);
    return NextResponse.json({ error: 'crm_unreachable' }, { status: 502 });
  }
}
