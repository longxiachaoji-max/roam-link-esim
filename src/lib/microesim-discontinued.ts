import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllRows } from '@/lib/fetch-all-rows';
import { fetchMicroesimPlanPage, type MicroesimPlan } from '@/lib/microesim';

export interface DiscontinuedProduct {
  id: string;
  name: string;
  country: string;
  supplier_plan_id: string;
}

// 讀取供應商完整方案清單。只要有一頁沒讀到就丟錯，避免把「沒讀到」誤判成「已下架」。
async function fetchCompleteSupplierPlans() {
  const first = await fetchMicroesimPlanPage(1, 500);
  const totalPages = Number(first.totalPages || 1);
  const plans: MicroesimPlan[] = [...(first.list || [])];
  for (let page = 2; page <= totalPages; page += 4) {
    const pages = Array.from({ length: Math.min(4, totalPages - page + 1) }, (_, index) => page + index);
    const results = await Promise.all(pages.map(pageNo => fetchMicroesimPlanPage(pageNo, 500)));
    for (const result of results) {
      if (!result.list?.length) throw new Error('供應商方案清單讀取不完整，請稍後再試');
      plans.push(...result.list);
    }
  }
  const total = Number(first.total || 0);
  if (!plans.length || plans.length < total) {
    throw new Error(`供應商方案清單讀取不完整（${plans.length}/${total}），請稍後再試`);
  }
  return plans;
}

// 找出「網站上架中，但供應商清單已經沒有」的方案
export async function findDiscontinuedProducts(supabase: SupabaseClient) {
  const [plans, { data, error }] = await Promise.all([
    fetchCompleteSupplierPlans(),
    fetchAllRows((from, to) => supabase
      .from('products')
      .select('id, name, country, supplier_plan_id')
      .eq('is_active', true)
      .not('supplier_plan_id', 'is', null)
      .order('id', { ascending: true })
      .range(from, to))
  ]);
  if (error) throw new Error(error.message);

  const supplierIds = new Set(plans.map(plan => plan.channel_dataplan_id));
  const statusById = new Map(plans.map(plan => [plan.channel_dataplan_id, String(plan.status ?? '')]));
  const linked = ((data || []) as DiscontinuedProduct[]).filter(product => product.supplier_plan_id);
  const statusCounts: Record<string, number> = {};
  for (const product of linked) {
    const status = statusById.get(product.supplier_plan_id) ?? '(不在清單)';
    statusCounts[status] = (statusCounts[status] || 0) + 1;
  }
  // 支援續約（同一張 eSIM 再買一次相同方案）的上架商品數，依國家統計；true/false/unknown
  const renewById = new Map(plans.map(plan => [plan.channel_dataplan_id, plan.can_renew]));
  const renewByCountry: Record<string, string> = {};
  for (const country of new Set(linked.map(product => product.country))) {
    const values = linked.filter(product => product.country === country).map(product => renewById.get(product.supplier_plan_id));
    renewByCountry[country] = `${values.filter(value => value === true).length}/${values.filter(value => value === false).length}/${values.filter(value => value === undefined).length}`;
  }
  return {
    renewByCountry,
    scanned: plans.length,
    checked: linked.length,
    statusCounts,
    discontinued: linked.filter(product => !supplierIds.has(product.supplier_plan_id))
  };
}

// 只把 is_active 改成 false：商品資料保留，會員的訂單與使用紀錄不受影響
export async function delistProducts(supabase: SupabaseClient, ids: string[]) {
  let delisted = 0;
  for (let index = 0; index < ids.length; index += 100) {
    const { data, error } = await supabase
      .from('products')
      .update({ is_active: false })
      .in('id', ids.slice(index, index + 100))
      .select('id');
    if (error) throw new Error(error.message);
    delisted += data?.length || 0;
  }
  return delisted;
}
