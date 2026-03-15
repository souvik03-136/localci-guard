import * as vscode from 'vscode';
import { binaryExists, getBinaryVersion, execCommand } from '../utils/shell';
import { logger } from '../utils/logger';

export interface DependencyStatus {
  dockerInstalled: boolean;
  dockerRunning: boolean;
  actInstalled: boolean;
  dockerVersion?: string;
  actVersion?: string;
}

export class DockerChecker {
  /**
   * Check all required dependencies.
   */
  async checkDependencies(): Promise<DependencyStatus> {
    const [dockerInstalled, actInstalled] = await Promise.all([
      binaryExists('docker'),
      binaryExists('act'),
    ]);

    let dockerRunning = false;
    let dockerVersion: string | undefined;
    let actVersion: string | undefined;

    if (dockerInstalled) {
      dockerVersion = (await getBinaryVersion('docker')) ?? undefined;
      dockerRunning = await this.isDockerRunning();
    }

    if (actInstalled) {
      actVersion = (await getBinaryVersion('act')) ?? undefined;
    }

    logger.info(`Dependencies — Docker: ${dockerInstalled}, Running: ${dockerRunning}, act: ${actInstalled}`);

    return { dockerInstalled, dockerRunning, actInstalled, dockerVersion, actVersion };
  }

  /**
   * Check if Docker daemon is running.
   */
  private async isDockerRunning(): Promise<boolean> {
    try {
      const result = await execCommand('docker', ['info'], { timeout: 10000 });
      return result.exitCode === 0;
    } catch {
      return false;
    }
  }

  /**
   * Show dependency status to the user and guide them if something is missing.
   */
  async showDependencyStatus(): Promise<void> {
    const status = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: 'LocalCI Guard: Checking dependencies...',
        cancellable: false,
      },
      async () => this.checkDependencies()
    );

    if (status.dockerInstalled && status.dockerRunning && status.actInstalled) {
      vscode.window.showInformationMessage(
        `✅ All dependencies ready! Docker ${status.dockerVersion ?? ''}, act ${status.actVersion ?? ''}`
      );
      return;
    }

    const issues: string[] = [];

    if (!status.dockerInstalled) {
      issues.push('Docker is not installed');
    } else if (!status.dockerRunning) {
      issues.push('Docker is installed but not running');
    }

    if (!status.actInstalled) {
      issues.push('act is not installed');
    }

    const message = `⚠️ LocalCI Guard: ${issues.join('; ')}`;
    const action = await vscode.window.showWarningMessage(
      message,
      'View Installation Guide',
      'Dismiss'
    );

    if (action === 'View Installation Guide') {
      await this.showInstallationGuide(status);
    }
  }

  /**
   * Show installation guide in a new editor tab.
   */
  private async showInstallationGuide(status: DependencyStatus): Promise<void> {
    const lines: string[] = [
      '# LocalCI Guard — Installation Guide',
      '',
      '## Required Dependencies',
      '',
    ];

    if (!status.dockerInstalled) {
      lines.push(
        '### 🐳 Docker',
        '',
        'Docker is required to run GitHub Actions locally via `act`.',
        '',
        '**macOS:**',
        '```bash',
        'brew install --cask docker',
        '# Or download from https://www.docker.com/products/docker-desktop',
        '```',
        '',
        '**Linux (Ubuntu/Debian):**',
        '```bash',
        'sudo apt-get update',
        'sudo apt-get install docker.io',
        'sudo systemctl start docker',
        'sudo usermod -aG docker $USER',
        '```',
        '',
        '**Windows:**',
        '```',
        'Download Docker Desktop from https://www.docker.com/products/docker-desktop',
        '```',
        ''
      );
    } else if (!status.dockerRunning) {
      lines.push(
        '### 🐳 Docker is installed but not running',
        '',
        'Please start the Docker Desktop application or run:',
        '```bash',
        'sudo systemctl start docker  # Linux',
        '```',
        ''
      );
    }

    if (!status.actInstalled) {
      lines.push(
        '### ⚡ act',
        '',
        '`act` allows you to run GitHub Actions locally.',
        '',
        '**macOS:**',
        '```bash',
        'brew install act',
        '```',
        '',
        '**Linux:**',
        '```bash',
        'curl https://raw.githubusercontent.com/nektos/act/master/install.sh | sudo bash',
        '```',
        '',
        '**Windows:**',
        '```powershell',
        'choco install act-cli',
        '# Or with scoop: scoop install act',
        '```',
        '',
        '**From source:**',
        '```bash',
        'go install github.com/nektos/act@latest',
        '```',
        '',
        'For more info: https://github.com/nektos/act',
        ''
      );
    }

    lines.push(
      '## After Installation',
      '',
      '1. Restart VS Code',
      '2. Run command: `LocalCI Guard: Check Dependencies`',
      '3. Run command: `LocalCI Guard: Install Git Hooks`',
      ''
    );

    const doc = await vscode.workspace.openTextDocument({
      content: lines.join('\n'),
      language: 'markdown',
    });
    await vscode.window.showTextDocument(doc);
  }

  /**
   * Validate dependencies before running CI.
   * Returns true if ready, false if not.
   */
  async validateForRun(): Promise<boolean> {
    const status = await this.checkDependencies();

    if (!status.dockerInstalled) {
      const action = await vscode.window.showErrorMessage(
        'LocalCI Guard: Docker is not installed. It is required to run GitHub Actions locally.',
        'View Guide'
      );
      if (action === 'View Guide') {
        await this.showInstallationGuide(status);
      }
      return false;
    }

    if (!status.dockerRunning) {
      vscode.window.showErrorMessage(
        'LocalCI Guard: Docker is not running. Please start Docker Desktop and try again.'
      );
      return false;
    }

    if (!status.actInstalled) {
      const action = await vscode.window.showErrorMessage(
        'LocalCI Guard: `act` is not installed. It is required to run GitHub Actions locally.',
        'View Guide'
      );
      if (action === 'View Guide') {
        await this.showInstallationGuide(status);
      }
      return false;
    }

    return true;
  }
}
