// TypeScript 7.1 parses `readonly`, `keyof` and `unique` as namespace names and qualified type
// prefixes (`declare namespace readonly { ... }`, `let v: readonly.Options`), which Babel 8
// rejects (babel/babel#18858). astgen retries the TypeScript parse over a length-preserving
// buffer and restores the names, so these files emit TypeScript AST nodes (TSModuleDeclaration,
// TSInterfaceDeclaration, TSTypeReference with a TSQualifiedName) with the original names and
// offsets, instead of the Flow fallback's DeclareVariable and GenericTypeAnnotation.

import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createOutputRoot,
  readJson,
  runAstgen
} from "./ast-regression-helpers.js";

const here = dirname(fileURLToPath(import.meta.url));
const fixtureRoot = join(here, "projects", "type-keyword-namespaces");
const outputRoot = createOutputRoot("atom-parsetools-type-namespace-");
const placeholders = ["readonl_", "keyo_", "uniqu_"];

const nodesOf = (node, found = []) => {
  if (Array.isArray(node)) {
    for (const child of node) {
      nodesOf(child, found);
    }
  } else if (node && typeof node === "object") {
    if (typeof node.type === "string") {
      found.push(node);
    }
    for (const [key, value] of Object.entries(node)) {
      if (key !== "loc") {
        nodesOf(value, found);
      }
    }
  }
  return found;
};

const load = (relativeName) => {
  const astPath = join(outputRoot, `${relativeName}.json`);
  assert.ok(existsSync(astPath), `${relativeName} produced no AST`);
  return {
    relativeName,
    code: readFileSync(join(fixtureRoot, relativeName), "utf8"),
    data: readJson(astPath)
  };
};

const checkKeywordNamespaces = (
  { relativeName, code, data },
  expectedNames
) => {
  const ast = data.ast;
  assert.deepEqual(
    ast.errors ?? [],
    [],
    `${relativeName} parsed with errors`
  );
  const nodes = nodesOf(ast);
  for (const flowType of [
    "GenericTypeAnnotation",
    "QualifiedTypeIdentifier",
    "DeclareVariable"
  ]) {
    assert.equal(
      nodes.some((node) => node.type === flowType),
      false,
      `${relativeName} still has the Flow node ${flowType}`
    );
  }
  const modules = nodes.filter(
    (node) => node.type === "TSModuleDeclaration" && node.kind === "namespace"
  );
  assert.deepEqual(
    modules.map((node) => node.id?.name),
    expectedNames,
    `${relativeName} keeps its keyword namespaces`
  );
  for (const moduleNode of modules) {
    const name = moduleNode.id.name;
    const iface = nodes.find(
      (node) =>
        node.type === "TSInterfaceDeclaration" &&
        node.start > moduleNode.start &&
        node.end < moduleNode.end
    );
    assert.ok(iface, `${relativeName} ${name} keeps its interface`);
    assert.equal(
      code.slice(moduleNode.start, moduleNode.end),
      `declare namespace ${name} {\n  interface ${iface.id.name} {\n    ${
        name === "readonly" ? "strict: boolean;" : name === "keyof" ? "id: string;" : "code: number;"
      }\n  }\n}`,
      `${relativeName} ${name} spans the original declaration`
    );
  }
  const qualified = nodes.filter((node) => node.type === "TSQualifiedName");
  assert.ok(qualified.length > 0, `${relativeName} has TSQualifiedName nodes`);
  for (const node of qualified) {
    const left = node.left?.name;
    const right = node.right?.name;
    assert.ok(
      expectedNames.includes(left),
      `${relativeName} qualified name left is restored: ${left}`
    );
    assert.ok(right, `${relativeName} qualified name has a right name`);
    const ref = nodes.find(
      (candidate) =>
        candidate.type === "TSTypeReference" &&
        candidate.typeName === node
    );
    if (ref) {
      assert.equal(
        code.slice(ref.start, ref.end),
        `${left}.${right}`,
        `${relativeName} ${left}.${right} spans the original text`
      );
    }
  }
  for (const node of nodes) {
    if (node.type === "Identifier") {
      assert.equal(
        placeholders.some((placeholder) => node.name?.includes(placeholder)),
        false,
        `${relativeName} leaks a placeholder identifier ${node.name}`
      );
      if (node.loc?.identifierName) {
        assert.equal(
          node.loc.identifierName,
          node.name,
          `${relativeName} loc.identifierName matches ${node.name}`
        );
      }
    }
  }
};

try {
  runAstgen(fixtureRoot, outputRoot);

  const namespaces = load("src/namespaces.ts");
  checkKeywordNamespaces(namespaces, ["readonly", "keyof", "unique"]);
  const nsNodes = nodesOf(namespaces.data.ast);
  const label = nsNodes.find(
    (node) => node.type === "StringLiteral" && node.value === "readonly.Options"
  );
  assert.ok(label, "a string literal keeps readonly.Options");
  assert.equal(
    namespaces.code.slice(label.start, label.end),
    '"readonly.Options"',
    "the string literal keeps its offsets"
  );
  const pattern = nsNodes.find((node) => node.type === "RegExpLiteral");
  assert.equal(pattern?.pattern, "readonly\\.Options", "a regex keeps its pattern");
  const template = nsNodes.find(
    (node) => node.type === "TemplateElement" && node.value?.raw === "readonly.Options"
  );
  assert.ok(template, "a template literal keeps readonly.Options");
  const alias = nsNodes.find(
    (node) => node.type === "TSTypeAliasDeclaration" && node.id?.name === "Alias"
  );
  assert.ok(alias, "the type alias is parsed");
  assert.equal(
    namespaces.code.slice(alias.typeAnnotation.start, alias.typeAnnotation.end),
    "readonly.Options | keyof.Keys | unique.Item",
    "the alias type annotation spans the original text"
  );

  const component = load("src/component.tsx");
  checkKeywordNamespaces(component, ["readonly"]);
  const jsxText = nodesOf(component.data.ast).find(
    (node) => node.type === "JSXText"
  );
  assert.equal(
    jsxText?.value,
    "readonly.Options",
    "JSX text keeps readonly.Options"
  );
  assert.equal(
    component.code.slice(jsxText.start, jsxText.end),
    "readonly.Options",
    "JSX text keeps its offsets"
  );

  const globals = load("src/globals.d.ts");
  checkKeywordNamespaces(globals, ["keyof", "readonly", "unique"]);

  console.log("astgen type-keyword namespace regression tests passed");
} finally {
  rmSync(outputRoot, { recursive: true, force: true });
}
