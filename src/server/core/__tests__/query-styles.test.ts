import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { buildQueryString, endpointToolToTool, QuerySerializationError, type InternalApiRequest } from '../index.js';

const decoded = (query: string) => decodeURIComponent(query.slice(1)).split('&');

describe('deepObject query parameters', () => {
  it('sends a nested filter in the bracket form PHP/Laravel reads', () => {
    const query = buildQueryString(
      { filter: { branch_key_customer: { eq: '1234' }, status: { in: ['Geöffnet'] } }, page: 2 },
      { filter: 'deepObject' },
    );
    expect(decoded(query)).toEqual([
      'filter[branch_key_customer][eq]=1234',
      'filter[status][in][]=Geöffnet',
      'page=2',
    ]);
    // URLSearchParams encodes the brackets and the umlaut; a server decodes them back.
    expect(query).toBe('?filter%5Bbranch_key_customer%5D%5Beq%5D=1234&filter%5Bstatus%5D%5Bin%5D%5B%5D=Ge%C3%B6ffnet&page=2');
  });

  it('repeats a list of scalars, indexes a list of objects and leaves out null and undefined', () => {
    const query = buildQueryString(
      { filter: { tags: ['a', 'b', null], rows: [{ id: 1 }, { id: 2 }], empty: '', gone: undefined, none: null, flag: false } },
      { filter: 'deepObject' },
    );
    expect(decoded(query)).toEqual([
      'filter[tags][]=a',
      'filter[tags][]=b',
      'filter[rows][0][id]=1',
      'filter[rows][1][id]=2',
      'filter[empty]=',
      'filter[flag]=false',
    ]);
  });

  it('sends a scalar of a deepObject parameter under its plain name', () => {
    expect(buildQueryString({ filter: 'open' }, { filter: 'deepObject' })).toBe('?filter=open');
  });

  it('refuses an object without a declared style instead of sending [object Object]', () => {
    expect(() => buildQueryString({ filter: { status: 'open' } })).toThrow(QuerySerializationError);
    expect(() => buildQueryString({ ids: [{ id: 1 }] })).toThrow(/ids/);
    // An inherited key of the style map is no declaration.
    expect(() => buildQueryString({ constructor: { a: 1 } })).toThrow(QuerySerializationError);
  });

  it('keeps the form of scalars and lists of scalars', () => {
    expect(buildQueryString({ status: 'open', ids: [1, 2] })).toBe('?status=open&ids=1&ids=2');
    expect(buildQueryString({})).toBe('');
  });
});

describe('endpointToolToTool queryStyles', () => {
  const definition = {
    id: 'branches.list',
    toolName: 'branches_list',
    description: 'List branches',
    method: 'GET' as const,
    path: '/api/sdv/branches',
    inputSchema: z.object({ filter: z.record(z.string(), z.unknown()).optional() }),
  };

  it('sends the declared deepObject parameter in the request path', async () => {
    const requests: InternalApiRequest[] = [];
    const tool = endpointToolToTool({ ...definition, queryStyles: { filter: 'deepObject' } });
    await tool.execute(
      { filter: { branch_key_customer: { eq: '1234' }, status: { in: ['Geöffnet'] } } },
      {
        currentDate: new Date(0),
        locale: 'de-DE',
        callEndpoint: async (request: InternalApiRequest) => {
          requests.push(request);
          return { ok: true, status: 200, data: [] };
        },
      } as never,
    );
    expect(requests).toHaveLength(1);
    expect(requests[0]!.body).toBeUndefined();
    const [path, query] = requests[0]!.path.split('?');
    expect(path).toBe('/api/sdv/branches');
    expect(decoded(`?${query}`)).toEqual(['filter[branch_key_customer][eq]=1234', 'filter[status][in][]=Geöffnet']);
  });

  it('refuses the call when an undeclared object would reach the query', async () => {
    let called = false;
    const tool = endpointToolToTool(definition);
    await expect(tool.execute({ filter: { status: 'open' } }, {
      currentDate: new Date(0),
      locale: 'de-DE',
      callEndpoint: async () => { called = true; return { ok: true, status: 200, data: [] }; },
    } as never)).rejects.toThrow(QuerySerializationError);
    expect(called).toBe(false);
  });

  it.each([
    ['an unknown style', { filter: 'form' }],
    ['an empty name', { '': 'deepObject' }],
    ['a list', ['deepObject']],
    ['a string', 'deepObject'],
  ])('rejects %s', (_label, queryStyles) => {
    expect(() => endpointToolToTool({ ...definition, queryStyles: queryStyles as never })).toThrow(/queryStyles/);
  });
});
