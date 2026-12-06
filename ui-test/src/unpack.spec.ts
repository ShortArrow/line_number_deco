import * as assert from "assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as zlib from "zlib";
import { Unpack } from "vscode-extension-tester/out/util/unpack";

/** One regular file of a test archive. */
interface ArchiveFile {
  name: string;
  mode: number;
  content: string;
}

/** Writes `value` as a NUL-terminated octal field of `width` bytes. */
function octal(value: number, width: number): string {
  return value.toString(8).padStart(width - 1, "0") + "\0";
}

/**
 * Encodes `files` as a gzipped ustar archive.
 *
 * The archive is built here rather than by the tar package, so the
 * fixture does not change when the package under test does.
 */
function gzippedTar(files: ArchiveFile[]): Buffer {
  const blocks: Buffer[] = [];
  for (const file of files) {
    const body = Buffer.from(file.content, "utf8");
    const header = Buffer.alloc(512);
    header.write(file.name, 0, 100, "utf8");
    header.write(octal(file.mode, 8), 100, "ascii");
    header.write(octal(0, 8), 108, "ascii");
    header.write(octal(0, 8), 116, "ascii");
    header.write(octal(body.length, 12), 124, "ascii");
    header.write(octal(0, 12), 136, "ascii");
    header.write(" ".repeat(8), 148, "ascii");
    header.write("0", 156, "ascii");
    header.write("ustar\0", 257, "ascii");
    header.write("00", 263, "ascii");
    const checksum = header.reduce((sum, byte) => sum + byte, 0);
    header.write(checksum.toString(8).padStart(6, "0") + "\0 ", 148, "ascii");
    blocks.push(header, body, Buffer.alloc((512 - (body.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return zlib.gzipSync(Buffer.concat(blocks));
}

describe("ExTester's unpacking of a .tar.gz", function () {
  let workDir: string;

  beforeEach(function () {
    workDir = fs.mkdtempSync(path.join(os.tmpdir(), "unpack-spec-"));
  });

  afterEach(function () {
    fs.rmSync(workDir, { recursive: true, force: true });
  });

  it("writes each file's content under the destination", async function () {
    const archive = path.join(workDir, "code.tar.gz");
    fs.writeFileSync(archive, gzippedTar([
      { name: "VSCode-linux-x64/resources/app/package.json", mode: 0o644, content: '{"name":"code"}' },
    ]));
    const destination = path.join(workDir, "out");

    await Unpack.unpack(archive, destination);

    const written = fs.readFileSync(path.join(destination, "VSCode-linux-x64/resources/app/package.json"), "utf8");
    assert.strictEqual(written, '{"name":"code"}');
  });

  it("keeps the executable bit of the code binary", async function () {
    if (process.platform === "win32") {
      this.skip();
    }
    const archive = path.join(workDir, "code.tar.gz");
    fs.writeFileSync(archive, gzippedTar([
      { name: "VSCode-linux-x64/code", mode: 0o755, content: "#!/bin/sh\n" },
    ]));
    const destination = path.join(workDir, "out");

    await Unpack.unpack(archive, destination);

    const mode = fs.statSync(path.join(destination, "VSCode-linux-x64/code")).mode;
    assert.strictEqual(mode & 0o111, 0o111);
  });
});
