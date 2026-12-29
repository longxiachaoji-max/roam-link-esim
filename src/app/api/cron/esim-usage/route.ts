import { after, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { refreshAllActiveUsage } from '@/lib/esim-usage-snapshots';
import { checkSupplierBalanceAndAlert } from '@/lib/supplier-balance-alert';
import { fetchAllRows } from '@/lib/fetch-all-rows';
import { getSupplierCostRates } from '@/lib/supplier-cost-rates';
import { runDailyDiscontinuedCheck } from '@/lib/daily-discontinued-check';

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
      // 暫時：唯讀統計台灣方案毛利，不含任何客戶資料
      const rates = await getSupplierCostRates();
      const { data: products, error: productError } = await supabase.from('products')
        .select('data_amount, name, validity_days, price, is_active, supplier_cost_twd, supplier_cost_original, supplier_cost_currency')
        .eq('country', '台灣').order('id');
      if (productError) throw new Error(productError.message);
      const emit = (label: string, rows: string[]) => {
        for (let index = 0; index < rows.length; index += 40) console.log(`TWM ${label}:`, rows.slice(index, index + 40).join(';'));
      };
      console.log('TWM rates:', JSON.stringify(rates));
      emit('P', (products || []).filter(row => row.is_active).map(row => [row.data_amount, row.validity_days, row.price, row.supplier_cost_twd, row.supplier_cost_original, row.supplier_cost_currency].join('|')));
      const { data: items, error: itemError } = await fetchAllRows((from, to) => supabase.from('order_items')
        .select('id, price, products!inner(country, data_amount, validity_days, supplier_cost_twd), orders!inner(created_at, total_amount, payment_method, payment_status, order_status, order_items(price)), e_sim_inventory(cost)')
        .eq('products.country', '台灣').order('id').range(from, to));
      if (itemError) throw new Error(itemError.message);
      const groups = new Map<string, number[]>();
      for (const raw of items || []) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const item = raw as any;
        const order = item.orders;
        const listTotal = (order.order_items || []).reduce((sum: number, row: { price: number }) => sum + Number(row.price || 0), 0);
        const paid = listTotal > 0 ? Number(item.price || 0) * Number(order.total_amount || 0) / listTotal : 0;
        const inventoryCost = Number(item.e_sim_inventory?.cost || 0);
        const key = [String(order.created_at).slice(0, 7), order.payment_method, order.payment_status, order.order_status, item.products.data_amount, item.products.validity_days].join('|');
        const current = groups.get(key) || [0, 0, 0, 0, 0, 0];
        current[0] += 1; current[1] += Number(item.price || 0); current[2] += paid; current[3] += inventoryCost;
        current[4] += inventoryCost > 0 ? 0 : 1; current[5] += Number(item.products.supplier_cost_twd || 0);
        groups.set(key, current);
      }
      emit('S', Array.from(groups, ([key, value]) => `${key}|${value.map(number => Math.round(number * 10) / 10).join('|')}`));
      console.log('TWM done');
    } catch (error) {
      console.error('TWM failed:', error);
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
