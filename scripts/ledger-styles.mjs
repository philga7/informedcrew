// Finds colors, fonts and radii that are not design tokens: the Ledger's, or this site's own
// colors. Every function returns a list of problems, each naming the offending value.
// design/ledger/LEDGER.md and design/site/SITE.md state the rules.
import { parse as parseAstro } from '@astrojs/compiler-rs';
import * as csstree from 'css-tree';
import { parse as parseHtml, parseFragment } from 'parse5';

const keywords = (type) =>
  csstree.lexer.types[type].syntax.terms.map((term) => term.name.toLowerCase());
const COLOR_NAMES = new Set(
  ['named-color', 'system-color', 'deprecated-system-color'].flatMap(keywords),
);
const COLOR_FUNCTION =
  /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark|contrast-color|device-cmyk|alpha)$/;
// Keywords that bring in no color of their own.
const NEUTRAL = new Set(['inherit', 'transparent', 'currentcolor', 'none']);
// "all" is here because resetting everything brings back the browser's own colors and fonts.
const COLOR_PROPERTY = /^(.*-)?color$|^(fill|stroke|all)$/;
// Properties whose words are names the author picks, so "red" there is not a color.
const NAME_PROPERTY = /^(animation|counter|container|grid|transition|view-transition|will-change)/;
const FONT_WORD = /^(normal|italic|oblique|bold|bolder|lighter|small-caps)$/;
const COLOR_ATTRIBUTE =
  /^(fill|stroke|color|stop-color|flood-color|lighting-color|bgcolor|bordercolor)$/;
const ANIMATION_TAG = /^(animate|animatetransform|animatemotion|set)$/i;
const ANIMATED_VALUES = /^(from|to|by|values)$/;

const unprefixed = (name) => name.toLowerCase().replace(/^-(webkit|moz|ms|o)-/, '');
const show = (node) => csstree.generate(node);
const isVar = (node) => node.type === 'Function' && node.name.toLowerCase() === 'var';
const varName = (node) => node.children.first?.name ?? '';
const isComma = (node) => node.type === 'Operator' && node.value === ',';

/** One spelling per value, so a minified value equals the one it came from. */
const canonical = (text) =>
  text
    .toLowerCase()
    .replace(/["']/g, '')
    .replace(/#([0-9a-f])\1([0-9a-f])\2([0-9a-f])\3\b/g, '#$1$2$3')
    .replace(/(^|[^\d.])0+\./g, '$1.')
    .replace(/\s*([,/()])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

function parseCss(text, context, problems) {
  return csstree.parse(text, {
    context,
    parseCustomProperty: true,
    onParseError: (error) => problems.push(`cannot read this style: ${error.message}`),
  });
}

/** The tokens and font families that tokens.css defines. */
export function readTokens(text) {
  const problems = [];
  const sheet = parseCss(text, 'stylesheet', problems);
  if (problems.length > 0) throw new Error(problems.join('; '));
  const tokens = new Map();
  const families = new Map();
  csstree.walk(sheet, {
    visit: 'Declaration',
    enter(node) {
      if (node.property.startsWith('--')) tokens.set(node.property, canonical(show(node.value)));
      else if (this.atrule?.name === 'font-face' && node.property === 'font-family') {
        const family = csstree.generate(node.value).replace(/["']/g, '');
        families.set(canonical(family), family);
      }
    },
  });
  return { tokens, families };
}

const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/**
 * This site's own tokens, read from design/site/tokens.css, and what is wrong with them. The
 * file may hold only `:root` rules that define new `--color-*` tokens as hex colors.
 */
export function readSiteTokens(text, ledger) {
  const problems = [];
  const tokens = new Map();
  const sheet = parseCss(text, 'stylesheet', problems);
  for (const rule of sheet.children) {
    if (rule.type === 'Comment') continue;
    if (rule.type !== 'Rule' || show(rule.prelude) !== ':root') {
      problems.push(`${show(rule).slice(0, 60)} is not allowed; define colors in :root only`);
      continue;
    }
    for (const node of rule.block.children) {
      if (node.type === 'Comment') continue;
      if (node.type !== 'Declaration') {
        problems.push(`${show(node).slice(0, 60)} is not allowed; define colors in :root only`);
        continue;
      }
      const { property, value } = node;
      if (ledger.tokens.has(property)) problems.push(`${property}: redefines a Ledger token`);
      else if (tokens.has(property)) problems.push(`${property}: is defined twice`);
      else if (!/^--color-[a-z0-9-]+$/.test(property)) {
        problems.push(`${property}: is not a --color-* token; this file defines colors only`);
      } else if (!HEX_COLOR.test(show(value).trim())) {
        problems.push(`${property}: ${show(value)} is not a hex color`);
      } else tokens.set(property, canonical(show(value)));
    }
  }
  return { tokens, problems };
}

/** Literal colors anywhere in a value, and references to tokens that do not exist. */
function valueProblems(value, { tokens, built, names = false }) {
  const found = [];
  csstree.walk(value, (node) => {
    if (node.type === 'Hash') {
      // The minifier writes "transparent" as #0000.
      if (!(built && /^(0000|00000000)$/.test(node.value))) {
        found.push(`#${node.value} is a literal color`);
      }
    } else if (node.type === 'Function' && COLOR_FUNCTION.test(node.name.toLowerCase())) {
      found.push(`${show(node)} is a literal color`);
    } else if (node.type === 'Identifier' && COLOR_NAMES.has(node.name.toLowerCase())) {
      if (!names) found.push(`${node.name} is a literal color`);
    } else if (isVar(node) && !tokens.has(varName(node))) {
      found.push(`${varName(node)} is not a Ledger or site token`);
    } else if (node.type === 'Url' && /^\s*data:/i.test(node.value)) {
      found.push(`${node.value.slice(0, 40)} embeds a data: file, which cannot be checked`);
    }
  });
  return found;
}

/** Words in a value that are neither `--<kind>-*` tokens nor allowed by `allow`. */
const strayWords = (value, kind, allow) =>
  value.children
    .toArray()
    .filter((node) => !(isVar(node) && varName(node).startsWith(`--${kind}-`)) && !allow(node))
    .map((node) => `${show(node)} is not a --${kind}-* token`);

function fontProblems(property, value) {
  const parts = value.children.toArray();
  if (parts.length === 1 && parts[0].type === 'Identifier' && show(parts[0]) === 'inherit') {
    return [];
  }
  const family = property === 'font' ? parts.pop() : undefined;
  const found =
    family && !(isVar(family) && varName(family).startsWith('--font-'))
      ? [`${show(value)} does not end with a --font-* token`]
      : [];
  if (property === 'font-family') return strayWords(value, 'font', () => false);
  const isSize = (node) =>
    (isVar(node) && !varName(node).startsWith('--font-')) ||
    ['Number', 'Dimension', 'Percentage'].includes(node.type) ||
    (node.type === 'Operator' && node.value === '/') ||
    (node.type === 'Identifier' && FONT_WORD.test(node.name.toLowerCase()));
  return found.concat(
    parts.filter((node) => !isSize(node)).map((node) => `${show(node)} is not a Ledger font`),
  );
}

function declarationProblems({ property: written, value }, context) {
  const property = unprefixed(written);
  const { tokens, built } = context;
  let found;
  // An escape such as c\6f lor hides a name from this check but not from the browser.
  if (/\\/.test(written) || csstree.find(value, (node) => /\\/.test(node.name ?? ''))) {
    return [`${written}: ${show(value)} uses a CSS escape, which cannot be checked`];
  }
  if (value.type === 'Raw') return [`${written}: ${value.value.trim()} cannot be read`];
  if (tokens.has(written)) {
    if (built && canonical(show(value)) === tokens.get(written)) return [];
    found = [`${show(value)} ${built ? 'differs from its token' : 'redefines a token'}`];
  } else {
    found = valueProblems(value, { ...context, names: NAME_PROPERTY.test(property) });
    if (found.length === 0) {
      if (property === 'font' || property === 'font-family') found = fontProblems(property, value);
      else if (/^border(-.+)?-radius/.test(property)) {
        const neutral = (node) => ['0', '/', 'inherit'].includes(show(node));
        found = strayWords(value, 'radius', neutral);
      } else if (COLOR_PROPERTY.test(property)) {
        const neutral = (node) =>
          isComma(node) ||
          (node.type === 'Identifier' && NEUTRAL.has(node.name.toLowerCase())) ||
          (node.type === 'Url' && node.value.startsWith('#')) ||
          (built && node.type === 'Hash');
        found = strayWords(value, 'color', neutral);
      }
    }
  }
  return found.map((problem) => `${written}: ${problem}`);
}

function fontFaceProblems(rule, { built, families, checkFont, fontsSeen }) {
  if (!built) return ['@font-face is allowed only in design/ledger/tokens.css'];
  const found = [];
  let family = '';
  const urls = [];
  csstree.walk(rule, (node) => {
    if (node.type === 'Declaration' && node.property === 'font-family') {
      family = show(node.value);
    } else if (node.type === 'Url') urls.push(node.value);
    else if (node.type === 'Function' && node.name === 'local') {
      found.push(`@font-face: ${show(node)} is not a Ledger font file`);
    }
  });
  if (!families.has(canonical(family))) found.push(`@font-face: ${family} is not a Ledger font`);
  if (urls.length === 0) found.push(`@font-face: ${family} has no font file`);
  for (const url of urls) {
    const problem = checkFont(url);
    if (problem) found.push(`@font-face: ${url} ${problem}`);
  }
  if (found.length === 0) fontsSeen.add(canonical(family));
  return found;
}

function importProblem(rule) {
  const target = rule.prelude?.children?.first;
  const address = target?.type === 'Url' || target?.type === 'String' ? target.value : '';
  // A relative or root path that stays on this site. Anything else is a package or another host.
  if (/^(\.{0,2}\/)(?![/\\])/.test(address)) return [];
  return [`@import ${address || show(rule)} is not a file of this site`];
}

/**
 * Problems in a stylesheet, or in a style attribute when `inline` is set.
 * `context` holds `tokens` and `families` from readTokens, with any site tokens added. For built output it also has
 * `built: true`, `checkFont(url)` and `fontsSeen`, a Set that collects the families served.
 */
export function cssProblems(text, context, inline = false) {
  const problems = [];
  const sheet = parseCss(text, inline ? 'declarationList' : 'stylesheet', problems);
  csstree.walk(sheet, {
    enter(node) {
      if (node.type === 'Atrule') {
        const name = unprefixed(node.name);
        if (name === 'import') problems.push(...importProblem(node));
        if (name === 'font-face') {
          problems.push(...fontFaceProblems(node, context));
          return csstree.walk.skip;
        }
      }
      // A condition such as @supports (color: red) styles nothing.
      if (node.type === 'AtrulePrelude') return csstree.walk.skip;
      if (node.type === 'Declaration') {
        problems.push(...declarationProblems(node, context));
        return csstree.walk.skip;
      }
      return undefined;
    },
  });
  return problems;
}

/** Problems in one attribute whose value is known text. */
function attributeProblems(tag, name, value, context) {
  const key = name.toLowerCase();
  if (key === 'style') return cssProblems(value, context, true).map((text) => `style: ${text}`);
  if (/^\s*data:image\/svg/i.test(value)) {
    return [`${name}: ${value.trim().slice(0, 40)} embeds an SVG, which cannot be checked`];
  }
  const animated = ANIMATION_TAG.test(tag);
  if (animated && ANIMATED_VALUES.test(key)) {
    return value
      .split(';')
      .flatMap((part) => valueProblems(parseCss(part, 'value', []), context))
      .map((problem) => `${name}: ${problem}`);
  }
  const isColor = COLOR_ATTRIBUTE.test(key) && !animated;
  if (!isColor && key !== 'font-family') return [];
  const problems = [];
  const parsed = parseCss(value, 'value', problems);
  const property = key === 'font-family' || key === 'fill' || key === 'stroke' ? key : 'color';
  problems.push(...declarationProblems({ property, value: parsed }, context));
  return problems.map((problem) => problem.replace(property, name));
}

/** Problems in an HTML or SVG file. */
export function htmlProblems(text, context) {
  const problems = [];
  const visit = (node) => {
    for (const { name, value } of node.attrs ?? []) {
      problems.push(...attributeProblems(node.tagName, name, value, context));
    }
    if (node.tagName === 'font') problems.push('<font> is not allowed; use tokens');
    if (node.tagName === 'style') {
      const css = node.childNodes.map((child) => child.value ?? '').join('');
      problems.push(...cssProblems(css, context));
    }
    for (const child of node.childNodes ?? []) visit(child);
    if (node.content) visit(node.content);
  };
  visit(/<(!doctype|html)\b/i.test(text) ? parseHtml(text) : parseFragment(text));
  return problems;
}

/** The text of an Astro attribute, or undefined when code builds it. */
function staticText(value) {
  if (value === null) return '';
  const node = value.type === 'JSXExpressionContainer' ? value.expression : value;
  if (node.type === 'Literal') return String(node.value);
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis[0].value.cooked;
  }
  return undefined;
}

function elementProblems(element, context) {
  const { name: tagNode, attributes } = element.openingElement;
  const tag = tagNode.type === 'JSXIdentifier' ? tagNode.name : '';
  const isHtml = /^[a-z]/.test(tag);
  const problems = [];
  for (const { type, name, value } of attributes) {
    if (type !== 'JSXAttribute') continue;
    const key =
      name.type === 'JSXNamespacedName' ? `${name.namespace.name}:${name.name.name}` : name.name;
    const text = staticText(value);
    if (key === 'define:vars' && tag !== 'script') {
      problems.push('define:vars passes values the check cannot see; use tokens');
    } else if (tag === 'style' && key === 'set:html') {
      problems.push('<style set:html> is built in code; write the style out');
    } else if (tag === 'style' && key === 'lang' && text !== 'css') {
      problems.push(`<style lang="${text ?? ''}"> cannot be checked; use plain CSS`);
    } else if (!isHtml && key !== 'style') {
      // A component's own props. What it renders is checked where it is written and in dist/.
      continue;
    } else if (text !== undefined) {
      problems.push(...attributeProblems(tag, key, text, context));
    } else if (key === 'style' || key === 'font-family' || COLOR_ATTRIBUTE.test(key)) {
      problems.push(`${key} is built in code; write it out with tokens, or use a class`);
    }
  }
  if (tag === 'font') problems.push('<font> is not allowed; use tokens');
  if (tag === 'style') {
    const css = element.children.map((child) => child.value ?? '').join('');
    problems.push(...cssProblems(css, context));
  }
  return problems;
}

/** Problems in an Astro component: its style blocks, style attributes and SVG colors. */
export async function astroProblems(text, context) {
  const { ast, diagnostics = [] } = await parseAstro(text);
  const problems = diagnostics.map(({ text: reason }) => `cannot read this file: ${reason}`);
  const visit = (node) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (node === null || typeof node !== 'object') return undefined;
    if (node.type === 'JSXElement') problems.push(...elementProblems(node, context));
    return Object.values(node).forEach(visit);
  };
  visit(typeof ast === 'string' ? JSON.parse(ast) : ast);
  return problems;
}
