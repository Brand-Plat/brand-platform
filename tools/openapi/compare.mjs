// Which changes of the OpenAPI document break a client (T0-171, gate G-019; docs/api/API_GUIDELINES.md, "Compatible
// evolution only").
//
// It knows the harmless changes and reports every other one, so a change to a keyword it does not know is reported too.
// A schema is compared by what it holds, along every path that leads to it: as a request, where the server reads what an
// old client sends, or as a response, where an old client reads what the server sends. There is no way to approve a
// breaking change here: one needs a media-type version and an ADR.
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

/**
 * A problem for each key that is not in `known`, which the caller compares itself, and that differs or leads to something
 * that differs (T0-171, founder decision b).
 */
function otherKeys(base, head, known, { documents, where }) {
  return keysOf(base, head).filter((key) => ![...known, ...WORDS].includes(key)).flatMap((key) => {
    if (!isDeepStrictEqual(base[key], head[key])) return [`${where}: ${key} changed from ${JSON.stringify(base[key])} to ${JSON.stringify(head[key])}`];
    const [was, is] = [reached(base[key], documents.base), reached(head[key], documents.head)];
    return [...was.keys()].filter(($ref) => !isDeepStrictEqual(was.get($ref), is.get($ref))).map(($ref) => `${where}: ${key} reaches ${$ref}, which changed`);
  });
}

const asObject = (schema) => (typeof schema === 'object' ? schema : schema ? {} : { not: {} });

function compareSchemas(baseSchema, headSchema, context) {
  const [base, head] = [baseSchema, headSchema].map(asObject);
  if (base.$ref === undefined && head.$ref === undefined) return compareKeywords(base, head, context);
  const pair = JSON.stringify([base, head]);
  if (context.open.includes(pair)) return [];
  return compareReferences(base, head, { ...context, open: [...context.open, pair] });
}

/**
 * A component and what stands beside its `$ref` both hold (https://spec.openapis.org/oas/v3.1.0#schema-object), so each is
 * compared with its own counterpart. Where only one document has the reference, the two are put together.
 */
function compareReferences(base, head, context) {
  const { documents, where } = context;
  const [{ $ref: was, ...besideBase }, { $ref: is, ...besideHead }] = [base, head];
  if (was && is) return [...compareSchemas(lookup(was, documents.base), lookup(is, documents.head), context), ...compareSchemas(besideBase, besideHead, context)];
  const [$ref, beside, document] = was ? [was, besideBase, documents.base] : [is, besideHead, documents.head];
  const component = asObject(lookup($ref, document));
  const twice = Object.keys(beside).filter((key) => key in component && !WORDS.includes(key));
  if (twice.length > 0) return twice.map((key) => `${where}: ${key} stands both in ${$ref} and beside it, in one of the documents only`);
  const whole = { ...component, ...beside };
  return was ? compareSchemas(whole, head, context) : compareSchemas(base, whole, context);
}

function compareKeywords(base, head, context) {
  return [
    ...otherKeys(base, head, ['properties', 'required', 'enum', 'items', 'additionalProperties', 'anyOf', 'oneOf', 'allOf'], context),
    ...compareFields(base, head, context),
    ...compareEnums(base, head, context),
    ...['items', 'additionalProperties'].flatMap((key) => compareNested(base, head, key, context)),
    ...['anyOf', 'oneOf', 'allOf'].flatMap((key) => compareAlternatives(base, head, key, context)),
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
function compareEnums(base, head, context) {
  if (!base.enum || !head.enum) return otherKeys({ enum: base.enum }, { enum: head.enum }, [], context);
  return base.enum.filter((value) => !head.enum.includes(value)).map((value) => `${context.where}: the value ${JSON.stringify(value)} was removed`);
}

function compareNested(base, head, key, context) {
  const nested = [base[key], head[key]];
  if (!nested.every((schema) => typeof schema === 'object')) return otherKeys({ [key]: base[key] }, { [key]: head[key] }, [], context);
  return compareSchemas(...nested, { ...context, where: `${context.where}${key === 'items' ? '[]' : '{}'}` });
}

function compareAlternatives(base, head, key, context) {
  if (base[key]?.length !== head[key]?.length) return otherKeys({ [key]: base[key] }, { [key]: head[key] }, [], context);
  return (base[key] ?? []).flatMap((schema, index) => compareSchemas(schema, head[key][index], context));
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
    return head[method] ? compareOperations(base[method], head[method], { documents, where, open: [] }) : [`${where}: removed`];
  });
  return [...otherKeys(base, head, METHODS, { documents, where: path }), ...operations];
}

/** One line for each change from `base` to `head` that breaks a client or that the comparer does not know. */
export function breakingChanges(base, head) {
  const documents = { base, head };
  return [
    ...otherKeys(base, head, ['info', 'paths', 'components'], { documents, where: 'the document' }),
    ...otherKeys(base.components ?? {}, head.components ?? {}, ['schemas'], { documents, where: 'the components' }),
    ...Object.entries(base.paths).flatMap(([path, item]) => comparePaths(path, item, head.paths[path], documents)),
  ];
}
