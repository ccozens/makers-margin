<script lang="ts">
  import '../app.css';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { user, authLoading, isAuthorised, authError, signIn, signOut } from '$lib/auth';

  const navItems = [
    { href: '/',          label: 'Dashboard',    icon: '◈' },
    { href: '/sales',     label: 'Sales',        icon: '£' },
    { href: '/expenses',  label: 'Expenses',     icon: '↑' },
    { href: '/recipes',   label: 'Recipe Cards', icon: '⊞' },
    { href: '/tax',       label: 'Tax Summary',  icon: '⊡' },
    { href: '/settings',  label: 'Settings',     icon: '⚙' },
  ];

  $: currentPath = $page.url.pathname;
</script>

{#if $authLoading}
  <div class="min-h-screen flex items-center justify-center bg-stone-50">
    <div class="text-center">
      <div class="w-8 h-8 border-2 border-brand-600 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
      <p class="text-sm text-stone-500">Loading…</p>
    </div>
  </div>

{:else if !$isAuthorised}
  <!-- Sign-in screen -->
  <div class="min-h-screen flex items-center justify-center bg-stone-50 p-4">
    <div class="w-full max-w-sm">
      <div class="text-center mb-8">
        <div class="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-brand-600 text-white text-2xl mb-4">✦</div>
        <h1 class="text-2xl font-bold text-stone-900">Maker's Margin</h1>
        <p class="text-stone-500 mt-1 text-sm">Your craft business, clearly tracked.</p>
      </div>

      {#if $authError}
        <div class="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 mb-4">
          {$authError}
        </div>
      {/if}

      <button
        class="btn-primary w-full justify-center py-3"
        on:click={signIn}
      >
        <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
        </svg>
        Sign in with Google
      </button>

      <p class="text-xs text-stone-400 text-center mt-4">Private app — authorised access only.</p>
    </div>
  </div>

{:else}
  <!-- Authenticated app shell -->
  <div class="min-h-screen flex">

    <!-- Sidebar -->
    <aside class="w-56 shrink-0 bg-white border-r border-stone-200 flex flex-col">
      <div class="px-5 py-4 border-b border-stone-100">
        <div class="flex items-center gap-2.5">
          <div class="w-7 h-7 rounded-lg bg-brand-600 text-white flex items-center justify-center text-sm">✦</div>
          <span class="font-semibold text-stone-900 text-sm">Maker's Margin</span>
        </div>
      </div>

      <nav class="flex-1 px-3 py-4 space-y-0.5">
        {#each navItems as item}
          <a
            href={item.href}
            class="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors
              {currentPath === item.href
                ? 'bg-brand-50 text-brand-700 font-medium'
                : 'text-stone-600 hover:bg-stone-50 hover:text-stone-900'}"
          >
            <span class="text-base leading-none">{item.icon}</span>
            {item.label}
          </a>
        {/each}
      </nav>

      <div class="px-3 py-4 border-t border-stone-100">
        <button
          on:click={signOut}
          class="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-sm text-stone-500 hover:text-stone-700 hover:bg-stone-50 transition-colors"
        >
          <span>⇤</span> Sign out
        </button>
      </div>
    </aside>

    <!-- Main content -->
    <main class="flex-1 min-w-0 overflow-auto">
      <slot />
    </main>
  </div>
{/if}
