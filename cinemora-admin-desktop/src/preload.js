const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('cinemora', {
  api: (method, path, json) => ipcRenderer.invoke('api', { method, path, json }),
  uploadSmall: (filename, folder, contentType, buffer) =>
    ipcRenderer.invoke('upload-small', { filename, folder, contentType, buffer }),
  uploadPart: (key, uploadId, partNumber, buffer) =>
    ipcRenderer.invoke('upload-part', { key, uploadId, partNumber, buffer }),
  defaultPoster: () => ipcRenderer.invoke('default-poster'),
  getPathForFile: (file) => { try { return webUtils.getPathForFile(file); } catch { return ''; } },
  autoQualities: (filePath, label) => ipcRenderer.invoke('auto-qualities', { filePath, label }),
  onAutoQualityProgress: (cb) => ipcRenderer.on('auto-quality-progress', (_e, d) => cb(d))
});
