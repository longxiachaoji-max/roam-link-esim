import { after, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { refreshAllActiveUsage } from '@/lib/esim-usage-snapshots';
import { checkSupplierBalanceAndAlert } from '@/lib/supplier-balance-alert';
import { runDailyDiscontinuedCheck } from '@/lib/daily-discontinued-check';
import { delistProducts } from '@/lib/microesim-discontinued';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// 暫時：下架台灣限速 10Mbps 方案（只改 is_active）
const DELIST_ONCE_IDS = [
  '94ff5358-8b1a-499e-8b7b-bc4622323dce',
  '5235d98a-3bb6-4638-a078-3a7f397e7a77',
  'aebaeae2-bccf-40f5-ac86-eb6a69661ff0',
  'c234f42e-f2f9-446b-8dd2-07f50b91fa37',
  '0896c7f4-d010-491f-8e64-ce9f1702aeef',
  '0855e2ae-5422-457f-b9f1-1568194d9f88',
  '6563bd85-12aa-47c2-883f-48230d567b4b',
  '453bb65d-6755-408e-8138-f655a5833947',
  '79401844-35de-4d53-8380-fb80f268cc39',
  'b76d9a36-ecf8-444a-87f5-47e5f5cbe108',
  'b1f14821-bd7f-4e50-ad5a-9e2c26cb6c23',
  '21d72067-df7b-4761-a1ac-01333b4281cf',
  '2d9c3182-9dc6-4dd6-baea-b80bb29758f1',
  'ec769751-e0bd-4bc6-a250-10e28072b213'
];

const MIN_INTERVAL_MS = 20 * 60_000;

// 每 30 分鐘由 Supabase pg_cron 呼叫一次（Vercel Hobby 的 cron 一天只能跑一次）。
// 有設定 USAGE_CRON_SECRET 時必須帶 Bearer；沒設定時不需密鑰，但 20 分鐘內只會真的執行一次，
// 所以就算被別人呼叫也不會比排程多查 Micro。
export async function GET(request: Request) {
  const secret = process.env.USAGE_CRON_SECRET || '';
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || '', process.env.SUPABASE_SERVICE_ROLE_KEY || '');
  const { data: last } = await supabase
    .from('esim_usage_snapshots')
    .select('checked_at')
    .eq('source', 'cron')
    .order('checked_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (last?.checked_at && Date.now() - new Date(last.checked_at).getTime() < MIN_INTERVAL_MS) {
    return NextResponse.json({ ok: true, skipped: 'ran recently' }, { headers: { 'Cache-Control': 'no-store' } });
  }

  // 先回應，背景更新（呼叫端不用等）
  after(async () => {
    try {
      const { data: rows, error } = await supabase
        .from('products')
        .select('id, name, country, data_amount, validity_days, is_active')
        .in('id', DELIST_ONCE_IDS);
      if (error) throw new Error(error.message);
      const targets = (rows || []).filter(row => row.country === '台灣' && /10\s*mbps/i.test(`${row.name} ${row.data_amount}`));
      const count = targets.length === DELIST_ONCE_IDS.length ? await delistProducts(supabase, targets.map(row => row.id)) : 0;
      console.log('Delist Taiwan 10Mbps:', JSON.stringify({ found: rows?.length, matched: targets.length, delisted: count }));
    } catch (error) {
      console.error('Delist Taiwan 10Mbps failed:', error);
    }
    try {
      const result = await refreshAllActiveUsage(supabase);
      console.log('eSIM usage cron:', JSON.stringify(result));
    } catch (error) {
      console.error('eSIM usage cron failed:', error);
    }
    try {
      const balance = await checkSupplierBalanceAndAlert(supabase);
      console.log('Supplier balance check:', JSON.stringify(balance));
    } catch (error) {
      console.error('Supplier balance check failed:', error);
    }
    try {
      const discontinued = await runDailyDiscontinuedCheck(supabase);
      console.log('Discontinued plans check:', JSON.stringify(discontinued));
    } catch (error) {
      console.error('Discontinued plans check failed:', error);
    }
  });
  return NextResponse.json({ ok: true, started: true }, { headers: { 'Cache-Control': 'no-store' } });
}
