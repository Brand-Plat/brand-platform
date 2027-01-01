// G-019 (T0-171): which changes of the OpenAPI document break a client (docs/api/API_GUIDELINES.md, "Compatible
// evolution only"). The pairs of documents are in tests/fixtures/openapi/.
// Run: node --test tests/openapi/compare.test.mjs
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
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
  ['another order of parameters', ({ list }) => list.parameters.unshift({ in: 'query', name: 'sortBy', schema: { type: 'string' } })],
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

  it('that holds itself is compared to the end', () => {
    const nested = (type) => ({ schemas }) => {
      schemas.BagLine.properties.parts = { type: 'array', items: { $ref: '#/components/schemas/BagLine' } };
      schemas.BagLine.properties.size = { type };
    };

    assert.deepEqual(problemsOf(nested('string'), nested('string')), []);
    assert.match(problemsOf(nested('integer'), nested('string')).join(), /lines\[\]\.size: type/);
  });

  it('that is missing is an error', () => {
    assert.throws(() => problemsOf(({ schemas }) => delete schemas.BagLine), /#\/components\/schemas\/BagLine/);
  });
});
