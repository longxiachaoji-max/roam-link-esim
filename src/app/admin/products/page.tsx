'use client';

import { adminFetch } from '@/lib/admin-fetch';
import { compareEsimPlanOrder } from '@/lib/esim-plan-sort';
import { getEsimCountryInfo } from '@/lib/esim-country-info';
import { MICROESIM_COUNTRY_OPTIONS } from '@/lib/microesim-countries';

import { useState, useEffect, useRef } from 'react';
import { CheckSquare, ChevronDown, ChevronUp, ClipboardList, EyeOff, GripVertical, PackageX, Plus, RefreshCw, Replace, RotateCcw, Search, SlidersHorizontal, Sparkles, Trash2, X } from 'lucide-react';

interface Product {
  id: string;
  name: string;
  country: string;
  description: string | null;
  internal_note: string | null;
  data_amount: string | null;
  network_type: string | null;
  carrier_names: string | null;
  validity_days: number;
  price: number;
  supplier: string | null;
  supplier_plan_id: string | null;
  supplier_plan_name: string | null;
  supplier_cost_twd: number | null;
  is_active: boolean;
  created_at: string;
  stock: { available: number; total: number };
}

const COMMON_COUNTRIES = MICROESIM_COUNTRY_OPTIONS.map(option => option.name);

type StatusFilter = 'active' | 'inactive' | 'all';

type DiscontinuedCheck = {
  error?: string;
  scanned?: number;
  checked?: number;
  discontinued?: { id: string; name: string; country: string }[];
  delisted?: number;
};

type QuickDraft = {
  name: string;
  country: string;
  data_amount: string;
  hotspot_sharing: string;
  validity_days: string;
  price: string;
  description: string;
  internal_note: string;
};

type ReplaceField = 'name' | 'data_amount' | 'description' | 'internal_note' | 'all';

type QuickResult = {
  error?: string;
  inserted?: number;
  skipped?: number;
};

type ReplaceResult = {
  error?: string;
  updated?: number;
};

type SortResult = {
  error?: string;
  success?: boolean;
};

type BulkDeleteResult = {
  error?: string;
  message?: string;
  deleted?: number;
  warning?: string;
};

type SyncCostResult = {
  error?: string;
  linkedProducts?: number;
  updated?: number;
  unchanged?: number;
  missing?: number;
  failed?: number;
  message?: string;
  rates?: { usdRate: number; hkdRate: number; source: 'supplier_topups' | 'legacy'; hkdPerUsd: number };
};

type ProductEditDraft = {
  country: string;
  name: string;
  data_amount: string;
  network_type: string;
  carrier_names: string;
  description: string;
  internal_note: string;
  validity_days: string;
  price: string;
};

type InlineEditResult = {
  error?: string;
  updated?: number;
  failed?: number;
};

type SortKind = 'countries' | 'plans';

type DragItem = {
  kind: SortKind;
  index: number;
};

const QUICK_DEFAULTS = {
  country: '日本',
  baseName: '日本 KDDI 不限速吃到飽',
  days: '3,5,7,10,15',
  prices: '399,599,799,1299,1799',
  hotspotMode: 'total',
  hotspotGb: '4',
  suffix: '原生網路',
  dataPrefix: '不限速上網吃到飽',
  description: '',
  internal_note: ''
};

const REPLACE_DEFAULTS = {
  country: '全部',
  field: 'all' as ReplaceField,
  findText: '每日熱點2GB',
  replaceText: '熱點總量4GB'
};

function money(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '未填';
  return `NT$${Math.round(Number(value)).toLocaleString('zh-TW')}`;
}

function getMargin(price: number, cost: number | null | undefined) {
  if (cost === null || cost === undefined || Number.isNaN(Number(cost))) return null;
  return Number(price) - Number(cost);
}

function getMarginRate(price: number, cost: number | null | undefined) {
  if (!Number.isFinite(Number(price)) || Number(price) <= 0) return null;
  const margin = getMargin(price, cost);
  if (margin === null) return null;
  return (margin / Number(price)) * 100;
}

function percent(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '未算';
  return `${Number(value).toFixed(1)}%`;
}

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const hasInitializedCollapse = useRef(false);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [isBatchOpen, setIsBatchOpen] = useState(false);
  const [batchText, setBatchText] = useState('');
  const [batchPreview, setBatchPreview] = useState<any[]>([]);
  const [batchResult, setBatchResult] = useState<any>(null);
  const [isBatchSubmitting, setIsBatchSubmitting] = useState(false);
  const [isQuickOpen, setIsQuickOpen] = useState(false);
  const [quickForm, setQuickForm] = useState(QUICK_DEFAULTS);
  const [quickResult, setQuickResult] = useState<QuickResult | null>(null);
  const [isQuickSubmitting, setIsQuickSubmitting] = useState(false);
  const [isReplaceOpen, setIsReplaceOpen] = useState(false);
  const [replaceForm, setReplaceForm] = useState(REPLACE_DEFAULTS);
  const [replaceResult, setReplaceResult] = useState<ReplaceResult | null>(null);
  const [isReplaceSubmitting, setIsReplaceSubmitting] = useState(false);
  const [isSortOpen, setIsSortOpen] = useState(false);
  const [sortForm, setSortForm] = useState<{ countries: string[]; plans: string[] }>({ countries: [], plans: [] });
  const [sortResult, setSortResult] = useState<SortResult | null>(null);
  const [isSortLoading, setIsSortLoading] = useState(false);
  const [isSortSubmitting, setIsSortSubmitting] = useState(false);
  const [dragItem, setDragItem] = useState<DragItem | null>(null);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedProductIds, setSelectedProductIds] = useState<Set<string>>(new Set());
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [bulkDeleteResult, setBulkDeleteResult] = useState<BulkDeleteResult | null>(null);
  const [productDrafts, setProductDrafts] = useState<Record<string, ProductEditDraft>>({});
  const [isInlineSaving, setIsInlineSaving] = useState(false);
  const [inlineEditResult, setInlineEditResult] = useState<InlineEditResult | null>(null);
  const [isSyncingCosts, setIsSyncingCosts] = useState(false);
  const [syncCostResult, setSyncCostResult] = useState<SyncCostResult | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [countryFilter, setCountryFilter] = useState('');
  const [searchText, setSearchText] = useState('');
  const [isCheckingDiscontinued, setIsCheckingDiscontinued] = useState(false);
  const [isDelisting, setIsDelisting] = useState(false);
  const [discontinuedCheck, setDiscontinuedCheck] = useState<DiscontinuedCheck | null>(null);

  const splitList = (value: string) => value
    .split(/[,，\n]/)
    .map(item => item.trim())
    .filter(Boolean);

  const hotspotText = quickForm.hotspotMode === 'daily'
    ? `每日熱點${quickForm.hotspotGb || 0}GB`
    : quickForm.hotspotMode === 'total'
      ? `熱點總量${quickForm.hotspotGb || 0}GB`
      : quickForm.hotspotGb.trim();

  const quickPreview: QuickDraft[] = splitList(quickForm.days).map((days, index) => {
    const prices = splitList(quickForm.prices);
    const suffix = quickForm.suffix ? quickForm.suffix.trim() : '';
    const hotspot = hotspotText.trim();
    return {
      name: `${quickForm.baseName.trim()}${days}天(${hotspot})${suffix}`.trim(),
      country: quickForm.country,
      data_amount: quickForm.dataPrefix.trim(),
      hotspot_sharing: hotspot,
      validity_days: days,
      price: prices[index] || '',
      description: quickForm.description.trim() || hotspot,
      internal_note: quickForm.internal_note.trim()
    };
  }).filter(item => item.name && item.country && item.validity_days);

  const replaceInText = (value: string | null, findText: string, replaceText: string) => {
    if (!value || !findText) return value || '';
    return value.split(findText).join(replaceText);
  };

  const replaceFields: Exclude<ReplaceField, 'all'>[] = replaceForm.field === 'all'
    ? ['name', 'data_amount', 'description', 'internal_note']
    : [replaceForm.field];

  const replacePreview = products
    .filter(product => replaceForm.country === '全部' || product.country === replaceForm.country)
    .map(product => {
      const updates: Partial<Pick<Product, 'name' | 'data_amount' | 'description' | 'internal_note'>> = {};
      let changed = false;

      for (const field of replaceFields) {
        const nextValue = replaceInText(product[field], replaceForm.findText, replaceForm.replaceText);
        if (nextValue !== (product[field] || '')) {
          updates[field] = nextValue;
          changed = true;
        }
      }

      return changed ? { product, updates } : null;
    })
    .filter(Boolean) as { product: Product; updates: Partial<Pick<Product, 'name' | 'data_amount' | 'description' | 'internal_note'>> }[];

  const suggestedCountrySort = Array.from(new Set(products.map(product => product.country))).filter(Boolean);
  const suggestedPlanSort = Array.from(new Set(
    products
      .filter(product => product.country && product.data_amount)
      .map(product => `${product.country}|${product.data_amount}`)
  )).sort((left, right) => {
    const [leftCountry, ...leftPlan] = left.split('|');
    const [rightCountry, ...rightPlan] = right.split('|');
    if (leftCountry !== rightCountry) return leftCountry.localeCompare(rightCountry, 'zh-Hant');
    return compareEsimPlanOrder(leftPlan.join('|'), rightPlan.join('|'));
  });

  const parseBatchText = (text: string) => {
    const lines = text.trim().split('\n').filter(l => l.trim());
    if (lines.length === 0) return [];
    // 跳過標題行 (包含「商品名稱」或「國家」)
    const startIdx = lines[0].includes('商品名稱') || lines[0].includes('國家') ? 1 : 0;
    return lines.slice(startIdx).map(line => {
      const cols = line.split('\t');
      const hasHotspotColumn = cols.length >= 6;
      return {
        name: cols[0]?.trim() || '',
        country: cols[1]?.trim() || '',
        data_amount: cols[2]?.trim() || '',
        hotspot_sharing: hasHotspotColumn ? cols[3]?.trim() || '' : '',
        validity_days: hasHotspotColumn ? cols[4]?.trim() || '' : cols[3]?.trim() || '',
        price: hasHotspotColumn ? cols[5]?.trim() || '' : cols[4]?.trim() || '',
        description: hasHotspotColumn ? cols[3]?.trim() || '' : '',
        internal_note: hasHotspotColumn ? cols[6]?.trim() || '' : '',
      };
    }).filter(r => r.name && r.country);
  };

  const handleBatchSubmit = async () => {
    if (isBatchSubmitting || batchPreview.length === 0) return;
    setIsBatchSubmitting(true);
    setBatchResult(null);
    try {
      const res = await adminFetch('/api/admin/products/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: batchPreview })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '匯入失敗');
      setBatchResult(json);
      fetchProducts();
    } catch (err: any) {
      setBatchResult({ error: err.message });
    } finally {
      setIsBatchSubmitting(false);
    }
  };

  const handleQuickSubmit = async () => {
    if (isQuickSubmitting || quickPreview.length === 0) return;
    const invalid = quickPreview.filter(item => !item.price || Number.isNaN(Number(item.price)));
    if (invalid.length > 0) {
      setQuickResult({ error: '有商品缺少價格，請補齊每個天數對應的價格' });
      return;
    }

    setIsQuickSubmitting(true);
    setQuickResult(null);
    try {
      const res = await adminFetch('/api/admin/products/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: quickPreview })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '新增失敗');
      setQuickResult(json);
      fetchProducts();
    } catch (err) {
      setQuickResult({ error: err instanceof Error ? err.message : '新增失敗' });
    } finally {
      setIsQuickSubmitting(false);
    }
  };

  const handleReplaceSubmit = async () => {
    if (isReplaceSubmitting || replacePreview.length === 0) return;
    setIsReplaceSubmitting(true);
    setReplaceResult(null);
    try {
      const res = await adminFetch('/api/admin/products/batch-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          updates: replacePreview.map(({ product, updates }) => ({
            id: product.id,
            ...updates
          }))
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '批量修改失敗');
      setReplaceResult(json);
      fetchProducts();
    } catch (err) {
      setReplaceResult({ error: err instanceof Error ? err.message : '批量修改失敗' });
    } finally {
      setIsReplaceSubmitting(false);
    }
  };

  const openSortModal = async () => {
    setIsSortOpen(true);
    setSortResult(null);
    setIsSortLoading(true);
    try {
      const res = await adminFetch('/api/admin/products/sort');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '讀取排序設定失敗');

      setSortForm({
        countries: json.sort?.countries?.length ? json.sort.countries : suggestedCountrySort,
        plans: json.sort?.plans?.length ? json.sort.plans : suggestedPlanSort
      });
    } catch (err) {
      setSortResult({ error: err instanceof Error ? err.message : '讀取排序設定失敗' });
      setSortForm({
        countries: suggestedCountrySort,
        plans: suggestedPlanSort
      });
    } finally {
      setIsSortLoading(false);
    }
  };

  const handleSortSubmit = async () => {
    if (isSortSubmitting) return;
    setIsSortSubmitting(true);
    setSortResult(null);
    try {
      const res = await adminFetch('/api/admin/products/sort', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          countries: sortForm.countries,
          plans: sortForm.plans
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '儲存排序設定失敗');
      setSortResult({ success: true });
    } catch (err) {
      setSortResult({ error: err instanceof Error ? err.message : '儲存排序設定失敗' });
    } finally {
      setIsSortSubmitting(false);
    }
  };

  const handleSyncMicroCosts = async () => {
    if (isSyncingCosts) return;
    setIsSyncingCosts(true);
    setSyncCostResult(null);
    try {
      const res = await adminFetch('/api/admin/microesim/sync-costs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const json = await res.json();
      if (!res.ok || json.error) throw new Error(json.error || '同步成本失敗');
      setSyncCostResult(json);
      await fetchProducts();
    } catch (err) {
      setSyncCostResult({ error: err instanceof Error ? err.message : '同步成本失敗' });
    } finally {
      setIsSyncingCosts(false);
    }
  };

  const handleCheckDiscontinued = async () => {
    if (isCheckingDiscontinued) return;
    setIsCheckingDiscontinued(true);
    setDiscontinuedCheck(null);
    try {
      const res = await adminFetch('/api/admin/microesim/discontinued');
      const json = await res.json();
      if (!res.ok || json.error) throw new Error(json.error || '檢查失敗');
      setDiscontinuedCheck(json);
    } catch (err) {
      setDiscontinuedCheck({ error: err instanceof Error ? err.message : '檢查失敗' });
    } finally {
      setIsCheckingDiscontinued(false);
    }
  };

  const delistByIds = async (ids: string[]) => {
    const res = await adminFetch('/api/admin/products/bulk-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids })
    });
    const json = await res.json();
    if (!res.ok || json.error) throw new Error(json.error || '下架失敗');
    await fetchProducts();
    return Number(json.delisted || 0);
  };

  const handleDelistDiscontinued = async () => {
    const ids = (discontinuedCheck?.discontinued || []).map(product => product.id);
    if (isDelisting || ids.length === 0) return;
    setIsDelisting(true);
    try {
      setDiscontinuedCheck({ delisted: await delistByIds(ids) });
    } catch (err) {
      setDiscontinuedCheck({ error: err instanceof Error ? err.message : '下架失敗' });
    } finally {
      setIsDelisting(false);
    }
  };

  const handleBulkDelist = async () => {
    const ids = selectedProducts.filter(product => product.is_active).map(product => product.id);
    if (isDelisting || ids.length === 0) return;
    if (!confirm(`即將下架 ${ids.length} 個商品，前台不再販售，會員訂單紀錄會保留。是否確認？`)) return;
    setIsDelisting(true);
    setBulkDeleteResult(null);
    try {
      const count = await delistByIds(ids);
      setBulkDeleteResult({ message: `已下架 ${count} 筆商品` });
      setSelectedProductIds(new Set());
    } catch (err) {
      setBulkDeleteResult({ error: err instanceof Error ? err.message : '下架失敗' });
    } finally {
      setIsDelisting(false);
    }
  };

  const moveSortItem = (kind: SortKind, fromIndex: number, toIndex: number) => {
    setSortResult(null);
    setSortForm(prev => {
      const items = [...prev[kind]];
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= items.length ||
        toIndex >= items.length
      ) {
        return prev;
      }

      const [moved] = items.splice(fromIndex, 1);
      items.splice(toIndex, 0, moved);
      return { ...prev, [kind]: items };
    });
  };

  const resetSortList = (kind: SortKind) => {
    setSortResult(null);
    setSortForm(prev => ({
      ...prev,
      [kind]: kind === 'countries' ? suggestedCountrySort : suggestedPlanSort
    }));
  };

  const renderSortLabel = (kind: SortKind, item: string) => {
    if (kind === 'countries') return <span className="font-medium text-white">{item}</span>;

    const [country, ...planParts] = item.split('|');
    return (
      <div className="min-w-0">
        <div className="text-xs text-cyan-300/80 mb-0.5">{country || '未指定國家'}</div>
        <div className="font-medium text-white truncate">{planParts.join('|') || item}</div>
      </div>
    );
  };

  const renderSortableList = (kind: SortKind, title: string, items: string[]) => (
    <div>
      <div className="flex items-center justify-between mb-2">
        <label className="block text-sm font-medium text-white/70">{title}</label>
        <button
          type="button"
          onClick={() => resetSortList(kind)}
          className="text-xs text-cyan-300 hover:text-cyan-200 flex items-center gap-1"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          套用目前清單
        </button>
      </div>

      <div className="rounded-lg border border-white/10 bg-black/25 max-h-[430px] overflow-y-auto p-2 space-y-2">
        {items.length === 0 ? (
          <div className="text-center py-8 text-sm text-white/35">目前沒有可排序項目</div>
        ) : items.map((item, index) => {
          const isDragging = dragItem?.kind === kind && dragItem.index === index;
          return (
            <div
              key={`${kind}-${item}`}
              draggable
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', `${kind}:${index}`);
                setDragItem({ kind, index });
              }}
              onDragEnd={() => setDragItem(null)}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
              }}
              onDrop={(event) => {
                event.preventDefault();
                const [dropKind, rawIndex] = event.dataTransfer.getData('text/plain').split(':');
                if (dropKind === kind) moveSortItem(kind, Number(rawIndex), index);
                setDragItem(null);
              }}
              className={`flex items-center gap-3 rounded-lg border px-3 py-2 transition-colors ${isDragging ? 'border-cyan-300/70 bg-cyan-400/10 opacity-70' : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08]'}`}
            >
              <span className="text-xs tabular-nums text-white/35 w-6 text-right">{index + 1}</span>
              <GripVertical className="h-4 w-4 text-white/35 shrink-0 cursor-grab" />
              <div className="min-w-0 flex-1 text-sm">{renderSortLabel(kind, item)}</div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => moveSortItem(kind, index, index - 1)}
                  disabled={index === 0}
                  className="p-1.5 rounded-md text-white/50 hover:text-white hover:bg-white/10 disabled:opacity-25 disabled:hover:bg-transparent"
                  aria-label="上移"
                >
                  <ChevronUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => moveSortItem(kind, index, index + 1)}
                  disabled={index === items.length - 1}
                  className="p-1.5 rounded-md text-white/50 hover:text-white hover:bg-white/10 disabled:opacity-25 disabled:hover:bg-transparent"
                  aria-label="下移"
                >
                  <ChevronDown className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());

  const selectedProducts = products.filter(product => selectedProductIds.has(product.id));

  const createProductDrafts = (items: Product[]) => Object.fromEntries(items.map(product => [product.id, {
    country: product.country,
    name: product.name,
    data_amount: product.data_amount || '',
    network_type: product.network_type || '',
    carrier_names: product.carrier_names || '',
    description: product.description || '',
    internal_note: product.internal_note || '',
    validity_days: String(product.validity_days),
    price: String(product.price)
  }]));

  const inlineEditChanges = products
    .map(product => {
      const draft = productDrafts[product.id];
      if (!draft) return null;
      const updates: Record<string, string | number | null> = {};
      if (draft.country.trim() !== product.country) updates.country = draft.country.trim();
      if (draft.name.trim() !== product.name) updates.name = draft.name.trim();
      if (draft.data_amount.trim() !== (product.data_amount || '')) updates.data_amount = draft.data_amount.trim() || null;
      if (draft.network_type.trim() !== (product.network_type || '')) updates.network_type = draft.network_type.trim() || null;
      if (draft.carrier_names.trim() !== (product.carrier_names || '')) updates.carrier_names = draft.carrier_names.trim() || null;
      if (draft.description.trim() !== (product.description || '')) updates.description = draft.description.trim() || null;
      if (draft.internal_note.trim() !== (product.internal_note || '')) updates.internal_note = draft.internal_note.trim() || null;
      if (Number(draft.validity_days) !== product.validity_days) updates.validity_days = Number(draft.validity_days);
      if (Number(draft.price) !== Number(product.price)) updates.price = Number(draft.price);
      return Object.keys(updates).length > 0 ? { id: product.id, ...updates } : null;
    })
    .filter(Boolean) as Array<Record<string, string | number | null>>;

  const toggleSelectionMode = () => {
    setIsSelectionMode(prev => {
      const next = !prev;
      if (!next) {
        setSelectedProductIds(new Set());
        setBulkDeleteResult(null);
        setInlineEditResult(null);
        setProductDrafts({});
      } else {
        setProductDrafts(createProductDrafts(products));
      }
      return next;
    });
  };

  const updateProductDraft = (id: string, field: keyof ProductEditDraft, value: string) => {
    setInlineEditResult(null);
    setProductDrafts(prev => ({
      ...prev,
      [id]: {
        ...(prev[id] || createProductDrafts(products)[id]),
        [field]: value
      }
    }));
  };

  const resetInlineDrafts = () => {
    setInlineEditResult(null);
    setProductDrafts(createProductDrafts(products));
  };

  const handleInlineSave = async () => {
    if (isInlineSaving || inlineEditChanges.length === 0) return;
    const invalid = inlineEditChanges.find(item => {
      if ('name' in item && !String(item.name || '').trim()) return true;
      if ('country' in item && !String(item.country || '').trim()) return true;
      if ('validity_days' in item && (!Number.isFinite(Number(item.validity_days)) || Number(item.validity_days) < 1)) return true;
      if ('price' in item && (!Number.isFinite(Number(item.price)) || Number(item.price) < 0)) return true;
      return false;
    });
    if (invalid) {
      setInlineEditResult({ error: '有商品名稱、國家、天數或價格格式不正確，請先修正' });
      return;
    }

    setIsInlineSaving(true);
    setInlineEditResult(null);
    try {
      const res = await adminFetch('/api/admin/products/batch-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updates: inlineEditChanges })
      });
      const json = await res.json();
      if (!res.ok || json.error) throw new Error(json.error || '儲存失敗');
      setInlineEditResult({ updated: json.updated || 0, failed: json.failed || 0 });
      await fetchProducts();
    } catch (err) {
      setInlineEditResult({ error: err instanceof Error ? err.message : '儲存失敗' });
    } finally {
      setIsInlineSaving(false);
    }
  };

  const toggleProductSelected = (id: string) => {
    setBulkDeleteResult(null);
    setSelectedProductIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleProductsSelected = (ids: string[]) => {
    setBulkDeleteResult(null);
    setSelectedProductIds(prev => {
      const next = new Set(prev);
      const allSelected = ids.length > 0 && ids.every(id => next.has(id));
      for (const id of ids) {
        if (allSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const selectAllProducts = () => {
    setBulkDeleteResult(null);
    setSelectedProductIds(new Set(visibleProducts.map(product => product.id)));
  };

  const clearSelectedProducts = () => {
    setBulkDeleteResult(null);
    setSelectedProductIds(new Set());
  };

  const handleBulkDelete = async () => {
    if (isBulkDeleting || selectedProducts.length === 0) return;
    const previewNames = selectedProducts.slice(0, 5).map(product => product.name).join('\n');
    const extraCount = selectedProducts.length > 5 ? `\n...另 ${selectedProducts.length - 5} 筆` : '';
    if (!confirm(`即將刪除 ${selectedProducts.length} 個商品：\n${previewNames}${extraCount}\n\n有會員訂單的商品會改為下架，紀錄不會消失。是否確認？`)) return;

    setIsBulkDeleting(true);
    setBulkDeleteResult(null);
    try {
      const response = await adminFetch('/api/admin/products/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: Array.from(selectedProductIds) })
      });
      const json = await response.json();
      if (!response.ok || json.error) throw new Error(json.error || '批量刪除失敗');
      setBulkDeleteResult({
        deleted: json.deleted || 0,
        warning: json.warning
      });
      setSelectedProductIds(new Set());
      fetchProducts();
    } catch (err) {
      setBulkDeleteResult({ error: err instanceof Error ? err.message : '批量刪除失敗' });
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const toggleGroup = (key: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const emptyForm = {
    name: '',
    country: '日本',
    customCountry: '',
    useCustomCountry: false,
    data_amount: '',
    network_type: '',
    carrier_names: '',
    validity_days: '',
    price: '',
    description: '',
    internal_note: ''
  };

  const [formData, setFormData] = useState(emptyForm);
  const [editFormData, setEditFormData] = useState({ ...emptyForm, id: '' });

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const res = await adminFetch('/api/admin/products');
      const json = await res.json();
      if (json.products) {
        const productList = json.products as Product[];
        setProducts(productList);
        if (isSelectionMode) setProductDrafts(createProductDrafts(productList));
        if (!hasInitializedCollapse.current) {
          setCollapsedGroups(new Set(productList.map(product => product.country)));
          hasInitializedCollapse.current = true;
        }
      }
    } catch (err) {
      console.error('Error fetching products:', err);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const totalProducts = products.length;
  const activeProducts = products.filter(p => p.is_active).length;
  const inactiveProducts = products.filter(p => !p.is_active).length;
  const countryOptions = Array.from(new Set([...COMMON_COUNTRIES, ...products.map(p => p.country)])).filter(Boolean);
  const searchKeywords = searchText.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matchingProducts = products.filter(product => {
    if (statusFilter !== 'all' && product.is_active !== (statusFilter === 'active')) return false;
    if (!searchKeywords.length) return true;
    const text = [product.country, product.name, product.data_amount, product.carrier_names, product.supplier_plan_name, product.supplier_plan_id]
      .filter(Boolean).join(' ').toLowerCase();
    return searchKeywords.every(keyword => {
      const days = keyword.match(/^(\d+)[天日]$/);
      return days ? product.validity_days === Number(days[1]) : text.includes(keyword);
    });
  });
  const countryCounts = new Map<string, number>();
  for (const product of products) if (!countryCounts.has(product.country)) countryCounts.set(product.country, 0);
  for (const product of matchingProducts) countryCounts.set(product.country, (countryCounts.get(product.country) || 0) + 1);
  const countryChips = [...countryCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant'));
  const visibleProducts = countryFilter ? matchingProducts.filter(product => product.country === countryFilter) : matchingProducts;
  const isGroupOpen = (country: string) => Boolean(countryFilter || searchKeywords.length) || !collapsedGroups.has(country);
  // 換篩選條件時清掉勾選，避免誤動到畫面上看不到的商品
  const changeFilter = (apply: () => void) => {
    setSelectedProductIds(new Set());
    apply();
  };
  const duplicateNameCounts = products.reduce<Record<string, number>>((counts, product) => {
    counts[product.name] = (counts[product.name] || 0) + 1;
    return counts;
  }, {});

  const handleToggleActive = async (product: Product) => {
    try {
      const res = await adminFetch('/api/admin/products', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: product.id, is_active: !product.is_active })
      });
      const json = await res.json();
      if (!res.ok || json.error) throw new Error(json.error || '操作失敗');
      fetchProducts();
    } catch (err: any) {
      alert('操作失敗: ' + err.message);
    }
  };

  // --- Add ---
  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const country = formData.useCustomCountry ? formData.customCountry : formData.country;
      const res = await adminFetch('/api/admin/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          country,
          data_amount: formData.data_amount || null,
          network_type: formData.network_type || null,
          carrier_names: formData.carrier_names || null,
          validity_days: Number(formData.validity_days),
          price: Number(formData.price),
          description: formData.description || null,
          internal_note: formData.internal_note || null
        })
      });
      const json = await res.json();
      if (!res.ok || json.error) throw new Error(json.error || '新增失敗');
      setIsAddModalOpen(false);
      setFormData(emptyForm);
      fetchProducts();
    } catch (err: any) {
      alert('新增失敗: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- Edit ---
  const openEditModal = (product: Product) => {
    const isCommon = COMMON_COUNTRIES.includes(product.country);
    setEditFormData({
      id: product.id,
      name: product.name,
      country: isCommon ? product.country : '日本',
      customCountry: isCommon ? '' : product.country,
      useCustomCountry: !isCommon,
      data_amount: product.data_amount || '',
      network_type: product.network_type || '',
      carrier_names: product.carrier_names || '',
      validity_days: String(product.validity_days),
      price: String(product.price),
      description: product.description || '',
      internal_note: product.internal_note || ''
    });
    setIsEditModalOpen(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const country = editFormData.useCustomCountry ? editFormData.customCountry : editFormData.country;
      const res = await adminFetch('/api/admin/products', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editFormData.id,
          name: editFormData.name,
          country,
          data_amount: editFormData.data_amount || null,
          network_type: editFormData.network_type || null,
          carrier_names: editFormData.carrier_names || null,
          validity_days: Number(editFormData.validity_days),
          price: Number(editFormData.price),
          description: editFormData.description || null,
          internal_note: editFormData.internal_note || null
        })
      });
      const json = await res.json();
      if (!res.ok || json.error) throw new Error(json.error || '更新失敗');
      setIsEditModalOpen(false);
      fetchProducts();
    } catch (err: any) {
      alert('更新失敗: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- Delete ---
  const handleDelete = async (id: string) => {
    try {
      const res = await adminFetch(`/api/admin/products?id=${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok || json.error) throw new Error(json.error || '刪除失敗');
      if (json.warning) {
        alert(json.warning);
      }
      setDeleteConfirmId(null);
      fetchProducts();
    } catch (err: any) {
      alert('刪除失敗: ' + err.message);
    }
  };

  // --- Render form fields (shared between add/edit) ---
  const renderFormFields = (
    data: typeof formData,
    setData: (d: any) => void
  ) => (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-white/70 mb-1">商品名稱</label>
        <input
          type="text"
          required
          placeholder="例如：日本 5日 每日1GB"
          className="w-full border-white/20 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm p-2 border text-white bg-black/40 placeholder:text-white/30"
          value={data.name}
          onChange={(e) => setData({ ...data, name: e.target.value })}
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-white/70 mb-1">國家</label>
        <div className="flex items-center gap-2 mb-2">
          <label className="flex items-center gap-1 text-xs text-white/50 cursor-pointer">
            <input
              type="checkbox"
              checked={data.useCustomCountry}
              onChange={(e) => setData({ ...data, useCustomCountry: e.target.checked })}
              className="rounded"
            />
            自訂國家
          </label>
        </div>
        {data.useCustomCountry ? (
          <input
            type="text"
            required
            placeholder="輸入國家名稱"
            className="w-full border-white/20 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm p-2 border text-white bg-black/40 placeholder:text-white/30"
            value={data.customCountry}
            onChange={(e) => setData({ ...data, customCountry: e.target.value })}
          />
        ) : (
          <select
            required
            className="w-full border-white/20 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm p-2 border text-white bg-black/40"
            value={data.country}
            onChange={(e) => setData({ ...data, country: e.target.value })}
          >
            {COMMON_COUNTRIES.map(c => (
              <option key={c} value={c} className="text-black">{c}</option>
            ))}
          </select>
        )}
      </div>

      <div>
        <label className="block text-sm font-medium text-white/70 mb-1">流量規格</label>
        <input
          type="text"
          placeholder="例如：每日 1GB、總量 10GB、吃到飽"
          className="w-full border-white/20 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm p-2 border text-white bg-black/40 placeholder:text-white/30"
          value={data.data_amount}
          onChange={(e) => setData({ ...data, data_amount: e.target.value })}
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-white/70 mb-1">網路規格</label>
        <input
          type="text"
          list="product-network-types"
          placeholder="例如：4G、5G、4G / 5G"
          className="w-full border-white/20 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm p-2 border text-white bg-black/40 placeholder:text-white/30"
          value={data.network_type}
          onChange={(e) => setData({ ...data, network_type: e.target.value })}
        />
        <datalist id="product-network-types">
          <option value="4G" />
          <option value="5G" />
          <option value="4G / 5G" />
          <option value="3G / 4G" />
        </datalist>
        <p className="mt-1 text-xs text-white/35">每個方案獨立設定；MicroEsim 上架時會依供應商資料自動帶入。</p>
      </div>

      <div>
        <label className="block text-sm font-medium text-white/70 mb-1">電信業者</label>
        <input
          type="text"
          placeholder="例如：KDDI / SoftBank / Docomo"
          className="w-full border-white/20 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm p-2 border text-white bg-black/40 placeholder:text-white/30"
          value={data.carrier_names}
          onChange={(e) => setData({ ...data, carrier_names: e.target.value })}
        />
        <p className="mt-1 text-xs text-white/35">支援多家時以「/」分隔；MicroEsim 上架與同步時會自動帶入。</p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-white/70 mb-1">有效天數</label>
          <input
            type="number"
            required
            min="1"
            placeholder="例如：5"
            className="w-full border-white/20 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm p-2 border text-white bg-black/40 placeholder:text-white/30"
            value={data.validity_days}
            onChange={(e) => setData({ ...data, validity_days: e.target.value })}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-white/70 mb-1">價格 (NT$)</label>
          <input
            type="number"
            required
            min="0"
            step="1"
            placeholder="例如：350"
            className="w-full border-white/20 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm p-2 border text-white bg-black/40 placeholder:text-white/30"
            value={data.price}
            onChange={(e) => setData({ ...data, price: e.target.value })}
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-white/70 mb-1">給客人看的備註（選填）</label>
        <input
          type="text"
          placeholder="例如：熱點分享總量2GB、每日熱點2GB、需實名認證"
          className="w-full border-white/20 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm p-2 border text-white bg-black/40 placeholder:text-white/30"
          value={data.description}
          onChange={(e) => setData({ ...data, description: e.target.value })}
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-white/70 mb-1">內部備註（不顯示給客人）</label>
        <textarea
          rows={3}
          placeholder="例如：供應商原文限制、KYC、不可重複安裝、成本注意事項"
          className="w-full border-white/20 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm p-2 border text-white bg-black/40 placeholder:text-white/30"
          value={data.internal_note}
          onChange={(e) => setData({ ...data, internal_note: e.target.value })}
        />
      </div>
    </div>
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-white">商品管理</h1>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={toggleSelectionMode}
            className={`${isSelectionMode ? 'bg-red-500/90 hover:bg-red-500' : 'bg-white/10 hover:bg-white/20'} inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold text-white transition-colors`}
          >
            <CheckSquare className="h-4 w-4" />
            {isSelectionMode ? '結束編輯' : '編輯模式'}
          </button>
          <button
            type="button"
            onClick={() => { setFormData(emptyForm); setIsAddModalOpen(true); }}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            新增商品
          </button>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        <button type="button" onClick={handleCheckDiscontinued} disabled={isCheckingDiscontinued} className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-white/75 transition-colors hover:bg-white/15 hover:text-white disabled:opacity-50">
          <PackageX className="h-3.5 w-3.5" />
          {isCheckingDiscontinued ? '檢查中...' : '檢查供應商下架'}
        </button>
        <button type="button" onClick={handleSyncMicroCosts} disabled={isSyncingCosts} className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-white/75 transition-colors hover:bg-white/15 hover:text-white disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${isSyncingCosts ? 'animate-spin' : ''}`} />
          {isSyncingCosts ? '同步成本中' : '同步 Micro 成本'}
        </button>
        <button type="button" onClick={openSortModal} className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-white/75 transition-colors hover:bg-white/15 hover:text-white disabled:opacity-50">
          <SlidersHorizontal className="h-3.5 w-3.5" />
          前台排序
        </button>
        <button type="button" onClick={() => { setQuickForm(QUICK_DEFAULTS); setQuickResult(null); setIsQuickOpen(true); }} className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-white/75 transition-colors hover:bg-white/15 hover:text-white disabled:opacity-50">
          <Sparkles className="h-3.5 w-3.5" />
          快速建立系列
        </button>
        <button type="button" onClick={() => { setReplaceForm(REPLACE_DEFAULTS); setReplaceResult(null); setIsReplaceOpen(true); }} className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-white/75 transition-colors hover:bg-white/15 hover:text-white disabled:opacity-50">
          <Replace className="h-3.5 w-3.5" />
          批量替換文字
        </button>
        <button type="button" onClick={() => { setIsBatchOpen(true); setBatchText(''); setBatchPreview([]); setBatchResult(null); }} className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-white/75 transition-colors hover:bg-white/15 hover:text-white disabled:opacity-50">
          <ClipboardList className="h-3.5 w-3.5" />
          批量匯入
        </button>
      </div>

      {discontinuedCheck && (
        <div className={`mb-5 rounded-xl border px-4 py-3 text-sm ${discontinuedCheck.error ? 'border-red-400/30 bg-red-500/10 text-red-100' : 'border-amber-300/25 bg-amber-400/10 text-amber-50'}`}>
          {discontinuedCheck.error ? discontinuedCheck.error
            : discontinuedCheck.delisted !== undefined ? `已下架 ${discontinuedCheck.delisted} 個方案，會員訂單紀錄都有保留`
            : !discontinuedCheck.discontinued?.length ? `檢查完成：${discontinuedCheck.checked || 0} 個上架方案供應商都還在販售`
            : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-bold">有 {discontinuedCheck.discontinued.length} 個上架方案，供應商已經停售</p>
                  <button
                    type="button"
                    onClick={handleDelistDiscontinued}
                    disabled={isDelisting}
                    className="rounded-md bg-amber-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-amber-400 disabled:opacity-50"
                  >
                    {isDelisting ? '下架中...' : `全部下架 ${discontinuedCheck.discontinued.length}`}
                  </button>
                </div>
                <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-xs text-white/70">
                  {discontinuedCheck.discontinued.map(product => <li key={product.id}>{product.country}｜{product.name}</li>)}
                </ul>
              </>
            )}
        </div>
      )}

      {syncCostResult && (
        <div className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
          syncCostResult.error
            ? 'border-red-400/30 bg-red-500/10 text-red-100'
            : 'border-cyan-300/25 bg-cyan-400/10 text-cyan-50'
        }`}>
          {syncCostResult.error ? (
            syncCostResult.error
          ) : (
            <>
              Micro 成本同步完成：已連結 {syncCostResult.linkedProducts || 0} 筆，成本變動 {syncCostResult.updated || 0} 筆，成本相同 {syncCostResult.unchanged || 0} 筆，找不到方案 {syncCostResult.missing || 0} 筆
              {(syncCostResult.failed || 0) > 0 && `，失敗 ${syncCostResult.failed} 筆`}
              {syncCostResult.message ? `。${syncCostResult.message}` : ''}
              {syncCostResult.rates && (
                <span className="mt-1 block text-xs opacity-80">
                  {syncCostResult.rates.source === 'supplier_topups'
                    ? `換算匯率（廠商儲值紀錄成本）：1 美金 = ${syncCostResult.rates.usdRate.toFixed(2)} 台幣、1 港幣 = ${syncCostResult.rates.hkdRate.toFixed(3)} 台幣`
                    : `尚無廠商儲值紀錄，暫用舊固定匯率：1 美金 = ${syncCostResult.rates.usdRate} 台幣、1 港幣 = ${syncCostResult.rates.hkdRate} 台幣`}
                </span>
              )}
            </>
          )}
        </div>
      )}

      {/* 篩選：狀態、搜尋、國家 */}
      <div className="mb-5 space-y-3 rounded-xl border border-white/10 bg-white/5 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex shrink-0 rounded-lg border border-white/10 bg-black/25 p-1" role="group" aria-label="上架狀態">
            {([['active', '上架中', activeProducts], ['inactive', '已下架', inactiveProducts], ['all', '全部', totalProducts]] as const).map(([value, label, count]) => (
              <button
                key={value}
                type="button"
                aria-pressed={statusFilter === value}
                onClick={() => changeFilter(() => setStatusFilter(value))}
                className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-bold transition-colors ${statusFilter === value ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white'}`}
              >
                {label} <span className="tabular-nums text-white/50">{count}</span>
              </button>
            ))}
          </div>
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-white/10 bg-black/25 px-3">
            <Search className="h-4 w-4 shrink-0 text-white/40" />
            <input
              type="search"
              value={searchText}
              onChange={event => changeFilter(() => setSearchText(event.target.value))}
              placeholder="搜尋國家、方案、天數、電信、Micro ID"
              aria-label="搜尋商品"
              className="w-full min-w-0 bg-transparent py-2 text-sm text-white outline-none placeholder:text-white/30"
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={!countryFilter}
            onClick={() => changeFilter(() => setCountryFilter(''))}
            className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${!countryFilter ? 'border-cyan-300/60 bg-cyan-400/15 text-cyan-100' : 'border-white/10 text-white/60 hover:bg-white/10'}`}
          >
            全部國家
          </button>
          {countryChips.map(([country, count]) => (
            <button
              key={country}
              type="button"
              aria-pressed={countryFilter === country}
              onClick={() => changeFilter(() => setCountryFilter(countryFilter === country ? '' : country))}
              className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${countryFilter === country ? 'border-cyan-300/60 bg-cyan-400/15 text-cyan-100' : 'border-white/10 text-white/60 hover:bg-white/10'} ${count === 0 ? 'opacity-40' : ''}`}
            >
              {getEsimCountryInfo(country).flag} {country} <span className="tabular-nums opacity-60">{count}</span>
            </button>
          ))}
        </div>
      </div>

      {isSelectionMode && (
        <div className="mb-6 rounded-lg border border-red-400/20 bg-red-500/10 px-4 py-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-sm font-bold text-white">表格編輯模式</p>
              <p className="mt-1 text-xs text-white/45">可直接修改欄位後一次儲存。已修改 {inlineEditChanges.length} 筆，已選 {selectedProducts.length} 筆。</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleInlineSave}
                disabled={isInlineSaving || inlineEditChanges.length === 0}
                className="rounded-md bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isInlineSaving ? '儲存中...' : `儲存變更 ${inlineEditChanges.length}`}
              </button>
              <button
                onClick={resetInlineDrafts}
                disabled={inlineEditChanges.length === 0}
                className="rounded-md border border-white/15 px-3 py-2 text-xs font-bold text-white/70 hover:bg-white/10 disabled:opacity-40"
              >
                還原變更
              </button>
              <button
                onClick={selectAllProducts}
                disabled={visibleProducts.length === 0}
                className="rounded-md border border-white/15 px-3 py-2 text-xs font-bold text-white/70 hover:bg-white/10 disabled:opacity-40"
              >
                全選目前顯示的商品
              </button>
              <button
                onClick={clearSelectedProducts}
                disabled={selectedProducts.length === 0}
                className="rounded-md border border-white/15 px-3 py-2 text-xs font-bold text-white/70 hover:bg-white/10 disabled:opacity-40"
              >
                清除勾選
              </button>
              <button
                onClick={handleBulkDelist}
                disabled={isDelisting || !selectedProducts.some(product => product.is_active)}
                className="inline-flex items-center gap-2 rounded-md bg-amber-500 px-3 py-2 text-xs font-bold text-black hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <EyeOff className="h-4 w-4" />
                {isDelisting ? '下架中...' : '下架已選'}
              </button>
              <button
                onClick={handleBulkDelete}
                disabled={isBulkDeleting || selectedProducts.length === 0}
                className="inline-flex items-center gap-2 rounded-md bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                {isBulkDeleting ? '刪除中...' : `刪除已選 ${selectedProducts.length}`}
              </button>
            </div>
          </div>
          {bulkDeleteResult && (
            <div className={`mt-3 rounded-md border px-3 py-2 text-sm ${bulkDeleteResult.error ? 'border-red-400/25 bg-red-500/10 text-red-200' : 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200'}`}>
              {bulkDeleteResult.error
                ? bulkDeleteResult.error
                : bulkDeleteResult.message || `已刪除 ${bulkDeleteResult.deleted || 0} 筆商品${bulkDeleteResult.warning ? `，${bulkDeleteResult.warning}` : ''}`}
            </div>
          )}
          {inlineEditResult && (
            <div className={`mt-3 rounded-md border px-3 py-2 text-sm ${inlineEditResult.error ? 'border-red-400/25 bg-red-500/10 text-red-200' : 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200'}`}>
              {inlineEditResult.error
                ? inlineEditResult.error
                : `已儲存 ${inlineEditResult.updated || 0} 筆商品${inlineEditResult.failed ? `，失敗 ${inlineEditResult.failed} 筆` : ''}`}
            </div>
          )}
        </div>
      )}

      {/* Products - Grouped by Country & Data */}
      {loading ? (
        <div className="text-center py-8 text-white/50">載入中...</div>
      ) : products.length === 0 ? (
        <div className="text-center py-8 text-white/50">尚未建立任何商品</div>
      ) : visibleProducts.length === 0 ? (
        <div className="text-center py-8 text-white/50">沒有符合條件的商品</div>
      ) : (() => {
        // 按國家分組
        const byCountry: Record<string, Product[]> = {};
        for (const p of visibleProducts) {
          if (!byCountry[p.country]) byCountry[p.country] = [];
          byCountry[p.country].push(p);
        }

        return Object.entries(byCountry).sort(([a], [b]) => (countryCounts.get(b) || 0) - (countryCounts.get(a) || 0) || a.localeCompare(b, 'zh-Hant')).map(([country, countryProducts]) => {
          // 按流量分組
          const byData: Record<string, Product[]> = {};
          for (const p of countryProducts) {
            const key = p.data_amount || '其他';
            if (!byData[key]) byData[key] = [];
            byData[key].push(p);
          }

          const countryActive = countryProducts.filter(p => p.is_active).length;
          const countryTotal = countryProducts.length;
          const countryIds = countryProducts.map(product => product.id);
          const selectedInCountry = countryIds.filter(id => selectedProductIds.has(id)).length;

          return (
            <div key={country} className="bg-white/5 border border-white/10 rounded-xl overflow-hidden backdrop-blur-sm mb-4">
              {/* Country Header */}
              <div className="w-full flex items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-white/5 hover:bg-white/10 transition-colors">
                <div className="flex items-center gap-3">
                  {isSelectionMode && (
                    <button
                      type="button"
                      onClick={() => toggleProductsSelected(countryIds)}
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        selectedInCountry === countryIds.length && countryIds.length > 0
                          ? 'border-red-300 bg-red-500 text-white'
                          : selectedInCountry > 0
                            ? 'border-red-300/60 bg-red-500/25 text-red-100'
                            : 'border-white/20 text-transparent hover:border-red-300'
                      }`}
                      aria-label={`勾選 ${country} 全部商品`}
                      title={selectedInCountry === countryIds.length ? `取消勾選 ${country}` : `勾選 ${country} 全部商品`}
                    >
                      <CheckSquare className="h-4 w-4" />
                    </button>
                  )}
                  <span className="text-2xl">
                    {getEsimCountryInfo(country).flag}
                  </span>
                  <div className="text-left">
                    <h3 className="text-lg font-bold text-white">{country}</h3>
                    <p className="text-xs text-white/40">
                      {Object.keys(byData).length} 種方案 · {countryTotal} 個商品{statusFilter === 'all' ? `（${countryActive} 上架）` : ''}
                      {isSelectionMode && selectedInCountry > 0 ? ` · 已選 ${selectedInCountry}` : ''}
                    </p>
                  </div>
                </div>
                {!countryFilter && searchKeywords.length === 0 && (
                <button
                  type="button"
                  onClick={() => toggleGroup(country)}
                  className="rounded-md p-2 text-white/45 hover:bg-white/10 hover:text-white/75"
                  aria-label={!isGroupOpen(country) ? `展開 ${country}` : `收合 ${country}`}
                >
                  <span className={`block transition-transform ${isGroupOpen(country) ? 'rotate-180' : ''}`}>▼</span>
                </button>
                )}
              </div>

              {/* Country Content */}
              {isGroupOpen(country) && (
                <div className="divide-y divide-white/5">
                  {Object.entries(byData).sort(([left], [right]) => compareEsimPlanOrder(left, right)).map(([dataAmount, dataProducts]) => {
                    const dataIds = dataProducts.map(product => product.id);
                    const selectedInData = dataIds.filter(id => selectedProductIds.has(id)).length;
                    return (
                    <div key={dataAmount}>
                      {/* Data Amount Header */}
                      <div className="px-6 py-2 bg-white/[0.02] flex items-center gap-2">
                        {isSelectionMode && (
                          <button
                            type="button"
                            onClick={() => toggleProductsSelected(dataIds)}
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                              selectedInData === dataIds.length && dataIds.length > 0
                                ? 'border-red-300 bg-red-500 text-white'
                                : selectedInData > 0
                                  ? 'border-red-300/60 bg-red-500/25 text-red-100'
                                  : 'border-white/20 text-transparent hover:border-red-300'
                            }`}
                            aria-label={`勾選 ${country} ${dataAmount}`}
                            title={selectedInData === dataIds.length ? `取消勾選 ${dataAmount}` : `勾選 ${dataAmount} 全部天數`}
                          >
                            <CheckSquare className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <span className="text-xs font-bold text-cyan-400/80">⚡</span>
                        <span className="text-sm font-bold text-white/70">{dataAmount}</span>
                        <span className="text-xs text-white/30">
                          · {dataProducts.length} 個天數方案
                          {isSelectionMode && selectedInData > 0 ? ` · 已選 ${selectedInData}` : ''}
                        </span>
                      </div>
                      {/* Products in this group */}
                      {dataProducts
                        .sort((a, b) => a.validity_days - b.validity_days)
                        .map((product) => {
                          const draft = productDrafts[product.id];
                          const isChanged = Boolean(inlineEditChanges.find(item => item.id === product.id));
                          const margin = getMargin(Number(draft?.price || product.price), product.supplier_cost_twd);
                          const marginRate = getMarginRate(Number(draft?.price || product.price), product.supplier_cost_twd);
                          const marginTone = margin === null ? 'text-white/30' : margin >= 0 ? 'text-emerald-300/80' : 'text-red-300/80';
                          return (
                        <div key={product.id} className={`px-4 sm:px-6 py-3 ${isSelectionMode ? 'overflow-x-auto' : ''} ${product.is_active ? '' : 'opacity-55'} transition-colors ${selectedProductIds.has(product.id) ? 'bg-red-400/10' : isChanged ? 'bg-emerald-400/10' : 'hover:bg-white/5'}`}>
                          <div className={`${isSelectionMode ? 'grid grid-cols-[auto_72px_minmax(180px,1.3fr)_minmax(130px,0.9fr)_minmax(120px,1fr)_90px_minmax(150px,1fr)_minmax(160px,1fr)_minmax(180px,1.2fr)_80px_88px_112px_auto] gap-3 items-start' : 'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4'}`}>
                            <div className={`${isSelectionMode ? 'contents' : 'flex items-center gap-3 sm:gap-6 flex-1 min-w-0'}`}>
                            {isSelectionMode && (
                              <button
                                type="button"
                                onClick={() => toggleProductSelected(product.id)}
                                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                                  selectedProductIds.has(product.id)
                                    ? 'border-red-300 bg-red-500 text-white'
                                    : 'border-white/20 text-transparent hover:border-red-300'
                                }`}
                                aria-label="選取商品"
                              >
                                <CheckSquare className="h-4 w-4" />
                              </button>
                            )}
                            {isSelectionMode ? (
                              <>
                                <input
                                  value={draft?.country || product.country}
                                  onChange={(event) => updateProductDraft(product.id, 'country', event.target.value)}
                                  className="rounded-md border border-white/15 bg-black/30 px-2 py-1.5 text-xs text-white"
                                  aria-label="國家"
                                />
                                <input
                                  value={draft?.name || product.name}
                                  onChange={(event) => updateProductDraft(product.id, 'name', event.target.value)}
                                  className="rounded-md border border-white/15 bg-black/30 px-2 py-1.5 text-xs text-white"
                                  aria-label="商品名稱"
                                />
                                <div className="rounded-md border border-cyan-300/15 bg-cyan-300/[0.04] px-2 py-1.5 text-[11px] leading-4 text-cyan-100/70">
                                  {product.supplier_plan_id ? (
                                    <>
                                      <div className="font-mono text-cyan-100">{product.supplier_plan_id}</div>
                                      <div className="truncate text-white/35" title={product.supplier_plan_name || undefined}>
                                        {product.supplier_plan_name || 'MicroEsim'}
                                      </div>
                                    </>
                                  ) : (
                                    <span className="text-white/25">手動商品</span>
                                  )}
                                </div>
                                <input
                                  value={draft?.data_amount ?? product.data_amount ?? ''}
                                  onChange={(event) => updateProductDraft(product.id, 'data_amount', event.target.value)}
                                  className="rounded-md border border-white/15 bg-black/30 px-2 py-1.5 text-xs text-white"
                                  aria-label="流量規格"
                                />
                                <input
                                  value={draft?.network_type ?? product.network_type ?? ''}
                                  onChange={(event) => updateProductDraft(product.id, 'network_type', event.target.value)}
                                  placeholder="4G / 5G"
                                  className="rounded-md border border-white/15 bg-black/30 px-2 py-1.5 text-xs text-white placeholder:text-white/25"
                                  aria-label="網路規格"
                                />
                                <input
                                  value={draft?.carrier_names ?? product.carrier_names ?? ''}
                                  onChange={(event) => updateProductDraft(product.id, 'carrier_names', event.target.value)}
                                  placeholder="KDDI / SoftBank"
                                  className="rounded-md border border-white/15 bg-black/30 px-2 py-1.5 text-xs text-white placeholder:text-white/25"
                                  aria-label="電信業者"
                                />
                                <input
                                  value={draft?.description ?? product.description ?? ''}
                                  onChange={(event) => updateProductDraft(product.id, 'description', event.target.value)}
                                  placeholder="熱點/短備註"
                                  className="rounded-md border border-white/15 bg-black/30 px-2 py-1.5 text-xs text-white placeholder:text-white/25"
                                  aria-label="給客人看的備註"
                                />
                                <input
                                  value={draft?.internal_note ?? product.internal_note ?? ''}
                                  onChange={(event) => updateProductDraft(product.id, 'internal_note', event.target.value)}
                                  placeholder="內部備註"
                                  className="rounded-md border border-white/15 bg-black/30 px-2 py-1.5 text-xs text-white placeholder:text-white/25"
                                  aria-label="內部備註"
                                />
                                <input
                                  type="number"
                                  min="1"
                                  value={draft?.validity_days || String(product.validity_days)}
                                  onChange={(event) => updateProductDraft(product.id, 'validity_days', event.target.value)}
                                  className="rounded-md border border-white/15 bg-black/30 px-2 py-1.5 text-xs text-white"
                                  aria-label="有效天數"
                                />
                                <input
                                  type="number"
                                  min="0"
                                  value={draft?.price || String(product.price)}
                                  onChange={(event) => updateProductDraft(product.id, 'price', event.target.value)}
                                  className="rounded-md border border-white/15 bg-black/30 px-2 py-1.5 text-xs text-white"
                                  aria-label="價格"
                                />
                                <div className="rounded-md border border-white/10 bg-black/20 px-2 py-1.5 text-[11px] leading-4 text-white/55">
                                  <div>成本 {money(product.supplier_cost_twd)}</div>
                                  <div className={marginTone}>
                                    毛利 {margin === null ? '未算' : money(margin)}
                                  </div>
                                  <div className={marginTone}>
                                    毛利率 {percent(marginRate)}
                                  </div>
                                </div>
                              </>
                            ) : (
                              <>
                                <span className="text-sm text-white/50 w-10 shrink-0 text-right">{product.validity_days}天</span>
                                <div className="min-w-0">
                                  <div className="truncate text-sm font-medium text-white/90">{product.name}</div>
                                  {product.network_type && <div className="mt-1 text-xs font-bold text-cyan-200/70">{product.network_type}</div>}
                                  {product.carrier_names && <div className="mt-1 text-xs text-white/40">電信業者：{product.carrier_names.replaceAll(' / ', '、')}</div>}
                                  {product.supplier_plan_id && (
                                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] leading-4">
                                      <span className="rounded border border-cyan-300/20 bg-cyan-300/[0.06] px-1.5 py-0.5 font-mono text-cyan-100/80">
                                        Micro ID {product.supplier_plan_id}
                                      </span>
                                      {product.supplier_plan_name && (
                                        <span className="max-w-[520px] truncate text-white/35" title={product.supplier_plan_name}>
                                          {product.supplier_plan_name}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </>
                            )}
                            {duplicateNameCounts[product.name] > 1 && (
                              <span className="text-[10px] text-white/40 bg-white/10 rounded px-1.5 py-0.5 shrink-0">
                                ID {product.id.slice(0, 8)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-end gap-4 shrink-0">
                            {!isSelectionMode && (
                              <div className="text-right">
                                <div className="text-sm font-bold text-white/90">NT${product.price}</div>
                                <div className="text-[11px] text-white/40">
                                  成本 {money(product.supplier_cost_twd)}
                                  {margin !== null && <span className={margin >= 0 ? 'text-emerald-300/70' : 'text-red-300/70'}> / 利 {money(margin)}</span>}
                                </div>
                                <div className={`text-[11px] ${margin === null ? 'text-white/30' : margin >= 0 ? 'text-emerald-300/70' : 'text-red-300/70'}`}>
                                  毛利率 {percent(marginRate)}
                                </div>
                              </div>
                            )}
                            <span className="text-xs w-12 text-center">
                              <span className={product.stock.available > 0 ? 'text-green-400' : 'text-red-400'}>{product.stock.available}</span>
                              <span className="text-white/30">/{product.stock.total}</span>
                            </span>
                            <button
                              onClick={() => handleToggleActive(product)}
                              aria-label={product.is_active ? `下架 ${product.name}` : `上架 ${product.name}`}
                              title={product.is_active ? '上架中，點一下下架' : '已下架，點一下重新上架'}
                              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${product.is_active ? 'bg-green-500' : 'bg-gray-600'}`}
                            >
                              <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${product.is_active ? 'translate-x-4' : 'translate-x-0.5'}`} />
                            </button>
                            <button onClick={() => openEditModal(product)} className="whitespace-nowrap text-blue-400 hover:text-blue-300 text-xs transition-colors">編輯</button>
                            {!isSelectionMode && <button onClick={() => setDeleteConfirmId(product.id)} className="whitespace-nowrap text-red-400 hover:text-red-300 text-xs transition-colors">刪除</button>}
                          </div>
                          </div>
                        </div>
                      );
                    })}
                    </div>
                  );})}
                </div>
              )}
            </div>
          );
        });
      })()}

      {/* Add Product Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#1A1A2E] border border-white/10 rounded-xl shadow-2xl max-w-md w-full p-6 text-white max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-white">新增商品</h2>
              <button onClick={() => setIsAddModalOpen(false)} className="text-white/50 hover:text-white transition-colors">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleAddSubmit}>
              {renderFormFields(formData, setFormData)}
              <div className="mt-6 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 border border-white/20 rounded-md text-sm font-medium text-white/70 hover:bg-white/10 hover:text-white focus:outline-none transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none disabled:opacity-50 transition-colors"
                >
                  {isSubmitting ? '處理中...' : '確認新增'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Product Modal */}
      {isEditModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#1A1A2E] border border-white/10 rounded-xl shadow-2xl max-w-md w-full p-6 text-white max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-white">編輯商品</h2>
              <button onClick={() => setIsEditModalOpen(false)} className="text-white/50 hover:text-white transition-colors">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleEditSubmit}>
              {renderFormFields(editFormData, setEditFormData)}
              <div className="mt-6 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 border border-white/20 rounded-md text-sm font-medium text-white/70 hover:bg-white/10 hover:text-white focus:outline-none transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none disabled:opacity-50 transition-colors"
                >
                  {isSubmitting ? '處理中...' : '儲存變更'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Series Modal */}
      {isQuickOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#1A1A2E] border border-white/10 rounded-xl shadow-2xl max-w-4xl w-full p-6 text-white max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h2 className="text-xl font-bold text-white">快速建立系列商品</h2>
                <p className="text-xs text-white/40 mt-1">用同一套命名規則一次產生多個天數方案</p>
              </div>
              <button onClick={() => setIsQuickOpen(false)} className="text-white/50 hover:text-white transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-white/70 mb-1">國家</label>
                    <select
                      className="w-full border-white/20 rounded-md p-2 border text-white bg-black/40"
                      value={quickForm.country}
                      onChange={(e) => setQuickForm({ ...quickForm, country: e.target.value })}
                    >
                      {countryOptions.map(c => <option key={c} value={c} className="text-black">{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-white/70 mb-1">名稱結尾</label>
                    <input
                      className="w-full border-white/20 rounded-md p-2 border text-white bg-black/40 placeholder:text-white/30"
                      value={quickForm.suffix}
                      onChange={(e) => setQuickForm({ ...quickForm, suffix: e.target.value })}
                      placeholder="原生網路"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-white/70 mb-1">商品名稱前綴</label>
                  <input
                    className="w-full border-white/20 rounded-md p-2 border text-white bg-black/40 placeholder:text-white/30"
                    value={quickForm.baseName}
                    onChange={(e) => setQuickForm({ ...quickForm, baseName: e.target.value })}
                    placeholder="日本 KDDI 不限速吃到飽"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-white/70 mb-1">天數</label>
                    <input
                      className="w-full border-white/20 rounded-md p-2 border text-white bg-black/40 placeholder:text-white/30"
                      value={quickForm.days}
                      onChange={(e) => setQuickForm({ ...quickForm, days: e.target.value })}
                      placeholder="3,5,7,10,15"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-white/70 mb-1">價格</label>
                    <input
                      className="w-full border-white/20 rounded-md p-2 border text-white bg-black/40 placeholder:text-white/30"
                      value={quickForm.prices}
                      onChange={(e) => setQuickForm({ ...quickForm, prices: e.target.value })}
                      placeholder="399,599,799,1299,1799"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-white/70 mb-1">熱點規則</label>
                    <select
                      className="w-full border-white/20 rounded-md p-2 border text-white bg-black/40"
                      value={quickForm.hotspotMode}
                      onChange={(e) => setQuickForm({ ...quickForm, hotspotMode: e.target.value })}
                    >
                      <option value="total" className="text-black">熱點總量</option>
                      <option value="daily" className="text-black">每日熱點</option>
                      <option value="custom" className="text-black">自訂文字</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-white/70 mb-1">熱點數值或文字</label>
                    <input
                      className="w-full border-white/20 rounded-md p-2 border text-white bg-black/40 placeholder:text-white/30"
                      value={quickForm.hotspotGb}
                      onChange={(e) => setQuickForm({ ...quickForm, hotspotGb: e.target.value })}
                      placeholder={quickForm.hotspotMode === 'custom' ? '熱點總量4GB' : '4'}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-white/70 mb-1">流量規格前綴</label>
                  <input
                    className="w-full border-white/20 rounded-md p-2 border text-white bg-black/40 placeholder:text-white/30"
                    value={quickForm.dataPrefix}
                    onChange={(e) => setQuickForm({ ...quickForm, dataPrefix: e.target.value })}
                    placeholder="不限速上網吃到飽"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-white/70 mb-1">給客人看的備註（選填）</label>
                  <input
                    className="w-full border-white/20 rounded-md p-2 border text-white bg-black/40 placeholder:text-white/30"
                    value={quickForm.description}
                    onChange={(e) => setQuickForm({ ...quickForm, description: e.target.value })}
                    placeholder={hotspotText}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/70 mb-1">內部備註（選填）</label>
                  <textarea
                    rows={3}
                    className="w-full border-white/20 rounded-md p-2 border text-white bg-black/40 placeholder:text-white/30"
                    value={quickForm.internal_note}
                    onChange={(e) => setQuickForm({ ...quickForm, internal_note: e.target.value })}
                    placeholder="不顯示給客人，例如供應商限制、成本備註"
                  />
                </div>
              </div>

              <div>
                <p className="text-sm text-white/60 mb-2">預覽：{quickPreview.length} 筆商品</p>
                <div className="max-h-[420px] overflow-y-auto bg-black/30 rounded-lg border border-white/10">
                  <table className="w-full text-xs">
                    <thead><tr className="text-white/40 border-b border-white/10">
                      <th className="px-3 py-2 text-left">名稱</th>
                      <th className="px-3 py-2 text-right">天數</th>
                      <th className="px-3 py-2 text-right">價格</th>
                    </tr></thead>
                    <tbody>{quickPreview.map((item, i) => (
                      <tr key={`${item.name}-${i}`} className="border-b border-white/5">
                        <td className="px-3 py-2 text-white/80">{item.name}<div className="text-white/40 mt-0.5">{item.data_amount}</div><div className="text-cyan-300/80 mt-0.5">{item.description}</div></td>
                        <td className="px-3 py-2 text-right text-white/60">{item.validity_days}</td>
                        <td className={`px-3 py-2 text-right ${item.price ? 'text-white/80' : 'text-red-300'}`}>{item.price ? `NT${item.price}` : '缺價格'}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>

                {quickResult && (
                  <div className={`p-4 rounded-lg mt-4 text-sm ${quickResult.error ? 'bg-red-500/10 border border-red-500/20 text-red-400' : 'bg-green-500/10 border border-green-500/20 text-green-400'}`}>
                    {quickResult.error ? quickResult.error : `新增完成：成功 ${quickResult.inserted} 筆，跳過 ${quickResult.skipped} 筆`}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setIsQuickOpen(false)} className="px-4 py-2 border border-white/20 rounded-lg text-sm text-white/70 hover:bg-white/10">關閉</button>
              <button
                onClick={handleQuickSubmit}
                disabled={isQuickSubmitting || quickPreview.length === 0}
                className={`px-6 py-2 rounded-lg text-sm font-bold ${isQuickSubmitting || quickPreview.length === 0 ? 'bg-gray-600 text-gray-400 cursor-not-allowed' : 'bg-emerald-600 hover:bg-emerald-500 text-white'}`}
              >
                {isQuickSubmitting ? '新增中...' : `確認新增 ${quickPreview.length} 筆`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Replace Modal */}
      {isReplaceOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#1A1A2E] border border-white/10 rounded-xl shadow-2xl max-w-3xl w-full p-6 text-white max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h2 className="text-xl font-bold text-white">批量替換商品文字</h2>
                <p className="text-xs text-white/40 mt-1">先預覽再更新，適合改熱點分享、線路名稱或方案文字</p>
              </div>
              <button onClick={() => setIsReplaceOpen(false)} className="text-white/50 hover:text-white transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              <div>
                <label className="block text-sm font-medium text-white/70 mb-1">國家範圍</label>
                <select
                  className="w-full border-white/20 rounded-md p-2 border text-white bg-black/40"
                  value={replaceForm.country}
                  onChange={(e) => setReplaceForm({ ...replaceForm, country: e.target.value })}
                >
                  <option value="全部" className="text-black">全部</option>
                  {countryOptions.map(c => <option key={c} value={c} className="text-black">{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-white/70 mb-1">替換欄位</label>
                <select
                  className="w-full border-white/20 rounded-md p-2 border text-white bg-black/40"
                  value={replaceForm.field}
                  onChange={(e) => setReplaceForm({ ...replaceForm, field: e.target.value as ReplaceField })}
                >
                  <option value="all" className="text-black">商品名稱 + 流量規格 + 客人備註 + 內部備註</option>
                  <option value="name" className="text-black">只改商品名稱</option>
                  <option value="data_amount" className="text-black">只改流量規格</option>
                  <option value="description" className="text-black">只改客人備註</option>
                  <option value="internal_note" className="text-black">只改內部備註</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-white/70 mb-1">尋找文字</label>
                <input
                  className="w-full border-white/20 rounded-md p-2 border text-white bg-black/40 placeholder:text-white/30"
                  value={replaceForm.findText}
                  onChange={(e) => { setReplaceForm({ ...replaceForm, findText: e.target.value }); setReplaceResult(null); }}
                  placeholder="每日熱點2GB"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-white/70 mb-1">替換成</label>
                <input
                  className="w-full border-white/20 rounded-md p-2 border text-white bg-black/40 placeholder:text-white/30"
                  value={replaceForm.replaceText}
                  onChange={(e) => { setReplaceForm({ ...replaceForm, replaceText: e.target.value }); setReplaceResult(null); }}
                  placeholder="熱點總量4GB"
                />
              </div>
            </div>

            <p className="text-sm text-white/60 mb-2">預覽：{replacePreview.length} 筆商品會更新</p>
            <div className="max-h-72 overflow-y-auto bg-black/30 rounded-lg border border-white/10 mb-4">
              {replacePreview.length === 0 ? (
                <div className="text-sm text-white/40 px-4 py-6 text-center">沒有找到符合的文字</div>
              ) : (
                <table className="w-full text-xs">
                  <thead><tr className="text-white/40 border-b border-white/10">
                    <th className="px-3 py-2 text-left">原商品</th>
                    <th className="px-3 py-2 text-left">更新後</th>
                  </tr></thead>
                  <tbody>{replacePreview.map(({ product, updates }) => (
                    <tr key={product.id} className="border-b border-white/5 align-top">
                      <td className="px-3 py-2 text-white/60">
                        <div>{product.name}</div>
                        <div className="text-white/35 mt-1">{product.data_amount || '-'}</div>
                      </td>
                      <td className="px-3 py-2 text-white/85">
                        <div>{updates.name || product.name}</div>
                        <div className="text-cyan-300/80 mt-1">{updates.data_amount || product.data_amount || '-'}</div>
                      </td>
                    </tr>
                  ))}</tbody>
                </table>
              )}
            </div>

            {replaceResult && (
              <div className={`p-4 rounded-lg mb-4 text-sm ${replaceResult.error ? 'bg-red-500/10 border border-red-500/20 text-red-400' : 'bg-green-500/10 border border-green-500/20 text-green-400'}`}>
                {replaceResult.error ? replaceResult.error : `已更新 ${replaceResult.updated} 筆商品`}
              </div>
            )}

            <div className="flex justify-end gap-3">
              <button onClick={() => setIsReplaceOpen(false)} className="px-4 py-2 border border-white/20 rounded-lg text-sm text-white/70 hover:bg-white/10">關閉</button>
              <button
                onClick={handleReplaceSubmit}
                disabled={isReplaceSubmitting || replacePreview.length === 0 || !replaceForm.findText}
                className={`px-6 py-2 rounded-lg text-sm font-bold ${isReplaceSubmitting || replacePreview.length === 0 || !replaceForm.findText ? 'bg-gray-600 text-gray-400 cursor-not-allowed' : 'bg-amber-500 hover:bg-amber-400 text-black'}`}
              >
                {isReplaceSubmitting ? '更新中...' : `確認更新 ${replacePreview.length} 筆`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Frontend Sort Modal */}
      {isSortOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#1A1A2E] border border-white/10 rounded-xl shadow-2xl max-w-4xl w-full p-6 text-white max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h2 className="text-xl font-bold text-white">前台商品排序</h2>
                <p className="text-xs text-white/40 mt-1">國家可自訂順序；方案種類與流量大小由系統自動排列</p>
              </div>
              <button onClick={() => setIsSortOpen(false)} className="text-white/50 hover:text-white transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>

            {isSortLoading ? (
              <div className="text-center py-10 text-white/50">讀取排序設定中...</div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {renderSortableList('countries', `國家排序 (${sortForm.countries.length})`, sortForm.countries)}
                {renderSortableList('plans', `方案排序 (${sortForm.plans.length})`, sortForm.plans)}
              </div>
            )}

            <div className="mt-4 rounded-lg border border-white/10 bg-black/25 p-3 text-xs text-white/50">
              <p>國家可拖曳調整；方案固定依不限速吃到飽、限速吃到飽、計日型、計量型排列。</p>
              <p className="mt-1">計日型與計量型會依用量由高至低；相同種類與用量才採用拖曳順序。新方案會自動套用規則，天數由短至長。</p>
            </div>

            {sortResult && (
              <div className={`p-4 rounded-lg mt-4 text-sm ${sortResult.error ? 'bg-red-500/10 border border-red-500/20 text-red-400' : 'bg-green-500/10 border border-green-500/20 text-green-400'}`}>
                {sortResult.error || '排序設定已儲存，前台重新整理後會套用'}
              </div>
            )}

            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setIsSortOpen(false)} className="px-4 py-2 border border-white/20 rounded-lg text-sm text-white/70 hover:bg-white/10">關閉</button>
              <button
                onClick={handleSortSubmit}
                disabled={isSortSubmitting || isSortLoading}
                className={`px-6 py-2 rounded-lg text-sm font-bold ${isSortSubmitting || isSortLoading ? 'bg-gray-600 text-gray-400 cursor-not-allowed' : 'bg-cyan-600 hover:bg-cyan-500 text-white'}`}
              >
                {isSortSubmitting ? '儲存中...' : '儲存排序'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Import Modal */}
      {isBatchOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#1A1A2E] border border-white/10 rounded-xl shadow-2xl max-w-2xl w-full p-6 text-white max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold">📋 批量匯入商品</h2>
              <button onClick={() => setIsBatchOpen(false)} className="text-white/50 hover:text-white">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            <p className="text-sm text-white/50 mb-2">從 Google 試算表複製貼上，欄位順序：<span className="text-white/70">商品名稱 → 國家 → 流量規格 → 客人備註 → 有效天數 → 價格 → 內部備註</span></p>
            <p className="text-xs text-white/30 mb-3">舊的 5 欄格式仍可匯入；第一行如果是標題會自動跳過，重複的商品 (同名稱+國家+天數) 會自動排除</p>

            <textarea
              rows={8}
              className="w-full bg-black/40 border border-white/20 rounded-lg p-3 text-sm text-white font-mono placeholder:text-white/20 mb-3 resize-none"
              placeholder="從 Google 試算表複製貼上... 日本 KDDI 5G不限速吃到飽3天	日本	KIDD原生網路不限速上網吃到飽	熱點分享總量2GB	3	399	供應商原文或內部注意事項"
              value={batchText}
              onChange={(e) => {
                setBatchText(e.target.value);
                setBatchPreview(parseBatchText(e.target.value));
                setBatchResult(null);
              }}
            />

            {batchPreview.length > 0 && !batchResult && (
              <div className="mb-4">
                <p className="text-sm text-white/60 mb-2">預覽：{batchPreview.length} 筆商品</p>
                <div className="max-h-48 overflow-y-auto bg-black/30 rounded-lg border border-white/10">
                  <table className="w-full text-xs">
                    <thead><tr className="text-white/40 border-b border-white/10">
                      <th className="px-3 py-1.5 text-left">名稱</th>
                      <th className="px-3 py-1.5 text-left">國家</th>
                      <th className="px-3 py-1.5 text-left">流量</th>
                      <th className="px-3 py-1.5 text-left">客人備註</th>
                      <th className="px-3 py-1.5 text-left">內部備註</th>
                      <th className="px-3 py-1.5 text-right">天數</th>
                      <th className="px-3 py-1.5 text-right">價格</th>
                    </tr></thead>
                    <tbody>{batchPreview.map((r, i) => (
                      <tr key={i} className="border-b border-white/5">
                        <td className="px-3 py-1.5 text-white/80">{r.name}</td>
                        <td className="px-3 py-1.5 text-white/60">{r.country}</td>
                        <td className="px-3 py-1.5 text-white/60">{r.data_amount}</td>
                        <td className="px-3 py-1.5 text-cyan-300/80">{r.hotspot_sharing}</td>
                        <td className="px-3 py-1.5 text-amber-200/70">{r.internal_note}</td>
                        <td className="px-3 py-1.5 text-right text-white/60">{r.validity_days}</td>
                        <td className="px-3 py-1.5 text-right text-white/80">NT${r.price}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              </div>
            )}

            {batchResult && (
              <div className={`p-4 rounded-lg mb-4 text-sm ${batchResult.error ? 'bg-red-500/10 border border-red-500/20 text-red-400' : 'bg-green-500/10 border border-green-500/20 text-green-400'}`}>
                {batchResult.error ? (
                  <p>❌ {batchResult.error}</p>
                ) : (
                  <div>
                    <p className="font-bold mb-1">✅ 匯入完成</p>
                    <p>成功新增: {batchResult.inserted} 筆</p>
                    {batchResult.skipped > 0 && <p>跳過 (重複/無效): {batchResult.skipped} 筆</p>}
                    {batchResult.skippedItems?.map((s: any, i: number) => (
                      <p key={i} className="text-xs text-yellow-400/70 mt-1">  → {s.name}: {s.reason}</p>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-3">
              <button onClick={() => setIsBatchOpen(false)} className="px-4 py-2 border border-white/20 rounded-lg text-sm text-white/70 hover:bg-white/10">關閉</button>
              {!batchResult?.inserted && (
                <button
                  onClick={handleBatchSubmit}
                  disabled={isBatchSubmitting || batchPreview.length === 0}
                  className={`px-6 py-2 rounded-lg text-sm font-bold ${isBatchSubmitting || batchPreview.length === 0 ? 'bg-gray-600 text-gray-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500 text-white'}`}
                >
                  {isBatchSubmitting ? '匯入中...' : `確認匯入 ${batchPreview.length} 筆`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#1A1A2E] border border-white/10 rounded-xl shadow-2xl max-w-sm w-full p-6 text-white">
            <h2 className="text-xl font-bold text-white mb-2">確認刪除</h2>
            <p className="text-white/60 text-sm mb-2">
              確定要刪除這個商品嗎？
            </p>
            <p className="text-red-400 text-sm mb-6">
              ⚠️ 注意：刪除商品會<strong>連帶刪除</strong>該商品下所有的 eSIM 庫存。此操作無法復原。有會員訂單的商品會改為下架，會員紀錄不會消失。
            </p>
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="px-4 py-2 border border-white/20 rounded-md text-sm font-medium text-white/70 hover:bg-white/10 hover:text-white focus:outline-none transition-colors"
              >
                取消
              </button>
              <button
                onClick={() => handleDelete(deleteConfirmId)}
                className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-red-600 hover:bg-red-700 focus:outline-none transition-colors"
              >
                確認刪除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
