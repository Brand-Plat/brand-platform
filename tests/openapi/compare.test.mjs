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
    const { z } = await import(pathToFileURL(createRequire(new URL('../../apps/server/package.json', import.meta.url)).resolve('zod')).href);
    const key = named('TestHeldKey', z.string().min(1));
    const body = z.strictObject({ pair: z.tuple([key], z.string()), map: z.record(key, z.string()) });
    const operation = { ...operations.setPrice, auth: { kind: 'internal' }, idempotencyKey: false, body };
    const base = JSON.parse(JSON.stringify(await openApiDocument({ resources: [], modules: () => [{ facade: {}, routes: [{ operation, handle: async () => undefined }] }] })));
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
    assert.deepEqual(problemsOf(beside({ required: ['mode'] }), beside({ required: [] })), [`${UPDATE} request body.mode: a new required field`]);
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
