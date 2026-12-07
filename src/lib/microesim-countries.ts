// MicroEsim 同步用的國家清單（前後台共用，不可引入伺服器端模組）
// code 為 ISO 3166-1 alpha-2；aliases 用來比對 MicroEsim 方案英文名稱（需為小寫）
export interface MicroesimCountryOption {
  code: string;
  name: string;
  aliases: string[];
  flag: string;
  region: '亞洲' | '中東' | '歐洲' | '美洲' | '大洋洲' | '非洲';
}

export const MICROESIM_COUNTRY_OPTIONS: MicroesimCountryOption[] = [
  // 亞洲
  { code: 'KR', name: '韓國', aliases: ['korea', 'southkorea', 'south korea'], flag: '🇰🇷', region: '亞洲' },
  { code: 'JP', name: '日本', aliases: ['japan'], flag: '🇯🇵', region: '亞洲' },
  { code: 'TH', name: '泰國', aliases: ['thailand'], flag: '🇹🇭', region: '亞洲' },
  { code: 'VN', name: '越南', aliases: ['vietnam', 'viet nam'], flag: '🇻🇳', region: '亞洲' },
  { code: 'SG', name: '新加坡', aliases: ['singapore'], flag: '🇸🇬', region: '亞洲' },
  { code: 'MY', name: '馬來西亞', aliases: ['malaysia'], flag: '🇲🇾', region: '亞洲' },
  { code: 'CN', name: '中國', aliases: ['china'], flag: '🇨🇳', region: '亞洲' },
  { code: 'HK', name: '香港', aliases: ['hongkong', 'hong kong'], flag: '🇭🇰', region: '亞洲' },
  { code: 'MO', name: '澳門', aliases: ['macau', 'macao'], flag: '🇲🇴', region: '亞洲' },
  { code: 'TW', name: '台灣', aliases: ['taiwan'], flag: '🇹🇼', region: '亞洲' },
  { code: 'ID', name: '印尼', aliases: ['indonesia'], flag: '🇮🇩', region: '亞洲' },
  { code: 'PH', name: '菲律賓', aliases: ['philippines'], flag: '🇵🇭', region: '亞洲' },
  { code: 'IN', name: '印度', aliases: ['india'], flag: '🇮🇳', region: '亞洲' },
  { code: 'KH', name: '柬埔寨', aliases: ['cambodia'], flag: '🇰🇭', region: '亞洲' },
  { code: 'LA', name: '寮國', aliases: ['laos', 'lao'], flag: '🇱🇦', region: '亞洲' },
  { code: 'MM', name: '緬甸', aliases: ['myanmar', 'burma'], flag: '🇲🇲', region: '亞洲' },
  { code: 'BN', name: '汶萊', aliases: ['brunei'], flag: '🇧🇳', region: '亞洲' },
  { code: 'MN', name: '蒙古', aliases: ['mongolia'], flag: '🇲🇳', region: '亞洲' },
  { code: 'NP', name: '尼泊爾', aliases: ['nepal'], flag: '🇳🇵', region: '亞洲' },
  { code: 'LK', name: '斯里蘭卡', aliases: ['sri lanka', 'srilanka'], flag: '🇱🇰', region: '亞洲' },
  { code: 'MV', name: '馬爾地夫', aliases: ['maldives'], flag: '🇲🇻', region: '亞洲' },
  { code: 'BD', name: '孟加拉', aliases: ['bangladesh'], flag: '🇧🇩', region: '亞洲' },
  { code: 'PK', name: '巴基斯坦', aliases: ['pakistan'], flag: '🇵🇰', region: '亞洲' },
  { code: 'KZ', name: '哈薩克', aliases: ['kazakhstan'], flag: '🇰🇿', region: '亞洲' },
  { code: 'UZ', name: '烏茲別克', aliases: ['uzbekistan'], flag: '🇺🇿', region: '亞洲' },
  { code: 'KG', name: '吉爾吉斯', aliases: ['kyrgyzstan'], flag: '🇰🇬', region: '亞洲' },
  // 中東
  { code: 'AE', name: '阿聯酋', aliases: ['uae', 'united arab emirates', 'dubai'], flag: '🇦🇪', region: '中東' },
  { code: 'SA', name: '沙烏地阿拉伯', aliases: ['saudi arabia', 'saudi'], flag: '🇸🇦', region: '中東' },
  { code: 'QA', name: '卡達', aliases: ['qatar'], flag: '🇶🇦', region: '中東' },
  { code: 'KW', name: '科威特', aliases: ['kuwait'], flag: '🇰🇼', region: '中東' },
  { code: 'BH', name: '巴林', aliases: ['bahrain'], flag: '🇧🇭', region: '中東' },
  { code: 'OM', name: '阿曼', aliases: ['oman'], flag: '🇴🇲', region: '中東' },
  { code: 'JO', name: '約旦', aliases: ['jordan'], flag: '🇯🇴', region: '中東' },
  { code: 'IL', name: '以色列', aliases: ['israel'], flag: '🇮🇱', region: '中東' },
  { code: 'TR', name: '土耳其', aliases: ['turkey', 'turkiye'], flag: '🇹🇷', region: '中東' },
  { code: 'GE', name: '喬治亞', aliases: ['georgia'], flag: '🇬🇪', region: '中東' },
  { code: 'AM', name: '亞美尼亞', aliases: ['armenia'], flag: '🇦🇲', region: '中東' },
  { code: 'AZ', name: '亞塞拜然', aliases: ['azerbaijan'], flag: '🇦🇿', region: '中東' },
  // 非洲
  { code: 'EG', name: '埃及', aliases: ['egypt'], flag: '🇪🇬', region: '非洲' },
  { code: 'MA', name: '摩洛哥', aliases: ['morocco'], flag: '🇲🇦', region: '非洲' },
  { code: 'TN', name: '突尼西亞', aliases: ['tunisia'], flag: '🇹🇳', region: '非洲' },
  { code: 'ZA', name: '南非', aliases: ['south africa'], flag: '🇿🇦', region: '非洲' },
  { code: 'KE', name: '肯亞', aliases: ['kenya'], flag: '🇰🇪', region: '非洲' },
  { code: 'TZ', name: '坦尚尼亞', aliases: ['tanzania'], flag: '🇹🇿', region: '非洲' },
  { code: 'NG', name: '奈及利亞', aliases: ['nigeria'], flag: '🇳🇬', region: '非洲' },
  { code: 'MU', name: '模里西斯', aliases: ['mauritius'], flag: '🇲🇺', region: '非洲' },
  // 歐洲
  { code: 'GB', name: '英國', aliases: ['united kingdom', 'britain', 'england'], flag: '🇬🇧', region: '歐洲' },
  { code: 'FR', name: '法國', aliases: ['france'], flag: '🇫🇷', region: '歐洲' },
  { code: 'DE', name: '德國', aliases: ['germany'], flag: '🇩🇪', region: '歐洲' },
  { code: 'IT', name: '義大利', aliases: ['italy'], flag: '🇮🇹', region: '歐洲' },
  { code: 'ES', name: '西班牙', aliases: ['spain'], flag: '🇪🇸', region: '歐洲' },
  { code: 'PT', name: '葡萄牙', aliases: ['portugal'], flag: '🇵🇹', region: '歐洲' },
  { code: 'NL', name: '荷蘭', aliases: ['netherlands', 'holland'], flag: '🇳🇱', region: '歐洲' },
  { code: 'BE', name: '比利時', aliases: ['belgium'], flag: '🇧🇪', region: '歐洲' },
  { code: 'CH', name: '瑞士', aliases: ['switzerland'], flag: '🇨🇭', region: '歐洲' },
  { code: 'AT', name: '奧地利', aliases: ['austria'], flag: '🇦🇹', region: '歐洲' },
  { code: 'CZ', name: '捷克', aliases: ['czech', 'czechia'], flag: '🇨🇿', region: '歐洲' },
  { code: 'HU', name: '匈牙利', aliases: ['hungary'], flag: '🇭🇺', region: '歐洲' },
  { code: 'PL', name: '波蘭', aliases: ['poland'], flag: '🇵🇱', region: '歐洲' },
  { code: 'GR', name: '希臘', aliases: ['greece'], flag: '🇬🇷', region: '歐洲' },
  { code: 'HR', name: '克羅埃西亞', aliases: ['croatia'], flag: '🇭🇷', region: '歐洲' },
  { code: 'IE', name: '愛爾蘭', aliases: ['ireland'], flag: '🇮🇪', region: '歐洲' },
  { code: 'IS', name: '冰島', aliases: ['iceland'], flag: '🇮🇸', region: '歐洲' },
  { code: 'NO', name: '挪威', aliases: ['norway'], flag: '🇳🇴', region: '歐洲' },
  { code: 'SE', name: '瑞典', aliases: ['sweden'], flag: '🇸🇪', region: '歐洲' },
  { code: 'FI', name: '芬蘭', aliases: ['finland'], flag: '🇫🇮', region: '歐洲' },
  { code: 'DK', name: '丹麥', aliases: ['denmark'], flag: '🇩🇰', region: '歐洲' },
  { code: 'RO', name: '羅馬尼亞', aliases: ['romania'], flag: '🇷🇴', region: '歐洲' },
  { code: 'BG', name: '保加利亞', aliases: ['bulgaria'], flag: '🇧🇬', region: '歐洲' },
  { code: 'RS', name: '塞爾維亞', aliases: ['serbia'], flag: '🇷🇸', region: '歐洲' },
  { code: 'RU', name: '俄羅斯', aliases: ['russia'], flag: '🇷🇺', region: '歐洲' },
  { code: 'UA', name: '烏克蘭', aliases: ['ukraine'], flag: '🇺🇦', region: '歐洲' },
  // 美洲
  { code: 'US', name: '美國', aliases: ['usa', 'united states', 'america'], flag: '🇺🇸', region: '美洲' },
  { code: 'CA', name: '加拿大', aliases: ['canada'], flag: '🇨🇦', region: '美洲' },
  { code: 'MX', name: '墨西哥', aliases: ['mexico'], flag: '🇲🇽', region: '美洲' },
  { code: 'BR', name: '巴西', aliases: ['brazil'], flag: '🇧🇷', region: '美洲' },
  { code: 'AR', name: '阿根廷', aliases: ['argentina'], flag: '🇦🇷', region: '美洲' },
  { code: 'CL', name: '智利', aliases: ['chile'], flag: '🇨🇱', region: '美洲' },
  { code: 'PE', name: '秘魯', aliases: ['peru'], flag: '🇵🇪', region: '美洲' },
  { code: 'CO', name: '哥倫比亞', aliases: ['colombia'], flag: '🇨🇴', region: '美洲' },
  { code: 'CR', name: '哥斯大黎加', aliases: ['costa rica'], flag: '🇨🇷', region: '美洲' },
  { code: 'PA', name: '巴拿馬', aliases: ['panama'], flag: '🇵🇦', region: '美洲' },
  { code: 'DO', name: '多明尼加', aliases: ['dominican'], flag: '🇩🇴', region: '美洲' },
  // 大洋洲
  { code: 'AU', name: '澳洲', aliases: ['australia'], flag: '🇦🇺', region: '大洋洲' },
  { code: 'NZ', name: '紐西蘭', aliases: ['new zealand', 'newzealand'], flag: '🇳🇿', region: '大洋洲' },
  { code: 'GU', name: '關島', aliases: ['guam'], flag: '🇬🇺', region: '大洋洲' },
  { code: 'MP', name: '塞班', aliases: ['saipan', 'northern mariana'], flag: '🇲🇵', region: '大洋洲' },
  { code: 'FJ', name: '斐濟', aliases: ['fiji'], flag: '🇫🇯', region: '大洋洲' },
  { code: 'PW', name: '帛琉', aliases: ['palau'], flag: '🇵🇼', region: '大洋洲' }
];

// 別名前面不能緊接英文字母，避免 oman 誤中 romania、india 誤中其他字
export function nameHasAlias(haystack: string, alias: string) {
  let index = haystack.indexOf(alias);
  while (index !== -1) {
    if (index === 0 || !/[a-z]/.test(haystack[index - 1])) return true;
    index = haystack.indexOf(alias, index + 1);
  }
  return false;
}
