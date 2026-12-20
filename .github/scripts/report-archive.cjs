const { execFileSync } = require("node:child_process");

function readArchive(archive, entries, archiveLimit) {
  if (
    !(Buffer.isBuffer(archive) || archive instanceof ArrayBuffer) ||
    archive.byteLength > archiveLimit
  )
    throw new Error("Invalid report archive size or type.");
  // Read only allowed entries in memory, with no extraction or import of artefact code.
  const json = execFileSync(
    process.platform === "win32" ? "python" : "python3",
    [
      "-I",
      "-c",
      `
import io, json, stat, sys, zipfile
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as archive:
    entries = archive.infolist()
    if len(entries) > 4096:
        raise ValueError()
    output = {}
    total = 0
    for key, name in json.loads(sys.argv[1]).items():
        matches = [entry for entry in entries if entry.filename == name]
        if not matches:
            continue
        if len(matches) != 1:
            raise ValueError()
        entry = matches[0]
        total += entry.file_size
        if (entry.file_size > 4194304 or total > 8388608
                or stat.S_ISLNK(entry.external_attr >> 16)
                or entry.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED)):
            raise ValueError()
        try:
            output[key] = archive.read(entry).decode("utf-8")
        except UnicodeDecodeError:
            continue
    sys.stdout.buffer.write(json.dumps(output, ensure_ascii=False).encode("utf-8"))
`,
      JSON.stringify(entries),
    ],
    {
      input: Buffer.from(archive),
      env: { PATH: process.env.PATH },
      stdio: ["pipe", "pipe", "ignore"],
      timeout: 5000,
      maxBuffer: archiveLimit,
    },
  );
  const reports = {};
  for (const [key, value] of Object.entries(JSON.parse(json.toString("utf8")))) {
    try {
      reports[key] = JSON.parse(value);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  return reports;
}

module.exports = { readArchive };
