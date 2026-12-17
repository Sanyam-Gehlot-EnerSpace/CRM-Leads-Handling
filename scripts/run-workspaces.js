/**
 * FILE: scripts/run-workspaces.js
 * PURPOSE (plain English): Runs a command across the root, backend server, and frontend client folders in a way that works identically on Windows PowerShell, macOS, and Linux.
 * TECHNICAL NOTES: Replaces shell-specific `&&` chains in `package.json` using Node `spawnSync` and `path.join`.
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const TASK_MAP = {
  install: [
    { cwd: rootDir, args: ['install'] },
    { cwd: path.join(rootDir, 'server'), args: ['install'] },
    { cwd: path.join(rootDir, 'client'), args: ['install'] },
  ],
  lint: [
    { cwd: path.join(rootDir, 'server'), args: ['run', 'lint'] },
    { cwd: path.join(rootDir, 'client'), args: ['run', 'lint'] },
  ],
  test: [
    { cwd: path.join(rootDir, 'server'), args: ['test'] },
    { cwd: path.join(rootDir, 'client'), args: ['test'] },
  ],
  build: [{ cwd: path.join(rootDir, 'client'), args: ['run', 'build'] }],
};

/**
 * Executes a named multi-workspace npm task sequentially and stops on first failure.
 * What: Spawns `npm` inside each configured workspace directory.
 * Why: Guarantees cross-platform compatibility on Windows PowerShell 5.1, cmd, and Unix shells.
 * Returns: Exits with status code 0 if all succeed, or the failing exit code.
 */
function main() {
  const taskName = process.argv[2];
  const steps = TASK_MAP[taskName];

  if (!steps) {
    console.error(`Unknown task "${taskName}". Expected one of: ${Object.keys(TASK_MAP).join(', ')}`);
    process.exit(1);
  }

  const isWin = process.platform === 'win32';
  const cmd = isWin ? process.env.ComSpec || 'cmd.exe' : 'npm';

  for (const step of steps) {
    console.log(`\n==> Running "npm ${step.args.join(' ')}" in ${path.relative(rootDir, step.cwd) || '.'}`);
    const spawnArgs = isWin ? ['/d', '/s', '/c', 'npm.cmd', ...step.args] : step.args;
    const result = spawnSync(cmd, spawnArgs, {
      cwd: step.cwd,
      stdio: 'inherit',
      shell: false,
    });

    if (result.status !== 0) {
      process.exit(result.status || 1);
    }
  }
}

main();
