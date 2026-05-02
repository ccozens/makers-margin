<script lang="ts">
  import { onMount } from 'svelte';
  import { user } from '$lib/auth';
  import { getSales, deleteSale } from '$lib/firestore';
  import { getCurrentTaxYear, taxYearLabel, formatGBP } from '$lib/taxLogic';
  import { deriveSale, PLATFORM_LABELS, PLATFORM_COLOURS, type Platform } from '$lib/types';
  import type { Sale } from '$lib/types';

  let allSales: Sale[] = [];
  let loading = true;
  let deleting: string | null = null;

  let filterTaxYear = getCurrentTaxYear();
  let filterPlatform: Platform | 'all' = 'all';

  // Simple tax year options — last 3 years
  const currentYear = new Date().getFullYear();
  const taxYearOptions = [0, 1, 2].map((offset) => {
    const start = currentYear - offset;
    return `${start}-${String(start + 1).slice(2)}`;
  });

  onMount(async () => {
    if (!$user) return;
    await loadSales();
  });

  async function loadSales() {
    if (!$user) return;
    loading = true;
    allSales = await getSales($user.uid, filterTaxYear);
    loading = false;
  }

  $: filtered = filterPlatform === 'all'
    ? allSales
    : allSales.filter((s) => s.platform === filterPlatform);

  $: derived = filtered.map(deriveSale);

  $: totals = derived.reduce(
    (acc, s) => ({
      gross: acc.gross + s.saleAmount,
      fees: acc.fees + s.platformFee,
      profit: acc.profit + s.netProfit
    }),
    { gross: 0, fees: 0, profit: 0 }
  );

  async function handleDelete(saleId: string) {
    if (!$user || !confirm('Delete this sale? This cannot be undone.')) return;
    deleting = saleId;
    await deleteSale($user.uid, saleId);
    allSales = allSales.filter((s) => s.id !== saleId);
    deleting = null;
  }
</script>

<div class="p-6 max-w-5xl">
  <div class="flex items-center justify-between mb-6">
    <div>
      <h1 class="text-xl font-semibold text-stone-900">Sales</h1>
      <p class="text-sm text-stone-500 mt-0.5">{taxYearLabel(filterTaxYear)}</p>
    </div>
    <a href="/sales/add" class="btn-primary">+ Add sale</a>
  </div>

  <!-- Filters -->
  <div class="flex gap-3 mb-5 flex-wrap">
    <select class="select w-auto" bind:value={filterTaxYear} on:change={loadSales}>
      {#each taxYearOptions as yr}
        <option value={yr}>{taxYearLabel(yr)}</option>
      {/each}
    </select>
    <select class="select w-auto" bind:value={filterPlatform}>
      <option value="all">All platforms</option>
      {#each Object.entries(PLATFORM_LABELS) as [value, label]}
        <option {value}>{label}</option>
      {/each}
    </select>
  </div>

  {#if loading}
    <div class="flex items-center gap-2 text-sm text-stone-400">
      <div class="w-4 h-4 border-2 border-brand-400 border-t-transparent rounded-full animate-spin"></div>
      Loading…
    </div>
  {:else if derived.length === 0}
    <div class="card text-center py-10">
      <p class="text-stone-500 mb-3">No sales recorded for this period.</p>
      <a href="/sales/add" class="btn-primary">Add your first sale</a>
    </div>
  {:else}
    <!-- Totals bar -->
    <div class="grid grid-cols-3 gap-4 mb-4">
      <div class="card py-3">
        <p class="text-xs text-stone-500">Gross income</p>
        <p class="text-lg font-bold text-stone-900">{formatGBP(totals.gross)}</p>
      </div>
      <div class="card py-3">
        <p class="text-xs text-stone-500">Platform fees</p>
        <p class="text-lg font-bold text-stone-900">{formatGBP(totals.fees)}</p>
      </div>
      <div class="card py-3">
        <p class="text-xs text-stone-500">Net profit</p>
        <p class="text-lg font-bold {totals.profit >= 0 ? 'text-green-700' : 'text-red-600'}">{formatGBP(totals.profit)}</p>
      </div>
    </div>

    <!-- Sales table -->
    <div class="card p-0 overflow-hidden">
      <table class="w-full text-sm">
        <thead class="border-b border-stone-200 bg-stone-50">
          <tr>
            <th class="text-left px-4 py-3 font-medium text-stone-600">Item</th>
            <th class="text-left px-4 py-3 font-medium text-stone-600">Date</th>
            <th class="text-right px-4 py-3 font-medium text-stone-600">Gross</th>
            <th class="text-right px-4 py-3 font-medium text-stone-600">Fees</th>
            <th class="text-right px-4 py-3 font-medium text-stone-600">Materials</th>
            <th class="text-right px-4 py-3 font-medium text-stone-600">Profit</th>
            <th class="px-4 py-3"></th>
          </tr>
        </thead>
        <tbody>
          {#each derived as sale}
            <tr class="border-b border-stone-100 last:border-0 hover:bg-stone-50 transition-colors">
              <td class="px-4 py-3">
                <p class="font-medium text-stone-900 truncate max-w-[200px]">{sale.title}</p>
                <span class="text-xs px-1.5 py-0.5 rounded-full {PLATFORM_COLOURS[sale.platform]}">
                  {PLATFORM_LABELS[sale.platform]}
                </span>
                {#if sale.source === 'api'}
                  <span class="text-xs text-stone-400 ml-1">synced</span>
                {/if}
              </td>
              <td class="px-4 py-3 text-stone-500 whitespace-nowrap">
                {sale.saleDate.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })}
              </td>
              <td class="px-4 py-3 text-right font-medium">{formatGBP(sale.saleAmount)}</td>
              <td class="px-4 py-3 text-right text-stone-500">{formatGBP(sale.platformFee)}</td>
              <td class="px-4 py-3 text-right text-stone-500">{formatGBP(sale.materialsCost)}</td>
              <td class="px-4 py-3 text-right font-medium {sale.netProfit >= 0 ? 'text-green-700' : 'text-red-500'}">
                {formatGBP(sale.netProfit)}
              </td>
              <td class="px-4 py-3 text-right">
                {#if sale.source === 'manual'}
                  <button
                    class="text-xs text-red-400 hover:text-red-600 transition-colors"
                    on:click={() => handleDelete(sale.id)}
                    disabled={deleting === sale.id}
                  >
                    {deleting === sale.id ? '…' : 'Delete'}
                  </button>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>
