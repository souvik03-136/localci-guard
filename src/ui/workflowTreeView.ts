import * as vscode from 'vscode';
import * as path from 'path';
import { WorkflowFile, ParsedWorkflow } from '../services/workflowParser';

type TreeItemContextValue = 'workflow' | 'job' | 'step' | 'event' | 'info';

export class WorkflowTreeItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly collapsibleState: vscode.TreeItemCollapsibleState,
    public readonly contextValue: TreeItemContextValue,
    public readonly workflowFile?: WorkflowFile,
    public readonly jobId?: string,
    public readonly command?: vscode.Command
  ) {
    super(label, collapsibleState);

    this.contextValue = contextValue;
    this.iconPath = this.getIcon();
    this.tooltip = this.getTooltip();
  }

  private getIcon(): vscode.ThemeIcon {
    switch (this.contextValue) {
      case 'workflow':
        return this.workflowFile?.isValid
          ? new vscode.ThemeIcon('file-code', new vscode.ThemeColor('testing.iconPassed'))
          : new vscode.ThemeIcon('file-code', new vscode.ThemeColor('testing.iconFailed'));
      case 'job':
        return new vscode.ThemeIcon('play-circle');
      case 'step':
        return new vscode.ThemeIcon('circle-small');
      case 'event':
        return new vscode.ThemeIcon('broadcast');
      case 'info':
        return new vscode.ThemeIcon('info');
      default:
        return new vscode.ThemeIcon('circle-outline');
    }
  }

  private getTooltip(): string {
    if (this.contextValue === 'workflow' && this.workflowFile) {
      if (!this.workflowFile.isValid) {
        return `Errors:\n${this.workflowFile.errors.join('\n')}`;
      }
      return `File: ${this.workflowFile.filePath}`;
    }
    if (this.contextValue === 'job') {
      return `Run job: ${this.jobId}`;
    }
    return this.label;
  }
}

export class WorkflowTreeProvider implements vscode.TreeDataProvider<WorkflowTreeItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<WorkflowTreeItem | undefined | null | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private workflows: WorkflowFile[] = [];

  setWorkflows(workflows: WorkflowFile[]): void {
    this.workflows = workflows;
    this._onDidChangeTreeData.fire();
  }

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: WorkflowTreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(element?: WorkflowTreeItem): Thenable<WorkflowTreeItem[]> {
    if (!element) {
      return Promise.resolve(this.getRootItems());
    }

    if (element.contextValue === 'workflow' && element.workflowFile?.workflow) {
      return Promise.resolve(this.getWorkflowChildren(element.workflowFile));
    }

    if (element.contextValue === 'job' && element.workflowFile?.workflow && element.jobId) {
      return Promise.resolve(this.getJobChildren(element.workflowFile.workflow, element.jobId));
    }

    return Promise.resolve([]);
  }

  private getRootItems(): WorkflowTreeItem[] {
    if (this.workflows.length === 0) {
      return [
        new WorkflowTreeItem(
          'No workflows found — create .github/workflows/*.yml',
          vscode.TreeItemCollapsibleState.None,
          'info'
        ),
      ];
    }

    return this.workflows.map((wf) => {
      const label = wf.workflow?.name ?? wf.fileName;
      const item = new WorkflowTreeItem(
        label,
        vscode.TreeItemCollapsibleState.Collapsed,
        'workflow',
        wf
      );
      item.description = wf.isValid ? '' : `⚠ ${wf.errors.length} error(s)`;
      item.resourceUri = vscode.Uri.file(wf.filePath);

      // Open file on click
      item.command = {
        command: 'vscode.open',
        title: 'Open Workflow',
        arguments: [vscode.Uri.file(wf.filePath)],
      };

      return item;
    });
  }

  private getWorkflowChildren(wf: WorkflowFile): WorkflowTreeItem[] {
    const items: WorkflowTreeItem[] = [];
    const workflow = wf.workflow;
    if (!workflow) return items;

    // Events section
    const events = typeof workflow.on === 'string'
      ? [workflow.on]
      : Array.isArray(workflow.on)
      ? workflow.on
      : Object.keys(workflow.on);

    const eventsItem = new WorkflowTreeItem(
      `Events: ${events.join(', ')}`,
      vscode.TreeItemCollapsibleState.None,
      'event'
    );
    eventsItem.iconPath = new vscode.ThemeIcon('broadcast');
    items.push(eventsItem);

    // Jobs section
    for (const [jobId, job] of Object.entries(workflow.jobs)) {
      const jobLabel = job.name ?? jobId;
      const runsOn = Array.isArray(job['runs-on'])
        ? job['runs-on'].join(', ')
        : job['runs-on'] ?? '?';
      const stepCount = job.steps?.length ?? 0;

      const jobItem = new WorkflowTreeItem(
        jobLabel,
        vscode.TreeItemCollapsibleState.Collapsed,
        'job',
        wf,
        jobId
      );
      jobItem.description = `${runsOn} · ${stepCount} step${stepCount !== 1 ? 's' : ''}`;

      items.push(jobItem);
    }

    // Errors
    if (!wf.isValid) {
      for (const err of wf.errors) {
        const errItem = new WorkflowTreeItem(
          `⚠ ${err}`,
          vscode.TreeItemCollapsibleState.None,
          'info'
        );
        errItem.iconPath = new vscode.ThemeIcon('warning', new vscode.ThemeColor('list.warningForeground'));
        items.push(errItem);
      }
    }

    return items;
  }

  private getJobChildren(workflow: ParsedWorkflow, jobId: string): WorkflowTreeItem[] {
    const job = workflow.jobs[jobId];
    if (!job || !job.steps) return [];

    return job.steps.map((step, i) => {
      const label = step.name ?? (step.uses ? `uses: ${step.uses}` : step.run?.split('\n')[0] ?? `Step ${i + 1}`);
      const item = new WorkflowTreeItem(
        label,
        vscode.TreeItemCollapsibleState.None,
        'step'
      );
      item.description = step.uses ? `action` : step.run ? `run` : '';
      return item;
    });
  }
}
