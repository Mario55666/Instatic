/**
 * Panels commands — §4.4 of the Command Spotlight master plan.
 *
 * Toggle/open editor side-panels, cycle panel focus, toggle the code editor.
 * All gated to workspace: ['site'] since panels only exist in the site editor.
 *
 * Capability: `site.read` — every panel is a read-only UI affordance. The
 * underlying mutations the panels expose are themselves capability-gated.
 */

import type { Command } from '../types'

const PANEL_CAPABILITY = 'site.read'

export function getPanelsCommands(): Command[] {
  return [
    // ── Explorer panel ───────────────────────────────────────────────────────
    {
      id: 'panels.toggleExplorer',
      title: 'Toggle Explorer panel',
      subtitle: 'Show or hide the Explorer (Layers / Pages / Media) panel',
      group: 'editor',
      iconName: 'files-stack-2-solid',
      keywords: ['panel', 'explorer', 'layers', 'pages', 'site', 'media', 'sidebar', 'toggle'],
      workspaces: ['site'],
      capability: PANEL_CAPABILITY,
      run: async (ctx) => {
        ctx.closeSpotlight()
        const { useEditorStore } = await import('@site/store/store')
        useEditorStore.getState().toggleLeftSidebarPanel('explorer')
      },
    },

    // ── Explorer → Layers tab ────────────────────────────────────────────────
    {
      id: 'panels.showLayers',
      title: 'Show Layers',
      subtitle: 'Open the Explorer panel on the Layers (DOM tree) tab',
      group: 'editor',
      iconName: 'list-box-solid',
      keywords: ['panel', 'layers', 'dom', 'tree', 'explorer', 'show'],
      workspaces: ['site'],
      capability: PANEL_CAPABILITY,
      run: async (ctx) => {
        ctx.closeSpotlight()
        const { useEditorStore } = await import('@site/store/store')
        const store = useEditorStore.getState()
        store.setExplorerPanelTab('layers')
        store.setExplorerPanelOpen(true)
      },
    },

    // ── Explorer → Site tab ──────────────────────────────────────────────────
    {
      id: 'panels.showSite',
      title: 'Show Site',
      subtitle: 'Open the Explorer panel on the Site (pages / templates / components) tab',
      group: 'editor',
      iconName: 'layout-solid',
      keywords: ['panel', 'site', 'pages', 'templates', 'components', 'explorer', 'sidebar', 'show'],
      workspaces: ['site'],
      capability: PANEL_CAPABILITY,
      run: async (ctx) => {
        ctx.closeSpotlight()
        const { useEditorStore } = await import('@site/store/store')
        const store = useEditorStore.getState()
        store.setExplorerPanelTab('site')
        store.setExplorerPanelOpen(true)
      },
    },

    // ── Explorer → Code tab ──────────────────────────────────────────────────
    {
      id: 'panels.showCode',
      title: 'Show Code',
      subtitle: 'Open the Explorer panel on the Code (stylesheets / scripts) tab',
      group: 'editor',
      iconName: 'code',
      keywords: ['panel', 'code', 'styles', 'stylesheet', 'css', 'scripts', 'js', 'files', 'explorer', 'show'],
      workspaces: ['site'],
      capability: PANEL_CAPABILITY,
      run: async (ctx) => {
        ctx.closeSpotlight()
        const { useEditorStore } = await import('@site/store/store')
        const store = useEditorStore.getState()
        store.setExplorerPanelTab('code')
        store.setExplorerPanelOpen(true)
      },
    },

    // ── Selectors panel ──────────────────────────────────────────────────────
    {
      id: 'panels.toggleSelectors',
      title: 'Toggle Selectors panel',
      subtitle: 'Show or hide the CSS selectors panel',
      group: 'editor',
      iconName: 'code',
      keywords: ['panel', 'selectors', 'css', 'classes', 'toggle'],
      workspaces: ['site'],
      capability: PANEL_CAPABILITY,
      run: async (ctx) => {
        ctx.closeSpotlight()
        const { useEditorStore } = await import('@site/store/store')
        useEditorStore.getState().toggleLeftSidebarPanel('selectors')
      },
    },

    // ── Framework panel ──────────────────────────────────────────────────────
    {
      id: 'panels.toggleFramework',
      title: 'Toggle Framework panel',
      subtitle: 'Show or hide the design-token framework panel (colors, type, space)',
      group: 'editor',
      iconName: 'colors-swatch-solid',
      keywords: ['panel', 'framework', 'colors', 'typography', 'spacing', 'tokens', 'toggle'],
      workspaces: ['site'],
      capability: PANEL_CAPABILITY,
      run: async (ctx) => {
        ctx.closeSpotlight()
        const { useEditorStore } = await import('@site/store/store')
        useEditorStore.getState().toggleLeftSidebarPanel('framework')
      },
    },

    // ── Explorer → Media tab ─────────────────────────────────────────────────
    {
      id: 'panels.showMedia',
      title: 'Show Media',
      subtitle: 'Open the Explorer panel on the Media (asset library) tab',
      group: 'editor',
      iconName: 'image-solid',
      keywords: ['panel', 'media', 'assets', 'images', 'files', 'explorer', 'show'],
      workspaces: ['site'],
      capability: PANEL_CAPABILITY,
      run: async (ctx) => {
        ctx.closeSpotlight()
        const { useEditorStore } = await import('@site/store/store')
        const store = useEditorStore.getState()
        store.setExplorerPanelTab('media')
        store.setExplorerPanelOpen(true)
      },
    },

    // ── Dependencies panel ───────────────────────────────────────────────────
    {
      id: 'panels.toggleDependencies',
      title: 'Toggle Dependencies panel',
      subtitle: 'Show or hide the site dependencies panel',
      group: 'editor',
      iconName: 'package-solid',
      keywords: ['panel', 'dependencies', 'packages', 'plugins', 'toggle'],
      workspaces: ['site'],
      capability: PANEL_CAPABILITY,
      run: async (ctx) => {
        ctx.closeSpotlight()
        const { useEditorStore } = await import('@site/store/store')
        useEditorStore.getState().toggleLeftSidebarPanel('dependencies')
      },
    },

    // ── AI Assistant panel ───────────────────────────────────────────────────
    {
      id: 'panels.toggleAgent',
      title: 'Toggle AI Assistant panel',
      subtitle: 'Show or hide the AI assistant panel',
      group: 'editor',
      iconName: 'sparkles-solid',
      keywords: ['panel', 'ai', 'assistant', 'agent', 'claude', 'toggle'],
      workspaces: ['site'],
      capability: PANEL_CAPABILITY,
      run: async (ctx) => {
        ctx.closeSpotlight()
        const { useEditorStore } = await import('@site/store/store')
        useEditorStore.getState().toggleLeftSidebarPanel('agent')
      },
    },

    // ── Properties panel ─────────────────────────────────────────────────────
    {
      id: 'panels.toggleProperties',
      title: 'Toggle Properties panel',
      subtitle: 'Show or hide the properties panel',
      group: 'editor',
      iconName: 'sliders-horizontal',
      keywords: ['panel', 'properties', 'inspector', 'toggle'],
      workspaces: ['site'],
      capability: PANEL_CAPABILITY,
      run: async (ctx) => {
        ctx.closeSpotlight()
        const { useEditorStore } = await import('@site/store/store')
        useEditorStore.getState().togglePropertiesPanel()
      },
    },

    // ── Code editor panel ────────────────────────────────────────────────────
    {
      id: 'panels.toggleCodeEditor',
      title: 'Toggle Code editor panel',
      subtitle: 'Show or hide the floating code editor',
      group: 'editor',
      iconName: 'code',
      keywords: ['panel', 'code', 'editor', 'file', 'toggle'],
      workspaces: ['site'],
      capability: PANEL_CAPABILITY,
      run: async (ctx) => {
        ctx.closeSpotlight()
        const { useEditorStore } = await import('@site/store/store')
        const store = useEditorStore.getState()
        store.setCodeEditorPanelOpen(!store.codeEditorPanelOpen)
      },
    },

    // ── Cycle panel focus ────────────────────────────────────────────────────
    {
      id: 'panels.cycleFocus',
      title: 'Cycle panel focus',
      subtitle: 'Move keyboard focus between canvas, layers, and properties',
      group: 'editor',
      iconName: 'arrows-horizontal',
      keywords: ['panel', 'focus', 'cycle', 'keyboard', 'navigate'],
      workspaces: ['site'],
      capability: PANEL_CAPABILITY,
      keepOpenAfterRun: false,
      run: async (ctx) => {
        ctx.closeSpotlight()
        const { useEditorStore } = await import('@site/store/store')
        useEditorStore.getState().cycleFocusedPanel()
      },
    },
  ]
}
