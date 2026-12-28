import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { findDiscontinuedProducts } from '@/lib/microesim-discontinued';
import { adminApiGuard } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// 只列出供應商已停售的上架商品，不做任何修改
export async function GET(request: Request) {
  const denied = await adminApiGuard(request);
  if (denied) return denied;
  try {
    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || '', process.env.SUPABASE_SERVICE_ROLE_KEY || '');
    const { scanned, checked, discontinued } = await findDiscontinuedProducts(supabase);
    return NextResponse.json({ scanned, checked, discontinued });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '檢查供應商下架失敗' }, { status: 500 });
  }
}
