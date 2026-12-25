/* Reads a zip the way any program would, for the tests: the names and contents, with every length and checksum
   held against what the zip says about itself. Only for files that are stored as they are, without compression. */
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';

/** { name: bytes }, in the order of the zip. */
export function unzip(bytes) {
  const b = Buffer.from(bytes), end = b.length - 22, out = {};
  assert.equal(b.readUInt32LE(end), 0x06054B50, 'it ends with the list of contents');
  const n = b.readUInt16LE(end + 10), size = b.readUInt32LE(end + 12), from = b.readUInt32LE(end + 16);
  assert.equal(from + size, end, 'the list is where the zip says');
  for (let i = 0, at = from; i < n; i++) {
    assert.equal(b.readUInt32LE(at), 0x02014B50);
    const [flags, method] = [b.readUInt16LE(at + 8), b.readUInt16LE(at + 10)], crc = b.readUInt32LE(at + 16), length = b.readUInt32LE(at + 24), nameLength = b.readUInt16LE(at + 28), start = b.readUInt32LE(at + 42);
    const name = b.toString('utf8', at + 46, at + 46 + nameLength), data = b.subarray(start + 30 + nameLength, start + 30 + nameLength + length);
    assert.equal(b.readUInt32LE(start), 0x04034B50, name);
    assert.equal(b.toString('utf8', start + 30, start + 30 + nameLength), name, 'the same name in both places');
    assert.ok(flags & 0x0800, 'names are in UTF-8');
    assert.equal(method, 0);
    assert.equal(crc32(data), crc, `${name} is whole`);
    assert.ok(!Object.hasOwn(out, name), `${name} is there twice`);
    out[name] = data;
    at += 46 + nameLength + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
  }
  return out;
}

/** Checks that a text is well-formed XML: every tag is closed, in the right order, and nothing is in it that XML
    can't hold. */
export function wellFormed(xml, name = 'the file') {
  const text = String(xml), open = [];
  assert.match(text, /^<\?xml version="1\.0" encoding="UTF-8" standalone="yes"\?>\n</, name);
  assert.doesNotMatch(text, /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])/, name);
  const body = text.replace(/^<\?xml[^>]*\?>/, '');
  let last = 0;
  for (const m of body.matchAll(/<(\/?)([\w:]+)((?:\s+[\w:]+="[^"<]*")*)\s*(\/?)>/g)) {
    const between = body.slice(last, m.index);
    assert.doesNotMatch(between, /[<>]|&(?!(?:amp|lt|gt|quot|apos|#\d+);)/, `${name}: ${between.slice(0, 80)}`);
    last = m.index + m[0].length;
    if (m[1]) assert.equal(open.pop(), m[2], `${name}: </${m[2]}>`);
    else if (!m[4]) open.push(m[2]);
  }
  assert.deepEqual([open, body.slice(last).trim()], [[], ''], name);
}
