import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build, defineConfig } from 'vite';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

/* design-system/ stays a folder of static pages: served as-is in dev, copied verbatim into dist on build */
function copyDesignSystem() {
  let outDir = here('./dist');
  return {
    name: 'copy-design-system',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    closeBundle() {
      const src = here('./design-system');
      if (existsSync(src)) cpSync(src, outDir + '/design-system', { recursive: true });
      /* shadcn registry items, served at <site>/r/<name>.json */
      const reg = here('../packages/react/registry');
      if (existsSync(reg)) cpSync(reg, outDir + '/r', { recursive: true });
      const index = here('../packages/react/registry.json');
      if (existsSync(index)) cpSync(index, outDir + '/r/registry.json');
      /* the agent skill, so agents can fetch it from the site */
      const skill = here('../skills/liquid-glass');
      if (existsSync(skill)) cpSync(skill, outDir + '/skill', { recursive: true });
      const llms = here('./llms.txt');
      if (existsSync(llms)) cpSync(llms, outDir + '/llms.txt');
    },
  };
}

/* world/ is a demo of its own: built into a single HTML file (no other requests), served at <site>/world/ */
function buildWorld() {
  let outDir = here('./dist');
  return {
    name: 'build-world',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    async closeBundle() {
      const { output } = await build({ configFile: false, root: here('./world'), base: './', logLevel: 'warn', build: { write: false, target: 'es2022', cssCodeSplit: false, modulePreload: false } });
      const file = (end) => output.find((o) => o.fileName.endsWith(end)), js = output.filter((o) => o.type === 'chunk'), css = file('.css'), page = file('.html');
      if (js.length !== 1 || !css || !page) throw new Error('world: expected one script, one stylesheet and one page, got ' + output.map((o) => o.fileName).join(', '));
      const code = js[0].code.replaceAll('</script', '<\\/script').trim(), style = String(css.source).replaceAll('</style', '<\\/style').trim();
      const html = String(page.source)
        .replace(/\s*<script[^>]*src="[^"]*"[^>]*><\/script>/, '')
        .replace(/<link[^>]*rel="stylesheet"[^>]*>/, () => `<style>${style}</style>`)
        .replace('</body>', () => `<script type="module">${code}</script>\n  </body>`);
      if (/(?:src|href)="\.\/(?!")/.test(html)) throw new Error('world: the page still points at another file');
      mkdirSync(outDir + '/world', { recursive: true }); writeFileSync(outDir + '/world/index.html', html);
    },
  };
}

export default defineConfig(({ command }) => ({
  /* relative URLs, so dist/ works under any sub-path (GitHub Pages project sites) */
  base: './',
  /* in dev, read vitreo from its TypeScript source; the build uses the package's compiled dist */
  // In dev, read the engine from source so edits show without a rebuild.
  resolve: command === 'serve' ? { alias: [{ find: /^@penguinslab\/vitreo$/, replacement: fileURLToPath(new URL('../packages/core/src/index.ts', import.meta.url)) }] } : {},
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022' },
  plugins: [copyDesignSystem(), buildWorld()],
}));
