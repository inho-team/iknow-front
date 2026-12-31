import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import ts from 'typescript';

const source = new URL('../../apps/example/app/global-error.tsx', import.meta.url);
const require = createRequire(source);
const { renderToStaticMarkup } = require('react-dom/server');
const { createElement } = require('react');
const hooks = registerHooks({
  load(url, context, next) {
    if (url.endsWith('.css')) return { shortCircuit: true, format: 'module', source: '' };
    if (url !== source.href) return next(url, context);
    const { outputText } = ts.transpileModule(readFileSync(source, 'utf8'), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }
    });
    return { shortCircuit: true, format: 'module', source: outputText };
  }
});
try {
  const { default: GlobalError } = await import(source.href);
  process.stdout.write(renderToStaticMarkup(createElement(GlobalError, { error: new Error('private'), retry() {} })));
} finally {
  hooks.deregister();
}
