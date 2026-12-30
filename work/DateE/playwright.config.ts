import {defineConfig} from '@playwright/test'
export default defineConfig({
  testDir:'tests',testMatch:'*.spec.ts',workers:1,timeout:90000,expect:{timeout:15000},
  use:{channel:'chrome',baseURL:'http://127.0.0.1:5174',launchOptions:{args:['--enable-unsafe-swiftshader']}},
  webServer:{command:'npm.cmd run dev -- --mode test --port 5174',url:'http://127.0.0.1:5174',reuseExistingServer:true}
})
