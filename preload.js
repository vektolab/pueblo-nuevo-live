// Le da a la página acceso al corrector ortográfico de Windows (solo lectura, nada más)
const { contextBridge, webFrame, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('pnSistema', {
  palabraMal: w => { try { return webFrame.isWordMisspelled(String(w)); } catch (e) { return null; } },
  pantallas: () => ipcRenderer.invoke('pn-pantallas'),
  elegirPantalla: id => ipcRenderer.invoke('pn-elegir-pantalla', id),
  identificar: () => ipcRenderer.invoke('pn-identificar'),
  sugerencias: w => { try { return webFrame.getWordSuggestions(String(w)) || []; } catch (e) { return []; } }
});
