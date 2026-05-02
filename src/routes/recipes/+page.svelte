<script lang="ts">
  import { onMount } from 'svelte';
  import { user } from '$lib/auth';
  import { getRecipeCards, addRecipeCard, updateRecipeCard, deleteRecipeCard } from '$lib/firestore';
  import { formatGBP, parseToPence } from '$lib/taxLogic';
  import type { RecipeCard, RecipeMaterial, RecipeFinish } from '$lib/types';

  let cards: RecipeCard[] = [];
  let loading = true;
  let saving = false;
  let editing: string | null = null; // card id being edited, or 'new'
  let expandedCard: string | null = null;

  // Form state
  let formName = '';
  let formDescription = '';
  let formCategory = '';
  let formNotes = '';
  let formMaterials: Array<RecipeMaterial & { _id: number }> = [];
  let formFinishes: Array<RecipeFinish & { _id: number }> = [];
  let nextId = 0;

  onMount(async () => {
    if (!$user) return;
    cards = await getRecipeCards($user.uid);
    loading = false;
  });

  function startNew() {
    editing = 'new';
    formName = '';
    formDescription = '';
    formCategory = '';
    formNotes = '';
    formMaterials = [];
    formFinishes = [];
  }

  function startEdit(card: RecipeCard) {
    editing = card.id;
    formName = card.name;
    formDescription = card.description ?? '';
    formCategory = card.category ?? '';
    formNotes = card.notes ?? '';
    formMaterials = card.materials.map((m) => ({ ...m, _id: nextId++ }));
    formFinishes = card.finishes.map((f) => ({ ...f, _id: nextId++ }));
    expandedCard = null;
  }

  function cancelEdit() {
    editing = null;
  }

  function addMaterial() {
    formMaterials = [...formMaterials, { name: '', supplier: '', unitCost: 0, quantity: 1, unit: '', _id: nextId++ }];
  }

  function removeMaterial(id: number) {
    formMaterials = formMaterials.filter((m) => m._id !== id);
  }

  function addFinish() {
    formFinishes = [...formFinishes, { product: '', brand: '', method: '', costPerUse: undefined, _id: nextId++ }];
  }

  function removeFinish(id: number) {
    formFinishes = formFinishes.filter((f) => f._id !== id);
  }

  $: estimatedCost = formMaterials.reduce((sum, m) => sum + (m.unitCost * m.quantity), 0);

  async function handleSubmit() {
    if (!$user || !formName) return;
    saving = true;

    const materials: RecipeMaterial[] = formMaterials.map(({ _id, ...m }) => ({
      ...m,
      unitCost: typeof m.unitCost === 'string' ? parseToPence(m.unitCost as string) : m.unitCost,
      quantity: Number(m.quantity)
    }));

    const finishes: RecipeFinish[] = formFinishes.map(({ _id, ...f }) => f);

    const data = {
      name: formName,
      description: formDescription || undefined,
      category: formCategory || undefined,
      notes: formNotes || undefined,
      materials,
      finishes,
      estimatedMaterialCost: materials.reduce((sum, m) => sum + m.unitCost * m.quantity, 0)
    };

    try {
      if (editing === 'new') {
        await addRecipeCard($user.uid, data);
      } else if (editing) {
        await updateRecipeCard($user.uid, editing, data);
      }
      cards = await getRecipeCards($user.uid);
      editing = null;
    } catch (err) {
      console.error(err);
    } finally {
      saving = false;
    }
  }

  async function handleDelete(cardId: string) {
    if (!$user || !confirm('Delete this recipe card?')) return;
    await deleteRecipeCard($user.uid, cardId);
    cards = cards.filter((c) => c.id !== cardId);
  }

  async function handleDuplicate(card: RecipeCard) {
    if (!$user) return;
    await addRecipeCard($user.uid, {
      ...card,
      name: `${card.name} (copy)`
    });
    cards = await getRecipeCards($user.uid);
  }
</script>

<div class="p-6 max-w-3xl">
  <div class="flex items-center justify-between mb-6">
    <div>
      <h1 class="text-xl font-semibold text-stone-900">Recipe Cards</h1>
      <p class="text-sm text-stone-500 mt-0.5">Reusable templates for materials and finishes per product type</p>
    </div>
    {#if editing === null}
      <button class="btn-primary" on:click={startNew}>+ New card</button>
    {/if}
  </div>

  <!-- Form -->
  {#if editing !== null}
    <div class="card mb-6">
      <h2 class="text-sm font-semibold text-stone-700 mb-4">
        {editing === 'new' ? 'New Recipe Card' : 'Edit Recipe Card'}
      </h2>
      <form on:submit|preventDefault={handleSubmit} class="space-y-4">

        <div class="grid grid-cols-2 gap-4">
          <div>
            <label class="label" for="cardName">Card name</label>
            <input id="cardName" class="input" type="text" bind:value={formName}
              placeholder="e.g. Oak Serving Board — Standard" required />
          </div>
          <div>
            <label class="label" for="cardCategory">Category (optional)</label>
            <input id="cardCategory" class="input" type="text" bind:value={formCategory}
              placeholder="e.g. Serving boards" />
          </div>
        </div>

        <div>
          <label class="label" for="cardDesc">Description (optional)</label>
          <input id="cardDesc" class="input" type="text" bind:value={formDescription}
            placeholder="Brief description of the product" />
        </div>

        <!-- Materials -->
        <div>
          <div class="flex items-center justify-between mb-2">
            <label class="label mb-0">Materials</label>
            <button type="button" class="text-xs text-brand-600 hover:text-brand-700" on:click={addMaterial}>
              + Add material
            </button>
          </div>
          {#if formMaterials.length === 0}
            <p class="text-xs text-stone-400">No materials added yet.</p>
          {:else}
            <div class="space-y-2">
              {#each formMaterials as mat (mat._id)}
                <div class="grid grid-cols-12 gap-2 items-start">
                  <div class="col-span-4">
                    <input class="input text-xs" type="text" bind:value={mat.name}
                      placeholder="Material name" />
                  </div>
                  <div class="col-span-2">
                    <input class="input text-xs" type="number" step="0.1" min="0"
                      bind:value={mat.quantity} placeholder="Qty" />
                  </div>
                  <div class="col-span-2">
                    <input class="input text-xs" type="text" bind:value={mat.unit}
                      placeholder="Unit" />
                  </div>
                  <div class="col-span-2">
                    <input class="input text-xs" type="number" step="0.01" min="0"
                      bind:value={mat.unitCost}
                      placeholder="£/unit"
                      on:blur={() => {
                        if (typeof mat.unitCost === 'string') {
                          mat.unitCost = parseToPence(mat.unitCost as string);
                        }
                      }} />
                  </div>
                  <div class="col-span-2">
                    <input class="input text-xs" type="text" bind:value={mat.supplier}
                      placeholder="Supplier" />
                  </div>
                  <button type="button" class="text-red-400 hover:text-red-600 text-xs col-span-1 pt-2"
                    on:click={() => removeMaterial(mat._id)}>✕</button>
                </div>
              {/each}
            </div>
          {/if}
        </div>

        <!-- Finishes -->
        <div>
          <div class="flex items-center justify-between mb-2">
            <label class="label mb-0">Finishes</label>
            <button type="button" class="text-xs text-brand-600 hover:text-brand-700" on:click={addFinish}>
              + Add finish
            </button>
          </div>
          {#if formFinishes.length === 0}
            <p class="text-xs text-stone-400">No finishes added yet.</p>
          {:else}
            <div class="space-y-2">
              {#each formFinishes as finish (finish._id)}
                <div class="grid grid-cols-12 gap-2 items-start">
                  <div class="col-span-3">
                    <input class="input text-xs" type="text" bind:value={finish.brand}
                      placeholder="Brand (e.g. Osmo)" />
                  </div>
                  <div class="col-span-3">
                    <input class="input text-xs" type="text" bind:value={finish.product}
                      placeholder="Product (e.g. Polyx Raw)" />
                  </div>
                  <div class="col-span-5">
                    <input class="input text-xs" type="text" bind:value={finish.method}
                      placeholder="Method (e.g. 2 coats, lint-free cloth)" />
                  </div>
                  <button type="button" class="text-red-400 hover:text-red-600 text-xs col-span-1 pt-2"
                    on:click={() => removeFinish(finish._id)}>✕</button>
                </div>
              {/each}
            </div>
          {/if}
        </div>

        <div>
          <label class="label" for="cardNotes">Notes (optional)</label>
          <textarea id="cardNotes" class="input" rows="2" bind:value={formNotes}
            placeholder="Any additional notes about this product…"></textarea>
        </div>

        {#if formMaterials.length > 0}
          <div class="text-sm text-stone-600">
            Estimated materials cost: <strong>{formatGBP(estimatedCost)}</strong>
          </div>
        {/if}

        <div class="flex gap-3">
          <button type="submit" class="btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save card'}
          </button>
          <button type="button" class="btn-secondary" on:click={cancelEdit}>Cancel</button>
        </div>
      </form>
    </div>
  {/if}

  <!-- Cards grid -->
  {#if loading}
    <div class="flex items-center gap-2 text-sm text-stone-400">
      <div class="w-4 h-4 border-2 border-brand-400 border-t-transparent rounded-full animate-spin"></div>
      Loading…
    </div>
  {:else if cards.length === 0 && editing === null}
    <div class="card text-center py-10">
      <p class="text-stone-500 mb-3">No recipe cards yet.</p>
      <p class="text-sm text-stone-400 max-w-sm mx-auto">
        Create a card for each product type you make — recording materials, finishes, and costs.
        You can attach a card when logging a sale to auto-fill the materials cost.
      </p>
    </div>
  {:else}
    <div class="space-y-3">
      {#each cards as card}
        <div class="card">
          <div class="flex items-start justify-between">
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-2">
                <h3 class="font-medium text-stone-900">{card.name}</h3>
                {#if card.category}
                  <span class="text-xs px-2 py-0.5 rounded-full bg-stone-100 text-stone-500">{card.category}</span>
                {/if}
              </div>
              {#if card.description}
                <p class="text-sm text-stone-500 mt-0.5">{card.description}</p>
              {/if}
              <p class="text-sm font-medium text-brand-700 mt-1">
                Est. materials: {formatGBP(card.estimatedMaterialCost)}
              </p>
            </div>
            <div class="flex items-center gap-2 ml-4 shrink-0">
              <button
                class="text-xs text-stone-400 hover:text-stone-600"
                on:click={() => expandedCard = expandedCard === card.id ? null : card.id}
              >
                {expandedCard === card.id ? 'Hide' : 'View'}
              </button>
              <button class="text-xs text-brand-600 hover:text-brand-700"
                on:click={() => startEdit(card)}>Edit</button>
              <button class="text-xs text-stone-400 hover:text-stone-600"
                on:click={() => handleDuplicate(card)}>Copy</button>
              <button class="text-xs text-red-400 hover:text-red-600"
                on:click={() => handleDelete(card.id)}>Delete</button>
            </div>
          </div>

          {#if expandedCard === card.id}
            <div class="mt-4 pt-4 border-t border-stone-100 space-y-3">
              {#if card.materials.length > 0}
                <div>
                  <p class="text-xs font-medium text-stone-600 mb-1">Materials</p>
                  <table class="w-full text-xs">
                    <thead>
                      <tr class="text-stone-400">
                        <th class="text-left pb-1">Material</th>
                        <th class="text-left pb-1">Qty</th>
                        <th class="text-left pb-1">Supplier</th>
                        <th class="text-right pb-1">Cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {#each card.materials as mat}
                        <tr class="border-t border-stone-50">
                          <td class="py-1">{mat.name}</td>
                          <td class="py-1">{mat.quantity} {mat.unit}</td>
                          <td class="py-1 text-stone-400">{mat.supplier ?? '—'}</td>
                          <td class="py-1 text-right">{formatGBP(mat.unitCost * mat.quantity)}</td>
                        </tr>
                      {/each}
                    </tbody>
                  </table>
                </div>
              {/if}

              {#if card.finishes.length > 0}
                <div>
                  <p class="text-xs font-medium text-stone-600 mb-1">Finishes</p>
                  {#each card.finishes as finish}
                    <p class="text-xs text-stone-700">
                      <strong>{finish.brand} {finish.product}</strong> — {finish.method}
                    </p>
                  {/each}
                </div>
              {/if}

              {#if card.notes}
                <p class="text-xs text-stone-500 italic">{card.notes}</p>
              {/if}
            </div>
          {/if}
        </div>
      {/each}
    </div>
  {/if}
</div>
