<script setup lang="ts">
useHead({ title: 'Nuxt App' });

const tech = ['Nuxt 4', 'Vue 3', 'TypeScript', 'Tailwind CSS v4', 'daisyUI 5'];
</script>

<template>
  <div class="min-h-screen bg-base-100 text-base-content">
    <div class="navbar bg-base-200">
      <div class="navbar-start">
        <a class="btn btn-ghost text-xl">Nuxt Template</a>
      </div>
    </div>

    <section class="hero flex-1">
      <div class="hero-content text-center">
        <div class="max-w-md">
          <h1 class="text-5xl font-bold">
            Your Nuxt 4 starter
          </h1>
          <p class="py-6">
            A production-ready foundation with TypeScript, Tailwind CSS v4, daisyUI 5,
            Vitest, Playwright, and CI/CD already wired up. Replace this page with your app.
          </p>
          <div class="flex flex-wrap justify-center gap-2 py-4">
            <span
              v-for="item in tech"
              :key="item"
              class="badge badge-neutral"
            >
              {{ item }}
            </span>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
