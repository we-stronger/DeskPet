const fs = require("node:fs");
const { randomUUID } = require("node:crypto");

function readIfPresent(file) {
  try { return fs.readFileSync(file); } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return null;
  }
}

function writeAtomically(file, contents) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temporary, contents, { flag: "wx", flush: true });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

function recoverInterruptedRestore(pendingPath, targets) {
  const journalPath = `${pendingPath}.journal`;
  const journal = readIfPresent(journalPath);
  if (!journal) return;
  // Removing the pending file commits both writes. Until then, roll them back together.
  if (fs.existsSync(pendingPath)) {
    const snapshot = JSON.parse(journal.toString("utf8"));
    if (snapshot.version !== 1 || !Array.isArray(snapshot.previous)
        || snapshot.previous.length !== targets.length
        || snapshot.previous.some(value => value !== null && (typeof value !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)))) {
      throw new Error("invalid-restore-journal");
    }
    snapshot.previous.forEach((value, index) => {
      if (value === null) fs.rmSync(targets[index], { force: true });
      else writeAtomically(targets[index], Buffer.from(value, "base64"));
    });
  }
  fs.unlinkSync(journalPath);
}

function applyRestoreTransaction(pendingPath, targets, apply) {
  const journalPath = `${pendingPath}.journal`;
  const previous = targets.map(file => readIfPresent(file)?.toString("base64") ?? null);
  if (fs.existsSync(journalPath)) throw new Error("unresolved-restore-journal");
  writeAtomically(journalPath, JSON.stringify({ version: 1, previous }));
  let result;
  try {
    result = apply();
    fs.unlinkSync(pendingPath);
  } catch (error) {
    recoverInterruptedRestore(pendingPath, targets);
    throw error;
  }
  // If cleanup fails after commit, the next startup can safely discard the journal.
  try { fs.unlinkSync(journalPath); } catch { }
  return result;
}

module.exports = { applyRestoreTransaction, recoverInterruptedRestore };
