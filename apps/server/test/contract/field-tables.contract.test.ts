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
const TABLE_HEAD = '| Field | Type | Required | Rules |\n|---|---|---|---|';
const READY_TABLE = `${TABLE_HEAD}\n${STATUS}\n${CHECKS}`;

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

const STAGE_LINE =
  'Stage [0] · module `config` · auth: public · no idempotency key · success `200` · requirements none';

function contractOf(rows: string, more = ''): Written {
  const entry = [
    '### `POST /things`: makeThing',
    '',
    STAGE_LINE,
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
      '## Routes with full contracts\n\n| Method and path | Module | Auth or permission | I | Stage | Contract |\n|---|---|---|---|---|---|\n| POST /things | config | P |  | 0 | [things.md](contracts/things.md) |\n',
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
    expect(Object.values(document.paths).flatMap((path) => Object.keys(path ?? {})).length).toBeGreaterThan(0);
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
      withReady(`**Response body**\n\n${READY_TABLE}\n`, ''),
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

describe('the line with the success status', () => {
  const noLine =
    'makeThing: the contract has no line of the form "Stage [0] · … · success `200` · …", so its success status is not compared';

  it.each([
    ['is not there', ''],
    ['names no success status', 'Stage [0] · module `config` · auth: public'],
    ['is wrapped', 'Stage [0] · module `config` · auth: public\n· success `200` · requirements none'],
  ])('G-021: an entry whose line %s says so', (_, line) => {
    const { contracts, surface } = contractOf(NAME_ROW);
    const entry = edited(contracts['things.md'] ?? '', STAGE_LINE, line);

    expect(contractProblems(operationWith({ name: text }), { contracts: { 'things.md': entry }, surface })).toContain(
      noLine,
    );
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

describe('an enum notation', () => {
  it.each(['enum()', 'enum(A,)', 'enum(,A)', 'enum(A,,B)', 'enum(A B)', 'enum("A")', 'enum(`A`)', 'enum(A(B))'])(
    'G-021: %s is no type notation',
    (notation) => {
      expect(problemsOf({ field: { type: 'string', enum: ['A'] } }, `| \`field\` | ${notation} | yes |  |`)).toEqual([
        `makeThing, response body, field: ${notation} is not a type of docs/api/contracts/README.md, "Field notation"`,
      ]);
    },
  );

  it.each<[string, string, string]>([
    ['another letter case', 'enum(ok)', 'enum(OK)'],
    ['a value with a comma in it', 'enum(a,b)', 'enum("a,b")'],
  ])('G-021: an enum value with %s fails', (_, notation, inSchema) => {
    const value = inSchema.slice('enum('.length, -1).replaceAll('"', '');

    expect(problemsOf({ field: { type: 'string', enum: [value] } }, `| \`field\` | ${notation} | yes |  |`)).toEqual([
      `makeThing, response body, field: the type is ${inSchema} in the schema and ${notation} in the contract`,
    ]);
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
    ['enum(image/png,image/jpeg)', { type: 'string', enum: ['image/jpeg', 'image/png'] }],
    [
      'enum(media.upload, catalog.product.published.v1)',
      { type: 'string', enum: ['catalog.product.published.v1', 'media.upload'] },
    ],
    ['array<enum(image/png)>', listOf({ type: 'string', enum: ['image/png'] })],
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
  const otherType = 'the type is int in the schema and bool in the contract';
  const notListed = 'the contract does not list this field';

  it.each<[string, string, Json, string, string[]]>([
    ['query', 'a matching table', query('query'), tableOf('Query parameters', LIMIT_ROW), []],
    [
      'query',
      'another type',
      query('query'),
      tableOf('Query parameters', LIMIT_ROW.replace('int', 'bool')),
      [`makeThing, query parameters, limit: ${otherType}`],
    ],
    ['query', 'no table', query('query'), '', [`makeThing, query parameters, limit: ${notListed}`]],
    ['request body', 'a matching table', body('application/json'), tableOf('Request body', LIMIT_ROW), []],
    [
      'request body',
      'another type',
      body('application/json'),
      tableOf('Request body', LIMIT_ROW.replace('int', 'bool')),
      [`makeThing, request body, limit: ${otherType}`],
    ],
    ['request body', 'no table', body('application/json'), '', [`makeThing, request body, limit: ${notListed}`]],
  ])('G-021: the %s is compared with its own table: %s', (_section, _case, part, table, expected) => {
    expect(contractProblems(sent(part), contractOf(NAME_ROW, table))).toEqual(expected);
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

const LIVE = '### `GET /health/live`: getHealthLive';
const LIVE_ROW = '| GET /health/live | config | N |  | 0 | [core-ops.md](contracts/core-ops.md) |';
const SURFACE_HEAD =
  '| Method and path | Module | Auth or permission | I | Stage | Contract |\n|---|---|---|---|---|---|';
const EXTRA_ROW = '| `region` | url | yes |  |';
const unreadable = (line: string, file = 'docs/api/contracts/', id = 'getHealthReady') =>
  `${id}: ${file}: the comparison cannot read the text that starts with: ${line}`;

const unreadableBlocks: [string, string, string, string][] = [
  ['a row after the end of the table', CHECKS, `${CHECKS}\n\n${EXTRA_ROW}`, EXTRA_ROW],
  ['a row without pipes around it, after the table', CHECKS, `${CHECKS}\n\n\`region\` | url`, '`region` | url'],
  [
    'a second response section',
    CHECKS,
    `${CHECKS}\n\n**Response body**\n\n${TABLE_HEAD}\n${EXTRA_ROW}`,
    '**Response body**',
  ],
  ['a second table in a section', CHECKS, `${CHECKS}\n\n${TABLE_HEAD}\n${EXTRA_ROW}`, TABLE_HEAD.split('\n')[0] ?? ''],
  ['a header with an escaped pipe', '| Field | Type |', '| Field \\| Type |', '**Response body**'],
  ['a table without its header', '| Field | Type | Required | Rules |\n', '', '**Response body**'],
  ['a table without its divider', '|---|---|---|---|\n', '', '**Response body**'],
  ['a table without header and divider', `${TABLE_HEAD}\n`, '', '**Response body**'],
  ['a table in a backtick fence', READY_TABLE, `\`\`\`\n${READY_TABLE}\n\`\`\``, '**Response body**'],
  ['a table in a tilde fence', READY_TABLE, `~~~\n${READY_TABLE}\n~~~`, '**Response body**'],
  ['a table in a comment', READY_TABLE, `<!--\n${READY_TABLE}\n-->`, '<!--'],
  ['a table in an HTML element', READY_TABLE, `<pre>\n${READY_TABLE}\n</pre>`, '<pre>'],
  ['a title in another style', '**Response body**', '__Response body__', '__Response body__'],
  ['a title that is not known', '**Response body**', '**Answer**', '**Answer**'],
  ['a title at the end, without a table', ERRORS, `${ERRORS}\n\n**Request body**`, '**Request body**'],
  ['a smaller heading', ERRORS, `#### More\n\n${ERRORS}`, '#### More'],
  ['an indented smaller heading', ERRORS, `${ERRORS}\n\n  #### Other`, '  #### Other'],
  ['an underlined heading', ERRORS, `${ERRORS}\n\nOther\n---`, 'Other'],
  ['a hidden link text', ERRORS, `${ERRORS}\n\n[//]: # (gone)`, '[//]: # (gone)'],
  ['a Stage line in another form', ERRORS, `${ERRORS}\n\nStage 0, success \`201\``, 'Stage 0, success `201`'],
  ['a fence without an example title', ERRORS, `${ERRORS}\n\n\`\`\`\nx\n\`\`\``, '```'],
  ['a fence without an end', ERRORS, `${ERRORS}\n\n**Example response**\n\n\`\`\`json\n{}`, '```json (no end)'],
  ['a comment in a note', ERRORS, `${ERRORS}\n\nA note <!-- hidden -->`, 'A note <!-- hidden -->'],
  ['a comment without an end', ERRORS, `<!--\n\n${ERRORS}`, '<!--'],
  ['a declaration', ERRORS, `${ERRORS}\n\n<!DOCTYPE html>`, '<!DOCTYPE html>'],
  ['a processing instruction', ERRORS, `${ERRORS}\n\n<?x\n\n?>`, '<?x'],
  ['a CDATA section', ERRORS, `${ERRORS}\n\n<![CDATA[\n\n]]>`, '<![CDATA['],
  ['a folded part', READY_TABLE, `<details>\n${READY_TABLE}\n</details>`, '<details>'],
  [
    'a second Stage line',
    ERRORS,
    `${ERRORS}\n\nStage [0] · public · success \`201\` · other`,
    'Stage [0] · public · success `201` · other',
  ],
];

describe('the blocks of an entry are a closed list (FD-021)', () => {
  it.each([
    ['no leading pipe', '`region` | url | yes |  |'],
    ['leading spaces and no leading pipe', '  `region` | url | yes |  |'],
    ['no trailing pipe', '| `region` | url | yes | a rule'],
    ['no pipe at all', '`region`'],
    ['a key in a comment', '| `region` | object | yes | <!-- `name` --> |'],
  ])('G-021: a row with %s is reported', (_, row) => {
    expect(contractProblems(committed(), withReady(STATUS, `${STATUS}\n${row}`))).toEqual([
      `getHealthReady, response body: this table row is unreadable: ${row}`,
    ]);
  });

  it.each(unreadableBlocks)('G-021: %s is reported', (_, from, to, line) => {
    expect(contractProblems(committed(), withReady(from, to))).toContain(unreadable(line));
  });

  it.each<Section>(['Query parameters', 'Request body'])('G-021: a second table of the %s is reported', (title) => {
    const twice = `${tableOf(title, LIMIT_ROW)}\n${tableOf(title, EXTRA_ROW)}`;

    expect(contractProblems(sent({}), contractOf(NAME_ROW, twice))).toContain(
      unreadable(`**${title}**`, undefined, 'makeThing'),
    );
  });

  it.each<[string, string, string]>([
    ['spaces at the end of a line', ERRORS, `${ERRORS}  `],
    ['a note that names a code', ERRORS, `${ERRORS}\n\nA refusal with \`RESOURCE_NOT_FOUND\` never happens.`],
    [
      'an example that looks like a contract',
      ERRORS,
      `${ERRORS}\n\n**Example response**\n\n~~~~text\n~~~\n### \`GET /x\`: x\n${EXTRA_ROW}\n<!--\n~~~~`,
    ],
  ])('G-021: %s is no difference', (_, from, to) => {
    expect(contractProblems(committed(), withReady(from, to))).toEqual([]);
  });

  it('G-021: Windows line ends are no difference', () => {
    const contracts = Object.entries(written.contracts).map(([name, all]) => [name, all.replaceAll('\n', '\r\n')]);
    const documents = { contracts: Object.fromEntries(contracts), surface: written.surface.replaceAll('\n', '\r\n') };

    expect(contractProblems(committed(), documents)).toEqual([]);
  });
});

const dividerOf = (cells: number, cell = '---') => `|${`${cell}|`.repeat(cells)}`;

describe('a table is its header and a divider of the same width (FD-021)', () => {
  const inSurface = (divider: string): Written => {
    const first = `### Customer and public routes\n\n${SURFACE_HEAD}`;
    return { ...written, surface: edited(written.surface, first, first.replace(dividerOf(6), divider)) };
  };

  it.each([1, 3, 5, 8])('G-021: a response table with %i divider cells is no table', (cells) => {
    expect(contractProblems(committed(), withReady(dividerOf(4), dividerOf(cells)))).toContain(
      unreadable('**Response body**'),
    );
  });

  it.each<[Section, number]>([
    ['Query parameters', 3],
    ['Query parameters', 5],
    ['Request body', 3],
    ['Request body', 5],
  ])('G-021: a table of the %s with %i divider cells is no table', (section, cells) => {
    const table = tableOf(section, LIMIT_ROW).replace(dividerOf(4), dividerOf(cells));

    expect(contractProblems(sent({}), contractOf(NAME_ROW, table))).toEqual([
      unreadable(`**${section}**`, undefined, 'makeThing'),
      unreadable('| Field | Type | Required | Rules |', undefined, 'makeThing'),
    ]);
  });

  it.each([
    ['spaces around the hyphens', dividerOf(4, ' --- ')],
    ['one hyphen in each cell', dividerOf(4, '-')],
    ['alignment', '|:---|:---:|---:|---|'],
    ['no pipes around it', '--- | --- | --- | ---'],
  ])('G-021: a divider with %s is no difference', (_, divider) => {
    expect(contractProblems(committed(), withReady(dividerOf(4), divider))).toEqual([]);
  });

  it.each([1, 5, 7, 12])('G-021: a surface table with %i divider cells has no rows', (cells) => {
    expect(contractProblems(committed(), inSurface(dividerOf(cells)))).toEqual([
      'getHealthLive: docs/api/API_SURFACE.md has no row GET /health/live under "Routes with full contracts"',
      'getHealthReady: docs/api/API_SURFACE.md has no row GET /health/ready under "Routes with full contracts"',
    ]);
  });

  it.each([dividerOf(6, ' --- '), dividerOf(6, ':-:')])('G-021: the surface divider %s is no difference', (divider) => {
    expect(contractProblems(committed(), inSurface(divider))).toEqual([]);
  });
});

describe('a route that is not registered changes nothing (FD-021, T0-173)', () => {
  const creator = '### `POST /creators`: createCreator\n';
  const me = '### `GET /me`: getMe\n';
  const publicRoutes = '### Customer and public routes\n';
  const withText = (file: string, from: string, to: string): Written => ({
    ...written,
    contracts: { ...written.contracts, [file]: edited(written.contracts[file] ?? '', from, to) },
  });

  it.each<[string, string, string, string]>([
    ['a comment', 'core-ops.md', creator, `${creator}\n<!-- Owner note -->\n`],
    ['a comment of several lines', 'core-ops.md', creator, `${creator}\n<!--\n\nOwner note\n\n-->\n`],
    ['an HTML element', 'core-ops.md', creator, `${creator}\n<pre>\n\nx\n</pre>\n`],
    ['a comment above its heading', 'core-ops.md', creator, `<!-- Owner note -->\n${creator}`],
    ['a list', 'core-customer.md', me, `${me}\n- Contact details are masked.\n`],
    [
      'a fence without an end, after the registered entries',
      'core-ops.md',
      ERRORS,
      `${ERRORS}\n\n### \`GET /x\`: getX\n\n\`\`\`json\n{}`,
    ],
    [
      'an indented heading, after a registered entry',
      'core-ops.md',
      ERRORS,
      `${ERRORS}\n\n  ### \`GET /x\`: getX\n\n- A point.`,
    ],
  ])('G-021: %s in its entry is no difference', (_, file, from, to) => {
    expect(contractProblems(committed(), withText(file, from, to))).toEqual([]);
  });

  it.each([
    ['a comment', `${publicRoutes}\n`, `${publicRoutes}\n<!-- Owner note -->\n`],
    ['a list', `${publicRoutes}\n`, `${publicRoutes}\n- A point.\n\n`],
    ['a row with too few cells', LIVE_ROW, `| GET /x | config |\n${LIVE_ROW}`],
    ['a paragraph right above the table', `${publicRoutes}\n`, `${publicRoutes}\nThe routes:\n`],
    ['a comment in another section', '## Health\n', '## Health\n\n<!-- Owner note -->\n\n'],
  ])('G-021: %s elsewhere in API_SURFACE.md is no difference', (_, from, to) => {
    expect(contractProblems(committed(), { ...written, surface: edited(written.surface, from, to) })).toEqual([]);
  });

  it.each(['<!--', '<pre>', '````json', '~~~'])(
    'G-021: %s without an end hides the registered entries below it',
    (open) => {
      expect(contractProblems(committed(), withText('core-ops.md', creator, `${creator}\n${open}\n`))).toEqual([
        'getHealthLive: docs/api/contracts/ has no entry `GET /health/live`: getHealthLive',
        'getHealthReady: docs/api/contracts/ has no entry `GET /health/ready`: getHealthReady',
      ]);
    },
  );
});

describe('the Errors line is read whole or reported (FD-021)', () => {
  it.each([
    ['a code without backticks', `${ERRORS}, RESOURCE_NOT_FOUND`],
    ['a code in double quotes', `${ERRORS}, "RESOURCE_NOT_FOUND"`],
    ['a code in single quotes', `${ERRORS}, 'RESOURCE_NOT_FOUND'`],
    ['a bold code', `${ERRORS}, **RESOURCE_NOT_FOUND**`],
    ['a space inside the backticks', `${ERRORS}, \`RESOURCE_NOT_FOUND \``],
    ['two codes in one pair of backticks', '**Errors:** `SYSTEM_MAINTENANCE, RESOURCE_NOT_FOUND`'],
    ['a code on the next line', `${ERRORS},\n\`RESOURCE_NOT_FOUND\``],
    ['a code on the next line without a comma', `${ERRORS}\n\`RESOURCE_NOT_FOUND\``],
    ['words after the codes', `${ERRORS} and others`],
    ['no code', '**Errors:**'],
    ['an indented line', `  ${ERRORS}`],
    ['the colon outside the bold text', '**Errors**: `SYSTEM_MAINTENANCE`'],
    ['no bold text', 'Errors: `SYSTEM_MAINTENANCE`'],
  ])('G-021: %s is reported', (_, line) => {
    expect(contractProblems(committed(), withReady(ERRORS, line))).toContain(unreadable(line.split('\n')[0] ?? ''));
  });

  it.each([
    ['a second Errors line', `${ERRORS}\n\n**Errors:** \`RESOURCE_NOT_FOUND\``, '**Errors:** `RESOURCE_NOT_FOUND`'],
    ['codes in a paragraph of their own', `${ERRORS}\n\n\`RESOURCE_NOT_FOUND\``, '`RESOURCE_NOT_FOUND`'],
  ])('G-021: %s is reported', (_, lines, line) => {
    expect(contractProblems(committed(), withReady(ERRORS, lines))).toContain(unreadable(line));
  });

  it('G-021: a broken Errors line of an operation without codes is reported', () => {
    const more = '**Errors:** RESOURCE_NOT_FOUND';

    expect(contractProblems(operationWith({ name: text }), contractOf(NAME_ROW, more))).toEqual([
      unreadable(more, undefined, 'makeThing'),
    ]);
  });
});

describe('the parts of an operation are read whole or reported (FD-021)', () => {
  it.each<[string, Json, string]>([
    [
      'error codes as text',
      { 'x-error-codes': 'RESOURCE_NOT_FOUND' },
      ': the comparison cannot read `x-error-codes` here',
    ],
    ['error codes as null', { 'x-error-codes': null }, ': the comparison cannot read `x-error-codes` here'],
    ['error codes as an object', { 'x-error-codes': {} }, ': the comparison cannot read `x-error-codes` here'],
    ['no error codes', { 'x-error-codes': undefined }, ': the comparison cannot read `x-error-codes` here'],
    ['a code that is no text', { 'x-error-codes': [1] }, ': the comparison cannot read `x-error-codes` here'],
    [
      'parameters that are no list',
      { parameters: {} },
      ', query parameters: the comparison cannot read `parameters` here',
    ],
    [
      'a request body behind a reference',
      { requestBody: refTo('body') },
      ', request body: the comparison cannot read `$ref` here',
    ],
    [
      'a request body without content',
      { requestBody: {} },
      ', request body: the comparison cannot read `content` here',
    ],
    [
      'a request body that is no object',
      { requestBody: [] },
      ', request body: the comparison cannot read `content` here',
    ],
  ])('G-021: %s: reported', (_, part, expected) => {
    expect(contractProblems(sent(part), contractOf(NAME_ROW))).toEqual([`makeThing${expected}`]);
  });

  it.each<[string, Json, string]>([
    ['behind a reference', refTo('answer'), '$ref'],
    ['with a part that is not known', { description: '', links: {} }, 'links'],
  ])('G-021: an answer %s is reported', (_, answer, keyword) => {
    expect(contractProblems(sent({ responses: { 200: answer } }), contractOf(''))).toEqual([
      `makeThing, response body: the comparison cannot read \`${keyword}\` here`,
    ]);
  });
});

it('G-021: a field of the contract fails when the answer has no body', () => {
  const part = { responses: { 200: { description: 'Default Response' } } };

  expect(contractProblems(sent(part), contractOf(NAME_ROW))).toEqual([
    'makeThing, response body, name: the schema does not have this field',
  ]);
});

describe('an entry that is not part of the page (FD-021)', () => {
  const noEntry = 'getHealthLive: docs/api/contracts/ has no entry `GET /health/live`: getHealthLive';
  const withEntry = (change: (entry: string) => string): Written => {
    const source = written.contracts['core-ops.md'] ?? '';
    const entry = source.slice(source.indexOf(LIVE), source.indexOf(READY));
    return { ...written, contracts: { ...written.contracts, 'core-ops.md': edited(source, entry, change(entry)) } };
  };

  it.each<[string, (entry: string) => string, string]>([
    ['a comment', (entry) => `<!--\n${entry}-->\n\n`, noEntry],
    ['an HTML element', (entry) => `<pre>\n${entry}</pre>\n\n`, noEntry],
    ['a backtick fence', (entry) => `\`\`\`\n${entry}\`\`\`\n\n`, noEntry],
    ['a tilde fence', (entry) => `~~~\n${entry}~~~\n\n`, noEntry],
    ['a processing instruction', (entry) => `<?x\n${entry}?>\n\n`, noEntry],
    ['a declaration', (entry) => `<!X\n${entry.replaceAll('>', '')}>\n\n`, noEntry],
    ['a CDATA section', (entry) => `<![CDATA[\n${entry}]]>\n\n`, noEntry],
    ['a longer fence that holds a shorter one', (entry) => `~~~~\n~~~\n${entry}~~~~\n\n`, noEntry],
    [
      'two places',
      (entry) => entry + entry,
      'getHealthLive: docs/api/contracts/ has more than one entry for GET /health/live',
    ],
    [
      'two places with two operation IDs',
      (entry) => entry + entry.replace('getHealthLive', 'getLiveness'),
      'getHealthLive: docs/api/contracts/ has more than one entry for GET /health/live',
    ],
  ])('G-021: an entry in %s is reported', (_, change, expected) => {
    expect(contractProblems(committed(), withEntry(change))).toContain(expected);
  });
});

it('G-021: an entry that two files hold is reported', () => {
  const source = written.contracts['core-ops.md'] ?? '';
  const entry = source.slice(source.indexOf(LIVE), source.indexOf(READY));
  const contracts = { ...written.contracts, 'other.md': `# Other\n\n${entry}` };

  expect(contractProblems(committed(), { ...written, contracts })).toEqual([
    'getHealthLive: docs/api/contracts/ has more than one entry for GET /health/live',
  ]);
});

describe('a row that is not part of the section (FD-021)', () => {
  const noRow = `getHealthLive: docs/api/API_SURFACE.md has no row GET /health/live under "Routes with full contracts"`;
  const withRow = (to: string): Written => ({ ...written, surface: edited(written.surface, LIVE_ROW, to) });

  it.each<[string, string, string]>([
    ['in a comment', `<!-- ${LIVE_ROW} -->`, noRow],
    ['in a comment of several lines', `<!--\n${LIVE_ROW}\n-->`, noRow],
    ['below a comment that ends the table', `<!-- x -->\n${LIVE_ROW}`, noRow],
    ['below a list that ends the table', `- x\n${LIVE_ROW}`, noRow],
    ['below a rule that ends the table', `---\n${LIVE_ROW}`, noRow],
    ['below a smaller heading, without a table', `### x\n${LIVE_ROW}`, noRow],
    ['below an indented level-two heading', `\n  ## Other\n\n${SURFACE_HEAD}\n${LIVE_ROW}`, noRow],
    ['in a backtick fence', `\`\`\`\n${LIVE_ROW}\n\`\`\``, noRow],
    ['in a tilde fence', `~~~\n${LIVE_ROW}\n~~~`, noRow],
    ['below a level-one heading', `\n# Other\n\n${SURFACE_HEAD}\n${LIVE_ROW}`, noRow],
    ['below a level-two heading', `\n## Other\n\n${SURFACE_HEAD}\n${LIVE_ROW}`, noRow],
    ['below an underlined heading', `\nOther\n---\n\n${SURFACE_HEAD}\n${LIVE_ROW}`, noRow],
    ['outside a table', `\n${LIVE_ROW}\n`, noRow],
    ['with the route only', '| GET /health/live |', noRow],
    ['with too few cells', '| GET /health/live | config |', noRow],
    ['without its leading pipe', LIVE_ROW.slice(2), noRow],
  ])('G-021: a row of API_SURFACE.md %s is reported', (_, to, expected) => {
    expect(contractProblems(committed(), withRow(to))).toContain(expected);
  });

  it('G-021: a comment that starts before the section is reported', () => {
    const surface = edited(
      written.surface,
      '## Routes with full contracts\n',
      '<!--\n\n## Routes with full contracts\n',
    );

    expect(contractProblems(committed(), { ...written, surface })).toContain(noRow);
  });

  it('G-021: a row below a smaller heading of the section counts', () => {
    expect(contractProblems(committed(), withRow(`\n### Health\n\n${SURFACE_HEAD}\n${LIVE_ROW}`))).toEqual([]);
  });
});

const noHealthRows = [
  'getHealthLive: docs/api/API_SURFACE.md has no row GET /health/live under "Routes with full contracts"',
  'getHealthReady: docs/api/API_SURFACE.md has no row GET /health/ready under "Routes with full contracts"',
];
const aboveLive = (lines: string): Written => ({
  ...written,
  surface: edited(written.surface, LIVE_ROW, `${lines}\n${LIVE_ROW}`),
});

describe('a surface table goes on only while each line starts with a pipe (FD-021)', () => {
  const separators = ['*', '_', '-'].flatMap((mark) =>
    ['***', '*****', '* * *', '*\t*\t*', '** *', '* **', '**\t*'].flatMap((form) =>
      ['', ' ', '   '].map((indent) => indent + form.replaceAll('*', mark)),
    ),
  );
  const others = [
    '> A quote.',
    '- A point.',
    '+ A point.',
    '* A point.',
    '1. A point.',
    '1) A point.',
    'Plain text.',
    '**Bold text**',
    '`GET /x`',
    '===',
    ' | GET /x | config | N |  | 0 | x |',
    '\t| GET /x | config | N |  | 0 | x |',
    'GET /x | config | N |  | 0 | x |',
  ];

  it.each([...separators, ...others])('G-021: the line %j ends the table', (line) => {
    expect(contractProblems(committed(), aboveLive(line))).toEqual(noHealthRows);
  });

  it.each([...separators, ...others])('G-021: a new table after the line %j counts', (line) => {
    expect(contractProblems(committed(), aboveLive(`${line}\n\n${SURFACE_HEAD}`))).toEqual([]);
  });

  it.each([
    ['only a header', SURFACE_HEAD.split('\n')[0] ?? ''],
    ['only a divider', dividerOf(6)],
    ['a divider of another width', SURFACE_HEAD.replace(dividerOf(6), dividerOf(5))],
    ['an indented header', ` ${SURFACE_HEAD}`],
    ['an indented divider', SURFACE_HEAD.replace('\n', '\n ')],
    ['a divider without its first pipe', SURFACE_HEAD.replace('\n|', '\n')],
  ])('G-021: rows after a separator and %s do not count', (_, head) => {
    expect(contractProblems(committed(), aboveLive(`***\n\n${head}`))).toEqual(noHealthRows);
  });
});

describe('a line below another one in API_SURFACE.md (FD-021)', () => {
  const noTitles = ['### Health', '> A quote.', '- A point.', '+ A point.', '* A point.', '1. A point.', '1) A point.'];

  it.each([...noTitles, '---', '***', '_ _ _', '-', '+', '*', '1.', '1)'])(
    'G-021: hyphens below the line %j are a separator and no title, so a new table counts',
    (line) => {
      expect(contractProblems(committed(), aboveLive(`\n${line}\n---\n\n${SURFACE_HEAD}`))).toEqual([]);
    },
  );

  it.each(
    ['---', '===', '-', '='].flatMap((line) => ['Other', '**Other**', '`Other`', 'ሌላ'].map((title) => [line, title])),
  )('G-021: %s below the text %j makes it a title, which ends the section', (line, title) => {
    expect(contractProblems(committed(), aboveLive(`\n${title}\n${line}\n\n${SURFACE_HEAD}`))).toEqual(noHealthRows);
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

const refusedForms: [string, Json, string][] = [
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
  ['unnamed fields beside named ones', { ...objectOf({ a: text }), additionalProperties: {} }, 'additionalProperties'],
  ['an object that may only be empty', { type: 'object', additionalProperties: false }, 'additionalProperties'],
  ['a required field that is not described', { ...objectOf({ a: text }), required: ['a', 'b'] }, 'required'],
  ['a rule for names beside named fields', { ...objectOf({ a: text }), propertyNames: text }, 'propertyNames'],
  ['a required field of a map', { type: 'object', required: ['a'], additionalProperties: whole }, 'required'],
  ['a required field of any object', { type: 'object', required: ['a'] }, 'required'],
  ['a rule for names without a map', { type: 'object', propertyNames: text }, 'propertyNames'],
  ['a limit of lists on text', { type: 'string', maxItems: 1 }, 'maxItems'],
  ['a limit of numbers on text', { type: 'string', minimum: 1 }, 'minimum'],
  ['a limit of text on text beside null and a list limit', { type: ['string', 'null'], minItems: 1 }, 'minItems'],
  ['a limit of text on a number', { type: 'integer', maxLength: 1 }, 'maxLength'],
  ['a pattern on a number', { type: 'integer', pattern: '^1' }, 'pattern'],
  ['a limit of text on a boolean', { type: 'boolean', minLength: 1 }, 'minLength'],
  ['a limit of numbers on a boolean', { type: 'boolean', maximum: 1 }, 'maximum'],
  ['a limit of numbers on a list', { ...listOf(text), maximum: 1 }, 'maximum'],
  ['a limit of text on a list', { ...listOf(text), pattern: '^a' }, 'pattern'],
  ['a limit of text on an object', { ...objectOf({ a: text }), minLength: 1 }, 'minLength'],
  ['a limit of lists on a map', { type: 'object', additionalProperties: whole, minItems: 1 }, 'minItems'],
  ['named fields that are a list', { type: 'object', properties: [] }, 'properties'],
  ['named fields without a type', { properties: { a: text } }, 'properties'],
  ['a limit without a type', { minLength: 1 }, 'minLength'],
  ['an array without its items', { type: 'array' }, 'items'],
  ['a keyword beside $ref', refTo('short', { minLength: 1 }), 'minLength'],
  ['a $ref that leads nowhere', refTo('nobody'), '$ref'],
  ['a $ref to itself', refTo('loop'), '$ref'],
  ['a $ref to a list of itself', refTo('loops'), '$ref'],
  ['a keyword beside anyOf', { anyOf: [text, nothing], minLength: 1 }, 'minLength'],
];

describe.each(places)('the closed list of schema forms, $place', ({ at, hold, rows }) => {
  it.each(refusedForms)('G-021: %s fails and is named', (_, schema, keyword) => {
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

  const freeForms: [string, string, Json][] = [
    ['a map with typed values', 'object', { type: 'object', propertyNames: text, additionalProperties: whole }],
    ['an array of any objects', 'array<object>', listOf(anyObject)],
    ['an array of maps', 'array<object>', listOf({ type: 'object', additionalProperties: {} })],
    ['any object or null', 'object\\|null', { anyOf: [anyObject, nothing] }],
    ['a type list of object and null', 'object\\|null', { type: ['object', 'null'] }],
    ['an array or null', 'array<object>\\|null', { anyOf: [listOf(anyObject), nothing] }],
    ['an array of any objects or null', 'array<object\\|null>', listOf({ anyOf: [anyObject, nothing] })],
  ];

  it.each(freeForms)('G-021: %s fails without a reason', (_, type, schema) => {
    expect(problemsOf(hold(schema), rows(type))).toEqual([missing]);
  });

  it.each(freeForms)('G-021: %s passes with a reason', (_, type, schema) => {
    expect(problemsOf(hold(schema), rows(type, sentence))).toEqual([]);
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

const freeMade = { settings: {}, events: listOf(objectOf({ name: text, before: {}, after: { type: 'object' } })) };
const keyedReason = 'Free-form: each `key` has its own shape.';
const beforeReason = 'Free-form: `before`, every table has its own columns.';
const afterReason = 'Free-form: `after`, every table has its own columns.';
const eventKeys = '`name`, `before`, `after`.';
const eventRules = `${eventKeys} ${beforeReason} ${afterReason}`;
const settings = 'makeThing, response body, settings';
const events = 'makeThing, response body, events';
const notOneSentence = (sentence: string, where = events) =>
  `${where}: this is not one sentence of the form "Free-form: \`name\`, <reason>.": ${sentence}`;
const noSuchField = (name: string, where = events) =>
  `${where}: \`${name}\` has a "Free-form:" sentence and is no free-form field`;

describe('free-form fields', () => {
  it.each<[string, string, string, string[]]>([
    ['a reason for each', keyedReason, eventRules, []],
    ['no reason at the top level', '', eventRules, [needsReason(settings)]],
    ['an empty reason at the top level', 'Free-form: `key`.', eventRules, [needsReason(settings)]],
    ['words before the reason', `Any value. ${keyedReason}`, eventRules, [needsReason(settings)]],
    ['no reason for the second', keyedReason, `${eventKeys} ${beforeReason}`, [needsSentence(events, 'after')]],
    ['no reason for the first', keyedReason, `${eventKeys} ${afterReason}`, [needsSentence(events, 'before')]],
    [
      'one sentence for two fields',
      keyedReason,
      `${eventKeys} Free-form: \`before\`, \`after\`, both hold columns.`,
      [needsSentence(events, 'after')],
    ],
    [
      'an empty nested reason',
      keyedReason,
      `${eventKeys} ${beforeReason} Free-form: \`after\`, .`,
      [notOneSentence('Free-form: `after`, .'), needsSentence(events, 'after')],
    ],
    [
      'text after the last sentence',
      keyedReason,
      `${eventRules} See the audit page.`,
      [notOneSentence(`${afterReason} See the audit page.`), needsSentence(events, 'after')],
    ],
    [
      'a sentence for an ordinary field',
      keyedReason,
      `${eventRules} Free-form: \`name\`, it is a text.`,
      [noSuchField('name')],
    ],
    [
      'a sentence for no field',
      keyedReason,
      `${eventRules} Free-form: \`during\`, it is gone.`,
      [noSuchField('during')],
    ],
  ])('G-021: with %s', (_, settingsRules, eventsRules, expected) => {
    const rows = `| \`settings\` | object | yes | ${settingsRules} |\n| \`events\` | array<object> | yes | ${eventsRules} |`;

    expect(problemsOf(freeMade, rows)).toEqual(expected);
  });
});

describe('the sentence of a nested field at the top level', () => {
  it.each<[string, string, string, string[]]>([
    [
      'the sentence of a nested field at the top level',
      'Free-form: `change.payload`, source varies.',
      eventRules,
      [needsReason(settings), noSuchField('change.payload', settings)],
    ],
    [
      'two sentences of nested fields at the top level',
      'Free-form: `before`, source varies. Free-form: `gone`, source varies.',
      eventRules,
      [needsReason(settings), noSuchField('before', settings), noSuchField('gone', settings)],
    ],
    [
      'the sentence of a nested field without its full stop at the top level',
      'Free-form: `change.payload`, source varies',
      eventRules,
      [needsReason(settings), notOneSentence('Free-form: `change.payload`, source varies', settings)],
    ],
    ['only a name at the top level', 'Free-form: `payload`.', eventRules, [needsReason(settings)]],
    ['two names and no word at the top level', 'Free-form: `a` `b`', eventRules, [needsReason(settings)]],
    ['a reason that begins with a name', 'Free-form: `platform` determines the properties.', eventRules, []],
    ['a reason that begins with two names', 'Free-form: `platform` and `appVersion` set the keys.', eventRules, []],
    ['a reason in Ethiopic script after a name', 'Free-form: `platform` አማርኛ', eventRules, []],
    [
      'the sentence of a nested field after the reason at the top level',
      `${keyedReason} Free-form: \`payload\`, source varies.`,
      eventRules,
      [noSuchField('payload', settings)],
    ],
  ])('G-021: with %s', (_, settingsRules, eventsRules, expected) => {
    const rows = `| \`settings\` | object | yes | ${settingsRules} |\n| \`events\` | array<object> | yes | ${eventsRules} |`;

    expect(problemsOf(freeMade, rows)).toEqual(expected);
  });
});

it('G-021: the keys of an answer that holds a list of itself are compared too', () => {
  const made = sent({ responses: { 200: { content: { 'application/json': { schema: refTo('tree') } } } } });
  made.components.schemas.tree = objectOf({ name: text, children: listOf(refTo('tree')) });
  const rows = `${NAME_ROW}\n| \`children\` | array<object> | yes | \`name\` |`;

  expect(contractProblems(made, contractOf(rows))).toEqual([
    'makeThing, response body, children: the Rules cell does not list the key `children`',
  ]);
});

describe('a reason left behind', () => {
  it('G-021: a reason left behind by a top-level field that now has a type fails', () => {
    expect(problemsOf({ note: text }, `| \`note\` | string | yes | ${keyedReason} |`)).toEqual([
      'makeThing, response body, note: the Rules cell starts with "Free-form:" and the field is not free-form',
    ]);
  });

  it.each(['free-form: any text.', '**Free-form**: any text.', 'Free form: any text.'])(
    'G-021: a reason left behind in another spelling fails: %s',
    (rules) => {
      expect(problemsOf({ note: text }, `| \`note\` | string | yes | ${rules} |`)).toEqual([
        'makeThing, response body, note: the Rules cell is unreadable: a reason starts with exactly "Free-form:"',
      ]);
    },
  );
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

type FreeField = [id: string, section: Section, row: string, fieldInRow: string, operation: Operation];

const freeFields: FreeField[] = [
  ['createSession', 'Request body', 'device', '', operations.createSession],
  ['createCheckoutSession', 'Request body', 'deliveryWindow', '', operations.createCheckoutSession],
  ['setConfigValue', 'Request body', 'value', '', operations.setConfigValue],
  ['setConfigValue', 'Response body', 'value', '', operations.setConfigValue],
  ['getProduct', 'Response body', 'ratingSummary', '', operations.getProduct],
  ['setStaffRoles', 'Request body', 'assignments', 'scope', operations.setStaffRoles],
  ['getVariant', 'Response body', 'offers', 'garmentMeasurements', operations.getVariant],
  ['getVariantBySlug', 'Response body', 'offers', 'garmentMeasurements', operations.getVariantBySlug],
  ['listApprovals', 'Response body', 'items', 'payload', operations.listApprovals],
  ['listAuditLog', 'Response body', 'items', 'before', operations.listAuditLog],
  ['listAuditLog', 'Response body', 'items', 'after', operations.listAuditLog],
  ['listConfigValues', 'Response body', 'items', 'value', operations.listConfigValues],
];
const missingReason = (id: string, section: Section, row: string, field: string) => {
  const where = `${id}, ${section.toLowerCase()}, ${row}`;
  return field ? needsSentence(where, field) : needsReason(where);
};

describe('each free-form field of the Stage 0 contracts (T0-173)', () => {
  it.each(freeFields)('G-021: %s, %s, %s %s fails without its reason', async (id, section, row, field, operation) => {
    const documents = withRules(id, section, row, (rules) => (field ? withoutReason(rules, field) : ''));

    const problems = contractProblems(await registered(operation), documents);

    expect(problems).toContain(missingReason(id, section, row, field));
  });

  it.each(freeFields)('G-021: %s, %s, %s %s passes with its reason', async (id, section, row, field, operation) => {
    const documents = withRules(id, section, row, (rules) =>
      field ? `${withoutReason(rules, field)} Free-form: \`${field}\`, ${REASON}.` : `Free-form: ${REASON}.`,
    );

    const problems = contractProblems(await registered(operation), documents);

    const ofRow = `${id}, ${section.toLowerCase()}, ${row}: `;
    const refused =
      /: (?:this is not one sentence|the Rules cell is unreadable|the field is free-form)|is no free-form field$/;
    expect(problems).not.toContain(missingReason(id, section, row, field));
    expect(problems.filter((line) => line.startsWith(ofRow) && refused.test(line))).toEqual([]);
  });
});

it('G-021: a reason of createSession device may begin with the name of a field', async () => {
  const documents = withRules('createSession', 'Request body', 'device', () => 'Free-form: `platform` sets the keys.');

  const problems = contractProblems(await registered(operations.createSession), documents);

  expect(problems.filter((line) => line.startsWith('createSession, request body, device'))).toEqual([]);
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
  /** A missing reason does not count: the contract and schema of each also disagree on a field (T0-173). */
  const problemCount = async (operation: Operation) =>
    contractProblems(await registered(operation), written).filter((line) => !/ is free-form, so /.test(line)).length;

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

  const problems = contractProblems(await registered(...stage0), { contracts: {}, surface: '' });

  const undocumented = / has no (?:entry|row) /;
  expect(stage0.length).toBeGreaterThan(60);
  expect(problems.filter((line) => undocumented.test(line))).toHaveLength(2 * stage0.length);
  expect(problems.filter((line) => !undocumented.test(line))).toEqual([]);
});
