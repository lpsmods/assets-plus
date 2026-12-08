// Just configuration for the Minecraft Bedrock resource pack
import { parallel, series, task } from "just-scripts";
import {
  cleanTask,
  cleanCollateralTask,
  copyTask,
  setupEnvironment,
  STANDARD_CLEAN_PATHS,
  DEFAULT_CLEAN_DIRECTORIES,
  getOrThrowFromProcess,
  watchTask,
  zipTask,
} from "@minecraft/core-build-tasks";
import { changelogTask, minifyTask, syncManifestTask } from "@lpsmods/mc-build";
import fs from "fs";
import path from "path";
import { generateDefinitions } from "./build";

setupEnvironment(path.resolve(__dirname, ".env"));
const projectName = getOrThrowFromProcess("PROJECT_NAME");
const projectVersion = getOrThrowFromProcess("PROJECT_VERSION");
const resourcePackPath = path.resolve(__dirname, "resource_packs", projectName);
const stagedResourcePackPath = path.resolve(__dirname, "dist", "staged_resource_packs", projectName);
const mcpackPath = path.resolve(__dirname, "dist", "packages", `${projectName}-${projectVersion}.mcpack`);

// Generate the project and in-game changelogs from changelog.json.
task("changelog", changelogTask());
task("generate", generateDefinitions);

// Stage a fresh copy of this resource-pack-only project.
task("stage", () => {
  fs.rmSync(stagedResourcePackPath, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(stagedResourcePackPath), { recursive: true });
  fs.cpSync(resourcePackPath, stagedResourcePackPath, { recursive: true });
});

// mc-build reads both pack paths; this project has one staged manifest.
task("version", syncManifestTask({
  rootDir: __dirname,
  projectName,
  directories: {
    behaviorPack: stagedResourcePackPath,
    resourcePack: stagedResourcePackPath,
  },
  version: projectVersion,
}));
task("minify", minifyTask(stagedResourcePackPath));

// Prepare the staged resource pack and generate Minecraft definitions.
task("build", series("stage", "version", "generate", "changelog", "minify"));

// Bundle the prepared resource pack as a .mcpack.
task("mcpack", series("build", zipTask(mcpackPath, [{ contents: [stagedResourcePackPath] }])));

// Clean
task("clean-local", cleanTask(DEFAULT_CLEAN_DIRECTORIES));
task("clean-collateral", cleanCollateralTask(STANDARD_CLEAN_PATHS));
task("clean", parallel("clean-local", "clean-collateral"));

// Local deployment copies the resource pack to Minecraft's development packs.
task("local-deploy", watchTask(
  ["resource_packs/**/*.{json,lang,png,tga,jpg,jpeg,ogg,wav}"],
  series("build", copyTask({
    copyToResourcePacks: [stagedResourcePackPath],
    copyToBehaviorPacks: [],
    copyToScripts: [],
  })),
));
