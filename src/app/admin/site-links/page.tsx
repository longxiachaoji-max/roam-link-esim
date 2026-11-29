'use client';

import { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Link2, Search } from 'lucide-react';
import { buildSiteLinkCategories, toAbsoluteUrl, type SiteLinkCategory } from '@/lib/site-links';

export default function SiteLinksPage() {
  const categories = useMemo(() => buildSiteLinkCategories(), []);
  const [activeId, setActiveId] = useState<SiteLinkCategory['id'] | 'all'>('all');
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState<string | null>(null);

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const input = document.createElement('textarea');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      input.remove();
    }
    setCopied(url);
    window.setTimeout(() => setCopied(current => (current === url ? null : current)), 1500);
  };

  const keyword = query.trim().toLowerCase();
  const visible = categories
    .filter(category => activeId === 'all' || category.id === activeId)
    .map(category => ({
      ...category,
      groups: category.groups
        .map(group => ({
          ...group,
          links: group.links.filter(link => !keyword
            || link.name.toLowerCase().includes(keyword)
            || toAbsoluteUrl(link.href).toLowerCase().includes(keyword)
            || decodeURIComponent(link.href).toLowerCase().includes(keyword))
        }))
        .filter(group => group.links.length)
    }))
    .filter(category => category.groups.length);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-white"><Link2 size={22} />站內連結</h1>
        <p className="mt-2 text-sm text-white/40">網站所有常用連結，按右邊的按鈕可以複製完整網址。</p>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-2">
        {[{ id: 'all' as const, name: '全部' }, ...categories].map(category => (
          <button
            key={category.id}
            type="button"
            onClick={() => setActiveId(category.id)}
            className={`h-9 rounded-md px-4 text-sm font-semibold transition-colors ${activeId === category.id ? 'bg-cyan-500 text-[#071317]' : 'border border-white/10 bg-white/5 text-white/65 hover:bg-white/10'}`}
          >
            {category.name}
          </button>
        ))}
        <label className="relative ml-auto w-full sm:w-64">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/30" />
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="搜尋名稱或網址" className="h-9 w-full rounded-md border border-white/10 bg-black/20 pl-9 pr-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-cyan-400/50" />
        </label>
      </div>

      {visible.length === 0 && <p className="py-16 text-center text-sm text-white/40">找不到符合的連結</p>}

      <div className="space-y-8">
        {visible.map(category => (
          <section key={category.id}>
            <div className="mb-3 flex items-baseline gap-3">
              <h2 className="text-lg font-bold text-white">{category.name}</h2>
              <p className="text-xs text-white/40">{category.description}</p>
            </div>
            <div className="space-y-4">
              {category.groups.map(group => (
                <div key={group.title} className="overflow-hidden rounded-md border border-white/8 bg-[#17171f]">
                  <p className="border-b border-white/8 bg-white/[0.03] px-4 py-2 text-xs font-semibold text-white/50">{group.title}</p>
                  <ul className="divide-y divide-white/6">
                    {group.links.map(link => {
                      const url = toAbsoluteUrl(link.href);
                      const isCopied = copied === url;
                      const displayUrl = (() => { try { return decodeURI(url); } catch { return url; } })();
                      return (
                        <li key={`${group.title}-${link.href}`} className="flex items-center gap-3 px-4 py-3">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-white/90">{link.name}</p>
                            <p className="truncate font-mono text-xs text-cyan-200/70">{displayUrl}</p>
                            {link.note && <p className="mt-0.5 text-xs text-white/35">{link.note}</p>}
                          </div>
                          <a href={url} target="_blank" rel="noopener noreferrer" title="開啟" aria-label={`開啟 ${link.name}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-white/10 text-white/50 hover:bg-white/5 hover:text-white">
                            <ExternalLink size={15} />
                          </a>
                          <button type="button" onClick={() => void copy(url)} aria-label={`複製 ${link.name} 的網址`} className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md px-3 text-xs font-bold transition-colors ${isCopied ? 'bg-emerald-500/20 text-emerald-200' : 'bg-cyan-500/15 text-cyan-100 hover:bg-cyan-500/25'}`}>
                            {isCopied ? <Check size={14} /> : <Copy size={14} />}{isCopied ? '已複製' : '複製'}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
