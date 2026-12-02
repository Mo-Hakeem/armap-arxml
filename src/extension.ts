import * as vscode from 'vscode';
import * as path from 'path';
import { analyzeArxml, diffArxml, parseXml, findAll, shortName, local } from './parser';
import { arxmlHtml, diffHtml } from './webview';

const viewType = 'armap.arxmlView';

async function openReport(uri: vscode.Uri, panel?: vscode.WebviewPanel) {
  const xml = Buffer.from(await vscode.workspace.fs.readFile(uri)).toString('utf8');
  const rep = analyzeArxml(xml);
  const title = path.basename(uri.fsPath);
  if (!panel) {
    panel = vscode.window.createWebviewPanel(viewType, title, vscode.ViewColumn.One, {});
    panel.onDidDispose(() => {});
  }
  panel.title = `${title} (ArmMap)`;
  panel.webview.html = arxmlHtml(rep, title);
  panel.reveal(vscode.ViewColumn.One);
}

async function doDiff(uriA: vscode.Uri) {
  const picked = await vscode.window.showOpenDialog({
    canSelectMany: false, filters: { 'ARXML': ['arxml'] }, title: 'Pick file B to diff against',
  });
  if (!picked?.length) return;
  const uriB = picked[0];
  const a = Buffer.from(await vscode.workspace.fs.readFile(uriA)).toString('utf8');
  const b = Buffer.from(await vscode.workspace.fs.readFile(uriB)).toString('utf8');
  const d = diffArxml(a, b);
  const panel = vscode.window.createWebviewPanel(
    viewType, 'ARXML Diff', vscode.ViewColumn.One, {});
  panel.webview.html = diffHtml(d, path.basename(uriA.fsPath), path.basename(uriB.fsPath));
}

async function doQuery(uri: vscode.Uri) {
  const want = await vscode.window.showInputBox({ prompt: 'SHORT-NAME or element tag' });
  if (!want) return;
  const xml = Buffer.from(await vscode.workspace.fs.readFile(uri)).toString('utf8');
  const root = parseXml(xml);
  const hits = findAll(root, want)
    .filter((el) => local(el.tag) === want || shortName(el) === want);
  if (!hits.length) { vscode.window.showInformationMessage(`ArmMap: no match "${want}"`); return; }
  const panel = vscode.window.showInformationMessage(
    `ArmMap: ${hits.length} match(es) for "${want}"`, 'Show');
  void panel;
  // show paths in output channel
  const ch = vscode.window.createOutputChannel('ArmMap');
  ch.clear();
  ch.appendLine(`${hits.length} match(es) for "${want}" in ${path.basename(uri.fsPath)}`);
  ch.show();
}

class ArxmlProvider implements vscode.CustomReadonlyEditorProvider {
  openCustomDocument(uri: vscode.Uri): vscode.CustomDocument {
    return { uri, dispose: () => {} };
  }
  async resolveCustomEditor(document: vscode.CustomDocument, panel: vscode.WebviewPanel) {
    await openReport(document.uri, panel);
  }
}

export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(viewType, new ArxmlProvider()),
    vscode.commands.registerCommand('armap.diff', async (uri?: vscode.Uri) => {
      const target = uri ?? vscode.window.activeTextEditor?.document.uri;
      if (target) await doDiff(target);
    }),
    vscode.commands.registerCommand('armap.validate', async (uri?: vscode.Uri) => {
      const target = uri ?? vscode.window.activeTextEditor?.document.uri;
      if (!target) return;
      const xml = Buffer.from(await vscode.workspace.fs.readFile(target)).toString('utf8');
      const rep = analyzeArxml(xml);
      if (!rep.warnings.length) {
        vscode.window.showInformationMessage('ArmMap: no problems found');
      } else {
        const ch = vscode.window.createOutputChannel('ArmMap');
        ch.clear();
        ch.appendLine(`${rep.warnings.length} problem(s):`);
        rep.warnings.forEach((w) => ch.appendLine('  ! ' + w));
        ch.show();
      }
    }),
    vscode.commands.registerCommand('armap.query', async (uri?: vscode.Uri) => {
      const target = uri ?? vscode.window.activeTextEditor?.document.uri;
      if (target) await doQuery(target);
    }),
  );
}

export function deactivate() {}
