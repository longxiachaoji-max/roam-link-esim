import { fetchAllRows } from '@/lib/fetch-all-rows';
import { NextResponse } from 'next/server';
import { authenticationErrorResponse } from '@/lib/server-auth';
import { requireDealerUser } from '@/lib/dealer-auth';

export async function GET(request: Request) {
  try {
    const { dealer, supabase } = await requireDealerUser(request, true);
    const { data, error } = await fetchAllRows((from, to) => {
      let query = supabase
      .from('products')
      .select('id, name, country, description, data_amount, network_type, carrier_names, validity_days, price, supplier_cost_twd')
      .eq('is_active', true)
      .order('country')
      .order('validity_days')
      .order('id');
      if (dealer.sales_mode !== 'referral') query = query.gt('supplier_cost_twd', 0);
      return query.range(from, to);
    });
    if (error) throw error;

    if (dealer.sales_mode === 'referral') {
      return NextResponse.json({
        salesMode: 'referral',
        products: (data || []).map(({ supplier_cost_twd: _supplierCost, ...product }) => {
          const retailPrice = Math.round(Number(product.price));
          return {
            ...product,
            retail_price: retailPrice
          };
        })
      });
    }

    const pricingMode = dealer.pricing_mode || 'fixed_markup';
    const pricingValue = Number(dealer.pricing_value ?? 10);
    return NextResponse.json({
      salesMode: 'direct',
      products: (data || []).map(({ supplier_cost_twd, ...product }) => ({
        ...product,
        retail_price: Math.round(Number(product.price)),
        dealer_price: pricingMode === 'percentage_markup'
          ? Math.round(Number(supplier_cost_twd) * (1 + pricingValue / 100))
          : Math.round(Number(supplier_cost_twd) + pricingValue)
      }))
    });
  } catch (error) {
    const authError = authenticationErrorResponse(error);
    if (authError) return authError;
    return NextResponse.json({ error: '讀取經銷商品失敗' }, { status: 500 });
  }
}
