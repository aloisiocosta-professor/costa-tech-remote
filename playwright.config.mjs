import {defineConfig,devices} from '@playwright/test';

export default defineConfig({
  testDir:'./e2e',
  reporter:'list',
  workers:1,
  forbidOnly:!!process.env.CI,
  timeout:20_000,
  use:{
    launchOptions:process.env.CTR_CHROMIUM ? {executablePath:process.env.CTR_CHROMIUM} : {}
  },
  projects:[
    {name:'chromium-desktop',use:{...devices['Desktop Chrome']}},
    {name:'chromium-mobile',use:{...devices['Pixel 7'],defaultBrowserType:'chromium'}}
  ]
});
