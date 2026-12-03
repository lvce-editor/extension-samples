type Execute = (command: string, ...args: readonly unknown[]) => Promise<unknown>

const trailingSlash = /\/$/
const leadingSlash = /^\//

interface PreviewContext {
  readonly executeCommand: (command: string, ...args: readonly unknown[]) => Promise<unknown>
  readonly openFile: (path: string) => Promise<unknown>
  readonly openPanel: (name: string) => Promise<unknown>
  readonly openSideBar: (name: string) => Promise<unknown>
  readonly setCursor: (line: number, column: number) => Promise<unknown>
  readonly showCompletions: () => Promise<unknown>
  readonly showHover: () => Promise<unknown>
  readonly showRename: () => Promise<unknown>
  readonly showStatusBar: () => Promise<unknown>
}

export const setupPreview = async (source: string | undefined, workspace: string, execute: Execute, reload = false): Promise<void> => {
  if (source === undefined) return
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
  try {
    const module = await import(url)
    const setup = reload ? module.reloadPreview : module.setupPreview
    if (reload && setup === undefined) return
    if (typeof setup !== 'function') throw new TypeError('Export a setupPreview function from .lvce/setup-preview.js')
    const context: PreviewContext = {
      executeCommand: (command, ...args) => execute('ExtensionHost.executeCommand', command, ...args),
      openFile: (path) => execute('Main.openUri', `${workspace.replace(trailingSlash, '')}/${path.replace(leadingSlash, '')}`),
      openPanel: (name) => execute('Layout.showPanel', name),
      openSideBar: (name) => execute('Layout.openSideBarViewlet', name),
      setCursor: (line, column) => execute('Editor.cursorSet', line, column),
      showCompletions: () => execute('Editor.openCompletion'),
      showHover: () => execute('Editor.showHover'),
      showRename: () => execute('Editor.openRename'),
      showStatusBar: async () => {
        await execute('Preferences.update', { 'statusBar.itemsVisible': true })
        await execute('Layout.showStatusBar')
        await execute('StatusBar.handleChange')
      },
    }
    await setup(context)
  } catch (error) {
    throw new Error(`Preview setup failed: ${String(error)}`, { cause: error })
  } finally {
    URL.revokeObjectURL(url)
  }
}
