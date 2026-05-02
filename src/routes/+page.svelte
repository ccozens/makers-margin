<script lang="ts">
  import { onMount } from 'svelte';
  import { user } from '$lib/auth';
  import { getSales } from '$lib/firestore';
  import { getSales as getExpenses } from '$lib/firestore';
  import { getExpenses as fetchExpenses } from '$lib/firestore';
  import {
    getCurrentTaxYear,
    taxYearLabel,
    buildTaxYearSummary,
    formatGBP,
    TRADING_ALLOWANCE
  } from '$lib/taxLogic';
  import { deriveSale } from '$lib/types';
  import type { Sale, Expense, Platform } from '$lib/types';
  import { PLATFORM_LABELS, PLATFORM_COLOURS } from '$lib/types';

  let sales: Sale[] = [];
  let expenses: Expense[] = [];
  let loading = true;
  const currentTaxYear = getCurrentTaxYear();

  onMount(async () => {
    if (!$user) return;
    [sales, expenses] = await Promise.all([
      getSales($user.uid, currentTaxYear),
      fetchExpenses($user.uid, currentTaxYear)
    ]);
    loading = false;
  });

  $: summary = buildTaxYearSummary(currentTaxYear, sales, expenses);
  $: platformEntries = Object.entries(summary.byPlatform) as [Platform, (typeof summary.byPlatform)[Platform]][];
  $: recentSales = sales.slice(0, 8).map(deriveSale);
  $: approachingTradingAllowance =
    summary.taxableProfit > TRADING_ALLOWANCE * 0.8 &&
    summary.taxableProfit <= TRADING_ALLOWANCE;
  $: exceedsTradingAllowance = summary.taxableProfit > TRADING_ALLOWANCE;
</script>

<div class="p-6 max-w-5xl">
  <div class="mb-6">
    <h1 class="text-xl font-semibold text-stone-900">Dashboard</h1>
    <p class="text-sm text-stone-500 mt-0.5">{taxYearLabel(currentTaxYear)}</p>
  </div>

  {#if loading}
    <div class="flex items-center gap-2 text-sm text-stone-400">
      <div class="w-4 h-4 border-2 border-brand-400 border-t-transparent rounded-full animate-spin"></div>
      Loading…
    </div>
  {:else}
    <!-- Summary cards -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      <div class="card">
        <p class="text-xs font-medium text-stone-500 uppercase tracking-wide">Gross Income</p>
        <p class="text-2xl font-bold text-stone-900 mt-1">{formatGBP(summary.grossIncome)}</p>
        <p class="text-xs text-stone-400 mt-0.5">{sales.length} sale{sales.length === 1 ? '' : 's'}</p>
      </div>
      <div class="card">
        <p class="text-xs font-medium text-stone-500 uppercase tracking-wide">Expenses</p>
        <p class="text-2xl font-bold text-stone-900 mt-1">{formatGBP(summary.totalAllowableExpenses)}</p>
        <p class="text-xs text-stone-400 mt-0.5">Allowable deductions</p>
      </div>
      <div class="card">
        <p class="text-xs font-medium text-stone-500 uppercase tracking-wide">Est. Profit</p>
        <p class="text-2xl font-bold mt-1 {summary.taxableProfit >= 0 ? 'text-stone-900' : 'text-red-600'}">
          {formatGBP(summary.taxableProfit)}
        </p>
        <p class="text-xs text-stone-400 mt-0.5">After allowable expenses</p>
      </div>
      <div class="card">
        <p class="text-xs font-medium text-stone-500 uppercase tracking-wide">Est. Tax Liability</p>
        <p class="text-2xl font-bold text-stone-900 mt-1">{formatGBP(summary.estimatedTotalLiability)}</p>
        <p class="text-xs text-stone-400 mt-0.5">Inc. tax + NI</p>
      </div>
    </div>

    <!-- Trading allowance alert -->
    {#if approachingTradingAllowance}
      <div class="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800 mb-6">
        <strong>Approaching trading allowance</strong> — your profit is nearing the £1,000 threshold above which you must declare income to HMRC.
      </div>
    {:else if !exceedsTradingAllowance && summary.grossIncome > 0}
      <div class="rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-800 mb-6">
        Your profit is below the £1,000 trading allowance — no tax due this year so far. Keep tracking in case this changes.
      </div>
    {/if}

    <!-- Platform breakdown + recent sales -->
    <div class="grid lg:grid-cols-3 gap-6">
      <!-- Platform breakdown -->
      <div class="card">
        <h2 class="text-sm font-semibold text-stone-700 mb-3">By Platform</h2>
        {#each platformEntries as [platform, data]}
          {#if data.count > 0}
            <div class="flex items-center justify-between py-2 border-b border-stone-100 last:border-0">
              <div>
                <span class="inline-block text-xs px-2 py-0.5 rounded-full {PLATFORM_COLOURS[platform]}">
                  {PLATFORM_LABELS[platform]}
                </span>
                <span class="text-xs text-stone-400 ml-1">{data.count} sale{data.count === 1 ? '' : 's'}</span>
              </div>
              <span class="text-sm font-medium text-stone-900">{formatGBP(data.gross)}</span>
            </div>
          {/if}
        {/each}
        {#if summary.grossIncome === 0}
          <p class="text-sm text-stone-400">No sales recorded yet.</p>
        {/if}
      </div>

      <!-- Recent sales -->
      <div class="card lg:col-span-2">
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-sm font-semibold text-stone-700">Recent Sales</h2>
          <a href="/sales" class="text-xs text-brand-600 hover:text-brand-700">View all →</a>
        </div>

        {#if recentSales.length === 0}
          <p class="text-sm text-stone-400">No sales recorded yet.</p>
          <a href="/sales/add" class="btn-primary mt-3 text-xs">Add first sale</a>
        {:else}
          <div class="space-y-2">
            {#each recentSales as sale}
              <div class="flex items-center justify-between py-1.5 border-b border-stone-50 last:border-0">
                <div class="min-w-0">
                  <p class="text-sm text-stone-900 truncate">{sale.title}</p>
                  <div class="flex items-center gap-1.5 mt-0.5">
                    <span class="text-xs px-1.5 py-0.5 rounded-full {PLATFORM_COLOURS[sale.platform]}">
                      {PLATFORM_LABELS[sale.platform]}
                    </span>
                    <span class="text-xs text-stone-400">
                      {sale.saleDate.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </span>
                  </div>
                </div>
                <div class="text-right ml-4 shrink-0">
                  <p class="text-sm font-medium text-stone-900">{formatGBP(sale.saleAmount)}</p>
                  <p class="text-xs {sale.netProfit >= 0 ? 'text-green-600' : 'text-red-500'}">
                    {sale.netProfit >= 0 ? '+' : ''}{formatGBP(sale.netProfit)} profit
                  </p>
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    </div>

    <!-- Quick actions -->
    <div class="mt-6 flex gap-3 flex-wrap">
      <a href="/sales/add" class="btn-primary">+ Add sale</a>
      <a href="/expenses" class="btn-secondary">+ Add expense</a>
      <a href="/tax" class="btn-secondary">View tax summary</a>
    </div>
  {/if}
</div>
