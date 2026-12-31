'use strict'

const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('dateeDesktop', {
  isDesktop: true,
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome
  },
  getInfo: () => ipcRenderer.invoke('datee:info'),
  openRoute: (hash) => {
    if (typeof hash !== 'string' || !/^#?[a-z0-9/_-]*$/i.test(hash)) return false
    const normalized = hash.startsWith('#') ? hash : `#${hash}`
    window.location.hash = normalized
    return true
  }
})
