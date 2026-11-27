import assert from "node:assert/strict";
import { test } from "node:test";

import {
  apiRequest,
  ApiError,
  configureApiSession,
  setAccessToken,
} from "./client";

test("retries an authenticated request after rotating the session", async () => {
  const originalFetch = globalThis.fetch;
  let requestCount = 0;
  globalThis.fetch = async (_input, init) => {
    requestCount += 1;
    if (requestCount === 1) {
      return new Response(
        JSON.stringify({ code: "unauthorized", message: "Expired" }),
        {
          status: 401,
          headers: { "Content-Type": "application/json" },
        },
      );
    }
    assert.equal(
      new Headers(init?.headers).get("Authorization"),
      "Bearer fresh-access",
    );
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  setAccessToken("expired-access");
  configureApiSession(
    async () => {
      setAccessToken("fresh-access");
      return true;
    },
    async () => {},
  );

  try {
    const result = await apiRequest<{ ok: boolean }>("/me");
    assert.deepEqual(result, { ok: true });
    assert.equal(requestCount, 2);
  } finally {
    globalThis.fetch = originalFetch;
    setAccessToken(null);
    configureApiSession(null, null);
  }
});

test("clears the session after refresh is rejected and preserves the API error", async () => {
  const originalFetch = globalThis.fetch;
  let expiredCount = 0;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        code: "unauthorized",
        message: "Authentication is required.",
      }),
      {
        status: 401,
        headers: { "Content-Type": "application/json" },
      },
    );
  configureApiSession(
    async () => false,
    async () => {
      expiredCount += 1;
    },
  );

  try {
    await assert.rejects(apiRequest("/me"), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 401);
      return true;
    });
    assert.equal(expiredCount, 1);
  } finally {
    globalThis.fetch = originalFetch;
    setAccessToken(null);
    configureApiSession(null, null);
  }
});
