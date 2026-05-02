<script lang="ts">
  import { onMount } from 'svelte';
  import { user } from '$lib/auth';
  import { getSales, getExpenses } from '$lib/firestore';
  import {
    getCurrentTaxYear,
    taxYearLabel,
    buildTaxYearSummary,
    formatGBP,
    TRADING_ALLOWANCE
  } from '$lib/taxLogic';
  import { PLATFORM_LABELS } from '$lib/types';
  import type { Sale, Expense, Platform } from '$lib/types';

  let sales: Sale[] = [];
  let expenses: Expense[] = [];
  let loading = true;
  let selectedTaxYear = getCurrentTaxYear();

  const currentYear = new Date().getFullYear();
  const taxYearOptions = [0, 1, 2].map((offset) => {
    const start = currentYear - offset;
    return `${start}-${String(start + 1).slice(2)}`;
  });

  onMount(async () => {
    if (!$user) return;
    await loadData();
  });

  async function loadData() {
    if (!$user) return;
    loading = true;
    [sales, expenses] = await Promise.all([
      getSales($user.uid),
      getExpenses($user.uid)
    ]);
    loading = false;
  }

  $: summary = buildTaxYearSummary(selectedTaxYear, sales, expenses);
  $: platformEntries = Object.entries(summary.byPlatform) as [Platform, (typeof summary.byPlatform)[Platform]][];
  $: belowTradingAllowance = summary.taxableProfit <= TRADING_ALLOWANCE;
</script>

<div class="p-6 max-w-2xl">
  <div class="flex items-center justify-between mb-6">
    <div>
      <h1 class="text-xl font-semibold text-stone-900">Tax Summary</h1>
      <p class="text-sm text-stone-500 mt-0.5">UK self-assessment reference — sole trader</p>
    </div>
    <div class="flex items-center gap-3">
      <select class="select w-auto" bind:value={selectedTaxYear} on:change={loadData}>
        {#each taxYearOptions as yr}
          <option value={yr}>{taxYearLabel(yr)}</option>
        {/each}
      </select>
      <button class="btn-secondary" on:click={() => window.print()}>Print / Save PDF</button>
    </div>
  </div>

  {#if loading}
    <div class="flex items-center gap-2 text-sm text-stone-400">
      <div class="w-4 h-4 border-2 border-brand-400 border-t-transparent rounded-full animate-spin"></div>
      Loading…
    </div>
  {:else}

    <!-- Disclaimer -->
    <div class="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-800 mb-6">
      <strong>Estimates only.</strong> These figures are for planning purposes and do not constitute tax advice.
      Always verify with HMRC or a qualified accountant before filing your self-assessment.
      Rates shown are for the {taxYearLabel(selectedTaxYear)} tax year.
    </div>

    <!-- Trading allowance notice -->
    {#if belowTradingAllowance && summary.grossIncome > 0}
      <div class="rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-800 mb-6">
        <strong>Trading allowance applies</strong> — your taxable profit ({formatGBP(summary.taxableProfit)})
        is below the £1,000 trading allowance. No income tax is due on this income.
        You must still register as a sole trader and complete a self-assessment if HMRC requires it.
      </div>
    {/if}

    <!-- Income section -->
    <div class="card mb-4">
      <h2 class="text-sm font-semibold text-stone-700 mb-3">Income — SA103S Box 9</h2>
      <div class="space-y-2">
        {#each platformEntries as [platform, data]}
          {#if data.count > 0}
            <div class="flex justify-between text-sm">
              <span class="text-stone-600">{PLATFORM_LABELS[platform]} ({data.count} sales)</span>
              <span class="font-medium">{formatGBP(data.gross)}</span>
            </div>
          {/if}
        {/each}
        <div class="flex justify-between text-sm font-semibold border-t border-stone-200 pt-2 mt-2">
          <span>Total gross income</span>
          <span>{formatGBP(summary.grossIncome)}</span>
        </div>
      </div>
    </div>

    <!-- Allowable expenses -->
    <div class="card mb-4">
      <h2 class="text-sm font-semibold text-stone-700 mb-3">Allowable Expenses — SA103S Box 18–24</h2>
      <div class="space-y-2 text-sm">
        <div class="flex justify-between">
          <div>
            <span class="text-stone-700">Platform fees</span>
            <span class="text-xs text-stone-400 ml-1">— SA103S Box 20</span>
          </div>
          <span>{formatGBP(summary.platformFees)}</span>
        </div>
        <div class="flex justify-between">
          <div>
            <span class="text-stone-700">Postage costs</span>
            <span class="text-xs text-stone-400 ml-1">— SA103S Box 24</span>
          </div>
          <span>{formatGBP(summary.postageCosts)}</span>
        </div>
        <div class="flex justify-between">
          <div>
            <span class="text-stone-700">Materials</span>
            <span class="text-xs text-stone-400 ml-1">— SA103S Box 17</span>
          </div>
          <span>{formatGBP(summary.materialsCosts)}</span>
        </div>
        <div class="flex justify-between">
          <div>
            <span class="text-stone-700">Packaging</span>
            <span class="text-xs text-stone-400 ml-1">— SA103S Box 17</span>
          </div>
          <span>{formatGBP(summary.packagingCosts)}</span>
        </div>
        <div class="flex justify-between">
          <div>
            <span class="text-stone-700">Other allowable expenses</span>
            <span class="text-xs text-stone-400 ml-1">— SA103S Box 24</span>
          </div>
          <span>{formatGBP(summary.otherExpenses)}</span>
        </div>
        <div class="flex justify-between font-semibold border-t border-stone-200 pt-2 mt-2">
          <span>Total allowable expenses</span>
          <span>{formatGBP(summary.totalAllowableExpenses)}</span>
        </div>
      </div>
    </div>

    <!-- Profit -->
    <div class="card mb-4">
      <h2 class="text-sm font-semibold text-stone-700 mb-3">Taxable Profit — SA103S Box 28</h2>
      <div class="space-y-2 text-sm">
        <div class="flex justify-between">
          <span class="text-stone-600">Gross income</span>
          <span>{formatGBP(summary.grossIncome)}</span>
        </div>
        <div class="flex justify-between text-stone-500">
          <span>− Total allowable expenses</span>
          <span>{formatGBP(summary.totalAllowableExpenses)}</span>
        </div>
        <div class="flex justify-between font-bold text-base border-t border-stone-200 pt-2 mt-2">
          <span>Taxable profit</span>
          <span class="{summary.taxableProfit >= 0 ? 'text-stone-900' : 'text-red-600'}">
            {formatGBP(summary.taxableProfit)}
          </span>
        </div>
      </div>
    </div>

    <!-- Tax estimates -->
    <div class="card mb-4">
      <h2 class="text-sm font-semibold text-stone-700 mb-1">Estimated Tax Liability</h2>
      <p class="text-xs text-stone-400 mb-3">Based on {taxYearLabel(selectedTaxYear)} rates — sole trader, no other income</p>
      <div class="space-y-2 text-sm">
        <div class="flex justify-between">
          <div>
            <span class="text-stone-700">Income Tax</span>
            <span class="text-xs text-stone-400 ml-1">— 20% above £12,570 personal allowance</span>
          </div>
          <span>{formatGBP(summary.estimatedIncomeTax)}</span>
        </div>
        <div class="flex justify-between">
          <div>
            <span class="text-stone-700">Class 2 NI</span>
            <span class="text-xs text-stone-400 ml-1">— £3.45/wk if profit &gt; £12,570</span>
          </div>
          <span>{formatGBP(summary.estimatedClass2NI)}</span>
        </div>
        <div class="flex justify-between">
          <div>
            <span class="text-stone-700">Class 4 NI</span>
            <span class="text-xs text-stone-400 ml-1">— 9% on profit £12,570–£50,270</span>
          </div>
          <span>{formatGBP(summary.estimatedClass4NI)}</span>
        </div>
        <div class="flex justify-between font-bold text-base border-t border-stone-200 pt-2 mt-2">
          <span>Total estimated liability</span>
          <span>{formatGBP(summary.estimatedTotalLiability)}</span>
        </div>
      </div>
    </div>

    <!-- Self-assessment links -->
    <div class="card">
      <h2 class="text-sm font-semibold text-stone-700 mb-3">Self-Assessment Filing</h2>
      <div class="space-y-2 text-sm text-stone-600">
        <p>Filing deadline: <strong>31 January {selectedTaxYear.split('-')[0].replace(/\d{2}$/, '') + (parseInt(selectedTaxYear.split('-')[1]) + 2000)}</strong> (online)</p>
        <p>Form: <strong>SA100</strong> with <strong>SA103S</strong> (Self-employment, short)</p>
        <p>Payment deadline: <strong>31 January</strong> (same date as filing)</p>
      </div>
      <div class="mt-4 flex gap-3 flex-wrap">
        <a
          href="https://www.gov.uk/log-in-file-self-assessment-tax-return"
          target="_blank"
          rel="noopener"
          class="btn-secondary text-xs"
        >HMRC Self-Assessment portal ↗</a>
        <a
          href="https://www.gov.uk/self-assessment-tax-returns/overview"
          target="_blank"
          rel="noopener"
          class="btn-secondary text-xs"
        >HMRC SA guide ↗</a>
      </div>
    </div>
  {/if}
</div>
