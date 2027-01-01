// Compares the OpenAPI document with the contracts people read (gate G-021): docs/api/contracts/, whose README owns the
// notation and the free-form rule, and docs/api/API_SURFACE.md.
//
// It reads a closed list of schema forms, at every depth. Whatever is not in the list is reported and never passed over,
// so a new kind of field cannot get by unread. Comparing goes from schema to notation for the same reason: a form it
// does not know can never equal a type a table names.
//
// A contract entry is read by the same rule (FD-021): it is a closed list of blocks with blank lines between them, and a
// block that is not in the list, stands in the wrong place or comes twice is reported. API_SURFACE.md is not: only the
// rows of its tables are read there, other text is passed over, and a route without such a row is reported.
//
// Three forms need a word. `free` accepts anything, or is a map, whose names are not known. `again` is a component inside
// itself; a field may hold it, but a component that is only itself, or a list of itself, has no end. `unread` was reported
// while it was read, so nothing more is said about it. `["string", "null"]` says the same as `anyOf` with null, except
// beside `enum` or `const`, which would still refuse null.
import { pendingStates } from '@repo/errors';

type Json = Readonly<Record<string, unknown>>;

type Document = {
  readonly paths: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  readonly components: { readonly schemas: Json };
};

type Written = {
  readonly contracts: Readonly<Record<string, string>>;
  readonly surface: string;
};

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const objectIn = (value: unknown): Json => (isObject(value) ? value : {});
const listIn = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
const isText = (value: unknown): value is string => typeof value === 'string';

type Form =
  | { readonly kind: 'plain'; readonly notation: string }
  | { readonly kind: 'object'; readonly fields: readonly Field[] }
  | { readonly kind: 'list'; readonly items: Shape }
  | { readonly kind: 'free' }
  | { readonly kind: 'again'; readonly component: Component }
  | { readonly kind: 'unread' };
type Shape = { readonly form: Form; readonly nullable: boolean };
type Field = { readonly name: string; readonly required: boolean; readonly shape: Shape };
type Component = { shape?: Shape };

type Reading = {
  readonly schemas: Json;
  readonly at: string;
  readonly open: ReadonlyMap<string, Component>;
  readonly unknown: (at: string, keyword: string) => void;
};

const KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  string: ['enum', 'const', 'format', 'minLength', 'maxLength', 'pattern'],
  integer: ['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum'],
  boolean: [],
  object: ['properties', 'required', 'additionalProperties', 'propertyNames'],
  array: ['items', 'minItems', 'maxItems'],
};
const COMPONENT = '#/components/schemas/';
/** What Zod writes for `z.uuidv7()` (ADR-0012). */
const UUID7 = '^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-7[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$';

const UNREAD: Shape = { form: { kind: 'unread' }, nullable: false };
const FREE: Shape = { form: { kind: 'free' }, nullable: false };
const plain = (notation: string): Shape => ({ form: { kind: 'plain', notation }, nullable: false });
const orNull = ({ form }: Shape): Shape => ({ form, nullable: true });

function unread(reading: Reading, ...keywords: string[]): Shape {
  for (const keyword of keywords) reading.unknown(reading.at, keyword);
  return UNREAD;
}

const isNull = (schema: unknown) => isObject(schema) && schema.type === 'null' && Object.keys(schema).length === 1;

function readSchema(schema: unknown, keyword: string, reading: Reading): Shape {
  if (!isObject(schema)) return unread(reading, keyword);
  const keywords = Object.keys(schema);
  if (keywords.length === 0) return FREE;
  const alone = ['$ref', 'anyOf'].find((one) => keywords.includes(one));
  if (alone) {
    if (keywords.length > 1) return unread(reading, ...keywords.filter((one) => one !== alone));
    return alone === '$ref' ? readComponent(schema.$ref, reading) : readAlternatives(schema.anyOf, reading);
  }
  return readTyped(schema, reading);
}

function readComponent(reference: unknown, reading: Reading): Shape {
  const name = isText(reference) && reference.startsWith(COMPONENT) ? reference.slice(COMPONENT.length) : '';
  if (!Object.hasOwn(reading.schemas, name)) return unread(reading, '$ref');
  const around = reading.open.get(name);
  if (around) return { form: { kind: 'again', component: around }, nullable: false };
  const component: Component = {};
  const open = new Map([...reading.open, [name, component]]);
  const shape = readSchema(reading.schemas[name], '$ref', { ...reading, open });
  const content = contentOf(shape);
  const isOnlyItself = content.kind === 'again' && content.component === component;
  component.shape = isOnlyItself ? unread(reading, '$ref') : shape;
  return component.shape;
}

function readAlternatives(anyOf: unknown, reading: Reading): Shape {
  const schemas = listIn(anyOf).filter((schema) => !isNull(schema));
  if (schemas.length !== 1 || listIn(anyOf).length !== 2) return unread(reading, 'anyOf');
  return orNull(readSchema(schemas[0], 'anyOf', reading));
}

function typeOf({ type }: Json): { name: string; nullable: boolean } | undefined {
  const names = Array.isArray(type) ? type.filter((name) => name !== 'null') : [type];
  const [name] = names;
  const isReadable = names.length === 1 && isText(name) && Object.hasOwn(KEYWORDS, name);
  if (!isReadable || (Array.isArray(type) && type.length !== 2)) return undefined;
  return { name, nullable: Array.isArray(type) };
}

function readTyped(schema: Json, reading: Reading): Shape {
  const type = typeOf(schema);
  const keywords = Object.keys(schema);
  if (!type) return unread(reading, ...(keywords.includes('type') ? ['type'] : keywords));
  const known = ['type', ...(KEYWORDS[type.name] ?? [])];
  const others = keywords.filter((keyword) => !known.includes(keyword));
  const fixed = type.nullable ? keywords.filter((keyword) => keyword === 'enum' || keyword === 'const') : [];
  if (others.length + fixed.length > 0) return unread(reading, ...others, ...fixed);
  const shape = readType(type.name, schema, reading);
  return type.nullable ? orNull(shape) : shape;
}

function readType(name: string, schema: Json, reading: Reading): Shape {
  if (name === 'string') return readText(schema, reading);
  if (name === 'object') return readObject(schema, reading);
  if (name !== 'array') return plain(name === 'integer' ? 'int' : 'bool');
  if (!isObject(schema.items)) return unread(reading, 'items');
  const items = readSchema(schema.items, 'items', { ...reading, at: `${reading.at}[]` });
  return { form: { kind: 'list', items }, nullable: false };
}

const enumOf = (values: readonly string[]) => `enum(${[...new Set(values)].sort().join(',')})`;
const enumValue = (value: string) => (/^[\w.-]+$/.test(value) ? value : JSON.stringify(value));

function readText(schema: Json, reading: Reading): Shape {
  const kinds = ['enum', 'const', 'format'].filter((keyword) => Object.hasOwn(schema, keyword));
  const [kind, ...more] = kinds;
  if (!kind) return plain('string');
  if (more.length > 0) return unread(reading, ...more);
  if (kind === 'format') {
    if (schema.format === 'date-time') return plain('timestamp');
    return schema.format === 'uuid' && schema.pattern === UUID7 ? plain('id') : unread(reading, 'format');
  }
  const values = kind === 'enum' ? listIn(schema.enum) : [schema.const];
  if (values.length === 0 || !values.every(isText)) return unread(reading, kind);
  return plain(enumOf(values.map(enumValue)));
}

function readObject(schema: Json, reading: Reading): Shape {
  if (!Object.hasOwn(schema, 'properties')) return readMap(schema, reading);
  const { properties, required = [], additionalProperties = false } = schema;
  const isClosed = additionalProperties === false;
  const names = Object.keys(objectIn(properties));
  const wrong = [
    ...(isObject(properties) ? [] : ['properties']),
    ...(Array.isArray(required) && required.every((name) => names.includes(name)) ? [] : ['required']),
    ...(isClosed ? [] : ['additionalProperties']),
    ...(Object.hasOwn(schema, 'propertyNames') ? ['propertyNames'] : []),
  ];
  if (wrong.length > 0) return unread(reading, ...wrong);
  const fields = Object.entries(objectIn(properties)).map(([name, field]) => ({
    name,
    required: listIn(required).includes(name),
    shape: readSchema(field, 'properties', { ...reading, at: reading.at ? `${reading.at}.${name}` : name }),
  }));
  return { form: { kind: 'object', fields }, nullable: false };
}

/** The values are read too, so that the reason of a free-form field hides no unknown form (T0-173). */
function readMap(schema: Json, reading: Reading): Shape {
  const has = (keyword: string) => Object.hasOwn(schema, keyword);
  if (has('required')) return unread(reading, 'required');
  if (has('propertyNames') && notationOf(readSchema(schema.propertyNames, 'propertyNames', reading)) !== 'string')
    return unread(reading, 'propertyNames');
  if (!has('additionalProperties')) return has('propertyNames') ? unread(reading, 'propertyNames') : FREE;
  if (!isObject(schema.additionalProperties)) return unread(reading, 'additionalProperties');
  readSchema(schema.additionalProperties, 'additionalProperties', { ...reading, at: `${reading.at}{}` });
  return FREE;
}

function settled(shape: Shape): Shape {
  if (shape.form.kind !== 'again') return shape;
  const { form, nullable } = settled(shape.form.component.shape ?? UNREAD);
  return { form, nullable: nullable || shape.nullable };
}

function contentOf({ form }: Shape): Form {
  return form.kind === 'list' ? contentOf(form.items) : form;
}

/** Exactly the two fields docs/api/contracts/README.md gives `money`, both always there. */
function isMoney(fields: readonly Field[]): boolean {
  const has = (field: string, notation: string) =>
    fields.some(
      ({ name, required, shape: { form, nullable } }) =>
        name === field && required && !nullable && form.kind === 'plain' && form.notation === notation,
    );
  return fields.length === 2 && has('amountMinor', 'int') && has('currency', 'enum(ETB)');
}

function notationOf(shape: Shape): string | undefined {
  const { form, nullable } = settled(shape);
  const notation = formNotation(form);
  return notation && nullable ? `${notation}|null` : notation;
}

function formNotation(form: Form): string | undefined {
  if (form.kind === 'plain') return form.notation;
  if (form.kind === 'free') return 'object';
  if (form.kind === 'object') return isMoney(form.fields) ? 'money' : 'object';
  const items = form.kind === 'list' ? notationOf(form.items) : undefined;
  return items && `array<${items}>`;
}

/** Each by its path from the row that holds it, such as `change.value` (docs/api/contracts/README.md, "Field notation"). */
function freeFieldsIn(form: Form, above = ''): string[] {
  if (form.kind !== 'object') return [];
  return form.fields.flatMap(({ name, shape }) => {
    const content = contentOf(shape);
    return content.kind === 'free' ? [`${above}${name}`] : freeFieldsIn(content, `${above}${name}.`);
  });
}

type Row = { readonly name: string; readonly type: string; readonly required: string; readonly rules: string };
type Table = { readonly rows: readonly Row[]; readonly unreadable: readonly string[] };
type Entry = {
  readonly success: number;
  readonly errors: readonly string[];
  readonly unreadable: readonly string[];
  readonly tableOf: (section: string) => Table;
};

const FENCE = '```';
/** How each kind of HTML block starts and ends: https://github.github.com/gfm/#html-blocks */
const HTML_BLOCKS: readonly (readonly [RegExp, RegExp])[] = [
  [/^ {0,3}<(?:pre|script|style|textarea)(?:[\s>]|$)/i, /<\/(?:pre|script|style|textarea)>/i],
  [/^ {0,3}<!--/, /-->/],
  [/^ {0,3}<\?/, /\?>/],
  [/^ {0,3}<!\[CDATA\[/, /\]\]>/],
  [/^ {0,3}<![a-z]/i, />/],
  [/^ {0,3}<\/?[a-z][a-z0-9-]*(?:\s|\/?>|$)/i, /^$/],
];

type Hidden = { readonly shown: string; readonly last: number };

function fenceAt(lines: readonly string[], at: number): Hidden | undefined {
  const line = lines[at] ?? '';
  const fence = /^ {0,3}(`{3,}(?=[^`]*$)|~{3,})/.exec(line)?.[1];
  if (!fence) return undefined;
  const end = new RegExp(`^ {0,3}${fence[0]}{${fence.length},}$`);
  const last = lines.findIndex((each, index) => index > at && end.test(each));
  return last < 0 ? { shown: `${line} (no end)`, last: lines.length } : { shown: FENCE, last };
}

function htmlAt(lines: readonly string[], at: number): Hidden | undefined {
  const line = lines[at] ?? '';
  const end = HTML_BLOCKS.find(([start]) => start.test(line))?.[1];
  if (!end) return undefined;
  const last = lines.findIndex((each, index) => index >= at && end.test(each));
  return { shown: line, last: last < 0 ? lines.length : last };
}

/**
 * The lines of a page that its reader sees. A fenced or HTML block is one line, which stays where it is, so only the
 * entry that holds it can report it (FD-021).
 */
function pageOf(text: string): readonly string[] {
  const all = text.split('\n').map((line) => line.trimEnd());
  const lines: string[] = [];
  for (let at = 0; at < all.length; at += 1) {
    const hidden = fenceAt(all, at) ?? htmlAt(all, at);
    if (hidden) {
      lines.push(hidden.shown, '');
      at = hidden.last;
    } else lines.push(all[at] ?? '');
  }
  return lines;
}

const isHeading = (line: string, level: number) => new RegExp(`^ {0,3}#{1,${level}}(?:\\s|$)`).test(line);

function sectionOf(lines: readonly string[], heading: string, level: number): readonly string[] {
  const after = lines.slice(lines.indexOf(heading) + 1);
  const end = after.findIndex((line) => isHeading(line, level));
  return end < 0 ? after : after.slice(0, end);
}

type Block = readonly [string, ...string[]];

function blocksOf(lines: readonly string[]): readonly Block[] {
  const blocks: [string, ...string[]][] = [];
  let open: [string, ...string[]] | undefined;
  for (const line of lines) {
    if (line === '') open = undefined;
    else if (open) open.push(line);
    else {
      open = [line];
      blocks.push(open);
    }
  }
  return blocks;
}

const cellsOf = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replaceAll('\\|', '|'));

const HEADER = ['Field', 'Type', 'Required', 'Rules'];
/** A header without a divider of the same width is no table: https://github.github.com/gfm/#example-203 */
function isTable([header = '', divider = '']: readonly string[], expected: readonly string[]): boolean {
  const cells = cellsOf(divider);
  return (
    [header, divider].every((line) => /^ {0,3}\S/.test(line)) &&
    cellsOf(header).join('\n') === expected.join('\n') &&
    cells.length === expected.length &&
    cells.every((cell) => /^:?-+:?$/.test(cell))
  );
}
const COMMENT = '<!--';
const hasWords = (text: string) => /\p{L}/u.test(text.replace(/`[^`]*`/g, ''));
/** Free text, which nothing compares; it may not look like a row, a title or a list of codes (FD-021). */
const isNote = (block: Block) =>
  block.every(
    (line) => /^[\p{L}\p{N}`"'(][^|]*$/u.test(line) && !/^(?:```|errors?\b|stage\b)/i.test(line) && hasWords(line),
  );

const LINES: Readonly<Record<string, RegExp>> = {
  title: /^\*\*(?:Query parameters|Request body|Response body)\*\*$/,
  example: /^\*\*Example (?:request|response)\*\*$/,
  fence: /^```$/,
  stage: /^Stage \[\w\] · .* · success `(\d{3})` · /,
  errors: /^\*\*Errors:\*\* `[A-Z][A-Z0-9_]*`(?:, `[A-Z][A-Z0-9_]*`)*$/,
};
const FOLLOWER: Readonly<Record<string, string>> = { title: 'table', example: 'fence' };

function kindOf(block: Block): string | undefined {
  if (isTable(block, HEADER)) return 'table';
  if (block.some((line) => line.includes(COMMENT))) return undefined;
  const kind = Object.keys(LINES).find((each) => LINES[each]?.test(block[0]));
  if (kind) return block.length === 1 ? kind : undefined;
  return isNote(block) ? 'note' : undefined;
}

/** The blocks that are not in the closed list, stand in the wrong place or come twice (FD-021). */
function unreadableIn(blocks: readonly Block[]): string[] {
  const kinds = blocks.map(kindOf);
  return blocks.flatMap((block, index) => {
    const kind = kinds[index];
    const follower = FOLLOWER[kind ?? ''];
    const isFollower = Object.values(FOLLOWER).includes(kind ?? '');
    const isInPlace =
      (!follower || kinds[index + 1] === follower) && (!isFollower || FOLLOWER[kinds[index - 1] ?? ''] === kind);
    const isSecond =
      kind === 'stage' || kind === 'errors'
        ? kinds.indexOf(kind) < index
        : kind === 'title' && blocks.findIndex(([line]) => line === block[0]) < index;
    return kind && isInPlace && !isSecond ? [] : [block[0]];
  });
}

function rowOf(line: string): Row | undefined {
  const [field = '', type = '', required = '', rules = '', ...more] = cellsOf(line);
  const name = /^\|.*\|$/.test(line) && !line.includes(COMMENT) ? /^`(\w+)`$/.exec(field)?.[1] : undefined;
  return name && /^(?:yes|no)$/.test(required) && more.length === 0 ? { name, type, required, rules } : undefined;
}

function tableIn(blocks: readonly Block[], section: string): Table {
  const title = blocks.findIndex(([line]) => line === `**${section}**`);
  const table = title < 0 ? undefined : blocks[title + 1];
  const lines = table && isTable(table, HEADER) ? table.slice(2) : [];
  return { rows: lines.flatMap((line) => rowOf(line) ?? []), unreadable: lines.filter((line) => !rowOf(line)) };
}

function entryOf(contracts: Pages['contracts'], heading: string): Entry | undefined {
  const page = contracts.find((lines) => lines.includes(heading));
  if (!page) return undefined;
  const blocks = blocksOf(sectionOf(page, heading, 3));
  const lineOf = (kind: string) => blocks.find((block) => kindOf(block) === kind)?.[0] ?? '';
  return {
    success: Number(LINES.stage?.exec(lineOf('stage'))?.[1]),
    errors: [...lineOf('errors').matchAll(/`(\w+)`/g)].map(([, code = '']) => code),
    unreadable: unreadableIn(blocks),
    tableOf: (section) => tableIn(blocks, section),
  };
}

const entryCount = (contracts: Pages['contracts'], route: string) =>
  contracts.flatMap((lines) => lines.filter((line) => line.startsWith(`### \`${route}\`:`))).length;

const SURFACE = 'Routes with full contracts';
const SURFACE_HEADER = ['Method and path', 'Module', 'Auth or permission', 'I', 'Stage', 'Contract'];
const isSurfaceRow = (line: string) => /^\| [A-Z]+ \/\S* \|.*\|$/.test(line) && cellsOf(line).length === 6;
/** Text that an underline makes a title; a heading, quote, list or separator is none: https://github.github.com/gfm/#setext-headings */
const TITLE = /^(?! {0,3}(?:#{1,6}(?:\s|$)|>|(?:[-+*]|\d+[.)])(?:\s|$))).*[^\s*_-]/;
const UNDERLINE = /^ {0,3}(?:-+|=+)$/;

/**
 * The routes in the tables of the section. A table goes on only while each line starts with a pipe, which is stricter than
 * Markdown. Other text is no finding: a row it hides or breaks is missing here (FD-021).
 */
function surfaceRoutes(surface: string): readonly string[] {
  const page = pageOf(surface);
  const heading = `## ${SURFACE}`;
  const section = page.includes(heading) ? sectionOf(page, heading, 2) : [];
  const routes: string[] = [];
  let isInTable = false;
  for (const [index, line] of section.entries()) {
    const isUnderTitle = !isInTable && TITLE.test(section[index - 1] ?? '');
    if (isUnderTitle && UNDERLINE.test(line)) break;
    if (!line.startsWith('|')) isInTable = false;
    else if (isTable(section.slice(index), SURFACE_HEADER)) isInTable = true;
    else if (isInTable && isSurfaceRow(line)) routes.push(cellsOf(line)[0] ?? '');
  }
  return routes;
}

const SIMPLE = ['string', 'id', 'int', 'bool', 'timestamp', 'money', 'object'];

/** Undefined when docs/api/contracts/README.md does not define the type; enum values are sorted, as in `notationOf`. */
function readNotation(type: string): string | undefined {
  if (type.endsWith('|null')) {
    const notation = readNotation(type.slice(0, -'|null'.length));
    return notation && !notation.endsWith('|null') ? `${notation}|null` : undefined;
  }
  if (SIMPLE.includes(type)) return type;
  // every value in its own form, such as image/jpeg; G-020 and ADR-0030 say which form a value may have
  const values = /^enum\(([^\s,()"'`|]+(?:, ?[^\s,()"'`|]+)*)\)$/.exec(type)?.[1];
  if (values) return enumOf(values.split(/, ?/).map(enumValue));
  const items = /^array<(.+)>$/.exec(type)?.[1];
  const notation = items && readNotation(items);
  return notation ? `array<${notation}>` : undefined;
}

const FREE_FORM = 'Free-form:';
/** docs/api/contracts/README.md asks for a reason: a word, and not only the name of a field. */
const isReason = hasWords;

/** The keys as docs/api/contracts/README.md has them written; a name that could be overlooked makes the cell unreadable. */
function keysIn(text: string): { keys: string[]; unreadable: string[] } {
  const keys: string[] = [];
  const unreadable: string[] = [];
  let depth = 0;
  for (const [token, name] of text.matchAll(/`([^`]*)`|[()`]/g)) {
    if (token === '(') depth += 1;
    else if (token === ')') depth = Math.max(0, depth - 1);
    else if (name === undefined) unreadable.push('a backtick has no partner');
    else if (depth > 0) unreadable.push(`${token} stands in parentheses`);
    else keys.push(name);
  }
  return { keys, unreadable };
}

function keyProblems(fields: readonly Field[], text: string): string[] {
  const { keys, unreadable } = keysIn(text);
  if (unreadable.length > 0) return unreadable.map((why) => `the Rules cell is unreadable: ${why}`);
  const names = fields.map(({ name }) => name);
  return [
    ...names.filter((name) => !keys.includes(name)).map((name) => `the Rules cell does not list the key \`${name}\``),
    ...keys.filter((key) => !names.includes(key)).map((key) => `the schema does not have the key \`${key}\``),
  ];
}

/** A name and a comma start the sentence of a nested field (docs/api/contracts/README.md); a name alone may start a reason. */
const NESTED = /^`[^`]+`,/;

/** The field named by one sentence of the form in docs/api/contracts/README.md; text after it makes it none. */
function namedIn(sentence: string): string | undefined {
  const [, name, reason = ''] = /^`([^`]+)`, (.+)\.$/.exec(sentence) ?? [];
  return isReason(reason) && !/\.\s/.test(reason) ? name : undefined;
}

function sentenceProblems(sentences: readonly string[], free: readonly string[]): string[] {
  const read = sentences.map((sentence) => ({ sentence, name: namedIn(sentence) }));
  const names = read.flatMap(({ name }) => name ?? []);
  return [
    ...read
      .filter(({ name }) => !name)
      .map(
        ({ sentence }) =>
          `this is not one sentence of the form "${FREE_FORM} \`name\`, <reason>.": ${FREE_FORM} ${sentence}`,
      ),
    ...free
      .filter((name) => !names.includes(name))
      .map((name) => `\`${name}\` is free-form, so the Rules cell must end with "${FREE_FORM} \`${name}\`, <reason>."`),
    ...names
      .filter((name) => !free.includes(name))
      .map((name) => `\`${name}\` has a "${FREE_FORM}" sentence and is no free-form field`),
  ];
}

function rulesProblems(shape: Shape, rules: string): string[] {
  // twice, because an answer that holds a list of itself has a field whose items are that answer again (T0-173)
  const form = contentOf(settled(shape));
  const content = contentOf(settled({ form, nullable: false }));
  const [keys = '', ...sentences] = rules.split(FREE_FORM).map((part) => part.trim());
  if (content.kind === 'unread') return [];
  if ([keys, ...sentences].some((part) => /free[- ]?form\W*:/i.test(part)))
    return [`the Rules cell is unreadable: a reason starts with exactly "${FREE_FORM}"`];
  if (content.kind === 'free') {
    const [reason = '', ...others] = sentences;
    const isNested = NESTED.test(reason);
    const starts = keys === '' && isReason(reason) && !isNested;
    return [
      ...(starts ? [] : [`the field is free-form, so its Rules cell must start with "${FREE_FORM}" and a reason`]),
      ...sentenceProblems(isNested ? sentences : others, []),
    ];
  }
  if (keys === '' && sentences.length > 0 && content.kind !== 'object')
    return [`the Rules cell starts with "${FREE_FORM}" and the field is not free-form`];
  const hasKeys = content.kind === 'object' && !isMoney(content.fields);
  return [...(hasKeys ? keyProblems(content.fields, keys) : []), ...sentenceProblems(sentences, freeFieldsIn(content))];
}

const yesOrNo = (required: boolean) => (required ? 'yes' : 'no');

function typeProblems(shape: Shape, type: string): string[] {
  const written = readNotation(type);
  if (!written) return [`${type} is not a type of docs/api/contracts/README.md, "Field notation"`];
  const notation = notationOf(shape);
  if (!notation || notation === written) return [];
  return [`the type is ${notation} in the schema and ${type} in the contract`];
}

function rowProblems({ required, shape }: Field, row: Row): string[] {
  const isRequired = yesOrNo(required);
  return [
    ...typeProblems(shape, row.type),
    ...(isRequired === row.required
      ? []
      : [`required is ${isRequired} in the schema and ${row.required} in the contract`]),
    ...rulesProblems(shape, row.rules),
  ];
}

function tableProblems(fields: readonly Field[], { rows, unreadable }: Table): string[] {
  const names = rows.map(({ name }) => name);
  const twice = new Set(names.filter((name, index) => names.indexOf(name) !== index));
  return [
    ...unreadable.map((line) => `: this table row is unreadable: ${line}`),
    ...[...twice].map((name) => `, ${name}: the contract lists this field twice`),
    ...fields.flatMap((field) => {
      const row = rows.find(({ name }) => name === field.name);
      const problems = row ? rowProblems(field, row) : ['the contract does not list this field'];
      return problems.map((problem) => `, ${field.name}: ${problem}`);
    }),
    ...names
      .filter((name) => !fields.some((field) => field.name === name))
      .map((name) => `, ${name}: the schema does not have this field`),
  ];
}

type Part = { readonly section: string; readonly fields: readonly Field[] | undefined };
type Report = (section: string, rest: string) => void;

const readingOf = (document: Document, section: string, report: Report): Reading => ({
  schemas: document.components.schemas,
  at: '',
  open: new Map(),
  unknown: (at, keyword) => report(section, `${at ? `, ${at}` : ''}: the comparison cannot read \`${keyword}\` here`),
});

function queryOf(operation: Json, document: Document, report: Report): Part {
  const section = 'Query parameters';
  const reading = readingOf(document, section, report);
  const { parameters = [] } = operation;
  if (!Array.isArray(parameters)) unread(reading, 'parameters');
  const fields = listIn(parameters)
    .map(objectIn)
    .filter((parameter) => parameter.in !== 'path')
    .flatMap((parameter) => {
      const name = String(parameter.name);
      const here = { ...reading, at: name };
      if (parameter.in === 'query')
        return { name, required: parameter.required === true, shape: readSchema(parameter.schema, 'schema', here) };
      unread(here, 'in');
      return [];
    });
  return { section, fields };
}

function bodyOf(section: string, holder: unknown, document: Document, report: Report): Part {
  const reading = readingOf(document, section, report);
  const others = Object.keys(objectIn(holder)).filter((key) => !['description', 'required', 'content'].includes(key));
  if (others.length > 0) {
    unread(reading, ...others);
    return { section, fields: undefined };
  }
  const { content } = objectIn(holder);
  // an answer may have no body, but a request body without content is none (https://spec.openapis.org/oas/v3.1.0)
  if (content === undefined && section === 'Response body') return { section, fields: [] };
  const json = objectIn(content)['application/json'];
  if (!isObject(json) || Object.keys(objectIn(content)).length !== 1) {
    unread(reading, 'content');
    return { section, fields: undefined };
  }
  const { form, nullable } = readSchema(json.schema, 'schema', reading);
  if (form.kind === 'object' && !nullable) return { section, fields: form.fields };
  if (form.kind !== 'unread')
    report(section, ': the schema is not an object with named fields, so no table can describe it');
  return { section, fields: undefined };
}

/** Refusals share one shape, which no table describes (docs/api/contracts/README.md, rule 3). */
const answersOf = (operation: Json) =>
  Object.entries(objectIn(operation.responses)).filter(([status]) => !/^[45]\d\d$/.test(status));

function statusProblems(operation: Json, { success, errors }: Entry): string[] {
  if (Number.isNaN(success))
    return [
      ': the contract has no line of the form "Stage [0] · … · success `200` · …", so its success status is not compared',
    ];
  const statuses = answersOf(operation).map(([status]) => status);
  const mayWait = errors.some((code) => Object.hasOwn(pendingStates, code));
  const others = statuses.filter((status) => status !== String(success) && !(mayWait && status === '202'));
  if (statuses.includes(String(success)) && others.length === 0) return [];
  return [`: the success status is ${statuses.join(' and ')} in the OpenAPI document and ${success} in the contract`];
}

function errorProblems(operation: Json, { errors }: Entry): string[] {
  const codes = operation['x-error-codes'];
  if (!Array.isArray(codes) || !codes.every(isText)) return [': the comparison cannot read `x-error-codes` here'];
  return [
    ...codes
      .filter((code) => !errors.includes(code))
      .map((code) => `: the OpenAPI document lists the error code ${code} and the contract does not`),
    ...errors
      .filter((code) => !codes.includes(code))
      .map((code) => `: the contract lists the error code ${code} and the OpenAPI document does not`),
  ];
}

type Pages = { readonly contracts: readonly (readonly string[])[]; readonly routes: readonly string[] };

function operationProblems(route: string, operation: Json, document: Document, { contracts, routes }: Pages): string[] {
  const id = String(operation.operationId);
  const problems: string[] = [];
  const report: Report = (section, rest) => void problems.push(`${id}, ${section.toLowerCase()}${rest}`);
  const parts = [
    queryOf(operation, document, report),
    operation.requestBody === undefined
      ? { section: 'Request body', fields: [] }
      : bodyOf('Request body', operation.requestBody, document, report),
    ...answersOf(operation).map(([, answer]) => bodyOf('Response body', answer, document, report)),
  ];
  const heading = `\`${route}\`: ${id}`;
  const entry = entryOf(contracts, `### ${heading}`);
  if (!routes.includes(route)) problems.push(`${id}: docs/api/API_SURFACE.md has no row ${route} under "${SURFACE}"`);
  if (!entry) return [...problems, `${id}: docs/api/contracts/ has no entry ${heading}`];
  if (entryCount(contracts, route) > 1)
    problems.push(`${id}: docs/api/contracts/ has more than one entry for ${route}`);
  for (const line of entry.unreadable)
    problems.push(`${id}: docs/api/contracts/: the comparison cannot read the text that starts with: ${line}`);
  for (const { section, fields } of parts)
    if (fields) for (const rest of tableProblems(fields, entry.tableOf(section))) report(section, rest);
  const ofOperation = [...statusProblems(operation, entry), ...errorProblems(operation, entry)];
  return [...problems, ...ofOperation.map((rest) => `${id}${rest}`)];
}

/**
 * One line for each difference between a registered operation and its written contract, which names the operation, the
 * section and the field. A documented route that is not registered is none (founder decision of 2026-12-29, T0-173).
 */
export function contractProblems(document: Document, written: Written): string[] {
  const pages = { contracts: Object.values(written.contracts).map(pageOf), routes: surfaceRoutes(written.surface) };
  const problems = Object.entries(document.paths).flatMap(([path, operations]) =>
    Object.entries(operations).flatMap(([method, operation]) =>
      operationProblems(`${method.toUpperCase()} ${path}`, objectIn(operation), document, pages),
    ),
  );
  // an answer that may wait for a decision has one schema at two statuses (docs/api/contracts/README.md, rule 4)
  return [...new Set(problems)];
}
