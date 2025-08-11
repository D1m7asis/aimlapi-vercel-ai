import { describe, it, expect, vi } from 'vitest';
import { createAIMLAPI } from '../../src/aimlapi-provider';

const ok = (json: any, init: Partial<ResponseInit> = {}) =>
  new Response(JSON.stringify(json), {
    status: init.status ?? 200,
    headers: { 'content-type': 'application/json', ...(init.headers || {}) },
  });

describe('edge-runtime smoke', () => {
  it('constructs provider and runs image model with injected fetch (edge env)', async () => {
    const fetchMock = vi.fn(async () => ok({ data: [{ b64_json: 'EDGE_IMG' }] }));
    const p = createAIMLAPI({ apiKey: 'sk-edge', fetch: fetchMock as any });

    const res = await p.imageModel('flux-pro').doGenerate({
      prompt: 'edge balloon',
      n: 1,
      headers: {},
      providerOptions: {},
    } as any);

    expect(res.images[0]).toBe('EDGE_IMG');
    expect(fetchMock).toHaveBeenCalledOnce();

    const url = fetchMock.mock.calls[0][0] as string;
    expect(url).toMatch(/\/images\/generations$/);
  });

  it('chat model sends correct request shape and succeeds with injected fetch (edge env)', async () => {
    const fetchMock = vi.fn(async () =>
      ok({
        id: 'cmpl-edge',
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: 'deepseek-chat',
        choices: [
          { index: 0, message: { role: 'assistant', content: 'hello from edge' }, finish_reason: 'stop' },
        ],
      }),
    );

    const p = createAIMLAPI({ apiKey: 'sk-edge', fetch: fetchMock as any });

    const model: any = p.chat('deepseek-chat');
    const res = await model.doGenerate({
      prompt: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
      headers: {},
      abortSignal: undefined,
      providerOptions: {},
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    const url = fetchMock.mock.calls[0][0] as string;
    const init = fetchMock.mock.calls[0][1] as RequestInit;

    expect(url).toMatch(/^https?:\/\/.+\/v1\/chat\/completions$/);

    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({
      model: 'deepseek-chat',
      messages: [
        { role: 'user', content: 'hi' },
      ],
    });

    expect(res).toBeTruthy();
  });
});
