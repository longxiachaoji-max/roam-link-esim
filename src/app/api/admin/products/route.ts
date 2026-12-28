import { getProductIdsWithOrders } from '@/lib/products-with-orders';
import { delistProducts } from '@/lib/microesim-discontinued';
import { fetchAllRows } from '@/lib/fetch-all-rows';
import { NextResponse } from 'next/server';
import { adminApiGuard } from '@/lib/server-auth';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const supabase = createClient(supabaseUrl, supabaseKey);

async function fetchProductsWithOptionalColumns() {
  const baseColumns = 'id, name, description, price, country, data_amount, validity_days, is_active, created_at';
  const supplierFallback = {
    supplier: null,
    supplier_plan_id: null,
    supplier_plan_name: null
  };
  const attempts = [
    {
      select: `id, name, description, internal_note, network_type, carrier_names, price, supplier, supplier_plan_id, supplier_plan_name, supplier_cost_twd, country, data_amount, validity_days, is_active, created_at`,
      map: (products: any[]) => products
    },
    {
      select: `id, name, description, internal_note, price, supplier, supplier_plan_id, supplier_plan_name, country, data_amount, validity_days, is_active, created_at`,
      map: (products: any[]) => products.map(product => ({ ...product, network_type: null, carrier_names: null, supplier_cost_twd: null }))
    },
    {
      select: `${baseColumns}, supplier_cost_twd`,
      map: (products: any[]) => products.map(product => ({ ...product, internal_note: null, network_type: null, carrier_names: null, ...supplierFallback }))
    },
    {
      select: `${baseColumns}, internal_note`,
      map: (products: any[]) => products.map(product => ({ ...product, network_type: null, carrier_names: null, supplier_cost_twd: null, ...supplierFallback }))
    },
    {
      select: baseColumns,
      map: (products: any[]) => products.map(product => ({ ...product, internal_note: null, network_type: null, carrier_names: null, supplier_cost_twd: null, ...supplierFallback }))
    }
  ];

  let lastError: any = null;
  for (const attempt of attempts) {
    const result = await fetchAllRows<any, { message: string }>((from, to) => supabase
      .from('products')
      .select(attempt.select)
      .order('country', { ascending: true })
      .order('price', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to));

    if (!result.error) {
      return { data: attempt.map(result.data || []), error: null };
    }

    lastError = result.error;
    if (!/column|internal_note|network_type|carrier_names|supplier_|supplier_cost_twd/i.test(result.error.message || '')) break;
  }

  return { data: null, error: lastError };
}

// GET - 取得所有商品，按 country 排序
export async function GET(request: Request) {
  const denied = await adminApiGuard(request);
  if (denied) return denied;
  try {
    const { data, error } = await fetchProductsWithOptionalColumns();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // 計算各商品的庫存數量
    const { data: inventoryCounts } = await fetchAllRows((from, to) => supabase
      .from('e_sim_inventory')
      .select('product_id, status')
      .order('id', { ascending: true })
      .range(from, to));

    const stockMap: Record<string, { available: number; total: number }> = {};
    if (inventoryCounts) {
      for (const inv of inventoryCounts) {
        if (!stockMap[inv.product_id]) {
          stockMap[inv.product_id] = { available: 0, total: 0 };
        }
        stockMap[inv.product_id].total++;
        if (inv.status === 'AVAILABLE') {
          stockMap[inv.product_id].available++;
        }
      }
    }

    const productsWithStock = (data || []).map((p: any) => ({
      ...p,
      stock: stockMap[p.id] || { available: 0, total: 0 }
    }));

    return NextResponse.json({ products: productsWithStock });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - 新增商品
export async function POST(request: Request) {
  const denied = await adminApiGuard(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const { name, country, data_amount, validity_days, price, description, internal_note, network_type, carrier_names } = body;

    if (!name || !country || !validity_days || price === undefined) {
      return NextResponse.json({ error: '缺少必要欄位 (name, country, validity_days, price)' }, { status: 400 });
    }

    const insertPayload: any = {
      name,
      country,
      data_amount: data_amount || '',
      validity_days: Number(validity_days),
      price: Number(price),
      description: description || null,
      internal_note: internal_note || null,
      network_type: network_type || null,
      carrier_names: carrier_names || null
    };

    let { data, error } = await supabase
      .from('products')
      .insert(insertPayload)
      .select()
      .single();

    if (error && /internal_note|network_type|carrier_names|column/i.test(error.message || '')) {
      delete insertPayload.internal_note;
      delete insertPayload.network_type;
      delete insertPayload.carrier_names;
      const fallback = await supabase
        .from('products')
        .insert(insertPayload)
        .select()
        .single();
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// PUT - 更新商品
export async function PUT(request: Request) {
  const denied = await adminApiGuard(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const { id, name, country, data_amount, validity_days, price, description, internal_note, network_type, carrier_names, is_active } = body;

    if (!id) {
      return NextResponse.json({ error: '缺少 ID' }, { status: 400 });
    }

    const updateData: any = {};
    if (name !== undefined) updateData.name = name;
    if (country !== undefined) updateData.country = country;
    if (data_amount !== undefined) updateData.data_amount = data_amount;
    if (validity_days !== undefined) updateData.validity_days = Number(validity_days);
    if (price !== undefined) updateData.price = Number(price);
    if (description !== undefined) updateData.description = description;
    if (internal_note !== undefined) updateData.internal_note = internal_note;
    if (network_type !== undefined) updateData.network_type = network_type || null;
    if (carrier_names !== undefined) updateData.carrier_names = carrier_names || null;
    if (is_active !== undefined) updateData.is_active = is_active;

    let { error } = await supabase
      .from('products')
      .update(updateData)
      .eq('id', id);

    if (error && /internal_note|network_type|carrier_names|column/i.test(error.message || '')) {
      delete updateData.internal_note;
      delete updateData.network_type;
      delete updateData.carrier_names;
      const fallback = await supabase
        .from('products')
        .update(updateData)
        .eq('id', id);
      error = fallback.error;
    }

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE - 刪除商品（會連帶刪除庫存，因為 FK ON DELETE CASCADE）
export async function DELETE(request: Request) {
  const denied = await adminApiGuard(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: '缺少 ID' }, { status: 400 });
    }

    // 賣出過的商品改為下架，保留會員的訂單與使用紀錄
    if ((await getProductIdsWithOrders(supabase, [id])).has(id)) {
      await delistProducts(supabase, [id]);
      return NextResponse.json({ success: true, delisted: 1, warning: '這個商品有會員訂單，已改為下架並保留，會員仍看得到紀錄' });
    }

    const { data: inventoryData } = await supabase
      .from('e_sim_inventory')
      .select('id')
      .eq('product_id', id);

    const inventoryCount = inventoryData?.length || 0;

    // 清除 order_items 中的 product_id 參照 (FK 已改為 ON DELETE SET NULL，但保險起見先清)
    await supabase
      .from('order_items')
      .update({ product_id: null })
      .eq('product_id', id);

    if (inventoryCount > 0) {
      const inventoryIds = inventoryData!.map((inv: any) => inv.id);
      await supabase
        .from('order_items')
        .update({ inventory_id: null })
        .in('inventory_id', inventoryIds);
    }

    const { error } = await supabase
      .from('products')
      .delete()
      .eq('id', id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ 
      success: true, 
      deletedInventoryCount: inventoryCount,
      warning: inventoryCount > 0 ? `已連帶刪除 ${inventoryCount} 筆庫存` : undefined
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
