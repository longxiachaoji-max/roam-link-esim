// Supabase 單次查詢最多回傳 1000 筆，超過的會直接被截掉而且不會報錯。
// 需要完整清單時一律用這個分頁讀取；查詢必須有固定排序（最後加 .order('id')），避免跨頁重複或漏掉。
export const SUPABASE_PAGE_SIZE = 1000;
const MAX_PAGES = 100;

export async function fetchAllRows<T, E extends { message: string }>(
  queryPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: E | null }>
): Promise<{ data: T[] | null; error: E | null }> {
  const rows: T[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * SUPABASE_PAGE_SIZE;
    const { data, error } = await queryPage(from, from + SUPABASE_PAGE_SIZE - 1);
    if (error) return { data: null, error };
    rows.push(...(data || []));
    if (!data || data.length < SUPABASE_PAGE_SIZE) break;
  }
  return { data: rows, error: null };
}
