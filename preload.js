// Le da a la página acceso al corrector ortográfico de Windows (solo lectura, nada más)
const { contextBridge, webFrame } = require('electron');
contextBridge.exposeInMainWorld('pnSistema', {
  palabraMal: w => { try { return webFrame.isWordMisspelled(String(w)); } catch (e) { return null; } },
  sugerencias: w => { try { return webFrame.getWordSuggestions(String(w)) || []; } catch (e) { return []; } }
});
