import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

test("homepage renders a valid frontend script", async () => {
  const response = await worker.fetch(new Request("https://nova.test/"), {});
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") || "", /text\/html/i);
  const html = await response.text();
  const match = html.match(/<script>([\s\S]*?)<\/script>/i);
  assert.ok(match, "homepage must contain its application script");
  assert.doesNotThrow(() => new Function(match[1]), "embedded browser JavaScript must parse");
});

test("unknown API routes return JSON 404", async () => {
  const response = await worker.fetch(new Request("https://nova.test/api/not-found"), {
    DB: {
      prepare() {
        return { run: async () => ({ success: true }) };
      }
    }
  });
  assert.equal(response.status, 404);
  assert.match(response.headers.get("content-type") || "", /application\/json/i);
});
