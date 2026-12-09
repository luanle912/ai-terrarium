// The builder's side of the user's own templates and kits (web/preset-sync.js; contract v0.2 §3): the buttons of the
// island page's "Mine" block and of the user's own cards (web/edit-gallery.js) land here, each saying how it went in
// the builder's note line (buildSay). Only on the local page: the hub's owner page (ownMode) keeps none (AC6, D9).
//   buildPresetsMine()  once a Build opens: the server asked for the user's own (PresetSync.pull); this.presetsMine
//                     'ok' | 'off' (an older server, hub mode, no answer: the block is not shown)
//   presetSave(kind, name)  'island': the draft as a template of its size; 'kit': the selection as a kit
//   presetDelete(id), presetExport(id), presetImport(file)
import { PresetSync } from './preset-sync.js';
import { PresetStore } from './preset-store.js';
import { PresetSchema } from './preset-schema.js';
import { ClaudeOffice, mixin } from './office.js';

mixin(
  ClaudeOffice,
  class {
    buildPresetsMine() {
      if (this.ownMode) return void (this.presetsMine = 'off');
      PresetSync.pull().then(st => {
        this.presetsMine = st;
        if (this.building) this.buildUi(true);
      });
    }
    async presetSave(kind, name) {
      const s = this.edit;
      if (!s) return;
      const r = kind === 'kit' ? PresetSync.kitOf(s.draft, s.sel, name) : PresetSync.islandOf(s.draft, name);
      if (r.key) return this.buildSay(r.key);
      const p = r.kit || r.preset,
        out = await PresetSync.save(p);
      if (!out.ok) return this.buildSay(out.key, out.args);
      this.buildSay('build.presetFile.saved', { name: p.name });
      this.buildUi(true);
    }
    async presetDelete(id) {
      const ok = await PresetSync.remove(id);
      this.buildSay(ok ? 'build.presetFile.deleted' : 'build.presetFile.failed');
      this.buildUi(true);
    }
    presetExport(id) {
      const p = PresetStore.get(id);
      if (p) PresetSync.download(p);
    }
    async presetImport(file) {
      if (!file) return;
      // a file over the cap is never read
      if (file.size > PresetSchema.MAX_BYTES) return this.buildSay('build.presetFile.tooBig');
      let text = '';
      try {
        text = await file.text();
      } catch {
        return this.buildSay('build.presetFile.failed');
      }
      const r = PresetSync.read(text);
      if (r.key) return this.buildSay(r.key, r.args);
      const out = await PresetSync.save(r.preset);
      if (!out.ok) return this.buildSay(out.key, out.args);
      this.buildSay('build.presetFile.imported', { name: r.preset.name });
      this.buildUi(true);
    }
  },
);
