import { deleteGeneratedBundle, storeGeneratedBundle } from './GeneratedBundleStorage.ts'
import { setupPreview } from './SetupPreview.ts'
import { setupPreviewDivider } from './SetupPreviewDivider.ts'

const relativePathPrefix = /^\.\//
const trailingSlash = /\/$/

type Invoke = (command: string, ...args: readonly unknown[]) => Promise<any>
type Files = Record<string, string>
interface BuildOutput {
  readonly code: string
  readonly generated: string
  readonly tokenizers: Readonly<Record<string, string>>
}
interface Sample {
  readonly id: string
  readonly preview?: {
    readonly entry: string
    readonly files: Files
  }
  readonly route: string
  readonly title: string
}

const getCompilerFiles = (tooling: Files): Files => {
  const memfsModule = tooling['/node_modules/memfs/index.js']
  if (!memfsModule) throw new Error('The bundled memfs module is missing from tooling')
  const compilerFiles: Files = { '/node_modules/memfs/index.js': memfsModule }
  const lodashModule = tooling['/node_modules/lodash/index.js']
  const lodashBundle = tooling['/node_modules/lodash/lodash.js']
  if (lodashModule && lodashBundle) {
    compilerFiles['/node_modules/lodash/index.js'] = lodashModule
    compilerFiles['/node_modules/lodash/lodash.js'] = lodashBundle
  }
  return compilerFiles
}

const fetchJson = async <T>(url: string): Promise<T> => {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Unable to load ${url}: ${response.status}`)
  return response.json()
}

const readIcons = (paths: readonly string[], files: Files): readonly string[] =>
  paths.map((path) => {
    const content = files[`/${path.replace(relativePathPrefix, '')}`]
    if (typeof content !== 'string') throw new TypeError(`Missing icon: ${path}`)
    return content
  })

const getPreviewWorkspace = (sampleId: string): string => {
  if (sampleId === 'file-system-provider') return 'sample-memfs:///'
  return 'memfs:///preview'
}

const getPreviewFiles = (sampleId: string, sample: Sample | undefined): Files => {
  if (sample?.preview) return sample.preview.files
  if (sampleId === 'file-system-provider') return {}
  return {
    '/README.md': '# Preview workspace\n',
    '/src/main.ts': 'export const message = "Preview file"\n',
  }
}

export const mountPlayground = async (
  invoke: Invoke,
  prefix: string,
  sourceExtensions: readonly unknown[],
  invokeShortcut: Invoke,
): Promise<void> => {
  setupPreviewDivider()
  try {
    await invoke('ColorTheme.setColorTheme', 'slime')
  } catch (error) {
    if (!String(error).includes('Layout.handleColorThemeChanged')) throw error
  }
  // Rebuild each saved source snapshot after formatting has finished.
  await invoke('Preferences.update', {
    'editor.diagnostics': true,
    'editor.formatActions': 'pre-save',
    'editor.formatOnSave': true,
    'editor.lineNumbers': true,
  })
  const sourceId = 'source'
  const previewId = 'preview'
  const sampleId = document.body.dataset.sampleId || 'file-system-provider'
  const samples = await fetchJson<Sample[]>(`${prefix}/samples.json`)
  const sample = samples.find((sample) => sample.id === sampleId)
  const previewWorkspace = getPreviewWorkspace(sampleId)
  const previewFiles = getPreviewFiles(sampleId, sample)
  const status = document.querySelector<HTMLElement>('#preview-status')!
  const storageKey = `extension-samples:workspace:${sampleId}`
  const playgroundChannelName = `lvce-extension-samples-playground-${crypto.randomUUID()}`
  const playgroundChannel = new BroadcastChannel(playgroundChannelName)
  const playgroundExtensionUrl = new URL(`${prefix}/assets/playground-extension.js`, location.href)
  playgroundExtensionUrl.searchParams.set('channel', playgroundChannelName)
  const playgroundExtension = {
    activation: ['*', 'onStatusBarItem', 'onCommand:playground.selectSample', 'onCommand:playground.resetSample'],
    browser: playgroundExtensionUrl.href,
    commands: [
      { id: 'playground.selectSample', label: 'Playground: Select Sample' },
      { id: 'playground.resetSample', label: 'Playground: Reset Sample' },
    ],
    contentSecurityPolicy: [],
    id: 'playground.native-status-bar',
    isolated: true,
    isWeb: true,
    name: 'Extension Samples Playground',
    path: location.origin,
    statusBarItems: [
      { id: 'playground.source' },
      { id: 'playground.preview' },
      { id: 'playground.sample' },
      { id: 'playground.reset' },
      { id: 'playground.status' },
    ],
    uri: location.origin,
  }
  let previewStatus = 'Loading…'
  const setStatus = (value: string): void => {
    previewStatus = value
    status.textContent = value
    playgroundChannel.postMessage({ applicationId: 'preview', status: value, type: 'status' })
  }
  playgroundChannel.addEventListener(
    'message',
    ({ data }: MessageEvent<{ applicationId?: string; requestId?: string; route?: string; type?: string }>) => {
      if (data.type === 'ready' && (data.applicationId === 'source' || data.applicationId === 'preview')) {
        playgroundChannel.postMessage({
          applicationId: data.applicationId,
          sampleId,
          sampleTitle: sample?.title || sampleId,
          status: previewStatus,
          type: 'state',
        })
        return
      }
      if (data.type === 'request-samples' && data.applicationId === 'source' && data.requestId) {
        playgroundChannel.postMessage({ applicationId: 'source', requestId: data.requestId, samples, type: 'samples' })
        return
      }
      if (data.applicationId !== 'source') return
      if (data.type === 'select-sample' && typeof data.route === 'string') {
        const selectedSample = samples.find((item) => item.route === data.route)
        if (selectedSample) location.assign(`${prefix}/${selectedSample.route}/`)
      }
      if (data.type === 'reset-sample') {
        try {
          localStorage.removeItem(storageKey)
        } finally {
          location.reload()
        }
      }
    },
  )
  window.addEventListener('pagehide', () => playgroundChannel.close(), { once: true })
  const initialFiles = await fetchJson<Files>(`${prefix}/samples/${sampleId}/files.json`)
  const ignoreHashes = await fetchJson<readonly string[]>(`${prefix}/samples/${sampleId}/eslint-ignore-hashes.json`)
  const tooling = await fetchJson<Files>(`${prefix}/tooling.json`)
  const compilerFiles = getCompilerFiles(tooling)
  let files = { ...initialFiles }
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (stored && !Array.isArray(stored) && Object.entries(stored).every(([path, value]) => path.startsWith('/') && typeof value === 'string'))
      files = stored
  } catch {
    /*
    A corrupt draft must not prevent opening the sample.
    */
  }

  // Existing drafts predate the sample formatting defaults; preserve their other package fields.
  try {
    const packageJson = JSON.parse(files['/package.json'])
    if (packageJson.prettier === undefined) {
      packageJson.prettier = JSON.parse(initialFiles['/package.json']).prettier
      files['/package.json'] = `${JSON.stringify(packageJson, undefined, 2)}\n`
    }
  } catch {
    // Keep an unfinished package.json editable.
  }

  let compiler: Worker | undefined
  let nextBuild = 0
  const pending = new Map<number, { resolve: (code: BuildOutput) => void; reject: (error: Error) => void }>()
  let compilerError: Error | undefined
  const getCompiler = (): Worker => {
    if (compiler) return compiler
    compiler = new Worker(new URL('compiler.js', import.meta.url), { name: 'Sample compiler', type: 'module' })
    compiler.onerror = (event): void => {
      compilerError = new Error(event.message || 'The sample compiler stopped unexpectedly')
      for (const request of pending.values()) request.reject(compilerError)
      pending.clear()
    }
    compiler.onmessage = ({
      data,
    }: MessageEvent<{ id: number; code: string; generated: string; tokenizers: Record<string, string>; error?: string }>): void => {
      const request = pending.get(data.id)
      pending.delete(data.id)
      if (data.error) request?.reject(new Error(data.error))
      else request?.resolve(data)
    }
    return compiler
  }
  const compile = (): Promise<BuildOutput> =>
    new Promise((resolve, reject) => {
      if (compilerError) return reject(compilerError)
      const worker = getCompiler()
      const id = ++nextBuild
      pending.set(id, { reject, resolve })
      worker.postMessage({ files: { ...compilerFiles, ...files }, id })
    })

  const getPreviewCode = async (): Promise<BuildOutput | undefined> => {
    const unchanged =
      Object.keys(files).length === Object.keys(initialFiles).length &&
      Object.entries(initialFiles).every(([path, content]) => files[path] === content)
    return unchanged && !JSON.parse(files['/extension.json']).languages ? undefined : compile()
  }

  const mount = async (id: string, workspaceUri: string, workspaceFiles: Files, extensions: readonly unknown[]): Promise<void> => {
    const root = document.querySelector<HTMLElement>(`#${id}-ide`)!
    if (document.body.dataset.embedded === 'true') {
      const disableTabDragging = (): void => {
        for (const tab of root.querySelectorAll<HTMLElement>('.MainTab')) {
          if (tab.draggable) tab.draggable = false
        }
      }
      const preventTabDrop = (event: DragEvent): void => {
        const { target } = event
        if (!(target instanceof Element) || !target.closest('.MainTab')) return
        event.preventDefault()
        event.stopImmediatePropagation()
        if (event.type === 'dragover' && event.dataTransfer) event.dataTransfer.dropEffect = 'none'
      }
      for (const type of ['dragstart', 'dragover', 'drop'] as const) {
        root.addEventListener(type, preventTabDrop, { capture: true })
      }
      const observer = new MutationObserver(disableTabDragging)
      observer.observe(root, { attributeFilter: ['draggable'], attributes: true, childList: true, subtree: true })
      disableTabDragging()
    }
    const { height, width } = root.getBoundingClientRect()
    await invoke('Application.create', {
      extensions,
      files: Object.fromEntries(
        Object.entries(workspaceFiles).map(([path, content]) => [`${id === sourceId ? 'memfs:///sample' : workspaceUri}${path}`, content]),
      ),
      height,
      href: location.href,
      id,
      rootId: root.id,
      textFileExtensions: id === sourceId ? ['.svg'] : [],
      width,
      workspacePath: workspaceUri,
      workspaceUri,
    })
    const commands = ['Layout.hideTitleBar', 'Layout.showStatusBar']
    if (id !== previewId || !['source-control-provider', 'sidebar-counter', 'color-view'].includes(sampleId)) commands.push('Layout.hideActivityBar')
    commands.push('Layout.moveSideBarLeft', 'Layout.showSideBar')
    for (const command of commands) {
      await invoke('Application.execute', id, command)
    }
    await invoke('Application.execute', id, 'Preferences.update', { 'statusBar.itemsVisible': true })
    await invoke('Application.execute', id, 'StatusBar.handleChange')
    await invoke('Application.execute', id, 'Layout.openSideBarViewlet', 'Explorer')
    if (document.body.dataset.embedded === 'true') await invoke('Application.execute', id, 'Layout.hideSideBar')
    if (id === previewId && sampleId === 'source-control-provider') {
      root.addEventListener(
        'mousedown',
        (event) => {
          const { target } = event
          if (!(target instanceof Element)) return
          const item = target.closest<HTMLElement>('.ActivityBarItem')
          const viewlet = item?.title
          if (!item || (viewlet !== 'Explorer' && viewlet !== 'Source Control') || item.getAttribute('aria-selected') === 'true') return
          event.preventDefault()
          event.stopPropagation()
          event.stopImmediatePropagation()
          void invoke('Application.execute', id, 'Layout.openSideBarViewlet', viewlet)
        },
        { capture: true },
      )
    }
  }

  const observers: ResizeObserver[] = []
  // Custom views can receive pointer input without moving DOM focus.
  let activeApplicationId = sourceId
  document.addEventListener(
    'keydown',
    (event) => {
      const isCommandPaletteShortcut =
        (!event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.key === 'F1') ||
        ((event.ctrlKey || event.metaKey) && !event.altKey && event.shiftKey && event.key.toLowerCase() === 'p')
      if (!isCommandPaletteShortcut) return
      event.preventDefault()
      event.stopImmediatePropagation()
      void invokeShortcut('Application.execute', activeApplicationId, 'Viewlet.openWidget', 'QuickPick', 'everything').catch((error) => {
        setStatus(String(error))
      })
    },
    { capture: true },
  )
  for (const id of [sourceId, previewId]) {
    const root = document.querySelector<HTMLElement>(`#${id}-ide`)!
    const activateApplication = (): void => {
      activeApplicationId = id
    }
    root.addEventListener('pointerdown', activateApplication, { capture: true })
    root.addEventListener('focusin', activateApplication)
    // The shared shortcut dispatcher does not carry the application's identity.
    // Save the editor that received the shortcut through its owning application.
    root.addEventListener(
      'keydown',
      (event) => {
        if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 's') return
        const editor = event.target instanceof Element ? event.target.closest<HTMLElement>('.Editor[data-uid]') : null
        if (!editor || !root.contains(editor)) return
        event.preventDefault()
        event.stopImmediatePropagation()
        void invokeShortcut('Application.execute', id, 'Viewlet.executeViewletCommand', Number(editor.dataset.uid), 'Editor.save').catch((error) => {
          setStatus(String(error))
        })
      },
      { capture: true },
    )
    // Editor workers use coordinates relative to their application's viewport.
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'mousedown', 'mousemove', 'mouseup', 'click', 'dblclick', 'contextmenu']) {
      root.addEventListener(
        type,
        (event) => {
          const pointer = event as MouseEvent
          const { left, top } = root.getBoundingClientRect()
          Object.defineProperties(pointer, { clientX: { value: pointer.clientX - left }, clientY: { value: pointer.clientY - top } })
        },
        { capture: true },
      )
    }
  }

  let generatedUrl: string | undefined
  let previewExists = false
  let previewExtensionId = ''
  const previewUrls = new Set<string>()
  let revision = 0
  let running = false
  let requested = false
  const createPreviewUrl = (code: string | undefined): string =>
    code === undefined
      ? new URL(`${prefix}/samples/${sampleId}/main.js`, location.href).href
      : URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
  const updatePreview = async (
    code: string | undefined,
    manifest: { readonly id: string; readonly [key: string]: unknown },
    icons: readonly string[],
    tokenizers: Readonly<Record<string, string>>,
  ): Promise<void> => {
    const needsSetup = !previewExists
    const nextIconUrls = icons.map((content: string) => URL.createObjectURL(new Blob([content], { type: 'image/svg+xml' })))
    const nextPreviewUrl = createPreviewUrl(code)
    const tokenizerUrls = Object.fromEntries(
      Object.entries(tokenizers).map(([path, content]) => [path, URL.createObjectURL(new Blob([content], { type: 'text/javascript' }))]),
    )
    const languages = manifest.languages as readonly { tokenize?: string }[] | undefined
    const extension = {
      ...manifest,
      browser: nextPreviewUrl,
      contentSecurityPolicy: [],
      isWeb: true,
      path: location.origin,
      ...(languages && {
        languages: languages.map((language) => ({ ...language, tokenize: language.tokenize ? tokenizerUrls[language.tokenize] : undefined })),
      }),
      'source-control-icons': nextIconUrls,
      uri: location.origin,
    }
    previewUrls.add(nextPreviewUrl)
    for (const url of [...nextIconUrls, ...Object.values(tokenizerUrls)]) previewUrls.add(url)
    if (previewExists) {
      await invoke('Application.execute', previewId, 'Extensions.reload', previewExtensionId, extension)
    } else {
      await mount(previewId, previewWorkspace, previewFiles, [extension, playgroundExtension])
      previewExists = true
      await invoke(
        'Application.execute',
        previewId,
        'Main.openUri',
        `${previewWorkspace.replace(trailingSlash, '')}${sample?.preview?.entry || '/README.md'}`,
        false,
      )
    }
    if (Array.isArray(manifest.activation) && manifest.activation.includes('onEditorTextDecoration')) {
      await invoke('Application.execute', previewId, 'Editor.refreshTextDecorations')
    }
    const retainedUrls = new Set([nextPreviewUrl, ...nextIconUrls, ...Object.values(tokenizerUrls)])
    for (const url of previewUrls) {
      if (retainedUrls.has(url)) {
        continue
      }

      URL.revokeObjectURL(url)
      previewUrls.delete(url)
    }
    previewExtensionId = extension.id
    await setupPreview(
      files['/.lvce/setup-preview.js'],
      previewWorkspace,
      (command, ...args) => invoke('Application.execute', previewId, command, ...args),
      !needsSetup,
    )
  }
  const rebuild = async (): Promise<void> => {
    requested = true
    if (running) return
    running = true
    try {
      while (requested) {
        requested = false
        const started = performance.now()
        setStatus('Building…')
        const output = await getPreviewCode()
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- rebuild() can set requested again while getPreviewCode is awaited
        if (requested) continue
        const manifest = JSON.parse(files['/extension.json'])
        const icons = readIcons(manifest['source-control-icons'] || [], files)
        await updatePreview(output?.code, manifest, icons, output?.tokenizers || {})
        const nextGeneratedUrl = output
          ? await storeGeneratedBundle(output.generated)
          : new URL(`${prefix}/samples/${sampleId}/dist/main.js`, location.href).href
        try {
          await invoke('Application.execute', sourceId, 'ExtensionHost.executeCommand', 'sampleSource.setGeneratedUrl', nextGeneratedUrl)
        } catch (error) {
          await deleteGeneratedBundle(nextGeneratedUrl)
          throw error
        }
        const previousGeneratedUrl = generatedUrl
        generatedUrl = nextGeneratedUrl
        try {
          await invoke('Application.execute', sourceId, 'Layout.handleWorkspaceRefresh', { changed: ['sample-source:///sample/dist/main.js'] })
        } finally {
          if (previousGeneratedUrl) await deleteGeneratedBundle(previousGeneratedUrl)
        }
        document.body.dataset.previewRevision = String(++revision)
        document.body.dataset.previewBuildMs = String(Math.round(performance.now() - started))
        setStatus('Preview ready')
      }
    } catch (error) {
      setStatus(String(error))
    } finally {
      running = false
      if (requested) void rebuild()
    }
  }
  const sourceProvider = {
    activation: ['onFileSystem:sample-source'],
    browser: new URL(`${prefix}/assets/source-files.js?sample=${encodeURIComponent(sampleId)}`, location.href).href,
    commands: [{ id: 'sampleSource.setGeneratedUrl', label: 'Set generated output URL' }],
    contentSecurityPolicy: [],
    fileSystemProviders: [{ id: 'sample-source' }],
    id: 'playground.source-files',
    isolated: true,
    isWeb: true,
    name: 'Sample source files',
    path: location.origin,
    uri: location.origin,
  }
  await mount(sourceId, 'sample-source:///sample', { ...tooling, ...files }, [...sourceExtensions, sourceProvider, playgroundExtension])
  await invoke('Application.execute', sourceId, 'Preferences.update', { 'eslint.ignoreHashes': ignoreHashes })
  await invoke('Application.execute', sourceId, 'Main.openUri', 'sample-source:///sample/extension.json')
  await invoke('Application.execute', sourceId, 'Main.openUri', `sample-source:///sample/${document.body.dataset.sourceEntry || 'src/main.ts'}`)
  await rebuild()
  for (const id of [sourceId, previewId]) {
    const root = document.querySelector<HTMLElement>(`#${id}-ide`)!
    const observer = new ResizeObserver(() => {
      if (id === previewId && !previewExists) return
      const observedRevision = revision
      const { height, width } = root.getBoundingClientRect()
      if (width > 0 && height > 0)
        void invoke('Application.resize', id, width, height).catch((error) => {
          if (id !== previewId || (previewExists && revision === observedRevision)) setStatus(String(error))
        })
    })
    observer.observe(root)
    observers.push(observer)
  }
  let reading = false
  let readRequested = false
  const readWorkspace = async (): Promise<void> => {
    readRequested = true
    if (reading) return
    reading = true
    try {
      while (readRequested) {
        readRequested = false
        const snapshot: Files = {}
        const visit = async (path: string): Promise<void> => {
          const entries = await invoke('Application.execute', sourceId, 'FileSystem.readDirWithFileTypes', `memfs:///sample${path}`)
          for (const entry of entries) {
            if (['node_modules', '.git', 'dist'].includes(entry.name)) continue
            const relative = `${path}/${entry.name}`
            if (entry.type === 3) await visit(relative)
            else snapshot[relative] = await invoke('Application.execute', sourceId, 'FileSystem.readFile', `memfs:///sample${relative}`)
          }
        }
        await visit('')
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- a concurrent read request can set readRequested while visit is awaited
        if (readRequested) continue
        const unchanged =
          Object.keys(snapshot).length === Object.keys(files).length && Object.entries(files).every(([path, content]) => snapshot[path] === content)
        if (unchanged) continue
        files = snapshot
        try {
          localStorage.setItem(storageKey, JSON.stringify(files))
        } catch {
          // Storage can be unavailable or full; live editing must still work.
        }
        void rebuild()
      }
    } catch (error) {
      if (!readRequested) setStatus(String(error))
    } finally {
      reading = false
      if (readRequested) void readWorkspace()
    }
  }
  globalThis.addEventListener('lvce-file-saved', (event) => {
    const { applicationId, uri } = (event as CustomEvent<{ applicationId: string; uri: string }>).detail
    if (applicationId !== sourceId || (!uri.startsWith('sample-source:///sample/') && !uri.startsWith('memfs:///sample/'))) return
    void readWorkspace()
  })
  document.body.dataset.playgroundReady = 'true'
  window.addEventListener(
    'pagehide',
    () => {
      compiler?.terminate()
      if (generatedUrl) void deleteGeneratedBundle(generatedUrl)
      for (const observer of observers) observer.disconnect()
      for (const url of previewUrls) URL.revokeObjectURL(url)
    },
    { once: true },
  )
}
