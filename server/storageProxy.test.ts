import { afterEach, describe, expect, it, vi } from "vitest";
import { registerStorageProxy } from "./_core/storageProxy";

type RegisteredHandler = (req: { params: Record<string, string> }, res: {
  status: (code: number) => { send: (body: string) => void };
  set: (name: string, value: string) => void;
  redirect: (status: number, url: string) => void;
}) => Promise<void>;

function registerHandler() {
  let handler: RegisteredHandler | undefined;
  registerStorageProxy({
    get: (_path: string, callback: RegisteredHandler) => {
      handler = callback;
    },
  } as never);

  if (!handler) throw new Error("storage proxy handler was not registered");
  return handler;
}

describe("storage media proxy", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses a short private cache window for signed asset redirects", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ url: "https://cdn.example.test/signed-asset" }),
    }));

    const headers: Record<string, string> = {};
    const redirects: Array<{ status: number; url: string }> = [];
    const handler = registerHandler();

    await handler(
      { params: { 0: "icon_city_low_dae327a8.png" } },
      {
        status: () => ({ send: () => undefined }),
        set: (name, value) => { headers[name] = value; },
        redirect: (status, url) => { redirects.push({ status, url }); },
      },
    );

    expect(headers["Cache-Control"]).toBe("private, max-age=120, stale-while-revalidate=30");
    expect(redirects).toEqual([{ status: 307, url: "https://cdn.example.test/signed-asset" }]);
  });
});
