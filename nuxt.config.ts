import tailwindcss from '@tailwindcss/vite';
import IconsResolver from 'unplugin-icons/resolver';
import ViteComponents from 'unplugin-vue-components/vite';

if (process.env.NUXT_AUTH_REQUIRED === 'true' && process.env.NUXT_AUTH_ENABLED !== 'true') {
  throw new Error('NUXT_AUTH_REQUIRED=true requires NUXT_AUTH_ENABLED=true.');
}

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  css: ['~/assets/css/main.css'],
  app: {
    head: {
      title: 'Instructor',
      htmlAttrs: {
        lang: 'en',
      },
      link: [
        {
          rel: 'icon',
          type: 'image/x-icon',
          href: '/favicon.ico',
        },
        {
          rel: 'icon',
          type: 'image/png',
          sizes: '32x32',
          href: '/favicon-32x32.png',
        },
        {
          rel: 'icon',
          type: 'image/png',
          sizes: '16x16',
          href: '/favicon-16x16.png',
        },
        {
          rel: 'apple-touch-icon',
          sizes: '180x180',
          href: '/apple-touch-icon.png',
        },
      ],
    },
  },
  runtimeConfig: {
    logLevel: '',
    auth: {
      enabled: false,
      required: false,
      usernamePasswordEnabled: false,
      selfRegistrationEnabled: false,
      bootstrapToken: '',
      emailVerificationRequired: false,
      oidcProviders: '',
      baseURL: '',
      secret: '',
      smtp: {
        host: '',
        port: 587,
        secure: false,
        username: '',
        password: '',
        from: '',
      },
    },
    mediaStorage: {
      endpoint: '',
      bucket: '',
      region: 'eu-west-1',
      accessKeyId: '',
      secretAccessKey: '',
      forcePathStyle: true,
    },
  },
  modules: ['unplugin-icons/nuxt', '@nuxtjs/i18n'],
  vite: {
    plugins: [
      tailwindcss(),
      ViteComponents({
        resolvers: [
          IconsResolver({
            prefix: '',
            strict: true,
          }),
        ],
        dts: true,
      }),
    ],
  },
  i18n: {
    defaultLocale: 'en',
    locales: [
      {
        code: 'en',
        name: 'English',
        file: 'en.json',
      },
      {
        code: 'de',
        name: 'Deutsch',
        file: 'de.json',
      },
    ],
  },
});
