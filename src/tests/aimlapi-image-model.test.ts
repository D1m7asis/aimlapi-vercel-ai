import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AimlapiImageModel } from '../../src/aimlapi-image-model';
import type { AIMLAPIImageModelId } from '../../src/aimlapi-image-settings';
import type { FetchFunction } from '@ai-sdk/provider-utils';

const ok = (json: any, init: Partial<ResponseInit> = {}) =>
  new Response(JSON.stringify(json), {
    status: init.status ?? 200,
    headers: { 'content-type': 'application/json', ...(init.headers || {}) },
  });

const err = (json: any, init: Partial<ResponseInit> = {}) =>
  new Response(JSON.stringify(json), {
    status: init.status ?? 400,
    headers: { 'content-type': 'application/json', ...(init.headers || {}) },
  });

function makeModel(fetchMock: FetchFunction) {
  const modelId: AIMLAPIImageModelId = 'flux-pro';
  const settings = {};
  const config = {
    provider: 'aimlapi.image',
    baseURL: 'https://api.aimlapi.com/v1',
    headers: () => ({ Authorization: 'Bearer test', 'X-Title': 'vercel' }),
    fetch: fetchMock,
    _internal: { currentDate: () => new Date('2024-01-01T00:00:00Z') },
  };
  return new AimlapiImageModel(modelId, settings, config as any);
}

describe('AimlapiImageModel.doGenerate (unit, direct)', () => {
  let fetchMock: any;

  beforeEach(() => {
    fetchMock = vi.fn();
  });

  it('should pass the correct parameters including aspect ratio and seed', async () => {
    fetchMock.mockResolvedValueOnce(ok({ data: [{ b64_json: 'IMG' }] }));

    const m = makeModel(fetchMock);
    await m.doGenerate({
      prompt: 'hello',
      n: 1,
      aspectRatio: '16:9',
      seed: 42,
      headers: {},
      providerOptions: {},
    } as any);

    const url = fetchMock.mock.calls[0][0] as string;
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(url).toBe('https://api.aimlapi.com/v1/images/generations');

    const body = JSON.parse(init.body as string);
    expect(body.model).toBe('flux-pro');
    expect(body.prompt).toBe('hello');
    expect(body.aspect_ratio).toBe('16:9');
    expect(body.seed).toBe(42);
  });

  it('should call the correct url', async () => {
    fetchMock.mockResolvedValueOnce(ok({ data: [{ b64_json: 'IMG' }] }));
    const m = makeModel(fetchMock);
    await m.doGenerate({ prompt: 'u', n: 1, headers: {}, providerOptions: {} } as any);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = fetchMock.mock.calls[0][0] as string;
    expect(url).toBe('https://api.aimlapi.com/v1/images/generations');
  });

  it('should pass headers', async () => {
    fetchMock.mockResolvedValueOnce(ok({ data: [{ b64_json: 'IMG' }] }));
    const m = makeModel(fetchMock);
    await m.doGenerate({
      prompt: 'hdrs',
      n: 1,
      headers: { 'X-Another': '1' },
      providerOptions: {},
    } as any);

    const init = fetchMock.mock.calls[0][1] as RequestInit;
    const headers = new Headers(init.headers as HeadersInit);
    expect(headers.get('authorization')).toBe('Bearer test');
    expect(headers.get('x-title')).toBe('vercel');
    expect(headers.get('x-another')).toBe('1');
  });

  it('should handle API errors', async () => {
    fetchMock.mockResolvedValueOnce(
      err({ error: { message: 'Bad Request', code: 'bad', type: 'invalid' } }, { status: 400 }),
    );

    const m = makeModel(fetchMock);
    await expect(
      m.doGenerate({
        prompt: 'err',
        n: 1,
        headers: {},
        providerOptions: {},
      } as any),
    ).rejects.toMatchObject({ message: expect.stringMatching(/bad request/i) });
  });

  it('should respect the abort signal', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementationOnce(async () => {
      controller.abort();
      throw new DOMException('This operation was aborted', 'AbortError');
    });

    const m = makeModel(fetchMock);
    await expect(
      m.doGenerate({
        prompt: 'abort',
        n: 1,
        headers: {},
        providerOptions: {},
        abortSignal: controller.signal,
      } as any),
    ).rejects.toThrow(/aborted/i);
  });

  it('response metadata > should include timestamp, headers and modelId in response', async () => {
    fetchMock.mockResolvedValueOnce(
      ok({ data: [{ b64_json: 'IMG' }] }, { headers: { 'x-ratelimit-remaining': '50' } }),
    );

    const m = makeModel(fetchMock);
    const res = await m.doGenerate({
      prompt: 'meta',
      n: 1,
      headers: {},
      providerOptions: {},
    } as any);

    expect(res.response.modelId).toBe('flux-pro');
    expect(res.response.timestamp).toEqual(new Date('2024-01-01T00:00:00Z'));

    const headersLike = res.response.headers as any;
    const remaining =
      typeof headersLike?.get === 'function'
        ? headersLike.get('x-ratelimit-remaining')
        : headersLike?.['x-ratelimit-remaining'] ?? headersLike?.['X-RateLimit-Remaining'];
    expect(remaining).toBe('50');
  });

  it('should include width/height when size is provided', async () => {
    fetchMock.mockResolvedValueOnce(ok({ data: [{ b64_json: 'IMG' }] }));

    const m = makeModel(fetchMock);
    await m.doGenerate({
      prompt: 'size',
      n: 1,
      size: '640x480',
      headers: {},
      providerOptions: {},
    } as any);

    const init = fetchMock.mock.calls[0][1] as RequestInit;
    const body = JSON.parse(init.body as string);
    expect(body.width).toBe(640);
    expect(body.height).toBe(480);
  });
});
