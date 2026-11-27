const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { actions, builtinPetSkins, frameAssetPath, isCustomPetSkin } = require("../renderer/action-config");

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_INPUT_DIMENSION = 2048;
const MAX_CUSTOM_PETS = 24;
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function isSupportedPng(data) {
  if (!Buffer.isBuffer(data) || data.length < 33 || data.length > MAX_FILE_BYTES
    || !data.subarray(0, 8).equals(PNG_SIGNATURE) || data.readUInt32BE(8) !== 13
    || data.toString("ascii", 12, 16) !== "IHDR") return false;
  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);
  return width > 0 && height > 0 && width <= MAX_INPUT_DIMENSION && height <= MAX_INPUT_DIMENSION;
}

function createPetLibrary({ directory, nativeImage }) {
  const builtin = Object.entries(builtinPetSkins).map(([id, name]) => ({
    id, name, preview: frameAssetPath("../../frames", actions.idle, "idle", 1, id),
  }));
  const getPath = (id, extension) => path.join(directory, `${id}.${extension}`);

  function readCustomPet(id) {
    if (!isCustomPetSkin(id)) return null;
    try {
      const metadata = fs.lstatSync(getPath(id, "json"));
      const image = fs.lstatSync(getPath(id, "png"));
      if (!metadata.isFile() || metadata.size > 1024 || !image.isFile() || image.size > MAX_FILE_BYTES) return null;
      const { name } = JSON.parse(fs.readFileSync(getPath(id, "json"), "utf8"));
      return typeof name === "string" && name ? { id, name, custom: true } : null;
    } catch {
      return null;
    }
  }

  function list() {
    let names;
    try {
      names = fs.readdirSync(directory);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      names = [];
    }
    const custom = names.filter(name => name.endsWith(".json"))
      .map(name => readCustomPet(name.slice(0, -5))).filter(Boolean);
    return [...builtin, ...custom.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"))];
  }

  async function importPng(source) {
    const stats = await fs.promises.stat(source);
    if (!stats.isFile() || stats.size > MAX_FILE_BYTES) return { success: false, error: "invalid-image" };
    const data = await fs.promises.readFile(source);
    if (!isSupportedPng(data)) return { success: false, error: "invalid-image" };
    let image = nativeImage.createFromBuffer(data);
    if (image.isEmpty()) return { success: false, error: "invalid-image" };
    const { width, height } = image.getSize();
    const scale = Math.min(1, 512 / Math.max(width, height));
    if (scale < 1) {
      image = image.resize({ width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) });
    }
    const bitmap = image.toBitmap();
    if (!bitmap.some((channel, index) => index % 4 === 3 && channel >= 16)) {
      return { success: false, error: "invalid-image" };
    }
    if (list().filter(item => item.custom).length >= MAX_CUSTOM_PETS) {
      return { success: false, error: "library-full" };
    }
    const id = `custom-${randomUUID().replaceAll("-", "")}`;
    const name = Array.from(path.basename(source, path.extname(source)).replace(/[\x00-\x1f\x7f]/g, "").trim()).slice(0, 44).join("") || "自定义宠物";
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(getPath(id, "png"), image.toPNG(), { flag: "wx" });
    try {
      fs.writeFileSync(getPath(id, "json"), JSON.stringify({ name }), { flag: "wx" });
    } catch (error) {
      fs.rmSync(getPath(id, "png"), { force: true });
      throw error;
    }
    return { success: true, id };
  }

  function imageData(id) {
    if (!readCustomPet(id)) return null;
    return `data:image/png;base64,${fs.readFileSync(getPath(id, "png")).toString("base64")}`;
  }

  function remove(id) {
    if (!readCustomPet(id)) return false;
    fs.unlinkSync(getPath(id, "png"));
    fs.unlinkSync(getPath(id, "json"));
    return true;
  }

  return { list, importPng, imageData, remove, has: id => builtin.some(item => item.id === id) || Boolean(readCustomPet(id)) };
}

module.exports = { createPetLibrary, isSupportedPng };
