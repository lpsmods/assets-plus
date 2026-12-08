import fs from "fs";
import path from "path";
import JSON5 from "json5";

type JsonObject = Record<string, unknown>;

function readJson(filePath: string): JsonObject {
  return JSON5.parse(fs.readFileSync(filePath, "utf8")) as JsonObject;
}

function* filesUnder(directory: string, extension: string): Generator<string> {
  if (!fs.existsSync(directory)) return;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) yield* filesUnder(filePath, extension);
    else if (entry.isFile() && entry.name.endsWith(extension)) yield filePath;
  }
}

export function generateDefinitions(): void {
  const rootDir = __dirname;
  const resourcePack = path.join(rootDir, "dist", "staged_resource_packs", "assets_plus");
  const sourceResourcePack = path.join(rootDir, "resource_packs", "assets_plus");
  const manifest = readJson(path.join(resourcePack, "manifest.json"));
  const header = manifest.header as JsonObject | undefined;
  const version = header?.version;
  if (typeof version !== "string" && !Array.isArray(version)) {
    throw new Error("Resource pack manifest is missing header.version");
  }

  const lines = new Set<string>();

  for (const filePath of filesUnder(path.join(resourcePack, "textures"), ".png")) {
    const sourceFilePath = path.join(sourceResourcePack, path.relative(resourcePack, filePath));
    lines.add(`texture=${path.relative(rootDir, sourceFilePath).replace(/\\/g, "/")}`);
  }

  for (const filePath of filesUnder(path.join(resourcePack, "models"), ".json")) {
    const geometries = readJson(filePath)["minecraft:geometry"];
    if (!Array.isArray(geometries)) continue;
    for (const geometry of geometries) {
      const identifier = (geometry as { description?: { identifier?: string } }).description?.identifier;
      if (identifier) lines.add(`model=${identifier}`);
    }
  }

  for (const filePath of filesUnder(path.join(resourcePack, "materials"), ".material")) {
    const materials = readJson(filePath).materials;
    if (!materials || typeof materials !== "object") continue;
    for (const key of Object.keys(materials)) {
      if (key !== "version") lines.add(`material=${key.split(":")[0]}`);
    }
  }

  fs.writeFileSync(
    path.join(rootDir, ".mcdefinitions"),
    `## Assets+ v${Array.isArray(version) ? version.join(".") : version}\n${[...lines].sort().join("\n")}\n`,
  );
}
