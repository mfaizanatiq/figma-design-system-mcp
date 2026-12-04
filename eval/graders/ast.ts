import ts from 'typescript';

export function parseTsx(source: string, fileName = 'Solution.tsx'): ts.SourceFile {
  return ts.createSourceFile(fileName, source, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
}

export function getJsxTagName(node: ts.JsxOpeningLikeElement | ts.JsxSelfClosingElement): string | null {
  const tag = 'tagName' in node ? node.tagName : (node as ts.JsxOpeningElement).tagName;
  if (ts.isIdentifier(tag)) return tag.text;
  if (ts.isPropertyAccessExpression(tag) && ts.isIdentifier(tag.name)) return tag.name.text;
  return null;
}

export function walkJsx(
  sourceFile: ts.SourceFile,
  visit: (el: ts.JsxOpeningLikeElement | ts.JsxSelfClosingElement, tag: string) => void,
): void {
  const visitNode = (node: ts.Node) => {
    if (ts.isJsxSelfClosingElement(node)) {
      const tag = getJsxTagName(node);
      if (tag) visit(node, tag);
    } else if (ts.isJsxOpeningElement(node)) {
      const tag = getJsxTagName(node);
      if (tag) visit(node, tag);
    }
    ts.forEachChild(node, visitNode);
  };
  visitNode(sourceFile);
}

export function getJsxAttributes(
  el: ts.JsxOpeningLikeElement | ts.JsxSelfClosingElement,
): Map<string, ts.JsxAttribute | ts.JsxSpreadAttribute> {
  const map = new Map<string, ts.JsxAttribute | ts.JsxSpreadAttribute>();
  for (const attr of el.attributes.properties) {
    if (ts.isJsxAttribute(attr) && attr.name && ts.isIdentifier(attr.name)) {
      map.set(attr.name.text, attr);
    } else if (ts.isJsxSpreadAttribute(attr)) {
      map.set(`...${map.size}`, attr);
    }
  }
  return map;
}

export function getStringLiteralPropValue(attr: ts.JsxAttribute): string | undefined {
  if (!attr.initializer) return 'true';
  if (ts.isStringLiteral(attr.initializer) || ts.isNoSubstitutionTemplateLiteral(attr.initializer)) {
    return attr.initializer.text;
  }
  if (ts.isJsxExpression(attr.initializer) && attr.initializer.expression) {
    const expr = attr.initializer.expression;
    if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) return expr.text;
    if (expr.kind === ts.SyntaxKind.TrueKeyword) return 'true';
    if (expr.kind === ts.SyntaxKind.FalseKeyword) return 'false';
    if (ts.isNumericLiteral(expr)) return expr.text;
  }
  return undefined;
}

export function collectImports(sourceFile: ts.SourceFile): Array<{ module: string; names: string[] }> {
  const imports: Array<{ module: string; names: string[] }> = [];
  for (const stmt of sourceFile.statements) {
    if (!ts.isImportDeclaration(stmt)) continue;
    if (!ts.isStringLiteral(stmt.moduleSpecifier)) continue;
    const module = stmt.moduleSpecifier.text;
    const names: string[] = [];
    const clause = stmt.importClause;
    if (clause?.name) names.push(clause.name.text);
    const bindings = clause?.namedBindings;
    if (bindings && ts.isNamedImports(bindings)) {
      for (const el of bindings.elements) names.push(el.name.text);
    } else if (bindings && ts.isNamespaceImport(bindings)) {
      names.push(bindings.name.text);
    }
    imports.push({ module, names });
  }
  return imports;
}

export function sourceTextOf(node: ts.Node, sourceFile: ts.SourceFile): string {
  return node.getText(sourceFile);
}
