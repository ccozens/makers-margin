<script lang="ts">
  import { onMount } from 'svelte';
  import { user } from '$lib/auth';
  import { getExpenses, addExpense, deleteExpense } from '$lib/firestore';
  import { getCurrentTaxYear, taxYearLabel, formatGBP, parseToPence } from '$lib/taxLogic';
  import {
    EXPENSE_CATEGORY_LABELS,
    EXPENSE_DEDUCTIBILITY,
    type ExpenseCategory,
    type Expense
  } from '$lib/types';
  import { Timestamp } from 'firebase/firestore';

  let expenses: Expense[] = [];
  let loading = true;
  let saving = false;
  let deleting: string | null = null;
  let showForm = false;

  let filterTaxYear = getCurrentTaxYear();

  const currentYear = new Date().getFullYear();
  const taxYearOptions = [0, 1, 2].map((offset) => {
    const start = currentYear - offset;
    return `${start}-${String(start + 1).slice(2)}`;
  });

  // Form state
  let category: ExpenseCategory = 'materials';
  let description = '';
  let amountStr = '';
  let supplier = '';
  let expenseDate = new Date().toISOString().split('T')[0];
  let notes = '';

  onMount(async () => {
    if (!$user) return;
    await loadExpenses();
  });

  async function loadExpenses() {
    if (!$user) return;
    loading = true;
    expenses = await getExpenses($user.uid, filterTaxYear);
    loading = false;
  }

  async function handleSubmit() {
    if (!$user || !description || !amountStr) return;
    saving = true;
    try {
      await addExpense($user.uid, {
        category,
        description,
        amount: parseToPence(amountStr),
        supplier: supplier || undefined,
        expenseDate: Timestamp.fromDate(new Date(expenseDate)),
        notes: notes || undefined
      });
      // Reset form
      description = '';
      amountStr = '';
      supplier = '';
      notes = '';
      showForm = false;
      await loadExpenses();
    } catch (err) {
      console.error(err);
    } finally {
      saving = false;
    }
  }

  async function handleDelete(id: string) {
    if (!$user || !confirm('Delete this expense?')) return;
    deleting = id;
    await deleteExpense($user.uid, id);
    expenses = expenses.filter((e) => e.id !== id);
    deleting = null;
  }

  $: total = expenses.reduce((sum, e) => sum + e.amount, 0);
</script>

<div class="p-6 max-w-3xl">
  <div class="flex items-center justify-between mb-6">
    <div>
      <h1 class="text-xl font-semibold text-stone-900">Expenses</h1>
      <p class="text-sm text-stone-500 mt-0.5">Standalone outgoings not tied to a specific sale</p>
    </div>
    <button class="btn-primary" on:click={() => showForm = !showForm}>
      {showForm ? 'Cancel' : '+ Add expense'}
    </button>
  </div>

  <!-- Add expense form -->
  {#if showForm}
    <div class="card mb-6">
      <h2 class="text-sm font-semibold text-stone-700 mb-4">New Expense</h2>
      <form on:submit|preventDefault={handleSubmit} class="space-y-4">
        <div class="grid grid-cols-2 gap-4">
          <div>
            <label class="label" for="category">Category</label>
            <select id="category" class="select" bind:value={category}>
              {#each Object.entries(EXPENSE_CATEGORY_LABELS) as [value, label]}
                <option {value}>{label}</option>
              {/each}
            </select>
          </div>
          <div>
            <label class="label" for="expDate">Date</label>
            <input id="expDate" class="input" type="date" bind:value={expenseDate} required />
          </div>
        </div>

        <div>
          <label class="label" for="desc">Description</label>
          <input id="desc" class="input" type="text" bind:value={description}
            placeholder="e.g. Sycamore boards from Yandles" required />
        </div>

        <div class="grid grid-cols-2 gap-4">
          <div>
            <label class="label" for="amount">Amount (£)</label>
            <input id="amount" class="input" type="number" step="0.01" min="0"
              bind:value={amountStr} placeholder="0.00" required />
          </div>
          <div>
            <label class="label" for="supplier">Supplier (optional)</label>
            <input id="supplier" class="input" type="text" bind:value={supplier}
              placeholder="e.g. Yandles" />
          </div>
        </div>

        <div class="rounded-lg bg-green-50 border border-green-100 px-3 py-2 text-xs text-green-800">
          <strong>Deductibility:</strong> {EXPENSE_DEDUCTIBILITY[category]}
        </div>

        <div>
          <label class="label" for="expNotes">Notes (optional)</label>
          <textarea id="expNotes" class="input" rows="2" bind:value={notes}></textarea>
        </div>

        <div class="flex gap-3">
          <button type="submit" class="btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save expense'}
          </button>
        </div>
      </form>
    </div>
  {/if}

  <!-- Filter -->
  <div class="mb-4">
    <select class="select w-auto" bind:value={filterTaxYear} on:change={loadExpenses}>
      {#each taxYearOptions as yr}
        <option value={yr}>{taxYearLabel(yr)}</option>
      {/each}
    </select>
  </div>

  {#if loading}
    <div class="flex items-center gap-2 text-sm text-stone-400">
      <div class="w-4 h-4 border-2 border-brand-400 border-t-transparent rounded-full animate-spin"></div>
      Loading…
    </div>
  {:else if expenses.length === 0}
    <div class="card text-center py-10">
      <p class="text-stone-500">No expenses recorded for this period.</p>
    </div>
  {:else}
    <div class="card p-0 overflow-hidden mb-4">
      <table class="w-full text-sm">
        <thead class="border-b border-stone-200 bg-stone-50">
          <tr>
            <th class="text-left px-4 py-3 font-medium text-stone-600">Description</th>
            <th class="text-left px-4 py-3 font-medium text-stone-600">Category</th>
            <th class="text-left px-4 py-3 font-medium text-stone-600">Date</th>
            <th class="text-right px-4 py-3 font-medium text-stone-600">Amount</th>
            <th class="px-4 py-3"></th>
          </tr>
        </thead>
        <tbody>
          {#each expenses as expense}
            <tr class="border-b border-stone-100 last:border-0 hover:bg-stone-50">
              <td class="px-4 py-3">
                <p class="font-medium text-stone-900">{expense.description}</p>
                {#if expense.supplier}
                  <p class="text-xs text-stone-400">{expense.supplier}</p>
                {/if}
              </td>
              <td class="px-4 py-3 text-stone-500">
                {EXPENSE_CATEGORY_LABELS[expense.category]}
              </td>
              <td class="px-4 py-3 text-stone-500 whitespace-nowrap">
                {expense.expenseDate.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })}
              </td>
              <td class="px-4 py-3 text-right font-medium">{formatGBP(expense.amount)}</td>
              <td class="px-4 py-3 text-right">
                <button
                  class="text-xs text-red-400 hover:text-red-600"
                  on:click={() => handleDelete(expense.id)}
                  disabled={deleting === expense.id}
                >
                  {deleting === expense.id ? '…' : 'Delete'}
                </button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    <div class="text-sm text-right text-stone-600">
      Total: <strong class="text-stone-900">{formatGBP(total)}</strong>
    </div>
  {/if}
</div>
