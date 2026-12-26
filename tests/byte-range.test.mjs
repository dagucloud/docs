import assert from "node:assert/strict";
import test from "node:test";

import { withByteRange } from "../byte-range.js";

// Answers a request for a ten-byte file.
function get(headers = {}, contentType = "video/mp4") {
  return withByteRange(
    new Request("https://dagu.sh/film.mp4", { headers }),
    new Response("0123456789", {
      headers: { "Content-Type": contentType, ETag: '"v1"' },
    }),
  );
}

test("a video request with a range gets that part", async () => {
  for (const [range, contentRange, body] of [
    ["bytes=2-4", "bytes 2-4/10", "234"],
    ["bytes=7-", "bytes 7-9/10", "789"],
    ["bytes=-3", "bytes 7-9/10", "789"],
    ["bytes=8-99", "bytes 8-9/10", "89"],
    ["bytes=0-", "bytes 0-9/10", "0123456789"],
  ]) {
    const response = await get({ Range: range });

    assert.equal(response.status, 206, range);
    assert.equal(response.headers.get("Content-Range"), contentRange);
    assert.equal(await response.text(), body);
  }
});

test("a range past the end of the video is refused with its size", async () => {
  const response = await get({ Range: "bytes=10-" });

  assert.equal(response.status, 416);
  assert.equal(response.headers.get("Content-Range"), "bytes */10");
});

test("a video request gets the whole file without a usable range", async () => {
  for (const headers of [
    {},
    { Range: "bytes=0-1,4-5" },
    // The part belongs to a file that has changed since.
    { Range: "bytes=2-4", "If-Range": '"v0"' },
  ]) {
    const response = await get(headers);

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Accept-Ranges"), "bytes");
    assert.equal(await response.text(), "0123456789");
  }
});

test("a file that is not a video ignores the range", async () => {
  const response = await get({ Range: "bytes=2-4" }, "text/html");

  assert.equal(response.status, 200);
  assert.equal(await response.text(), "0123456789");
});
