import * as vscode from 'vscode';
import { GitHookManager } from '../services/gitHookManager';
import { logger } from '../utils/logger';

export class InstallHooksCommand {
  constructor(private hookManager: GitHookManager) {}

  async installHooks(): Promise<void> {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || folders.length === 0) {
      vscode.window.showErrorMessage('LocalCI Guard: No workspace folder open.');
      return;
    }

    const workspacePath = folders[0].uri.fsPath;

    // Check current state
    const current = await this.hookManager.areHooksInstalled(workspacePath);

    if (current.prePush && current.preCommit) {
      const action = await vscode.window.showInformationMessage(
        'LocalCI Guard hooks are already installed. Reinstall?',
        'Reinstall',
        'Cancel'
      );
      if (action !== 'Reinstall') return;
    }

    const language = await this.hookManager.detectLanguage(workspacePath);
    logger.info(`Detected project language: ${language}`);

    const result = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: 'LocalCI Guard: Installing git hooks...',
        cancellable: false,
      },
      async () => this.hookManager.installHooks(workspacePath)
    );

    if (result.errors.length > 0) {
      const msg = `Failed to install some hooks:\n${result.errors.join('\n')}`;
      logger.error(msg);
      vscode.window.showErrorMessage(`LocalCI Guard: ${result.errors[0]}`);
      return;
    }

    const installed: string[] = [];
    if (result.prePush) installed.push('pre-push');
    if (result.preCommit) installed.push('pre-commit');

    if (installed.length === 0) {
      vscode.window.showInformationMessage(
        'LocalCI Guard: No hooks were installed (check settings for runOnPush / enablePreCommit).'
      );
      return;
    }

    vscode.window.showInformationMessage(
      `✅ LocalCI Guard: Installed ${installed.join(' and ')} hook(s) for ${language} project.`
    );

    logger.info(`Hooks installed: ${installed.join(', ')} (language: ${language})`);
  }

  async uninstallHooks(): Promise<void> {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || folders.length === 0) return;

    const workspacePath = folders[0].uri.fsPath;

    const confirm = await vscode.window.showWarningMessage(
      'Remove all LocalCI Guard git hooks?',
      'Remove',
      'Cancel'
    );
    if (confirm !== 'Remove') return;

    await this.hookManager.uninstallHooks(workspacePath);
    vscode.window.showInformationMessage('LocalCI Guard: Git hooks removed.');
  }
}
