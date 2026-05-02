<script lang="ts">
  import { onMount } from 'svelte';
  import { user } from '$lib/auth';
  import { getIntegration, disconnectIntegration } from '$lib/firestore';
  import { getCurrentTaxYear, taxYearLabel } from '$lib/taxLogic';
  import type { Integration } from '$lib/types';

  let etsyIntegration: Integration | null = null;
  let ebayIntegration: Integration | null = null;
  let loading = true;
  let syncing: string | null = null;
  let syncResult: { platform: string; count: number } | null = null;
  let disconnecting: string | null = null;

  onMount(async () => {
    if (!$user) return;
    [etsyIntegration, ebayIntegration] = await Promise.all([
      getIntegration($user.uid, 'etsy'),
      getIntegration($user.uid, 'ebay')
    ]);
    loading = false;
  });

  function connectEtsy() {
    window.location.href = '/api/etsy/connect';
  }

  function connectEbay() {
    window.location.href = '/api/ebay/connect';
  }

  async function syncPlatform(platform: 'etsy' | 'ebay') {
    syncing = platform;
    syncResult = null;
    try {
      const res = await fetch(`/api/${platform}/sync`, { method: 'POST' });
      const data = await res.json();
      if (data.count !== undefined) {
        syncResult = { platform, count: data.count };
        // Refresh integration status
        if (platform === 'etsy') {
          etsyIntegration = await getIntegration($user!.uid, 'etsy');
        } else {
          ebayIntegration = await getIntegration($user!.uid, 'ebay');
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      syncing = null;
    }
  }

  async function handleDisconnect(platform: 'etsy' | 'ebay') {
    if (!$user || !confirm(`Disconnect ${platform}? Your synced sales will remain.`)) return;
    disconnecting = platform;
    await disconnectIntegration($user.uid, platform);
    if (platform === 'etsy') etsyIntegration = null;
    else ebayIntegration = null;
    disconnecting = null;
  }

  function formatDate(ts: any): string {
    if (!ts) return 'Never';
    return ts.toDate().toLocaleString('en-GB', {
      day: 'numeric', month: 'short', year: '2-digit',
      hour: '2-digit', minute: '2-digit'
    });
  }
</script>

<div class="p-6 max-w-2xl">
  <div class="mb-6">
    <h1 class="text-xl font-semibold text-stone-900">Settings</h1>
    <p class="text-sm text-stone-500 mt-0.5">Platform connections and sync</p>
  </div>

  {#if loading}
    <div class="flex items-center gap-2 text-sm text-stone-400">
      <div class="w-4 h-4 border-2 border-brand-400 border-t-transparent rounded-full animate-spin"></div>
      Loading…
    </div>
  {:else}

    <!-- Sync result toast -->
    {#if syncResult}
      <div class="rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-800 mb-6">
        Synced {syncResult.count} new sale{syncResult.count === 1 ? '' : 's'} from {syncResult.platform === 'etsy' ? 'Etsy' : 'eBay'}.
      </div>
    {/if}

    <div class="space-y-4">

      <!-- Etsy -->
      <div class="card">
        <div class="flex items-start justify-between">
          <div>
            <div class="flex items-center gap-2">
              <div class="w-8 h-8 rounded-lg bg-orange-100 flex items-center justify-center text-orange-700 font-bold text-sm">E</div>
              <h2 class="font-medium text-stone-900">Etsy</h2>
              {#if etsyIntegration?.connected}
                <span class="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700">Connected</span>
              {:else}
                <span class="text-xs px-2 py-0.5 rounded-full bg-stone-100 text-stone-500">Not connected</span>
              {/if}
            </div>
            {#if etsyIntegration?.connected}
              <div class="mt-2 text-xs text-stone-400 space-y-0.5">
                {#if etsyIntegration.shopId}
                  <p>Shop ID: {etsyIntegration.shopId}</p>
                {/if}
                <p>Last synced: {formatDate(etsyIntegration.lastSyncedAt)}</p>
                {#if etsyIntegration.lastSyncCount !== undefined}
                  <p>Last sync: {etsyIntegration.lastSyncCount} sales imported</p>
                {/if}
              </div>
            {:else}
              <p class="text-xs text-stone-400 mt-2">
                Connect to automatically import your Etsy sales, transaction fees, and listing fees.
              </p>
            {/if}
          </div>
          <div class="flex items-center gap-2 ml-4 shrink-0">
            {#if etsyIntegration?.connected}
              <button
                class="btn-secondary text-xs py-1.5"
                on:click={() => syncPlatform('etsy')}
                disabled={syncing === 'etsy'}
              >
                {syncing === 'etsy' ? 'Syncing…' : 'Sync now'}
              </button>
              <button
                class="text-xs text-red-400 hover:text-red-600"
                on:click={() => handleDisconnect('etsy')}
                disabled={disconnecting === 'etsy'}
              >
                Disconnect
              </button>
            {:else}
              <button class="btn-primary text-xs py-1.5" on:click={connectEtsy}>
                Connect Etsy
              </button>
            {/if}
          </div>
        </div>
      </div>

      <!-- eBay -->
      <div class="card">
        <div class="flex items-start justify-between">
          <div>
            <div class="flex items-center gap-2">
              <div class="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center text-blue-700 font-bold text-sm">e</div>
              <h2 class="font-medium text-stone-900">eBay</h2>
              {#if ebayIntegration?.connected}
                <span class="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700">Connected</span>
              {:else}
                <span class="text-xs px-2 py-0.5 rounded-full bg-stone-100 text-stone-500">Not connected</span>
              {/if}
            </div>
            {#if ebayIntegration?.connected}
              <div class="mt-2 text-xs text-stone-400 space-y-0.5">
                <p>Last synced: {formatDate(ebayIntegration.lastSyncedAt)}</p>
                {#if ebayIntegration.lastSyncCount !== undefined}
                  <p>Last sync: {ebayIntegration.lastSyncCount} sales imported</p>
                {/if}
              </div>
            {:else}
              <p class="text-xs text-stone-400 mt-2">
                Connect to automatically import your eBay sales and final value fees.
              </p>
            {/if}
          </div>
          <div class="flex items-center gap-2 ml-4 shrink-0">
            {#if ebayIntegration?.connected}
              <button
                class="btn-secondary text-xs py-1.5"
                on:click={() => syncPlatform('ebay')}
                disabled={syncing === 'ebay'}
              >
                {syncing === 'ebay' ? 'Syncing…' : 'Sync now'}
              </button>
              <button
                class="text-xs text-red-400 hover:text-red-600"
                on:click={() => handleDisconnect('ebay')}
                disabled={disconnecting === 'ebay'}
              >
                Disconnect
              </button>
            {:else}
              <button class="btn-primary text-xs py-1.5" on:click={connectEbay}>
                Connect eBay
              </button>
            {/if}
          </div>
        </div>
      </div>

      <!-- Manual platforms -->
      <div class="card">
        <h2 class="font-medium text-stone-900 mb-2">Manual Platforms</h2>
        <div class="space-y-2">
          <div class="flex items-center gap-3">
            <div class="w-8 h-8 rounded-lg bg-teal-100 flex items-center justify-center text-teal-700 font-bold text-sm">V</div>
            <div>
              <p class="text-sm text-stone-700">Vinted</p>
              <p class="text-xs text-stone-400">No public API — add sales manually via the Sales page.</p>
            </div>
          </div>
          <div class="flex items-center gap-3">
            <div class="w-8 h-8 rounded-lg bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-sm">f</div>
            <div>
              <p class="text-sm text-stone-700">Facebook Marketplace</p>
              <p class="text-xs text-stone-400">No API available — add sales manually via the Sales page.</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Tax year info -->
      <div class="card">
        <h2 class="font-medium text-stone-900 mb-2">Tax Year</h2>
        <p class="text-sm text-stone-600">
          Current tax year: <strong>{taxYearLabel(getCurrentTaxYear())}</strong>
        </p>
        <p class="text-xs text-stone-400 mt-1">
          All sales and expenses are automatically assigned to the correct UK tax year (6 April – 5 April).
        </p>
      </div>

    </div>
  {/if}
</div>
