// Which changes of the OpenAPI document break a client (T0-171, gate G-019; docs/api/API_GUIDELINES.md, "Compatible
// evolution only").
//
// It knows the harmless changes and reports every other one, so a change to a keyword it does not know is reported too.
// A schema is compared by what it holds, along every path that leads to it: as a request, where the server reads what an
// old client sends, or as a response, where an old client reads what the server sends. There is no way to approve a
// breaking change here: one needs a media-type version and an ADR.
//
// More than one place can describe a field: a component, what stands beside the reference to it, the members of allOf, the
// schema around anyOf and oneOf, a pattern, or the schema for other fields. All of them hold. `around` therefore carries the
// other schemas that hold for the same value, and a field with more than one place may not change (T0-171, founder decision).
import { isDeepStrictEqual } from 'node:util';

const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

/** Words for people, which change no answer (https://spec.openapis.org/oas/v3.1.0). */
const WORDS = ['title', 'summary', 'description', 'examples', 'deprecated'];

const union = (...lists) => [...new Set(lists.flat())];
const keysOf = (...objects) => union(...objects.map((object) => Object.keys(object ?? {})));

/** What a `$ref` names in the document (https://www.rfc-editor.org/rfc/rfc6901). */
function lookup($ref, document) {
  const keys = $ref.split('/').slice(1).map((key) => decodeURIComponent(key).replaceAll('~1', '/').replaceAll('~0', '~'));
  const found = /^#(\/|$)/.test($ref) ? keys.reduce((node, key) => node?.[key], document) : undefined;
  if (found === undefined) throw new Error(`the document has no ${$ref}`);
  return found;
}

/** A parameter or a request body, which may be written as a reference (https://spec.openapis.org/oas/v3.1.0#reference-object). */
const held = (part, document) => (part?.$ref ? lookup(part.$ref, document) : part);

/** Everything the references in a value lead to, directly or through one another, by reference (T0-171, AC-8). */
function reached(value, document, found = new Map()) {
  for (const [key, child] of Object.entries(typeof value === 'object' && value ? value : {})) {
    if (key !== '$ref' || typeof child !== 'string') reached(child, document, found);
    else if (!found.has(child)) reached(found.set(child, lookup(child, document)).get(child), document, found);
  }
  return found;
}

/** The keywords whose value is a schema or a list of schemas (https://json-schema.org/draft/2020-12/json-schema-core#section-10). */
const SCHEMAS = ['items', 'prefixItems', 'contains', 'unevaluatedItems', 'additionalProperties', 'unevaluatedProperties', 'propertyNames', 'allOf', 'anyOf', 'oneOf', 'not', 'if', 'then', 'else'];
/** The keywords whose value holds a schema for each name or pattern (https://json-schema.org/draft/2020-12/json-schema-core#section-10). */
const NAMED_SCHEMAS = ['properties', 'patternProperties', 'dependentSchemas'];

/** The schema without the words for people. A field may be called `title`, so a name is never taken for a word (T0-171). */
function withoutWords(schema) {
  if (Array.isArray(schema)) return schema.map(withoutWords);
  if (typeof schema !== 'object' || schema === null) return schema;
  const inside = (key, value) => {
    if (NAMED_SCHEMAS.includes(key)) return Object.fromEntries(Object.entries(value).map(([name, field]) => [name, withoutWords(field)]));
    return SCHEMAS.includes(key) ? withoutWords(value) : value;
  };
  return Object.fromEntries(Object.entries(schema).filter(([key]) => !WORDS.includes(key)).map(([key, value]) => [key, inside(key, value)]));
}

/**
 * A problem for each key that is not in `known`, which the caller compares itself, and that differs or leads to something
 * that differs (T0-171, founder decision b).
 */
function otherKeys(base, head, known, { documents, where }) {
  const [before, after] = [base, head].map(withoutWords);
  return keysOf(before, after).filter((key) => !known.includes(key)).flatMap((key) => {
    if (!isDeepStrictEqual(before[key], after[key])) return [`${where}: ${key} changed from ${JSON.stringify(base[key])} to ${JSON.stringify(head[key])}`];
    const [was, is] = [reached(base[key], documents.base), reached(head[key], documents.head)];
    return [...was.keys()].filter(($ref) => !isDeepStrictEqual(withoutWords(was.get($ref)), withoutWords(is.get($ref)))).map(($ref) => `${where}: ${key} reaches ${$ref}, which changed`);
  });
}

/** A schema may be `true`, which takes anything, or `false`, which takes nothing (https://json-schema.org/draft/2020-12/json-schema-core#section-4.3.2). */
function asObject(schema) {
  if (typeof schema === 'object') return schema;
  return schema ? {} : { not: {} };
}

/**
 * The keywords whose schemas speak of the same value as the schema around them. Those of `not`, `if` and one alternative need
 * not hold for it; they count as places too, which is the safe side (https://json-schema.org/draft/2020-12/json-schema-core#section-10.2).
 */
const IN_PLACE = ['allOf', 'anyOf', 'oneOf', 'if', 'then', 'else', 'not'];
const inPlace = (schema) => [...IN_PLACE.flatMap((key) => schema[key] ?? []), ...Object.values(schema.dependentSchemas ?? {})];

const NOTHING_AROUND = { base: [], head: [] };

/**
 * The context with more schemas around. Each place in the document is kept once, so that a component that holds itself comes
 * to an end; two places that hold the same text stay two, or a word added to one would change their number (T0-171, AC-7).
 */
function within(context, base, head) {
  return { ...context, around: { base: union(context.around.base, base), head: union(context.around.head, head) } };
}

/** What `make` builds from a schema: the same object each time, because `within` tells places apart by identity (T0-171). */
function once(schema, name, make, { built }) {
  const known = built.get(schema) ?? built.set(schema, new Map()).get(schema);
  return known.get(name) ?? known.set(name, make()).get(name);
}

const without = (schema, key, context) => once(schema, key, () => Object.fromEntries(Object.entries(schema).filter(([name]) => name !== key)), context);

/** The schema and every other one it says must hold for the same value, through references (T0-171). */
function holding(schema, document, seen = new Set()) {
  const own = asObject(schema);
  const isNew = own.$ref !== undefined && !seen.has(own.$ref);
  const component = isNew ? holding(lookup(own.$ref, document), document, seen.add(own.$ref)) : [];
  return [own, ...component, ...inPlace(own).flatMap((one) => holding(one, document, seen))];
}

/** What `find` gives for each schema around, in the base and in the head (T0-171). */
const placesAround = ({ around, documents }, find) =>
  ['base', 'head'].map((side) => around[side].flatMap((schema) => holding(schema, documents[side])).flatMap(find));

/** A pattern that cannot be read may match, so that nothing it covers passes for new (T0-171). */
function matches(pattern, name) {
  try {
    return new RegExp(pattern, 'u').test(name);
  } catch {
    return true;
  }
}

const patternsFor = ({ patternProperties = {} }, name) => Object.keys(patternProperties).filter((pattern) => matches(pattern, name)).map((pattern) => patternProperties[pattern]);

/**
 * The schemas for fields without a place of their own. `true` and `{}` are places too: they take any value, so a field that
 * gets a rule there is no new one. Where the keyword is left out or `false`, no field was described (T0-171, founder decision).
 */
const othersIn = ({ additionalProperties, unevaluatedProperties }) => [additionalProperties, unevaluatedProperties].filter(Boolean).map(asObject);

/** What one schema says about a field, apart from what `properties` says (https://json-schema.org/draft/2020-12/json-schema-core#section-10.3.2). */
function unnamedPlaces(schema, name) {
  const patterns = patternsFor(schema, name);
  return patterns.length > 0 || Object.hasOwn(schema.properties ?? {}, name) ? patterns : othersIn(schema);
}

const placesOf = (name) => (schema) => [...(Object.hasOwn(schema.properties ?? {}, name) ? [schema.properties[name]] : []), ...unnamedPlaces(schema, name)];

const itemsOf = ({ items, contains, unevaluatedItems, prefixItems = [] }) => [items, contains, unevaluatedItems, ...prefixItems].filter((schema) => schema !== undefined);

/** A problem when anything about a value with more than one place differs, whichever way (T0-171, founder decision). */
const comparePlaces = (base, head, context) => otherKeys({ 'its places': base.map(withoutWords) }, { 'its places': head.map(withoutWords) }, [], context);

function compareSchemas(baseSchema, headSchema, context) {
  const [base, head] = [baseSchema, headSchema].map(asObject);
  if (base.$ref === undefined && head.$ref === undefined) return compareKeywords(base, head, context);
  const pair = JSON.stringify([base, head, context.around]);
  if (context.open.includes(pair)) return [];
  return compareReferences(base, head, { ...context, open: [...context.open, pair] });
}

/**
 * A component and what stands beside its `$ref` both hold (https://spec.openapis.org/oas/v3.1.0#schema-object), so each is
 * compared with its own counterpart. Where only one document has the reference, the two are put together.
 */
function compareReferences(base, head, context) {
  const { documents, where } = context;
  const [was, is] = [base.$ref, head.$ref];
  const [besideBase, besideHead] = [base, head].map((schema) => without(schema, '$ref', context));
  if (was && is) {
    const [before, after] = [lookup(was, documents.base), lookup(is, documents.head)];
    return [...compareSchemas(before, after, within(context, [besideBase], [besideHead])), ...compareSchemas(besideBase, besideHead, within(context, [before], [after]))];
  }
  const [$ref, beside, document] = was ? [was, besideBase, documents.base] : [is, besideHead, documents.head];
  const component = asObject(lookup($ref, document));
  const twice = Object.keys(beside).filter((key) => key in component && !WORDS.includes(key));
  if (twice.length > 0) return twice.map((key) => `${where}: ${key} stands both in ${$ref} and beside it, in one of the documents only`);
  const whole = once(beside, 'whole', () => ({ ...component, ...beside }), context);
  return was ? compareSchemas(whole, head, context) : compareSchemas(base, whole, context);
}

function compareKeywords(base, head, context) {
  const inner = within(context, inPlace(base), inPlace(head));
  return [
    ...otherKeys(base, head, ['properties', 'required', 'enum', 'items', 'additionalProperties', 'anyOf', 'oneOf', 'allOf'], context),
    ...compareFields(base, head, inner),
    ...compareEnums(base, head, context),
    ...compareItems(base, head, inner),
    ...compareOtherFields(base.additionalProperties, head.additionalProperties, inner),
    ...['anyOf', 'oneOf', 'allOf'].flatMap((key) => compareAlternatives(base, head, key, context)),
  ];
}

function compareFields(base, head, context) {
  const names = union(...[base, head].flatMap(({ properties, required = [] }) => [keysOf(properties), required]));
  return names.flatMap((name) => compareField(name, base, head, { ...context, where: `${context.where}.${name}` }));
}

function compareField(name, base, head, context) {
  const { side, where } = context;
  const [had, has] = [base, head].map(({ properties = {} }) => Object.hasOwn(properties, name));
  if (had && !has) return [`${where}: removed`];
  const [was, is] = [base, head].map(({ required = [] }) => required.includes(name));
  const [baseAround, headAround] = placesAround(context, placesOf(name));
  const [demanded] = placesAround(context, ({ required = [] }) => required.includes(name));
  const places = { base: [...unnamedPlaces(base, name), ...baseAround], head: [...unnamedPlaces(head, name), ...headAround] };
  const isNew = !had && !was && places.base.length === 0 && !demanded.includes(true);
  const required = [
    ...(side === 'request' && !was && is ? [`${where}: ${isNew ? 'a new required field' : 'is now required'}`] : []),
    ...(side === 'response' && was && !is ? [`${where}: is no longer always sent`] : []),
  ];
  if (!has || (isNew && places.head.length === 0)) return required;
  const [before, after] = [base, head].map(({ properties = {} }) => (Object.hasOwn(properties, name) ? [properties[name]] : []));
  if (places.base.length + places.head.length > 0) return [...required, ...comparePlaces([...before, ...places.base], [...after, ...places.head], context)];
  return [...required, ...compareSchemas(before[0] ?? {}, after[0], { ...context, around: NOTHING_AROUND })];
}

/** A client tolerates a value it does not know, but none is ever removed (docs/api/API_GUIDELINES.md). */
function compareEnums(base, head, context) {
  if (!base.enum || !head.enum) return otherKeys({ enum: base.enum }, { enum: head.enum }, [], context);
  return base.enum.filter((value) => !head.enum.includes(value)).map((value) => `${context.where}: the value ${JSON.stringify(value)} was removed`);
}

const areObjects = (...schemas) => schemas.every((schema) => typeof schema === 'object');

/** `contains` speaks of the same items as `items` beside it, so each is a place for the other's fields (T0-171). */
function compareItems(base, head, context) {
  if (!areObjects(base.items, head.items)) return otherKeys({ items: base.items }, { items: head.items }, [], context);
  const [baseAround, headAround] = placesAround(context, itemsOf);
  const [besideBase, besideHead] = [base, head].map((list) => itemsOf({ contains: list.contains }));
  return compareSchemas(base.items, head.items, within({ ...context, where: `${context.where}[]`, around: NOTHING_AROUND }, [...besideBase, ...baseAround], [...besideHead, ...headAround]));
}

/** The fields that have no name in the schema; where another place describes them too, they may not change (T0-171). */
function compareOtherFields(base, head, context) {
  const where = `${context.where}{}`;
  const [baseAround, headAround] = placesAround(context, (schema) => [...Object.values(schema.patternProperties ?? {}), ...othersIn(schema)]);
  if (areObjects(base, head) && baseAround.length + headAround.length > 0) return comparePlaces([base, ...baseAround], [head, ...headAround], { ...context, where });
  if (!areObjects(base, head)) return otherKeys({ additionalProperties: base }, { additionalProperties: head }, [], context);
  return compareSchemas(base, head, { ...context, where, around: NOTHING_AROUND });
}

/** The members of allOf all hold, so they are around each other; only one of the others need hold (T0-171). */
function compareAlternatives(base, head, key, context) {
  if (base[key]?.length !== head[key]?.length) return otherKeys({ [key]: base[key] }, { [key]: head[key] }, [], context);
  const around = (schema, index) => [without(schema, key, context), ...(key === 'allOf' ? schema.allOf.toSpliced(index, 1) : [])];
  return (base[key] ?? []).flatMap((schema, index) => compareSchemas(schema, head[key][index], within(context, around(base, index), around(head, index))));
}

/** A client may go on sending a media type, so none is removed; only a request may take another one (docs/api/API_GUIDELINES.md). */
function compareContent(base = {}, head = {}, context) {
  const { side, where } = context;
  return keysOf(base, head).flatMap((type) => {
    if (!head[type]) return [`${where}: ${type} was removed`];
    if (!base[type]) return side === 'request' ? [] : [`${where}: ${type} was added`];
    return [...otherKeys(base[type], head[type], ['schema'], context), ...compareSchemas(base[type].schema ?? {}, head[type].schema ?? {}, context)];
  });
}

function compareParameters(baseParameters = [], headParameters = [], context) {
  const base = baseParameters.map((parameter) => held(parameter, context.documents.base));
  const head = headParameters.map((parameter) => held(parameter, context.documents.head));
  const key = (parameter) => `${parameter.in} ${parameter.name}`;
  return union(base.map(key), head.map(key)).flatMap((name) => {
    const where = `${context.where} ${name}`;
    const [was, is] = [base, head].map((parameters) => parameters.find((parameter) => key(parameter) === name));
    if (!is) return [`${where}: removed`];
    if (!was) return is.required ? [`${where}: a new required parameter`] : [];
    return [
      ...(!was.required && is.required ? [`${where}: is now required`] : []),
      ...otherKeys(was, is, ['required', 'schema'], { ...context, where }),
      ...compareSchemas(was.schema ?? {}, is.schema ?? {}, { ...context, where, side: 'request' }),
    ];
  });
}

function compareRequestBodies(baseBody, headBody, context) {
  const [base, head] = [held(baseBody, context.documents.base), held(headBody, context.documents.head)];
  const where = `${context.where} request body`;
  if (!base) return head?.required ? [`${where}: a new required body`] : [];
  if (!head) return [`${where}: removed`];
  return [
    ...(!base.required && head.required ? [`${where}: is now required`] : []),
    ...otherKeys(base, head, ['required', 'content'], { ...context, where }),
    ...compareContent(base.content, head.content, { ...context, where, side: 'request' }),
  ];
}

function compareResponses(base = {}, head = {}, context) {
  return Object.keys(base).flatMap((status) => {
    const where = `${context.where} response ${status}`;
    if (!head[status]) return [`${where}: removed`];
    return [
      ...otherKeys(base[status], head[status], ['content'], { ...context, where }),
      ...compareContent(base[status].content, head[status].content, { ...context, where, side: 'response' }),
    ];
  });
}

function compareOperations(base, head, context) {
  return [
    // a route may gain or lose a code: clients tolerate one they do not know, and G-018 keeps what each means
    ...otherKeys(base, head, ['parameters', 'requestBody', 'responses', 'x-error-codes', 'tags'], context),
    ...compareParameters(base.parameters, head.parameters, context),
    ...compareRequestBodies(base.requestBody, head.requestBody, context),
    ...compareResponses(base.responses, head.responses, context),
  ];
}

function comparePaths(path, base, head = {}, documents) {
  const operations = METHODS.filter((method) => base[method]).flatMap((method) => {
    const where = `${method.toUpperCase()} ${path} (${base[method].operationId})`;
    return head[method] ? compareOperations(base[method], head[method], { documents, where, open: [], around: NOTHING_AROUND, built: new WeakMap() }) : [`${where}: removed`];
  });
  return [...otherKeys(base, head, METHODS, { documents, where: path }), ...operations];
}

/** One line for each change from `base` to `head` that breaks a client or that the comparer does not know. */
export function breakingChanges(baseDocument, headDocument) {
  // a caller may use one object in two places; read back from its text, each place has its own (T0-171, see `within`)
  const [base, head] = [baseDocument, headDocument].map((document) => JSON.parse(JSON.stringify(document)));
  const documents = { base, head };
  return [
    ...otherKeys(base, head, ['info', 'paths', 'components'], { documents, where: 'the document' }),
    ...otherKeys(base.components ?? {}, head.components ?? {}, ['schemas'], { documents, where: 'the components' }),
    ...Object.entries(base.paths).flatMap(([path, item]) => comparePaths(path, item, head.paths[path], documents)),
  ];
}
