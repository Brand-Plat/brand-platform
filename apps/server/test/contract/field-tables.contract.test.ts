import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { type Operation, operations } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { openApiDocument } from '../../src/openapi.ts';
import { withoutChecks } from '../run-http.ts';
import { contractProblems } from './field-tables.ts';

// Gate G-021: the routes the server registers against docs/api/contracts/ and docs/api/API_SURFACE.md.

type Json = Record<string, unknown>;
type Section = 'Query parameters' | 'Request body' | 'Response body';
type Written = Parameters<typeof contractProblems>[1];

const root = path.resolve(import.meta.dirname, '../../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8').replaceAll('\r\n', '\n');

const written: Written = {
  contracts: Object.fromEntries(
    globSync('docs/api/contracts/*.md', { cwd: root }).map((file) => [path.basename(file), read(file)]),
  ),
  surface: read('docs/api/API_SURFACE.md'),
};
const committed = () => JSON.parse(read('packages/contracts/openapi/openapi.json'));

function edited(source: string, from: string, to: string): string {
  if (source.split(from).length !== 2) throw new Error(`not there exactly once: ${from}`);
  return source.replace(from, () => to);
}

const READY = '### `GET /health/ready`: getHealthReady';
const READY_ROW = '| GET /health/ready | config | N |  | 0 | [core-ops.md](contracts/core-ops.md) |\n';
const CHECKS = '| `checks` | array<object> | yes | `name`, `ok` |';
const STATUS = '| `status` | enum(OK,DEGRADED) | yes |  |';
const ERRORS = '**Errors:** `SYSTEM_MAINTENANCE`';

function withReady(from: string, to: string): Written {
  const source = written.contracts['core-ops.md'] ?? '';
  const start = source.indexOf(READY);
  const changed = source.slice(0, start) + edited(source.slice(start), from, to);
  return { ...written, contracts: { ...written.contracts, 'core-ops.md': changed } };
}

const registered = (...registering: Operation[]) =>
  openApiDocument({
    resources: [],
    modules: () => [
      {
        facade: {},
        routes: registering.map((each) => ({ operation: withoutChecks(each), handle: async () => undefined })),
      },
    ],
  });

type Made = { required?: string[]; errors?: string[]; status?: number; extraStatus?: number; schemas?: Json };

function operationWith(properties: Json, made: Made = {}) {
  const { required = Object.keys(properties), errors = [], status = 200, extraStatus = status, schemas = {} } = made;
  const schema = { type: 'object', properties, required, additionalProperties: false };
  const answer = { description: 'Default Response', content: { 'application/json': { schema } } };
  const operation: Json = {
    operationId: 'makeThing',
    'x-error-codes': errors,
    responses: { [status]: answer, [extraStatus]: answer, 500: { description: 'Default Response' } },
  };
  return { paths: { '/things': { post: operation } }, components: { schemas } };
}

function contractOf(rows: string, more = ''): Written {
  const entry = [
    '### `POST /things`: makeThing',
    '',
    'Stage [0] · module `config` · auth: public · no idempotency key · success `200` · requirements none',
    '',
    '**Response body**',
    '',
    '| Field | Type | Required | Rules |',
    '|---|---|---|---|',
    rows,
    '',
    more,
  ];
  return {
    contracts: { 'things.md': entry.join('\n') },
    surface:
      '## Routes with full contracts\n\n| POST /things | config | P |  | 0 | [things.md](contracts/things.md) |\n',
  };
}

const problemsOf = (properties: Json, rows: string, made?: Made) =>
  contractProblems(operationWith(properties, made), contractOf(rows));

const UUID7 = '^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-7[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$';
const UUID4 = '^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$';
const text = { type: 'string' };
const whole = { type: 'integer' };
const nothing = { type: 'null' };
const objectOf = (properties: Json) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
/** Entries, because Biome takes `$ref` for a name of ours: https://biomejs.dev/linter/rules/use-naming-convention/ */
const refTo = (component: string, beside: Json = {}) =>
  Object.fromEntries([['$ref', `#/components/schemas/${component}`], ...Object.entries(beside)]);
const listOf = (items: Json) => ({ type: 'array', items });
const moneyOf = (currency: Json) => objectOf({ amountMinor: whole, currency });
const money = moneyOf({ type: 'string', const: 'ETB' });

const NAME_ROW = '| `name` | string | yes |  |';
const needsReason = (where: string) =>
  `${where}: the field is free-form, so its Rules cell must start with "Free-form:" and a reason`;
const needsSentence = (where: string, field: string) =>
  `${where}: \`${field}\` is free-form, so the Rules cell must end with "Free-form: \`${field}\`, <reason>."`;

describe('the routes the server registers', () => {
  it('G-021: every registered operation matches its written contract', () => {
    const document = committed();

    const problems = contractProblems(document, written);

    expect(problems).toEqual([]);
    expect(Object.keys(document.paths).length).toBeGreaterThan(0);
  });

  it.each<[string, Written, string[]]>([
    [
      'no entry',
      withReady(READY, '### Readiness'),
      ['getHealthReady: docs/api/contracts/ has no entry `GET /health/ready`: getHealthReady'],
    ],
    [
      'an entry with another operation ID',
      withReady(READY, '### `GET /health/ready`: getReadiness'),
      ['getHealthReady: docs/api/contracts/ has no entry `GET /health/ready`: getHealthReady'],
    ],
    [
      'no row in API_SURFACE.md',
      { ...written, surface: edited(written.surface, READY_ROW, '') },
      ['getHealthReady: docs/api/API_SURFACE.md has no row GET /health/ready under "Routes with full contracts"'],
    ],
    [
      'no response table',
      withReady('**Response body**', '**Answer**'),
      [
        'getHealthReady, response body, status: the contract does not list this field',
        'getHealthReady, response body, checks: the contract does not list this field',
      ],
    ],
  ])('G-021: an operation with %s fails', (_, documents, expected) => {
    expect(contractProblems(committed(), documents)).toEqual(expected);
  });
});

describe('a document of several operations', () => {
  it('G-021: every method of every path is compared', () => {
    const { contracts, surface } = contractOf(NAME_ROW);
    const routes = { getFirst: 'GET /first', makeFirst: 'POST /first', getSecond: 'GET /second' };
    const entryOf = ([id, route]: [string, string]) => [
      `${id}.md`,
      edited(contracts['things.md'] ?? '', '`POST /things`: makeThing', `\`${route}\`: ${id}`),
    ];
    const rows = Object.values(routes).map((route) => `| ${route} | config | P |  | 0 |  |\n`);
    const documents = {
      contracts: Object.fromEntries(Object.entries(routes).map(entryOf)),
      surface: surface + rows.join(''),
    };
    const made = operationWith({ name: whole });
    const withId = (operationId: string) => ({ ...made.paths['/things'].post, operationId });
    const paths = {
      '/first': { get: withId('getFirst'), post: withId('makeFirst') },
      '/second': { get: withId('getSecond') },
    };

    expect(contractProblems({ ...made, paths }, documents)).toEqual([
      'getFirst, response body, name: the type is int in the schema and string in the contract',
      'makeFirst, response body, name: the type is int in the schema and string in the contract',
      'getSecond, response body, name: the type is int in the schema and string in the contract',
    ]);
  });
});

describe('how an entry and a row are found', () => {
  const noEntry = 'makeThing: docs/api/contracts/ has no entry `POST /things`: makeThing';
  const noRow = 'makeThing: docs/api/API_SURFACE.md has no row POST /things under "Routes with full contracts"';

  it.each<[string, 'entry' | 'row', string, string, string]>([
    ['an entry for another method', 'entry', '`POST /things`', '`GET /things`', noEntry],
    ['an entry for another path', 'entry', '`POST /things`', '`POST /others`', noEntry],
    ['a row for another method', 'row', '| POST /things |', '| GET /things |', noRow],
    ['a row for another path', 'row', '| POST /things |', '| POST /others |', noRow],
    [
      'a row before the section of routes with contracts',
      'row',
      '## Routes with full contracts\n',
      '## Other\n',
      noRow,
    ],
  ])('G-021: %s is not that of the operation', (_, part, from, to, expected) => {
    const { contracts, surface } = contractOf(NAME_ROW);
    const entry = contracts['things.md'] ?? '';
    const documents =
      part === 'entry'
        ? { contracts: { 'things.md': edited(entry, from, to) }, surface }
        : { contracts, surface: `${edited(surface, from, to)}\n## Routes with full contracts\n` };

    expect(contractProblems(operationWith({ name: text }), documents)).toEqual([expected]);
  });
});

describe('the success status and the error codes', () => {
  const approval = '**Errors:** `APPROVAL_REQUIRED`';

  it.each<[string, Written, string]>([
    [
      'another success status',
      withReady('success `200`', 'success `201`'),
      'getHealthReady: the success status is 200 in the OpenAPI document and 201 in the contract',
    ],
    [
      'an error code only the contract has',
      withReady(ERRORS, `${ERRORS}, \`RESOURCE_NOT_FOUND\``),
      'getHealthReady: the contract lists the error code RESOURCE_NOT_FOUND and the OpenAPI document does not',
    ],
    [
      'an error code only the document has',
      withReady(ERRORS, ''),
      'getHealthReady: the OpenAPI document lists the error code SYSTEM_MAINTENANCE and the contract does not',
    ],
  ])('G-021: %s fails', (_, documents, expected) => {
    expect(contractProblems(committed(), documents)).toEqual([expected]);
  });

  it.each<[string, Made, string, string[]]>([
    [
      '202 beside the success status, without a pending code',
      { extraStatus: 202 },
      '',
      ['makeThing: the success status is 200 and 202 in the OpenAPI document and 200 in the contract'],
    ],
    [
      '202 beside the success status, with an error code that is not pending',
      { extraStatus: 202, errors: ['RESOURCE_NOT_FOUND'] },
      '**Errors:** `RESOURCE_NOT_FOUND`',
      ['makeThing: the success status is 200 and 202 in the OpenAPI document and 200 in the contract'],
    ],
    [
      '202 beside the success status, with another pending code',
      { extraStatus: 202, errors: ['PAYMENT_PENDING_CONFIRMATION'] },
      '**Errors:** `PAYMENT_PENDING_CONFIRMATION`',
      [],
    ],
    [
      '202 beside the success status, with APPROVAL_REQUIRED',
      { extraStatus: 202, errors: ['APPROVAL_REQUIRED'] },
      approval,
      [],
    ],
    [
      '202 instead of the success status, with APPROVAL_REQUIRED',
      { status: 202, errors: ['APPROVAL_REQUIRED'] },
      approval,
      ['makeThing: the success status is 202 in the OpenAPI document and 200 in the contract'],
    ],
  ])('G-021: %s', (_, made, errors, expected) => {
    expect(contractProblems(operationWith({ name: text }, made), contractOf(NAME_ROW, errors))).toEqual(expected);
  });
});

describe('field names, types and required flags', () => {
  it.each<[string, string, string, string]>([
    ['a field only the schema has', CHECKS, '', ', checks: the contract does not list this field'],
    [
      'a field only the contract has',
      STATUS,
      `${STATUS}\n| \`region\` | string | yes |  |`,
      ', region: the schema does not have this field',
    ],
    [
      'another type',
      STATUS,
      '| `status` | string | yes |  |',
      ', status: the type is enum(DEGRADED,OK) in the schema and string in the contract',
    ],
    [
      'an enum value only the schema has',
      STATUS,
      '| `status` | enum(OK) | yes |  |',
      ', status: the type is enum(DEGRADED,OK) in the schema and enum(OK) in the contract',
    ],
    [
      'an enum value only the contract has',
      STATUS,
      '| `status` | enum(OK,DEGRADED,DOWN) | yes |  |',
      ', status: the type is enum(DEGRADED,OK) in the schema and enum(OK,DEGRADED,DOWN) in the contract',
    ],
    [
      'null only in the contract',
      STATUS,
      '| `status` | enum(OK,DEGRADED)\\|null | yes |  |',
      ', status: the type is enum(DEGRADED,OK) in the schema and enum(OK,DEGRADED)|null in the contract',
    ],
    [
      'another required flag',
      STATUS,
      '| `status` | enum(OK,DEGRADED) | no |  |',
      ', status: required is yes in the schema and no in the contract',
    ],
  ])('G-021: %s fails', (_, from, to, expected) => {
    expect(contractProblems(committed(), withReady(from, to))).toEqual([`getHealthReady, response body${expected}`]);
  });
});

describe('a table the comparison cannot use', () => {
  it.each<[string, string, string, string]>([
    [
      'an unknown type notation',
      STATUS,
      '| `status` | url | yes |  |',
      ', status: url is not a type of docs/api/contracts/README.md, "Field notation"',
    ],
    [
      'a row it cannot read',
      STATUS,
      `${STATUS}\n| region | string | yes |  |`,
      ': this table row is unreadable: | region | string | yes |  |',
    ],
    ['a field listed twice', STATUS, `${STATUS}\n${STATUS}`, ', status: the contract lists this field twice'],
  ])('G-021: %s fails', (_, from, to, expected) => {
    expect(contractProblems(committed(), withReady(from, to))).toEqual([`getHealthReady, response body${expected}`]);
  });
});

describe('each type notation', () => {
  it.each<[string, Json]>([
    ['string', text],
    ['id', { type: 'string', format: 'uuid', pattern: UUID7 }],
    ['int', whole],
    ['bool', { type: 'boolean' }],
    ['timestamp', { type: 'string', format: 'date-time', pattern: '^.*Z$' }],
    ['money', money],
    ['array<id>', listOf({ type: 'string', format: 'uuid', pattern: UUID7 })],
    ['enum(B,A)', { type: 'string', enum: ['A', 'B'] }],
    ['enum(A)', { type: 'string', const: 'A' }],
    ['money\\|null', { anyOf: [money, nothing] }],
    ['array<string\\|null>', listOf({ type: ['string', 'null'] })],
  ])('G-021: %s matches its schema', (notation, schema) => {
    expect(problemsOf({ field: schema }, `| \`field\` | ${notation} | yes |  |`)).toEqual([]);
  });

  const amount = '`amountMinor`, `currency`';
  const birr = { type: 'string', const: 'ETB' };

  it.each<[string, Json, string]>([
    ['any text as its currency', moneyOf(text), amount],
    ['a currency that may be left out', { ...money, required: ['amountMinor'] }, amount],
    ['a third field', objectOf({ amountMinor: whole, currency: birr, note: text }), `${amount}, \`note\``],
    ['an amount that may be null', objectOf({ amountMinor: { type: ['integer', 'null'] }, currency: birr }), amount],
  ])('G-021: an amount with %s is an object and not money', (_, schema, keys) => {
    expect(problemsOf({ field: schema }, `| \`field\` | money | yes | ${keys} |`)).toEqual([
      'makeThing, response body, field: the type is object in the schema and money in the contract',
    ]);
  });

  it.each<[string, Json, Made, string]>([
    [
      'text that may be null and is long',
      { anyOf: [{ type: 'string', maxLength: 9 }, nothing] },
      {},
      'the type is string|null in the schema and string in the contract',
    ],
    [
      'a type list with null',
      { type: ['string', 'null'] },
      {},
      'the type is string|null in the schema and string in the contract',
    ],
    ['an optional field', text, { required: [] }, 'required is no in the schema and yes in the contract'],
  ])('G-021: %s is not a required string', (_, schema, made, expected) => {
    expect(problemsOf({ name: schema }, NAME_ROW, made)).toEqual([`makeThing, response body, name: ${expected}`]);
  });
});

const LIMIT_ROW = '| `limit` | int | no |  |';
const tableOf = (title: Section, rows: string) =>
  `**${title}**\n\n| Field | Type | Required | Rules |\n|---|---|---|---|\n${rows}\n`;
const sent = (part: Json) => {
  const made = operationWith({ name: text });
  Object.assign(made.paths['/things'].post, part);
  return made;
};
const query = (place: string) => ({
  parameters: [
    { in: 'path', name: 'thingId', required: true, schema: text },
    { in: place, name: 'limit', required: false, schema: whole },
  ],
});
const body = (type: string) => ({
  requestBody: { required: true, content: { [type]: { schema: { ...objectOf({ limit: whole }), required: [] } } } },
});

describe('the query and the request body', () => {
  it.each<[string, Section, Json]>([
    ['query parameters', 'Query parameters', query('query')],
    ['request body', 'Request body', body('application/json')],
  ])('G-021: the %s is compared with its own table', (section, title, part) => {
    const tables = [tableOf(title, LIMIT_ROW), tableOf(title, LIMIT_ROW.replace('int', 'bool')), ''];

    const problems = tables.map((table) => contractProblems(sent(part), contractOf(NAME_ROW, table)));

    expect(problems).toEqual([
      [],
      [`makeThing, ${section}, limit: the type is int in the schema and bool in the contract`],
      [`makeThing, ${section}, limit: the contract does not list this field`],
    ]);
  });

  it.each<[string, string[]]>([
    ['yes', []],
    ['no', ['makeThing, query parameters, limit: required is yes in the schema and no in the contract']],
  ])('G-021: a required query parameter is compared with %s', (required, expected) => {
    const part = { parameters: [{ in: 'query', name: 'limit', required: true, schema: whole }] };
    const table = tableOf('Query parameters', `| \`limit\` | int | ${required} |  |`);

    expect(contractProblems(sent(part), contractOf(NAME_ROW, table))).toEqual(expected);
  });

  it.each<[string, Section]>([
    ['query parameters', 'Query parameters'],
    ['request body', 'Request body'],
  ])('G-021: a field of the %s that only the contract has fails', (section, title) => {
    expect(contractProblems(sent({}), contractOf(NAME_ROW, tableOf(title, LIMIT_ROW)))).toEqual([
      `makeThing, ${section}, limit: the schema does not have this field`,
    ]);
  });
});

describe('answers and parts beside the tables', () => {
  it('G-021: each success answer is compared, not only the first', () => {
    const answer = (properties: Json) => ({ content: { 'application/json': { schema: objectOf(properties) } } });
    const part = {
      'x-error-codes': ['APPROVAL_REQUIRED'],
      responses: { 200: answer({ name: text }), 202: answer({ name: whole }) },
    };

    expect(contractProblems(sent(part), contractOf(NAME_ROW, '**Errors:** `APPROVAL_REQUIRED`'))).toEqual([
      'makeThing, response body, name: the type is int in the schema and string in the contract',
    ]);
  });

  it.each<[string, Json, string]>([
    ['a header parameter', query('header'), 'query parameters, limit: the comparison cannot read `in` here'],
    ['another media type', body('text/plain'), 'request body: the comparison cannot read `content` here'],
  ])('G-021: %s fails', (_, part, expected) => {
    expect(contractProblems(sent(part), contractOf(NAME_ROW))).toEqual([`makeThing, ${expected}`]);
  });

  it('G-021: an answer that is no object with named fields fails', () => {
    const content = { 'application/json': { schema: listOf(text) } };

    expect(contractProblems(sent({ responses: { 200: { content } } }), contractOf(''))).toEqual([
      'makeThing, response body: the schema is not an object with named fields, so no table can describe it',
    ]);
  });
});

const unread = (at: string, keyword: string) =>
  `makeThing, response body, ${at}: the comparison cannot read \`${keyword}\` here`;

const places = [
  {
    place: 'at the top level',
    at: 'value',
    hold: (value: Json): Json => ({ value }),
    rows: (type: string, rules = '') => `| \`value\` | ${type} | yes | ${rules} |`,
    sentence: 'Free-form: one count for each size.',
    missing: needsReason('makeThing, response body, value'),
  },
  {
    place: 'two levels deep',
    at: 'lines[].change.value',
    hold: (value: Json): Json => ({ lines: listOf(objectOf({ change: objectOf({ value }) })) }),
    rows: (_type: string, rules = '') => `| \`lines\` | array<object> | yes | \`change\`. ${rules} |`,
    sentence: 'Free-form: `change.value`, one count for each size.',
    missing: needsSentence('makeThing, response body, lines', 'change.value'),
  },
];

describe.each(places)('the closed list of schema forms, $place', ({ at, hold, rows }) => {
  it.each<[string, Json, string]>([
    ['an unknown keyword', { type: 'string', contentEncoding: 'base64' }, 'contentEncoding'],
    ['a description', { type: 'string', description: 'words' }, 'description'],
    ['a union of two types', { anyOf: [text, whole] }, 'anyOf'],
    ['a union of three', { anyOf: [text, whole, nothing] }, 'anyOf'],
    ['a tuple', { type: 'array', prefixItems: [text], items: false }, 'prefixItems'],
    ['a type list without null', { type: ['string', 'integer'] }, 'type'],
    ['a type list of one name', { type: ['string'] }, 'type'],
    ['a longer type list', { type: ['string', 'integer', 'null'] }, 'type'],
    ['a type list with an unknown type', { type: ['number', 'null'] }, 'type'],
    ['an unknown type', { type: 'number' }, 'type'],
    ['null alone', nothing, 'type'],
    ['enum beside a type list', { type: ['string', 'null'], enum: ['A'] }, 'enum'],
    ['const beside a type list', { type: ['string', 'null'], const: 'A' }, 'const'],
    ['an enum value that is no text', { type: 'string', enum: ['A', null] }, 'enum'],
    ['a fixed number', { type: 'integer', const: 1 }, 'const'],
    ['another format', { type: 'string', format: 'email' }, 'format'],
    ['a date without a time', { type: 'string', format: 'date' }, 'format'],
    ['a UUID of any version', { type: 'string', format: 'uuid' }, 'format'],
    ['a UUID with the pattern of version 4', { type: 'string', format: 'uuid', pattern: UUID4 }, 'format'],
    ['an enum without values', { type: 'string', enum: [] }, 'enum'],
    ['format beside enum', { type: 'string', format: 'date-time', enum: ['A'] }, 'format'],
    [
      'unnamed fields beside named ones',
      { ...objectOf({ a: text }), additionalProperties: {} },
      'additionalProperties',
    ],
    ['an object that may only be empty', { type: 'object', additionalProperties: false }, 'additionalProperties'],
    ['a required field that is not described', { ...objectOf({ a: text }), required: ['a', 'b'] }, 'required'],
    ['a rule for names beside named fields', { ...objectOf({ a: text }), propertyNames: text }, 'propertyNames'],
    ['a required field of a map', { type: 'object', required: ['a'], additionalProperties: whole }, 'required'],
    ['a required field of any object', { type: 'object', required: ['a'] }, 'required'],
    ['named fields that are a list', { type: 'object', properties: [] }, 'properties'],
    ['named fields without a type', { properties: { a: text } }, 'properties'],
    ['a limit without a type', { minLength: 1 }, 'minLength'],
    ['an array without its items', { type: 'array' }, 'items'],
    ['a keyword beside $ref', refTo('short', { minLength: 1 }), 'minLength'],
    ['a $ref that leads nowhere', refTo('nobody'), '$ref'],
    ['a $ref to itself', refTo('loop'), '$ref'],
    ['a $ref to a list of itself', refTo('loops'), '$ref'],
    ['a keyword beside anyOf', { anyOf: [text, nothing], minLength: 1 }, 'minLength'],
  ])('G-021: %s fails and is named', (_, schema, keyword) => {
    const schemas = { short: text, loop: refTo('loop'), loops: listOf(refTo('loops')) };

    expect(problemsOf(hold(schema), rows('string'), { schemas })).toEqual([unread(at, keyword)]);
  });

  it('G-021: a field described by true and not by a schema fails and is named', () => {
    expect(problemsOf(hold(objectOf({ a: true })), rows('object', '`a`'))).toContain(unread(`${at}.a`, 'properties'));
  });
});

describe.each(places)('the forms it reads, $place', ({ hold, rows }) => {
  it.each<[string, string, Json]>([
    ['minLength', 'string', { type: 'string', minLength: 1 }],
    ['maxLength', 'string', { type: 'string', maxLength: 9 }],
    ['pattern', 'string', { type: 'string', pattern: '^a' }],
    ['minimum', 'int', { type: 'integer', minimum: 1 }],
    ['maximum', 'int', { type: 'integer', maximum: 9 }],
    ['exclusiveMinimum', 'int', { type: 'integer', exclusiveMinimum: 1 }],
    ['exclusiveMaximum', 'int', { type: 'integer', exclusiveMaximum: 9 }],
    ['minItems', 'array<string>', { ...listOf(text), minItems: 1 }],
    ['maxItems', 'array<string>', { ...listOf(text), maxItems: 9 }],
    ['a type list with null', 'string\\|null', { type: ['string', 'null'] }],
    ['a type list with null first', 'string\\|null', { type: ['null', 'string'] }],
    ['anyOf with null', 'string\\|null', { anyOf: [nothing, { type: 'string', minLength: 1 }] }],
  ])('G-021: %s is read as %s', (_, notation, schema) => {
    expect(problemsOf(hold(schema), rows(notation))).toEqual([]);
  });
});

describe.each(places)('a free-form field, $place', ({ at, hold, rows, sentence, missing }) => {
  const anyObject = { type: 'object' };

  it.each<[string, string, Json]>([
    ['a map with typed values', 'object', { type: 'object', propertyNames: text, additionalProperties: whole }],
    ['an array of any objects', 'array<object>', listOf(anyObject)],
    ['an array of maps', 'array<object>', listOf({ type: 'object', additionalProperties: {} })],
    ['any object or null', 'object\\|null', { anyOf: [anyObject, nothing] }],
    ['a type list of object and null', 'object\\|null', { type: ['object', 'null'] }],
    ['an array or null', 'array<object>\\|null', { anyOf: [listOf(anyObject), nothing] }],
    ['an array of any objects or null', 'array<object\\|null>', listOf({ anyOf: [anyObject, nothing] })],
  ])('G-021: %s passes only with a reason', (_, type, schema) => {
    const problems = [rows(type), rows(type, sentence)].map((row) => problemsOf(hold(schema), row));

    expect(problems).toEqual([[missing], []]);
  });

  it.each<[string, Json, string]>([
    [
      'an unknown keyword in the values of a map',
      { type: 'object', additionalProperties: { type: 'integer', multipleOf: 5 } },
      unread(`${at}{}`, 'multipleOf'),
    ],
    [
      'the keys of a map being limited to a list',
      { type: 'object', propertyNames: { type: 'string', enum: ['A'] }, additionalProperties: whole },
      unread(at, 'propertyNames'),
    ],
  ])('G-021: a reason does not hide %s', (_, schema, expected) => {
    expect(problemsOf(hold(schema), rows('object', sentence))).toContain(expected);
  });
});

describe('the keys of an object row', () => {
  it.each<[string, string, string[]]>([
    ['leaves out a key', '`name`', ['the Rules cell does not list the key `ok`']],
    ['names a key too many', '`name`, `ok`, `since`', ['the schema does not have the key `since`']],
    ['lists no key', '', ['the Rules cell does not list the key `name`', 'the Rules cell does not list the key `ok`']],
    [
      'puts a name in parentheses',
      '`name`, `ok` (`since`)',
      ['the Rules cell is unreadable: `since` stands in parentheses'],
    ],
    ['has a loose backtick', '`name`, `ok`, `', ['the Rules cell is unreadable: a backtick has no partner']],
  ])('G-021: a Rules cell that %s fails', (_, rules, expected) => {
    const documents = withReady(CHECKS, `| \`checks\` | array<object> | yes | ${rules} |`);

    expect(contractProblems(committed(), documents)).toEqual(
      expected.map((rest) => `getHealthReady, response body, checks: ${rest}`),
    );
  });

  it.each<[string, string[]]>([
    ['`code` (upper case), `lines`', []],
    ['`code`', ['makeThing, response body, promo: the Rules cell does not list the key `lines`']],
  ])('G-021: the keys of an object that may be null are compared with %s', (rules, expected) => {
    const promo = { anyOf: [objectOf({ code: text, lines: listOf(text) }), nothing] };

    expect(problemsOf({ promo }, `| \`promo\` | object\\|null | yes | ${rules} |`)).toEqual(expected);
  });

  it.each<[string, string[]]>([
    ['`name`, `parts`', []],
    ['`name`', ['makeThing, response body, tree: the Rules cell does not list the key `parts`']],
  ])('G-021: a component that holds itself is read once and compared with %s', (rules, expected) => {
    const tree = refTo('tree');
    const schemas = { tree: objectOf({ name: text, parts: listOf(tree) }) };

    expect(problemsOf({ tree }, `| \`tree\` | object | yes | ${rules} |`, { schemas })).toEqual(expected);
  });
});

describe('free-form fields', () => {
  const made = { settings: {}, events: listOf(objectOf({ name: text, before: {}, after: { type: 'object' } })) };
  const keyed = 'Free-form: each `key` has its own shape.';
  const before = 'Free-form: `before`, every table has its own columns.';
  const after = 'Free-form: `after`, every table has its own columns.';
  const keys = '`name`, `before`, `after`.';
  const both = `${keys} ${before} ${after}`;
  const settings = 'makeThing, response body, settings';
  const events = 'makeThing, response body, events';
  const notOneSentence = (sentence: string) =>
    `${events}: this is not one sentence of the form "Free-form: \`name\`, <reason>.": ${sentence}`;
  const noSuchField = (name: string) => `${events}: \`${name}\` has a "Free-form:" sentence and is no free-form field`;

  it.each<[string, string, string, string[]]>([
    ['a reason for each', keyed, both, []],
    ['no reason at the top level', '', both, [needsReason(settings)]],
    ['an empty reason at the top level', 'Free-form: `key`.', both, [needsReason(settings)]],
    ['words before the reason', `Any value. ${keyed}`, both, [needsReason(settings)]],
    ['no reason for the second', keyed, `${keys} ${before}`, [needsSentence(events, 'after')]],
    ['no reason for the first', keyed, `${keys} ${after}`, [needsSentence(events, 'before')]],
    [
      'one sentence for two fields',
      keyed,
      `${keys} Free-form: \`before\`, \`after\`, both hold columns.`,
      [needsSentence(events, 'after')],
    ],
    [
      'an empty nested reason',
      keyed,
      `${keys} ${before} Free-form: \`after\`, .`,
      [notOneSentence('Free-form: `after`, .'), needsSentence(events, 'after')],
    ],
    [
      'text after the last sentence',
      keyed,
      `${both} See the audit page.`,
      [notOneSentence(`${after} See the audit page.`), needsSentence(events, 'after')],
    ],
    ['a sentence for an ordinary field', keyed, `${both} Free-form: \`name\`, it is a text.`, [noSuchField('name')]],
    ['a sentence for no field', keyed, `${both} Free-form: \`during\`, it is gone.`, [noSuchField('during')]],
  ])('G-021: with %s', (_, settingsRules, eventsRules, expected) => {
    const rows = `| \`settings\` | object | yes | ${settingsRules} |\n| \`events\` | array<object> | yes | ${eventsRules} |`;

    expect(problemsOf(made, rows)).toEqual(expected);
  });

  it('G-021: a reason left behind by a top-level field that now has a type fails', () => {
    expect(problemsOf({ note: text }, `| \`note\` | string | yes | ${keyed} |`)).toEqual([
      'makeThing, response body, note: the Rules cell starts with "Free-form:" and the field is not free-form',
    ]);
  });
});

function withRules(id: string, section: Section, field: string, rulesOf: (rules: string) => string): Written {
  const heading = `\`: ${id}\n`;
  const [file = '', contract = ''] = Object.entries(written.contracts).find(([, each]) => each.includes(heading)) ?? [];
  const start = contract.indexOf(`**${section}**`, contract.indexOf(heading));
  const row = new RegExp(`^(\\| \`${field}\` \\|.*\\| (?:yes|no) \\|)(.*)\\|$`, 'm').exec(contract.slice(start));
  if (start < 0 || !row) throw new Error(`no row ${field} in ${id}`);
  const at = start + row.index;
  const changed = `${row[1]} ${rulesOf((row[2] ?? '').trim())} |`;
  const whole = contract.slice(0, at) + changed + contract.slice(at + row[0].length);
  return { ...written, contracts: { ...written.contracts, [file]: whole } };
}

const REASON = 'its content belongs to another system';
const withoutReason = (rules: string, field: string) =>
  rules.replace(new RegExp(` ?Free-form: \`${field}\`,.*?\\.(?= Free-form:|$)`), '');

describe('each free-form field of the Stage 0 contracts (T0-173)', () => {
  it.each<[string, Section, string, Operation]>([
    ['createSession', 'Request body', 'device', operations.createSession],
    ['createCheckoutSession', 'Request body', 'deliveryWindow', operations.createCheckoutSession],
    ['setConfigValue', 'Request body', 'value', operations.setConfigValue],
    ['setConfigValue', 'Response body', 'value', operations.setConfigValue],
    ['getProduct', 'Response body', 'ratingSummary', operations.getProduct],
  ])('G-021: %s, %s, %s needs its reason', async (id, section, field, operation) => {
    const document = await registered(operation);
    const missing = needsReason(`${id}, ${section.toLowerCase()}, ${field}`);

    const without = contractProblems(
      document,
      withRules(id, section, field, () => ''),
    );
    const withReason = contractProblems(
      document,
      withRules(id, section, field, () => `Free-form: ${REASON}.`),
    );

    expect(without.filter((line) => !withReason.includes(line))).toEqual([missing]);
  });

  it.each<[string, Section, string, string, Operation]>([
    ['setStaffRoles', 'Request body', 'assignments', 'scope', operations.setStaffRoles],
    ['getVariant', 'Response body', 'offers', 'garmentMeasurements', operations.getVariant],
    ['getVariantBySlug', 'Response body', 'offers', 'garmentMeasurements', operations.getVariantBySlug],
    ['listApprovals', 'Response body', 'items', 'payload', operations.listApprovals],
    ['listAuditLog', 'Response body', 'items', 'before', operations.listAuditLog],
    ['listAuditLog', 'Response body', 'items', 'after', operations.listAuditLog],
    ['listConfigValues', 'Response body', 'items', 'value', operations.listConfigValues],
  ])('G-021: %s, %s, %s, %s needs its reason', async (id, section, row, field, operation) => {
    const document = await registered(operation);
    const missing = needsSentence(`${id}, ${section.toLowerCase()}, ${row}`, field);
    const reasoned = withRules(
      id,
      section,
      row,
      (rules) => `${withoutReason(rules, field)} Free-form: \`${field}\`, ${REASON}.`,
    );

    const without = contractProblems(
      document,
      withRules(id, section, row, (rules) => withoutReason(rules, field)),
    );
    const withReason = contractProblems(document, reasoned);

    expect(without.filter((line) => !withReason.includes(line))).toEqual([missing]);
  });
});

describe('two free-form fields of one row (T0-173)', () => {
  it.each([
    ['before', 'after'],
    ['after', 'before'],
  ])('G-021: the reason of listAuditLog %s does not cover %s', async (given, other) => {
    const document = await registered(operations.listAuditLog);
    const sentence = `Free-form: \`${given}\`, ${REASON}.`;

    const problems = contractProblems(
      document,
      withRules('listAuditLog', 'Response body', 'items', (rules) => `${withoutReason(rules, other)} ${sentence}`),
    );

    expect(problems).toContain(needsSentence('listAuditLog, response body, items', other));
  });
});

describe('the operations whose contract and schema disagree (T0-173)', () => {
  const settled = 'its contract now matches, so remove it from this list';
  const heldBack: Operation[] = [
    operations.getMe,
    operations.getVariant,
    operations.getVariantBySlug,
    operations.getCart,
    operations.setCartLine,
    operations.createCheckoutSession,
    operations.getMyOrder,
    operations.getProductModel,
    operations.getStaffVariant,
    operations.listPrices,
    operations.getStaffOrder,
    operations.getRefund,
    operations.getJournalEntry,
    operations.getFiscalDocument,
    operations.getStaffMe,
  ];
  const withSort: Operation[] = [operations.listStaffVariants, operations.listStockLevels, operations.listStaffOrders];
  const problemCount = async (operation: Operation) => contractProblems(await registered(operation), written).length;

  it.each(heldBack)('G-021: $id fails until its task settles it', async (operation) => {
    expect(await problemCount(operation), `${operation.id}: ${settled}`).toBeGreaterThan(0);
  });

  it.each(withSort)(
    'G-021: $id fails until its task settles it and its sort values too, in the form PRICE_ASC (G-020)',
    async (operation) => {
      const message = `${operation.id}: ${settled}, once its sort values are settled too, in the form PRICE_ASC that G-020 allows (ADR-0030)`;

      expect(await problemCount(operation), message).toBeGreaterThan(0);
    },
  );
});

it('G-021: the comparison knows every schema form of the Stage 0 contracts', async () => {
  const all: Operation[] = Object.values(operations);
  const stage0 = [...all.filter(({ stage, proposed }) => stage === '0' && !proposed), operations.getStaffMe];

  const problems = contractProblems(await registered(...stage0), written);

  expect(stage0.length).toBeGreaterThan(60);
  expect(problems.filter((line) => /the comparison cannot read|the schema is not an object/.test(line))).toEqual([]);
});
