import { readdirSync, readFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ts from 'typescript';
import { expect, it } from 'vitest';

const SIM_DIR = fileURLToPath(new URL('.', import.meta.url));
const SRC_DIR = resolve(SIM_DIR, '..');
const FORBIDDEN_MODULES = ['react', 'react-dom', 'pixi.js'];
const FORBIDDEN_GLOBALS = ['document', 'window'];

function isForbiddenModule(fileName: string, specifier: string): boolean {
  const path = specifier.replaceAll('\\', '/').replace(/[?#].*$/, '');
  if (FORBIDDEN_MODULES.some((name) => path === name || path.startsWith(`${name}/`))) return true;
  if (/^(?:\/?src\/|@\/)?(?:ui|render)(?:\/|$)/.test(path)) return true;
  if (!path.startsWith('.') && !isAbsolute(path)) return false;
  const target = resolve(SIM_DIR, fileName, '..', path);
  const [folder] = relative(SRC_DIR, target).split(sep);
  return folder === 'ui' || folder === 'render';
}

/** Parses the file and reports forbidden imports and global references (comments and strings are ignored). */
function findViolations(fileName: string, text: string): string[] {
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);
  const found: string[] = [];

  const visit = (node: ts.Node): void => {
    let specifier: string | undefined;

    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      specifier = node.moduleSpecifier.text;
    } else if (ts.isExternalModuleReference(node) && node.expression && ts.isStringLiteral(node.expression)) {
      specifier = node.expression.text;
    } else if (ts.isCallExpression(node)) {
      const [firstArg] = node.arguments;
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === 'require';
      if ((isDynamicImport || isRequire) && firstArg && ts.isStringLiteralLike(firstArg)) {
        specifier = firstArg.text;
      }
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
      specifier = node.argument.literal.text;
    }

    if (specifier !== undefined && isForbiddenModule(fileName, specifier)) {
      found.push(`${fileName}: imports "${specifier}"`);
    }
    if (ts.isIdentifier(node) && FORBIDDEN_GLOBALS.includes(node.text)) {
      found.push(`${fileName}: references "${node.text}"`);
    }

    ts.forEachChild(node, visit);
  };

  visit(source);
  return found;
}

it('keeps src/sim free of React, Pixi, DOM access and imports of UI and rendering', () => {
  // The guard must catch a known violation, otherwise a pass proves nothing.
  expect(findViolations('probe.ts', "import { x } from 'react';\nconst d = window;")).toHaveLength(2);

  const simFiles = (readdirSync(SIM_DIR, { recursive: true }) as string[]).filter(
    (file) => file.endsWith('.ts') && !file.endsWith('.test.ts'),
  );
  expect(simFiles.length).toBeGreaterThan(0);

  const violations = simFiles.flatMap((file) => findViolations(file, readFileSync(join(SIM_DIR, file), 'utf8')));
  expect(violations).toEqual([]);
});

it('detects direct and relative imports of UI and rendering from nested sim folders', () => {
  expect(findViolations('systems/hardware/probe.ts', [
    "import 'src/ui/App';",
    "export * from '/src/render/GridView';",
    "type Panel = import('../../../ui/App').Panel;",
    "const geometry = import('../../../render/GridView');",
    "import '../rendering/geometry';",
  ].join('\n'))).toHaveLength(4);
});
