import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllRows } from '@/lib/fetch-all-rows';

const CHUNK = 100;

function chunks<T>(items: T[]) {
  return Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, index) => items.slice(index * CHUNK, (index + 1) * CHUNK));
}

// 找出曾經賣出過的商品。這些商品刪除後，會員的訂單紀錄會失去方案名稱與安裝資料，所以只能下架不能刪除。
export async function getProductIdsWithOrders(supabase: SupabaseClient, productIds: string[]) {
  const used = new Set<string>();
  for (const ids of chunks(productIds)) {
    const direct = await fetchAllRows((from, to) => supabase
      .from('order_items').select('product_id').in('product_id', ids)
      .order('id', { ascending: true }).range(from, to));
    if (direct.error) throw new Error(direct.error.message);
    for (const row of direct.data || []) used.add(String(row.product_id));

    const inventory = await fetchAllRows((from, to) => supabase
      .from('e_sim_inventory').select('id, product_id').in('product_id', ids)
      .order('id', { ascending: true }).range(from, to));
    if (inventory.error) throw new Error(inventory.error.message);
    const productByInventory = new Map((inventory.data || []).map(row => [String(row.id), String(row.product_id)]));
    for (const inventoryIds of chunks([...productByInventory.keys()])) {
      const { data, error } = await supabase.from('order_items').select('inventory_id').in('inventory_id', inventoryIds);
      if (error) throw new Error(error.message);
      for (const row of data || []) {
        const productId = productByInventory.get(String(row.inventory_id));
        if (productId) used.add(productId);
      }
    }
  }
  return used;
}
