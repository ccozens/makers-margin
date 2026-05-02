<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { user } from '$lib/auth';
  import { addSale, getRecipeCards } from '$lib/firestore';
  import { parseToPence, formatGBP } from '$lib/taxLogic';
  import { PLATFORM_FEE_DEFAULTS, type Platform } from '$lib/types';
  import type { RecipeCard } from '$lib/types';
  import { Timestamp } from 'firebase/firestore';

  let saving = false;
  let recipeCards: RecipeCard[] = [];
  let selectedCard: RecipeCard | null = null;

  // Form state
  let platform: Platform = 'vinted';
  let title = '';
  let salePriceStr = '';
  let platformFeeStr = '';
  let postageStr = '';
  let postageChargedStr = '';
  let materialsStr = '';
  let recipeCardId = '';
  let notes = '';
  let saleDate = new Date().toISOString().split('T')[0];

  onMount(async () => {
    if (!$user) return;
    recipeCards = await getRecipeCards($user.uid);
  });

  // Auto-fill platform fee when sale price or platform changes
  $: if (salePriceStr && platform) {
    const amount = parseToPence(salePriceStr);
    const estimated = PLATFORM_FEE_DEFAULTS[platform].estimate(amount);
    // Only auto-fill if user hasn't typed a value
    if (!platformFeeStr) {
      platformFeeStr = (estimated / 100).toFixed(2);
    }
  }

  // When recipe card selected, fill materials cost
  $: {
    if (recipeCardId) {
      selectedCard = recipeCards.find((c) => c.id === recipeCardId) ?? null;
      if (selectedCard) {
        materialsStr = (selectedCard.estimatedMaterialCost / 100).toFixed(2);
      }
    } else {
      selectedCard = null;
    }
  }

  $: saleAmount = parseToPence(salePriceStr);
  $: platformFee = parseToPence(platformFeeStr);
  $: postage = parseToPence(postageStr);
  $: postageCharged = parseToPence(postageChargedStr);
  $: materialsCost = parseToPence(materialsStr);
  $: netProfit = saleAmount - platformFee - postage - materialsCost;

  async function handleSubmit() {
    if (!$user || !title || !salePriceStr) return;
    saving = true;
    try {
      await addSale($user.uid, {
        platform,
        title,
        saleAmount,
        platformFee,
        postage,
        postageCharged,
        materialsCost,
        recipeCardId: recipeCardId || undefined,
        notes: notes || undefined,
        saleDate: Timestamp.fromDate(new Date(saleDate)),
        source: 'manual'
      });
      goto('/sales');
    } catch (err) {
      console.error(err);
      saving = false;
    }
  }
</script>

<div class="p-6 max-w-xl">
  <div class="mb-6">
    <a href="/sales" class="text-sm text-stone-500 hover:text-stone-700">← Back to sales</a>
    <h1 class="text-xl font-semibold text-stone-900 mt-2">Add Sale</h1>
  </div>

  <form on:submit|preventDefault={handleSubmit} class="space-y-5">

    <!-- Platform -->
    <div>
      <label class="label" for="platform">Platform</label>
      <select id="platform" class="select" bind:value={platform}
        on:change={() => { platformFeeStr = ''; }}>
        <option value="vinted">Vinted</option>
        <option value="facebook">Facebook Marketplace</option>
      </select>
      <p class="text-xs text-stone-400 mt-1">{PLATFORM_FEE_DEFAULTS[platform].description}</p>
    </div>

    <!-- Title -->
    <div>
      <label class="label" for="title">Item title</label>
      <input id="title" class="input" type="text" bind:value={title}
        placeholder="e.g. Oak serving board" required />
    </div>

    <!-- Sale date -->
    <div>
      <label class="label" for="saleDate">Sale date</label>
      <input id="saleDate" class="input" type="date" bind:value={saleDate} required />
    </div>

    <!-- Sale price -->
    <div>
      <label class="label" for="salePrice">Sale price (£)</label>
      <input id="salePrice" class="input" type="number" step="0.01" min="0"
        bind:value={salePriceStr} placeholder="0.00" required />
    </div>

    <!-- Platform fee -->
    <div>
      <label class="label" for="platformFee">Platform fee (£)</label>
      <input id="platformFee" class="input" type="number" step="0.01" min="0"
        bind:value={platformFeeStr} placeholder="0.00" />
      <p class="text-xs text-stone-400 mt-1">Auto-estimated — adjust if needed. This is an allowable deduction.</p>
    </div>

    <!-- Postage -->
    <div class="grid grid-cols-2 gap-4">
      <div>
        <label class="label" for="postage">Postage cost to you (£)</label>
        <input id="postage" class="input" type="number" step="0.01" min="0"
          bind:value={postageStr} placeholder="0.00" />
        <p class="text-xs text-stone-400 mt-1">Allowable deduction.</p>
      </div>
      <div>
        <label class="label" for="postageCharged">Postage charged to buyer (£)</label>
        <input id="postageCharged" class="input" type="number" step="0.01" min="0"
          bind:value={postageChargedStr} placeholder="0.00" />
      </div>
    </div>

    <!-- Recipe card -->
    <div>
      <label class="label" for="recipeCard">Recipe card (optional)</label>
      <select id="recipeCard" class="select" bind:value={recipeCardId}>
        <option value="">— None —</option>
        {#each recipeCards as card}
          <option value={card.id}>{card.name}</option>
        {/each}
      </select>
      {#if selectedCard}
        <div class="mt-2 rounded-lg bg-brand-50 border border-brand-200 px-3 py-2 text-xs text-brand-800">
          <strong>{selectedCard.name}</strong>
          {#if selectedCard.materials.length > 0}
            <ul class="mt-1 space-y-0.5">
              {#each selectedCard.materials as mat}
                <li>{mat.quantity} {mat.unit} {mat.name} — {formatGBP(mat.unitCost * mat.quantity)}</li>
              {/each}
            </ul>
          {/if}
          {#if selectedCard.finishes.length > 0}
            <p class="mt-1 text-brand-600">
              Finish: {selectedCard.finishes.map((f) => `${f.brand} ${f.product}`).join(', ')}
            </p>
          {/if}
        </div>
      {/if}
      {#if recipeCards.length === 0}
        <p class="text-xs text-stone-400 mt-1">
          No recipe cards yet. <a href="/recipes" class="text-brand-600 hover:underline">Create one</a> to track materials per product type.
        </p>
      {/if}
    </div>

    <!-- Materials cost -->
    <div>
      <label class="label" for="materials">Materials cost (£)</label>
      <input id="materials" class="input" type="number" step="0.01" min="0"
        bind:value={materialsStr} placeholder="0.00" />
      <p class="text-xs text-stone-400 mt-1">
        {recipeCardId ? 'Auto-filled from recipe card — adjust if this item varies.' : 'Enter cost of materials used for this specific item. Allowable deduction.'}
      </p>
    </div>

    <!-- Notes -->
    <div>
      <label class="label" for="notes">Notes (optional)</label>
      <textarea id="notes" class="input" rows="2" bind:value={notes}
        placeholder="Any additional notes…"></textarea>
    </div>

    <!-- Profit preview -->
    {#if salePriceStr}
      <div class="rounded-lg bg-stone-50 border border-stone-200 px-4 py-3">
        <p class="text-xs font-medium text-stone-600 mb-2">Profit preview</p>
        <div class="space-y-1 text-sm">
          <div class="flex justify-between">
            <span class="text-stone-500">Sale price</span>
            <span>{formatGBP(saleAmount)}</span>
          </div>
          <div class="flex justify-between text-stone-500">
            <span>− Platform fee</span>
            <span>{formatGBP(platformFee)}</span>
          </div>
          <div class="flex justify-between text-stone-500">
            <span>− Postage</span>
            <span>{formatGBP(postage)}</span>
          </div>
          <div class="flex justify-between text-stone-500">
            <span>− Materials</span>
            <span>{formatGBP(materialsCost)}</span>
          </div>
          <div class="flex justify-between font-semibold border-t border-stone-200 pt-1 mt-1">
            <span>Net profit</span>
            <span class="{netProfit >= 0 ? 'text-green-700' : 'text-red-600'}">{formatGBP(netProfit)}</span>
          </div>
        </div>
      </div>
    {/if}

    <div class="flex gap-3 pt-2">
      <button type="submit" class="btn-primary" disabled={saving || !title || !salePriceStr}>
        {saving ? 'Saving…' : 'Save sale'}
      </button>
      <a href="/sales" class="btn-secondary">Cancel</a>
    </div>
  </form>
</div>
