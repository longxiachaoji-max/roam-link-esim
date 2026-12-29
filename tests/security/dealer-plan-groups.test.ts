import assert from 'node:assert/strict';
import test from 'node:test';
import { getEsimBillingType, groupEsimPlans } from '../../src/lib/esim-plan-sort.ts';

const plan = (id: string, data_amount: string | null, name = '日本') => ({ id, name, data_amount, validity_days: 3, retail_price: 100 });

test('groups plans as local daily, local metered, roaming daily, roaming metered', () => {
  const groups = groupEsimPlans([
    plan('1', '總量3GB'), plan('2', '每日1GB'), plan('3', '吃到飽，最高速率10mbps'), plan('4', '本地網路KDDI 總量30GB'),
    plan('5', '本地網路SoftBank每日2GB'), plan('6', '本地網路KDDI 吃到飽'), plan('7', '總量10GB'), plan('8', '每日500MB')
  ]);
  assert.deepEqual(groups.map(group => [group.label, group.plans.map(item => item.id).join('')]), [
    ['本地計日方案', '65'], ['本地計量方案', '4'], ['漫遊計日方案', '328'], ['漫遊計量方案', '71']
  ]);
});

test('falls back to the plan name when the data amount is missing', () => {
  assert.equal(getEsimBillingType(plan('1', null, '韓國 高速上網 3天/每日2GB')), 'daily');
  assert.equal(getEsimBillingType(plan('2', '10GB', '韓國 3天/總量10GB')), 'metered');
});
