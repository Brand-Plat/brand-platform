// G-019 (T0-171): which changes of the OpenAPI document break a client (docs/api/API_GUIDELINES.md, "Compatible
// evolution only"). The pairs of documents are in tests/fixtures/openapi/.
// Run: node --test tests/openapi/compare.test.mjs
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { openApiDocument } from '../../apps/server/src/openapi.ts';
import { named } from '../../packages/contracts/src/fields.ts';
import { operations } from '../../packages/contracts/src/index.ts';
import { breakingChanges } from '../../tools/openapi/compare.mjs';

const FIXTURES = new URL('../fixtures/openapi/', import.meta.url);
const fixture = (name, side) => JSON.parse(readFileSync(new URL(`${name}/${side}.json`, FIXTURES), 'utf8'));

it('each fixture pair is accepted or rejected as its name says', () => {
  const names = readdirSync(FIXTURES).sort();

  const verdicts = names.map((name) => {
    const problems = breakingChanges(fixture(name, 'base'), fixture(name, 'head'));
    return `${problems.length === 0 ? 'accepts' : 'rejects'}-${name.replace(/^(accepts|rejects)-/, '')}`;
  });

  assert.deepEqual(names, ['accepts-compatible-change', 'accepts-new-response-enum-value', 'rejects-changed-type', 'rejects-removed-field', 'rejects-renamed-field']);
  assert.deepEqual(verdicts, names);
});

const unchanged = () => undefined;

const zod = () => import(pathToFileURL(createRequire(new URL('../../apps/server/package.json', import.meta.url)).resolve('zod')).href);

/** The document the server describes when it registers one operation with another body (T0-171, AC-1). */
async function described(operation, body) {
  const route = { operation: { ...operation, auth: { kind: 'internal' }, idempotencyKey: false, body }, handle: async () => undefined };
  return JSON.parse(JSON.stringify(await openApiDocument({ resources: [], modules: () => [{ facade: {}, routes: [route] }] })));
}

function problemsOf(edit, before = unchanged) {
  const [base, head] = [before, edit].map((change) => {
    const document = fixture('accepts-compatible-change', 'base');
    change({ document, schemas: document.components.schemas, paths: document.paths, patch: document.paths['/bags/{bagId}'].patch, list: document.paths['/bags'].get });
    return document;
  });
  return breakingChanges(base, head);
}

const UPDATE = 'PATCH /bags/{bagId} (updateBag)';
const LIST = 'GET /bags (listBags)';

const addField = (schema, name, required) => ({ schemas }) => {
  schemas[schema].properties[name] = { type: 'string' };
  if (required) schemas[schema].required.push(name);
};
const addParameter = (required) => ({ list }) => list.parameters.push({ in: 'query', name: 'sortBy', required, schema: { type: 'string' } });
const json = (type) => ({ 'application/json': { schema: { type } } });
const addBody = (required) => ({ list }) => Object.assign(list, { requestBody: { required, content: json('object') } });
const added = (operationId) => ({ get: { operationId, responses: {} } });

const REJECTED = [
  ['a removed operation', LIST, ({ paths }) => delete paths['/bags']],
  ['a removed method of a path that stays', UPDATE, ({ paths }) => Object.assign(paths, { '/bags/{bagId}': added('getBag') })],
  ['another operation id', LIST, ({ list }) => Object.assign(list, { operationId: 'searchBags' })],
  ['a removed response status', `${UPDATE} response 404`, ({ patch }) => delete patch.responses['404']],
  ['a response without its content', `${UPDATE} response 200`, ({ patch }) => delete patch.responses['200'].content],
  ['a new required request field', `${UPDATE} request body.reason`, addField('BagUpdate', 'reason', true)],
  ['a request field that becomes required', `${UPDATE} request body.note`, ({ schemas }) => schemas.BagUpdate.required.push('note')],
  ['a removed request field', `${UPDATE} request body.note`, ({ schemas }) => delete schemas.BagUpdate.properties.note],
  ['a removed request enum value', `${UPDATE} request body.mode`, ({ schemas }) => schemas.BagUpdate.properties.mode.enum.pop()],
  ['a free request field that becomes a list of values', `${UPDATE} request body.note`, ({ schemas }) => Object.assign(schemas.BagUpdate.properties.note, { enum: ['GIFT'] })],
  ['a response field that becomes optional', `${UPDATE} response 200.status`, ({ schemas }) => Object.assign(schemas.Bag, { required: ['bagId', 'lines'] })],
  ['a removed response enum value', `${LIST} response 200[].status`, ({ schemas }) => schemas.Bag.properties.status.enum.pop()],
  ['another media type for a response', `${UPDATE} response 200`, ({ patch }) => Object.assign(patch.responses['200'].content, { 'text/plain': { schema: { type: 'string' } } })],
  ['a new required parameter', `${LIST} query sortBy`, addParameter(true)],
  ['a removed parameter', `${LIST} query pageSize`, ({ list }) => list.parameters.pop()],
  ['a parameter that becomes required', `${LIST} query pageSize`, ({ list }) => Object.assign(list.parameters[0], { required: true })],
  ['a parameter of another type', `${LIST} query pageSize`, ({ list }) => Object.assign(list.parameters[0], { schema: { type: 'string' } })],
  ['a request body that is no longer taken', `${UPDATE} request body`, ({ patch }) => delete patch.requestBody],
  ['a new required request body', `${LIST} request body`, addBody(true)],
];

const ACCEPTED = [
  ['an added operation', ({ paths }) => Object.assign(paths, { '/looks': added('listLooks') })],
  ['an added method', ({ paths }) => Object.assign(paths['/bags/{bagId}'], added('getBag'))],
  ['an added response status', ({ patch }) => Object.assign(patch.responses, { 409: { description: 'x', content: json('string') } })],
  ['a new optional request field', addField('BagUpdate', 'reason', false)],
  ['a request field that becomes optional', ({ schemas }) => Object.assign(schemas.BagUpdate, { required: [] })],
  ['an added request enum value', ({ schemas }) => schemas.BagUpdate.properties.mode.enum.push('CLEAR')],
  ['a response field that becomes required', ({ schemas }) => schemas.Bag.required.push('note')],
  ['an added response enum value', ({ schemas }) => schemas.Bag.properties.status.enum.push('EXPIRED')],
  ['a new optional response field', addField('Bag', 'reason', false)],
  ['a new optional parameter', addParameter(false)],
  ['a new optional parameter in front of the others', ({ list }) => list.parameters.unshift({ in: 'query', name: 'sortBy', schema: { type: 'string' } })],
  ['a request body that is no longer required', ({ patch }) => Object.assign(patch.requestBody, { required: false })],
  ['a new optional request body', addBody(false)],
  ['another media type for a request', ({ patch }) => Object.assign(patch.requestBody.content, { 'text/plain': { schema: { type: 'string' } } })],
  ['an error code added to a route', ({ list }) => Object.assign(list, { 'x-error-codes': ['STOCK_INSUFFICIENT'] })],
  ['other words', ({ document, patch, schemas }) => {
    document.info = { title: 'Other', version: '2.0.0' };
    patch.responses['200'].description = 'The bag';
    schemas.Bag.description = 'A bag';
  }],
];

describe('the changes of a document', () => {
  for (const [change, where, edit] of REJECTED) {
    it(`rejects ${change}`, () => {
      const problems = problemsOf(edit);

      assert.ok(problems.some((problem) => problem.startsWith(`${where}: `)), `${where} is not in:\n${problems.join('\n')}`);
    });
  }

  for (const [change, edit] of ACCEPTED) {
    it(`accepts ${change}`, () => {
      assert.deepEqual(problemsOf(edit), []);
    });
  }

  it('rejects a request body that becomes required', () => {
    const optional = ({ patch }) => Object.assign(patch.requestBody, { required: false });

    assert.deepEqual(problemsOf(unchanged, optional), [`${UPDATE} request body: is now required`]);
  });

  it('accepts another order of parameters', () => {
    const inOrder = (...names) => ({ list }) => Object.assign(list, { parameters: names.map((name) => ({ in: 'query', name, schema: { type: name === 'pageSize' ? 'integer' : 'string' } })) });

    assert.deepEqual(problemsOf(inOrder('sortBy', 'pageSize'), inOrder('pageSize', 'sortBy')), []);
  });

  it('rejects a new required field inside a parameter', () => {
    const range = (...required) => ({ list }) => {
      list.parameters[0].schema = { type: 'object', properties: Object.fromEntries(required.map((name) => [name, { type: 'string' }])), required };
    };

    assert.deepEqual(problemsOf(range('from', 'to'), range('from')), [`${LIST} query pageSize.to: a new required field`]);
  });
});

describe('a keyword the comparer does not know', () => {
  const noteAs = ({ schemas }, schema) => Object.assign(schemas.Bag.properties, { note: schema }).note;
  const PLACES = [
    ['in a component', ({ schemas }) => schemas.BagUpdate],
    ['nested in a field behind a reference', ({ schemas }) => schemas.BagLine.properties.quantity],
    ...['anyOf', 'oneOf', 'allOf'].flatMap((key) =>
      [0, 1].map((index) => [`in ${key}[${index}]`, (parts) => noteAs(parts, { [key]: [{ type: 'string' }, { type: 'null' }] })[key][index]]),
    ),
    ['in the values of a map', (parts) => noteAs(parts, { type: 'object', additionalProperties: { type: 'string' } }).additionalProperties],
    ['beside a reference', ({ schemas }) => schemas.Bag.properties.lines.items],
    ['beside a reference of a component to itself', ({ schemas }) => {
      schemas.BagLine.properties.parts = { type: 'array', items: { $ref: '#/components/schemas/BagLine' } };
      return schemas.BagLine.properties.parts.items;
    }],
    ['in a component with the same keyword beside its reference', ({ schemas }) => {
      schemas.Bag.properties.lines.items.madeUpKeyword = 0;
      return schemas.BagLine;
    }],
    ['of an operation', ({ list }) => list],
    ['of a parameter', ({ list }) => list.parameters[0]],
    ['of a path', ({ paths }) => paths['/bags']],
    ['of a request body', ({ patch }) => patch.requestBody],
    ['of a response', ({ patch }) => patch.responses['200']],
    ['of a media type', ({ patch }) => patch.responses['200'].content['application/json']],
    ['of the components', ({ document }) => document.components],
    ['of the document', ({ document }) => document],
  ];
  const withKeyword = (place, value) => (parts) => Object.assign(place(parts), value === undefined ? {} : { madeUpKeyword: value });

  for (const [where, place] of PLACES) {
    it(`rejects a change to a keyword it does not know, ${where}`, () => {
      const changes = { added: [undefined, 1], removed: [1, undefined], changed: [1, 2] };

      const rejected = Object.keys(changes).filter((change) => {
        const [before, after] = changes[change];
        const problems = problemsOf(withKeyword(place, after), withKeyword(place, before));
        return problems.length > 0 && problems.every((problem) => problem.includes('madeUpKeyword'));
      });

      assert.deepEqual(rejected, ['added', 'removed', 'changed']);
    });

    it(`accepts an unknown keyword that did not change, ${where}`, () => {
      assert.deepEqual(problemsOf(withKeyword(place, { a: [1] }), withKeyword(place, { a: [1] })), []);
    });
  }

  it('rejects another number of alternatives', () => {
    const alternatives = (...types) => (parts) => noteAs(parts, { anyOf: types.map((type) => ({ type })) });

    assert.match(problemsOf(alternatives('string'), alternatives('string', 'null')).join(), /\.note: anyOf/);
  });

  it('rejects a map that becomes closed', () => {
    const map = (values) => (parts) => noteAs(parts, { type: 'object', additionalProperties: values });

    assert.match(problemsOf(map(false), map({ type: 'string' })).join(), /\.note: additionalProperties/);
  });
});

describe('a component that only a keyword the comparer does not know reaches', () => {
  const HELD = { $ref: '#/components/schemas/Held' };
  const noteWith = (beside) => ({ schemas }) => Object.assign(schemas.Bag.properties, { note: beside });
  const HOLDERS = [
    ...Object.entries({ prefixItems: [HELD], propertyNames: HELD, patternProperties: { '^a': HELD }, not: HELD, madeUpKeyword: { deep: [HELD] } })
      .map(([keyword, value]) => [keyword, noteWith({ [keyword]: value })]),
    ['headers', ({ patch }) => Object.assign(patch.responses['200'], { headers: { 'X-Held': { schema: HELD } } })],
    ['encoding', ({ patch }) => Object.assign(patch.requestBody.content['application/json'], { encoding: { note: { headers: { 'X-Held': { schema: HELD } } } } })],
    ['content', ({ list }) => Object.assign(list.parameters[0], { content: { 'application/json': { schema: HELD } } })],
    ['parameters', ({ paths }) => Object.assign(paths['/bags'], { parameters: [{ in: 'query', name: 'held', schema: HELD }] })],
    ['callbacks', ({ list }) => Object.assign(list, { callbacks: { onHeld: { '/held': { post: { requestBody: { content: { 'application/json': { schema: HELD } } } } } } } })],
  ];
  // `Inner` is two references away and refers back, so the walk must go on and must end (T0-171, AC-8)
  const holding = (hold, type) => (parts) => {
    parts.schemas.Held = { type: 'object', properties: { inner: { $ref: '#/components/schemas/Inner' } } };
    parts.schemas.Inner = { type: 'object', properties: { size: { type }, held: HELD } };
    hold(parts);
  };

  for (const [keyword, hold] of HOLDERS) {
    it(`is compared through ${keyword}`, () => {
      const problems = problemsOf(holding(hold, 'integer'), holding(hold, 'string'));

      const reasons = new Set(problems.map((problem) => problem.split(': ')[1]));
      assert.deepEqual([...reasons], [`${keyword} reaches #/components/schemas/Inner, which changed`]);
    });

    it(`is no change through ${keyword} when it is the same`, () => {
      assert.deepEqual(problemsOf(holding(hold, 'string'), holding(hold, 'string')), []);
    });
  }

  it('is compared in the tuples and maps that the server describes', async () => {
    const { z } = await zod();
    const key = named('TestHeldKey', z.string().min(1));
    const body = z.strictObject({ pair: z.tuple([key], z.string()), map: z.record(key, z.string()) });
    const base = await described(operations.setPrice, body);
    const head = structuredClone(base);
    head.components.schemas.TestHeldKeyInput.minLength = 2;

    const keywords = breakingChanges(base, head).map((problem) => /\.(pair|map): (\w+) reaches/.exec(problem)?.slice(1).join(' '));

    assert.deepEqual(keywords.sort(), ['map propertyNames', 'pair prefixItems']);
    assert.deepEqual(breakingChanges(base, base), []);
  });
});

describe('what stands beside a reference', () => {
  const update = ({ patch }) => patch.requestBody.content['application/json'].schema;
  const beside = (keywords, edit = unchanged) => (parts) => {
    Object.assign(update(parts), keywords);
    edit(parts);
  };

  it('does not hide a field of the component that becomes required', () => {
    const problems = problemsOf(beside({ required: [] }, ({ schemas }) => schemas.BagUpdate.required.push('note')), beside({ required: [] }));

    assert.deepEqual(problems, [`${UPDATE} request body.note: is now required`]);
  });

  it('does not hide a value that the component no longer takes', () => {
    const problems = problemsOf(beside({ properties: {} }, ({ schemas }) => schemas.BagUpdate.properties.mode.enum.pop()), beside({ properties: {} }));

    assert.deepEqual(problems, [`${UPDATE} request body.mode: the value "REPLACE" was removed`]);
  });

  it('is compared itself', () => {
    assert.deepEqual(problemsOf(beside({ required: ['mode'] }), beside({ required: [] })), [`${UPDATE} request body.mode: is now required`]);
  });
});

// The rule is the founder's (T0-171, AC-8): a field is new only when nothing else that holds for the same object describes
// it, and a field that more than one place describes may not change at all.
describe('a field that more than one place describes', () => {
  const REF = { $ref: '#/components/schemas/BagUpdate' };
  const STRING = { type: 'string' };
  const size = (schema) => ({ properties: { size: schema } });
  const request = (schema, components = {}) => ({ schemas, patch }) => {
    for (const [name, change] of Object.entries(components)) schemas[name] = change(schemas[name]);
    patch.requestBody.content['application/json'].schema = schema;
  };
  const response = (schema) => ({ patch }) => Object.assign(patch.responses['200'].content['application/json'], { schema });
  const gaining = (fields) => ({ BagUpdate: (schema) => ({ ...schema, properties: { ...schema.properties, ...fields } }) });
  const money = (properties) => ({ Money: () => ({ type: 'object', properties }), ...gaining({ price: { $ref: '#/components/schemas/Money' } }) });
  const AMOUNT = { amountMinor: { type: 'integer' } };
  const birr = { properties: { amountMinor: { multipleOf: 100 } } };
  const loop = (fields) => ({ Loop: () => ({ type: 'array', items: { $ref: '#/components/schemas/Loop' }, properties: fields }) });
  const LOOP = { $ref: '#/components/schemas/Loop' };
  const OPEN = { type: 'object', additionalProperties: {} };
  const FREE = { $ref: '#/components/schemas/Free' };

  const REFUSED = [
    ['a number rule beside the reference', 'quantity', request(REF), request({ ...REF, properties: { quantity: { multipleOf: 100 } } })],
    ['a narrower enum beside the reference', 'mode', request(REF), request({ ...REF, properties: { mode: { type: 'string', enum: ['ADD'] } } })],
    ['a false schema beside the reference', 'note', request(REF), request({ ...REF, properties: { note: false } })],
    ['a rule for a nested field beside its reference', 'price.amountMinor', request(REF, money(AMOUNT)), request(REF, { ...money(AMOUNT), ...gaining({ price: { $ref: '#/components/schemas/Money', ...birr } }) })],
    ['a rule for a nested field beside the outer reference', 'price', request(REF, money(AMOUNT)), request({ ...REF, properties: { price: birr } }, money(AMOUNT))],
    ['a rule beside a reference to a reference', 'quantity', request({ $ref: '#/components/schemas/Alias' }, { Alias: () => REF }), request({ $ref: '#/components/schemas/Alias', properties: { quantity: { multipleOf: 100 } } }, { Alias: () => REF })],
    ['the component gains what stands beside the reference', 'size', request({ ...REF, ...size(STRING) }), request({ ...REF, ...size(STRING) }, gaining({ size: { type: 'integer' } }))],
    ['the component gains what only stands as required beside the reference', 'size', request({ ...REF, required: ['size'] }), request({ ...REF, required: ['size'] }, gaining({ size: STRING }))],
    ['a member of allOf gains what another describes', 'quantity', request({ allOf: [REF, {}] }), request({ allOf: [REF, { properties: { quantity: { multipleOf: 100 } } }] })],
    ['a component in allOf gains what another component there describes', 'quantity', request({ allOf: [REF, FREE] }, { Free: () => ({}) }), request({ allOf: [REF, FREE] }, { Free: () => ({ properties: { quantity: { multipleOf: 100 } } }) })],
    ['a member of allOf gains what a later one describes', 'size', request({ allOf: [{}, size(STRING)] }), request({ allOf: [size({ maxLength: 3 }), size(STRING)] })],
    ...['allOf', 'anyOf', 'oneOf'].flatMap((key) => [
      [`${key} gains what the schema around it describes`, 'size', request({ ...size(STRING), [key]: [{}, {}] }), request({ ...size(STRING), [key]: [{}, size({ maxLength: 3 })] })],
      [`the schema around ${key} gains what it describes`, 'size', request({ properties: {}, [key]: [{}, size(STRING)] }), request({ ...size({ maxLength: 3 }), [key]: [{}, size(STRING)] })],
      [`${key} gains what stands beside the reference to it`, 'size', request({ $ref: '#/components/schemas/Any', ...size(STRING) }, { Any: () => ({ [key]: [{}] }) }), request({ $ref: '#/components/schemas/Any', ...size(STRING) }, { Any: () => ({ [key]: [size({ maxLength: 3 })] }) })],
    ]),
    ...['allOf', 'anyOf', 'oneOf'].map((key) => [`the schema gains what ${key} only requires`, 'size', request({ properties: {}, [key]: [{ required: ['size'] }] }), request({ ...size(STRING), [key]: [{ required: ['size'] }] })]),
    ['oneOf gains what anyOf beside it describes', 'size', request({ anyOf: [size(STRING)], oneOf: [{}] }), request({ anyOf: [size(STRING)], oneOf: [size({ maxLength: 3 })] })],
    ...['if', 'then', 'else', 'not'].map((key) => [`the schema gains what ${key} describes`, 'size', request({ properties: {}, [key]: size(STRING) }), request({ ...size({ maxLength: 3 }), [key]: size(STRING) })]),
    ['the schema gains what dependentSchemas describes', 'size', request({ properties: {}, dependentSchemas: { note: size(STRING) } }), request({ ...size({ maxLength: 3 }), dependentSchemas: { note: size(STRING) } })],
    ...Object.entries({ patternProperties: { '^si': STRING }, additionalProperties: STRING, unevaluatedProperties: STRING }).flatMap(([key, value]) => [
      [`a new field that ${key} covers`, 'size', request({ [key]: value }), request({ [key]: value, ...size({ type: 'integer' }) })],
      [`a new field beside the reference that ${key} of the component covers`, 'size', request({ $ref: '#/components/schemas/Map' }, { Map: () => ({ [key]: value }) }), request({ $ref: '#/components/schemas/Map', ...size({ type: 'integer' }) }, { Map: () => ({ [key]: value }) })],
    ]),
    ...['additionalProperties', 'unevaluatedProperties'].flatMap((key) =>
      [true, {}, { description: 'any' }, { title: 'any' }, { examples: ['x'] }, { deprecated: true }].map((rest) => [`a new field where ${key} takes anything: ${JSON.stringify(rest)}`, 'size', request({ [key]: rest }), request({ [key]: rest, ...size(STRING) })]),
    ),
    ['a new field in a component that takes anything', 'size', request(FREE, { Free: () => OPEN }), request(FREE, { Free: () => ({ ...OPEN, ...size(STRING) }) })],
    ['a new field beside the reference to a component that takes anything', 'size', request(FREE, { Free: () => OPEN }), request({ ...FREE, ...size(STRING) }, { Free: () => OPEN })],
    ['a new field in a nested object that takes anything', 'scope.size', request({ properties: { scope: OPEN } }), request({ properties: { scope: { ...OPEN, ...size(STRING) } } })],
    ...['allOf', 'anyOf', 'oneOf'].map((key) => [`a new field of ${key} where the schema around it takes anything`, 'size', request({ ...OPEN, [key]: [{}] }), request({ ...OPEN, [key]: [size(STRING)] })]),
    ...Object.entries({ type: 'string', enum: ['S'], maxLength: 3, multipleOf: 2, not: {}, $ref: '#/components/schemas/BagLine' }).map(([keyword, value]) => [`a new field with ${keyword} where anything was taken`, 'size', request(OPEN), request({ ...OPEN, ...size({ [keyword]: value }) })]),
    ['a field that a pattern describes too', 'size', request({ patternProperties: { '^si': {} }, ...size({ properties: {} }) }), request({ patternProperties: { '^si': {} }, ...size({ properties: { deep: STRING } }) })],
    ['a field under a pattern that cannot be read', 'size', request({ patternProperties: { '(': STRING } }), request({ patternProperties: { '(': STRING }, ...size({ maxLength: 3 }) })],
    ['the values of two maps', '{}', request({ allOf: [{ additionalProperties: { properties: {} } }, { additionalProperties: size(STRING) }] }), request({ allOf: [{ additionalProperties: size({ maxLength: 3 }) }, { additionalProperties: size(STRING) }] })],
    ['the values of a map and of a pattern', '{}', request({ allOf: [{ additionalProperties: { properties: {} } }, { patternProperties: { '^a': size(STRING) } }] }), request({ allOf: [{ additionalProperties: size({ maxLength: 3 }) }, { patternProperties: { '^a': size(STRING) } }] })],
    ...['items', 'contains', 'unevaluatedItems'].map((key) => [`a field of a list that ${key} elsewhere describes`, 'size', request({ allOf: [{ items: {} }, { [key]: size(STRING) }] }), request({ allOf: [{ items: size({ maxLength: 3 }) }, { [key]: size(STRING) }] })]),
    ['a field of a list that contains beside items describes', 'size', request({ items: {}, contains: size(STRING) }), request({ items: size({ maxLength: 3 }), contains: size(STRING) })],
    ['a field of a list that contains beside items describes through a reference', 'size', request({ items: {}, contains: FREE }, { Free: () => size(STRING) }), request({ items: size({ maxLength: 3 }), contains: FREE }, { Free: () => size(STRING) })],
    ['a field that the schema only requires', 'size', request({ properties: {}, required: ['size'] }), request({ ...size({ maxLength: 3 }), required: ['size'] })],
    ...Object.entries({ patternProperties: { '^si': STRING }, additionalProperties: STRING }).flatMap(([key, value]) =>
      ['allOf', 'anyOf', 'oneOf'].map((list) => [`a new field of ${list} that ${key} around it covers`, 'size', request({ [key]: value, [list]: [{}] }), request({ [key]: value, [list]: [size({ maxLength: 3 })] })]),
    ),
    ['a field of a list that prefixItems elsewhere describes', 'size', request({ allOf: [{ items: {} }, { prefixItems: [{}, size(STRING)] }] }), request({ allOf: [{ items: size({ maxLength: 3 }) }, { prefixItems: [{}, size(STRING)] }] })],
    ['a nested field that two places already describe', 'price', request({ ...REF, properties: { price: birr } }, money(AMOUNT)), request({ ...REF, properties: { price: birr } }, money({ ...AMOUNT, currency: STRING }))],
    ['a field new in two places at once', 'size', request(REF), request({ ...REF, ...size(STRING) }, gaining({ size: { maxLength: 3 } }))],
    ['a field of a component that holds itself, described one level down', 'size', request({ allOf: [LOOP, { items: size(STRING) }] }, loop({})), request({ allOf: [LOOP, { items: size(STRING) }] }, loop({ size: { maxLength: 3 } }))],
    ['a field of a component that holds itself, only required one level down', 'size', request({ allOf: [LOOP, { items: { required: ['size'] } }] }, loop({})), request({ allOf: [LOOP, { items: { required: ['size'] } }] }, loop({ size: STRING }))],
    ['a field of a response', 'note', response({ $ref: '#/components/schemas/Bag' }), response({ $ref: '#/components/schemas/Bag', properties: { note: { type: 'null' } } })],
  ];

  for (const [change, field, before, after] of REFUSED) {
    it(`is refused: ${change}`, () => {
      const problems = problemsOf(after, before);

      assert.ok(problems.some((problem) => problem.split(': ')[0].includes(field)), `no problem names ${field}:\n${problems.join('\n')}`);
    });

    it(`is no change when it is the same: ${change}`, () => {
      assert.deepEqual([problemsOf(before, before), problemsOf(after, after)], [[], []]);
    });
  }

  it('is still reported when it is removed or becomes required', () => {
    const both = (beside, required = []) => request({ ...REF, properties: beside, required }, gaining({ size: STRING }));

    assert.deepEqual(problemsOf(both({}), both({ size: { maxLength: 3 } })).filter((problem) => problem.includes('removed')), [`${UPDATE} request body.size: removed`]);
    assert.deepEqual(problemsOf(both({ size: { maxLength: 3 } }, ['size']), both({ size: { maxLength: 3 } })), [`${UPDATE} request body.size: is now required`]);
  });

  const DEFAULT = { default: { quantity: 1 } };
  const words = (text) => ({ type: 'string', title: text, description: text });
  const inTwo = (text) => request({ ...REF, properties: { price: { ...birr, description: text, properties: { amountMinor: { multipleOf: 100, title: text } } } } }, money({ amountMinor: { type: 'integer', description: text } }));
  const STAYS_ACCEPTED = [
    ['a new optional field of the component', request(REF), request(REF, gaining({ size: STRING }))],
    ['a new optional field beside the reference', request({ ...REF, properties: {} }), request({ ...REF, ...size(STRING) })],
    ['a new optional field of a member of allOf', request({ allOf: [REF, { properties: {} }] }), request({ allOf: [REF, size(STRING)] })],
    ['a new optional field of the component with a default beside the reference', request({ ...REF, ...DEFAULT }), request({ ...REF, ...DEFAULT }, gaining({ size: STRING }))],
    ['a new optional field beside the reference with a default there', request({ ...REF, ...DEFAULT }), request({ ...REF, ...DEFAULT, ...size(STRING) })],
    ...['anyOf', 'oneOf'].map((key) => [`a new optional field that only another alternative of ${key} describes`, request({ [key]: [{}, size({ type: 'integer' })] }), request({ [key]: [size(STRING), size({ type: 'integer' })] })]),
    ['a new optional field that no pattern covers', request({ patternProperties: { '^x': STRING } }), request({ patternProperties: { '^x': STRING }, ...size({ type: 'integer' }) })],
    ['a new optional field of a closed object', request({ additionalProperties: false }), request({ additionalProperties: false, ...size(STRING) })],
    ['a new field that takes anything, where anything was taken', request({ additionalProperties: true }), request({ additionalProperties: true, ...size({ description: 'any' }) })],
    ['another description of what takes anything', request({ allOf: [{ additionalProperties: { description: 'a' } }, OPEN] }), request({ allOf: [{ additionalProperties: { description: 'b' } }, OPEN] })],
    ['a request field that becomes optional beside the reference', request({ ...REF, required: ['note'] }), request({ ...REF, required: [] })],
    ['another description', request(REF, gaining({ size: words('a') })), request(REF, gaining({ size: words('b') }))],
    ['another description in each of two places', inTwo('a'), inTwo('b')],
    ...['prefixItems', 'not', 'if', 'then', 'else', 'contains', 'unevaluatedItems', 'unevaluatedProperties', 'propertyNames'].map((key) => [`another description under ${key}`, ...['a', 'b'].map((text) => request({ [key]: key === 'prefixItems' ? [words(text)] : words(text) }))]),
    ...['patternProperties', 'dependentSchemas'].map((key) => [`another description under a name of ${key}`, ...['a', 'b'].map((text) => request({ [key]: { title: words(text) } }))]),
    ['another description in a component under prefixItems', ...['a', 'b'].map((text) => request({ prefixItems: [FREE] }, { Free: () => ({ not: words(text) }) }))],
    ['a new optional field of a list whose items contains does not describe', request({ items: {}, contains: { properties: {} } }), request({ items: size(STRING), contains: { properties: {} } })],
  ];

  for (const [change, before, after] of STAYS_ACCEPTED) {
    it(`stays accepted: ${change}`, () => {
      assert.deepEqual(problemsOf(after, before), []);
    });
  }

  // two places may hold the same text, and they stay two when one of them gains something else (T0-171, AC-7)
  const TWINS = [
    ...['allOf', 'anyOf', 'oneOf'].map((key) => [`two members of ${key}`, (one, other) => request({ ...size({ minLength: 2 }), [key]: [one, other] })]),
    ['what stands beside two references', (one, other) => request({ $ref: '#/components/schemas/Alias', ...one }, { Alias: () => ({ ...REF, ...other }), ...gaining({ size: { minLength: 2 } }) })],
    ['two schemas around the members of allOf', (one, other) => request({ ...one, allOf: [{ ...other, allOf: [size({ minLength: 2 })] }] })],
    ['the lists in two members of allOf', (one, other) => request({ allOf: [{ items: size({ minLength: 2 }) }, { items: one }, { items: other }] })],
  ];
  const twin = (rule, beside = {}) => ({ description: 'Fit', properties: { size: rule, ...beside } });

  for (const [where, twins] of TWINS) {
    const before = twins(twin(STRING), twin(STRING));

    it(`may gain a description or another field next to it, in ${where}`, () => {
      const changes = [twin(STRING), { ...twin(STRING), description: 'Label' }, twin(STRING, { extra: STRING })];

      assert.deepEqual(changes.flatMap((changed) => [...problemsOf(twins(twin(STRING), changed), before), ...problemsOf(twins(changed, twin(STRING)), before)]), []);
    });

    it(`is refused when one of the same two changes, in ${where}`, () => {
      const narrower = twin({ type: 'string', maxLength: 3 });

      assert.match(problemsOf(twins(twin(STRING), narrower), before).join(), /size: its places changed/);
      assert.match(problemsOf(twins(narrower, twin(STRING)), before).join(), /size: its places changed/);
    });
  }

  it('has as many places when a caller uses one object for two of them', () => {
    const shared = twin(STRING);
    const twins = (one, other) => request({ ...size({ minLength: 2 }), allOf: [one, other] });

    assert.deepEqual(problemsOf(twins(twin(STRING), twin(STRING)), twins(shared, shared)), []);
  });

  it('is compared to the end when a member of allOf leads back to it at another depth', () => {
    const OWN = { $ref: '#/components/schemas/Own' };
    const own = (schema) => request(schema, { Own: () => ({ allOf: [{ allOf: [OWN] }], ...size(STRING) }) });

    assert.deepEqual(problemsOf(own(OWN), own(OWN)), []);
    assert.match(problemsOf(own({ allOf: [OWN] }), own(OWN)).join(), /request body\.size: removed/);
  });

  it('is compared place by place in the intersections the server describes', async () => {
    const { z } = await zod();
    const common = (description, size = z.string(), extra = {}) => z.object({ size, ...extra }).describe(description);
    const body = (changed) => described(operations.setPrice, z.strictObject({ bag: z.intersection(z.intersection(common('Fit'), changed), z.object({ size: z.string().min(2) })) }));
    const base = await body(common('Fit'));

    const harmless = [common('Fit'), common('Label'), common('Fit', z.string(), { extra: z.string().optional() })];
    for (const changed of harmless) assert.deepEqual(breakingChanges(base, await body(changed)), []);
    assert.match(breakingChanges(base, await body(common('Fit', z.string().max(3)))).join(), /request body\.bag\.size: its places changed/);
  });

  it('is refused in the free-form scope of a role, where the server took any value', async () => {
    const { z } = await zod();
    const { body } = operations.setStaffRoles;
    const narrowed = z.object({ warehouseId: z.string().optional() }).catchall(z.unknown()).meta({ propertyNames: { type: 'string' } });
    const assignments = z.array(body.shape.assignments.element.extend({ scope: narrowed.optional() }));
    const [base, head] = [await described(operations.setStaffRoles, body), await described(operations.setStaffRoles, named('TestNarrowScope', body.extend({ assignments })))];

    const places = breakingChanges(base, head).map((problem) => problem.split(': ')[0]);

    assert.deepEqual(places, ['PUT /staff-users/{staffId}/roles (setStaffRoles) request body.assignments[].scope.warehouseId']);
    assert.deepEqual(breakingChanges(head, head), []);
  });

  it('is compared to the end when a component is a member of its own allOf', () => {
    const own = (rule) => request({ $ref: '#/components/schemas/Own', ...size(STRING) }, { Own: () => ({ allOf: [{ $ref: '#/components/schemas/Own' }], ...size(rule) }) });

    assert.deepEqual(problemsOf(own({ maxLength: 3 }), own({ maxLength: 3 })), []);
    assert.match(problemsOf(own({ maxLength: 4 }), own({ maxLength: 3 })).join(), /request body\.size: its places changed/);
  });

  it('may be called title or description, which are then no words', () => {
    const priceWithTitle = (rule) => request({ ...REF, properties: { price: { properties: { title: rule } } } }, money({ title: STRING }));

    assert.match(problemsOf(priceWithTitle({ maxLength: 3 }), priceWithTitle({ maxLength: 4 })).join(), /request body\.price: its places changed/);
  });

  it('is refused in the document the server describes, for a price that must be whole birr', async () => {
    const { price } = operations.setPrice.body.shape;
    const whole = named('TestWholeBirr', operations.setPrice.body.extend({ price: price.meta({ properties: { amountMinor: { type: 'integer', multipleOf: 100 } } }) }));

    const problems = breakingChanges(await described(operations.setPrice, operations.setPrice.body), await described(operations.setPrice, whole));

    assert.ok(problems.some((problem) => /request body\.price\.amountMinor: .*multipleOf/.test(problem)), problems.join('\n'));
  });
});

describe('a schema that gets a name', () => {
  const inline = (schema) => ({ schemas }) => Object.assign(schemas.Bag.properties, { note: schema });
  const withName = (component, beside = {}) => ({ schemas }) => {
    schemas.Note = component;
    schemas.Bag.properties.note = { $ref: '#/components/schemas/Note', ...beside };
  };

  it('is no change when it holds the same', () => {
    assert.deepEqual(problemsOf(withName({ type: 'string' }, { default: 'x' }), inline({ type: 'string', default: 'x' })), []);
    assert.deepEqual(problemsOf(inline({ type: 'string', default: 'x' }), withName({ type: 'string' }, { default: 'x' })), []);
  });

  it('is compared by what it holds', () => {
    assert.match(problemsOf(withName({ type: 'integer' }), inline({ type: 'string' })).join(), /\.note: type changed/);
  });

  it('is refused when its component and its reference both have a keyword', () => {
    const problems = problemsOf(withName({ type: 'string', maxLength: 5 }, { maxLength: 9 }), inline({ type: 'string', maxLength: 9 }));

    assert.match(problems.join(), /\.note: maxLength stands both in #\/components\/schemas\/Note and beside it/);
  });

  it('is compared by what it held when it loses the name', () => {
    assert.deepEqual(problemsOf(inline({ type: 'integer' }), withName({ type: 'string' })), [
      `${LIST} response 200[].note: type changed from "string" to "integer"`,
      `${UPDATE} response 200.note: type changed from "string" to "integer"`,
    ]);
  });

  it('may not lose a field together with the name', () => {
    const inlined = ({ schemas }) => {
      const { lineId } = schemas.BagLine.properties;
      schemas.Bag.properties.lines.items = { ...schemas.BagLine, properties: { lineId }, required: ['lineId'] };
    };

    assert.deepEqual(problemsOf(inlined), [`${LIST} response 200[].lines[].quantity: removed`, `${UPDATE} response 200.lines[].quantity: removed`]);
  });

  it('is refused when it loses the name and both had a keyword', () => {
    const problems = problemsOf(inline({ type: 'string', maxLength: 9 }), withName({ type: 'string', maxLength: 5 }, { maxLength: 9 }));

    assert.match(problems.join(), /\.note: maxLength stands both in #\/components\/schemas\/Note and beside it/);
  });

  it('is compared to the end when it holds itself at another depth', () => {
    const loop = ({ schemas }) => {
      schemas.Loop = { properties: { next: { properties: { next: { $ref: '#/components/schemas/Loop' } } } } };
    };
    const even = (parts) => {
      loop(parts);
      inline({ $ref: '#/components/schemas/Loop' })(parts);
    };
    const odd = (parts) => {
      loop(parts);
      inline({ properties: { next: { $ref: '#/components/schemas/Loop' } } })(parts);
    };

    assert.deepEqual(problemsOf(odd, even), []);
  });
});

it('a parameter that is a reference is compared by what it holds', () => {
  const shared = (required) => ({ document, list }) => {
    document.components.parameters = { PageSize: { in: 'query', name: 'pageSize', required: false, schema: { type: 'integer' } }, SortBy: { in: 'query', name: 'sortBy', required, schema: { type: 'string' } } };
    list.parameters = ['PageSize', 'SortBy'].map((name) => ({ $ref: `#/components/parameters/${name}` }));
  };
  const shorter = (parts) => {
    shared(true)(parts);
    parts.list.parameters.pop();
  };

  assert.deepEqual(problemsOf(shared(true), shorter), [`${LIST} query sortBy: a new required parameter`]);
  assert.deepEqual(problemsOf(shared(true), shared(true)), []);
});

it('a new request body that is a reference is compared by what it holds', () => {
  const shared = (required) => ({ document, list }) => {
    document.components.requestBodies = { Search: { required, content: json('object') } };
    list.requestBody = { $ref: '#/components/requestBodies/Search' };
  };
  const without = (required) => (parts) => {
    shared(required)(parts);
    delete parts.list.requestBody;
  };

  assert.deepEqual(problemsOf(shared(true), without(true)), [`${LIST} request body: a new required body`]);
  assert.deepEqual(problemsOf(shared(false), without(false)), []);
});

it('a request body that is no longer a reference is compared by what it held', () => {
  const body = { required: true, content: json('object') };
  const shared = (requestBody) => ({ document, list }) => {
    document.components.requestBodies = { Search: body };
    list.requestBody = requestBody;
  };
  const reference = shared({ $ref: '#/components/requestBodies/Search' });

  assert.deepEqual(problemsOf(shared(body), reference), []);
  assert.deepEqual(problemsOf(shared({ ...body, content: json('array') }), reference), [`${LIST} request body: type changed from "object" to "array"`]);
});

describe('a reference', () => {
  const noteTo = ($ref) => ({ schemas }) => Object.assign(schemas.Bag.properties, { note: { $ref } });

  it('may name a component with a slash or a tilde (RFC 6901)', () => {
    const odd = (type) => (parts) => {
      parts.schemas['Note/A~B'] = { type };
      noteTo('#/components/schemas/Note~1A~0B')(parts);
    };

    assert.match(problemsOf(odd('integer'), odd('string')).join(), /\.note: type changed/);
  });

  for (const $ref of ['other.json#/components/schemas/Bag', '#Bag']) {
    it(`to something outside the document's own paths is an error: ${$ref}`, () => {
      assert.throws(() => problemsOf(noteTo($ref), noteTo($ref)), { message: `the document has no ${$ref}` });
    });
  }
});

it('a schema that is true or false is compared', () => {
  const note = (schema) => ({ schemas }) => Object.assign(schemas.Bag.properties, { note: schema });

  assert.match(problemsOf(note(false), note(true)).join(), /\.note: not changed/);
  assert.match(problemsOf(note(true), note(false)).join(), /\.note: not changed/);
  assert.deepEqual(problemsOf(note({}), note(true)), []);
});

describe('a component', () => {
  it('is compared by what it holds, so another name for the same shape is no change', () => {
    const rename = ({ schemas }) => {
      schemas.BagRow = schemas.BagLine;
      delete schemas.BagLine;
      schemas.Bag.properties.lines.items.$ref = '#/components/schemas/BagRow';
    };

    assert.deepEqual(problemsOf(rename), []);
  });

  it('is compared once for requests and once for responses', () => {
    const shared = ({ patch }) => Object.assign(patch.requestBody.content['application/json'], { schema: { $ref: '#/components/schemas/Bag' } });
    const relaxed = (parts) => {
      shared(parts);
      parts.schemas.Bag.required = ['bagId', 'lines'];
    };

    assert.deepEqual(problemsOf(relaxed, shared), [`${LIST} response 200[].status: is no longer always sent`, `${UPDATE} response 200.status: is no longer always sent`]);
  });

  const holdingItself = (type) => ({ schemas }) => {
    schemas.BagLine.properties.parts = { type: 'array', items: { $ref: '#/components/schemas/BagLine' } };
    schemas.BagLine.properties.size = { type };
  };

  it('that holds itself is no change when it is the same', () => {
    assert.deepEqual(problemsOf(holdingItself('string'), holdingItself('string')), []);
  });

  it('that holds itself is refused when a field of it changes', () => {
    assert.match(problemsOf(holdingItself('integer'), holdingItself('string')).join(), /lines\[\]\.size: type/);
  });

  it('that is missing is an error', () => {
    assert.throws(() => problemsOf(({ schemas }) => delete schemas.BagLine), /#\/components\/schemas\/BagLine/);
  });
});
