import { after, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { refreshAllActiveUsage } from '@/lib/esim-usage-snapshots';
import { delistProducts, findDiscontinuedProducts } from '@/lib/microesim-discontinued';
import { fetchMicroesimDeviceDetail } from '@/lib/microesim';
import { checkSupplierBalanceAndAlert } from '@/lib/supplier-balance-alert';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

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
      const { scanned, checked, statusCounts, renewByCountry, discontinued } = await findDiscontinuedProducts(supabase);
      const byCountry: Record<string, number> = {};
      for (const product of discontinued) byCountry[product.country] = (byCountry[product.country] || 0) + 1;
      console.log('Discontinued plan check:', JSON.stringify({ scanned, checked, statusCounts, count: discontinued.length, byCountry, renewByCountry }));
      console.log('Discontinued plan names:', discontinued.map(product => product.name).join(' | ').slice(0, 3500));
      if (discontinued.length > 0 && discontinued.length <= 40) {
        const delisted = await delistProducts(supabase, discontinued.map(product => product.id));
        console.log('Discontinued plans delisted:', JSON.stringify({ delisted, ids: discontinued.map(product => product.id) }));
      }
    } catch (error) {
      console.error('Discontinued plan check failed:', error);
    }
    try {
      // 一次性唯讀查詢：台灣卡的續約截止時間
      const { data: cards } = await supabase
        .from('e_sim_inventory')
        .select('iccid, microesim_topup_id, microesim_usage_cache, products!inner(name, country)')
        .eq('products.country', '台灣')
        .not('microesim_topup_id', 'is', null)
        .not('iccid', 'is', null)
        .order('created_at', { ascending: false })
        .limit(40);
      const rows: string[] = [];
      for (const card of cards || []) {
        const product = (Array.isArray(card.products) ? card.products[0] : card.products) as { name?: string } | null;
        const detail = await fetchMicroesimDeviceDetail(card.microesim_topup_id, card.iccid).catch(() => null);
        rows.push([product?.name, (card.microesim_usage_cache as { status?: string } | null)?.status, detail?.status, detail?.create_time, detail?.active_time, detail?.expire_time, detail?.can_renew, detail?.renew_deadline, detail?.renew_error_code].map(value => value ?? '-').join(','));
        await new Promise(resolve => setTimeout(resolve, 700));
      }
      for (let index = 0; index < rows.length; index += 15) console.log('Taiwan renew check:', rows.slice(index, index + 15).join(' | '));
      if (!rows.length) console.log('Taiwan renew check: no cards');
    } catch (error) {
      console.error('Taiwan renew check: failed', error);
    }
  });
  return NextResponse.json({ ok: true, started: true }, { headers: { 'Cache-Control': 'no-store' } });
}
