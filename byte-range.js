/**
 * Answers a request for part of a video with that part. Static assets on
 * Cloudflare ignore the Range header, so a player cannot jump past what it has
 * loaded, and Safari expects a server of videos to support ranges.
 *
 * Any other request gets the response as it is.
 */
export async function withByteRange(request, response) {
  if (
    response.status !== 200 ||
    !response.headers.get("Content-Type")?.startsWith("video/")
  ) {
    return response;
  }

  const headers = new Headers(response.headers);
  headers.set("Accept-Ranges", "bytes");

  const range = request.headers.get("Range")?.match(/^bytes=(\d*)-(\d*)$/);
  const ifRange = request.headers.get("If-Range");
  const changed = ifRange !== null && ifRange !== headers.get("ETag");
  if (request.method !== "GET" || !range || changed) {
    return new Response(response.body, { headers });
  }

  // The assets binding does not tell the size of a file, which the answer has
  // to state, so the file is read whole. Assets are at most 25 MiB.
  const file = await response.arrayBuffer();
  const size = file.byteLength;
  const [, first, last] = range;
  // "bytes=-500" asks for the last 500 bytes.
  const start = first ? Number(first) : Math.max(size - Number(last), 0);
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1;
  if (start > end) {
    headers.set("Content-Range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }

  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  return new Response(new Uint8Array(file, start, end - start + 1), {
    status: 206,
    headers,
  });
}
