import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createAIMLAPI } from '../../src/aimlapi-provider';
import { generateText } from 'ai';

const ok = (json: any, init: Partial<ResponseInit> = {}) =>
  new Response(JSON.stringify(json), {
    status: init.status ?? 200,
    headers: { 'content-type': 'application/json', ...(init.headers || {}) },
  });

function getHeader(headersLike: Headers | Record<string, string | undefined> | null | undefined, name: string) {
  if (!headersLike) return null;
  if (typeof (headersLike as any).get === 'function') {
    return (headersLike as Headers).get(name);
  }
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headersLike as Record<string, string | undefined>)) {
    if (k.toLowerCase() === lower) return v ?? null;
  }
  return null;
}

describe('AIMLAPI Provider – construction & chat/completion flows (mocked)', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
  });

  it('creates all model types', () => {
    const p = createAIMLAPI({ apiKey: 'test' });
    expect(p).toBeTruthy();
    expect(p.chat('deepseek-chat')).toBeTruthy();
    expect(p.completion('gpt-3.5-turbo-instruct')).toBeTruthy();
    expect(p.languageModel('deepseek-chat')).toBeTruthy();
    expect(p.textEmbeddingModel('text-embedding-3-small')).toBeTruthy();
    expect(p.imageModel('flux-pro')).toBeTruthy();
  });

  it('chat: generateText returns content and hits baseURL', async () => {
    fetchMock.mockResolvedValueOnce(
      ok({
        id: 'cmpl-123',
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: 'deepseek-chat',
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: 'pong' },
            finish_reason: 'stop',
          },
        ],
      }),
    );

    const p = createAIMLAPI({
      apiKey: 'sk-test',
      baseURL: 'https://api.aimlapi.com/v1/',
      fetch: fetchMock as any,
    });

    const { text } = await generateText({
      model: p.chat('deepseek-chat'),
      prompt: 'ping',
    });

    expect(text).toBe('pong');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = fetchMock.mock.calls[0][0] as string;
    expect(url.startsWith('https://api.aimlapi.com/v1/')).toBe(true);
  });

  it('completion: generateText works (mocked)', async () => {
    fetchMock.mockResolvedValueOnce(
      ok({
        id: 'cmpl-456',
        object: 'text_completion',
        created: Math.floor(Date.now() / 1000),
        model: 'gpt-3.5-turbo-instruct',
        choices: [{ index: 0, text: 'completed', finish_reason: 'stop' }],
      }),
    );

    const p = createAIMLAPI({
      apiKey: 'sk-test',
      fetch: fetchMock as any,
    });

    const { text } = await generateText({
      model: p.completion('gpt-3.5-turbo-instruct'),
      prompt: 'complete this',
    });

    expect(text).toContain('completed');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('strict headers: contains Authorization and X-Title', async () => {
    fetchMock.mockResolvedValueOnce(
      ok({
        id: 'cmpl-789',
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: 'deepseek-chat',
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: 'ok' },
            finish_reason: 'stop',
          },
        ],
      }),
    );

    const p = createAIMLAPI({
      apiKey: 'sk-test',
      fetch: fetchMock as any,
      headers: () => ({ 'X-Custom': 'yes', Optional: undefined }),
    });

    await generateText({
      model: p.chat('deepseek-chat'),
      prompt: 'hello',
    });

    const init = fetchMock.mock.calls[0][1] as RequestInit;
    const headers = new Headers(init.headers as HeadersInit);
    expect(headers.get('authorization')).toMatch(/^Bearer /i);
    expect(headers.get('x-title')).toBe('vercel');
    expect(headers.get('x-custom')).toBe('yes');
    expect(headers.get('optional')).toBeNull();
  });

  it('respects baseURL without trailing slash (url join)', async () => {
    fetchMock.mockResolvedValueOnce(
      ok({
        id: 'cmpl-1',
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: 'deepseek-chat',
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: 'ok' },
            finish_reason: 'stop',
          },
        ],
      }),
    );

    const p = createAIMLAPI({
      apiKey: 'sk',
      baseURL: 'https://api.aimlapi.com/v1',
      fetch: fetchMock as any,
    });

    await generateText({
      model: p.chat('deepseek-chat'),
      prompt: 'hello',
    });

    const url = fetchMock.mock.calls[0][0] as string;
    expect(url.startsWith('https://api.aimlapi.com/v1/')).toBe(true);
  });

  it('edge compatibility: constructing provider does not throw', () => {
    const p = createAIMLAPI({ apiKey: 'test' });
    expect(() => p.chat('deepseek-chat')).not.toThrow();
  });

  it('image: response.headers are forwarded (Headers or plain object)', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: [{ b64_json: 'IMG' }] }), {
        status: 200,
        headers: { 'x-ratelimit-remaining': '99', 'content-type': 'application/json' },
      }),
    );

    const p = createAIMLAPI({ apiKey: 'sk', fetch: fetchMock as any });
    const res = await p.imageModel('flux-pro').doGenerate({
      prompt: 'hdrs',
      n: 1,
      headers: {},
      providerOptions: {},
    } as any);

    const remaining = getHeader(res.response.headers as any, 'x-ratelimit-remaining');
    expect(remaining).toBe('99');
  });
});
