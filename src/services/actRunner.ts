import * as vscode from 'vscode';
import * as cp from 'child_process';
import * as path from 'path';
import { sanitizeArg, spawnProcess } from '../utils/shell';
import { logger } from '../utils/logger';

export enum CIStatus {
  Idle = 'idle',
  Running = 'running',
  Passing = 'passing',
  Failing = 'failing',
}

export interface RunOptions {
  workspacePath: string;
  event?: string;
  workflowFile?: string;
  jobId?: string;
  verbose?: boolean;
  dryRun?: boolean;
}

export type StatusChangeCallback = (status: CIStatus) => void;

export class ActRunner {
  private currentProcess: cp.ChildProcess | null = null;
  private status: CIStatus = CIStatus.Idle;
  private statusCallbacks: StatusChangeCallback[] = [];

  onStatusChange(callback: StatusChangeCallback): void {
    this.statusCallbacks.push(callback);
  }

  private setStatus(status: CIStatus): void {
    this.status = status;
    this.statusCallbacks.forEach((cb) => cb(status));
  }

  getStatus(): CIStatus {
    return this.status;
  }

  isRunning(): boolean {
    return this.status === CIStatus.Running;
  }

  /**
   * Build act CLI arguments from options.
   */
  private buildArgs(options: RunOptions): string[] {
    const config = vscode.workspace.getConfiguration('localci');
    const actPath = config.get<string>('actPath', 'act');
    const defaultEvent = config.get<string>('defaultEvent', 'push');
    const verbose = options.verbose ?? config.get<boolean>('verbose', false);

    const args: string[] = [];

    // Event
    const event = sanitizeArg(options.event ?? defaultEvent);
    args.push(event);

    // Specific workflow file
    if (options.workflowFile) {
      args.push('-W', sanitizeArg(options.workflowFile));
    }

    // Specific job
    if (options.jobId) {
      args.push('-j', sanitizeArg(options.jobId));
    }

    // Verbose logging
    if (verbose) {
      args.push('-v');
    }

    // Dry run
    if (options.dryRun) {
      args.push('-n');
    }

    return args;
  }

  /**
   * Run act with given options, streaming output to the logger.
   */
  async run(options: RunOptions): Promise<boolean> {
    if (this.isRunning()) {
      vscode.window.showWarningMessage('LocalCI Guard: A CI run is already in progress.');
      return false;
    }

    const config = vscode.workspace.getConfiguration('localci');
    const actPath = config.get<string>('actPath', 'act');
    const timeout = config.get<number>('timeout', 300) * 1000;

    const args = this.buildArgs(options);

    logger.clear();
    logger.show();
    logger.info(`Starting act: ${actPath} ${args.join(' ')}`);
    logger.info(`Working directory: ${options.workspacePath}`);
    logger.appendRaw('\n');

    this.setStatus(CIStatus.Running);

    return new Promise((resolve) => {
      let timedOut = false;

      const timer = setTimeout(() => {
        timedOut = true;
        this.stop();
        logger.error('CI run timed out');
        this.setStatus(CIStatus.Failing);
        vscode.window.showErrorMessage('LocalCI Guard: CI run timed out.');
        resolve(false);
      }, timeout);

      this.currentProcess = spawnProcess(actPath, args, {
        cwd: options.workspacePath,
        onStdout: (data) => logger.appendRaw(data),
        onStderr: (data) => logger.appendRaw(data),
      });

      this.currentProcess.on('error', (err) => {
        clearTimeout(timer);
        if (!timedOut) {
          logger.error('Failed to start act', err);
          this.setStatus(CIStatus.Failing);
          vscode.window.showErrorMessage(
            `LocalCI Guard: Failed to start act. Is it installed? Error: ${err.message}`
          );
          resolve(false);
        }
      });

      this.currentProcess.on('close', (code) => {
        clearTimeout(timer);
        if (!timedOut) {
          this.currentProcess = null;
          const success = code === 0;
          this.setStatus(success ? CIStatus.Passing : CIStatus.Failing);

          logger.appendRaw('\n');
          logger.info(`act exited with code ${code}`);

          if (success) {
            vscode.window.showInformationMessage('✅ LocalCI Guard: CI passed!');
          } else {
            vscode.window.showErrorMessage(
              `❌ LocalCI Guard: CI failed with exit code ${code}. Check LocalCI Guard Logs.`,
              'Open Logs'
            ).then((action) => {
              if (action === 'Open Logs') {
                logger.show();
              }
            });
          }

          resolve(success);
        }
      });
    });
  }

  /**
   * Run a specific job.
   */
  async runJob(workspacePath: string, jobId: string, workflowFile?: string): Promise<boolean> {
    return this.run({ workspacePath, jobId, workflowFile });
  }

  /**
   * Run with a specific event.
   */
  async runEvent(workspacePath: string, event: string): Promise<boolean> {
    return this.run({ workspacePath, event });
  }

  /**
   * List available workflows and jobs (dry run).
   */
  async listJobs(workspacePath: string): Promise<string[]> {
    const config = vscode.workspace.getConfiguration('localci');
    const actPath = config.get<string>('actPath', 'act');

    try {
      const result = await new Promise<string>((resolve, reject) => {
        let output = '';
        const proc = spawnProcess(actPath, ['-l'], {
          cwd: workspacePath,
          onStdout: (d) => (output += d),
          onStderr: (d) => (output += d),
        });
        proc.on('close', () => resolve(output));
        proc.on('error', reject);
      });

      return result
        .split('\n')
        .filter((l) => l.trim().length > 0);
    } catch {
      return [];
    }
  }

  /**
   * Stop any running CI process.
   */
  stop(): void {
    if (this.currentProcess) {
      logger.info('Stopping CI run...');
      this.currentProcess.kill('SIGTERM');
      this.currentProcess = null;
      this.setStatus(CIStatus.Idle);
    }
  }

  dispose(): void {
    this.stop();
  }
}
