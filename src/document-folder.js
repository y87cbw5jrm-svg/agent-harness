/* Keeps the project documents in a folder as well, each as soon as it is made, so that the owner finds them
   next to the business. What is in the folder belongs to the owner: a file someone changed is never
   overwritten, and one that was thrown away doesn't come back. A file that can't be written never stops the
   work: it is tried again the next time. Only for Node: the app in the browser hands out one file at a time. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { FORMATS, fileName } from './document-files.js';
import { need, OWNER } from './util.js';

const hash = data => createHash('sha256').update(data).digest('hex');
const read = file => { try { return fs.readFileSync(file); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

/** A document as the bytes of a file. */
export const asFile = (h, id, format) => { const doc = h.documents.read(id); return { name: fileName(doc, format), data: Buffer.from(FORMATS[format].make(doc)) }; };

/** Writes data to a file with this name in dir, or next to it when the name is taken: "… (2).docx". One with
    the same contents is that file already. */
export function write(dir, name, data) {
  fs.mkdirSync(dir, { recursive: true });
  const { name: base, ext } = path.parse(name);
  for (let n = 1; ; n++) {
    const as = n > 1 ? `${base} (${n})${ext}` : name, file = path.join(dir, as);
    try {
      fs.writeFileSync(file, data, { flag: 'wx' });
      return as;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      if (data.equals(read(file) || Buffer.alloc(0))) return as;
    }
  }
}

export class DocumentFolder {
  /** db: the file the business is in. The folder is looked for from there. */
  constructor(h, db) {
    this.h = h;
    this.base = path.dirname(path.resolve(db));
    h.documents.onMade = d => this.keep([d.id]);
    this.keep();
  }

  /** Where the files go and as what, or null: { dir, as }. */
  get() { return this.h.documents.saved().folder || null; }

  /** What became of the files: { files: { id: { file, sha, dir, as } }, error }. */
  state() { return { files: {}, error: '', ...this.h.store.get('meta', 'documents-files') }; }

  /** The owner picks a folder, or null for none. What is there already is saved in it too. */
  set(folder) {
    if (folder) need(Object.hasOwn(FORMATS, folder.as), `A document is saved as ${Object.keys(FORMATS).join(', ')}.`);
    this.h.documents.set(OWNER, { folder });
    this.keep();
    return this.state();
  }

  /** The path of a document's file as the owner would type it, or ''. */
  where(id) {
    const f = this.state().files[id];
    return f && fs.existsSync(path.resolve(this.base, f.dir, f.file)) ? path.join(f.dir, f.file) : '';
  }

  /** Saves what has no file yet, and what has changed since: the ids in changed. */
  keep(changed = []) {
    const folder = this.get();
    if (!folder) return;
    const there = this.state(), current = f => f && f.dir === folder.dir && f.as === folder.as;
    const due = this.h.documents.all().filter(d => !d.open && (!current(there.files[d.id]) || changed.includes(d.id))).map(d => d.id);
    if (!due.length) return;
    /* One process at a time: the agents each have their own. */
    this.h.store.tx(() => {
      const state = this.state(), dir = path.resolve(this.base, folder.dir);
      state.error = '';
      for (const id of due) {
        try {
          const { name, data } = asFile(this.h, id, folder.as), had = state.files[id];
          const file = current(had) && path.join(dir, had.file), now = file && read(file);
          if (file && (!now || hash(now) !== had.sha || data.equals(now))) continue;
          /* The same name, or another one when the document got another name: a plan in another language. */
          if (file && had.name === name) fs.writeFileSync(file, data);
          else {
            const as = write(dir, name, data);
            if (file) fs.unlinkSync(file);
            state.files[id] = { file: as, name, ...folder };
          }
          state.files[id].sha = hash(data);
        } catch (error) {
          state.error = error.message;
          break;
        }
      }
      if (JSON.stringify(state) !== JSON.stringify(this.state())) this.h.store.put('meta', 'documents-files', state, this.h.now());
    });
  }
}
