# Playpen Store 1.0.0

> **Note:** All file paths mentioned in this guide are relative to the root directory (where this README is located).

## Prerequisites

Before getting started, make sure you have the following installed:
* **A JavaScript Runtime & Package Manager:** Either [Node.js](https://nodejs.org/) (with `npm`) or [Bun](https://bun.sh/).

### Recommended Tools
* **Visual Studio (Full IDE):** Recommended if you plan on modifying or compiling the C++ **launcher** and **postBuild** executables.
* **VS Code (or your preferred editor):** Great for working on the rest of the TypeScript/JavaScript codebase.

---

## Getting Started

1. **Install dependencies:** Open your terminal in the root folder of this project and run your package manager's install command:
   ```bash
   bun install
   # or
   npm install
   ```
2. **Generate TypeScript types:** Before diving into the code, run a quick initial build or dev command (see below). Electrobun needs to cache its `.hutch` folder before your editor will recognize its TypeScript types properly.
3. **Check the config notes:** Give `./electrobun.config.ts` a quick read—there are helpful developer notes inside explaining the different options for building with electrobun.

---

## Running in Development

There are two ways to run the app locally, depending on whether or not you need to pass command-line flags to it.

### Option A: Quick Dev Mode (No Flags)
To build and launch the app in one step, run:
```bash
bun electrobun dev
# or
npx electrobun dev
```
> *Note: Any CLI arguments you pass to this command won't make it to the actual app executable. If you need to test flags, use Option B.*

### Option B: Running with CLI Flags
If you want to pass arguments directly to the app, you'll need to build it first and run the executable manually:

1. **Build the project:**
   ```bash
   bun electrobun build
   # or
   npx electrobun build
   ```
2. **Locate the executable:** Open the newly created `build/` output folder and navigate through the nested directories until you see `bin/` and `Resources/` folders.
3. **Run via terminal:** Open your terminal inside that `bin/` folder and run `launcher.exe` with your desired flags:
   ```bash
   ./launcher.exe --store-cli
   ```

#### Supported CLI Flags
* `--debug` / `--console`: Opens a terminal window alongside the app so you can view logs and debug output. *(Note: `dev` builds already do this by default).*
* `--store-cli`: Launches an interactive REPL session so you can manage your store inventory straight from the command line.

---

## Building for Production

### Configuring the Electrobun Build
You can customize how Electrobun packages the app by editing `./electrobun.config.ts`. Key options include:
* **Rendering Engine:** Choose between bundling CEF or relying on the user's native OS WebView.
* **Backend Runtime:** Switch between `bun` and `cottontail` for the JavaScript backend.
* **Minification:** Toggle code minification on or off for your build.

### Building `launcher` and `postBuild` (Windows Only)
> **OS Compatibility Note:** Both of these native executables currently only support **Windows**. Linux support is planned for `2.0.0` or an upcoming minor release—getting cross-platform builds working caused too many headaches while I was learning the ropes for `1.0.0`!

Compiling these two executables in Visual Studio is a bit picky. Make sure your build settings match these exact requirements so Electrobun can find and package them:

| Component | Build Channel | Required Subsystem | Output Destination & Exact Filename |
| :--- | :--- | :--- | :--- |
| **Launcher** | `Release` | `Windows (/SUBSYSTEM:WINDOWS)` | `./src/launcher/StoreLauncher.exe` |
| **postBuild** | `Release` | `Console (/SUBSYSTEM:CONSOLE)` | `./src/postBuild/postBuild.exe` |

*Tip: If you want to change where Electrobun looks for these files or how they are handled after building, you can customize the logic in `./src/scripts/postBuild.ts`.*