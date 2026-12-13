import type { EditorView } from '@codemirror/view';

const LANGS: Record<string, () => Promise<unknown>> = {
  js: () => import('@codemirror/lang-javascript').then((m) => m.javascript()),
  mjs: () => import('@codemirror/lang-javascript').then((m) => m.javascript()),
  ts: () => import('@codemirror/lang-javascript').then((m) => m.javascript({ typescript: true })),
  tsx: () => import('@codemirror/lang-javascript').then((m) => m.javascript({ typescript: true, jsx: true })),
  jsx: () => import('@codemirror/lang-javascript').then((m) => m.javascript({ jsx: true })),
  py: () => import('@codemirror/lang-python').then((m) => m.python()),
  md: () => import('@codemirror/lang-markdown').then((m) => m.markdown()),
  html: () => import('@codemirror/lang-html').then((m) => m.html()),
  htm: () => import('@codemirror/lang-html').then((m) => m.html()),
  css: () => import('@codemirror/lang-css').then((m) => m.css()),
  json: () => import('@codemirror/lang-json').then((m) => m.json()),
};

export interface CodeEditor { view: EditorView; text: () => string; destroy: () => void }

export async function mountEditor(host: HTMLElement, name: string, text: string, onSave: () => void): Promise<CodeEditor> {
  const [{ basicSetup }, { EditorView: View, keymap }, { oneDark }, { indentWithTab }] = await Promise.all([
    import('codemirror'), import('@codemirror/view'), import('@codemirror/theme-one-dark'), import('@codemirror/commands'),
  ]);
  const ext = (name.split('.').pop() ?? '').toLowerCase();
  const lang = LANGS[ext] ? [await LANGS[ext]()] : [];
  const view = new View({
    doc: text,
    parent: host,
    extensions: [
      basicSetup,
      keymap.of([indentWithTab, { key: 'Mod-s', preventDefault: true, run: () => { onSave(); return true; } }]),
      oneDark,
      View.theme({ '&': { height: '100%', fontSize: 'var(--fs-13)' }, '.cm-scroller': { fontFamily: 'var(--font-mono, monospace)' } }),
      ...(lang as never[]),
    ],
  });
  return { view, text: () => view.state.doc.toString(), destroy: () => view.destroy() };
}
