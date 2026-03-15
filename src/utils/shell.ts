import * as cp from 'child_process';
import * as path from 'path';
import { logger } from './logger';

export interface ShellResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export interface SpawnOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeout?: number;
  onStdout?: (data: string) => void;
  onStderr?: (data: string) => void;
}

/**
 * Sanitize a shell argument to prevent injection.
 * Only allows alphanumeric, dash, underscore, dot, slash, @, :, =
 */
export function sanitizeArg(arg: string): string {
  return arg.replace(/[^a-zA-Z0-9\-_./:@=]/g, '');
}

/**
 * Validate that a path is within the workspace to prevent path traversal.
 */
export function validatePath(filePath: string, workspacePath: string): boolean {
  const resolved = path.resolve(filePath);
  const workspaceResolved = path.resolve(workspacePath);
  return resolved.startsWith(workspaceResolved);
}

/**
 * Execute a command and return its result.
 * Uses execFile (not exec) to avoid shell injection.
 */
export function execCommand(
  command: string,
  args: string[],
  options: SpawnOptions = {}
): Promise<ShellResult> {
  return new Promise((resolve, reject) => {
    const { cwd, env, timeout = 30000 } = options;

    logger.debug(`Executing: ${command} ${args.join(' ')}`);

    const proc = cp.spawn(command, args, {
      cwd,
      env: { ...process.env, ...env },
      shell: false, // explicitly no shell to prevent injection
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      proc.kill('SIGTERM');
      reject(new Error(`Command timed out after ${timeout}ms: ${command}`));
    }, timeout);

    proc.stdout?.on('data', (data: Buffer) => {
      const text = data.toString();
      stdout += text;
      options.onStdout?.(text);
    });

    proc.stderr?.on('data', (data: Buffer) => {
      const text = data.toString();
      stderr += text;
      options.onStderr?.(text);
    });

    proc.on('error', (err) => {
      clearTimeout(timer);
      if (!timedOut) {
        reject(err);
      }
    });

    proc.on('close', (code) => {
      clearTimeout(timer);
      if (!timedOut) {
        resolve({
          stdout,
          stderr,
          exitCode: code ?? 1,
        });
      }
    });
  });
}

/**
 * Spawn a long-running process and return the child process.
 * Used for streaming output from act/CI runs.
 */
export function spawnProcess(
  command: string,
  args: string[],
  options: SpawnOptions = {}
): cp.ChildProcess {
  const { cwd, env } = options;

  logger.debug(`Spawning: ${command} ${args.join(' ')}`);

  const proc = cp.spawn(command, args, {
    cwd,
    env: { ...process.env, ...env },
    shell: false,
  });

  proc.stdout?.on('data', (data: Buffer) => {
    options.onStdout?.(data.toString());
  });

  proc.stderr?.on('data', (data: Buffer) => {
    options.onStderr?.(data.toString());
  });

  return proc;
}

/**
 * Check if a binary exists on PATH.
 */
export async function binaryExists(binary: string): Promise<boolean> {
  try {
    const isWindows = process.platform === 'win32';
    const checkCmd = isWindows ? 'where' : 'which';
    const result = await execCommand(checkCmd, [binary]);
    return result.exitCode === 0;
  } catch {
    return false;
  }
}

/**
 * Get binary version string.
 */
export async function getBinaryVersion(binary: string, versionFlag = '--version'): Promise<string | null> {
  try {
    const result = await execCommand(binary, [versionFlag]);
    if (result.exitCode === 0) {
      return (result.stdout || result.stderr).trim().split('\n')[0];
    }
    return null;
  } catch {
    return null;
  }
}
