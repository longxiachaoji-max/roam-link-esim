import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { fetchAllRows } from '@/lib/fetch-all-rows';
import { adminApiGuard } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

// 目前網站上架中的供應商方案 ID，給方案庫標示「已上架」用
export async function GET(request: Request) {
  const denied = await adminApiGuard(request);
  if (denied) return denied;
  try {
    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || '', process.env.SUPABASE_SERVICE_ROLE_KEY || '');
    const { data, error } = await fetchAllRows((from, to) => supabase
      .from('products')
      .select('supplier_plan_id')
      .eq('is_active', true)
      .not('supplier_plan_id', 'is', null)
      .order('id', { ascending: true })
      .range(from, to));
    if (error) throw new Error(error.message);
    const planIds = Array.from(new Set((data || []).map(row => String(row.supplier_plan_id || '').trim()).filter(Boolean)));
    return NextResponse.json({ planIds }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '讀取上架狀態失敗' }, { status: 500 });
  }
}
