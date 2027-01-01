// Which changes of the OpenAPI document break a client (T0-171, gate G-019; docs/api/API_GUIDELINES.md, "Compatible
// evolution only").
//
// It knows the harmless changes and reports every other one, so a change to a keyword it does not know is reported too.
// A schema is compared by what it holds, along every path that leads to it: as a request, where the server reads what an
// old client sends, or as a response, where an old client reads what the server sends. There is no way to approve a
// breaking change here: one needs a media-type version and an ADR.
import { isDeepStrictEqual } from 'node:util';

const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];
const COMPONENT = '#/components/schemas/';

/** Words for people, which change no answer (https://spec.openapis.org/oas/v3.1.0). */
const WORDS = ['title', 'summary', 'description', 'examples', 'deprecated'];

const union = (...lists) => [...new Set(lists.flat())];
const keysOf = (...objects) => union(...objects.map((object) => Object.keys(object ?? {})));

/** A problem for each key that differs and is not in `known`, which the caller compares itself (T0-171, founder decision b). */
function otherKeys(base, head, known, where) {
  const changed = keysOf(base, head).filter((key) => ![...known, ...WORDS].includes(key) && !isDeepStrictEqual(base[key], head[key]));
  return changed.map((key) => `${where}: ${key} changed from ${JSON.stringify(base[key])} to ${JSON.stringify(head[key])}`);
}

/**
 * The schema, with what stands beside a `$ref` (https://spec.openapis.org/oas/v3.1.0#schema-object), and the reference as
 * written: one with other words beside it is another reference, also inside the component it names (T0-171, AC-8).
 */
function resolve(schema, document) {
  if (typeof schema !== 'object') return { schema: schema === false ? { not: {} } : {} };
  const { $ref, ...beside } = schema;
  if ($ref === undefined) return { schema };
  const component = $ref.startsWith(COMPONENT) ? document.components?.schemas?.[$ref.slice(COMPONENT.length)] : undefined;
  if (component === undefined) throw new Error(`the document has no ${$ref}`);
  const target = resolve(component, document);
  return { schema: { ...target.schema, ...beside }, from: JSON.stringify(schema) };
}

function compareSchemas(baseSchema, headSchema, context) {
  const { documents, where, open } = context;
  const base = resolve(baseSchema, documents.base);
  const head = resolve(headSchema, documents.head);
  const pair = base.from && head.from && `${base.from} ${head.from}`;
  if (pair && open.includes(pair)) return [];
  const inner = { ...context, open: pair ? [...open, pair] : open };
  return [
    ...otherKeys(base.schema, head.schema, ['properties', 'required', 'enum', 'items', 'additionalProperties', 'anyOf', 'oneOf', 'allOf'], where),
    ...compareFields(base.schema, head.schema, inner),
    ...compareEnums(base.schema, head.schema, inner),
    ...['items', 'additionalProperties'].flatMap((key) => compareNested(base.schema, head.schema, key, inner)),
    ...['anyOf', 'oneOf', 'allOf'].flatMap((key) => compareAlternatives(base.schema, head.schema, key, inner)),
  ];
}

function compareFields(base, head, context) {
  const { side } = context;
  const [before, after] = [base, head].map(({ properties = {}, required = [] }) => ({ properties, required, names: union(Object.keys(properties), required) }));
  return union(before.names, after.names).flatMap((name) => {
    const where = `${context.where}.${name}`;
    const [was, is] = [before, after].map(({ required }) => required.includes(name));
    if (!after.names.includes(name)) return [`${where}: removed`];
    if (!before.names.includes(name)) return side === 'request' && is ? [`${where}: a new required field`] : [];
    return [
      ...(side === 'request' && !was && is ? [`${where}: is now required`] : []),
      ...(side === 'response' && was && !is ? [`${where}: is no longer always sent`] : []),
      ...compareSchemas(before.properties[name] ?? {}, after.properties[name] ?? {}, { ...context, where }),
    ];
  });
}

/** A client tolerates a value it does not know, but none is ever removed (docs/api/API_GUIDELINES.md). */
function compareEnums(base, head, { where }) {
  if (!base.enum || !head.enum) return otherKeys({ enum: base.enum }, { enum: head.enum }, [], where);
  return base.enum.filter((value) => !head.enum.includes(value)).map((value) => `${where}: the value ${JSON.stringify(value)} was removed`);
}

function compareNested(base, head, key, context) {
  const nested = [base[key], head[key]];
  if (!nested.every((schema) => typeof schema === 'object')) return otherKeys({ [key]: base[key] }, { [key]: head[key] }, [], context.where);
  return compareSchemas(...nested, { ...context, where: `${context.where}${key === 'items' ? '[]' : '{}'}` });
}

function compareAlternatives(base, head, key, context) {
  if (base[key]?.length !== head[key]?.length) return otherKeys({ [key]: base[key] }, { [key]: head[key] }, [], context.where);
  return (base[key] ?? []).flatMap((schema, index) => compareSchemas(schema, head[key][index], context));
}

/** A client may go on sending a media type, so none is removed; only a request may take another one (docs/api/API_GUIDELINES.md). */
function compareContent(base = {}, head = {}, context) {
  const { side, where } = context;
  return keysOf(base, head).flatMap((type) => {
    if (!head[type]) return [`${where}: ${type} was removed`];
    if (!base[type]) return side === 'request' ? [] : [`${where}: ${type} was added`];
    return [...otherKeys(base[type], head[type], ['schema'], where), ...compareSchemas(base[type].schema ?? {}, head[type].schema ?? {}, context)];
  });
}

function compareParameters(base = [], head = [], context) {
  const key = (parameter) => `${parameter.in} ${parameter.name}`;
  return union(base.map(key), head.map(key)).flatMap((name) => {
    const where = `${context.where} ${name}`;
    const [was, is] = [base, head].map((parameters) => parameters.find((parameter) => key(parameter) === name));
    if (!is) return [`${where}: removed`];
    if (!was) return is.required ? [`${where}: a new required parameter`] : [];
    return [
      ...(!was.required && is.required ? [`${where}: is now required`] : []),
      ...otherKeys(was, is, ['required', 'schema'], where),
      ...compareSchemas(was.schema ?? {}, is.schema ?? {}, { ...context, where, side: 'request' }),
    ];
  });
}

function compareRequestBodies(base, head, context) {
  const where = `${context.where} request body`;
  if (!base) return head?.required ? [`${where}: a new required body`] : [];
  if (!head) return [`${where}: removed`];
  return [
    ...(!base.required && head.required ? [`${where}: is now required`] : []),
    ...otherKeys(base, head, ['required', 'content'], where),
    ...compareContent(base.content, head.content, { ...context, where, side: 'request' }),
  ];
}

function compareResponses(base = {}, head = {}, context) {
  return Object.keys(base).flatMap((status) => {
    const where = `${context.where} response ${status}`;
    if (!head[status]) return [`${where}: removed`];
    return [
      ...otherKeys(base[status], head[status], ['content'], where),
      ...compareContent(base[status].content, head[status].content, { ...context, where, side: 'response' }),
    ];
  });
}

function compareOperations(base, head, context) {
  const { where } = context;
  return [
    // a route may gain or lose a code: clients tolerate one they do not know, and G-018 keeps what each means
    ...otherKeys(base, head, ['parameters', 'requestBody', 'responses', 'x-error-codes', 'tags'], where),
    ...compareParameters(base.parameters, head.parameters, context),
    ...compareRequestBodies(base.requestBody, head.requestBody, context),
    ...compareResponses(base.responses, head.responses, context),
  ];
}

function comparePaths(path, base, head = {}, documents) {
  const operations = METHODS.filter((method) => base[method]).flatMap((method) => {
    const where = `${method.toUpperCase()} ${path} (${base[method].operationId})`;
    return head[method] ? compareOperations(base[method], head[method], { documents, where, open: [] }) : [`${where}: removed`];
  });
  return [...otherKeys(base, head, METHODS, path), ...operations];
}

/** One line for each change from `base` to `head` that breaks a client or that the comparer does not know. */
export function breakingChanges(base, head) {
  const documents = { base, head };
  return [
    ...otherKeys(base, head, ['info', 'paths', 'components'], 'the document'),
    ...otherKeys(base.components ?? {}, head.components ?? {}, ['schemas'], 'the components'),
    ...Object.entries(base.paths).flatMap(([path, item]) => comparePaths(path, item, head.paths[path], documents)),
  ];
}
