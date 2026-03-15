import * as vscode from 'vscode';
import { CIStatus } from '../services/actRunner';

export class StatusBarItem {
  private item: vscode.StatusBarItem;

  constructor() {
    this.item = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Left,
      100
    );
    this.item.command = 'localci.runCI';
    this.setStatus(CIStatus.Idle);
    this.item.show();
  }

  setStatus(status: CIStatus): void {
    switch (status) {
      case CIStatus.Idle:
        this.item.text = '$(shield) LocalCI';
        this.item.tooltip = 'LocalCI Guard — Click to run CI';
        this.item.backgroundColor = undefined;
        this.item.color = undefined;
        break;

      case CIStatus.Running:
        this.item.text = '$(sync~spin) LocalCI: Running...';
        this.item.tooltip = 'LocalCI Guard — CI is running';
        this.item.backgroundColor = undefined;
        this.item.color = new vscode.ThemeColor('statusBarItem.warningForeground');
        break;

      case CIStatus.Passing:
        this.item.text = '$(pass-filled) LocalCI: Passing';
        this.item.tooltip = 'LocalCI Guard — CI is passing ✅';
        this.item.backgroundColor = undefined;
        this.item.color = new vscode.ThemeColor('testing.iconPassed');
        break;

      case CIStatus.Failing:
        this.item.text = '$(error) LocalCI: Failing';
        this.item.tooltip = 'LocalCI Guard — CI is failing ❌. Click to re-run.';
        this.item.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
        this.item.color = undefined;
        break;
    }
  }

  setMessage(message: string): void {
    this.item.text = `$(shield) ${message}`;
  }

  dispose(): void {
    this.item.dispose();
  }
}
