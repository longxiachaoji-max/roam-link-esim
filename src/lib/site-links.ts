import { ADMIN_NAVIGATION_ITEMS } from '@/lib/admin-navigation';
import { ESIM_DESTINATIONS, getEsimDestinationHref } from '@/lib/esim-destinations';
import { ESIM_GUIDES } from '@/lib/esim-guides';

export const SITE_ORIGIN = 'https://firstesim.space';

export type SiteLink = {
  name: string;
  href: string; // 站內用 / 開頭；外部網站用完整網址
  note?: string;
};

export type SiteLinkGroup = {
  title: string;
  links: SiteLink[];
};

export type SiteLinkCategory = {
  id: 'admin' | 'dealer' | 'monitor' | 'front';
  name: string;
  description: string;
  groups: SiteLinkGroup[];
};

export function toAbsoluteUrl(href: string) {
  return /^https?:\/\//.test(href) ? href : `${SITE_ORIGIN}${href}`;
}

const MONITOR_IDS = new Set(['analytics', 'resource-monitor']);
const DEALER_IDS = new Set(['dealers']);

export function buildSiteLinkCategories(): SiteLinkCategory[] {
  const adminLinks = ADMIN_NAVIGATION_ITEMS
    .filter(item => !MONITOR_IDS.has(item.id) && !DEALER_IDS.has(item.id))
    .map(item => ({ name: item.name, href: item.href }));

  return [
    {
      id: 'admin',
      name: '後台',
      description: '需要用管理員帳號登入',
      groups: [
        { title: '登入', links: [{ name: '後台登入', href: '/admin/login' }] },
        { title: '後台頁面', links: adminLinks }
      ]
    },
    {
      id: 'dealer',
      name: '經銷',
      description: '經銷商管理與經銷商使用的頁面',
      groups: [
        {
          title: '經銷商使用',
          links: [
            { name: '經銷商專區', href: '/dealer', note: '經銷商登入後查看推薦碼、分潤與下單' },
            { name: '企業優惠查詢', href: '/company-discount' },
            { name: '推薦連結格式', href: '/?ref=推薦碼', note: '把「推薦碼」換成經銷商的代碼' }
          ]
        },
        { title: '後台管理', links: [{ name: '經銷商管理（後台）', href: '/admin/dealers' }] }
      ]
    },
    {
      id: 'monitor',
      name: '監控',
      description: '站內統計與外部服務的管理介面',
      groups: [
        {
          title: '站內監控',
          links: [
            { name: '資源監控', href: '/admin/resource-monitor', note: '資料庫、Storage、Vercel 部署狀態' },
            { name: '流量統計', href: '/admin/analytics' },
            { name: '網站地圖 sitemap.xml', href: '/sitemap.xml' },
            { name: 'robots.txt', href: '/robots.txt' },
            { name: 'App 更新設定', href: '/app-update.json' }
          ]
        },
        {
          title: '外部服務',
          links: [
            { name: 'Vercel 主機', href: 'https://vercel.com/dashboard' },
            { name: 'Supabase 資料庫', href: 'https://supabase.com/dashboard/project/pbscoymzoghpghcfpvde' },
            { name: 'Google Search Console', href: 'https://search.google.com/search-console?resource_id=sc-domain%3Afirstesim.space' },
            { name: 'GitHub 原始碼', href: 'https://github.com/longxiachaoji-max/roam-link-esim' }
          ]
        }
      ]
    },
    {
      id: 'front',
      name: '前台',
      description: '客人看得到的頁面',
      groups: [
        {
          title: '主要頁面',
          links: [
            { name: '首頁', href: '/' },
            { name: 'eSIM 全部目的地', href: '/esim' },
            { name: '一飛通商城（實體商品）', href: '/shop' },
            { name: '手機租借', href: '/shop/rental' },
            { name: '快速聯絡名片', href: '/card' }
          ]
        },
        {
          title: '會員',
          links: [
            { name: '會員中心', href: '/member' },
            { name: '消費紀錄', href: '/member/history' },
            { name: '會員儲值', href: '/topup' },
            { name: '我的 eSIM（App 頁）', href: '/app' },
            { name: 'Android App 下載（APK）', href: '/downloads/firstroamlink-esim.apk' },
            { name: '旅遊玩伴小遊戲', href: '/games' }
          ]
        },
        {
          title: 'eSIM 目的地',
          links: ESIM_DESTINATIONS.map(destination => ({
            name: `${destination.flag} ${destination.name}`,
            href: getEsimDestinationHref(destination)
          }))
        },
        {
          title: '攻略文章',
          links: [
            { name: '攻略總覽', href: '/guides' },
            { name: '日本 eSIM 攻略', href: '/guides/japan-esim' },
            ...ESIM_GUIDES.map(guide => ({ name: guide.title, href: `/guides/${guide.slug}` }))
          ]
        }
      ]
    }
  ];
}
