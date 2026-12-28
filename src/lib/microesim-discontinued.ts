import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllRows } from '@/lib/fetch-all-rows';
import { fetchMicroesimPlanPage, type MicroesimPlan } from '@/lib/microesim';

export interface DiscontinuedProduct {
  id: string;
  name: string;
  country: string;
  supplier_plan_id: string;
}

// 供應商的分頁順序會變動：同一輪讀取可能有方案重複、有方案漏掉，但總筆數看起來仍然正確。
// 所以要用「不重複的方案數」判斷是否讀完整，並用不同的每頁筆數重複讀取、合併結果。
const PAGE_SIZES = [500, 450, 400, 350];

async function fetchSupplierPlanPass(pageSize: number) {
  const first = await fetchMicroesimPlanPage(1, pageSize);
  const totalPages = Number(first.totalPages || 1);
  const plans: MicroesimPlan[] = [...(first.list || [])];
  for (let page = 2; page <= totalPages; page += 4) {
    const pages = Array.from({ length: Math.min(4, totalPages - page + 1) }, (_, index) => page + index);
    const results = await Promise.all(pages.map(pageNo => fetchMicroesimPlanPage(pageNo, pageSize)));
    for (const result of results) plans.push(...(result.list || []));
  }
  return { total: Number(first.total || 0), plans };
}

export async function scanSupplierPlans(options: { allPasses?: boolean } = {}) {
  const plans = new Map<string, MicroesimPlan>();
  const passes: { pageSize: number; total: number; rows: number; unique: number; merged: number }[] = [];
  let total = 0;
  for (const pageSize of PAGE_SIZES) {
    const pass = await fetchSupplierPlanPass(pageSize);
    for (const plan of pass.plans) plans.set(plan.channel_dataplan_id, plan);
    total = Math.max(total, pass.total);
    passes.push({
      pageSize,
      total: pass.total,
      rows: pass.plans.length,
      unique: new Set(pass.plans.map(plan => plan.channel_dataplan_id)).size,
      merged: plans.size
    });
    if (!options.allPasses && total > 0 && plans.size >= total) break;
  }
  return { plans, passes, total, complete: total > 0 && plans.size >= total };
}

// 合併後仍不完整就丟錯，避免把「沒讀到」誤判成「已下架」
async function fetchCompleteSupplierPlans() {
  const { plans, passes, total, complete } = await scanSupplierPlans();
  if (!complete) {
    console.error('MicroEsim plan list incomplete:', JSON.stringify(passes));
    throw new Error(`供應商方案清單讀取不完整（${plans.size}/${total}），請稍後再試`);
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

  const linked = ((data || []) as DiscontinuedProduct[]).filter(product => product.supplier_plan_id);
  return {
    scanned: plans.size,
    checked: linked.length,
    discontinued: linked.filter(product => !plans.has(product.supplier_plan_id))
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
