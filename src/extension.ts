import * as vscode from 'vscode';

// Services
import { ActRunner, CIStatus } from './services/actRunner';
import { WorkflowParser } from './services/workflowParser';
import { GitHookManager } from './services/gitHookManager';
import { DockerChecker } from './services/dockerChecker';

// UI
import { StatusBarItem } from './ui/statusBar';
import { WorkflowTreeProvider } from './ui/workflowTreeView';

// Commands
import { RunCICommand } from './commands/runCI';
import { InstallHooksCommand } from './commands/installHooks';

// Utils
import { logger, LogLevel } from './utils/logger';

let actRunner: ActRunner;
let workflowParser: WorkflowParser;
let gitHookManager: GitHookManager;
let dockerChecker: DockerChecker;
let statusBar: StatusBarItem;
let treeProvider: WorkflowTreeProvider;
let runCICommand: RunCICommand;
let installHooksCommand: InstallHooksCommand;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  logger.info('LocalCI Guard activating...');

  // Apply log level from config
  const config = vscode.workspace.getConfiguration('localci');
  if (config.get<boolean>('verbose', false)) {
    logger.setLogLevel(LogLevel.DEBUG);
  }

  // --- Initialise services ---
  actRunner = new ActRunner();
  workflowParser = new WorkflowParser();
  gitHookManager = new GitHookManager();
  dockerChecker = new DockerChecker();

  // --- Initialise UI ---
  statusBar = new StatusBarItem();
  treeProvider = new WorkflowTreeProvider();

  // Register tree view
  const treeView = vscode.window.createTreeView('localciWorkflows', {
    treeDataProvider: treeProvider,
    showCollapseAll: true,
  });

  // --- Initialise commands ---
  runCICommand = new RunCICommand(actRunner, dockerChecker, workflowParser);
  installHooksCommand = new InstallHooksCommand(gitHookManager);

  // --- Wire status bar to CI status ---
  actRunner.onStatusChange((status: CIStatus) => {
    statusBar.setStatus(status);
  });

  // --- Register commands ---
  const commands: [string, (...args: unknown[]) => unknown][] = [
    ['localci.runCI', () => runCICommand.runCI()],
    ['localci.runWorkflow', (item?: unknown) => {
      // Called from tree view with a WorkflowTreeItem or from command palette
      const treeItem = item as { workflowFile?: import('./services/workflowParser').WorkflowFile } | undefined;
      return runCICommand.runWorkflow(treeItem?.workflowFile);
    }],
    ['localci.runJob', (item?: unknown) => {
      const treeItem = item as {
        workflowFile?: import('./services/workflowParser').WorkflowFile;
        jobId?: string;
      } | undefined;
      if (treeItem?.workflowFile && treeItem.jobId) {
        return runCICommand.runJob(treeItem.workflowFile, treeItem.jobId);
      }
      vscode.window.showWarningMessage('LocalCI Guard: Please select a job from the workflow panel.');
    }],
    ['localci.stopCI', () => runCICommand.stopCI()],
    ['localci.installHooks', () => installHooksCommand.installHooks()],
    ['localci.openLogs', () => logger.show()],
    ['localci.refreshWorkflows', () => refreshWorkflows()],
    ['localci.checkDependencies', () => dockerChecker.showDependencyStatus()],
  ];

  for (const [id, handler] of commands) {
    context.subscriptions.push(
      vscode.commands.registerCommand(id, handler)
    );
  }

  // --- Watch workspace ---
  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (workspaceFolders && workspaceFolders.length > 0) {
    const workspacePath = workspaceFolders[0].uri.fsPath;

    // Initial workflow discovery
    await refreshWorkflows();

    // Watch for workflow file changes
    const watcher = workflowParser.watchWorkflows(workspacePath, async () => {
      await refreshWorkflows();
    });
    context.subscriptions.push(watcher);

    // Auto-run on save
    context.subscriptions.push(
      vscode.workspace.onDidSaveTextDocument(async (doc) => {
        const autoRun = vscode.workspace.getConfiguration('localci').get<boolean>('autoRunOnSave', false);
        if (autoRun && doc.uri.fsPath.includes('.github/workflows')) {
          logger.info(`Auto-running CI on save: ${doc.uri.fsPath}`);
          await runCICommand.runCI();
        }
      })
    );
  }

  // --- Config change listener ---
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('localci.verbose')) {
        const verbose = vscode.workspace.getConfiguration('localci').get<boolean>('verbose', false);
        logger.setLogLevel(verbose ? LogLevel.DEBUG : LogLevel.INFO);
      }
    })
  );

  // --- Register disposables ---
  context.subscriptions.push(
    actRunner,
    workflowParser,
    statusBar,
    treeView,
    logger
  );

  logger.info('LocalCI Guard is ready.');
  vscode.window.setStatusBarMessage('$(shield) LocalCI Guard ready', 3000);
}

async function refreshWorkflows(): Promise<void> {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) {
    treeProvider.setWorkflows([]);
    return;
  }

  try {
    const workflows = await workflowParser.discoverWorkflows(folders[0].uri.fsPath);
    treeProvider.setWorkflows(workflows);

    const errorCount = workflows.filter((w) => !w.isValid).length;
    if (errorCount > 0) {
      logger.warn(`${errorCount} workflow(s) have validation errors`);
    }
  } catch (err) {
    logger.error('Failed to refresh workflows', err);
  }
}

export function deactivate(): void {
  logger.info('LocalCI Guard deactivating');
  actRunner?.dispose();
  workflowParser?.dispose();
  statusBar?.dispose();
  logger.dispose();
}
