import * as vscode from 'vscode';
import { ActRunner } from '../services/actRunner';
import { DockerChecker } from '../services/dockerChecker';
import { WorkflowParser, WorkflowFile } from '../services/workflowParser';
import { logger } from '../utils/logger';

export class RunCICommand {
  constructor(
    private actRunner: ActRunner,
    private dockerChecker: DockerChecker,
    private workflowParser: WorkflowParser
  ) {}

  /**
   * Run the entire CI suite (default event).
   */
  async runCI(): Promise<void> {
    const workspacePath = this.getWorkspacePath();
    if (!workspacePath) return;

    const ready = await this.dockerChecker.validateForRun();
    if (!ready) return;

    const config = vscode.workspace.getConfiguration('localci');
    const event = config.get<string>('defaultEvent', 'push');

    logger.info(`Running CI for event: ${event}`);
    await this.actRunner.run({ workspacePath, event });
  }

  /**
   * Prompt user to select a workflow and run it.
   */
  async runWorkflow(preselectedWorkflow?: WorkflowFile): Promise<void> {
    const workspacePath = this.getWorkspacePath();
    if (!workspacePath) return;

    const ready = await this.dockerChecker.validateForRun();
    if (!ready) return;

    let workflowFile: WorkflowFile | undefined = preselectedWorkflow;

    if (!workflowFile) {
      const workflows = await this.workflowParser.discoverWorkflows(workspacePath);

      if (workflows.length === 0) {
        vscode.window.showWarningMessage(
          'LocalCI Guard: No workflow files found in .github/workflows/'
        );
        return;
      }

      if (workflows.length === 1) {
        workflowFile = workflows[0];
      } else {
        const items = workflows.map((wf) => ({
          label: wf.workflow?.name ?? wf.fileName,
          description: wf.isValid ? '' : `⚠ ${wf.errors.length} error(s)`,
          detail: wf.filePath,
          workflow: wf,
        }));

        const selected = await vscode.window.showQuickPick(items, {
          placeHolder: 'Select a workflow to run',
          title: 'LocalCI Guard: Run Workflow',
        });

        if (!selected) return;
        workflowFile = selected.workflow;
      }
    }

    if (!workflowFile.isValid) {
      const proceed = await vscode.window.showWarningMessage(
        `Workflow "${workflowFile.fileName}" has validation errors. Run anyway?`,
        'Run Anyway',
        'Cancel'
      );
      if (proceed !== 'Run Anyway') return;
    }

    // Ask for event
    const events = workflowFile.workflow
      ? this.workflowParser.getWorkflowEvents(workflowFile.workflow)
      : ['push'];

    let event = events[0] ?? 'push';
    if (events.length > 1) {
      const picked = await vscode.window.showQuickPick(
        events.map((e) => ({ label: e })),
        { placeHolder: 'Select trigger event', title: 'LocalCI Guard: Select Event' }
      );
      if (!picked) return;
      event = picked.label;
    }

    await this.actRunner.run({
      workspacePath,
      workflowFile: workflowFile.filePath,
      event,
    });
  }

  /**
   * Run a specific job in a workflow.
   */
  async runJob(workflowFile: WorkflowFile, jobId: string): Promise<void> {
    const workspacePath = this.getWorkspacePath();
    if (!workspacePath) return;

    const ready = await this.dockerChecker.validateForRun();
    if (!ready) return;

    logger.info(`Running job: ${jobId} in ${workflowFile.fileName}`);
    await this.actRunner.runJob(workspacePath, jobId, workflowFile.filePath);
  }

  /**
   * Stop any running CI.
   */
  stopCI(): void {
    if (!this.actRunner.isRunning()) {
      vscode.window.showInformationMessage('LocalCI Guard: No CI run is in progress.');
      return;
    }
    this.actRunner.stop();
    vscode.window.showInformationMessage('LocalCI Guard: CI run stopped.');
  }

  private getWorkspacePath(): string | undefined {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || folders.length === 0) {
      vscode.window.showErrorMessage('LocalCI Guard: No workspace folder is open.');
      return undefined;
    }

    if (folders.length === 1) {
      return folders[0].uri.fsPath;
    }

    // Multi-root: let user pick (simplified — just use first for now)
    return folders[0].uri.fsPath;
  }
}
