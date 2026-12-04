import { existsSync, readdirSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const projectRoot = process.cwd();
const postBuildExe = resolve(projectRoot, "src/postBuild/postBuild.exe");
const customLauncher = resolve(projectRoot, "src/launcher/StoreLauncher.exe");
const iconPath = resolve(projectRoot, "src/store/assets/ico/favicon.ico");

const buildEnv = process.env["ELECTROBUN_BUILD_ENV"];
const os = process.env["ELECTROBUN_OS"];
const arch = process.env["ELECTROBUN_ARCH"];
const buildDir = process.env["ELECTROBUN_BUILD_DIR"];
const wrapper = process.env["ELECTROBUN_WRAPPER_BUNDLE_PATH"];

console.log("[PostBuild] Starting");
console.log("[PostBuild] Executable:", postBuildExe);
console.log("[PostBuild] Build directory:", buildDir);
console.log("[PostBuild] Wrapper:", wrapper);

if (os !== "win")
    process.exit(0);

if (!existsSync(postBuildExe))
    throw new Error(`Post-build executable not found: ${postBuildExe}`);

let bundleDir: string;

if (wrapper)
{
    if (!existsSync(join(wrapper, "bin")))
        throw new Error(`Launcher directory not found: ${join(wrapper, "bin")}`);

    bundleDir = wrapper;
}
else
{
    if (!buildDir || !buildEnv || !arch)
        throw new Error("Missing Electrobun build environment variables.");

    const resolvedBuildDir = resolve(projectRoot, buildDir);
    const platformName = `${buildEnv}-win-${arch}`;

    const platformDir = basename(resolvedBuildDir).toLowerCase() === platformName.toLowerCase()
        ? resolvedBuildDir
        : join(resolvedBuildDir, platformName);

    const searchRoot = existsSync(platformDir)
        ? platformDir
        : resolvedBuildDir;

    if (!existsSync(searchRoot))
        throw new Error(`Build directory not found: ${searchRoot}`);

    const targets: string[] = [];

    function findTargets(directory: string)
    {
        for (const entry of readdirSync(directory, { withFileTypes: true }))
        {
            const path = join(directory, entry.name);

            if (!entry.isDirectory())
                continue;

            if (entry.name.toLowerCase() === "bin" && existsSync(join(path, "launcher.exe")))
            {
                targets.push(dirname(path));
                continue;
            }

            findTargets(path);
        }
    }

    findTargets(searchRoot);

    console.log("[PostBuild] Search root:", searchRoot);
    console.log("[PostBuild] Found bundles:", targets);

    if (targets.length !== 1)
        throw new Error(`Expected exactly one bundle directory, found ${targets.length}.`);

    bundleDir = targets[0];
}

const args = [
    "--bundle", bundleDir,
    "--launcher", customLauncher,
    "--icon", iconPath,
    "--force"
];

console.log("[PostBuild] Running:", postBuildExe, args.join(" "));
execFileSync(postBuildExe, args, { stdio: "inherit" });
console.log("[PostBuild] Completed");