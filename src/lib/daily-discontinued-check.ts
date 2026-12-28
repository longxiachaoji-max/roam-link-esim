import type { SupabaseClient } from '@supabase/supabase-js';
import { delistProducts, findDiscontinuedProducts, type DiscontinuedProduct } from '@/lib/microesim-discontinued';
import { escapeTelegramHtml, getTelegramNotificationSettings, sendTelegramMessage } from '@/lib/order-alerts';

// 每天台灣時間這個時間之後的第一次排程執行；讀取失敗會在下次排程（30 分鐘後）重試
const START_HOUR = 9;
// 到這個時間還是失敗才通知，避免供應商短暫連不上就打擾
const FAILURE_NOTICE_HOUR = 12;
// 一次超過這個數量就不自動下架，改成通知管理員人工確認（可能是供應商清單異常）
const MAX_AUTO_DELIST = 50;
const MAX_LISTED_NAMES = 30;
const STATE_PATTERN = /\n?<!--DISCONTINUED_CHECK:([^>]*?)-->\n?/;

interface CheckState {
  lastDoneDate?: string;
  lastFailureNoticeDate?: string;
  // 上一次檢查時不在供應商清單的商品；下一次檢查仍不在才下架
  pendingIds?: string[];
}

function getTaipeiNow() {
  const shifted = new Date(Date.now() + 8 * 60 * 60 * 1000);
  return { date: shifted.toISOString().slice(0, 10), hour: shifted.getUTCHours() };
}

async function readState(supabase: SupabaseClient) {
  const { data, error } = await supabase.from('site_settings').select('usage_guide, updated_at').eq('id', 'main').single();
  if (error) throw new Error(error.message);
  const usageGuide = String(data?.usage_guide || '');
  let state: CheckState = {};
  try {
    const match = usageGuide.match(STATE_PATTERN);
    if (match?.[1]) state = JSON.parse(Buffer.from(match[1], 'base64').toString('utf8')) as CheckState;
  } catch {
    state = {};
  }
  return { state, usageGuide, updatedAt: (data?.updated_at as string | null) ?? null };
}

// 只在設定沒被別人同時改過時寫入，避免蓋掉其他後台設定；失敗就重讀再試
async function saveState(supabase: SupabaseClient, patch: CheckState) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { state, usageGuide, updatedAt } = await readState(supabase);
    const value = Buffer.from(JSON.stringify({ ...state, ...patch })).toString('base64');
    const marker = `\n<!--DISCONTINUED_CHECK:${value}-->\n`;
    const nextGuide = STATE_PATTERN.test(usageGuide) ? usageGuide.replace(STATE_PATTERN, marker) : `${usageGuide}${marker}`;
    let query = supabase.from('site_settings').update({ usage_guide: nextGuide, updated_at: new Date().toISOString() }).eq('id', 'main');
    query = updatedAt ? query.eq('updated_at', updatedAt) : query.is('updated_at', null);
    const { data, error } = await query.select('id');
    if (error) throw new Error(error.message);
    if (data?.length) return;
  }
  console.error('Discontinued check: could not save state');
}

function getAdminProductsUrl() {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://firstesim.space').replace(/\/$/, '');
  return `${siteUrl}/admin/products`;
}

function listProducts(products: DiscontinuedProduct[]) {
  const lines = products.slice(0, MAX_LISTED_NAMES).map(product => `• ${escapeTelegramHtml(`${product.country}｜${product.name}`.slice(0, 90))}`);
  if (products.length > MAX_LISTED_NAMES) lines.push(`…另外還有 ${products.length - MAX_LISTED_NAMES} 個`);
  return lines;
}

async function notify(supabase: SupabaseClient, lines: string[]) {
  const telegram = await getTelegramNotificationSettings(supabase);
  return sendTelegramMessage(telegram, lines, 'Failed to send discontinued plans Telegram alert');
}

// 每天比對一次供應商方案清單，自動下架連續兩天都不在清單的方案並用 Telegram 通知
export async function runDailyDiscontinuedCheck(supabase: SupabaseClient) {
  const now = getTaipeiNow();
  if (now.hour < START_HOUR) return { skipped: 'too early' };
  const { state } = await readState(supabase);
  if (state.lastDoneDate === now.date) return { skipped: 'done today' };

  try {
    const { scanned, checked, discontinued } = await findDiscontinuedProducts(supabase);
    let delisted = 0;
    let notified = false;
    const pendingIds = new Set(state.pendingIds || []);
    // 供應商清單曾短暫漏掉仍在賣的方案，所以要連續兩天都不在清單才下架
    const confirmed = discontinued.filter(product => pendingIds.has(product.id));

    if (discontinued.length > MAX_AUTO_DELIST) {
      notified = await notify(supabase, [
        '<b>⚠️ 停售方案數量異常，尚未下架</b>',
        `供應商清單少了 ${discontinued.length} 個上架中的方案，超過 ${MAX_AUTO_DELIST} 個，可能是供應商資料異常，所以沒有自動下架。`,
        '請到商品管理按「檢查供應商下架」，看過名單再確認。',
        `後台：${getAdminProductsUrl()}`
      ]);
    } else if (confirmed.length) {
      delisted = await delistProducts(supabase, confirmed.map(product => product.id));
      notified = await notify(supabase, [
        `<b>📦 已自動下架 ${delisted} 個停售方案</b>`,
        '以下方案連續兩天不在供應商清單，會員的訂單紀錄不受影響：',
        ...listProducts(confirmed),
        `後台：${getAdminProductsUrl()}`
      ]);
    }

    // 數量異常時不列入待確認，避免隔天直接下架
    const nextPending = discontinued.length > MAX_AUTO_DELIST
      ? []
      : discontinued.filter(product => !pendingIds.has(product.id)).map(product => product.id);
    await saveState(supabase, { lastDoneDate: now.date, pendingIds: nextPending });
    return { scanned, checked, missing: discontinued.map(product => product.id), pending: nextPending.length, delisted, notified };
  } catch (error) {
    if (now.hour >= FAILURE_NOTICE_HOUR && state.lastFailureNoticeDate !== now.date) {
      const sent = await notify(supabase, [
        '<b>⚠️ 今天還無法檢查停售方案</b>',
        '讀取供應商清單或更新商品時失敗，系統會每 30 分鐘自動重試。',
        `後台：${getAdminProductsUrl()}`
      ]);
      if (sent) await saveState(supabase, { lastFailureNoticeDate: now.date });
    }
    throw error;
  }
}
