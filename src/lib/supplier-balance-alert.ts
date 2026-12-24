import { Resend } from 'resend';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchMicroesimAccountBalance } from '@/lib/microesim';
import { getHkdPerUsd } from '@/lib/fx-rates';
import { getSupplierCostRates } from '@/lib/supplier-cost-rates';
import { escapeTelegramHtml, getTelegramNotificationSettings, sendTelegramMessage } from '@/lib/order-alerts';

// MicroEsim 餘額換算台幣低於這個金額就提醒（每 24 小時最多提醒一次，回升後重置）
export const SUPPLIER_BALANCE_ALERT_TWD = 2000;
const REMIND_INTERVAL_MS = 24 * 60 * 60 * 1000;
// 上次提醒時間存在 site_settings.usage_guide 的註解標記裡（同其他後台設定的做法）
const STATE_PATTERN = /\n?<!--SUPPLIER_BALANCE_ALERT:([^>]*?)-->\n?/;
const NOTIFICATION_CONFIG_PATTERN = /\n?<!--NOTIFICATION_SETTINGS:([\s\S]*?)-->\n?/;

interface AlertState {
  lastAlertAt?: string | null;
}

async function getAlertEmail(supabase: SupabaseClient) {
  const fallback = process.env.ORDER_NOTIFY_EMAIL || process.env.ADMIN_NOTIFY_EMAIL || '';
  try {
    const { data } = await supabase.from('site_settings').select('usage_guide').eq('id', 'main').single();
    const match = (data?.usage_guide || '').match(NOTIFICATION_CONFIG_PATTERN);
    if (!match?.[1]) return fallback;
    const config = JSON.parse(Buffer.from(match[1], 'base64').toString('utf8')) as { order_notify_email?: string };
    return config.order_notify_email || fallback;
  } catch {
    return fallback;
  }
}

export async function getSupplierBalanceTwd() {
  const [balance, fx, rates] = await Promise.all([fetchMicroesimAccountBalance(), getHkdPerUsd(), getSupplierCostRates()]);
  const amount = Number(balance.balance);
  const usd = balance.currency === 'HKD' ? amount / fx.rate : amount;
  return { usd, twd: usd * rates.usdRate, rate: rates.usdRate };
}

async function readState(supabase: SupabaseClient) {
  const { data } = await supabase.from('site_settings').select('usage_guide, updated_at').eq('id', 'main').single();
  const usageGuide = String(data?.usage_guide || '');
  const match = usageGuide.match(STATE_PATTERN);
  let state: AlertState = {};
  try {
    if (match?.[1]) state = JSON.parse(Buffer.from(match[1], 'base64').toString('utf8')) as AlertState;
  } catch {
    state = {};
  }
  return { state, usageGuide, updatedAt: (data?.updated_at as string | null) ?? null };
}

// 只在設定沒被別人同時改過時寫入，避免蓋掉其他後台設定；失敗就重讀再試
async function saveState(supabase: SupabaseClient, value: AlertState) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { usageGuide, updatedAt } = await readState(supabase);
    const marker = `\n<!--SUPPLIER_BALANCE_ALERT:${Buffer.from(JSON.stringify(value)).toString('base64')}-->\n`;
    const nextGuide = STATE_PATTERN.test(usageGuide) ? usageGuide.replace(STATE_PATTERN, marker) : `${usageGuide}${marker}`;
    let query = supabase.from('site_settings').update({ usage_guide: nextGuide, updated_at: new Date().toISOString() }).eq('id', 'main');
    query = updatedAt ? query.eq('updated_at', updatedAt) : query.is('updated_at', null);
    const { data, error } = await query.select('id');
    if (error) throw error;
    if (data?.length) return;
  }
}

export async function checkSupplierBalanceAndAlert(supabase: SupabaseClient) {
  const balance = await getSupplierBalanceTwd();
  if (!Number.isFinite(balance.twd)) return { low: false, twd: null, alerted: false };

  const { state } = await readState(supabase);

  if (balance.twd >= SUPPLIER_BALANCE_ALERT_TWD) {
    if (state.lastAlertAt) await saveState(supabase, { lastAlertAt: null });
    return { low: false, twd: Math.round(balance.twd), alerted: false };
  }

  const lastAlertAt = state.lastAlertAt ? new Date(state.lastAlertAt).getTime() : 0;
  if (lastAlertAt && Date.now() - lastAlertAt < REMIND_INTERVAL_MS) {
    return { low: true, twd: Math.round(balance.twd), alerted: false };
  }

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://firstesim.space').replace(/\/$/, '');
  const adminUrl = `${siteUrl}/admin/supplier-topups`;
  const thresholdText = `NT$${SUPPLIER_BALANCE_ALERT_TWD.toLocaleString('zh-TW')}`;
  const twdText = `NT$${Math.round(balance.twd).toLocaleString('zh-TW')}`;
  const usdText = `US$${balance.usd.toFixed(2)}`;

  const telegram = await getTelegramNotificationSettings(supabase);
  let sent = await sendTelegramMessage(telegram, [
    '<b>⚠️ MicroEsim 餘額不足</b>',
    `目前餘額：約 ${escapeTelegramHtml(twdText)}（${escapeTelegramHtml(usdText)}）`,
    `已低於 ${escapeTelegramHtml(thresholdText)}，餘額用完後客人下單會無法自動配發 eSIM，請盡快儲值。`,
    `後台：${adminUrl}`
  ], 'Failed to send supplier balance Telegram alert');

  const email = await getAlertEmail(supabase);
  if (email && process.env.RESEND_API_KEY) {
    try {
      const resend = new Resend(process.env.RESEND_API_KEY);
      const fromEmail = process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev';
      const result = await resend.emails.send({
        from: `一飛通全球漫遊 FirstRoamLink <${fromEmail}>`,
        to: [email],
        subject: `MicroEsim 餘額不足：剩約 ${twdText}`,
        html: `<div style="font-family:sans-serif;line-height:1.7">
          <h2 style="margin:0 0 12px">MicroEsim 餘額不足</h2>
          <p>目前餘額約 <b>${twdText}</b>（${usdText}），已低於 ${thresholdText}。</p>
          <p>餘額用完後，客人下單將無法自動配發 eSIM，請盡快儲值。</p>
          <p><a href="${adminUrl}">前往廠商儲值紀錄</a></p>
          <p style="color:#888;font-size:12px">台幣以目前成本匯率 ${balance.rate.toFixed(2)} 換算；餘額回升前每 24 小時提醒一次。</p>
        </div>`
      });
      if (result.error) console.error('Supplier balance email failed:', result.error);
      else sent = true;
    } catch (error) {
      console.error('Supplier balance email failed:', error);
    }
  }

  if (sent) await saveState(supabase, { lastAlertAt: new Date().toISOString() });
  return { low: true, twd: Math.round(balance.twd), alerted: sent };
}
