import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { delistProducts } from '@/lib/microesim-discontinued';
import { adminApiGuard } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

// 批量下架：商品保留，會員訂單紀錄不受影響
export async function POST(request: Request) {
  const denied = await adminApiGuard(request);
  if (denied) return denied;
  try {
    const body = await request.json().catch(() => ({}));
    const ids: string[] = Array.isArray(body.ids)
      ? [...new Set<string>(body.ids.map((id: unknown) => String(id || '').trim()).filter(Boolean))]
      : [];
    if (!ids.length) return NextResponse.json({ error: '沒有選擇商品' }, { status: 400 });

    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || '', process.env.SUPABASE_SERVICE_ROLE_KEY || '');
    const delisted = await delistProducts(supabase, ids);
    return NextResponse.json({ success: true, delisted });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '批量下架失敗' }, { status: 500 });
  }
}
