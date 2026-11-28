import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { dispatchTrialReminders } from '@/lib/trialReminders';
export const maxDuration=60;
export async function POST(request:Request){
  const secret=process.env.TRIAL_REMINDER_WORKER_SECRET;
  const supplied=request.headers.get('authorization')||'';
  const expected=secret?`Bearer ${secret}`:'';
  if(!secret||Buffer.byteLength(supplied)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(supplied),Buffer.from(expected))){
    return NextResponse.json({error:'Unauthorized'},{status:401});
  }
  try{return NextResponse.json(await dispatchTrialReminders());}
  catch{return NextResponse.json({error:'Reminder service unavailable'},{status:503});}
}
