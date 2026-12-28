import { after, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { refreshAllActiveUsage } from '@/lib/esim-usage-snapshots';
import { checkSupplierBalanceAndAlert } from '@/lib/supplier-balance-alert';
import { scanSupplierPlans } from '@/lib/microesim-discontinued';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const RECHECK_IDS = ["00cb91ae-fe1d-4ed9-bf3c-29e51b00b278", "0e60110b-e3bc-4424-b2fe-53eec0f4c4e4", "1c61cfd7-c293-411c-add2-e66b9a2cfa9b", "23bd1c54-4b57-4d01-a5a0-836b9cdce1c7", "31f37dff-adda-4da5-8102-8fc72e0b1b12", "3c9533e0-2f4f-4ea1-bfec-9b439cbc4cdc", "3e691a9e-4935-4694-9b70-6bd0a301c577", "46233cbb-136f-481a-8acd-268d9c623275", "46937304-17ec-42ff-83dc-143968fcf8b7", "4f7bef4a-105e-496c-9c67-fa245385d68b", "6b25f826-db21-4b12-89ea-bd4c35467093", "958959cc-fb34-4cd4-bf8d-47a3c738fa78", "ac90ea00-abbe-4be7-8929-633aada7efd3", "afa329b8-df91-4646-90d0-65a7c9f226e7", "c7c0c354-e4da-4b64-9efd-aa15d7c20b05", "d5c186ec-7cf8-4289-a5ab-421b233a23d2", "eedba0e5-394a-4825-9d9f-354c9e96131e", "f0a2e0c7-a748-4b35-9eee-65e226a5baa2", "f0b29de4-ad89-4783-a930-6bbfaf931c0a", "fef5a359-53dd-4ad8-b9d9-5fabc13bb20d"];

const RECHECK_NAMES = ["新加坡 高速上網 7天/吃到飽", "韓國 高速上網 8天/吃到飽", "韓國 高速上網 20天/吃到飽", "韓國 高速上網 1天/吃到飽", "韓國 高速上網 15天/吃到飽", "菲律賓 高速上網 15天/吃到飽", "新加坡 高速上網 15天/吃到飽", "韓國 高速上網 4天/吃到飽", "韓國 高速上網 30天/吃到飽", "新加坡 高速上網 5天/吃到飽", "韓國 高速上網 2天/吃到飽", "韓國 高速上網 10天/吃到飽", "菲律賓 高速上網 7天/吃到飽", "日本 本地網路DOCOMO(IIJ) 高速上網 1天/吃到飽", "韓國 高速上網 5天/吃到飽", "菲律賓 高速上網 1天/吃到飽", "新加坡 高速上網 3天/吃到飽", "韓國 高速上網 3天/吃到飽", "菲律賓 高速上網 20天/吃到飽", "新加坡 高速上網 1天/吃到飽", "菲律賓 高速上網 10天/吃到飽", "菲律賓 高速上網 5天/吃到飽", "韓國 高速上網 25天/吃到飽", "韓國 高速上網 6天/吃到飽", "菲律賓 高速上網 3天/吃到飽", "新加坡 高速上網 10天/吃到飽", "菲律賓 高速上網 30天/吃到飽", "韓國 高速上網 7天/吃到飽", "泰國 本地網路TRUE 高速上網 15天/吃到飽"];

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
      // 一次性：把誤判下架、但供應商仍在賣的方案恢復上架（期間暫停每日自動下架）
      const columns = 'id, name, country, supplier_plan_id, is_active';
      const [byId, byName] = await Promise.all([
        supabase.from('products').select(columns).in('id', RECHECK_IDS).eq('is_active', false),
        supabase.from('products').select(columns).in('name', RECHECK_NAMES).eq('is_active', false).not('supplier_plan_id', 'is', null)
      ]);
      if (byId.error || byName.error) throw new Error((byId.error || byName.error)?.message);
      const nameCounts = new Map<string, number>();
      for (const row of byName.data || []) nameCounts.set(row.name, (nameCounts.get(row.name) || 0) + 1);
      const ambiguous = (byName.data || []).filter(row => !RECHECK_IDS.includes(row.id) && (nameCounts.get(row.name) || 0) > 1);
      const rows = [
        ...(byId.data || []),
        ...(byName.data || []).filter(row => !RECHECK_IDS.includes(row.id) && nameCounts.get(row.name) === 1)
      ];
      console.log('Recheck rows:', JSON.stringify({ byId: byId.data?.length, byName: byName.data?.length, ambiguous: ambiguous.map(row => [row.id, row.name]) }));
      const { plans, passes, total } = await scanSupplierPlans({ allPasses: true });
      console.log('Recheck passes:', JSON.stringify({ total, passes }));
      const found = rows.filter(row => plans.has(row.supplier_plan_id));
      const onSale = found.filter(row => String(plans.get(row.supplier_plan_id)?.status ?? '1') === '1');
      const { data: restored, error: restoreError } = await supabase
        .from('products').update({ is_active: true }).in('id', onSale.map(row => row.id)).eq('is_active', false).select('id');
      if (restoreError) throw new Error(restoreError.message);
      console.log('Recheck result:', JSON.stringify({ rows: rows.length, found: found.length, onSale: onSale.length, restored: restored?.length }));
      console.log('Recheck restored:', onSale.map(row => row.name).join(' | '));
      console.log('Recheck missing:', rows.filter(row => !plans.has(row.supplier_plan_id)).map(row => row.name).join(' | '));
    } catch (error) {
      console.error('Recheck failed:', error);
    }
  });
  return NextResponse.json({ ok: true, started: true }, { headers: { 'Cache-Control': 'no-store' } });
}
